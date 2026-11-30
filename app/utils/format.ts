import { SHOP_TIME_ZONE } from '#shared/core/business-date'

// Tạo 1 lần rồi dùng lại (khởi tạo Intl.NumberFormat khá tốn)
const vndFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const shortFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const dateTimeFmt = new Intl.DateTimeFormat('vi-VN', {
  timeZone: SHOP_TIME_ZONE,
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hour12: false,
})
const timeFmt = new Intl.DateTimeFormat('vi-VN', {
  timeZone: SHOP_TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false,
})

/** 15000 → "15.000" */
export function formatVnd(n: number): string {
  return vndFmt.format(n)
}

/** Dạng rút gọn cho biểu đồ / thẻ KPI: 1250000 → "1,25tr", 15000 → "15k" */
export function formatVndShort(n: number): string {
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `${shortFmt.format(n / 1_000_000_000)}tỷ`
  if (abs >= 1_000_000) return `${shortFmt.format(n / 1_000_000)}tr`
  if (abs >= 1_000) return `${shortFmt.format(n / 1_000)}k`
  return vndFmt.format(n)
}

/** ISO UTC → "29/11/2026 14:05" theo giờ Việt Nam */
export function formatDateTime(iso: string | Date): string {
  const parts = Object.fromEntries(
    dateTimeFmt.formatToParts(typeof iso === 'string' ? new Date(iso) : iso).map(p => [p.type, p.value]),
  )
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`
}

/** ISO UTC → "14:05" theo giờ Việt Nam */
export function formatTime(iso: string | Date): string {
  return timeFmt.format(typeof iso === 'string' ? new Date(iso) : iso)
}
