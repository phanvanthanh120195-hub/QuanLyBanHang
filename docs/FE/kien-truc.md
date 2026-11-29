# Kiến trúc frontend

## 1. Bản đồ trang (route)

| Route | Trang | Quyền | Layout | GĐ |
|---|---|---|---|---|
| `/login` | Đăng nhập | Công khai | `blank` | 1 |
| `/` | Chuyển hướng: S → `/pos`, O → `/admin` | O, S | – | 1 |
| `/pos` | **Màn hình bán hàng** ([ban-hang-pos.md](ban-hang-pos.md)) | O, S | `pos` | 1 |
| `/pos/history` | Hoá đơn hôm nay **của mình** | O, S | `pos` | 1 |
| `/pos/close` | Chốt két (đếm mù) | O, S | `pos` | 2 |
| `/admin` | Tổng quan (GĐ1: báo cáo cuối ngày; GĐ2: dashboard) | O | `admin` | 1 |
| `/admin/products`, `/admin/products/new`, `/admin/products/[id]` | Hàng hoá | O | `admin` | 1 |
| `/admin/products/import` | Nhập danh sách từ Excel | O | `admin` | 1 |
| `/admin/categories` | Danh mục | O | `admin` | 1 |
| `/admin/purchases`, `/admin/purchases/new`, `/admin/purchases/[id]` | Nhập hàng | O (S nếu được phép) | `admin` | 1 |
| `/admin/suppliers` | Nhà cung cấp | O | `admin` | 1 |
| `/admin/sales`, `/admin/sales/[id]` | Hoá đơn (lọc, huỷ) | O | `admin` | 1 |
| `/admin/reports/end-of-day` | Báo cáo cuối ngày | O | `admin` | 1 |
| `/admin/users` | Người dùng | O | `admin` | 1 |
| `/admin/settings` | Cài đặt | O | `admin` | 1 |
| `/admin/customers`, `/admin/customers/[id]` | Khách & công nợ | O | `admin` | 2 |
| `/admin/cash` | Sổ quỹ | O | `admin` | 2 |
| `/admin/stock/movements`, `/admin/stocktakes/[id]` | Sổ kho, kiểm kho | O | `admin` | 2 |
| `/admin/audit-logs` | Nhật ký | O | `admin` | 2 |
| `/admin/account/mfa` | Bật MFA | O | `admin` | 2 |
| `/admin/events` | Sự kiện | O | `admin` | 3 |
| `/forbidden` | Không có quyền | – | `blank` | 1 |

Khai báo quyền ngay trong từng trang:

```ts
// app/pages/admin/products/index.vue
definePageMeta({ layout: 'admin', roles: ['owner'] })
```

## 2. Route guard: `app/middleware/auth.global.ts`

```ts
export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path === '/login') return
  const auth = useAuthStore()
  if (!auth.loaded) await auth.fetchMe()                 // GET /api/auth/me, chỉ gọi 1 lần
  if (!auth.user) return navigateTo(`/login?next=${encodeURIComponent(to.fullPath)}`)
  const roles = to.meta.roles as Role[] | undefined
  if (roles && !roles.includes(auth.user.role)) return navigateTo('/forbidden')
})
```

> Guard chỉ giúp **tiện dùng** (không cho thấy trang không có quyền). **Bảo mật thật nằm ở API.** Gõ thẳng URL, hay gọi API bằng công cụ khác, thì server vẫn chặn.

## 3. Gọi API: `app/composables/useApi.ts`

Mọi lệnh gọi API đi qua **một** hàm duy nhất, để xử lý lỗi thống nhất theo [BE/api.md §1.1](../BE/api.md#11-định-dạng-lỗi).

```ts
export function useApi() {
  const auth = useAuthStore()
  const toast = useToast()

  async function call<T>(url: string, opts: FetchOptions = {}, retried = false): Promise<T> {
    try {
      return await $fetch<T>(url, { ...opts, credentials: 'same-origin' })
    } catch (e: any) {
      const status = e?.response?.status
      const err = e?.data as ApiError | undefined
      if (status === 401 && !retried && url !== '/api/auth/refresh') {
        const ok = await $fetch('/api/auth/refresh', { method: 'POST' }).then(() => true, () => false)
        if (ok) return call<T>(url, opts, true)                // gửi lại request cũ 1 lần
        auth.clear(); await navigateTo('/login'); throw e
      }
      if (err?.code === 'MFA_REQUIRED') { await openMfaDialog(); return call<T>(url, opts, retried) }
      if (status === 403) toast.add({ severity: 'error', summary: 'Không có quyền' })
      else if (status >= 500 || !status) toast.add({ severity: 'error', summary: 'Lỗi kết nối, thử lại' })
      throw err ?? e          // VALIDATION_ERROR, PRICE_CHANGED… để từng màn hình tự xử lý
    }
  }
  return { get: <T>(u: string, q?: object) => call<T>(u, { query: q }),
           post: <T>(u: string, b?: object) => call<T>(u, { method: 'POST', body: b }),
           patch: <T>(u: string, b?: object) => call<T>(u, { method: 'PATCH', body: b }),
           put: <T>(u: string, b?: object) => call<T>(u, { method: 'PUT', body: b }) }
}
```

- **Kiểu dữ liệu:** request dùng `z.infer<typeof schema>` từ `shared/schemas`, response khai báo kiểu trong `shared/types/api.ts`. FE **không** tự định nghĩa lại kiểu cho các trường đã có ở `shared`.
- **Lỗi form:** `VALIDATION_ERROR` có `details` dạng `{ "lines.0.quantity": "…" }`. Map vào đúng ô nhập.

## 4. State (Pinia)

| Store | Giữ gì | Lưu `localStorage`? |
|---|---|---|
| `auth` | `user` (`id`, `displayName`, `role`, `aal`), `loaded` | ❌ Không. Mỗi lần mở app thì gọi `/api/auth/me` |
| `catalog` | Danh mục + sản phẩm cho POS, `catalogVersion`, `loadedAt` | GĐ1 ❌ · GĐ3 ✅ (IndexedDB, để bán offline) |
| `cart` | Dòng giỏ hàng, giảm giá, khách, `requestId` đang chờ | ✅ Có (lỡ tải lại trang thì giỏ vẫn còn). Không chứa dữ liệu nhạy cảm |
| `settings` | Tên tiệm, hạn mức giảm giá của mình… | ❌ |
| `ui` | Trạng thái khoá màn hình, thời điểm thao tác cuối | ❌ |

Trang quản trị (bảng, form) **không** cần store. Dùng `useAsyncData` / state cục bộ của trang là đủ.

## 5. Tiện ích dùng chung

| File | Hàm | Ghi chú |
|---|---|---|
| `app/utils/format.ts` | `formatVnd(15000)` → `"15.000"` · `formatVndShort(1250000)` → `"1,25tr"` | `Intl.NumberFormat('vi-VN')`. Tạo 1 instance rồi dùng lại |
| `app/utils/format.ts` | `formatDateTime(iso)` theo giờ VN | `timeZone: 'Asia/Ho_Chi_Minh'` |
| `app/utils/text.ts` | `normalize("Nước Ngọt")` → `"nuoc ngot"` | Bỏ dấu tiếng Việt (`NFD` + bỏ dấu, `đ` → `d`) để tìm kiếm |
| `shared/core/pricing.ts` | `invoiceTotals()` | **Cùng hàm với BE**, chỉ dùng để hiển thị |
| `app/components/MoneyInput.vue` | Ô nhập tiền | Chỉ nhận chữ số, hiển thị `15.000`, trả về `number` nguyên. Gợi ý nhanh: gõ `15` thành `15.000` |

## 6. Cấu trúc thư mục FE

```
app/
├─ layouts/        blank.vue  pos.vue (toàn màn hình, không menu)  admin.vue (menu trái / dưới trên điện thoại)
├─ middleware/     auth.global.ts
├─ pages/          (theo bảng §1)
├─ components/
│  ├─ pos/         ProductGrid.vue  CartList.vue  PaymentPanel.vue  QuickCash.vue  BarcodeListener.vue
│  ├─ admin/       ProductForm.vue  UnitsEditor.vue  PurchaseLinesEditor.vue  CancelDialog.vue
│  └─ common/      MoneyInput.vue  ConfirmDialog.vue  EmptyState.vue  LockScreen.vue
├─ composables/    useApi.ts  useBarcodeScanner.ts  useIdleLock.ts
├─ stores/         auth.ts  catalog.ts  cart.ts  settings.ts  ui.ts
├─ utils/          format.ts  text.ts
└─ assets/css/     tailwind.css
```

**Quy ước code:** `<script setup lang="ts">` · component tên PascalCase · không dùng `v-html` với dữ liệu người dùng nhập · chữ hiển thị viết tiếng Việt trực tiếp (app chỉ có 1 ngôn ngữ, không cần i18n).
