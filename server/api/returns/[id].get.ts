import { idParam } from '#shared/schemas/catalog'
import { getReturn } from '../../services/return'

/** GET /api/returns/:id — chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  return getReturn(useDb(event), id)
})
