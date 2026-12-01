/**
 * Ảnh sản phẩm — lưu trong DB (bảng product_images), phục vụ qua /api/products/:id/image (cùng domain → CSP 'self').
 * FE nén trước (WebP/JPEG ≤ 480px). Server KHÔNG tin FE: kiểm tra kích thước + "chữ ký" đầu file đúng loại ảnh.
 */
import { eq, sql } from 'drizzle-orm'
import { PRODUCT_IMAGE_MAX_BYTES } from '#shared/schemas/catalog'
import { schema, type Db } from '../utils/db'
import { insertAudit } from '../utils/audit'
import { appError } from '../utils/errors'
import type { Actor } from './catalog'

type Exec = Pick<Db, 'select'>
type Mime = 'image/webp' | 'image/jpeg' | 'image/png'

const img = schema.productImages
const p = schema.products

/** Byte đầu file của từng loại ảnh */
function matchesMime(b: Buffer, mime: Mime): boolean {
  if (mime === 'image/jpeg') return b.length > 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF
  if (mime === 'image/png') return b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))
  return b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'
}

/** Đặt/đổi ảnh. Trả về imageVersion mới. */
export async function setProductImage(db: Db, id: number, input: { mime: Mime; data: string }, actor: Actor): Promise<number> {
  const data = Buffer.from(input.data, 'base64')
  if (!data.length || data.length > PRODUCT_IMAGE_MAX_BYTES) throw appError('VALIDATION_ERROR', 'Ảnh quá lớn (tối đa 300 KB sau khi nén)')
  if (!matchesMime(data, input.mime)) throw appError('VALIDATION_ERROR', 'File không phải ảnh hợp lệ')

  return db.transaction(async (tx) => {
    // updatedAt đổi → catalogVersion của màn hình bán hàng đổi → máy bán hàng tải ảnh mới
    const [row] = await tx.update(p).set({ imageVersion: sql`coalesce(${p.imageVersion}, 0) + 1`, updatedAt: sql`now()` })
      .where(eq(p.id, id)).returning({ imageVersion: p.imageVersion })
    if (!row) throw appError('NOT_FOUND', 'Không có sản phẩm này')
    await tx.insert(img).values({ productId: id, mime: input.mime, data })
      .onConflictDoUpdate({ target: img.productId, set: { mime: input.mime, data, updatedAt: sql`now()` } })
    await insertAudit(tx, actor.ip, {
      userId: actor.userId, action: 'ProductImage', entity: 'products', entityId: String(id),
      newValues: { mime: input.mime, bytes: data.length, version: row.imageVersion },
    })
    return row.imageVersion!
  })
}

/** Gỡ ảnh */
export async function removeProductImage(db: Db, id: number, actor: Actor): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx.update(p).set({ imageVersion: null, updatedAt: sql`now()` }).where(eq(p.id, id)).returning({ id: p.id })
    if (!row) throw appError('NOT_FOUND', 'Không có sản phẩm này')
    await tx.delete(img).where(eq(img.productId, id))
    await insertAudit(tx, actor.ip, { userId: actor.userId, action: 'ProductImage', entity: 'products', entityId: String(id), newValues: { removed: true } })
  })
}

export async function getProductImage(db: Exec, id: number) {
  const [row] = await db.select({ mime: img.mime, data: img.data, version: p.imageVersion })
    .from(img).innerJoin(p, eq(p.id, img.productId)).where(eq(img.productId, id)).limit(1)
  if (!row) throw appError('NOT_FOUND', 'Sản phẩm chưa có ảnh')
  return row
}
