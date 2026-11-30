-- Migration 0007: tồn tối đa (tuỳ chọn) — dùng cho gợi ý số lượng nhập hàng sau này.
-- File TÁI TẠO ngày 01/12/2026 theo cấu trúc đã có trên Supabase (bản gốc bị mất).
alter table products add column if not exists max_stock integer;
do $$
begin
  if not exists (select from pg_constraint where conname = 'products_max_stock_check') then
    alter table products add constraint products_max_stock_check check (max_stock >= 0);
  end if;
end $$;
