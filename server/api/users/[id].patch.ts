import { eq } from 'drizzle-orm'
import { updateUserSchema, userIdParam } from '#shared/schemas/user'
import type { Role, UserProfileDto } from '#shared/types/auth'

/** PATCH /api/users/:id — đổi tên, vai trò, kích hoạt/khoá. Chỉ Chủ (BE/api.md §2) */
export default defineEventHandler(async (event): Promise<UserProfileDto> => {
  const me = requireRole(event, 'owner')
  const { id } = await getValidatedRouterParams(event, userIdParam.parse)
  const input = await readValidatedBody(event, updateUserSchema.parse)

  // Chủ không tự khoá / tự hạ quyền mình — tránh mất quyền quản trị
  if (id === me.id && (input.isActive === false || (input.role && input.role !== 'owner'))) {
    throw appError('BUSINESS_RULE', 'Không thể tự khoá hoặc tự hạ quyền tài khoản của chính mình')
  }

  const db = useDb(event)
  const p = schema.userProfiles
  return db.transaction(async (tx) => {
    const [old] = await tx.select().from(p).where(eq(p.userId, id)).for('update').limit(1)
    if (!old) throw appError('NOT_FOUND', 'Không có tài khoản này')

    const [row] = await tx.update(p)
      .set({
        ...(input.displayName !== undefined && { displayName: input.displayName }),
        ...(input.role !== undefined && { role: input.role }),
        ...(input.isActive !== undefined && { isActive: input.isActive }),
      })
      .where(eq(p.userId, id))
      .returning()

    const changed = Object.keys(input) as (keyof typeof input)[]
    await writeAudit(tx, event, {
      userId: me.id, action: 'UserUpdate', entity: 'user_profiles', entityId: id,
      oldValues: Object.fromEntries(changed.map(k => [k, old[k]])),
      newValues: Object.fromEntries(changed.map(k => [k, input[k]])),
    })

    return {
      id: row!.userId, email: row!.email, displayName: row!.displayName,
      role: row!.role as Role, isActive: row!.isActive, createdAt: row!.createdAt,
    }
  })
})
