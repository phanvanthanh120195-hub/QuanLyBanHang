import { minus, sum, times, vnd, type Vnd } from './money'

/**
 * Tính tiền giỏ hàng — DÙNG CHUNG FE (hiển thị) và BE (quyết định). docs/BE/nghiep-vu.md §1.2
 * Cùng 1 hàm nên 2 bên không bao giờ lệch; lệch thì chỉ có thể do giá đã đổi (PRICE_CHANGED).
 */
export interface PricedLine { unitPrice: Vnd; quantity: number; lineDiscount: Vnd }

export function lineTotal(l: PricedLine): Vnd {
  const gross = times(l.unitPrice, l.quantity)
  if (l.lineDiscount < 0) throw new Error('Giảm giá không được âm')
  if (l.lineDiscount > gross) throw new Error('Giảm giá dòng lớn hơn tiền hàng')
  return minus(gross, l.lineDiscount)
}

export function invoiceTotals(lines: PricedLine[], discount: Vnd) {
  const subtotal = sum(...lines.map(lineTotal))
  if (discount < 0) throw new Error('Giảm giá không được âm')
  if (discount > subtotal) throw new Error('Giảm giá lớn hơn tổng tiền')
  return { subtotal, discount, total: minus(subtotal, discount) }
}

/** Tiền thối (khách đưa ≥ phần tiền mặt). */
export function changeDue(cashReceived: Vnd, cashAmount: Vnd): Vnd {
  if (cashReceived < cashAmount) throw new Error('Tiền khách đưa ít hơn số phải trả')
  return minus(cashReceived, cashAmount)
}

const BILLS = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000]

/** Tờ lẻ để cộng dồn tiền khách đưa ở màn hình bán hàng */
export const CASH_BILLS = [1_000, 2_000, 5_000, 10_000, 20_000, 50_000, 100_000] as const

/**
 * Gợi ý nút tiền nhanh (FE/ban-hang-pos.md §4.1): làm tròn lên theo các mệnh giá tiền giấy,
 * lấy tối đa `max` mức khác nhau và lớn hơn tổng. Nút "Đủ tiền" do giao diện tự thêm.
 */
export function quickCashOptions(total: number, max = 3): Vnd[] {
  if (total <= 0) return []
  const set = new Set<number>()
  for (const b of BILLS) {
    const v = Math.ceil(total / b) * b
    if (v > total) set.add(v)
  }
  return [...set].sort((a, b) => a - b).slice(0, max).map(vnd)
}

/**
 * Tiền hoàn khi khách trả `qty` (đơn vị của dòng) — DÙNG CHUNG FE (hiển thị) và BE (quyết định).
 * Giá trị thực của dòng = thành tiền dòng − phần giảm giá hoá đơn chia theo tỉ lệ tiền hàng.
 * Tính theo LUỸ KẾ: hoàn(trước + qty) − hoàn(trước) → trả nhiều lần cũng không bao giờ vượt giá trị dòng.
 * Dùng BigInt để tích trung gian (tiền × tiền) không vượt 2^53.
 */
export function returnRefund(a: {
  lineTotal: number; subtotal: number; invoiceDiscount: number; soldQty: number; returnedBefore: number; qty: number
}): Vnd {
  const { lineTotal: t, subtotal: s, invoiceDiscount: d, soldQty: q, returnedBefore: before, qty } = a
  if (qty <= 0 || !Number.isInteger(qty)) throw new Error('Số lượng trả phải là số nguyên dương')
  if (before + qty > q) throw new Error('Số lượng trả vượt số đã mua')
  if (s <= 0 || t <= 0) return vnd(0)
  // giá trị dòng × k/q = t·(s − d)·k / (s·q), làm tròn nửa lên
  const num = BigInt(t) * BigInt(s - d)
  const den = BigInt(s) * BigInt(q)
  const at = (k: number) => (num * BigInt(k) * 2n + den) / (den * 2n)
  return vnd(Number(at(before + qty) - at(before)))
}
