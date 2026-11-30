import { describe, expect, it } from 'vitest'
import { vnd } from '#shared/core/money'
import { changeDue, invoiceTotals, lineTotal, quickCashOptions } from '#shared/core/pricing'

const L = (unitPrice: number, quantity: number, lineDiscount = 0) => ({ unitPrice: vnd(unitPrice), quantity, lineDiscount: vnd(lineDiscount) })

describe('lineTotal / invoiceTotals', () => {
  it('nhiều dòng: 2 lon × 10.000 + 1 thùng 220.000 = 240.000', () => {
    expect(invoiceTotals([L(10000, 2), L(220000, 1)], vnd(0))).toEqual({ subtotal: 240000, discount: 0, total: 240000 })
  })
  it('giảm giá dòng và giảm giá hoá đơn', () => {
    expect(lineTotal(L(10000, 3, 2000))).toBe(28000)
    expect(invoiceTotals([L(10000, 3, 2000), L(6000, 1)], vnd(4000))).toEqual({ subtotal: 34000, discount: 4000, total: 30000 })
  })
  it('giá thùng khác 24 × giá lon (không tự nhân)', () => {
    expect(lineTotal(L(220000, 1))).toBe(220000)
  })
  it('từ chối giảm giá vượt tiền hàng, giảm âm, số lượng lẻ', () => {
    expect(() => lineTotal(L(10000, 1, 10001))).toThrow()
    expect(() => invoiceTotals([L(10000, 1)], vnd(10001))).toThrow()
    expect(() => invoiceTotals([L(10000, 1)], vnd(-1))).toThrow()
    expect(() => lineTotal(L(10000, 1.5))).toThrow()
  })
  it('giỏ trống = 0', () => {
    expect(invoiceTotals([], vnd(0)).total).toBe(0)
  })
})

describe('changeDue()', () => {
  it('khách đưa 500k cho 240k → thối 260k', () => {
    expect(changeDue(vnd(500000), vnd(240000))).toBe(260000)
  })
  it('đưa thiếu → lỗi', () => {
    expect(() => changeDue(vnd(100000), vnd(240000))).toThrow()
  })
})

describe('quickCashOptions()', () => {
  it('32.000 → 40.000, 50.000, 100.000', () => {
    expect(quickCashOptions(32000)).toEqual([40000, 50000, 100000])
  })
  it('240.000 → 250.000 (50k), 300.000 (100k), 400.000 (200k)', () => {
    expect(quickCashOptions(240000)).toEqual([250000, 300000, 400000])
  })
  it('đúng mệnh giá thì không lặp lại chính nó', () => {
    expect(quickCashOptions(50000)).toEqual([60000, 100000, 200000])
    expect(quickCashOptions(500000)).toEqual([600000])            // chỉ 3 tờ 200k là lớn hơn
  })
  it('0 hoặc âm → không gợi ý', () => {
    expect(quickCashOptions(0)).toEqual([])
  })
})
