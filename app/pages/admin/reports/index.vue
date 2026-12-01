<script setup lang="ts">
/** Báo cáo theo khoảng: Hôm nay (chọn được ngày) · 7 ngày · 30 ngày · Tháng này. Xuất Excel, In. */
import { businessDate } from '#shared/core/business-date'
import { RANGE_PRESETS, addDays, presetRange, vnDate, type RangePreset } from '#shared/core/report-range'
import type { ShopSettings } from '#shared/schemas/settings'
import type { EndOfDayOwner, ReportExport } from '#shared/types/report'

definePageMeta({ layout: 'admin', roles: ['owner'], wide: true })
useHead({ title: 'Báo cáo · Tạp hoá' })

const api = useApi()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const today = businessDate()

const preset = computed<RangePreset>(() => (RANGE_PRESETS.some(p => p.value === route.query.range) ? route.query.range as RangePreset : 'today'))
// "Hôm nay" xem được ngày khác qua ?date=
const date = computed(() => (typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date) && route.query.date <= today ? route.query.date : today))
const range = computed(() => (preset.value === 'today' ? { from: date.value, to: date.value } : presetRange(preset.value, today)))

function setPreset(p: RangePreset) { router.replace({ query: p === 'today' ? {} : { range: p } }) }
function setDate(d: string) { router.replace({ query: d === today ? {} : { date: d } }) }

const { data: report, status, error, refresh } = await useAsyncData(
  'report-summary', () => api.get<EndOfDayOwner>('/api/reports/summary', range.value), { server: false, watch: [range] },
)

const title = computed(() => {
  if (preset.value !== 'today') return RANGE_PRESETS.find(p => p.value === preset.value)!.label
  return date.value === today ? 'Hôm nay' : date.value === addDays(today, -1) ? 'Hôm qua' : vnDate(date.value)
})
const period = computed(() => (range.value.from === range.value.to ? vnDate(range.value.from) : `${vnDate(range.value.from)} – ${vnDate(range.value.to)}`))

const exporting = ref(false)
async function exportExcel() {
  exporting.value = true
  try {
    const [data, settings] = await Promise.all([
      api.get<ReportExport>('/api/reports/export', range.value),
      api.get<ShopSettings>('/api/settings').catch(() => null),
    ])
    await exportReportXlsx(data, settings?.shopName ?? 'Tạp hoá')
    toast.add({ title: 'Đã tải file Excel', description: 'Mở trong thư mục Tải về (Downloads)', color: 'success', icon: 'i-lucide-file-spreadsheet' })
  } catch (e) {
    if (!(e instanceof ApiError)) toast.add({ title: 'Không tạo được file Excel', color: 'error' })
  } finally { exporting.value = false }
}
const printPage = () => window.print()
</script>

<template>
  <CommonPageHeader title="Báo cáo" :description="`${title} · ${period}`" icon="i-lucide-chart-column">
    <template #actions>
      <UButton icon="i-lucide-file-spreadsheet" label="Xuất Excel" size="lg" :loading="exporting" :disabled="!report" class="print:hidden" @click="exportExcel" />
      <UButton icon="i-lucide-printer" color="neutral" variant="outline" size="lg" aria-label="In" class="print:hidden" @click="printPage">
        <span class="hidden sm:inline">In</span>
      </UButton>
    </template>
  </CommonPageHeader>

  <div class="mb-4 flex flex-wrap items-center gap-2 rounded-3xl border border-paper-line bg-white p-3 print:hidden">
    <div class="-mx-1 flex gap-1.5 overflow-x-auto px-1" role="tablist">
      <UButton
        v-for="p in RANGE_PRESETS" :key="p.value" :label="p.label" role="tab" :aria-selected="preset === p.value" class="shrink-0 rounded-full"
        :color="preset === p.value ? 'primary' : 'neutral'" :variant="preset === p.value ? 'solid' : 'ghost'" @click="setPreset(p.value)"
      />
    </div>
    <div v-if="preset === 'today'" class="flex items-center gap-1 border-paper-line sm:border-l sm:ps-2">
      <UButton icon="i-lucide-chevron-left" color="neutral" variant="ghost" aria-label="Ngày trước" @click="setDate(addDays(date, -1))" />
      <input :value="date" type="date" :max="today" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" aria-label="Chọn ngày" @change="e => setDate((e.target as HTMLInputElement).value || today)">
      <UButton icon="i-lucide-chevron-right" color="neutral" variant="ghost" aria-label="Ngày sau" :disabled="date >= today" @click="setDate(addDays(date, 1))" />
    </div>
    <UButton icon="i-lucide-refresh-cw" color="neutral" variant="ghost" class="ms-auto" aria-label="Tải lại" :loading="status === 'pending'" @click="refresh()" />
  </div>

  <div v-if="status === 'pending' && !report" class="space-y-3">
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4"><USkeleton v-for="i in 4" :key="i" class="h-24 rounded-2xl" /></div>
    <USkeleton class="h-56 w-full rounded-3xl" />
  </div>
  <div v-else-if="error" class="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
    <p class="font-semibold text-red-800">Không tải được báo cáo</p>
    <UButton label="Thử lại" icon="i-lucide-refresh-cw" color="error" variant="outline" class="mt-3" @click="refresh()" />
  </div>
  <AdminEndOfDayReport v-else-if="report" :report="report" :period-label="title" />
</template>

<style>
@media print {
  aside, nav, header { display: none !important; }
  body { background: #fff !important; }
}
</style>
