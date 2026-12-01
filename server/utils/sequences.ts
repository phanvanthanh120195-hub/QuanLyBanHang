import { sql } from 'drizzle-orm'
import type { Db } from './db'

type Tx = Pick<Db, 'execute'>

/**
 * Cấp mã chứng từ kế tiếp (BR12). UPDATE … RETURNING tự khoá dòng tới hết transaction
 * → 2 máy cùng lúc không bao giờ ra trùng mã. Gọi BÊN TRONG transaction.
 */
export async function nextCode(tx: Tx, prefix: 'HD' | 'PN' | 'PT' | 'PC' | 'KK' | 'SP' | 'NCC' | 'TH', digits = prefix === 'SP' ? 5 : 6) {
  const rows = await tx.execute<{ last_number: number }>(
    sql`update document_sequences set last_number = last_number + 1 where prefix = ${prefix} returning last_number`,
  )
  const n = rows[0]?.last_number
  if (n === undefined) throw new Error(`Chưa có dãy mã cho tiền tố ${prefix}`)
  return `${prefix}${String(n).padStart(digits, '0')}`
}
