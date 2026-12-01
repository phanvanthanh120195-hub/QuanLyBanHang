import type { NitroFetchOptions } from 'nitropack'
import { isApiErrorBody, type ApiErrorBody } from '#shared/core/api-error'

/** Lỗi API đã chuẩn hoá — màn hình tự xử lý theo `code` (BE/api.md §1.1) */
export class ApiError extends Error {
  constructor(public status: number, public body: ApiErrorBody) {
    super(body.message)
    this.name = 'ApiError'
  }
  get code() { return this.body.code }
  get details() { return this.body.details }
}

type Opts = NitroFetchOptions<string>

// 401 ở các API này nghĩa là sai mật khẩu / hết phiên thật → không thử refresh
const NO_REFRESH = new Set(['/api/auth/login', '/api/auth/refresh', '/api/auth/logout'])

let refreshing: Promise<boolean> | null = null

/** Gọi refresh 1 lần dù nhiều request cùng nhận 401 */
function refreshOnce(): Promise<boolean> {
  refreshing ??= $fetch('/api/auth/refresh', { method: 'POST' })
    .then(() => true, () => false)
    .finally(() => { setTimeout(() => { refreshing = null }, 0) })
  return refreshing
}

/**
 * Mọi lệnh gọi API đi qua đây — FE/kien-truc.md §3
 * - 401: refresh token 1 lần rồi gửi lại; không được thì về trang đăng nhập
 * - Lỗi mạng / 5xx: toast chung. Lỗi nghiệp vụ: ném ApiError để màn hình tự xử lý.
 */
export function useApi() {
  const toast = useToast()

  async function call<T>(url: string, opts: Opts = {}, retried = false): Promise<T> {
    try {
      return await $fetch<T>(url, { ...opts, credentials: 'same-origin' } as Opts) as T
    } catch (e: unknown) {
      const err = e as { response?: { status?: number }; data?: unknown }
      const status = err.response?.status ?? 0

      if (status === 401 && !retried && !NO_REFRESH.has(url)) {
        if (await refreshOnce()) return call<T>(url, opts, true)
        useAuthStore().clear()
        // /api/auth/me do route guard gọi — guard tự chuyển trang, không điều hướng ở đây
        if (url !== '/api/auth/me') await navigateTo({ path: '/login', query: { next: useRoute().fullPath } })
      }

      const body: ApiErrorBody = isApiErrorBody(err.data)
        ? err.data
        : { code: status >= 500 || status === 0 ? 'INTERNAL' : 'BUSINESS_RULE', message: 'Lỗi kết nối, thử lại' }

      if (status === 0 || status >= 500) toast.add({ title: 'Lỗi kết nối máy chủ, thử lại', color: 'error' })
      else if (status === 403 && body.code === 'FORBIDDEN') toast.add({ title: body.message, color: 'error' })

      throw new ApiError(status, body)
    }
  }

  return {
    get: <T>(url: string, query?: Record<string, unknown>) => call<T>(url, { query }),
    post: <T>(url: string, body?: Record<string, unknown>) => call<T>(url, { method: 'POST', body }),
    patch: <T>(url: string, body?: Record<string, unknown>) => call<T>(url, { method: 'PATCH', body }),
    put: <T>(url: string, body?: Record<string, unknown>) => call<T>(url, { method: 'PUT', body }),
    del: <T>(url: string) => call<T>(url, { method: 'DELETE' }),
  }
}
