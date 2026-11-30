# Màn hình bán hàng (`/pos`)

> Màn hình quan trọng nhất. Mục tiêu: **dưới 10 giây cho 1 đơn** 1–3 món, bấm được bằng một tay trên điện thoại.
> API dùng: `GET /api/pos/catalog`, `POST /api/sales`, `GET /api/sales` ([BE/api.md §3, §5](../BE/api.md#5-bán-hàng)).

## 1. Bố cục (điện thoại, màn hình dọc)

```
┌───────────────────────────────────┐
│ 🔍 Tìm tên / mã vạch   [📷] [🔒]  │  ← SearchBar: tìm trên catalog trong máy, không gọi API
├───────────────────────────────────┤
│ [Hay bán][Nước ngọt][Bia][Sữa][…] │  ← tab danh mục, cuộn ngang
├───────────┬───────────┬───────────┤
│  Coca lon │ Pepsi lon │  Sting    │  ← ProductGrid: chạm 1 lần = +1
│  10.000   │  10.000   │  12.000   │     giữ lâu = chọn đơn vị (lon / thùng)
│  tồn 37   │  tồn 5 ⚠  │  tồn 20   │     ⚠ khi tồn ≤ minStock
├───────────┴───────────┴───────────┤
│ Coca lon          × 2     20.000  │  ← CartList: chạm dòng để sửa số lượng / đơn vị / xoá
│ Coca thùng(24)    × 1    220.000  │
├───────────────────────────────────┤
│ TỔNG                     240.000  │  ← PaymentPanel (luôn hiện ở đáy màn hình)
│ [Đủ tiền][250k][300k][500k]       │  ← QuickCash: gợi ý theo tổng
│ [Chuyển khoản] [Ghi nợ*]          │     *GĐ2
│ Thối lại: 260.000                 │
│ [     THANH TOÁN (Enter)        ] │
└───────────────────────────────────┘
```

Màn hình rộng (tablet, laptop): lưới sản phẩm bên trái, giỏ hàng + thanh toán bên phải.

## 2. Catalog (`stores/catalog.ts`)

| Việc | Cách làm |
|---|---|
| Tải | Khi vào `/pos`. Tải lại khi tab được mở lại (`visibilitychange`) mà đã quá 5 phút, và khi nhận `PRICE_CHANGED` |
| Tìm kiếm | Lọc **trong máy** theo `normalize(name)` chứa `normalize(query)`, hoặc khớp mã vạch / mã SP. Không gọi API mỗi lần gõ phím |
| Tra mã vạch | Tạo sẵn `Map<barcode, { product, unit | null }>` gồm mã vạch của sản phẩm **và** của đơn vị (thùng) |
| "Hay bán" | `isQuickPick = true`, xếp theo `sortOrder` của danh mục rồi theo tên |

## 3. Giỏ hàng (`stores/cart.ts`)

```ts
interface CartLine {
  key: string                 // `${productId}:${unitId ?? 'base'}`: cùng món cùng đơn vị thì cộng dồn
  productId: number
  unitId: number | null
  name: string                // "Coca-Cola lon" / "Coca-Cola thùng (24)"
  unitPrice: Vnd              // lấy từ catalog, CHỈ để hiển thị
  quantity: number            // số nguyên ≥ 1
  lineDiscount: Vnd
}
interface CartState {
  lines: CartLine[]
  discount: Vnd
  customerId: number | null   // GĐ2
  pendingRequestId: string | null
}
```

| Hành động | Quy tắc |
|---|---|
| `add(productId, unitId)` | Đã có `key` thì `quantity + 1`, chưa có thì thêm dòng mới **lên đầu** danh sách |
| `setQuantity(key, n)` | `n` nguyên. `n = 0` thì hỏi "Xoá món này?" |
| `changeUnit(key, unitId)` | Đổi lon ↔ thùng. Giá cập nhật theo catalog |
| `setDiscount` / `setLineDiscount` | Người bán: tổng giảm giá ≤ `settings.sellerMaxDiscount` (BE cũng kiểm tra lại) |
| `totals` (getter) | `invoiceTotals()` từ `shared/core/pricing.ts`, **cùng hàm với BE** |
| `clear()` | Sau khi thanh toán thành công, hoặc người dùng bấm "Xoá giỏ" (có hỏi xác nhận) |

## 4. Thanh toán

### 4.1 Nút tiền nhanh (`QuickCash`)

Từ `total`, gợi ý **tối đa 4 nút**: `Đủ tiền` + 3 mức làm tròn lên nhỏ nhất (lớn hơn tổng) theo các mệnh giá `[10k, 20k, 50k, 100k, 200k, 500k]` — hàm `quickCashOptions()` trong `shared/core/pricing.ts`.
Ví dụ `total = 32.000` → `[Đủ tiền] [40k] [50k] [100k]`; `240.000` → `[Đủ tiền] [250k] [300k] [400k]`. Chạm nút nào thì đặt `cashReceived` = mức đó và hiện ngay **tiền thối**.

### 4.2 Gửi hoá đơn: chống trùng và xử lý lỗi

```
Bấm THANH TOÁN
 ├─ pendingRequestId ??= crypto.randomUUID()         ← GIỮ NGUYÊN qua các lần thử lại
 ├─ khoá nút, hiện vòng xoay (không cho bấm lần 2)
 ├─ POST /api/sales { requestId, catalogVersion, lines, discount, expectedTotal, payment, cashReceived }
 │
 ├─ 201 / 200 ─► hiện màn "✓ HD000123 · Thối lại 260.000" (to, rõ) trong 3 giây hoặc tới khi chạm
 │               → cart.clear(), pendingRequestId = null, tải lại catalog nền (cập nhật tồn kho)
 │               → có warnings NEGATIVE_STOCK thì hiện toast vàng "Coca lon tồn âm, nhớ nhập hàng"
 │
 ├─ Mất mạng / timeout ─► "Chưa gửi được. [Thử lại]"
 │               → thử lại VẪN DÙNG pendingRequestId cũ: server đã lưu thì trả lại đúng hoá đơn đó
 │
 ├─ 409 PRICE_CHANGED ─► tải lại catalog → cập nhật giá trong giỏ → hiện
 │               "Giá đã thay đổi: tổng mới 250.000 (trước 240.000). [Xác nhận]"
 │               → tạo requestId MỚI (nội dung đơn đã khác) rồi gửi lại
 │
 ├─ 422 BUSINESS_RULE ─► hiện message (vd "Vượt hạn mức nợ"), giữ nguyên giỏ
 └─ 400 VALIDATION_ERROR ─► lỗi do code (FE gửi sai). Hiện lỗi chung + ghi log
```

**Không bao giờ** tạo `requestId` mới khi người dùng bấm "Thử lại" sau lỗi mạng. Đó là cách duy nhất bảo đảm không ra 2 hoá đơn.

### 4.3 Phương thức thanh toán

| Nút | `payment` gửi lên | GĐ |
|---|---|---|
| Đủ tiền / nút tiền nhanh | `{ cash: total, transfer: 0, debt: 0 }` + `cashReceived` | 1 |
| Chuyển khoản | `{ cash: 0, transfer: total, debt: 0 }`. GĐ3: hiện mã VietQR có số tiền, người bán xem ngân hàng báo tiền về rồi bấm "Đã nhận" | 1 |
| Kết hợp | Nhập phần tiền mặt, phần còn lại là chuyển khoản | 1 |
| Ghi nợ | Chọn khách (tìm theo tên) → `debt` = phần chưa trả | 2 |

## 5. Quét mã vạch

**Máy quét USB / Bluetooth** (hoạt động như bàn phím): `composables/useBarcodeScanner.ts`

```ts
// Gom các phím gõ cách nhau < 50ms, kết thúc bằng Enter → coi là 1 mã vạch
let buf = '', last = 0
window.addEventListener('keydown', (e) => {
  const now = performance.now()
  if (now - last > 50) buf = ''
  last = now
  if (e.key === 'Enter' && buf.length >= 6) { onScan(buf); buf = ''; e.preventDefault(); return }
  if (e.key.length === 1) buf += e.key
})
```

- Không bắt phím khi con trỏ đang ở ô nhập (trừ ô tìm kiếm).
- Không thấy mã → bíp lỗi + toast "Không tìm thấy mã 893…". Chủ thì có thêm nút "Thêm sản phẩm với mã này".
- **Camera điện thoại** [GĐ3]: nút 📷 mở `@zxing/browser`, đọc liên tục, mỗi mã cách nhau tối thiểu 1,5 giây để không cộng trùng.

## 6. Phím tắt (khi dùng laptop)

| Phím | Việc |
|---|---|
| `F2` hoặc `/` | Vào ô tìm kiếm |
| `Enter` (khi không ở ô nhập) | Thanh toán đủ tiền |
| `+` / `-` | Tăng / giảm số lượng dòng vừa thêm |
| `Esc` | Đóng hộp thoại. Bấm 2 lần thì hỏi xoá giỏ |

## 7. Khoá màn hình [GĐ2]

- Không thao tác **5 phút** thì hiện `LockScreen` (vẫn giữ giỏ hàng).
- Mở khoá bằng PIN 6 số (`POST /api/auth/unlock`). Sai 5 lần thì phải đăng nhập lại bằng mật khẩu.
- Nút 🔒 để khoá ngay khi rời quầy.

## 8. Lịch sử trong ngày (`/pos/history`)

- Danh sách hoá đơn **hôm nay của chính mình**: mã, giờ, tổng, phương thức, trạng thái.
- Chạm vào thì xem chi tiết. Người bán **không** có nút huỷ, chỉ có ghi chú "Nhờ chủ tiệm huỷ nếu cần".

## 9. Chế độ sự kiện [GĐ3]

- Cài đặt bật "Chế độ sự kiện": lưới chỉ hiện ~12 món đã chọn, ô to hơn, ẩn ô tìm kiếm.
- Bỏ qua bước chọn khách. Chạm "Đủ tiền" là gửi luôn.
- 2 máy cùng bán được (cùng tài khoản hoặc 2 tài khoản). Tồn kho cập nhật sau mỗi đơn.

## 10. Tiêu chí hoàn thành

- [ ] Đơn 1–3 món từ lúc chạm món đầu tới lúc thấy tiền thối **< 10 giây** (đo trên điện thoại thật, mạng 4G).
- [ ] Bấm "Thanh toán" liên tục 5 lần: **1 hoá đơn**.
- [ ] Tắt mạng giữa lúc gửi, bật lại, bấm "Thử lại": **1 hoá đơn**.
- [ ] Đổi giá ở trang quản trị trong lúc giỏ đang có món đó: lúc thanh toán hiện thông báo giá mới.
- [ ] Tải lại trang giữa chừng: giỏ hàng vẫn còn.
- [ ] Nút và ô chạm ≥ 48px. Số tiền tổng và tiền thối đọc rõ khi cầm điện thoại cách mặt 40 cm.
