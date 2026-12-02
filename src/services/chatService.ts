import type {
  ChatTurnRequest,
  ChatTurnResponse,
  KnowledgeCategory,
  KnowledgeDexItem,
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
 * Phase 1 로컬 테스트용 Mock 어댑터.
 * Phase 2에서 Cloudflare Workers `POST /api/chat` 호출로 교체한다.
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

    // 명세서 5장 규칙: 3턴마다(또는 자가 수정 발화 시 즉시) 지식 도감 갱신 시뮬레이션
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
