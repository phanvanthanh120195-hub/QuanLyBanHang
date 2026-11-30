/**
 * POST /api/auth/logout — huỷ phiên phía Supabase rồi xoá cookie.
 * Không bắt buộc phiên còn hạn: token hết hạn thì vẫn xoá cookie được.
 */
export default defineEventHandler(async (event) => {
  const token = getCookie(event, ACCESS_COOKIE)
  if (token) {
    let userId: string | null = null
    try { userId = (await verifyAccessToken(event, token)).sub } catch { /* token hết hạn */ }
    await revokeSession(event, token)
    if (userId) await writeAudit(useDb(event), event, { userId, action: 'Logout' })
  }
  clearSessionCookies(event)
  return { ok: true }
})
