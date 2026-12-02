import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlarmClock, AlertCircle, BookMarked, Cloud, LogOut, MessageSquare, Sparkles, X } from 'lucide-react'
import { ChatPanel } from './components/student/ChatPanel'
import { GoldenBellSpectatorPanel } from './components/student/GoldenBellSpectatorPanel'
import { KnowledgeDexPanel } from './components/student/KnowledgeDexPanel'
import { RoomEntryScreen, type RoomEntryPayload } from './components/student/RoomEntryScreen'
import { TeacherPortal } from './components/teacher/TeacherPortal'
import { formatCountdown, useCountdown } from './hooks/useCountdown'
import { useSpeechRecognition } from './hooks/useSpeechRecognition'
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis'
import { getSupabaseClient, isLiveBackendConfigured } from './lib/supabase'
import { liveBackendService, mockChatService } from './services/chatService'
import type {
  AgentMood,
  ChatMessage,
  GoldenBellAnswer,
  KnowledgeDexItem,
  RoomQuestion,
  RoomStatus,
  StudentSession,
} from './types/yeokketmon'

const STORAGE_KEY = 'yeokketmon_phase2_state_v1'

interface PersistedState {
  session: StudentSession
  messages: ChatMessage[]
  pendingUserMessages: string[]
}

function loadPersistedState(): PersistedState | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as PersistedState
  } catch {
    return null
  }
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
}

const ROOM_STATUS_BADGE: Record<RoomStatus, { label: string; className: string }> = {
  TEACHING: {
    label: '수업 중',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  GOLDEN_BELL: {
    label: '골든벨 진행 중',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  EMERGENCY_REVIEW: {
    label: '1분 긴급 보충',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  FINISHED: {
    label: '수업 종료',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
}

function getInitialRoute(): 'student' | 'teacher' {
  if (typeof window === 'undefined') return 'student'
  return window.location.pathname.startsWith('/teacher') ? 'teacher' : 'student'
}

function getRoomCodeFromQuery(): string {
  if (typeof window === 'undefined') return 'HIST01'
  const param = new URLSearchParams(window.location.search).get('room')
  const cleaned = param?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
  return cleaned && cleaned.length === 6 ? cleaned : 'HIST01'
}

export default function App() {
  const [route, setRoute] = useState<'student' | 'teacher'>(getInitialRoute)
  const initialRoomCode = useMemo(() => getRoomCodeFromQuery(), [])
  const isLiveMode = useMemo(() => isLiveBackendConfigured(), [])
  const initial = useMemo(() => loadPersistedState(), [])

  const navigateTo = useCallback((target: 'student' | 'teacher') => {
    const nextPath = target === 'teacher' ? '/teacher' : '/'
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath)
    }
    setRoute(target)
  }, [])

  useEffect(() => {
    const handlePopState = () => setRoute(getInitialRoute())
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const [session, setSession] = useState<StudentSession | null>(initial?.session ?? null)
  const [messages, setMessages] = useState<ChatMessage[]>(initial?.messages ?? [])
  const [pendingUserMessages, setPendingUserMessages] = useState<string[]>(
    initial?.pendingUserMessages ?? [],
  )

  const [draft, setDraft] = useState('')
  const [myGoldenBellAnswer, setMyGoldenBellAnswer] = useState<GoldenBellAnswer | null>(null)
  const [isJoining, setIsJoining] = useState(false)
  const [joinError, setJoinError] = useState<string | null>(null)
  const [apiError, setApiError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [isFlushing, setIsFlushing] = useState(false)
  const [mobileTab, setMobileTab] = useState<'chat' | 'dex'>('chat')
  const [dexToast, setDexToast] = useState<string | null>(null)

  const {
    isSupported: ttsSupported,
    autoSpeak,
    isSpeaking,
    speakingMessageId,
    speak,
    stop: stopSpeaking,
    toggleAutoSpeak,
  } = useSpeechSynthesis('ko-KR')

  const handleTranscriptCommit = useCallback((transcript: string) => {
    setDraft((prev) => {
      const trimmedPrev = prev.trim()
      return trimmedPrev ? `${trimmedPrev} ${transcript}` : transcript
    })
  }, [])

  const {
    isSupported: sttSupported,
    isListening,
    interimTranscript,
    error: sttError,
    clearError: clearSttError,
    startListening,
    stopListening,
  } = useSpeechRecognition({
    lang: 'ko-KR',
    onTranscriptCommit: handleTranscriptCommit,
  })

  useEffect(() => {
    if (!session) {
      window.sessionStorage.removeItem(STORAGE_KEY)
      return
    }
    const payload: PersistedState = { session, messages, pendingUserMessages }
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // ignore storage quota errors
    }
  }, [session, messages, pendingUserMessages])

  useEffect(() => {
    if (!dexToast) return
    const timer = window.setTimeout(() => setDexToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [dexToast])

  const emergencyRemainingSec = useCountdown(
    session?.status === 'EMERGENCY_REVIEW' ? session.currentQuestion?.emergencyEndsAt : null,
  )

  // Load current Golden Bell answer for this student whenever questionId changes
  useEffect(() => {
    if (!session || session.mode !== 'live' || !session.currentQuestion?.id) {
      setMyGoldenBellAnswer(null)
      return
    }
    const supabase = getSupabaseClient()
    if (!supabase) return

    let active = true
    const targetQuestionId = session.currentQuestion.id

    supabase
      .from('golden_bell_answers')
      .select(
        'id, room_id, student_id, question_id, agent_answer, evidence_quote, is_correct, ai_feedback, teacher_approved, created_at',
      )
      .eq('student_id', session.studentId)
      .eq('question_id', targetQuestionId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return
        if (!data) {
          setMyGoldenBellAnswer(null)
          return
        }
        setMyGoldenBellAnswer({
          id: String(data.id),
          roomId: String(data.room_id),
          studentId: String(data.student_id),
          questionId: String(data.question_id),
          agentAnswer: String(data.agent_answer),
          evidenceQuote: typeof data.evidence_quote === 'string' ? data.evidence_quote : '',
          isCorrect: Boolean(data.is_correct),
          aiFeedback: typeof data.ai_feedback === 'string' ? data.ai_feedback : '',
          teacherApproved: Boolean(data.teacher_approved),
          createdAt: String(data.created_at),
        })
      })

    return () => {
      active = false
    }
  }, [session?.studentId, session?.mode, session?.currentQuestion?.id])

  // Phase 2 & 4: Supabase Realtime 구독 (지식 도감 비동기 갱신 + 방 상태/골든벨 문제 + 내 채점 결과 실시간 동기화)
  useEffect(() => {
    if (!session || session.mode !== 'live' || !session.roomId) return
    const supabase = getSupabaseClient()
    if (!supabase) return

    const channel = supabase
      .channel(`student-live-${session.studentId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'students',
          filter: `id=eq.${session.studentId}`,
        },
        (payload) => {
          const updated = payload.new as {
            hp?: number
            turn_count?: number
            self_correction_count?: number
            knowledge_dex?: KnowledgeDexItem[]
          }

          setSession((prev) => {
            if (!prev) return null
            const nextDex = Array.isArray(updated.knowledge_dex)
              ? updated.knowledge_dex
              : prev.knowledgeDex

            const dexChanged =
              JSON.stringify(nextDex) !== JSON.stringify(prev.knowledgeDex)

            if (dexChanged) {
              setPendingUserMessages([])
              setDexToast('지식 도감이 실시간으로 업데이트되었어요!')
            }

            return {
              ...prev,
              hp: typeof updated.hp === 'number' ? updated.hp : prev.hp,
              turnCount: typeof updated.turn_count === 'number' ? updated.turn_count : prev.turnCount,
              selfCorrectionCount:
                typeof updated.self_correction_count === 'number'
                  ? updated.self_correction_count
                  : prev.selfCorrectionCount,
              knowledgeDex: nextDex,
            }
          })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'rooms',
          filter: `id=eq.${session.roomId}`,
        },
        (payload) => {
          const updatedRoom = payload.new as {
            status?: RoomStatus
            topic?: string
            current_question?: RoomQuestion | null
          }
          setSession((prev) =>
            prev
              ? {
                  ...prev,
                  status: updatedRoom.status ?? prev.status,
                  topic: updatedRoom.topic ?? prev.topic,
                  currentQuestion:
                    updatedRoom.current_question !== undefined
                      ? updatedRoom.current_question
                      : prev.currentQuestion,
                }
              : null,
          )
          if (updatedRoom.status === 'GOLDEN_BELL') {
            setMobileTab('chat')
            setDexToast('골든벨 문제가 출제되었습니다! 내 역켓몬의 도전을 지켜보세요!')
          } else if (updatedRoom.status === 'EMERGENCY_REVIEW') {
            setMobileTab('chat')
            setDexToast('1분 긴급 구술 보충 타임 시작! 부족한 지식을 빠르게 가르쳐 주세요!')
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'golden_bell_answers',
          filter: `student_id=eq.${session.studentId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const row = payload.new as Record<string, unknown>
            setMyGoldenBellAnswer({
              id: String(row.id ?? ''),
              roomId: String(row.room_id ?? ''),
              studentId: String(row.student_id ?? ''),
              questionId: String(row.question_id ?? ''),
              agentAnswer: String(row.agent_answer ?? ''),
              evidenceQuote: typeof row.evidence_quote === 'string' ? row.evidence_quote : '',
              isCorrect: Boolean(row.is_correct),
              aiFeedback: typeof row.ai_feedback === 'string' ? row.ai_feedback : '',
              teacherApproved: Boolean(row.teacher_approved),
              createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
            })
          }
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [session?.studentId, session?.roomId, session?.mode])

  const handleJoinRoom = async (payload: RoomEntryPayload) => {
    setJoinError(null)
    setApiError(null)

    if (isLiveMode) {
      setIsJoining(true)
      try {
        const joined = await liveBackendService.joinRoom({
          roomCode: payload.roomCode,
          studentName: payload.studentName,
          agentName: payload.agentName,
        })

        const nextSession: StudentSession = {
          studentId: joined.student.studentId,
          roomId: joined.room.id,
          roomCode: joined.room.roomCode,
          topic: joined.room.topic,
          studentName: joined.student.studentName,
          agentName: joined.student.agentName,
          hp: joined.student.hp,
          maxHp: joined.student.maxHp,
          turnCount: joined.student.turnCount,
          selfCorrectionCount: joined.student.selfCorrectionCount,
          status: joined.room.status,
          currentQuestion: (joined.room.currentQuestion as RoomQuestion | null) ?? null,
          knowledgeDex: joined.student.knowledgeDex,
          mode: 'live',
        }

        const welcomeId = createId('msg')
        const welcomeText = `안녕 ${nextSession.studentName} 선생님! 나는 방금 깨어난 백지상태 역켓몬 '${nextSession.agentName}'이야. 오늘 주제인 "${nextSession.topic}"에 대해 아직 아무것도 몰라! 아래 [누르고 말하기] 버튼을 눌러서 차근차근 설명해 줄래?`

        const initialMessages: ChatMessage[] =
          joined.chatLogs.length > 0
            ? joined.chatLogs
            : [
                {
                  id: welcomeId,
                  role: 'model',
                  content: welcomeText,
                  createdAt: new Date().toISOString(),
                },
              ]

        setSession(nextSession)
        setMessages(initialMessages)
        setPendingUserMessages([])
        setDraft('')

        if (joined.chatLogs.length === 0 && autoSpeak && ttsSupported) {
          speak(welcomeText, welcomeId)
        }
      } catch (err) {
        setJoinError(err instanceof Error ? err.message : '방 입장에 실패했습니다.')
      } finally {
        setIsJoining(false)
      }
      return
    }

    // Phase 1 Local Mock Mode Fallback
    const newSession: StudentSession = {
      studentId: createId('stu'),
      roomCode: payload.roomCode,
      topic: payload.topic,
      studentName: payload.studentName,
      agentName: payload.agentName,
      hp: 3,
      maxHp: 3,
      turnCount: 0,
      selfCorrectionCount: 0,
      status: 'TEACHING',
      knowledgeDex: [],
      mode: 'mock',
    }

    const welcomeId = createId('msg')
    const welcomeText = `안녕 ${payload.studentName} 선생님! 나는 방금 태어난 백지상태 역켓몬 '${payload.agentName}'이야. 오늘 주제인 "${payload.topic}"에 대해 아직 아무것도 몰라! 아래 [누르고 말하기] 버튼을 눌러서 나한테 차근차근 설명해 줄래?`

    setSession(newSession)
    setMessages([
      {
        id: welcomeId,
        role: 'model',
        content: welcomeText,
        createdAt: new Date().toISOString(),
      },
    ])
    setPendingUserMessages([])
    setDraft('')

    if (autoSpeak && ttsSupported) {
      speak(welcomeText, welcomeId)
    }
  }

  const handleLeaveRoom = () => {
    stopSpeaking()
    if (isListening) {
      stopListening()
    }
    setSession(null)
    setMessages([])
    setPendingUserMessages([])
    setDraft('')
    setApiError(null)
  }

  const handleSend = async () => {
    if (!session || isSending || isListening) return
    const trimmed = draft.trim()
    if (!trimmed) return

    stopSpeaking()
    setApiError(null)
    setDraft('')
    setIsSending(true)

    const userMsg: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    }

    const nextPending = [...pendingUserMessages, trimmed]
    setMessages((prev) => [...prev, userMsg])
    setPendingUserMessages(nextPending)

    try {
      if (session.mode === 'live') {
        const response = await liveBackendService.sendChat({
          studentId: session.studentId,
          userMessage: trimmed,
        })

        const modelMsgId = createId('msg')
        setMessages((prev) => [
          ...prev,
          {
            id: modelMsgId,
            role: 'model',
            content: response.reply,
            createdAt: new Date().toISOString(),
          },
        ])

        setSession((prev) =>
          prev
            ? {
                ...prev,
                turnCount: response.nextTurnCount,
              }
            : null,
        )

        if (response.dexExtractionScheduled) {
          setDexToast('3턴이 완료되어 백그라운드에서 지식 도감을 정리하고 있어요...')
        }

        if (autoSpeak && ttsSupported) {
          speak(response.reply, modelMsgId)
        }
      } else {
        const response = await mockChatService.sendMessage({
          studentId: session.studentId,
          agentName: session.agentName,
          userMessage: trimmed,
          turnCount: session.turnCount,
          recentUserMessages: nextPending,
          existingKnowledgeDex: session.knowledgeDex,
        })

        const modelMsgId = createId('msg')
        setMessages((prev) => [
          ...prev,
          {
            id: modelMsgId,
            role: 'model',
            content: response.reply,
            createdAt: new Date().toISOString(),
          },
        ])
        setSession((prev) =>
          prev
            ? {
                ...prev,
                turnCount: response.nextTurnCount,
                knowledgeDex: response.updatedKnowledgeDex,
                selfCorrectionCount: prev.selfCorrectionCount + response.selfCorrectionDelta,
              }
            : null,
        )

        if (response.dexUpdated) {
          setPendingUserMessages([])
          setDexToast(
            response.selfCorrectionDelta > 0
              ? '오개념이 수정되어 지식 도감에 반영되었어요!'
              : '새로운 역사 개념 카드가 지식 도감에 등록되었어요!',
          )
        }

        if (autoSpeak && ttsSupported) {
          speak(response.reply, modelMsgId)
        }
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : '메시지 전송 중 오류가 발생했습니다.')
      setDraft(trimmed)
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id))
      setPendingUserMessages(pendingUserMessages)
    } finally {
      setIsSending(false)
    }
  }

  const handleManualFlush = async () => {
    if (!session || pendingUserMessages.length === 0 || isFlushing) return
    setIsFlushing(true)
    setApiError(null)
    try {
      if (session.mode === 'live') {
        const result = await liveBackendService.flushDex({ studentId: session.studentId })
        setSession((prev) =>
          prev
            ? {
                ...prev,
                knowledgeDex: result.updatedKnowledgeDex,
                selfCorrectionCount: result.selfCorrectionCount,
              }
            : null,
        )
      } else {
        const { updatedKnowledgeDex, selfCorrectionDelta } = await mockChatService.flushKnowledgeDex(
          session.knowledgeDex,
          pendingUserMessages,
        )
        setSession((prev) =>
          prev
            ? {
                ...prev,
                knowledgeDex: updatedKnowledgeDex,
                selfCorrectionCount: prev.selfCorrectionCount + selfCorrectionDelta,
              }
            : null,
        )
      }
      setPendingUserMessages([])
      setDexToast('지금까지 설명한 내용을 지식 도감에 즉시 정리했어요!')
    } catch (err) {
      setApiError(err instanceof Error ? err.message : '지식 도감 정리 중 오류가 발생했습니다.')
    } finally {
      setIsFlushing(false)
    }
  }

  if (route === 'teacher') {
    return <TeacherPortal onBackToStudent={() => navigateTo('student')} />
  }

  if (!session) {
    return (
      <RoomEntryScreen
        isLiveMode={isLiveMode}
        initialRoomCode={initialRoomCode}
        isJoining={isJoining}
        externalError={joinError}
        onJoin={handleJoinRoom}
        onOpenTeacherPortal={() => navigateTo('teacher')}
      />
    )
  }

  const mood: AgentMood = isListening
    ? 'listening'
    : isSending
      ? 'thinking'
      : isSpeaking
        ? 'speaking'
        : 'idle'

  const statusBadge = ROOM_STATUS_BADGE[session.status]

  return (
    <div className="min-h-screen flex flex-col bg-slate-100/80 text-slate-900">
      {/* 상단 네비게이션 바 */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-extrabold text-sm shadow-xs shrink-0">
              역
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  역켓몬
                </h1>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {session.roomCode}
                </span>
                <span
                  className={`hidden md:inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border ${statusBadge.className}`}
                >
                  {statusBadge.label}
                </span>
                {session.mode === 'live' && (
                  <span className="hidden lg:inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200">
                    <Cloud className="w-3 h-3" />
                    실시간 연동
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate">{session.topic}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl">
              {session.studentName}
            </span>
            <button
              type="button"
              onClick={handleLeaveRoom}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-rose-700 hover:bg-rose-50 px-3 py-1.5 rounded-xl border border-slate-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              방 나가기
            </button>
          </div>
        </div>
      </header>

      {/* 1분 긴급 구술 보충 타임 실시간 카운트다운 배너 */}
      {session.status === 'EMERGENCY_REVIEW' && (
        <div className="bg-gradient-to-r from-rose-600 to-amber-600 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
              <AlarmClock className="w-4 h-4 animate-bounce shrink-0" />
              <span>
                1분 긴급 구술 보충 타임! 빠뜨린 역사 개념을 말로 가르치고 우측 [지금 정리]를
                눌러 주세요!
              </span>
            </div>
            <span className="font-mono text-base sm:text-lg font-black px-3 py-0.5 rounded-xl bg-slate-950/30 border border-white/20">
              {formatCountdown(emergencyRemainingSec)}
            </span>
          </div>
        </div>
      )}

      {/* API 오류 배너 */}
      {apiError && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-3">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-2.5">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{apiError}</span>
            </div>
            <button
              type="button"
              onClick={() => setApiError(null)}
              className="text-rose-500 hover:text-rose-700 cursor-pointer"
              aria-label="오류 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 도감 업데이트 토스트 */}
      {dexToast && (
        <div className="fixed bottom-5 right-5 z-30 flex items-center gap-2 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-lg">
          <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
          {dexToast}
        </div>
      )}

      {/* 모바일 전용 탭 스위처 */}
      <div className="lg:hidden px-4 pt-3">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-200/80">
          <button
            type="button"
            onClick={() => setMobileTab('chat')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              mobileTab === 'chat'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            구술 대화 ({session.turnCount})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('dex')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              mobileTab === 'dex'
                ? 'bg-white text-amber-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" />
            지식 도감 ({session.knowledgeDex.length})
          </button>
        </div>
      </div>

      {/* 메인 2단 레이아웃 */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-8.75rem)] lg:h-[calc(100vh-6.75rem)] min-h-[560px]">
          <div
            className={`lg:col-span-7 h-full min-h-0 ${
              mobileTab === 'chat' ? 'block' : 'hidden lg:block'
            }`}
          >
            {session.status === 'GOLDEN_BELL' ? (
              <GoldenBellSpectatorPanel session={session} myAnswer={myGoldenBellAnswer} />
            ) : (
              <ChatPanel
                session={session}
                messages={messages}
                draft={draft}
                onDraftChange={setDraft}
                onSend={handleSend}
                isSending={isSending}
                mood={mood}
                sttSupported={sttSupported}
                isListening={isListening}
                interimTranscript={interimTranscript}
                sttError={sttError}
                onClearSttError={clearSttError}
                onStartListening={startListening}
                onStopListening={stopListening}
                ttsSupported={ttsSupported}
                autoSpeak={autoSpeak}
                isSpeaking={isSpeaking}
                speakingMessageId={speakingMessageId}
                onToggleAutoSpeak={toggleAutoSpeak}
                onSpeakMessage={speak}
                onStopSpeaking={stopSpeaking}
              />
            )}
          </div>

          <div
            className={`lg:col-span-5 h-full min-h-0 ${
              mobileTab === 'dex' ? 'block' : 'hidden lg:block'
            }`}
          >
            <KnowledgeDexPanel
              agentName={session.agentName}
              items={session.knowledgeDex}
              selfCorrectionCount={session.selfCorrectionCount}
              pendingTurnsCount={pendingUserMessages.length}
              isFlushing={isFlushing}
              onManualFlush={handleManualFlush}
            />
          </div>
        </div>
      </main>
    </div>
  )
}
