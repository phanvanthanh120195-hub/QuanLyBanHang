/**
 * Chạy migration SQL trong db/migrations theo thứ tự tên file. Mỗi file 1 transaction.
 * Dùng user có quyền tạo bảng (postgres) — KHÔNG phải taphoa_app.
 *
 *   pnpm db:migrate                 (đọc MIGRATION_DATABASE_URL trong .env)
 *   pnpm db:migrate --with-auth-stub (chỉ cho PostgreSQL ở máy: giả lập schema auth của Supabase)
 */
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import postgres from 'postgres'

const url = process.env.MIGRATION_DATABASE_URL
if (!url) {
  console.error('Thiếu MIGRATION_DATABASE_URL (xem .env.example)')
  process.exit(1)
}

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const sql = postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 15 })

try {
  if (process.argv.includes('--with-auth-stub')) {
    await sql.unsafe(await readFile(join(root, 'db/dev/auth-stub.sql'), 'utf8'))
    console.log('· đã tạo schema auth giả (chỉ dùng ở máy dev/test)')
  }

  await sql`create schema if not exists ops`
  await sql`create table if not exists ops.migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  )`

  const applied = new Set((await sql<{ name: string }[]>`select name from ops.migrations`).map(r => r.name))
  const files = (await readdir(join(root, 'db/migrations'))).filter(f => f.endsWith('.sql')).sort()

  let count = 0
  for (const file of files) {
    if (applied.has(file)) continue
    const body = await readFile(join(root, 'db/migrations', file), 'utf8')
    await sql.begin(async (tx) => {
      await tx.unsafe(body)
      await tx`insert into ops.migrations (name) values (${file})`
    })
    console.log(`✓ ${file}`)
    count++
  }
  console.log(count ? `Đã chạy ${count} migration.` : 'Không có migration mới.')
} catch (e) {
  const err = e as Error & { code?: string; errors?: Error[] }
  const detail = err.message || err.errors?.map(x => x.message).join('; ') || err.code || String(e)
  console.error('✗ Migration lỗi, đã rollback file đang chạy:', detail)
  if (err.code === 'ECONNREFUSED' || /ECONNREFUSED/.test(detail)) console.error('  → DB chưa chạy? Ở máy: pnpm db:up')
  process.exitCode = 1
} finally {
  await sql.end()
}
