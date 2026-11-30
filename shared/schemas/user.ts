import { z } from 'zod'
import { ROLES } from '../types/auth'

/** PATCH /api/users/:id — BE/api.md §2 */
export const updateUserSchema = z.object({
  displayName: z.string().trim().min(1, 'Nhập tên hiển thị').max(100, 'Tối đa 100 ký tự').optional(),
  role: z.enum(ROLES, 'Vai trò không hợp lệ').optional(),
  isActive: z.boolean().optional(),
}).strict().refine(v => Object.keys(v).length > 0, 'Không có gì để cập nhật')

export type UpdateUserInput = z.infer<typeof updateUserSchema>

export const userIdParam = z.object({ id: z.uuid('Mã người dùng không hợp lệ') })
