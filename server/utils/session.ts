import type { H3Event } from 'h3'
import { createClient } from '@supabase/supabase-js'
import { createRemoteJWKSet, decodeJwt, decodeProtectedHeader, jwtVerify, type JWTPayload } from 'jose'

/**
 * Phiên đăng nhập: token của Supabase nằm trong cookie HttpOnly, trình duyệt không đọc được.
 * docs/BE/bao-mat.md §1–§2
 */
export const ACCESS_COOKIE = 'sb_at'
export const REFRESH_COOKIE = 'sb_rt'
const REFRESH_PATH = '/api/auth'                // cookie refresh chỉ gửi tới /api/auth/*
const REFRESH_MAX_AGE = 60 * 60 * 24 * 30       // 30 ngày

interface SessionTokens { access_token: string; refresh_token: string; expires_in: number }

export function setSessionCookies(event: H3Event, s: SessionTokens) {
  const base = { httpOnly: true, secure: true, sameSite: 'strict' as const }
  setCookie(event, ACCESS_COOKIE, s.access_token, { ...base, path: '/', maxAge: s.expires_in })
  setCookie(event, REFRESH_COOKIE, s.refresh_token, { ...base, path: REFRESH_PATH, maxAge: REFRESH_MAX_AGE })
}

export function clearSessionCookies(event: H3Event) {
  const base = { httpOnly: true, secure: true, sameSite: 'strict' as const }
  deleteCookie(event, ACCESS_COOKIE, { ...base, path: '/' })
  deleteCookie(event, REFRESH_COOKIE, { ...base, path: REFRESH_PATH })
}

function supabaseConfig(event: H3Event) {
  const { supabaseUrl, supabasePublishableKey } = useRuntimeConfig(event)
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error('Chưa cấu hình NUXT_SUPABASE_URL / NUXT_SUPABASE_PUBLISHABLE_KEY')
  }
  return { url: supabaseUrl.replace(/\/+$/, ''), key: supabasePublishableKey }
}

/** Client Supabase phía server: không lưu phiên, không tự refresh — mỗi request một client. */
export function useSupabase(event: H3Event) {
  const { url, key } = supabaseConfig(event)
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

/** Huỷ refresh token phía Supabase (đăng xuất). Lỗi thì bỏ qua — cookie vẫn bị xoá. */
export async function revokeSession(event: H3Event, accessToken: string) {
  const { url, key } = supabaseConfig(event)
  await fetch(`${url}/auth/v1/logout?scope=local`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${accessToken}` },
  }).catch(() => undefined)
}

// JWKS cache theo isolate của Worker — không gọi Supabase ở mỗi request
let jwks: ReturnType<typeof createRemoteJWKSet> | undefined
let jwksFor = ''

export interface AccessClaims { sub: string; email: string; aal: 'aal1' | 'aal2' }

/**
 * Kiểm tra access token của Supabase.
 * - Khoá ký bất đối xứng (mặc định ở project mới): kiểm tra bằng JWKS, không tốn request.
 * - Khoá đối xứng HS256 (project cũ): hỏi Supabase /auth/v1/user.
 */
export async function verifyAccessToken(event: H3Event, token: string): Promise<AccessClaims> {
  const { url } = supabaseConfig(event)
  let payload: JWTPayload

  const alg = decodeProtectedHeader(token).alg
  if (alg === 'HS256') {
    const { data, error } = await useSupabase(event).auth.getUser(token)
    if (error || !data.user) throw appError('UNAUTHENTICATED')
    payload = decodeJwt(token)   // đã được Supabase xác nhận ở trên
  } else {
    if (!jwks || jwksFor !== url) {
      jwks = createRemoteJWKSet(new URL(`${url}/auth/v1/.well-known/jwks.json`))
      jwksFor = url
    }
    ;({ payload } = await jwtVerify(token, jwks, { issuer: `${url}/auth/v1`, audience: 'authenticated' }))
  }

  if (typeof payload.sub !== 'string') throw appError('UNAUTHENTICATED')
  return {
    sub: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    aal: payload.aal === 'aal2' ? 'aal2' : 'aal1',
  }
}

// ===== Cloudflare Access (lớp cửa thứ nhất) — docs/BE/bao-mat.md §3 =====
let cfJwks: ReturnType<typeof createRemoteJWKSet> | undefined
let warnedNoCfAccess = false

export async function verifyCloudflareAccess(event: H3Event) {
  const { cfAccessTeamDomain, cfAccessAud } = useRuntimeConfig(event)
  if (!cfAccessTeamDomain || !cfAccessAud) {
    if (!import.meta.dev && !warnedNoCfAccess) {
      console.warn('[security] Chưa cấu hình Cloudflare Access (NUXT_CF_ACCESS_TEAM_DOMAIN/NUXT_CF_ACCESS_AUD)')
      warnedNoCfAccess = true
    }
    return
  }
  const jwt = getRequestHeader(event, 'cf-access-jwt-assertion')
  if (!jwt) throw appError('FORBIDDEN')
  cfJwks ??= createRemoteJWKSet(new URL(`https://${cfAccessTeamDomain}/cdn-cgi/access/certs`))
  await jwtVerify(jwt, cfJwks, { issuer: `https://${cfAccessTeamDomain}`, audience: cfAccessAud })
    .catch(() => { throw appError('FORBIDDEN') })
}

/** IP thật của người dùng (sau Cloudflare). */
export function clientIp(event: H3Event): string | null {
  return getRequestHeader(event, 'cf-connecting-ip') ?? getRequestIP(event) ?? null
}
