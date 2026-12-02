import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { HttpError } from '../src/chatHandler.ts'
import type { YeokketmonRepository } from '../src/supabase.ts'
import {
  generateRoomCode,
  handleCreateTeacherRoom,
  handleGetStudentLogs,
  handleListRoomStudents,
  handleUpdateTeacherRoom,
  sanitizeHiddenKeywords,
} from '../src/teacherHandler.ts'
import type { ChatLogRow, RoomRow, StudentRow, TeacherRoomPayload, VerifiedAuthUser } from '../src/types.ts'

const teacherA: VerifiedAuthUser = { id: 'teacher-a', email: 'a@school.kr', isAnonymous: false }
const teacherB: VerifiedAuthUser = { id: 'teacher-b', email: 'b@school.kr', isAnonymous: false }
const anonStudent: VerifiedAuthUser = { id: 'anon-1', email: null, isAnonymous: true }

function createTeacherRepoStub() {
  const rooms: RoomRow[] = []
  const secrets = new Map<string, string[]>()
  const students: StudentRow[] = []
  const logs: ChatLogRow[] = []

  const repo: YeokketmonRepository = {
    async verifyAuthUserId() {
      return null
    },
    async findRoomByCode(code) {
      return rooms.find((r) => r.room_code === code) ?? null
    },
    async getRoomById(id) {
      return rooms.find((r) => r.id === id) ?? null
    },
    async getRoomHiddenKeywords(r) {
      return secrets.get(r.id) ?? []
    },
    async findOrCreateStudent() {
      throw new Error('unused')
    },
    async getStudentWithRoom(studentId) {
      const student = students.find((s) => s.id === studentId)
      if (!student) return null
      const room = rooms.find((r) => r.id === student.room_id)
      if (!room) return null
      return { student, room }
    },
    async getRecentChatLogs(studentId) {
      return logs.filter((l) => l.student_id === studentId)
    },
    async insertChatTurn() {
      return []
    },
    async updateStudentTurnCount() {},
    async updateStudentKnowledgeDex() {},
    async listTeacherRooms(teacherId): Promise<TeacherRoomPayload[]> {
      return rooms
        .filter((r) => r.teacher_id === teacherId)
        .map((r) => ({
          id: r.id,
          roomCode: r.room_code,
          topic: r.topic,
          hiddenKeywords: secrets.get(r.id) ?? [],
          status: r.status,
          currentQuestion: r.current_question,
          studentCount: students.filter((s) => s.room_id === r.id).length,
          createdAt: r.created_at,
        }))
    },
    async createTeacherRoom({ teacherId, roomCode, topic, hiddenKeywords }): Promise<TeacherRoomPayload> {
      const room: RoomRow = {
        id: `room-${rooms.length + 1}`,
        room_code: roomCode,
        teacher_id: teacherId,
        topic,
        hidden_keywords: [],
        status: 'TEACHING',
        current_question: null,
        created_at: new Date().toISOString(),
      }
      rooms.push(room)
      secrets.set(room.id, hiddenKeywords)
      return {
        id: room.id,
        roomCode: room.room_code,
        topic: room.topic,
        hiddenKeywords,
        status: room.status,
        currentQuestion: null,
        studentCount: 0,
        createdAt: room.created_at,
      }
    },
    async updateTeacherRoom({ roomId, topic, hiddenKeywords, status }): Promise<TeacherRoomPayload> {
      const room = rooms.find((r) => r.id === roomId)!
      if (topic !== undefined) room.topic = topic
      if (status !== undefined) room.status = status
      if (hiddenKeywords !== undefined) secrets.set(room.id, hiddenKeywords)
      return {
        id: room.id,
        roomCode: room.room_code,
        topic: room.topic,
        hiddenKeywords: secrets.get(room.id) ?? [],
        status: room.status,
        currentQuestion: room.current_question,
        studentCount: students.filter((s) => s.room_id === room.id).length,
        createdAt: room.created_at,
      }
    },
    async listRoomStudents(roomId) {
      return students.filter((s) => s.room_id === roomId)
    },
  }

  return { repo, rooms, secrets, students, logs, ctx: { repo, log: () => {} } }
}

describe('Phase 3 Teacher Room & Monitoring API Logic', () => {
  it('generates unambiguous 6-character uppercase room codes', () => {
    for (let i = 0; i < 20; i += 1) {
      const code = generateRoomCode()
      assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/)
    }
  })

  it('sanitizes and deduplicates hidden keywords', () => {
    assert.deepEqual(sanitizeHiddenKeywords([' 대동법 ', '균역법', '', '대동법', '상평통보']), [
      '대동법',
      '균역법',
      '상평통보',
    ])
  })

  it('rejects anonymous users with 403 on teacher endpoints', async () => {
    const stub = createTeacherRepoStub()
    await assert.rejects(
      () => handleCreateTeacherRoom(anonStudent, { topic: '병자호란' }, stub.ctx),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    )
  })

  it('creates rooms, enforces teacher ownership, and reads student logs', async () => {
    const stub = createTeacherRepoStub()
    const { room } = await handleCreateTeacherRoom(
      teacherA,
      { topic: '흥선 대원군의 개혁 정책', hiddenKeywords: ['호포제', '서원 철폐'] },
      stub.ctx,
    )

    assert.match(room.roomCode, /^[A-HJ-NP-Z2-9]{6}$/)
    assert.deepEqual(room.hiddenKeywords, ['호포제', '서원 철폐'])

    // Add a student + chat log
    stub.students.push({
      id: 'stu-1',
      room_id: room.id,
      auth_user_id: 'anon-1',
      student_name: '20301 이서연',
      agent_name: '도감몬',
      hp: 3,
      turn_count: 4,
      self_correction_count: 1,
      knowledge_dex: [],
      created_at: new Date().toISOString(),
    })
    stub.logs.push({
      id: 'log-1',
      student_id: 'stu-1',
      role: 'user',
      content: '호포제는 양반에게도 군포를 걷는 제도야.',
      created_at: new Date().toISOString(),
    })

    // Another teacher cannot update room or read students/logs
    await assert.rejects(
      () => handleUpdateTeacherRoom(teacherB, room.id, { status: 'EMERGENCY_REVIEW' }, stub.ctx),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    )
    await assert.rejects(
      () => handleListRoomStudents(teacherB, room.id, stub.ctx),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    )
    await assert.rejects(
      () => handleGetStudentLogs(teacherB, 'stu-1', stub.ctx),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    )

    // Owner teacher succeeds
    const updated = await handleUpdateTeacherRoom(
      teacherA,
      room.id,
      { status: 'EMERGENCY_REVIEW' },
      stub.ctx,
    )
    assert.equal(updated.room.status, 'EMERGENCY_REVIEW')

    const { students } = await handleListRoomStudents(teacherA, room.id, stub.ctx)
    assert.equal(students.length, 1)
    assert.equal(students[0].turnCount, 4)

    const { chatLogs } = await handleGetStudentLogs(teacherA, 'stu-1', stub.ctx)
    assert.equal(chatLogs.length, 1)
    assert.equal(chatLogs[0].content, '호포제는 양반에게도 군포를 걷는 제도야.')
  })
})
