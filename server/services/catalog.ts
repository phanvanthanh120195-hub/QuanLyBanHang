/**
 * Hàng hoá: danh mục, sản phẩm, đơn vị quy đổi, lịch sử giá, nhập Excel, catalog cho POS.
 * Quy tắc: docs/BE/nghiep-vu.md, BR05–BR08. API: docs/BE/api.md §3.
 */
import { and, asc, desc, eq, ilike, inArray, ne, or, sql, type SQL } from 'drizzle-orm'
import { normalize } from '#shared/core/text'
import type {
  CategoryCreateInput, CategoryUpdateInput, ImportRow, ProductCreateInput,
  ProductListQuery, ProductUpdateInput, UnitInput,
} from '#shared/schemas/catalog'
import type {
  CategoryDto, ImportResult, Paged, PosCatalog, ProductDetail, ProductListItem, ProductUnitDto,
} from '#shared/types/catalog'
import { schema, type Db } from '../utils/db'
import { insertAudit } from '../utils/audit'
import { appError } from '../utils/errors'
import { checkViolation, uniqueViolation } from '../utils/pg'
import { nextCode } from '../utils/sequences'
import { STOCK_MOVEMENT } from '#shared/core/enums'

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Exec = Db | Tx

/** Người thực hiện (lấy từ phiên đăng nhập) */
export interface Actor { userId: string; isOwner: boolean; ip: string | null }

const p = schema.products
const u = schema.productUnits
const c = schema.categories
const nowIso = () => new Date().toISOString()
const searchTextOf = (name: string, code: string, barcode?: string | null) => normalize(`${name} ${code} ${barcode ?? ''}`)

// ===== Lỗi DB → thông báo dễ hiểu =====
function friendly(e: unknown): never {
  const cn = uniqueViolation(e)
  if (cn !== null) {
    if (cn.includes('code')) throw appError('BUSINESS_RULE', 'Mã sản phẩm đã tồn tại')
    if (cn.includes('barcode')) throw appError('BUSINESS_RULE', 'Mã vạch đã được dùng cho sản phẩm khác')
    if (cn.includes('unit_name')) throw appError('BUSINESS_RULE', 'Đơn vị quy đổi bị trùng')
    if (cn.includes('categories_name')) throw appError('BUSINESS_RULE', 'Danh mục này đã có')
    throw appError('BUSINESS_RULE', 'Dữ liệu bị trùng')
  }
  if (checkViolation(e)) throw appError('BUSINESS_RULE', 'Dữ liệu không hợp lệ')
  throw e
}

function messageOf(e: unknown): string {
  const data = (e as { data?: { message?: string } }).data
  if (data?.message) return data.message
  try { friendly(e) } catch (x) { const m = (x as { data?: { message?: string } }).data?.message; if (m) return m }
  return 'Lỗi không xác định'
}

// ======================= DANH MỤC =======================

export async function listCategories(db: Exec): Promise<CategoryDto[]> {
  return db.select({
    id: c.id, name: c.name, sortOrder: c.sortOrder, isActive: c.isActive,
    productCount: sql<number>`(select count(*)::int from products pr where pr.category_id = ${c.id} and pr.is_active)`,
  }).from(c).orderBy(asc(c.sortOrder), asc(c.name))
}

export async function createCategory(db: Db, input: CategoryCreateInput, actor: Actor): Promise<CategoryDto> {
  return db.transaction(async (tx) => {
    const sortOrder = input.sortOrder
      ?? (await tx.select({ m: sql<number>`coalesce(max(${c.sortOrder}), 0)::int` }).from(c))[0]!.m + 1
    const [row] = await tx.insert(c).values({ name: input.name, sortOrder }).returning()
    await insertAudit(tx, actor.ip, { userId: actor.userId, action: 'CategoryCreate', entity: 'categories', entityId: String(row!.id), newValues: { name: row!.name } })
    return { ...row!, productCount: 0 }
  }).catch(friendly)
}

export async function updateCategory(db: Db, id: number, input: CategoryUpdateInput, actor: Actor): Promise<CategoryDto> {
  return db.transaction(async (tx) => {
    const [old] = await tx.select().from(c).where(eq(c.id, id)).for('update')
    if (!old) throw appError('NOT_FOUND', 'Không có danh mục này')
    const [row] = await tx.update(c).set(input).where(eq(c.id, id)).returning()
    const keys = Object.keys(input) as (keyof CategoryUpdateInput)[]
    await insertAudit(tx, actor.ip, {
      userId: actor.userId, action: 'CategoryUpdate', entity: 'categories', entityId: String(id),
      oldValues: Object.fromEntries(keys.map(k => [k, old[k]])), newValues: input,
    })
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(p).where(and(eq(p.categoryId, id), eq(p.isActive, true))) as [{ n: number }]
    return { ...row!, productCount: n }
  }).catch(friendly)
}

// ======================= SẢN PHẨM — ĐỌC =======================

const listColumns = {
  id: p.id, code: p.code, name: p.name, categoryId: p.categoryId, categoryName: c.name,
  baseUnit: p.baseUnit, barcode: p.barcode, salePrice: p.salePrice, costPrice: p.costPrice,
  stockQty: p.stockQty, minStock: p.minStock, maxStock: p.maxStock, isQuickPick: p.isQuickPick, isActive: p.isActive,
  trackExpiry: p.trackExpiry, brand: p.brand, location: p.location, weight: p.weight, imageVersion: p.imageVersion,
}

function hideCost<T extends { costPrice?: number }>(row: T, isOwner: boolean): T {
  if (isOwner) return row
  const { costPrice: _hidden, ...rest } = row
  return rest as T
}

export async function listProducts(db: Exec, q: ProductListQuery, isOwner: boolean): Promise<Paged<ProductListItem>> {
  const conds: SQL[] = []
  if (q.status === 'active') conds.push(eq(p.isActive, true))
  if (q.status === 'inactive') conds.push(eq(p.isActive, false))
  if (q.categoryId) conds.push(eq(p.categoryId, q.categoryId))
  if (q.lowStock === 'true') conds.push(sql`${p.stockQty} <= ${p.minStock}`)
  if (q.search) {
    const s = normalize(q.search).replace(/[\\%_]/g, '\\$&')
    conds.push(or(
      ilike(p.searchText, `%${s}%`),
      eq(p.barcode, q.search),
      sql`exists (select 1 from product_units pu where pu.product_id = ${p.id} and pu.barcode = ${q.search})`,
    )!)
  }
  const where = conds.length ? and(...conds) : undefined

  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(p).where(where) as [{ total: number }]
  const rows = await db.select({
    ...listColumns,
    unitCount: sql<number>`(select count(*)::int from product_units pu where pu.product_id = ${p.id} and pu.is_active)`,
  })
    .from(p).leftJoin(c, eq(c.id, p.categoryId))
    .where(where)
    .orderBy(asc(p.name), asc(p.id))
    .limit(q.pageSize).offset((q.page - 1) * q.pageSize)

  return { items: rows.map(r => hideCost(r, isOwner)), total, page: q.page, pageSize: q.pageSize }
}

async function activeUnits(db: Exec, productId: number): Promise<ProductUnitDto[]> {
  return db.select({ id: u.id, unitName: u.unitName, factor: u.factor, barcode: u.barcode, salePrice: u.salePrice })
    .from(u).where(and(eq(u.productId, productId), eq(u.isActive, true))).orderBy(asc(u.factor))
}

export async function getProduct(db: Exec, id: number, isOwner: boolean): Promise<ProductDetail> {
  const [row] = await db.select({ ...listColumns, version: p.version, updatedAt: p.updatedAt })
    .from(p).leftJoin(c, eq(c.id, p.categoryId)).where(eq(p.id, id)).limit(1)
  if (!row) throw appError('NOT_FOUND', 'Không có sản phẩm này')

  const units = await activeUnits(db, id)
  let lastPurchase: ProductDetail['lastPurchase'] = undefined
  if (isOwner) {
    const prl = schema.purchaseReceiptLines
    const pr = schema.purchaseReceipts
    const [lp] = await db.select({ unitName: prl.unitName, unitCost: prl.unitCost, receivedAt: pr.receivedAt })
      .from(prl).innerJoin(pr, eq(pr.id, prl.receiptId))
      .where(and(eq(prl.productId, id), eq(pr.status, 1)))
      .orderBy(desc(pr.receivedAt)).limit(1)
    lastPurchase = lp ?? null
  }
  return { ...hideCost(row, isOwner), units, ...(isOwner ? { lastPurchase } : {}) }
}

// ======================= SẢN PHẨM — GHI =======================

/** Mã vạch không được trùng GIỮA sản phẩm và đơn vị quy đổi (DB không ràng buộc chéo 2 bảng được). */
async function assertBarcodesFree(tx: Exec, codes: (string | null | undefined)[], exceptProductId?: number) {
  const list = codes.filter((x): x is string => !!x)
  const dup = list.find((x, i) => list.indexOf(x) !== i)
  if (dup) throw appError('BUSINESS_RULE', `Mã vạch ${dup} bị nhập trùng`)
  if (!list.length) return

  const inProducts = await tx.select({ code: p.barcode, name: p.name }).from(p)
    .where(and(inArray(p.barcode, list), exceptProductId ? ne(p.id, exceptProductId) : undefined)).limit(1)
  const inUnits = await tx.select({ code: u.barcode, name: p.name }).from(u).innerJoin(p, eq(p.id, u.productId))
    .where(and(inArray(u.barcode, list), exceptProductId ? ne(u.productId, exceptProductId) : undefined)).limit(1)
  const hit = inProducts[0] ?? inUnits[0]
  if (hit) throw appError('BUSINESS_RULE', `Mã vạch ${hit.code} đã dùng cho "${hit.name}"`)
}

async function addPriceHistory(tx: Tx, actor: Actor, productId: number, salePrice: number, productUnitId: number | null = null) {
  await tx.insert(schema.priceHistory).values({ productId, productUnitId, salePrice, createdBy: actor.userId })
}

interface NewProductFields {
  code?: string | null
  name: string
  categoryId?: number | null
  baseUnit: string
  barcode?: string | null
  salePrice: number
  minStock?: number
  maxStock?: number | null
  brand?: string | null
  location?: string | null
  weight?: string | null
  trackExpiry?: boolean
  isQuickPick?: boolean
  units?: UnitInput[]
  openingStock?: number
  costPrice?: number
}

/** Thêm 1 sản phẩm (dùng chung cho form và nhập Excel). Gọi trong transaction. */
async function insertProduct(tx: Tx, f: NewProductFields, actor: Actor): Promise<number> {
  await assertBarcodesFree(tx, [f.barcode, ...(f.units ?? []).map(x => x.barcode)])
  const code = f.code || await nextCode(tx, 'SP')
  const opening = f.openingStock ?? 0

  const [row] = await tx.insert(p).values({
    code, name: f.name, categoryId: f.categoryId ?? null, baseUnit: f.baseUnit, barcode: f.barcode ?? null,
    salePrice: f.salePrice, costPrice: f.costPrice ?? 0, stockQty: opening, minStock: f.minStock ?? 0,
    maxStock: f.maxStock ?? null, brand: f.brand ?? null, location: f.location ?? null, weight: f.weight ?? null,
    trackExpiry: f.trackExpiry ?? false, isQuickPick: f.isQuickPick ?? false,
    searchText: searchTextOf(f.name, code, f.barcode),
  }).returning({ id: p.id })
  const productId = row!.id

  await addPriceHistory(tx, actor, productId, f.salePrice)
  for (const unit of f.units ?? []) {
    const [ins] = await tx.insert(u).values({
      productId, unitName: unit.unitName, factor: unit.factor, barcode: unit.barcode ?? null, salePrice: unit.salePrice ?? null,
    }).returning({ id: u.id })
    if (unit.salePrice != null) await addPriceHistory(tx, actor, productId, unit.salePrice, ins!.id)
  }

  if (opening > 0) {
    await tx.insert(schema.stockMovements).values({
      productId, type: STOCK_MOVEMENT.STOCKTAKE, qtyChange: opening, qtyAfter: opening,
      refType: 'opening', note: 'Tồn đầu kỳ', createdBy: actor.userId,
    })
  }

  await insertAudit(tx, actor.ip, {
    userId: actor.userId, action: 'ProductCreate', entity: 'products', entityId: String(productId),
    newValues: { code, name: f.name, salePrice: f.salePrice, openingStock: opening, units: f.units?.length ?? 0 },
  })
  return productId
}

export async function createProduct(db: Db, input: ProductCreateInput, actor: Actor): Promise<ProductDetail> {
  const id = await db.transaction(tx => insertProduct(tx, input, actor)).catch(friendly)
  return getProduct(db, id, actor.isOwner)
}

/** Đồng bộ đơn vị quy đổi: sửa / thêm / ẩn (không xoá cứng — lịch sử giá tham chiếu tới). */
async function syncUnits(tx: Tx, productId: number, input: UnitInput[], actor: Actor) {
  const existing = await tx.select().from(u).where(eq(u.productId, productId))
  const byId = new Map(existing.map(x => [x.id, x]))
  const byName = new Map(existing.map(x => [x.unitName.toLowerCase(), x]))

  for (const unit of input) {
    if (unit.id && !byId.has(unit.id)) throw appError('BUSINESS_RULE', 'Đơn vị quy đổi không thuộc sản phẩm này')
  }
  const keepIds = new Set<number>()
  const plan = input.map((unit) => {
    const target = unit.id ? byId.get(unit.id)! : byName.get(unit.unitName.toLowerCase())   // trùng tên đơn vị đã ẩn → bật lại
    if (target) keepIds.add(target.id)
    return { unit, target }
  })

  // 1) Ẩn đơn vị bị bỏ (gỡ mã vạch để có thể dùng lại)
  for (const old of existing) {
    if (old.isActive && !keepIds.has(old.id)) {
      await tx.update(u).set({ isActive: false, barcode: null }).where(eq(u.id, old.id))
    }
  }
  // 2) Sửa / bật lại; 3) thêm mới
  for (const { unit, target } of plan) {
    const salePrice = unit.salePrice ?? null
    if (target) {
      await tx.update(u).set({
        unitName: unit.unitName, factor: unit.factor, barcode: unit.barcode ?? null, salePrice, isActive: true,
      }).where(eq(u.id, target.id))
      if (salePrice != null && salePrice !== target.salePrice) await addPriceHistory(tx, actor, productId, salePrice, target.id)
    } else {
      const [ins] = await tx.insert(u).values({
        productId, unitName: unit.unitName, factor: unit.factor, barcode: unit.barcode ?? null, salePrice,
      }).returning({ id: u.id })
      if (salePrice != null) await addPriceHistory(tx, actor, productId, salePrice, ins!.id)
    }
  }
}

export async function updateProduct(db: Db, id: number, input: ProductUpdateInput, actor: Actor): Promise<ProductDetail> {
  await db.transaction(async (tx) => {
    const [old] = await tx.select().from(p).where(eq(p.id, id)).for('update')
    if (!old) throw appError('NOT_FOUND', 'Không có sản phẩm này')
    if (old.version !== input.version) throw appError('VERSION_CONFLICT')

    const baseUnit = input.baseUnit ?? old.baseUnit
    if (input.units?.some(x => x.unitName.trim().toLowerCase() === baseUnit.trim().toLowerCase())) {
      throw appError('BUSINESS_RULE', 'Đơn vị quy đổi trùng với đơn vị gốc')
    }
    const barcode = input.barcode !== undefined ? input.barcode : old.barcode
    await assertBarcodesFree(tx, [barcode, ...(input.units ?? []).map(x => x.barcode)], id)

    const { version: _v, units, ...fields } = input
    const code = fields.code || old.code              // không cho xoá mã (để trống = giữ mã cũ)
    const name = fields.name ?? old.name
    await tx.update(p).set({
      ...fields,
      code,
      barcode,
      searchText: searchTextOf(name, code, barcode),
      version: old.version + 1,
      updatedAt: nowIso(),
    }).where(eq(p.id, id))

    if (fields.salePrice !== undefined && fields.salePrice !== old.salePrice) {
      await addPriceHistory(tx, actor, id, fields.salePrice)
    }
    if (units) await syncUnits(tx, id, units, actor)

    const changed = (Object.keys(fields) as (keyof typeof fields)[]).filter(k => fields[k] !== (old as Record<string, unknown>)[k])
    await insertAudit(tx, actor.ip, {
      userId: actor.userId, action: 'ProductUpdate', entity: 'products', entityId: String(id),
      oldValues: Object.fromEntries(changed.map(k => [k, (old as Record<string, unknown>)[k]])),
      newValues: { ...Object.fromEntries(changed.map(k => [k, fields[k]])), ...(units ? { units: units.length } : {}) },
    })
  }).catch(friendly)
  return getProduct(db, id, actor.isOwner)
}

// ======================= NHẬP TỪ EXCEL =======================

export async function importProducts(db: Db, rows: ImportRow[], actor: Actor): Promise<ImportResult> {
  const result: ImportResult = { created: 0, updated: 0, errors: [] }

  await db.transaction(async (tx) => {
    // Danh mục: tạo trước (ngoài savepoint từng dòng) để dòng lỗi không làm mất danh mục của dòng khác
    const cats = new Map((await tx.select({ id: c.id, name: c.name }).from(c)).map(x => [x.name.toLowerCase(), x.id]))
    for (const name of new Set(rows.map(r => r.categoryName?.trim()).filter((x): x is string => !!x))) {
      if (!cats.has(name.toLowerCase())) {
        const [{ m }] = await tx.select({ m: sql<number>`coalesce(max(${c.sortOrder}), 0)::int` }).from(c) as [{ m: number }]
        const [ins] = await tx.insert(c).values({ name, sortOrder: m + 1 }).returning({ id: c.id })
        cats.set(name.toLowerCase(), ins!.id)
      }
    }

    for (const [i, row] of rows.entries()) {
      try {
        await tx.transaction(async (sp) => {      // savepoint: dòng lỗi không ảnh hưởng dòng khác
          const categoryId = row.categoryName ? cats.get(row.categoryName.trim().toLowerCase()) ?? null : null
          const [existing] = row.code ? await sp.select().from(p).where(eq(p.code, row.code)).for('update') : []
          if (existing) {
            const barcode = row.barcode !== undefined ? row.barcode : existing.barcode
            await assertBarcodesFree(sp, [barcode], existing.id)
            await sp.update(p).set({
              name: row.name, categoryId: categoryId ?? existing.categoryId, baseUnit: row.baseUnit,
              salePrice: row.salePrice, barcode, searchText: searchTextOf(row.name, existing.code, barcode),
              version: existing.version + 1, updatedAt: nowIso(),
            }).where(eq(p.id, existing.id))
            if (row.salePrice !== existing.salePrice) await addPriceHistory(sp, actor, existing.id, row.salePrice)
            result.updated++
          } else {
            await insertProduct(sp, { ...row, categoryId }, actor)
            result.created++
          }
        })
      } catch (e) {
        result.errors.push({ row: i + 1, message: messageOf(e) })
      }
    }

    await insertAudit(tx, actor.ip, {
      userId: actor.userId, action: 'ProductImport', entity: 'products',
      newValues: { rows: rows.length, created: result.created, updated: result.updated, errors: result.errors.length },
    })
  })
  return result
}

// ======================= CATALOG CHO POS =======================

export async function posCatalog(db: Exec): Promise<PosCatalog> {
  const categories = await db.select({ id: c.id, name: c.name, sortOrder: c.sortOrder })
    .from(c).where(eq(c.isActive, true)).orderBy(asc(c.sortOrder), asc(c.name))

  const products = await db.select({
    id: p.id, name: p.name, categoryId: p.categoryId, baseUnit: p.baseUnit, barcode: p.barcode,
    salePrice: p.salePrice, stockQty: p.stockQty, minStock: p.minStock, isQuickPick: p.isQuickPick, imageVersion: p.imageVersion,
  }).from(p).where(eq(p.isActive, true)).orderBy(asc(p.name))

  // Chỉ đơn vị BÁN được (có giá bán) — đơn vị chỉ dùng khi nhập hàng không hiện ở quầy
  const units = products.length
    ? await db.select({ id: u.id, productId: u.productId, unitName: u.unitName, factor: u.factor, barcode: u.barcode, salePrice: u.salePrice })
      .from(u).where(and(eq(u.isActive, true), sql`${u.salePrice} is not null`, inArray(u.productId, products.map(x => x.id))))
      .orderBy(asc(u.factor))
    : []
  const unitsBy = new Map<number, PosCatalog['products'][number]['units']>()
  for (const { productId, ...rest } of units) {
    if (!unitsBy.has(productId)) unitsBy.set(productId, [])
    unitsBy.get(productId)!.push(rest)
  }

  const [{ v }] = await db.select({ v: sql<string | null>`max(${p.updatedAt})` }).from(p) as [{ v: string | null }]
  return {
    catalogVersion: v ? new Date(v).toISOString() : new Date(0).toISOString(),
    categories,
    products: products.map(x => ({ ...x, units: unitsBy.get(x.id) ?? [] })),
  }
}
