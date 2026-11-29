# Bảo mật phía server

> Danh sách mối đe doạ và checklist tổng: [ke-hoach-trien-khai-tap-hoa.md §8](../ke-hoach-trien-khai-tap-hoa.md#8-bảo-mật).
> File này mô tả **cách code** các phần đó.

## 1. Luồng đăng nhập (Supabase Auth, token giữ ở server)

```
FE                         BE (Worker)                                  Supabase Auth
POST /api/auth/login ───►  Zod kiểm tra email/password
 {email, password}         supabase.auth.signInWithPassword() ───────►  kiểm tra, băm mật khẩu
                           ◄──────────── access_token (1h), refresh_token
                           đọc user_profiles: is_active = false → 403
                           Set-Cookie: sb_at=<access>;  HttpOnly; Secure; SameSite=Strict; Path=/;          Max-Age=3600
                           Set-Cookie: sb_rt=<refresh>; HttpOnly; Secure; SameSite=Strict; Path=/api/auth; Max-Age=2592000
◄──── { user, mfaRequired }
```

- Client Supabase trên server tạo với `{ auth: { persistSession: false, autoRefreshToken: false } }`, mỗi request một client riêng.
- Cookie refresh chỉ gửi tới `/api/auth/*` (thu hẹp `Path`), nên các API khác không bao giờ nhìn thấy nó.
- **Đăng xuất:** gọi `signOut` bằng access token hiện tại để huỷ refresh token phía Supabase, rồi xoá 2 cookie (`Max-Age=0`). Không cần quyền admin.

## 2. Middleware xác thực: `server/middleware/auth.ts`

```ts
import { createRemoteJWKSet, jwtVerify } from 'jose'

const PUBLIC = new Set(['/api/auth/login', '/api/auth/refresh', '/api/health'])
let jwks: ReturnType<typeof createRemoteJWKSet> | undefined

export default defineEventHandler(async (event) => {
  const path = getRequestURL(event).pathname
  if (!path.startsWith('/api/')) return

  // 1) CSRF: request ghi phải đến từ đúng origin của app. Áp dụng cả cho login/refresh
  if (!['GET', 'HEAD'].includes(event.method)) {
    const origin = getRequestHeader(event, 'origin')
    if (origin !== useRuntimeConfig(event).appOrigin) throw appError('FORBIDDEN', 'Origin không hợp lệ')
  }

  // 2) Kiểm tra JWT của Cloudflare Access (phòng trường hợp có đường đi vòng qua Access)
  if (path !== '/api/health') await verifyCfAccess(event)
  if (PUBLIC.has(path)) return

  // 3) Kiểm tra access token của Supabase bằng khoá công khai (JWKS). Không gọi Supabase ở mỗi request
  const token = getCookie(event, 'sb_at')
  if (!token) throw appError('UNAUTHENTICATED')
  const { supabaseUrl } = useRuntimeConfig(event)
  jwks ??= createRemoteJWKSet(new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`))
  const { payload } = await jwtVerify(token, jwks, {
    issuer: `${supabaseUrl}/auth/v1`, audience: 'authenticated',
  }).catch(() => { throw appError('UNAUTHENTICATED') })

  // 4) Vai trò đọc từ DB ở MỖI request: khoá tài khoản là có hiệu lực ngay
  const profile = await getProfile(event, payload.sub!)
  if (!profile?.isActive) throw appError('FORBIDDEN', 'Tài khoản đã bị khoá')

  event.context.user = { id: payload.sub!, role: profile.role, aal: payload.aal as string }
})
```

- **Access token hết hạn:** FE nhận 401 thì gọi `POST /api/auth/refresh` một lần. Server dùng `sb_rt` đổi token mới, đặt lại cookie, FE gửi lại request cũ. Refresh thất bại thì về trang đăng nhập.
- Supabase phải bật **khoá ký JWT bất đối xứng** (JWT Signing Keys) để kiểm tra được bằng JWKS. Nếu project còn dùng khoá đối xứng (HS256) thì chuyển sang khoá mới trong dashboard.

### 2.1 Kiểm tra quyền trong từng handler

```ts
// server/utils/authz.ts
export function requireRole(event: H3Event, ...roles: Role[]) {
  const u = event.context.user
  if (!u || !roles.includes(u.role)) throw appError('FORBIDDEN')
  return u
}
export function requireOwnerMfa(event: H3Event) {        // từ GĐ2
  const u = requireRole(event, 'owner')
  if (u.aal !== 'aal2') throw appError('MFA_REQUIRED')
  return u
}

// server/api/sales/[id]/cancel.post.ts
export default defineEventHandler(async (event) => {
  const user = requireOwnerMfa(event)
  const id = await getValidatedRouterParams(event, idParam.parse)
  const body = await readValidatedBody(event, cancelSchema.parse)
  return cancelSale(useDb(event), user, id.id, body.reason)
})
```

- Không có handler nào được bỏ qua `requireRole`. Viết test liệt kê toàn bộ route và quyền mong đợi ([kiem-thu.md §2](kiem-thu.md#2-integration-test-postgresql-thật)).
- Dữ liệu trả về **lọc theo vai trò ở server**. Ví dụ không trả `costPrice` cho người bán. Ẩn cột ở FE không được tính là bảo mật.

## 3. Cloudflare Access JWT

```ts
const CF_JWKS = createRemoteJWKSet(new URL(`https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`))
async function verifyCfAccess(event: H3Event) {
  const jwt = getRequestHeader(event, 'cf-access-jwt-assertion')
  if (!jwt) throw appError('FORBIDDEN')
  await jwtVerify(jwt, CF_JWKS, {
    issuer: 'https://<team>.cloudflareaccess.com',
    audience: useRuntimeConfig(event).cfAccessAud,     // "Application Audience (AUD) Tag"
  }).catch(() => { throw appError('FORBIDDEN') })
}
```

Khi chạy ở máy (dev) thì tắt bước này bằng biến môi trường. Production **luôn bật**.

## 4. Tạo tài khoản: không cần `service_role` key

`service_role` key có toàn quyền trên Supabase, bỏ qua mọi RLS. Vì vậy **Worker không giữ key này**:

1. Chủ mời người bán trong dashboard Supabase (Authentication → Users → Invite user).
2. Trigger `handle_new_user` ([co-so-du-lieu.md §4](co-so-du-lieu.md#4-migration-0003-tạo-hồ-sơ-khi-có-tài-khoản-mới)) tạo `user_profiles` với `is_active = false`.
3. Chủ vào trang Người dùng trong app để đặt tên, vai trò và kích hoạt.

Cài đặt trong Supabase Auth: **tắt "Allow new users to sign up"**, mật khẩu tối thiểu 12 ký tự, bật MFA (TOTP).

## 5. Giới hạn tần suất & chống dò

| Lớp | Cấu hình |
|---|---|
| Cloudflare (gói Free có 1 rule) | `/api/auth/login`: 5 request / 1 phút / IP, vượt thì chặn 10 phút |
| Supabase Auth | Rate limit có sẵn cho sign-in. Xem và chỉnh trong dashboard |
| PIN mở khoá [GĐ2] | Lưu `HMAC-SHA256(PIN, PIN_PEPPER)` (rẻ CPU). Sai 5 lần thì khoá PIN, phải đăng nhập lại bằng mật khẩu |

## 6. Header bảo mật (`nuxt-security`)

```ts
// nuxt.config.ts
security: {
  headers: {
    contentSecurityPolicy: {
      'default-src': ["'self'"],
      'img-src': ["'self'", 'data:', 'blob:'],
      'connect-src': ["'self'"],                 // FE chỉ gọi API cùng domain
      'frame-ancestors': ["'none'"],
      'object-src': ["'none'"],
    },
    strictTransportSecurity: { maxAge: 31536000, includeSubdomains: true },
    xContentTypeOptions: 'nosniff',
    referrerPolicy: 'no-referrer',
  },
  rateLimiter: false,                            // đã dùng rule của Cloudflare
}
```

## 7. Bí mật (secrets)

| Tên | Ở đâu | Ghi chú |
|---|---|---|
| Chuỗi kết nối DB (`taphoa_app`) | Cấu hình **Hyperdrive** | Worker không thấy mật khẩu thô |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (anon) | `wrangler secret put` | Key công khai, nhưng vẫn chỉ dùng ở server |
| `CF_ACCESS_AUD`, `APP_ORIGIN` | Biến môi trường Worker | Không phải bí mật |
| `PIN_PEPPER` [GĐ2] | `wrangler secret put` | Chuỗi ngẫu nhiên ≥ 32 byte |
| `MIGRATION_DATABASE_URL`, `BACKUP_DATABASE_URL`, `CLOUDFLARE_API_TOKEN`, `R2_*`, `AGE_PUBLIC_KEY` | **GitHub Actions secrets** | Chỉ CI dùng |
| ~~`SUPABASE_SERVICE_ROLE_KEY`~~ | **Không dùng** | §4 |

Không có bí mật nào nằm trong `wrangler.toml`, `nuxt.config.ts` hay code. File `.env` ở máy dev có trong `.gitignore`.

## 8. Nhật ký thao tác & log

- Ghi `audit_logs` cho: đăng nhập (thành công / thất bại), huỷ hoá đơn, huỷ phiếu nhập, đổi giá, điều chỉnh kho, kích hoạt/khoá tài khoản, đổi cài đặt, chốt két.
- `old_values` / `new_values` chỉ chứa các trường thay đổi. **Không bao giờ** ghi mật khẩu, token, PIN.
- Log của Worker (Workers Logs) chỉ ghi `code` lỗi và đường dẫn, không ghi body của request.
- Lỗi 500 trả về `{ code: 'INTERNAL' }`, không kèm stack trace.
