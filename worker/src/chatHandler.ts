import type { GeminiClient } from './gemini.ts'
import type { YeokketmonRepository } from './supabase.ts'
import type {
  ChatLogRow,
  ChatRequestBody,
  FlushDexRequestBody,
  JoinRoomRequestBody,
  KnowledgeDexItem,
  SafeRoomPayload,
  StudentRow,
} from './types.ts'

export class HttpError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface HandlerContext {
  repo: YeokketmonRepository
  gemini: GeminiClient
  scheduleBackground: (promise: Promise<unknown>) => void
  log: (event: string, data?: Record<string, unknown>) => void
  logError: (event: string, error: unknown, data?: Record<string, unknown>) => void
}

function toSafeRoomPayload(room: {
  id: string
  room_code: string
  topic: string
  status: SafeRoomPayload['status']
  current_question: Record<string, unknown> | null
}): SafeRoomPayload {
  return {
    id: room.id,
    roomCode: room.room_code,
    topic: room.topic,
    status: room.status,
    currentQuestion: room.current_question,
  }
}

function toClientStudent(student: StudentRow) {
  return {
    studentId: student.id,
    roomId: student.room_id,
    studentName: student.student_name,
    agentName: student.agent_name,
    hp: student.hp,
    maxHp: 3,
    turnCount: student.turn_count,
    selfCorrectionCount: student.self_correction_count,
    knowledgeDex: Array.isArray(student.knowledge_dex) ? student.knowledge_dex : [],
  }
}

export async function handleJoinRoom(
  authUserId: string,
  body: JoinRoomRequestBody,
  ctx: HandlerContext,
) {
  const roomCode = body.roomCode?.trim().toUpperCase()
  const studentName = body.studentName?.trim()
  const agentName = body.agentName?.trim()

  if (!roomCode || roomCode.length !== 6) {
    throw new HttpError(400, '6자리 방 코드를 입력해 주세요.')
  }
  if (!studentName || !agentName) {
    throw new HttpError(400, '학생 이름과 역켓몬 이름을 모두 입력해 주세요.')
  }

  const room = await ctx.repo.findRoomByCode(roomCode)
  if (!room) {
    throw new HttpError(404, `방 코드(${roomCode})를 찾을 수 없습니다.`)
  }
  if (room.status === 'FINISHED') {
    throw new HttpError(409, '이미 종료된 수업 방입니다.')
  }

  const student = await ctx.repo.findOrCreateStudent({
    roomId: room.id,
    authUserId,
    studentName,
    agentName,
  })

  const chatLogs = await ctx.repo.getRecentChatLogs(student.id, 40)

  ctx.log('room_joined', {
    roomId: room.id,
    roomCode: room.room_code,
    studentId: student.id,
  })

  return {
    room: toSafeRoomPayload(room),
    student: toClientStudent(student),
    chatLogs: chatLogs.map((log) => ({
      id: log.id,
      role: log.role,
      content: log.content,
      createdAt: log.created_at,
    })),
  }
}

export async function handleChatTurn(
  authUserId: string,
  body: ChatRequestBody,
  ctx: HandlerContext,
) {
  const studentId = body.studentId?.trim()
  const userMessage = body.userMessage?.trim()

  if (!studentId || !userMessage) {
    throw new HttpError(400, 'studentId와 userMessage는 필수입니다.')
  }
  if (userMessage.length > 2000) {
    throw new HttpError(400, '메시지는 2000자 이내로 입력해 주세요.')
  }

  const record = await ctx.repo.getStudentWithRoom(studentId)
  if (!record) {
    throw new HttpError(404, '학생 정보를 찾을 수 없습니다.')
  }

  const { student, room } = record
  if (student.auth_user_id !== authUserId) {
    throw new HttpError(403, '본인의 역켓몬에게만 대화할 수 있습니다.')
  }
  if (room.status === 'GOLDEN_BELL' || room.status === 'FINISHED') {
    throw new HttpError(409, '현재는 구술 학습을 진행할 수 없는 상태입니다.')
  }

  // 1. 최근 10턴(user+model 최대 20행) 및 비공개 키워드 조회
  const [recentLogs, hiddenKeywords] = await Promise.all([
    ctx.repo.getRecentChatLogs(student.id, 20),
    ctx.repo.getRoomHiddenKeywords(room),
  ])

  // 2. Gemini API 호출 (호기심 많은 백지 학습자)
  const reply = await ctx.gemini.generateChatReply({
    topic: room.topic,
    agentName: student.agent_name,
    hiddenKeywords,
    recentLogs,
    userMessage,
  })

  // 3. chat_logs 저장 및 turn_count 1 증가
  const insertedLogs = await ctx.repo.insertChatTurn(student.id, userMessage, reply)
  const nextTurnCount = student.turn_count + 1
  await ctx.repo.updateStudentTurnCount(student.id, nextTurnCount)

  // 4. 3턴 주기(turn_count % 3 === 0)로 백그라운드 비동기 지식 도감 추출 실행
  const shouldExtractDex = nextTurnCount % 3 === 0
  if (shouldExtractDex) {
    const existingDex: KnowledgeDexItem[] = Array.isArray(student.knowledge_dex)
      ? student.knowledge_dex
      : []

    const combinedRecentLogs: ChatLogRow[] = [
      ...recentLogs.slice(-10),
      ...insertedLogs,
    ]

    const extractionJob = (async () => {
      try {
        const extracted = await ctx.gemini.extractKnowledgeDex({
          existingDex,
          recentLogs: combinedRecentLogs,
        })

        await ctx.repo.updateStudentKnowledgeDex({
          studentId: student.id,
          knowledgeDex: extracted.items,
          nextSelfCorrectionCount: student.self_correction_count + extracted.selfCorrectionDelta,
        })

        ctx.log('knowledge_dex_updated', {
          studentId: student.id,
          turnCount: nextTurnCount,
          conceptCount: extracted.items.length,
          selfCorrectionDelta: extracted.selfCorrectionDelta,
        })
      } catch (err) {
        ctx.logError('knowledge_dex_extraction_failed', err, {
          studentId: student.id,
          turnCount: nextTurnCount,
        })
      }
    })()

    ctx.scheduleBackground(extractionJob)
  }

  return {
    reply,
    nextTurnCount,
    dexExtractionScheduled: shouldExtractDex,
  }
}

export async function handleFlushDex(
  authUserId: string,
  body: FlushDexRequestBody,
  ctx: HandlerContext,
) {
  const studentId = body.studentId?.trim()
  if (!studentId) {
    throw new HttpError(400, 'studentId는 필수입니다.')
  }

  const record = await ctx.repo.getStudentWithRoom(studentId)
  if (!record) {
    throw new HttpError(404, '학생 정보를 찾을 수 없습니다.')
  }

  const { student } = record
  if (student.auth_user_id !== authUserId) {
    throw new HttpError(403, '본인의 지식 도감만 정리할 수 있습니다.')
  }

  const existingDex: KnowledgeDexItem[] = Array.isArray(student.knowledge_dex)
    ? student.knowledge_dex
    : []
  const recentLogs = await ctx.repo.getRecentChatLogs(student.id, 12)

  const extracted = await ctx.gemini.extractKnowledgeDex({
    existingDex,
    recentLogs,
  })

  const nextSelfCorrectionCount = student.self_correction_count + extracted.selfCorrectionDelta
  await ctx.repo.updateStudentKnowledgeDex({
    studentId: student.id,
    knowledgeDex: extracted.items,
    nextSelfCorrectionCount,
  })

  ctx.log('knowledge_dex_flushed', {
    studentId: student.id,
    conceptCount: extracted.items.length,
    selfCorrectionDelta: extracted.selfCorrectionDelta,
  })

  return {
    updatedKnowledgeDex: extracted.items,
    selfCorrectionDelta: extracted.selfCorrectionDelta,
    selfCorrectionCount: nextSelfCorrectionCount,
  }
}
