import { getApiBaseUrl, getTeacherAccessToken } from '../lib/supabase'
import type {
  ChatMessage,
  GoldenBellAnswer,
  MonitoredStudent,
  QuestionType,
  RoomQuestion,
  RoomStatus,
  TeacherRoom,
} from '../types/yeokketmon'

async function teacherFetch<T>(
  path: string,
  options: { method: 'GET' | 'POST' | 'PATCH'; body?: unknown } = { method: 'GET' },
): Promise<T> {
  const token = await getTeacherAccessToken()
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method: options.method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T
  if (!response.ok) {
    throw new Error(data.error || `교사 API 요청 실패 (${response.status})`)
  }
  return data
}

export const teacherService = {
  async listRooms(): Promise<TeacherRoom[]> {
    const data = await teacherFetch<{ rooms: TeacherRoom[] }>('/api/teacher/rooms', {
      method: 'GET',
    })
    return data.rooms
  },

  async createRoom(payload: { topic: string; hiddenKeywords: string[] }): Promise<TeacherRoom> {
    const data = await teacherFetch<{ room: TeacherRoom }>('/api/teacher/rooms', {
      method: 'POST',
      body: payload,
    })
    return data.room
  },

  async updateRoom(
    roomId: string,
    payload: { topic?: string; hiddenKeywords?: string[]; status?: RoomStatus },
  ): Promise<TeacherRoom> {
    const data = await teacherFetch<{ room: TeacherRoom }>(
      `/api/teacher/rooms/${encodeURIComponent(roomId)}`,
      {
        method: 'PATCH',
        body: payload,
      },
    )
    return data.room
  },

  async listRoomStudents(roomId: string): Promise<MonitoredStudent[]> {
    const data = await teacherFetch<{ students: MonitoredStudent[] }>(
      `/api/teacher/rooms/${encodeURIComponent(roomId)}/students`,
      { method: 'GET' },
    )
    return data.students
  },

  async getStudentLogs(
    studentId: string,
  ): Promise<{ student: MonitoredStudent; chatLogs: ChatMessage[] }> {
    return teacherFetch<{ student: MonitoredStudent; chatLogs: ChatMessage[] }>(
      `/api/teacher/students/${encodeURIComponent(studentId)}/logs`,
      { method: 'GET' },
    )
  },

  // Phase 4: Golden Bell & 1-Minute Emergency Review
  async evaluateGoldenBell(payload: {
    roomId: string
    questionType: QuestionType
    questionText: string
    rubric: string
    timeLimitSec?: number
  }): Promise<{
    question: RoomQuestion
    answers: GoldenBellAnswer[]
    evaluatedCount: number
  }> {
    return teacherFetch('/api/golden-bell/evaluate', {
      method: 'POST',
      body: payload,
    })
  },

  async listGoldenBellAnswers(roomId: string, questionId?: string): Promise<GoldenBellAnswer[]> {
    const query = questionId ? `?questionId=${encodeURIComponent(questionId)}` : ''
    const data = await teacherFetch<{ answers: GoldenBellAnswer[] }>(
      `/api/teacher/rooms/${encodeURIComponent(roomId)}/golden-bell-answers${query}`,
      { method: 'GET' },
    )
    return data.answers
  },

  async updateAnswerVerdict(
    answerId: string,
    payload: { isCorrect?: boolean; teacherApproved?: boolean },
  ): Promise<{ answer: GoldenBellAnswer; studentHp: number }> {
    return teacherFetch(`/api/golden-bell/answers/${encodeURIComponent(answerId)}`, {
      method: 'PATCH',
      body: payload,
    })
  },

  async startEmergencyReview(
    roomId: string,
    durationSec = 60,
  ): Promise<{
    status: 'EMERGENCY_REVIEW'
    emergencyEndsAt: string
    durationSec: number
    currentQuestion: RoomQuestion
  }> {
    return teacherFetch(
      `/api/teacher/rooms/${encodeURIComponent(roomId)}/emergency-review`,
      {
        method: 'POST',
        body: { durationSec },
      },
    )
  },
}
