import { describe, expect, it } from 'vitest'
import { MoneyError, divRound, isVnd, minus, sum, times, vnd, type Vnd } from '#shared/core/money'

describe('vnd()', () => {
  it('nhận số nguyên', () => {
    expect(vnd(15000)).toBe(15000)
    expect(vnd(0)).toBe(0)
    expect(vnd(-5000)).toBe(-5000)
  })
  it('từ chối số lẻ, NaN, Infinity', () => {
    expect(() => vnd(1.5)).toThrow(MoneyError)
    expect(() => vnd(Number.NaN)).toThrow(MoneyError)
    expect(() => vnd(Number.POSITIVE_INFINITY)).toThrow(MoneyError)
  })
  it('từ chối số vượt MAX_SAFE_INTEGER', () => {
    expect(() => vnd(2 ** 53)).toThrow(MoneyError)
    expect(vnd(Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER)
  })
})

describe('sum / minus / times', () => {
  it('cộng nhiều khoản, không có khoản nào = 0', () => {
    expect(sum(vnd(10000), vnd(20000), vnd(220000))).toBe(250000)
    expect(sum()).toBe(0)
  })
  it('0.1 + 0.2 kiểu số thực không bao giờ xảy ra vì luôn là số nguyên', () => {
    expect(sum(vnd(100), vnd(200))).toBe(300)
  })
  it('trừ', () => {
    expect(minus(vnd(500000), vnd(240000))).toBe(260000)
  })
  it('đơn giá × số lượng nguyên', () => {
    expect(times(vnd(10000), 3)).toBe(30000)
  })
  it('từ chối số lượng số lẻ', () => {
    expect(() => times(vnd(10000), 2.5)).toThrow(MoneyError)
  })
  it('báo lỗi khi kết quả vượt giới hạn an toàn', () => {
    expect(() => times(vnd(Number.MAX_SAFE_INTEGER), 2)).toThrow(MoneyError)
  })
})

describe('divRound()', () => {
  it('giá 1 lon từ thùng 24 lon giá 220.000 → 9.167', () => {
    expect(divRound(220000, 24)).toBe(9167)
  })
  it('làm tròn .5 ra xa số 0', () => {
    expect(divRound(5, 2)).toBe(3)
    expect(divRound(-5, 2)).toBe(-3)
  })
  it('giá vốn bình quân trong tài liệu: (37×8000 + 440000) / 85 = 8.659', () => {
    expect(divRound(37 * 8000 + 440000, 85)).toBe(8659)
  })
  it('từ chối chia cho 0 và số lẻ', () => {
    expect(() => divRound(100, 0)).toThrow(MoneyError)
    expect(() => divRound(10.5, 2)).toThrow(MoneyError)
  })
})

describe('isVnd()', () => {
  it('kiểm tra giá trị từ bên ngoài', () => {
    expect(isVnd(15000)).toBe(true)
    expect(isVnd('15000')).toBe(false)
    expect(isVnd(1.5)).toBe(false)
    expect(isVnd(null)).toBe(false)
  })
})

// Kiểm tra kiểu lúc biên dịch: không gán được number thường cho Vnd
// @ts-expect-error — số lượng (number) không được dùng như tiền (Vnd)
const _wrong: Vnd = 5
void _wrong
