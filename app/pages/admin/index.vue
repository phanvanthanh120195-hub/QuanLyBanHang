<script setup lang="ts">
/** Tổng quan: số liệu hôm nay (báo cáo cuối ngày) + các bước bắt đầu khi chưa có dữ liệu. */
import type { EndOfDay, EndOfDayOwner } from '#shared/types/report'

definePageMeta({ layout: 'admin', roles: ['owner'], wide: true })
useHead({ title: 'Tổng quan · Tạp hoá' })

const auth = useAuthStore()
const api = useApi()
const { data, status } = await useAsyncData('eod-today', () => api.get<EndOfDay>('/api/reports/end-of-day'), { server: false })
const report = computed(() => (data.value?.scope === 'owner' ? data.value as EndOfDayOwner : null))
const fresh = computed(() => !!report.value && report.value.invoiceCount === 0 && report.value.purchases.count === 0)

const steps = [
  { to: '/admin/products', icon: 'i-lucide-package-plus', title: 'Thêm hàng hoá', text: 'Đồ uống, giá bán, quy cách thùng/lốc — hoặc nhập từ Excel.' },
  { to: '/admin/purchases/new', icon: 'i-lucide-truck', title: 'Lập phiếu nhập', text: 'Tồn kho và giá vốn sẽ tự cập nhật.' },
  { to: '/admin/users', icon: 'i-lucide-user-plus', title: 'Kích hoạt người bán', text: 'Mời người phụ bán trong Supabase rồi kích hoạt ở đây.' },
  { to: '/pos', icon: 'i-lucide-shopping-cart', title: 'Bán đơn đầu tiên', text: 'Màn hình bán hàng tối ưu cho điện thoại.' },
]
</script>

<template>
  <section class="relative mb-6 overflow-hidden rounded-3xl bg-brand-800 p-6 text-white md:p-8">
    <div class="bg-dots pointer-events-none absolute inset-0" />
    <div class="absolute -right-16 -top-16 size-64 rounded-full bg-brand-500/30 blur-3xl" />
    <div class="relative flex flex-wrap items-center justify-between gap-6">
      <div>
        <p class="text-sm font-semibold uppercase tracking-wider text-awning-soft">Xin chào</p>
        <h1 class="mt-1 text-3xl font-extrabold tracking-tight">{{ auth.user?.displayName }}</h1>
        <p v-if="report && !fresh" class="mt-2 text-brand-100/85">
          Hôm nay: <b class="money text-white">{{ formatVnd(report.netRevenue) }}đ</b> · {{ report.invoiceCount }} đơn · lãi <b class="money text-white">{{ formatVnd(report.grossProfit) }}đ</b>
        </p>
        <p v-else class="mt-2 max-w-md text-brand-100/85">Số liệu bán hàng hôm nay sẽ hiện ở đây khi có hoá đơn đầu tiên.</p>
      </div>
      <UButton to="/pos" target="_blank" icon="i-lucide-shopping-cart" label="Mở màn hình bán hàng" size="xl" class="h-12 bg-awning font-bold text-amber-950 hover:bg-amber-400" />
    </div>
  </section>

  <div v-if="status === 'pending' && !data" class="grid grid-cols-2 gap-3 lg:grid-cols-4"><USkeleton v-for="i in 4" :key="i" class="h-24 rounded-2xl" /></div>

  <template v-else-if="report && !fresh">
    <div class="mb-3 flex items-center justify-between">
      <h2 class="text-lg font-bold">Hôm nay</h2>
      <UButton to="/admin/reports" label="Báo cáo đầy đủ" trailing-icon="i-lucide-arrow-right" color="neutral" variant="ghost" />
    </div>
    <AdminEndOfDayReport :report="report" />
  </template>

  <template v-else>
    <h2 class="mb-3 text-lg font-bold">Bắt đầu sử dụng</h2>
    <ol class="grid gap-3 sm:grid-cols-2">
      <li v-for="(s, i) in steps" :key="s.title">
        <NuxtLink :to="s.to" :target="s.to === '/pos' ? '_blank' : undefined" class="group flex h-full gap-4 rounded-2xl border border-paper-line bg-white p-4 transition hover:border-brand-300 hover:shadow-sm">
          <span class="relative flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <UIcon :name="s.icon" class="size-6" />
            <span class="absolute -left-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-awning text-[11px] font-bold text-amber-950">{{ i + 1 }}</span>
          </span>
          <span class="min-w-0">
            <span class="block font-semibold">{{ s.title }}</span>
            <span class="mt-0.5 block text-sm text-slate-500">{{ s.text }}</span>
          </span>
        </NuxtLink>
      </li>
    </ol>
  </template>
</template>
