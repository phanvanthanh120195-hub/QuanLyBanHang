/**
 * Service hàng hoá trên PostgreSQL thật, kết nối bằng role taphoa_app (docs/BE/kiem-thu.md §2.1).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  createCategory, createProduct, getProduct, importProducts, listCategories, listProducts,
  posCatalog, updateCategory, updateProduct, type Actor,
} from '../../server/services/catalog'
import { productListQuery } from '../../shared/schemas/catalog'
import { startTestDb, type TestDb } from './helpers'

let t: TestDb
let actor: Actor
const q = (x: Record<string, unknown> = {}) => productListQuery.parse(x)

/** Lỗi do appError() ném ra → lấy code */
async function errCode(p: Promise<unknown>) {
  try { await p } catch (e) { return (e as { data?: { code?: string; message?: string } }).data }
  throw new Error('Không ném lỗi')
}

beforeAll(async () => {
  t = await startTestDb()
  actor = { userId: t.ownerId, isOwner: true, ip: '127.0.0.1' }
})
afterAll(async () => { await t?.close() })

describe('danh mục', () => {
  it('có 7 danh mục mặc định, thêm mới tự xếp cuối, không trùng tên', async () => {
    expect((await listCategories(t.app)).length).toBe(7)
    const cat = await createCategory(t.app, { name: 'Bánh kẹo' }, actor)
    expect(cat.sortOrder).toBe(100)            // sau "Khác" (99)
    expect(await errCode(createCategory(t.app, { name: 'Bánh kẹo' }, actor))).toMatchObject({ code: 'BUSINESS_RULE', message: 'Danh mục này đã có' })
    const upd = await updateCategory(t.app, cat.id, { isActive: false }, actor)
    expect(upd.isActive).toBe(false)
  })
})

describe('sản phẩm', () => {
  let cokeId: number

  it('thêm sản phẩm kèm thùng 24 + tồn đầu kỳ → mã tự sinh, sổ kho, lịch sử giá, nhật ký', async () => {
    const p = await createProduct(t.app, {
      name: 'Coca-Cola lon 320ml', categoryId: 1, baseUnit: 'lon', barcode: '8935049500100', salePrice: 10000,
      minStock: 24, isQuickPick: true, openingStock: 37, costPrice: 8000,
      units: [{ unitName: 'thùng', factor: 24, barcode: '18935049500107', salePrice: 220000 }],
    }, actor)
    cokeId = p.id
    expect(p).toMatchObject({ code: 'SP00001', stockQty: 37, costPrice: 8000, version: 1, categoryName: 'Nước ngọt' })
    expect(p.units).toEqual([{ id: expect.any(Number), unitName: 'thùng', factor: 24, barcode: '18935049500107', salePrice: 220000 }])

    const [mv] = await t.admin`select type, qty_change, qty_after, note from stock_movements where product_id = ${p.id}`
    expect(mv).toMatchObject({ type: 5, qty_change: 37, qty_after: 37, note: 'Tồn đầu kỳ' })
    const ph = await t.admin`select sale_price::int, product_unit_id from price_history where product_id = ${p.id} order by id`
    expect(ph.map(r => r.sale_price)).toEqual([10000, 220000])
    const [audit] = await t.admin`select action from audit_logs where entity = 'products' and entity_id = ${String(p.id)}`
    expect(audit!.action).toBe('ProductCreate')
  })

  it('mã vạch không được trùng giữa sản phẩm và đơn vị quy đổi', async () => {
    // trùng mã vạch thùng của Coca
    expect(await errCode(createProduct(t.app, { name: 'Pepsi', baseUnit: 'lon', salePrice: 10000, barcode: '18935049500107' }, actor)))
      .toMatchObject({ code: 'BUSINESS_RULE', message: 'Mã vạch 18935049500107 đã dùng cho "Coca-Cola lon 320ml"' })
    // trùng ngay trong cùng form
    expect(await errCode(createProduct(t.app, {
      name: 'Pepsi', baseUnit: 'lon', salePrice: 10000, barcode: '1111', units: [{ unitName: 'thùng', factor: 24, barcode: '1111' }],
    }, actor))).toMatchObject({ message: 'Mã vạch 1111 bị nhập trùng' })
  })

  it('tìm kiếm không dấu, theo mã vạch thùng; người bán không thấy giá vốn', async () => {
    await createProduct(t.app, { name: 'Nước suối Aquafina 500ml', categoryId: 3, baseUnit: 'chai', salePrice: 6000 }, actor)
    expect((await listProducts(t.app, q({ search: 'nuoc suoi' }), true)).items.map(x => x.name)).toEqual(['Nước suối Aquafina 500ml'])
    expect((await listProducts(t.app, q({ search: 'COCA' }), true)).total).toBe(1)
    expect((await listProducts(t.app, q({ search: '18935049500107' }), true)).items[0]!.name).toBe('Coca-Cola lon 320ml')
    // ký tự đặc biệt của LIKE không làm lộ toàn bộ danh sách
    expect((await listProducts(t.app, q({ search: '%' }), true)).total).toBe(0)

    const asSeller = await listProducts(t.app, q(), false)
    expect(asSeller.items.every(x => !('costPrice' in x))).toBe(true)
    expect('costPrice' in (await getProduct(t.app, cokeId, false))).toBe(false)
    expect((await getProduct(t.app, cokeId, true)).costPrice).toBe(8000)
  })

  it('lọc sắp hết hàng (tồn ≤ tồn tối thiểu)', async () => {
    const low = await listProducts(t.app, q({ lowStock: 'true' }), true)
    expect(low.items.map(x => x.name)).toEqual(['Nước suối Aquafina 500ml'])   // 0 ≤ 0; Coca 37 > 24
  })

  it('sửa: khoá lạc quan, đổi giá ghi lịch sử, version tăng', async () => {
    const p1 = await updateProduct(t.app, cokeId, { salePrice: 11000, version: 1 }, actor)
    expect(p1).toMatchObject({ salePrice: 11000, version: 2 })
    // gửi version cũ → bị từ chối, không ghi đè thay đổi của người khác
    expect(await errCode(updateProduct(t.app, cokeId, { salePrice: 9000, version: 1 }, actor))).toMatchObject({ code: 'VERSION_CONFLICT' })
    const ph = await t.admin`select count(*)::int n from price_history where product_id = ${cokeId} and product_unit_id is null`
    expect(ph[0]!.n).toBe(2)
  })

  it('đơn vị quy đổi: bỏ đơn vị → ẩn (không xoá), thêm lại cùng tên → bật lại', async () => {
    const before = await getProduct(t.app, cokeId, true)
    const thung = before.units[0]!
    // thêm lốc 6, bỏ thùng
    const p2 = await updateProduct(t.app, cokeId, { version: before.version, units: [{ unitName: 'lốc', factor: 6, salePrice: 58000 }] }, actor)
    expect(p2.units.map(x => x.unitName)).toEqual(['lốc'])
    const [hidden] = await t.admin`select is_active, barcode from product_units where id = ${thung.id}`
    expect(hidden).toMatchObject({ is_active: false, barcode: null })   // vẫn còn trong DB, mã vạch được giải phóng
    // thêm lại "thùng" → bật lại đúng dòng cũ
    const p3 = await updateProduct(t.app, cokeId, {
      version: p2.version, units: [{ id: p2.units[0]!.id, unitName: 'lốc', factor: 6, salePrice: 58000 }, { unitName: 'thùng', factor: 24, salePrice: 225000 }],
    }, actor)
    expect(p3.units.map(x => [x.unitName, x.id === thung.id || x.unitName === 'lốc'])).toEqual([['lốc', true], ['thùng', true]])
    // đơn vị trùng tên đơn vị gốc
    expect(await errCode(updateProduct(t.app, cokeId, { version: p3.version, units: [{ unitName: 'LON', factor: 2 }] }, actor)))
      .toMatchObject({ message: 'Đơn vị quy đổi trùng với đơn vị gốc' })
  })

  it('catalog cho POS: chỉ hàng đang bán, chỉ đơn vị có giá bán', async () => {
    await createProduct(t.app, {
      name: 'Bia Tiger lon', baseUnit: 'lon', salePrice: 19000, units: [{ unitName: 'két', factor: 20, salePrice: null }],
    }, actor)
    const cat = await posCatalog(t.app)
    const tiger = cat.products.find(x => x.name === 'Bia Tiger lon')!
    expect(tiger.units).toEqual([])                  // két chỉ dùng khi nhập
    expect(cat.products.find(x => x.name.startsWith('Coca'))!.units.map(x => x.unitName)).toEqual(['lốc', 'thùng'])
    expect(cat.categories.some(x => x.name === 'Bánh kẹo')).toBe(false)   // danh mục đã ẩn
    expect(new Date(cat.catalogVersion).getTime()).toBeGreaterThan(0)
  })
})

describe('nhập từ Excel', () => {
  it('tạo mới + cập nhật theo mã; dòng lỗi không làm hỏng dòng khác; tự tạo danh mục', async () => {
    const res = await importProducts(t.app, [
      { code: 'SP00001', name: 'Coca-Cola lon 320ml', baseUnit: 'lon', salePrice: 12000, categoryName: 'Nước ngọt' },   // cập nhật
      { name: 'Sting dâu', baseUnit: 'chai', salePrice: 12000, categoryName: 'Nước tăng lực', openingStock: 10 },          // mới
      { name: 'Trùng mã vạch', baseUnit: 'lon', salePrice: 1000, barcode: '8935049500100' },                                // lỗi
      { name: 'Trà ô long', baseUnit: 'chai', salePrice: 11000, categoryName: 'Trà đóng chai' },                           // mới + danh mục mới
    ], actor)
    expect(res).toEqual({ created: 2, updated: 1, errors: [{ row: 3, message: 'Mã vạch 8935049500100 đã dùng cho "Coca-Cola lon 320ml"' }] })
    expect((await listProducts(t.app, q({ search: 'sting' }), true)).items[0]).toMatchObject({ stockQty: 10, categoryName: 'Nước tăng lực' })
    expect((await listCategories(t.app)).some(x => x.name === 'Trà đóng chai')).toBe(true)
    expect((await listProducts(t.app, q({ search: 'trung ma vach' }), true)).total).toBe(0)
  })
})
