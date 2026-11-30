import type { Db } from '../utils/db'
import type { MeResponse } from '#shared/types/auth'

declare module 'h3' {
  interface H3EventContext {
    /** Người đang đăng nhập — do server/middleware/auth.ts gán sau khi kiểm tra phiên */
    user?: MeResponse
    db?: Db
  }
}

export {}
