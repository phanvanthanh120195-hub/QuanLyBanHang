-- Migration 0001: các bảng
-- Nguồn: docs/BE/co-so-du-lieu.md (giữ khớp với tài liệu)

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
  stock_qty     integer      not null default 0,     -- được âm (BR09)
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
  name      varchar(200) not null,
  phone     varchar(20),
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

-- ===== Sổ kho & sổ quỹ (chỉ ghi thêm) =====
create table stock_movements (
  id         bigint generated always as identity primary key,
  product_id bigint      not null references products(id),
  type       smallint    not null check (type between 1 and 6),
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
