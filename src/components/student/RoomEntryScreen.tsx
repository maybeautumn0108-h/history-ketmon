import { useState, type FormEvent } from 'react'
import { ArrowRight, BookOpen, Cloud, GraduationCap, Loader2, Mic, Sparkles } from 'lucide-react'
import { YeokketmonAvatar } from './YeokketmonAvatar'

export interface RoomEntryPayload {
  roomCode: string
  topic: string
  studentName: string
  agentName: string
}

interface RoomEntryScreenProps {
  isLiveMode: boolean
  initialRoomCode?: string
  isJoining?: boolean
  externalError?: string | null
  onJoin: (payload: RoomEntryPayload) => void | Promise<void>
  onOpenTeacherPortal?: () => void
}

const SAMPLE_AGENT_NAMES = ['역사알이', '도감몬', '호기심이', '두루마리']
const SAMPLE_TOPICS = [
  '조선 후기 상품 화폐 경제의 발달',
  '병자호란과 인조반정',
  '흥선 대원군의 개혁 정책',
]

export function RoomEntryScreen({
  isLiveMode,
  initialRoomCode = 'HIST01',
  isJoining = false,
  externalError = null,
  onJoin,
  onOpenTeacherPortal,
}: RoomEntryScreenProps) {
  const [roomCode, setRoomCode] = useState(initialRoomCode)
  const [topic, setTopic] = useState(SAMPLE_TOPICS[0])
  const [studentName, setStudentName] = useState('')
  const [agentName, setAgentName] = useState('역사알이')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isJoining) return

    const normalizedCode = roomCode.trim().toUpperCase()
    const trimmedStudent = studentName.trim()
    const trimmedAgent = agentName.trim()
    const trimmedTopic = topic.trim()

    if (normalizedCode.length !== 6) {
      setError('방 코드는 6자리 영문/숫자로 입력해 주세요. (예: HIST01)')
      return
    }
    if (!trimmedStudent) {
      setError('학번과 이름을 입력해 주세요.')
      return
    }
    if (!trimmedAgent) {
      setError('내 역켓몬의 이름을 지어 주세요.')
      return
    }

    setError(null)
    await onJoin({
      roomCode: normalizedCode,
      topic: trimmedTopic || SAMPLE_TOPICS[0],
      studentName: trimmedStudent,
      agentName: trimmedAgent,
    })
  }

  const displayedError = error ?? externalError

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-slate-50 to-amber-50 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 bg-white rounded-3xl shadow-xl shadow-indigo-950/5 border border-slate-200/80 overflow-hidden">
        {/* 좌측 소개 카드 */}
        <div className="lg:col-span-2 bg-gradient-to-b from-indigo-600 to-indigo-800 text-white p-7 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-white/15 border border-white/20">
              {isLiveMode ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-300" />
                  Supabase + Workers 실시간 연동
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  로컬 체험 모드 (.env.local 미설정)
                </>
              )}
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight leading-tight">
              역켓몬
              <span className="block text-base font-medium text-indigo-200 mt-1">
                Teachable History Agent
              </span>
            </h1>
            <p className="text-sm text-indigo-100 leading-relaxed">
              아직 역사를 하나도 모르는 백지상태의 AI 에이전트에게{' '}
              <strong className="text-white">내 목소리로 직접</strong> 역사 지식을 가르쳐 주세요.
              내가 설명한 내용만으로 지식 도감이 채워집니다!
            </p>
          </div>

          <div className="flex flex-col items-center gap-3 bg-white/10 rounded-2xl p-5 border border-white/15">
            <YeokketmonAvatar knowledgeCount={0} mood="idle" size="lg" />
            <div className="text-center">
              <p className="font-bold text-base">{agentName.trim() || '역사알이'}</p>
              <p className="text-xs text-indigo-200 mt-0.5">
                현재 상태: 백지 알 (지식 0개 · HP 3)
              </p>
            </div>
          </div>

          <ul className="space-y-2 text-xs text-indigo-100">
            <li className="flex items-center gap-2">
              <Mic className="w-4 h-4 text-amber-300 shrink-0" />
              버튼을 누르고 말하는 무전기식 구술 입력
            </li>
            <li className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-300 shrink-0" />
              3턴마다 내 발화 근거가 담긴 실시간 지식 도감 갱신
            </li>
          </ul>
        </div>

        {/* 우측 입장 폼 */}
        <form onSubmit={handleSubmit} className="lg:col-span-3 p-7 sm:p-9 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">수업 방 입장 및 역켓몬 생성</h2>
                <p className="text-sm text-slate-500 mt-1">
                  선생님이 알려준 6자리 방 코드와 이름을 입력하면 나만의 역켓몬이 태어납니다.
                </p>
              </div>
              {onOpenTeacherPortal && (
                <button
                  type="button"
                  onClick={onOpenTeacherPortal}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white shadow-2xs transition-colors cursor-pointer shrink-0"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-amber-300" />
                  교사 대시보드
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="roomCode" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  6자리 방 코드
                </label>
                <input
                  id="roomCode"
                  type="text"
                  maxLength={6}
                  disabled={isJoining}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="HIST01"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 font-mono font-bold tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="studentName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  학번 / 이름
                </label>
                <input
                  id="studentName"
                  type="text"
                  disabled={isJoining}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="예: 20314 김민수"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label htmlFor="agentName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                내 역켓몬 이름
              </label>
              <input
                id="agentName"
                type="text"
                maxLength={20}
                disabled={isJoining}
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                placeholder="역켓몬의 이름을 지어 주세요"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {SAMPLE_AGENT_NAMES.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isJoining}
                    onClick={() => setAgentName(preset)}
                    className={`text-xs px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                      agentName === preset
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    #{preset}
                  </button>
                ))}
              </div>
            </div>

            {!isLiveMode && (
              <div>
                <label htmlFor="topic" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  오늘의 학습 주제{' '}
                  <span className="text-slate-400 font-normal">(로컬 체험용 직접 선택)</span>
                </label>
                <input
                  id="topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {SAMPLE_TOPICS.map((presetTopic) => (
                    <button
                      key={presetTopic}
                      type="button"
                      onClick={() => setTopic(presetTopic)}
                      className={`text-xs px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                        topic === presetTopic
                          ? 'bg-amber-50 border-amber-300 text-amber-800 font-semibold'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {presetTopic}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {displayedError && (
              <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                {displayedError}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isJoining}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 active:scale-[0.99] text-white font-bold text-sm shadow-md shadow-indigo-600/20 transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            {isJoining ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                방 입장 및 익명 세션 연결 중...
              </>
            ) : (
              <>
                역켓몬 깨우고 가르치기 시작
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
