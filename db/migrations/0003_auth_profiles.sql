-- Migration 0003: hồ sơ người dùng gắn với Supabase Auth
-- docs/BE/co-so-du-lieu.md §4 · docs/BE/bao-mat.md §4

-- Tài khoản mới (Chủ mời trong dashboard Supabase) → tự tạo hồ sơ ở trạng thái CHƯA kích hoạt
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_profiles (user_id, email, display_name, role, is_active)
  values (new.id, coalesce(new.email, ''), coalesce(nullif(split_part(new.email, '@', 1), ''), 'Người dùng'), 'seller', false)
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Đồng bộ email khi người dùng đổi email trong Supabase Auth
create or replace function public.handle_user_email_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.user_profiles set email = coalesce(new.email, '') where user_id = new.id;
  return new;
end $$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- Tài khoản đã có TRƯỚC khi chạy migration này (trigger không chạy ngược lại) → tạo hồ sơ bù
insert into public.user_profiles (user_id, email, display_name, role, is_active)
select id, coalesce(email, ''), coalesce(nullif(split_part(email, '@', 1), ''), 'Người dùng'), 'seller', false
from auth.users
on conflict (user_id) do nothing;

-- Chủ tiệm: KHÔNG ghi uuid vào migration. Chạy 1 lần:  pnpm db:set-owner <uuid>
