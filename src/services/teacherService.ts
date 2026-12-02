import { getApiBaseUrl, getTeacherAccessToken } from '../lib/supabase'
import type {
  ChatMessage,
  MonitoredStudent,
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
}
