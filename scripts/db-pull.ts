/**
 * Đọc ngược cấu trúc DB ra TypeScript (Drizzle) rồi vá cho dùng được ngay.
 * Chạy sau khi thêm migration:  pnpm db:migrate:local && pnpm db:pull
 */
import { execSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs'

const dir = 'server/db/generated'
execSync('pnpm exec drizzle-kit pull', { stdio: 'inherit' })

// Xoá file SQL / meta drizzle-kit sinh kèm — migration thật nằm ở db/migrations
for (const f of readdirSync(dir)) {
  if (f.endsWith('.sql') || f === 'meta') rmSync(`${dir}/${f}`, { recursive: true, force: true })
}

const header = '// ⚠️ FILE SINH TỰ ĐỘNG bởi `pnpm db:pull` — KHÔNG sửa tay. Sửa cấu trúc bằng migration trong db/migrations.\n'
const schemaPath = `${dir}/schema.ts`
let schema = readFileSync(schemaPath, 'utf8')
schema = schema.replace(/^\/\/ ⚠️ FILE SINH TỰ ĐỘNG.*\n/, '')
schema = header + schema.replace(
  'import { sql } from "drizzle-orm"',
  'import { sql } from "drizzle-orm"\nimport { users } from "../auth-schema"',
)
// drizzle-kit sinh sai cú pháp cho default chuỗi rỗng ('':: text) → .default(') — vá lại
schema = schema.replaceAll(".default(')", ".default('')")
// drizzle-kit chưa hiểu bytea → sinh unknown("cột") (không chạy được) — thay bằng kiểu tự định nghĩa
if (schema.includes('unknown("')) {
  schema = schema.replace(/\t*\/\/ TODO: failed to parse database type 'bytea'\n/g, '')
    .replace(/unknown\("(\w+)"\)/g, 'bytea("$1")')
    .replace('import { users } from "../auth-schema"', 'import { users } from "../auth-schema"\nimport { bytea } from "../custom-types"')
}
writeFileSync(schemaPath, schema)

// relations.ts không dùng (app viết join tường minh) → xoá
rmSync(`${dir}/relations.ts`, { force: true })
console.log('✓ Đã cập nhật server/db/generated')
