/**
 * Đọc bảng hàng hoá từ Excel/CSV ngay trên trình duyệt (server không đọc file — tiết kiệm CPU Worker).
 * Nhận cả file mẫu của app lẫn file "Danh sách hàng hoá" xuất từ KiotViet. FE/quan-tri.md §2.3
 */
import { importRowSchema, type ImportRow } from '#shared/schemas/catalog'
import { normalize } from '#shared/core/text'

export type ImportField = keyof ImportRow

/** Tên cột (đã bỏ dấu, chữ thường) → trường. Thứ tự: khớp chính xác trước, rồi "bắt đầu bằng". */
const HEADER_ALIASES: [ImportField, string[]][] = [
  ['code', ['ma', 'ma hang', 'ma sp', 'ma san pham']],
  ['name', ['ten hang', 'ten', 'ten san pham', 'ten hang hoa']],
  ['categoryName', ['danh muc', 'nhom hang', 'loai hang', 'nhom']],
  ['baseUnit', ['don vi', 'dvt', 'don vi tinh']],
  ['salePrice', ['gia ban', 'gia']],
  ['barcode', ['ma vach', 'barcode']],
  ['openingStock', ['ton dau ky', 'ton kho', 'ton', 'so luong']],
  ['costPrice', ['gia von', 'gia nhap']],
]

export const TEMPLATE_HEADERS = ['Mã', 'Tên hàng', 'Danh mục', 'Đơn vị', 'Giá bán', 'Mã vạch', 'Tồn đầu kỳ', 'Giá vốn']

/** Ánh xạ chỉ số cột → trường. Cột không nhận ra thì bỏ qua. */
export function mapHeaders(headers: unknown[]): Partial<Record<ImportField, number>> {
  const map: Partial<Record<ImportField, number>> = {}
  const norm = headers.map(h => normalize(String(h ?? '')).replace(/\(.*\)/g, '').trim())
  const taken = new Set<number>()
  for (const [field, aliases] of HEADER_ALIASES) {
    // Ưu tiên theo THỨ TỰ tên gọi (vd "nhom hang" trước "loai hang" — ở KiotViet "Loại hàng" là hàng hoá/dịch vụ)
    let idx = -1
    for (const a of aliases) {
      idx = norm.findIndex((h, i) => !taken.has(i) && h === a)
      if (idx >= 0) break
    }
    if (idx < 0) idx = norm.findIndex((h, i) => !taken.has(i) && aliases.some(a => a.length > 2 && h.startsWith(a)))
    if (idx >= 0) { map[field] = idx; taken.add(idx) }
  }
  return map
}

/** "15.000" / "15,000" / "15000đ" / 15000 → 15000. Rỗng → undefined. Số lẻ giữ nguyên để Zod báo lỗi. */
export function parseVndNumber(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined
  if (typeof v === 'number') return v
  const s = String(v).trim().replace(/[đ₫\s]/gi, '')
  if (s === '') return undefined
  // Kiểu VN: dấu . hoặc , ngăn cách hàng nghìn
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ''))
  const n = Number(s.replace(',', '.'))
  return Number.isFinite(n) ? n : Number.NaN
}

const str = (v: unknown) => (v === null || v === undefined ? undefined : String(v).trim() || undefined)

export interface ParsedRow {
  line: number                    // số dòng trong file (tính cả dòng tiêu đề)
  data?: ImportRow
  error?: string
  raw: Partial<Record<ImportField, unknown>>
}

/** Chuyển bảng (dòng đầu là tiêu đề) thành các dòng đã kiểm tra bằng Zod. */
export function toImportRows(table: unknown[][]): { rows: ParsedRow[]; missing: ImportField[] } {
  const [header = [], ...body] = table
  const map = mapHeaders(header)
  const missing = (['name', 'salePrice'] as ImportField[]).filter(f => map[f] === undefined)
  if (missing.length) return { rows: [], missing }

  const rows: ParsedRow[] = []
  body.forEach((cells, i) => {
    if (!cells || cells.every(c => c === null || c === undefined || String(c).trim() === '')) return   // dòng trống
    const get = (f: ImportField) => (map[f] !== undefined ? cells[map[f]!] : undefined)
    const raw = {
      code: str(get('code')),
      name: str(get('name')),
      categoryName: str(get('categoryName')),
      baseUnit: str(get('baseUnit')),
      salePrice: parseVndNumber(get('salePrice')),
      barcode: str(get('barcode')),
      openingStock: parseVndNumber(get('openingStock')),
      costPrice: parseVndNumber(get('costPrice')),
    }
    const clean = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined))
    const r = importRowSchema.safeParse(clean)
    rows.push(r.success
      ? { line: i + 2, data: r.data, raw }
      : { line: i + 2, raw, error: r.error.issues.map(x => `${FIELD_LABEL[x.path[0] as ImportField] ?? ''}: ${x.message}`.replace(/^: /, '')).join('; ') })
  })
  return { rows, missing: [] }
}

export const FIELD_LABEL: Record<ImportField, string> = {
  code: 'Mã', name: 'Tên hàng', categoryName: 'Danh mục', baseUnit: 'Đơn vị',
  salePrice: 'Giá bán', barcode: 'Mã vạch', openingStock: 'Tồn đầu kỳ', costPrice: 'Giá vốn',
}

/** Đọc CSV đơn giản (hỗ trợ ngoặc kép, dấu phẩy hoặc chấm phẩy). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '')
  const firstLine = src.split(/\r?\n/, 1)[0] ?? ''
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows
}

/** File mẫu CSV (có BOM để Excel đọc đúng tiếng Việt). */
export function templateCsv(): string {
  const sample = [
    ['', 'Coca-Cola lon 320ml', 'Nước ngọt', 'lon', '10000', '8935049500100', '48', '8000'],
    ['', 'Nước suối Aquafina 500ml', 'Nước suối', 'chai', '6000', '', '24', '4000'],
    ['', 'Bia Tiger lon 330ml', 'Bia', 'lon', '19000', '', '0', ''],
  ]
  return '﻿' + [TEMPLATE_HEADERS, ...sample].map(r => r.map(c => (/[",;\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n')
}
