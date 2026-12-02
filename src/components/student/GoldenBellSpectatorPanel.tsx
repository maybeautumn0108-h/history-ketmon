import {
  CheckCircle2,
  Heart,
  Loader2,
  Quote,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react'
import type { GoldenBellAnswer, StudentSession } from '../../types/yeokketmon'
import { getEvolutionStage, YeokketmonAvatar } from './YeokketmonAvatar'

interface GoldenBellSpectatorPanelProps {
  session: StudentSession
  myAnswer: GoldenBellAnswer | null
}

export function GoldenBellSpectatorPanel({
  session,
  myAnswer,
}: GoldenBellSpectatorPanelProps) {
  const stage = getEvolutionStage(session.knowledgeDex.length)
  const question = session.currentQuestion

  return (
    <section className="flex flex-col h-full bg-slate-900 text-white rounded-3xl border border-slate-800 shadow-lg overflow-hidden">
      {/* 골든벨 상단 헤더 */}
      <div className="px-5 py-4 bg-gradient-to-r from-amber-600/30 via-slate-900 to-indigo-600/30 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <YeokketmonAvatar
            knowledgeCount={session.knowledgeDex.length}
            mood={myAnswer ? 'idle' : 'thinking'}
            size="sm"
          />
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <h2 className="text-base font-extrabold text-white">역사 골든벨 관전 모드</h2>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              {session.agentName} ({stage.label})이(가) 내가 가르친 지식 도감만으로 시험을 치르고 있어요!
            </p>
          </div>
        </div>

        {/* 내 역켓몬 HP */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-700">
          <span className="text-xs font-bold text-slate-400 mr-0.5">내 HP</span>
          {Array.from({ length: session.maxHp }).map((_, i) => (
            <Heart
              key={i}
              className={`w-4 h-4 ${
                i < session.hp ? 'fill-rose-500 text-rose-500' : 'fill-slate-800 text-slate-700'
              }`}
            />
          ))}
          {session.hp <= 0 && (
            <span className="ml-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300">
              탈락
            </span>
          )}
        </div>
      </div>

      {/* 본문 */}
      <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
        {/* 출제된 문제 */}
        <div className="rounded-2xl bg-slate-800/80 border border-slate-700 p-5 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
              {question?.type ?? '골든벨 출제 문항'}
            </span>
          </div>
          <p className="text-base sm:text-lg font-extrabold text-white leading-relaxed">
            {question?.text || '선생님이 골든벨 문제를 출제하고 있습니다. 잠시만 기다려 주세요!'}
          </p>
        </div>

        {/* 역켓몬 답안 및 채점 결과 */}
        {!myAnswer ? (
          <div className="rounded-2xl bg-slate-950/60 border border-slate-800 p-10 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-amber-400 animate-spin mx-auto" />
            <p className="text-sm font-bold text-slate-100">
              {session.agentName}이(가) 지식 도감을 펼쳐 답안을 작성하고 있어요...
            </p>
            <p className="text-xs text-slate-400">
              채점이 완료되면 결과와 근거 원문이 이곳에 실시간으로 표시됩니다.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* 정답 / 오답 결과 배너 */}
            <div
              className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${
                myAnswer.isCorrect
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {myAnswer.isCorrect ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-6 h-6 text-rose-400 shrink-0" />
                )}
                <div>
                  <p className="text-base font-extrabold text-white">
                    {myAnswer.isCorrect ? '정답입니다! HP를 지켜냈어요!' : '아쉬운 오답! HP가 1 줄어들었어요'}
                  </p>
                  <p className="text-xs opacity-90 mt-0.5">
                    {myAnswer.teacherApproved ? '선생님 최종 승인 완료' : 'AI 자동 채점 초안 (선생님 확인 중)'}
                  </p>
                </div>
              </div>
            </div>

            {/* 제출 답안 */}
            <div className="rounded-2xl bg-slate-950/80 border border-slate-800 p-4 space-y-1.5">
              <p className="text-xs font-bold text-indigo-300">
                {session.agentName}이(가) 제출한 답안
              </p>
              <p className="text-sm sm:text-base font-bold text-white leading-relaxed">
                {myAnswer.agentAnswer}
              </p>
            </div>

            {/* 근거 원문 */}
            <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 p-4 space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Quote className="w-3.5 h-3.5" />
                답변에 사용한 나의 구술 원문
              </p>
              <p className="text-xs sm:text-sm text-amber-100 italic leading-relaxed">
                {myAnswer.evidenceQuote
                  ? `“${myAnswer.evidenceQuote}”`
                  : '지식 도감에서 관련 근거를 찾지 못해 모른다고 답했습니다. 다음 보충 타임에 가르쳐 주세요!'}
              </p>
            </div>

            {/* AI 피드백 */}
            {myAnswer.aiFeedback && (
              <div className="rounded-2xl bg-indigo-500/10 border border-indigo-400/30 p-4 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
                <p className="text-xs text-indigo-100 leading-relaxed">{myAnswer.aiFeedback}</p>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="px-5 py-3 bg-slate-950/80 border-t border-slate-800 text-[11px] text-slate-400 text-center">
        선생님이 &lsquo;1분 긴급 보충 타임&rsquo;을 발동하면 마이크가 다시 열려 추가 지식을 가르칠 수 있습니다.
      </div>
    </section>
  )
}
