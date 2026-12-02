import { useState, type FormEvent } from 'react'
import {
  AlarmClock,
  CheckCircle2,
  Flame,
  Heart,
  Loader2,
  Play,
  Quote,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react'
import { formatCountdown, useCountdown } from '../../hooks/useCountdown'
import type {
  GoldenBellAnswer,
  MonitoredStudent,
  QuestionType,
  RoomQuestion,
  TeacherRoom,
} from '../../types/yeokketmon'
import { YeokketmonAvatar } from '../student/YeokketmonAvatar'
import { EvidenceQuoteModal } from './EvidenceQuoteModal'

interface GoldenBellPanelProps {
  room: TeacherRoom
  students: MonitoredStudent[]
  answers: GoldenBellAnswer[]
  isEvaluating: boolean
  isStartingEmergency: boolean
  onEvaluate: (payload: {
    questionType: QuestionType
    questionText: string
    rubric: string
  }) => Promise<void>
  onStartEmergencyReview: (durationSec?: number) => Promise<void>
  onResumeTeaching: () => Promise<void>
  onUpdateVerdict: (
    answerId: string,
    payload: { isCorrect: boolean; teacherApproved: boolean },
  ) => Promise<void>
}

const QUESTION_TYPES: QuestionType[] = ['단답형', '사료 해석형', '서술형 인과 추론']

const SAMPLE_QUESTIONS: Array<{
  type: QuestionType
  text: string
  rubric: string
}> = [
  {
    type: '단답형',
    text: '조선 후기 전국적으로 유통되어 상품 화폐 경제 발달을 이끈 대표적인 화폐의 이름은 무엇인가요?',
    rubric: '상평통보가 명시되어 있으면 정답으로 인정합니다.',
  },
  {
    type: '서술형 인과 추론',
    text: '조선 후기 모내기법(이앙법)이 널리 퍼지면서 농업 생산량과 사회에는 어떤 변화가 생겼나요?',
    rubric: '모내기법 확산으로 쌀 생산량이 증가하고 상품 작물 재배나 상품 유통 활성화 등 변화가 언급되면 정답입니다.',
  },
  {
    type: '사료 해석형',
    text: '특산물 대신 쌀·무명·동전으로 세금을 내게 한 대동법이 시행되면서, 관청에 물품을 대량 납품하던 새로운 상인층이 등장했습니다. 이 상인층의 이름과 역할을 설명하세요.',
    rubric: '공인(貢人)이 등장하여 관청 물품을 대량 구매·납품하면서 상품 화폐 경제가 발달했다는 취지면 정답입니다.',
  },
]

export function GoldenBellPanel({
  room,
  students,
  answers,
  isEvaluating,
  isStartingEmergency,
  onEvaluate,
  onStartEmergencyReview,
  onResumeTeaching,
  onUpdateVerdict,
}: GoldenBellPanelProps) {
  const currentQuestion: RoomQuestion | null = room.currentQuestion
  const [questionType, setQuestionType] = useState<QuestionType>(
    currentQuestion?.type ?? '서술형 인과 추론',
  )
  const [questionText, setQuestionText] = useState(currentQuestion?.text ?? '')
  const [rubric, setRubric] = useState(currentQuestion?.rubric ?? '')
  const [formError, setFormError] = useState<string | null>(null)

  const [inspectTargetId, setInspectTargetId] = useState<string | null>(null)
  const [isUpdatingVerdict, setIsUpdatingVerdict] = useState(false)

  const emergencyRemainingSec = useCountdown(
    room.status === 'EMERGENCY_REVIEW' ? currentQuestion?.emergencyEndsAt : null,
  )

  const activeQuestionId = currentQuestion?.id
  const activeAnswers = activeQuestionId
    ? answers.filter((a) => a.questionId === activeQuestionId)
    : answers

  const answerByStudent = new Map<string, GoldenBellAnswer>()
  for (const ans of activeAnswers) {
    if (!answerByStudent.has(ans.studentId)) {
      answerByStudent.set(ans.studentId, ans)
    }
  }

  const stats = {
    correct: activeAnswers.filter((a) => a.isCorrect).length,
    wrong: activeAnswers.filter((a) => !a.isCorrect).length,
    alive: students.filter((s) => s.hp > 0).length,
    eliminated: students.filter((s) => s.hp <= 0).length,
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isEvaluating) return

    const trimmedQ = questionText.trim()
    const trimmedRubric = rubric.trim()
    if (!trimmedQ || !trimmedRubric) {
      setFormError('문제 내용과 채점 기준(Rubric)을 모두 입력해 주세요.')
      return
    }
    if (students.length === 0) {
      setFormError('현재 입장한 학생이 없습니다. 학생 입장 후 골든벨을 출제해 주세요.')
      return
    }

    setFormError(null)
    try {
      await onEvaluate({
        questionType,
        questionText: trimmedQ,
        rubric: trimmedRubric,
      })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '골든벨 출제에 실패했습니다.')
    }
  }

  const inspectStudent = students.find((s) => s.studentId === inspectTargetId) ?? null
  const inspectAnswer = inspectStudent ? answerByStudent.get(inspectStudent.studentId) ?? null : null

  return (
    <div className="space-y-5">
      {/* 1분 긴급 보충 타임 배너 & 컨트롤 */}
      <section
        className={`rounded-3xl border p-5 flex flex-wrap items-center justify-between gap-4 transition-colors ${
          room.status === 'EMERGENCY_REVIEW'
            ? 'bg-gradient-to-r from-rose-600 to-amber-600 text-white border-rose-500 shadow-lg'
            : 'bg-white border-slate-200/90 shadow-xs'
        }`}
      >
        <div className="flex items-center gap-3.5">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              room.status === 'EMERGENCY_REVIEW'
                ? 'bg-white/20 text-white'
                : 'bg-rose-50 text-rose-600'
            }`}
          >
            <AlarmClock
              className={`w-6 h-6 ${room.status === 'EMERGENCY_REVIEW' ? 'animate-bounce' : ''}`}
            />
          </div>
          <div>
            <h3
              className={`text-sm font-extrabold ${
                room.status === 'EMERGENCY_REVIEW' ? 'text-white' : 'text-slate-900'
              }`}
            >
              1분 긴급 구술 보충 타임
            </h3>
            <p
              className={`text-xs mt-0.5 ${
                room.status === 'EMERGENCY_REVIEW' ? 'text-rose-100' : 'text-slate-500'
              }`}
            >
              {room.status === 'EMERGENCY_REVIEW'
                ? emergencyRemainingSec > 0
                  ? '전 학생 마이크가 활성화되었습니다! 빠뜨린 개념을 급히 가르칠 수 있습니다.'
                  : '1분 긴급 보충 시간이 종료되었습니다. 다음 골든벨 문제를 출제해 주세요!'
                : '오답이 많을 때 60초간 학생 마이크를 다시 열어 역켓몬에게 추가 지식을 주입합니다.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {room.status === 'EMERGENCY_REVIEW' && (
            <span className="font-mono text-2xl font-black px-4 py-1.5 rounded-2xl bg-slate-950/30 border border-white/20 tracking-wider">
              {formatCountdown(emergencyRemainingSec)}
            </span>
          )}

          {room.status === 'EMERGENCY_REVIEW' ? (
            <button
              type="button"
              onClick={() => void onResumeTeaching()}
              className="px-4 py-2.5 rounded-xl bg-white text-rose-700 hover:bg-rose-50 font-bold text-xs shadow-xs cursor-pointer"
            >
              보충 종료 (수업 복귀)
            </button>
          ) : (
            <button
              type="button"
              disabled={isStartingEmergency || isEvaluating}
              onClick={() => void onStartEmergencyReview(60)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
            >
              {isStartingEmergency ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Flame className="w-3.5 h-3.5" />
              )}
              1분 긴급 보충 발동 (60초)
            </button>
          )}
        </div>
      </section>

      {/* 골든벨 문제 출제 컨트롤러 */}
      <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-amber-50/80 via-white to-indigo-50/50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-600" />
            <h3 className="text-sm font-extrabold text-slate-900">골든벨 문제 출제 및 일괄 채점</h3>
          </div>
          <span className="text-[11px] font-semibold text-amber-800 bg-amber-100/80 px-2.5 py-1 rounded-full">
            Strict RAG · 오직 지식 도감만 참조
          </span>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* 빠른 예시 문제 */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-slate-500">예시 문항 빠르게 채우기</span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_QUESTIONS.map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setQuestionType(sample.type)
                    setQuestionText(sample.text)
                    setRubric(sample.rubric)
                  }}
                  className="text-xs font-semibold px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 transition-colors cursor-pointer"
                >
                  [{sample.type}] 예시 {idx + 1}
                </button>
              ))}
            </div>
          </div>

          {/* 문항 유형 선택 */}
          <div className="flex flex-wrap gap-2">
            {QUESTION_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setQuestionType(type)}
                className={`text-xs font-bold px-3.5 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                  questionType === type
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {type}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label htmlFor="gb-question" className="block text-xs font-bold text-slate-700 mb-1.5">
                골든벨 출제 문제
              </label>
              <textarea
                id="gb-question"
                rows={3}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                disabled={isEvaluating}
                placeholder="예: 대동법 시행 이후 상품 유통이 활발해진 이유를 설명하시오."
                className="w-full rounded-2xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="gb-rubric" className="block text-xs font-bold text-slate-700 mb-1.5">
                채점 기준 (AI 자동 채점 초안용 Rubric · 학생 비공개)
              </label>
              <textarea
                id="gb-rubric"
                rows={3}
                value={rubric}
                onChange={(e) => setRubric(e.target.value)}
                disabled={isEvaluating}
                placeholder="예: 대동법으로 공인이 등장해 물품을 대량 구매하면서 상품 화폐 경제가 발달했다는 내용이 포함되어야 함."
                className="w-full rounded-2xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 disabled:bg-slate-50"
              />
            </div>
          </div>

          {formError && (
            <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {formError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500">
              출제 시 <strong>{students.length}명</strong>의 역켓몬이 병렬로 답안을 제출하고 오답자는 HP가 1 차감됩니다.
            </p>
            <button
              type="submit"
              disabled={isEvaluating}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 disabled:opacity-60 text-white font-extrabold text-sm shadow-md shadow-amber-500/20 transition-all cursor-pointer"
            >
              {isEvaluating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  전 학급 역켓몬 병렬 채점 중...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  골든벨 출제 및 일괄 채점 실행
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* 실시간 골든벨 전광판 */}
      <section className="bg-slate-900 text-white rounded-3xl border border-slate-800 shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" />
              <h3 className="text-base font-extrabold">실시간 골든벨 전광판</h3>
              {currentQuestion?.type && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-400/30">
                  {currentQuestion.type}
                </span>
              )}
            </div>
            {currentQuestion?.text && (
              <p className="text-xs text-slate-300 mt-1">{currentQuestion.text}</p>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-bold flex-wrap">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              정답 {stats.correct}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30">
              오답 {stats.wrong}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
              생존 {stats.alive} · 탈락 {stats.eliminated}
            </span>
          </div>
        </div>

        <div className="p-5">
          {students.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              입장한 학생이 없습니다.
            </div>
          ) : activeAnswers.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <p className="text-sm font-bold text-slate-200">
                아직 출제된 골든벨 채점 결과가 없습니다
              </p>
              <p className="text-xs text-slate-400">
                위 출제창에서 문제와 채점 기준을 입력하고 일괄 채점을 실행하면 각 역켓몬의 답안과
                HP가 전광판에 실시간 표시됩니다.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {students.map((student) => {
                const answer = answerByStudent.get(student.studentId)
                const isEliminated = student.hp <= 0

                return (
                  <button
                    key={student.studentId}
                    type="button"
                    disabled={!answer}
                    onClick={() => answer && setInspectTargetId(student.studentId)}
                    className={`text-left rounded-2xl p-4 border transition-all space-y-3 cursor-pointer disabled:cursor-default ${
                      isEliminated
                        ? 'bg-slate-950/70 border-slate-800 opacity-75'
                        : answer?.isCorrect
                          ? 'bg-emerald-950/35 border-emerald-500/40 hover:border-emerald-400'
                          : answer
                            ? 'bg-rose-950/35 border-rose-500/40 hover:border-rose-400'
                            : 'bg-slate-800/50 border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <YeokketmonAvatar
                          knowledgeCount={student.knowledgeDex.length}
                          mood="idle"
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-white truncate">
                            {student.studentName}
                          </p>
                          <p className="text-xs text-slate-400 truncate">{student.agentName}</p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <div className="flex items-center gap-0.5">
                          {Array.from({ length: student.maxHp }).map((_, i) => (
                            <Heart
                              key={i}
                              className={`w-3.5 h-3.5 ${
                                i < student.hp
                                  ? 'fill-rose-500 text-rose-500'
                                  : 'fill-slate-800 text-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                        {answer && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              answer.isCorrect
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {answer.isCorrect ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                정답
                              </>
                            ) : (
                              <>
                                <XCircle className="w-3 h-3" />
                                오답
                              </>
                            )}
                            {answer.teacherApproved ? ' · 승인됨' : ' · 초안'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-950/60 border border-slate-800 px-3 py-2.5 min-h-[58px]">
                      <p className="text-xs text-slate-100 leading-relaxed line-clamp-3">
                        {answer ? answer.agentAnswer : '답안 대기 중...'}
                      </p>
                    </div>

                    {answer && (
                      <div className="flex items-center justify-between text-[11px] text-amber-300 font-semibold pt-0.5">
                        <span className="inline-flex items-center gap-1 truncate">
                          <Quote className="w-3 h-3 shrink-0" />
                          {answer.evidenceQuote ? '결정적 한 컷 (구술 근거 보기)' : '근거 없음 · 상세 판정'}
                        </span>
                        <span className="text-slate-400 shrink-0">클릭 →</span>
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* 결정적 한 컷 모달 */}
      {inspectStudent && inspectAnswer && (
        <EvidenceQuoteModal
          student={inspectStudent}
          answer={inspectAnswer}
          questionText={currentQuestion?.text ?? questionText}
          isUpdating={isUpdatingVerdict}
          onClose={() => setInspectTargetId(null)}
          onUpdateVerdict={async (payload) => {
            setIsUpdatingVerdict(true)
            try {
              await onUpdateVerdict(inspectAnswer.id, payload)
            } finally {
              setIsUpdatingVerdict(false)
            }
          }}
        />
      )}
    </div>
  )
}
