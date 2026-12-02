import {
  buildChatSystemPrompt,
  buildKnowledgeDexExtractorPrompt,
  KNOWLEDGE_DEX_RESPONSE_SCHEMA,
} from './prompts.ts'
import type {
  ChatLogRow,
  DexExtractionResult,
  KnowledgeCategory,
  KnowledgeDexItem,
} from './types.ts'

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
const VALID_CATEGORIES = new Set<KnowledgeCategory>(['배경', '인물', '사건', '전개', '결과/의의'])

interface GeminiCandidateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>
    }
  }>
  error?: {
    code?: number
    message?: string
  }
}

export interface GeminiClient {
  generateChatReply(params: {
    topic: string
    agentName: string
    hiddenKeywords: string[]
    recentLogs: ChatLogRow[]
    userMessage: string
  }): Promise<string>
  extractKnowledgeDex(params: {
    existingDex: KnowledgeDexItem[]
    recentLogs: ChatLogRow[]
  }): Promise<DexExtractionResult>
}

function extractTextFromGemini(payload: GeminiCandidateResponse): string {
  const parts = payload.candidates?.[0]?.content?.parts ?? []
  return parts
    .map((p) => p.text ?? '')
    .join('')
    .trim()
}

export function sanitizeDexExtraction(
  rawJsonText: string,
  fallbackExistingDex: KnowledgeDexItem[],
): DexExtractionResult {
  const parsed = JSON.parse(rawJsonText) as {
    items?: Array<Partial<KnowledgeDexItem>>
    selfCorrectionDelta?: number
  }

  if (!Array.isArray(parsed.items)) {
    return { items: fallbackExistingDex, selfCorrectionDelta: 0 }
  }

  const now = new Date().toISOString()
  const sanitizedItems: KnowledgeDexItem[] = []

  for (let i = 0; i < parsed.items.length; i += 1) {
    const raw = parsed.items[i]
    const title = typeof raw.title === 'string' ? raw.title.trim() : ''
    const summary = typeof raw.summary === 'string' ? raw.summary.trim() : ''
    const sourceQuote = typeof raw.sourceQuote === 'string' ? raw.sourceQuote.trim() : ''
    if (!title || !summary || !sourceQuote) continue

    const category: KnowledgeCategory =
      typeof raw.category === 'string' && VALID_CATEGORIES.has(raw.category as KnowledgeCategory)
        ? (raw.category as KnowledgeCategory)
        : '사건'

    const conceptId =
      typeof raw.conceptId === 'string' && raw.conceptId.trim()
        ? raw.conceptId.trim()
        : `c_${String(sanitizedItems.length + 1).padStart(2, '0')}`

    sanitizedItems.push({
      conceptId,
      category,
      title,
      summary,
      sourceQuote,
      isCorrected: Boolean(raw.isCorrected),
      updatedAt: now,
    })
  }

  const rawDelta =
    typeof parsed.selfCorrectionDelta === 'number' && Number.isFinite(parsed.selfCorrectionDelta)
      ? Math.max(0, Math.floor(parsed.selfCorrectionDelta))
      : 0

  return {
    items: sanitizedItems.length > 0 ? sanitizedItems : fallbackExistingDex,
    selfCorrectionDelta: rawDelta,
  }
}

export function createGeminiClient(options: {
  apiKey: string
  chatModel: string
  dexModel: string
  fetchImpl?: typeof fetch
}): GeminiClient {
  const fetchFn = options.fetchImpl ?? fetch

  async function callGenerateContent(model: string, body: Record<string, unknown>): Promise<string> {
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`
    const response = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': options.apiKey,
      },
      body: JSON.stringify(body),
    })

    const data = (await response.json()) as GeminiCandidateResponse
    if (!response.ok) {
      throw new Error(
        `Gemini API error (${response.status}): ${data.error?.message ?? 'Unknown error'}`,
      )
    }

    const text = extractTextFromGemini(data)
    if (!text) {
      throw new Error('Gemini API returned an empty candidate response')
    }
    return text
  }

  return {
    async generateChatReply({ topic, agentName, hiddenKeywords, recentLogs, userMessage }) {
      const systemPrompt = buildChatSystemPrompt({ topic, agentName, hiddenKeywords })
      const contents = [
        ...recentLogs.map((log) => ({
          role: log.role === 'user' ? 'user' : 'model',
          parts: [{ text: log.content }],
        })),
        {
          role: 'user',
          parts: [{ text: userMessage }],
        },
      ]

      return callGenerateContent(options.chatModel, {
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 320,
        },
      })
    },

    async extractKnowledgeDex({ existingDex, recentLogs }) {
      const userLogs = recentLogs.filter((log) => log.role === 'user')
      if (userLogs.length === 0) {
        return { items: existingDex, selfCorrectionDelta: 0 }
      }

      const systemPrompt = buildKnowledgeDexExtractorPrompt(existingDex)
      const transcriptText = recentLogs
        .map((log) => `${log.role === 'user' ? '[학생(user)]' : '[역켓몬(model)]'} ${log.content}`)
        .join('\n')

      const rawJson = await callGenerateContent(options.dexModel, {
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `아래 최근 대화를 분석해 학생(user)이 말한 내용만으로 지식 도감 JSON을 업데이트하세요.\n\n${transcriptText}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: KNOWLEDGE_DEX_RESPONSE_SCHEMA,
        },
      })

      return sanitizeDexExtraction(rawJson, existingDex)
    },
  }
}
