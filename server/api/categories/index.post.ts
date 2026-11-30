import { categoryCreateSchema } from '#shared/schemas/catalog'
import { createCategory } from '../../services/catalog'

/** POST /api/categories — chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const input = await readValidatedBody(event, categoryCreateSchema.parse)
  setResponseStatus(event, 201)
  return createCategory(useDb(event), input, actorOf(event))
})
