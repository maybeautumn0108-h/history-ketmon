import { useState } from 'react'
import {
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Quote,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import type { KnowledgeCategory, KnowledgeDexItem } from '../../types/yeokketmon'

interface KnowledgeDexPanelProps {
  agentName: string
  items: KnowledgeDexItem[]
  selfCorrectionCount: number
  pendingTurnsCount: number
  isFlushing: boolean
  onManualFlush: () => void
}

const CATEGORIES: Array<'전체' | KnowledgeCategory> = [
  '전체',
  '배경',
  '인물',
  '사건',
  '전개',
  '결과/의의',
]

const CATEGORY_STYLE: Record<KnowledgeCategory, string> = {
  배경: 'bg-sky-50 text-sky-700 border-sky-200',
  인물: 'bg-violet-50 text-violet-700 border-violet-200',
  사건: 'bg-amber-50 text-amber-800 border-amber-200',
  전개: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  '결과/의의': 'bg-emerald-50 text-emerald-700 border-emerald-200',
}

export function KnowledgeDexPanel({
  agentName,
  items,
  selfCorrectionCount,
  pendingTurnsCount,
  isFlushing,
  onManualFlush,
}: KnowledgeDexPanelProps) {
  const [selectedCategory, setSelectedCategory] = useState<'전체' | KnowledgeCategory>('전체')
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})

  const filteredItems =
    selectedCategory === '전체'
      ? items
      : items.filter((item) => item.category === selectedCategory)

  const toggleExpand = (conceptId: string) => {
    setExpandedIds((prev) => ({ ...prev, [conceptId]: !prev[conceptId] }))
  }

  return (
    <aside className="flex flex-col h-full bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
      {/* 도감 헤더 */}
      <div className="px-5 py-4 border-b border-slate-200/80 bg-gradient-to-r from-amber-50/70 via-white to-indigo-50/50 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BookMarked className="w-5 h-5 text-amber-600" />
              <h2 className="text-base font-extrabold text-slate-900">실시간 지식 도감</h2>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white">
                {items.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {agentName}은(는) 아래 도감에 적힌 내용만 진짜 역사로 기억합니다.
            </p>
          </div>

          {pendingTurnsCount > 0 && (
            <button
              type="button"
              onClick={onManualFlush}
              disabled={isFlushing}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-200 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              title="3턴이 차기 전에 지금까지 말한 내용을 즉시 도감에 반영합니다"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFlushing ? 'animate-spin' : ''}`} />
              지금 정리 ({pendingTurnsCount})
            </button>
          )}
        </div>

        {/* 요약 지표 + 카테고리 필터 */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
            <CheckCircle2 className="w-3.5 h-3.5" />
            자가 수정 {selfCorrectionCount}회
          </span>
        </div>
      </div>

      {/* 카드 목록 */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/40">
        {filteredItems.length === 0 ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6 py-10 rounded-2xl border-2 border-dashed border-slate-200 bg-white">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
              <Sparkles className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-800">
              {items.length === 0
                ? '아직 기록된 역사 지식이 없어요'
                : `'${selectedCategory}' 카테고리에 해당하는 카드가 없어요`}
            </p>
            <p className="text-xs text-slate-500 mt-1.5 max-w-xs leading-relaxed">
              {items.length === 0
                ? '좌측 대화창에서 3턴 이상 구술로 설명하면 역켓몬이 이해한 개념 카드가 자동으로 생성됩니다. 잘못 가르친 내용도 그대로 기록되니 도감을 보며 바로잡아 주세요!'
                : '다른 카테고리를 선택하거나 관련 역사 내용을 더 설명해 보세요.'}
            </p>
          </div>
        ) : (
          filteredItems
            .slice()
            .reverse()
            .map((item) => {
              const isExpanded = expandedIds[item.conceptId] ?? true
              return (
                <article
                  key={item.conceptId}
                  className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs hover:border-indigo-200 transition-colors space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${CATEGORY_STYLE[item.category]}`}
                      >
                        {item.category}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        #{item.conceptId}
                      </span>
                      {item.isCorrected && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          수정 반영됨
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExpand(item.conceptId)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                      aria-label="원문 펼치기/접기"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed mt-1">{item.summary}</p>
                  </div>

                  {isExpanded && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2.5">
                      <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">
                        <Quote className="w-3 h-3" />
                        내가 말한 근거 원문
                      </div>
                      <p className="text-xs text-slate-700 italic leading-relaxed">
                        “{item.sourceQuote}”
                      </p>
                    </div>
                  )}
                </article>
              )
            })
        )}
      </div>

      {/* 하단 안내 */}
      <div className="px-5 py-3 bg-slate-50 border-t border-slate-200/80 text-[11px] text-slate-500 flex items-center justify-between gap-2">
        <span>골든벨 시험 시 이 지식 도감만 사용됩니다</span>
        <span className="font-mono text-slate-400">Strict RAG</span>
      </div>
    </aside>
  )
}
