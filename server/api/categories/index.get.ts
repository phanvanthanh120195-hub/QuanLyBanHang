import { listCategories } from '../../services/catalog'

/** GET /api/categories — Chủ và người bán (BE/api.md §3) */
export default defineEventHandler((event) => {
  requireRole(event, 'owner', 'seller')
  return listCategories(useDb(event))
})
