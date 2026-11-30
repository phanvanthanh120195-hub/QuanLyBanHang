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
