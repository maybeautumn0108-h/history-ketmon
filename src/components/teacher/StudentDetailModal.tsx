import { useEffect, useState } from 'react'
import {
  BookMarked,
  CheckCircle2,
  Heart,
  Loader2,
  MessageSquare,
  Quote,
  X,
} from 'lucide-react'
import { teacherService } from '../../services/teacherService'
import type { ChatMessage, KnowledgeCategory, MonitoredStudent } from '../../types/yeokketmon'
import { getEvolutionStage, YeokketmonAvatar } from '../student/YeokketmonAvatar'

interface StudentDetailModalProps {
  student: MonitoredStudent
  onClose: () => void
}

const CATEGORY_STYLE: Record<KnowledgeCategory, string> = {
  배경: 'bg-sky-50 text-sky-700 border-sky-200',
  인물: 'bg-violet-50 text-violet-700 border-violet-200',
  사건: 'bg-amber-50 text-amber-800 border-amber-200',
  전개: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  '결과/의의': 'bg-emerald-50 text-emerald-700 border-emerald-200',
}

export function StudentDetailModal({ student, onClose }: StudentDetailModalProps) {
  const [chatLogs, setChatLogs] = useState<ChatMessage[]>([])
  const [isLoadingLogs, setIsLoadingLogs] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const stage = getEvolutionStage(student.knowledgeDex.length)

  useEffect(() => {
    let active = true
    setIsLoadingLogs(true)
    setError(null)

    teacherService
      .getStudentLogs(student.studentId)
      .then((res) => {
        if (!active) return
        setChatLogs(res.chatLogs)
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : '대화 로그를 불러오지 못했습니다.')
      })
      .finally(() => {
        if (active) setIsLoadingLogs(false)
      })

    return () => {
      active = false
    }
  }, [student.studentId, student.turnCount])

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* 헤더 */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-50 via-white to-amber-50 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <YeokketmonAvatar knowledgeCount={student.knowledgeDex.length} mood="idle" size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold text-slate-900">{student.studentName}</h2>
                <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                  역켓몬: {student.agentName}
                </span>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${stage.badgeClass}`}>
                  {stage.label}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-600 mt-1 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  HP
                  {Array.from({ length: student.maxHp }).map((_, i) => (
                    <Heart
                      key={i}
                      className={`w-3.5 h-3.5 ${
                        i < student.hp ? 'fill-rose-500 text-rose-500' : 'fill-slate-100 text-slate-300'
                      }`}
                    />
                  ))}
                </span>
                <span>대화 {student.turnCount}턴</span>
                <span>지식 도감 {student.knowledgeDex.length}개</span>
                <span className="text-emerald-700 font-semibold">
                  오개념 자가 수정 {student.selfCorrectionCount}회
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 본문 2단: 지식 도감 + 구술 대화 로그 */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
          {/* 좌측: 지식 도감 */}
          <div className="flex flex-col min-h-0 bg-slate-50/40">
            <div className="px-5 py-3 bg-white border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                <BookMarked className="w-4 h-4 text-amber-600" />
                실시간 지식 도감 ({student.knowledgeDex.length})
              </div>
              <span className="text-[11px] text-slate-400">골든벨 추론 근거</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {student.knowledgeDex.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-400">
                  아직 추출된 지식 도감 카드가 없습니다.
                </div>
              ) : (
                student.knowledgeDex
                  .slice()
                  .reverse()
                  .map((item) => (
                    <div
                      key={item.conceptId}
                      className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2 shadow-2xs"
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${CATEGORY_STYLE[item.category] ?? 'bg-slate-100 text-slate-700 border-slate-200'}`}
                        >
                          {item.category}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          #{item.conceptId}
                        </span>
                        {item.isCorrected && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            자가 수정됨
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{item.summary}</p>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
                        <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 mb-0.5">
                          <Quote className="w-3 h-3" />
                          학생 구술 원문
                        </div>
                        <p className="text-xs text-slate-700 italic">“{item.sourceQuote}”</p>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>

          {/* 우측: 과정 평가용 구술 대화 로그 */}
          <div className="flex flex-col min-h-0 bg-slate-50/40">
            <div className="px-5 py-3 bg-white border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                <MessageSquare className="w-4 h-4 text-indigo-600" />
                구술 대화 로그 ({chatLogs.length}개 발화)
              </div>
              <span className="text-[11px] text-slate-400">과정 중심 평가 증빙</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {isLoadingLogs ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  대화 로그를 불러오는 중...
                </div>
              ) : error ? (
                <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                  {error}
                </div>
              ) : chatLogs.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-400">
                  아직 기록된 구술 대화가 없습니다.
                </div>
              ) : (
                chatLogs.map((log) => {
                  const isUser = log.role === 'user'
                  return (
                    <div
                      key={log.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-[10px] font-semibold text-slate-400 mb-0.5 px-1">
                        {isUser ? student.studentName : student.agentName}
                      </span>
                      <div
                        className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          isUser
                            ? 'bg-indigo-600 text-white rounded-tr-sm'
                            : 'bg-white text-slate-800 border border-slate-200 rounded-tl-sm'
                        }`}
                      >
                        {log.content}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
