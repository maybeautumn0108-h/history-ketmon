import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BookMarked,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  EyeOff,
  GraduationCap,
  Heart,
  Link2,
  Loader2,
  LogOut,
  MessageSquare,
  Plus,
  Radio,
  RefreshCw,
  Trophy,
  Users,
} from 'lucide-react'
import { getSupabaseClient, signOutTeacher } from '../../lib/supabase'
import { teacherService } from '../../services/teacherService'
import type {
  GoldenBellAnswer,
  KnowledgeDexItem,
  MonitoredStudent,
  QuestionType,
  RoomStatus,
  TeacherRoom,
  TeacherUser,
} from '../../types/yeokketmon'
import { getEvolutionStage, YeokketmonAvatar } from '../student/YeokketmonAvatar'
import { GoldenBellPanel } from './GoldenBellPanel'
import { RoomFormModal } from './RoomFormModal'
import { StudentDetailModal } from './StudentDetailModal'

interface TeacherDashboardProps {
  user: TeacherUser
  onSignOut: () => void
  onOpenStudentView: () => void
}

type SortKey = 'joined' | 'dex' | 'turns' | 'corrections'

const STATUS_OPTIONS: Array<{
  value: RoomStatus
  label: string
  description: string
  activeClass: string
}> = [
  {
    value: 'TEACHING',
    label: '구술 수업 중',
    description: '학생이 역켓몬을 가르치는 단계',
    activeClass: 'bg-emerald-600 text-white border-emerald-600',
  },
  {
    value: 'EMERGENCY_REVIEW',
    label: '1분 긴급 보충',
    description: '긴급 구술 지식 주입 모드',
    activeClass: 'bg-rose-600 text-white border-rose-600',
  },
  {
    value: 'GOLDEN_BELL',
    label: '골든벨 대결',
    description: 'Phase 4 일괄 평가 모드',
    activeClass: 'bg-amber-600 text-white border-amber-600',
  },
  {
    value: 'FINISHED',
    label: '수업 종료',
    description: '신규 입장 및 구술 마감',
    activeClass: 'bg-slate-800 text-white border-slate-800',
  },
]

function mapRealtimeStudentRow(row: Record<string, unknown>): MonitoredStudent {
  return {
    studentId: String(row.id ?? ''),
    roomId: String(row.room_id ?? ''),
    studentName: String(row.student_name ?? ''),
    agentName: String(row.agent_name ?? ''),
    hp: typeof row.hp === 'number' ? row.hp : 3,
    maxHp: 3,
    turnCount: typeof row.turn_count === 'number' ? row.turn_count : 0,
    selfCorrectionCount:
      typeof row.self_correction_count === 'number' ? row.self_correction_count : 0,
    knowledgeDex: Array.isArray(row.knowledge_dex) ? (row.knowledge_dex as KnowledgeDexItem[]) : [],
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
  }
}

function mapRealtimeAnswerRow(row: Record<string, unknown>): GoldenBellAnswer {
  return {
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
  }
}

export function TeacherDashboard({
  user,
  onSignOut,
  onOpenStudentView,
}: TeacherDashboardProps) {
  const [rooms, setRooms] = useState<TeacherRoom[]>([])
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null)
  const [students, setStudents] = useState<MonitoredStudent[]>([])
  const [answers, setAnswers] = useState<GoldenBellAnswer[]>([])
  const [activeTab, setActiveTab] = useState<'monitor' | 'golden-bell'>('monitor')

  const [isLoadingRooms, setIsLoadingRooms] = useState(true)
  const [isLoadingStudents, setIsLoadingStudents] = useState(false)
  const [isEvaluatingGoldenBell, setIsEvaluatingGoldenBell] = useState(false)
  const [isStartingEmergency, setIsStartingEmergency] = useState(false)
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null)
  const [isSavingRoom, setIsSavingRoom] = useState(false)
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)

  const [sortKey, setSortKey] = useState<SortKey>('joined')
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null)
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null)

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) ?? null,
    [rooms, selectedRoomId],
  )

  const selectedStudent = useMemo(
    () => students.find((s) => s.studentId === selectedStudentId) ?? null,
    [students, selectedStudentId],
  )

  const loadRooms = useCallback(async () => {
    setIsLoadingRooms(true)
    setError(null)
    try {
      const list = await teacherService.listRooms()
      setRooms(list)
      setSelectedRoomId((prev) => {
        if (prev && list.some((r) => r.id === prev)) return prev
        return list[0]?.id ?? null
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : '수업 방 목록을 불러오지 못했습니다.')
    } finally {
      setIsLoadingRooms(false)
    }
  }, [])

  const loadStudents = useCallback(async (roomId: string) => {
    setIsLoadingStudents(true)
    setError(null)
    try {
      const [list, gbAnswers] = await Promise.all([
        teacherService.listRoomStudents(roomId),
        teacherService.listGoldenBellAnswers(roomId),
      ])
      setStudents(list)
      setAnswers(gbAnswers)
      setRooms((prev) =>
        prev.map((r) => (r.id === roomId ? { ...r, studentCount: list.length } : r)),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : '접속 학생 현황을 불러오지 못했습니다.')
    } finally {
      setIsLoadingStudents(false)
    }
  }, [])

  useEffect(() => {
    void loadRooms()
  }, [loadRooms])

  useEffect(() => {
    if (!selectedRoomId) {
      setStudents([])
      setIsRealtimeConnected(false)
      return
    }
    void loadStudents(selectedRoomId)
  }, [selectedRoomId, loadStudents])

  // Supabase Realtime: 선택된 수업 방의 students 테이블 INSERT/UPDATE/DELETE 실시간 구독
  useEffect(() => {
    if (!selectedRoomId) return
    const supabase = getSupabaseClient()
    if (!supabase) return

    setIsRealtimeConnected(false)
    const channel = supabase
      .channel(`teacher-room-students-${selectedRoomId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'students',
          filter: `room_id=eq.${selectedRoomId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const incoming = mapRealtimeStudentRow(payload.new as Record<string, unknown>)
            setStudents((prev) => {
              const exists = prev.some((s) => s.studentId === incoming.studentId)
              const next = exists
                ? prev.map((s) => (s.studentId === incoming.studentId ? incoming : s))
                : [...prev, incoming]
              setRooms((rPrev) =>
                rPrev.map((r) =>
                  r.id === selectedRoomId ? { ...r, studentCount: next.length } : r,
                ),
              )
              return next
            })
          } else if (payload.eventType === 'UPDATE') {
            const updated = mapRealtimeStudentRow(payload.new as Record<string, unknown>)
            setStudents((prev) => {
              const exists = prev.some((s) => s.studentId === updated.studentId)
              return exists
                ? prev.map((s) => (s.studentId === updated.studentId ? updated : s))
                : [...prev, updated]
            })
          } else if (payload.eventType === 'DELETE') {
            const deletedId = String((payload.old as Record<string, unknown>)?.id ?? '')
            setStudents((prev) => {
              const next = prev.filter((s) => s.studentId !== deletedId)
              setRooms((rPrev) =>
                rPrev.map((r) =>
                  r.id === selectedRoomId ? { ...r, studentCount: next.length } : r,
                ),
              )
              return next
            })
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'golden_bell_answers',
          filter: `room_id=eq.${selectedRoomId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const incoming = mapRealtimeAnswerRow(payload.new as Record<string, unknown>)
            setAnswers((prev) => {
              const exists = prev.some((a) => a.id === incoming.id)
              return exists
                ? prev.map((a) => (a.id === incoming.id ? incoming : a))
                : [incoming, ...prev]
            })
          }
        },
      )
      .subscribe((status) => {
        setIsRealtimeConnected(status === 'SUBSCRIBED')
      })

    return () => {
      void supabase.removeChannel(channel)
      setIsRealtimeConnected(false)
    }
  }, [selectedRoomId])

  useEffect(() => {
    if (!copiedType) return
    const timer = window.setTimeout(() => setCopiedType(null), 2000)
    return () => window.clearTimeout(timer)
  }, [copiedType])

  const handleSaveRoom = async (payload: { topic: string; hiddenKeywords: string[] }) => {
    setIsSavingRoom(true)
    try {
      if (modalMode === 'create') {
        const created = await teacherService.createRoom(payload)
        setRooms((prev) => [created, ...prev])
        setSelectedRoomId(created.id)
      } else if (modalMode === 'edit' && selectedRoom) {
        const updated = await teacherService.updateRoom(selectedRoom.id, payload)
        setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      }
      setModalMode(null)
    } finally {
      setIsSavingRoom(false)
    }
  }

  const handleStatusChange = async (nextStatus: RoomStatus) => {
    if (!selectedRoom || selectedRoom.status === nextStatus || isUpdatingStatus) return
    setIsUpdatingStatus(true)
    setError(null)
    try {
      const updated = await teacherService.updateRoom(selectedRoom.id, { status: nextStatus })
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
    } catch (err) {
      setError(err instanceof Error ? err.message : '방 상태를 변경하지 못했습니다.')
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  const handleEvaluateGoldenBell = async (payload: {
    questionType: QuestionType
    questionText: string
    rubric: string
  }) => {
    if (!selectedRoom) return
    setIsEvaluatingGoldenBell(true)
    setError(null)
    try {
      const result = await teacherService.evaluateGoldenBell({
        roomId: selectedRoom.id,
        questionType: payload.questionType,
        questionText: payload.questionText,
        rubric: payload.rubric,
      })

      setRooms((prev) =>
        prev.map((r) =>
          r.id === selectedRoom.id
            ? { ...r, status: 'GOLDEN_BELL', currentQuestion: result.question }
            : r,
        ),
      )
      setAnswers((prev) => {
        const otherQuestions = prev.filter((a) => a.questionId !== result.question.id)
        return [...result.answers, ...otherQuestions]
      })
      // Reload students to ensure updated HP is reflected immediately
      const refreshedStudents = await teacherService.listRoomStudents(selectedRoom.id)
      setStudents(refreshedStudents)
    } finally {
      setIsEvaluatingGoldenBell(false)
    }
  }

  const handleStartEmergencyReview = async (durationSec = 60) => {
    if (!selectedRoom) return
    setIsStartingEmergency(true)
    setError(null)
    try {
      const result = await teacherService.startEmergencyReview(selectedRoom.id, durationSec)
      setRooms((prev) =>
        prev.map((r) =>
          r.id === selectedRoom.id
            ? { ...r, status: result.status, currentQuestion: result.currentQuestion }
            : r,
        ),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : '긴급 보충 타임을 시작하지 못했습니다.')
    } finally {
      setIsStartingEmergency(false)
    }
  }

  const handleUpdateAnswerVerdict = async (
    answerId: string,
    payload: { isCorrect: boolean; teacherApproved: boolean },
  ) => {
    setError(null)
    const result = await teacherService.updateAnswerVerdict(answerId, payload)
    setAnswers((prev) => prev.map((a) => (a.id === result.answer.id ? result.answer : a)))
    setStudents((prev) =>
      prev.map((s) =>
        s.studentId === result.answer.studentId ? { ...s, hp: result.studentHp } : s,
      ),
    )
  }

  const handleCopy = async (type: 'code' | 'link') => {
    if (!selectedRoom) return
    const text =
      type === 'code'
        ? selectedRoom.roomCode
        : `${window.location.origin}/?room=${selectedRoom.roomCode}`
    try {
      await navigator.clipboard.writeText(text)
      setCopiedType(type)
    } catch {
      // ignore clipboard errors
    }
  }

  const handleLogout = async () => {
    await signOutTeacher()
    onSignOut()
  }

  const sortedStudents = useMemo(() => {
    const copy = [...students]
    switch (sortKey) {
      case 'dex':
        return copy.sort((a, b) => b.knowledgeDex.length - a.knowledgeDex.length)
      case 'turns':
        return copy.sort((a, b) => b.turnCount - a.turnCount)
      case 'corrections':
        return copy.sort((a, b) => b.selfCorrectionCount - a.selfCorrectionCount)
      case 'joined':
      default:
        return copy.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    }
  }, [students, sortKey])

  const classStats = useMemo(() => {
    const totalStudents = students.length
    const totalTurns = students.reduce((sum, s) => sum + s.turnCount, 0)
    const totalDexNodes = students.reduce((sum, s) => sum + s.knowledgeDex.length, 0)
    const totalCorrections = students.reduce((sum, s) => sum + s.selfCorrectionCount, 0)
    return {
      totalStudents,
      avgTurns: totalStudents > 0 ? (totalTurns / totalStudents).toFixed(1) : '0.0',
      totalDexNodes,
      totalCorrections,
    }
  }, [students])

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      {/* 상단 네비게이션 */}
      <header className="sticky top-0 z-20 bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-500 text-white flex items-center justify-center shadow-xs shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                역켓몬 교사 대시보드
              </h1>
              <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenStudentView}
              className="text-xs font-semibold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-xl border border-slate-700 transition-colors cursor-pointer"
            >
              학생 화면
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-rose-300 px-3 py-1.5 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              로그아웃
            </button>
          </div>
        </div>
      </header>

      {/* 본문 */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 좌측: 내 수업 방 목록 */}
        <aside className="lg:col-span-3 space-y-4">
          <button
            type="button"
            onClick={() => setModalMode('create')}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            새 수업 방 개설
          </button>

          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-slate-700">개설한 수업 방 ({rooms.length})</h2>
              <button
                type="button"
                onClick={() => void loadRooms()}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
                title="방 목록 새로고침"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRooms ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {isLoadingRooms ? (
                <div className="p-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  불러오는 중...
                </div>
              ) : rooms.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 leading-relaxed">
                  아직 개설한 수업 방이 없습니다.
                  <br />위 버튼으로 첫 수업 방을 열어 보세요!
                </div>
              ) : (
                rooms.map((room) => {
                  const isSelected = room.id === selectedRoomId
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => setSelectedRoomId(room.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-indigo-50/90' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-extrabold text-xs px-2 py-0.5 rounded-md bg-slate-900 text-white tracking-wider">
                          {room.roomCode}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                          <Users className="w-3 h-3" />
                          {room.studentCount}명
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 mt-2 line-clamp-2">
                        {room.topic}
                      </p>
                      <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-400">
                        <span>키워드 {room.hiddenKeywords.length}개</span>
                        <span>
                          {STATUS_OPTIONS.find((s) => s.value === room.status)?.label ?? room.status}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </aside>

        {/* 우측: 선택된 방 실시간 학급 모니터링 */}
        <main className="lg:col-span-9 space-y-5">
          {error && (
            <div className="flex items-center gap-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!selectedRoom ? (
            <div className="bg-white rounded-3xl border-2 border-dashed border-slate-200 p-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                <GraduationCap className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">
                수업 방을 개설하고 학생들을 초대해 보세요
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                단원명과 비공개 성취기준 키워드를 입력하면 6자리 방 코드가 즉시 발급되며, 학생들의
                구술 학습과 지식 도감 완성을 실시간으로 모니터링할 수 있습니다.
              </p>
              <button
                type="button"
                onClick={() => setModalMode('create')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm cursor-pointer mt-2"
              >
                <Plus className="w-4 h-4" />
                첫 수업 방 개설하기
              </button>
            </div>
          ) : (
            <>
              {/* 대형 방 코드 & 상태 컨트롤러 */}
              <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-5">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <Radio
                          className={`w-3.5 h-3.5 ${
                            isRealtimeConnected ? 'text-emerald-600 animate-pulse' : 'text-slate-400'
                          }`}
                        />
                        {isRealtimeConnected ? 'Realtime 실시간 동기화 중' : 'Realtime 연결 중...'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setModalMode('edit')}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-700 px-2 py-0.5 rounded-lg hover:bg-indigo-50 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        주제/키워드 수정
                      </button>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                      {selectedRoom.topic}
                    </h2>
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800">
                        <EyeOff className="w-3.5 h-3.5" />
                        비공개 키워드:
                      </span>
                      {selectedRoom.hiddenKeywords.length === 0 ? (
                        <span className="text-xs text-slate-400">없음</span>
                      ) : (
                        selectedRoom.hiddenKeywords.map((kw) => (
                          <span
                            key={kw}
                            className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200"
                          >
                            {kw}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* 프로젝터용 6자리 방 코드 카드 */}
                  <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-col items-center justify-center min-w-[210px] shrink-0">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-indigo-300">
                      학생 입장 방 코드
                    </span>
                    <span className="text-3xl font-mono font-black tracking-[0.22em] mt-1">
                      {selectedRoom.roomCode}
                    </span>
                    <div className="flex items-center gap-1.5 mt-3 w-full">
                      <button
                        type="button"
                        onClick={() => void handleCopy('code')}
                        className="flex-1 inline-flex items-center justify-center gap-1 text-[11px] font-bold py-1.5 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                      >
                        {copiedType === 'code' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-300" />
                            복사됨
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            코드 복사
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopy('link')}
                        className="flex-1 inline-flex items-center justify-center gap-1 text-[11px] font-bold py-1.5 px-2.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 transition-colors cursor-pointer"
                      >
                        {copiedType === 'link' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-200" />
                            링크 복사됨
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3 h-3" />
                            입장 링크
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* 수업 상태 전환 바 */}
                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold text-slate-600">실시간 수업 단계 제어</span>
                  <div className="flex flex-wrap gap-1.5">
                    {STATUS_OPTIONS.map((opt) => {
                      const active = selectedRoom.status === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={isUpdatingStatus}
                          onClick={() => void handleStatusChange(opt.value)}
                          title={opt.description}
                          className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                            active
                              ? opt.activeClass
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>

              {/* 모드 전환 탭 (학급 모니터링 vs 골든벨 대결·전광판) */}
              <div className="flex items-center gap-2 p-1.5 bg-white rounded-2xl border border-slate-200/90 shadow-2xs w-fit">
                <button
                  type="button"
                  onClick={() => setActiveTab('monitor')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    activeTab === 'monitor'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  학급 실시간 모니터링 ({students.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('golden-bell')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    activeTab === 'golden-bell'
                      ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-amber-50 hover:text-amber-900'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  골든벨 대결 · 전광판
                </button>
              </div>

              {activeTab === 'golden-bell' ? (
                <GoldenBellPanel
                  room={selectedRoom}
                  students={students}
                  answers={answers}
                  isEvaluating={isEvaluatingGoldenBell}
                  isStartingEmergency={isStartingEmergency}
                  onEvaluate={handleEvaluateGoldenBell}
                  onStartEmergencyReview={handleStartEmergencyReview}
                  onResumeTeaching={() => handleStatusChange('TEACHING')}
                  onUpdateVerdict={handleUpdateAnswerVerdict}
                />
              ) : (
              <>
              {/* 학급 요약 지표 4종 */}
              <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    접속 학생
                    <Users className="w-4 h-4 text-indigo-500" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
                    {classStats.totalStudents}
                    <span className="text-xs font-semibold text-slate-400 ml-1">명</span>
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    평균 구술 턴
                    <MessageSquare className="w-4 h-4 text-sky-500" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
                    {classStats.avgTurns}
                    <span className="text-xs font-semibold text-slate-400 ml-1">턴</span>
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    누적 지식 카드
                    <BookMarked className="w-4 h-4 text-amber-500" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
                    {classStats.totalDexNodes}
                    <span className="text-xs font-semibold text-slate-400 ml-1">개</span>
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    오개념 자가 수정
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
                    {classStats.totalCorrections}
                    <span className="text-xs font-semibold text-slate-400 ml-1">회</span>
                  </p>
                </div>
              </section>

              {/* 실시간 학생 현황판 */}
              <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      학급 실시간 모니터링 현황판
                    </h3>
                    <button
                      type="button"
                      onClick={() => void loadStudents(selectedRoom.id)}
                      className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
                      title="학생 목록 수동 새로고침"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStudents ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        ['joined', '입장순'],
                        ['dex', '도감 완성도순'],
                        ['turns', '대화 턴순'],
                        ['corrections', '자가 수정순'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSortKey(key)}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                          sortKey === key
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-5">
                  {isLoadingStudents && students.length === 0 ? (
                    <div className="py-14 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      학생 현황을 불러오는 중...
                    </div>
                  ) : sortedStudents.length === 0 ? (
                    <div className="py-14 text-center space-y-2">
                      <p className="text-sm font-bold text-slate-700">
                        아직 입장한 학생이 없습니다
                      </p>
                      <p className="text-xs text-slate-500">
                        학생들에게 방 코드{' '}
                        <strong className="font-mono text-indigo-700">{selectedRoom.roomCode}</strong>
                        를 안내하면 입장 즉시 이곳에 실시간으로 표시됩니다.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {sortedStudents.map((student) => {
                        const stage = getEvolutionStage(student.knowledgeDex.length)
                        const latestConcept =
                          student.knowledgeDex[student.knowledgeDex.length - 1]
                        const progressPercent = Math.min(100, student.knowledgeDex.length * 25)

                        return (
                          <button
                            key={student.studentId}
                            type="button"
                            onClick={() => setSelectedStudentId(student.studentId)}
                            className="text-left bg-slate-50/70 hover:bg-indigo-50/50 rounded-2xl border border-slate-200/90 hover:border-indigo-300 p-4 transition-all space-y-3 cursor-pointer group"
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-center gap-3 min-w-0">
                                <YeokketmonAvatar
                                  knowledgeCount={student.knowledgeDex.length}
                                  mood="idle"
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-extrabold text-slate-900 truncate group-hover:text-indigo-700">
                                    {student.studentName}
                                  </p>
                                  <p className="text-xs text-slate-500 truncate">
                                    {student.agentName}
                                  </p>
                                  <span
                                    className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${stage.badgeClass}`}
                                  >
                                    {stage.label}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                                {Array.from({ length: student.maxHp }).map((_, idx) => (
                                  <Heart
                                    key={idx}
                                    className={`w-3.5 h-3.5 ${
                                      idx < student.hp
                                        ? 'fill-rose-500 text-rose-500'
                                        : 'fill-slate-100 text-slate-300'
                                    }`}
                                  />
                                ))}
                              </div>
                            </div>

                            {/* 도감 완성도 게이지 */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-slate-600">지식 도감 완성도</span>
                                <span className="font-bold text-indigo-700">
                                  {student.knowledgeDex.length}개 개념
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-amber-500 transition-all duration-500"
                                  style={{ width: `${progressPercent}%` }}
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1 border-t border-slate-200/70">
                              <span>
                                구술 <strong className="text-slate-900">{student.turnCount}턴</strong>
                              </span>
                              <span>
                                자가 수정{' '}
                                <strong className="text-emerald-700">
                                  {student.selfCorrectionCount}회
                                </strong>
                              </span>
                            </div>

                            <p className="text-[11px] text-slate-500 truncate bg-white rounded-lg px-2.5 py-1.5 border border-slate-200/70">
                              {latestConcept
                                ? `최근 학습: ${latestConcept.title}`
                                : '아직 기록된 개념 카드가 없습니다'}
                            </p>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </section>
              </>
              )}
            </>
          )}
        </main>
      </div>

      {/* 방 개설 / 수정 모달 */}
      {modalMode && (
        <RoomFormModal
          mode={modalMode}
          initialTopic={modalMode === 'edit' ? selectedRoom?.topic : ''}
          initialKeywords={modalMode === 'edit' ? selectedRoom?.hiddenKeywords : []}
          isSaving={isSavingRoom}
          onClose={() => setModalMode(null)}
          onSubmit={handleSaveRoom}
        />
      )}

      {/* 학생 도감 & 구술 로그 상세 모달 */}
      {selectedStudent && (
        <StudentDetailModal
          student={selectedStudent}
          onClose={() => setSelectedStudentId(null)}
        />
      )}
    </div>
  )
}
