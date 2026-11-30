import { posCatalog } from '../../services/catalog'

/** GET /api/pos/catalog — dữ liệu gọn cho màn hình bán hàng (FE cache để tìm/quét mã trong máy) */
export default defineEventHandler((event) => {
  requireRole(event, 'owner', 'seller')
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return posCatalog(useDb(event))
})
