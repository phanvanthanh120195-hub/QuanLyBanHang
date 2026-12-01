import type { Role } from '#shared/types/auth'

declare module '#app' {
  interface PageMeta {
    /** Vai trò được mở trang. Không khai báo = chỉ cần đăng nhập. `public: true` = không cần đăng nhập. */
    roles?: Role[]
    public?: boolean
    /** Trang nhập liệu: ẩn thanh menu dưới trên điện thoại (thanh Lưu nằm sát đáy) */
    focus?: boolean
    /** Trang chính trong menu: rộng hết màn hình (trang con / Cài đặt giữ max-w-6xl) */
    wide?: boolean
  }
}

export {}
