/**
 * Đặt một tài khoản làm Chủ tiệm (role = owner, kích hoạt). Chạy 1 lần sau migration.
 *
 *   pnpm db:set-owner <uuid hoặc email>
 */
import postgres from 'postgres'

const url = process.env.MIGRATION_DATABASE_URL
const who = process.argv[2]
if (!url || !who) {
  console.error('Cách dùng: pnpm db:set-owner <uuid|email>   (cần MIGRATION_DATABASE_URL trong .env)')
  process.exit(1)
}

const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(who)
const sql = postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 15 })
try {
  const rows = isUuid
    ? await sql`update user_profiles set role = 'owner', is_active = true where user_id = ${who} returning user_id, email`
    : await sql`update user_profiles set role = 'owner', is_active = true where lower(email) = lower(${who}) returning user_id, email`
  if (rows.length !== 1) {
    console.error(`✗ Không tìm thấy hồ sơ cho "${who}". Tài khoản đã có trong Supabase Auth và đã chạy migration chưa?`)
    process.exitCode = 1
  } else {
    await sql`insert into audit_logs (user_id, action, entity, entity_id, new_values)
              values (null, 'SetOwner', 'user_profiles', ${rows[0]!.user_id}, ${sql.json({ role: 'owner', is_active: true })})`
    console.log(`✓ ${rows[0]!.email} là Chủ tiệm`)
  }
} finally {
  await sql.end()
}
