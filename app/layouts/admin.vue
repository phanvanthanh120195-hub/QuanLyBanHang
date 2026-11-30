<script setup lang="ts">
import { ROLE_LABELS } from '#shared/types/auth'

// Layout quản trị — kính mờ trên nền gradient. Chỉ Chủ vào được (FE/kien-truc.md §1)
interface MenuItem { to: string; label: string; icon: string; badge?: () => number }

const auth = useAuthStore()
const { pendingCount } = useUsers()

const sections: { title: string; items: MenuItem[] }[] = [
  { title: 'Tổng quan', items: [
    { to: '/admin', label: 'Tổng quan', icon: 'i-lucide-house' },
    { to: '/admin/reports/end-of-day', label: 'Báo cáo', icon: 'i-lucide-chart-column' },
  ] },
  { title: 'Bán hàng', items: [
    { to: '/pos', label: 'Màn hình bán hàng', icon: 'i-lucide-shopping-cart' },
    { to: '/admin/sales', label: 'Hoá đơn', icon: 'i-lucide-receipt' },
  ] },
  { title: 'Kho', items: [
    { to: '/admin/products', label: 'Hàng hoá', icon: 'i-lucide-package' },
    { to: '/admin/purchases', label: 'Nhập hàng', icon: 'i-lucide-truck' },
  ] },
  { title: 'Hệ thống', items: [
    { to: '/admin/users', label: 'Người dùng', icon: 'i-lucide-users', badge: () => pendingCount.value },
    { to: '/admin/settings', label: 'Cài đặt', icon: 'i-lucide-settings' },
  ] },
]
const mobileItems: MenuItem[] = [
  { to: '/admin', label: 'Tổng quan', icon: 'i-lucide-house' },
  { to: '/pos', label: 'Bán hàng', icon: 'i-lucide-shopping-cart' },
  { to: '/admin/products', label: 'Hàng hoá', icon: 'i-lucide-package' },
  { to: '/admin/sales', label: 'Hoá đơn', icon: 'i-lucide-receipt' },
  { to: '/admin/users', label: 'Người dùng', icon: 'i-lucide-users', badge: () => pendingCount.value },
]

const route = useRoute()
const isActive = (to: string) => (to === '/admin' ? route.path === '/admin' : route.path.startsWith(to))
const initials = computed(() => (auth.user?.displayName ?? '?')
  .split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]!.toUpperCase()).join(''))
</script>

<template>
  <div class="app-bg min-h-dvh text-slate-900">
    <div class="flex min-h-dvh w-full gap-5 p-0 md:p-5">
      <!-- ===== Menu trái (màn hình rộng) ===== -->
      <aside class="glass-dark sticky top-5 hidden h-[calc(100dvh-2.5rem)] w-64 shrink-0 flex-col rounded-[2rem] p-4 text-white lg:flex">
        <div class="mb-6 flex items-center gap-3 px-2 pt-2">
          <div class="flex size-11 items-center justify-center rounded-2xl bg-white/15">
            <UIcon name="i-lucide-store" class="size-6" />
          </div>
          <div>
            <p class="text-lg font-semibold leading-tight">Tạp hoá</p>
            <p class="text-sm text-white/70">Quản lý cửa hàng</p>
          </div>
        </div>

        <nav class="flex-1 space-y-5 overflow-y-auto">
          <div v-for="s in sections" :key="s.title">
            <p class="mb-1.5 px-3 text-xs font-medium uppercase tracking-[0.14em] text-white/55">{{ s.title }}</p>
            <NuxtLink
              v-for="m in s.items" :key="m.to" :to="m.to"
              class="flex min-h-11 items-center gap-3 rounded-2xl px-3 text-white/90 transition hover:bg-white/10"
              :class="{ 'bg-sky-400 font-medium text-white shadow-lg shadow-sky-900/30 hover:bg-sky-400': isActive(m.to) }"
            >
              <UIcon :name="m.icon" class="size-5 shrink-0" />
              <span class="flex-1">{{ m.label }}</span>
              <span v-if="m.badge?.()" class="flex size-6 items-center justify-center rounded-full bg-white/20 text-xs">{{ m.badge() }}</span>
            </NuxtLink>
          </div>
        </nav>

        <div v-if="auth.user" class="mt-4 rounded-2xl bg-white/10 p-3">
          <p class="truncate text-sm text-white/70">{{ auth.user.email }}</p>
          <UButton
            icon="i-lucide-log-out" label="Đăng xuất" size="sm" block
            class="mt-2 bg-white/15 text-white hover:bg-white/25" variant="soft" color="neutral"
            @click="auth.logout()"
          />
        </div>
      </aside>

      <!-- ===== Cột nội dung ===== -->
      <div class="flex min-w-0 flex-1 flex-col gap-5">
        <!-- Thanh trên -->
        <header class="glass-dark flex items-center gap-3 px-4 py-3 text-white md:rounded-[1.75rem] md:px-5">
          <div class="flex items-center gap-2 lg:hidden">
            <UIcon name="i-lucide-store" class="size-6" />
            <span class="font-semibold">Tạp hoá</span>
          </div>
          <div class="hidden flex-1 items-center gap-3 rounded-2xl bg-white/10 px-4 py-2.5 text-white/60 md:flex" title="Tìm kiếm sẽ có từ bước M2">
            <UIcon name="i-lucide-search" class="size-5" />
            <span class="text-sm">Tìm hàng hoá, hoá đơn, khách… (sắp có)</span>
          </div>
          <div class="ml-auto flex items-center gap-3">
            <div class="flex size-10 items-center justify-center rounded-full bg-sky-400 font-semibold text-white">{{ initials }}</div>
            <div class="hidden leading-tight sm:block" data-testid="current-user">
              <p class="font-semibold">{{ auth.user?.displayName }}</p>
              <p class="text-sm text-white/70">{{ auth.user ? ROLE_LABELS[auth.user.role] : '' }}</p>
            </div>
            <UButton
              icon="i-lucide-log-out" aria-label="Đăng xuất" color="neutral" variant="ghost"
              class="text-white hover:bg-white/15 lg:hidden" @click="auth.logout()"
            />
          </div>
        </header>

        <!-- Khung nội dung chính -->
        <main class="glass-panel flex-1 p-4 pb-28 md:rounded-[2rem] md:p-8 md:pb-8">
          <slot />
        </main>
      </div>
    </div>

    <!-- ===== Thanh dưới (điện thoại / tablet) ===== -->
    <nav class="glass-nav fixed inset-x-3 bottom-3 z-20 grid grid-cols-5 rounded-3xl text-white lg:hidden">
      <NuxtLink
        v-for="m in mobileItems" :key="m.to" :to="m.to"
        class="relative flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-3xl text-xs text-white/80"
        :class="{ 'font-semibold text-white': isActive(m.to) }"
      >
        <span class="flex h-8 w-12 items-center justify-center rounded-full" :class="{ 'bg-sky-400': isActive(m.to) }">
          <UIcon :name="m.icon" class="size-5" />
        </span>
        {{ m.label }}
        <span v-if="m.badge?.()" class="absolute right-3 top-1.5 flex size-5 items-center justify-center rounded-full bg-amber-400 text-[11px] font-semibold text-slate-900">{{ m.badge() }}</span>
      </NuxtLink>
    </nav>
  </div>
</template>
