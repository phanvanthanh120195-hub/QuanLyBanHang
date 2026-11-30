import { saleListQuery } from '#shared/schemas/sale'
import { listSales } from '../../services/sale'

/** GET /api/sales — Chủ: mọi hoá đơn theo ngày; Người bán: chỉ của mình, chỉ hôm nay */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner', 'seller')
  const q = await getValidatedQuery(event, saleListQuery.parse)
  return listSales(useDb(event), q, actorOf(event))
})
