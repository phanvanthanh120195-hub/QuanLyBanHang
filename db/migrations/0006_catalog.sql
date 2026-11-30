-- Migration 0006: hàng hoá (M2)
-- Lưu ý: file này được VIẾT LẠI ngày 01/12/2026 để khớp với cấu trúc đã áp lên Supabase
-- (bản gốc của phiên trước bị mất). Mọi lệnh đều idempotent.

-- Tìm kiếm không dấu: chuỗi đã chuẩn hoá (bỏ dấu, chữ thường) do app ghi — shared/core/text.ts
alter table products add column if not exists search_text text not null default '';

-- Đơn vị quy đổi: không xoá cứng (lịch sử giá tham chiếu tới) → ẩn bằng is_active
alter table product_units add column if not exists is_active boolean not null default true;
revoke delete on product_units from taphoa_app;

create index if not exists ix_products_category on products (category_id);
create index if not exists ix_products_created_at on products (created_at);

-- Mã sản phẩm tự sinh: SP00001…
insert into document_sequences (prefix) values ('SP') on conflict do nothing;
