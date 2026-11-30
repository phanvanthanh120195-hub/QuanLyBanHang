# Backend (BE)

> **Phạm vi:** thư mục `server/` (API chạy trên Cloudflare Workers), `shared/core` (quy tắc tiền & kho), `db/migrations/` (migration SQL), `scripts/` (lệnh quản trị DB), cùng hạ tầng và sao lưu.
> **Không thuộc phạm vi:** giao diện, xem [../FE/README.md](../FE/README.md).

## Tài liệu

| File | Nội dung |
|---|---|
| [co-so-du-lieu.md](co-so-du-lieu.md) | DDL đầy đủ (snake_case), index, trigger, **phân quyền & RLS**, dữ liệu ban đầu, cách chạy migration |
| [api.md](api.md) | **Hợp đồng API** BE ↔ FE: endpoint, quyền, request/response, mã lỗi |
| [nghiep-vu.md](nghiep-vu.md) | Các bước của từng service: bán hàng, huỷ, nhập hàng, giá vốn BQ, kho, két, báo cáo SQL |
| [bao-mat.md](bao-mat.md) | Luồng đăng nhập, middleware, phân quyền, Cloudflare Access, header, secrets |
| [trien-khai.md](trien-khai.md) | Dev ở máy, Workers + Hyperdrive, CI/CD, sao lưu hằng đêm, giám sát |
| [kiem-thu.md](kiem-thu.md) | Unit / integration test, ma trận quyền, checklist migration |

## Công nghệ BE

| Lớp | Chọn |
|---|---|
| Runtime | Cloudflare Workers (Nitro preset `cloudflare_module`) |
| HTTP | Nitro / h3 (`server/api/**`, `defineEventHandler`) |
| DB | Supabase PostgreSQL qua **Hyperdrive**, driver `postgres`, ORM **Drizzle** |
| Kiểm tra dữ liệu vào | **Zod** (`shared/schemas`), dùng `readValidatedBody`, `getValidatedQuery` |
| Đăng nhập | Supabase Auth (gọi từ server), kiểm tra JWT bằng `jose` |
| Test | Vitest + Testcontainers (máy nhà, CI) / `embedded-postgres` (máy công ty) |

## Cấu trúc thư mục BE

```
server/
├─ api/
│  ├─ auth/        login.post.ts  logout.post.ts  refresh.post.ts  me.get.ts
│  ├─ products/    index.get.ts  index.post.ts  [id].get.ts  [id].patch.ts  import.post.ts
│  ├─ pos/         catalog.get.ts
│  ├─ purchases/   …    sales/   …    reports/  …    users/  …    settings/ …
│  └─ health.get.ts
├─ middleware/auth.ts          ← CSRF + Cloudflare Access + phiên + vai trò
├─ services/                   ← sale.ts  purchase.ts  stock.ts  cash.ts  report.ts  audit.ts
├─ db/                         ← schema.ts  (Drizzle)
└─ utils/                      ← db.ts  authz.ts  errors.ts  sequences.ts
shared/
├─ core/                       ← money.ts  pricing.ts  cost.ts  business-date.ts  enums.ts
└─ schemas/                    ← product.ts  purchase.ts  sale.ts  … (Zod)
```

**Quy tắc:** handler trong `api/` chỉ làm 3 việc: kiểm quyền (`requireRole`), kiểm tra dữ liệu vào (Zod), gọi service. Mọi logic nằm trong `services/` và `shared/core/`.

## Thứ tự triển khai BE

Mỗi bước: **viết test → code → test xanh → cập nhật checklist.**

### M0: Nền tảng
- [x] Bước 0 trong [../README.md](../README.md). PostgreSQL dev: Docker ở máy nhà, `embedded-postgres` ở máy công ty ([trien-khai.md §1](trien-khai.md#1-chạy-ở-máy-dev))
- [x] `shared/core/money.ts`, `business-date.ts`, `api-error.ts` + unit test
- [x] `server/utils/errors.ts` (`appError`) + `server/error.ts` (handler chung) + 404 JSON cho `/api/*` không tồn tại
- [x] `GET /api/health` · CI ✅ · [ ] **Deploy lên Workers** (cần tài khoản Cloudflare) ([trien-khai.md §2](trien-khai.md#2-cloudflare)). CI ([§3.1](trien-khai.md#31-githubworkflowsciyml))

### M1: Đăng nhập & phân quyền
- [x] Migration 0001–0005 ([co-so-du-lieu.md](co-so-du-lieu.md)) — đã chạy trên Supabase 30/11/2026 · [ ] Tắt Data API trên Supabase
- [x] `server/middleware/auth.ts`, `utils/authz.ts` ([bao-mat.md §2](bao-mat.md#2-middleware-xác-thực-servermiddlewareauthts))
- [x] `/api/auth/login`, `logout`, `refresh`, `me`. `/api/users` (GET, PATCH)
- [x] `audit_logs` cho đăng nhập
- [x] Test role DB (15 test, Testcontainers) · E2E chặn khi chưa đăng nhập · [ ] ma trận quyền theo vai trò (cần token thật) ([kiem-thu.md §2.2](kiem-thu.md#22-phân-quyền--bảo-mật))

### M2: Hàng hoá
- [x] `/api/categories`, `/api/products` (+ `units`, `price_history`, khoá lạc quan `version`) — `server/services/catalog.ts`
- [x] Ẩn `costPrice` với người bán. Kiểm tra mã vạch không trùng giữa 2 bảng
- [x] `/api/products/import` (tối đa 200 dòng/lần, savepoint từng dòng, trả lỗi theo từng dòng)
- [x] `/api/pos/catalog` · 9 test tích hợp (`tests/integration/catalog.test.ts`)

### M3: Nhập hàng
- [x] `shared/core/cost.ts` + test · `shared/core/enums.ts` (mã trạng thái dùng chung)
- [x] `services/purchase.ts`: tạo, huỷ ([nghiep-vu.md §3](nghiep-vu.md#3-nhập-hàng--giá-vốn-bình-quân)). `/api/suppliers`, `/api/purchases`
- [x] Integration test nhập hàng (7 test: giá vốn BQ, gộp dòng, rollback, huỷ, lọc ngày giờ VN, quyền DB)

### M4: Bán hàng
- [x] `shared/core/pricing.ts` + test (kèm `quickCashOptions`, `changeDue`)
- [x] `services/sale.ts`: `createSale`, `cancelSale` ([nghiep-vu.md §2](nghiep-vu.md#2-bán-hàng))
- [x] `/api/sales` (POST, GET, GET :id, cancel) — huỷ: Chủ (MFA thêm ở GĐ2)
- [x] Integration test: chống trùng (cả song song), 20 đơn đồng thời, PRICE_CHANGED, huỷ, quyền xem (12 test)

### M5: Báo cáo & vận hành
- [x] `/api/reports/end-of-day` (+ theo giờ, bán chạy, nhập hàng trong ngày) · `/api/settings` GET/PUT · 6 test tích hợp
- [x] Job sao lưu (`scripts/backup.sh`, `.github/workflows/backup.yml`) · [ ] **chưa chạy thật** (cần R2 + khoá age + GitHub secrets — xem `docs/khoi-phuc.md`) · [ ] **diễn tập khôi phục** ([trien-khai.md §3.2–3.3](trien-khai.md#32-githubworkflowsbackupyml-sao-lưu-hằng-đêm))
- [ ] Giám sát uptime (làm khi deploy) ([trien-khai.md §4](trien-khai.md#4-giám-sát))
- [ ] Kiểm tra bảo mật sau deploy ([kiem-thu.md §4](kiem-thu.md#4-sau-khi-deploy))

### GĐ2
- [ ] Khách hàng & công nợ · sổ quỹ & chốt két · kho (xuất huỷ, kiểm kho) · báo cáo KPI/doanh thu/top/cảnh báo · `audit-logs` API · MFA (`/api/auth/mfa/*`, `requireOwnerMfa`) · PIN mở khoá

### GĐ3
- [ ] Sự kiện (`events`, tự gắn `event_id`) · VietQR · nhận hoá đơn offline (`is_offline`, so với `price_history`, `needs_review`)
