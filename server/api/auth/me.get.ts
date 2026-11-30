import type { MeResponse } from '#shared/types/auth'

/** GET /api/auth/me — người đang đăng nhập (middleware đã kiểm tra phiên) */
export default defineEventHandler((event): MeResponse => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return requireUser(event)
})
