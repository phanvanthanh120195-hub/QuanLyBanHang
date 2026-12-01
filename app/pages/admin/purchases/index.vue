<script setup lang="ts">
/** Danh sách phiếu nhập — FE/quan-tri.md §3.2. API: GET /api/purchases */
import { businessDate } from '#shared/core/business-date'
import type { Paged } from '#shared/types/catalog'
import type { PurchaseListItem } from '#shared/types/purchase'

definePageMeta({ layout: 'admin', roles: ['owner'], wide: true })
useHead({ title: 'Nhập hàng · Tạp hoá' })

const api = useApi()
const route = useRoute()
const router = useRouter()
const { suppliers } = useSuppliers()

// Khoảng ngày theo giờ VN
const today = businessDate()
const shift = (d: string, days: number) => new Date(Date.parse(`${d}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const ranges = [
  { value: 'today', label: 'Hôm nay', from: today, to: today },
  { value: '7d', label: '7 ngày', from: shift(today, -6), to: today },
  { value: 'month', label: 'Tháng này', from: `${today.slice(0, 7)}-01`, to: today },
  { value: 'all', label: 'Tất cả', from: undefined, to: undefined },
] as const
const range = computed(() => ranges.find(r => r.value === route.query.range) ?? ranges[3])
const status = computed(() => (['completed', 'cancelled'].includes(route.query.status as string) ? route.query.status as string : 'all'))
const supplierId = computed(() => (route.query.sup ? Number(route.query.sup) : null))
const page = computed(() => Math.max(1, Number(route.query.page) || 1))

function setQuery(patch: Record<string, string | number | null>) {
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries({ ...route.query, ...patch })) if (v !== null && v !== undefined && v !== '') query[k] = String(v)
  router.replace({ query })
}

const params = computed(() => ({
  from: range.value.from, to: range.value.to, supplierId: supplierId.value ?? undefined,
  status: status.value, page: page.value, pageSize: 20,
}))
const { data, status: loadStatus, error, refresh } = await useAsyncData(
  'purchases', () => api.get<Paged<PurchaseListItem>>('/api/purchases', params.value), { server: false, watch: [params] },
)
const supplierItems = computed(() => [{ label: 'Tất cả nhà cung cấp', value: null }, ...(suppliers.value ?? []).map(s => ({ label: s.name, value: s.id }))])
const sumTotal = computed(() => (data.value?.items ?? []).filter(x => x.status === 'completed').reduce((s, x) => s + x.totalAmount, 0))
</script>

<template>
  <CommonPageHeader title="Nhập hàng" description="Phiếu nhập theo thùng/lốc, tự tính giá vốn" icon="i-lucide-truck">
    <template #actions>
      <UButton to="/admin/suppliers" icon="i-lucide-building-2" color="neutral" variant="outline" size="lg" aria-label="Nhà cung cấp">
        <span class="hidden sm:inline">Nhà cung cấp</span>
      </UButton>
      <UButton to="/admin/purchases/new" icon="i-lucide-plus" label="Lập phiếu nhập" size="lg" />
    </template>
  </CommonPageHeader>

  <div class="mb-4 space-y-3 rounded-3xl border border-paper-line bg-white p-3 md:p-4">
    <div class="flex flex-col gap-3 md:flex-row md:items-center">
      <div class="-mx-1 flex flex-1 gap-1.5 overflow-x-auto px-1">
        <UButton
          v-for="r in ranges" :key="r.value" :label="r.label" class="shrink-0 rounded-full"
          :color="range.value === r.value ? 'primary' : 'neutral'" :variant="range.value === r.value ? 'solid' : 'ghost'"
          @click="setQuery({ range: r.value === 'all' ? null : r.value, page: null })"
        />
      </div>
      <USelect :model-value="supplierId" :items="supplierItems" size="lg" class="md:w-60" aria-label="Lọc theo nhà cung cấp" @update:model-value="v => setQuery({ sup: v as number | null, page: null })" />
      <USelect
        :model-value="status" size="lg" class="md:w-44" aria-label="Lọc theo trạng thái"
        :items="[{ label: 'Mọi trạng thái', value: 'all' }, { label: 'Hoàn thành', value: 'completed' }, { label: 'Đã huỷ', value: 'cancelled' }]"
        @update:model-value="v => setQuery({ status: v === 'all' ? null : v as string, page: null })"
      />
    </div>
  </div>

  <div v-if="loadStatus === 'pending' && !data" class="space-y-2"><USkeleton v-for="i in 4" :key="i" class="h-20 w-full rounded-2xl" /></div>

  <div v-else-if="error" class="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
    <p class="font-semibold text-red-800">Không tải được danh sách phiếu nhập</p>
    <UButton label="Thử lại" icon="i-lucide-refresh-cw" color="error" variant="outline" class="mt-3" @click="refresh()" />
  </div>

  <div v-else-if="data && !data.items.length" class="flex flex-col items-center rounded-3xl border-2 border-dashed border-paper-line bg-white/60 px-6 py-14 text-center">
    <span class="flex size-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><UIcon name="i-lucide-truck" class="size-8" /></span>
    <p class="mt-4 text-lg font-bold">Chưa có phiếu nhập nào{{ range.value !== 'all' ? ' trong khoảng này' : '' }}</p>
    <p class="mt-1 max-w-sm text-slate-500">Nhập hàng theo thùng — tồn kho tự quy ra lon, giá vốn tự tính để biết lãi.</p>
    <UButton to="/admin/purchases/new" icon="i-lucide-plus" label="Lập phiếu nhập" size="lg" class="mt-5" />
  </div>

  <template v-else-if="data">
    <p class="mb-2 text-sm text-slate-500">{{ data.total }} phiếu<template v-if="sumTotal"> · tổng tiền hàng (trang này) <b class="money text-slate-700">{{ formatVnd(sumTotal) }}đ</b></template></p>
    <ul class="space-y-2">
      <li v-for="r in data.items" :key="r.id">
        <NuxtLink
          :to="`/admin/purchases/${r.id}`"
          class="flex items-center gap-4 rounded-2xl border border-paper-line bg-white p-4 transition hover:border-brand-300"
          :class="{ 'opacity-60': r.status === 'cancelled' }"
        >
          <span class="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 sm:flex"><UIcon name="i-lucide-file-text" class="size-5" /></span>
          <span class="min-w-0 flex-1">
            <span class="flex flex-wrap items-center gap-2">
              <b :class="{ 'line-through': r.status === 'cancelled' }">{{ r.code }}</b>
              <UBadge v-if="r.status === 'cancelled'" color="error" variant="subtle" size="sm">Đã huỷ</UBadge>
              <UBadge v-else-if="r.paidAmount < r.totalAmount" color="warning" variant="subtle" size="sm">Còn nợ {{ formatVnd(r.totalAmount - r.paidAmount) }}đ</UBadge>
            </span>
            <span class="mt-0.5 block truncate text-sm text-slate-500">
              {{ formatDateTime(r.receivedAt) }} · {{ r.supplierName ?? 'Không ghi NCC' }} · {{ r.lineCount }} dòng<template v-if="r.createdByName"> · {{ r.createdByName }}</template>
            </span>
          </span>
          <span class="money shrink-0 text-right text-lg font-bold">{{ formatVnd(r.totalAmount) }}đ</span>
          <UIcon name="i-lucide-chevron-right" class="hidden size-5 text-slate-400 sm:block" />
        </NuxtLink>
      </li>
    </ul>
    <div v-if="data.total > data.pageSize" class="mt-5 flex justify-center">
      <UPagination :page="page" :total="data.total" :items-per-page="data.pageSize" @update:page="v => setQuery({ page: v === 1 ? null : v })" />
    </div>
  </template>
</template>
