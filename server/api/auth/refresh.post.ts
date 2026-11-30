/** POST /api/auth/refresh — đổi access token mới bằng refresh token trong cookie (BE/bao-mat.md §2) */
export default defineEventHandler(async (event) => {
  const refreshToken = getCookie(event, REFRESH_COOKIE)
  if (!refreshToken) throw appError('UNAUTHENTICATED')

  const { data, error } = await useSupabase(event).auth.refreshSession({ refresh_token: refreshToken })
  if (error || !data.session) {
    clearSessionCookies(event)
    throw appError('UNAUTHENTICATED')
  }
  setSessionCookies(event, data.session)
  return { ok: true }
})
