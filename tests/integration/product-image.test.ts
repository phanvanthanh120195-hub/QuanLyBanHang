/**
 * Ảnh sản phẩm + thông tin thêm (thương hiệu, vị trí, trọng lượng, tồn tối đa) — PostgreSQL thật, role taphoa_app.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createProduct, getProduct, listProducts, posCatalog, updateProduct, type Actor } from '../../server/services/catalog'
import { getProductImage, removeProductImage, setProductImage } from '../../server/services/product-image'
import { productCreateSchema, productImageSchema, productListQuery, productUpdateSchema } from '../../shared/schemas/catalog'
import { startTestDb, type TestDb } from './helpers'

let t: TestDb
let owner: Actor
let id: number

// File ảnh nhỏ nhất hợp lệ cho từng loại (chỉ cần đúng byte đầu)
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x1A, 0, 0, 0]), Buffer.from('WEBPVP8 '), Buffer.alloc(14)])
const jpeg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(20)])

async function errData(p: Promise<unknown>) {
  try { await p } catch (e) { return (e as { data?: { code?: string; message?: string } }).data }
  throw new Error('Không ném lỗi')
}

beforeAll(async () => {
  t = await startTestDb()
  owner = { userId: t.ownerId, isOwner: true, ip: null }
  id = (await createProduct(t.app, productCreateSchema.parse({
    name: 'Bánh mì Staff chà bông', baseUnit: 'cái', salePrice: 8000,
    brand: 'Staff', location: 'Kệ A', weight: '55gr', minStock: 5, maxStock: 50,
  }), owner)).id
})
afterAll(async () => { await t?.close() })

describe('thông tin thêm', () => {
  it('lưu & trả về thương hiệu, vị trí, trọng lượng, định mức tồn; ô trống = null', async () => {
    const p = await getProduct(t.app, id, true)
    expect(p).toMatchObject({ brand: 'Staff', location: 'Kệ A', weight: '55gr', minStock: 5, maxStock: 50, imageVersion: null })
    const upd = await updateProduct(t.app, id, productUpdateSchema.parse({ brand: '', location: 'Tủ lạnh 2', version: p.version }), owner)
    expect(upd).toMatchObject({ brand: null, location: 'Tủ lạnh 2' })
    const list = await listProducts(t.app, productListQuery.parse({}), true)
    expect(list.items[0]).toMatchObject({ weight: '55gr', maxStock: 50, imageVersion: null, trackExpiry: false })
  })
})

describe('ảnh sản phẩm', () => {
  it('đặt ảnh → version 1, đọc lại đúng byte; đổi ảnh → version 2', async () => {
    expect(await setProductImage(t.app, id, { mime: 'image/webp', data: webp.toString('base64') }, owner)).toBe(1)
    const img = await getProductImage(t.app, id)
    expect(img).toMatchObject({ mime: 'image/webp', version: 1 })
    expect(Buffer.compare(img.data, webp)).toBe(0)

    expect(await setProductImage(t.app, id, { mime: 'image/jpeg', data: jpeg.toString('base64') }, owner)).toBe(2)
    expect((await getProductImage(t.app, id)).mime).toBe('image/jpeg')
    expect((await getProduct(t.app, id, true)).imageVersion).toBe(2)
    // Màn hình bán hàng nhận imageVersion để hiện ảnh trên ô sản phẩm
    expect((await posCatalog(t.app)).products.find(x => x.id === id)).toMatchObject({ imageVersion: 2 })
  })

  it('đổi ảnh KHÔNG đổi version khoá lạc quan của sản phẩm (form đang mở vẫn lưu được)', async () => {
    const before = (await getProduct(t.app, id, true)).version
    await setProductImage(t.app, id, { mime: 'image/webp', data: webp.toString('base64') }, owner)
    expect((await getProduct(t.app, id, true)).version).toBe(before)
  })

  it('chặn file giả (đuôi ảnh nhưng nội dung không phải ảnh), sai loại, quá lớn', async () => {
    const fake = Buffer.from('<script>alert(1)</script>').toString('base64')
    expect(await errData(setProductImage(t.app, id, { mime: 'image/png', data: fake }, owner))).toMatchObject({ message: 'File không phải ảnh hợp lệ' })
    expect(await errData(setProductImage(t.app, id, { mime: 'image/png', data: jpeg.toString('base64') }, owner))).toMatchObject({ code: 'VALIDATION_ERROR' })
    expect(productImageSchema.safeParse({ mime: 'image/gif', data: 'AAAA' }).success).toBe(false)
    expect(productImageSchema.safeParse({ mime: 'image/jpeg', data: Buffer.alloc(310_000).toString('base64') }).success).toBe(false)
    expect(await errData(setProductImage(t.app, 99999, { mime: 'image/webp', data: webp.toString('base64') }, owner))).toMatchObject({ code: 'NOT_FOUND' })
  })

  it('gỡ ảnh → imageVersion null, đọc ảnh → 404', async () => {
    await removeProductImage(t.app, id, owner)
    expect((await getProduct(t.app, id, true)).imageVersion).toBeNull()
    expect(await errData(getProductImage(t.app, id))).toMatchObject({ code: 'NOT_FOUND' })
  })
})
