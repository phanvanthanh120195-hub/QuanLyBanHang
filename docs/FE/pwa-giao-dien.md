# PWA & quy tắc giao diện

## 1. PWA (`@vite-pwa/nuxt`)

```ts
// nuxt.config.ts
pwa: {
  registerType: 'prompt',                  // có bản mới thì HỎI người dùng, không tự tải lại giữa lúc đang bán
  manifest: {
    name: 'Tạp hoá – Bán hàng', short_name: 'Bán hàng',
    lang: 'vi', start_url: '/pos', display: 'standalone', orientation: 'portrait',
    background_color: '#ffffff', theme_color: '#0f766e',
    icons: [ { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
             { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
             { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' } ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],   // chỉ cache file tĩnh
    navigateFallback: '/',
    navigateFallbackDenylist: [/^\/api\//],
    runtimeCaching: [ { urlPattern: /^\/api\//, handler: 'NetworkOnly' } ],   // KHÔNG cache API
  },
}
```

| Việc | Quy tắc |
|---|---|
| Cache | Chỉ cache file tĩnh của app. **Không cache** response API (báo cáo, công nợ, hoá đơn) |
| Có bản mới | Hiện thanh "Có bản cập nhật · [Tải lại]". Nếu giỏ đang có hàng thì đợi thanh toán xong mới hiện |
| Cài đặt | Trang `/pos` có hướng dẫn: Android dùng "Thêm vào màn hình chính", iPhone dùng Safari → Chia sẻ → "Thêm vào MH chính" |
| Offline [GĐ3] | Catalog lưu IndexedDB. Hoá đơn chờ gửi lưu IndexedDB kèm `requestId`, có mạng thì tự gửi lần lượt. Có badge "3 đơn chờ gửi". Chỉ cho bán offline tối đa 24 giờ kể từ lần đồng bộ cuối |

## 2. Quy tắc giao diện

### 2.1 Chung

| Mục | Quy tắc |
|---|---|
| Ngôn ngữ | Tiếng Việt có dấu, câu ngắn, giọng gần gũi ("Đã lưu", "Không tìm thấy mã này") |
| Cỡ chữ | Nội dung ≥ 16px. **Ô nhập ≥ 16px** (nhỏ hơn thì iPhone tự phóng to khi chạm). Tổng tiền và tiền thối ở POS ≥ 28px, đậm |
| Vùng chạm | ≥ 48 × 48px, cách nhau ≥ 8px |
| Số tiền | Luôn `formatVnd` (`15.000`), căn phải trong bảng, dùng chữ số đều nhau (`font-variant-numeric: tabular-nums`) |
| Ngày giờ | `29/11/2026 14:05` theo giờ VN |
| Màu trạng thái | Xanh lá = thành công · Vàng = cảnh báo (sắp hết, tồn âm) · Đỏ = lỗi, huỷ, nguy hiểm. **Không chỉ dựa vào màu**: luôn có chữ hoặc biểu tượng kèm theo |
| Tương phản | Chữ trên nền đạt tối thiểu 4.5:1. Quầy hàng thường sáng nên dùng nền trắng, chữ đậm |
| Hiệu ứng | Tối thiểu. POS không có hiệu ứng chuyển cảnh làm chậm thao tác |
| Phản hồi | Mỗi thao tác đều có phản hồi trong 100ms (nút đổi trạng thái, rung nhẹ trên điện thoại nếu hỗ trợ) |

### 2.2 Bốn trạng thái của mọi khu vực có dữ liệu

| Trạng thái | Hiển thị |
|---|---|
| Đang tải | Khung xương (skeleton), không dùng spinner toàn màn hình |
| Trống | `EmptyState`: biểu tượng + 1 câu + nút hành động ("Chưa có sản phẩm · [Thêm] [Nhập từ Excel]") |
| Lỗi | Câu dễ hiểu + nút "Thử lại". Không hiện thông báo kỹ thuật |
| Có dữ liệu | |

### 2.3 Giao diện (theme)

- **Phong cách "Tiệm tạp hoá"** (thiết kế lại 01/12/2026):
  - **Mái hiên sọc** mép lượn sóng (`components/brand/Awning.vue`) ở đầu các trang không có menu; **logo** tiệm nhỏ có mái hiên (`brand/Logo.vue`); **kệ đồ uống** minh hoạ trên trang đăng nhập (`brand/DrinkShelf.vue`). Tất cả vẽ bằng SVG, không dùng ảnh ngoài.
  - Màu: **teal** chủ đạo (`brand-*`, Nuxt UI `primary: teal` dùng sắc **700** để chữ trắng trên nút đạt tương phản ~5.5:1), **vàng hổ phách** làm điểm nhấn (`awning`), nền **giấy ngà** `paper` (#faf8f3) thay xám lạnh.
  - Font **Be Vietnam Pro** (400–800) tự host qua `@fontsource` — không tải từ Google, CSP giữ chặt. Trình duyệt chỉ tải woff2 của độ đậm/dải ký tự đang dùng (~100–150 KB lần đầu, sau đó cache).
  - Trang đăng nhập: máy tính chia đôi (thương hiệu | form); điện thoại: thương hiệu thu gọn + form trong thẻ bo góc; màn hình thấp (≤ 740px) ẩn minh hoạ để form không bị đẩy xuống.
- Màn hình bán hàng dùng Tailwind tự thiết kế để có nút to, không phụ thuộc kích thước mặc định của Nuxt UI.
- Chế độ tối: không cần ở GĐ1.

## 3. Checklist bảo mật phía FE

- [ ] Không dùng `v-html` với dữ liệu người dùng nhập (tên sản phẩm, ghi chú, lý do huỷ…).
- [ ] Không import `@supabase/supabase-js` trong `app/`. FE chỉ gọi `/api/*`.
- [ ] Không lưu token, mật khẩu, PIN, số liệu tài chính trong `localStorage`. Chỉ giỏ hàng đang bán được lưu.
- [ ] Không đặt bí mật nào trong `runtimeConfig.public` hay biến `NUXT_PUBLIC_*`.
- [ ] Production không xuất source map công khai (`sourcemap: { client: false }`).
- [ ] Ẩn nút theo vai trò chỉ là để tiện dùng. Mọi quyền đều được API kiểm tra lại.
- [ ] Sau khi build: tìm trong `.output/public` các chuỗi `eyJ`, `service_role`, `postgres://`. Phải **không có kết quả nào**.
