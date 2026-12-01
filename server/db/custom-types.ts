import { customType } from 'drizzle-orm/pg-core'

/** bytea ↔ Buffer (postgres.js trả Buffer). drizzle-kit chưa đọc ngược được bytea — scripts/db-pull.ts tự thay vào. */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
})
