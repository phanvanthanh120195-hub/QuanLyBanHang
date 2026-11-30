import { describe, expect, it } from 'vitest'
import { newAverageCost } from '#shared/core/cost'
import { vnd } from '#shared/core/money'

describe('newAverageCost() — giá vốn bình quân (BR07)', () => {
  it('nhập lần đầu (tồn 0): 2 thùng × 220.000 = 440.000 / 48 lon → 9.167', () => {
    expect(newAverageCost(0, vnd(0), 48, vnd(440000))).toBe(9167)
  })
  it('nhập thêm giá khác: tồn 37 lon giá 8.000 + 48 lon 440.000 → 8.659 (ví dụ trong tài liệu)', () => {
    expect(newAverageCost(37, vnd(8000), 48, vnd(440000))).toBe(8659)
  })
  it('tồn âm (bán trước khi nhập) → lấy giá lô mới', () => {
    expect(newAverageCost(-5, vnd(9000), 24, vnd(240000))).toBe(10000)
  })
  it('làm tròn 1 lần ở cuối, không dùng giá 1 lon đã làm tròn', () => {
    // 3 thùng × 100.000 / 72 = 4.166,67 → 4.167 (nếu làm tròn từng thùng trước sẽ lệch)
    expect(newAverageCost(0, vnd(0), 72, vnd(300000))).toBe(4167)
  })
  it('giá nhập 0đ (hàng tặng) kéo giá vốn xuống', () => {
    expect(newAverageCost(10, vnd(10000), 10, vnd(0))).toBe(5000)
  })
  it('từ chối số lượng ≤ 0 hoặc số lẻ', () => {
    expect(() => newAverageCost(1, vnd(1), 0, vnd(0))).toThrow()
    expect(() => newAverageCost(1, vnd(1), 1.5, vnd(0))).toThrow()
  })
})
