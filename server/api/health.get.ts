/** Kiểm tra app còn sống — chỉ trả { ok: true }, không lộ phiên bản hay cấu hình (BE/api.md §2). */
export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return { ok: true }
})
