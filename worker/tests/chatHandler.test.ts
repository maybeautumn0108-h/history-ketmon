import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { handleChatTurn, handleFlushDex, handleJoinRoom, HttpError } from '../src/chatHandler.ts'
import { sanitizeDexExtraction, type GeminiClient } from '../src/gemini.ts'
import type { YeokketmonRepository } from '../src/supabase.ts'
import type { ChatLogRow, KnowledgeDexItem, RoomRow, StudentRow } from '../src/types.ts'

function createInMemoryDeps(initialTurnCount = 0) {
  const room: RoomRow = {
    id: 'room-1',
    room_code: 'HIST01',
    teacher_id: 'teacher-1',
    topic: '조선 후기 상품 화폐 경제의 발달',
    hidden_keywords: ['대동법', '균역법'],
    status: 'TEACHING',
    current_question: null,
    created_at: new Date().toISOString(),
  }

  const student: StudentRow = {
    id: 'student-1',
    room_id: room.id,
    auth_user_id: 'auth-student-1',
    student_name: '20314 김민수',
    agent_name: '역사알이',
    hp: 3,
    turn_count: initialTurnCount,
    self_correction_count: 0,
    knowledge_dex: [],
    created_at: new Date().toISOString(),
  }

  const logs: ChatLogRow[] = []
  let extractCalls = 0
  let lastHiddenKeywordsPassed: string[] = []

  const repo: YeokketmonRepository = {
    async verifyAuthUserId(token) {
      return token === 'valid-token' ? 'auth-student-1' : null
    },
    async findRoomByCode(code) {
      return code === room.room_code ? room : null
    },
    async getRoomHiddenKeywords(r) {
      return r.hidden_keywords
    },
    async findOrCreateStudent() {
      return student
    },
    async getStudentWithRoom(studentId) {
      return studentId === student.id ? { student, room } : null
    },
    async getRecentChatLogs(_studentId, limit) {
      return logs.slice(-limit)
    },
    async insertChatTurn(studentId, userMessage, modelReply) {
      const now = new Date().toISOString()
      const pair: ChatLogRow[] = [
        { id: `u_${logs.length + 1}`, student_id: studentId, role: 'user', content: userMessage, created_at: now },
        { id: `m_${logs.length + 2}`, student_id: studentId, role: 'model', content: modelReply, created_at: now },
      ]
      logs.push(...pair)
      return pair
    },
    async updateStudentTurnCount(_studentId, nextTurnCount) {
      student.turn_count = nextTurnCount
    },
    async updateStudentKnowledgeDex({ knowledgeDex, nextSelfCorrectionCount }) {
      student.knowledge_dex = knowledgeDex
      student.self_correction_count = nextSelfCorrectionCount
    },
  }

  const gemini: GeminiClient = {
    async generateChatReply({ hiddenKeywords, userMessage }) {
      lastHiddenKeywordsPassed = hiddenKeywords
      return `아하! "${userMessage}"라고 이해했어. 그럼 백성들 삶은 어떻게 달라졌어?`
    },
    async extractKnowledgeDex({ existingDex, recentLogs }) {
      extractCalls += 1
      const lastUser = [...recentLogs].reverse().find((l) => l.role === 'user')
      const nextItem: KnowledgeDexItem = {
        conceptId: `c_${String(existingDex.length + 1).padStart(2, '0')}`,
        category: '배경',
        title: '상평통보 유통과 장시 발달',
        summary: lastUser?.content ?? '',
        sourceQuote: lastUser?.content ?? '',
        isCorrected: Boolean(lastUser?.content.includes('아니')),
        updatedAt: new Date().toISOString(),
      }
      return {
        items: [...existingDex, nextItem],
        selfCorrectionDelta: nextItem.isCorrected ? 1 : 0,
      }
    },
  }

  const backgroundPromises: Promise<unknown>[] = []
  const ctx = {
    repo,
    gemini,
    scheduleBackground: (p: Promise<unknown>) => {
      backgroundPromises.push(p)
    },
    log: () => {},
    logError: () => {},
  }

  return {
    room,
    student,
    logs,
    ctx,
    backgroundPromises,
    getExtractCalls: () => extractCalls,
    getLastHiddenKeywordsPassed: () => lastHiddenKeywordsPassed,
  }
}

describe('Phase 2 Worker Chat & 3-Turn Knowledge Dex Logic', () => {
  it('never leaks hidden_keywords in handleJoinRoom response', async () => {
    const deps = createInMemoryDeps()
    const result = await handleJoinRoom(
      'auth-student-1',
      { roomCode: 'hist01', studentName: '20314 김민수', agentName: '역사알이' },
      deps.ctx,
    )

    assert.equal(result.room.roomCode, 'HIST01')
    assert.equal('hidden_keywords' in result.room, false)
    assert.equal('hiddenKeywords' in result.room, false)
  })

  it('rejects chat turn with 403 when auth_user_id does not own student', async () => {
    const deps = createInMemoryDeps()
    await assert.rejects(
      () =>
        handleChatTurn(
          'other-user',
          { studentId: 'student-1', userMessage: '대동법은 특산물 대신 쌀로 내는 제도야.' },
          deps.ctx,
        ),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    )
  })

  it('triggers background knowledge_dex extraction strictly on every 3rd turn', async () => {
    const deps = createInMemoryDeps(0)

    // Turn 1
    const t1 = await handleChatTurn(
      'auth-student-1',
      { studentId: 'student-1', userMessage: '조선 후기에는 모내기법이 퍼졌어.' },
      deps.ctx,
    )
    assert.equal(t1.nextTurnCount, 1)
    assert.equal(t1.dexExtractionScheduled, false)
    assert.equal(deps.backgroundPromises.length, 0)
    assert.deepEqual(deps.getLastHiddenKeywordsPassed(), ['대동법', '균역법'])

    // Turn 2
    const t2 = await handleChatTurn(
      'auth-student-1',
      { studentId: 'student-1', userMessage: '그래서 쌀 생산량이 크게 늘었어.' },
      deps.ctx,
    )
    assert.equal(t2.nextTurnCount, 2)
    assert.equal(t2.dexExtractionScheduled, false)
    assert.equal(deps.backgroundPromises.length, 0)

    // Turn 3 -> should schedule background extraction via waitUntil
    const t3 = await handleChatTurn(
      'auth-student-1',
      { studentId: 'student-1', userMessage: '아니, 상평통보도 널리 쓰이게 되었어.' },
      deps.ctx,
    )
    assert.equal(t3.nextTurnCount, 3)
    assert.equal(t3.dexExtractionScheduled, true)
    assert.equal(deps.backgroundPromises.length, 1)

    await Promise.all(deps.backgroundPromises)
    assert.equal(deps.getExtractCalls(), 1)
    assert.equal(deps.student.knowledge_dex.length, 1)
    assert.equal(deps.student.knowledge_dex[0].sourceQuote, '아니, 상평통보도 널리 쓰이게 되었어.')
    assert.equal(deps.student.self_correction_count, 1)
  })

  it('flushes residual turns synchronously via handleFlushDex', async () => {
    const deps = createInMemoryDeps(0)
    await handleChatTurn(
      'auth-student-1',
      { studentId: 'student-1', userMessage: '공인이 등장해서 상품 유통이 활발해졌어.' },
      deps.ctx,
    )
    assert.equal(deps.student.knowledge_dex.length, 0)

    const flushed = await handleFlushDex('auth-student-1', { studentId: 'student-1' }, deps.ctx)
    assert.equal(flushed.updatedKnowledgeDex.length, 1)
    assert.equal(deps.student.knowledge_dex.length, 1)
  })

  it('sanitizes structured Gemini Dex JSON defensively', () => {
    const res = sanitizeDexExtraction(
      JSON.stringify({
        items: [
          {
            conceptId: 'c_01',
            category: '잘못된카테고리',
            title: '균역법',
            summary: '군포를 1년에 1필로 줄인 제도',
            sourceQuote: '균역법은 군포를 1필로 줄여준 거야',
            isCorrected: true,
          },
          {
            conceptId: 'c_bad',
            title: '',
            summary: 'missing quote',
          },
        ],
        selfCorrectionDelta: 1,
      }),
      [],
    )

    assert.equal(res.items.length, 1)
    assert.equal(res.items[0].category, '사건')
    assert.equal(res.items[0].isCorrected, true)
    assert.equal(res.selfCorrectionDelta, 1)
  })
})
