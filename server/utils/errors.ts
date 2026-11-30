import { createError } from 'h3'
import { API_ERROR_STATUS, DEFAULT_MESSAGES, type ApiErrorCode } from '#shared/core/api-error'

/**
 * Tạo lỗi nghiệp vụ để `throw`. Bộ xử lý lỗi chung (server/error.ts) sẽ đổi thành
 * JSON `{ code, message, details }` theo BE/api.md §1.1.
 * (import `createError` tường minh để service chạy được cả trong unit/integration test)
 *
 *   throw appError('BUSINESS_RULE', 'Vượt hạn mức nợ')
 */
export function appError(code: ApiErrorCode, message?: string, details?: Record<string, string>) {
  return createError({
    statusCode: API_ERROR_STATUS[code],
    statusMessage: code,
    data: { code, message: message ?? DEFAULT_MESSAGES[code], ...(details ? { details } : {}) },
  })
}
