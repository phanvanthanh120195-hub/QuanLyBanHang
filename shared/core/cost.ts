import { divRound, type Vnd } from './money'

/**
 * Giá vốn bình quân gia quyền sau khi nhập hàng (BR07) — docs/BE/nghiep-vu.md §1.3
 *
 * @param stockQty    tồn hiện tại (đơn vị GỐC, có thể âm)
 * @param avgCost     giá vốn bình quân hiện tại / 1 đơn vị gốc
 * @param inQty       số đơn vị gốc nhập vào (> 0)
 * @param inTotalCost TỔNG tiền của lô nhập (quantity × unitCost) — không dùng giá 1 lon đã làm tròn
 *
 * Tồn ≤ 0 (hết hoặc âm do bán trước khi nhập): lấy giá của lô mới.
 * Chỉ làm tròn MỘT lần ở bước cuối → không cộng dồn sai số.
 */
export function newAverageCost(stockQty: number, avgCost: Vnd, inQty: number, inTotalCost: Vnd): Vnd {
  if (!Number.isInteger(inQty) || inQty <= 0) throw new Error('Số lượng nhập phải là số nguyên > 0')
  if (stockQty <= 0) return divRound(inTotalCost, inQty)
  return divRound(stockQty * avgCost + inTotalCost, stockQty + inQty)
}
