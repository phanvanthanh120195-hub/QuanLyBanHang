/** GET /api/settings — Chủ: tất cả; Người bán: chỉ khoá công khai (BE/api.md §10) */
export default defineEventHandler(async (event) => {
  const user = requireRole(event, 'owner', 'seller')
  const all = await getAllSettings(useDb(event))
  return user.role === 'owner' ? all : publicSettings(all)
})
