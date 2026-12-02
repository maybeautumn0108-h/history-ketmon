import { useCallback, useEffect, useState } from 'react'

export function useSpeechSynthesis(defaultLang = 'ko-KR') {
  const [isSupported] = useState<boolean>(() => {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
  })
  const [autoSpeak, setAutoSpeak] = useState(true)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null)
  const [koreanVoice, setKoreanVoice] = useState<SpeechSynthesisVoice | null>(null)

  useEffect(() => {
    if (!isSupported) return

    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices()
      const exactKo = voices.find((v) => v.lang.toLowerCase() === 'ko-kr')
      const anyKo = voices.find((v) => v.lang.toLowerCase().startsWith('ko'))
      setKoreanVoice(exactKo ?? anyKo ?? null)
    }

    pickVoice()
    window.speechSynthesis.onvoiceschanged = pickVoice

    return () => {
      window.speechSynthesis.onvoiceschanged = null
      window.speechSynthesis.cancel()
    }
  }, [isSupported])

  const stop = useCallback(() => {
    if (!isSupported) return
    window.speechSynthesis.cancel()
    setIsSpeaking(false)
    setSpeakingMessageId(null)
  }, [isSupported])

  const speak = useCallback(
    (text: string, messageId?: string) => {
      if (!isSupported || !text.trim()) return

      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = defaultLang
      utterance.rate = 1.03
      utterance.pitch = 1.08
      if (koreanVoice) {
        utterance.voice = koreanVoice
      }

      utterance.onstart = () => {
        setIsSpeaking(true)
        setSpeakingMessageId(messageId ?? null)
      }
      utterance.onend = () => {
        setIsSpeaking(false)
        setSpeakingMessageId(null)
      }
      utterance.onerror = () => {
        setIsSpeaking(false)
        setSpeakingMessageId(null)
      }

      window.speechSynthesis.speak(utterance)
    },
    [defaultLang, isSupported, koreanVoice],
  )

  const toggleAutoSpeak = useCallback(() => {
    setAutoSpeak((prev) => {
      const next = !prev
      if (!next) {
        stop()
      }
      return next
    })
  }, [stop])

  return {
    isSupported,
    autoSpeak,
    isSpeaking,
    speakingMessageId,
    speak,
    stop,
    toggleAutoSpeak,
  }
}
