<script setup lang="ts">
/** Báo cáo cuối ngày — FE/quan-tri.md §5. API: GET /api/reports/end-of-day */
import { businessDate } from '#shared/core/business-date'
import type { EndOfDay, EndOfDayOwner } from '#shared/types/report'

definePageMeta({ layout: 'admin', roles: ['owner'] })
useHead({ title: 'Báo cáo cuối ngày · Tạp hoá' })

const api = useApi()
const route = useRoute()
const router = useRouter()
const today = businessDate()
const shift = (d: string, days: number) => new Date(Date.parse(`${d}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const date = computed(() => (typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date) ? route.query.date : today))
const setDate = (d: string) => router.replace({ query: d === today ? {} : { date: d } })

const { data, status, error, refresh } = await useAsyncData(
  'eod', () => api.get<EndOfDay>('/api/reports/end-of-day', { date: date.value }), { server: false, watch: [date] },
)
const report = computed(() => (data.value?.scope === 'owner' ? data.value as EndOfDayOwner : null))
const printPage = () => window.print()
const dayLabel = computed(() => (date.value === today ? 'Hôm nay' : date.value === shift(today, -1) ? 'Hôm qua' : date.value.split('-').reverse().join('/')))
</script>

<template>
  <CommonPageHeader title="Báo cáo cuối ngày" :description="`${dayLabel} · ${date.split('-').reverse().join('/')}`" icon="i-lucide-chart-column">
    <template #actions>
      <UButton icon="i-lucide-printer" label="In" color="neutral" variant="outline" size="lg" class="print:hidden" @click="printPage" />
    </template>
  </CommonPageHeader>

  <div class="mb-4 flex flex-wrap items-center gap-2 rounded-3xl border border-paper-line bg-white p-3 print:hidden">
    <UButton icon="i-lucide-chevron-left" color="neutral" variant="ghost" aria-label="Ngày trước" @click="setDate(shift(date, -1))" />
    <p class="min-w-24 text-center font-bold">{{ dayLabel }}</p>
    <UButton icon="i-lucide-chevron-right" color="neutral" variant="ghost" aria-label="Ngày sau" :disabled="date >= today" @click="setDate(shift(date, 1))" />
    <input :value="date" type="date" :max="today" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" aria-label="Chọn ngày" @change="e => setDate((e.target as HTMLInputElement).value || today)">
    <UButton v-if="date !== today" label="Hôm nay" size="sm" color="neutral" variant="soft" @click="setDate(today)" />
    <UButton icon="i-lucide-refresh-cw" color="neutral" variant="ghost" class="ms-auto" aria-label="Tải lại" :loading="status === 'pending'" @click="refresh()" />
  </div>

  <div v-if="status === 'pending' && !data" class="space-y-3">
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4"><USkeleton v-for="i in 4" :key="i" class="h-24 rounded-2xl" /></div>
    <USkeleton class="h-56 w-full rounded-3xl" />
  </div>
  <div v-else-if="error" class="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
    <p class="font-semibold text-red-800">Không tải được báo cáo</p>
    <UButton label="Thử lại" icon="i-lucide-refresh-cw" color="error" variant="outline" class="mt-3" @click="refresh()" />
  </div>
  <AdminEndOfDayReport v-else-if="report" :report="report" />
</template>

<style>
@media print {
  aside, nav, header { display: none !important; }
  body { background: #fff !important; }
}
</style>
