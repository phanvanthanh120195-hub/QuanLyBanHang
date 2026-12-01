import { z } from 'zod'

/** Hàng hoá — dùng chung form (FE) và API (BE). BE/api.md §3 */

const MAX_PRICE = 100_000_000                       // 100 triệu / đơn vị: dư cho đồ uống, chặn gõ nhầm

export const money = z.number({ error: 'Nhập số tiền' })
  .int('Tiền phải là số nguyên (VNĐ)')
  .min(0, 'Không được âm')
  .max(MAX_PRICE, 'Số tiền quá lớn')

const qty = (label: string, max = 1_000_000) => z.number({ error: `Nhập ${label}` })
  .int(`${label} phải là số nguyên`).min(0, `${label} không được âm`).max(max, `${label} quá lớn`)

/** Chuỗi rỗng → null (ô nhập để trống) */
const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v)

export const barcode = z.preprocess(emptyToNull,
  z.string().trim().regex(/^[0-9A-Za-z-]{4,30}$/, 'Mã vạch 4–30 ký tự, chỉ gồm chữ/số').nullable()).optional()

export const BASE_UNITS = ['lon', 'chai', 'hộp', 'gói', 'bịch', 'ly', 'cái'] as const
export const PACK_UNITS = ['lốc', 'thùng', 'két', 'hộp', 'bịch'] as const

export const idParam = z.object({ id: z.coerce.number().int().positive('Mã không hợp lệ') })

// ===== Danh mục =====
export const categoryCreateSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên danh mục').max(100, 'Tối đa 100 ký tự'),
  sortOrder: z.number().int().min(0).max(999).optional(),
}).strict()

export const categoryUpdateSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên danh mục').max(100, 'Tối đa 100 ký tự').optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
}).strict().refine(v => Object.keys(v).length > 0, 'Không có gì để cập nhật')

// ===== Đơn vị quy đổi =====
export const unitSchema = z.object({
  id: z.number().int().positive().optional(),       // có id = đơn vị đã có (sửa); không có = thêm mới
  unitName: z.string().trim().min(1, 'Nhập tên đơn vị').max(20, 'Tối đa 20 ký tự'),
  factor: z.number({ error: 'Nhập số lượng quy đổi' }).int('Phải là số nguyên').min(2, 'Ít nhất 2').max(1000, 'Tối đa 1000'),
  barcode,
  salePrice: money.nullable().optional(),           // null = chỉ dùng khi nhập hàng, không bán theo đơn vị này
}).strict()

function checkUnits(v: { baseUnit?: string; units?: z.infer<typeof unitSchema>[] }, ctx: z.RefinementCtx) {
  const seen = new Set<string>()
  v.units?.forEach((u, i) => {
    const name = u.unitName.trim().toLowerCase()
    if (v.baseUnit && name === v.baseUnit.trim().toLowerCase()) {
      ctx.addIssue({ code: 'custom', path: ['units', i, 'unitName'], message: 'Trùng với đơn vị gốc' })
    }
    if (seen.has(name)) ctx.addIssue({ code: 'custom', path: ['units', i, 'unitName'], message: 'Đơn vị bị trùng' })
    seen.add(name)
  })
}

// ===== Sản phẩm =====
const productFields = {
  code: z.preprocess(emptyToNull, z.string().trim().max(30, 'Tối đa 30 ký tự')
    .regex(/^[A-Za-z0-9_-]+$/, 'Mã chỉ gồm chữ, số, "-" hoặc "_"').nullable()).optional(),   // để trống = tự sinh
  name: z.string().trim().min(1, 'Nhập tên hàng').max(200, 'Tối đa 200 ký tự'),
  categoryId: z.number().int().positive().nullable().optional(),
  baseUnit: z.string().trim().min(1, 'Nhập đơn vị').max(20, 'Tối đa 20 ký tự'),
  barcode,
  salePrice: money,
  minStock: qty('Tồn tối thiểu', 100_000).optional(),
  maxStock: qty('Tồn tối đa', 1_000_000).nullable().optional(),
  brand: z.preprocess(emptyToNull, z.string().trim().max(100, 'Tối đa 100 ký tự').nullable()).optional(),
  location: z.preprocess(emptyToNull, z.string().trim().max(100, 'Tối đa 100 ký tự').nullable()).optional(),
  weight: z.preprocess(emptyToNull, z.string().trim().max(30, 'Tối đa 30 ký tự').nullable()).optional(),
  trackExpiry: z.boolean().optional(),
  isQuickPick: z.boolean().optional(),
  units: z.array(unitSchema).max(5, 'Tối đa 5 đơn vị quy đổi').optional(),
}

export const productCreateSchema = z.object({
  ...productFields,
  // Chỉ khi tạo mới: tồn đầu kỳ (chuyển từ sổ sách cũ). Sau đó tồn chỉ đổi qua nhập/bán/kiểm kho.
  openingStock: qty('Tồn đầu kỳ').optional(),
  costPrice: money.optional(),
}).strict().superRefine(checkUnits)

export const productUpdateSchema = z.object({
  ...Object.fromEntries(Object.entries(productFields).map(([k, s]) => [k, s.optional()])) as {
    [K in keyof typeof productFields]: z.ZodOptional<(typeof productFields)[K]>
  },
  isActive: z.boolean().optional(),
  version: z.number().int().positive(),             // khoá lạc quan (BE/api.md §1)
}).strict().superRefine(checkUnits)

export const productListQuery = z.object({
  search: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  status: z.enum(['active', 'inactive', 'all']).default('active'),
  lowStock: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})

// ===== Nhập từ Excel =====
export const importRowSchema = z.object({
  code: productFields.code,
  name: productFields.name,
  categoryName: z.preprocess(emptyToNull, z.string().trim().max(100).nullable()).optional(),
  baseUnit: z.string().trim().min(1).max(20).default('lon'),
  salePrice: money,
  barcode,
  openingStock: qty('Tồn đầu kỳ').optional(),
  costPrice: money.optional(),
}).strict()

export const importSchema = z.object({
  rows: z.array(importRowSchema).min(1, 'Không có dòng nào').max(200, 'Tối đa 200 dòng mỗi lần'),
}).strict()

// ===== Ảnh sản phẩm (FE đã nén) =====
export const PRODUCT_IMAGE_MAX_BYTES = 300_000
export const productImageSchema = z.object({
  mime: z.enum(['image/webp', 'image/jpeg', 'image/png'], { error: 'Chỉ nhận ảnh WebP, JPEG, PNG' }),
  data: z.base64('Dữ liệu ảnh không hợp lệ').max(Math.ceil(PRODUCT_IMAGE_MAX_BYTES / 3) * 4, 'Ảnh quá lớn (tối đa 300 KB sau khi nén)'),
}).strict()

export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>
export type UnitInput = z.infer<typeof unitSchema>
export type ProductCreateInput = z.infer<typeof productCreateSchema>
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>
export type ProductListQuery = z.infer<typeof productListQuery>
export type ImportRow = z.infer<typeof importRowSchema>
