import { z } from 'zod'
import { money } from './catalog'

/** Bán hàng — BE/api.md §5 */

export const saleLineSchema = z.object({
  productId: z.number().int().positive(),
  unitId: z.number().int().positive().nullable(),         // null = đơn vị gốc
  quantity: z.number().int('Số lượng phải là số nguyên').min(1).max(10_000),
  lineDiscount: money.default(0),
}).strict()

export const saleCreateSchema = z.object({
  requestId: z.uuid('Mã yêu cầu không hợp lệ'),           // FE tạo, GIỮ NGUYÊN khi gửi lại (BR10)
  catalogVersion: z.string().max(40).optional(),
  customerId: z.number().int().positive().nullable().optional(),   // GĐ2: ghi nợ
  lines: z.array(saleLineSchema).min(1, 'Giỏ hàng trống').max(100, 'Tối đa 100 dòng'),
  discount: money.default(0),
  expectedTotal: money,                                   // tổng FE đã hiển thị — chỉ để so sánh
  payment: z.object({ cash: money, transfer: money, debt: money }).strict(),
  cashReceived: money.optional(),
}).strict()

export const saleListQuery = z.object({
  date: z.iso.date().optional(),                          // ngày kinh doanh (giờ VN); mặc định hôm nay
  status: z.enum(['completed', 'cancelled', 'all']).default('all'),
  createdBy: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
})

export type SaleLineInput = z.infer<typeof saleLineSchema>
export type SaleCreateInput = z.infer<typeof saleCreateSchema>
export type SaleListQuery = z.infer<typeof saleListQuery>
