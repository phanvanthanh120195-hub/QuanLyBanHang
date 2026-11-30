-- Migration 0002: index
-- Nguồn: docs/BE/co-so-du-lieu.md (giữ khớp với tài liệu)

create index ix_invoices_business_date   on invoices (business_date, status);
create index ix_invoices_created_by_date on invoices (created_by, business_date);
create index ix_invoices_customer        on invoices (customer_id) where customer_id is not null;
create index ix_invoices_event           on invoices (event_id) where event_id is not null;
create index ix_invoice_lines_invoice    on invoice_lines (invoice_id);
create index ix_invoice_lines_product    on invoice_lines (product_id);
create index ix_purchase_lines_receipt   on purchase_receipt_lines (receipt_id);
create index ix_purchase_lines_expiry    on purchase_receipt_lines (expiry_date) where expiry_date is not null;
create index ix_stock_movements_product  on stock_movements (product_id, created_at);
create index ix_cash_tx_session          on cash_transactions (cash_session_id);
create index ix_cash_tx_customer         on cash_transactions (customer_id) where customer_id is not null;
create index ix_price_history_product    on price_history (product_id, valid_from desc);
create index ix_audit_logs_at            on audit_logs (at desc);
create index ix_products_active_quick    on products (is_active, is_quick_pick);
create index ix_product_units_product    on product_units (product_id);
