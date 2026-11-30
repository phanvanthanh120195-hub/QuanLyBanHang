-- Migration 0005: dữ liệu ban đầu
-- Nguồn: docs/BE/co-so-du-lieu.md (giữ khớp với tài liệu)

insert into document_sequences (prefix) values ('HD'), ('PN'), ('PT'), ('PC'), ('KK');

insert into settings (key, value) values
  ('shopName',           '"Tạp hoá"'),
  ('allowNegativeStock', 'true'),
  ('sellerMaxDiscount',  '0'),
  ('sellerCanPurchase',  'false'),
  ('bankAccount',        'null');

insert into categories (name, sort_order) values
  ('Nước ngọt', 1), ('Bia', 2), ('Nước suối', 3), ('Sữa', 4),
  ('Trà - Cà phê', 5), ('Nước tăng lực', 6), ('Khác', 99);
