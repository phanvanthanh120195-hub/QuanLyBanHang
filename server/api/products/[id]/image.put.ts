import { idParam, productImageSchema } from '#shared/schemas/catalog'
import { setProductImage } from '../../../services/product-image'

/** PUT /api/products/:id/image — đặt/đổi ảnh { mime, data(base64) }. Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  const input = await readValidatedBody(event, productImageSchema.parse)
  return { imageVersion: await setProductImage(useDb(event), id, input, actorOf(event)) }
})
