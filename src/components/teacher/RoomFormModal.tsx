import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { EyeOff, Loader2, Plus, Sparkles, X } from 'lucide-react'

interface RoomFormModalProps {
  mode: 'create' | 'edit'
  initialTopic?: string
  initialKeywords?: string[]
  isSaving: boolean
  onClose: () => void
  onSubmit: (payload: { topic: string; hiddenKeywords: string[] }) => Promise<void>
}

const PRESET_UNITS = [
  {
    topic: '조선 후기 상품 화폐 경제의 발달',
    keywords: ['대동법', '균역법', '상평통보', '모내기법', '공인'],
  },
  {
    topic: '병자호란과 인조반정',
    keywords: ['광해군', '중립 외교', '인조반정', '친명배금', '남한산성'],
  },
  {
    topic: '흥선 대원군의 개혁 정책과 통상 수교 거부',
    keywords: ['경복궁 중건', '호포제', '서원 철폐', '병인양요', '척화비'],
  },
]

export function RoomFormModal({
  mode,
  initialTopic = '',
  initialKeywords = [],
  isSaving,
  onClose,
  onSubmit,
}: RoomFormModalProps) {
  const [topic, setTopic] = useState(initialTopic)
  const [keywords, setKeywords] = useState<string[]>(initialKeywords)
  const [keywordInput, setKeywordInput] = useState('')
  const [error, setError] = useState<string | null>(null)

  const addKeywordTokens = (raw: string) => {
    const tokens = raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)

    if (tokens.length === 0) return
    setKeywords((prev) => {
      const next = [...prev]
      for (const token of tokens) {
        if (!next.includes(token) && next.length < 20) {
          next.push(token)
        }
      }
      return next
    })
    setKeywordInput('')
  }

  const handleKeywordKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addKeywordTokens(keywordInput)
    }
  }

  const removeKeyword = (target: string) => {
    setKeywords((prev) => prev.filter((k) => k !== target))
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSaving) return

    const finalKeywords = keywordInput.trim()
      ? Array.from(
          new Set([
            ...keywords,
            ...keywordInput
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean),
          ]),
        )
      : keywords

    const trimmedTopic = topic.trim()
    if (trimmedTopic.length < 2) {
      setError('학습 주제를 2자 이상 입력해 주세요.')
      return
    }

    setError(null)
    try {
      await onSubmit({ topic: trimmedTopic, hiddenKeywords: finalKeywords })
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-extrabold text-slate-900">
              {mode === 'create' ? '새 수업 방 개설' : '수업 주제 및 비공개 키워드 수정'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {mode === 'create' && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500">빠른 단원 예시 불러오기</p>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_UNITS.map((preset) => (
                  <button
                    key={preset.topic}
                    type="button"
                    onClick={() => {
                      setTopic(preset.topic)
                      setKeywords(preset.keywords)
                    }}
                    className="text-xs px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-medium transition-colors cursor-pointer"
                  >
                    {preset.topic}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="room-topic" className="block text-xs font-bold text-slate-700 mb-1.5">
              학습 주제 (단원명)
            </label>
            <input
              id="room-topic"
              type="text"
              maxLength={120}
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="예: 조선 후기 상품 화폐 경제의 발달"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="hidden-keyword-input" className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <EyeOff className="w-3.5 h-3.5 text-amber-600" />
              비공개 핵심 성취기준 키워드 ({keywords.length}/20)
            </label>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              학생 화면에는 절대 노출되지 않으며, 학생이 빠뜨린 개념을 역켓몬이 호기심 어린 꼬리
              질문으로 자연스럽게 유도할 때만 사용됩니다.
            </p>

            <div className="flex gap-2">
              <input
                id="hidden-keyword-input"
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onKeyDown={handleKeywordKeyDown}
                placeholder="키워드 입력 후 Enter 또는 쉼표(,)로 추가 (예: 대동법, 균역법)"
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => addKeywordTokens(keywordInput)}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                추가
              </button>
            </div>

            {keywords.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {keywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200"
                  >
                    {kw}
                    <button
                      type="button"
                      onClick={() => removeKeyword(kw)}
                      className="text-amber-600 hover:text-amber-900 cursor-pointer"
                      aria-label={`${kw} 삭제`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {mode === 'create' ? '6자리 방 코드 발급 및 개설' : '변경 사항 저장'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
