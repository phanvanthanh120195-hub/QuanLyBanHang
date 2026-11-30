# Frontend (FE)

> **Phạm vi:** thư mục `app/` (giao diện Vue chạy trên trình duyệt/điện thoại).
> **Phụ thuộc:** API mô tả trong [../BE/api.md](../BE/api.md), hàm dùng chung trong `shared/` ([../BE/nghiep-vu.md §1](../BE/nghiep-vu.md#1-nền-tảng-dùng-chung)).

## Tài liệu

| File | Nội dung |
|---|---|
| [kien-truc.md](kien-truc.md) | Bản đồ trang, route guard, gọi API & xử lý lỗi, Pinia store, tiện ích, cấu trúc thư mục |
| [ban-hang-pos.md](ban-hang-pos.md) | **Màn hình bán hàng**: bố cục, giỏ hàng, thanh toán chống trùng, quét mã, phím tắt |
| [quan-tri.md](quan-tri.md) | Trang quản trị: hàng hoá, nhập Excel, nhập hàng, hoá đơn, báo cáo, người dùng, GĐ2 |
| [pwa-giao-dien.md](pwa-giao-dien.md) | Cấu hình PWA, quy tắc giao diện, checklist bảo mật FE |
| [kiem-thu.md](kiem-thu.md) | Unit test, E2E Playwright, kiểm tra bằng tay |

## Công nghệ FE

| Lớp | Chọn |
|---|---|
| Framework | Nuxt 4 (Vue 3, `<script setup lang="ts">`), chế độ SPA |
| UI | **Nuxt UI 4** (MIT, dựng trên Tailwind 4 + Reka UI) · Tailwind tự thiết kế cho màn hình bán hàng · icon Lucide |
| State | Pinia (+ `pinia-plugin-persistedstate` riêng cho giỏ hàng) |
| Kiểm tra form | Zod, dùng chung schema trong `shared/schemas` với BE |
| Biểu đồ | Chart.js (`vue-chartjs`) [GĐ2] |
| Quét mã | Máy quét bàn phím (GĐ1) · `@zxing/browser` camera (GĐ3) |
| PWA | `@vite-pwa/nuxt` |
| Test | Vitest + `@vue/test-utils`, Playwright |

## Làm FE khi BE chưa xong

Mỗi mốc nên làm BE trước. Nếu muốn làm giao diện trước, tạo dữ liệu giả **đúng theo [api.md](../BE/api.md)** trong `app/mocks/` và bật bằng biến `NUXT_PUBLIC_USE_MOCKS=true` (chỉ ở dev). Khi BE xong thì tắt mock. Không sửa code màn hình.

## Thứ tự triển khai FE

Mỗi bước làm **sau** bước BE tương ứng ([../BE/README.md](../BE/README.md#thứ-tự-triển-khai-be)).

### M0: Khung
- [x] Layout `blank`, `pos`, `admin` · trang `/login` tĩnh · Tailwind + Nuxt UI chạy được ✅
- [x] `utils/format.ts`, `utils/text.ts` + test · E2E kiểm tra nhanh (Playwright)

### M1: Đăng nhập & phân quyền
- [x] `stores/auth`, `composables/useApi` (refresh khi 401, xử lý lỗi chung) ([kien-truc.md §3](kien-truc.md#3-gọi-api-appcomposablesuseapits))
- [x] Trang `/login` gọi API thật · `middleware/auth.global.ts` · `/forbidden`
- [x] Menu admin theo vai trò · trang `/admin/users`

### M2: Hàng hoá
- [x] `MoneyInput`, `StockBadge`, `PageHeader` (trạng thái trống viết trực tiếp trong trang)
- [x] `/admin/categories`, `/admin/products` (danh sách + form + `UnitsEditor`) ([quan-tri.md §2](quan-tri.md#2-hàng-hoá-gđ1))
- [x] `/admin/products/import` (đọc .xlsx/.csv trên trình duyệt — nhận cả file KiotViet, gửi theo lô 200)

### M3: Nhập hàng
- [x] `/admin/suppliers` · `/admin/purchases/new` (`ProductPicker` + `PurchaseLinesEditor`, màn hình kết quả tồn/giá vốn trước→sau) · danh sách & chi tiết + huỷ · chế độ tập trung (ẩn menu dưới ở trang nhập liệu) ([quan-tri.md §3](quan-tri.md#3-nhập-hàng-gđ1))

### M4: Bán hàng
- [x] `stores/catalog`, `stores/cart` — kiểm tra qua kịch bản trình duyệt (9 tiêu chí §10) · [ ] **chưa có unit test riêng cho store** và chưa đưa kịch bản POS vào `tests/e2e` (cần đăng nhập giả lập) ([ban-hang-pos.md §2–3](ban-hang-pos.md#2-catalog-storescatalogts))
- [x] `PosProductTile` (chip +thùng), `PosCartPanel` (giỏ + tiền nhanh + tiền thối), `PosSuccessOverlay`
- [x] Gửi hoá đơn chống trùng + xử lý `PRICE_CHANGED` ([ban-hang-pos.md §4.2](ban-hang-pos.md#42-gửi-hoá-đơn-chống-trùng-và-xử-lý-lỗi))
- [x] `useBarcodeScanner` · phím tắt · `/pos/history`
- [x] `/admin/sales` (danh sách, chi tiết, huỷ)
- [x] Đạt tiêu chí ở [ban-hang-pos.md §10](ban-hang-pos.md#10-tiêu-chí-hoàn-thành)

### M5: Báo cáo & PWA
- [x] `/admin/reports/end-of-day` (+ CSS in) · `/admin/settings` · Tổng quan hiện số liệu hôm nay
- [x] PWA: manifest, icon (vẽ từ logo), hỏi khi có bản cập nhật · service worker không cache API ([pwa-giao-dien.md §1](pwa-giao-dien.md#1-pwa-vite-pwanuxt))
- [ ] E2E kịch bản 1–10 ([kiem-thu.md §2](kiem-thu.md#2-e2e-playwright)) · checklist bảo mật FE

### GĐ2
- [ ] Dashboard (Chart.js) · khách & công nợ, ghi nợ ở POS · sổ quỹ · chốt két đếm mù · kiểm kho trên điện thoại · xuất huỷ · nhật ký · bật MFA · khoá màn hình + PIN

### GĐ3
- [ ] Chế độ sự kiện · VietQR · camera quét mã · bán offline (IndexedDB + hàng đợi)
