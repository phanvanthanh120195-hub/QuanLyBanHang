# Kiểm thử phía frontend

| Lệnh | Chạy gì |
|---|---|
| `pnpm test:unit` | Vitest: store, tiện ích, component (dùng chung lệnh với BE) |
| `pnpm test:e2e` | Playwright: app thật + DB dev có dữ liệu mẫu |

## 1. Unit test (Vitest)

| Đối tượng | Ca bắt buộc |
|---|---|
| `stores/cart` | Thêm cùng món cùng đơn vị thì cộng dồn · khác đơn vị thì tách dòng · đổi lon → thùng thì đổi giá · `quantity = 0` thì xoá · tổng khớp `invoiceTotals()` · `pendingRequestId` giữ nguyên khi thử lại, đổi khi gặp `PRICE_CHANGED` |
| `quickCashOptions` | 32.000 → `[40.000, 50.000, 100.000]` · 500.000 → `[600.000]` · tiền thối đúng (`tests/unit/pricing.test.ts`) |
| `utils/format` | `formatVnd(0)`, `formatVnd(1234567)` → `"1.234.567"` · giờ VN đúng khi giờ UTC đã sang ngày mới |
| `utils/text` | `normalize("Nước Đá Tinh Khiết")` → `"nuoc da tinh khiet"` |
| `useBarcodeScanner` | Chuỗi phím nhanh + Enter thì gọi `onScan` · người gõ tay chậm thì không gọi · không bắt phím khi đang ở ô nhập |
| `MoneyInput` | Chỉ nhận chữ số · dán `"15.000đ"` → `15000` · không bao giờ trả về số lẻ |
| `useApi` | 401 → gọi refresh 1 lần rồi gửi lại · refresh thất bại → về `/login` · `MFA_REQUIRED` → mở hộp MFA |

## 2. E2E (Playwright)

Chạy trên khung hình điện thoại (`devices['Pixel 7']`) và desktop.

| # | Kịch bản | Kỳ vọng |
|---|---|---|
| 1 | Người bán đăng nhập → bán 2 lon + 1 thùng, trả bằng nút 500k | Hiện mã HD và tiền thối đúng. Hoá đơn có trong `/pos/history` |
| 2 | Chủ mở báo cáo cuối ngày sau kịch bản 1 | Doanh thu và số đơn tăng đúng |
| 3 | Người bán gõ thẳng `/admin/products` | Chuyển sang `/forbidden` |
| 4 | Bấm "Thanh toán" 5 lần liên tiếp | Chỉ 1 hoá đơn |
| 5 | Chặn mạng (`page.route` trả lỗi) khi thanh toán → mở lại → "Thử lại" | Chỉ 1 hoá đơn |
| 6 | Chủ đổi giá ở tab khác trong lúc giỏ có món đó → thanh toán | Hiện thông báo giá mới, xác nhận rồi mới tạo hoá đơn |
| 7 | Thêm món vào giỏ → tải lại trang | Giỏ vẫn còn |
| 8 | Chủ huỷ hoá đơn, lý do để trống | Không cho gửi. Có lý do thì trạng thái thành "Đã huỷ" |
| 9 | Nhập Excel mẫu có 1 dòng trùng mã vạch | Các dòng khác vào hệ thống, dòng lỗi được báo đúng số dòng |
| 10 | Lập phiếu nhập 2 thùng | Tồn tăng 48, giá vốn mới hiển thị |

## 3. Kiểm tra bằng tay trước mỗi lần phát hành

- [ ] Cài PWA trên điện thoại thật (Android + iPhone nếu có), mở từ màn hình chính.
- [ ] Bán 3 đơn qua 4G, đo thời gian mỗi đơn < 10 giây.
- [ ] Máy quét Bluetooth: quét mã lon và mã thùng.
- [ ] Màn hình nhỏ (≈ 360px): không có nút nào bị che, tổng tiền luôn hiện.
- [ ] Có bản cập nhật trong lúc giỏ đang có hàng: không tự tải lại trang.
