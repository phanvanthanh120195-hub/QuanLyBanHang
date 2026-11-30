-- CHỈ DÙNG CHO PostgreSQL Ở MÁY DEV / TEST — giả lập những gì Supabase có sẵn.
-- KHÔNG chạy trên Supabase.

create schema if not exists auth;

create table if not exists auth.users (
  id    uuid primary key default gen_random_uuid(),
  email text
);

do $$
begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

-- Supabase mặc định cấp quyền cho anon/authenticated — giả lập để test việc thu hồi quyền
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
