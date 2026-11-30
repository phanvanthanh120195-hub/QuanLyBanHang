/** Tiện ích lỗi PostgreSQL (postgres.js; Drizzle bọc lỗi gốc trong `cause`). */
interface PgError { code?: string; constraint_name?: string; constraint?: string }

function pgError(e: unknown): PgError {
  const err = e as { cause?: unknown } & PgError
  return (err?.code ? err : (err?.cause as PgError | undefined)) ?? {}
}

/** Lỗi trùng giá trị UNIQUE (23505). Trả về tên ràng buộc nếu có. */
export function uniqueViolation(e: unknown): string | null {
  const p = pgError(e)
  return p.code === '23505' ? (p.constraint_name ?? p.constraint ?? '') : null
}

/** Lỗi vi phạm CHECK (23514). */
export function checkViolation(e: unknown): boolean {
  return pgError(e).code === '23514'
}
