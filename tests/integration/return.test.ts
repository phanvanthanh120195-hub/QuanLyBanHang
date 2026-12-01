/**
 * Khách trả hàng + chặn tồn âm khi huỷ phiếu nhập — PostgreSQL thật, role taphoa_app.
 */
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createProduct, getProduct, type Actor } from '../../server/services/catalog'
import { cancelPurchase, createPurchase } from '../../server/services/purchase'
import { endOfDay } from '../../server/services/report'
import { createReturn, findInvoiceIdByCode, getReturn, listReturns } from '../../server/services/return'
import { cancelSale, createSale, getSale } from '../../server/services/sale'
import { returnCreateSchema, returnListQuery, type ReturnCreateInput } from '../../shared/schemas/return'
import { saleCreateSchema } from '../../shared/schemas/sale'
import type { EndOfDayOwner } from '../../shared/types/report'
import { startTestDb, type TestDb } from './helpers'

let t: TestDb
let owner: Actor
let coke: { id: number; thung: number }
let water: number

async function errData(p: Promise<unknown>) {
  try { await p } catch (e) { return (e as { data?: { code?: string; message?: string } }).data }
  throw new Error('Không ném lỗi')
}
const ret = (x: Omit<ReturnCreateInput, 'requestId' | 'refundMethod'> & Partial<ReturnCreateInput>) =>
  returnCreateSchema.parse({ requestId: randomUUID(), refundMethod: 'cash', ...x })

beforeAll(async () => {
  t = await startTestDb()
  owner = { userId: t.ownerId, isOwner: true, ip: null }
  const c = await createProduct(t.app, {
    name: 'Coca-Cola lon', baseUnit: 'lon', salePrice: 10000, openingStock: 100, costPrice: 8000,
    units: [{ unitName: 'thùng', factor: 24, salePrice: 220000 }],
  }, owner)
  coke = { id: c.id, thung: c.units[0]!.id }
  water = (await createProduct(t.app, { name: 'Nước suối', baseUnit: 'chai', salePrice: 5000, openingStock: 10, costPrice: 3000 }, owner)).id
})
afterAll(async () => { await t?.close() })

describe('khách trả hàng', () => {
  let saleId: number
  let lonLine: number
  let thungLine: number

  it('trả 1 lon của HĐ có giảm giá: tiền hoàn chia giảm giá, cộng kho, sổ quỹ âm, lãi gộp giảm', async () => {
    // 3 lon (30k) + 1 thùng (220k) = 250k, giảm 10k → 240k
    const s = await createSale(t.app, saleCreateSchema.parse({
      requestId: randomUUID(), expectedTotal: 240000, discount: 10000, payment: { cash: 240000, transfer: 0, debt: 0 },
      lines: [{ productId: coke.id, unitId: null, quantity: 3 }, { productId: coke.id, unitId: coke.thung, quantity: 1 }],
    }), owner)
    saleId = s.id
    const d = await getSale(t.app, saleId, owner)
    lonLine = d.lines.find(l => l.unitName === 'lon')!.id
    thungLine = d.lines.find(l => l.unitName === 'thùng')!.id
    expect((await getProduct(t.app, coke.id, true)).stockQty).toBe(100 - 27)

    // 1 lon = 10.000 − 10.000×(10.000/250.000) = 9.600
    const r = await createReturn(t.app, ret({ invoiceId: saleId, expectedRefund: 9600, reason: 'Móp lon', lines: [{ invoiceLineId: lonLine, quantity: 1 }] }), owner)
    expect(r).toMatchObject({ code: 'TH000001', totalRefund: 9600, created: true })
    expect((await getProduct(t.app, coke.id, true)).stockQty).toBe(74)

    const [mv] = await t.admin`select type, qty_change, qty_after from stock_movements where ref_type = 'sales_return' and ref_id = ${r.id}`
    expect(mv).toEqual({ type: 7, qty_change: 1, qty_after: 74 })
    const [cash] = await t.admin`select type, method, amount::int from cash_transactions where ref_type = 'sales_return' and ref_id = ${r.id}`
    expect(cash).toEqual({ type: 2, method: 1, amount: -9600 })

    const after = await getSale(t.app, saleId, owner)
    expect(after.lines.find(l => l.id === lonLine)!.returnedQty).toBe(1)
    expect(after).toMatchObject({ returnedTotal: 9600, returns: [expect.objectContaining({ code: 'TH000001' })] })
    // lãi gộp: (250k − 27×8k) − 10k = 24.000; trả 1 lon: − (9.600 − 8.000) = 22.400
    expect(after.grossProfit).toBe(22400)

    expect(await getReturn(t.app, r.id)).toMatchObject({ invoiceCode: s.code, reason: 'Móp lon', refundMethod: 'cash', lines: [expect.objectContaining({ quantity: 1, refundAmount: 9600 })] })
  })

  it('gửi lại cùng requestId → không tạo phiếu thứ 2', async () => {
    const input = ret({ invoiceId: saleId, expectedRefund: 9600, lines: [{ invoiceLineId: lonLine, quantity: 1 }] })
    const a = await createReturn(t.app, input, owner)
    const b = await createReturn(t.app, input, owner)
    expect(b).toMatchObject({ id: a.id, created: false })
    expect((await getProduct(t.app, coke.id, true)).stockQty).toBe(75)
  })

  it('trả quá số đã mua, sai tiền dự kiến, dòng của HĐ khác → chặn', async () => {
    expect(await errData(createReturn(t.app, ret({ invoiceId: saleId, expectedRefund: 19200, lines: [{ invoiceLineId: lonLine, quantity: 2 }] }), owner)))
      .toMatchObject({ code: 'BUSINESS_RULE', message: '"Coca-Cola lon" chỉ còn trả được 1 lon' })
    expect(await errData(createReturn(t.app, ret({ invoiceId: saleId, expectedRefund: 1, lines: [{ invoiceLineId: lonLine, quantity: 1 }] }), owner)))
      .toMatchObject({ code: 'BUSINESS_RULE' })
    expect(await errData(createReturn(t.app, ret({ invoiceId: saleId, expectedRefund: 0, lines: [{ invoiceLineId: 99999, quantity: 1 }] }), owner)))
      .toMatchObject({ message: 'Món trả không thuộc hoá đơn này' })
  })

  it('2 phiếu trả song song cho món chỉ còn 1 → chỉ 1 phiếu thành công', async () => {
    // lon còn 1: hoàn 30.000 − 1.200 − 9.600 − 9.600 = 9.600
    const results = await Promise.allSettled([1, 2].map(() =>
      createReturn(t.app, ret({ invoiceId: saleId, expectedRefund: 9600, lines: [{ invoiceLineId: lonLine, quantity: 1 }] }), owner)))
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect((await getSale(t.app, saleId, owner)).lines.find(l => l.id === lonLine)!.returnedQty).toBe(3)
  })

  it('trả theo thùng cộng 24 lon; chuyển khoản ghi đúng phương thức; tổng hoàn = tổng hoá đơn', async () => {
    const stock = (await getProduct(t.app, coke.id, true)).stockQty
    const r = await createReturn(t.app, ret({ invoiceId: saleId, refundMethod: 'transfer', expectedRefund: 211200, lines: [{ invoiceLineId: thungLine, quantity: 1 }] }), owner)
    expect((await getProduct(t.app, coke.id, true)).stockQty).toBe(stock + 24)
    const [cash] = await t.admin`select method, amount::int from cash_transactions where ref_type = 'sales_return' and ref_id = ${r.id}`
    expect(cash).toEqual({ method: 2, amount: -211200 })
    const d = await getSale(t.app, saleId, owner)
    expect(d.returnedTotal).toBe(d.total)                // trả hết → hoàn đúng 240.000
    expect(d.grossProfit).toBe(0)
  })

  it('HĐ đã có phiếu trả thì không huỷ được; HĐ đã huỷ thì không trả được', async () => {
    expect(await errData(cancelSale(t.app, saleId, 'Thử huỷ', owner))).toMatchObject({ code: 'BUSINESS_RULE' })
    const s = await createSale(t.app, saleCreateSchema.parse({
      requestId: randomUUID(), expectedTotal: 5000, payment: { cash: 5000, transfer: 0, debt: 0 },
      lines: [{ productId: water, unitId: null, quantity: 1 }],
    }), owner)
    await cancelSale(t.app, s.id, 'Bấm nhầm', owner)
    const line = (await getSale(t.app, s.id, owner)).lines[0]!.id
    expect(await errData(createReturn(t.app, ret({ invoiceId: s.id, expectedRefund: 5000, lines: [{ invoiceLineId: line, quantity: 1 }] }), owner)))
      .toMatchObject({ message: 'Hoá đơn đã huỷ — không trả hàng được' })
  })

  it('tìm hoá đơn theo mã: "HD000001", "hd1", "1"', async () => {
    for (const c of ['HD000001', 'hd1', '1']) expect(await findInvoiceIdByCode(t.app, c)).toBe(saleId)
    expect(await errData(findInvoiceIdByCode(t.app, '999'))).toMatchObject({ code: 'NOT_FOUND' })
  })

  it('danh sách + báo cáo cuối ngày trừ tiền trả hàng', async () => {
    const page = await listReturns(t.app, returnListQuery.parse({}))
    expect(page.total).toBe(4)
    expect(page.sumRefund).toBe(240000)
    const r = await endOfDay(t.app, undefined, owner) as EndOfDayOwner
    expect(r.returns).toMatchObject({ count: 4, total: 240000, cash: 28800, transfer: 211200 })
    expect(r.netRevenue).toBe(0)                          // bán 240k (HĐ nước đã huỷ) − hoàn 240k
  })

  it('role taphoa_app không sửa/xoá được phiếu trả', async () => {
    await expect(t.appSql`update sales_returns set total_refund = 0`).rejects.toThrow(/permission denied/)
    await expect(t.appSql`update sales_return_lines set quantity = 99`).rejects.toThrow(/permission denied/)
    await expect(t.appSql`delete from sales_return_lines`).rejects.toThrow(/permission denied/)
  })
})

describe('huỷ phiếu nhập không được làm tồn âm', () => {
  it('hàng của phiếu đã bán bớt → không huỷ được, tồn giữ nguyên', async () => {
    const p = (await createProduct(t.app, { name: 'Bia lon', baseUnit: 'lon', salePrice: 15000 }, owner)).id
    const rec = await createPurchase(t.app, { paidAmount: 0, lines: [{ productId: p, unitId: null, quantity: 10, unitCost: 10000 }] }, owner)
    await createSale(t.app, saleCreateSchema.parse({
      requestId: randomUUID(), expectedTotal: 45000, payment: { cash: 45000, transfer: 0, debt: 0 },
      lines: [{ productId: p, unitId: null, quantity: 3 }],
    }), owner)
    expect(await errData(cancelPurchase(t.app, rec.id, 'Nhập nhầm', owner))).toMatchObject({ code: 'BUSINESS_RULE' })
    expect((await getProduct(t.app, p, true)).stockQty).toBe(7)
  })
})
