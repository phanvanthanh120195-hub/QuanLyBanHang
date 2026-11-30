import { z } from 'zod'
import { money } from './catalog'

/** Nhập hàng & nhà cung cấp — BE/api.md §4 */

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v)

// ===== Nhà cung cấp =====
const supplierFields = {
  name: z.string().trim().min(1, 'Nhập tên nhà cung cấp').max(200, 'Tối đa 200 ký tự'),
  phone: z.preprocess(emptyToNull, z.string().trim().regex(/^[0-9+ .-]{6,20}$/, 'Số điện thoại không hợp lệ').nullable()).optional(),
  note: z.preprocess(emptyToNull, z.string().trim().max(500, 'Tối đa 500 ký tự').nullable()).optional(),
}
export const supplierCreateSchema = z.object(supplierFields).strict()
export const supplierUpdateSchema = z.object({
  name: supplierFields.name.optional(),
  phone: supplierFields.phone,
  note: supplierFields.note,
  isActive: z.boolean().optional(),
}).strict().refine(v => Object.keys(v).length > 0, 'Không có gì để cập nhật')

// ===== Phiếu nhập =====
export const purchaseLineSchema = z.object({
  productId: z.number({ error: 'Chọn sản phẩm' }).int().positive('Chọn sản phẩm'),
  unitId: z.number().int().positive().nullable(),          // null = đơn vị gốc
  quantity: z.number({ error: 'Nhập số lượng' }).int('Số lượng phải là số nguyên').min(1, 'Ít nhất 1').max(100_000, 'Số lượng quá lớn'),
  unitCost: money,                                          // giá của ĐƠN VỊ ĐANG NHẬP (vd giá 1 thùng)
  expiryDate: z.preprocess(emptyToNull, z.iso.date('Ngày không hợp lệ').nullable()).optional(),
}).strict()

export const purchaseCreateSchema = z.object({
  supplierId: z.number().int().positive().nullable().optional(),
  receivedAt: z.iso.datetime({ offset: true, error: 'Thời gian không hợp lệ' }).optional(),   // mặc định: bây giờ
  paidAmount: z.number({ error: 'Nhập số tiền đã trả' }).int('Tiền phải là số nguyên').min(0, 'Không được âm'),
  note: z.preprocess(emptyToNull, z.string().trim().max(500, 'Tối đa 500 ký tự').nullable()).optional(),
  lines: z.array(purchaseLineSchema).min(1, 'Phiếu nhập phải có ít nhất 1 dòng').max(100, 'Tối đa 100 dòng'),
}).strict()

export const purchaseListQuery = z.object({
  from: z.iso.date().optional(),           // ngày theo giờ VN, bao gồm
  to: z.iso.date().optional(),             // bao gồm
  supplierId: z.coerce.number().int().positive().optional(),
  status: z.enum(['completed', 'cancelled', 'all']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})

export const cancelSchema = z.object({
  reason: z.string().trim().min(5, 'Lý do ít nhất 5 ký tự').max(500, 'Tối đa 500 ký tự'),
}).strict()

export type SupplierCreateInput = z.infer<typeof supplierCreateSchema>
export type SupplierUpdateInput = z.infer<typeof supplierUpdateSchema>
export type PurchaseLineInput = z.infer<typeof purchaseLineSchema>
export type PurchaseCreateInput = z.infer<typeof purchaseCreateSchema>
export type PurchaseListQuery = z.infer<typeof purchaseListQuery>
