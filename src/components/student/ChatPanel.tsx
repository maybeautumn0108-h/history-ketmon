import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import {
  AlertCircle,
  Heart,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import type { AgentMood, ChatMessage, StudentSession } from '../../types/yeokketmon'
import { getEvolutionStage, YeokketmonAvatar } from './YeokketmonAvatar'

interface ChatPanelProps {
  session: StudentSession
  messages: ChatMessage[]
  draft: string
  onDraftChange: (value: string) => void
  onSend: () => void
  isSending: boolean
  mood: AgentMood
  // STT
  sttSupported: boolean
  isListening: boolean
  interimTranscript: string
  sttError: string | null
  onClearSttError: () => void
  onStartListening: () => void
  onStopListening: () => void
  // TTS
  ttsSupported: boolean
  autoSpeak: boolean
  isSpeaking: boolean
  speakingMessageId: string | null
  onToggleAutoSpeak: () => void
  onSpeakMessage: (text: string, messageId: string) => void
  onStopSpeaking: () => void
}

export function ChatPanel({
  session,
  messages,
  draft,
  onDraftChange,
  onSend,
  isSending,
  mood,
  sttSupported,
  isListening,
  interimTranscript,
  sttError,
  onClearSttError,
  onStartListening,
  onStopListening,
  ttsSupported,
  autoSpeak,
  isSpeaking,
  speakingMessageId,
  onToggleAutoSpeak,
  onSpeakMessage,
  onStopSpeaking,
}: ChatPanelProps) {
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null)
  const stage = getEvolutionStage(session.knowledgeDex.length)
  const turnsUntilNextDex = 3 - (session.turnCount % 3)

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isSending])

  const handlePttPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (!sttSupported || isSending) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    if (isSpeaking) {
      onStopSpeaking()
    }
    onStartListening()
  }

  const handlePttPointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    if (!isListening) return
    event.preventDefault()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    onStopListening()
  }

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (draft.trim() && !isSending) {
        onSend()
      }
    }
  }

  const moodLabel: Record<AgentMood, string> = {
    idle: '설명을 기다리는 중',
    listening: '귀 기울여 듣는 중...',
    thinking: '배운 내용을 정리하는 중...',
    speaking: '목소리로 대답하는 중...',
  }

  return (
    <section className="flex flex-col h-full bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
      {/* 역켓몬 상태 헤더 */}
      <div className="px-5 py-4 bg-gradient-to-r from-indigo-50/90 via-white to-amber-50/60 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <YeokketmonAvatar knowledgeCount={session.knowledgeDex.length} mood={mood} size="sm" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900 truncate">
                {session.agentName}
              </h2>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${stage.badgeClass}`}
              >
                {stage.label}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  mood === 'listening'
                    ? 'bg-rose-500 animate-pulse'
                    : mood === 'speaking'
                      ? 'bg-indigo-500 animate-pulse'
                      : mood === 'thinking'
                        ? 'bg-amber-500 animate-pulse'
                        : 'bg-emerald-500'
                }`}
              />
              {moodLabel[mood]}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* HP 표시 */}
          <div
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs"
            title={`골든벨 HP ${session.hp}/${session.maxHp}`}
          >
            <span className="text-[11px] font-bold text-slate-500 mr-0.5">HP</span>
            {Array.from({ length: session.maxHp }).map((_, index) => (
              <Heart
                key={index}
                className={`w-4 h-4 ${
                  index < session.hp
                    ? 'fill-rose-500 text-rose-500'
                    : 'fill-slate-100 text-slate-300'
                }`}
              />
            ))}
          </div>

          {/* 턴 & 다음 도감 갱신 안내 */}
          <div className="text-xs px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium">
            대화 <strong className="text-indigo-700">{session.turnCount}턴</strong>
            <span className="text-slate-300 mx-1.5">|</span>
            도감 정리까지 <strong className="text-amber-700">{turnsUntilNextDex}턴</strong>
          </div>

          {/* TTS 토글 */}
          {ttsSupported && (
            <button
              type="button"
              onClick={onToggleAutoSpeak}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                autoSpeak
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                  : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
              }`}
              title="역켓몬 답변 음성 자동 재생"
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              {autoSpeak ? '음성 ON' : '음성 OFF'}
            </button>
          )}
        </div>
      </div>

      {/* 대화 로그 */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-4 bg-slate-50/60">
        {messages.map((msg) => {
          const isUser = msg.role === 'user'
          const isThisSpeaking = isSpeaking && speakingMessageId === msg.id
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <span className="text-[11px] font-semibold text-slate-400 mb-1 px-1">
                {isUser ? `${session.studentName} (선생님)` : session.agentName}
              </span>
              <div
                className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-2xs ${
                  isUser
                    ? 'bg-indigo-600 text-white rounded-tr-sm'
                    : 'bg-white text-slate-800 border border-slate-200/90 rounded-tl-sm'
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{msg.content}</p>

                {!isUser && ttsSupported && (
                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        isThisSpeaking ? onStopSpeaking() : onSpeakMessage(msg.content, msg.id)
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                    >
                      {isThisSpeaking ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          읽기 중지
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          다시 듣기
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )
        })}

        {isSending && (
          <div className="flex flex-col items-start">
            <span className="text-[11px] font-semibold text-slate-400 mb-1 px-1">
              {session.agentName}
            </span>
            <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-slate-500 flex items-center gap-2">
              <span className="inline-flex gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:300ms]" />
              </span>
              들은 내용을 곰곰이 떠올리는 중...
            </div>
          </div>
        )}
        <div ref={scrollAnchorRef} />
      </div>

      {/* 하단 무전기식 입력 + 전사 수정 영역 */}
      <div className="p-4 bg-white border-t border-slate-200/90 space-y-3">
        {!sttSupported && (
          <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              현재 브라우저는 Web Speech 음성 인식을 지원하지 않습니다. Chrome/Edge에서 접속하거나
              아래 입력창에 직접 설명을 입력해 테스트해 주세요.
            </span>
          </div>
        )}

        {sttError && (
          <div className="flex items-start justify-between gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sttError}</span>
            </div>
            <button
              type="button"
              onClick={onClearSttError}
              className="text-rose-500 hover:text-rose-700 cursor-pointer"
              aria-label="오류 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {isListening && (
          <div className="flex items-center gap-2.5 text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3.5 py-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="font-bold mr-1.5">듣는 중 (버튼을 떼면 수정창에 입력됩니다):</span>
              <span className="text-rose-700">
                {interimTranscript || '마이크에 대고 또렷하게 말해 보세요...'}
              </span>
            </div>
          </div>
        )}

        {/* 전사 확인 및 고유명사 수정창 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
            <span>
              음성 인식 후 <strong className="text-slate-700">역사 고유명사(균역법, 척화비 등)</strong>
              만 수정해서 전송하세요
            </span>
            {draft && (
              <button
                type="button"
                onClick={() => onDraftChange('')}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                비우기
              </button>
            )}
          </div>
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={handleTextareaKeyDown}
            disabled={isSending}
            placeholder={
              sttSupported
                ? '아래 [누르고 말하기] 버튼으로 설명하면 이곳에 텍스트가 채워집니다. 오인식된 단어만 수정 후 전송해 주세요.'
                : '역켓몬에게 들려줄 역사 내용을 입력해 주세요...'
            }
            className="w-full resize-none rounded-2xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50"
          />
        </div>

        {/* 무전기 Push-to-Talk 버튼 + 전송 버튼 */}
        <div className="flex items-stretch gap-2.5">
          <button
            type="button"
            disabled={!sttSupported || isSending}
            onPointerDown={handlePttPointerDown}
            onPointerUp={handlePttPointerEnd}
            onPointerCancel={handlePttPointerEnd}
            onContextMenu={(e) => e.preventDefault()}
            className={`flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-2xl font-bold text-sm select-none touch-none transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isListening
                ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/30 scale-[0.99]'
                : 'bg-slate-900 hover:bg-slate-800 text-white shadow-sm'
            }`}
          >
            {sttSupported ? (
              isListening ? (
                <>
                  <Mic className="w-4 h-4 animate-pulse" />
                  말하는 중... (손을 떼면 인식 완료)
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  누르고 말하기 (Push-to-Talk)
                </>
              )
            ) : (
              <>
                <MicOff className="w-4 h-4" />
                음성 인식 미지원 브라우저
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onSend}
            disabled={!draft.trim() || isSending || isListening}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-sm transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
          >
            <Send className="w-4 h-4" />
            전송
          </button>
        </div>
      </div>
    </section>
  )
}
