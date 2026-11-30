# Triển khai: dev ở máy, Cloudflare Workers, CI/CD, sao lưu

## 1. Chạy ở máy (dev)

### 1.0 Chọn cách chạy PostgreSQL theo máy

Có 2 cách chạy PostgreSQL ở máy. Cả hai đều mở **cùng cổng `5432`, cùng user/mật khẩu, cùng tên DB**, nên chuỗi kết nối `postgres://postgres:dev@localhost:5432/taphoa` và mọi phần còn lại (Drizzle, `DATABASE_URL`, `localConnectionString` của Hyperdrive) **giống hệt nhau**. Chỉ khác lệnh bật DB.

| Máy | Cách | Cần quyền admin? | Bật DB bằng |
|---|---|---|---|
| **Máy nhà** | Docker Desktop (§1.1) | Có (cài Docker + WSL 2 một lần) | `docker compose -f docker-compose.dev.yml up -d` |
| **Máy công ty** | `embedded-postgres` (§1.2): file chạy PostgreSQL nằm trong `node_modules`, chạy bằng quyền user thường | **Không** | `pnpm db:embedded` (giữ cửa sổ terminal mở) |

- Cả hai đều là **PostgreSQL 17 thật**, nên migration, role, GRANT/REVOKE, RLS, `FOR UPDATE`, nhiều kết nối song song đều chạy như trên Supabase. Đã thử trên máy công ty ngày 30/11/2026: khởi động OK, `taphoa_app` bị chặn `DELETE`/`UPDATE audit_logs`, 20 lệnh bán song song không trùng mã HD, tồn kho đúng.
- Dữ liệu dev của 2 máy **tách riêng**, không đồng bộ (`.pgdata/` và `.pgdata-embedded/` đều nằm trong `.gitignore`). Dữ liệu mẫu nên tạo bằng script seed trong repo để máy nào cũng dựng lại được.
- **Không bật cả hai cùng lúc** trên một máy (trùng cổng 5432).

### 1.1 Máy nhà: Docker

```yaml
# docker-compose.dev.yml — chỉ dùng ở máy, không deploy
services:
  db:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: dev
      POSTGRES_DB: taphoa
    ports: ["127.0.0.1:5440:5432"]       # chỉ mở cho máy mình; cổng 5440 tránh trùng dự án khác
    volumes: ["./.pgdata:/var/lib/postgresql/data"]
```

```bash
docker compose -f docker-compose.dev.yml up -d
psql postgres://postgres:dev@localhost:5440/taphoa -f scripts/dev-auth-stub.sql   # tạo schema auth giả
pnpm db:migrate:local
pnpm dev                                                                         # http://localhost:3000
```

`scripts/dev-auth-stub.sql` tạo `auth.users(id uuid primary key, email text)`, các role `anon`, `authenticated` (để migration RLS chạy được) và vài tài khoản mẫu.

### 1.2 Máy công ty (không có quyền admin): `embedded-postgres`

**Cài (đã có trong Bước 0 của [../README.md](../README.md)):**

```bash
pnpm add -D embedded-postgres@17.9.0-beta.17 pg
```

- **Phải ghi rõ phiên bản `17.x`.** Không ghi thì pnpm lấy bản mới nhất (19 beta), lệch với Supabase. Chữ `beta` là cách đánh số của package, PostgreSQL bên trong là bản 17.9 chính thức.
- pnpm mặc định **chặn script cài đặt** của gói chứa file PostgreSQL. Script này chỉ tạo lại symlink, không truy cập mạng (đã đọc). Cho phép đúng gói này trong `pnpm-workspace.yaml`:

  ```yaml
  # pnpm-workspace.yaml
  allowBuilds:
    '@embedded-postgres/windows-x64': true
  ```

  Ở máy nhà gói này vẫn được cài (là devDependency) nhưng không dùng tới, không ảnh hưởng gì.
- **Giữ đường dẫn project ngắn** (vd `C:\Users\<user>\Desktop\QuanLyBanHang`). Đường dẫn quá dài sẽ vượt giới hạn 260 ký tự của Windows: pnpm không giải nén được hết file, `initdb` báo `extension "plpgsql" is not available`.

**Script bật DB:**

```js
// scripts/dev-db.mjs — chỉ dùng ở máy dev, không deploy
import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'
import fs from 'node:fs'

const dataDir = './.pgdata-embedded'
const isNew = !fs.existsSync(dataDir)
const db = new EmbeddedPostgres({
  databaseDir: dataDir, user: 'postgres', password: 'dev', port: 5432,
  persistent: true,                     // giữ dữ liệu giữa các lần chạy
})

if (isNew) await db.initialise()
await db.start()
if (isNew) {
  await db.createDatabase('taphoa')
  // Máy công ty không có psql cài sẵn → chạy dev-auth-stub.sql bằng node
  const c = new pg.Client('postgres://postgres:dev@localhost:5432/taphoa')
  await c.connect()
  await c.query(fs.readFileSync('scripts/dev-auth-stub.sql', 'utf8'))
  await c.end()
}
console.log('PostgreSQL 17 đang chạy: postgres://postgres:dev@localhost:5432/taphoa  (Ctrl+C để tắt)')

const stop = async () => { await db.stop(); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
```

```jsonc
// package.json
"scripts": {
  "db:embedded": "node scripts/dev-db.mjs",
  "db:embedded:reset": "node -e \"require('fs').rmSync('.pgdata-embedded',{recursive:true,force:true})\""
}
```

**Chạy:**

```bash
pnpm db:embedded            # terminal 1: giữ mở
pnpm drizzle-kit migrate    # terminal 2
pnpm dev                    # http://localhost:3000
```

Muốn làm lại DB từ đầu: tắt `db:embedded`, chạy `pnpm db:embedded:reset`, rồi bật lại.

> Ở máy dev, đăng nhập có 2 cách: dùng một **project Supabase riêng cho dev** (khuyên dùng, cũng miễn phí), hoặc bật biến `DEV_FAKE_AUTH=true` để bỏ qua Supabase Auth. Biến này **phải** bị chặn khi build production (kiểm tra trong `nuxt.config.ts`).

Đọc DB trong code server:

```ts
// server/utils/db.ts
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import * as schema from '../db/schema'

export function useDb(event: H3Event) {
  const conn = event.context.cloudflare?.env?.HYPERDRIVE?.connectionString   // production
            ?? process.env.DATABASE_URL                                     // dev
  // Tạo client theo từng request, đúng khuyến nghị dùng với Hyperdrive
  const sql = postgres(conn!, { max: 5, fetch_types: false })
  event.waitUntil?.(sql.end({ timeout: 5 }))                                // đóng sau khi trả response
  return drizzle(sql, { schema })
}
```

## 2. Cloudflare

### 2.1 Tạo một lần

| Bước | Làm gì |
|---|---|
| 1 | Supabase: tạo project **region Singapore** → chạy migration → **tắt Data API** → bật JWT Signing Keys (bất đối xứng) → tắt đăng ký công khai, bật MFA |
| 2 | Cloudflare: thêm tên miền (nếu có) |
| 3 | `npx wrangler hyperdrive create taphoa-db --connection-string="postgres://taphoa_app:<mk>@<host Supabase>:5432/postgres"`, ghi lại `id` |
| 4 | `npx wrangler secret put SUPABASE_URL` (lặp lại cho các secret ở [bao-mat.md §7](bao-mat.md#7-bí-mật-secrets)) |
| 5 | Zero Trust → Access → Applications → thêm app cho domain. Policy: *Include → Emails* = email của Chủ và người bán. Session 30 ngày. Lấy **AUD tag** |
| 6 | Workers → Settings: gắn custom domain, **tắt route `workers.dev`** và preview URL công khai |
| 7 | Security → WAF → Rate limiting rule cho `/api/auth/login` ([bao-mat.md §5](bao-mat.md#5-giới-hạn-tần-suất--chống-dò)) |
| 8 | R2: tạo bucket `taphoa-backups`, bật **Bucket lock** 30 ngày, tạo API token **chỉ có quyền ghi** vào bucket này |

> Chuỗi kết nối cho Hyperdrive lấy theo hướng dẫn "Connect to Supabase" của Cloudflare Hyperdrive (direct connection hoặc session pooler). Nhớ dùng user `taphoa_app`, không dùng `postgres`.

### 2.2 `wrangler.toml`

```toml
name = "taphoa"
main = ".output/server/index.mjs"
compatibility_date = "2026-11-01"
compatibility_flags = ["nodejs_compat"]

[assets]
directory = ".output/public"
binding = "ASSETS"

[[hyperdrive]]
binding = "HYPERDRIVE"
id = "<hyperdrive-id>"
localConnectionString = "postgres://postgres:dev@localhost:5440/taphoa"

[vars]
APP_ORIGIN = "https://taphoa.example.com"
CF_ACCESS_AUD = "<aud-tag>"

[observability]
enabled = true
```

> Đường dẫn `main` / `assets` lấy theo output của preset `cloudflare_module` (Nitro). Sau lần `pnpm build` đầu tiên, kiểm tra lại thư mục `.output/` thực tế.

## 3. CI/CD (GitHub Actions)

### 3.1 `.github/workflows/ci.yml`

```yaml
name: ci
on: { push: { branches: [main] }, pull_request: {} }
permissions: { contents: read }

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: lts/*, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm audit --audit-level high
      - run: pnpm lint && pnpm typecheck
      - run: pnpm test:unit
      - run: pnpm test:integration          # Testcontainers: runner có sẵn Docker
      - run: pnpm build

  deploy:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production                # bật "Required reviewers" để bấm duyệt trước khi deploy
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: lts/*, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - name: Sao lưu trước khi migrate
        run: ./scripts/backup.sh pre-deploy
        env: { BACKUP_DATABASE_URL: "${{ secrets.BACKUP_DATABASE_URL }}", AGE_PUBLIC_KEY: "${{ secrets.AGE_PUBLIC_KEY }}",
               R2_ENDPOINT: "${{ secrets.R2_ENDPOINT }}", AWS_ACCESS_KEY_ID: "${{ secrets.R2_ACCESS_KEY_ID }}",
               AWS_SECRET_ACCESS_KEY: "${{ secrets.R2_SECRET_ACCESS_KEY }}" }
      - run: pnpm db:migrate
        env: { MIGRATION_DATABASE_URL: "${{ secrets.MIGRATION_DATABASE_URL }}" }
      - run: pnpm build && npx wrangler deploy
        env: { CLOUDFLARE_API_TOKEN: "${{ secrets.CLOUDFLARE_API_TOKEN }}" }
```

- `CLOUDFLARE_API_TOKEN`: token chỉ có quyền *Workers Scripts: Edit* cho đúng tài khoản. Không dùng Global API Key.
- `pnpm-workspace.yaml`: `minimumReleaseAge: 1440` (tính bằng phút) để **không cài bản phát hành chưa đủ 1 ngày**. Cần pnpm bản mới có hỗ trợ tuỳ chọn này.
- Bật **Dependabot** (`.github/dependabot.yml`) cho npm và GitHub Actions.

### 3.2 `.github/workflows/backup.yml`: sao lưu hằng đêm

```yaml
name: backup
on:
  schedule: [ { cron: "0 16 * * *" } ]      # 23:00 giờ VN
  workflow_dispatch: {}                     # cho phép bấm tay trước sự kiện
permissions: { contents: read }
jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: sudo apt-get update && sudo apt-get install -y postgresql-client age awscli
      - run: ./scripts/backup.sh daily
        env:
          BACKUP_DATABASE_URL: ${{ secrets.BACKUP_DATABASE_URL }}   # user taphoa_backup, qua session pooler
          AGE_PUBLIC_KEY: ${{ secrets.AGE_PUBLIC_KEY }}
          R2_ENDPOINT: ${{ secrets.R2_ENDPOINT }}
          AWS_ACCESS_KEY_ID: ${{ secrets.R2_ACCESS_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}
```

```bash
#!/usr/bin/env bash
# scripts/backup.sh <daily|pre-deploy>
set -euo pipefail
kind="$1"; ts="$(date -u +%Y%m%dT%H%M%SZ)"; file="taphoa-$ts.dump.age"
pg_dump --format=custom --no-owner --schema=public "$BACKUP_DATABASE_URL" \
  | age -r "$AGE_PUBLIC_KEY" > "$file"
aws s3 cp "$file" "s3://taphoa-backups/$kind/$file" --endpoint-url "$R2_ENDPOINT"
if [ "$(date -u +%d)" = "01" ] && [ "$kind" = "daily" ]; then
  aws s3 cp "$file" "s3://taphoa-backups/monthly/$file" --endpoint-url "$R2_ENDPOINT"
fi
echo "OK $file"
```

- Bản `pg_dump` cài trên runner phải **cùng hoặc mới hơn** phiên bản PostgreSQL của Supabase. Nếu khác thì cài đúng bản từ kho apt của PostgreSQL.
- Runner của GitHub không hỗ trợ IPv6, nên `BACKUP_DATABASE_URL` dùng chuỗi **session pooler** của Supabase.
- Vòng đời R2: tự xoá `daily/` sau 30 ngày, `monthly/` sau 400 ngày, `pre-deploy/` sau 30 ngày.
- Khoá giải mã `age` (khoá bí mật) **không** đưa lên GitHub. In giấy cất két + lưu trong trình quản lý mật khẩu.
- Job thất bại thì GitHub gửi email. Nên thêm bước báo Telegram.

### 3.3 Khôi phục (diễn tập hằng tháng)

```bash
aws s3 cp s3://taphoa-backups/daily/<file> . --endpoint-url "$R2_ENDPOINT"
age -d -i ~/khoa-bi-mat.txt <file> > restore.dump
docker compose -f docker-compose.dev.yml up -d
pg_restore --no-owner -d postgres://postgres:dev@localhost:5440/taphoa_restore restore.dump
# Chạy app trỏ vào taphoa_restore, so báo cáo cuối ngày với bản trên production
```

- **Nên diễn tập ở máy nhà.** Khoá bí mật `age` không nên nằm trên máy công ty (xem [kế hoạch §8.4](../ke-hoach-trien-khai-tap-hoa.md#84-sao-lưu--khôi-phục)).
- Nếu buộc phải làm trên máy không có Docker: khôi phục vào một **project Supabase tạo riêng để thử**. Lưu ý gói `embedded-postgres` **không kèm `pg_restore`/`pg_dump`/`psql`** (đã kiểm tra, thư mục `bin` chỉ có `pg_ctl`), nên không dùng nó để diễn tập khôi phục được.

Quy trình khôi phục thật (khi Supabase gặp sự cố) viết riêng trong `docs/khoi-phuc.md`, theo [kế hoạch §8.4](../ke-hoach-trien-khai-tap-hoa.md#84-sao-lưu--khôi-phục).

## 4. Giám sát

| Gì | Công cụ | Cảnh báo |
|---|---|---|
| App còn sống | UptimeRobot / Better Stack gọi `/api/health` mỗi 5 phút | Email / Telegram |
| Lỗi & vượt CPU | Workers Logs (`observability.enabled`) | Xem hằng tuần, nhất là sau ngày có sự kiện |
| Đăng nhập sai nhiều | Đếm `audit_logs` action `LoginFailed` | Gửi Telegram nếu > 10 lần/giờ [GĐ2] |
| Sao lưu | GitHub Actions | Email khi job thất bại |
| Dung lượng DB | Supabase dashboard | Xem hằng tháng (giới hạn 500 MB) |

> `/api/health` đi qua Cloudflare Access. Muốn UptimeRobot gọi được thì tạo **Service Token** trong Access cho riêng đường dẫn `/api/health`, hoặc thêm policy Bypass cho đúng đường dẫn đó. Endpoint này chỉ trả `{ "ok": true }`.
