import {
  DEFAULT_MESSAGES,
  codeFromStatus,
  isApiErrorBody,
  issuesToDetails,
  type ApiErrorBody,
} from '#shared/core/api-error'

/**
 * Bộ xử lý lỗi chung cho /api/*: mọi lỗi đều trả về đúng định dạng { code, message, details }.
 * - Lỗi do appError() ném ra: giữ nguyên code/message.
 * - Lỗi Zod (readValidatedBody…): VALIDATION_ERROR kèm details theo từng trường.
 * - Lỗi khác ≥ 500: chỉ trả "INTERNAL", KHÔNG lộ thông báo/stack trace (BE/bao-mat.md §8).
 * Các đường dẫn không phải /api để bộ xử lý mặc định của Nitro lo.
 */
export default defineNitroErrorHandler((error, event) => {
  const path = getRequestURL(event).pathname
  if (!path.startsWith('/api/')) return

  const status = error.statusCode || 500
  const data = error.data as unknown

  let body: ApiErrorBody
  if (isApiErrorBody(data)) {
    body = data
  } else if (status === 400 && hasIssues(data)) {
    body = { code: 'VALIDATION_ERROR', message: DEFAULT_MESSAGES.VALIDATION_ERROR, details: issuesToDetails(data.issues) }
  } else {
    const code = codeFromStatus(status)
    body = { code, message: DEFAULT_MESSAGES[code] }
  }

  if (status >= 500) {
    // Chỉ ghi đường dẫn + thông báo lỗi, không ghi body/cookie của request
    // Kèm lỗi gốc của PostgreSQL (Drizzle bọc 2 lớp: H3Error → DrizzleQueryError → PostgresError) — chỉ mã + câu báo
    const pg = findPgCause(error)
    console.error(`[api] ${event.method} ${path} → ${status}: ${error.message.split('\nparams:')[0]}${pg ? ` | pg ${pg.code}: ${pg.message}` : ''}`)
  }

  setResponseStatus(event, status)
  setResponseHeaders(event, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  return send(event, JSON.stringify(body))
})

function findPgCause(e: unknown): { code: string; message: string } | null {
  for (let cur = e, i = 0; cur && i < 5; cur = (cur as { cause?: unknown }).cause, i++) {
    const c = cur as { code?: unknown; message?: unknown; name?: unknown }
    if (typeof c.code === 'string' && /^[0-9A-Z]{5}$/.test(c.code)) return { code: c.code, message: String(c.message) }
    if (c.name === 'PostgresError' || (typeof c.code === 'string' && c.code !== 'INTERNAL' && i > 0)) return { code: String(c.code), message: String(c.message) }
  }
  return null
}

function hasIssues(x: unknown): x is { issues: { path: PropertyKey[]; message: string }[] } {
  return typeof x === 'object' && x !== null && Array.isArray((x as { issues?: unknown }).issues)
}
