import { idParam } from '#shared/schemas/catalog'
import { getProduct } from '../../services/catalog'

/** GET /api/products/:id — chi tiết kèm đơn vị; Chủ nhận thêm giá vốn, lần nhập gần nhất */
export default defineEventHandler(async (event) => {
  const user = requireRole(event, 'owner', 'seller')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  return getProduct(useDb(event), id, user.role === 'owner')
})
