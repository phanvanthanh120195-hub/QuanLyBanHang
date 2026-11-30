import { categoryUpdateSchema, idParam } from '#shared/schemas/catalog'
import { updateCategory } from '../../services/catalog'

/** PATCH /api/categories/:id — sửa / ẩn. Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { id } = await getValidatedRouterParams(event, idParam.parse)
  const input = await readValidatedBody(event, categoryUpdateSchema.parse)
  return updateCategory(useDb(event), id, input, actorOf(event))
})
