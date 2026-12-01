/** Mã trạng thái / loại lưu trong DB — khớp docs/BE/co-so-du-lieu.md §1.1 */

/** invoices.status, purchase_receipts.status */
export const DOC_STATUS = { COMPLETED: 1, CANCELLED: 2 } as const

/** stock_movements.type */
export const STOCK_MOVEMENT = {
  PURCHASE: 1,          // nhập hàng
  SALE: 2,              // bán
  SALE_CANCEL: 3,       // huỷ hoá đơn (hoàn kho)
  PURCHASE_CANCEL: 4,   // huỷ phiếu nhập
  STOCKTAKE: 5,         // kiểm kho / tồn đầu kỳ
  DAMAGE: 6,            // xuất huỷ
  SALE_RETURN: 7,       // khách trả hàng (cộng kho)
} as const

/** cash_transactions.type — amount có dấu: + vào quỹ, − ra quỹ */
export const CASH_TX = {
  SALE: 1,
  SALE_REFUND: 2,
  DEBT_COLLECT: 3,
  PAY_SUPPLIER: 4,
  OTHER_INCOME: 5,
  OTHER_EXPENSE: 6,
  OWNER_WITHDRAW: 7,
  OWNER_DEPOSIT: 8,
  SUPPLIER_REFUND: 9,   // NCC hoàn tiền khi huỷ phiếu nhập
} as const

/** cash_transactions.method */
export const CASH_METHOD = { CASH: 1, TRANSFER: 2 } as const
