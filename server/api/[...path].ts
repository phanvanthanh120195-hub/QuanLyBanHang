/**
 * Bắt mọi /api/* không có route: trả 404 JSON thay vì trang HTML của SPA.
 * (Không có route này thì chế độ SPA trả trang giao diện với status 200 cho đường dẫn API sai.)
 */
export default defineEventHandler(() => {
  throw appError('NOT_FOUND', 'Không có API này')
})
