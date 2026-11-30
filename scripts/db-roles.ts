/**
 * Đặt mật khẩu cho role taphoa_app / taphoa_backup.
 * - Chưa có mật khẩu trong .env → tự sinh ngẫu nhiên (32 byte) và GHI VÀO .env. Không in ra màn hình.
 * - Đã có → dùng lại (chạy lại nhiều lần cho kết quả giống nhau).
 *
 *   pnpm db:roles
 */
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import postgres from 'postgres'

const url = process.env.MIGRATION_DATABASE_URL
if (!url) {
  console.error('Thiếu MIGRATION_DATABASE_URL (xem .env.example)')
  process.exit(1)
}

const envPath = new URL('../.env', import.meta.url)
let envText = existsSync(envPath) ? readFileSync(envPath, 'utf8') : ''

function ensureSecret(key: string): string {
  const current = process.env[key]
  if (current) return current
  const value = randomBytes(32).toString('hex')      // chỉ [0-9a-f] → an toàn khi đặt trong câu SQL
  envText += `${envText.endsWith('\n') || envText === '' ? '' : '\n'}${key}=${value}\n`
  writeFileSync(envPath, envText)
  console.log(`· đã sinh ${key} và lưu vào .env`)
  return value
}

const appPw = ensureSecret('TAPHOA_APP_DB_PASSWORD')
const backupPw = ensureSecret('TAPHOA_BACKUP_DB_PASSWORD')
for (const pw of [appPw, backupPw]) {
  if (!/^[A-Za-z0-9_-]{24,}$/.test(pw)) {
    console.error('Mật khẩu role chỉ được chứa chữ, số, "_" hoặc "-" và dài ≥ 24 ký tự')
    process.exit(1)
  }
}

// Chuỗi kết nối cho app (role taphoa_app) — suy ra từ MIGRATION_DATABASE_URL, cùng host/cổng
if (!process.env.NUXT_DATABASE_URL) {
  const u = new URL(url)
  // Pooler của Supabase dùng user dạng "postgres.<project-ref>" → "taphoa_app.<project-ref>"
  u.username = u.username.replace(/^postgres(?=\.|$)/, 'taphoa_app')
  u.password = appPw
  envText = envText.replace(/^NUXT_DATABASE_URL=.*\n?/m, '')
  envText += `${envText.endsWith('\n') || envText === '' ? '' : '\n'}NUXT_DATABASE_URL=${u.toString()}\n`
  writeFileSync(envPath, envText)
  console.log('· đã ghi NUXT_DATABASE_URL (role taphoa_app) vào .env')
}

const sql = postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 15 })
try {
  // DDL không nhận tham số $1 → đã kiểm tra ký tự ở trên trước khi ghép
  await sql.unsafe(`alter role taphoa_app with login password '${appPw}'`)
  await sql.unsafe(`alter role taphoa_backup with login password '${backupPw}'`)
  console.log('✓ Đã đặt mật khẩu cho taphoa_app và taphoa_backup')
} catch (e) {
  console.error('✗', (e as Error).message, '— đã chạy pnpm db:migrate chưa?')
  process.exitCode = 1
} finally {
  await sql.end()
}
