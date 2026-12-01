-- Migration 0010: (1) Khách trả hàng theo hoá đơn  (2) Không cho tồn kho âm.

-- ===================== 1. TRẢ HÀNG =====================
create table if not exists sales_returns (
  id              bigint generated always as identity primary key,
  code            varchar(20) not null unique,                  -- TH000001
  request_id      uuid        not null unique,                  -- chống tạo trùng (BR10)
  invoice_id      bigint      not null references invoices(id),
  cash_session_id bigint references cash_sessions(id),
  business_date   date        not null,                         -- ngày theo giờ VN (BR11)
  total_refund    bigint      not null check (total_refund >= 0),
  refund_method   smallint    not null check (refund_method in (1,2)),   -- 1 tiền mặt · 2 chuyển khoản
  reason          varchar(500),
  created_at      timestamptz not null default now(),
  created_by      uuid        not null references auth.users(id)
);

create table if not exists sales_return_lines (
  id              bigint generated always as identity primary key,
  return_id       bigint       not null references sales_returns(id),
  invoice_line_id bigint       not null references invoice_lines(id),
  product_id      bigint       not null references products(id),
  product_name    varchar(200) not null,                         -- chụp lại từ dòng hoá đơn
  unit_name       varchar(20)  not null,
  factor          integer      not null check (factor >= 1),
  quantity        integer      not null check (quantity > 0),     -- theo đơn vị của dòng hoá đơn
  refund_amount   bigint       not null check (refund_amount >= 0),
  cost_price      bigint       not null check (cost_price >= 0)   -- giá vốn 1 đơn vị gốc lúc BÁN
);

create index if not exists ix_sales_returns_invoice on sales_returns (invoice_id);
create index if not exists ix_sales_returns_date    on sales_returns (business_date);
create index if not exists ix_sales_return_lines_ret on sales_return_lines (return_id);
create index if not exists ix_sales_return_lines_il  on sales_return_lines (invoice_line_id);

-- Quyền: chứng từ chỉ ghi thêm — không sửa, không xoá (BR04)
grant select, insert on sales_returns, sales_return_lines to taphoa_app;
revoke update, delete on sales_returns, sales_return_lines from taphoa_app;
grant select on sales_returns, sales_return_lines to taphoa_backup;
revoke all on sales_returns, sales_return_lines from anon, authenticated;
alter table sales_returns      enable row level security;
alter table sales_return_lines enable row level security;
drop policy if exists app_all on sales_returns;
create policy app_all on sales_returns to taphoa_app using (true) with check (true);
drop policy if exists backup_read on sales_returns;
create policy backup_read on sales_returns for select to taphoa_backup using (true);
drop policy if exists app_all on sales_return_lines;
create policy app_all on sales_return_lines to taphoa_app using (true) with check (true);
drop policy if exists backup_read on sales_return_lines;
create policy backup_read on sales_return_lines for select to taphoa_backup using (true);

-- Sổ kho: thêm loại 7 = khách trả hàng (cộng kho)
alter table stock_movements drop constraint if exists stock_movements_type_check;
alter table stock_movements add constraint stock_movements_type_check check (type between 1 and 7);

-- Mã phiếu trả: TH000001…
insert into document_sequences (prefix) values ('TH') on conflict do nothing;

-- ===================== 2. KHÔNG CHO TỒN ÂM =====================
-- Món đang âm → đưa về 0, ghi 1 dòng sổ kho (loại 5 = kiểm kho) để vẫn truy vết được
insert into stock_movements (product_id, type, qty_change, qty_after, ref_type, note, created_by)
select p.id, 5, -p.stock_qty, 0, 'adjust', 'Đưa tồn âm về 0 khi bật chặn tồn âm', o.user_id
  from products p
  cross join lateral (select user_id from user_profiles where role = 'owner' order by created_at limit 1) o
 where p.stock_qty < 0;
update products set stock_qty = 0, updated_at = now() where stock_qty < 0;

alter table products drop constraint if exists products_stock_qty_check;
alter table products add constraint products_stock_qty_check check (stock_qty >= 0);
