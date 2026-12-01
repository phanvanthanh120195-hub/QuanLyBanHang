# Nghiệp vụ phía server (services)

> Quy tắc gốc: BR01–BR13 trong [ke-hoach-trien-khai-tap-hoa.md §6](../ke-hoach-trien-khai-tap-hoa.md#6-quy-tắc-nghiệp-vụ-về-tiền--kho).
> File này mô tả **các bước cụ thể** để code `server/services/*` và `shared/core/*`.

## 1. Nền tảng dùng chung

### 1.1 `shared/core/money.ts`

Xem code mẫu ở [kế hoạch §3.4](../ke-hoach-trien-khai-tap-hoa.md#34-tính-tiền-an-toàn-trong-typescript). Mọi phép tính tiền ở service **bắt buộc** đi qua `vnd()`, `sum()`, `times()`, `divRound()`.

### 1.2 `shared/core/pricing.ts`: tính tiền giỏ hàng (FE và BE dùng chung)

```ts
export interface PricedLine { unitPrice: Vnd; quantity: number; lineDiscount: Vnd }

export function lineTotal(l: PricedLine): Vnd {
  const gross = times(l.unitPrice, l.quantity)
  if (l.lineDiscount > gross) throw new Error('Giảm giá dòng lớn hơn tiền hàng')
  return vnd(gross - l.lineDiscount)
}

export function invoiceTotals(lines: PricedLine[], discount: Vnd) {
  const subtotal = sum(...lines.map(lineTotal))
  if (discount > subtotal) throw new Error('Giảm giá lớn hơn tổng tiền')
  return { subtotal, discount, total: vnd(subtotal - discount) }
}
```

FE dùng hàm này để **hiển thị**, BE dùng để **quyết định**. Cùng một hàm nên hai bên không bao giờ tính lệch nhau. Nếu vẫn lệch thì nguyên nhân chỉ có thể là giá đã đổi, và server trả `PRICE_CHANGED`.

### 1.3 `shared/core/cost.ts`: giá vốn bình quân (BR07)

```ts
/** stockQty, inQty: số đơn vị GỐC. inTotalCost: tổng tiền của lô nhập. */
export function newAverageCost(stockQty: number, avgCost: Vnd, inQty: number, inTotalCost: Vnd): Vnd {
  if (inQty <= 0) throw new Error('Số lượng nhập phải > 0')
  if (stockQty <= 0) return divRound(inTotalCost, inQty)          // tồn âm hoặc 0: lấy giá lô mới
  return divRound(stockQty * avgCost + inTotalCost, stockQty + inQty)
}
```

Dùng **tổng tiền lô** (`quantity × unitCost`) chứ không dùng giá 1 lon đã làm tròn, để không cộng dồn sai số. Ví dụ: 1 thùng 24 lon giá 220.000đ nghĩa là 220.000 / 24 = 9.166,67, và chỉ làm tròn **một lần** ở bước cuối.

### 1.4 Ngày kinh doanh (BR11)

```ts
export const businessDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d)   // "2026-11-29"
```

### 1.5 Mã chứng từ (BR12)

```sql
update document_sequences set last_number = last_number + 1
where prefix = $1 returning last_number;
```

Câu `UPDATE … RETURNING` tự khoá dòng tới hết transaction, nên 2 máy bán cùng lúc không bao giờ ra trùng mã. Định dạng: `HD` + số đệm 6 chữ số, ví dụ `HD000123`.

### 1.6 Khung một service

```ts
export async function createSale(db: Db, user: CurrentUser, input: CreateSaleInput) {
  return db.transaction(async (tx) => {
    // … mọi bước ghi DB đều nằm trong transaction này
    // ném AppError('BUSINESS_RULE', '…') là transaction tự rollback
  })
}
```

- Lỗi nghiệp vụ dùng một lớp `AppError(code, message, details?)`. Handler chung đổi lỗi này thành HTTP theo [api.md §1.1](api.md#11-định-dạng-lỗi).
- Mỗi thao tác quan trọng ghi 1 dòng `audit_logs` **trong cùng transaction**.

---

## 2. Bán hàng

### 2.1 `createSale`: các bước

```
0. Zod kiểm tra input (shared/schemas/sale.ts).
1. Đã có invoice với request_id này?  → trả lại hoá đơn đó (HTTP 200). KẾT THÚC.
2. BEGIN TRANSACTION
3. Đọc sản phẩm + đơn vị trong giỏ:
     select … from products where id = any($ids) and is_active
     select … from product_units where id = any($unitIds)
   - Thiếu hoặc ngừng bán → 422.
   - unitPrice = unit ? unit.sale_price : product.sale_price   (giá từ DB — BR02)
   - unit.sale_price null (đơn vị chỉ để nhập hàng) → 422.
4. Tính tiền bằng invoiceTotals() (§1.2).
   - total ≠ input.expectedTotal → 409 PRICE_CHANGED { serverTotal }.
5. Kiểm tra thanh toán:
   - cash + transfer + debt = total
   - cashReceived (nếu có) ≥ cash → changeGiven = cashReceived − cash
   - debt > 0 → bắt buộc customerId; customer.debt_balance + debt ≤ debt_limit (nếu có)   [GĐ2]
   - Người bán: tổng giảm giá ≤ settings.sellerMaxDiscount
6. Lấy phiên két đang mở; chưa có thì tự mở (opening_cash = 0).
7. Cấp mã HD (§1.5). Tìm event đang diễn ra (start_at ≤ now < end_at) [GĐ3].
8. INSERT invoices (… request_id …).
   - Lỗi unique ở request_id (2 request trùng chạy song song) → rollback, đọc lại hoá đơn đã có, trả về.
9. INSERT invoice_lines: chụp product_name, unit_name, factor, unit_price,
   cost_price = products.cost_price (giá vốn 1 đơn vị gốc lúc bán — BR08).
10. Trừ kho — XỬ LÝ THEO THỨ TỰ product_id TĂNG DẦN (tránh deadlock khi 2 máy bán cùng lúc):
     update products set stock_qty = stock_qty - $baseQty
     where id = $id and stock_qty >= $baseQty returning stock_qty
   baseQty = quantity × factor. Gộp các dòng cùng sản phẩm (lon + thùng) thành 1 lệnh.
   - Không có dòng nào được cập nhật (không đủ hàng) → 422. KHÔNG cho tồn âm (DB còn có CHECK stock_qty >= 0).
     Huỷ phiếu nhập mà hàng đã bán bớt cũng bị chặn theo cách này.
   - INSERT stock_movements (type 2, qty_change = −baseQty, qty_after, ref 'invoice').
11. Sổ quỹ (BR01: số dương = vào quỹ):
   - cash > 0     → cash_transactions (type 1, method 1, amount = +cash)
   - transfer > 0 → cash_transactions (type 1, method 2, amount = +transfer)
   - debt > 0     → update customers set debt_balance = debt_balance + $debt   [GĐ2]
12. INSERT audit_logs (action 'SaleCreate', entity_id = code, new_values = {total, lines}).
13. COMMIT → trả 201.
```

### 2.2 `cancelSale` (chỉ Chủ, bắt buộc lý do)

```
1. BEGIN
2. update invoices set status = 2, cancelled_at = now(), cancelled_by = $u, cancel_reason = $r
   where id = $id and status = 1 returning *
   - Không có dòng nào: hoá đơn không tồn tại (404) hoặc đã huỷ (409 ALREADY_CANCELLED).
3. Hoàn kho theo product_id tăng dần: stock_qty += baseQty; stock_movements type 3 (+).
4. Sổ quỹ: với mỗi dòng type 1 của hoá đơn → thêm dòng type 2, amount ÂM, cùng method,
   gắn vào phiên két ĐANG MỞ (không phải phiên cũ).
5. debt_amount > 0 → customers.debt_balance −= debt_amount.
6. audit_logs (action 'SaleCancel', old/new status, reason). COMMIT.
```

> Huỷ hoá đơn **không** sửa `cost_price` của sản phẩm. Hàng trả lại kho được coi như có giá vốn bằng giá bình quân hiện tại.

---

## 3. Nhập hàng & giá vốn bình quân

### 3.1 `createPurchase`

```
1. Zod; BEGIN.
2. Cấp mã PN.
3. Mỗi dòng: factor = unit ? unit.factor : 1; baseQty = quantity × factor; lineTotal = quantity × unitCost.
4. Gộp theo product_id, xử lý theo thứ tự tăng dần:
     select stock_qty, cost_price from products where id = $id FOR UPDATE    ← khoá dòng: đọc–tính–ghi
     newCost = newAverageCost(stock_qty, cost_price, Σ baseQty, Σ lineTotal)
     update products set stock_qty = stock_qty + Σ baseQty, cost_price = newCost, updated_at = now()
     INSERT stock_movements (type 1, +Σ baseQty, qty_after, ref 'purchase')
5. INSERT purchase_receipts + purchase_receipt_lines (total_amount = Σ lineTotal).
6. paid_amount > 0 → cash_transactions (type 4, amount = −paid_amount).
7. audit_logs. COMMIT.
```

### 3.2 `cancelPurchase` (chỉ Chủ)

- Đổi `status` sang 2 (điều kiện `status = 1`), trừ lại tồn kho (tồn có thể âm), `stock_movements` type 4.
- Đã trả NCC thì ghi `cash_transactions` type 9 (hoàn tiền), `amount = +paid_amount`.
- **Không tính ngược giá vốn.** Tính ngược chính xác rất phức tạp khi đã có bán xen giữa. Chấp nhận sai số nhỏ, và lần nhập sau sẽ kéo giá vốn về đúng.

---

## 4. Kho [GĐ2]

| Nghiệp vụ | Các bước |
|---|---|
| **Xuất huỷ** | `update products set stock_qty = stock_qty − q`, `stock_movements` type 6 + `note` bắt buộc, audit |
| **Tạo phiếu kiểm kho** | Cấp mã KK. Mỗi sản phẩm được chọn: `stocktake_lines.system_qty = stock_qty` tại thời điểm tạo |
| **Nhập số đếm** | Chỉ khi `status = 1`. Cập nhật `counted_qty` |
| **Cân bằng kho** | Mỗi dòng có `counted_qty`: `diff = counted_qty − system_qty − (số đã bán/nhập từ lúc tạo phiếu)`. Đơn giản nhất: `diff = counted_qty − stock_qty hiện tại`. `diff ≠ 0` thì cập nhật tồn + `stock_movements` type 5. Đổi `status = 2` |

> Nên kiểm kho lúc **không bán**. Nếu vừa đếm vừa bán thì dùng công thức `counted_qty − stock_qty hiện tại` ngay lúc bấm cân bằng.

---

## 5. Tiền [GĐ2]

### 5.1 Chốt két (đếm mù)

```
expected = opening_cash + Σ cash_transactions.amount (method = 1, cash_session_id = phiên này)
```

Mọi dòng tiền mặt đã có dấu: thu bán +, hoàn huỷ −, thu nợ +, trả NCC −, chi khác −, chủ rút −, chủ bỏ thêm +.

```
1. Nhận countedCash (chưa trả expected cho FE trước đó).
2. update cash_sessions set closed_at, closed_by, expected_cash, counted_cash,
   difference = counted − expected where id = $id and closed_at is null.
3. difference ≠ 0 và note rỗng → 422.
4. Trả { expectedCash, countedCash, difference } SAU KHI đã lưu.
```

### 5.2 Thu nợ

`customers.debt_balance −= amount` (không được âm → 422 nếu trả dư) + `cash_transactions` type 3, `amount = +amount`, `customer_id`.

---

## 6. Báo cáo (truy vấn SQL)

> Tổng hợp **trong SQL**, không kéo dữ liệu về rồi cộng bằng JavaScript (giới hạn CPU của Workers).

**Cuối ngày**

```sql
-- Doanh thu, số đơn, theo phương thức
select count(*) filter (where status = 1)                  as invoice_count,
       count(*) filter (where status = 2)                  as cancelled_count,
       coalesce(sum(total)           filter (where status = 1), 0) as net_revenue,
       coalesce(sum(cash_amount)     filter (where status = 1), 0) as cash,
       coalesce(sum(transfer_amount) filter (where status = 1), 0) as transfer,
       coalesce(sum(debt_amount)     filter (where status = 1), 0) as debt
from invoices where business_date = $1;

-- Lãi gộp (BR13): lãi từng dòng trừ giảm giá cấp hoá đơn
select coalesce(sum(l.line_total - l.quantity * l.factor * l.cost_price), 0)
     - coalesce((select sum(discount) from invoices where business_date = $1 and status = 1), 0) as gross_profit
from invoice_lines l join invoices i on i.id = l.invoice_id
where i.business_date = $1 and i.status = 1;
```

**Doanh thu theo giờ** (giờ VN)

```sql
select extract(hour from created_at at time zone 'Asia/Ho_Chi_Minh')::int as h, sum(total) as revenue
from invoices where business_date = $1 and status = 1
group by h order by h;
-- Server điền đủ 0..23 giờ, giờ không có giao dịch thì để 0.
```

**Sắp hết hàng + gợi ý nhập**

```sql
with sold7 as (
  select l.product_id, sum(l.quantity * l.factor) as qty
  from invoice_lines l join invoices i on i.id = l.invoice_id
  where i.status = 1 and i.business_date >= current_date - 7
  group by l.product_id
)
select p.id, p.name, p.stock_qty, p.min_stock,
       coalesce(s.qty, 0) / 7.0 as avg_per_day
from products p left join sold7 s on s.product_id = p.id
where p.is_active and p.stock_qty <= p.min_stock
order by p.stock_qty - p.min_stock;
-- Gợi ý nhập (tính ở service): ceil(avg_per_day × số ngày tới lần nhập kế) − stock_qty, làm tròn lên theo thùng.
```

**Sắp hết hạn**: lấy các dòng phiếu nhập **chưa huỷ** có `expiry_date` trong 14 ngày tới, với sản phẩm `track_expiry` và `stock_qty > 0`. Đây chỉ là **cảnh báo gần đúng**, vì hệ thống không theo dõi từng lô hàng.
