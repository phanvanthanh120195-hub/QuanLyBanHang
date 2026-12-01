import { reportRangeQuery } from '#shared/schemas/settings'
import { reportSummary } from '../../services/report'

/** GET /api/reports/summary?from=&to= — báo cáo theo khoảng ngày. Chỉ Chủ */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { from, to } = await getValidatedQuery(event, reportRangeQuery.parse)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return reportSummary(useDb(event), from, to)
})
