/**
 * Định dạng lỗi API chung cho BE và FE (BE/api.md §1.1).
 * File này KHÔNG phụ thuộc h3/Nitro để FE và unit test import được.
 */
export const API_ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  MFA_REQUIRED: 403,
  NOT_FOUND: 404,
  VERSION_CONFLICT: 409,
  PRICE_CHANGED: 409,
  ALREADY_CANCELLED: 409,
  BUSINESS_RULE: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
} as const

export type ApiErrorCode = keyof typeof API_ERROR_STATUS

export interface ApiErrorBody {
  code: ApiErrorCode
  message: string
  details?: Record<string, string>
}

export const DEFAULT_MESSAGES: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: 'Dữ liệu không hợp lệ',
  UNAUTHENTICATED: 'Vui lòng đăng nhập',
  FORBIDDEN: 'Không có quyền',
  MFA_REQUIRED: 'Cần xác thực 2 lớp',
  NOT_FOUND: 'Không tìm thấy',
  VERSION_CONFLICT: 'Dữ liệu vừa được người khác sửa, hãy tải lại',
  PRICE_CHANGED: 'Giá đã thay đổi',
  ALREADY_CANCELLED: 'Chứng từ đã bị huỷ trước đó',
  BUSINESS_RULE: 'Không thực hiện được',
  RATE_LIMITED: 'Thao tác quá nhanh, thử lại sau',
  INTERNAL: 'Lỗi máy chủ, thử lại sau',
}

/** Mã lỗi mặc định khi chỉ biết HTTP status (lỗi không do code của mình ném ra). */
export function codeFromStatus(status: number): ApiErrorCode {
  switch (status) {
    case 400: return 'VALIDATION_ERROR'
    case 401: return 'UNAUTHENTICATED'
    case 403: return 'FORBIDDEN'
    case 404: return 'NOT_FOUND'
    case 409: return 'VERSION_CONFLICT'
    case 422: return 'BUSINESS_RULE'
    case 429: return 'RATE_LIMITED'
    default: return status >= 500 ? 'INTERNAL' : 'BUSINESS_RULE'
  }
}

interface IssueLike {
  path: ReadonlyArray<PropertyKey>
  message: string
}

/** Đổi danh sách lỗi của Zod thành `{ "lines.0.quantity": "…" }` để FE gắn vào đúng ô nhập. */
export function issuesToDetails(issues: ReadonlyArray<IssueLike>): Record<string, string> {
  const details: Record<string, string> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.') || '_'
    details[key] ??= issue.message
  }
  return details
}

export function isApiErrorBody(x: unknown): x is ApiErrorBody {
  return typeof x === 'object' && x !== null
    && typeof (x as ApiErrorBody).code === 'string'
    && (x as ApiErrorBody).code in API_ERROR_STATUS
    && typeof (x as ApiErrorBody).message === 'string'
}
