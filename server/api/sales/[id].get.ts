import { idParam } from '#shared/schemas/catalog'
import { getSale } from '../../services/sale'

/** GET /api/sales/:id — Người bán chỉ xem được hoá đơn của mình; Chủ thấy thêm lãi gộp */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner', 'seller')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  return getSale(useDb(event), id, actorOf(event))
})
