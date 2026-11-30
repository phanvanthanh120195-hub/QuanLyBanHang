/**
 * Máy quét mã vạch USB/Bluetooth hoạt động như bàn phím: gõ rất nhanh rồi Enter (FE/ban-hang-pos.md §5).
 * Gom các phím cách nhau < 50ms, kết thúc bằng Enter, ≥ 6 ký tự → 1 mã vạch.
 * Không bắt phím khi đang gõ trong ô nhập (trừ ô có data-scan-ok — ô tìm kiếm tự xử lý mã vạch).
 */
export function useBarcodeScanner(onScan: (code: string) => void) {
  let buf = ''
  let last = 0

  function handler(e: KeyboardEvent) {
    const el = e.target as HTMLElement | null
    const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
    if (typing) return
    const now = performance.now()
    if (now - last > 50) buf = ''
    last = now
    if (e.key === 'Enter') {
      if (buf.length >= 6) { e.preventDefault(); e.stopPropagation(); onScan(buf) }
      buf = ''
      return
    }
    if (e.key.length === 1) buf += e.key
  }

  onMounted(() => window.addEventListener('keydown', handler, true))
  onBeforeUnmount(() => window.removeEventListener('keydown', handler, true))

  /** Đang có chuỗi quét dở (để phím Enter không bị hiểu là "thanh toán") */
  return { isScanning: () => buf.length > 0 && performance.now() - last < 60 }
}
