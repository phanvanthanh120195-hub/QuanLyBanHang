import { returnCreateSchema } from '#shared/schemas/return'
import { createReturn } from '../../services/return'

/** POST /api/returns — chỉ Chủ (tiền ra khỏi két). 201 = phiếu mới, 200 = requestId đã có */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const input = await readValidatedBody(event, returnCreateSchema.parse)
  const res = await createReturn(useDb(event), input, actorOf(event))
  setResponseStatus(event, res.created ? 201 : 200)
  return res
})
