import { asc, desc } from 'drizzle-orm'
import type { Role, UserProfileDto } from '#shared/types/auth'

/** GET /api/users — chỉ Chủ (BE/api.md §2) */
export default defineEventHandler(async (event): Promise<UserProfileDto[]> => {
  requireRole(event, 'owner')
  const p = schema.userProfiles
  const rows = await useDb(event)
    .select({
      id: p.userId, email: p.email, displayName: p.displayName,
      role: p.role, isActive: p.isActive, createdAt: p.createdAt,
    })
    .from(p)
    // Tài khoản chờ kích hoạt lên đầu, rồi Chủ, rồi theo ngày tạo
    .orderBy(asc(p.isActive), asc(p.role), desc(p.createdAt))
  return rows.map(r => ({ ...r, role: r.role as Role }))
})
