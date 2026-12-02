import { handleChatTurn, handleFlushDex, handleJoinRoom, HttpError } from './chatHandler.ts'
import { createGeminiClient } from './gemini.ts'
import {
  handleEvaluateGoldenBell,
  handleListGoldenBellAnswers,
  handleStartEmergencyReview,
  handleUpdateAnswerVerdict,
} from './goldenBellHandler.ts'
import { createSupabaseAdminClient, createSupabaseRepository } from './supabase.ts'
import {
  handleCreateTeacherRoom,
  handleGetStudentLogs,
  handleListRoomStudents,
  handleListTeacherRooms,
  handleUpdateTeacherRoom,
} from './teacherHandler.ts'
import type {
  ChatRequestBody,
  CreateRoomRequestBody,
  EmergencyReviewRequestBody,
  FlushDexRequestBody,
  GoldenBellEvaluateRequestBody,
  JoinRoomRequestBody,
  UpdateAnswerVerdictRequestBody,
  UpdateRoomRequestBody,
} from './types.ts'

function matchesOriginPattern(origin: string, pattern: string): boolean {
  if (pattern === '*') return true
  if (pattern === origin) return true
  if (pattern.startsWith('https://*.')) {
    const suffix = pattern.slice('https://*'.length)
    return origin.startsWith('https://') && origin.endsWith(suffix)
  }
  return false
}

function resolveCorsOrigin(request: Request, allowedOriginsRaw: string): string {
  const requestOrigin = request.headers.get('Origin') ?? ''
  const allowedList = allowedOriginsRaw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)

  if (allowedList.includes('*')) return '*'
  if (requestOrigin && allowedList.some((pattern) => matchesOriginPattern(requestOrigin, pattern))) {
    return requestOrigin
  }
  return allowedList[0] ?? '*'
}

function buildCorsHeaders(request: Request, allowedOriginsRaw: string): HeadersInit {
  return {
    'Access-Control-Allow-Origin': resolveCorsOrigin(request, allowedOriginsRaw),
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  }
}

function jsonResponse(
  data: unknown,
  status: number,
  corsHeaders: HeadersInit,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  })
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization')
  if (!header) return null
  const [scheme, token] = header.split(' ')
  if (scheme?.toLowerCase() !== 'bearer' || !token?.trim()) return null
  return token.trim()
}

async function parseJsonBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T
  } catch {
    throw new HttpError(400, '유효한 JSON 요청 본문이 필요합니다.')
  }
}

function logInfo(event: string, data: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ level: 'info', event, ...data }))
}

function logError(event: string, error: unknown, data: Record<string, unknown> = {}) {
  console.error(
    JSON.stringify({
      level: 'error',
      event,
      message: error instanceof Error ? error.message : String(error),
      ...data,
    }),
  )
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const corsHeaders = buildCorsHeaders(request, env.ALLOWED_ORIGIN || '*')

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders })
    }

    const url = new URL(request.url)

    if (request.method === 'GET' && url.pathname === '/api/health') {
      return jsonResponse(
        {
          ok: true,
          service: 'yeokketmon-api',
          hasGeminiKey: Boolean(env.GEMINI_API_KEY),
          hasSupabaseConfig: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
        },
        200,
        corsHeaders,
      )
    }

    try {
      if (!env.GEMINI_API_KEY || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
        throw new HttpError(
          503,
          'Worker 환경 변수(GEMINI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)가 설정되지 않았습니다.',
        )
      }

      const accessToken = extractBearerToken(request)
      if (!accessToken) {
        throw new HttpError(401, '인증 토큰(Authorization Bearer)이 필요합니다.')
      }

      const supabase = createSupabaseAdminClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
      const repo = createSupabaseRepository(supabase)
      const verifiedUser = repo.verifyAuthUser ? await repo.verifyAuthUser(accessToken) : null
      if (!verifiedUser) {
        throw new HttpError(401, '유효하지 않거나 만료된 Supabase 세션입니다.')
      }

      const gemini = createGeminiClient({
        apiKey: env.GEMINI_API_KEY,
        chatModel: env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite',
        dexModel: env.GEMINI_DEX_MODEL || 'gemini-3.5-flash-lite',
      })

      const handlerCtx = {
        repo,
        gemini,
        // Never destructure ctx.waitUntil; always invoke with ctx as receiver
        scheduleBackground: (promise: Promise<unknown>) => {
          ctx.waitUntil(promise)
        },
        log: logInfo,
        logError,
      }

      // Student endpoints
      if (request.method === 'POST' && url.pathname === '/api/rooms/join') {
        const body = await parseJsonBody<JoinRoomRequestBody>(request)
        const result = await handleJoinRoom(verifiedUser.id, body, handlerCtx)
        return jsonResponse(result, 200, corsHeaders)
      }

      if (request.method === 'POST' && url.pathname === '/api/chat') {
        const body = await parseJsonBody<ChatRequestBody>(request)
        const result = await handleChatTurn(verifiedUser.id, body, handlerCtx)
        return jsonResponse(result, 200, corsHeaders)
      }

      if (request.method === 'POST' && url.pathname === '/api/dex/flush') {
        const body = await parseJsonBody<FlushDexRequestBody>(request)
        const result = await handleFlushDex(verifiedUser.id, body, handlerCtx)
        return jsonResponse(result, 200, corsHeaders)
      }

      // Phase 3 Teacher endpoints
      const teacherCtx = { repo, log: logInfo }

      if (request.method === 'GET' && url.pathname === '/api/teacher/rooms') {
        const result = await handleListTeacherRooms(verifiedUser, teacherCtx)
        return jsonResponse(result, 200, corsHeaders)
      }

      if (request.method === 'POST' && url.pathname === '/api/teacher/rooms') {
        const body = await parseJsonBody<CreateRoomRequestBody>(request)
        const result = await handleCreateTeacherRoom(verifiedUser, body, teacherCtx)
        return jsonResponse(result, 201, corsHeaders)
      }

      const roomStudentsMatch = url.pathname.match(/^\/api\/teacher\/rooms\/([^/]+)\/students$/)
      if (request.method === 'GET' && roomStudentsMatch) {
        const result = await handleListRoomStudents(
          verifiedUser,
          decodeURIComponent(roomStudentsMatch[1]),
          teacherCtx,
        )
        return jsonResponse(result, 200, corsHeaders)
      }

      const roomPatchMatch = url.pathname.match(/^\/api\/teacher\/rooms\/([^/]+)$/)
      if (request.method === 'PATCH' && roomPatchMatch) {
        const body = await parseJsonBody<UpdateRoomRequestBody>(request)
        const result = await handleUpdateTeacherRoom(
          verifiedUser,
          decodeURIComponent(roomPatchMatch[1]),
          body,
          teacherCtx,
        )
        return jsonResponse(result, 200, corsHeaders)
      }

      const studentLogsMatch = url.pathname.match(/^\/api\/teacher\/students\/([^/]+)\/logs$/)
      if (request.method === 'GET' && studentLogsMatch) {
        const result = await handleGetStudentLogs(
          verifiedUser,
          decodeURIComponent(studentLogsMatch[1]),
          teacherCtx,
        )
        return jsonResponse(result, 200, corsHeaders)
      }

      // Phase 4 Golden Bell & Emergency Review endpoints
      const goldenBellCtx = { repo, gemini, log: logInfo, logError }

      if (request.method === 'POST' && url.pathname === '/api/golden-bell/evaluate') {
        const body = await parseJsonBody<GoldenBellEvaluateRequestBody>(request)
        const result = await handleEvaluateGoldenBell(verifiedUser, body, goldenBellCtx)
        return jsonResponse(result, 200, corsHeaders)
      }

      const roomAnswersMatch = url.pathname.match(
        /^\/api\/teacher\/rooms\/([^/]+)\/golden-bell-answers$/,
      )
      if (request.method === 'GET' && roomAnswersMatch) {
        const questionId = url.searchParams.get('questionId') || undefined
        const result = await handleListGoldenBellAnswers(
          verifiedUser,
          decodeURIComponent(roomAnswersMatch[1]),
          questionId,
          goldenBellCtx,
        )
        return jsonResponse(result, 200, corsHeaders)
      }

      const answerPatchMatch = url.pathname.match(/^\/api\/golden-bell\/answers\/([^/]+)$/)
      if (request.method === 'PATCH' && answerPatchMatch) {
        const body = await parseJsonBody<UpdateAnswerVerdictRequestBody>(request)
        const result = await handleUpdateAnswerVerdict(
          verifiedUser,
          decodeURIComponent(answerPatchMatch[1]),
          body,
          goldenBellCtx,
        )
        return jsonResponse(result, 200, corsHeaders)
      }

      const emergencyMatch = url.pathname.match(
        /^\/api\/teacher\/rooms\/([^/]+)\/emergency-review$/,
      )
      if (request.method === 'POST' && emergencyMatch) {
        const body = await parseJsonBody<EmergencyReviewRequestBody>(request).catch(
          () => ({}) as EmergencyReviewRequestBody,
        )
        const result = await handleStartEmergencyReview(
          verifiedUser,
          decodeURIComponent(emergencyMatch[1]),
          body,
          goldenBellCtx,
        )
        return jsonResponse(result, 200, corsHeaders)
      }

      return jsonResponse({ error: 'Not Found' }, 404, corsHeaders)
    } catch (error) {
      if (error instanceof HttpError) {
        return jsonResponse({ error: error.message }, error.status, corsHeaders)
      }
      logError('unhandled_request_error', error, {
        method: request.method,
        path: url.pathname,
      })
      return jsonResponse(
        { error: '요청을 처리하는 중 서버 오류가 발생했습니다.' },
        500,
        corsHeaders,
      )
    }
  },
} satisfies ExportedHandler<Env>
