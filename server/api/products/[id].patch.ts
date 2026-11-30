import { idParam, productUpdateSchema } from '#shared/schemas/catalog'
import { updateProduct } from '../../services/catalog'

/** PATCH /api/products/:id — sửa (gửi kèm version). Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  const input = await readValidatedBody(event, productUpdateSchema.parse)
  return updateProduct(useDb(event), id, input, actorOf(event))
})
