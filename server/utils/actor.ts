import type { H3Event } from 'h3'
import type { Actor } from '../services/catalog'

/** Người thực hiện cho service: id, vai trò, IP (từ phiên đã được middleware kiểm tra). */
export function actorOf(event: H3Event): Actor {
  const u = requireUser(event)
  return { userId: u.id, isOwner: u.role === 'owner', ip: clientIp(event) }
}
