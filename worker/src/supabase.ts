import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type {
  ChatLogRow,
  GoldenBellAnswerRow,
  KnowledgeDexItem,
  RoomQuestion,
  RoomRow,
  RoomStatus,
  StudentRow,
  TeacherRoomPayload,
  VerifiedAuthUser,
} from './types.ts'

export interface YeokketmonRepository {
  verifyAuthUserId(accessToken: string): Promise<string | null>
  verifyAuthUser?(accessToken: string): Promise<VerifiedAuthUser | null>
  findRoomByCode(roomCode: string): Promise<RoomRow | null>
  getRoomById?(roomId: string): Promise<RoomRow | null>
  getRoomHiddenKeywords(room: RoomRow): Promise<string[]>
  findOrCreateStudent(params: {
    roomId: string
    authUserId: string
    studentName: string
    agentName: string
  }): Promise<StudentRow>
  getStudentWithRoom(studentId: string): Promise<{ student: StudentRow; room: RoomRow } | null>
  getRecentChatLogs(studentId: string, limit: number): Promise<ChatLogRow[]>
  insertChatTurn(studentId: string, userMessage: string, modelReply: string): Promise<ChatLogRow[]>
  updateStudentTurnCount(studentId: string, nextTurnCount: number): Promise<void>
  updateStudentKnowledgeDex(params: {
    studentId: string
    knowledgeDex: KnowledgeDexItem[]
    nextSelfCorrectionCount: number
  }): Promise<void>
  // Phase 3 Teacher operations
  listTeacherRooms?(teacherId: string): Promise<TeacherRoomPayload[]>
  createTeacherRoom?(params: {
    teacherId: string
    roomCode: string
    topic: string
    hiddenKeywords: string[]
  }): Promise<TeacherRoomPayload>
  updateTeacherRoom?(params: {
    roomId: string
    topic?: string
    hiddenKeywords?: string[]
    status?: RoomStatus
  }): Promise<TeacherRoomPayload>
  listRoomStudents?(roomId: string): Promise<StudentRow[]>
  // Phase 4 Golden Bell operations
  updateRoomGoldenBellState?(params: {
    roomId: string
    status: RoomStatus
    currentQuestion: RoomQuestion | null
  }): Promise<void>
  upsertGoldenBellAnswers?(
    rows: Array<{
      room_id: string
      student_id: string
      question_id: string
      agent_answer: string
      evidence_quote: string | null
      is_correct: boolean
      ai_feedback: string
      teacher_approved: boolean
    }>,
  ): Promise<GoldenBellAnswerRow[]>
  listRoomGoldenBellAnswers?(roomId: string, questionId?: string): Promise<GoldenBellAnswerRow[]>
  getGoldenBellAnswerWithContext?(answerId: string): Promise<{
    answer: GoldenBellAnswerRow
    room: RoomRow
    student: StudentRow
  } | null>
  updateGoldenBellAnswerVerdict?(params: {
    answerId: string
    isCorrect: boolean
    teacherApproved: boolean
  }): Promise<GoldenBellAnswerRow>
  updateStudentHp?(studentId: string, nextHp: number): Promise<void>
}

export function createSupabaseAdminClient(supabaseUrl: string, serviceRoleKey: string): SupabaseClient {
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })
}

export function createSupabaseRepository(supabase: SupabaseClient): YeokketmonRepository {
  async function verifyAuthUser(accessToken: string): Promise<VerifiedAuthUser | null> {
    const { data, error } = await supabase.auth.getUser(accessToken)
    if (error || !data.user) {
      return null
    }
    return {
      id: data.user.id,
      email: data.user.email ?? null,
      isAnonymous: Boolean(data.user.is_anonymous),
    }
  }

  return {
    verifyAuthUser,

    async verifyAuthUserId(accessToken: string): Promise<string | null> {
      const user = await verifyAuthUser(accessToken)
      return user?.id ?? null
    },

    async findRoomByCode(roomCode: string): Promise<RoomRow | null> {
      const { data, error } = await supabase
        .from('rooms')
        .select('id, room_code, teacher_id, topic, hidden_keywords, status, current_question, created_at')
        .eq('room_code', roomCode.toUpperCase())
        .maybeSingle()

      if (error) {
        throw new Error(`Failed to fetch room by code: ${error.message}`)
      }
      return (data as RoomRow | null) ?? null
    },

    async getRoomById(roomId: string): Promise<RoomRow | null> {
      const { data, error } = await supabase
        .from('rooms')
        .select('id, room_code, teacher_id, topic, hidden_keywords, status, current_question, created_at')
        .eq('id', roomId)
        .maybeSingle()

      if (error) {
        throw new Error(`Failed to fetch room by id: ${error.message}`)
      }
      return (data as RoomRow | null) ?? null
    },

    async getRoomHiddenKeywords(room: RoomRow): Promise<string[]> {
      const { data, error } = await supabase
        .from('room_secrets')
        .select('hidden_keywords')
        .eq('room_id', room.id)
        .maybeSingle()

      if (!error && data && Array.isArray(data.hidden_keywords) && data.hidden_keywords.length > 0) {
        return data.hidden_keywords as string[]
      }
      return Array.isArray(room.hidden_keywords) ? room.hidden_keywords : []
    },

    async findOrCreateStudent({ roomId, authUserId, studentName, agentName }): Promise<StudentRow> {
      const { data: existing, error: selectError } = await supabase
        .from('students')
        .select(
          'id, room_id, auth_user_id, student_name, agent_name, hp, turn_count, self_correction_count, knowledge_dex, created_at',
        )
        .eq('room_id', roomId)
        .eq('auth_user_id', authUserId)
        .maybeSingle()

      if (selectError) {
        throw new Error(`Failed to query student: ${selectError.message}`)
      }
      if (existing) {
        return existing as StudentRow
      }

      const { data: inserted, error: insertError } = await supabase
        .from('students')
        .insert({
          room_id: roomId,
          auth_user_id: authUserId,
          student_name: studentName,
          agent_name: agentName,
        })
        .select(
          'id, room_id, auth_user_id, student_name, agent_name, hp, turn_count, self_correction_count, knowledge_dex, created_at',
        )
        .single()

      if (insertError) {
        throw new Error(`Failed to create student: ${insertError.message}`)
      }
      return inserted as StudentRow
    },

    async getStudentWithRoom(studentId: string) {
      const { data: student, error: studentError } = await supabase
        .from('students')
        .select(
          'id, room_id, auth_user_id, student_name, agent_name, hp, turn_count, self_correction_count, knowledge_dex, created_at',
        )
        .eq('id', studentId)
        .maybeSingle()

      if (studentError) {
        throw new Error(`Failed to load student: ${studentError.message}`)
      }
      if (!student) return null

      const { data: room, error: roomError } = await supabase
        .from('rooms')
        .select('id, room_code, teacher_id, topic, hidden_keywords, status, current_question, created_at')
        .eq('id', (student as StudentRow).room_id)
        .maybeSingle()

      if (roomError) {
        throw new Error(`Failed to load room: ${roomError.message}`)
      }
      if (!room) return null

      return {
        student: student as StudentRow,
        room: room as RoomRow,
      }
    },

    async getRecentChatLogs(studentId: string, limit: number): Promise<ChatLogRow[]> {
      const { data, error } = await supabase
        .from('chat_logs')
        .select('id, student_id, role, content, created_at')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false })
        .limit(limit)

      if (error) {
        throw new Error(`Failed to fetch chat logs: ${error.message}`)
      }

      return ((data as ChatLogRow[]) ?? []).reverse()
    },

    async insertChatTurn(studentId: string, userMessage: string, modelReply: string): Promise<ChatLogRow[]> {
      const now = Date.now()
      const userTime = new Date(now).toISOString()
      const modelTime = new Date(now + 1).toISOString()

      const { data, error } = await supabase
        .from('chat_logs')
        .insert([
          { student_id: studentId, role: 'user', content: userMessage, created_at: userTime },
          { student_id: studentId, role: 'model', content: modelReply, created_at: modelTime },
        ])
        .select('id, student_id, role, content, created_at')

      if (error) {
        throw new Error(`Failed to insert chat turn: ${error.message}`)
      }
      return (data as ChatLogRow[]) ?? []
    },

    async updateStudentTurnCount(studentId: string, nextTurnCount: number): Promise<void> {
      const { error } = await supabase
        .from('students')
        .update({ turn_count: nextTurnCount })
        .eq('id', studentId)

      if (error) {
        throw new Error(`Failed to update turn_count: ${error.message}`)
      }
    },

    async updateStudentKnowledgeDex({ studentId, knowledgeDex, nextSelfCorrectionCount }): Promise<void> {
      const { error } = await supabase
        .from('students')
        .update({
          knowledge_dex: knowledgeDex,
          self_correction_count: nextSelfCorrectionCount,
        })
        .eq('id', studentId)

      if (error) {
        throw new Error(`Failed to update knowledge_dex: ${error.message}`)
      }
    },

    async listTeacherRooms(teacherId: string): Promise<TeacherRoomPayload[]> {
      const { data: roomsData, error: roomsError } = await supabase
        .from('rooms')
        .select('id, room_code, teacher_id, topic, hidden_keywords, status, current_question, created_at')
        .eq('teacher_id', teacherId)
        .order('created_at', { ascending: false })

      if (roomsError) {
        throw new Error(`Failed to list teacher rooms: ${roomsError.message}`)
      }

      const rooms = (roomsData as RoomRow[]) ?? []
      if (rooms.length === 0) return []

      const roomIds = rooms.map((r) => r.id)
      const [{ data: secretsData }, { data: studentsData }] = await Promise.all([
        supabase.from('room_secrets').select('room_id, hidden_keywords').in('room_id', roomIds),
        supabase.from('students').select('id, room_id').in('room_id', roomIds),
      ])

      const secretsMap = new Map<string, string[]>()
      for (const row of (secretsData as Array<{ room_id: string; hidden_keywords: string[] }> | null) ?? []) {
        secretsMap.set(row.room_id, Array.isArray(row.hidden_keywords) ? row.hidden_keywords : [])
      }

      const countsMap = new Map<string, number>()
      for (const row of (studentsData as Array<{ id: string; room_id: string }> | null) ?? []) {
        countsMap.set(row.room_id, (countsMap.get(row.room_id) ?? 0) + 1)
      }

      return rooms.map((room) => {
        const secretKeywords = secretsMap.get(room.id)
        const hiddenKeywords =
          secretKeywords && secretKeywords.length > 0
            ? secretKeywords
            : Array.isArray(room.hidden_keywords)
              ? room.hidden_keywords
              : []

        return {
          id: room.id,
          roomCode: room.room_code,
          topic: room.topic,
          hiddenKeywords,
          status: room.status,
          currentQuestion: room.current_question,
          studentCount: countsMap.get(room.id) ?? 0,
          createdAt: room.created_at,
        }
      })
    },

    async createTeacherRoom({ teacherId, roomCode, topic, hiddenKeywords }): Promise<TeacherRoomPayload> {
      // Keep rooms.hidden_keywords empty so Realtime rooms broadcasts never leak secrets to students
      const { data: roomData, error: roomError } = await supabase
        .from('rooms')
        .insert({
          room_code: roomCode,
          teacher_id: teacherId,
          topic,
          hidden_keywords: [],
          status: 'TEACHING',
        })
        .select('id, room_code, teacher_id, topic, hidden_keywords, status, current_question, created_at')
        .single()

      if (roomError) {
        throw new Error(`Failed to create room: ${roomError.message}`)
      }

      const room = roomData as RoomRow
      const { error: secretError } = await supabase.from('room_secrets').upsert(
        {
          room_id: room.id,
          hidden_keywords: hiddenKeywords,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'room_id' },
      )

      if (secretError) {
        throw new Error(`Failed to store room secrets: ${secretError.message}`)
      }

      return {
        id: room.id,
        roomCode: room.room_code,
        topic: room.topic,
        hiddenKeywords,
        status: room.status,
        currentQuestion: room.current_question,
        studentCount: 0,
        createdAt: room.created_at,
      }
    },

    async updateTeacherRoom({ roomId, topic, hiddenKeywords, status }): Promise<TeacherRoomPayload> {
      const roomUpdate: Partial<Pick<RoomRow, 'topic' | 'status'>> = {}
      if (topic !== undefined) roomUpdate.topic = topic
      if (status !== undefined) roomUpdate.status = status

      if (Object.keys(roomUpdate).length > 0) {
        const { error: updateError } = await supabase
          .from('rooms')
          .update(roomUpdate)
          .eq('id', roomId)

        if (updateError) {
          throw new Error(`Failed to update room: ${updateError.message}`)
        }
      }

      if (hiddenKeywords !== undefined) {
        const { error: secretError } = await supabase.from('room_secrets').upsert(
          {
            room_id: roomId,
            hidden_keywords: hiddenKeywords,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'room_id' },
        )

        if (secretError) {
          throw new Error(`Failed to update room secrets: ${secretError.message}`)
        }
      }

      const [{ data: roomData, error: fetchError }, { data: secretData }, { count }] =
        await Promise.all([
          supabase
            .from('rooms')
            .select('id, room_code, teacher_id, topic, hidden_keywords, status, current_question, created_at')
            .eq('id', roomId)
            .single(),
          supabase.from('room_secrets').select('hidden_keywords').eq('room_id', roomId).maybeSingle(),
          supabase.from('students').select('id', { count: 'exact', head: true }).eq('room_id', roomId),
        ])

      if (fetchError || !roomData) {
        throw new Error(`Failed to reload room: ${fetchError?.message ?? 'not found'}`)
      }

      const room = roomData as RoomRow
      const keywords =
        secretData && Array.isArray(secretData.hidden_keywords)
          ? (secretData.hidden_keywords as string[])
          : Array.isArray(room.hidden_keywords)
            ? room.hidden_keywords
            : []

      return {
        id: room.id,
        roomCode: room.room_code,
        topic: room.topic,
        hiddenKeywords: keywords,
        status: room.status,
        currentQuestion: room.current_question,
        studentCount: count ?? 0,
        createdAt: room.created_at,
      }
    },

    async listRoomStudents(roomId: string): Promise<StudentRow[]> {
      const { data, error } = await supabase
        .from('students')
        .select(
          'id, room_id, auth_user_id, student_name, agent_name, hp, turn_count, self_correction_count, knowledge_dex, created_at',
        )
        .eq('room_id', roomId)
        .order('created_at', { ascending: true })

      if (error) {
        throw new Error(`Failed to list room students: ${error.message}`)
      }
      return (data as StudentRow[]) ?? []
    },

    async updateRoomGoldenBellState({ roomId, status, currentQuestion }): Promise<void> {
      const { error } = await supabase
        .from('rooms')
        .update({
          status,
          current_question: currentQuestion,
        })
        .eq('id', roomId)

      if (error) {
        throw new Error(`Failed to update room golden bell state: ${error.message}`)
      }
    },

    async upsertGoldenBellAnswers(rows): Promise<GoldenBellAnswerRow[]> {
      if (rows.length === 0) return []
      const { data, error } = await supabase
        .from('golden_bell_answers')
        .upsert(rows, { onConflict: 'room_id,student_id,question_id' })
        .select(
          'id, room_id, student_id, question_id, agent_answer, evidence_quote, is_correct, ai_feedback, teacher_approved, created_at',
        )

      if (error) {
        throw new Error(`Failed to upsert golden bell answers: ${error.message}`)
      }
      return (data as GoldenBellAnswerRow[]) ?? []
    },

    async listRoomGoldenBellAnswers(roomId: string, questionId?: string): Promise<GoldenBellAnswerRow[]> {
      let query = supabase
        .from('golden_bell_answers')
        .select(
          'id, room_id, student_id, question_id, agent_answer, evidence_quote, is_correct, ai_feedback, teacher_approved, created_at',
        )
        .eq('room_id', roomId)
        .order('created_at', { ascending: false })

      if (questionId) {
        query = query.eq('question_id', questionId)
      }

      const { data, error } = await query
      if (error) {
        throw new Error(`Failed to list golden bell answers: ${error.message}`)
      }
      return (data as GoldenBellAnswerRow[]) ?? []
    },

    async getGoldenBellAnswerWithContext(answerId: string) {
      const { data: answerData, error: answerError } = await supabase
        .from('golden_bell_answers')
        .select(
          'id, room_id, student_id, question_id, agent_answer, evidence_quote, is_correct, ai_feedback, teacher_approved, created_at',
        )
        .eq('id', answerId)
        .maybeSingle()

      if (answerError) {
        throw new Error(`Failed to load answer: ${answerError.message}`)
      }
      if (!answerData) return null
      const answer = answerData as GoldenBellAnswerRow

      const [{ data: roomData, error: roomError }, { data: studentData, error: studentError }] =
        await Promise.all([
          supabase
            .from('rooms')
            .select('id, room_code, teacher_id, topic, hidden_keywords, status, current_question, created_at')
            .eq('id', answer.room_id)
            .maybeSingle(),
          supabase
            .from('students')
            .select(
              'id, room_id, auth_user_id, student_name, agent_name, hp, turn_count, self_correction_count, knowledge_dex, created_at',
            )
            .eq('id', answer.student_id)
            .maybeSingle(),
        ])

      if (roomError || !roomData || studentError || !studentData) {
        throw new Error('Failed to load room or student for golden bell answer')
      }

      return {
        answer,
        room: roomData as RoomRow,
        student: studentData as StudentRow,
      }
    },

    async updateGoldenBellAnswerVerdict({ answerId, isCorrect, teacherApproved }): Promise<GoldenBellAnswerRow> {
      const { data, error } = await supabase
        .from('golden_bell_answers')
        .update({
          is_correct: isCorrect,
          teacher_approved: teacherApproved,
        })
        .eq('id', answerId)
        .select(
          'id, room_id, student_id, question_id, agent_answer, evidence_quote, is_correct, ai_feedback, teacher_approved, created_at',
        )
        .single()

      if (error) {
        throw new Error(`Failed to update golden bell verdict: ${error.message}`)
      }
      return data as GoldenBellAnswerRow
    },

    async updateStudentHp(studentId: string, nextHp: number): Promise<void> {
      const { error } = await supabase
        .from('students')
        .update({ hp: Math.max(0, Math.min(3, nextHp)) })
        .eq('id', studentId)

      if (error) {
        throw new Error(`Failed to update student HP: ${error.message}`)
      }
    },
  }
}
