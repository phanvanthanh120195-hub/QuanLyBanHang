import type { H3Event } from 'h3'
import type { MeResponse, Role } from '#shared/types/auth'

/**
 * Kiểm tra quyền trong từng handler — docs/BE/bao-mat.md §2.1.
 * Ẩn nút trên giao diện chỉ để tiện dùng; quyền thật được kiểm tra ở đây.
 */
export function requireUser(event: H3Event): MeResponse {
  const u = event.context.user
  if (!u) throw appError('UNAUTHENTICATED')
  return u
}

export function requireRole(event: H3Event, ...roles: Role[]): MeResponse {
  const u = requireUser(event)
  if (!roles.includes(u.role)) throw appError('FORBIDDEN')
  return u
}

/** Thao tác nhạy cảm của Chủ: bắt buộc đã qua MFA (GĐ2). */
export function requireOwnerMfa(event: H3Event): MeResponse {
  const u = requireRole(event, 'owner')
  if (u.aal !== 'aal2') throw appError('MFA_REQUIRED')
  return u
}
