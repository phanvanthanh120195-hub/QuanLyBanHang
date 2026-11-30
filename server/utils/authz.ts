import type { H3Event } from 'h3'
import { getSetting } from './settings'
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

/** Lập phiếu nhập: Chủ, hoặc người bán khi Cài đặt "người bán được nhập hàng" bật. */
export async function requirePurchaser(event: H3Event): Promise<MeResponse> {
  const u = requireUser(event)
  if (u.role === 'owner') return u
  if (await getSetting(useDb(event), 'sellerCanPurchase')) return u
  throw appError('FORBIDDEN', 'Chủ tiệm chưa cho phép người bán nhập hàng')
}
