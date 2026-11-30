<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { loginSchema, type LoginInput } from '#shared/schemas/auth'
import { SHOP_TIME_ZONE } from '#shared/core/business-date'

// Trang tự dựng bố cục riêng (không dùng layout) — FE/pwa-giao-dien.md §2.3
definePageMeta({ layout: false, public: true })
useHead({ title: 'Đăng nhập · Tạp hoá' })

const auth = useAuthStore()
const route = useRoute()
const state = reactive<Partial<LoginInput>>({ email: '', password: '' })
const loading = ref(false)
const errorMsg = ref('')
const showPassword = ref(false)
const capsLock = ref(false)

// Lời chào theo giờ Việt Nam
const greeting = (() => {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: SHOP_TIME_ZONE, hour: '2-digit', hour12: false }).format(new Date()))
  if (h < 11) return 'Chào buổi sáng'
  if (h < 14) return 'Chào buổi trưa'
  if (h < 18) return 'Chào buổi chiều'
  return 'Chào buổi tối'
})()

const features = [
  { icon: 'i-lucide-zap', title: 'Bán nhanh', text: 'Dưới 10 giây một đơn, bấm bằng một tay' },
  { icon: 'i-lucide-package-check', title: 'Tồn kho tự cập nhật', text: 'Nhập theo thùng, bán theo lon — tự quy đổi' },
  { icon: 'i-lucide-shield-check', title: 'Số liệu an toàn', text: 'Hoá đơn không sửa, không xoá; sao lưu mỗi đêm' },
]

function onKey(e: KeyboardEvent) {
  capsLock.value = e.getModifierState?.('CapsLock') ?? false
}

// Chỉ cho quay lại đường dẫn nội bộ (chống chuyển hướng sang trang ngoài)
function safeNext(): string | null {
  const n = route.query.next
  return typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : null
}

async function onSubmit(e: FormSubmitEvent<LoginInput>) {
  loading.value = true
  errorMsg.value = ''
  try {
    await auth.login(e.data)
    await navigateTo(safeNext() ?? auth.homePath, { replace: true })
  } catch (err) {
    errorMsg.value = err instanceof ApiError ? err.message : 'Không đăng nhập được, thử lại'
    state.password = ''
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="min-h-dvh bg-paper lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
    <!-- ===== Bảng thương hiệu ===== -->
    <section class="relative isolate overflow-hidden bg-brand-800 text-white lg:flex lg:min-h-dvh lg:flex-col">
      <div class="bg-dots absolute inset-0 -z-10" />
      <div class="absolute -right-24 -top-24 -z-10 size-80 rounded-full bg-brand-500/30 blur-3xl" />
      <div class="absolute -bottom-32 -left-20 -z-10 size-96 rounded-full bg-brand-300/15 blur-3xl" />

      <BrandAwning class="drop-shadow-md" />

      <div class="px-6 pb-12 pt-5 sm:px-10 lg:flex lg:flex-1 lg:flex-col lg:px-14 lg:pb-12 lg:pt-10">
        <BrandLogo inverted />

        <!-- Điện thoại: 1 câu ngắn + kệ nhỏ -->
        <p class="mt-4 max-w-xs text-brand-100/90 lg:hidden [@media(max-height:740px)]:hidden">Bán nhanh, tồn kho tự cập nhật, số liệu an toàn.</p>
        <!-- màn hình thấp (vd iPhone SE): ẩn kệ để form không bị đẩy xuống -->
        <BrandDrinkShelf class="mx-auto mt-4 max-w-60 opacity-95 lg:hidden [@media(max-height:740px)]:hidden" />

        <!-- Máy tính: tiêu đề lớn + kệ + tính năng -->
        <div class="hidden flex-1 flex-col justify-center lg:flex">
          <h2 class="mt-10 max-w-xl text-balance text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl">
            Quầy hàng gọn gàng,<br><span class="text-awning-soft">sổ sách rõ ràng.</span>
          </h2>
          <p class="mt-4 max-w-md text-lg text-brand-100/85">
            Phần mềm bán hàng làm riêng cho tiệm tạp hoá — dùng ngay trên điện thoại.
          </p>
          <BrandDrinkShelf class="mt-10 max-w-md" />
        </div>

        <ul class="mt-10 hidden gap-5 lg:grid xl:grid-cols-3">
          <li v-for="f in features" :key="f.title" class="flex gap-3 xl:flex-col xl:gap-2">
            <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
              <UIcon :name="f.icon" class="size-5 text-awning-soft" />
            </span>
            <span>
              <span class="block font-semibold">{{ f.title }}</span>
              <span class="block text-sm text-brand-100/75">{{ f.text }}</span>
            </span>
          </li>
        </ul>
      </div>
    </section>

    <!-- ===== Form đăng nhập ===== -->
    <main class="relative -mt-6 rounded-t-[28px] bg-paper px-6 pb-10 pt-8 sm:px-10 lg:mt-0 lg:flex lg:items-center lg:justify-center lg:rounded-none lg:px-16">
      <div class="mx-auto w-full max-w-sm">
        <p class="text-sm font-semibold uppercase tracking-wider text-awning">{{ greeting }}</p>
        <h1 class="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">Đăng nhập</h1>
        <p class="mt-1 text-slate-500">Vào quầy bằng tài khoản Chủ tiệm cấp cho bạn.</p>

        <!-- novalidate: tắt kiểm tra mặc định (tiếng Anh) của trình duyệt, chỉ dùng thông báo tiếng Việt từ Zod -->
        <UForm :schema="loginSchema" :state="state" novalidate class="mt-8 space-y-5" @submit="onSubmit">
          <UFormField label="Email" name="email" size="xl">
            <UInput
              v-model="state.email" type="email" autocomplete="username" inputmode="email"
              placeholder="ten@email.com" icon="i-lucide-mail" size="xl" class="w-full"
              :ui="{ base: 'bg-white' }"
            />
          </UFormField>

          <UFormField label="Mật khẩu" name="password" size="xl">
            <UInput
              v-model="state.password" :type="showPassword ? 'text' : 'password'" autocomplete="current-password"
              placeholder="••••••••••••" icon="i-lucide-lock-keyhole" size="xl" class="w-full"
              :ui="{ base: 'bg-white', trailing: 'pe-1.5' }"
              @keydown="onKey" @keyup="onKey"
            >
              <template #trailing>
                <UButton
                  :icon="showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                  :aria-label="showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                  :aria-pressed="showPassword"
                  color="neutral" variant="link" size="lg"
                  @click="showPassword = !showPassword"
                />
              </template>
            </UInput>
            <p v-if="capsLock" class="mt-1.5 flex items-center gap-1.5 text-sm text-amber-700" role="status">
              <UIcon name="i-lucide-arrow-big-up-dash" class="size-4" /> Đang bật Caps Lock
            </p>
          </UFormField>

          <UAlert
            v-if="errorMsg" color="error" variant="subtle" icon="i-lucide-circle-alert"
            :title="errorMsg" data-testid="login-error" aria-live="assertive"
          />

          <UButton
            type="submit" label="Đăng nhập" trailing-icon="i-lucide-arrow-right"
            size="xl" block :loading="loading" class="h-12 text-base font-semibold shadow-sm shadow-brand-900/20"
            :ui="{ base: 'justify-center', trailingIcon: 'ms-0' }"
          />
        </UForm>

        <div class="mt-8 space-y-3 border-t border-paper-line pt-6 text-sm text-slate-500">
          <p class="flex items-start gap-2">
            <UIcon name="i-lucide-key-round" class="mt-0.5 size-4 shrink-0 text-slate-400" />
            Quên mật khẩu? Nhờ Chủ tiệm đặt lại cho bạn.
          </p>
          <p class="flex items-start gap-2">
            <UIcon name="i-lucide-shield-check" class="mt-0.5 size-4 shrink-0 text-brand-600" />
            Kết nối được mã hoá. Chỉ tài khoản được kích hoạt mới vào được.
          </p>
        </div>
      </div>
    </main>
  </div>
</template>
