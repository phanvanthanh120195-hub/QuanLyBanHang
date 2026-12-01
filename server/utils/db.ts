import type { H3Event } from 'h3'
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import * as schema from '../db/generated/schema'

export type Db = ReturnType<typeof createDb>
export { schema }

function createDb(client: postgres.Sql) {
  return drizzle(client, { schema })
}

interface CloudflareEnv { HYPERDRIVE?: { connectionString: string } }

// Ở máy dev (Node): giữ 1 pool dùng chung. Trên Workers: mỗi request 1 client (khuyến nghị khi dùng Hyperdrive).
let devDb: Db | undefined

/**
 * Kết nối DB bằng role taphoa_app (KHÔNG phải postgres) — docs/BE/trien-khai.md §1.
 * Production: chuỗi kết nối lấy từ Hyperdrive, Worker không thấy mật khẩu thô.
 */
export function useDb(event: H3Event): Db {
  if (event.context.db) return event.context.db

  const env = (event.context.cloudflare as { env?: CloudflareEnv } | undefined)?.env
  // `pnpm dev` cũng giả lập binding trong wrangler.toml (Hyperdrive → localConnectionString = DB Docker ở máy).
  // Ở dev luôn dùng NUXT_DATABASE_URL (Supabase) như trước; Hyperdrive chỉ dùng khi chạy trên Cloudflare / wrangler dev.
  const hyperdrive = import.meta.dev ? undefined : env?.HYPERDRIVE?.connectionString

  if (hyperdrive) {
    const client = postgres(hyperdrive, { max: 5, fetch_types: false })
    const db = createDb(client)
    event.context.db = db
    // KHÔNG gọi client.end() ở đây: end() chặn mọi truy vấn gửi sau đó (CONNECTION_ENDED).
    // Đóng SAU KHI đã trả response — server/plugins/db-close.ts
    event.context.pgClient = client
    return db
  }

  const url = useRuntimeConfig(event).databaseUrl
  if (!url) throw new Error('Chưa cấu hình kết nối DB (NUXT_DATABASE_URL hoặc Hyperdrive)')
  // prepare: false — tương thích với connection pooler của Supabase
  devDb ??= createDb(postgres(url, { max: 5, prepare: false, fetch_types: false, onnotice: () => {} }))
  event.context.db = devDb
  return devDb
}
