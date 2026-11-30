import { idParam } from '#shared/schemas/catalog'
import { getPurchase } from '../../services/purchase'

/** GET /api/purchases/:id — chi tiết kèm dòng. Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  return getPurchase(useDb(event), id)
})
