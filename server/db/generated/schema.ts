// ⚠️ FILE SINH TỰ ĐỘNG bởi `pnpm db:pull` — KHÔNG sửa tay. Sửa cấu trúc bằng migration trong db/migrations.
import { pgTable, foreignKey, unique, pgPolicy, check, bigint, varchar, timestamp, smallint, text, uuid, boolean, jsonb, integer, uniqueIndex, index, date, inet } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"
import { users } from "../auth-schema"
import { bytea } from "../custom-types"



export const purchaseReceipts = pgTable("purchase_receipts", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "purchase_receipts_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	code: varchar({ length: 20 }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	supplierId: bigint("supplier_id", { mode: "number" }),
	receivedAt: timestamp("received_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	paidAmount: bigint("paid_amount", { mode: "number" }).default(0).notNull(),
	status: smallint().default(1).notNull(),
	note: text(),
	cancelReason: varchar("cancel_reason", { length: 500 }),
	cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: 'string' }),
	cancelledBy: uuid("cancelled_by"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	createdBy: uuid("created_by").notNull(),
}, (table) => [
	foreignKey({
			columns: [table.supplierId],
			foreignColumns: [suppliers.id],
			name: "purchase_receipts_supplier_id_fkey"
		}),
	foreignKey({
			columns: [table.cancelledBy],
			foreignColumns: [users.id],
			name: "purchase_receipts_cancelled_by_fkey"
		}),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [users.id],
			name: "purchase_receipts_created_by_fkey"
		}),
	unique("purchase_receipts_code_key").on(table.code),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("purchase_receipts_total_amount_check", sql`total_amount >= 0`),
	check("purchase_receipts_status_check", sql`status = ANY (ARRAY[1, 2])`),
	check("purchase_receipts_check", sql`(paid_amount >= 0) AND (paid_amount <= total_amount)`),
	check("purchase_receipts_check1", sql`(status = 2) = ((cancelled_at IS NOT NULL) AND (cancel_reason IS NOT NULL))`),
]);

export const customers = pgTable("customers", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "customers_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: varchar({ length: 100 }).notNull(),
	phone: varchar({ length: 20 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	debtBalance: bigint("debt_balance", { mode: "number" }).default(0).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	debtLimit: bigint("debt_limit", { mode: "number" }),
	note: text(),
	isActive: boolean("is_active").default(true).notNull(),
}, (table) => [
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("customers_debt_balance_check", sql`debt_balance >= 0`),
	check("customers_debt_limit_check", sql`debt_limit >= 0`),
]);

export const settings = pgTable("settings", {
	key: varchar({ length: 50 }).primaryKey().notNull(),
	value: jsonb().notNull(),
}, (table) => [
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
]);

export const documentSequences = pgTable("document_sequences", {
	prefix: varchar({ length: 5 }).primaryKey().notNull(),
	lastNumber: integer("last_number").default(0).notNull(),
}, (table) => [
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
]);

export const categories = pgTable("categories", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "categories_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: varchar({ length: 100 }).notNull(),
	sortOrder: integer("sort_order").default(0).notNull(),
	isActive: boolean("is_active").default(true).notNull(),
}, (table) => [
	unique("categories_name_key").on(table.name),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
]);

export const cashSessions = pgTable("cash_sessions", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "cash_sessions_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	openedAt: timestamp("opened_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	openedBy: uuid("opened_by").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	openingCash: bigint("opening_cash", { mode: "number" }).default(0).notNull(),
	closedAt: timestamp("closed_at", { withTimezone: true, mode: 'string' }),
	closedBy: uuid("closed_by"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	expectedCash: bigint("expected_cash", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	countedCash: bigint("counted_cash", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	difference: bigint({ mode: "number" }),
	note: text(),
}, (table) => [
	uniqueIndex("ux_cash_sessions_one_open").using("btree", sql`(true)`).where(sql`(closed_at IS NULL)`),
	foreignKey({
			columns: [table.openedBy],
			foreignColumns: [users.id],
			name: "cash_sessions_opened_by_fkey"
		}),
	foreignKey({
			columns: [table.closedBy],
			foreignColumns: [users.id],
			name: "cash_sessions_closed_by_fkey"
		}),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("cash_sessions_opening_cash_check", sql`opening_cash >= 0`),
	check("cash_sessions_counted_cash_check", sql`counted_cash >= 0`),
	check("cash_sessions_check", sql`(closed_at IS NULL) = (counted_cash IS NULL)`),
	check("cash_sessions_check1", sql`(difference IS NULL) OR (difference = (counted_cash - expected_cash))`),
]);

export const invoices = pgTable("invoices", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "invoices_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	code: varchar({ length: 20 }).notNull(),
	requestId: uuid("request_id").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	customerId: bigint("customer_id", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cashSessionId: bigint("cash_session_id", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	eventId: bigint("event_id", { mode: "number" }),
	businessDate: date("business_date").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	subtotal: bigint({ mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	discount: bigint({ mode: "number" }).default(0).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	total: bigint({ mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cashAmount: bigint("cash_amount", { mode: "number" }).default(0).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	transferAmount: bigint("transfer_amount", { mode: "number" }).default(0).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	debtAmount: bigint("debt_amount", { mode: "number" }).default(0).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cashReceived: bigint("cash_received", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	changeGiven: bigint("change_given", { mode: "number" }).default(0).notNull(),
	status: smallint().default(1).notNull(),
	isOffline: boolean("is_offline").default(false).notNull(),
	needsReview: boolean("needs_review").default(false).notNull(),
	cancelReason: varchar("cancel_reason", { length: 500 }),
	cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: 'string' }),
	cancelledBy: uuid("cancelled_by"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	createdBy: uuid("created_by").notNull(),
}, (table) => [
	index("ix_invoices_business_date").using("btree", table.businessDate.asc().nullsLast().op("int2_ops"), table.status.asc().nullsLast().op("date_ops")),
	index("ix_invoices_created_by_date").using("btree", table.createdBy.asc().nullsLast().op("date_ops"), table.businessDate.asc().nullsLast().op("date_ops")),
	index("ix_invoices_customer").using("btree", table.customerId.asc().nullsLast().op("int8_ops")).where(sql`(customer_id IS NOT NULL)`),
	index("ix_invoices_event").using("btree", table.eventId.asc().nullsLast().op("int8_ops")).where(sql`(event_id IS NOT NULL)`),
	foreignKey({
			columns: [table.customerId],
			foreignColumns: [customers.id],
			name: "invoices_customer_id_fkey"
		}),
	foreignKey({
			columns: [table.cashSessionId],
			foreignColumns: [cashSessions.id],
			name: "invoices_cash_session_id_fkey"
		}),
	foreignKey({
			columns: [table.eventId],
			foreignColumns: [events.id],
			name: "invoices_event_id_fkey"
		}),
	foreignKey({
			columns: [table.cancelledBy],
			foreignColumns: [users.id],
			name: "invoices_cancelled_by_fkey"
		}),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [users.id],
			name: "invoices_created_by_fkey"
		}),
	unique("invoices_code_key").on(table.code),
	unique("invoices_request_id_key").on(table.requestId),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("invoices_check1", sql`total = (subtotal - discount)`),
	check("invoices_subtotal_check", sql`subtotal >= 0`),
	check("invoices_discount_check", sql`discount >= 0`),
	check("invoices_cash_amount_check", sql`cash_amount >= 0`),
	check("invoices_transfer_amount_check", sql`transfer_amount >= 0`),
	check("invoices_debt_amount_check", sql`debt_amount >= 0`),
	check("invoices_cash_received_check", sql`cash_received >= 0`),
	check("invoices_change_given_check", sql`change_given >= 0`),
	check("invoices_status_check", sql`status = ANY (ARRAY[1, 2])`),
	check("invoices_check", sql`discount <= subtotal`),
	check("invoices_check2", sql`((cash_amount + transfer_amount) + debt_amount) = total`),
	check("invoices_check3", sql`(debt_amount = 0) OR (customer_id IS NOT NULL)`),
	check("invoices_check4", sql`(cash_received IS NULL) OR ((cash_received >= cash_amount) AND (change_given = (cash_received - cash_amount)))`),
	check("invoices_check5", sql`(status = 2) = ((cancelled_at IS NOT NULL) AND (cancel_reason IS NOT NULL))`),
]);

export const events = pgTable("events", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "events_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: varchar({ length: 100 }).notNull(),
	startAt: timestamp("start_at", { withTimezone: true, mode: 'string' }).notNull(),
	endAt: timestamp("end_at", { withTimezone: true, mode: 'string' }).notNull(),
	note: text(),
}, (table) => [
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("events_check", sql`end_at > start_at`),
]);

export const stocktakes = pgTable("stocktakes", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "stocktakes_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	code: varchar({ length: 20 }).notNull(),
	status: smallint().default(1).notNull(),
	note: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	createdBy: uuid("created_by").notNull(),
	completedAt: timestamp("completed_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [users.id],
			name: "stocktakes_created_by_fkey"
		}),
	unique("stocktakes_code_key").on(table.code),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("stocktakes_status_check", sql`status = ANY (ARRAY[1, 2])`),
]);

export const stocktakeLines = pgTable("stocktake_lines", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "stocktake_lines_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	stocktakeId: bigint("stocktake_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	productId: bigint("product_id", { mode: "number" }).notNull(),
	systemQty: integer("system_qty").notNull(),
	countedQty: integer("counted_qty"),
}, (table) => [
	foreignKey({
			columns: [table.stocktakeId],
			foreignColumns: [stocktakes.id],
			name: "stocktake_lines_stocktake_id_fkey"
		}),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [products.id],
			name: "stocktake_lines_product_id_fkey"
		}),
	unique("stocktake_lines_stocktake_id_product_id_key").on(table.stocktakeId, table.productId),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("stocktake_lines_counted_qty_check", sql`counted_qty >= 0`),
]);

export const auditLogs = pgTable("audit_logs", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "audit_logs_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	userId: uuid("user_id"),
	action: varchar({ length: 50 }).notNull(),
	entity: varchar({ length: 50 }),
	entityId: varchar("entity_id", { length: 50 }),
	oldValues: jsonb("old_values"),
	newValues: jsonb("new_values"),
	ipAddress: inet("ip_address"),
}, (table) => [
	index("ix_audit_logs_at").using("btree", table.at.desc().nullsFirst().op("timestamptz_ops")),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
]);

export const stockMovements = pgTable("stock_movements", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "stock_movements_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	productId: bigint("product_id", { mode: "number" }).notNull(),
	type: smallint().notNull(),
	qtyChange: integer("qty_change").notNull(),
	qtyAfter: integer("qty_after").notNull(),
	refType: varchar("ref_type", { length: 30 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	refId: bigint("ref_id", { mode: "number" }),
	note: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	createdBy: uuid("created_by").notNull(),
}, (table) => [
	index("ix_stock_movements_product").using("btree", table.productId.asc().nullsLast().op("int8_ops"), table.createdAt.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [products.id],
			name: "stock_movements_product_id_fkey"
		}),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [users.id],
			name: "stock_movements_created_by_fkey"
		}),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("stock_movements_qty_change_check", sql`qty_change <> 0`),
	check("stock_movements_check", sql`(type <> 6) OR (note IS NOT NULL)`),
	check("stock_movements_type_check", sql`(type >= 1) AND (type <= 7)`),
]);

export const products = pgTable("products", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "products_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	code: varchar({ length: 30 }).notNull(),
	name: varchar({ length: 200 }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	categoryId: bigint("category_id", { mode: "number" }),
	baseUnit: varchar("base_unit", { length: 20 }).notNull(),
	barcode: varchar({ length: 30 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	salePrice: bigint("sale_price", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	costPrice: bigint("cost_price", { mode: "number" }).default(0).notNull(),
	stockQty: integer("stock_qty").default(0).notNull(),
	minStock: integer("min_stock").default(0).notNull(),
	trackExpiry: boolean("track_expiry").default(false).notNull(),
	isQuickPick: boolean("is_quick_pick").default(false).notNull(),
	isActive: boolean("is_active").default(true).notNull(),
	version: integer().default(1).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	searchText: text("search_text").default('').notNull(),
	maxStock: integer("max_stock"),
	brand: varchar({ length: 100 }),
	location: varchar({ length: 100 }),
	weight: varchar({ length: 30 }),
	imageVersion: integer("image_version"),
}, (table) => [
	index("ix_products_active_quick").using("btree", table.isActive.asc().nullsLast().op("bool_ops"), table.isQuickPick.asc().nullsLast().op("bool_ops")),
	index("ix_products_category").using("btree", table.categoryId.asc().nullsLast().op("int8_ops")),
	index("ix_products_created_at").using("btree", table.createdAt.asc().nullsLast().op("timestamptz_ops")),
	index("ix_products_search").using("btree", table.searchText.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.categoryId],
			foreignColumns: [categories.id],
			name: "products_category_id_fkey"
		}),
	unique("products_code_key").on(table.code),
	unique("products_barcode_key").on(table.barcode),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("products_sale_price_check", sql`sale_price >= 0`),
	check("products_cost_price_check", sql`cost_price >= 0`),
	check("products_min_stock_check", sql`min_stock >= 0`),
	check("products_max_stock_check", sql`max_stock >= 0`),
	check("products_stock_qty_check", sql`stock_qty >= 0`),
]);

export const cashTransactions = pgTable("cash_transactions", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "cash_transactions_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	code: varchar({ length: 20 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cashSessionId: bigint("cash_session_id", { mode: "number" }),
	type: smallint().notNull(),
	method: smallint().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	amount: bigint({ mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	customerId: bigint("customer_id", { mode: "number" }),
	refType: varchar("ref_type", { length: 30 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	refId: bigint("ref_id", { mode: "number" }),
	note: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	createdBy: uuid("created_by").notNull(),
}, (table) => [
	index("ix_cash_tx_customer").using("btree", table.customerId.asc().nullsLast().op("int8_ops")).where(sql`(customer_id IS NOT NULL)`),
	index("ix_cash_tx_session").using("btree", table.cashSessionId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.cashSessionId],
			foreignColumns: [cashSessions.id],
			name: "cash_transactions_cash_session_id_fkey"
		}),
	foreignKey({
			columns: [table.customerId],
			foreignColumns: [customers.id],
			name: "cash_transactions_customer_id_fkey"
		}),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [users.id],
			name: "cash_transactions_created_by_fkey"
		}),
	unique("cash_transactions_code_key").on(table.code),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("cash_transactions_type_check", sql`(type >= 1) AND (type <= 9)`),
	check("cash_transactions_method_check", sql`method = ANY (ARRAY[1, 2])`),
	check("cash_transactions_amount_check", sql`amount <> 0`),
]);

export const invoiceLines = pgTable("invoice_lines", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "invoice_lines_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	invoiceId: bigint("invoice_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	productId: bigint("product_id", { mode: "number" }).notNull(),
	productName: varchar("product_name", { length: 200 }).notNull(),
	unitName: varchar("unit_name", { length: 20 }).notNull(),
	factor: integer().notNull(),
	quantity: integer().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	unitPrice: bigint("unit_price", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	costPrice: bigint("cost_price", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	lineDiscount: bigint("line_discount", { mode: "number" }).default(0).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	lineTotal: bigint("line_total", { mode: "number" }).notNull(),
}, (table) => [
	index("ix_invoice_lines_invoice").using("btree", table.invoiceId.asc().nullsLast().op("int8_ops")),
	index("ix_invoice_lines_product").using("btree", table.productId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.invoiceId],
			foreignColumns: [invoices.id],
			name: "invoice_lines_invoice_id_fkey"
		}),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [products.id],
			name: "invoice_lines_product_id_fkey"
		}),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("invoice_lines_factor_check", sql`factor >= 1`),
	check("invoice_lines_quantity_check", sql`quantity > 0`),
	check("invoice_lines_unit_price_check", sql`unit_price >= 0`),
	check("invoice_lines_cost_price_check", sql`cost_price >= 0`),
	check("invoice_lines_line_discount_check", sql`line_discount >= 0`),
	check("invoice_lines_line_total_check", sql`line_total >= 0`),
	check("invoice_lines_check", sql`line_total = ((quantity * unit_price) - line_discount)`),
]);

export const purchaseReceiptLines = pgTable("purchase_receipt_lines", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "purchase_receipt_lines_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	receiptId: bigint("receipt_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	productId: bigint("product_id", { mode: "number" }).notNull(),
	unitName: varchar("unit_name", { length: 20 }).notNull(),
	factor: integer().notNull(),
	quantity: integer().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	unitCost: bigint("unit_cost", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	lineTotal: bigint("line_total", { mode: "number" }).notNull(),
	expiryDate: date("expiry_date"),
}, (table) => [
	index("ix_purchase_lines_expiry").using("btree", table.expiryDate.asc().nullsLast().op("date_ops")).where(sql`(expiry_date IS NOT NULL)`),
	index("ix_purchase_lines_receipt").using("btree", table.receiptId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.receiptId],
			foreignColumns: [purchaseReceipts.id],
			name: "purchase_receipt_lines_receipt_id_fkey"
		}),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [products.id],
			name: "purchase_receipt_lines_product_id_fkey"
		}),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("purchase_receipt_lines_factor_check", sql`factor >= 1`),
	check("purchase_receipt_lines_quantity_check", sql`quantity > 0`),
	check("purchase_receipt_lines_unit_cost_check", sql`unit_cost >= 0`),
	check("purchase_receipt_lines_check", sql`line_total = (quantity * unit_cost)`),
]);

export const priceHistory = pgTable("price_history", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "price_history_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	productId: bigint("product_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	productUnitId: bigint("product_unit_id", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	salePrice: bigint("sale_price", { mode: "number" }).notNull(),
	validFrom: timestamp("valid_from", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	createdBy: uuid("created_by").notNull(),
}, (table) => [
	index("ix_price_history_product").using("btree", table.productId.asc().nullsLast().op("int8_ops"), table.validFrom.desc().nullsFirst().op("int8_ops")),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [products.id],
			name: "price_history_product_id_fkey"
		}),
	foreignKey({
			columns: [table.productUnitId],
			foreignColumns: [productUnits.id],
			name: "price_history_product_unit_id_fkey"
		}),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [users.id],
			name: "price_history_created_by_fkey"
		}),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("price_history_sale_price_check", sql`sale_price >= 0`),
]);

export const userProfiles = pgTable("user_profiles", {
	userId: uuid("user_id").primaryKey().notNull(),
	email: varchar({ length: 255 }).notNull(),
	displayName: varchar("display_name", { length: 100 }).notNull(),
	role: varchar({ length: 10 }).default('seller').notNull(),
	isActive: boolean("is_active").default(false).notNull(),
	pinHash: varchar("pin_hash", { length: 128 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "user_profiles_user_id_fkey"
		}).onDelete("restrict"),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("user_profiles_role_check", sql`(role)::text = ANY ((ARRAY['owner'::character varying, 'seller'::character varying])::text[])`),
]);

export const productUnits = pgTable("product_units", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "product_units_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	productId: bigint("product_id", { mode: "number" }).notNull(),
	unitName: varchar("unit_name", { length: 20 }).notNull(),
	factor: integer().notNull(),
	barcode: varchar({ length: 30 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	salePrice: bigint("sale_price", { mode: "number" }),
	isActive: boolean("is_active").default(true).notNull(),
}, (table) => [
	index("ix_product_units_product").using("btree", table.productId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [products.id],
			name: "product_units_product_id_fkey"
		}),
	unique("product_units_product_id_unit_name_key").on(table.productId, table.unitName),
	unique("product_units_barcode_key").on(table.barcode),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("product_units_factor_check", sql`factor > 1`),
	check("product_units_sale_price_check", sql`sale_price >= 0`),
]);

export const suppliers = pgTable("suppliers", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "suppliers_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: varchar({ length: 200 }).notNull(),
	phone: varchar({ length: 20 }),
	note: text(),
	isActive: boolean("is_active").default(true).notNull(),
	code: varchar({ length: 20 }).notNull(),
	email: varchar({ length: 200 }),
	address: varchar({ length: 300 }),
	province: varchar({ length: 100 }),
	ward: varchar({ length: 100 }),
}, (table) => [
	uniqueIndex("ux_suppliers_code").using("btree", sql`lower((code)::text)`),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
]);

export const salesReturns = pgTable("sales_returns", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "sales_returns_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	code: varchar({ length: 20 }).notNull(),
	requestId: uuid("request_id").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	invoiceId: bigint("invoice_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cashSessionId: bigint("cash_session_id", { mode: "number" }),
	businessDate: date("business_date").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	totalRefund: bigint("total_refund", { mode: "number" }).notNull(),
	refundMethod: smallint("refund_method").notNull(),
	reason: varchar({ length: 500 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	createdBy: uuid("created_by").notNull(),
}, (table) => [
	index("ix_sales_returns_date").using("btree", table.businessDate.asc().nullsLast().op("date_ops")),
	index("ix_sales_returns_invoice").using("btree", table.invoiceId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.invoiceId],
			foreignColumns: [invoices.id],
			name: "sales_returns_invoice_id_fkey"
		}),
	foreignKey({
			columns: [table.cashSessionId],
			foreignColumns: [cashSessions.id],
			name: "sales_returns_cash_session_id_fkey"
		}),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [users.id],
			name: "sales_returns_created_by_fkey"
		}),
	unique("sales_returns_code_key").on(table.code),
	unique("sales_returns_request_id_key").on(table.requestId),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("sales_returns_total_refund_check", sql`total_refund >= 0`),
	check("sales_returns_refund_method_check", sql`refund_method = ANY (ARRAY[1, 2])`),
]);

export const salesReturnLines = pgTable("sales_return_lines", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "sales_return_lines_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	returnId: bigint("return_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	invoiceLineId: bigint("invoice_line_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	productId: bigint("product_id", { mode: "number" }).notNull(),
	productName: varchar("product_name", { length: 200 }).notNull(),
	unitName: varchar("unit_name", { length: 20 }).notNull(),
	factor: integer().notNull(),
	quantity: integer().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	refundAmount: bigint("refund_amount", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	costPrice: bigint("cost_price", { mode: "number" }).notNull(),
}, (table) => [
	index("ix_sales_return_lines_il").using("btree", table.invoiceLineId.asc().nullsLast().op("int8_ops")),
	index("ix_sales_return_lines_ret").using("btree", table.returnId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.returnId],
			foreignColumns: [salesReturns.id],
			name: "sales_return_lines_return_id_fkey"
		}),
	foreignKey({
			columns: [table.invoiceLineId],
			foreignColumns: [invoiceLines.id],
			name: "sales_return_lines_invoice_line_id_fkey"
		}),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [products.id],
			name: "sales_return_lines_product_id_fkey"
		}),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("sales_return_lines_factor_check", sql`factor >= 1`),
	check("sales_return_lines_quantity_check", sql`quantity > 0`),
	check("sales_return_lines_refund_amount_check", sql`refund_amount >= 0`),
	check("sales_return_lines_cost_price_check", sql`cost_price >= 0`),
]);

export const productImages = pgTable("product_images", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	productId: bigint("product_id", { mode: "number" }).primaryKey().notNull(),
	mime: varchar({ length: 20 }).notNull(),
	data: bytea("data").notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.productId],
			foreignColumns: [products.id],
			name: "product_images_product_id_fkey"
		}),
	pgPolicy("backup_read", { as: "permissive", for: "select", to: ["taphoa_backup"], using: sql`true` }),
	pgPolicy("app_all", { as: "permissive", for: "all", to: ["taphoa_app"] }),
	check("product_images_mime_check", sql`(mime)::text = ANY ((ARRAY['image/webp'::character varying, 'image/jpeg'::character varying, 'image/png'::character varying])::text[])`),
	check("product_images_data_check", sql`(octet_length(data) >= 1) AND (octet_length(data) <= 300000)`),
]);
