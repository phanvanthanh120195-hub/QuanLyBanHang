# Cơ sở dữ liệu (Supabase PostgreSQL)

> Ý nghĩa nghiệp vụ của từng bảng: [ke-hoach-trien-khai-tap-hoa.md §7](../ke-hoach-trien-khai-tap-hoa.md#7-thiết-kế-cơ-sở-dữ-liệu).
> File này là **bản thiết kế để chạy được**: tên thật (snake_case), kiểu, ràng buộc, quyền.

## 1. Quy ước

| Mục | Quy ước |
|---|---|
| Tên bảng/cột | `snake_case`, tên bảng số nhiều |
| Khoá chính | `id bigint generated always as identity` (riêng `user_profiles` dùng `uuid` của Supabase Auth) |
| Tiền | `bigint`, có `check (… >= 0)` nếu không được âm |
| Thời gian | `timestamptz` (lưu UTC). Ngày kinh doanh dùng `date` theo giờ VN |
| Trạng thái | `smallint` + `check`. Ý nghĩa từng giá trị khai báo trong `shared/core/enums.ts` |
| Xoá | **Không xoá cứng** chứng từ. Dữ liệu danh mục dùng `is_active` |
| Drizzle | `bigint(…, { mode: 'number' })` để nhận về `number`. Tầng `money.ts` kiểm tra thêm `Number.isSafeInteger` |

### 1.1 Mã trạng thái

| Cột | Giá trị |
|---|---|
| `invoices.status`, `purchase_receipts.status` | 1 = hoàn thành, 2 = đã huỷ |
| `stocktakes.status` | 1 = nháp, 2 = đã cân bằng |
| `stock_movements.type` | 1 nhập, 2 bán, 3 huỷ HĐ (hoàn kho), 4 huỷ phiếu nhập, 5 kiểm kho, 6 xuất huỷ, 7 khách trả hàng |
| `cash_transactions.type` | 1 thu bán hàng, 2 hoàn tiền huỷ HĐ, 3 thu nợ, 4 trả NCC, 5 thu khác, 6 chi khác, 7 chủ rút tiền, 8 chủ bỏ thêm tiền lẻ, 9 hoàn tiền trả NCC (huỷ phiếu nhập) |
| `cash_transactions.method` | 1 tiền mặt, 2 chuyển khoản |

---

## 2. Migration 0001: các bảng

```sql
-- ===== Người dùng (tài khoản do Supabase Auth quản lý) =====
create table user_profiles (
  user_id      uuid primary key references auth.users(id) on delete restrict,
  email        varchar(255) not null,                -- chép từ auth.users (app không đọc schema auth)
  display_name varchar(100) not null,
  role         varchar(10)  not null default 'seller' check (role in ('owner','seller')),
  is_active    boolean      not null default false,
  pin_hash     varchar(128),                       -- GĐ2: HMAC của PIN mở khoá màn hình
  created_at   timestamptz  not null default now()
);

-- ===== Cài đặt & mã chứng từ =====
create table settings (
  key   varchar(50) primary key,
  value jsonb       not null
);

create table document_sequences (
  prefix      varchar(5) primary key,              -- HD, PN, PT, PC, KK
  last_number integer    not null default 0
);

-- ===== Hàng hoá =====
create table categories (
  id         bigint generated always as identity primary key,
  name       varchar(100) not null unique,
  sort_order integer      not null default 0,
  is_active  boolean      not null default true
);

create table products (
  id            bigint generated always as identity primary key,
  code          varchar(30)  not null unique,
  name          varchar(200) not null,
  category_id   bigint references categories(id),
  base_unit     varchar(20)  not null,
  barcode       varchar(30)  unique,
  sale_price    bigint       not null check (sale_price >= 0),
  cost_price    bigint       not null default 0 check (cost_price >= 0),
  stock_qty     integer      not null default 0 check (stock_qty >= 0),  -- KHÔNG được âm (0010)
  max_stock     integer      check (max_stock >= 0),                     -- định mức tồn tối đa (0007)
  brand         varchar(100),                                           -- thương hiệu (0011)
  location      varchar(100),                                           -- vị trí để hàng (0011)
  weight        varchar(30),                                            -- "55gr", "320ml" (0011)
  image_version integer,                                                -- null = chưa có ảnh; tăng mỗi lần đổi ảnh (0011)
  min_stock     integer      not null default 0 check (min_stock >= 0),
  track_expiry  boolean      not null default false,
  is_quick_pick boolean      not null default false,
  is_active     boolean      not null default true,
  version       integer      not null default 1,
  created_at    timestamptz  not null default now(),
  updated_at    timestamptz  not null default now()
);

create table product_units (
  id         bigint generated always as identity primary key,
  product_id bigint      not null references products(id),
  unit_name  varchar(20) not null,
  factor     integer     not null check (factor > 1),
  barcode    varchar(30) unique,
  sale_price bigint      check (sale_price >= 0),  -- null = chỉ dùng khi nhập hàng
  unique (product_id, unit_name)
);
-- Lưu ý: mã vạch không được trùng GIỮA products và product_units.
-- PostgreSQL không ràng buộc chéo 2 bảng được, nên service phải kiểm tra trước khi lưu.

create table price_history (
  id              bigint generated always as identity primary key,
  product_id      bigint      not null references products(id),
  product_unit_id bigint      references product_units(id),
  sale_price      bigint      not null check (sale_price >= 0),
  valid_from      timestamptz not null default now(),
  created_by      uuid        not null references auth.users(id)
);

-- ===== Đối tác =====
create table suppliers (
  id        bigint generated always as identity primary key,
  code      varchar(20)  not null,          -- NCC000001… tự sinh, hoặc tự đặt; unique không phân biệt hoa/thường (0009)
  name      varchar(200) not null,
  phone     varchar(20),
  email     varchar(200),
  address   varchar(300),                   -- số nhà, tên đường
  province  varchar(100),                   -- 1 trong 34 tỉnh/thành (shared/core/provinces.ts)
  ward      varchar(100),                   -- phường/xã (đơn vị hành chính 2 cấp từ 01/07/2025)
  note      text,
  is_active boolean not null default true
);

create table customers (
  id           bigint generated always as identity primary key,
  name         varchar(100) not null,
  phone        varchar(20),
  debt_balance bigint not null default 0 check (debt_balance >= 0),
  debt_limit   bigint check (debt_limit >= 0),
  note         text,
  is_active    boolean not null default true
);

-- ===== Nhập hàng =====
create table purchase_receipts (
  id            bigint generated always as identity primary key,
  code          varchar(20) not null unique,
  supplier_id   bigint references suppliers(id),
  received_at   timestamptz not null default now(),
  total_amount  bigint      not null check (total_amount >= 0),
  paid_amount   bigint      not null default 0,
  status        smallint    not null default 1 check (status in (1,2)),
  note          text,
  cancel_reason varchar(500),
  cancelled_at  timestamptz,
  cancelled_by  uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  created_by    uuid        not null references auth.users(id),
  check (paid_amount between 0 and total_amount),
  check ((status = 2) = (cancelled_at is not null and cancel_reason is not null))
);

create table purchase_receipt_lines (
  id          bigint generated always as identity primary key,
  receipt_id  bigint      not null references purchase_receipts(id),
  product_id  bigint      not null references products(id),
  unit_name   varchar(20) not null,
  factor      integer     not null check (factor >= 1),
  quantity    integer     not null check (quantity > 0),
  unit_cost   bigint      not null check (unit_cost >= 0),
  line_total  bigint      not null,
  expiry_date date,
  check (line_total = quantity * unit_cost)
);

-- ===== Két & sự kiện =====
create table cash_sessions (
  id            bigint generated always as identity primary key,
  opened_at     timestamptz not null default now(),
  opened_by     uuid        not null references auth.users(id),
  opening_cash  bigint      not null default 0 check (opening_cash >= 0),
  closed_at     timestamptz,
  closed_by     uuid references auth.users(id),
  expected_cash bigint,
  counted_cash  bigint check (counted_cash >= 0),
  difference    bigint,
  note          text,
  check ((closed_at is null) = (counted_cash is null)),
  check (difference is null or difference = counted_cash - expected_cash)
);
-- Chỉ có tối đa 1 phiên két đang mở
create unique index ux_cash_sessions_one_open on cash_sessions ((true)) where closed_at is null;

create table events (
  id       bigint generated always as identity primary key,
  name     varchar(100) not null,
  start_at timestamptz  not null,
  end_at   timestamptz  not null,
  note     text,
  check (end_at > start_at)
);

-- ===== Bán hàng =====
create table invoices (
  id              bigint generated always as identity primary key,
  code            varchar(20) not null unique,
  request_id      uuid        not null unique,                 -- chống tạo trùng (BR10)
  customer_id     bigint references customers(id),
  cash_session_id bigint references cash_sessions(id),
  event_id        bigint references events(id),
  business_date   date        not null,                        -- ngày theo giờ VN (BR11)
  subtotal        bigint      not null check (subtotal >= 0),
  discount        bigint      not null default 0 check (discount >= 0),
  total           bigint      not null,
  cash_amount     bigint      not null default 0 check (cash_amount >= 0),
  transfer_amount bigint      not null default 0 check (transfer_amount >= 0),
  debt_amount     bigint      not null default 0 check (debt_amount >= 0),
  cash_received   bigint      check (cash_received >= 0),
  change_given    bigint      not null default 0 check (change_given >= 0),
  status          smallint    not null default 1 check (status in (1,2)),
  is_offline      boolean     not null default false,
  needs_review    boolean     not null default false,
  cancel_reason   varchar(500),
  cancelled_at    timestamptz,
  cancelled_by    uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  created_by      uuid        not null references auth.users(id),
  check (discount <= subtotal),
  check (total = subtotal - discount),
  check (cash_amount + transfer_amount + debt_amount = total),
  check (debt_amount = 0 or customer_id is not null),
  check (cash_received is null or (cash_received >= cash_amount and change_given = cash_received - cash_amount)),
  check ((status = 2) = (cancelled_at is not null and cancel_reason is not null))
);

create table invoice_lines (
  id            bigint generated always as identity primary key,
  invoice_id    bigint       not null references invoices(id),
  product_id    bigint       not null references products(id),
  product_name  varchar(200) not null,                         -- chụp lại (BR08)
  unit_name     varchar(20)  not null,
  factor        integer      not null check (factor >= 1),
  quantity      integer      not null check (quantity > 0),
  unit_price    bigint       not null check (unit_price >= 0),
  cost_price    bigint       not null check (cost_price >= 0), -- giá vốn 1 ĐƠN VỊ GỐC lúc bán
  line_discount bigint       not null default 0 check (line_discount >= 0),
  line_total    bigint       not null check (line_total >= 0),
  check (line_total = quantity * unit_price - line_discount)
);

-- ===== Ảnh sản phẩm (0011) — bảng riêng để danh sách không phải đọc byte ảnh =====
create table product_images (
  product_id bigint      primary key references products(id),
  mime       varchar(20) not null check (mime in ('image/webp', 'image/jpeg', 'image/png')),
  data       bytea       not null check (octet_length(data) between 1 and 300000),
  updated_at timestamptz not null default now()
);

-- ===== Trả hàng (0010) — chỉ ghi thêm, không sửa/xoá =====
create table sales_returns (
  id              bigint generated always as identity primary key,
  code            varchar(20) not null unique,                  -- TH000001
  request_id      uuid        not null unique,                  -- BR10
  invoice_id      bigint      not null references invoices(id),
  cash_session_id bigint references cash_sessions(id),
  business_date   date        not null,
  total_refund    bigint      not null check (total_refund >= 0),
  refund_method   smallint    not null check (refund_method in (1,2)),
  reason          varchar(500),
  created_at      timestamptz not null default now(),
  created_by      uuid        not null references auth.users(id)
);

create table sales_return_lines (
  id              bigint generated always as identity primary key,
  return_id       bigint       not null references sales_returns(id),
  invoice_line_id bigint       not null references invoice_lines(id),
  product_id      bigint       not null references products(id),
  product_name    varchar(200) not null,
  unit_name       varchar(20)  not null,
  factor          integer      not null check (factor >= 1),
  quantity        integer      not null check (quantity > 0),
  refund_amount   bigint       not null check (refund_amount >= 0),
  cost_price      bigint       not null check (cost_price >= 0)   -- giá vốn 1 đơn vị gốc lúc BÁN
);

-- ===== Sổ kho & sổ quỹ (chỉ ghi thêm) =====
create table stock_movements (
  id         bigint generated always as identity primary key,
  product_id bigint      not null references products(id),
  type       smallint    not null check (type between 1 and 7),
  qty_change integer     not null check (qty_change <> 0),
  qty_after  integer     not null,
  ref_type   varchar(30),
  ref_id     bigint,
  note       text,
  created_at timestamptz not null default now(),
  created_by uuid        not null references auth.users(id),
  check (type <> 6 or note is not null)                        -- xuất huỷ bắt buộc ghi chú
);

create table cash_transactions (
  id              bigint generated always as identity primary key,
  code            varchar(20) unique,
  cash_session_id bigint references cash_sessions(id),
  type            smallint    not null check (type between 1 and 9),
  method          smallint    not null check (method in (1,2)),
  amount          bigint      not null check (amount <> 0),    -- + vào quỹ, − ra quỹ
  customer_id     bigint references customers(id),
  ref_type        varchar(30),
  ref_id          bigint,
  note            text,
  created_at      timestamptz not null default now(),
  created_by      uuid        not null references auth.users(id)
);

-- ===== Kiểm kho =====
create table stocktakes (
  id           bigint generated always as identity primary key,
  code         varchar(20) not null unique,
  status       smallint    not null default 1 check (status in (1,2)),
  note         text,
  created_at   timestamptz not null default now(),
  created_by   uuid        not null references auth.users(id),
  completed_at timestamptz
);

create table stocktake_lines (
  id           bigint generated always as identity primary key,
  stocktake_id bigint  not null references stocktakes(id),
  product_id   bigint  not null references products(id),
  system_qty   integer not null,
  counted_qty  integer check (counted_qty >= 0),
  unique (stocktake_id, product_id)
);

-- ===== Nhật ký =====
create table audit_logs (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  user_id    uuid,
  action     varchar(50) not null,
  entity     varchar(50),
  entity_id  varchar(50),
  old_values jsonb,
  new_values jsonb,
  ip_address inet
);
```

## 3. Migration 0002: index

```sql
create index ix_invoices_business_date   on invoices (business_date, status);
create index ix_invoices_created_by_date on invoices (created_by, business_date);
create index ix_invoices_customer        on invoices (customer_id) where customer_id is not null;
create index ix_invoices_event           on invoices (event_id) where event_id is not null;
create index ix_invoice_lines_invoice    on invoice_lines (invoice_id);
create index ix_invoice_lines_product    on invoice_lines (product_id);
create index ix_purchase_lines_receipt   on purchase_receipt_lines (receipt_id);
create index ix_purchase_lines_expiry    on purchase_receipt_lines (expiry_date) where expiry_date is not null;
create index ix_stock_movements_product  on stock_movements (product_id, created_at);
create index ix_cash_tx_session          on cash_transactions (cash_session_id);
create index ix_cash_tx_customer         on cash_transactions (customer_id) where customer_id is not null;
create index ix_price_history_product    on price_history (product_id, valid_from desc);
create index ix_audit_logs_at            on audit_logs (at desc);
create index ix_products_active_quick    on products (is_active, is_quick_pick);
create index ix_product_units_product    on product_units (product_id);
```

## 4. Migration 0003: tạo hồ sơ khi có tài khoản mới

```sql
-- Chủ mời người bán trong dashboard Supabase. Trigger này tự tạo hồ sơ ở trạng thái CHƯA kích hoạt.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_profiles (user_id, email, display_name, role, is_active)
  values (new.id, coalesce(new.email, ''), coalesce(split_part(new.email, '@', 1), 'Người dùng'), 'seller', false);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Tài khoản Chủ đầu tiên: tạo trong dashboard, rồi chạy tay 1 lần:
-- update user_profiles set role = 'owner', is_active = true, display_name = 'Chủ tiệm' where user_id = '<uuid>';
```

## 5. Migration 0004: phân quyền & RLS (quan trọng)

```sql
-- Role mà app dùng (qua Hyperdrive) và role chỉ đọc cho job sao lưu
create role taphoa_app    login password '<đặt trong secret, không commit>';
create role taphoa_backup login password '<đặt trong secret, không commit>';

grant usage on schema public to taphoa_app, taphoa_backup;
grant select, insert, update on all tables in schema public to taphoa_app;
grant usage, select on all sequences in schema public to taphoa_app;
grant select on all tables in schema public to taphoa_backup;

-- Sổ sách chỉ ghi thêm (BR04, 8.2)
revoke update on audit_logs, stock_movements, cash_transactions,
                 invoice_lines, purchase_receipt_lines, price_history from taphoa_app;
grant delete on product_units to taphoa_app;

-- Chặn role công khai của Supabase
revoke all on all tables in schema public from anon, authenticated;

-- Bật RLS cho MỌI bảng. Chỉ taphoa_app (đọc/ghi) và taphoa_backup (đọc) có policy
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy app_all on %I to taphoa_app using (true) with check (true)', t);
    execute format('create policy backup_read on %I for select to taphoa_backup using (true)', t);
  end loop;
end $$;
```

> ⚠️ **Mỗi khi thêm bảng mới** trong migration sau này, phải lặp lại: `grant`, `enable row level security`, 2 policy, và `revoke update` nếu là bảng sổ sách. Đưa việc này vào checklist review ([kiem-thu.md](kiem-thu.md)).

**Supabase dashboard:** Settings → API → **tắt Data API**. Kết nối Hyperdrive dùng user `taphoa_app`, không dùng user `postgres`.

## 6. Migration 0005: dữ liệu ban đầu

```sql
insert into document_sequences (prefix) values ('HD'), ('PN'), ('PT'), ('PC'), ('KK');

insert into settings (key, value) values
  ('shopName',           '"Tạp hoá"'),
  ('allowNegativeStock', 'true'),   -- không còn dùng từ 0010 (luôn chặn tồn âm)
  ('sellerMaxDiscount',  '0'),
  ('sellerCanPurchase',  'false'),
  ('bankAccount',        'null');

insert into categories (name, sort_order) values
  ('Nước ngọt', 1), ('Bia', 2), ('Nước suối', 3), ('Sữa', 4),
  ('Trà - Cà phê', 5), ('Nước tăng lực', 6), ('Khác', 99);
```

## 6b. Migration 0006–0008: hàng hoá (M2)

| File | Nội dung |
|---|---|
| `0006_catalog.sql` | `products.search_text` (chuỗi không dấu do app ghi — tìm kiếm), `product_units.is_active` (đơn vị **ẩn chứ không xoá** vì `price_history` tham chiếu), thu hồi quyền DELETE trên `product_units`, index theo danh mục / ngày tạo, dãy mã `SP` |
| `0007_product_max_stock.sql` | `products.max_stock` (tuỳ chọn, ≥ 0) — dự phòng cho gợi ý số lượng nhập |
| `0008_products_search_index.sql` | Index `search_text` |

> 0006/0007 đã được áp lên Supabase từ phiên làm việc 30/11/2026 nhưng file gốc bị mất; ngày 01/12/2026 đã **viết lại** cho khớp đúng cấu trúc trên Supabase (đối chiếu cột, ràng buộc, index, quyền).

## 7. Cách chạy migration (✅ làm ở M1)

Migration là **file SQL thuần** trong `db/migrations/` (nguồn gốc duy nhất). Drizzle chỉ dùng để đọc ngược cấu trúc ra TypeScript.

| Việc | Lệnh |
|---|---|
| Thêm thay đổi cấu trúc | Tạo file mới `db/migrations/000N_ten.sql` (không sửa file đã chạy) |
| Chạy trên DB ở máy (Docker, cổng 5440) | `pnpm db:migrate:local` (tự tạo schema `auth` giả như Supabase) |
| Máy không có Docker / quyền admin | `embedded-postgres` — xem [trien-khai.md §1](trien-khai.md#1-chạy-ở-máy-dev). Đặt `MIGRATION_DATABASE_URL` trỏ vào DB đó rồi chạy `node scripts/migrate.ts --with-auth-stub` |
| Chạy trên Supabase | `pnpm db:migrate` — dùng `MIGRATION_DATABASE_URL` (user `postgres`, session pooler). **Sao lưu trước khi chạy** |
| Đặt mật khẩu role `taphoa_app` / `taphoa_backup` | `pnpm db:roles` — tự sinh, ghi vào `.env`, tự tạo `NUXT_DATABASE_URL`. Không in ra màn hình |
| Đặt Chủ tiệm (1 lần) | `pnpm db:set-owner <uuid hoặc email>` |
| Cập nhật kiểu TypeScript | `pnpm db:pull` → `server/db/generated/schema.ts` (sinh tự động, không sửa tay) |

Migration đã chạy được ghi trong bảng `ops.migrations` (schema riêng, app không thấy). Mỗi file chạy trong 1 transaction, lỗi thì rollback file đó.

Ví dụ một bảng trong Drizzle:

```ts
// server/db/schema.ts
import { pgTable, bigint, varchar, integer, boolean, timestamp, check } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

export const products = pgTable('products', {
  id:          bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  code:        varchar('code', { length: 30 }).notNull().unique(),
  name:        varchar('name', { length: 200 }).notNull(),
  categoryId:  bigint('category_id', { mode: 'number' }),
  baseUnit:    varchar('base_unit', { length: 20 }).notNull(),
  barcode:     varchar('barcode', { length: 30 }).unique(),
  salePrice:   bigint('sale_price', { mode: 'number' }).notNull(),
  costPrice:   bigint('cost_price', { mode: 'number' }).notNull().default(0),
  stockQty:    integer('stock_qty').notNull().default(0),
  minStock:    integer('min_stock').notNull().default(0),
  trackExpiry: boolean('track_expiry').notNull().default(false),
  isQuickPick: boolean('is_quick_pick').notNull().default(false),
  isActive:    boolean('is_active').notNull().default(true),
  version:     integer('version').notNull().default(1),
  createdAt:   timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:   timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check('products_sale_price_nonneg', sql`${t.salePrice} >= 0`),
  check('products_cost_price_nonneg', sql`${t.costPrice} >= 0`),
])
```
