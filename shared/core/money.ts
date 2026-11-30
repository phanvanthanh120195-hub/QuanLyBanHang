/**
 * Tiền VNĐ — module DUY NHẤT được tính toán tiền (BR01).
 *
 * JavaScript chỉ có kiểu `number` (số thực 64-bit) nhưng biểu diễn chính xác số nguyên
 * tới 9.007.199.254.740.991 — dư cho VNĐ, với điều kiện mọi giá trị luôn là số nguyên.
 * Kiểu `Vnd` (branded type) giúp TypeScript báo lỗi khi lỡ cộng số lượng với số tiền.
 */
export type Vnd = number & { readonly __brand: 'VND' }

export class MoneyError extends Error {
  override name = 'MoneyError'
}

/** Ép một số thành `Vnd`. Ném lỗi nếu không phải số nguyên an toàn. */
export function vnd(n: number): Vnd {
  if (!Number.isSafeInteger(n)) throw new MoneyError(`Số tiền không hợp lệ: ${n}`)
  return n as Vnd
}

export const ZERO = 0 as Vnd

/** Cộng nhiều khoản tiền. */
export function sum(...xs: Vnd[]): Vnd {
  return vnd(xs.reduce<number>((s, x) => s + x, 0))
}

/** Trừ: a − b. */
export function minus(a: Vnd, b: Vnd): Vnd {
  return vnd(a - b)
}

/** Đơn giá × số lượng (số lượng phải là số nguyên). */
export function times(price: Vnd, qty: number): Vnd {
  if (!Number.isInteger(qty)) throw new MoneyError(`Số lượng phải là số nguyên: ${qty}`)
  return vnd(price * qty)
}

/**
 * Chia rồi làm tròn về đồng — dùng khi tính giá vốn bình quân (BR07).
 * Làm tròn kiểu "half away from zero" để kết quả không phụ thuộc dấu.
 */
export function divRound(a: number, b: number): Vnd {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) {
    throw new MoneyError(`Phép chia chỉ nhận số nguyên: ${a} / ${b}`)
  }
  if (b === 0) throw new MoneyError('Chia cho 0')
  const q = a / b
  return vnd(Math.sign(q) * Math.round(Math.abs(q)))
}

/** Kiểm tra một giá trị lấy từ ngoài vào (DB, JSON) có phải số tiền hợp lệ không. */
export function isVnd(n: unknown): n is Vnd {
  return typeof n === 'number' && Number.isSafeInteger(n)
}
