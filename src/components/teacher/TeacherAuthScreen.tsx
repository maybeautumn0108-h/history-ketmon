import { useState, type FormEvent } from 'react'
import { ArrowLeft, CheckCircle2, GraduationCap, Loader2, Lock, Mail } from 'lucide-react'
import {
  isLiveBackendConfigured,
  signInTeacherWithPassword,
  signUpTeacherWithPassword,
} from '../../lib/supabase'
import type { TeacherUser } from '../../types/yeokketmon'

interface TeacherAuthScreenProps {
  onAuthenticated: (user: TeacherUser) => void
  onBackToStudent: () => void
}

export function TeacherAuthScreen({
  onAuthenticated,
  onBackToStudent,
}: TeacherAuthScreenProps) {
  const isLive = isLiveBackendConfigured()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isLive || isSubmitting) return

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('올바른 이메일 주소를 입력해 주세요.')
      return
    }
    if (password.length < 6) {
      setError('비밀번호는 6자 이상으로 입력해 주세요.')
      return
    }

    setError(null)
    setInfoMessage(null)
    setIsSubmitting(true)

    try {
      if (mode === 'login') {
        const user = await signInTeacherWithPassword(trimmedEmail, password)
        onAuthenticated(user)
      } else {
        const result = await signUpTeacherWithPassword(trimmedEmail, password)
        if (result.user) {
          onAuthenticated(result.user)
        } else if (result.needsEmailConfirmation) {
          setInfoMessage(
            `${trimmedEmail}로 인증 메일이 발송되었습니다. 메일함에서 인증 링크를 클릭한 뒤 로그인해 주세요.`,
          )
          setMode('login')
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '인증 처리 중 오류가 발생했습니다.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <button
          type="button"
          onClick={onBackToStudent}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-200 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          학생 입장 화면으로 돌아가기
        </button>

        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden">
          <div className="bg-gradient-to-r from-indigo-600 to-indigo-800 px-7 py-6 text-white">
            <div className="inline-flex items-center gap-2 text-xs font-semibold px-2.5 py-1 rounded-full bg-white/15 border border-white/20 mb-3">
              <GraduationCap className="w-3.5 h-3.5 text-amber-300" />
              교사용 대시보드
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">역켓몬 수업 관리</h1>
            <p className="text-xs text-indigo-100 mt-1">
              수업 방 개설, 6자리 방 코드 발급 및 학급 실시간 현황 모니터링
            </p>
          </div>

          <div className="p-7 space-y-5">
            {!isLive && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3.5">
                교사용 대시보드는 Supabase 및 Workers 환경 변수가 설정된 실시간 연동 모드에서
                사용할 수 있습니다.
              </div>
            )}

            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100">
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setError(null)
                }}
                className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                교사 로그인
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup')
                  setError(null)
                }}
                className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                교사 계정 가입
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="teacher-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  교사 이메일
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="teacher-email"
                    type="email"
                    required
                    disabled={!isLive || isSubmitting}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="teacher@school.kr"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="teacher-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  비밀번호 (6자 이상)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="teacher-password"
                    type="password"
                    required
                    minLength={6}
                    disabled={!isLive || isSubmitting}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-slate-50"
                  />
                </div>
              </div>

              {infoMessage && (
                <div className="flex items-start gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMessage}</span>
                </div>
              )}

              {error && (
                <div className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={!isLive || isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold text-sm shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === 'login' ? '교사 대시보드 로그인' : '교사 계정으로 가입하기'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
