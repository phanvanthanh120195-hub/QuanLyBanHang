/** Múi giờ kinh doanh của tiệm (BR11). */
export const SHOP_TIME_ZONE = 'Asia/Ho_Chi_Minh'

const dateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: SHOP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/**
 * Ngày kinh doanh theo giờ Việt Nam, dạng "YYYY-MM-DD".
 * Ví dụ 2026-11-29T17:00:00Z (= 00:00 ngày 30/11 giờ VN) → "2026-11-30".
 */
export function businessDate(d: Date = new Date()): string {
  return dateFmt.format(d)
}
