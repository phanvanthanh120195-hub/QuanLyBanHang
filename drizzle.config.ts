import { defineConfig } from 'drizzle-kit'

/**
 * Migration viết bằng SQL thuần trong db/migrations (nguồn gốc).
 * Drizzle chỉ dùng để ĐỌC NGƯỢC cấu trúc ra TypeScript:  pnpm db:pull
 * (đọc từ PostgreSQL ở máy đã chạy pnpm db:migrate:local)
 */
export default defineConfig({
  dialect: 'postgresql',
  out: './server/db/generated',
  schemaFilter: ['public'],
  dbCredentials: {
    url: process.env.PULL_DATABASE_URL ?? 'postgres://postgres:dev@localhost:5440/taphoa',
  },
})
