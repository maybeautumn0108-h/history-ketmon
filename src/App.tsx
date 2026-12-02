import { useCallback, useEffect, useMemo, useState } from 'react'
import { BookMarked, LogOut, MessageSquare, Sparkles } from 'lucide-react'
import { ChatPanel } from './components/student/ChatPanel'
import { KnowledgeDexPanel } from './components/student/KnowledgeDexPanel'
import { RoomEntryScreen, type RoomEntryPayload } from './components/student/RoomEntryScreen'
import { useSpeechRecognition } from './hooks/useSpeechRecognition'
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis'
import { mockChatService } from './services/chatService'
import type { AgentMood, ChatMessage, StudentSession } from './types/yeokketmon'

const STORAGE_KEY = 'yeokketmon_phase1_state_v1'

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

export default function App() {
  const initial = useMemo(() => loadPersistedState(), [])
  const [session, setSession] = useState<StudentSession | null>(initial?.session ?? null)
  const [messages, setMessages] = useState<ChatMessage[]>(initial?.messages ?? [])
  const [pendingUserMessages, setPendingUserMessages] = useState<string[]>(
    initial?.pendingUserMessages ?? [],
  )

  const [draft, setDraft] = useState('')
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
    const timer = window.setTimeout(() => setDexToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [dexToast])

  const handleJoinRoom = (payload: RoomEntryPayload) => {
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
  }

  const handleSend = async () => {
    if (!session || isSending || isListening) return
    const trimmed = draft.trim()
    if (!trimmed) return

    stopSpeaking()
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
      const response = await mockChatService.sendMessage({
        studentId: session.studentId,
        agentName: session.agentName,
        userMessage: trimmed,
        turnCount: session.turnCount,
        recentUserMessages: nextPending,
        existingKnowledgeDex: session.knowledgeDex,
      })

      const modelMsgId = createId('msg')
      const modelMsg: ChatMessage = {
        id: modelMsgId,
        role: 'model',
        content: response.reply,
        createdAt: new Date().toISOString(),
      }

      setMessages((prev) => [...prev, modelMsg])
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
    } finally {
      setIsSending(false)
    }
  }

  const handleManualFlush = async () => {
    if (!session || pendingUserMessages.length === 0 || isFlushing) return
    setIsFlushing(true)
    try {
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
      setPendingUserMessages([])
      setDexToast('지금까지 설명한 내용을 지식 도감에 즉시 정리했어요!')
    } finally {
      setIsFlushing(false)
    }
  }

  if (!session) {
    return <RoomEntryScreen onJoin={handleJoinRoom} />
  }

  const mood: AgentMood = isListening
    ? 'listening'
    : isSending
      ? 'thinking'
      : isSpeaking
        ? 'speaking'
        : 'idle'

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
                <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                  수업 중
                </span>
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
