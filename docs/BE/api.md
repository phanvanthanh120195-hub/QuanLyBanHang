# Hợp đồng API

> Đây là **thoả thuận giữa BE và FE**. Muốn đổi API thì sửa file này trước, rồi mới sửa code ở cả hai phía.
> Schema Zod của từng request nằm trong `shared/schemas/`. FE và BE import cùng một schema.
> Ký hiệu: **O** = Chủ (owner) · **S** = Người bán (seller) · **[GĐ1/2/3]** = giai đoạn làm · **MFA** = route chỉ gọi được sau khi đã qua MFA (phiên `aal2`, từ GĐ2).

---

## 1. Quy ước chung

| Mục | Quy ước |
|---|---|
| Tiền tố | Mọi API nằm dưới `/api` |
| Định dạng | JSON, UTF-8. Tên trường **camelCase** |
| Tiền | **Số nguyên VNĐ** (`number`, không có số lẻ). Ví dụ `15000` |
| Số lượng | Số nguyên, theo đơn vị đang chọn (lon hoặc thùng) |
| Thời gian | Chuỗi ISO 8601 UTC, ví dụ `"2026-11-29T03:15:00Z"`. Ngày kinh doanh là `"2026-11-29"` (giờ VN) |
| Xác thực | Cookie `HttpOnly` do server đặt. FE **không** tự gửi token |
| CSRF | Request ghi (POST/PUT/PATCH/DELETE) phải có header `Origin` trùng domain app (trình duyệt tự gửi) |
| Phân trang | `?page=1&pageSize=20`. Mặc định `pageSize = 20`, tối đa 100. Trả về `{ items, total, page, pageSize }` |
| Khoá lạc quan | Request sửa bản ghi có trường `version` phải gửi kèm `version` hiện tại. Lệch thì trả **409 `VERSION_CONFLICT`** |

### 1.1 Định dạng lỗi

```json
{ "code": "VALIDATION_ERROR", "message": "Dữ liệu không hợp lệ", "details": { "lines.0.quantity": "Phải lớn hơn 0" } }
```

| HTTP | `code` | Khi nào | FE xử lý |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | Zod từ chối dữ liệu | Hiện lỗi ở đúng ô nhập theo `details` |
| 401 | `UNAUTHENTICATED` | Chưa đăng nhập / phiên hết hạn | Chuyển về `/login` |
| 403 | `FORBIDDEN` | Sai vai trò | Hiện trang "Không có quyền" |
| 403 | `MFA_REQUIRED` | Route cần MFA mà phiên chưa qua MFA | Mở hộp nhập mã MFA |
| 404 | `NOT_FOUND` | Không có bản ghi | |
| 409 | `VERSION_CONFLICT` | Người khác đã sửa trước | Tải lại dữ liệu, báo người dùng |
| 409 | `PRICE_CHANGED` | Giá đã đổi so với lúc FE tải catalog | Tải lại catalog, cập nhật giỏ, hỏi xác nhận |
| 409 | `ALREADY_CANCELLED` | Huỷ chứng từ đã huỷ | Tải lại |
| 422 | `BUSINESS_RULE` | Vi phạm quy tắc nghiệp vụ (vượt hạn mức nợ, thiếu khách khi ghi nợ…) | Hiện `message` |
| 429 | `RATE_LIMITED` | Gửi quá nhiều | Chờ rồi thử lại |
| 500 | `INTERNAL` | Lỗi server (không lộ chi tiết) | Báo lỗi chung, cho thử lại |

---

## 2. Đăng nhập & người dùng

| Method | Đường dẫn | Quyền | GĐ | Mô tả |
|---|---|---|---|---|
| POST | `/api/auth/login` | Công khai | 1 | Đăng nhập |
| POST | `/api/auth/refresh` | Có cookie `sb_rt` | 1 | Đổi access token mới khi nhận 401 (FE tự gọi 1 lần rồi gửi lại request cũ) |
| POST | `/api/auth/logout` | O, S | 1 | Đăng xuất, xoá cookie |
| GET | `/api/auth/me` | O, S | 1 | Thông tin người đang đăng nhập |
| POST | `/api/auth/mfa/enroll` | O | 2 | Bắt đầu bật MFA, trả mã QR |
| POST | `/api/auth/mfa/verify` | O | 2 | Nhập mã 6 số, nâng phiên lên `aal2` |
| POST | `/api/auth/unlock` | O, S | 2 | Mở khoá màn hình bằng PIN |
| GET | `/api/users` | O | 1 | Danh sách tài khoản (`user_profiles`) |
| PATCH | `/api/users/:id` | O | 1 | Đổi tên hiển thị, vai trò, kích hoạt/khoá |
| GET | `/api/health` | Công khai | 1 | `{ "ok": true }`, không lộ thông tin gì khác |

**POST `/api/auth/login`**

```json
// Request
{ "email": "chu@example.com", "password": "••••••••••••" }
// 200 — server đặt cookie HttpOnly
{ "user": { "id": "uuid", "displayName": "Chủ tiệm", "role": "owner" }, "mfaRequired": false }
// 401 { "code": "UNAUTHENTICATED", "message": "Email hoặc mật khẩu không đúng" }
// 403 { "code": "FORBIDDEN", "message": "Tài khoản đã bị khoá" }
```

**GET `/api/auth/me`** → `{ "id", "displayName", "role": "owner" | "seller", "aal": "aal1" | "aal2" }`

> **Tạo tài khoản:** không có API tạo tài khoản. Chủ mời người bán trong dashboard Supabase (Authentication → Users → Invite). Trigger trong DB tự tạo `user_profiles` với `role = 'seller'`, `is_active = false`. Chủ vào trang Người dùng để kích hoạt. Nhờ vậy Worker **không cần giữ `service_role` key** ([bao-mat.md §4](bao-mat.md#4-tạo-tài-khoản-không-cần-service_role-key)).

---

## 3. Hàng hoá

| Method | Đường dẫn | Quyền | GĐ | Mô tả |
|---|---|---|---|---|
| GET | `/api/categories` | O, S | 1 | Danh sách danh mục |
| POST | `/api/categories` | O | 1 | Thêm |
| PATCH | `/api/categories/:id` | O | 1 | Sửa / ẩn |
| GET | `/api/products` | O, S | 1 | Danh sách có lọc, phân trang. **`costPrice` chỉ trả cho O** |
| GET | `/api/products/:id` | O, S | 1 | Chi tiết kèm `units`. Chủ nhận thêm `costPrice`, `lastPurchase: { unitName, unitCost, receivedAt }` (để gợi ý giá nhập) |
| POST | `/api/products` | O | 1 | Thêm sản phẩm kèm `units`. `code` để trống → tự sinh `SP00001`. Tuỳ chọn `openingStock` + `costPrice` (tồn đầu kỳ, ghi sổ kho loại 5) |
| PATCH | `/api/products/:id` | O | 1 | Sửa (gửi `version`). Đổi giá thì tự ghi `price_history`. Gửi `units` = danh sách đầy đủ: có `id` = sửa, không `id` = thêm, thiếu = **ẩn** (không xoá) |
| POST | `/api/products/import` | O | 1 | Nhập hàng loạt (tối đa 200 dòng/lần) |
| GET | `/api/products/:id/image?v=<imageVersion>` | O, S | 1 | Byte ảnh. Có `v` đúng version → `Cache-Control: private, max-age=31536000, immutable` |
| PUT | `/api/products/:id/image` | O | 1 | `{ mime: image/webp\|jpeg\|png, data: base64 }` ≤ 300 KB; server kiểm tra byte đầu file đúng loại ảnh. Trả `{ imageVersion }` (không đổi `version` khoá lạc quan) |
| DELETE | `/api/products/:id/image` | O | 1 | Gỡ ảnh → `imageVersion: null` |
| GET | `/api/pos/catalog` | O, S | 1 | Dữ liệu gọn cho màn hình bán hàng |

**GET `/api/products`** query: `search` (không dấu; khớp tên/mã, hoặc **đúng** mã vạch của sản phẩm/đơn vị), `categoryId`, `status` (`active` mặc định / `inactive` / `all`), `lowStock` (`true` = `stockQty <= minStock`), `page`, `pageSize` (≤ 100). Trả về `{ items, total, page, pageSize }`; mỗi item có `unitCount`, `brand`, `location`, `weight`, `maxStock`, `trackExpiry`, `imageVersion` (đủ để mở khung chi tiết mà không gọi thêm API).

**POST `/api/products`**

```json
{
  "code": "SP0001", "name": "Coca-Cola lon 320ml", "categoryId": 1,
  "baseUnit": "lon", "barcode": "8935049500100",
  "salePrice": 10000, "minStock": 24, "trackExpiry": false, "isQuickPick": true,
  "units": [ { "unitName": "thùng", "factor": 24, "barcode": "18935049500107", "salePrice": 220000 } ]
}
```

**GET `/api/pos/catalog`**: nhẹ, FE cache lại để tìm kiếm và quét mã ngay trên máy.

```json
{
  "catalogVersion": "2026-11-29T03:15:00Z",
  "categories": [ { "id": 1, "name": "Nước ngọt", "sortOrder": 1 } ],
  "products": [
    {
      "id": 1, "name": "Coca-Cola lon 320ml", "categoryId": 1, "baseUnit": "lon",
      "barcode": "8935049500100", "salePrice": 10000, "stockQty": 37, "isQuickPick": true,
      "units": [ { "id": 3, "unitName": "thùng", "factor": 24, "barcode": "18935049500107", "salePrice": 220000 } ]
    }
  ]
}
```

`catalogVersion` = thời điểm sửa sản phẩm gần nhất. FE gửi lại giá trị này khi thanh toán ([§5](#5-bán-hàng)).

**POST `/api/products/import`**: FE đọc file Excel ngay trên trình duyệt rồi gửi JSON lên. Server **không** đọc file Excel, vì việc đó tốn CPU của Worker.

```json
// Request
{ "rows": [ { "code": "SP0001", "name": "...", "categoryName": "Nước ngọt", "baseUnit": "lon", "salePrice": 10000, "barcode": "...", "openingStock": 48, "costPrice": 8000 } ] }
// 200
{ "created": 120, "updated": 3, "errors": [ { "row": 7, "message": "Mã vạch trùng với SP0003" } ] }
```

---

## 4. Nhà cung cấp & nhập hàng

| Method | Đường dẫn | Quyền | GĐ | Mô tả |
|---|---|---|---|---|
| GET / POST / PATCH | `/api/suppliers`, `/api/suppliers/:id` | O (GET: cả người bán nếu được phép nhập hàng) | 1 | Thêm/sửa/ngừng giao dịch (không xoá). Trường: `name`, `code` (trống → tự sinh `NCC000001`; trùng → 422 `BUSINESS_RULE`), `phone`, `email`, `address`, `province`, `ward`, `note`. Trả `receiptCount` |
| GET | `/api/purchases` | O | 1 | Lọc `from`, `to` (ngày `YYYY-MM-DD` theo giờ VN, bao gồm 2 đầu), `supplierId`, `status` (`completed`/`cancelled`/`all`), `page`, `pageSize` |
| GET | `/api/purchases/:id` | O | 1 | Chi tiết kèm dòng |
| POST | `/api/purchases` | O (S nếu Cài đặt cho phép) | 1 | Lập phiếu nhập |
| POST | `/api/purchases/:id/cancel` | O | 1 | Huỷ phiếu (bắt buộc lý do) |

**POST `/api/purchases`**

```json
// Request
{
  "supplierId": 2, "paidAmount": 440000, "note": "Giao sáng thứ 2",
  "lines": [ { "productId": 1, "unitId": 3, "quantity": 2, "unitCost": 220000, "expiryDate": null } ]
}
// 201
{ "id": 15, "code": "PN000015", "totalAmount": 440000,
  "stockChanges": [ { "productId": 1, "qtyChange": 48, "qtyAfter": 85, "newCostPrice": 8659 } ] }
// (trước khi nhập: tồn 37 lon, giá vốn 8.000 → round((37×8000 + 440000) / 85) = 8659)
```

- `unitId = null` nghĩa là nhập theo đơn vị gốc.
- `unitCost` là giá của **đơn vị đang nhập** (giá 1 thùng).

---

## 5. Bán hàng

| Method | Đường dẫn | Quyền | GĐ | Mô tả |
|---|---|---|---|---|
| POST | `/api/sales` | O, S | 1 | Thanh toán, tạo hoá đơn |
| GET | `/api/sales` | O (tất cả), S (**chỉ của mình, trong ngày**) | 1 | Lọc `date` (mặc định hôm nay, giờ VN), `status`, `createdBy`, `page`. Trả thêm `summary { count, total, cash, transfer }` (chỉ hoá đơn hoàn thành) |
| GET | `/api/sales/:id` | O, S (chỉ của mình) | 1 | Chi tiết. Chủ nhận thêm `grossProfit` (lãi gộp, BR13) |
| POST | `/api/sales/:id/cancel` | O · MFA từ GĐ2 | 1 | Huỷ hoá đơn |
| GET | `/api/sales/vietqr?amount=` | O, S | 3 | Trả chuỗi VietQR có sẵn số tiền |

**POST `/api/sales`**

```json
// Request
{
  "requestId": "6f1c2a9e-…",          // FE tạo bằng crypto.randomUUID(), GIỮ NGUYÊN khi gửi lại
  "catalogVersion": "2026-11-29T03:15:00Z",
  "customerId": null,
  "lines": [
    { "productId": 1, "unitId": null, "quantity": 2, "lineDiscount": 0 },
    { "productId": 1, "unitId": 3,    "quantity": 1, "lineDiscount": 0 }
  ],
  "discount": 0,
  "expectedTotal": 240000,            // tổng FE đã tính và hiển thị cho khách
  "payment": { "cash": 240000, "transfer": 0, "debt": 0 },
  "cashReceived": 500000
}
```

```json
// 201 — tạo mới
{
  "id": 123, "code": "HD000123", "businessDate": "2026-11-29",
  "subtotal": 240000, "discount": 0, "total": 240000, "changeGiven": 260000,
  "createdAt": "2026-11-29T03:20:11Z",
  "warnings": [ { "type": "NEGATIVE_STOCK", "productId": 1, "stockQty": -3 } ]
}
// 200 — requestId đã có: trả lại đúng hoá đơn cũ, KHÔNG tạo mới
// 409 PRICE_CHANGED — tổng server tính khác expectedTotal
{ "code": "PRICE_CHANGED", "message": "Giá đã thay đổi", "details": { "serverTotal": 250000 } }
// 422 BUSINESS_RULE — vd ghi nợ mà không chọn khách, vượt hạn mức nợ, giảm giá quá mức cho phép
```

**Quy tắc server áp dụng** (chi tiết ở [nghiep-vu.md §2](nghiep-vu.md#2-bán-hàng)):
- Giá **luôn lấy từ DB** (BR02). Server chỉ dùng `expectedTotal` để so sánh.
- `payment.cash + payment.transfer + payment.debt` phải bằng `total` do server tính.
- `cashReceived` (không bắt buộc) phải ≥ `payment.cash`. `changeGiven = cashReceived − payment.cash`.
- `debt > 0` thì bắt buộc có `customerId` [GĐ2].
- `lineDiscount` / `discount` của người bán không được vượt hạn mức trong Cài đặt.

**POST `/api/sales/:id/cancel`** → body `{ "reason": "Khách đổi ý" }` (5–500 ký tự) → 200 `{ "id", "status": "cancelled" }`. Hoá đơn **đã có phiếu trả hàng** thì không huỷ được (422).

- **Không cho tồn âm** (từ migration 0010): món nào không đủ hàng → 422 `BUSINESS_RULE` `"<tên>" không đủ hàng: còn X, cần Y` (`details.productId`, `details.stockQty`). `warnings` luôn rỗng.

### 5.1 Trả hàng (khách trả theo hoá đơn)

| Method | Path | Quyền | GĐ | Ghi chú |
|---|---|---|---|---|
| GET | `/api/sales/lookup?code=HD000123` | O | 1 | Tìm hoá đơn theo mã (nhận `HD000123`, `hd123`, `123`) → `SaleDetail` |
| GET | `/api/returns` | O | 1 | Lọc `from`, `to` (ngày kinh doanh), `page`, `pageSize`. Trả `sumRefund` |
| GET | `/api/returns/:id` | O | 1 | Chi tiết phiếu trả |
| POST | `/api/returns` | O | 1 | 201 phiếu mới · 200 `requestId` đã có |

```json
{ "requestId": "uuid", "invoiceId": 5, "refundMethod": "cash",
  "expectedRefund": 9600, "reason": "Móp lon",
  "lines": [{ "invoiceLineId": 11, "quantity": 1 }] }
```

- Số lượng theo **đơn vị của dòng hoá đơn**, tối đa = đã mua − đã trả. Hoá đơn đã huỷ → 422.
- Tiền hoàn do server tính (`returnRefund` trong `shared/core/pricing.ts`, dùng chung với FE): thành tiền dòng − phần giảm giá hoá đơn chia theo tỉ lệ, tính luỹ kế nên trả nhiều lần không vượt giá trị dòng. Khác `expectedRefund` → 422.
- 1 transaction: phiếu `TH…` + dòng (chụp tên, giá vốn lúc bán) → cộng kho (`stock_movements` type 7) → `cash_transactions` type 2, `amount = −totalRefund` → nhật ký `SaleReturn`. Khoá hoá đơn `FOR UPDATE` nên 2 phiếu trả song song không vượt số đã mua.
- `GET /api/sales/:id` có thêm `lines[].returnedQty`, `returns[]`, `returnedTotal`; lãi gộp đã trừ phần hàng trả.

---

## 6. Khách hàng & công nợ [GĐ2]

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/customers` | O; S chỉ nhận `id`, `name` (để chọn khi ghi nợ) | Tìm theo tên/SĐT |
| POST / PATCH | `/api/customers`, `/api/customers/:id` | O | Thêm/sửa, `debtLimit` |
| GET | `/api/customers/:id/ledger` | O | Lịch sử nợ: hoá đơn ghi nợ + các lần trả |
| POST | `/api/customers/:id/payments` | O | Thu nợ: `{ "amount": 50000, "method": "cash" \| "transfer", "note": "" }` |

---

## 7. Sổ quỹ & chốt két [GĐ2]

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/cash/transactions` | O | Lọc `from`, `to`, `type`, `method` |
| POST | `/api/cash/transactions` | O | Thu/chi thủ công: `{ "type": "other_expense" \| "other_income" \| "owner_withdraw" \| "owner_deposit", "method", "amount", "note" }` |
| GET | `/api/cash/session/current` | O; S chỉ nhận `{ id, openedAt }` | Phiên két đang mở |
| POST | `/api/cash/session/open` | O, S | `{ "openingCash": 500000 }` (tự mở với 0 nếu bán đơn đầu mà chưa mở) |
| POST | `/api/cash/session/close` | O, S | **Đếm mù**: `{ "countedCash": 1250000, "note": "" }` → trả `{ expectedCash, countedCash, difference }` **sau khi** đã lưu |

---

## 8. Kho [GĐ2]

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/stock/movements` | O | Lọc `productId`, `from`, `to`, `type` |
| POST | `/api/stock/damage` | O | Xuất huỷ: `{ "productId", "quantity", "note" }` (bắt buộc ghi chú) |
| POST | `/api/stocktakes` | O | Tạo phiếu kiểm kho: `{ "productIds": [..] }` hoặc `{ "categoryId" }`. Server chụp lại `systemQty` |
| PATCH | `/api/stocktakes/:id/lines` | O, S | Nhập số đếm: `{ "lines": [ { "productId", "countedQty" } ] }` |
| POST | `/api/stocktakes/:id/complete` | O | Cân bằng kho, tạo `stock_movements` loại 5 |

---

## 9. Báo cáo

| Method | Đường dẫn | Quyền | GĐ | Mô tả |
|---|---|---|---|---|
| GET | `/api/reports/end-of-day?date=` | O đủ; S chỉ số đơn + doanh thu **của mình** | 1 | Báo cáo cuối ngày |
| GET | `/api/reports/summary?from=&to=` | O | 1 | Báo cáo theo khoảng (Hôm nay / 7 / 30 ngày / tháng; tối đa 366 ngày). Cùng dạng với end-of-day + `byDay[]` (doanh thu thuần, lãi, số đơn từng ngày) + `previous` (kỳ trước liền kề cùng số ngày) |
| GET | `/api/reports/export?from=&to=` | O | 1 | `{ summary, products[], invoices[], returns[] }` — FE ghi file .xlsx (write-excel-file, ngay trên trình duyệt) |
| GET | `/api/reports/kpi?date=` | O | 2 | 4 thẻ KPI so với hôm qua |
| GET | `/api/reports/revenue?range=&groupBy=` | O | 2 | `range`: `today`, `yesterday`, `last7days`, `thisMonth`, `lastMonth`. `groupBy`: `hour`, `day`, `weekday` |
| GET | `/api/reports/top-products?range=&metric=&take=10` | O | 2 | `metric`: `quantity`, `revenue`, `profit` |
| GET | `/api/reports/alerts` | O, S | 2 | Sắp hết hàng (kèm gợi ý số lượng nhập), sắp hết hạn trong 14 ngày |
| GET | `/api/audit-logs` | O | 2 | Lọc `from`, `to`, `userId`, `action` |

**GET `/api/reports/end-of-day?date=2026-11-29`** (O)

```json
{
  "date": "2026-11-29",
  "invoiceCount": 42, "cancelledCount": 1,
  "netRevenue": 1850000, "grossProfit": 412000,
  "byMethod": { "cash": 1600000, "transfer": 250000, "debt": 0 },
  "cancelled": [ { "code": "HD000101", "time": "2026-11-29T09:12:00Z", "by": "Chủ tiệm", "reason": "Bấm nhầm" } ],
  "lowStock": [ { "productId": 1, "name": "Coca-Cola lon", "stockQty": 5, "minStock": 24 } ]
}
```

Báo cáo theo khoảng thời gian trả về **đủ mọi mốc**: ngày/giờ không có giao dịch vẫn có mốc với giá trị `0`.

---

## 10. Cài đặt & sự kiện

| Method | Đường dẫn | Quyền | GĐ | Mô tả |
|---|---|---|---|---|
| GET | `/api/settings` | O; S chỉ nhận các khoá công khai (tên tiệm, hạn mức giảm giá của mình) | 1 | |
| PUT | `/api/settings` | O | 1 | `{ "shopName", "sellerMaxDiscount", "sellerCanPurchase", "bankAccount": { "bin", "accountNo", "accountName" } }` |
| GET / POST / PATCH | `/api/events` | O | 3 | Sự kiện: `{ "name", "startAt", "endAt" }` |
