/**
 * Dữ liệu mẫu để thử phần mềm: danh mục, nhà cung cấp, ~30 mặt hàng (có thùng/lốc, tồn đầu kỳ, giá vốn).
 * Mọi mã đều bắt đầu bằng "MAU" → phân biệt được với hàng thật và gỡ được.
 *
 *   pnpm db:sample            # thêm (chạy lại không bị trùng)
 *   pnpm db:sample --remove   # gỡ dữ liệu mẫu
 *
 * Dùng MIGRATION_DATABASE_URL (quyền quản trị) vì lệnh gỡ phải xoá cả dòng sổ kho của hàng mẫu —
 * việc app thường KHÔNG được phép làm.
 */
import postgres from 'postgres'
import { normalize } from '../shared/core/text.ts'

interface Unit { name: string; factor: number; price: number | null }
interface Item {
  name: string; cat: string; unit: string; price: number; cost: number; stock: number; min: number
  brand?: string; loc?: string; weight?: string; quick?: boolean; expiry?: boolean; units?: Unit[]
}

const CATEGORIES = ['Nước ngọt', 'Bia', 'Nước suối', 'Trà & cà phê', 'Nước tăng lực', 'Sữa', 'Bánh kẹo, snack']
const SUPPLIERS = [
  { code: 'MAU-NCC01', name: 'Đại lý nước giải khát Minh Phát (mẫu)', phone: '0909 111 222', province: 'TP. Hồ Chí Minh', ward: 'Phường Bến Thành', address: '12 Lê Lợi' },
  { code: 'MAU-NCC02', name: 'NPP Bia Sài Gòn Hoàng Gia (mẫu)', phone: '0912 333 444', province: 'TP. Hồ Chí Minh', ward: 'Phường Tân Định', address: '88 Hai Bà Trưng' },
  { code: 'MAU-NCC03', name: 'Tạp hoá sỉ Thanh Tâm (mẫu)', phone: '0987 555 666', province: 'Đồng Nai', ward: 'Phường Trấn Biên', address: '5 Quốc lộ 1A' },
]
const thung = (factor: number, price: number): Unit => ({ name: 'thùng', factor, price })
const loc = (name: string, factor: number, price: number | null): Unit => ({ name, factor, price })

const ITEMS: Item[] = [
  // Nước ngọt
  { name: 'Coca-Cola lon 320ml', cat: 'Nước ngọt', unit: 'lon', price: 10000, cost: 8200, stock: 72, min: 24, brand: 'Coca-Cola', loc: 'Tủ lạnh 1', weight: '320ml', quick: true, units: [thung(24, 220000), loc('lốc', 6, 58000)] },
  { name: 'Pepsi lon 320ml', cat: 'Nước ngọt', unit: 'lon', price: 10000, cost: 8000, stock: 48, min: 24, brand: 'Pepsi', loc: 'Tủ lạnh 1', weight: '320ml', quick: true, units: [thung(24, 215000)] },
  { name: '7Up lon 320ml', cat: 'Nước ngọt', unit: 'lon', price: 10000, cost: 8000, stock: 30, min: 12, brand: '7Up', loc: 'Tủ lạnh 1', weight: '320ml', units: [thung(24, 215000)] },
  { name: 'Fanta cam lon 320ml', cat: 'Nước ngọt', unit: 'lon', price: 10000, cost: 8100, stock: 20, min: 12, brand: 'Fanta', loc: 'Tủ lạnh 1', weight: '320ml', units: [thung(24, 218000)] },
  { name: 'Coca-Cola chai 1,5L', cat: 'Nước ngọt', unit: 'chai', price: 22000, cost: 18500, stock: 12, min: 6, brand: 'Coca-Cola', loc: 'Kệ A', weight: '1,5 lít', units: [thung(12, 250000)] },
  { name: 'Sprite chai 390ml', cat: 'Nước ngọt', unit: 'chai', price: 10000, cost: 7800, stock: 4, min: 12, brand: 'Sprite', loc: 'Tủ lạnh 1', weight: '390ml', units: [thung(24, 205000)] },
  // Bia
  { name: 'Bia Sài Gòn Lager lon 330ml', cat: 'Bia', unit: 'lon', price: 15000, cost: 12500, stock: 96, min: 48, brand: 'Sabeco', loc: 'Tủ lạnh 2', weight: '330ml', quick: true, units: [thung(24, 330000)] },
  { name: 'Bia Tiger lon 330ml', cat: 'Bia', unit: 'lon', price: 18000, cost: 15500, stock: 72, min: 24, brand: 'Tiger', loc: 'Tủ lạnh 2', weight: '330ml', quick: true, units: [thung(24, 410000)] },
  { name: 'Bia Heineken lon 330ml', cat: 'Bia', unit: 'lon', price: 22000, cost: 19000, stock: 48, min: 24, brand: 'Heineken', loc: 'Tủ lạnh 2', weight: '330ml', units: [thung(24, 495000)] },
  { name: 'Bia 333 lon 330ml', cat: 'Bia', unit: 'lon', price: 13000, cost: 10800, stock: 0, min: 24, brand: 'Sabeco', loc: 'Kho', weight: '330ml', units: [thung(24, 285000)] },
  // Nước suối
  { name: 'Nước suối Aquafina 500ml', cat: 'Nước suối', unit: 'chai', price: 6000, cost: 4200, stock: 120, min: 24, brand: 'Aquafina', loc: 'Kệ B', weight: '500ml', quick: true, units: [thung(24, 115000)] },
  { name: 'Nước suối Lavie 500ml', cat: 'Nước suối', unit: 'chai', price: 5000, cost: 3800, stock: 60, min: 24, brand: 'La Vie', loc: 'Kệ B', weight: '500ml', units: [thung(24, 100000)] },
  { name: 'Nước suối Aquafina 1,5L', cat: 'Nước suối', unit: 'chai', price: 12000, cost: 9000, stock: 24, min: 6, brand: 'Aquafina', loc: 'Kệ B', weight: '1,5 lít', units: [thung(12, 130000)] },
  // Trà & cà phê
  { name: 'Trà xanh Không Độ 455ml', cat: 'Trà & cà phê', unit: 'chai', price: 12000, cost: 9200, stock: 48, min: 12, brand: 'Tân Hiệp Phát', loc: 'Tủ lạnh 1', weight: '455ml', quick: true, units: [thung(24, 260000)] },
  { name: 'Trà C2 hương chanh 455ml', cat: 'Trà & cà phê', unit: 'chai', price: 10000, cost: 7500, stock: 36, min: 12, brand: 'URC', loc: 'Tủ lạnh 1', weight: '455ml', units: [thung(24, 210000)] },
  { name: 'Trà Ô Long Tea+ 450ml', cat: 'Trà & cà phê', unit: 'chai', price: 12000, cost: 9000, stock: 24, min: 12, brand: 'Suntory Pepsico', loc: 'Tủ lạnh 1', weight: '450ml', units: [thung(24, 255000)] },
  { name: 'Cà phê sữa Nescafé lon 170ml', cat: 'Trà & cà phê', unit: 'lon', price: 15000, cost: 11500, stock: 18, min: 12, brand: 'Nescafé', loc: 'Tủ lạnh 1', weight: '170ml', units: [thung(24, 330000)] },
  // Tăng lực
  { name: 'Sting dâu chai 330ml', cat: 'Nước tăng lực', unit: 'chai', price: 12000, cost: 8800, stock: 60, min: 24, brand: 'Sting', loc: 'Tủ lạnh 1', weight: '330ml', quick: true, units: [thung(24, 250000)] },
  { name: 'Red Bull lon 250ml', cat: 'Nước tăng lực', unit: 'lon', price: 15000, cost: 11800, stock: 48, min: 24, brand: 'Red Bull', loc: 'Tủ lạnh 1', weight: '250ml', quick: true, units: [thung(24, 330000), loc('lốc', 6, 85000)] },
  { name: 'Number 1 chai 330ml', cat: 'Nước tăng lực', unit: 'chai', price: 12000, cost: 8500, stock: 10, min: 12, brand: 'Tân Hiệp Phát', loc: 'Tủ lạnh 1', weight: '330ml', units: [thung(24, 240000)] },
  // Sữa
  { name: 'Sữa tươi Vinamilk có đường 180ml', cat: 'Sữa', unit: 'hộp', price: 8000, cost: 6300, stock: 96, min: 24, brand: 'Vinamilk', loc: 'Kệ C', weight: '180ml', expiry: true, units: [loc('lốc', 4, 30000), thung(48, 345000)] },
  { name: 'Sữa tươi TH true MILK 180ml', cat: 'Sữa', unit: 'hộp', price: 9000, cost: 7200, stock: 48, min: 24, brand: 'TH true MILK', loc: 'Kệ C', weight: '180ml', expiry: true, units: [loc('lốc', 4, 34000), thung(48, 395000)] },
  { name: 'Sữa chua uống Yakult 65ml', cat: 'Sữa', unit: 'chai', price: 6000, cost: 4600, stock: 25, min: 10, brand: 'Yakult', loc: 'Tủ lạnh 1', weight: '65ml', expiry: true, units: [loc('lốc', 5, 28000)] },
  { name: 'Sữa đậu nành Fami 200ml', cat: 'Sữa', unit: 'hộp', price: 6000, cost: 4500, stock: 40, min: 12, brand: 'Vinasoy', loc: 'Kệ C', weight: '200ml', expiry: true, units: [thung(36, 190000)] },
  // Bánh kẹo, snack
  { name: 'Snack Oishi tôm cay 40g', cat: 'Bánh kẹo, snack', unit: 'gói', price: 6000, cost: 4500, stock: 30, min: 10, brand: 'Oishi', loc: 'Kệ D', weight: '40gr' },
  { name: "Snack Lay's vị tự nhiên 52g", cat: 'Bánh kẹo, snack', unit: 'gói', price: 12000, cost: 9500, stock: 20, min: 10, brand: "Lay's", loc: 'Kệ D', weight: '52gr' },
  { name: 'Bánh Chocopie hộp 12 cái', cat: 'Bánh kẹo, snack', unit: 'hộp', price: 58000, cost: 49000, stock: 6, min: 3, brand: 'Orion', loc: 'Kệ D', weight: '396gr' },
  { name: 'Kẹo cao su Doublemint thanh', cat: 'Bánh kẹo, snack', unit: 'cái', price: 5000, cost: 3500, stock: 40, min: 10, brand: 'Wrigley', loc: 'Quầy', weight: '13,5gr' },
  { name: 'Bánh mì Staff chà bông 55g', cat: 'Bánh kẹo, snack', unit: 'cái', price: 8000, cost: 6000, stock: 2, min: 5, brand: 'Staff', loc: 'Kệ D', weight: '55gr', expiry: true },
]

const url = process.env.MIGRATION_DATABASE_URL
if (!url) { console.error('Thiếu MIGRATION_DATABASE_URL trong .env'); process.exit(1) }
const sql = postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 15 })
const remove = process.argv.includes('--remove')

try {
  const [owner] = await sql`select user_id from user_profiles where role = 'owner' and is_active order by created_at limit 1`
  if (!owner) throw new Error('Chưa có tài khoản Chủ tiệm — chạy pnpm db:set-owner trước')
  const by = owner.user_id as string

  if (remove) {
    await sql.begin(async (tx) => {
      const prods = await tx`select id, code from products where code like 'MAU%'`
      const ids = prods.length ? prods.map(p => p.id) : [-1]
      const used = new Set((await tx`
        select product_id id from invoice_lines where product_id in ${tx(ids)}
        union select product_id from purchase_receipt_lines where product_id in ${tx(ids)}
        union select product_id from sales_return_lines where product_id in ${tx(ids)}
      `).map(r => String(r.id)))
      const free = prods.filter(p => !used.has(String(p.id))).map(p => p.id)
      if (free.length) {
        await tx`delete from stock_movements where product_id in ${tx(free)}`
        await tx`delete from price_history where product_id in ${tx(free)}`
        await tx`delete from product_images where product_id in ${tx(free)}`
        await tx`delete from product_units where product_id in ${tx(free)}`
        await tx`delete from products where id in ${tx(free)}`
      }
      // Đã bán/nhập (có hoá đơn thật tham chiếu) → không xoá được, chỉ ngừng bán
      if (used.size) await tx`update products set is_active = false where id in ${tx([...used])}`
      const sups = await tx`delete from suppliers s where code like 'MAU-%'
        and not exists (select 1 from purchase_receipts r where r.supplier_id = s.id) returning id`
      await tx`update suppliers set is_active = false where code like 'MAU-%'`
      await tx`insert into audit_logs (action, entity, new_values) values ('SampleDataRemove', 'products', ${tx.json({ deleted: free.length, deactivated: used.size, suppliers: sups.length })})`
      console.log(`✓ Đã gỡ ${free.length} mặt hàng mẫu, ${sups.length} nhà cung cấp mẫu`)
      if (used.size) console.log(`· ${used.size} mặt hàng mẫu đã có trong hoá đơn/phiếu nhập → chỉ chuyển sang "Ngừng bán"`)
      console.log('· Danh mục giữ nguyên (có thể đang dùng cho hàng thật) — ẩn ở trang Danh mục nếu không cần')
    })
  } else {
    await sql.begin(async (tx) => {
      // Danh mục: dùng lại nếu đã có (vd "Nước ngọt"), thêm vào cuối nếu chưa
      const [{ max }] = await tx`select coalesce(max(sort_order), 0)::int max from categories`
      const catId = new Map<string, number>()
      for (const [i, name] of CATEGORIES.entries()) {
        const [row] = await tx`insert into categories (name, sort_order) values (${name}, ${max + i + 1})
          on conflict (name) do update set name = excluded.name returning id`
        catId.set(name, Number(row!.id))
      }

      let addedSup = 0
      for (const s of SUPPLIERS) {
        const r = await tx`insert into suppliers (code, name, phone, province, ward, address, note)
          select ${s.code}, ${s.name}, ${s.phone}, ${s.province}, ${s.ward}, ${s.address}, 'Dữ liệu mẫu'
          where not exists (select 1 from suppliers where lower(code) = lower(${s.code})) returning id`
        addedSup += r.length
      }

      let added = 0
      for (const [i, it] of ITEMS.entries()) {
        const code = `MAU${String(i + 1).padStart(3, '0')}`
        const [exists] = await tx`select 1 from products where code = ${code}`
        if (exists) continue
        const [p] = await tx`
          insert into products (code, name, category_id, base_unit, sale_price, cost_price, stock_qty, min_stock,
                                track_expiry, is_quick_pick, brand, location, weight, search_text)
          values (${code}, ${it.name}, ${catId.get(it.cat)!}, ${it.unit}, ${it.price}, ${it.cost}, ${it.stock}, ${it.min},
                  ${it.expiry ?? false}, ${it.quick ?? false}, ${it.brand ?? null}, ${it.loc ?? null}, ${it.weight ?? null},
                  ${normalize(`${it.name} ${code}`)})
          returning id`
        const pid = Number(p!.id)
        await tx`insert into price_history (product_id, sale_price, created_by) values (${pid}, ${it.price}, ${by})`
        for (const u of it.units ?? []) {
          const [ur] = await tx`insert into product_units (product_id, unit_name, factor, sale_price)
            values (${pid}, ${u.name}, ${u.factor}, ${u.price}) returning id`
          if (u.price !== null) await tx`insert into price_history (product_id, product_unit_id, sale_price, created_by) values (${pid}, ${ur!.id}, ${u.price}, ${by})`
        }
        if (it.stock > 0) {
          await tx`insert into stock_movements (product_id, type, qty_change, qty_after, ref_type, note, created_by)
            values (${pid}, 5, ${it.stock}, ${it.stock}, 'opening', 'Tồn đầu kỳ (dữ liệu mẫu)', ${by})`
        }
        added++
      }
      await tx`insert into audit_logs (user_id, action, entity, new_values) values (${by}, 'SampleDataAdd', 'products', ${tx.json({ products: added, suppliers: addedSup })})`
      console.log(`✓ Đã thêm ${added} mặt hàng mẫu (mã MAU001…), ${addedSup} nhà cung cấp mẫu, ${CATEGORIES.length} danh mục`)
      if (added < ITEMS.length) console.log(`· ${ITEMS.length - added} mặt hàng đã có từ lần chạy trước — bỏ qua`)
      console.log('· Gỡ đi: pnpm db:sample --remove')
    })
  }
} catch (e) {
  console.error('✗', (e as Error).message)
  process.exitCode = 1
} finally {
  await sql.end()
}
