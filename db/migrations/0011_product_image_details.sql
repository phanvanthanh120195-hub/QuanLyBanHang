-- Migration 0011: ảnh hàng hoá + thông tin thêm (thương hiệu, vị trí, trọng lượng). Chỉ THÊM, idempotent.

alter table products add column if not exists brand         varchar(100);
alter table products add column if not exists location      varchar(100);   -- vị trí để hàng (kệ, tủ lạnh…)
alter table products add column if not exists weight        varchar(30);    -- "55gr", "1,5 lít"
alter table products add column if not exists image_version integer;        -- null = chưa có ảnh; tăng mỗi lần đổi ảnh → URL mới, không dính cache

-- Ảnh để bảng riêng: danh sách/catalog không phải đọc dữ liệu ảnh.
-- FE đã nén (WebP/JPEG, cạnh dài ≤ 480px) → thường 20–60 KB; chặn cứng 300 KB.
create table if not exists product_images (
  product_id bigint      primary key references products(id),
  mime       varchar(20) not null check (mime in ('image/webp', 'image/jpeg', 'image/png')),
  data       bytea       not null check (octet_length(data) between 1 and 300000),
  updated_at timestamptz not null default now()
);

-- Không phải sổ sách → được sửa/xoá (đổi ảnh, gỡ ảnh)
grant select, insert, update, delete on product_images to taphoa_app;
grant select on product_images to taphoa_backup;
revoke all on product_images from anon, authenticated;
alter table product_images enable row level security;
drop policy if exists app_all on product_images;
create policy app_all on product_images to taphoa_app using (true) with check (true);
drop policy if exists backup_read on product_images;
create policy backup_read on product_images for select to taphoa_backup using (true);
