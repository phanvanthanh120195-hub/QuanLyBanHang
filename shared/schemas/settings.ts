import { z } from 'zod'

/** Cài đặt cửa hàng — BE/api.md §10 */
export const bankAccountSchema = z.object({
  bin: z.string().trim().regex(/^\d{6}$/, 'Mã ngân hàng (BIN) gồm 6 chữ số'),
  accountNo: z.string().trim().regex(/^\d{4,20}$/, 'Số tài khoản 4–20 chữ số'),
  accountName: z.string().trim().min(1, 'Nhập tên chủ tài khoản').max(50).transform(s => s.toUpperCase()),
}).strict()

export const settingsUpdateSchema = z.object({
  shopName: z.string().trim().min(1, 'Nhập tên tiệm').max(100, 'Tối đa 100 ký tự').optional(),
  allowNegativeStock: z.boolean().optional(),
  sellerMaxDiscount: z.number().int('Số nguyên').min(0, 'Không được âm').max(1_000_000, 'Tối đa 1.000.000đ').optional(),
  sellerCanPurchase: z.boolean().optional(),
  bankAccount: bankAccountSchema.nullable().optional(),
}).strict().refine(v => Object.keys(v).length > 0, 'Không có gì để cập nhật')

export const reportDateQuery = z.object({ date: z.iso.date().optional() })

export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>

export interface ShopSettings {
  shopName: string
  allowNegativeStock: boolean
  sellerMaxDiscount: number
  sellerCanPurchase: boolean
  bankAccount: z.infer<typeof bankAccountSchema> | null
}
/** Người bán chỉ nhận các khoá này */
export type PublicSettings = Pick<ShopSettings, 'shopName' | 'sellerMaxDiscount' | 'sellerCanPurchase'>
