# Kế hoạch triển khai: Phần mềm bán hàng cho tiệm tạp hoá (đồ uống bán lẻ)

> Ngày lập: 29/11/2026
> Kế thừa: [cau-truc-phan-tich-he-thong-tap-hoa.md](cau-truc-phan-tich-he-thong-tap-hoa.md) (phương pháp phân tích) và [kiotviet-dashboard-phan-tich.md](kiotviet-dashboard-phan-tich.md) (bài học kiến trúc, dashboard).
> Khác với 2 tài liệu trên, kế hoạch này **cắt gọn theo đúng quy mô tiệm thật**, không làm theo kiểu hệ thống lớn.
> **Tài liệu triển khai chi tiết:** [BE/README.md](BE/README.md) (backend) · [FE/README.md](FE/README.md) (frontend) · thứ tự làm xen kẽ: [README.md](README.md).
> **Cập nhật 29/11/2026:** chạy trên web, **toàn bộ bằng TypeScript**: Nuxt 4 (Vue) + Supabase (PostgreSQL + Auth) + Cloudflare Workers. Dùng gói miễn phí, được phép dùng cho kinh doanh.

---

## Mục lục

1. [Bối cảnh & mục tiêu](#1-bối-cảnh--mục-tiêu)
2. [Phạm vi: làm gì, không làm gì](#2-phạm-vi-làm-gì-không-làm-gì)
3. [Lựa chọn công nghệ & ngôn ngữ](#3-lựa-chọn-công-nghệ--ngôn-ngữ)
4. [Kiến trúc triển khai trên web](#4-kiến-trúc-triển-khai-trên-web)
5. [Phân tích nghiệp vụ](#5-phân-tích-nghiệp-vụ)
6. [Quy tắc nghiệp vụ về tiền & kho](#6-quy-tắc-nghiệp-vụ-về-tiền--kho)
7. [Thiết kế cơ sở dữ liệu](#7-thiết-kế-cơ-sở-dữ-liệu)
8. [Bảo mật](#8-bảo-mật)
9. [Giao diện chính](#9-giao-diện-chính)
10. [Báo cáo](#10-báo-cáo)
11. [Lộ trình triển khai](#11-lộ-trình-triển-khai)
12. [Kiểm thử](#12-kiểm-thử)
13. [Rủi ro & cách xử lý](#13-rủi-ro--cách-xử-lý)
14. [Việc cần quyết định trước khi code](#14-việc-cần-quyết-định-trước-khi-code)

---

## 1. Bối cảnh & mục tiêu

### 1.1 Đặc điểm tiệm

| Đặc điểm | Thực tế | Hệ quả cho thiết kế |
|---|---|---|
| Thời gian bán | Bán lúc rảnh, không cố định | Mở máy là bán được ngay. Đăng nhập nhanh, không có bước "mở ca" bắt buộc |
| Lượng khách | < 50 khách/ngày, thỉnh thoảng có sự kiện thì đông | Hiệu năng không phải vấn đề. **Tốc độ thao tác** lúc đông mới là vấn đề |
| Mặt hàng | Chủ yếu đồ uống bán lẻ | Nhập theo **thùng/lốc**, bán theo **lon/chai**, nên phải quy đổi đơn vị. Một số loại có **hạn sử dụng** (sữa, nước ép) |
| Người bán | Chủ tiệm, có thể có người nhà bán phụ | 2 vai trò: **Chủ** và **Người bán** |
| Dữ liệu | Tiền, giá vốn, lợi nhuận, công nợ | Bảo mật, không được mất, không được sai, sửa phải để lại dấu vết |

### 1.2 Mục tiêu (đo được)

1. Tính tiền **đúng 100%**: giá lấy từ hệ thống, không tính nhẩm.
2. Biết **tồn kho từng món** mà không phải đếm, và có cảnh báo sắp hết.
3. Cuối ngày biết ngay: **doanh thu, lãi gộp, tiền mặt trong két phải có bao nhiêu**.
4. Ngày sự kiện: **dưới 10 giây cho 1 đơn** 1–3 món.
5. Mất điện thoại hoặc nhà cung cấp gặp sự cố vẫn khôi phục được dữ liệu (mất tối đa 1 ngày) và dựng lại hệ thống trong **2 giờ**.
6. Dùng được ở bất cứ đâu có Internet, nhưng **người lạ không thấy được cả trang đăng nhập**.

---

## 2. Phạm vi: làm gì, không làm gì

### 2.1 Có làm

| Nhóm | Chức năng | Giai đoạn |
|---|---|---|
| Hệ thống | Đăng nhập, phân quyền Chủ / Người bán, nhật ký thao tác | 1 |
| Hàng hoá | Danh mục, sản phẩm, **đơn vị quy đổi** (lon ↔ lốc ↔ thùng), mã vạch, ngưỡng tồn tối thiểu | 1 |
| Nhập hàng | Phiếu nhập, cập nhật **giá vốn bình quân**, hạn sử dụng (nếu có) | 1 |
| Bán hàng | Màn hình bán nhanh, tiền mặt / chuyển khoản, tính tiền thối, huỷ hoá đơn (chỉ Chủ) | 1 |
| Kho | Sổ biến động kho (mọi lần tăng/giảm đều có dòng ghi) | 1 |
| Báo cáo | Báo cáo cuối ngày | 1 |
| Sao lưu | Tự động sao lưu có mã hoá | 1 |
| Hạ tầng | Đưa lên web: Cloudflare Workers + Supabase, Cloudflare Access, CI/CD, giám sát | 1 |
| Ứng dụng | PWA: cài ra màn hình chính điện thoại, mở như app | 1 |
| Tiền | Sổ quỹ (thu/chi ngoài bán hàng), **chốt két** cuối ngày | 2 |
| Khách | Khách quen, **ghi nợ / trả nợ** | 2 |
| Kho | Kiểm kho, xuất huỷ (hàng hỏng, hết hạn) | 2 |
| Báo cáo | Dashboard: doanh thu, lãi, theo giờ, top bán chạy, sắp hết, sắp hết hạn | 2 |
| Sự kiện | Chế độ sự kiện, VietQR có sẵn số tiền, quét mã bằng camera điện thoại | 3 |
| Offline | Bán được khi mất cả Wi-Fi lẫn 4G, có mạng thì tự gửi lên | 3 |

### 2.2 Không làm (có lý do)

| Không làm | Lý do |
|---|---|
| Nhiều chi nhánh, multi-tenant | 1 tiệm. Bỏ `BranchId` thì code gọn và ít lỗi lộ dữ liệu chéo |
| Chấm công, bảng lương, hoa hồng | Không có nhân viên chính thức |
| Bán online, giao hàng, sàn TMĐT | Không phù hợp mô hình |
| Hoá đơn điện tử, kế toán thuế | Hộ kinh doanh nhỏ, làm sau nếu luật bắt buộc |
| Microservices, tách `reportapi` | Bài học của KiotViet đúng ở quy mô triệu cửa hàng, không đúng ở quy mô 1 tiệm |
| Trả hàng có phiếu riêng | Đồ uống hiếm khi trả. Dùng **huỷ hoá đơn** + bán lại là đủ |

---

## 3. Lựa chọn công nghệ & ngôn ngữ

**Tiêu chí chọn:**
1. Tính tiền đúng.
2. Bảo mật dùng dịch vụ hoặc thư viện đã được kiểm chứng, không tự viết.
3. Một người làm ngoài giờ vẫn duy trì được.
4. Chạy mượt trên điện thoại.
5. **Miễn phí và được phép dùng cho kinh doanh.**

### 3.1 Frontend: Vue, React hay Angular?

| Tiêu chí | **Vue 3** | React | Angular |
|---|---|---|---|
| Độ dễ học | Dễ nhất. Template gần HTML, giống Blade | Trung bình. JSX, phải tự chọn nhiều thư viện đi kèm | Khó nhất: RxJS, DI, module, decorator |
| Công cụ cho app này | Nuxt, Pinia, **Nuxt UI** (bảng, form + Zod, modal, toast), PWA | Nhiều lựa chọn nhất nhưng phải tự ghép | Đầy đủ sẵn, nặng |
| Dung lượng tải trên điện thoại | Nhỏ | Nhỏ–vừa | Lớn hơn |
| Lượng code cho app nhiều form + bảng | Ít | Trung bình | Nhiều |
| Hợp với | **Dự án 1 người, làm ngoài giờ** | Đội lớn, hoặc khi cần React để đi làm | Hệ thống doanh nghiệp |

→ **Chọn Vue 3, dùng qua Nuxt 4.**

### 3.2 Toàn bộ stack: một ngôn ngữ TypeScript

| Lớp | Chọn | Lý do |
|---|---|---|
| Ngôn ngữ | **TypeScript** (`strict: true`) | Một ngôn ngữ cho cả giao diện lẫn server |
| Framework full-stack | **Nuxt 4**: giao diện chạy chế độ SPA (`ssr: false`), API viết trong `server/api/` | Một project duy nhất. Engine Nitro build được cho Cloudflare, Vercel hoặc Node, nên **đổi nơi host không phải viết lại** |
| UI | **Nuxt UI 4** (MIT) + **Tailwind CSS 4** (màn hình bán hàng tự thiết kế) | Làm riêng cho Nuxt, form kiểm tra bằng Zod có sẵn. *Ban đầu chọn PrimeVue, đổi ở M0 vì PrimeVue 5 chuyển sang giấy phép thương mại cần key* |
| State | Pinia | |
| PWA | `@vite-pwa/nuxt` | Cài ra màn hình chính, mở như app |
| Kiểm tra dữ liệu vào | **Zod**, một schema dùng chung cho form (client) và API (server) | Quy tắc viết 1 lần, server luôn kiểm tra lại |
| Truy cập DB | **Drizzle ORM** + `drizzle-kit` (migration), driver `postgres` (postgres.js) | Viết bằng TypeScript, nhẹ, chạy tốt trên Workers. Truy vấn có tham số nên không bị SQL injection |
| Cơ sở dữ liệu | **Supabase PostgreSQL** (Free, region Singapore) | PostgreSQL thật, không phải tự quản trị |
| Đăng nhập | **Supabase Auth** (email + mật khẩu, **MFA TOTP**). Chỉ server gọi Auth, token nằm trong cookie HttpOnly | Xem 3.3 |
| Kết nối DB từ Workers | **Cloudflare Hyperdrive** | Giữ sẵn pool kết nối tới Supabase, giảm độ trễ mỗi request |
| Nơi chạy app | **Cloudflare Workers** (Free) | Xem 4.3 |
| Biểu đồ | Chart.js (`vue-chartjs`) | |
| Quét mã vạch | `@zxing/browser` | Dùng camera điện thoại |
| Header bảo mật | `nuxt-security` | CSP, HSTS… cấu hình một chỗ |
| Kiểm thử | **Vitest** (unit + integration với PostgreSQL thật: Testcontainers ở máy nhà/CI, `embedded-postgres` ở máy không có Docker), **Playwright** (E2E) | |
| Quản lý package | **pnpm** | Lockfile chặt, có tuỳ chọn chặn bản phát hành quá mới (8.3) |
| CI/CD + sao lưu | GitHub Actions | |
| Lưu bản sao lưu | Cloudflare R2 | Miễn phí 10 GB, có khoá chống xoá |

### 3.3 Vì sao dùng Supabase Auth thay vì tự làm đăng nhập?

- **Giới hạn CPU của Workers Free là 10 ms/request.** Băm mật khẩu đúng chuẩn (scrypt/argon2) tốn hơn mức đó và đã có nhiều người gặp lỗi "exceeded CPU". Với Supabase Auth, việc băm mật khẩu diễn ra bên Supabase. Worker chỉ chờ mạng, mà thời gian chờ thì không tính vào CPU.
- **Có sẵn:** MFA TOTP, giới hạn số lần đăng nhập, đổi/quên mật khẩu, khoá tài khoản.
- **Không dùng `supabase-js` trên trình duyệt.** Trang đăng nhập gửi tới `/api/auth/login` của mình, server gọi Supabase Auth rồi cất token vào cookie `HttpOnly`. Token không bao giờ nằm trong `localStorage`, nên mã độc XSS không đọc được.

### 3.4 Tính tiền an toàn trong TypeScript

JavaScript chỉ có một kiểu số `number` (số thực 64-bit). Kiểu này vẫn biểu diễn **chính xác số nguyên tới 9.007.199.254.740.991** (khoảng 9 triệu tỷ), dư sức cho VNĐ, nhưng phải giữ kỷ luật:

- Tiền luôn là **số nguyên VNĐ** và chỉ đi qua **một module duy nhất** `shared/core/money.ts`.
- Dùng **kiểu riêng `Vnd`** để TypeScript báo lỗi khi lỡ cộng nhầm số lượng với số tiền.
- Zod cho mọi trường tiền: `z.number().int().nonnegative().max(1_000_000_000_000)`.
- postgres.js mặc định trả `bigint` dưới dạng chuỗi. Cấu hình parser đổi sang `number` và kiểm tra `Number.isSafeInteger`.
- Phép chia (giá vốn bình quân) **chỉ** làm qua `divRound()`, làm tròn rõ ràng.
- Hiển thị bằng `Intl.NumberFormat('vi-VN')`. Không dùng `toFixed`/`parseFloat` khi tính tiền.

```ts
// shared/core/money.ts
export type Vnd = number & { readonly __brand: 'VND' }

export function vnd(n: number): Vnd {
  if (!Number.isSafeInteger(n)) throw new Error(`Số tiền không hợp lệ: ${n}`)
  return n as Vnd
}
export const sum = (...xs: Vnd[]): Vnd => vnd(xs.reduce((s, x) => s + x, 0))
export const times = (price: Vnd, qty: number): Vnd => {
  if (!Number.isInteger(qty)) throw new Error(`Số lượng phải là số nguyên: ${qty}`)
  return vnd(price * qty)
}
/** Chia và làm tròn về đồng, ví dụ khi tính giá vốn bình quân (BR07) */
export const divRound = (a: number, b: number): Vnd => vnd(Math.round(a / b))
```

### 3.5 Cấu trúc project

```
taphoa/
├─ app/                          ← giao diện (Nuxt 4, Vue)
│  ├─ pages/pos/                 ← màn hình bán hàng
│  ├─ pages/admin/               ← hàng hoá, nhập hàng, hoá đơn, sổ quỹ, báo cáo…
│  ├─ components/  composables/
│  └─ stores/                    ← Pinia: auth, cart, catalog
├─ server/
│  ├─ api/                       ← /api/sales, /api/products, /api/auth/login…
│  ├─ middleware/auth.ts         ← xác thực + nạp vai trò cho MỌI request /api
│  ├─ services/                  ← SaleService, PurchaseService, StockService, CashService
│  └─ db/                        ← schema.ts (Drizzle), client.ts (Hyperdrive)
├─ shared/
│  ├─ core/                      ← money.ts, giá vốn, quy tắc tiền & kho (hàm thuần, không đụng DB)
│  └─ schemas/                   ← Zod dùng chung cho client và server
├─ db/migrations/               ← migration SQL (kể cả CHECK, GRANT/REVOKE, RLS)
├─ tests/  unit/  integration/  e2e/
├─ wrangler.toml                 ← cấu hình Workers + Hyperdrive (KHÔNG chứa bí mật)
└─ .github/workflows/  ci.yml  backup.yml
```

- **`shared/core` là hàm thuần:** logic tính tiền test được bằng Vitest trong vài mili giây, không cần DB.
- **Một domain cho tất cả:** Nuxt phục vụ cả giao diện (`/`) lẫn API (`/api/*`). Cookie `SameSite=Strict` hoạt động, **không cần mở CORS**.

---

## 4. Kiến trúc triển khai trên web

### 4.1 Sơ đồ

```
 Điện thoại / tablet / laptop  (PWA trên trình duyệt)
        │ HTTPS  (Wi-Fi tiệm, hoặc 4G khi mất Wi-Fi)
        ▼
 ┌──────────────────────────── CLOUDFLARE (gói Free) ─────────────────────────────┐
 │ Cloudflare Access: chỉ email trong danh sách (Chủ, người bán) mới qua được      │
 │ WAF · chống DDoS · rate limit                                                   │
 │  ┌──────────────────────── Worker: app Nuxt ───────────────────────────────┐    │
 │  │ • File tĩnh Vue (HTML/JS/CSS): phục vụ miễn phí, không tính request/CPU │    │
 │  │ • /api/*: kiểm tra phiên, phân quyền, nghiệp vụ tiền & kho              │    │
 │  └─────────────┬────────────────────────────────┬──────────────────────────┘    │
 │                │ Hyperdrive (pool kết nối DB)    │ gọi Auth (server → server)    │
 └────────────────┼─────────────────────────────────┼───────────────────────────────┘
                  ▼                                 ▼
 ┌────────────────────────────── SUPABASE (Free, Singapore) ──────────────────────┐
 │ PostgreSQL: dữ liệu bán hàng. App dùng user `taphoa_app` bị hạn chế quyền      │
 │ Supabase Auth: tài khoản, mật khẩu, MFA                                        │
 │ Data API (REST tự sinh): TẮT                                                   │
 └───────────────────────────────────┬────────────────────────────────────────────┘
                                     │ 23:00 hằng ngày: GitHub Actions chạy pg_dump → mã hoá age
                                     ▼
                Cloudflare R2 (bucket lock chống xoá) + mỗi tuần tải 1 bản về máy
```

### 4.2 Hai lớp cửa

| Lớp | Chặn ai |
|---|---|
| **1. Cloudflare Access** (trước cả app) | Người lạ trên Internet **không thấy cả trang đăng nhập**. Bot dò mật khẩu, máy quét lỗ hổng bị chặn từ vòng ngoài |
| **2. Đăng nhập app** (Supabase Auth: mật khẩu + MFA cho Chủ) | Người đã qua lớp 1 nhưng không phải chủ tài khoản, ví dụ ai đó cầm được điện thoại |

- Access miễn phí tới 50 người dùng. Phiên Access trên điện thoại đặt được tới 30 ngày.
- **Nên dùng tên miền riêng** (~300k/năm), gắn Access vào đó, rồi **tắt địa chỉ `*.workers.dev`** để không ai đi vòng qua Access. API vẫn kiểm tra JWT `Cf-Access-Jwt-Assertion` để phòng hờ.

### 4.3 Vì sao chọn Cloudflare Workers (Free)?

| | **Cloudflare Workers Free** | Vercel Hobby | Google Cloud Run |
|---|---|---|---|
| Chi phí | 0đ | 0đ | ~0đ (phải gắn thẻ) |
| Dùng cho kinh doanh | Được (theo điều khoản hiện tại, nên đọc lại) | ❌ Không được | Được |
| Khởi động nguội | Gần như không có | Ít | 1–3 giây |
| Giới hạn đáng chú ý | **10 ms CPU/request**, 100.000 request/ngày | Chỉ cho dùng phi thương mại | Phải đóng gói Docker, cấu hình GCP |

→ **Chọn Workers.** Vì dùng Nuxt/Nitro, muốn chuyển sang Vercel hay Cloud Run chỉ cần đổi `preset` lúc build.

**Cách giữ trong giới hạn 10 ms CPU:**
- Giao diện chạy SPA (`ssr: false`), nên Worker không phải dựng HTML. File tĩnh không tính CPU.
- Thời gian **chờ** DB hay mạng không tính CPU, chỉ tính lúc thực sự xử lý.
- Báo cáo tổng hợp bằng SQL (`GROUP BY`), không kéo dữ liệu về rồi lặp trong JavaScript.
- Không băm mật khẩu trong Worker (3.3).
- Nếu vẫn chạm giới hạn: lên **Workers Paid 5 USD/tháng** (mặc định 30 giây CPU/request). Không phải sửa code.

Về số request: tiệm dùng vài nghìn request API/ngày, kể cả ngày sự kiện vẫn còn cách xa mức 100.000.

### 4.4 Mất Internet ở tiệm thì sao?

| Tình huống | Cách xử lý | Giai đoạn |
|---|---|---|
| Mất Wi-Fi | Điện thoại tự chuyển sang 4G, vẫn bán bình thường | 1 (có sẵn) |
| Mất cả Wi-Fi lẫn 4G | **Chế độ offline của PWA:** danh mục hàng và giá lưu sẵn trong máy (IndexedDB). Hoá đơn xếp hàng chờ, có mạng thì tự gửi lên. `RequestId` (BR10) bảo đảm gửi lại không bị trùng | 3 |

**Quy tắc cho hoá đơn offline:** server so giá client gửi với `PriceHistory` (B.17) tại thời điểm bán.
- Khớp: ghi nhận bình thường.
- Lệch: vẫn ghi nhận vì khách đã trả tiền, nhưng đặt `NeedsReview = true` để Chủ duyệt.
- Hoá đơn offline đều có `IsOffline = true`. Thiết bị chỉ được bán offline tối đa 24 giờ kể từ lần đồng bộ cuối.

### 4.5 Chi phí

| Hạng mục | Chi phí |
|---|---|
| Cloudflare: Workers, Access, Hyperdrive, R2, WAF | 0đ |
| Supabase Free | 0đ |
| GitHub: repo private + Actions | 0đ |
| Tên miền riêng (nên có, không bắt buộc) | ~300k/năm |
| **Tổng** | **0–300k/năm** |
| *Dự phòng:* Workers Paid nếu vượt CPU | 5 USD/tháng |
| *Dự phòng:* Supabase Pro nếu muốn có sao lưu tự động và không bị tạm dừng | 25 USD/tháng |

### 4.6 Giới hạn gói Free cần theo dõi

| Giới hạn | Cách xử lý |
|---|---|
| Supabase **tạm dừng sau 7 ngày không hoạt động** | Job sao lưu hằng đêm cũng tạo hoạt động cho DB. Nghỉ dài ngày thì để ý email cảnh báo. Có 90 ngày để khôi phục |
| Supabase **không có sao lưu tự động** | Tự sao lưu (8.4) |
| Supabase 500 MB | Thừa (7.4) |
| Workers 10 ms CPU, 100.000 request/ngày | Xem 4.3 |
| Gói Free không cam kết thời gian hoạt động (SLA) | Chấp nhận được với tiệm nhỏ. Có bản sao lưu và code chuyển host được, nên chuyển nhà cung cấp trong vài giờ |

### 4.7 Thiết bị tại tiệm

| Thiết bị | Bắt buộc? | Ghi chú |
|---|---|---|
| Điện thoại có 4G | ✅ | Chạy PWA bán hàng |
| Máy quét mã vạch Bluetooth | Nên có | ~300–500k, nhanh hơn camera lúc đông |
| Laptop | Không | Dùng để quản trị thì tiện. Không cần bật liên tục |
| Máy in nhiệt 58mm | Không | |

---

## 5. Phân tích nghiệp vụ

### 5.1 Tác nhân & phân quyền

| Quyền | Chủ | Người bán |
|---|:-:|:-:|
| Bán hàng, thu tiền | ✅ | ✅ |
| Xem tồn kho (số lượng) | ✅ | ✅ |
| Xem **giá vốn, lợi nhuận** | ✅ | ❌ |
| Thêm/sửa sản phẩm, **sửa giá bán** | ✅ | ❌ |
| Nhập hàng | ✅ | ⚙️ tuỳ cài đặt |
| **Huỷ hoá đơn** | ✅ (bắt buộc ghi lý do) | ❌ |
| Giảm giá trên đơn | ✅ | ⚙️ tối đa X đồng (cài đặt) |
| Ghi nợ cho khách | ✅ | ⚙️ tuỳ cài đặt |
| Sổ quỹ, chốt két | ✅ | Chỉ đếm tiền khi chốt két, không thấy số "phải có" trước khi đếm |
| Báo cáo, dashboard | ✅ | Chỉ doanh thu của chính mình trong ngày |
| Người dùng, nhật ký, sao lưu, cài đặt | ✅ | ❌ |

### 5.2 Cây chức năng

```
0. Phần mềm bán hàng tiệm tạp hoá
├── 01. Hệ thống
│   ├── 01.01 Đăng nhập / đăng xuất / khoá màn hình
│   ├── 01.02 Quản lý người dùng & vai trò
│   ├── 01.03 Nhật ký thao tác
│   ├── 01.04 Sao lưu / khôi phục
│   └── 01.05 Cài đặt (tên tiệm, tài khoản ngân hàng, quyền người bán)
├── 02. Hàng hoá
│   ├── 02.01 Danh mục (Nước ngọt, Bia, Nước suối, Sữa, Trà, Cà phê lon, Snack…)
│   ├── 02.02 Sản phẩm + đơn vị quy đổi + mã vạch
│   └── 02.03 Nhập danh sách hàng từ Excel
├── 03. Nhập hàng
│   ├── 03.01 Lập phiếu nhập (theo thùng/lốc, tự quy ra lon)
│   ├── 03.02 Nhà cung cấp
│   └── 03.03 Huỷ phiếu nhập (chỉ Chủ, ghi lý do)
├── 04. Bán hàng
│   ├── 04.01 Bán nhanh (lưới sản phẩm hay bán + quét mã + tìm kiếm)
│   ├── 04.02 Thanh toán: tiền mặt / chuyển khoản / ghi nợ / kết hợp
│   ├── 04.03 Tra cứu hoá đơn
│   └── 04.04 Huỷ hoá đơn
├── 05. Kho
│   ├── 05.01 Sổ biến động kho
│   ├── 05.02 Kiểm kho
│   └── 05.03 Xuất huỷ (bể, hỏng, hết hạn)
├── 06. Tiền
│   ├── 06.01 Sổ quỹ (thu/chi khác: tiền đá, điện, rút tiền)
│   ├── 06.02 Chốt két cuối ngày
│   └── 06.03 Công nợ khách (ghi nợ / thu nợ)
└── 07. Báo cáo
    ├── 07.01 Báo cáo cuối ngày
    ├── 07.02 Doanh thu & lãi theo ngày/tháng/giờ
    ├── 07.03 Top bán chạy / lãi nhiều
    ├── 07.04 Cảnh báo sắp hết hàng, sắp hết hạn
    └── 07.05 Báo cáo theo sự kiện
```

### 5.3 Quy trình bán hàng (luồng chính)

```
Người bán                       Màn hình bán hàng (Vue)                Server (SaleService)
   │ chạm món / quét mã ───────► thêm vào giỏ (giữ ở trình duyệt)
   │ chạm "Thanh toán" ────────► gửi {requestId, [productUnitId, qty]…,
   │                              phươngThức, tiềnKháchĐưa}  ──────────► 1. Kiểm tra quyền, phiên đăng nhập
   │                                                                     2. Đã có requestId? → trả lại hoá đơn cũ
   │                                                                        (chống bấm 2 lần lúc đông)
   │                                                                     3. LẤY GIÁ TỪ DB (bỏ qua giá client gửi)
   │                                                                     4. BEGIN TRANSACTION
   │                                                                        • tạo Invoice + InvoiceLines
   │                                                                          (chụp lại tên, giá bán, giá vốn)
   │                                                                        • ghi StockMovements (−) và trừ tồn kho
   │                                                                        • ghi CashTransactions (+)
   │                                                                        • ghi AuditLog
   │                                                                     5. COMMIT
   │ ◄──────────── hiện "Thối lại: 15.000đ", mã HD000123 ◄────────────────┘
```

### 5.4 Quy trình nhập hàng

1. Chọn nhà cung cấp (không bắt buộc).
2. Thêm dòng: sản phẩm + **đơn vị nhập** (thùng 24) + số lượng + **giá nhập theo đơn vị đó**.
3. Hệ thống quy ra đơn vị gốc: 2 thùng × 24 = 48 lon, giá vốn 1 lon = giá thùng / 24.
4. Nhập hạn sử dụng (nếu sản phẩm có theo dõi hạn).
5. Lưu, trong 1 transaction: cộng tồn, **tính lại giá vốn bình quân**, ghi sổ kho, ghi sổ quỹ (nếu trả tiền ngay).

### 5.5 Chốt két cuối ngày (chống thất thoát tiền mặt)

```
Tiền mặt phải có = Tiền đầu ngày
                 + Tiền mặt bán hàng
                 + Thu nợ bằng tiền mặt
                 + Thu khác (tiền mặt)
                 − Chi khác (tiền mặt)
                 − Rút tiền ra khỏi két

Chênh lệch = Tiền đếm thực tế − Tiền mặt phải có     (≠ 0 thì bắt buộc ghi chú)
```

Người bán nhập **số tiền đếm được trước**, sau đó hệ thống mới hiện số "phải có". Đây là kiểu **đếm mù**, giúp số đếm trung thực.

---

## 6. Quy tắc nghiệp vụ về tiền & kho

| Mã | Quy tắc | Lý do |
|---|---|---|
| **BR01** | Mọi số tiền là **số nguyên VNĐ**: `bigint` trong DB, kiểu `Vnd` (số nguyên an toàn) trong TypeScript, chỉ xử lý qua module `money.ts` (3.4). **Không có số lẻ, không dùng `parseFloat`/`toFixed`** để tính tiền | Tiền Việt không có phần lẻ. Số thực gây sai số kiểu 0.1 + 0.2 ≠ 0.3 |
| **BR02** | Giá bán **luôn lấy từ DB phía server**. Client chỉ gửi mã sản phẩm + số lượng | Chống sửa giá bằng cách can thiệp request |
| **BR03** | Hoá đơn đã lưu **không được sửa**. Chỉ **huỷ** (Chủ, có lý do). Huỷ thì hoàn kho và ghi bút toán âm vào sổ quỹ | Có dấu vết, không mất lịch sử |
| **BR04** | **Không xoá cứng** hoá đơn, phiếu nhập, sổ quỹ, sổ kho, nhật ký | Đối chiếu được về sau |
| **BR05** | Tồn kho lưu theo **đơn vị gốc nhỏ nhất** (lon/chai). Thùng, lốc chỉ là đơn vị quy đổi | Không lệch số khi bán lẻ từ thùng đã nhập |
| **BR06** | Mọi thay đổi tồn kho **phải đi kèm 1 dòng `StockMovements`**. `Products.StockQty` = tổng các dòng đó (giữ sẵn để đọc nhanh) | Biết món nào hụt, hụt từ lúc nào |
| **BR07** | **Giá vốn bình quân gia quyền**, tính lại mỗi lần nhập: `giáMới = (tồnCũ × giáCũ + SLnhập × giáNhập) / (tồnCũ + SLnhập)`. Nếu `tồnCũ ≤ 0` thì `giáMới = giáNhập`. Làm tròn về đồng | Lãi gộp sát thực tế khi giá nhập thay đổi |
| **BR08** | Dòng hoá đơn **chụp lại** tên sản phẩm, giá bán, giá vốn tại thời điểm bán | Đổi giá sau này không làm sai báo cáo cũ |
| **BR09** | Cho phép **tồn kho âm** nhưng cảnh báo (mặc định bật, chỉnh được trong Cài đặt) | Ngày sự kiện không được chặn bán chỉ vì quên nhập phiếu. Hôm sau nhập bù và kiểm kho |
| **BR10** | Mỗi lần thanh toán có `RequestId` (GUID do client tạo), **duy nhất** trong DB | Bấm 2 lần hoặc mạng chập chờn không tạo 2 hoá đơn |
| **BR11** | Mỗi hoá đơn có `BusinessDate` = ngày theo **giờ Việt Nam (UTC+7)**. `CreatedAt` lưu UTC | Báo cáo theo ngày đơn giản, không lệch ngày lúc 0h–7h sáng |
| **BR12** | Mã chứng từ: `HD000001` (hoá đơn), `PN000001` (phiếu nhập), `PC/PT000001` (phiếu chi/thu), `KK000001` (kiểm kho). Cấp trong cùng transaction với chứng từ (khoá dòng bằng `SELECT … FOR UPDATE`) | Dễ đọc, không trùng kể cả khi 2 máy bán cùng lúc |
| **BR13** | Doanh thu thuần = Σ `Invoice.Total` của hoá đơn **Hoàn thành**. Lãi gộp = Σ (`LineTotal` − `Qty × Factor × CostPrice`) − giảm giá cấp hoá đơn | Định nghĩa rõ một lần, viết test cho đúng định nghĩa này |

---

## 7. Thiết kế cơ sở dữ liệu

### 7.1 Sơ đồ quan hệ

```mermaid
erDiagram
    Categories ||--o{ Products : "có"
    Products ||--o{ ProductUnits : "quy đổi"
    Products ||--o{ StockMovements : "biến động"
    Suppliers ||--o{ PurchaseReceipts : "cung cấp"
    PurchaseReceipts ||--|{ PurchaseReceiptLines : "gồm"
    Products ||--o{ PurchaseReceiptLines : ""
    Customers ||--o{ Invoices : "mua (tuỳ chọn)"
    Invoices ||--|{ InvoiceLines : "gồm"
    Products ||--o{ InvoiceLines : ""
    CashSessions ||--o{ Invoices : "trong phiên"
    CashSessions ||--o{ CashTransactions : "trong phiên"
    Customers ||--o{ CashTransactions : "trả nợ"
    Events ||--o{ Invoices : "gắn sự kiện"
    Stocktakes ||--|{ StocktakeLines : "gồm"
    Users ||--o{ Invoices : "lập"
    Users ||--o{ AuditLogs : "thực hiện"
```

### 7.2 Đặc tả bảng

> Quy ước: kiểu dữ liệu trong các bảng dưới đây là kiểu logic. Trên **PostgreSQL** dùng như sau:
> khoá chính `Id` → `bigint GENERATED ALWAYS AS IDENTITY` · tiền (VNĐ) → `bigint` · số lượng → `integer` · `TEXT(n)` → `varchar(n)` · `DATETIME` → `timestamptz` (lưu UTC) · `DATE` → `date` · JSON → `jsonb`.
> **Tên bảng/cột:** tài liệu viết PascalCase cho dễ đọc. Trong DB thật dùng **snake_case** (`InvoiceLines.UnitPrice` → `invoice_lines.unit_price`), còn Drizzle map sang camelCase trong TypeScript.
> **Người dùng:** tài khoản do **Supabase Auth** quản lý (`auth.users`, khoá `uuid`). App chỉ thêm bảng `user_profiles` (`user_id uuid PK → auth.users`, `display_name`, `role` = owner/seller, `is_active`). `CreatedBy` là `user_id` dạng `uuid`.

#### B.01 `Categories`: danh mục

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| Name | TEXT(100) NOT NULL UNIQUE | Nước ngọt, Bia, Sữa… |
| SortOrder | INTEGER | Thứ tự hiện trên màn hình bán |
| IsActive | BOOLEAN | |

#### B.02 `Products`: sản phẩm

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| Code | TEXT(30) UNIQUE | Mã nội bộ, vd `SP0001` |
| Name | TEXT(200) NOT NULL | "Coca-Cola lon 320ml" |
| CategoryId | FK → Categories | |
| BaseUnit | TEXT(20) NOT NULL | Đơn vị gốc: lon / chai / hộp / gói |
| Barcode | TEXT(30) UNIQUE NULL | Mã vạch của đơn vị gốc |
| SalePrice | INTEGER NOT NULL ≥ 0 | Giá bán 1 đơn vị gốc |
| CostPrice | INTEGER NOT NULL ≥ 0 | Giá vốn bình quân 1 đơn vị gốc (BR07) |
| StockQty | INTEGER NOT NULL | Tồn theo đơn vị gốc, có thể âm (BR09) |
| MinStock | INTEGER DEFAULT 0 | Dưới mức này thì cảnh báo |
| TrackExpiry | BOOLEAN | Có theo dõi hạn sử dụng không |
| IsQuickPick | BOOLEAN | Hiện trên lưới bán nhanh |
| IsActive | BOOLEAN | Ngừng bán thì ẩn, **không xoá** |
| CreatedAt, UpdatedAt | DATETIME | |
| Version | INTEGER DEFAULT 1 | Khoá lạc quan: `UPDATE … SET version = version + 1 WHERE id = ? AND version = ?`. Không có dòng nào được cập nhật nghĩa là đã có người sửa trước, chống 2 người sửa đè nhau |

#### B.03 `ProductUnits`: đơn vị quy đổi

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| ProductId | FK → Products | |
| UnitName | TEXT(20) | lốc / thùng / két |
| Factor | INTEGER NOT NULL > 1 | Số đơn vị gốc: lốc = 6, thùng = 24 |
| Barcode | TEXT(30) UNIQUE NULL | Mã vạch in trên thùng |
| SalePrice | INTEGER NULL | Giá bán nguyên thùng (thường rẻ hơn 24 × giá lon). NULL = chỉ dùng để nhập |
| | | UNIQUE (ProductId, UnitName) |

#### B.04 `Suppliers`: nhà cung cấp

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| Name | TEXT(200) NOT NULL | Đại lý / nhà phân phối |
| Phone | TEXT(20) | |
| Note | TEXT | Lịch giao hàng, người liên hệ |
| IsActive | BOOLEAN | |

#### B.05 `PurchaseReceipts`: phiếu nhập

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| Code | TEXT(20) UNIQUE | `PN000001` |
| SupplierId | FK NULL | |
| ReceivedAt | DATETIME | |
| TotalAmount | INTEGER | Tổng tiền hàng |
| PaidAmount | INTEGER | Đã trả NCC |
| Status | INTEGER | 1 = Hoàn thành, 2 = Đã huỷ |
| CancelReason, CancelledAt, CancelledBy | | Bắt buộc khi huỷ |
| Note | TEXT | |
| CreatedAt, CreatedBy | | |

#### B.06 `PurchaseReceiptLines`: dòng phiếu nhập

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| ReceiptId | FK | |
| ProductId | FK | |
| UnitName | TEXT(20) | Đơn vị nhập (chụp lại) |
| Factor | INTEGER | 1 nếu nhập theo đơn vị gốc |
| Quantity | INTEGER > 0 | Số lượng theo đơn vị nhập |
| UnitCost | INTEGER | Giá nhập 1 đơn vị nhập |
| LineTotal | INTEGER | = Quantity × UnitCost |
| ExpiryDate | DATE NULL | |

#### B.07 `Customers`: khách quen (chỉ tạo khi cần ghi nợ)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| Name | TEXT(100) NOT NULL | "Chú Ba đầu hẻm" |
| Phone | TEXT(20) NULL | Không bắt buộc, chỉ lưu khi cần |
| DebtBalance | INTEGER DEFAULT 0 | Số nợ hiện tại (giữ sẵn, đối chiếu được với giao dịch) |
| DebtLimit | INTEGER NULL | Hạn mức nợ tối đa |
| Note | TEXT | |
| IsActive | BOOLEAN | |

#### B.08 `Invoices`: hoá đơn bán

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| Code | TEXT(20) UNIQUE | `HD000001` |
| RequestId | TEXT(36) UNIQUE NOT NULL | Chống tạo trùng (BR10) |
| CustomerId | FK NULL | NULL = khách lẻ |
| CashSessionId | FK NULL | |
| EventId | FK NULL | Bán trong sự kiện nào |
| BusinessDate | DATE NOT NULL | Ngày theo giờ VN (BR11) |
| Subtotal | INTEGER | Tổng các dòng |
| Discount | INTEGER DEFAULT 0 | Giảm giá cấp hoá đơn |
| Total | INTEGER | = Subtotal − Discount |
| CashAmount | INTEGER | Phần trả tiền mặt |
| TransferAmount | INTEGER | Phần chuyển khoản |
| DebtAmount | INTEGER | Phần ghi nợ |
| CashReceived | INTEGER | Tiền khách đưa (để tính tiền thối) |
| ChangeGiven | INTEGER | Tiền thối |
| IsOffline | BOOLEAN DEFAULT false | Tạo lúc mất mạng, gửi lên sau (giai đoạn 3) |
| NeedsReview | BOOLEAN DEFAULT false | Giá offline lệch giá server, chờ Chủ duyệt |
| Status | INTEGER | 1 = Hoàn thành, 2 = Đã huỷ |
| CancelReason, CancelledAt, CancelledBy | | |
| CreatedAt, CreatedBy | | |
| | | CHECK: CashAmount + TransferAmount + DebtAmount = Total |

#### B.09 `InvoiceLines`: dòng hoá đơn

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| InvoiceId | FK | |
| ProductId | FK | |
| ProductName | TEXT(200) | Chụp lại (BR08) |
| UnitName | TEXT(20) | lon / thùng |
| Factor | INTEGER | |
| Quantity | INTEGER > 0 | |
| UnitPrice | INTEGER | Giá bán 1 đơn vị đã chọn, lấy từ DB |
| CostPrice | INTEGER | Giá vốn **1 đơn vị gốc** lúc bán |
| LineDiscount | INTEGER DEFAULT 0 | |
| LineTotal | INTEGER | = Quantity × UnitPrice − LineDiscount |

#### B.10 `StockMovements`: sổ biến động kho

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| ProductId | FK | |
| Type | INTEGER | 1 Nhập, 2 Bán, 3 Huỷ HĐ (hoàn), 4 Huỷ phiếu nhập, 5 Kiểm kho, 6 Xuất huỷ |
| QtyChange | INTEGER | Theo đơn vị gốc, + hoặc − |
| QtyAfter | INTEGER | Tồn sau khi đổi |
| RefType, RefId | TEXT, INTEGER | Chứng từ gốc (Invoice / PurchaseReceipt / Stocktake…) |
| Note | TEXT | Bắt buộc với Xuất huỷ (bể, hết hạn…) |
| CreatedAt, CreatedBy | | |

#### B.11 `CashSessions`: phiên két / chốt két

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| OpenedAt, OpenedBy | | Mở tự động khi bán đơn đầu tiên trong ngày |
| OpeningCash | INTEGER | Tiền lẻ đầu ngày |
| ClosedAt, ClosedBy | NULL | |
| ExpectedCash | INTEGER NULL | Tính lúc chốt |
| CountedCash | INTEGER NULL | Tiền đếm thực tế |
| Difference | INTEGER NULL | |
| Note | TEXT | Bắt buộc nếu chênh lệch ≠ 0 |

#### B.12 `CashTransactions`: sổ quỹ

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| Code | TEXT(20) UNIQUE NULL | `PT…` / `PC…` cho thu/chi thủ công |
| CashSessionId | FK NULL | |
| Type | INTEGER | 1 Thu bán hàng, 2 Hoàn tiền huỷ HĐ, 3 Thu nợ, 4 Trả NCC, 5 Thu khác, 6 Chi khác, 7 Chủ rút tiền, 8 Chủ bỏ thêm tiền lẻ, 9 NCC hoàn tiền (huỷ phiếu nhập) |
| Method | INTEGER | 1 Tiền mặt, 2 Chuyển khoản |
| Amount | INTEGER | **Có dấu**: + vào quỹ, − ra quỹ |
| CustomerId | FK NULL | Khi thu nợ |
| RefType, RefId | | Chứng từ gốc |
| Note | TEXT | |
| CreatedAt, CreatedBy | | |

#### B.13 `Stocktakes` + `StocktakeLines`: kiểm kho

| Bảng | Cột chính |
|---|---|
| Stocktakes | Id, Code `KK…`, Status (Nháp / Đã cân bằng), Note, CreatedAt, CreatedBy, CompletedAt |
| StocktakeLines | Id, StocktakeId, ProductId, SystemQty (chụp lúc đếm), CountedQty, Difference |

Khi bấm "Cân bằng kho": tạo `StockMovements` loại 5 cho từng dòng chênh lệch.

#### B.14 `Events`: sự kiện (giai đoạn 3)

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| Name | TEXT(100) | "Lễ hội đầu năm 2027" |
| StartAt, EndAt | DATETIME | Trong khoảng này hoá đơn tự gắn EventId |
| Note | TEXT | |

#### B.15 `AuditLogs`: nhật ký thao tác

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| At | DATETIME | UTC |
| UserId | TEXT | |
| Action | TEXT(50) | Login, LoginFailed, InvoiceCancel, PriceChange, StockAdjust, BackupRestore… |
| Entity, EntityId | TEXT, TEXT | |
| OldValues, NewValues | TEXT (JSON) | Chỉ các trường thay đổi. **Không ghi mật khẩu** |
| IpAddress | TEXT(45) | |

Ứng dụng **chỉ được INSERT** vào bảng này, không có màn hình sửa/xoá.

#### B.16 `DocumentSequences` và `Settings`

| Bảng | Cột | Ghi chú |
|---|---|---|
| DocumentSequences | Prefix (PK: `HD`, `PN`, `PT`, `PC`, `KK`), LastNumber | Tăng trong cùng transaction với chứng từ |
| Settings | Key (PK), Value | Tên tiệm, STK ngân hàng cho VietQR, cho phép tồn âm, hạn mức giảm giá của người bán… |

#### B.17 `PriceHistory`: lịch sử giá bán

| Cột | Kiểu | Ghi chú |
|---|---|---|
| Id | INTEGER PK | |
| ProductId | FK | |
| ProductUnitId | FK NULL | NULL = giá đơn vị gốc |
| SalePrice | INTEGER | |
| ValidFrom | DATETIME | Giá có hiệu lực từ lúc này |
| CreatedBy | | |

Ghi mỗi lần Chủ đổi giá. Dùng để: (1) biết giá đã thay đổi thế nào, (2) kiểm tra hoá đơn offline (4.4) có đúng giá tại thời điểm bán không.

### 7.3 Index

```sql
CREATE INDEX IX_Invoices_BusinessDate     ON Invoices(BusinessDate, Status);
CREATE INDEX IX_Invoices_Event            ON Invoices(EventId) WHERE EventId IS NOT NULL;
CREATE INDEX IX_InvoiceLines_Product      ON InvoiceLines(ProductId);
CREATE INDEX IX_StockMovements_Product    ON StockMovements(ProductId, CreatedAt);
CREATE INDEX IX_CashTransactions_Session  ON CashTransactions(CashSessionId);
CREATE INDEX IX_AuditLogs_At              ON AuditLogs(At);
CREATE INDEX IX_Products_Active_Quick     ON Products(IsActive, IsQuickPick);
-- Barcode, Code, RequestId: đã UNIQUE nên tự có index
```

### 7.4 Ước lượng dung lượng

50 hoá đơn/ngày × 3 dòng × 365 ngày ≈ 55.000 dòng/năm. Ngày sự kiện có gấp 10 lần thì vẫn chỉ cỡ **vài chục MB sau nhiều năm**. Gói Free 500 MB của Supabase còn dư nhiều.

---

## 8. Bảo mật

### 8.1 Mối đe doạ khi app chạy trên Internet

| # | Mối đe doạ | Biện pháp |
|---|---|---|
| T1 | Người khác cầm điện thoại đang mở app | Tự khoá sau 5 phút không dùng, mở lại bằng PIN. Thao tác của Chủ yêu cầu MFA |
| T2 | Người bán phụ gian lận: huỷ đơn bỏ túi, sửa giá, bán không ghi | Người bán không huỷ được đơn, không sửa được giá (BR02, BR03). Chốt két đếm mù (5.5). Báo cáo huỷ đơn và chênh lệch két hằng ngày. Nhật ký thao tác |
| T3 | Hacker từ Internet dò mật khẩu, quét lỗ hổng | **Cloudflare Access chặn trước cả app.** WAF + rate limit. Supabase Auth giới hạn số lần đăng nhập. Chủ bắt buộc MFA |
| T4 | Mã độc (XSS) đánh cắp phiên đăng nhập | Token chỉ nằm trong cookie `HttpOnly`, trình duyệt không bao giờ thấy. Vue tự escape nội dung; **cấm `v-html`** với dữ liệu người dùng nhập. CSP chặt |
| T5 | Giả mạo request (CSRF) | Cookie `SameSite=Strict` + kiểm tra header `Origin` cho mọi request ghi dữ liệu |
| T6 | SQL injection, truy cập dữ liệu không đúng quyền | Drizzle (truy vấn có tham số). Zod kiểm tra mọi dữ liệu vào. Phân quyền kiểm tra **ở server** cho từng request |
| T7 | **Tài khoản dịch vụ bị chiếm** (Cloudflare, Supabase, GitHub, email) | Đây là "chìa khoá vạn năng" thay cho máy chủ. **Bật 2FA cho cả 4 tài khoản**, dùng mật khẩu riêng cho từng tài khoản, cất mã khôi phục |
| T8 | **Lộ bảng qua Data API của Supabase** | **Tắt Data API.** Bật RLS cho mọi bảng làm lớp dự phòng. Thu hồi quyền của role `anon`/`authenticated`. Không bao giờ đưa `service_role` key xuống trình duyệt |
| T9 | Thư viện npm độc hại hoặc có lỗ hổng | pnpm + lockfile, `minimumReleaseAge` (không cài bản vừa phát hành), Dependabot, `pnpm audit` trong CI. Giữ ít thư viện. Xem kỹ trước khi thêm package mới |
| T10 | Ransomware, xoá dữ liệu | Sao lưu mã hoá ra R2, bật bucket lock. Token upload chỉ có quyền ghi |
| T11 | Lỗi phần mềm làm sai tiền | BR01–BR13, module `money.ts` (3.4), transaction, ràng buộc trong DB, unit test |
| T12 | Lộ thông tin khách nợ | Chỉ lưu tên gọi, SĐT khi thật cần (theo tinh thần Nghị định 13/2023 về dữ liệu cá nhân). Người bán không xem được danh sách nợ đầy đủ |

### 8.2 Phòng thủ ngay trong cơ sở dữ liệu

Kể cả khi code có lỗi, DB vẫn **không cho xoá lịch sử tiền**, và không ai đọc được bảng qua REST của Supabase:

```sql
-- User mà app (qua Hyperdrive) dùng hằng ngày: không phải chủ bảng
create role taphoa_app login password '<bí mật>';
grant usage on schema public to taphoa_app;
grant select, insert, update on all tables in schema public to taphoa_app;
grant usage, select on all sequences in schema public to taphoa_app;

-- Sổ sách chỉ được ghi thêm, không sửa
revoke update on audit_logs, stock_movements, cash_transactions,
                 invoice_lines, purchase_receipt_lines, price_history from taphoa_app;
-- Chỉ cấp DELETE cho bảng thật sự cần
grant delete on product_units to taphoa_app;

-- Chặn role công khai của Supabase (phòng khi Data API bị bật lại)
revoke all on all tables in schema public from anon, authenticated;

-- RLS: bật cho MỌI bảng, chỉ taphoa_app có policy
alter table invoices enable row level security;
create policy app_only on invoices to taphoa_app using (true) with check (true);
-- … lặp lại cho từng bảng (viết trong migration)

-- User chỉ đọc, dùng riêng cho job sao lưu
create role taphoa_backup login password '<bí mật>';
grant usage on schema public to taphoa_backup;
grant select on all tables in schema public to taphoa_backup;
```

- Ràng buộc `CHECK`: tiền ≥ 0, `quantity > 0`, `cash_amount + transfer_amount + debt_amount = total`.
- Hoá đơn vẫn cần `UPDATE` để chuyển sang *Đã huỷ*. Service chỉ cho đổi `status` và các cột `cancel_*`, có test kiểm tra.
- Các lệnh trên nằm trong **migration** (thư mục `db/migrations/`), không gõ tay trên dashboard. Nhờ vậy dựng lại DB mới là có đủ quyền như cũ.

### 8.3 Checklist cấu hình

**Server (Nuxt / Nitro trên Workers)**
- [ ] `server/middleware/auth.ts`: **mọi** `/api/*` bắt buộc có phiên hợp lệ, trừ `/api/auth/login` và `/api/health`.
- [ ] Vai trò đọc từ bảng `user_profiles` **ở mỗi request**, không nhét vào token. Khoá tài khoản người bán là có hiệu lực ngay.
- [ ] Đăng nhập: server gọi Supabase Auth và đặt access/refresh token vào cookie `HttpOnly; Secure; SameSite=Strict; Path=/`. Hết hạn thì server tự refresh.
- [ ] Kiểm tra access token bằng khoá công khai JWKS của Supabase (khoá bất đối xứng) và cache khoá. Không gọi Supabase ở mỗi request.
- [ ] Route của Chủ (huỷ đơn, sửa giá, báo cáo lãi, quản trị) yêu cầu claim `aal2` trong token, tức là đã qua MFA.
- [ ] CSRF: request ghi (POST/PUT/PATCH/DELETE) phải có header `Origin` đúng domain của app.
- [ ] Zod `.strict()` cho mọi body/query, từ chối trường lạ.
- [ ] Rate limit: 1 rule Cloudflare (gói Free) cho `/api/auth/login`, cộng với giới hạn sẵn có của Supabase Auth.
- [ ] Kiểm tra JWT `Cf-Access-Jwt-Assertion` của Cloudflare Access.
- [ ] `nuxt-security`: CSP (`default-src 'self'`), HSTS, `nosniff`, `frame-ancestors 'none'`, `Referrer-Policy`.
- [ ] Bí mật (mật khẩu DB, khoá Supabase) đặt bằng `wrangler secret put`. **Không** để trong `wrangler.toml`, `.env` đã commit hay code.
- [ ] Lỗi trả về chung chung, không lộ stack trace. Log không ghi token, cookie, mật khẩu.

**Frontend (Vue)**
- [ ] Không dùng `v-html` với dữ liệu người dùng nhập.
- [ ] Không dùng `supabase-js` trên trình duyệt. Không lưu token hay số liệu tài chính trong `localStorage`. Giỏ hàng đang bán thì được.
- [ ] Không đưa source map công khai lên production.
- [ ] Service worker chỉ cache file tĩnh (và danh mục hàng khi bật offline), **không cache** API báo cáo, công nợ.

**Supabase**
- [ ] **Tắt Data API** (Settings → API). Bật RLS cho mọi bảng (8.2).
- [ ] Region Singapore. Mật khẩu DB mạnh, chỉ dùng trong Hyperdrive và GitHub secrets.
- [ ] Auth: tắt đăng ký công khai (Chủ tự tạo tài khoản cho người bán), bật MFA TOTP, đặt mật khẩu tối thiểu 12 ký tự.

**Tài khoản & quy trình**
- [ ] 2FA cho Cloudflare, Supabase, GitHub và email chính. Cất mã khôi phục.
- [ ] Repo private. Bật branch protection cho `main`, chỉ deploy khi CI xanh.
- [ ] pnpm `minimumReleaseAge`, Dependabot, `pnpm audit --audit-level high` làm fail build.
- [ ] Giám sát: UptimeRobot hoặc Better Stack ping `/api/health`. Gửi cảnh báo Telegram/email khi app sập hoặc có nhiều lần đăng nhập sai.

### 8.4 Sao lưu & khôi phục

| Mục | Cách làm |
|---|---|
| Khi nào | GitHub Actions chạy theo lịch 23:00 giờ VN (16:00 UTC) + trước mỗi lần chạy migration + bấm tay trước sự kiện |
| Cách | `pg_dump -Fc` bằng user chỉ đọc `taphoa_backup` → mã hoá bằng **`age`** → upload lên R2. Dữ liệu tài khoản (schema `auth`) sao lưu theo hướng dẫn `supabase db dump`, hoặc vì chỉ có 2–3 tài khoản nên tạo lại tay khi khôi phục |
| Khoá mã hoá | GitHub chỉ giữ **khoá công khai** (chỉ mã hoá được). **Khoá bí mật không nằm trên dịch vụ nào**: tài khoản GitHub có bị chiếm thì kẻ tấn công cũng không đọc được bản sao lưu |
| Chống xoá | R2 bucket lock giữ 30 ngày. Token R2 trong GitHub chỉ có quyền ghi |
| Lợi ích phụ | Job chạy mỗi đêm tạo hoạt động cho DB, nên **Supabase không bị tạm dừng** |
| Bản ngoại tuyến | Mỗi tuần tải 1 bản về máy ở nhà / USB |
| Giữ bao lâu | 30 bản ngày gần nhất + 12 bản cuối tháng |
| Cất khoá bí mật | In giấy cất két + lưu trong trình quản lý mật khẩu. **Mất khoá = mất bản sao lưu** |
| Diễn tập | Hằng tháng **ở máy nhà**: tải 1 bản, giải mã, `pg_restore` vào PostgreSQL chạy Docker trên máy, chạy app ở local, so với báo cáo cuối ngày |
| Khi Supabase gặp sự cố hoặc đổi chính sách | Tạo project Supabase mới (hoặc bất kỳ PostgreSQL nào) → chạy migration → `pg_restore` → đổi chuỗi kết nối trong Hyperdrive → tạo lại tài khoản. Mục tiêu **dưới 2 giờ**, viết sẵn checklist trong `docs/khoi-phuc.md` |

---

## 9. Giao diện chính

### 9.1 Màn hình bán hàng (ưu tiên điện thoại, dọc)

```
┌───────────────────────────────────┐
│ 🔍 Tìm / quét mã        [📷] [🔒] │
├───────────────────────────────────┤
│ [Tất cả][Nước ngọt][Bia][Sữa][...]│
├───────────┬───────────┬───────────┤
│  Coca lon │ Pepsi lon │  Sting    │   ← lưới "hay bán" (IsQuickPick)
│  10.000   │  10.000   │  12.000   │      chạm 1 lần = +1
├───────────┼───────────┼───────────┤
│ Aquafina  │ Tiger lon │ Bò húc    │
│   6.000   │  19.000   │  15.000   │
├───────────┴───────────┴───────────┤
│ Coca lon        × 2      20.000 ⊖ │   ← giỏ hàng: chạm để sửa SL / đổi lon↔thùng
│ Sting           × 1      12.000 ⊖ │
├───────────────────────────────────┤
│ TỔNG                      32.000  │
│ Khách đưa: [50k][100k][200k][500k]│   ← nút tiền nhanh
│            [Đủ tiền] [Chuyển khoản]│
│        Thối lại: 18.000           │
│ [        THANH TOÁN (Enter)      ]│
└───────────────────────────────────┘
```

- Giỏ hàng lưu ở `localStorage`: lỡ tải lại trang thì giỏ vẫn còn.
- Quét mã vạch thùng → tự thêm 1 thùng với giá thùng.
- Phím tắt khi dùng laptop: `F2` tìm, `Enter` thanh toán, `Esc` xoá giỏ.
- Chữ to, nút ≥ 48px để bấm nhanh bằng ngón tay.
- Cài thành **PWA** trên màn hình chính, mở toàn màn hình như app, không hiện thanh địa chỉ.

### 9.2 Chế độ sự kiện (giai đoạn 3)

- Bật/tắt trong Cài đặt. Khi bật: lưới chỉ hiện ~12 món bán chạy của sự kiện, **bỏ bước chọn khách**, chạm "Đủ tiền" là xong đơn.
- **2 máy bán cùng lúc** (chủ + người phụ) đều ghi vào cùng server. Transaction ngắn, cập nhật tồn bằng câu lệnh nguyên tử `UPDATE products SET stock_qty = stock_qty - $1` là đủ, không bị lệch số.
- Mã **VietQR có sẵn số tiền** hiện ngay trên màn hình. Tự tạo chuỗi QR theo chuẩn EMVCo/NAPAS ngay trên server (thư viện `qrcode` của npm), không gửi dữ liệu ra dịch vụ ngoài. Chủ tự xác nhận "đã nhận tiền" sau khi xem thông báo ngân hàng.
- Hoá đơn tự gắn `EventId`. Hết sự kiện xem riêng doanh thu/lãi/món bán chạy của sự kiện đó.

**Checklist trước sự kiện:** nhập hàng & kiểm kho trước 1 ngày · chuẩn bị tiền lẻ (nhập `OpeningCash`) · in sẵn mã QR tĩnh dán quầy để dự phòng · sạc đầy điện thoại, kiểm tra còn dung lượng 4G · sao lưu thủ công 1 bản.

### 9.3 Các trang quản trị

| Trang | Nội dung chính |
|---|---|
| Hàng hoá | Bảng lọc theo danh mục, tồn, sắp hết. Form có phần "Đơn vị quy đổi" |
| Nhập hàng | Form nhiều dòng, chọn đơn vị thùng/lốc, tự tính tổng |
| Hoá đơn | Lọc theo ngày, trạng thái, người bán. Nút huỷ (Chủ) bắt buộc lý do |
| Sổ quỹ | Danh sách thu/chi, nút "Chi khác", "Chủ rút tiền" |
| Chốt két | Nhập số đếm → hiện chênh lệch |
| Khách nợ | Danh sách, số nợ, nút "Thu nợ" |
| Nhật ký | Lọc theo người, hành động, ngày (chỉ xem) |

---

## 10. Báo cáo

### 10.1 Báo cáo cuối ngày (giai đoạn 1, quan trọng nhất)

| Chỉ số | Cách tính |
|---|---|
| Số hoá đơn / số huỷ | COUNT theo `Status` |
| Doanh thu thuần | BR13 |
| Tiền mặt / chuyển khoản / ghi nợ | Σ `CashAmount`, `TransferAmount`, `DebtAmount` |
| Lãi gộp (chỉ Chủ) | BR13 |
| Hoá đơn bị huỷ | Danh sách: mã, giờ, người huỷ, lý do |
| Món sắp hết | `StockQty ≤ MinStock` |

### 10.2 Dashboard (giai đoạn 2)

Lấy ý tưởng từ phân tích KiotViet nhưng thu gọn còn 5 khối:

1. **4 thẻ KPI hôm nay:** doanh thu, lãi gộp, số đơn, so với hôm qua (hôm qua = 0 thì hiện "–", tránh chia cho 0).
2. **Doanh thu theo giờ:** biết giờ nào đông để sắp xếp thời gian ngồi bán.
3. **Doanh thu & lãi 30 ngày:** cột doanh thu, đường lãi.
4. **Top 10 bán chạy** (theo số lượng / theo lãi): biết món nào đáng nhập nhiều.
5. **Cảnh báo:** sắp hết hàng (kèm **gợi ý số lượng nhập** = tốc độ bán TB 7 ngày × số ngày đến lần nhập tới − tồn hiện tại), sắp hết hạn trong 14 ngày.

Ví dụ truy vấn doanh thu & lãi theo ngày:

```sql
SELECT i.BusinessDate,
       SUM(l.LineTotal)                               AS Revenue,
       SUM(l.LineTotal - l.Quantity * l.Factor * l.CostPrice) AS GrossProfit
FROM Invoices i
JOIN InvoiceLines l ON l.InvoiceId = i.Id
WHERE i.Status = 1
  AND i.BusinessDate >= @From AND i.BusinessDate < @To
GROUP BY i.BusinessDate
ORDER BY i.BusinessDate;
-- Lưu ý: giảm giá cấp hoá đơn (Invoices.Discount) phải trừ riêng, không có trong LineTotal.
-- Ngày không bán sẽ không có dòng → điền 0 ở server trước khi trả về cho biểu đồ.
-- Tổng hợp bằng SQL như trên, KHÔNG kéo hết hoá đơn về rồi cộng trong JS (giữ trong giới hạn CPU của Workers).
```

---

## 11. Lộ trình triển khai

> Ước lượng cho người làm **ngoài giờ, khoảng 8–10 giờ/tuần**. Không phải tự quản trị server, và deploy lên web ngay từ tuần đầu, nên không cần dành riêng 1 tuần cho việc "đưa lên web".

### Giai đoạn 0: Chuẩn bị (1 tuần)

- [ ] Cài Node.js LTS, pnpm, Git, VS Code (extension Vue – Official).
- [ ] PostgreSQL ở máy: **máy nhà** cài Docker Desktop. **Máy công ty** (không có quyền admin) dùng `embedded-postgres`, không cần cài gì thêm ([BE/trien-khai.md §1](BE/trien-khai.md#1-chạy-ở-máy-dev)).
- [ ] Tạo tài khoản **Cloudflare, Supabase (region Singapore), GitHub**, **bật 2FA cả 3**.
- [x] `pnpm create nuxt`, cài Nuxt UI, Tailwind, Zod, `nuxt-security`, preset Cloudflare. Tạo `shared/core/money.ts` kèm test.
- [ ] Repo private. `.gitignore` bỏ `.env*`, `*.dump`, `backups/`, `.pgdata*/`, `.wrangler/`, `node_modules/`.
- [ ] **Deploy trang "Hello" lên Workers ngay tuần này**, bật Cloudflare Access. Deploy sớm thì lỗi hạ tầng lộ ra sớm.
- [ ] GitHub Actions: lint + typecheck + test mỗi lần push. Deploy khi merge vào `main`.
- [ ] **Thu thập dữ liệu thật:** danh sách sản phẩm, giá bán, quy cách thùng/lốc, mã vạch. Nếu đang dùng KiotViet: xuất Excel danh sách hàng hoá.
- [ ] Chốt các quyết định ở mục 14.

### Giai đoạn 1: MVP bán được hàng (5 tuần)

| Tuần | Việc | Xong khi |
|---|---|---|
| 1 | Đăng nhập qua Supabase Auth (cookie HttpOnly) + `user_profiles` + middleware phân quyền. Tắt Data API, tạo role `taphoa_app`, bật RLS (8.2). Bảng `settings`, `audit_logs`, `document_sequences` | Người bán gọi thẳng API quản trị thì nhận **403**. Gọi REST của Supabase bằng anon key thì **không đọc được bảng nào** |
| 2 | Danh mục, sản phẩm, đơn vị quy đổi, `price_history`, nhập danh sách từ Excel | Có đủ danh sách hàng thật trong hệ thống |
| 3 | Phiếu nhập + giá vốn bình quân + `stock_movements` + **unit test BR07** | Nhập 2 thùng thì tồn +48 lon, giá vốn đúng |
| 4 | Màn hình bán hàng + `SaleService` (BR02, BR08, BR10) + huỷ hoá đơn + **unit & integration test** | Bán 1 đơn dưới 10 giây. Bấm thanh toán 2 lần chỉ ra 1 hoá đơn |
| 5 | Báo cáo cuối ngày. PWA. **Job sao lưu + diễn tập khôi phục lần đầu.** E2E Playwright. Giám sát uptime | Cài được app lên điện thoại, mở qua 4G được. Email ngoài danh sách bị chặn. Khôi phục bản sao lưu thành công |

**→ Chạy thử song song 1–2 tuần:** vẫn ghi sổ hoặc dùng phần mềm cũ, cuối ngày đối chiếu doanh thu và tồn kho vài món chính. Khớp thì mới chuyển hẳn.

### Giai đoạn 2: Quản lý tiền & kho (3–4 tuần)

- [ ] Sổ quỹ + chốt két đếm mù.
- [ ] Khách quen + ghi nợ / thu nợ + hạn mức.
- [ ] Kiểm kho + xuất huỷ.
- [ ] Dashboard 5 khối.
- [ ] Trang xem nhật ký.
- [ ] MFA bắt buộc cho tài khoản Chủ (kiểm tra `aal2`). Cảnh báo Telegram khi đăng nhập sai nhiều lần.

### Giai đoạn 3: Tuỳ chọn (làm khi cần)

- [ ] Chế độ sự kiện + bảng `events` + báo cáo theo sự kiện.
- [ ] VietQR có sẵn số tiền.
- [ ] Quét mã vạch bằng camera điện thoại.
- [ ] Chế độ offline (IndexedDB + hàng đợi đồng bộ, 4.4).
- [ ] In hoá đơn bằng máy in nhiệt.

---

## 12. Kiểm thử

### 12.1 Unit test bắt buộc (Vitest, cho `shared/core`)

| Nhóm | Ca kiểm thử |
|---|---|
| Module tiền | `vnd(1.5)` ném lỗi. Vượt `MAX_SAFE_INTEGER` ném lỗi. `times(giá, 2.5)` ném lỗi. `divRound` làm tròn đúng |
| Tính tiền | Tổng dòng, giảm giá dòng, giảm giá hoá đơn, tiền thối, thanh toán kết hợp (tiền mặt + CK + nợ = tổng) |
| Giá bán | Client gửi giá sai thì server vẫn dùng giá trong DB |
| Quy đổi | Bán 1 thùng (24) thì trừ 24 lon. Giá thùng khác 24 × giá lon |
| Giá vốn BQ | Nhập lần đầu. Nhập lần 2 giá khác. Tồn âm rồi nhập. Làm tròn |
| Lãi gộp | Có giảm giá hoá đơn. Hoá đơn huỷ không được tính |
| Huỷ HĐ | Hoàn kho đúng. Sổ quỹ có bút toán âm. Không huỷ 2 lần được |
| Chống trùng | Cùng `RequestId` gửi 2 lần chỉ ra 1 hoá đơn |
| Ngày kinh doanh | Hoá đơn lúc 23:59 và 00:01 giờ VN rơi vào 2 ngày khác nhau |
| Chốt két | Công thức tiền phải có, đủ các loại giao dịch |
| Zod | Tiền âm, tiền số lẻ, số lượng 0, trường lạ đều bị từ chối |

### 12.2 Test tích hợp (Vitest + Testcontainers, PostgreSQL thật, chạy đủ migration)

- [ ] 2 request bán cùng một món chạy song song: tồn cuối = tồn đầu − tổng đã bán, mã hoá đơn không trùng.
- [ ] Role `taphoa_app` chạy `delete from invoices` hoặc `update audit_logs` thì **bị từ chối**.
- [ ] Role `anon` / `authenticated` đọc bất kỳ bảng nào thì **bị từ chối**.
- [ ] Người bán gọi API huỷ đơn / sửa giá thì nhận **403**. Chưa đăng nhập thì nhận **401**. Chủ chưa qua MFA gọi route của Chủ thì nhận **403**.
- [ ] Request ghi dữ liệu có `Origin` lạ thì bị từ chối.
- [ ] Bigint từ DB đọc ra đúng kiểu `number`, không phải chuỗi.

### 12.3 Frontend & E2E

- [ ] Vitest: store giỏ hàng (thêm/bớt, đổi lon ↔ thùng, tính tiền thối để hiển thị).
- [ ] Playwright: đăng nhập → bán 1 đơn → đơn xuất hiện trong báo cáo cuối ngày.
- [ ] Playwright: tài khoản người bán không thấy menu quản trị, gõ thẳng URL quản trị cũng bị chặn.

### 12.4 Kiểm tra bảo mật sau khi đã lên web

- [ ] Mở trình duyệt ẩn danh bằng email ngoài danh sách thì bị Cloudflare Access chặn.
- [ ] Địa chỉ `*.workers.dev` đã tắt, không vào được app khi đi vòng qua Access.
- [ ] Gọi `https://<project>.supabase.co/rest/v1/invoices` bằng anon key thì **không có dữ liệu**.
- [ ] Không tìm thấy token, mật khẩu hay khoá Supabase nào trong file JS đã build (tìm chuỗi `eyJ`, `service_role`).
- [ ] Chạy **OWASP ZAP baseline scan**, xử lý hết cảnh báo mức Medium trở lên. Kiểm tra header bảo mật.

### 12.5 Kiểm thử thực tế

- [ ] Giả lập ngày sự kiện: 2 người bấm liên tục 100 đơn trong 15 phút. Tồn kho và tổng tiền khớp, không có lỗi vượt CPU trong log Workers.
- [ ] Tắt Wi-Fi giữa lúc thanh toán (chuyển sang 4G): không mất hoá đơn, không tạo trùng.
- [ ] Diễn tập khôi phục sang một project Supabase mới, đo thời gian (mục tiêu < 2 giờ).

---

## 13. Rủi ro & cách xử lý

| Rủi ro | Khả năng | Ảnh hưởng | Xử lý |
|---|---|---|---|
| Làm ngoài giờ nên dễ bỏ dở | Cao | Cao | Giữ MVP nhỏ. Deploy từ tuần đầu, mỗi tuần có một thứ dùng được |
| Quên nhập phiếu nhập hàng, tồn kho sai | Cao | Trung bình | BR09 cho phép tồn âm. Kiểm kho các món chính 2 tuần/lần |
| Sai số tiền do kiểu `number` của JavaScript | Trung bình | Cao | Module `money.ts` + kiểu `Vnd` + Zod `.int()` + CHECK trong DB + test (3.4) |
| Chạm giới hạn 10 ms CPU của Workers | Trung bình | Trung bình | SPA, tổng hợp bằng SQL, Auth ở Supabase. Nếu vẫn chạm: Workers Paid 5 USD/tháng |
| Supabase tạm dừng DB / gói Free thay đổi | Thấp | Cao | Job sao lưu hằng đêm giữ DB hoạt động. Có bản sao lưu + migration nên chuyển sang PostgreSQL khác trong vài giờ |
| Tài khoản Cloudflare / Supabase / GitHub bị chiếm | Thấp | Rất cao | 2FA cả 4 tài khoản, mã khôi phục cất riêng |
| Thư viện npm độc hại | Thấp | Cao | pnpm `minimumReleaseAge`, lockfile, ít phụ thuộc, audit trong CI |
| Mất Internet ở tiệm | Trung bình | Trung bình | 4G trên điện thoại. Chế độ offline ở giai đoạn 3 |
| Quên khoá giải mã bản sao lưu | Trung bình | Rất cao | In giấy cất két + trình quản lý mật khẩu |
| Ngày sự kiện bán chậm hơn ghi sổ tay | Trung bình | Trung bình | Chế độ sự kiện, nút tiền nhanh, diễn tập trước |
| Phát sinh nhu cầu mới, làm mãi không xong | Trung bình | Trung bình | Ghi vào danh sách "để sau". Chỉ làm sau khi MVP chạy ổn 1 tháng |

---

## 14. Việc cần quyết định trước khi code

| # | Câu hỏi | Đề xuất mặc định |
|---|---|---|
| 1 | Stack | ✅ **Đã chốt:** TypeScript, Nuxt 4 + Supabase + Cloudflare Workers (mục 3–4) |
| 2 | Dùng tên miền riêng hay địa chỉ `*.workers.dev`? | Tên miền riêng (~300k/năm), để gắn Cloudflare Access chắc chắn và tắt được `workers.dev` |
| 3 | Có người bán phụ không? Người đó được làm những gì? | Có tài khoản riêng, quyền như bảng 5.1 |
| 4 | Có cho ghi nợ không? Hạn mức bao nhiêu? | Có, hạn mức theo từng khách |
| 5 | Cho phép tồn kho âm? | Có, kèm cảnh báo |
| 6 | Bao nhiêu sản phẩm? Có mã vạch không? | Ghi lại khi thu thập dữ liệu ở giai đoạn 0 |
| 7 | Có bán theo thùng với giá riêng không? | Có, qua `ProductUnits.SalePrice` |
| 8 | Có tiền cọc vỏ chai / két bia không? | Nếu có: thêm 1 sản phẩm "Cọc vỏ", không cần bảng riêng |
| 9 | Có đang dùng KiotViet / sổ sách để chuyển dữ liệu sang không? | Chuyển danh sách hàng + tồn đầu kỳ, **không** chuyển lịch sử hoá đơn cũ |
