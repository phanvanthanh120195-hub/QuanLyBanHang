import { productListQuery } from '#shared/schemas/catalog'
import { listProducts } from '../../services/catalog'

/** GET /api/products — lọc, phân trang. costPrice chỉ trả cho Chủ (BE/api.md §3) */
export default defineEventHandler(async (event) => {
  const user = requireRole(event, 'owner', 'seller')
  const q = await getValidatedQuery(event, productListQuery.parse)
  return listProducts(useDb(event), q, user.role === 'owner')
})
