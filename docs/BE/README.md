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
| Test | Vitest + Testcontainers |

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
- [x] Bước 0 trong [../README.md](../README.md). PostgreSQL dev bằng Docker ([trien-khai.md §1](trien-khai.md#1-chạy-ở-máy-dev))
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
- [ ] `/api/categories`, `/api/products` (+ `units`, `price_history`, khoá lạc quan `version`)
- [ ] Ẩn `costPrice` với người bán. Kiểm tra mã vạch không trùng giữa 2 bảng
- [ ] `/api/products/import` (tối đa 200 dòng/lần, trả lỗi theo từng dòng)
- [ ] `/api/pos/catalog`

### M3: Nhập hàng
- [ ] `shared/core/cost.ts` + test
- [ ] `services/purchase.ts`: tạo, huỷ ([nghiep-vu.md §3](nghiep-vu.md#3-nhập-hàng--giá-vốn-bình-quân)). `/api/suppliers`, `/api/purchases`
- [ ] Integration test nhập hàng

### M4: Bán hàng
- [ ] `shared/core/pricing.ts` + test
- [ ] `services/sale.ts`: `createSale`, `cancelSale` ([nghiep-vu.md §2](nghiep-vu.md#2-bán-hàng))
- [ ] `/api/sales` (POST, GET, GET :id, cancel)
- [ ] Integration test: chống trùng, đồng thời, PRICE_CHANGED, huỷ

### M5: Báo cáo & vận hành
- [ ] `/api/reports/end-of-day`
- [ ] Job sao lưu + **diễn tập khôi phục** ([trien-khai.md §3.2–3.3](trien-khai.md#32-githubworkflowsbackupyml-sao-lưu-hằng-đêm))
- [ ] Giám sát uptime ([trien-khai.md §4](trien-khai.md#4-giám-sát))
- [ ] Kiểm tra bảo mật sau deploy ([kiem-thu.md §4](kiem-thu.md#4-sau-khi-deploy))

### GĐ2
- [ ] Khách hàng & công nợ · sổ quỹ & chốt két · kho (xuất huỷ, kiểm kho) · báo cáo KPI/doanh thu/top/cảnh báo · `audit-logs` API · MFA (`/api/auth/mfa/*`, `requireOwnerMfa`) · PIN mở khoá

### GĐ3
- [ ] Sự kiện (`events`, tự gắn `event_id`) · VietQR · nhận hoá đơn offline (`is_offline`, so với `price_history`, `needs_review`)
