import { idParam } from '#shared/schemas/catalog'
import { cancelSchema } from '#shared/schemas/purchase'
import { cancelSale } from '../../../services/sale'

/** POST /api/sales/:id/cancel — chỉ Chủ, bắt buộc lý do (GĐ2: thêm yêu cầu MFA) */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  const { reason } = await readValidatedBody(event, cancelSchema.parse)
  return cancelSale(useDb(event), id, reason, actorOf(event))
})
