import { describe, expect, it } from 'vitest'
import { businessDate } from '#shared/core/business-date'

describe('businessDate() — ngày kinh doanh theo giờ VN (UTC+7)', () => {
  it('23:59:59 giờ VN vẫn là ngày cũ', () => {
    expect(businessDate(new Date('2026-11-29T16:59:59Z'))).toBe('2026-11-29')
  })
  it('00:00 giờ VN sang ngày mới', () => {
    expect(businessDate(new Date('2026-11-29T17:00:00Z'))).toBe('2026-11-30')
  })
  it('sáng sớm giờ VN (UTC còn ngày hôm trước) đã là ngày mới', () => {
    expect(businessDate(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01')
  })
  it('định dạng YYYY-MM-DD', () => {
    expect(businessDate(new Date('2026-03-05T05:00:00Z'))).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
