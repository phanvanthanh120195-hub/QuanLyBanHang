# Triển khai: dev ở máy, Cloudflare Workers, CI/CD, sao lưu

## 1. Chạy ở máy (dev)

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
