import type { AgentMood } from '../../types/yeokketmon'

interface YeokketmonAvatarProps {
  knowledgeCount: number
  mood: AgentMood
  size?: 'sm' | 'md' | 'lg'
}

export function getEvolutionStage(knowledgeCount: number) {
  if (knowledgeCount >= 3) {
    return { level: 3, label: '학자 역켓몬', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' }
  }
  if (knowledgeCount >= 1) {
    return { level: 2, label: '새싹 역켓몬', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
  }
  return { level: 1, label: '백지 알', badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200' }
}

const SIZE_MAP = {
  sm: 'w-14 h-14',
  md: 'w-20 h-20',
  lg: 'w-28 h-28',
}

export function YeokketmonAvatar({
  knowledgeCount,
  mood,
  size = 'md',
}: YeokketmonAvatarProps) {
  const stage = getEvolutionStage(knowledgeCount)
  const isListening = mood === 'listening'
  const isSpeaking = mood === 'speaking'
  const isThinking = mood === 'thinking'

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${SIZE_MAP[size]}`}>
      {isListening && (
        <span className="absolute inset-0 rounded-full bg-rose-400/35 animate-pulse-ring" />
      )}
      {isSpeaking && (
        <span className="absolute inset-0 rounded-full bg-indigo-400/30 animate-pulse-ring" />
      )}

      <div
        className={`relative flex items-center justify-center w-full h-full rounded-3xl border-2 shadow-sm transition-colors ${
          isListening
            ? 'bg-rose-50 border-rose-300'
            : isSpeaking
              ? 'bg-indigo-50 border-indigo-300'
              : 'bg-gradient-to-b from-amber-50 to-indigo-50 border-indigo-200/80'
        } ${mood === 'idle' ? 'animate-float-slow' : ''}`}
      >
        <svg viewBox="0 0 100 100" className="w-[82%] h-[82%]" aria-hidden="true">
          {/* Evolution Level 3: 학자 갓 장식 */}
          {stage.level === 3 && (
            <g>
              <rect x="20" y="18" width="60" height="5" rx="2.5" fill="#1e293b" />
              <path d="M35 18 L40 6 L60 6 L65 18 Z" fill="#334155" />
              <circle cx="50" cy="11" r="2.2" fill="#f59e0b" />
            </g>
          )}

          {/* Evolution Level 2: 새싹 잎 */}
          {stage.level === 2 && (
            <g>
              <path d="M50 22 C50 13 60 9 66 14 C62 20 55 22 50 22 Z" fill="#10b981" />
              <path d="M50 22 C49 14 40 10 35 15 C39 20 45 22 50 22 Z" fill="#34d399" />
            </g>
          )}

          {/* 몸체 (알 -> 캐릭터) */}
          <path
            d={
              stage.level === 1
                ? 'M50 18 C70 18 82 44 82 64 C82 81 68 90 50 90 C32 90 18 81 18 64 C18 44 30 18 50 18 Z'
                : 'M50 22 C72 22 83 40 83 62 C83 80 69 90 50 90 C31 90 17 80 17 62 C17 40 28 22 50 22 Z'
            }
            fill={stage.level === 1 ? '#ffffff' : stage.level === 2 ? '#eef2ff' : '#fef3c7'}
            stroke="#4338ca"
            strokeWidth="3.2"
          />

          {/* 알 무늬 (Level 1) */}
          {stage.level === 1 && (
            <path
              d="M25 58 L35 50 L45 60 L56 49 L66 59 L76 52"
              fill="none"
              stroke="#c7d2fe"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* 눈 */}
          {isThinking ? (
            <g fill="#312e81">
              <circle cx="38" cy="54" r="3.2" />
              <circle cx="62" cy="54" r="3.2" />
              <path d="M33 46 L42 48" stroke="#312e81" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M67 46 L58 48" stroke="#312e81" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          ) : (
            <g>
              <circle cx="38" cy="54" r="4.2" fill="#1e1b4b" />
              <circle cx="62" cy="54" r="4.2" fill="#1e1b4b" />
              <circle cx="39.5" cy="52.4" r="1.4" fill="#ffffff" />
              <circle cx="63.5" cy="52.4" r="1.4" fill="#ffffff" />
            </g>
          )}

          {/* 볼터치 */}
          <ellipse cx="29" cy="62" rx="4.5" ry="2.6" fill="#fda4af" opacity="0.65" />
          <ellipse cx="71" cy="62" rx="4.5" ry="2.6" fill="#fda4af" opacity="0.65" />

          {/* 입 */}
          {isSpeaking ? (
            <ellipse cx="50" cy="66" rx="5.5" ry="4.5" fill="#4f46e5" />
          ) : isListening ? (
            <circle cx="50" cy="65" r="3.5" fill="#e11d48" />
          ) : (
            <path
              d="M43 65 Q50 71 57 65"
              fill="none"
              stroke="#1e1b4b"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          )}
        </svg>
      </div>
    </div>
  )
}
