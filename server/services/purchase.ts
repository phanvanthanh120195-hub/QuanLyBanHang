/**
 * Nhập hàng & nhà cung cấp — docs/BE/nghiep-vu.md §3, BE/api.md §4.
 * Mỗi phiếu nhập: cộng tồn (đơn vị gốc), tính lại giá vốn bình quân (BR07), ghi sổ kho, ghi sổ quỹ — 1 transaction.
 */
import { aliasedTable, and, asc, desc, eq, gte, inArray, lt, sql, type SQL } from 'drizzle-orm'
import { newAverageCost } from '#shared/core/cost'
import { CASH_METHOD, CASH_TX, DOC_STATUS, STOCK_MOVEMENT } from '#shared/core/enums'
import { sum, times, vnd, type Vnd } from '#shared/core/money'
import type {
  PurchaseCreateInput, PurchaseListQuery, SupplierCreateInput, SupplierUpdateInput,
} from '#shared/schemas/purchase'
import type { Paged } from '#shared/types/catalog'
import type {
  PurchaseCreated, PurchaseDetail, PurchaseListItem, StockChange, SupplierDto,
} from '#shared/types/purchase'
import { schema, type Db } from '../utils/db'
import { insertAudit } from '../utils/audit'
import { appError } from '../utils/errors'
import { uniqueViolation } from '../utils/pg'
import { nextCode } from '../utils/sequences'
import type { Actor } from './catalog'

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Exec = Db | Tx

const s = schema.suppliers
const pr = schema.purchaseReceipts
const prl = schema.purchaseReceiptLines
const p = schema.products
const pu = schema.productUnits
const up = schema.userProfiles
const TZ = 'Asia/Ho_Chi_Minh'
const nowIso = () => new Date().toISOString()
const statusOf = (n: number): 'cancelled' | 'completed' => (n === DOC_STATUS.CANCELLED ? 'cancelled' : 'completed')

// ======================= NHÀ CUNG CẤP =======================

export async function listSuppliers(db: Exec): Promise<SupplierDto[]> {
  return db.select({
    id: s.id, code: s.code, name: s.name, phone: s.phone, email: s.email,
    address: s.address, province: s.province, ward: s.ward, note: s.note, isActive: s.isActive,
    receiptCount: sql<number>`(select count(*)::int from purchase_receipts r where r.supplier_id = ${s.id} and r.status = 1)`,
  }).from(s).orderBy(desc(s.isActive), asc(s.name))
}

/** Trùng mã NCC (ux_suppliers_code, không phân biệt hoa/thường) → thông báo dễ hiểu */
function supplierCodeTaken(e: unknown): never {
  if (uniqueViolation(e)?.includes('code')) throw appError('BUSINESS_RULE', 'Mã nhà cung cấp đã tồn tại', { code: 'Mã này đã được dùng' })
  throw e
}

export async function createSupplier(db: Db, input: SupplierCreateInput, actor: Actor): Promise<SupplierDto> {
  return db.transaction(async (tx) => {
    const code = input.code || await nextCode(tx, 'NCC')
    const [row] = await tx.insert(s).values({
      code, name: input.name, phone: input.phone ?? null, email: input.email ?? null,
      address: input.address ?? null, province: input.province ?? null, ward: input.ward ?? null, note: input.note ?? null,
    }).returning()
    await insertAudit(tx, actor.ip, { userId: actor.userId, action: 'SupplierCreate', entity: 'suppliers', entityId: String(row!.id), newValues: { code, name: row!.name } })
    return { ...row!, receiptCount: 0 }
  }).catch(supplierCodeTaken)
}

export async function updateSupplier(db: Db, id: number, rawInput: SupplierUpdateInput, actor: Actor): Promise<SupplierDto> {
  // Xoá trắng ô mã khi sửa = giữ mã cũ (mã là bắt buộc)
  const { code, ...rest } = rawInput
  const input: Omit<SupplierUpdateInput, 'code'> & { code?: string } = code ? { ...rest, code } : rest
  if (!Object.keys(input).length) throw appError('VALIDATION_ERROR', 'Không có gì để cập nhật')
  return db.transaction(async (tx) => {
    const [old] = await tx.select().from(s).where(eq(s.id, id)).for('update')
    if (!old) throw appError('NOT_FOUND', 'Không có nhà cung cấp này')
    const [row] = await tx.update(s).set(input).where(eq(s.id, id)).returning()
    const keys = Object.keys(input) as (keyof SupplierUpdateInput)[]
    await insertAudit(tx, actor.ip, {
      userId: actor.userId, action: 'SupplierUpdate', entity: 'suppliers', entityId: String(id),
      oldValues: Object.fromEntries(keys.map(k => [k, old[k]])), newValues: input,
    })
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(pr).where(and(eq(pr.supplierId, id), eq(pr.status, DOC_STATUS.COMPLETED))) as [{ n: number }]
    return { ...row!, receiptCount: n }
  }).catch(supplierCodeTaken)
}

// ======================= PHIẾU NHẬP — ĐỌC =======================

const creator = aliasedTable(up, 'creator')
const canceller = aliasedTable(up, 'canceller')

const headerColumns = {
  id: pr.id, code: pr.code, supplierId: pr.supplierId, supplierName: s.name, receivedAt: pr.receivedAt,
  totalAmount: pr.totalAmount, paidAmount: pr.paidAmount, status: pr.status, createdByName: creator.displayName,
  lineCount: sql<number>`(select count(*)::int from purchase_receipt_lines l where l.receipt_id = ${pr.id})`,
}

export async function listPurchases(db: Exec, q: PurchaseListQuery): Promise<Paged<PurchaseListItem>> {
  const conds: SQL[] = []
  // Ngày lọc theo giờ Việt Nam: [from 00:00, to + 1 ngày 00:00)
  if (q.from) conds.push(gte(pr.receivedAt, sql`((${q.from})::date)::timestamp at time zone ${TZ}`))
  if (q.to) conds.push(lt(pr.receivedAt, sql`((${q.to})::date + 1)::timestamp at time zone ${TZ}`))
  if (q.supplierId) conds.push(eq(pr.supplierId, q.supplierId))
  if (q.status === 'completed') conds.push(eq(pr.status, DOC_STATUS.COMPLETED))
  if (q.status === 'cancelled') conds.push(eq(pr.status, DOC_STATUS.CANCELLED))
  const where = conds.length ? and(...conds) : undefined

  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(pr).where(where) as [{ total: number }]
  const rows = await db.select(headerColumns)
    .from(pr).leftJoin(s, eq(s.id, pr.supplierId)).leftJoin(creator, eq(creator.userId, pr.createdBy))
    .where(where).orderBy(desc(pr.receivedAt), desc(pr.id))
    .limit(q.pageSize).offset((q.page - 1) * q.pageSize)
  return { items: rows.map(r => ({ ...r, status: statusOf(r.status) })), total, page: q.page, pageSize: q.pageSize }
}

export async function getPurchase(db: Exec, id: number): Promise<PurchaseDetail> {
  const [h] = await db.select({
    ...headerColumns, note: pr.note, cancelReason: pr.cancelReason, cancelledAt: pr.cancelledAt,
    cancelledByName: canceller.displayName, createdAt: pr.createdAt,
  })
    .from(pr).leftJoin(s, eq(s.id, pr.supplierId))
    .leftJoin(creator, eq(creator.userId, pr.createdBy)).leftJoin(canceller, eq(canceller.userId, pr.cancelledBy))
    .where(eq(pr.id, id)).limit(1)
  if (!h) throw appError('NOT_FOUND', 'Không có phiếu nhập này')

  const lines = await db.select({
    id: prl.id, productId: prl.productId, productName: p.name, baseUnit: p.baseUnit, unitName: prl.unitName,
    factor: prl.factor, quantity: prl.quantity, unitCost: prl.unitCost, lineTotal: prl.lineTotal, expiryDate: prl.expiryDate,
  }).from(prl).innerJoin(p, eq(p.id, prl.productId)).where(eq(prl.receiptId, id)).orderBy(asc(prl.id))

  return { ...h, status: statusOf(h.status), lines }
}

// ======================= PHIẾU NHẬP — GHI =======================

export async function createPurchase(db: Db, input: PurchaseCreateInput, actor: Actor): Promise<PurchaseCreated> {
  return db.transaction(async (tx) => {
    if (input.supplierId) {
      const [sup] = await tx.select({ isActive: s.isActive }).from(s).where(eq(s.id, input.supplierId))
      if (!sup) throw appError('BUSINESS_RULE', 'Nhà cung cấp không tồn tại')
      if (!sup.isActive) throw appError('BUSINESS_RULE', 'Nhà cung cấp đã ngừng giao dịch')
    }

    // --- Kiểm tra sản phẩm & đơn vị
    const productIds = [...new Set(input.lines.map(l => l.productId))]
    const products = new Map((await tx.select({ id: p.id, name: p.name, baseUnit: p.baseUnit, isActive: p.isActive })
      .from(p).where(inArray(p.id, productIds))).map(x => [x.id, x]))
    const unitIds = input.lines.map(l => l.unitId).filter((x): x is number => x !== null)
    const units = new Map(unitIds.length
      ? (await tx.select({ id: pu.id, productId: pu.productId, unitName: pu.unitName, factor: pu.factor, isActive: pu.isActive })
          .from(pu).where(inArray(pu.id, unitIds))).map(x => [x.id, x])
      : [])

    const lines = input.lines.map((l, i) => {
      const prod = products.get(l.productId)
      if (!prod) throw appError('BUSINESS_RULE', `Dòng ${i + 1}: sản phẩm không tồn tại`)
      if (!prod.isActive) throw appError('BUSINESS_RULE', `Dòng ${i + 1}: "${prod.name}" đã ngừng bán — bật lại trước khi nhập`)
      let unitName = prod.baseUnit
      let factor = 1
      if (l.unitId !== null) {
        const u = units.get(l.unitId)
        if (!u || u.productId !== l.productId || !u.isActive) throw appError('BUSINESS_RULE', `Dòng ${i + 1}: đơn vị không thuộc "${prod.name}"`)
        unitName = u.unitName
        factor = u.factor
      }
      const lineTotal = times(vnd(l.unitCost), l.quantity)
      return { ...l, prod, unitName, factor, baseQty: l.quantity * factor, lineTotal }
    })

    const totalAmount = sum(...lines.map(l => l.lineTotal))
    if (input.paidAmount > totalAmount) throw appError('BUSINESS_RULE', 'Số tiền đã trả lớn hơn tổng tiền hàng')

    // --- Phiếu
    const code = await nextCode(tx, 'PN')
    const [rec] = await tx.insert(pr).values({
      code, supplierId: input.supplierId ?? null, receivedAt: input.receivedAt ?? nowIso(),
      totalAmount, paidAmount: input.paidAmount, note: input.note ?? null, createdBy: actor.userId,
    }).returning({ id: pr.id })
    const receiptId = rec!.id

    await tx.insert(prl).values(lines.map(l => ({
      receiptId, productId: l.productId, unitName: l.unitName, factor: l.factor, quantity: l.quantity,
      unitCost: l.unitCost, lineTotal: l.lineTotal, expiryDate: l.expiryDate ?? null,
    })))

    // --- Tồn kho + giá vốn: gộp theo sản phẩm, khoá dòng theo product_id tăng dần (tránh deadlock)
    const byProduct = new Map<number, { qty: number; cost: Vnd }>()
    for (const l of lines) {
      const cur = byProduct.get(l.productId) ?? { qty: 0, cost: vnd(0) }
      byProduct.set(l.productId, { qty: cur.qty + l.baseQty, cost: sum(cur.cost, l.lineTotal) })
    }
    const stockChanges: StockChange[] = []
    for (const productId of [...byProduct.keys()].sort((a, b) => a - b)) {
      const { qty, cost } = byProduct.get(productId)!
      const [cur] = await tx.select({ stockQty: p.stockQty, costPrice: p.costPrice }).from(p).where(eq(p.id, productId)).for('update')
      const newCost = newAverageCost(cur!.stockQty, vnd(cur!.costPrice), qty, cost)
      const qtyAfter = cur!.stockQty + qty
      await tx.update(p).set({ stockQty: qtyAfter, costPrice: newCost, updatedAt: nowIso() }).where(eq(p.id, productId))
      await tx.insert(schema.stockMovements).values({
        productId, type: STOCK_MOVEMENT.PURCHASE, qtyChange: qty, qtyAfter,
        refType: 'purchase', refId: receiptId, createdBy: actor.userId,
      })
      const prod = products.get(productId)!
      stockChanges.push({
        productId, productName: prod.name, baseUnit: prod.baseUnit, qtyChange: qty,
        qtyBefore: cur!.stockQty, qtyAfter, costBefore: cur!.costPrice, newCostPrice: newCost,
      })
    }

    // --- Sổ quỹ: tiền trả NCC (ra quỹ → số âm)
    if (input.paidAmount > 0) {
      await tx.insert(schema.cashTransactions).values({
        type: CASH_TX.PAY_SUPPLIER, method: CASH_METHOD.CASH, amount: -input.paidAmount,
        refType: 'purchase', refId: receiptId, note: `Trả NCC phiếu ${code}`, createdBy: actor.userId,
      })
    }

    await insertAudit(tx, actor.ip, {
      userId: actor.userId, action: 'PurchaseCreate', entity: 'purchase_receipts', entityId: code,
      newValues: { totalAmount, paidAmount: input.paidAmount, lines: lines.length },
    })
    return { id: receiptId, code, totalAmount, stockChanges }
  }).catch((e) => {
    if (uniqueViolation(e) !== null) throw appError('BUSINESS_RULE', 'Trùng mã phiếu, thử lại')
    throw e
  })
}

/**
 * Huỷ phiếu nhập (chỉ Chủ, bắt buộc lý do) — nghiep-vu.md §3.2
 * Trừ lại tồn (có thể âm). KHÔNG tính ngược giá vốn (lần nhập sau sẽ kéo về đúng).
 */
export async function cancelPurchase(db: Db, id: number, reason: string, actor: Actor): Promise<PurchaseDetail> {
  await db.transaction(async (tx) => {
    const [rec] = await tx.update(pr).set({
      status: DOC_STATUS.CANCELLED, cancelledAt: nowIso(), cancelledBy: actor.userId, cancelReason: reason,
    }).where(and(eq(pr.id, id), eq(pr.status, DOC_STATUS.COMPLETED))).returning()
    if (!rec) {
      const [exists] = await tx.select({ id: pr.id }).from(pr).where(eq(pr.id, id))
      throw exists ? appError('ALREADY_CANCELLED', 'Phiếu nhập này đã huỷ trước đó') : appError('NOT_FOUND', 'Không có phiếu nhập này')
    }

    const lines = await tx.select({ productId: prl.productId, qty: sql<number>`sum(${prl.quantity} * ${prl.factor})::int` })
      .from(prl).where(eq(prl.receiptId, id)).groupBy(prl.productId).orderBy(asc(prl.productId))
    for (const l of lines) {
      // Không cho tồn âm: hàng của phiếu này đã bán bớt thì không huỷ được
      const [upd] = await tx.update(p).set({ stockQty: sql`${p.stockQty} - ${l.qty}`, updatedAt: nowIso() })
        .where(and(eq(p.id, l.productId), gte(p.stockQty, l.qty))).returning({ stockQty: p.stockQty })
      if (!upd) {
        const [cur] = await tx.select({ name: p.name, stockQty: p.stockQty, baseUnit: p.baseUnit }).from(p).where(eq(p.id, l.productId))
        throw appError('BUSINESS_RULE',
          `Không huỷ được: "${cur?.name}" chỉ còn ${cur?.stockQty ?? 0} ${cur?.baseUnit ?? ''}, phiếu này đã nhập ${l.qty} (đã bán bớt)`)
      }
      await tx.insert(schema.stockMovements).values({
        productId: l.productId, type: STOCK_MOVEMENT.PURCHASE_CANCEL, qtyChange: -l.qty, qtyAfter: upd!.stockQty,
        refType: 'purchase', refId: id, note: `Huỷ phiếu ${rec.code}`, createdBy: actor.userId,
      })
    }

    if (rec.paidAmount > 0) {
      await tx.insert(schema.cashTransactions).values({
        type: CASH_TX.SUPPLIER_REFUND, method: CASH_METHOD.CASH, amount: rec.paidAmount,
        refType: 'purchase', refId: id, note: `NCC hoàn tiền phiếu ${rec.code}`, createdBy: actor.userId,
      })
    }

    await insertAudit(tx, actor.ip, {
      userId: actor.userId, action: 'PurchaseCancel', entity: 'purchase_receipts', entityId: rec.code,
      oldValues: { status: 'completed' }, newValues: { status: 'cancelled', reason },
    })
  })
  return getPurchase(db, id)
}
