/** Kiểu dữ liệu API bán hàng — BE/api.md §5 */

export interface SaleWarning { type: 'NEGATIVE_STOCK'; productId: number; productName: string; stockQty: number }

/** POST /api/sales → 201 (mới) / 200 (requestId đã có) */
export interface SaleCreated {
  id: number
  code: string
  businessDate: string
  subtotal: number
  discount: number
  total: number
  changeGiven: number
  createdAt: string
  warnings: SaleWarning[]
  /** false = requestId đã có → đây là hoá đơn cũ, không tạo mới */
  created: boolean
}

export type SaleStatus = 'completed' | 'cancelled'

export interface SaleListItem {
  id: number
  code: string
  createdAt: string
  businessDate: string
  total: number
  cashAmount: number
  transferAmount: number
  debtAmount: number
  status: SaleStatus
  itemCount: number
  createdBy: string
  createdByName: string | null
}

export interface SaleLineDto {
  id: number
  productId: number
  productName: string
  unitName: string
  factor: number
  quantity: number
  unitPrice: number
  lineDiscount: number
  lineTotal: number
  /** Đã trả lại bao nhiêu (đơn vị của dòng) qua các phiếu trả hàng */
  returnedQty: number
}

/** Phiếu trả hàng gắn với hoá đơn */
export interface SaleReturnRef { id: number; code: string; createdAt: string; totalRefund: number }

export interface SaleDetail extends SaleListItem {
  subtotal: number
  discount: number
  cashReceived: number | null
  changeGiven: number
  cancelReason: string | null
  cancelledAt: string | null
  cancelledByName: string | null
  lines: SaleLineDto[]
  returns: SaleReturnRef[]
  /** Tổng tiền đã hoàn qua phiếu trả hàng */
  returnedTotal: number
  /** Chỉ Chủ: lãi gộp của hoá đơn (BR13) */
  grossProfit?: number
}

export interface SalesSummary { count: number; total: number; cash: number; transfer: number }
export interface SalePage { items: SaleListItem[]; total: number; page: number; pageSize: number; summary: SalesSummary }
