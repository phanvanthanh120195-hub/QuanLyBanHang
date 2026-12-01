/**
 * Xuất báo cáo ra file Excel (.xlsx) ngay trên trình duyệt — không gửi dữ liệu đi đâu khác.
 * Thư viện chỉ được tải khi bấm "Xuất Excel" (không làm nặng trang).
 */
import type { ReportExport } from '#shared/types/report'
import { vnDate } from '#shared/core/report-range'

const MONEY = '#,##0'
const bold = (value: string) => ({ value, fontWeight: 'bold' as const })
const money = (value: number) => ({ value, type: Number, format: MONEY })
const header = (...names: string[]) => names.map(n => ({ value: n, fontWeight: 'bold' as const, backgroundColor: '#E6F2F0' }))

export async function exportReportXlsx(d: ReportExport, shopName: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const s = d.summary
  const period = s.from === s.to ? vnDate(s.from) : `${vnDate(s.from)} – ${vnDate(s.to)}`
  const pct = (a: number, b: number) => (b ? `${a >= b ? '+' : ''}${Math.round(((a - b) / Math.abs(b)) * 100)}%` : '—')

  const overview = [
    [bold(`Báo cáo bán hàng — ${shopName}`)],
    ['Thời gian', period],
    ['Xuất lúc', formatDateTime(new Date())],
    [],
    header('Chỉ số', 'Giá trị'),
    ['Doanh thu thuần (đã trừ trả hàng)', money(s.netRevenue)],
    ['Lãi gộp', money(s.grossProfit)],
    ['Tỉ suất lãi', s.netRevenue ? `${Math.round((s.grossProfit / s.netRevenue) * 100)}%` : '—'],
    ['Số hoá đơn', s.invoiceCount],
    ['Trung bình / đơn', money(s.invoiceCount ? Math.round(s.netRevenue / s.invoiceCount) : 0)],
    ['Hoá đơn huỷ', s.cancelledCount],
    ['Tiền mặt thực thu', money(s.byMethod.cash - s.returns.cash)],
    ['Chuyển khoản thực thu', money(s.byMethod.transfer - s.returns.transfer)],
    [`Trả hàng (${s.returns.count} phiếu)`, money(s.returns.total)],
    [`Nhập hàng (${s.purchases.count} phiếu)`, money(s.purchases.total)],
    ['Nhập hàng — đã trả NCC', money(s.purchases.paid)],
    [],
    header(`So với kỳ trước (${vnDate(s.previous.from)} – ${vnDate(s.previous.to)})`, 'Kỳ trước', 'Tăng/giảm'),
    ['Doanh thu thuần', money(s.previous.netRevenue), pct(s.netRevenue, s.previous.netRevenue)],
    ['Lãi gộp', money(s.previous.grossProfit), pct(s.grossProfit, s.previous.grossProfit)],
    ['Số hoá đơn', s.previous.invoiceCount, pct(s.invoiceCount, s.previous.invoiceCount)],
  ]

  const byDay = [
    header('Ngày', 'Số đơn', 'Doanh thu thuần', 'Lãi gộp'),
    ...s.byDay.map(x => [vnDate(x.date), x.count, money(x.revenue), money(x.profit)]),
    [bold('Tổng'), s.invoiceCount, { ...money(s.netRevenue), fontWeight: 'bold' as const }, { ...money(s.grossProfit), fontWeight: 'bold' as const }],
  ]

  const products = [
    header('Mã hàng', 'Tên hàng', 'Danh mục', 'Đơn vị', 'Số lượng bán', 'Doanh thu', 'Lãi gộp'),
    ...d.products.map(p => [p.code, p.name, p.categoryName ?? '', p.baseUnit, p.qty, money(p.revenue), money(p.profit)]),
  ]

  const invoices = [
    header('Mã HĐ', 'Thời gian', 'Tổng tiền', 'Giảm giá', 'Tiền mặt', 'Chuyển khoản', 'Trạng thái', 'Người bán', 'Lý do huỷ'),
    ...d.invoices.map(i => [
      i.code, formatDateTime(i.time), money(i.total), money(i.discount), money(i.cash), money(i.transfer),
      i.status === 'cancelled' ? 'Đã huỷ' : 'Hoàn thành', i.by ?? '', i.cancelReason ?? '',
    ]),
  ]

  const sheets = [
    { data: overview, sheet: 'Tổng quan', columns: [{ width: 40 }, { width: 18 }, { width: 12 }] },
    { data: byDay, sheet: 'Theo ngày', columns: [{ width: 12 }, { width: 10 }, { width: 18 }, { width: 16 }], stickyRowsCount: 1 },
    { data: products, sheet: 'Theo mặt hàng', columns: [{ width: 14 }, { width: 36 }, { width: 20 }, { width: 8 }, { width: 12 }, { width: 16 }, { width: 14 }], stickyRowsCount: 1 },
    { data: invoices, sheet: 'Hoá đơn', columns: [{ width: 12 }, { width: 18 }, { width: 14 }, { width: 12 }, { width: 14 }, { width: 14 }, { width: 12 }, { width: 16 }, { width: 28 }], stickyRowsCount: 1 },
  ]
  if (d.returns.length) {
    sheets.push({
      data: [
        header('Mã phiếu', 'Thời gian', 'Hoá đơn gốc', 'Tiền hoàn', 'Hình thức', 'Lý do'),
        ...d.returns.map(r => [r.code, formatDateTime(r.time), r.invoiceCode, money(r.total), r.method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt', r.reason ?? '']),
      ],
      sheet: 'Trả hàng',
      columns: [{ width: 12 }, { width: 18 }, { width: 12 }, { width: 14 }, { width: 14 }, { width: 30 }],
      stickyRowsCount: 1,
    })
  }

  const file = s.from === s.to ? `bao-cao-${s.from}.xlsx` : `bao-cao-${s.from}_${s.to}.xlsx`
  // Kiểu dữ liệu ô của thư viện rất rộng — ép kiểu ở 1 chỗ này
  await writeXlsxFile(sheets as never).toFile(file)
}
