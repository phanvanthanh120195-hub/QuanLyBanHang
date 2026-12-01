/**
 * Bán hàng — docs/BE/nghiep-vu.md §2, BE/api.md §5.
 * BR02 giá lấy từ DB · BR08 chụp tên/giá/giá vốn · BR10 chống tạo trùng · BR11 ngày kinh doanh giờ VN.
 */
import { aliasedTable, and, asc, desc, eq, gte, inArray, isNull, sql, type SQL } from 'drizzle-orm'
import { businessDate } from '#shared/core/business-date'
import { CASH_METHOD, CASH_TX, DOC_STATUS, STOCK_MOVEMENT } from '#shared/core/enums'
import { vnd, type Vnd } from '#shared/core/money'
import { invoiceTotals, type PricedLine } from '#shared/core/pricing'
import type { SaleCreateInput, SaleListQuery } from '#shared/schemas/sale'
import type { SaleCreated, SaleDetail, SalePage, SaleWarning } from '#shared/types/sale'
import { schema, type Db } from '../utils/db'
import { insertAudit } from '../utils/audit'
import { appError } from '../utils/errors'
import { uniqueViolation } from '../utils/pg'
import { nextCode } from '../utils/sequences'
import { getSetting } from '../utils/settings'
import type { Actor } from './catalog'

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Exec = Db | Tx

const inv = schema.invoices
const il = schema.invoiceLines
const p = schema.products
const pu = schema.productUnits
const cs = schema.cashSessions
const ct = schema.cashTransactions
const sr = schema.salesReturns
const creator = aliasedTable(schema.userProfiles, 'creator')
const canceller = aliasedTable(schema.userProfiles, 'canceller')
const nowIso = () => new Date().toISOString()
const statusOf = (n: number): 'cancelled' | 'completed' => (n === DOC_STATUS.CANCELLED ? 'cancelled' : 'completed')

/** Phiên két đang mở; chưa có thì tự mở với tiền đầu ca 0 (nghiep-vu.md §2.1 bước 6). */
export async function openSessionId(tx: Tx, actor: Actor): Promise<number> {
  const find = async () => (await tx.select({ id: cs.id }).from(cs).where(isNull(cs.closedAt)).limit(1))[0]?.id
  const existing = await find()
  if (existing) return existing
  try {
    return await tx.transaction(async sp =>
      (await sp.insert(cs).values({ openedBy: actor.userId, openingCash: 0 }).returning({ id: cs.id }))[0]!.id)
  } catch (e) {
    // 2 máy cùng mở phiên lúc đầu ngày → ràng buộc "chỉ 1 phiên mở" chặn máy sau → dùng phiên của máy trước
    if (uniqueViolation(e) !== null) { const id = await find(); if (id) return id }
    throw e
  }
}

function toCreated(row: typeof inv.$inferSelect, warnings: SaleWarning[], created: boolean): SaleCreated {
  return {
    id: row.id, code: row.code, businessDate: row.businessDate, subtotal: row.subtotal, discount: row.discount,
    total: row.total, changeGiven: row.changeGiven, createdAt: row.createdAt, warnings, created,
  }
}

async function findByRequestId(db: Exec, requestId: string) {
  return (await db.select().from(inv).where(eq(inv.requestId, requestId)).limit(1))[0]
}

// ======================= TẠO HOÁ ĐƠN =======================

export async function createSale(db: Db, input: SaleCreateInput, actor: Actor): Promise<SaleCreated> {
  // 1) requestId đã có → trả lại đúng hoá đơn đó, KHÔNG tạo mới (bấm 2 lần / mạng chập chờn)
  const dup = await findByRequestId(db, input.requestId)
  if (dup) return toCreated(dup, [], false)

  try {
    return await db.transaction(async (tx) => {
      // 3) Đọc sản phẩm + đơn vị — giá lấy từ DB (BR02)
      const productIds = [...new Set(input.lines.map(l => l.productId))]
      const products = new Map((await tx.select({
        id: p.id, name: p.name, baseUnit: p.baseUnit, salePrice: p.salePrice, costPrice: p.costPrice, isActive: p.isActive,
      }).from(p).where(inArray(p.id, productIds))).map(x => [x.id, x]))
      const unitIds = input.lines.map(l => l.unitId).filter((x): x is number => x !== null)
      const units = new Map(unitIds.length
        ? (await tx.select({ id: pu.id, productId: pu.productId, unitName: pu.unitName, factor: pu.factor, salePrice: pu.salePrice, isActive: pu.isActive })
            .from(pu).where(inArray(pu.id, unitIds))).map(x => [x.id, x])
        : [])

      const lines = input.lines.map((l) => {
        const prod = products.get(l.productId)
        if (!prod || !prod.isActive) throw appError('BUSINESS_RULE', `Sản phẩm không còn bán${prod ? `: ${prod.name}` : ''}`)
        let unitName = prod.baseUnit
        let factor = 1
        let unitPrice = prod.salePrice
        if (l.unitId !== null) {
          const u = units.get(l.unitId)
          if (!u || u.productId !== l.productId || !u.isActive) throw appError('BUSINESS_RULE', `Đơn vị không hợp lệ cho "${prod.name}"`)
          if (u.salePrice === null) throw appError('BUSINESS_RULE', `"${prod.name}" không bán theo ${u.unitName}`)
          unitName = u.unitName
          factor = u.factor
          unitPrice = u.salePrice
        }
        return { ...l, prod, unitName, factor, unitPrice: vnd(unitPrice), lineDiscount: vnd(l.lineDiscount) }
      })

      // 4) Tính tiền bằng hàm dùng chung với FE
      let totals: ReturnType<typeof invoiceTotals>
      try {
        totals = invoiceTotals(lines as PricedLine[], vnd(input.discount))
      } catch (e) {
        throw appError('BUSINESS_RULE', (e as Error).message)
      }
      const { subtotal, discount, total } = totals
      if (total !== input.expectedTotal) {
        throw appError('PRICE_CHANGED', 'Giá đã thay đổi', { serverTotal: String(total) })
      }

      // 5) Thanh toán
      const { cash, transfer, debt } = input.payment
      if (cash + transfer + debt !== total) throw appError('BUSINESS_RULE', 'Số tiền thanh toán không khớp tổng hoá đơn')
      if (debt > 0 || input.customerId) throw appError('BUSINESS_RULE', 'Ghi nợ cho khách sẽ có ở giai đoạn 2')
      let changeGiven = 0
      if (input.cashReceived !== undefined) {
        if (input.cashReceived < cash) throw appError('BUSINESS_RULE', 'Tiền khách đưa ít hơn số phải trả')
        changeGiven = input.cashReceived - cash
      }
      if (!actor.isOwner) {
        const totalDiscount = discount + lines.reduce((s, l) => s + l.lineDiscount, 0)
        if (totalDiscount > await getSetting(tx, 'sellerMaxDiscount')) throw appError('BUSINESS_RULE', 'Giảm giá vượt mức Chủ tiệm cho phép')
      }

      // 6–8) Phiên két, mã HD, hoá đơn
      const cashSessionId = await openSessionId(tx, actor)
      const code = await nextCode(tx, 'HD')
      const [row] = await tx.insert(inv).values({
        code, requestId: input.requestId, cashSessionId, businessDate: businessDate(),
        subtotal, discount, total, cashAmount: cash, transferAmount: transfer, debtAmount: 0,
        cashReceived: input.cashReceived ?? null, changeGiven, createdBy: actor.userId,
      }).returning()
      const invoiceId = row!.id

      // 9) Dòng hoá đơn — chụp tên, giá bán, giá vốn lúc bán (BR08)
      await tx.insert(il).values(lines.map(l => ({
        invoiceId, productId: l.productId, productName: l.prod.name, unitName: l.unitName, factor: l.factor,
        quantity: l.quantity, unitPrice: l.unitPrice, costPrice: l.prod.costPrice, lineDiscount: l.lineDiscount,
        lineTotal: l.quantity * l.unitPrice - l.lineDiscount,
      })))

      // 10) Trừ kho — gộp lon + thùng của cùng món; theo product_id tăng dần (tránh deadlock).
      //     KHÔNG cho tồn âm: chỉ trừ khi đủ hàng (DB còn chặn thêm bằng CHECK stock_qty >= 0)
      const byProduct = new Map<number, number>()
      for (const l of lines) byProduct.set(l.productId, (byProduct.get(l.productId) ?? 0) + l.quantity * l.factor)
      const warnings: SaleWarning[] = []
      for (const productId of [...byProduct.keys()].sort((a, b) => a - b)) {
        const qty = byProduct.get(productId)!
        const prod = products.get(productId)!
        const [upd] = await tx.update(p).set({ stockQty: sql`${p.stockQty} - ${qty}` })
          .where(and(eq(p.id, productId), gte(p.stockQty, qty))).returning({ stockQty: p.stockQty })
        if (!upd) {
          const [cur] = await tx.select({ stockQty: p.stockQty }).from(p).where(eq(p.id, productId))
          throw appError('BUSINESS_RULE', `"${prod.name}" không đủ hàng: còn ${cur?.stockQty ?? 0} ${prod.baseUnit}, cần ${qty}`,
            { productId: String(productId), stockQty: String(cur?.stockQty ?? 0) })
        }
        await tx.insert(schema.stockMovements).values({
          productId, type: STOCK_MOVEMENT.SALE, qtyChange: -qty, qtyAfter: upd!.stockQty,
          refType: 'invoice', refId: invoiceId, createdBy: actor.userId,
        })
      }

      // 11) Sổ quỹ (+ vào quỹ)
      const cashRows = [
        ...(cash > 0 ? [{ method: CASH_METHOD.CASH, amount: cash }] : []),
        ...(transfer > 0 ? [{ method: CASH_METHOD.TRANSFER, amount: transfer }] : []),
      ]
      if (cashRows.length) {
        await tx.insert(ct).values(cashRows.map(r => ({
          cashSessionId, type: CASH_TX.SALE, method: r.method, amount: r.amount,
          refType: 'invoice', refId: invoiceId, createdBy: actor.userId,
        })))
      }

      // 12) Nhật ký
      await insertAudit(tx, actor.ip, {
        userId: actor.userId, action: 'SaleCreate', entity: 'invoices', entityId: code,
        newValues: { total, cash, transfer, lines: lines.length },
      })
      return toCreated(row!, warnings, true)
    })
  } catch (e) {
    // 2 request cùng requestId chạy song song: máy sau bị UNIQUE chặn → trả hoá đơn của máy trước
    const cn = uniqueViolation(e)
    if (cn !== null && cn.includes('request_id')) {
      const again = await findByRequestId(db, input.requestId)
      if (again) return toCreated(again, [], false)
    }
    throw e
  }
}

// ======================= HUỶ HOÁ ĐƠN =======================

/** Huỷ (chỉ Chủ, bắt buộc lý do) — hoàn kho, ghi bút toán âm vào sổ quỹ. nghiep-vu.md §2.2 */
export async function cancelSale(db: Db, id: number, reason: string, actor: Actor): Promise<SaleDetail> {
  await db.transaction(async (tx) => {
    const [row] = await tx.update(inv).set({
      status: DOC_STATUS.CANCELLED, cancelledAt: nowIso(), cancelledBy: actor.userId, cancelReason: reason,
    }).where(and(eq(inv.id, id), eq(inv.status, DOC_STATUS.COMPLETED))).returning()
    if (!row) {
      const [exists] = await tx.select({ id: inv.id }).from(inv).where(eq(inv.id, id))
      throw exists ? appError('ALREADY_CANCELLED', 'Hoá đơn này đã huỷ trước đó') : appError('NOT_FOUND', 'Không có hoá đơn này')
    }
    // Đã có phiếu trả hàng → huỷ nữa sẽ hoàn kho/hoàn tiền 2 lần
    const [ret] = await tx.select({ code: sr.code }).from(sr).where(eq(sr.invoiceId, id)).limit(1)
    if (ret) throw appError('BUSINESS_RULE', `Hoá đơn đã có phiếu trả hàng ${ret.code} — không huỷ được`)

    const lines = await tx.select({ productId: il.productId, qty: sql<number>`sum(${il.quantity} * ${il.factor})::int` })
      .from(il).where(eq(il.invoiceId, id)).groupBy(il.productId).orderBy(asc(il.productId))
    for (const l of lines) {
      const [upd] = await tx.update(p).set({ stockQty: sql`${p.stockQty} + ${l.qty}` }).where(eq(p.id, l.productId)).returning({ stockQty: p.stockQty })
      await tx.insert(schema.stockMovements).values({
        productId: l.productId, type: STOCK_MOVEMENT.SALE_CANCEL, qtyChange: l.qty, qtyAfter: upd!.stockQty,
        refType: 'invoice', refId: id, note: `Huỷ ${row.code}`, createdBy: actor.userId,
      })
    }

    // Bút toán âm cho từng khoản đã thu — ghi vào phiên két ĐANG MỞ
    const paid = await tx.select({ method: ct.method, amount: ct.amount }).from(ct)
      .where(and(eq(ct.refType, 'invoice'), eq(ct.refId, id), eq(ct.type, CASH_TX.SALE)))
    if (paid.length) {
      const cashSessionId = await openSessionId(tx, actor)
      await tx.insert(ct).values(paid.map(x => ({
        cashSessionId, type: CASH_TX.SALE_REFUND, method: x.method, amount: -x.amount,
        refType: 'invoice', refId: id, note: `Huỷ ${row.code}`, createdBy: actor.userId,
      })))
    }

    await insertAudit(tx, actor.ip, {
      userId: actor.userId, action: 'SaleCancel', entity: 'invoices', entityId: row.code,
      oldValues: { status: 'completed' }, newValues: { status: 'cancelled', reason, total: row.total },
    })
  })
  return getSale(db, id, actor)
}

// ======================= ĐỌC =======================

const listColumns = {
  id: inv.id, code: inv.code, createdAt: inv.createdAt, businessDate: inv.businessDate, total: inv.total,
  cashAmount: inv.cashAmount, transferAmount: inv.transferAmount, debtAmount: inv.debtAmount, status: inv.status,
  createdBy: inv.createdBy, createdByName: creator.displayName,
  itemCount: sql<number>`(select coalesce(sum(l.quantity), 0)::int from invoice_lines l where l.invoice_id = ${inv.id})`,
}

/** Danh sách — Người bán: CHỈ hoá đơn của mình, CHỈ hôm nay (BE/api.md §5). */
export async function listSales(db: Exec, q: SaleListQuery, actor: Actor): Promise<SalePage> {
  const date = actor.isOwner ? (q.date ?? businessDate()) : businessDate()
  const conds: SQL[] = [eq(inv.businessDate, date)]
  if (!actor.isOwner) conds.push(eq(inv.createdBy, actor.userId))
  else if (q.createdBy) conds.push(eq(inv.createdBy, q.createdBy))
  const base = and(...conds)
  const where = q.status === 'all' ? base : and(base, eq(inv.status, q.status === 'cancelled' ? DOC_STATUS.CANCELLED : DOC_STATUS.COMPLETED))

  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(inv).where(where) as [{ total: number }]
  const [summary] = await db.select({
    count: sql<number>`count(*)::int`,
    total: sql<number>`coalesce(sum(${inv.total}), 0)::bigint`,
    cash: sql<number>`coalesce(sum(${inv.cashAmount}), 0)::bigint`,
    transfer: sql<number>`coalesce(sum(${inv.transferAmount}), 0)::bigint`,
  }).from(inv).where(and(base, eq(inv.status, DOC_STATUS.COMPLETED)))
  const rows = await db.select(listColumns).from(inv).leftJoin(creator, eq(creator.userId, inv.createdBy))
    .where(where).orderBy(desc(inv.createdAt), desc(inv.id)).limit(q.pageSize).offset((q.page - 1) * q.pageSize)

  return {
    items: rows.map(r => ({ ...r, status: statusOf(r.status) })), total, page: q.page, pageSize: q.pageSize,
    summary: { count: summary!.count, total: Number(summary!.total), cash: Number(summary!.cash), transfer: Number(summary!.transfer) },
  }
}

export async function getSale(db: Exec, id: number, actor: Actor): Promise<SaleDetail> {
  const [h] = await db.select({
    ...listColumns, subtotal: inv.subtotal, discount: inv.discount, cashReceived: inv.cashReceived, changeGiven: inv.changeGiven,
    cancelReason: inv.cancelReason, cancelledAt: inv.cancelledAt, cancelledByName: canceller.displayName,
  }).from(inv).leftJoin(creator, eq(creator.userId, inv.createdBy)).leftJoin(canceller, eq(canceller.userId, inv.cancelledBy))
    .where(eq(inv.id, id)).limit(1)
  if (!h) throw appError('NOT_FOUND', 'Không có hoá đơn này')
  if (!actor.isOwner && h.createdBy !== actor.userId) throw appError('FORBIDDEN')

  const lines = await db.select({
    id: il.id, productId: il.productId, productName: il.productName, unitName: il.unitName, factor: il.factor,
    quantity: il.quantity, unitPrice: il.unitPrice, lineDiscount: il.lineDiscount, lineTotal: il.lineTotal, costPrice: il.costPrice,
    // Ghi rõ "invoice_lines.id": truy vấn không có join thì Drizzle bỏ tên bảng → "id" sẽ bị hiểu là r.id
    returnedQty: sql<number>`(select coalesce(sum(r.quantity), 0)::int from sales_return_lines r where r.invoice_line_id = invoice_lines.id)`,
    returnedProfit: sql<number>`(select coalesce(sum(r.refund_amount - r.quantity * r.factor * r.cost_price), 0)::bigint from sales_return_lines r where r.invoice_line_id = invoice_lines.id)`,
  }).from(il).where(eq(il.invoiceId, id)).orderBy(asc(il.id))

  const returns = await db.select({ id: sr.id, code: sr.code, createdAt: sr.createdAt, totalRefund: sr.totalRefund })
    .from(sr).where(eq(sr.invoiceId, id)).orderBy(asc(sr.id))
  const returnedTotal = returns.reduce((s, r) => s + r.totalRefund, 0)

  // Lãi gộp (BR13) — chỉ Chủ; trừ phần lãi của hàng khách đã trả
  const grossProfit = actor.isOwner
    ? lines.reduce((s, l) => s + l.lineTotal - l.quantity * l.factor * l.costPrice - Number(l.returnedProfit), 0) - h.discount
    : undefined
  return {
    ...h, status: statusOf(h.status), returns, returnedTotal,
    lines: lines.map(({ costPrice: _c, returnedProfit: _r, ...rest }) => rest),
    ...(grossProfit !== undefined ? { grossProfit: vnd(grossProfit) as Vnd } : {}),
  }
}
