import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { getCurrentTeacherUser } from '../../lib/supabase'
import type { TeacherUser } from '../../types/yeokketmon'
import { TeacherAuthScreen } from './TeacherAuthScreen'
import { TeacherDashboard } from './TeacherDashboard'

interface TeacherPortalProps {
  onBackToStudent: () => void
}

export function TeacherPortal({ onBackToStudent }: TeacherPortalProps) {
  const [teacher, setTeacher] = useState<TeacherUser | null>(null)
  const [isCheckingSession, setIsCheckingSession] = useState(true)

  useEffect(() => {
    let active = true
    getCurrentTeacherUser()
      .then((user) => {
        if (active) setTeacher(user)
      })
      .finally(() => {
        if (active) setIsCheckingSession(false)
      })

    return () => {
      active = false
    }
  }, [])

  if (isCheckingSession) {
    return (
      <div className="min-h-screen bg-slate-900 text-indigo-100 flex items-center justify-center gap-2 text-sm">
        <Loader2 className="w-5 h-5 animate-spin" />
        교사 세션을 확인하는 중...
      </div>
    )
  }

  if (!teacher) {
    return (
      <TeacherAuthScreen
        onAuthenticated={setTeacher}
        onBackToStudent={onBackToStudent}
      />
    )
  }

  return (
    <TeacherDashboard
      user={teacher}
      onSignOut={() => setTeacher(null)}
      onOpenStudentView={onBackToStudent}
    />
  )
}
