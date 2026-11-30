import { execFileSync } from 'node:child_process'
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from '../../server/db/generated/schema'
import type { Db } from '../../server/utils/db'

export interface TestDb {
  pg: StartedPostgreSqlContainer
  admin: postgres.Sql          // user postgres — chỉ để chuẩn bị dữ liệu / kiểm tra
  app: Db                      // drizzle bằng role taphoa_app — đúng như app thật
  appSql: postgres.Sql
  ownerId: string
  close: () => Promise<void>
}

/** PostgreSQL thật (Testcontainers) + đủ migration + 1 tài khoản Chủ. */
export async function startTestDb(): Promise<TestDb> {
  const pg = await new PostgreSqlContainer('postgres:17').start()
  const admin = postgres(pg.getConnectionUri(), { max: 1, onnotice: () => {} })
  await admin.file('db/dev/auth-stub.sql')
  execFileSync(process.execPath, ['scripts/migrate.ts'], {
    env: { ...process.env, MIGRATION_DATABASE_URL: pg.getConnectionUri() }, stdio: 'pipe',
  })
  await admin.unsafe(`alter role taphoa_app password 'test_app_pw_0123456789abcdef'`)
  const [owner] = await admin`insert into auth.users (email) values ('chu@example.com') returning id`
  await admin`update user_profiles set role = 'owner', is_active = true where user_id = ${owner!.id}`

  const u = new URL(pg.getConnectionUri())
  u.username = 'taphoa_app'
  u.password = 'test_app_pw_0123456789abcdef'
  const appSql = postgres(u.toString(), { max: 4, onnotice: () => {} })
  const app = drizzle(appSql, { schema }) as unknown as Db

  return {
    pg, admin, app, appSql, ownerId: owner!.id as string,
    close: async () => { await appSql.end(); await admin.end(); await pg.stop() },
  }
}
