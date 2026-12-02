import {
  CheckCircle2,
  Heart,
  Loader2,
  Quote,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react'
import type { GoldenBellAnswer, MonitoredStudent } from '../../types/yeokketmon'
import { YeokketmonAvatar } from '../student/YeokketmonAvatar'

interface EvidenceQuoteModalProps {
  student: MonitoredStudent
  answer: GoldenBellAnswer
  questionText: string
  isUpdating: boolean
  onUpdateVerdict: (payload: { isCorrect: boolean; teacherApproved: boolean }) => Promise<void>
  onClose: () => void
}

export function EvidenceQuoteModal({
  student,
  answer,
  questionText,
  isUpdating,
  onUpdateVerdict,
  onClose,
}: EvidenceQuoteModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* 상단 헤더 */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between gap-4 ${
            answer.isCorrect
              ? 'bg-gradient-to-r from-emerald-50 via-white to-indigo-50 border-emerald-200'
              : 'bg-gradient-to-r from-rose-50 via-white to-amber-50 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <YeokketmonAvatar knowledgeCount={student.knowledgeDex.length} mood="idle" size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-900 text-amber-300">
                  결정적 한 컷
                </span>
                <h2 className="text-base font-extrabold text-slate-900 truncate">
                  {student.studentName} · {student.agentName}
                </h2>
              </div>
              <div className="flex items-center gap-2.5 mt-1 text-xs">
                <span className="inline-flex items-center gap-0.5">
                  {Array.from({ length: student.maxHp }).map((_, i) => (
                    <Heart
                      key={i}
                      className={`w-3.5 h-3.5 ${
                        i < student.hp ? 'fill-rose-500 text-rose-500' : 'fill-slate-100 text-slate-300'
                      }`}
                    />
                  ))}
                </span>
                <span
                  className={`font-bold ${answer.isCorrect ? 'text-emerald-700' : 'text-rose-700'}`}
                >
                  {answer.isCorrect ? '정답 판정' : '오답 판정'}
                </span>
                {answer.teacherApproved && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                    교사 최종 승인됨
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-white/70 cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 본문 */}
        <div className="p-6 space-y-5">
          <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
            <span className="font-bold text-slate-700 mr-1.5">출제 문항:</span>
            {questionText}
          </div>

          {/* 역켓몬 답안 */}
          <div className="space-y-1.5">
            <p className="text-xs font-extrabold text-slate-700">
              {student.agentName}이(가) 제출한 골든벨 답안
            </p>
            <div className="rounded-2xl bg-slate-900 text-white px-5 py-4 text-base font-bold leading-relaxed shadow-sm">
              {answer.agentAnswer}
            </div>
          </div>

          {/* 오답/정답 역추적: 학생의 실제 구술 원문 */}
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-amber-800">
              <Quote className="w-4 h-4 text-amber-600" />
              이 답안의 근거가 된 학생의 실제 구술 원문 (Evidence Quote)
            </p>
            <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 px-5 py-4">
              {answer.evidenceQuote ? (
                <p className="text-base sm:text-lg font-bold text-amber-950 leading-relaxed italic">
                  “{answer.evidenceQuote}”
                </p>
              ) : (
                <p className="text-sm font-medium text-amber-900">
                  지식 도감에 이 문항과 관련된 구술 기록이 전혀 없어, 역켓몬이 사전 지식을 쓰지
                  않고 모른다고 응답했습니다.
                </p>
              )}
            </div>
          </div>

          {/* AI 채점 피드백 */}
          <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 px-4 py-3 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div className="text-xs text-indigo-950 leading-relaxed">
              <span className="font-bold mr-1">AI 채점 초안 피드백:</span>
              {answer.aiFeedback || '채점 피드백이 없습니다.'}
            </div>
          </div>
        </div>

        {/* 하단 교사 최종 판정 컨트롤 */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            정답/오답 판정을 바꾸면 학생 HP가 자동으로 ±1 보정됩니다.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void onUpdateVerdict({ isCorrect: false, teacherApproved: true })}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                !answer.isCorrect && answer.teacherApproved
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-rose-700 border-rose-300 hover:bg-rose-50'
              }`}
            >
              {isUpdating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              오답 확정{answer.isCorrect ? ' (-1 HP)' : ''}
            </button>
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void onUpdateVerdict({ isCorrect: true, teacherApproved: true })}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                answer.isCorrect && answer.teacherApproved
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
              }`}
            >
              {isUpdating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              정답 인정{!answer.isCorrect ? ' (+1 HP)' : ' · 승인'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
