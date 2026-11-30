/**
 * Đường dẫn /api/* không bao giờ được trả trang HTML của SPA.
 * Trường hợp xảy ra: route có thật nhưng sai method (vd POST /api/health khi chỉ có GET) —
 * router bỏ qua route bắt-hết [...path].ts và rơi xuống trang giao diện với status 200.
 */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('render:response', (response, { event }) => {
    if (!getRequestURL(event).pathname.startsWith('/api/')) return
    response.statusCode = 404
    response.statusMessage = 'NOT_FOUND'
    response.headers = {
      ...response.headers,
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    }
    response.body = JSON.stringify({ code: 'NOT_FOUND', message: 'Không có API này' })
  })
})
