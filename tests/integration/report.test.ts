/**
 * Báo cáo cuối ngày + cài đặt, PostgreSQL thật (docs/BE/kiem-thu.md §2).
 */
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { businessDate } from '../../shared/core/business-date'
import { createProduct, type Actor } from '../../server/services/catalog'
import { createPurchase } from '../../server/services/purchase'
import { endOfDay, reportExport, reportSummary } from '../../server/services/report'
import { addDays } from '../../shared/core/report-range'
import { cancelSale, createSale } from '../../server/services/sale'
import { getAllSettings, getSetting, publicSettings, updateSettings } from '../../server/utils/settings'
import { saleCreateSchema } from '../../shared/schemas/sale'
import { settingsUpdateSchema } from '../../shared/schemas/settings'
import type { EndOfDayOwner } from '../../shared/types/report'
import { startTestDb, type TestDb } from './helpers'

let t: TestDb
let owner: Actor
let seller: Actor
let cokeId: number

const sale = (productId: number, quantity: number, price: number, extra: Record<string, unknown> = {}) => saleCreateSchema.parse({
  requestId: randomUUID(), lines: [{ productId, unitId: null, quantity }], expectedTotal: quantity * price,
  payment: { cash: quantity * price, transfer: 0, debt: 0 }, ...extra,
})

beforeAll(async () => {
  t = await startTestDb()
  owner = { userId: t.ownerId, isOwner: true, ip: null }
  const [s] = await t.admin`insert into auth.users (email) values ('ban@example.com') returning id`
  await t.admin`update user_profiles set is_active = true, display_name = 'Lan' where user_id = ${s!.id}`
  seller = { userId: s!.id as string, isOwner: false, ip: null }

  const coke = await createProduct(t.app, { name: 'Coca', baseUnit: 'lon', salePrice: 10000, openingStock: 50, costPrice: 8000, minStock: 10 }, owner)
  cokeId = coke.id
  const tiger = await createProduct(t.app, { name: 'Tiger', baseUnit: 'lon', salePrice: 19000, openingStock: 5, costPrice: 16000, minStock: 24 }, owner)

  await createSale(t.app, sale(coke.id, 3, 10000), seller)                                     // 30.000, lãi 6.000
  await createSale(t.app, saleCreateSchema.parse({                                             // 38.000 CK, lãi 6.000
    requestId: randomUUID(), lines: [{ productId: tiger.id, unitId: null, quantity: 2 }], expectedTotal: 38000,
    payment: { cash: 0, transfer: 38000, debt: 0 },
  }), owner)
  await createSale(t.app, sale(coke.id, 1, 10000, { discount: 1000, expectedTotal: 9000, payment: { cash: 9000, transfer: 0, debt: 0 } }), owner) // 9.000, lãi 1.000
  const bad = await createSale(t.app, sale(coke.id, 5, 10000), seller)                          // sẽ huỷ
  await cancelSale(t.app, bad.id, 'Bấm nhầm số lượng', owner)
  await createPurchase(t.app, { paidAmount: 100000, lines: [{ productId: tiger.id, unitId: null, quantity: 10, unitCost: 16000 }] }, owner)
})
afterAll(async () => { await t?.close() })

describe('báo cáo cuối ngày', () => {
  it('Chủ: doanh thu, lãi gộp (trừ giảm giá hoá đơn), theo phương thức, huỷ, nhập hàng', async () => {
    const r = await endOfDay(t.app, undefined, owner) as EndOfDayOwner
    expect(r).toMatchObject({
      scope: 'owner', date: businessDate(), invoiceCount: 3, cancelledCount: 1,
      netRevenue: 30000 + 38000 + 9000,
      grossProfit: (30000 - 3 * 8000) + (38000 - 2 * 16000) + (10000 - 8000) - 1000,
      byMethod: { cash: 39000, transfer: 38000, debt: 0 },
      purchases: { count: 1, total: 160000, paid: 100000 },
    })
    expect(r.cancelled).toEqual([expect.objectContaining({ code: 'HD000004', reason: 'Bấm nhầm số lượng', by: 'chu', total: 50000 })])
    expect(r.topProducts.map(x => [x.name, x.qty, x.revenue])).toEqual([['Coca', 4, 40000], ['Tiger', 2, 38000]])
    expect(r.byHour).toHaveLength(24)
    expect(r.byHour.reduce((s, h) => s + h.revenue, 0)).toBe(r.netRevenue)
    expect(r.byHour.reduce((s, h) => s + h.count, 0)).toBe(3)
  })

  it('hàng sắp hết: tồn ≤ tồn tối thiểu (Tiger 5 − 2 + 10 = 13 ≤ 24)', async () => {
    const r = await endOfDay(t.app, undefined, owner) as EndOfDayOwner
    expect(r.lowStock).toEqual([{ productId: expect.any(Number), name: 'Tiger', baseUnit: 'lon', stockQty: 13, minStock: 24 }])
  })

  it('Người bán: chỉ số đơn + doanh thu CỦA MÌNH, không có lãi', async () => {
    const r = await endOfDay(t.app, undefined, seller)
    expect(r).toEqual({ scope: 'seller', date: businessDate(), invoiceCount: 1, netRevenue: 30000 })
  })

  it('ngày không có giao dịch → toàn 0, vẫn đủ 24 mốc giờ', async () => {
    const r = await endOfDay(t.app, '2020-01-01', owner) as EndOfDayOwner
    expect(r).toMatchObject({ invoiceCount: 0, netRevenue: 0, grossProfit: 0, cancelled: [], topProducts: [] })
    expect(r.byHour.every(h => h.revenue === 0)).toBe(true)
  })
})

describe('cài đặt', () => {
  it('đọc mặc định, ghi (upsert), ghi nhật ký; người bán chỉ thấy khoá công khai', async () => {
    expect(await getAllSettings(t.app)).toMatchObject({ shopName: 'Tạp hoá', sellerMaxDiscount: 0, bankAccount: null })
    const input = settingsUpdateSchema.parse({ shopName: 'Tạp hoá Cô Ba', sellerMaxDiscount: 2000, bankAccount: { bin: '970436', accountNo: '0123456789', accountName: 'nguyen van a' } })
    const s = await updateSettings(t.app, input, t.ownerId, null)
    expect(s).toMatchObject({ shopName: 'Tạp hoá Cô Ba', sellerMaxDiscount: 2000, bankAccount: { accountName: 'NGUYEN VAN A' } })
    expect(await getSetting(t.app, 'sellerMaxDiscount')).toBe(2000)
    expect(publicSettings(s)).toEqual({ shopName: 'Tạp hoá Cô Ba', sellerMaxDiscount: 2000, sellerCanPurchase: false })
    const [a] = await t.admin`select action, old_values, new_values from audit_logs where action = 'SettingsUpdate'`
    expect(a!.old_values).toMatchObject({ shopName: 'Tạp hoá', sellerMaxDiscount: 0 })
  })

  it('hạn mức giảm giá mới có hiệu lực ngay với người bán', async () => {
    const coke = Number((await t.admin`select id from products where name = 'Coca'`)[0]!.id)
    const r = await createSale(t.app, sale(coke, 1, 10000, { discount: 2000, expectedTotal: 8000, payment: { cash: 8000, transfer: 0, debt: 0 } }), seller)
    expect(r.total).toBe(8000)
  })
})

describe('báo cáo theo khoảng ngày (7 ngày / 30 ngày / tháng) + xuất Excel', () => {
  const today = businessDate()
  let base: EndOfDayOwner          // số liệu hôm nay (các test trước có thể đã bán thêm)
  // Đưa 1 hoá đơn về 3 ngày trước, 1 hoá đơn về 10 ngày trước (thuộc "kỳ trước" của 7 ngày)
  beforeAll(async () => {
    base = await reportSummary(t.app, today, today)
    const a = await createSale(t.app, sale(cokeId, 2, 10000), owner)
    await t.admin`update invoices set business_date = ${addDays(today, -3)}::date where id = ${a.id}`
    const b = await createSale(t.app, sale(cokeId, 1, 10000), owner)
    await t.admin`update invoices set business_date = ${addDays(today, -10)}::date where id = ${b.id}`
  })

  it('7 ngày: đủ 7 mốc ngày, tổng = cộng các ngày, có kỳ trước để so sánh', async () => {
    const r = await reportSummary(t.app, addDays(today, -6), today)
    expect(r).toMatchObject({
      from: addDays(today, -6), to: today, days: 7,
      invoiceCount: base.invoiceCount + 1, netRevenue: base.netRevenue + 20000, grossProfit: base.grossProfit + 4000,
    })
    expect(r.byDay.map(d => d.date)).toEqual(Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)))
    expect(r.byDay.find(d => d.date === addDays(today, -3))).toEqual({ date: addDays(today, -3), revenue: 20000, profit: 4000, count: 1 })
    expect(r.byDay.reduce((s, d) => s + d.revenue, 0)).toBe(r.netRevenue)
    expect(r.byDay.reduce((s, d) => s + d.profit, 0)).toBe(r.grossProfit)
    expect(r.previous).toEqual({ from: addDays(today, -13), to: addDays(today, -7), netRevenue: 10000, grossProfit: 2000, invoiceCount: 1 })
  })

  it('hôm nay vẫn chỉ tính hôm nay; báo cáo cuối ngày = khoảng 1 ngày', async () => {
    const r = await endOfDay(t.app, undefined, owner) as EndOfDayOwner
    expect(r).toMatchObject({ days: 1, from: today, to: today, netRevenue: base.netRevenue, invoiceCount: base.invoiceCount })
    expect(r.byDay).toEqual([{ date: today, revenue: base.netRevenue, profit: base.grossProfit, count: base.invoiceCount }])
  })

  it('xuất Excel: đủ mặt hàng, mọi hoá đơn (kể cả huỷ), số liệu khớp tổng quan', async () => {
    const x = await reportExport(t.app, addDays(today, -29), today)
    expect(x.summary.days).toBe(30)
    expect(x.products.map(p => p.name).sort()).toEqual(['Coca', 'Tiger'])
    expect(x.products.every(p => /^SP/.test(p.code))).toBe(true)
    expect(x.invoices).toHaveLength(base.invoiceCount + base.cancelledCount + 2)
    expect(x.invoices.filter(i => i.status === 'cancelled')).toEqual([expect.objectContaining({ code: 'HD000004', cancelReason: 'Bấm nhầm số lượng' })])
    const completed = x.invoices.filter(i => i.status === 'completed')
    expect(completed.reduce((s, i) => s + i.total, 0)).toBe(x.summary.netRevenue)
    expect(x.returns).toEqual([])
  })
})
