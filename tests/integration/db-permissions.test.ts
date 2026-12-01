/**
 * Phân quyền & ràng buộc trong DB (docs/BE/kiem-thu.md §2.2, kế hoạch §8.2).
 * Dựng PostgreSQL thật bằng Testcontainers → chạy đủ migration → thử từng quyền.
 */
import { execFileSync } from 'node:child_process'
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let pg: StartedPostgreSqlContainer
let admin: postgres.Sql
let app: postgres.Sql
let backup: postgres.Sql
const EXISTING_USER = '11111111-1111-4111-8111-111111111111'

function connAs(user: string, password: string) {
  const u = new URL(pg.getConnectionUri())
  u.username = user
  u.password = password
  return postgres(u.toString(), { max: 1, onnotice: () => {} })
}

beforeAll(async () => {
  pg = await new PostgreSqlContainer('postgres:17').start()
  admin = postgres(pg.getConnectionUri(), { max: 1, onnotice: () => {} })

  // Giả lập Supabase: schema auth + 1 tài khoản đã có TRƯỚC khi chạy migration
  await admin.file('db/dev/auth-stub.sql')
  await admin`insert into auth.users (id, email) values (${EXISTING_USER}, 'chu@example.com')`

  execFileSync(process.execPath, ['scripts/migrate.ts'], {
    env: { ...process.env, MIGRATION_DATABASE_URL: pg.getConnectionUri() },
    stdio: 'pipe',
  })

  await admin.unsafe(`alter role taphoa_app password 'test_app_pw_0123456789abcdef'`)
  await admin.unsafe(`alter role taphoa_backup password 'test_backup_pw_0123456789ab'`)
  app = connAs('taphoa_app', 'test_app_pw_0123456789abcdef')
  backup = connAs('taphoa_backup', 'test_backup_pw_0123456789ab')
})

afterAll(async () => {
  await Promise.all([app?.end(), backup?.end(), admin?.end()])
  await pg?.stop()
})

const denied = /permission denied|row-level security/

describe('hồ sơ người dùng', () => {
  it('tài khoản có sẵn trước migration được tạo hồ sơ bù (seller, chưa kích hoạt)', async () => {
    const [p] = await admin`select role, is_active, email from user_profiles where user_id = ${EXISTING_USER}`
    expect(p).toMatchObject({ role: 'seller', is_active: false, email: 'chu@example.com' })
  })

  it('tài khoản mới trong auth.users → trigger tự tạo hồ sơ chưa kích hoạt', async () => {
    const [u] = await admin`insert into auth.users (email) values ('ban@example.com') returning id`
    const [p] = await admin`select role, is_active, display_name from user_profiles where user_id = ${u!.id}`
    expect(p).toMatchObject({ role: 'seller', is_active: false, display_name: 'ban' })
  })

  it('đổi email trong auth.users → hồ sơ cập nhật theo', async () => {
    await admin`update auth.users set email = 'chu-moi@example.com' where id = ${EXISTING_USER}`
    const [p] = await admin`select email from user_profiles where user_id = ${EXISTING_USER}`
    expect(p!.email).toBe('chu-moi@example.com')
  })
})

describe('role taphoa_app (app dùng hằng ngày)', () => {
  it('đọc và sửa được hồ sơ (kích hoạt tài khoản)', async () => {
    const rows = await app`update user_profiles set is_active = true where user_id = ${EXISTING_USER} returning is_active`
    expect(rows[0]!.is_active).toBe(true)
  })

  it('KHÔNG tự thêm được người dùng', async () => {
    await expect(app`insert into user_profiles (user_id, email, display_name) values (gen_random_uuid(), 'x', 'x')`)
      .rejects.toThrow(denied)
  })

  it('KHÔNG xoá được hoá đơn, phiếu nhập, sổ quỹ, người dùng', async () => {
    for (const t of ['invoices', 'purchase_receipts', 'cash_transactions', 'user_profiles', 'products']) {
      await expect(app.unsafe(`delete from ${t}`)).rejects.toThrow(denied)
    }
  })

  it('ghi thêm được nhật ký nhưng KHÔNG sửa được', async () => {
    await app`insert into audit_logs (action) values ('Test')`
    await expect(app`update audit_logs set action = 'Sua'`).rejects.toThrow(denied)
  })

  it('KHÔNG sửa được sổ kho, sổ quỹ, dòng hoá đơn, lịch sử giá', async () => {
    // (không dùng cột id: cột identity bị PostgreSQL từ chối trước cả bước kiểm tra quyền)
    const col: Record<string, string> = {
      stock_movements: 'note', cash_transactions: 'note', invoice_lines: 'product_name',
      purchase_receipt_lines: 'unit_name', price_history: 'sale_price',
    }
    for (const [t, c] of Object.entries(col)) {
      await expect(app.unsafe(`update ${t} set ${c} = ${c}`)).rejects.toThrow(denied)
    }
  })

  it('cấp được mã chứng từ (UPDATE … RETURNING)', async () => {
    const [r] = await app`update document_sequences set last_number = last_number + 1 where prefix = 'HD' returning last_number`
    expect(r!.last_number).toBe(1)
  })

  it('không có quyền tạo bảng / đổi cấu trúc', async () => {
    await expect(app`create table public.hack (id int)`).rejects.toThrow(denied)
    await expect(app`drop table invoices`).rejects.toThrow(/must be owner|permission denied/)
  })
})

describe('role công khai của Supabase (anon / authenticated)', () => {
  it('không đọc được bảng nào', async () => {
    for (const role of ['anon', 'authenticated']) {
      await expect(admin.begin(async (tx) => {
        await tx.unsafe(`set local role ${role}`)
        return tx`select * from invoices`
      })).rejects.toThrow(denied)
    }
  })
})

describe('role taphoa_backup (sao lưu)', () => {
  it('chỉ đọc', async () => {
    const rows = await backup`select count(*)::int as n from user_profiles`
    expect(rows[0]!.n).toBeGreaterThan(0)
    await expect(backup`insert into audit_logs (action) values ('x')`).rejects.toThrow(denied)
  })
})

describe('cấu trúc', () => {
  it('MỌI bảng trong public đều bật RLS', async () => {
    const rows = await admin`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`
    expect(rows.map(r => r.tablename)).toEqual([])
  })

  it('DB từ chối hoá đơn có tổng thanh toán ≠ tổng tiền', async () => {
    await expect(admin`
      insert into invoices (code, request_id, business_date, subtotal, total, cash_amount, created_by)
      values ('HD999999', gen_random_uuid(), current_date, 10000, 10000, 9000, ${EXISTING_USER})
    `).rejects.toThrow(/check constraint/)
  })

  it('có đủ dữ liệu ban đầu', async () => {
    const seq = await admin`select prefix from document_sequences order by prefix`
    expect(seq.map(r => r.prefix)).toEqual(['HD', 'KK', 'NCC', 'PC', 'PN', 'PT', 'SP', 'TH'])
  })
})
