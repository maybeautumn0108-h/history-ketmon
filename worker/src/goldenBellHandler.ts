import { HttpError } from './chatHandler.ts'
import type { GeminiClient } from './gemini.ts'
import { UNKNOWN_KNOWLEDGE_ANSWER } from './prompts.ts'
import type { YeokketmonRepository } from './supabase.ts'
import type {
  EmergencyReviewRequestBody,
  GoldenBellAnswerRow,
  GoldenBellEvaluateRequestBody,
  KnowledgeDexItem,
  QuestionType,
  RoomQuestion,
  StudentRow,
  UpdateAnswerVerdictRequestBody,
  VerifiedAuthUser,
} from './types.ts'

const VALID_QUESTION_TYPES = new Set<QuestionType>(['단답형', '사료 해석형', '서술형 인과 추론'])

export interface GoldenBellHandlerContext {
  repo: YeokketmonRepository
  gemini: GeminiClient
  log: (event: string, data?: Record<string, unknown>) => void
  logError: (event: string, error: unknown, data?: Record<string, unknown>) => void
}

function assertTeacherUser(user: VerifiedAuthUser) {
  if (user.isAnonymous) {
    throw new HttpError(403, '교사 계정으로 로그인해야 이용할 수 있는 기능입니다.')
  }
}

export async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let nextIndex = 0
  const poolSize = Math.max(1, Math.min(concurrency, items.length))

  await Promise.all(
    Array.from({ length: poolSize }, async () => {
      while (nextIndex < items.length) {
        const currentIndex = nextIndex
        nextIndex += 1
        results[currentIndex] = await worker(items[currentIndex], currentIndex)
      }
    }),
  )

  return results
}

function mapAnswerPayload(row: GoldenBellAnswerRow) {
  return {
    id: row.id,
    roomId: row.room_id,
    studentId: row.student_id,
    questionId: row.question_id,
    agentAnswer: row.agent_answer,
    evidenceQuote: row.evidence_quote ?? '',
    isCorrect: Boolean(row.is_correct),
    aiFeedback: row.ai_feedback ?? '',
    teacherApproved: Boolean(row.teacher_approved),
    createdAt: row.created_at,
  }
}

export async function handleEvaluateGoldenBell(
  user: VerifiedAuthUser,
  body: GoldenBellEvaluateRequestBody,
  ctx: GoldenBellHandlerContext,
) {
  assertTeacherUser(user)
  if (
    !ctx.repo.getRoomById ||
    !ctx.repo.listRoomStudents ||
    !ctx.repo.updateRoomGoldenBellState ||
    !ctx.repo.upsertGoldenBellAnswers ||
    !ctx.repo.listRoomGoldenBellAnswers ||
    !ctx.repo.updateStudentHp ||
    !ctx.gemini.solveGoldenBellQuestion ||
    !ctx.gemini.gradeGoldenBellAnswer
  ) {
    throw new HttpError(500, 'Golden Bell evaluation dependencies are not configured')
  }

  const roomId = body.roomId?.trim()
  const questionText = body.questionText?.trim()
  const rubric = body.rubric?.trim()
  const questionType: QuestionType =
    body.questionType && VALID_QUESTION_TYPES.has(body.questionType)
      ? body.questionType
      : '서술형 인과 추론'

  if (!roomId || !questionText || !rubric) {
    throw new HttpError(400, 'roomId, 문제 내용(questionText), 채점 기준(rubric)은 필수입니다.')
  }

  const room = await ctx.repo.getRoomById(roomId)
  if (!room) {
    throw new HttpError(404, '수업 방을 찾을 수 없습니다.')
  }
  if (room.teacher_id !== user.id) {
    throw new HttpError(403, '본인이 개설한 수업 방에서만 골든벨을 출제할 수 있습니다.')
  }

  const questionId = body.questionId?.trim() || `q_${crypto.randomUUID().slice(0, 8)}`
  const question: RoomQuestion = {
    id: questionId,
    type: questionType,
    text: questionText,
    rubric,
    timeLimitSec: body.timeLimitSec && body.timeLimitSec > 0 ? body.timeLimitSec : 60,
    issuedAt: new Date().toISOString(),
    emergencyEndsAt: null,
  }

  // 1. Update rooms status -> GOLDEN_BELL & current_question (Realtime broadcasts to all students)
  await ctx.repo.updateRoomGoldenBellState({
    roomId,
    status: 'GOLDEN_BELL',
    currentQuestion: question,
  })

  // 2. Fetch all students in the room (STRICT ISOLATION: ONLY knowledge_dex, NEVER chat_logs!)
  const [students, previousAnswers] = await Promise.all([
    ctx.repo.listRoomStudents(roomId),
    ctx.repo.listRoomGoldenBellAnswers(roomId, questionId),
  ])

  const prevAnswerByStudent = new Map<string, GoldenBellAnswerRow>()
  for (const row of previousAnswers) {
    prevAnswerByStudent.set(row.student_id, row)
  }

  if (students.length === 0) {
    return {
      question,
      answers: [],
      evaluatedCount: 0,
    }
  }

  const solveFn = ctx.gemini.solveGoldenBellQuestion
  const gradeFn = ctx.gemini.gradeGoldenBellAnswer

  // 3. Parallel Strict RAG Solver + Rubric Grader with concurrency limit (6) for rate-limit safety
  const evaluatedRows = await runWithConcurrency(students, 6, async (student: StudentRow) => {
    const dex: KnowledgeDexItem[] = Array.isArray(student.knowledge_dex) ? student.knowledge_dex : []

    try {
      const solved = await solveFn({
        knowledgeDex: dex,
        questionText,
      })

      const graded = await gradeFn({
        questionText,
        rubric,
        agentAnswer: solved.agentAnswer,
      })

      return {
        student,
        row: {
          room_id: roomId,
          student_id: student.id,
          question_id: questionId,
          agent_answer: solved.agentAnswer,
          evidence_quote: solved.evidenceQuote || null,
          is_correct: graded.isCorrect,
          ai_feedback: graded.aiFeedback,
          teacher_approved: false,
        },
      }
    } catch (err) {
      ctx.logError('golden_bell_student_eval_failed', err, {
        roomId,
        studentId: student.id,
        questionId,
      })

      return {
        student,
        row: {
          room_id: roomId,
          student_id: student.id,
          question_id: questionId,
          agent_answer: UNKNOWN_KNOWLEDGE_ANSWER,
          evidence_quote: null,
          is_correct: false,
          ai_feedback: '채점 요청 처리 중 일시적 오류가 발생했습니다. 교사 수동 확인이 필요합니다.',
          teacher_approved: false,
        },
      }
    }
  })

  // 4. Bulk upsert answers & deduct 1 HP for wrong answers (avoid double-deduct on re-eval of same questionId)
  const savedAnswers = await ctx.repo.upsertGoldenBellAnswers(evaluatedRows.map((item) => item.row))

  await runWithConcurrency(evaluatedRows, 6, async ({ student, row }) => {
    const prev = prevAnswerByStudent.get(student.id)
    const wasWrong = prev ? prev.is_correct === false : false
    const isNowWrong = row.is_correct === false

    if (!wasWrong && isNowWrong && student.hp > 0) {
      await ctx.repo.updateStudentHp!(student.id, Math.max(0, student.hp - 1))
    } else if (wasWrong && !isNowWrong && student.hp < 3) {
      await ctx.repo.updateStudentHp!(student.id, Math.min(3, student.hp + 1))
    }
  })

  ctx.log('golden_bell_evaluated', {
    roomId,
    questionId,
    studentCount: students.length,
    correctCount: evaluatedRows.filter((item) => item.row.is_correct).length,
  })

  return {
    question,
    answers: savedAnswers.map(mapAnswerPayload),
    evaluatedCount: savedAnswers.length,
  }
}

export async function handleListGoldenBellAnswers(
  user: VerifiedAuthUser,
  roomId: string,
  questionId: string | undefined,
  ctx: Pick<GoldenBellHandlerContext, 'repo'>,
) {
  assertTeacherUser(user)
  if (!ctx.repo.getRoomById || !ctx.repo.listRoomGoldenBellAnswers) {
    throw new HttpError(500, 'Repository does not support listing golden bell answers')
  }

  const room = await ctx.repo.getRoomById(roomId)
  if (!room) {
    throw new HttpError(404, '수업 방을 찾을 수 없습니다.')
  }
  if (room.teacher_id !== user.id) {
    throw new HttpError(403, '본인이 개설한 수업 방의 채점 결과만 조회할 수 있습니다.')
  }

  const answers = await ctx.repo.listRoomGoldenBellAnswers(roomId, questionId)
  return {
    answers: answers.map(mapAnswerPayload),
  }
}

export async function handleUpdateAnswerVerdict(
  user: VerifiedAuthUser,
  answerId: string,
  body: UpdateAnswerVerdictRequestBody,
  ctx: Pick<GoldenBellHandlerContext, 'repo' | 'log'>,
) {
  assertTeacherUser(user)
  if (
    !ctx.repo.getGoldenBellAnswerWithContext ||
    !ctx.repo.updateGoldenBellAnswerVerdict ||
    !ctx.repo.updateStudentHp
  ) {
    throw new HttpError(500, 'Repository does not support updating golden bell verdicts')
  }

  const record = await ctx.repo.getGoldenBellAnswerWithContext(answerId)
  if (!record) {
    throw new HttpError(404, '채점 답안을 찾을 수 없습니다.')
  }
  if (record.room.teacher_id !== user.id) {
    throw new HttpError(403, '본인이 개설한 수업 방의 답안만 판정할 수 있습니다.')
  }

  const prevCorrect = Boolean(record.answer.is_correct)
  const nextCorrect = body.isCorrect !== undefined ? Boolean(body.isCorrect) : prevCorrect
  const nextApproved =
    body.teacherApproved !== undefined ? Boolean(body.teacherApproved) : true

  const updated = await ctx.repo.updateGoldenBellAnswerVerdict({
    answerId,
    isCorrect: nextCorrect,
    teacherApproved: nextApproved,
  })

  // Adjust student HP automatically if teacher flipped the AI verdict
  let nextHp = record.student.hp
  if (prevCorrect !== nextCorrect) {
    nextHp = nextCorrect
      ? Math.min(3, record.student.hp + 1)
      : Math.max(0, record.student.hp - 1)
    await ctx.repo.updateStudentHp(record.student.id, nextHp)
  }

  ctx.log('golden_bell_verdict_updated', {
    roomId: record.room.id,
    answerId,
    studentId: record.student.id,
    prevCorrect,
    nextCorrect,
    nextHp,
  })

  return {
    answer: mapAnswerPayload(updated),
    studentHp: nextHp,
  }
}

export async function handleStartEmergencyReview(
  user: VerifiedAuthUser,
  roomId: string,
  body: EmergencyReviewRequestBody,
  ctx: Pick<GoldenBellHandlerContext, 'repo' | 'log'>,
) {
  assertTeacherUser(user)
  if (!ctx.repo.getRoomById || !ctx.repo.updateRoomGoldenBellState) {
    throw new HttpError(500, 'Repository does not support emergency review')
  }

  const room = await ctx.repo.getRoomById(roomId)
  if (!room) {
    throw new HttpError(404, '수업 방을 찾을 수 없습니다.')
  }
  if (room.teacher_id !== user.id) {
    throw new HttpError(403, '본인이 개설한 수업 방에서만 긴급 보충을 시작할 수 있습니다.')
  }

  const durationSec = Math.max(15, Math.min(300, Math.floor(body.durationSec ?? 60)))
  const emergencyEndsAt = new Date(Date.now() + durationSec * 1000).toISOString()

  const existingQuestion = (room.current_question as RoomQuestion | null) ?? {
    id: 'emergency_review',
    type: '서술형 인과 추론' as QuestionType,
    text: room.topic,
    rubric: '',
    issuedAt: new Date().toISOString(),
  }

  const nextQuestion: RoomQuestion = {
    ...existingQuestion,
    emergencyEndsAt,
  }

  await ctx.repo.updateRoomGoldenBellState({
    roomId,
    status: 'EMERGENCY_REVIEW',
    currentQuestion: nextQuestion,
  })

  ctx.log('emergency_review_started', {
    roomId,
    durationSec,
    emergencyEndsAt,
  })

  return {
    status: 'EMERGENCY_REVIEW' as const,
    emergencyEndsAt,
    durationSec,
    currentQuestion: nextQuestion,
  }
}
