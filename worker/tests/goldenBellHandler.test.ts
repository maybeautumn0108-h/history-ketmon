import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { HttpError } from '../src/chatHandler.ts'
import type { GeminiClient } from '../src/gemini.ts'
import {
  handleEvaluateGoldenBell,
  handleStartEmergencyReview,
  handleUpdateAnswerVerdict,
} from '../src/goldenBellHandler.ts'
import { UNKNOWN_KNOWLEDGE_ANSWER } from '../src/prompts.ts'
import type { YeokketmonRepository } from '../src/supabase.ts'
import type { GoldenBellAnswerRow, RoomRow, StudentRow, VerifiedAuthUser } from '../src/types.ts'

const teacherA: VerifiedAuthUser = { id: 'teacher-a', email: 'a@school.kr', isAnonymous: false }
const teacherB: VerifiedAuthUser = { id: 'teacher-b', email: 'b@school.kr', isAnonymous: false }
const anonStudent: VerifiedAuthUser = { id: 'anon-1', email: null, isAnonymous: true }

function createGoldenBellDeps() {
  const room: RoomRow = {
    id: 'room-1',
    room_code: 'GB1234',
    teacher_id: teacherA.id,
    topic: '조선 후기 상품 화폐 경제의 발달',
    hidden_keywords: ['대동법', '상평통보'],
    status: 'TEACHING',
    current_question: null,
    created_at: new Date().toISOString(),
  }

  const students: StudentRow[] = [
    {
      id: 'stu-1',
      room_id: room.id,
      auth_user_id: 'anon-1',
      student_name: '20301 김철수',
      agent_name: '역사알이',
      hp: 3,
      turn_count: 6,
      self_correction_count: 1,
      knowledge_dex: [
        {
          conceptId: 'c_01',
          category: '전개',
          title: '대동법과 공인의 등장',
          summary: '특산물 대신 쌀이나 동전으로 세금을 내는 대동법이 시행되어 공인이 활약했다.',
          sourceQuote: '대동법은 특산물 대신 쌀로 내는 제도고 그래서 공인이 등장했어.',
          isCorrected: false,
          updatedAt: new Date().toISOString(),
        },
      ],
      created_at: new Date().toISOString(),
    },
    {
      id: 'stu-2',
      room_id: room.id,
      auth_user_id: 'anon-2',
      student_name: '20302 이영희',
      agent_name: '백지몬',
      hp: 3,
      turn_count: 1,
      self_correction_count: 0,
      knowledge_dex: [],
      created_at: new Date().toISOString(),
    },
  ]

  const answers: GoldenBellAnswerRow[] = []
  let chatLogsQueried = false

  const repo: YeokketmonRepository = {
    async verifyAuthUserId() {
      return null
    },
    async findRoomByCode() {
      return room
    },
    async getRoomById(id) {
      return id === room.id ? room : null
    },
    async getRoomHiddenKeywords() {
      return []
    },
    async findOrCreateStudent() {
      throw new Error('unused')
    },
    async getStudentWithRoom() {
      return null
    },
    async getRecentChatLogs() {
      // Must NEVER be called during Golden Bell evaluation (Strict Knowledge Isolation!)
      chatLogsQueried = true
      return []
    },
    async insertChatTurn() {
      return []
    },
    async updateStudentTurnCount() {},
    async updateStudentKnowledgeDex() {},
    async listRoomStudents(roomId) {
      return roomId === room.id ? students : []
    },
    async updateRoomGoldenBellState({ status, currentQuestion }) {
      room.status = status
      room.current_question = currentQuestion as unknown as Record<string, unknown> | null
    },
    async upsertGoldenBellAnswers(rows) {
      const saved: GoldenBellAnswerRow[] = []
      for (const r of rows) {
        const existingIdx = answers.findIndex(
          (a) =>
            a.room_id === r.room_id &&
            a.student_id === r.student_id &&
            a.question_id === r.question_id,
        )
        const record: GoldenBellAnswerRow = {
          id: existingIdx >= 0 ? answers[existingIdx].id : `ans-${answers.length + 1}`,
          ...r,
          created_at: new Date().toISOString(),
        }
        if (existingIdx >= 0) {
          answers[existingIdx] = record
        } else {
          answers.push(record)
        }
        saved.push(record)
      }
      return saved
    },
    async listRoomGoldenBellAnswers(roomId, questionId) {
      return answers.filter(
        (a) => a.room_id === roomId && (!questionId || a.question_id === questionId),
      )
    },
    async getGoldenBellAnswerWithContext(answerId) {
      const answer = answers.find((a) => a.id === answerId)
      if (!answer) return null
      const student = students.find((s) => s.id === answer.student_id)!
      return { answer, room, student }
    },
    async updateGoldenBellAnswerVerdict({ answerId, isCorrect, teacherApproved }) {
      const answer = answers.find((a) => a.id === answerId)!
      answer.is_correct = isCorrect
      answer.teacher_approved = teacherApproved
      return answer
    },
    async updateStudentHp(studentId, nextHp) {
      const student = students.find((s) => s.id === studentId)!
      student.hp = nextHp
    },
  }

  const gemini: GeminiClient = {
    async generateChatReply() {
      return ''
    },
    async extractKnowledgeDex() {
      return { items: [], selfCorrectionDelta: 0 }
    },
    async solveGoldenBellQuestion({ knowledgeDex }) {
      if (knowledgeDex.length === 0) {
        return { agentAnswer: UNKNOWN_KNOWLEDGE_ANSWER, evidenceQuote: '' }
      }
      return {
        agentAnswer: '대동법으로 특산물 대신 쌀을 내게 되어 공인이 등장했습니다.',
        evidenceQuote: knowledgeDex[0].sourceQuote,
      }
    },
    async gradeGoldenBellAnswer({ agentAnswer }) {
      const ok = agentAnswer.includes('대동법') && agentAnswer.includes('공인')
      return {
        isCorrect: ok,
        aiFeedback: ok ? '핵심 개념(대동법, 공인)을 정확히 설명했습니다.' : '지식 도감 근거가 부족합니다.',
      }
    },
  }

  return {
    room,
    students,
    answers,
    wasChatLogsQueried: () => chatLogsQueried,
    ctx: { repo, gemini, log: () => {}, logError: () => {} },
  }
}

describe('Phase 4 Golden Bell Strict RAG Evaluation & Verdict Override', () => {
  it('enforces Strict Knowledge Isolation (never reads chat_logs) and deducts HP only for wrong answers', async () => {
    const deps = createGoldenBellDeps()
    const result = await handleEvaluateGoldenBell(
      teacherA,
      {
        roomId: 'room-1',
        questionId: 'q_01',
        questionType: '서술형 인과 추론',
        questionText: '대동법 시행 이후 상품 유통이 활발해진 이유를 설명하시오.',
        rubric: '대동법으로 공인이 등장해 물품을 대량 구매하면서 상품 유통이 활발해졌음이 포함되어야 함.',
      },
      deps.ctx,
    )

    assert.equal(deps.wasChatLogsQueried(), false)
    assert.equal(deps.room.status, 'GOLDEN_BELL')
    assert.equal(result.evaluatedCount, 2)

    const ans1 = result.answers.find((a) => a.studentId === 'stu-1')!
    const ans2 = result.answers.find((a) => a.studentId === 'stu-2')!

    assert.equal(ans1.isCorrect, true)
    assert.equal(ans1.evidenceQuote, '대동법은 특산물 대신 쌀로 내는 제도고 그래서 공인이 등장했어.')
    assert.equal(deps.students[0].hp, 3)

    assert.equal(ans2.isCorrect, false)
    assert.equal(ans2.agentAnswer, UNKNOWN_KNOWLEDGE_ANSWER)
    assert.equal(deps.students[1].hp, 2) // 3 -> 2 HP deducted!
  })

  it('restores or deducts HP automatically when teacher overrides verdict', async () => {
    const deps = createGoldenBellDeps()
    const evalRes = await handleEvaluateGoldenBell(
      teacherA,
      {
        roomId: 'room-1',
        questionId: 'q_02',
        questionText: '대동법과 공인의 관계를 쓰시오.',
        rubric: '대동법과 공인 언급',
      },
      deps.ctx,
    )

    const wrongAns = evalRes.answers.find((a) => a.studentId === 'stu-2')!
    assert.equal(deps.students[1].hp, 2)

    // Teacher overturns wrong -> correct: HP should restore 2 -> 3
    const overturned = await handleUpdateAnswerVerdict(
      teacherA,
      wrongAns.id,
      { isCorrect: true, teacherApproved: true },
      deps.ctx,
    )
    assert.equal(overturned.answer.isCorrect, true)
    assert.equal(overturned.answer.teacherApproved, true)
    assert.equal(overturned.studentHp, 3)
    assert.equal(deps.students[1].hp, 3)

    // Teacher flips back correct -> wrong: HP should deduct 3 -> 2
    const flippedBack = await handleUpdateAnswerVerdict(
      teacherA,
      wrongAns.id,
      { isCorrect: false, teacherApproved: true },
      deps.ctx,
    )
    assert.equal(flippedBack.studentHp, 2)
    assert.equal(deps.students[1].hp, 2)
  })

  it('starts 1-minute emergency review with synchronized end timestamp and enforces teacher ownership', async () => {
    const deps = createGoldenBellDeps()

    await assert.rejects(
      () => handleStartEmergencyReview(anonStudent, 'room-1', { durationSec: 60 }, deps.ctx),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    )
    await assert.rejects(
      () => handleStartEmergencyReview(teacherB, 'room-1', { durationSec: 60 }, deps.ctx),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    )

    const started = await handleStartEmergencyReview(
      teacherA,
      'room-1',
      { durationSec: 60 },
      deps.ctx,
    )
    assert.equal(started.status, 'EMERGENCY_REVIEW')
    assert.equal(deps.room.status, 'EMERGENCY_REVIEW')
    assert.ok(Date.parse(started.emergencyEndsAt) > Date.now() + 40_000)
  })
})
