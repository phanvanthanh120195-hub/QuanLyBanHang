import { saleCreateSchema } from '#shared/schemas/sale'
import { createSale } from '../../services/sale'

/** POST /api/sales — thanh toán. 201 = tạo mới, 200 = requestId đã có (trả lại hoá đơn cũ). BE/api.md §5 */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner', 'seller')
  const input = await readValidatedBody(event, saleCreateSchema.parse)
  const res = await createSale(useDb(event), input, actorOf(event))
  setResponseStatus(event, res.created ? 201 : 200)
  return res
})
