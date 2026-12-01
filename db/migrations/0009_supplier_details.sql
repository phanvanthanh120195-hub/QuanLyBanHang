-- Migration 0009: thêm thông tin nhà cung cấp — mã, email, địa chỉ (tỉnh/thành, phường/xã theo
-- đơn vị hành chính 2 cấp từ 01/07/2025). Chỉ THÊM cột, không xoá/sửa dữ liệu cũ. Idempotent.

alter table suppliers add column if not exists code     varchar(20);
alter table suppliers add column if not exists email    varchar(200);
alter table suppliers add column if not exists address  varchar(300);
alter table suppliers add column if not exists province varchar(100);
alter table suppliers add column if not exists ward     varchar(100);

-- Mã tự sinh: NCC000001…
insert into document_sequences (prefix) values ('NCC') on conflict do nothing;

-- Cấp mã cho nhà cung cấp đã có (theo thứ tự tạo) rồi đẩy dãy mã lên cho khớp
with numbered as (
  select id, row_number() over (order by id) as n from suppliers where code is null
), base as (
  select last_number from document_sequences where prefix = 'NCC'
)
update suppliers s
   set code = 'NCC' || lpad((base.last_number + numbered.n)::text, 6, '0')
  from numbered, base
 where s.id = numbered.id;

update document_sequences
   set last_number = greatest(last_number, coalesce(
         (select max(substring(code from 4)::bigint) from suppliers where code ~ '^NCC[0-9]{1,15}$'), 0))
 where prefix = 'NCC';

alter table suppliers alter column code set not null;
create unique index if not exists ux_suppliers_code on suppliers (lower(code));
