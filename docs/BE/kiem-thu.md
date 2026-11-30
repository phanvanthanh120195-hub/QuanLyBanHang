# Kiểm thử phía server

| Lệnh | Chạy gì | Khi nào |
|---|---|---|
| `pnpm test:unit` | Vitest cho `shared/core` + service đã thay DB bằng bản giả | Mỗi lần lưu file (watch) và trong CI |
| `pnpm test:integration` | Vitest + Testcontainers: PostgreSQL thật, chạy đủ migration | Trước khi push và trong CI |

## 1. Unit test (`tests/unit/`)

| File | Ca bắt buộc |
|---|---|
| `money.test.ts` | `vnd(1.5)` ném lỗi · `vnd(2 ** 53)` ném lỗi · `times(10000 as Vnd, 2.5)` ném lỗi · `divRound(220000, 24) === 9167` |
| `pricing.test.ts` | Tổng nhiều dòng · giảm giá dòng · giảm giá hoá đơn · giảm giá > tiền hàng thì ném lỗi · giá thùng ≠ 24 × giá lon |
| `cost.test.ts` | Nhập lần đầu (tồn 0) · nhập thêm giá khác · tồn âm rồi nhập (lấy giá lô mới) · làm tròn đúng 1 lần |
| `business-date.test.ts` | `2026-11-29T16:59:59Z` → `2026-11-29` · `2026-11-29T17:00:00Z` → `2026-11-30` |
| `cash-session.test.ts` | Tiền phải có = đầu ca + Σ dòng tiền mặt (đủ 9 loại giao dịch, đúng dấu) |
| `schemas.test.ts` | Zod từ chối: tiền âm, tiền số lẻ, số lượng 0, số lượng số lẻ, trường lạ (`.strict()`), quá 200 dòng import |

## 2. Integration test (PostgreSQL thật)

```ts
// tests/integration/setup.ts
import { PostgreSqlContainer } from '@testcontainers/postgresql'
export async function setup() {
  const pg = await new PostgreSqlContainer('postgres:17').start()
  // 1. chạy db/dev/auth-stub.sql  2. chạy toàn bộ migration trong db/migrations (scripts/migrate.ts)
  // 3. tạo sẵn 1 owner + 1 seller  4. test kết nối bằng user taphoa_app (KHÔNG dùng postgres)
  process.env.TEST_DATABASE_URL = pg.getConnectionUri()
  return () => pg.stop()
}
```

### 2.1 Nghiệp vụ

- [ ] **Bán hàng:** tồn kho giảm đúng, có `stock_movements` (type 2) và `cash_transactions`. `invoice_lines` đã chụp tên, giá, giá vốn.
- [ ] **Chống trùng:** gửi `createSale` 2 lần **song song** cùng `requestId`: chỉ ra 1 hoá đơn, cả 2 lần đều trả về cùng mã.
- [ ] **Đồng thời:** 20 lệnh bán cùng một món chạy song song: `stock_qty` cuối = đầu − tổng đã bán. Không trùng mã HD. Không deadlock.
- [ ] **PRICE_CHANGED:** đổi giá giữa lúc FE tải catalog và lúc thanh toán thì server trả 409.
- [ ] **Huỷ hoá đơn:** hoàn kho (type 3), sổ quỹ có bút toán âm. Huỷ lần 2 thì nhận 409.
- [ ] **Nhập hàng:** 2 thùng × 220.000 cho món đang tồn 37 lon giá vốn 8.000 → tồn 85, giá vốn = `round((37×8000 + 440000)/85)`.
- [ ] **Ràng buộc DB:** chèn hoá đơn có `cash + transfer + debt ≠ total` bằng SQL thô thì DB từ chối.

### 2.2 Phân quyền & bảo mật

- [ ] Role `taphoa_app`: `delete from invoices` → lỗi quyền · `update audit_logs` → lỗi quyền · `update stock_movements` → lỗi quyền.
- [ ] Role `anon` / `authenticated`: `select * from invoices` → lỗi quyền.
- [ ] **Bảng ma trận quyền:** một test duyệt toàn bộ route trong `server/api/` và so với bảng quyền mong đợi (lấy từ [api.md](api.md)). Thêm route mới mà chưa khai báo quyền thì test **fail**.

```ts
const matrix = [
  { method: 'POST', path: '/api/sales',            anon: 401, seller: 201, owner: 201 },
  { method: 'POST', path: '/api/sales/1/cancel',   anon: 401, seller: 403, owner: 200 },
  { method: 'PATCH', path: '/api/products/1',      anon: 401, seller: 403, owner: 200 },
  { method: 'GET',  path: '/api/reports/end-of-day', anon: 401, seller: 200, owner: 200 },
  // …
]
```

- [ ] Người bán gọi `GET /api/products`: không có trường `costPrice` trong kết quả.
- [ ] Người bán gọi `GET /api/sales/:id` của người khác thì nhận 403.
- [ ] Request ghi có `Origin: https://evil.example` thì nhận 403.
- [ ] Tài khoản `is_active = false` có token còn hạn vẫn bị chặn (403).
- [ ] [GĐ2] Chủ có phiên `aal1` gọi huỷ hoá đơn thì nhận 403 `MFA_REQUIRED`.

## 3. Checklist review mỗi lần thêm migration

- [ ] Bảng mới đã `enable row level security` + 2 policy (`app_all`, `backup_read`)?
- [ ] Đã `grant` cho `taphoa_app` / `taphoa_backup`? Nếu là bảng sổ sách thì đã `revoke update`?
- [ ] Cột tiền là `bigint` và có `check (… >= 0)` khi phù hợp?
- [ ] Không có `drop`/`truncate` trên bảng chứng từ?
- [ ] Đã sao lưu trước khi chạy trên production? (CI tự làm ở job `deploy`)

## 4. Sau khi deploy

Xem [kế hoạch §12.4](../ke-hoach-trien-khai-tap-hoa.md#124-kiểm-tra-bảo-mật-sau-khi-đã-lên-web): Access chặn email lạ, `workers.dev` đã tắt, REST của Supabase không trả dữ liệu, bản build không chứa khoá, quét OWASP ZAP.
