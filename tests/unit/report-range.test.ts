import { describe, expect, it } from 'vitest'
import { daysInMonth, monthEndNotice, presetRange } from '#shared/core/report-range'

describe('presetRange()', () => {
  it('hôm nay / 7 ngày / 30 ngày / tháng này (gồm cả hôm nay)', () => {
    expect(presetRange('today', '2026-12-05')).toEqual({ from: '2026-12-05', to: '2026-12-05' })
    expect(presetRange('7d', '2026-12-05')).toEqual({ from: '2026-11-29', to: '2026-12-05' })
    expect(presetRange('30d', '2026-12-05')).toEqual({ from: '2026-11-06', to: '2026-12-05' })
    expect(presetRange('month', '2026-12-05')).toEqual({ from: '2026-12-01', to: '2026-12-05' })
  })
  it('qua năm mới', () => {
    expect(presetRange('7d', '2027-01-03')).toEqual({ from: '2026-12-28', to: '2027-01-03' })
  })
})

describe('monthEndNotice()', () => {
  it('chỉ hiện 3 ngày cuối tháng', () => {
    expect(monthEndNotice('2026-12-28').show).toBe(false)
    expect(monthEndNotice('2026-12-29')).toEqual({ show: true, month: '2026-12', daysLeft: 2 })
    expect(monthEndNotice('2026-12-31')).toEqual({ show: true, month: '2026-12', daysLeft: 0 })
    expect(monthEndNotice('2027-01-01').show).toBe(false)
  })
  it('tháng 2 năm thường / nhuận', () => {
    expect(daysInMonth('2027-02-10')).toBe(28)
    expect(daysInMonth('2028-02-10')).toBe(29)
    expect(monthEndNotice('2027-02-26').show).toBe(true)
    expect(monthEndNotice('2028-02-26').show).toBe(false)
  })
})
