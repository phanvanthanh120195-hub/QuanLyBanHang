# Các trang quản trị (`/admin/*`)

> Dùng **Nuxt UI** (`UTable`, `UInput`, `UInputNumber`, `USelect`, `UInputMenu`, `UModal`, `useToast`, `UForm` + Zod).
> Mọi form kiểm tra bằng **schema Zod trong `shared/schemas`**, cùng schema với BE. Lỗi từ server (`VALIDATION_ERROR.details`) hiện ở đúng ô nhập.
> Chỉ Chủ vào được, trừ khi có ghi chú khác.

## 1. Mẫu chung

| Loại trang | Thành phần |
|---|---|
| **Danh sách** | Thanh lọc phía trên · `UTable` + `UPagination`, phân trang **phía server** · nút "Thêm" · trạng thái đang tải / trống / lỗi |
| **Form** | Nút Lưu bị khoá khi đang gửi · gửi `version` khi sửa · nhận `409 VERSION_CONFLICT` thì báo "Có người vừa sửa, tải lại?" · rời trang khi chưa lưu thì hỏi xác nhận |
| **Thao tác nguy hiểm** (huỷ chứng từ, khoá tài khoản) | `ConfirmDialog` + ô lý do bắt buộc (5–500 ký tự) · nút màu đỏ |
| **Điện thoại** | Bảng đổi thành dạng thẻ (mỗi dòng 1 thẻ). Menu chuyển xuống thanh dưới |

Lọc lưu trên URL (`?search=coca&page=2`) để tải lại trang hay bấm Back vẫn giữ nguyên bộ lọc.

---

## 2. Hàng hoá [GĐ1]

### 2.1 Danh sách `/admin/products`

| Cột | Ghi chú |
|---|---|
| Mã, Tên, Danh mục | |
| Giá bán | `formatVnd` |
| Giá vốn | Chỉ Chủ thấy (API cũng chỉ trả cho Chủ) |
| Tồn | Đỏ khi `≤ minStock`, có chữ "âm" khi < 0 |
| Hay bán, Đang bán | Biểu tượng |

Bộ lọc: tìm kiếm (tên/mã/mã vạch) · danh mục · `Sắp hết` · `Đang bán / Ngừng bán`.

### 2.2 Form `/admin/products/new`, `/admin/products/[id]`

| Ô | Kiểm tra |
|---|---|
| Mã SP | Bắt buộc, ≤ 30 ký tự. Gợi ý tự sinh `SP0001` |
| Tên | Bắt buộc, ≤ 200 |
| Danh mục | Chọn |
| Đơn vị gốc | lon / chai / hộp / gói / khác |
| Mã vạch | Không bắt buộc. Có nút 📷 quét bằng camera [GĐ3] |
| Giá bán | `MoneyInput`, ≥ 0 |
| Tồn tối thiểu | Số nguyên ≥ 0 |
| Theo dõi hạn dùng, Hay bán | Công tắc |
| **Đơn vị quy đổi** (`UnitsEditor`) | Bảng thêm dòng: tên (thùng/lốc), hệ số (> 1), mã vạch, giá bán (để trống = chỉ dùng khi nhập hàng). Hiện gợi ý "24 × 10.000 = 240.000, giá thùng đang rẻ hơn 20.000" |

- **Không** có ô sửa tồn kho hay giá vốn trực tiếp. Tồn thay đổi qua nhập hàng / bán / kiểm kho, giá vốn tự tính.
- Sửa giá bán thì hiện ghi chú "Giá mới áp dụng cho các đơn từ bây giờ".

### 2.3 Nhập từ Excel `/admin/products/import`

1. Tải **file mẫu** (cột: Mã, Tên, Danh mục, Đơn vị, Giá bán, Mã vạch, Tồn đầu kỳ, Giá vốn).
2. Chọn file. **Đọc ngay trên trình duyệt** (SheetJS cài từ `cdn.sheetjs.com`, vì bản trên npm đã cũ và có lỗ hổng; hoặc dùng `read-excel-file`).
3. Xem trước dạng bảng. Kiểm tra bằng Zod từng dòng, dòng lỗi tô đỏ kèm lý do.
4. Bấm "Nhập": gửi `POST /api/products/import` theo **từng lô 200 dòng**, có thanh tiến trình.
5. Kết quả: số tạo mới / cập nhật / lỗi theo từng dòng. Có nút tải danh sách dòng lỗi.

> Nếu đang dùng KiotViet: xuất Excel "Danh sách hàng hoá", đổi tên cột theo file mẫu rồi nhập.

### 2.4 Danh mục `/admin/categories`

Bảng sửa trực tiếp trên dòng: tên, thứ tự (kéo thả), đang dùng. Không xoá, chỉ ẩn.

---

## 3. Nhập hàng [GĐ1]

### 3.1 Form `/admin/purchases/new` (`PurchaseLinesEditor`)

```
Nhà cung cấp: [Đại lý Minh Phát ▾]          Ngày nhận: [29/11/2026]
┌────────────────────┬────────┬─────┬───────────┬────────────┬──────────┐
│ Sản phẩm           │ Đơn vị │ SL  │ Giá nhập  │ Thành tiền │ Hạn dùng │
├────────────────────┼────────┼─────┼───────────┼────────────┼──────────┤
│ Coca-Cola lon      │ thùng ▾│  2  │ 220.000   │   440.000  │    –     │
│ Sữa TH 180ml       │ lốc ▾  │ 10  │  30.000   │   300.000  │ 15/01/27 │
│ [+ Thêm dòng / quét mã]                                               │
└───────────────────────────────────────────────────────────────────────┘
                                     Tổng tiền hàng:     740.000
                                     Đã trả NCC:     [   740.000 ]   (mặc định = tổng)
                                     Còn nợ NCC:               0
[Lưu phiếu nhập]
```

- Ô sản phẩm: `UInputMenu` tìm theo tên/mã, hoặc quét mã vạch (mã thùng thì tự chọn đơn vị thùng).
- Đơn vị mặc định: đơn vị lớn nhất (thường là thùng). Đổi được.
- Gợi ý giá nhập = giá nhập lần trước của món đó (nếu có).
- Cột "Hạn dùng" chỉ hiện với sản phẩm `trackExpiry`.
- Sau khi lưu: hiện bảng **tồn kho trước → sau** và **giá vốn mới** từ response (`stockChanges`).

### 3.2 Danh sách & chi tiết

Lọc theo khoảng ngày, NCC, trạng thái. Chi tiết có nút **Huỷ phiếu** (Chủ, bắt buộc lý do), kèm cảnh báo "Tồn kho sẽ bị trừ lại, có thể âm".

---

## 4. Hoá đơn [GĐ1] `/admin/sales`

| Lọc | Ngày (mặc định hôm nay) · trạng thái · người bán · phương thức · mã HD |
|---|---|
| Cột | Mã · Giờ · Người bán · Khách · Tổng · Phương thức · Trạng thái (Đã huỷ thì gạch ngang) |
| Chi tiết | Các dòng (tên, đơn vị, SL, đơn giá, thành tiền) · thanh toán · tiền khách đưa / thối · thông tin huỷ |
| Huỷ | `CancelDialog`: lý do bắt buộc. GĐ2 cần MFA (`MFA_REQUIRED` thì mở hộp nhập mã) |

---

## 5. Báo cáo cuối ngày [GĐ1] `/admin/reports/end-of-day`

```
Ngày [29/11/2026 ◀ ▶]
┌──────────────┬──────────────┬──────────────┬──────────────┐
│ Doanh thu    │ Lãi gộp      │ Số đơn       │ Đơn huỷ      │
│ 1.850.000    │ 412.000      │ 42           │ 1            │
└──────────────┴──────────────┴──────────────┴──────────────┘
Tiền mặt 1.600.000 · Chuyển khoản 250.000 · Ghi nợ 0
Hoá đơn bị huỷ: HD000101 · 16:12 · Chủ tiệm · "Bấm nhầm"
Sắp hết hàng: Coca lon (5/24) · Sting (3/12) …
[In]
```

Có CSS cho bản in (`@media print`): ẩn menu, nền trắng, khổ A4 hoặc 80mm.

---

## 6. Người dùng & cài đặt [GĐ1]

**`/admin/users`**: danh sách `user_profiles`: tên, email, vai trò, trạng thái.
- Tài khoản mới (mời từ dashboard Supabase) hiện ở trạng thái **Chờ kích hoạt**, có nút "Kích hoạt".
- Sửa tên, vai trò, khoá/mở. Chủ không tự khoá được chính mình.
- Có hướng dẫn ngắn: "Thêm người bán: vào Supabase → Authentication → Invite user".

**`/admin/settings`**: tên tiệm · cho phép tồn âm · hạn mức giảm giá của người bán (VNĐ) · người bán được nhập hàng · tài khoản ngân hàng cho VietQR (mã ngân hàng, số TK, tên) [GĐ3].

---

## 7. Giai đoạn 2

| Trang | Điểm chính |
|---|---|
| **Dashboard** `/admin` | 4 thẻ KPI (so với hôm qua; hôm qua = 0 thì hiện "–") · doanh thu theo giờ · doanh thu & lãi 30 ngày · top 10 · cảnh báo. Chart.js: tiền hiển thị dạng rút gọn `1,2tr`. Mỗi khối tự gọi API của mình, khối nào chậm không chặn khối khác |
| **Khách & công nợ** | Danh sách: tên, SĐT, đang nợ, hạn mức. Chi tiết: sổ nợ (`/ledger`), nút **Thu nợ** (số tiền ≤ đang nợ) |
| **Sổ quỹ** | Lọc ngày / loại / phương thức. Nút "Chi khác", "Thu khác", "Chủ rút tiền", "Bỏ thêm tiền lẻ" |
| **Chốt két** `/pos/close` | Ô "Số tiền đếm được" (có bảng đếm theo mệnh giá: 500k × _, 200k × _, …). **Chỉ sau khi gửi** mới hiện tiền phải có và chênh lệch. Chênh lệch ≠ 0 thì bắt buộc ghi chú |
| **Kiểm kho** | Giao diện cho điện thoại: danh sách món, ô nhập số đếm to, quét mã để nhảy tới món. Lưu nháp từng phần. Chủ bấm "Cân bằng kho", xem trước chênh lệch rồi xác nhận |
| **Xuất huỷ** | Chọn món, số lượng, lý do (bể / hết hạn / hỏng / khác + ghi chú) |
| **Nhật ký** | Bảng chỉ xem: thời gian, người, hành động, đối tượng. Mở rộng dòng để xem `old` → `new` |
| **Bật MFA** | Quét mã QR bằng app xác thực (Google Authenticator…) → nhập mã 6 số → hiện mã khôi phục, nhắc cất giữ |
