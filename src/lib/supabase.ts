import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { TeacherUser } from '../types/yeokketmon'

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

// ============================================================================
// Phase 3: Teacher Auth Helpers (explicitly excludes anonymous student tokens)
// ============================================================================

export async function getCurrentTeacherUser(): Promise<TeacherUser | null> {
  const client = getSupabaseClient()
  if (!client) return null

  const { data, error } = await client.auth.getSession()
  if (error || !data.session?.user) return null

  const user = data.session.user
  if (user.is_anonymous || !user.email) return null

  return {
    id: user.id,
    email: user.email,
  }
}

export async function getTeacherAccessToken(): Promise<string> {
  const client = getSupabaseClient()
  if (!client) {
    throw new Error('Supabase 환경 변수가 설정되지 않았습니다.')
  }

  const { data, error } = await client.auth.getSession()
  if (error || !data.session?.access_token || data.session.user.is_anonymous) {
    throw new Error('교사 계정으로 로그인해 주세요.')
  }
  return data.session.access_token
}

export async function signInTeacherWithPassword(
  email: string,
  password: string,
): Promise<TeacherUser> {
  const client = getSupabaseClient()
  if (!client) {
    throw new Error('Supabase 환경 변수가 설정되지 않았습니다.')
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  })
  if (error || !data.user || !data.user.email) {
    throw new Error(error?.message ?? '이메일 또는 비밀번호를 확인해 주세요.')
  }

  return {
    id: data.user.id,
    email: data.user.email,
  }
}

export async function signUpTeacherWithPassword(
  email: string,
  password: string,
): Promise<{ user: TeacherUser | null; needsEmailConfirmation: boolean }> {
  const client = getSupabaseClient()
  if (!client) {
    throw new Error('Supabase 환경 변수가 설정되지 않았습니다.')
  }

  // Clear any existing anonymous student session before registering a teacher account
  const current = await client.auth.getSession()
  if (current.data.session?.user.is_anonymous) {
    await client.auth.signOut()
  }

  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/teacher`,
    },
  })
  if (error) {
    throw new Error(error.message)
  }

  if (data.session?.user && data.session.user.email) {
    return {
      user: {
        id: data.session.user.id,
        email: data.session.user.email,
      },
      needsEmailConfirmation: false,
    }
  }

  return {
    user: null,
    needsEmailConfirmation: true,
  }
}

export async function signOutTeacher(): Promise<void> {
  const client = getSupabaseClient()
  if (!client) return
  await client.auth.signOut()
}
