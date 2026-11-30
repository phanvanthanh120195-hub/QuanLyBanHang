import { purchaseCreateSchema } from '#shared/schemas/purchase'
import { createPurchase } from '../../services/purchase'

/** POST /api/purchases — lập phiếu nhập. Chủ; người bán nếu Cài đặt cho phép (BE/api.md §4) */
export default defineEventHandler(async (event) => {
  await requirePurchaser(event)
  const input = await readValidatedBody(event, purchaseCreateSchema.parse)
  setResponseStatus(event, 201)
  return createPurchase(useDb(event), input, actorOf(event))
})
