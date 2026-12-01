/** Báo cáo — BE/api.md §9 */

export interface DayStat { date: string; revenue: number; profit: number; count: number }

/** Báo cáo của Chủ cho 1 khoảng ngày (from…to, ngày kinh doanh giờ VN). "Cuối ngày" = from = to. */
export interface EndOfDayOwner {
  scope: 'owner'
  /** = to (giữ cho màn hình cũ) */
  date: string
  from: string
  to: string
  days: number
  invoiceCount: number
  cancelledCount: number
  /** Doanh thu thuần = tiền bán − tiền hoàn trả hàng */
  netRevenue: number
  /** Lãi gộp (BR13), đã trừ phần lãi của hàng khách trả */
  grossProfit: number
  byMethod: { cash: number; transfer: number; debt: number }
  /** Doanh thu theo giờ VN (cộng dồn cả khoảng), đủ 24 mốc */
  byHour: { hour: number; revenue: number; count: number }[]
  /** Từng ngày trong khoảng (ngày không bán = 0) */
  byDay: DayStat[]
  topProducts: { productId: number; name: string; baseUnit: string; qty: number; revenue: number }[]
  cancelled: { id: number; code: string; time: string; by: string | null; reason: string | null; total: number }[]
  lowStock: { productId: number; name: string; baseUnit: string; stockQty: number; minStock: number }[]
  purchases: { count: number; total: number; paid: number }
  /** Khách trả hàng trong khoảng (theo ngày lập phiếu trả). netRevenue & grossProfit ĐÃ trừ phần này */
  returns: { count: number; total: number; cash: number; transfer: number }
  /** Kỳ trước liền kề, cùng số ngày — để so sánh tăng/giảm */
  previous: { from: string; to: string; netRevenue: number; grossProfit: number; invoiceCount: number }
}

/** Người bán: chỉ số đơn + doanh thu CỦA MÌNH trong ngày */
export interface EndOfDaySeller {
  scope: 'seller'
  date: string
  invoiceCount: number
  netRevenue: number
}

export type EndOfDay = EndOfDayOwner | EndOfDaySeller

/** GET /api/reports/export — dữ liệu chi tiết để xuất Excel */
export interface ReportExport {
  summary: EndOfDayOwner
  products: { code: string; name: string; categoryName: string | null; baseUnit: string; qty: number; revenue: number; profit: number }[]
  invoices: { code: string; time: string; total: number; cash: number; transfer: number; discount: number; status: 'completed' | 'cancelled'; by: string | null; cancelReason: string | null }[]
  returns: { code: string; time: string; invoiceCode: string; total: number; method: 'cash' | 'transfer'; reason: string | null }[]
}
