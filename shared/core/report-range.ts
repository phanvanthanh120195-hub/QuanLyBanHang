/** Khoảng ngày báo cáo theo ngày kinh doanh giờ VN (chuỗi YYYY-MM-DD). Dùng chung FE/BE, có unit test. */

export type RangePreset = 'today' | '7d' | '30d' | 'month'

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
  { value: 'month', label: 'Tháng này' },
]

export const addDays = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86400000).toISOString().slice(0, 10)
export const daysInMonth = (d: string) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).getUTCDate()

/** Khoảng của 1 lựa chọn, tính tới `today` (gồm cả hôm nay) */
export function presetRange(p: RangePreset, today: string): { from: string; to: string } {
  if (p === '7d') return { from: addDays(today, -6), to: today }
  if (p === '30d') return { from: addDays(today, -29), to: today }
  if (p === 'month') return { from: `${today.slice(0, 7)}-01`, to: today }
  return { from: today, to: today }
}

/** Thông báo thống kê tháng: hiện trong 3 ngày cuối tháng */
export const MONTH_END_NOTICE_DAYS = 3
export function monthEndNotice(today: string): { show: boolean; month: string; daysLeft: number } {
  const daysLeft = daysInMonth(today) - Number(today.slice(8, 10))
  return { show: daysLeft < MONTH_END_NOTICE_DAYS, month: today.slice(0, 7), daysLeft }
}

/** "01/12/2026" */
export const vnDate = (d: string) => d.split('-').reverse().join('/')
