import { idParam } from '#shared/schemas/catalog'
import { supplierUpdateSchema } from '#shared/schemas/purchase'
import { updateSupplier } from '../../services/purchase'

/** PATCH /api/suppliers/:id — sửa / ngừng giao dịch. Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  const input = await readValidatedBody(event, supplierUpdateSchema.parse)
  return updateSupplier(useDb(event), id, input, actorOf(event))
})
