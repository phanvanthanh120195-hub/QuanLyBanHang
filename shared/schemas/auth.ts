import { z } from 'zod'

/** POST /api/auth/login — dùng chung cho form (FE) và API (BE). BE/api.md §2 */
export const loginSchema = z.object({
  email: z.email('Email không hợp lệ').max(255),
  password: z.string().min(1, 'Nhập mật khẩu').max(200),
}).strict()

export type LoginInput = z.infer<typeof loginSchema>
