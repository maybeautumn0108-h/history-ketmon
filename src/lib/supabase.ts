import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
const supabasePublishableKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ?? ''
const apiBaseUrl =
  ((import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ?? '').replace(/\/+$/, '')

let cachedClient: SupabaseClient | null = null

export function isLiveBackendConfigured(): boolean {
  return Boolean(supabaseUrl && supabasePublishableKey && apiBaseUrl)
}

export function getApiBaseUrl(): string {
  return apiBaseUrl
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabasePublishableKey) return null
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  }
  return cachedClient
}

export async function ensureAnonymousAccessToken(): Promise<string> {
  const client = getSupabaseClient()
  if (!client) {
    throw new Error('Supabase 환경 변수가 설정되지 않았습니다.')
  }

  const { data: sessionData, error: sessionError } = await client.auth.getSession()
  if (sessionError) {
    throw new Error(`세션 확인 실패: ${sessionError.message}`)
  }

  if (sessionData.session?.access_token) {
    return sessionData.session.access_token
  }

  const { data: anonData, error: anonError } = await client.auth.signInAnonymously()
  if (anonError || !anonData.session?.access_token) {
    throw new Error(
      `익명 로그인 실패: ${anonError?.message ?? 'Supabase Auth에서 Anonymous Sign-Ins가 활성화되어 있는지 확인해 주세요.'}`,
    )
  }

  return anonData.session.access_token
}
