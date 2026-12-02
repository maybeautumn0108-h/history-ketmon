import { useEffect, useState } from 'react'

export function useCountdown(targetIso: string | null | undefined): number {
  const computeRemaining = () => {
    if (!targetIso) return 0
    const diffMs = Date.parse(targetIso) - Date.now()
    if (!Number.isFinite(diffMs) || diffMs <= 0) return 0
    return Math.ceil(diffMs / 1000)
  }

  const [remainingSec, setRemainingSec] = useState<number>(computeRemaining)

  useEffect(() => {
    setRemainingSec(computeRemaining())
    if (!targetIso) return

    const interval = window.setInterval(() => {
      const next = computeRemaining()
      setRemainingSec(next)
      if (next <= 0) {
        window.clearInterval(interval)
      }
    }, 250)

    return () => window.clearInterval(interval)
  }, [targetIso])

  return remainingSec
}

export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}
