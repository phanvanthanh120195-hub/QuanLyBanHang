import { describe, expect, it } from 'vitest'
import { formatDateTime, formatTime, formatVnd, formatVndShort } from '~/utils/format'
import { matchesSearch, normalize } from '~/utils/text'

describe('formatVnd()', () => {
  it('dấu chấm ngăn cách hàng nghìn', () => {
    expect(formatVnd(0)).toBe('0')
    expect(formatVnd(15000)).toBe('15.000')
    expect(formatVnd(1234567)).toBe('1.234.567')
  })
})

describe('formatVndShort()', () => {
  it('rút gọn cho biểu đồ', () => {
    expect(formatVndShort(15000)).toBe('15k')
    expect(formatVndShort(1250000)).toBe('1,25tr')
    expect(formatVndShort(900)).toBe('900')
  })
})

describe('formatDateTime() / formatTime() theo giờ VN', () => {
  it('UTC 17:05 = 00:05 ngày hôm sau giờ VN', () => {
    expect(formatDateTime('2026-11-29T17:05:00Z')).toBe('30/11/2026 00:05')
    expect(formatTime('2026-11-29T07:05:00Z')).toBe('14:05')
  })
})

describe('normalize() / matchesSearch()', () => {
  it('bỏ dấu tiếng Việt, chữ thường, gộp khoảng trắng', () => {
    expect(normalize('  Nước  Đá Tinh Khiết ')).toBe('nuoc da tinh khiet')
    expect(normalize('ĐƯỜNG ĐỎ')).toBe('duong do')
  })
  it('tìm không phân biệt dấu', () => {
    expect(matchesSearch('Nước ngọt Coca-Cola', 'nuoc ngot')).toBe(true)
    expect(matchesSearch('Bò húc', 'BO HUC')).toBe(true)
    expect(matchesSearch('Sting', 'pepsi')).toBe(false)
    expect(matchesSearch('Sting', '')).toBe(true)
  })
})
