import { listSuppliers } from '../../services/purchase'

/** GET /api/suppliers — Chủ (người bán nếu Cài đặt cho phép nhập hàng) */
export default defineEventHandler(async (event) => {
  await requirePurchaser(event)
  return listSuppliers(useDb(event))
})
