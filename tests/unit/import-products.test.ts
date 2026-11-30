import { describe, expect, it } from 'vitest'
import { mapHeaders, parseCsv, parseVndNumber, templateCsv, toImportRows } from '~/utils/import-products'

describe('mapHeaders()', () => {
  it('nhận file mẫu của app', () => {
    expect(mapHeaders(['Mã', 'Tên hàng', 'Danh mục', 'Đơn vị', 'Giá bán', 'Mã vạch', 'Tồn đầu kỳ', 'Giá vốn']))
      .toEqual({ code: 0, name: 1, categoryName: 2, baseUnit: 3, salePrice: 4, barcode: 5, openingStock: 6, costPrice: 7 })
  })
  it('nhận tên cột kiểu KiotViet', () => {
    const m = mapHeaders(['Loại hàng', 'Nhóm hàng(3 Cấp)', 'Mã hàng', 'Mã vạch', 'Tên hàng', 'Giá bán', 'Giá vốn', 'Tồn kho', 'ĐVT'])
    expect(m).toMatchObject({ code: 2, barcode: 3, name: 4, salePrice: 5, costPrice: 6, openingStock: 7, baseUnit: 8 })
    expect(m.categoryName).toBe(1)      // "Nhóm hàng(3 Cấp)" khớp trước "Loại hàng"
  })
})

describe('parseVndNumber()', () => {
  it('đọc nhiều kiểu viết số tiền', () => {
    expect(parseVndNumber('15.000')).toBe(15000)
    expect(parseVndNumber('1,250,000')).toBe(1250000)
    expect(parseVndNumber('15000đ')).toBe(15000)
    expect(parseVndNumber(22000)).toBe(22000)
    expect(parseVndNumber('')).toBeUndefined()
    expect(Number.isNaN(parseVndNumber('abc'))).toBe(true)
  })
})

describe('toImportRows()', () => {
  it('kiểm tra từng dòng, bỏ dòng trống, báo lỗi đúng số dòng trong file', () => {
    const { rows, missing } = toImportRows([
      ['Tên hàng', 'Giá bán', 'Đơn vị'],
      ['Coca', '10.000', 'lon'],
      ['', '', ''],
      ['Pepsi', 'abc', 'lon'],
      ['Sting', '12000.5', 'chai'],
    ])
    expect(missing).toEqual([])
    expect(rows.map(r => r.line)).toEqual([2, 4, 5])
    expect(rows[0]!.data).toMatchObject({ name: 'Coca', salePrice: 10000, baseUnit: 'lon' })
    expect(rows[1]!.error).toMatch(/Giá bán/)
    expect(rows[2]!.error).toMatch(/số nguyên/)
  })
  it('báo thiếu cột bắt buộc', () => {
    expect(toImportRows([['Mã', 'Đơn vị'], ['SP1', 'lon']]).missing).toEqual(['name', 'salePrice'])
  })
})

describe('parseCsv() + file mẫu', () => {
  it('file mẫu đọc lại được và hợp lệ', () => {
    const { rows } = toImportRows(parseCsv(templateCsv()))
    expect(rows).toHaveLength(3)
    expect(rows.every(r => r.data)).toBe(true)
    expect(rows[0]!.data).toMatchObject({ name: 'Coca-Cola lon 320ml', openingStock: 48, costPrice: 8000 })
  })
  it('ngoặc kép, dấu chấm phẩy', () => {
    expect(parseCsv('a;b\n"x;1";"say ""hi"""')).toEqual([['a', 'b'], ['x;1', 'say "hi"']])
  })
})
