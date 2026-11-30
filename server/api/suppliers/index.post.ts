import { supplierCreateSchema } from '#shared/schemas/purchase'
import { createSupplier } from '../../services/purchase'

/** POST /api/suppliers — chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const input = await readValidatedBody(event, supplierCreateSchema.parse)
  setResponseStatus(event, 201)
  return createSupplier(useDb(event), input, actorOf(event))
})
