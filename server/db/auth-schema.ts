import { pgSchema, text, uuid } from 'drizzle-orm/pg-core'

/**
 * Bảng tài khoản của Supabase Auth (schema "auth"). App KHÔNG đọc/ghi bảng này
 * (taphoa_app không có quyền) — khai báo chỉ để khoá ngoại trong schema.ts có kiểu.
 */
export const users = pgSchema('auth').table('users', {
  id: uuid('id').primaryKey(),
  email: text('email'),
})
