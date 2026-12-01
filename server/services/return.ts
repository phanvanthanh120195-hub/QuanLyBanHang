/**
 * Khách trả hàng theo hoá đơn — BE/api.md §5.1.
 * 1 transaction: phiếu trả + dòng (chụp tên/giá vốn từ dòng hoá đơn) → cộng kho → bút toán hoàn tiền (−) → nhật ký.
 * Khoá dòng hoá đơn (FOR UPDATE) để 2 phiếu trả cùng lúc không vượt số đã mua.
 */
import { aliasedTable, and, asc, desc, eq, gte, inArray, lte, sql, type SQL } from 'drizzle-orm'
import { businessDate } from '#shared/core/business-date'
import { CASH_METHOD, CASH_TX, DOC_STATUS, STOCK_MOVEMENT } from '#shared/core/enums'
import { returnRefund } from '#shared/core/pricing'
import type { ReturnCreateInput, ReturnListQuery } from '#shared/schemas/return'
import type { RefundMethod, ReturnCreated, ReturnDetail, ReturnPage } from '#shared/types/return'
import { schema, type Db } from '../utils/db'
import { insertAudit } from '../utils/audit'
import { appError } from '../utils/errors'
import { uniqueViolation } from '../utils/pg'
import { nextCode } from '../utils/sequences'
import type { Actor } from './catalog'
import { openSessionId } from './sale'

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Exec = Db | Tx

const sr = schema.salesReturns
const srl = schema.salesReturnLines
const inv = schema.invoices
const il = schema.invoiceLines
const p = schema.products
const creator = aliasedTable(schema.userProfiles, 'creator')
const methodOf = (n: number): RefundMethod => (n === CASH_METHOD.TRANSFER ? 'transfer' : 'cash')

async function findByRequestId(db: Exec, requestId: string) {
  return (await db.select({ id: sr.id, code: sr.code, totalRefund: sr.totalRefund }).from(sr).where(eq(sr.requestId, requestId)).limit(1))[0]
}

// ======================= TẠO PHIẾU TRẢ =======================

export async function createReturn(db: Db, input: ReturnCreateInput, actor: Actor): Promise<ReturnCreated> {
  const dup = await findByRequestId(db, input.requestId)
  if (dup) return { ...dup, created: false }

  const ids = input.lines.map(l => l.invoiceLineId)
  if (new Set(ids).size !== ids.length) throw appError('VALIDATION_ERROR', 'Một món bị chọn 2 lần')

  try {
    return await db.transaction(async (tx) => {
      // Khoá hoá đơn: phiếu trả song song & huỷ hoá đơn song song phải xếp hàng
      const [h] = await tx.select({ id: inv.id, code: inv.code, status: inv.status, subtotal: inv.subtotal, discount: inv.discount })
        .from(inv).where(eq(inv.id, input.invoiceId)).for('update')
      if (!h) throw appError('NOT_FOUND', 'Không có hoá đơn này')
      if (h.status !== DOC_STATUS.COMPLETED) throw appError('BUSINESS_RULE', 'Hoá đơn đã huỷ — không trả hàng được')

      const invLines = new Map((await tx.select().from(il).where(eq(il.invoiceId, h.id))).map(l => [l.id, l]))
      const before = new Map((await tx.select({ id: srl.invoiceLineId, q: sql<number>`sum(${srl.quantity})::int` })
        .from(srl).where(inArray(srl.invoiceLineId, ids)).groupBy(srl.invoiceLineId)).map(r => [r.id, r.q]))

      const lines = input.lines.map((l) => {
        const src = invLines.get(l.invoiceLineId)
        if (!src) throw appError('BUSINESS_RULE', 'Món trả không thuộc hoá đơn này')
        const returnedBefore = before.get(src.id) ?? 0
        const remaining = src.quantity - returnedBefore
        if (l.quantity > remaining) {
          throw appError('BUSINESS_RULE', `"${src.productName}" chỉ còn trả được ${remaining} ${src.unitName}`)
        }
        const refundAmount = returnRefund({
          lineTotal: src.lineTotal, subtotal: h.subtotal, invoiceDiscount: h.discount,
          soldQty: src.quantity, returnedBefore, qty: l.quantity,
        })
        return { src, quantity: l.quantity, refundAmount }
      })
      const totalRefund = lines.reduce((s, l) => s + l.refundAmount, 0)
      if (totalRefund !== input.expectedRefund) {
        throw appError('BUSINESS_RULE', 'Số tiền hoàn đã thay đổi (có phiếu trả khác vừa lập) — tải lại trang', { serverRefund: String(totalRefund) })
      }

      const method = input.refundMethod === 'transfer' ? CASH_METHOD.TRANSFER : CASH_METHOD.CASH
      const cashSessionId = await openSessionId(tx, actor)
      const code = await nextCode(tx, 'TH')
      const [row] = await tx.insert(sr).values({
        code, requestId: input.requestId, invoiceId: h.id, cashSessionId, businessDate: businessDate(),
        totalRefund, refundMethod: method, reason: input.reason ?? null, createdBy: actor.userId,
      }).returning({ id: sr.id })
      const returnId = row!.id

      await tx.insert(srl).values(lines.map(l => ({
        returnId, invoiceLineId: l.src.id, productId: l.src.productId, productName: l.src.productName,
        unitName: l.src.unitName, factor: l.src.factor, quantity: l.quantity, refundAmount: l.refundAmount, costPrice: l.src.costPrice,
      })))

      // Cộng kho (đơn vị gốc) — theo product_id tăng dần, cùng thứ tự với bán hàng (tránh deadlock)
      const byProduct = new Map<number, number>()
      for (const l of lines) byProduct.set(l.src.productId, (byProduct.get(l.src.productId) ?? 0) + l.quantity * l.src.factor)
      for (const productId of [...byProduct.keys()].sort((a, b) => a - b)) {
        const qty = byProduct.get(productId)!
        const [upd] = await tx.update(p).set({ stockQty: sql`${p.stockQty} + ${qty}` }).where(eq(p.id, productId)).returning({ stockQty: p.stockQty })
        await tx.insert(schema.stockMovements).values({
          productId, type: STOCK_MOVEMENT.SALE_RETURN, qtyChange: qty, qtyAfter: upd!.stockQty,
          refType: 'sales_return', refId: returnId, note: `Trả hàng ${code} (${h.code})`, createdBy: actor.userId,
        })
      }

      // Sổ quỹ: tiền ra (−)
      if (totalRefund > 0) {
        await tx.insert(schema.cashTransactions).values({
          cashSessionId, type: CASH_TX.SALE_REFUND, method, amount: -totalRefund,
          refType: 'sales_return', refId: returnId, note: `Trả hàng ${code} (${h.code})`, createdBy: actor.userId,
        })
      }

      await insertAudit(tx, actor.ip, {
        userId: actor.userId, action: 'SaleReturn', entity: 'sales_returns', entityId: code,
        newValues: { invoice: h.code, totalRefund, method: input.refundMethod, lines: lines.map(l => ({ line: l.src.id, qty: l.quantity })) },
      })
      return { id: returnId, code, totalRefund, created: true }
    })
  } catch (e) {
    const cn = uniqueViolation(e)
    if (cn !== null && cn.includes('request_id')) {
      const again = await findByRequestId(db, input.requestId)
      if (again) return { ...again, created: false }
    }
    throw e
  }
}

// ======================= ĐỌC =======================

const listColumns = {
  id: sr.id, code: sr.code, createdAt: sr.createdAt, businessDate: sr.businessDate, invoiceId: sr.invoiceId, invoiceCode: inv.code,
  totalRefund: sr.totalRefund, refundMethod: sr.refundMethod, reason: sr.reason, createdByName: creator.displayName,
  itemCount: sql<number>`(select coalesce(sum(l.quantity), 0)::int from sales_return_lines l where l.return_id = ${sr.id})`,
}

export async function listReturns(db: Exec, q: ReturnListQuery): Promise<ReturnPage> {
  const conds: SQL[] = []
  if (q.from) conds.push(gte(sr.businessDate, q.from))
  if (q.to) conds.push(lte(sr.businessDate, q.to))
  const where = conds.length ? and(...conds) : undefined
  const [agg] = await db.select({ total: sql<number>`count(*)::int`, sum: sql<string>`coalesce(sum(${sr.totalRefund}), 0)` }).from(sr).where(where)
  const rows = await db.select(listColumns).from(sr).innerJoin(inv, eq(inv.id, sr.invoiceId)).leftJoin(creator, eq(creator.userId, sr.createdBy))
    .where(where).orderBy(desc(sr.createdAt), desc(sr.id)).limit(q.pageSize).offset((q.page - 1) * q.pageSize)
  return {
    items: rows.map(r => ({ ...r, refundMethod: methodOf(r.refundMethod) })),
    total: agg!.total, page: q.page, pageSize: q.pageSize, sumRefund: Number(agg!.sum),
  }
}

export async function getReturn(db: Exec, id: number): Promise<ReturnDetail> {
  const [h] = await db.select(listColumns).from(sr).innerJoin(inv, eq(inv.id, sr.invoiceId)).leftJoin(creator, eq(creator.userId, sr.createdBy))
    .where(eq(sr.id, id)).limit(1)
  if (!h) throw appError('NOT_FOUND', 'Không có phiếu trả hàng này')
  const lines = await db.select({
    id: srl.id, invoiceLineId: srl.invoiceLineId, productId: srl.productId, productName: srl.productName,
    unitName: srl.unitName, quantity: srl.quantity, refundAmount: srl.refundAmount,
  }).from(srl).where(eq(srl.returnId, id)).orderBy(asc(srl.id))
  return { ...h, refundMethod: methodOf(h.refundMethod), lines }
}

/** Tìm hoá đơn theo mã — chấp nhận "HD000123", "hd123", "123". */
export async function findInvoiceIdByCode(db: Exec, raw: string): Promise<number> {
  const s = raw.trim().toUpperCase()
  const digits = s.replace(/^HD/, '')
  const code = /^\d+$/.test(digits) ? `HD${digits.padStart(6, '0')}` : s
  const [row] = await db.select({ id: inv.id }).from(inv).where(eq(inv.code, code)).limit(1)
  if (!row) throw appError('NOT_FOUND', `Không có hoá đơn ${code}`)
  return row.id
}
