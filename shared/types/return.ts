/** Kiểu dữ liệu API trả hàng — BE/api.md §5.1 */

export type RefundMethod = 'cash' | 'transfer'

export interface ReturnCreated {
  id: number
  code: string
  totalRefund: number
  /** false = requestId đã có → phiếu cũ, không tạo mới */
  created: boolean
}

export interface ReturnListItem {
  id: number
  code: string
  createdAt: string
  businessDate: string
  invoiceId: number
  invoiceCode: string
  totalRefund: number
  refundMethod: RefundMethod
  itemCount: number
  reason: string | null
  createdByName: string | null
}

export interface ReturnLineDto {
  id: number
  invoiceLineId: number
  productId: number
  productName: string
  unitName: string
  quantity: number
  refundAmount: number
}

export interface ReturnDetail extends ReturnListItem {
  lines: ReturnLineDto[]
}

export interface ReturnPage { items: ReturnListItem[]; total: number; page: number; pageSize: number; sumRefund: number }
