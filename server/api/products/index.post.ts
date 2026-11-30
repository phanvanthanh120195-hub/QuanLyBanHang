import { productCreateSchema } from '#shared/schemas/catalog'
import { createProduct } from '../../services/catalog'

/** POST /api/products — thêm sản phẩm kèm đơn vị quy đổi. Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const input = await readValidatedBody(event, productCreateSchema.parse)
  setResponseStatus(event, 201)
  return createProduct(useDb(event), input, actorOf(event))
})
