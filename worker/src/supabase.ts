import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { ChatLogRow, KnowledgeDexItem, RoomRow, StudentRow } from './types.ts'

export interface YeokketmonRepository {
  verifyAuthUserId(accessToken: string): Promise<string | null>
  findRoomByCode(roomCode: string): Promise<RoomRow | null>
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
  return {
    async verifyAuthUserId(accessToken: string): Promise<string | null> {
      const { data, error } = await supabase.auth.getUser(accessToken)
      if (error || !data.user) {
        return null
      }
      return data.user.id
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

      // Return in chronological order (oldest -> newest)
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
  }
}
