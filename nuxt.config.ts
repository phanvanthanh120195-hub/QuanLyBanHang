import { fileURLToPath } from 'node:url'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',

  // SPA: Worker không phải render HTML → tiết kiệm CPU (giới hạn 10 ms/request ở gói Free)
  ssr: false,

  devtools: { enabled: true },

  modules: [
    '@nuxt/ui',                     // MIT — có sẵn Tailwind 4, icon, form kiểm tra bằng Zod
    '@pinia/nuxt',
    'pinia-plugin-persistedstate/nuxt',
    'nuxt-security',
    '@vite-pwa/nuxt',
  ],

  // PWA: cài ra màn hình chính, mở như app (FE/pwa-giao-dien.md §1)
  pwa: {
    registerType: 'prompt',            // có bản mới thì HỎI, không tự tải lại giữa lúc đang bán
    manifest: {
      name: 'Tạp hoá – Bán hàng',
      short_name: 'Tạp hoá',
      description: 'Phần mềm bán hàng cho tiệm tạp hoá',
      lang: 'vi',
      start_url: '/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#faf8f3',
      theme_color: '#134e4a',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,svg,png,woff2}'],   // chỉ file tĩnh
      navigateFallback: null,                           // SPA do Worker trả về; offline để GĐ3
      runtimeCaching: [{ urlPattern: /\/api\//, handler: 'NetworkOnly' }],   // KHÔNG cache API
    },
    client: { installPrompt: false },
    devOptions: { enabled: false },
  },

  css: ['~/assets/css/main.css'],

  // Chỉ server đọc được (không có khối "public" → không lộ xuống trình duyệt).
  // Giá trị thật đặt bằng biến môi trường NUXT_* (.env ở máy, `wrangler secret` trên Cloudflare).
  runtimeConfig: {
    supabaseUrl: '',               // NUXT_SUPABASE_URL
    supabasePublishableKey: '',    // NUXT_SUPABASE_PUBLISHABLE_KEY
    databaseUrl: '',               // NUXT_DATABASE_URL — chỉ dùng ở máy dev; production dùng Hyperdrive
    cfAccessTeamDomain: '',        // NUXT_CF_ACCESS_TEAM_DOMAIN, vd "taphoa.cloudflareaccess.com"
    cfAccessAud: '',               // NUXT_CF_ACCESS_AUD — "Application Audience (AUD) Tag"
  },

  ui: {
    colorMode: false,               // chưa cần chế độ tối (FE/pwa-giao-dien.md §2.3)
    fonts: false,                   // dùng font hệ thống: nhẹ, không tải font từ bên ngoài
  },

  // Đóng gói sẵn icon vào app — CSP chỉ cho gọi về chính domain, không gọi API Iconify
  icon: {
    provider: 'none',
    clientBundle: {
      scan: true,
      // Khai báo sẵn icon dùng trong menu/trang mới — chế độ dev chỉ quét icon lúc khởi động
      icons: ['lucide:undo-2', 'lucide:folder-tree', 'lucide:hand-coins', 'lucide:list-checks', 'lucide:map-pin', 'lucide:package-x', 'lucide:lock',
        'lucide:image', 'lucide:image-plus', 'lucide:image-up', 'lucide:trash-2', 'lucide:circle-play', 'lucide:loader-circle', 'lucide:chevron-down', 'lucide:chevron-up', 'lucide:info', 'lucide:cup-soda',
        'lucide:file-spreadsheet', 'lucide:calendar-check', 'lucide:trending-down', 'lucide:printer'],
    },
  },

  app: {
    head: {
      htmlAttrs: { lang: 'vi' },
      title: 'Tạp hoá',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#0f766e' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'Tạp hoá' },
      ],
      link: [{ rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }],
    },
  },

  // Đổi preset là chuyển được sang host khác (vercel, node-server…) mà không viết lại code
  nitro: {
    preset: 'cloudflare_module',
    // Lỗi /api/* luôn trả { code, message, details } (BE/api.md §1.1)
    // (đổi "\" thành "/" vì Nitro ghép đường dẫn này vào câu import — trên Windows "\" bị mất)
    errorHandler: fileURLToPath(new URL('./server/error.ts', import.meta.url)).replaceAll('\\', '/'),
  },

  security: {
    headers: {
      contentSecurityPolicy: {
        'img-src': ["'self'", 'data:', 'blob:'],
        'connect-src': ["'self'"],
        'frame-ancestors': ["'none'"],
        'object-src': ["'none'"],
        'base-uri': ["'none'"],
        'form-action': ["'self'"],
      },
      referrerPolicy: 'no-referrer',
      xFrameOptions: 'DENY',
      // Camera cho quét mã vạch (GĐ3) — chỉ trang của mình được dùng
      permissionsPolicy: {
        'camera': ['self'],
        'display-capture': [],
        'fullscreen': ['self'],
        'geolocation': [],
        'microphone': [],
      },
    },
    // FE và API cùng một domain → không cần CORS. Tắt để không trả "Access-Control-Allow-Origin: *"
    corsHandler: false,
    // Giới hạn tần suất dùng rule của Cloudflare (BE/bao-mat.md §5), không dùng bộ nhớ của Worker
    rateLimiter: false,
  },

  // Không đưa source map của giao diện lên production
  sourcemap: { client: false },

  typescript: {
    strict: true,
  },
})
