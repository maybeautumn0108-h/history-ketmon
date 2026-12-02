import { useCallback, useEffect, useRef, useState } from 'react'

interface SpeechRecognitionAlternativeLike {
  transcript: string
  confidence: number
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionResultListLike {
  length: number
  [index: number]: SpeechRecognitionResultLike
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number
  results: SpeechRecognitionResultListLike
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string
  message?: string
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onstart: ((event: Event) => void) | null
  onend: ((event: Event) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
}

function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return '마이크 권한이 차단되어 있습니다. 브라우저 주소창에서 마이크 권한을 허용해 주세요.'
    case 'no-speech':
      return '음성이 감지되지 않았습니다. 버튼을 누른 상태에서 또렷하게 말해 보세요.'
    case 'audio-capture':
      return '사용 가능한 마이크를 찾을 수 없습니다. 기기의 마이크 연결을 확인해 주세요.'
    case 'network':
      return '음성 인식 서버와 통신하지 못했습니다. 네트워크 상태를 확인해 주세요.'
    case 'aborted':
      return ''
    default:
      return `음성 인식 중 오류가 발생했습니다. (${code})`
  }
}

interface UseSpeechRecognitionOptions {
  lang?: string
  onTranscriptCommit: (transcript: string) => void
}

export function useSpeechRecognition({
  lang = 'ko-KR',
  onTranscriptCommit,
}: UseSpeechRecognitionOptions) {
  const [isSupported] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  })

  const [isListening, setIsListening] = useState(false)
  const [interimTranscript, setInterimTranscript] = useState('')
  const [error, setError] = useState<string | null>(null)

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const accumulatedFinalRef = useRef('')
  const latestInterimRef = useRef('')
  const committedRef = useRef(false)
  const onCommitRef = useRef(onTranscriptCommit)

  useEffect(() => {
    onCommitRef.current = onTranscriptCommit
  }, [onTranscriptCommit])

  const flushTranscript = useCallback(() => {
    if (committedRef.current) return
    const merged = `${accumulatedFinalRef.current} ${latestInterimRef.current}`
      .replace(/\s+/g, ' ')
      .trim()

    if (merged) {
      committedRef.current = true
      onCommitRef.current(merged)
    }
    accumulatedFinalRef.current = ''
    latestInterimRef.current = ''
    setInterimTranscript('')
  }, [])

  const startListening = useCallback(() => {
    if (!isSupported || isListening) return
    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognitionCtor) return

    setError(null)
    accumulatedFinalRef.current = ''
    latestInterimRef.current = ''
    committedRef.current = false
    setInterimTranscript('')

    try {
      const recognition = new SpeechRecognitionCtor()
      recognition.lang = lang
      recognition.continuous = true
      recognition.interimResults = true
      recognition.maxAlternatives = 1

      recognition.onstart = () => {
        setIsListening(true)
      }

      recognition.onresult = (event) => {
        let finalChunk = ''
        let interimChunk = ''

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i]
          const text = result[0]?.transcript ?? ''
          if (result.isFinal) {
            finalChunk += `${text} `
          } else {
            interimChunk += text
          }
        }

        if (finalChunk) {
          accumulatedFinalRef.current = `${accumulatedFinalRef.current} ${finalChunk}`
            .replace(/\s+/g, ' ')
            .trim()
        }
        latestInterimRef.current = interimChunk.trim()

        const preview = `${accumulatedFinalRef.current} ${latestInterimRef.current}`
          .replace(/\s+/g, ' ')
          .trim()
        setInterimTranscript(preview)
      }

      recognition.onerror = (event) => {
        const message = mapSpeechError(event.error)
        if (message) {
          setError(message)
        }
      }

      recognition.onend = () => {
        setIsListening(false)
        flushTranscript()
        recognitionRef.current = null
      }

      recognitionRef.current = recognition
      recognition.start()
    } catch {
      setIsListening(false)
      setError('마이크를 시작할 수 없습니다. 브라우저 권한 또는 HTTPS 환경을 확인해 주세요.')
    }
  }, [flushTranscript, isListening, isSupported, lang])

  const stopListening = useCallback(() => {
    const recognition = recognitionRef.current
    if (!recognition) return
    try {
      recognition.stop()
    } catch {
      setIsListening(false)
      flushTranscript()
    }
  }, [flushTranscript])

  const clearError = useCallback(() => setError(null), [])

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort()
      } catch {
        // ignore cleanup errors
      }
    }
  }, [])

  return {
    isSupported,
    isListening,
    interimTranscript,
    error,
    clearError,
    startListening,
    stopListening,
  }
}
