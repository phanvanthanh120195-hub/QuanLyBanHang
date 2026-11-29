# Cấu trúc tài liệu phân tích: Hệ thống quản lý cửa hàng tạp hoá (Nhóm 3)

> Nguồn: tài liệu "Hệ Thống Quản Lý Cửa Hàng Tạp Hóa - Nhóm 3", môn Phân tích thiết kế hệ thống (Studocu).
> File này là bản **tóm tắt cấu trúc bằng lời của mình**, không chép nguyên văn tài liệu.
> ⚠️ Bản xem trước trên Studocu chỉ có **Chương I** và **Chương II tới mục II.1.3**. Phần **II.2 (dữ liệu)** và **Chương III (thiết kế)** chỉ thấy tiêu đề trong mục lục.

---

## 0. Bố cục tổng thể

```
Lời nói đầu
Quy tắc đánh mã
Mục lục
CHƯƠNG I.   KHẢO SÁT HỆ THỐNG      → hệ thống hiện tại đang làm gì
CHƯƠNG II.  PHÂN TÍCH HỆ THỐNG     → hệ thống mới cần làm gì (chức năng + dữ liệu)
CHƯƠNG III. THIẾT KẾ HỆ THỐNG      → hệ thống mới được làm như thế nào (DB, phân quyền, giao diện)
Kết luận
Tài liệu tham khảo
```

Đây là bố cục chuẩn của môn PTTKHT, đi theo trình tự: **Khảo sát → Phân tích → Thiết kế**.

---

## 1. Quy tắc đánh mã

Tài liệu dùng tiền tố để đánh mã mọi thành phần, nên các phần có thể tham chiếu chéo với nhau:

| Mã | Ý nghĩa | Ví dụ |
|---|---|---|
| `M1.x` | Môi trường ngoài (tác nhân bên ngoài) | M1.1 Chủ cửa hàng |
| `M2.x` | Môi trường trong | |
| `BP.x` | Bộ phận | BP.01 Bộ phận quản lý |
| `QT.x` | Quy trình nghiệp vụ | QT.06 Quản lý bán hàng |
| `MB.x` | Mẫu biểu (giấy tờ, phiếu) | MB.06 Hoá đơn bán hàng |
| `K.x` | Kho dữ liệu | |
| `B.x` | Bảng quan hệ (bảng DB) | |
| `T.x` | Tiến trình hệ thống | |

---

## 2. Chương I: Khảo sát hệ thống

### I.1 Mô tả bài toán

**Thực trạng:** cửa hàng đang quản lý thủ công bằng sổ sách và Excel, dẫn tới 3 vấn đề:
- Khó kiểm soát tồn kho thực tế so với sổ sách, dễ thất thoát hàng
- Tính tiền dễ nhầm khi khách mua nhiều mặt hàng
- Không có cảnh báo hàng sắp hết, nên lúc thừa lúc thiếu hàng

**Mục tiêu:** tin học hoá việc quản lý nhân viên, hàng hoá, hoá đơn và báo cáo doanh thu.

#### I.1.1 Nhiệm vụ cơ bản: các tác nhân bên ngoài (M1)

| Mã | Tác nhân | Vai trò chính |
|---|---|---|
| M1.1 | Chủ cửa hàng | Quản lý toàn bộ hoạt động |
| M1.2 | Nhân viên | Bán hàng, lập hoá đơn |
| M1.3 | Khách hàng | Mua hàng, thanh toán |
| M1.4 | Nhà cung cấp | Cung cấp hàng |

#### I.1.2 Cơ cấu tổ chức: bộ phận (BP)

| Mã | Bộ phận | Phụ trách |
|---|---|---|
| BP.01 | Bộ phận quản lý | Nhân viên, nhà cung cấp, sản phẩm, nhập hàng, khách hàng, báo cáo |
| BP.02 | Bộ phận bán hàng | Bán hàng |

#### I.1.3 Quy trình xử lý: 7 quy trình nghiệp vụ (QT)

| Mã | Quy trình | Bộ phận | Đầu ra chính |
|---|---|---|---|
| QT.01 | Quản lý thông tin nhân viên | BP.01 | Danh mục nhân viên |
| QT.02 | Quản lý thông tin nhà cung cấp | BP.01 | Danh mục NCC |
| QT.03 | Quản lý thông tin sản phẩm | BP.01 | Danh mục sản phẩm |
| QT.04 | Quản lý nhập hàng | BP.01 | Phiếu nhập |
| QT.05 | Quản lý thông tin khách hàng | BP.01 | Danh mục khách hàng |
| QT.06 | Quản lý bán hàng | BP.02 | Hoá đơn |
| QT.07 | Thống kê – báo cáo | BP.01 | Báo cáo |

Sau bảng tổng hợp, mỗi quy trình có một đoạn mô tả các bước thực hiện.

#### I.1.4 Mẫu biểu (MB)

| Mã | Mẫu biểu | Loại |
|---|---|---|
| MB.01 | Phiếu thông tin nhân viên | Lưu thông tin |
| MB.02 | Phiếu đề xuất nhà cung cấp | Lưu thông tin |
| MB.03 | Danh mục sản phẩm | Lưu thông tin |
| MB.04 | Phiếu nhập kho | Ghi nhận giao dịch |
| MB.05 | Danh mục khách hàng | Lưu thông tin |
| MB.06 | Hoá đơn bán hàng | Ghi nhận giao dịch |
| MB.07/08 | Báo cáo doanh thu | Tổng hợp |

Mỗi mẫu biểu có hình minh hoạ đi kèm.

#### I.1.5 Phỏng vấn / Khảo sát
- I.1.5.1 Tạo form khảo sát
- I.1.5.2 Phân tích đối thủ cạnh tranh

### I.2 Mô hình hoá hệ thống
- **I.2.1 Mô hình tiến trình nghiệp vụ**: sơ đồ tổng quan luồng công việc
- **I.2.2 Biểu đồ hoạt động** (Activity diagram): vẽ cho từng quy trình

---

## 3. Chương II: Phân tích hệ thống

### II.1 Phân tích chức năng nghiệp vụ

#### II.1.1 Mô hình hoá chức năng

**II.1.1.1 Xác định chức năng chi tiết**, làm theo 5 bước:
1. Liệt kê các chức năng tương ứng từng quy trình (khoảng 26 chức năng)
2. Gộp các chức năng trùng nhau (ví dụ: nhiều quy trình cùng "cập nhật số lượng" → một chức năng chung "Cập nhật tồn kho")
3. Gom các chức năng đơn giản (thêm, sửa, khoá… → "Quản lý hồ sơ…")
4. Loại các thao tác vật lý không phải xử lý nghiệp vụ ("liên hệ NCC", "bấm nút lưu"…)
5. Lập bảng tổng hợp chức năng

**II.1.1.2 Gom nhóm chức năng**: kết quả là cây chức năng 3 mức:

```
0. Quản lý cửa hàng tạp hoá
├── 01. Quản lý thông tin nhân viên
│   ├── 01.01 Thêm nhân viên
│   └── 01.02 Cập nhật nhân viên
├── 02. Quản lý thông tin nhà cung cấp
│   ├── 02.01 Thêm NCC
│   └── 02.02 Cập nhật NCC
├── 03. Quản lý thông tin sản phẩm
│   ├── 03.01 Thêm sản phẩm
│   ├── 03.02 Cập nhật giá/thông tin
│   └── 03.03 Tra cứu sản phẩm
├── 04. Quản lý nhập hàng
│   ├── 04.01 Lập phiếu nhập
│   ├── 04.02 Huỷ phiếu nhập
│   └── 04.03 Tra cứu phiếu nhập
├── 05. Quản lý thông tin khách hàng
│   ├── 05.01 Thêm khách hàng
│   ├── 05.02 Cập nhật khách hàng
│   └── 05.03 Tra cứu khách hàng
├── 06. Quản lý bán hàng
│   ├── 06.01 Lập hoá đơn
│   ├── 06.02 Thanh toán hoá đơn
│   └── 06.03 Tra cứu/Huỷ hoá đơn
└── 07. Báo cáo – Thống kê
    ├── 07.01 Báo cáo doanh thu
    └── 07.02 Báo cáo & cảnh báo tồn kho
```

**II.1.1.3 Sơ đồ phân rã chức năng** (BFD): vẽ cây chức năng ở trên thành sơ đồ.

#### II.1.2 Mô hình hoá tiến trình nghiệp vụ (DFD)
- II.1.2.1 Ký hiệu sử dụng
- II.1.2.2 DFD mức khung cảnh (mức 0): hệ thống là 1 khối, xung quanh là các tác nhân M1
- II.1.2.3 DFD mức đỉnh (mức 1): tách thành 7 chức năng lớn, kèm các kho dữ liệu
- II.1.2.4 DFD mức dưới đỉnh (mức 2): chi tiết từng chức năng

#### II.1.3 Đặc tả tiến trình nghiệp vụ

Mỗi quy trình QT.01 → QT.07 được đặc tả bằng một bảng theo mẫu chung:

| Trường | Nội dung |
|---|---|
| Mã / Tên | QTxx – tên quy trình |
| Mô tả | Mục đích của quy trình |
| Phạm vi | Ai và phần nào liên quan |
| Tác nhân thực hiện | Người làm |
| Tác nhân phê duyệt | Người duyệt (nếu có) |
| Dữ liệu đầu vào | Phiếu, thông tin nhập |
| Quy trình thực hiện | Các bước, kèm luồng hợp lệ / không hợp lệ |
| Ngoại lệ | Lỗi và thông báo tương ứng |
| Dữ liệu đầu ra | Kết quả |

### II.2 Phân tích dữ liệu nghiệp vụ *(không có trong bản xem trước)*
- II.2.1 Mô hình dữ liệu ban đầu (mô hình thực thể, ERD)
- II.2.2 Chuẩn hoá dữ liệu (1NF → 3NF)
- II.2.3 Đặc tả dữ liệu

---

## 4. Chương III: Thiết kế hệ thống *(chỉ có tiêu đề trong mục lục)*

| Mục | Nội dung |
|---|---|
| **III.1 Thiết kế tổng thể** | Xác định tiến trình hệ thống (T.x), kho dữ liệu hệ thống (K.x), DFD hệ thống |
| **III.2 Thiết kế kiểm soát** | Xác định nhóm người dùng, phân quyền theo nhóm |
| **III.3 Thiết kế CSDL** | Đánh giá nhu cầu bảo mật, nhu cầu cải thiện hiệu năng, mô hình dữ liệu hệ thống, đặc tả bảng (B.x) |
| **III.4 Thiết kế giao diện** | Menu (hệ thống đơn chọn), form nhập dữ liệu, form xử lý nghiệp vụ, báo cáo |

---

## 5. Những lỗi phát hiện trong tài liệu (cần lưu ý nếu tham khảo)

| Vị trí | Lỗi |
|---|---|
| Đặc tả QT.04, QT.06, QT.07 | Nội dung bị **copy từ đề tài quản lý căn hộ** (lễ tân, số căn hộ, diện tích phòng…), không khớp với bán hàng tạp hoá |
| Đặc tả QT.04 | Mã ghi là QT01; QT.06 ghi là "QT0" |
| Bảng mẫu biểu | MB.05 gán cho QT.06, MB.06 cho QT.07, MB.07 cho **QT.08 (không tồn tại)**. Đúng ra phải lần lượt là QT.05, QT.06, QT.07 |
| Mẫu biểu báo cáo | Bảng ghi MB.07 nhưng phần chi tiết ghi MB.08 |
| Đặc tả QT.07 | Mục "dữ liệu đầu ra" bỏ trống, phần ngoại lệ không liên quan tới báo cáo |

→ Nên dùng **bố cục và phương pháp** của tài liệu, còn nội dung đặc tả thì tự viết lại cho đúng.

---

## 6. Đối chiếu với hệ thống mình định làm

| Chức năng trong tài liệu | Bảng DB tương ứng (đề xuất) |
|---|---|
| 01. Nhân viên | `users` (kèm vai trò, phân quyền) |
| 02. Nhà cung cấp | `suppliers` |
| 03. Sản phẩm | `categories`, `products` |
| 04. Nhập hàng | `import_receipts`, `import_details` |
| 05. Khách hàng | `customers` |
| 06. Bán hàng | `invoices`, `invoice_details` |
| 07. Báo cáo, cảnh báo tồn kho | Truy vấn tổng hợp từ `invoices` và `products` (không cần bảng riêng) |

**Tài liệu còn thiếu so với thực tế:**
- Cảnh báo tồn kho mới chỉ nằm trong báo cáo. Nên có thêm **ngưỡng tồn tối thiểu** cho từng sản phẩm (`min_stock`).
- Chưa thấy nói tới **mã vạch**, **khuyến mãi/giảm giá**, **trả hàng**, **ca làm việc/kết ca thu ngân**.
- Phân quyền chỉ có 2 bộ phận. Thực tế cần tách rõ quyền của **chủ cửa hàng** và **thu ngân**.
