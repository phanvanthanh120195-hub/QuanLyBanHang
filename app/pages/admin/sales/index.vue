<script setup lang="ts">
/** Hoá đơn — FE/quan-tri.md §4. API: GET /api/sales */
import { businessDate } from '#shared/core/business-date'
import type { UserProfileDto } from '#shared/types/auth'
import type { SalePage } from '#shared/types/sale'

definePageMeta({ layout: 'admin', roles: ['owner'], wide: true })
useHead({ title: 'Hoá đơn · Tạp hoá' })

const api = useApi()
const route = useRoute()
const router = useRouter()

const today = businessDate()
const shift = (d: string, days: number) => new Date(Date.parse(`${d}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const date = computed(() => (typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date) ? route.query.date : today))
const status = computed(() => (['completed', 'cancelled'].includes(route.query.status as string) ? route.query.status as string : 'all'))
const seller = computed(() => (typeof route.query.by === 'string' ? route.query.by : null))
const page = computed(() => Math.max(1, Number(route.query.page) || 1))

function setQuery(patch: Record<string, string | number | null>) {
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries({ ...route.query, ...patch })) if (v !== null && v !== undefined && v !== '') query[k] = String(v)
  router.replace({ query })
}
const setDate = (d: string) => setQuery({ date: d === today ? null : d, page: null })

const { data: users } = await useAsyncData('users', () => api.get<UserProfileDto[]>('/api/users'), { server: false, default: () => [] })
const params = computed(() => ({ date: date.value, status: status.value, createdBy: seller.value ?? undefined, page: page.value, pageSize: 30 }))
const { data, status: loadStatus, error, refresh } = await useAsyncData(
  'sales', () => api.get<SalePage>('/api/sales', params.value), { server: false, watch: [params] },
)
const sellerItems = computed(() => [{ label: 'Mọi người bán', value: null }, ...(users.value ?? []).map(u => ({ label: u.displayName, value: u.id }))])
const dayLabel = computed(() => (date.value === today ? 'Hôm nay' : date.value === shift(today, -1) ? 'Hôm qua' : date.value.split('-').reverse().join('/')))
</script>

<template>
  <CommonPageHeader title="Hoá đơn" description="Tra cứu, xem chi tiết và huỷ hoá đơn" icon="i-lucide-receipt-text" />

  <!-- Chọn ngày -->
  <div class="mb-4 flex flex-wrap items-center gap-2 rounded-3xl border border-paper-line bg-white p-3">
    <UButton icon="i-lucide-chevron-left" color="neutral" variant="ghost" aria-label="Ngày trước" @click="setDate(shift(date, -1))" />
    <p class="min-w-24 text-center font-bold">{{ dayLabel }}</p>
    <UButton icon="i-lucide-chevron-right" color="neutral" variant="ghost" aria-label="Ngày sau" :disabled="date >= today" @click="setDate(shift(date, 1))" />
    <input :value="date" type="date" :max="today" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" aria-label="Chọn ngày" @change="e => setDate((e.target as HTMLInputElement).value || today)">
    <UButton v-if="date !== today" label="Hôm nay" size="sm" color="neutral" variant="soft" @click="setDate(today)" />
    <div class="ms-auto flex flex-wrap gap-2">
      <USelect :model-value="seller" :items="sellerItems" class="w-44" aria-label="Lọc người bán" @update:model-value="v => setQuery({ by: v as string | null, page: null })" />
      <USelect
        :model-value="status" class="w-40" aria-label="Lọc trạng thái"
        :items="[{ label: 'Mọi trạng thái', value: 'all' }, { label: 'Hoàn thành', value: 'completed' }, { label: 'Đã huỷ', value: 'cancelled' }]"
        @update:model-value="v => setQuery({ status: v === 'all' ? null : v as string, page: null })"
      />
    </div>
  </div>

  <!-- Tổng hợp ngày -->
  <div v-if="data" class="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
    <div class="rounded-2xl border border-paper-line bg-white p-4"><p class="text-sm text-slate-500">Số đơn</p><p class="text-2xl font-extrabold">{{ data.summary.count }}</p></div>
    <div class="rounded-2xl border border-brand-200 bg-brand-50 p-4"><p class="text-sm text-brand-800">Doanh thu</p><p class="money text-2xl font-extrabold text-brand-900">{{ formatVnd(data.summary.total) }}đ</p></div>
    <div class="rounded-2xl border border-paper-line bg-white p-4"><p class="text-sm text-slate-500">Tiền mặt</p><p class="money text-2xl font-extrabold">{{ formatVnd(data.summary.cash) }}đ</p></div>
    <div class="rounded-2xl border border-paper-line bg-white p-4"><p class="text-sm text-slate-500">Chuyển khoản</p><p class="money text-2xl font-extrabold">{{ formatVnd(data.summary.transfer) }}đ</p></div>
  </div>

  <div v-if="loadStatus === 'pending' && !data" class="space-y-2"><USkeleton v-for="i in 5" :key="i" class="h-16 w-full rounded-2xl" /></div>
  <div v-else-if="error" class="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
    <p class="font-semibold text-red-800">Không tải được hoá đơn</p>
    <UButton label="Thử lại" icon="i-lucide-refresh-cw" color="error" variant="outline" class="mt-3" @click="refresh()" />
  </div>
  <div v-else-if="data && !data.items.length" class="flex flex-col items-center rounded-3xl border-2 border-dashed border-paper-line bg-white/60 px-6 py-14 text-center">
    <UIcon name="i-lucide-receipt" class="size-10 text-brand-600" />
    <p class="mt-3 text-lg font-bold">Không có hoá đơn {{ dayLabel.toLowerCase() }}</p>
    <UButton to="/pos" icon="i-lucide-shopping-cart" label="Mở màn hình bán hàng" class="mt-4" />
  </div>
  <template v-else-if="data">
    <div class="overflow-hidden rounded-3xl border border-paper-line bg-white">
      <table class="w-full text-left">
        <thead class="hidden border-b border-paper-line bg-paper/70 text-sm text-slate-500 md:table-header-group">
          <tr><th class="px-5 py-3 font-semibold">Mã</th><th class="px-4 py-3 font-semibold">Giờ</th><th class="px-4 py-3 font-semibold">Người bán</th><th class="px-4 py-3 font-semibold">Thanh toán</th><th class="px-5 py-3 text-right font-semibold">Tổng</th></tr>
        </thead>
        <tbody class="divide-y divide-paper-line">
          <tr v-for="s in data.items" :key="s.id" class="cursor-pointer hover:bg-brand-50/40" :class="{ 'opacity-60': s.status === 'cancelled' }" @click="navigateTo(`/admin/sales/${s.id}`)">
            <td class="px-5 py-3">
              <NuxtLink :to="`/admin/sales/${s.id}`" class="font-semibold" :class="{ 'line-through': s.status === 'cancelled' }" @click.stop>{{ s.code }}</NuxtLink>
              <UBadge v-if="s.status === 'cancelled'" color="error" variant="subtle" size="sm" class="ms-2">Đã huỷ</UBadge>
              <p class="text-xs text-slate-500 md:hidden">{{ formatTime(s.createdAt) }} · {{ s.createdByName }} · {{ s.itemCount }} món</p>
            </td>
            <td class="hidden px-4 py-3 text-slate-600 md:table-cell">{{ formatTime(s.createdAt) }}</td>
            <td class="hidden px-4 py-3 text-slate-600 md:table-cell">{{ s.createdByName ?? '—' }}</td>
            <td class="hidden px-4 py-3 md:table-cell">
              <UBadge :color="s.transferAmount && !s.cashAmount ? 'info' : 'neutral'" variant="soft">{{ s.transferAmount && s.cashAmount ? 'TM + CK' : s.transferAmount ? 'Chuyển khoản' : 'Tiền mặt' }}</UBadge>
            </td>
            <td class="money px-5 py-3 text-right font-bold">{{ formatVnd(s.total) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="data.total > data.pageSize" class="mt-5 flex justify-center">
      <UPagination :page="page" :total="data.total" :items-per-page="data.pageSize" @update:page="v => setQuery({ page: v === 1 ? null : v })" />
    </div>
  </template>
</template>
