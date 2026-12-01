/** Kiểu dữ liệu API nhập hàng — BE/api.md §4 */

export interface SupplierDto {
  id: number
  code: string
  name: string
  phone: string | null
  email: string | null
  address: string | null
  province: string | null
  ward: string | null
  note: string | null
  isActive: boolean
  receiptCount: number
}

export type PurchaseStatus = 'completed' | 'cancelled'

export interface PurchaseListItem {
  id: number
  code: string
  supplierId: number | null
  supplierName: string | null
  receivedAt: string
  totalAmount: number
  paidAmount: number
  status: PurchaseStatus
  lineCount: number
  createdByName: string | null
}

export interface PurchaseLineDto {
  id: number
  productId: number
  productName: string
  baseUnit: string
  unitName: string
  factor: number
  quantity: number
  unitCost: number
  lineTotal: number
  expiryDate: string | null
}

export interface PurchaseDetail extends PurchaseListItem {
  note: string | null
  cancelReason: string | null
  cancelledAt: string | null
  cancelledByName: string | null
  createdAt: string
  lines: PurchaseLineDto[]
}

export interface StockChange {
  productId: number
  productName: string
  baseUnit: string
  qtyChange: number
  qtyBefore: number
  qtyAfter: number
  costBefore: number
  newCostPrice: number
}

/** POST /api/purchases → 201 */
export interface PurchaseCreated {
  id: number
  code: string
  totalAmount: number
  stockChanges: StockChange[]
}
