/**
 * Nhập hàng trên PostgreSQL thật, role taphoa_app (docs/BE/kiem-thu.md §2.1).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createProduct, getProduct, type Actor } from '../../server/services/catalog'
import {
  cancelPurchase, createPurchase, createSupplier, getPurchase, listPurchases, listSuppliers, updateSupplier,
} from '../../server/services/purchase'
import { purchaseListQuery } from '../../shared/schemas/purchase'
import { startTestDb, type TestDb } from './helpers'

let t: TestDb
let actor: Actor
let cokeId: number
let thungId: number
let milkId: number

async function errData(p: Promise<unknown>) {
  try { await p } catch (e) { return (e as { data?: { code?: string; message?: string } }).data }
  throw new Error('Không ném lỗi')
}

beforeAll(async () => {
  t = await startTestDb()
  actor = { userId: t.ownerId, isOwner: true, ip: null }
  // Đúng ví dụ trong tài liệu: tồn 37 lon, giá vốn 8.000; 1 thùng = 24 lon
  const coke = await createProduct(t.app, {
    name: 'Coca-Cola lon', baseUnit: 'lon', salePrice: 10000, openingStock: 37, costPrice: 8000,
    units: [{ unitName: 'thùng', factor: 24, salePrice: 220000 }],
  }, actor)
  cokeId = coke.id
  thungId = coke.units[0]!.id
  milkId = (await createProduct(t.app, { name: 'Sữa TH 180ml', baseUnit: 'hộp', salePrice: 8000, trackExpiry: true }, actor)).id
})
afterAll(async () => { await t?.close() })

describe('nhà cung cấp', () => {
  it('thêm, sửa, ngừng giao dịch', async () => {
    const sup = await createSupplier(t.app, { name: 'Đại lý Minh Phát', phone: '0909 123 456' }, actor)
    expect(sup).toMatchObject({ name: 'Đại lý Minh Phát', receiptCount: 0, isActive: true })
    await updateSupplier(t.app, sup.id, { note: 'Giao sáng thứ 2' }, actor)
    expect((await listSuppliers(t.app))[0]).toMatchObject({ note: 'Giao sáng thứ 2', code: 'NCC000001' })
  })

  it('mã tự sinh / tự đặt, trùng mã (không phân biệt hoa thường) bị chặn, địa chỉ lưu đủ', async () => {
    const a = await createSupplier(t.app, {
      name: 'NPP Hoàng Gia', code: 'HG01', email: 'hg@example.com',
      address: '12 Lê Lợi', province: 'TP. Hồ Chí Minh', ward: 'Phường Bến Thành',
    }, actor)
    expect(a).toMatchObject({ code: 'HG01', email: 'hg@example.com', province: 'TP. Hồ Chí Minh', ward: 'Phường Bến Thành' })
    expect(await errData(createSupplier(t.app, { name: 'Khác', code: 'hg01' }, actor))).toMatchObject({ code: 'BUSINESS_RULE' })
    const b = await createSupplier(t.app, { name: 'Đại lý Tự Sinh' }, actor)
    expect(b.code).toBe('NCC000002')
    // Xoá trắng ô mã khi sửa → giữ mã cũ
    expect((await updateSupplier(t.app, b.id, { code: null, ward: 'Xã An Phú' }, actor))).toMatchObject({ code: 'NCC000002', ward: 'Xã An Phú' })
    expect(await errData(updateSupplier(t.app, b.id, { code: 'HG01' }, actor))).toMatchObject({ code: 'BUSINESS_RULE' })
    // Ngừng giao dịch để các test sau vẫn lấy "Đại lý Minh Phát" làm NCC đầu danh sách
    for (const x of [a, b]) await updateSupplier(t.app, x.id, { isActive: false }, actor)
  })
})

describe('lập phiếu nhập', () => {
  let receiptId: number

  it('2 thùng × 220.000 → tồn 37 + 48 = 85 lon, giá vốn round((37×8000 + 440000)/85) = 8.659', async () => {
    const [sup] = await listSuppliers(t.app)
    const res = await createPurchase(t.app, {
      supplierId: sup!.id, paidAmount: 440000, note: 'Giao sáng',
      lines: [{ productId: cokeId, unitId: thungId, quantity: 2, unitCost: 220000 }],
    }, actor)
    receiptId = res.id
    expect(res).toMatchObject({ code: 'PN000001', totalAmount: 440000 })
    expect(res.stockChanges).toEqual([expect.objectContaining({
      productId: cokeId, qtyBefore: 37, qtyChange: 48, qtyAfter: 85, costBefore: 8000, newCostPrice: 8659,
    })])
    expect((await getProduct(t.app, cokeId, true))).toMatchObject({ stockQty: 85, costPrice: 8659 })

    const [mv] = await t.admin`select type, qty_change, qty_after, ref_type from stock_movements where product_id = ${cokeId} order by id desc limit 1`
    expect(mv).toMatchObject({ type: 1, qty_change: 48, qty_after: 85, ref_type: 'purchase' })
    const [cash] = await t.admin`select type, method, amount::int from cash_transactions where ref_id = ${receiptId} and ref_type = 'purchase'`
    expect(cash).toMatchObject({ type: 4, method: 1, amount: -440000 })   // tiền ra quỹ → số âm
  })

  it('nhiều dòng cùng sản phẩm (thùng + lon lẻ) gộp lại 1 lần tính giá vốn; hạn dùng được lưu', async () => {
    const res = await createPurchase(t.app, {
      paidAmount: 0,
      lines: [
        { productId: cokeId, unitId: thungId, quantity: 1, unitCost: 216000 },
        { productId: cokeId, unitId: null, quantity: 6, unitCost: 9000 },
        { productId: milkId, unitId: null, quantity: 48, unitCost: 6500, expiryDate: '2027-01-15' },
      ],
    }, actor)
    expect(res.stockChanges.map(c => [c.productName, c.qtyChange])).toEqual([['Coca-Cola lon', 30], ['Sữa TH 180ml', 48]])
    // (85×8659 + 216000 + 54000) / 115 = 8.748,…  → 8.748
    expect(res.stockChanges[0]!.newCostPrice).toBe(Math.round((85 * 8659 + 216000 + 54000) / 115))
    const detail = await getPurchase(t.app, res.id)
    expect(detail.lines.map(l => [l.unitName, l.factor, l.lineTotal, l.expiryDate])).toEqual([
      ['thùng', 24, 216000, null], ['lon', 1, 54000, null], ['hộp', 1, 312000, '2027-01-15'],
    ])
    expect(detail).toMatchObject({ totalAmount: 582000, paidAmount: 0, status: 'completed', lineCount: 3 })
    // không trả tiền → không ghi sổ quỹ
    const cash = await t.admin`select count(*)::int n from cash_transactions where ref_id = ${res.id} and ref_type = 'purchase'`
    expect(cash[0]!.n).toBe(0)
  })

  it('từ chối: trả nhiều hơn tổng, đơn vị không thuộc sản phẩm, sản phẩm ngừng bán', async () => {
    expect(await errData(createPurchase(t.app, { paidAmount: 999999, lines: [{ productId: milkId, unitId: null, quantity: 1, unitCost: 1000 }] }, actor)))
      .toMatchObject({ code: 'BUSINESS_RULE', message: 'Số tiền đã trả lớn hơn tổng tiền hàng' })
    expect(await errData(createPurchase(t.app, { paidAmount: 0, lines: [{ productId: milkId, unitId: thungId, quantity: 1, unitCost: 1000 }] }, actor)))
      .toMatchObject({ message: 'Dòng 1: đơn vị không thuộc "Sữa TH 180ml"' })
    await t.admin`update products set is_active = false where id = ${milkId}`
    expect(await errData(createPurchase(t.app, { paidAmount: 0, lines: [{ productId: milkId, unitId: null, quantity: 1, unitCost: 1000 }] }, actor)))
      .toMatchObject({ message: expect.stringContaining('đã ngừng bán') })
    await t.admin`update products set is_active = true where id = ${milkId}`
    // lỗi giữa chừng → không để lại gì (transaction rollback): vẫn chỉ 2 phiếu
    expect((await listPurchases(t.app, purchaseListQuery.parse({}))).total).toBe(2)
  })

  it('huỷ phiếu: trừ lại tồn, NCC hoàn tiền (+), không huỷ 2 lần, giá vốn giữ nguyên', async () => {
    const before = await getProduct(t.app, cokeId, true)
    const detail = await cancelPurchase(t.app, receiptId, 'Nhập nhầm số lượng', actor)
    expect(detail).toMatchObject({ status: 'cancelled', cancelReason: 'Nhập nhầm số lượng', cancelledByName: 'chu' })
    const after = await getProduct(t.app, cokeId, true)
    expect(after.stockQty).toBe(before.stockQty - 48)
    expect(after.costPrice).toBe(before.costPrice)        // không tính ngược giá vốn (nghiep-vu.md §3.2)
    const [mv] = await t.admin`select type, qty_change from stock_movements where product_id = ${cokeId} order by id desc limit 1`
    expect(mv).toMatchObject({ type: 4, qty_change: -48 })
    const [refund] = await t.admin`select type, amount::int from cash_transactions where ref_id = ${receiptId} and type = 9`
    expect(refund).toMatchObject({ type: 9, amount: 440000 })

    expect(await errData(cancelPurchase(t.app, receiptId, 'Huỷ lần nữa', actor))).toMatchObject({ code: 'ALREADY_CANCELLED' })
    expect(await errData(cancelPurchase(t.app, 99999, 'Không có', actor))).toMatchObject({ code: 'NOT_FOUND' })
  })

  it('danh sách: lọc trạng thái và ngày theo giờ VN', async () => {
    const all = await listPurchases(t.app, purchaseListQuery.parse({}))
    expect(all.items.map(x => [x.code, x.status])).toEqual([['PN000002', 'completed'], ['PN000001', 'cancelled']])
    expect((await listPurchases(t.app, purchaseListQuery.parse({ status: 'cancelled' }))).total).toBe(1)
    // phiếu nhận lúc 23:30 giờ VN ngày 30/11 (= 16:30 UTC) thuộc ngày 30/11, không thuộc 01/12
    await createPurchase(t.app, {
      paidAmount: 0, receivedAt: '2026-11-30T16:30:00Z', lines: [{ productId: milkId, unitId: null, quantity: 1, unitCost: 6500 }],
    }, actor)
    const d30 = await listPurchases(t.app, purchaseListQuery.parse({ from: '2026-11-30', to: '2026-11-30' }))
    const d01 = await listPurchases(t.app, purchaseListQuery.parse({ from: '2026-12-01', to: '2026-12-01' }))
    expect(d30.items.map(x => x.code)).toContain('PN000003')
    expect(d01.items.map(x => x.code)).not.toContain('PN000003')
  })

  it('DB chặn: app không xoá được phiếu nhập, không sửa được dòng phiếu', async () => {
    await expect(t.appSql`delete from purchase_receipts`).rejects.toThrow(/permission denied/)
    await expect(t.appSql`update purchase_receipt_lines set quantity = 1`).rejects.toThrow(/permission denied/)
  })
})
