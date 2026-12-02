import { ensureAnonymousAccessToken, getApiBaseUrl } from '../lib/supabase'
import type {
  ChatMessage,
  ChatTurnRequest,
  ChatTurnResponse,
  KnowledgeCategory,
  KnowledgeDexItem,
  RoomStatus,
} from '../types/yeokketmon'

const CORRECTION_PATTERNS = ['아니', '틀렸', '잘못', '사실은', '고쳐', '수정', '바꿔', '말고']

const FOLLOW_UP_QUESTIONS = [
  '우와, 신기하다! 그런데 왜 그런 일이 일어나게 된 거야?',
  '오~ 그렇구나! 그럼 그 일 때문에 당시 사람들은 어떻게 변했어?',
  '재밌다! 그 사건에서 제일 중요한 인물이나 역할은 누구였어?',
  '아하! 그 다음에는 어떤 일이 이어졌는지 더 들려줄 수 있어?',
  '고마워! 혹시 그 일이 나중에 어떤 결과나 의미를 남겼는지도 알려줘!',
]

function detectCategory(text: string): KnowledgeCategory {
  if (/(때문|배경|원인|이전|계기|불만|정책)/.test(text)) return '배경'
  if (/(왕|장군|신하|서인|동인|광해군|인조|세종|정조|이순신|흥선|사람|백성)/.test(text)) {
    return '인물'
  }
  if (/(결과|의의|영향|변화|끝나|이후|남겼)/.test(text)) return '결과/의의'
  if (/(과정|전개|일어나|싸웠|쳐들어|실시|펼쳤)/.test(text)) return '전개'
  return '사건'
}

function summarizeTitle(text: string): string {
  const cleaned = text
    .replace(/^(아니[야요]?|사실은|그게|음+|어+|저기)[,\s]*/g, '')
    .replace(/[.?!~]+$/g, '')
    .trim()

  if (cleaned.length <= 22) return cleaned || '학생이 설명한 역사 개념'
  return `${cleaned.slice(0, 22).trim()}…`
}

function extractEchoSnippet(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length <= 36) return normalized
  return `${normalized.slice(0, 36).trim()}…`
}

function isCorrectionMessage(text: string): boolean {
  return CORRECTION_PATTERNS.some((keyword) => text.includes(keyword))
}

function buildUpdatedDex(
  existingDex: KnowledgeDexItem[],
  recentUserMessages: string[],
  correctionDetected: boolean,
): { items: KnowledgeDexItem[]; selfCorrectionDelta: number } {
  const latestMessage = recentUserMessages[recentUserMessages.length - 1]?.trim()
  if (!latestMessage) {
    return { items: existingDex, selfCorrectionDelta: 0 }
  }

  const combinedSummary = recentUserMessages
    .map((m) => m.trim())
    .filter(Boolean)
    .join(' ')

  const now = new Date().toISOString()

  if (correctionDetected && existingDex.length > 0) {
    const updated = [...existingDex]
    const lastIdx = updated.length - 1
    updated[lastIdx] = {
      ...updated[lastIdx],
      title: summarizeTitle(latestMessage),
      summary: latestMessage,
      sourceQuote: latestMessage,
      isCorrected: true,
      updatedAt: now,
    }
    return { items: updated, selfCorrectionDelta: 1 }
  }

  const nextNum = existingDex.length + 1
  const newItem: KnowledgeDexItem = {
    conceptId: `c_${String(nextNum).padStart(2, '0')}`,
    category: detectCategory(combinedSummary),
    title: summarizeTitle(latestMessage),
    summary: combinedSummary,
    sourceQuote: latestMessage,
    isCorrected: false,
    updatedAt: now,
  }

  return {
    items: [...existingDex, newItem],
    selfCorrectionDelta: 0,
  }
}

export interface ChatService {
  sendMessage(req: ChatTurnRequest): Promise<ChatTurnResponse>
  flushKnowledgeDex(
    existingDex: KnowledgeDexItem[],
    pendingUserMessages: string[],
  ): Promise<{ updatedKnowledgeDex: KnowledgeDexItem[]; selfCorrectionDelta: number }>
}

/**
 * Phase 1 로컬 체험용 Mock 어댑터 (환경 변수가 비어 있을 때 자동 사용)
 */
export const mockChatService: ChatService = {
  async sendMessage(req: ChatTurnRequest): Promise<ChatTurnResponse> {
    await new Promise((resolve) => setTimeout(resolve, 650))

    const nextTurnCount = req.turnCount + 1
    const correction = isCorrectionMessage(req.userMessage)
    const snippet = extractEchoSnippet(req.userMessage)
    const followUp = FOLLOW_UP_QUESTIONS[(nextTurnCount - 1) % FOLLOW_UP_QUESTIONS.length]

    const reply = correction
      ? `아하! 내가 잘못 기억하고 있었구나. "${snippet}"라고 다시 고쳐서 기억할게! 그럼 ${followUp}`
      : `우와, "${snippet}"라고 기억해 뒀어! 나는 아직 역사를 하나도 몰라서 더 궁금해. ${followUp}`

    const shouldExtract = nextTurnCount % 3 === 0 || (correction && req.existingKnowledgeDex.length > 0)

    if (!shouldExtract) {
      return {
        reply,
        nextTurnCount,
        dexUpdated: false,
        updatedKnowledgeDex: req.existingKnowledgeDex,
        selfCorrectionDelta: 0,
      }
    }

    const { items, selfCorrectionDelta } = buildUpdatedDex(
      req.existingKnowledgeDex,
      req.recentUserMessages,
      correction,
    )

    return {
      reply,
      nextTurnCount,
      dexUpdated: true,
      updatedKnowledgeDex: items,
      selfCorrectionDelta,
    }
  },

  async flushKnowledgeDex(
    existingDex: KnowledgeDexItem[],
    pendingUserMessages: string[],
  ): Promise<{ updatedKnowledgeDex: KnowledgeDexItem[]; selfCorrectionDelta: number }> {
    await new Promise((resolve) => setTimeout(resolve, 350))
    const hasCorrection = pendingUserMessages.some((msg) => isCorrectionMessage(msg))
    const { items, selfCorrectionDelta } = buildUpdatedDex(
      existingDex,
      pendingUserMessages,
      hasCorrection,
    )
    return {
      updatedKnowledgeDex: items,
      selfCorrectionDelta,
    }
  },
}

// ============================================================================
// Phase 2 Live Backend Client (Cloudflare Workers + Supabase Anonymous Auth)
// ============================================================================

export interface LiveJoinRoomResponse {
  room: {
    id: string
    roomCode: string
    topic: string
    status: RoomStatus
    currentQuestion: Record<string, unknown> | null
  }
  student: {
    studentId: string
    roomId: string
    studentName: string
    agentName: string
    hp: number
    maxHp: number
    turnCount: number
    selfCorrectionCount: number
    knowledgeDex: KnowledgeDexItem[]
  }
  chatLogs: ChatMessage[]
}

export interface LiveChatResponse {
  reply: string
  nextTurnCount: number
  dexExtractionScheduled: boolean
}

export interface LiveFlushDexResponse {
  updatedKnowledgeDex: KnowledgeDexItem[]
  selfCorrectionDelta: number
  selfCorrectionCount: number
}

async function workerPost<T>(path: string, body: unknown): Promise<T> {
  const token = await ensureAnonymousAccessToken()
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T
  if (!response.ok) {
    throw new Error(data.error || `API 요청 실패 (${response.status})`)
  }
  return data
}

export const liveBackendService = {
  joinRoom(payload: { roomCode: string; studentName: string; agentName: string }) {
    return workerPost<LiveJoinRoomResponse>('/api/rooms/join', payload)
  },

  sendChat(payload: { studentId: string; userMessage: string }) {
    return workerPost<LiveChatResponse>('/api/chat', payload)
  },

  flushDex(payload: { studentId: string }) {
    return workerPost<LiveFlushDexResponse>('/api/dex/flush', payload)
  },
}
