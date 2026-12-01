/**
 * Bán hàng trên PostgreSQL thật, role taphoa_app (docs/BE/kiem-thu.md §2.1).
 */
import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createProduct, getProduct, updateProduct, type Actor } from '../../server/services/catalog'
import { cancelSale, createSale, getSale, listSales } from '../../server/services/sale'
import { saleCreateSchema, saleListQuery, type SaleCreateInput } from '../../shared/schemas/sale'
import { startTestDb, type TestDb } from './helpers'

let t: TestDb
let owner: Actor
let seller: Actor
let coke: { id: number; thung: number }
let water: number

async function errData(p: Promise<unknown>) {
  try { await p } catch (e) { return (e as { data?: { code?: string; message?: string; details?: Record<string, string> } }).data }
  throw new Error('Không ném lỗi')
}

/** Đơn tiền mặt đủ tiền */
function cashSale(lines: SaleCreateInput['lines'], total: number, extra: Partial<SaleCreateInput> = {}): SaleCreateInput {
  return saleCreateSchema.parse({
    requestId: randomUUID(), lines, expectedTotal: total, payment: { cash: total, transfer: 0, debt: 0 }, ...extra,
  })
}

beforeAll(async () => {
  t = await startTestDb()
  owner = { userId: t.ownerId, isOwner: true, ip: null }
  const [s] = await t.admin`insert into auth.users (email) values ('ban@example.com') returning id`
  await t.admin`update user_profiles set is_active = true, display_name = 'Lan' where user_id = ${s!.id}`
  seller = { userId: s!.id as string, isOwner: false, ip: null }

  const c = await createProduct(t.app, {
    name: 'Coca-Cola lon', baseUnit: 'lon', salePrice: 10000, openingStock: 100, costPrice: 8000,
    units: [{ unitName: 'thùng', factor: 24, salePrice: 220000 }, { unitName: 'két', factor: 20, salePrice: null }],
  }, owner)
  coke = { id: c.id, thung: c.units.find(u => u.unitName === 'thùng')!.id }
  water = (await createProduct(t.app, { name: 'Nước suối', baseUnit: 'chai', salePrice: 6000, openingStock: 2, costPrice: 4000 }, owner)).id
})
afterAll(async () => { await t?.close() })

describe('tạo hoá đơn', () => {
  it('2 lon + 1 thùng, khách đưa 500k → thối 260k; trừ 26 lon; chụp giá vốn; sổ quỹ; phiên két tự mở', async () => {
    const res = await createSale(t.app, cashSale([
      { productId: coke.id, unitId: null, quantity: 2, lineDiscount: 0 },
      { productId: coke.id, unitId: coke.thung, quantity: 1, lineDiscount: 0 },
    ], 240000, { cashReceived: 500000 }), seller)
    expect(res).toMatchObject({ code: 'HD000001', subtotal: 240000, total: 240000, changeGiven: 260000, created: true, warnings: [] })
    expect((await getProduct(t.app, coke.id, true)).stockQty).toBe(74)

    const lines = await t.admin`select product_name, unit_name, factor, unit_price::int, cost_price::int, line_total::int from invoice_lines where invoice_id = ${res.id} order by id`
    expect(lines).toEqual([
      { product_name: 'Coca-Cola lon', unit_name: 'lon', factor: 1, unit_price: 10000, cost_price: 8000, line_total: 20000 },
      { product_name: 'Coca-Cola lon', unit_name: 'thùng', factor: 24, unit_price: 220000, cost_price: 8000, line_total: 220000 },
    ])
    const mv = await t.admin`select type, qty_change from stock_movements where ref_type = 'invoice' and ref_id = ${res.id}`
    expect(mv).toEqual([{ type: 2, qty_change: -26 }])                   // gộp lon + thùng thành 1 dòng sổ kho
    const cash = await t.admin`select type, method, amount::int, cash_session_id is not null as has_session from cash_transactions where ref_type = 'invoice' and ref_id = ${res.id}`
    expect(cash).toEqual([{ type: 1, method: 1, amount: 240000, has_session: true }])
    const [{ n }] = await t.admin`select count(*)::int n from cash_sessions where closed_at is null`
    expect(n).toBe(1)
  })

  it('chuyển khoản → sổ quỹ method 2; kết hợp tiền mặt + CK', async () => {
    const res = await createSale(t.app, saleCreateSchema.parse({
      requestId: randomUUID(), expectedTotal: 30000, payment: { cash: 10000, transfer: 20000, debt: 0 },
      lines: [{ productId: coke.id, unitId: null, quantity: 3 }],
    }), owner)
    const cash = await t.admin`select method, amount::int from cash_transactions where ref_type = 'invoice' and ref_id = ${res.id} order by method`
    expect(cash).toEqual([{ method: 1, amount: 10000 }, { method: 2, amount: 20000 }])
  })

  it('gửi lại cùng requestId → trả hoá đơn cũ, không tạo thêm, không trừ kho thêm', async () => {
    const input = cashSale([{ productId: coke.id, unitId: null, quantity: 1, lineDiscount: 0 }], 10000)
    const first = await createSale(t.app, input, seller)
    const stock = (await getProduct(t.app, coke.id, true)).stockQty
    const again = await createSale(t.app, input, seller)
    expect(again).toMatchObject({ id: first.id, code: first.code, created: false })
    expect((await getProduct(t.app, coke.id, true)).stockQty).toBe(stock)
  })

  it('2 request cùng requestId chạy SONG SONG → đúng 1 hoá đơn', async () => {
    const input = cashSale([{ productId: coke.id, unitId: null, quantity: 1, lineDiscount: 0 }], 10000)
    const [a, b] = await Promise.all([createSale(t.app, input, seller), createSale(t.app, input, seller)])
    expect(a.id).toBe(b.id)
    expect([a.created, b.created].sort()).toEqual([false, true])
    const [{ n }] = await t.admin`select count(*)::int n from invoices where request_id = ${input.requestId}`
    expect(n).toBe(1)
  })

  it('20 đơn bán cùng món chạy song song → tồn đúng, mã HD không trùng', async () => {
    const before = (await getProduct(t.app, coke.id, true)).stockQty
    const results = await Promise.all(Array.from({ length: 20 }, () =>
      createSale(t.app, cashSale([{ productId: coke.id, unitId: null, quantity: 1, lineDiscount: 0 }], 10000), seller)))
    expect(new Set(results.map(r => r.code)).size).toBe(20)
    expect((await getProduct(t.app, coke.id, true)).stockQty).toBe(before - 20)
  })

  it('giá đổi giữa chừng → PRICE_CHANGED kèm tổng mới, không tạo hoá đơn', async () => {
    const p = await getProduct(t.app, water, true)
    await updateProduct(t.app, water, { salePrice: 7000, version: p.version }, owner)
    const input = cashSale([{ productId: water, unitId: null, quantity: 1, lineDiscount: 0 }], 6000)
    expect(await errData(createSale(t.app, input, seller))).toMatchObject({ code: 'PRICE_CHANGED', details: { serverTotal: '7000' } })
    const [{ n }] = await t.admin`select count(*)::int n from invoices where request_id = ${input.requestId}`
    expect(n).toBe(0)
  })

  it('từ chối: thanh toán lệch tổng, khách đưa thiếu, ghi nợ (GĐ2), đơn vị chỉ để nhập, người bán giảm giá', async () => {
    const line = [{ productId: coke.id, unitId: null, quantity: 1, lineDiscount: 0 }]
    expect(await errData(createSale(t.app, saleCreateSchema.parse({ requestId: randomUUID(), lines: line, expectedTotal: 10000, payment: { cash: 9000, transfer: 0, debt: 0 } }), seller)))
      .toMatchObject({ message: 'Số tiền thanh toán không khớp tổng hoá đơn' })
    expect(await errData(createSale(t.app, cashSale(line, 10000, { cashReceived: 5000 }), seller))).toMatchObject({ message: 'Tiền khách đưa ít hơn số phải trả' })
    expect(await errData(createSale(t.app, saleCreateSchema.parse({ requestId: randomUUID(), lines: line, expectedTotal: 10000, payment: { cash: 0, transfer: 0, debt: 10000 } }), seller)))
      .toMatchObject({ code: 'BUSINESS_RULE' })
    const ket = (await getProduct(t.app, coke.id, true)).units.find(u => u.unitName === 'két')!.id
    expect(await errData(createSale(t.app, cashSale([{ productId: coke.id, unitId: ket, quantity: 1, lineDiscount: 0 }], 0), seller)))
      .toMatchObject({ message: '"Coca-Cola lon" không bán theo két' })
    // người bán: hạn mức giảm giá mặc định 0
    expect(await errData(createSale(t.app, cashSale(line, 9000, { discount: 1000 }), seller))).toMatchObject({ message: 'Giảm giá vượt mức Chủ tiệm cho phép' })
    // Chủ thì được
    expect((await createSale(t.app, cashSale(line, 9000, { discount: 1000 }), owner)).total).toBe(9000)
  })

  it('KHÔNG cho tồn âm: bán quá tồn bị chặn, tồn giữ nguyên; DB cũng chặn', async () => {
    expect(await errData(createSale(t.app, cashSale([{ productId: water, unitId: null, quantity: 5, lineDiscount: 0 }], 35000), seller)))
      .toMatchObject({ code: 'BUSINESS_RULE', message: '"Nước suối" không đủ hàng: còn 2 chai, cần 5' })
    expect((await getProduct(t.app, water, true)).stockQty).toBe(2)
    const ok = await createSale(t.app, cashSale([{ productId: water, unitId: null, quantity: 2, lineDiscount: 0 }], 14000), seller)
    expect(ok.warnings).toEqual([])
    expect((await getProduct(t.app, water, true)).stockQty).toBe(0)
    // Lách qua app cũng không được: CHECK (stock_qty >= 0)
    await expect(t.app.execute(sql`update products set stock_qty = -1 where id = ${water}`)).rejects.toThrow()
  })
})

describe('huỷ hoá đơn', () => {
  it('hoàn kho, bút toán âm cùng phương thức, không huỷ 2 lần', async () => {
    const res = await createSale(t.app, saleCreateSchema.parse({
      requestId: randomUUID(), expectedTotal: 220000, payment: { cash: 100000, transfer: 120000, debt: 0 },
      lines: [{ productId: coke.id, unitId: coke.thung, quantity: 1 }],
    }), seller)
    const before = (await getProduct(t.app, coke.id, true)).stockQty
    const d = await cancelSale(t.app, res.id, 'Khách đổi ý', owner)
    expect(d).toMatchObject({ status: 'cancelled', cancelReason: 'Khách đổi ý' })
    expect((await getProduct(t.app, coke.id, true)).stockQty).toBe(before + 24)
    const refunds = await t.admin`select type, method, amount::int from cash_transactions where ref_type = 'invoice' and ref_id = ${res.id} and type = 2 order by method`
    expect(refunds).toEqual([{ type: 2, method: 1, amount: -100000 }, { type: 2, method: 2, amount: -120000 }])
    expect(await errData(cancelSale(t.app, res.id, 'Huỷ lại lần nữa', owner))).toMatchObject({ code: 'ALREADY_CANCELLED' })
  })
})

describe('xem hoá đơn', () => {
  it('người bán chỉ thấy hoá đơn của mình; không mở được hoá đơn người khác; không thấy lãi', async () => {
    const mine = await listSales(t.app, saleListQuery.parse({}), seller)
    expect(mine.items.every(x => x.createdBy === seller.userId)).toBe(true)
    const all = await listSales(t.app, saleListQuery.parse({}), owner)
    expect(all.total).toBeGreaterThan(mine.total)
    expect(all.summary.count).toBe(all.items.filter(x => x.status === 'completed').length)

    const ownerSale = all.items.find(x => x.createdBy === owner.userId)!
    expect(await errData(getSale(t.app, ownerSale.id, seller))).toMatchObject({ code: 'FORBIDDEN' })
    const asOwner = await getSale(t.app, mine.items[0]!.id, owner)
    expect(typeof asOwner.grossProfit).toBe('number')
    expect('grossProfit' in (await getSale(t.app, mine.items[0]!.id, seller))).toBe(false)
  })

  it('lãi gộp hoá đơn đầu: (240.000 − 26 × 8.000) = 32.000', async () => {
    expect((await getSale(t.app, 1, owner)).grossProfit).toBe(240000 - 26 * 8000)
  })

  it('DB chặn: app không xoá được hoá đơn, không sửa được dòng hoá đơn', async () => {
    await expect(t.appSql`delete from invoices`).rejects.toThrow(/permission denied/)
    await expect(t.appSql`update invoice_lines set unit_price = 1`).rejects.toThrow(/permission denied/)
  })
})
