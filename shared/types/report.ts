/** GET /api/reports/end-of-day — BE/api.md §9 */

export interface EndOfDayOwner {
  scope: 'owner'
  date: string
  invoiceCount: number
  cancelledCount: number
  netRevenue: number
  grossProfit: number
  byMethod: { cash: number; transfer: number; debt: number }
  /** Doanh thu theo giờ VN, đủ 24 mốc (giờ không bán = 0) */
  byHour: { hour: number; revenue: number; count: number }[]
  topProducts: { productId: number; name: string; baseUnit: string; qty: number; revenue: number }[]
  cancelled: { id: number; code: string; time: string; by: string | null; reason: string | null; total: number }[]
  lowStock: { productId: number; name: string; baseUnit: string; stockQty: number; minStock: number }[]
  purchases: { count: number; total: number; paid: number }
  /** Khách trả hàng trong ngày (theo ngày lập phiếu trả). netRevenue & grossProfit ĐÃ trừ phần này */
  returns: { count: number; total: number; cash: number; transfer: number }
}

/** Người bán: chỉ số đơn + doanh thu CỦA MÌNH */
export interface EndOfDaySeller {
  scope: 'seller'
  date: string
  invoiceCount: number
  netRevenue: number
}

export type EndOfDay = EndOfDayOwner | EndOfDaySeller
