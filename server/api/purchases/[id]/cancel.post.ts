import { idParam } from '#shared/schemas/catalog'
import { cancelSchema } from '#shared/schemas/purchase'
import { cancelPurchase } from '../../../services/purchase'

/** POST /api/purchases/:id/cancel — huỷ phiếu (bắt buộc lý do). Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  const { reason } = await readValidatedBody(event, cancelSchema.parse)
  return cancelPurchase(useDb(event), id, reason, actorOf(event))
})
