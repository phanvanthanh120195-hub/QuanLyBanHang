import { purchaseListQuery } from '#shared/schemas/purchase'
import { listPurchases } from '../../services/purchase'

/** GET /api/purchases — lọc ngày (giờ VN), NCC, trạng thái. Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const q = await getValidatedQuery(event, purchaseListQuery.parse)
  return listPurchases(useDb(event), q)
})
