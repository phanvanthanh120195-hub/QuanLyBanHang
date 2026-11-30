# Tài liệu dự án: Phần mềm bán hàng tiệm tạp hoá

## Đọc theo thứ tự nào?

| # | Tài liệu | Dùng để |
|---|---|---|
| 1 | [ke-hoach-trien-khai-tap-hoa.md](ke-hoach-trien-khai-tap-hoa.md) | **Tổng quan:** vì sao chọn công nghệ này, phạm vi, nghiệp vụ, quy tắc tiền & kho (BR01–BR13), lộ trình |
| 2 | [BE/README.md](BE/README.md) | **Backend:** cơ sở dữ liệu, API, nghiệp vụ, bảo mật, triển khai |
| 3 | [FE/README.md](FE/README.md) | **Frontend:** màn hình, state, gọi API, PWA |
| – | [kiotviet-dashboard-phan-tich.md](kiotviet-dashboard-phan-tich.md), [cau-truc-phan-tich-he-thong-tap-hoa.md](cau-truc-phan-tich-he-thong-tap-hoa.md) | Tài liệu tham khảo ban đầu |

**Điểm nối giữa BE và FE là [BE/api.md](BE/api.md).** Muốn đổi API thì sửa tài liệu này trước, rồi mới sửa code ở cả hai phía.

---

## BE và FE nằm ở đâu trong code?

Cả hai nằm trong **cùng một project Nuxt 4**, nhưng tách thư mục rõ ràng:

```
taphoa/
├─ app/       ← FE: chạy trên trình duyệt              → docs/FE
├─ server/    ← BE: chạy trên Cloudflare Workers       → docs/BE
├─ shared/    ← dùng chung: money.ts, schema Zod       → mô tả trong docs/BE/nghiep-vu.md
└─ drizzle/   ← migration cơ sở dữ liệu                → docs/BE/co-so-du-lieu.md
```

Quy tắc: code trong `app/` **không bao giờ** import từ `server/`. Cả hai được import từ `shared/`.

---

## Bước 0: Khởi tạo project (làm 1 lần, dùng chung cho BE và FE)

```bash
# 1. Tạo project
pnpm create nuxt@latest taphoa
cd taphoa

# 2. Giao diện
pnpm add primevue @primevue/themes @primevue/nuxt-module
pnpm add -D @nuxtjs/tailwindcss
pnpm add pinia @pinia/nuxt pinia-plugin-persistedstate
pnpm add -D @vite-pwa/nuxt

# 3. Server + DB + kiểm tra dữ liệu
pnpm add drizzle-orm postgres zod jose @supabase/supabase-js
pnpm add -D drizzle-kit wrangler nuxt-security

# 4. Kiểm thử
pnpm add -D vitest @vue/test-utils @nuxt/test-utils @testcontainers/postgresql @playwright/test

# 5. PostgreSQL không cần Docker (cho máy công ty, cài trên cả 2 máy cũng không sao)
pnpm add -D embedded-postgres@17.9.0-beta.17 pg
```

**Máy nhà và máy công ty khác nhau ở đâu?** Chỉ khác cách bật PostgreSQL ở máy, còn code, chuỗi kết nối và lệnh test giống nhau:

| | Máy nhà | Máy công ty (không có quyền admin) |
|---|---|---|
| PostgreSQL dev | Docker: `docker compose -f docker-compose.dev.yml up -d` | `pnpm db:embedded` |
| Test tích hợp | Testcontainers (mặc định) | `TEST_PG=embedded` trong `.env.test.local` |
| Diễn tập khôi phục sao lưu | ✅ Làm ở đây | Không nên (không để khoá giải mã trên máy công ty) |

Chi tiết: [BE/trien-khai.md §1](BE/trien-khai.md#1-chạy-ở-máy-dev), [BE/kiem-thu.md §2](BE/kiem-thu.md#2-integration-test-postgresql-thật). Ở máy công ty nhớ thêm `allowBuilds` cho `@embedded-postgres/windows-x64` vào `pnpm-workspace.yaml` (pnpm chặn script cài đặt mặc định).

Cấu hình `nuxt.config.ts` tối thiểu:

```ts
export default defineNuxtConfig({
  ssr: false,                                   // SPA: tiết kiệm CPU trên Workers
  nitro: { preset: 'cloudflare_module' },       // đổi preset là chuyển được host khác
  modules: ['@primevue/nuxt-module', '@nuxtjs/tailwindcss', '@pinia/nuxt',
            'pinia-plugin-persistedstate/nuxt', '@vite-pwa/nuxt', 'nuxt-security'],
  typescript: { strict: true, typeCheck: true },
})
```

> Tên package và tuỳ chọn ở trên đúng tại thời điểm viết. Nếu lệnh cài báo lỗi, xem lại tài liệu chính thức của từng thư viện.

---

## Thứ tự triển khai: xen kẽ BE → FE theo từng tính năng

Mỗi mốc đều làm **BE trước** (có API chạy được và có test), **FE sau** (giao diện gọi API đó). Mỗi mốc xong là có thêm một thứ dùng được.

| Mốc | BE | FE | Xong khi |
|---|---|---|---|
| **M0** Khởi tạo | Bước 0 ở trên. Deploy "Hello" lên Workers. CI ([BE/trien-khai.md](BE/trien-khai.md)) | Layout trống, trang `/login` tĩnh | Mở được URL trên điện thoại, Cloudflare Access chặn email lạ |
| **M1** Đăng nhập & phân quyền | Migration nền + roles/RLS ([co-so-du-lieu.md](BE/co-so-du-lieu.md)). Auth API ([bao-mat.md](BE/bao-mat.md), [api.md §2](BE/api.md#2-đăng-nhập--người-dùng)) | Trang đăng nhập, route guard, menu theo vai trò ([kien-truc.md](FE/kien-truc.md)) | Người bán vào trang quản trị bị chặn ở cả FE lẫn API |
| **M2** Hàng hoá | API danh mục, sản phẩm, đơn vị, catalog cho POS ([api.md §3](BE/api.md#3-hàng-hoá)) | Trang sản phẩm + nhập Excel ([quan-tri.md](FE/quan-tri.md)) | Có đủ danh sách hàng thật trong hệ thống |
| **M3** Nhập hàng | `PurchaseService` + giá vốn BQ ([nghiep-vu.md §3](BE/nghiep-vu.md#3-nhập-hàng--giá-vốn-bình-quân)) | Form phiếu nhập | Nhập 2 thùng thì tồn +48 lon, giá vốn đúng |
| **M4** Bán hàng | `SaleService`, huỷ hoá đơn ([nghiep-vu.md §2](BE/nghiep-vu.md#2-bán-hàng)) | Màn hình POS ([ban-hang-pos.md](FE/ban-hang-pos.md)) | Bán 1 đơn dưới 10 giây, bấm 2 lần không ra 2 hoá đơn |
| **M5** Báo cáo & vận hành | Báo cáo cuối ngày, job sao lưu, giám sát | Trang báo cáo, PWA ([pwa-giao-dien.md](FE/pwa-giao-dien.md)) | Cài app lên điện thoại, khôi phục bản sao lưu thành công |
| **GĐ2** | Sổ quỹ, chốt két, công nợ, kiểm kho, dashboard, MFA | Các trang tương ứng | |
| **GĐ3** | Sự kiện, VietQR, đồng bộ offline | Chế độ sự kiện, camera quét mã, offline | |
