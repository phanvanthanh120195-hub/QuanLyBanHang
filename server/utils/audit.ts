import type { H3Event } from 'h3'
import { schema, type Db } from './db'

export type AuditAction =
  | 'Login' | 'LoginFailed' | 'Logout'
  | 'UserUpdate'
  | 'CategoryCreate' | 'CategoryUpdate'
  | 'ProductCreate' | 'ProductUpdate' | 'ProductImport' | 'ProductImage'
  | 'SupplierCreate' | 'SupplierUpdate'
  | 'PurchaseCreate' | 'PurchaseCancel'
  | 'SaleCreate' | 'SaleCancel' | 'SaleReturn'
  | 'SettingsUpdate'

export interface AuditEntry {
  userId: string | null
  action: AuditAction
  entity?: string
  entityId?: string
  oldValues?: Record<string, unknown>
  newValues?: Record<string, unknown>
}

/**
 * Ghi nhật ký thao tác — chỉ INSERT (DB không cho UPDATE/DELETE bảng này).
 * KHÔNG BAO GIỜ ghi mật khẩu, token, PIN. docs/BE/bao-mat.md §8
 * Dùng được trong transaction (truyền `tx`) và trong service (không cần H3Event).
 */
export async function insertAudit(db: Pick<Db, 'insert'>, ip: string | null, e: AuditEntry) {
  await db.insert(schema.auditLogs).values({
    userId: e.userId,
    action: e.action,
    entity: e.entity ?? null,
    entityId: e.entityId ?? null,
    oldValues: e.oldValues ?? null,
    newValues: e.newValues ?? null,
    ipAddress: ip,
  })
}

/** Ghi nhật ký từ handler (lấy IP từ request). */
export async function writeAudit(db: Pick<Db, 'insert'>, event: H3Event, e: AuditEntry) {
  await insertAudit(db, clientIp(event), e)
}
