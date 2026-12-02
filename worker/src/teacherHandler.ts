import { HttpError } from './chatHandler.ts'
import type { YeokketmonRepository } from './supabase.ts'
import type {
  CreateRoomRequestBody,
  RoomStatus,
  StudentRow,
  UpdateRoomRequestBody,
  VerifiedAuthUser,
} from './types.ts'

// Unambiguous uppercase alphabet (excludes 0/O/1/I for classroom whiteboard clarity)
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const VALID_STATUSES = new Set<RoomStatus>(['TEACHING', 'GOLDEN_BELL', 'EMERGENCY_REVIEW', 'FINISHED'])

export interface TeacherHandlerContext {
  repo: YeokketmonRepository
  log: (event: string, data?: Record<string, unknown>) => void
}

export function generateRoomCode(): string {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  let code = ''
  for (let i = 0; i < 6; i += 1) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length]
  }
  return code
}

export function sanitizeHiddenKeywords(input?: string[]): string[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of input) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    result.push(trimmed.slice(0, 40))
    if (result.length >= 20) break
  }
  return result
}

function assertTeacherUser(user: VerifiedAuthUser) {
  if (user.isAnonymous) {
    throw new HttpError(403, '교사 계정으로 로그인해야 이용할 수 있는 기능입니다.')
  }
}

function mapStudentMonitorItem(student: StudentRow) {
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
    createdAt: student.created_at,
  }
}

export async function handleListTeacherRooms(
  user: VerifiedAuthUser,
  ctx: TeacherHandlerContext,
) {
  assertTeacherUser(user)
  if (!ctx.repo.listTeacherRooms) {
    throw new HttpError(500, 'Repository does not support listTeacherRooms')
  }
  const rooms = await ctx.repo.listTeacherRooms(user.id)
  return { rooms }
}

export async function handleCreateTeacherRoom(
  user: VerifiedAuthUser,
  body: CreateRoomRequestBody,
  ctx: TeacherHandlerContext,
) {
  assertTeacherUser(user)
  if (!ctx.repo.createTeacherRoom) {
    throw new HttpError(500, 'Repository does not support createTeacherRoom')
  }

  const topic = body.topic?.trim()
  if (!topic || topic.length < 2) {
    throw new HttpError(400, '학습 주제를 2자 이상 입력해 주세요.')
  }
  if (topic.length > 120) {
    throw new HttpError(400, '학습 주제는 120자 이내로 입력해 주세요.')
  }

  const hiddenKeywords = sanitizeHiddenKeywords(body.hiddenKeywords)

  let uniqueCode = ''
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateRoomCode()
    const existing = await ctx.repo.findRoomByCode(candidate)
    if (!existing) {
      uniqueCode = candidate
      break
    }
  }
  if (!uniqueCode) {
    throw new HttpError(503, '방 코드 생성에 실패했습니다. 잠시 후 다시 시도해 주세요.')
  }

  const room = await ctx.repo.createTeacherRoom({
    teacherId: user.id,
    roomCode: uniqueCode,
    topic,
    hiddenKeywords,
  })

  ctx.log('teacher_room_created', {
    teacherId: user.id,
    roomId: room.id,
    roomCode: room.roomCode,
    keywordCount: hiddenKeywords.length,
  })

  return { room }
}

export async function handleUpdateTeacherRoom(
  user: VerifiedAuthUser,
  roomId: string,
  body: UpdateRoomRequestBody,
  ctx: TeacherHandlerContext,
) {
  assertTeacherUser(user)
  if (!ctx.repo.getRoomById || !ctx.repo.updateTeacherRoom) {
    throw new HttpError(500, 'Repository does not support room updates')
  }

  const existing = await ctx.repo.getRoomById(roomId)
  if (!existing) {
    throw new HttpError(404, '수업 방을 찾을 수 없습니다.')
  }
  if (existing.teacher_id !== user.id) {
    throw new HttpError(403, '본인이 개설한 수업 방만 수정할 수 있습니다.')
  }

  const topic = body.topic !== undefined ? body.topic.trim() : undefined
  if (topic !== undefined && (topic.length < 2 || topic.length > 120)) {
    throw new HttpError(400, '학습 주제는 2~120자 사이로 입력해 주세요.')
  }

  if (body.status !== undefined && !VALID_STATUSES.has(body.status)) {
    throw new HttpError(400, '유효하지 않은 수업 방 상태입니다.')
  }

  const hiddenKeywords =
    body.hiddenKeywords !== undefined ? sanitizeHiddenKeywords(body.hiddenKeywords) : undefined

  const room = await ctx.repo.updateTeacherRoom({
    roomId,
    topic,
    hiddenKeywords,
    status: body.status,
  })

  ctx.log('teacher_room_updated', {
    teacherId: user.id,
    roomId: room.id,
    status: room.status,
  })

  return { room }
}

export async function handleListRoomStudents(
  user: VerifiedAuthUser,
  roomId: string,
  ctx: TeacherHandlerContext,
) {
  assertTeacherUser(user)
  if (!ctx.repo.getRoomById || !ctx.repo.listRoomStudents) {
    throw new HttpError(500, 'Repository does not support listRoomStudents')
  }

  const room = await ctx.repo.getRoomById(roomId)
  if (!room) {
    throw new HttpError(404, '수업 방을 찾을 수 없습니다.')
  }
  if (room.teacher_id !== user.id) {
    throw new HttpError(403, '본인이 개설한 수업 방의 학생만 조회할 수 있습니다.')
  }

  const students = await ctx.repo.listRoomStudents(roomId)
  return {
    students: students.map(mapStudentMonitorItem),
  }
}

export async function handleGetStudentLogs(
  user: VerifiedAuthUser,
  studentId: string,
  ctx: TeacherHandlerContext,
) {
  assertTeacherUser(user)
  const record = await ctx.repo.getStudentWithRoom(studentId)
  if (!record) {
    throw new HttpError(404, '학생 정보를 찾을 수 없습니다.')
  }
  if (record.room.teacher_id !== user.id) {
    throw new HttpError(403, '본인이 개설한 수업 방의 대화 로그만 열람할 수 있습니다.')
  }

  const chatLogs = await ctx.repo.getRecentChatLogs(studentId, 100)
  return {
    student: mapStudentMonitorItem(record.student),
    chatLogs: chatLogs.map((log) => ({
      id: log.id,
      role: log.role,
      content: log.content,
      createdAt: log.created_at,
    })),
  }
}
