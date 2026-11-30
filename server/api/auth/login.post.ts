import { eq } from 'drizzle-orm'
import { loginSchema } from '#shared/schemas/auth'
import type { LoginResponse } from '#shared/types/auth'

/** POST /api/auth/login — BE/api.md §2, BE/bao-mat.md §1 */
export default defineEventHandler(async (event): Promise<LoginResponse> => {
  const { email, password } = await readValidatedBody(event, loginSchema.parse)
  const db = useDb(event)

  const { data, error } = await useSupabase(event).auth.signInWithPassword({ email, password })
  if (error || !data.session || !data.user) {
    // Không ghi mật khẩu; email giúp phát hiện dò mật khẩu
    await writeAudit(db, event, { userId: null, action: 'LoginFailed', newValues: { email, reason: error?.code ?? 'unknown' } })
    if (error?.code === 'email_not_confirmed') throw appError('FORBIDDEN', 'Email chưa được xác nhận')
    if (error?.status === 429) throw appError('RATE_LIMITED', 'Đăng nhập sai quá nhiều lần, thử lại sau ít phút')
    throw appError('UNAUTHENTICATED', 'Email hoặc mật khẩu không đúng')
  }

  const [profile] = await db
    .select({ displayName: schema.userProfiles.displayName, role: schema.userProfiles.role, isActive: schema.userProfiles.isActive })
    .from(schema.userProfiles)
    .where(eq(schema.userProfiles.userId, data.user.id))
    .limit(1)

  if (!profile?.isActive || (profile.role !== 'owner' && profile.role !== 'seller')) {
    await revokeSession(event, data.session.access_token)
    await writeAudit(db, event, { userId: data.user.id, action: 'LoginFailed', newValues: { email, reason: 'inactive' } })
    throw appError('FORBIDDEN', 'Tài khoản chưa được Chủ tiệm kích hoạt hoặc đã bị khoá')
  }

  setSessionCookies(event, data.session)
  await writeAudit(db, event, { userId: data.user.id, action: 'Login' })

  return {
    user: { id: data.user.id, displayName: profile.displayName, role: profile.role },
    mfaRequired: false,   // GĐ2: kiểm tra factor MFA của Chủ
  }
})
