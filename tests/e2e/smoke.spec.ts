import { expect, test, type Page } from '@playwright/test'

// Kiểm tra nhanh: app tải được, CSP không chặn JS, không gọi ra domain ngoài, trang được bảo vệ.
// (Đăng nhập thật cần Supabase → kiểm tra bằng tay; xem docs/BE/kiem-thu.md)
const problems = new WeakMap<Page, string[]>()

test.beforeEach(async ({ page, baseURL }) => {
  const list: string[] = []
  problems.set(page, list)
  page.on('pageerror', e => list.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    // 401 của /api/auth/me khi chưa đăng nhập là bình thường
    if (m.type() === 'error' && !/401/.test(m.text())) list.push(`console: ${m.text()}`)
  })
  page.on('request', (r) => {
    const url = r.url()
    if (!url.startsWith(baseURL!) && !url.startsWith('data:') && !url.startsWith('blob:')) list.push(`request ngoài: ${url}`)
  })
})

test.afterEach(async ({ page }) => {
  expect(problems.get(page)).toEqual([])
})

test.describe('chưa đăng nhập', () => {
  for (const path of ['/', '/admin', '/admin/users', '/pos']) {
    test(`${path} chuyển về trang đăng nhập`, async ({ page }) => {
      await page.goto(path)
      await expect(page).toHaveURL(/\/login/)
      await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
    })
  }

  test('form đăng nhập kiểm tra dữ liệu bằng Zod (không gọi API khi sai)', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Email').fill('khong-phai-email')
    await page.getByLabel('Mật khẩu').fill('x')
    await page.getByRole('button', { name: 'Đăng nhập' }).click()
    await expect(page.getByText('Email không hợp lệ')).toBeVisible()
    // icon đóng gói sẵn, vẽ bằng mask-image
    await expect(page.getByText(/license/i)).toHaveCount(0)
  })
})

test.describe('API được bảo vệ', () => {
  test('/api/health công khai', async ({ request }) => {
    const r = await request.get('/api/health')
    expect(r.status()).toBe(200)
    expect(await r.json()).toEqual({ ok: true })
  })

  for (const path of ['/api/auth/me', '/api/users']) {
    test(`GET ${path} khi chưa đăng nhập → 401 JSON`, async ({ request }) => {
      const r = await request.get(path)
      expect(r.status()).toBe(401)
      expect((await r.json()).code).toBe('UNAUTHENTICATED')
    })
  }

  test('token giả trong cookie → 401', async ({ request, baseURL }) => {
    const r = await request.get('/api/auth/me', {
      headers: { cookie: 'sb_at=eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiJ4In0.abc', origin: baseURL! },
    })
    expect(r.status()).toBe(401)
  })

  test('đăng nhập từ domain khác (CSRF) → 403', async ({ request }) => {
    const r = await request.post('/api/auth/login', {
      headers: { origin: 'https://evil.example' },
      data: { email: 'a@b.vn', password: 'x' },
    })
    expect(r.status()).toBe(403)
  })

  test('request ghi không có Origin → 403', async ({ request }) => {
    const r = await request.post('/api/auth/login', { data: { email: 'a@b.vn', password: 'x' } })
    expect(r.status()).toBe(403)
  })

  test('dữ liệu đăng nhập sai định dạng → 400 kèm lỗi từng trường', async ({ request, baseURL }) => {
    const r = await request.post('/api/auth/login', {
      headers: { origin: baseURL! },
      data: { email: 'khong-phai-email', password: '', thuaTruong: 1 },
    })
    expect(r.status()).toBe(400)
    const body = await r.json()
    expect(body.code).toBe('VALIDATION_ERROR')
    expect(Object.keys(body.details)).toEqual(expect.arrayContaining(['email', 'password']))
  })

  test('API sai đường dẫn: chưa đăng nhập → 401 (không cho dò API nào tồn tại); sai method → 404; không CORS', async ({ request, baseURL }) => {
    const r1 = await request.get('/api/khong-co')
    expect(r1.status()).toBe(401)
    expect(r1.headers()['access-control-allow-origin']).toBeUndefined()
    const r2 = await request.post('/api/health', { headers: { origin: baseURL! } })
    expect(r2.status()).toBe(404)
  })
})
