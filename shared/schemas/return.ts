import { z } from 'zod'
import { money } from './catalog'

/** Khách trả hàng theo hoá đơn — BE/api.md §5.1 */

export const returnLineSchema = z.object({
  invoiceLineId: z.number().int().positive(),
  quantity: z.number().int('Số lượng phải là số nguyên').min(1, 'Số lượng trả tối thiểu 1').max(10_000),
}).strict()

export const returnCreateSchema = z.object({
  requestId: z.uuid('Mã yêu cầu không hợp lệ'),           // FE tạo, giữ nguyên khi gửi lại (BR10)
  invoiceId: z.number().int().positive(),
  lines: z.array(returnLineSchema).min(1, 'Chọn ít nhất 1 món trả').max(100, 'Tối đa 100 dòng'),
  refundMethod: z.enum(['cash', 'transfer']),
  expectedRefund: money,                                   // số tiền FE đã hiển thị — chỉ để so sánh
  reason: z.preprocess(v => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().max(500, 'Tối đa 500 ký tự').optional()),
}).strict()

export const returnListQuery = z.object({
  from: z.iso.date().optional(),                           // ngày kinh doanh (giờ VN), bao gồm 2 đầu
  to: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
})

export const saleLookupQuery = z.object({
  code: z.string().trim().min(1, 'Nhập mã hoá đơn').max(20),
})

export type ReturnCreateInput = z.infer<typeof returnCreateSchema>
export type ReturnListQuery = z.infer<typeof returnListQuery>
