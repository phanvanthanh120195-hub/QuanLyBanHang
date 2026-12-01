import { reportRangeQuery } from '#shared/schemas/settings'
import { reportExport } from '../../services/report'

/** GET /api/reports/export?from=&to= — dữ liệu chi tiết để FE ghi file Excel. Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { from, to } = await getValidatedQuery(event, reportRangeQuery.parse)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return reportExport(useDb(event), from, to)
})
