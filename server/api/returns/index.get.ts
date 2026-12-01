import { returnListQuery } from '#shared/schemas/return'
import { listReturns } from '../../services/return'

/** GET /api/returns — chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const q = await getValidatedQuery(event, returnListQuery.parse)
  return listReturns(useDb(event), q)
})
