<script setup lang="ts">
/** Danh sách phiếu trả hàng. API: GET /api/returns */
import { businessDate } from '#shared/core/business-date'
import type { ReturnPage } from '#shared/types/return'

definePageMeta({ layout: 'admin', roles: ['owner'], wide: true })
useHead({ title: 'Trả hàng · Tạp hoá' })

const api = useApi()
const route = useRoute()
const router = useRouter()

const today = businessDate()
const shift = (d: string, days: number) => new Date(Date.parse(`${d}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const ranges = [
  { value: 'today', label: 'Hôm nay', from: today, to: today },
  { value: '7d', label: '7 ngày', from: shift(today, -6), to: today },
  { value: 'month', label: 'Tháng này', from: `${today.slice(0, 7)}-01`, to: today },
  { value: 'all', label: 'Tất cả', from: undefined, to: undefined },
] as const
const range = computed(() => ranges.find(r => r.value === route.query.range) ?? ranges[3])
const page = computed(() => Math.max(1, Number(route.query.page) || 1))
function setQuery(patch: Record<string, string | number | null>) {
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries({ ...route.query, ...patch })) if (v !== null && v !== undefined && v !== '') query[k] = String(v)
  router.replace({ query })
}

const params = computed(() => ({ from: range.value.from, to: range.value.to, page: page.value, pageSize: 20 }))
const { data, status, error, refresh } = await useAsyncData('returns', () => api.get<ReturnPage>('/api/returns', params.value), { server: false, watch: [params] })
</script>

<template>
  <CommonPageHeader title="Trả hàng" description="Khách trả lại hàng đã mua — cộng lại kho, hoàn tiền" icon="i-lucide-undo-2">
    <template #actions>
      <UButton to="/admin/returns/new" icon="i-lucide-plus" label="Lập phiếu trả" size="lg" />
    </template>
  </CommonPageHeader>

  <div class="mb-4 rounded-3xl border border-paper-line bg-white p-3 md:p-4">
    <div class="-mx-1 flex gap-1.5 overflow-x-auto px-1">
      <UButton
        v-for="r in ranges" :key="r.value" :label="r.label" class="shrink-0 rounded-full"
        :color="range.value === r.value ? 'primary' : 'neutral'" :variant="range.value === r.value ? 'solid' : 'ghost'"
        @click="setQuery({ range: r.value === 'all' ? null : r.value, page: null })"
      />
    </div>
  </div>

  <div v-if="status === 'pending' && !data" class="space-y-2"><USkeleton v-for="i in 4" :key="i" class="h-20 w-full rounded-2xl" /></div>

  <div v-else-if="error" class="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
    <p class="font-semibold text-red-800">Không tải được danh sách phiếu trả</p>
    <UButton label="Thử lại" icon="i-lucide-refresh-cw" color="error" variant="outline" class="mt-3" @click="refresh()" />
  </div>

  <div v-else-if="data && !data.items.length" class="flex flex-col items-center rounded-3xl border-2 border-dashed border-paper-line bg-white/60 px-6 py-14 text-center">
    <span class="flex size-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><UIcon name="i-lucide-undo-2" class="size-8" /></span>
    <p class="mt-4 text-lg font-bold">Chưa có phiếu trả hàng{{ range.value !== 'all' ? ' trong khoảng này' : '' }}</p>
    <p class="mt-1 max-w-sm text-slate-500">Khách mang hàng đã mua tới trả: tìm hoá đơn, chọn món và số lượng — kho tự cộng lại, tiền hoàn tự tính.</p>
    <UButton to="/admin/returns/new" icon="i-lucide-plus" label="Lập phiếu trả" size="lg" class="mt-5" />
  </div>

  <template v-else-if="data">
    <p class="mb-2 text-sm text-slate-500">{{ data.total }} phiếu · đã hoàn <b class="money text-slate-700">{{ formatVnd(data.sumRefund) }}đ</b></p>
    <ul class="space-y-2">
      <li v-for="r in data.items" :key="r.id">
        <NuxtLink :to="`/admin/returns/${r.id}`" class="flex items-center gap-4 rounded-2xl border border-paper-line bg-white p-4 transition hover:border-brand-300">
          <span class="hidden size-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 sm:flex"><UIcon name="i-lucide-undo-2" class="size-5" /></span>
          <span class="min-w-0 flex-1">
            <span class="flex flex-wrap items-center gap-2">
              <b>{{ r.code }}</b>
              <UBadge color="neutral" variant="subtle" size="sm">{{ r.invoiceCode }}</UBadge>
              <UBadge v-if="r.refundMethod === 'transfer'" color="info" variant="subtle" size="sm">Chuyển khoản</UBadge>
            </span>
            <span class="mt-0.5 block truncate text-sm text-slate-500">
              {{ formatDateTime(r.createdAt) }} · {{ r.itemCount }} món<template v-if="r.reason"> · {{ r.reason }}</template><template v-if="r.createdByName"> · {{ r.createdByName }}</template>
            </span>
          </span>
          <span class="money shrink-0 text-right text-lg font-bold text-amber-800">−{{ formatVnd(r.totalRefund) }}đ</span>
          <UIcon name="i-lucide-chevron-right" class="hidden size-5 text-slate-400 sm:block" />
        </NuxtLink>
      </li>
    </ul>
    <div v-if="data.total > data.pageSize" class="mt-5 flex justify-center">
      <UPagination :page="page" :total="data.total" :items-per-page="data.pageSize" @update:page="v => setQuery({ page: v === 1 ? null : v })" />
    </div>
  </template>
</template>
