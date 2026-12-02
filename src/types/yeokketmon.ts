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

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  createdAt: string
}

export type AgentMood = 'idle' | 'listening' | 'thinking' | 'speaking'

export interface StudentSession {
  studentId: string
  roomId?: string
  roomCode: string
  topic: string
  studentName: string
  agentName: string
  hp: number
  maxHp: number
  turnCount: number
  selfCorrectionCount: number
  status: RoomStatus
  currentQuestion?: RoomQuestion | null
  knowledgeDex: KnowledgeDexItem[]
  mode?: 'mock' | 'live'
}

export interface ChatTurnRequest {
  studentId: string
  agentName: string
  userMessage: string
  turnCount: number
  recentUserMessages: string[]
  existingKnowledgeDex: KnowledgeDexItem[]
}

export interface ChatTurnResponse {
  reply: string
  nextTurnCount: number
  dexUpdated: boolean
  updatedKnowledgeDex: KnowledgeDexItem[]
  selfCorrectionDelta: number
}

export type QuestionType = '단답형' | '사료 해석형' | '서술형 인과 추론'

export interface RoomQuestion {
  id: string
  type: QuestionType
  text: string
  rubric: string
  timeLimitSec?: number
  issuedAt: string
  emergencyEndsAt?: string | null
}

export interface GoldenBellAnswer {
  id: string
  roomId: string
  studentId: string
  questionId: string
  agentAnswer: string
  evidenceQuote: string
  isCorrect: boolean
  aiFeedback: string
  teacherApproved: boolean
  createdAt: string
}

export interface TeacherUser {
  id: string
  email: string
}

export interface TeacherRoom {
  id: string
  roomCode: string
  topic: string
  hiddenKeywords: string[]
  status: RoomStatus
  currentQuestion: RoomQuestion | null
  studentCount: number
  createdAt: string
}

export interface MonitoredStudent {
  studentId: string
  roomId: string
  studentName: string
  agentName: string
  hp: number
  maxHp: number
  turnCount: number
  selfCorrectionCount: number
  knowledgeDex: KnowledgeDexItem[]
  createdAt: string
}
