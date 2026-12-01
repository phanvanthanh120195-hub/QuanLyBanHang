import { z } from 'zod'
import { money } from './catalog'

/** Nhập hàng & nhà cung cấp — BE/api.md §4 */

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v)

// ===== Nhà cung cấp =====
const optText = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max, `Tối đa ${max} ký tự`).nullable()).optional()
const supplierFields = {
  name: z.string().trim().min(1, 'Nhập tên nhà cung cấp').max(200, 'Tối đa 200 ký tự'),
  // Để trống → server tự sinh NCC000001…
  code: z.preprocess(emptyToNull, z.string().trim().max(20, 'Tối đa 20 ký tự')
    .regex(/^[A-Za-z0-9._-]+$/, 'Mã chỉ gồm chữ không dấu, số, dấu . _ -').nullable()).optional(),
  phone: z.preprocess(emptyToNull, z.string().trim().regex(/^[0-9+ .-]{6,20}$/, 'Số điện thoại không hợp lệ').nullable()).optional(),
  email: z.preprocess(emptyToNull, z.string().trim().max(200, 'Tối đa 200 ký tự').pipe(z.email('Email không hợp lệ')).nullable()).optional(),
  address: optText(300),
  province: optText(100),
  ward: optText(100),
  note: optText(500),
}
export const supplierCreateSchema = z.object(supplierFields).strict()
export const supplierUpdateSchema = z.object({
  name: supplierFields.name.optional(),
  code: supplierFields.code,
  phone: supplierFields.phone,
  email: supplierFields.email,
  address: supplierFields.address,
  province: supplierFields.province,
  ward: supplierFields.ward,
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
