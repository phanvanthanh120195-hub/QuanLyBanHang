-- Migration 0008: index cho tìm kiếm hàng hoá theo chuỗi không dấu
create index if not exists ix_products_search on products (search_text);
