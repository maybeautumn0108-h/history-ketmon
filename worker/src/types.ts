export type RoomStatus = 'TEACHING' | 'GOLDEN_BELL' | 'EMERGENCY_REVIEW' | 'FINISHED'

export type KnowledgeCategory = '배경' | '인물' | '사건' | '전개' | '결과/의의'

export interface KnowledgeDexItem {
  conceptId: string
  category: KnowledgeCategory
  title: string
  summary: string
  sourceQuote: string
  isCorrected?: boolean
  updatedAt: string
}

export type ChatRole = 'user' | 'model'

export interface ChatLogRow {
  id: string
  student_id: string
  role: ChatRole
  content: string
  created_at: string
}

export interface RoomRow {
  id: string
  room_code: string
  teacher_id: string | null
  topic: string
  hidden_keywords: string[]
  status: RoomStatus
  current_question: Record<string, unknown> | null
  created_at: string
}

export interface StudentRow {
  id: string
  room_id: string
  auth_user_id: string
  student_name: string
  agent_name: string
  hp: number
  turn_count: number
  self_correction_count: number
  knowledge_dex: KnowledgeDexItem[]
  created_at: string
}

export interface SafeRoomPayload {
  id: string
  roomCode: string
  topic: string
  status: RoomStatus
  currentQuestion: Record<string, unknown> | null
}

export interface JoinRoomRequestBody {
  roomCode: string
  studentName: string
  agentName: string
}

export interface ChatRequestBody {
  studentId: string
  userMessage: string
}

export interface FlushDexRequestBody {
  studentId: string
}

export interface DexExtractionResult {
  items: KnowledgeDexItem[]
  selfCorrectionDelta: number
}

export interface VerifiedAuthUser {
  id: string
  email: string | null
  isAnonymous: boolean
}

export interface TeacherRoomPayload {
  id: string
  roomCode: string
  topic: string
  hiddenKeywords: string[]
  status: RoomStatus
  currentQuestion: Record<string, unknown> | null
  studentCount: number
  createdAt: string
}

export interface CreateRoomRequestBody {
  topic: string
  hiddenKeywords?: string[]
}

export interface UpdateRoomRequestBody {
  topic?: string
  hiddenKeywords?: string[]
  status?: RoomStatus
}
