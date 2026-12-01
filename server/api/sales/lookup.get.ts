import { saleLookupQuery } from '#shared/schemas/return'
import { findInvoiceIdByCode } from '../../services/return'
import { getSale } from '../../services/sale'

/** GET /api/sales/lookup?code=HD000123 — chỉ Chủ (tìm hoá đơn để lập phiếu trả hàng) */
export default defineEventHandler(async (event) => {
  requireRole(event, 'owner')
  const { code } = await getValidatedQuery(event, saleLookupQuery.parse)
  const db = useDb(event)
  return getSale(db, await findInvoiceIdByCode(db, code), actorOf(event))
})
