<script setup lang="ts">
import { ROLE_LABELS } from '#shared/types/auth'

// Khung trang quản trị (chỉ Chủ). Danh sách menu: FE/kien-truc.md §1
interface MenuItem { to: string; label: string; icon: string }
const groups: { title: string; items: MenuItem[] }[] = [
  { title: 'Bán hàng', items: [
    { to: '/admin', label: 'Tổng quan', icon: 'i-lucide-layout-dashboard' },
    { to: '/admin/sales', label: 'Hoá đơn', icon: 'i-lucide-receipt-text' },
    { to: '/admin/returns', label: 'Trả hàng', icon: 'i-lucide-undo-2' },
  ] },
  { title: 'Kho hàng', items: [
    { to: '/admin/products', label: 'Hàng hoá', icon: 'i-lucide-package' },
    { to: '/admin/categories', label: 'Danh mục', icon: 'i-lucide-folder-tree' },
    { to: '/admin/purchases', label: 'Nhập hàng', icon: 'i-lucide-truck' },
  ] },
  { title: 'Quản lý', items: [
    { to: '/admin/reports', label: 'Báo cáo', icon: 'i-lucide-chart-column' },
    { to: '/admin/users', label: 'Người dùng', icon: 'i-lucide-users' },
    { to: '/admin/settings', label: 'Cài đặt', icon: 'i-lucide-settings' },
  ] },
]
const all = groups.flatMap(g => g.items)
const find = (to: string) => all.find(m => m.to === to)!
// Thanh dưới điện thoại: 2 mục | nút Bán hàng | 1 mục | Thêm
const bottomLeft = [find('/admin'), find('/admin/products')]
const bottomRight = [find('/admin/sales')]
const moreItems = all.filter(m => ![...bottomLeft, ...bottomRight].includes(m))

const route = useRoute()
const auth = useAuthStore()
const moreOpen = ref(false)
watch(() => route.path, () => { moreOpen.value = false })

// Trang con thuộc về menu cha (vd Danh mục → Hàng hoá)
const CHILDREN: Record<string, string[]> = { '/admin/purchases': ['/admin/suppliers'] }
const SUB_TITLES: Record<string, string> = {
  '/admin/products/import': 'Nhập Excel',
  '/admin/suppliers': 'Nhà cung cấp', '/admin/purchases/new': 'Lập phiếu nhập',
  '/admin/returns/new': 'Lập phiếu trả',
}
const isActive = (to: string) => (to === '/admin'
  ? route.path === '/admin'
  : route.path.startsWith(to) || (CHILDREN[to] ?? []).some(c => route.path.startsWith(c)))
const topTitle = computed(() => Object.entries(SUB_TITLES).find(([p]) => route.path.startsWith(p))?.[1]
  ?? all.find(m => isActive(m.to))?.label ?? 'Tạp Hoá')
const moreActive = computed(() => moreItems.some(m => isActive(m.to)))
const initial = computed(() => (auth.user?.displayName ?? '?').trim().charAt(0).toUpperCase())
</script>

<template>
  <div class="min-h-dvh bg-paper md:flex">
    <!-- ===== Menu trái (máy tính) ===== -->
    <aside class="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-hidden bg-brand-900 text-white md:flex">
      <div class="bg-dots pointer-events-none absolute inset-0" />
      <BrandAwning :size="16" class="relative drop-shadow" />

      <div class="relative px-5 pb-4 pt-5">
        <BrandLogo inverted :size="40" subtitle="Quản lý cửa hàng" />
      </div>

      <div class="relative px-4">
        <UButton
          to="/pos" target="_blank" icon="i-lucide-shopping-cart" label="Bán hàng" size="xl" block
          class="h-12 bg-awning font-bold text-amber-950 shadow-lg shadow-black/15 hover:bg-amber-400"
          :ui="{ base: 'justify-center' }"
        />
      </div>

      <nav class="relative mt-5 flex-1 space-y-5 overflow-y-auto px-3 pb-4" aria-label="Menu quản trị">
        <div v-for="g in groups" :key="g.title">
          <p class="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand-200/60">{{ g.title }}</p>
          <NuxtLink
            v-for="m in g.items" :key="m.to" :to="m.to"
            class="group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] text-brand-50/80 transition hover:bg-white/8 hover:text-white"
            :class="{ 'bg-white/12 font-semibold text-white': isActive(m.to) }"
            :aria-current="isActive(m.to) ? 'page' : undefined"
          >
            <span v-if="isActive(m.to)" class="absolute inset-y-2 left-0 w-1 rounded-r-full bg-awning" />
            <UIcon :name="m.icon" class="size-5 shrink-0" :class="isActive(m.to) ? 'text-awning-soft' : 'text-brand-200/70 group-hover:text-white'" />
            {{ m.label }}
          </NuxtLink>
        </div>
      </nav>

      <div v-if="auth.user" class="relative m-3 rounded-2xl bg-white/8 p-3 ring-1 ring-white/10" data-testid="current-user">
        <div class="flex items-center gap-3">
          <span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-awning-soft font-bold text-amber-900">{{ initial }}</span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">{{ auth.user.displayName }}</p>
            <p class="text-xs text-brand-200/70">{{ ROLE_LABELS[auth.user.role] }}</p>
          </div>
          <UButton
            icon="i-lucide-log-out" aria-label="Đăng xuất" color="neutral" variant="ghost"
            class="text-brand-100 hover:bg-white/10 hover:text-white" @click="auth.logout()"
          />
        </div>
      </div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
      <!-- ===== Thanh trên (điện thoại) ===== -->
      <header class="sticky top-0 z-20 bg-brand-900 text-white md:hidden">
        <div class="flex items-center justify-between px-4 py-2.5">
          <BrandLogo inverted :size="32" :show-text="false" />
          <span class="text-base font-bold">{{ topTitle }}</span>
          <span class="flex size-9 items-center justify-center rounded-full bg-awning-soft text-sm font-bold text-amber-900" :aria-label="auth.user?.displayName">{{ initial }}</span>
        </div>
        <BrandAwning :size="12" />
      </header>

      <main class="mx-auto w-full flex-1 px-4 pt-5 md:px-8 md:pb-10 md:pt-8" :class="[route.meta.focus ? 'pb-8' : 'pb-28', route.meta.wide ? 'max-w-none' : 'max-w-6xl']">
        <AdminMonthEndNotice v-if="auth.user?.role === 'owner'" />
        <slot />
      </main>
    </div>

    <!-- ===== Thanh dưới (điện thoại) ===== -->
    <nav v-if="!route.meta.focus" class="fixed inset-x-0 bottom-0 z-30 border-t border-paper-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Menu chính">
      <div class="grid grid-cols-5 items-end">
        <NuxtLink
          v-for="m in bottomLeft" :key="m.to" :to="m.to"
          class="flex min-h-15 flex-col items-center justify-center gap-0.5 text-[11px] text-slate-500"
          :class="{ 'font-semibold text-brand-700': isActive(m.to) }"
        >
          <UIcon :name="m.icon" class="size-6" />{{ m.label }}
        </NuxtLink>
        <NuxtLink to="/pos" class="flex flex-col items-center pb-2 text-[11px] font-semibold text-amber-800">
          <span class="-mt-6 mb-0.5 flex size-14 items-center justify-center rounded-full bg-awning text-amber-950 shadow-lg shadow-amber-900/25 ring-4 ring-paper">
            <UIcon name="i-lucide-shopping-cart" class="size-7" />
          </span>
          Bán hàng
        </NuxtLink>
        <NuxtLink
          v-for="m in bottomRight" :key="m.to" :to="m.to"
          class="flex min-h-15 flex-col items-center justify-center gap-0.5 text-[11px] text-slate-500"
          :class="{ 'font-semibold text-brand-700': isActive(m.to) }"
        >
          <UIcon :name="m.icon" class="size-6" />{{ m.label }}
        </NuxtLink>
        <button
          type="button" class="flex min-h-15 flex-col items-center justify-center gap-0.5 text-[11px] text-slate-500"
          :class="{ 'font-semibold text-brand-700': moreActive }" @click="moreOpen = true"
        >
          <UIcon name="i-lucide-layout-grid" class="size-6" />Thêm
        </button>
      </div>
    </nav>

    <!-- Bảng "Thêm" (điện thoại) -->
    <USlideover v-model:open="moreOpen" side="bottom" title="Menu" :ui="{ content: 'rounded-t-3xl' }">
      <template #body>
        <div class="grid grid-cols-3 gap-3">
          <NuxtLink
            v-for="m in moreItems" :key="m.to" :to="m.to"
            class="flex flex-col items-center gap-2 rounded-2xl border border-paper-line bg-paper p-4 text-sm"
            :class="{ 'border-brand-300 bg-brand-50 font-semibold text-brand-800': isActive(m.to) }"
          >
            <UIcon :name="m.icon" class="size-7 text-brand-700" />{{ m.label }}
          </NuxtLink>
        </div>
        <div v-if="auth.user" class="mt-5 flex items-center gap-3 rounded-2xl bg-paper p-3">
          <span class="flex size-10 items-center justify-center rounded-full bg-awning-soft font-bold text-amber-900">{{ initial }}</span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">{{ auth.user.displayName }}</p>
            <p class="text-xs text-slate-500">{{ ROLE_LABELS[auth.user.role] }}</p>
          </div>
          <UButton icon="i-lucide-log-out" label="Đăng xuất" color="neutral" variant="outline" @click="auth.logout()" />
        </div>
      </template>
    </USlideover>
  </div>
</template>
