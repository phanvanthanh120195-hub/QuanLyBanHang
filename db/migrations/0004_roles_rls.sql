-- Migration 0004: phân quyền & RLS — docs/BE/co-so-du-lieu.md §5, kế hoạch §8.2
-- Mật khẩu role KHÔNG nằm ở đây. Đặt bằng:  pnpm db:roles  (đọc từ .env)

-- Role app dùng hằng ngày (qua Hyperdrive) và role chỉ đọc cho job sao lưu.
-- Role là cấp cluster → kiểm tra trước để chạy lại không lỗi.
do $$
begin
  if not exists (select from pg_roles where rolname = 'taphoa_app') then
    create role taphoa_app login;
  end if;
  if not exists (select from pg_roles where rolname = 'taphoa_backup') then
    create role taphoa_backup login;
  end if;
end $$;

grant usage on schema public to taphoa_app, taphoa_backup;
grant select, insert, update on all tables in schema public to taphoa_app;
grant usage, select on all sequences in schema public to taphoa_app;
grant select on all tables in schema public to taphoa_backup;

-- Sổ sách chỉ được ghi thêm, không sửa (BR04)
revoke update on audit_logs, stock_movements, cash_transactions,
                 invoice_lines, purchase_receipt_lines, price_history from taphoa_app;
-- DELETE: chỉ cấp cho bảng thật sự cần
revoke delete on all tables in schema public from taphoa_app;
grant delete on product_units to taphoa_app;
-- Chỉ trigger (security definer) được tạo hồ sơ; app không tự thêm người dùng
revoke insert on user_profiles from taphoa_app;

-- Chặn role công khai của Supabase (phòng khi Data API bị bật lại)
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;
-- Supabase mặc định tự cấp quyền cho anon/authenticated trên bảng TẠO SAU → tắt luôn
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- RLS cho MỌI bảng: chỉ taphoa_app (đọc/ghi) và taphoa_backup (đọc) có policy
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists app_all on %I', t);
    execute format('create policy app_all on %I to taphoa_app using (true) with check (true)', t);
    execute format('drop policy if exists backup_read on %I', t);
    execute format('create policy backup_read on %I for select to taphoa_backup using (true)', t);
  end loop;
end $$;

-- ⚠️ Thêm bảng mới ở migration sau: lặp lại grant + RLS + 2 policy (checklist: docs/BE/kiem-thu.md §3)
