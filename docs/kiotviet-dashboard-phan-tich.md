# Phân tích cấu trúc KiotViet — Trang Quản lý & Dashboard "Tổng quan"

> Nguồn: quan sát trực tiếp trang `/man/#/DashBoard/` (giao diện, DOM, các request mạng khi tải trang) ngày 29/11/2026.
> Các mục ghi **(suy đoán)** là kết luận rút ra từ dấu hiệu bên ngoài, không phải tài liệu chính thức của KiotViet.
> ID cửa hàng / chi nhánh trong URL được thay bằng `{retailerId}`, `{branchId}`.

---

## Mục lục

1. [Tổng quan hệ thống](#1-tổng-quan-hệ-thống)
2. [Bố cục trang Dashboard](#2-bố-cục-trang-dashboard)
3. [Chi tiết từng thành phần (widget)](#3-chi-tiết-từng-thành-phần-widget)
4. [Cây module / menu & route](#4-cây-module--menu--route)
5. [Kiến trúc Frontend](#5-kiến-trúc-frontend)
6. [Kiến trúc Backend — các service & API](#6-kiến-trúc-backend--các-service--api)
7. [Luồng dữ liệu khi tải Dashboard](#7-luồng-dữ-liệu-khi-tải-dashboard)
8. [Bài học kiến trúc rút ra](#8-bài-học-kiến-trúc-rút-ra)
9. [Đề xuất dựng lại bằng ASP.NET Core + SQL Server](#9-đề-xuất-dựng-lại-bằng-aspnet-core--sql-server)
10. [Checklist review / test / bảo mật](#10-checklist-review--test--bảo-mật)

---

## 1. Tổng quan hệ thống

KiotViet tách thành **nhiều ứng dụng web độc lập** theo vai trò người dùng:

| App | URL | Vai trò |
|---|---|---|
| **Quản lý (Back office)** | `{shop}.kiotviet.vn/man/` | Chủ cửa hàng / kế toán: hàng hóa, nhập hàng, báo cáo, nhân viên, sổ quỹ… |
| **Bán hàng (POS)** | `{shop}.kiotviet.vn/sale/` | Thu ngân bán tại quầy (nút "Bán hàng" trên menu) |
| Các app phụ | `payment.kiotviet.vn`, `shipping.kiotapi.com`, … | Thanh toán QR, giao hàng, vay vốn, bán online… nhúng vào trang quản lý |

**Multi-tenant theo subdomain:** mỗi cửa hàng có một subdomain riêng (`taphoa...kiotviet.vn`). Backend phân biệt dữ liệu theo `retailerId` (cửa hàng) và `branchId` (chi nhánh — dropdown "Chi nhánh trung tâm").

---

## 2. Bố cục trang Dashboard

```
┌──────────────────────────────────────────────────────────────────────────┐
│ <header.kv-header>                                                        │
│  Logo | Hỗ trợ ▾ | Góp ý | Thiết lập ⚙ | Tài khoản ▾                     │
├──────────────────────────────────────────────────────────────────────────┤
│ MENU CHÍNH (mega-menu, hover mở submenu)                                 │
│  Tổng quan | Hàng hóa | Mua hàng | Đơn hàng | Khách hàng | Nhân viên |   │
│  Sổ quỹ | Báo cáo | Bán online | Thuế & Kế toán        [ Bán hàng ▶ ]   │
├───────────────────────────────────────────────┬──────────────────────────┤
│ <section.main_wrapper>  (ng-view)             │ SIDEBAR PHẢI             │
│                                               │                          │
│ (A) Kết quả bán hàng hôm nay — 4 thẻ KPI      │ (E1) Thanh toán (QR)     │
│                                               │ (E2) Vay vốn             │
│ (B) Biểu đồ Doanh thu thuần (cột dọc)         │ (E3) Cảnh báo đăng nhập  │
│     Tab: Theo ngày | Theo giờ | Theo thứ      │      khác thường         │
│     Lọc: Hôm nay…Tháng trước                  ├──────────────────────────┤
│                                               │ (F) Hoạt động gần đây    │
├───────────────────────┬───────────────────────┤     (timeline, cuộn)     │
│ (C) Top 10 hàng       │ (D) Top 10 khách      │                          │
│     bán chạy          │     mua nhiều nhất    │                          │
│     (cột ngang)       │     (cột ngang)       │                          │
└───────────────────────┴───────────────────────┴──────────────────────────┘
  Các thành phần nổi (ẩn/hiện): popup import/export, popup vận đơn hàng loạt,
  banner/popup marketing, widget chat hỗ trợ, nút hotline góc phải dưới.
```

**Nguyên tắc sắp xếp thông tin:** từ trên xuống dưới = *tổng quát → xu hướng → chi tiết*.
Cột trái là **phân tích**, cột phải là **hành động & cảnh báo**.

---

## 3. Chi tiết từng thành phần (widget)

### (A) Kết quả bán hàng hôm nay

| Thẻ | Hiển thị | Ghi chú |
|---|---|---|
| Doanh thu | Tổng tiền + số hóa đơn ("1 hóa đơn") | Tính trên hóa đơn hôm nay |
| Trả hàng | Tổng tiền trả hàng | |
| Doanh thu thuần — so với hôm qua | % tăng/giảm, mũi tên lên/xuống | Doanh thu thuần = Doanh thu − Trả hàng (− giảm giá, tùy định nghĩa) |
| Doanh thu thuần — so với cùng kỳ tháng trước | % tăng/giảm | |

- **API:** `GET /api/invoices/dashboard` (+ `/api/returns` cho phần trả hàng).
- **Lọc theo:** chi nhánh đang chọn.

### (B) Biểu đồ Doanh thu thuần

- Tiêu đề kèm **tổng doanh thu thuần của kỳ** đang xem.
- **3 tab nhóm dữ liệu:**
  - *Theo ngày* — trục X là ngày 01…31
  - *Theo giờ* — trục X là 0h…23h (biết giờ cao điểm)
  - *Theo thứ* — trục X là Thứ 2…CN
- **Dropdown thời gian:** Hôm nay / Hôm qua / 7 ngày qua / Tháng này / Tháng trước.
- **Render:** SVG (trang không có `<canvas>`, không có Chart.js/Highcharts/ECharts) → nhiều khả năng là **Kendo Chart** **(suy đoán)**.
- **API:** `GET /reportapi/charts/sale/` — nằm trong nhánh `reportapi` riêng, tách khỏi `api` nghiệp vụ.

### (C) Top 10 hàng bán chạy

- Biểu đồ cột ngang, nhãn = tên hàng hóa, giá trị = doanh thu (vd. "25.3 tr").
- **2 dropdown:** tiêu chí (*Theo doanh thu thuần* / *Theo số lượng*) và thời gian.
- **API:** `GET /reportapi/charts/product/`

### (D) Top 10 khách mua nhiều nhất

- Biểu đồ cột ngang, nhãn = tên khách hàng.
- **Dropdown:** thời gian.
- **API:** `GET /reportapi/charts/customer`

### (E) Sidebar tiện ích & cảnh báo

| Thành phần | API | Nguồn |
|---|---|---|
| Thanh toán QR | `/api/qr-payment/transaction-list-dashboard`, `payment.kiotviet.vn/public-api/v1/...` | Service thanh toán riêng |
| Vay vốn | `kms-cdn.kiotviet.vn/finance/...` (micro-frontend nhúng) | Module tài chính riêng |
| Cảnh báo đăng nhập khác thường | `/api/userdevice/getListUnusualDevice` | Bảo mật tài khoản |

### (F) Hoạt động gần đây (Activity feed)

- Mỗi dòng: **[Nhân viên] vừa [hành động] với giá trị [số tiền] — [thời gian tương đối]**.
- Hành động là link mở chứng từ: `#/Invoices?Code=HD000046`, `#/PurchaseOrder?Code=PN000046`.
- Quy ước mã chứng từ: `HD` = hóa đơn bán, `PN` = phiếu nhập, đánh số tăng dần 6 chữ số.
- **API:** `GET /api/activities`

### Các thông báo ngầm khác (gọi khi tải trang)

| Mục đích | API |
|---|---|
| Hàng sắp hết hạn | `/api/products/numberofoutdatedproduct` |
| Khách có sinh nhật | `/api/customers/birthday` |
| Hóa đơn điện tử lỗi | `/api/e-invoice/failedInvoices` |
| Chứng thư số sắp hết hạn | `portal-kma.kiotapi.com/v1/digitalCertificates/expiring` |
| Tồn kho bán online sắp hết | `omni.kiotapi.com/channel/v2/getQuantityEstimateExpired` |

---

## 4. Cây module / menu & route

Route dùng **hash routing** (`#/...`) của SPA.

```
Tổng quan ............................ #/DashBoard/
Hàng hóa
 ├─ Danh sách hàng hóa ............... #/Products/
 ├─ Thiết lập giá .................... #/PriceBook/
 ├─ Kiểm kho ......................... #/StockTakes/
 ├─ Xuất dùng nội bộ ................. #/InternalUse/
 └─ Xuất hủy ......................... #/DamageItems/
Mua hàng
 ├─ Nhà cung cấp ..................... #/Suppliers/
 ├─ Hóa đơn đầu vào (Mới) ............ #/PurchaseEInvoice/
 ├─ Nhập hàng ........................ #/PurchaseOrder/
 ├─ Trả hàng nhập .................... #/PurchaseReturns/
 └─ Mua dịch vụ (Mới) ................ #/ServicePurchase/
Đơn hàng
 ├─ Đặt hàng ......................... #/Orders/
 ├─ Hóa đơn .......................... #/Invoices/
 ├─ Trả hàng ......................... #/Returns/
 ├─ Vận đơn .......................... #/KShipManagement?p=orders-report
 ├─ Quản lý giao hàng ................ #/KShipManagement?p=transactions-new
 └─ Đối tác giao hàng ................ #/PartnerDelivery/
Khách hàng
 ├─ Khách hàng ....................... #/Customers/
 ├─ Nhóm khách hàng (Mới) ............ #/CustomerGroups/
 ├─ Gửi tin chăm sóc khách hàng ...... #/LoyaltyMessage/
 └─ Cửa hàng online trên Zalo (Mới) .. #/LoyaltyOnboarding/
Nhân viên
 ├─ Danh sách nhân viên .............. #/Employee/
 ├─ Lịch làm việc .................... #/TimeSheet/update/
 ├─ Bảng chấm công ................... #/TimeSheet/
 ├─ Bảng lương ....................... #/Paysheet/
 ├─ Bảng hoa hồng .................... #/Commission/
 └─ Thiết lập nhân viên .............. #/EmployerSetting/
Sổ quỹ ............................... #/CashFlow/
Báo cáo
 ├─ Phân tích
 │   ├─ Kinh doanh ................... #/Chart/sale-analysis/
 │   ├─ Hàng hóa ..................... #/Chart/product-analysis/
 │   ├─ Khách hàng ................... #/Chart/customer-analysis/
 │   └─ Hiệu quả ..................... #/Chart/finance-analysis/
 └─ Báo cáo
     ├─ Cuối ngày .................... #/EndOfDayReport/
     ├─ Bán hàng ..................... #/SaleReport/
     ├─ Đặt hàng ..................... #/OrderReport/
     ├─ Hàng hóa ..................... #/ProductReport/
     ├─ Khách hàng ................... #/CustomerReport/
     ├─ Nhà cung cấp ................. #/SupplierReport/
     ├─ Nhân viên .................... #/UserReport/
     ├─ Kênh bán hàng ................ #/SaleChannelReport/
     └─ Tài chính .................... #/FinancialReport/
Bán online
 ├─ (Kênh bán online) ................ #/KiotvietOnline/
 └─ Website bán hàng ................. #/KiotvietWeb
Thuế & Kế toán (Mới)
 └─ Hóa đơn điện tử, …
[Bán hàng] ........................... /sale/   (app POS riêng)
```

**Nhận xét:**

- Quy ước đặt route: **danh từ số nhiều, PascalCase** (`Products`, `Invoices`, `Suppliers`) → map 1-1 với *resource* REST phía backend.
- Báo cáo chia 2 loại: **Phân tích** (`#/Chart/...` — biểu đồ, xu hướng) và **Báo cáo** (`#/...Report/` — bảng số liệu, in/xuất file).
- Chứng từ chi tiết mở bằng query string: `#/Invoices?Code=HD000046`.

---

## 5. Kiến trúc Frontend

### 5.1 Công nghệ

| Lớp | Công nghệ | Dấu hiệu |
|---|---|---|
| Framework chính | **AngularJS 1.x** | `window.angular`, class `ng-scope`, `ng-isolate-scope`, vùng `ng-view` |
| UI components | **Kendo UI** (jQuery) | `window.kendo`, `TS-KENDO-CONTAINER`, `.k-widget .k-window`, `.k-dropdown` |
| DOM utility | jQuery | `window.jQuery` |
| Micro-frontend | Bundle webpack (`chunk-vendors.js`, `k_fin_onboarding.js`, `k_pay_*.js`) | Load từ `kms-cdn.kiotviet.vn/finance/1.0.24/...` — module Tài chính/Thanh toán phát triển & version riêng **(suy đoán: Vue)** |
| i18n | File JSON theo ngôn ngữ | `cdn1-retail-kv-man-app-v3.kiotviet.vn/0.0.125/i18n/vi-VN.json` |
| Editor | CKEditor | `ckeditor.js` (soạn tin chăm sóc khách hàng, mô tả hàng…) |
| Hướng dẫn | intro.js | Tour onboarding |
| Feature flag | API riêng | `online-api.kiotapi.com/api/v1/feature-toggles`, `fbc.kiotapi.com/features` |
| Khác | Zopim chat, Facebook SDK, Google Remarketing, analytics nội bộ | |

### 5.2 Cấu trúc DOM / component

```
<body>
 ├─ #LoadingPanel                     ← spinner toàn trang
 ├─ .kv-main
 │   ├─ <kv-expire-message>           ← cảnh báo hết hạn gói dịch vụ
 │   ├─ <kv-cleardata-menu-popup>     ← popup xóa dữ liệu mẫu
 │   └─ .kv-main-container
 │       ├─ <kv-confirm-info-location-branch>
 │       ├─ <header.kv-header>        ← header + mega-menu
 │       └─ <section.main_wrapper ng-view>   ← NỘI DUNG THEO ROUTE
 ├─ <kv-import-export-board>          ← tiến trình import/xuất file nền
 ├─ <kv-delivery-multi-order-board>   ← tiến trình tạo vận đơn hàng loạt
 ├─ <kv-ktarget>                      ← popup/banner marketing
 ├─ <kv-zalo-reauthorize>             ← kết nối lại Zalo OA
 ├─ <script type="text/ng-template" id="kv-menu-subitems.html"> …  ← template inline
 ├─ <ts-kendo-container>, <ts-init-page>
 └─ .k-widget.k-window                ← các dialog Kendo
```

**Quy ước:** mọi custom directive dùng **prefix `kv-`** (KiotViet). Đây là cách AngularJS tạo "component" tái sử dụng — tương đương *Partial View / View Component* trong ASP.NET MVC hoặc *component* trong Blazor.

### 5.3 Mô hình hoạt động SPA

1. Trình duyệt tải **1 trang HTML** `/man/` + toàn bộ JS.
2. Đổi menu → chỉ đổi phần sau dấu `#` → router AngularJS thay nội dung `ng-view`, **không reload trang**.
3. Mỗi màn hình gọi API (JSON) để lấy dữ liệu và render ở client.
4. Các "board" nền (import/export, vận đơn) nằm ngoài `ng-view` → **chạy tiếp khi chuyển trang**.

---

## 6. Kiến trúc Backend — các service & API

Nhìn vào domain các request, backend được chia thành **nhiều service theo nghiệp vụ** (hướng microservices):

| Service (host) | Nhóm nghiệp vụ | Ví dụ endpoint |
|---|---|---|
| `api-man1.kiotviet.vn/api/` | **Core bán lẻ** — hóa đơn, hàng, khách, user, cửa hàng | `/invoices/dashboard`, `/returns`, `/activities`, `/products/numberofoutdatedproduct`, `/customers/birthday`, `/users`, `/retailers/current`, `/retailers/retailsession`, `/account/checklogin`, `/setting/pos/meta`, `/languages`, `/getcurrenttimeserver` |
| `api-man1.kiotviet.vn/reportapi/` | **Báo cáo / biểu đồ** (tách khỏi API nghiệp vụ) | `/charts/sale/`, `/charts/product/`, `/charts/customer` |
| `api-timesheet-booking.kiotviet.vn` | **Nhân sự** — chấm công, lịch làm | `/employees/get-user-ids`, `/settings/{retailerId}`, `/settings/on-boarding` |
| `payment.kiotviet.vn` | **Thanh toán** (QR, ví…) | `/public-api/v1/merchants/onboarding/check` |
| `shipping.kiotapi.com` | **Giao hàng** | `/api/v3/current-session`, `/api/v3/config-onboarding` |
| `omni.kiotapi.com` | **Bán đa kênh** (sàn TMĐT) | `/channel/v2/getQuantityEstimateExpired` |
| `portal-kma.kiotapi.com` | **Cổng merchant** — thông báo, chứng thư số | `/v1/users/me`, `/v1/notices`, `/v1/digitalCertificates/expiring` |
| `api-ktarget.kiotapi.com` | **Marketing nội bộ** — banner, popup, inbox | `/api/v1/banner`, `/api/v1/popup`, `/api/v2/inbox/total-unread` |
| `fbc.kiotapi.com` | Tích hợp Facebook / webhook | `/webhook_management/list`, `/features` |
| `online-api.kiotapi.com` | Bán online / feature toggle | `/api/v1/feature-toggles` |
| `kv-analytics`, `instrument2.kiotapi.com` | Tracking / giám sát hiệu năng | |

**Nhận xét:**

- **Số `man1` trong host** → nhiều khả năng các cửa hàng được phân vào nhiều cụm máy chủ/DB (sharding: `man1`, `man2`…) **(suy đoán)**.
- **`reportapi` tách riêng `api`** → truy vấn báo cáo nặng không ảnh hưởng API bán hàng; có thể đọc từ DB replica **(suy đoán)**.
- Đặt tên endpoint **chưa đồng nhất** (`getListUnusualDevice`, `numberofoutdatedproduct` kiểu RPC xen với `/invoices`, `/returns` kiểu REST) — dấu vết hệ thống phát triển lâu năm, nhiều team.

---

## 7. Luồng dữ liệu khi tải Dashboard

```
Người dùng mở /man/#/DashBoard/
        │
        ▼
[1] Khởi tạo phiên
    /account/checklogin → /retailers/retailsession → /retailers/current
    /users/me, /languages, i18n vi-VN.json, feature-toggles
        │
        ▼
[2] Router render DashboardController vào ng-view
        │
        ├──► (A) /api/invoices/dashboard + /api/returns        ┐
        ├──► (B) /reportapi/charts/sale/                       │ gọi SONG SONG,
        ├──► (C) /reportapi/charts/product/                    │ widget nào có data
        ├──► (D) /reportapi/charts/customer                    │ thì render trước
        ├──► (F) /api/activities                               │
        └──► (E) qr-payment, userdevice, payment, shipping…    ┘
        │
        ▼
[3] Gọi nền các cảnh báo: hàng hết hạn, sinh nhật khách, HĐĐT lỗi,
    chứng thư số, banner/popup marketing
        │
        ▼
[4] Người dùng đổi dropdown (thời gian / tiêu chí / tab)
    → CHỈ gọi lại API của widget đó, không tải lại cả trang
```

---

## 8. Bài học kiến trúc rút ra

| # | Bài học | Áp dụng cho dự án của bạn |
|---|---|---|
| 1 | **Mỗi widget = 1 API riêng** | Widget chậm không chặn widget khác; cache được từng phần |
| 2 | **Tách API báo cáo khỏi API nghiệp vụ** | Ở quy mô nhỏ: tách Controller/Service; lớn hơn: đọc từ DB replica hoặc bảng tổng hợp |
| 3 | **Tham số hóa báo cáo** (`groupBy`, `range`, `metric`, `branchId`) | 1 endpoint phục vụ nhiều tab/dropdown thay vì viết N endpoint |
| 4 | **Activity log** chung cho mọi chứng từ | Bảng `Activities` ghi ai — làm gì — chứng từ nào — giá trị — lúc nào |
| 5 | **Mã chứng từ có tiền tố** (`HD`, `PN`) | Dễ đọc, dễ tra; sinh bằng sequence theo cửa hàng |
| 6 | **Tác vụ nặng chạy nền** (import, vận đơn hàng loạt) | Background job + hiển thị tiến trình, không bắt người dùng chờ |
| 7 | **Feature toggle** | Bật/tắt tính năng "Mới" theo cửa hàng mà không cần deploy |
| 8 | **Multi-tenant** (`retailerId`, `branchId`) | Mọi query phải lọc theo tenant — lỗi ở đây = lộ dữ liệu cửa hàng khác |

---

## 9. Đề xuất dựng lại bằng ASP.NET Core + SQL Server

> Mục tiêu: bản luyện tập thu nhỏ (1 cửa hàng, nhiều chi nhánh) để hiểu cách dashboard hoạt động, **không** sao chép giao diện/thương hiệu KiotViet.

### 9.1 Lựa chọn kiến trúc

| Phương án | Ưu | Nhược | Phù hợp |
|---|---|---|---|
| **ASP.NET Core MVC (Razor) + gọi API bằng JS** | Quen mô hình MVC, dễ debug | Trộn render server & client | ✅ Khởi đầu — gần với kinh nghiệm PHP/Laravel |
| ASP.NET Core Web API + SPA (Vue/React) | Giống KiotViet nhất | Phải học thêm framework frontend | Giai đoạn sau |
| Blazor | Toàn bộ bằng C# | Ít tài liệu tiếng Việt hơn, khác hẳn thị trường JS | Tùy chọn |

**Đề xuất:** MVC cho khung trang + **Web API JSON cho từng widget** (fetch bằng JS, vẽ biểu đồ bằng Chart.js). Vừa luyện C#, vừa giữ đúng tư duy "mỗi widget một API".

### 9.2 Cấu trúc solution

```
MiniPos.sln
├─ MiniPos.Web/                     ← ASP.NET Core (MVC + API)
│   ├─ Controllers/
│   │   ├─ DashboardController.cs        (trả View khung trang)
│   │   └─ Api/
│   │       ├─ DashboardApiController.cs (KPI hôm nay)
│   │       ├─ ReportsApiController.cs   (biểu đồ, top 10)
│   │       └─ ActivitiesApiController.cs
│   ├─ Views/Dashboard/Index.cshtml
│   └─ wwwroot/js/dashboard/
│       ├─ kpi-widget.js
│       ├─ revenue-chart.js
│       ├─ top-products.js
│       ├─ top-customers.js
│       └─ activity-feed.js
├─ MiniPos.Application/             ← Service + DTO (logic nghiệp vụ)
│   ├─ Dashboard/DashboardService.cs
│   ├─ Reports/ReportService.cs
│   └─ Dtos/  (TodaySummaryDto, ChartPointDto, TopItemDto, ActivityDto)
├─ MiniPos.Infrastructure/          ← EF Core / Dapper, truy cập SQL Server
│   └─ Data/AppDbContext.cs
└─ MiniPos.Tests/                   ← xUnit
```

**Lý do chia 3 tầng:** Controller chỉ nhận request/trả response; Service giữ logic (tính doanh thu thuần, % so sánh); Infrastructure lo truy vấn. Khi đổi cách lưu trữ (EF → Dapper, thêm cache) không phải sửa Controller.

### 9.3 API đề xuất

| Widget | Endpoint | Tham số |
|---|---|---|
| (A) KPI | `GET /api/dashboard/today-summary` | `branchId` |
| (B) Doanh thu | `GET /api/reports/revenue` | `branchId`, `range` (today/yesterday/last7days/thisMonth/lastMonth), `groupBy` (day/hour/weekday) |
| (C) Top hàng | `GET /api/reports/top-products` | `branchId`, `range`, `metric` (netRevenue/quantity), `take=10` |
| (D) Top khách | `GET /api/reports/top-customers` | `branchId`, `range`, `take=10` |
| (F) Hoạt động | `GET /api/activities` | `branchId`, `page`, `pageSize` |

Ví dụ response (B):

```json
{
  "total": 130483000,
  "groupBy": "day",
  "points": [
    { "label": "01", "value": 4600000 },
    { "label": "02", "value": 2700000 }
  ]
}
```

### 9.4 Bảng dữ liệu tối thiểu

```
Branches(Id, Name)
Users(Id, FullName, Role)
Customers(Id, Code, Name, Phone)
Products(Id, Code, Name, Price)
Invoices(Id, Code 'HD000001', BranchId, CustomerId NULL, UserId,
         CreatedAt, Total, Discount, Status)
InvoiceDetails(Id, InvoiceId, ProductId, Quantity, Price, Discount)
Returns(Id, Code 'TH000001', InvoiceId, BranchId, CreatedAt, Total)
Activities(Id, BranchId, UserId, Action, RefType, RefCode, Amount, CreatedAt)

INDEX IX_Invoices_Branch_Created ON Invoices(BranchId, CreatedAt) INCLUDE (Total, Discount, Status)
INDEX IX_Activities_Branch_Created ON Activities(BranchId, CreatedAt DESC)
```

### 9.5 Ví dụ SQL — doanh thu thuần theo ngày trong tháng

```sql
DECLARE @BranchId INT = 1,
        @From DATETIME2 = '2026-11-01',
        @To   DATETIME2 = '2026-12-01';   -- nửa mở [From, To) để không sót giây cuối ngày

WITH Sales AS (
    SELECT CAST(CreatedAt AS DATE) AS D, SUM(Total - Discount) AS Amount
    FROM Invoices
    WHERE BranchId = @BranchId
      AND Status = 1                       -- chỉ hóa đơn hoàn thành
      AND CreatedAt >= @From AND CreatedAt < @To
    GROUP BY CAST(CreatedAt AS DATE)
),
Ret AS (
    SELECT CAST(CreatedAt AS DATE) AS D, SUM(Total) AS Amount
    FROM Returns
    WHERE BranchId = @BranchId
      AND CreatedAt >= @From AND CreatedAt < @To
    GROUP BY CAST(CreatedAt AS DATE)
)
SELECT COALESCE(s.D, r.D)                         AS [Date],
       ISNULL(s.Amount, 0) - ISNULL(r.Amount, 0)  AS NetRevenue
FROM Sales s
FULL OUTER JOIN Ret r ON r.D = s.D
ORDER BY [Date];
```

Giải thích nhanh:
- `CreatedAt >= @From AND CreatedAt < @To` — **không** bọc `CreatedAt` trong hàm ở `WHERE` để SQL Server dùng được index.
- Tách 2 CTE rồi `FULL OUTER JOIN` — tránh nhân đôi số liệu khi JOIN trực tiếp hóa đơn với trả hàng.
- Ngày không có giao dịch sẽ không có dòng → phía C# hoặc JS cần **điền 0** cho đủ trục X.

### 9.6 Thứ tự làm (gợi ý)

1. Tạo DB + seed dữ liệu mẫu (vài trăm hóa đơn rải trong 2 tháng).
2. API (A) KPI hôm nay → test bằng Swagger/Postman.
3. API (B) doanh thu theo ngày → vẽ Chart.js. Sau đó thêm `groupBy=hour|weekday`.
4. API (C), (D) Top 10.
5. Bảng `Activities` + ghi log khi tạo hóa đơn → API (F).
6. Ráp lên 1 trang Razor, mỗi widget tự fetch API của mình.

---

## 10. Checklist review / test / bảo mật

**Bảo mật**
- [ ] Mọi API kiểm tra đăng nhập (`[Authorize]`) và **user có quyền với `branchId` được gửi lên** — không tin tham số từ client.
- [ ] Dùng tham số hóa (EF Core / Dapper `@param`), **không** nối chuỗi SQL.
- [ ] Không trả dư dữ liệu nhạy cảm (SĐT khách đầy đủ) trong API top khách hàng nếu không cần.
- [ ] Giới hạn `pageSize` / `take` tối đa để tránh request kéo cả bảng.

**Đúng số liệu**
- [ ] Định nghĩa rõ "doanh thu thuần" (trừ giảm giá? trừ trả hàng theo ngày trả hay ngày bán gốc?) và viết test cho định nghĩa đó.
- [ ] Hóa đơn hủy / nháp không được tính.
- [ ] Mốc ngày theo **giờ Việt Nam (UTC+7)** — nếu lưu UTC phải quy đổi trước khi group theo ngày/giờ.
- [ ] So sánh "% so với hôm qua" khi hôm qua = 0 → tránh chia cho 0.

**Hiệu năng & mở rộng**
- [ ] Index `(BranchId, CreatedAt)` cho bảng hóa đơn, trả hàng, activity.
- [ ] Cache ngắn (vd. 1–5 phút) cho API báo cáo tháng; KPI hôm nay có thể cache ngắn hơn.
- [ ] Dữ liệu lớn → cân nhắc bảng tổng hợp theo ngày (`DailySales`) cập nhật bằng job nền.

**Test**
- [ ] Unit test cho Service: tính doanh thu thuần, % tăng giảm, điền 0 ngày trống.
- [ ] Test API với các `range` biên: đầu tháng, cuối tháng, tháng 2, năm nhuận.
- [ ] Test phân quyền: user chi nhánh A gọi `branchId` của chi nhánh B phải bị từ chối.
