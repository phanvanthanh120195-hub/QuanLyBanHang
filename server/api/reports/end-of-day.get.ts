import { reportDateQuery } from '#shared/schemas/settings'
import { endOfDay } from '../../services/report'

/** GET /api/reports/end-of-day?date= — Chủ: đầy đủ; Người bán: chỉ số đơn + doanh thu của mình (BE/api.md §9) */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner', 'seller')
  const { date } = await getValidatedQuery(event, reportDateQuery.parse)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return endOfDay(useDb(event), date, actorOf(event))
})
