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
└─ db/        ← migration SQL cơ sở dữ liệu            → docs/BE/co-so-du-lieu.md
```

Quy tắc: code trong `app/` **không bao giờ** import từ `server/`. Cả hai được import từ `shared/`.

---

## Bước 0: Khởi tạo project (✅ đã làm ở M0)

Project đã được khởi tạo ở thư mục gốc repo. Cách chạy: [../README.md](../README.md). Những điểm khác so với kế hoạch ban đầu:

| Mục | Kế hoạch | Thực tế (M0, 30/11/2026) | Lý do |
|---|---|---|---|
| Node.js | LTS | **Node 26 LTS** | Nuxt 4.7 yêu cầu Node `^22.21` / `^24.11` / `>=26` |
| Thư viện giao diện | PrimeVue | **Nuxt UI 4** (MIT) | PrimeVue 5 chuyển sang giấy phép thương mại "PrimeUI": phải đăng ký key, gia hạn hằng năm, thiếu key thì hiện badge đỏ |
| Tailwind | `@nuxtjs/tailwindcss` | Tailwind 4, **Nuxt UI tự tích hợp** | |
| Icon | – | `@nuxt/icon` + `@iconify-json/lucide`, **đóng gói sẵn** | CSP chỉ cho gọi về chính domain |
| TypeScript | – | **6.x** | `vue-tsc` chưa hỗ trợ TypeScript 7 |
| PostgreSQL dev | cổng 5432 | **cổng 5440** | Máy dev đã có PostgreSQL/dự án khác chiếm 5432–5436 |

Package cài theo từng mốc (không cài trước những gì chưa dùng):

```bash
# M0 (đã cài)
pnpm add nuxt vue vue-router @nuxt/ui @iconify-json/lucide pinia @pinia/nuxt pinia-plugin-persistedstate zod
pnpm add -D tailwindcss typescript@^6 vue-tsc vitest @playwright/test wrangler nuxt-security

# M1
pnpm add drizzle-orm postgres jose @supabase/supabase-js
pnpm add -D drizzle-kit @testcontainers/postgresql

# M5
pnpm add -D @vite-pwa/nuxt
```

`pnpm-workspace.yaml` đặt `minimumReleaseAge: 1440` (không cài bản phát hành chưa đủ 1 ngày) và `onlyBuiltDependencies` (chỉ cho `esbuild`, `workerd` chạy script lúc cài).

**Máy nhà và máy công ty khác nhau ở đâu?** Chỉ khác cách bật PostgreSQL ở máy, còn code, chuỗi kết nối và lệnh test giống nhau:

| | Máy nhà | Máy công ty (không có quyền admin) |
|---|---|---|
| PostgreSQL dev | Docker: `pnpm db:up` (cổng 5440) | `embedded-postgres` — *chưa cài: `pnpm add -D embedded-postgres@17.9.0-beta.17 pg`, script `db:embedded` chưa viết* |
| Test tích hợp | Testcontainers (mặc định) | `TEST_PG=embedded` trong `.env.test.local` |
| Diễn tập khôi phục sao lưu | ✅ Làm ở đây | Không nên (không để khoá giải mã trên máy công ty) |

Chi tiết: [BE/trien-khai.md §1](BE/trien-khai.md#1-chạy-ở-máy-dev), [BE/kiem-thu.md §2](BE/kiem-thu.md#2-integration-test-postgresql-thật). Ở máy công ty nhớ thêm `allowBuilds` cho `@embedded-postgres/windows-x64` vào `pnpm-workspace.yaml` (pnpm chặn script cài đặt mặc định).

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
