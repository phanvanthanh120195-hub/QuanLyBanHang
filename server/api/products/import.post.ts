import { importSchema } from '#shared/schemas/catalog'
import { importProducts } from '../../services/catalog'

/** POST /api/products/import — nhập hàng loạt (≤ 200 dòng/lần, FE đọc Excel rồi gửi JSON). Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { rows } = await readValidatedBody(event, importSchema.parse)
  return importProducts(useDb(event), rows, actorOf(event))
})
