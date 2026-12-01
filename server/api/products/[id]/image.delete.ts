import { idParam } from '#shared/schemas/catalog'
import { removeProductImage } from '../../../services/product-image'

/** DELETE /api/products/:id/image — gỡ ảnh. Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  await removeProductImage(useDb(event), id, actorOf(event))
  return { imageVersion: null }
})
