import { eq, inArray, sql } from 'drizzle-orm'
import type { PublicSettings, SettingsUpdateInput, ShopSettings } from '#shared/schemas/settings'
import { schema, type Db } from './db'
import { insertAudit } from './audit'

/** Giá trị mặc định khi chưa có trong bảng settings (co-so-du-lieu.md §6) */
const DEFAULTS: ShopSettings = {
  shopName: 'Tạp hoá',
  sellerMaxDiscount: 0,
  sellerCanPurchase: false,
  bankAccount: null,
}
export type SettingKey = keyof ShopSettings
const KEYS = Object.keys(DEFAULTS) as SettingKey[]

/** Đọc 1 cài đặt (jsonb). */
export async function getSetting<K extends SettingKey>(db: Pick<Db, 'select'>, key: K): Promise<ShopSettings[K]> {
  const [row] = await db.select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, key)).limit(1)
  return (row?.value ?? DEFAULTS[key]) as ShopSettings[K]
}

export async function getAllSettings(db: Pick<Db, 'select'>): Promise<ShopSettings> {
  const rows = await db.select().from(schema.settings).where(inArray(schema.settings.key, KEYS))
  const out = { ...DEFAULTS } as Record<string, unknown>
  for (const r of rows) out[r.key] = r.value
  return out as unknown as ShopSettings
}

export function publicSettings(s: ShopSettings): PublicSettings {
  return { shopName: s.shopName, sellerMaxDiscount: s.sellerMaxDiscount, sellerCanPurchase: s.sellerCanPurchase }
}

/** Ghi cài đặt (upsert từng khoá) + nhật ký. Chỉ Chủ gọi. */
export async function updateSettings(db: Db, input: SettingsUpdateInput, userId: string, ip: string | null): Promise<ShopSettings> {
  return db.transaction(async (tx) => {
    const before = await getAllSettings(tx)
    for (const [key, value] of Object.entries(input) as [SettingKey, unknown][]) {
      // Drizzle biến null của JS thành SQL NULL → vi phạm NOT NULL của settings.value (lỗi 500 khi tắt
      // "Có tài khoản ngân hàng"). Ghi JSON null ('null'::jsonb); khi đọc ra vẫn là null như trước.
      const jsonValue = value === null ? sql`'null'::jsonb` : value
      await tx.insert(schema.settings).values({ key, value: jsonValue })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value: sql`excluded.value` } })
    }
    const keys = Object.keys(input) as SettingKey[]
    await insertAudit(tx, ip, {
      userId, action: 'SettingsUpdate', entity: 'settings',
      oldValues: Object.fromEntries(keys.map(k => [k, before[k]])), newValues: input,
    })
    return getAllSettings(tx)
  })
}
