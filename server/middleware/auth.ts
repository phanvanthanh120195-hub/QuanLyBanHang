import { eq } from 'drizzle-orm'
import type { AccessClaims } from '../utils/session'

/**
 * Chạy trước MỌI request /api/* — docs/BE/bao-mat.md §2
 *  1. CSRF: request ghi phải đến từ chính domain của app (kể cả đăng nhập)
 *  2. Cloudflare Access (khi đã cấu hình)
 *  3. Phiên đăng nhập: access token trong cookie HttpOnly
 *  4. Vai trò đọc từ DB ở MỖI request → khoá tài khoản có hiệu lực ngay
 */
const PUBLIC = new Set(['/api/health', '/api/auth/login', '/api/auth/refresh', '/api/auth/logout'])

export default defineEventHandler(async (event) => {
  const path = getRequestURL(event).pathname
  if (!path.startsWith('/api/')) return

  // 1) CSRF
  if (event.method !== 'GET' && event.method !== 'HEAD') {
    const origin = getRequestHeader(event, 'origin')
    let sameOrigin = false
    try { sameOrigin = !!origin && new URL(origin).host === getRequestHost(event) } catch { /* Origin sai định dạng */ }
    if (!sameOrigin) throw appError('FORBIDDEN', 'Yêu cầu không hợp lệ')
  }

  // 2) Cloudflare Access — /api/health để công cụ giám sát gọi được
  if (path !== '/api/health') await verifyCloudflareAccess(event)

  if (PUBLIC.has(path)) return

  // 3) Phiên đăng nhập
  const token = getCookie(event, ACCESS_COOKIE)
  if (!token) throw appError('UNAUTHENTICATED')
  let claims: AccessClaims
  try {
    claims = await verifyAccessToken(event, token)
  } catch {
    throw appError('UNAUTHENTICATED')
  }

  // 4) Hồ sơ & vai trò
  const db = useDb(event)
  const [profile] = await db
    .select({
      email: schema.userProfiles.email,
      displayName: schema.userProfiles.displayName,
      role: schema.userProfiles.role,
      isActive: schema.userProfiles.isActive,
    })
    .from(schema.userProfiles)
    .where(eq(schema.userProfiles.userId, claims.sub))
    .limit(1)

  if (!profile || !profile.isActive) throw appError('FORBIDDEN', 'Tài khoản chưa được kích hoạt hoặc đã bị khoá')
  if (profile.role !== 'owner' && profile.role !== 'seller') throw appError('FORBIDDEN')

  event.context.user = {
    id: claims.sub,
    email: profile.email,
    displayName: profile.displayName,
    role: profile.role,
    aal: claims.aal,
  }
})
