import type { H3Event } from 'h3'
import { schema, type Db } from './db'

export type AuditAction =
  | 'Login' | 'LoginFailed' | 'Logout'
  | 'UserUpdate'

interface AuditEntry {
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
 */
export async function writeAudit(db: Pick<Db, 'insert'>, event: H3Event, e: AuditEntry) {
  await db.insert(schema.auditLogs).values({
    userId: e.userId,
    action: e.action,
    entity: e.entity ?? null,
    entityId: e.entityId ?? null,
    oldValues: e.oldValues ?? null,
    newValues: e.newValues ?? null,
    ipAddress: clientIp(event),
  })
}
