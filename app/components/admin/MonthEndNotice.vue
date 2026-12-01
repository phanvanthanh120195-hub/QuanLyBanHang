<script setup lang="ts">
/**
 * Thông báo thống kê doanh thu tháng — hiện trong 3 ngày cuối tháng, ở mọi trang quản trị.
 * Đóng thì không hiện lại trong tháng đó (lưu trong máy).
 */
import { businessDate } from '#shared/core/business-date'
import { monthEndNotice, presetRange } from '#shared/core/report-range'
import type { ShopSettings } from '#shared/schemas/settings'
import type { EndOfDayOwner, ReportExport } from '#shared/types/report'

const api = useApi()
const toast = useToast()
const today = businessDate()
const notice = monthEndNotice(today)
const key = `month-notice-${notice.month}`
const dismissed = ref(true)
const report = ref<EndOfDayOwner | null>(null)
const range = presetRange('month', today)
const monthLabel = `tháng ${Number(notice.month.slice(5))}/${notice.month.slice(0, 4)}`

onMounted(async () => {
  if (!notice.show || localStorage.getItem(key)) return
  dismissed.value = false
  try { report.value = await api.get<EndOfDayOwner>('/api/reports/summary', range) } catch { dismissed.value = true }
})
function dismiss() { localStorage.setItem(key, '1'); dismissed.value = true }

const change = computed(() => {
  const r = report.value
  if (!r?.previous.netRevenue) return null
  return Math.round(((r.netRevenue - r.previous.netRevenue) / Math.abs(r.previous.netRevenue)) * 100)
})

const exporting = ref(false)
async function exportExcel() {
  exporting.value = true
  try {
    const [data, settings] = await Promise.all([
      api.get<ReportExport>('/api/reports/export', range),
      api.get<ShopSettings>('/api/settings').catch(() => null),
    ])
    await exportReportXlsx(data, settings?.shopName ?? 'Tạp hoá')
    toast.add({ title: 'Đã tải file Excel thống kê tháng', color: 'success', icon: 'i-lucide-file-spreadsheet' })
  } catch (e) {
    if (!(e instanceof ApiError)) toast.add({ title: 'Không tạo được file Excel', color: 'error' })
  } finally { exporting.value = false }
}
</script>

<template>
  <div v-if="!dismissed && report" class="mb-5 overflow-hidden rounded-3xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white print:hidden" role="status" data-testid="month-notice">
    <div class="flex flex-col gap-4 p-4 md:flex-row md:items-center md:p-5">
      <span class="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-awning text-amber-950">
        <UIcon name="i-lucide-calendar-check" class="size-6" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="font-bold text-amber-950">
          Sắp hết {{ monthLabel }}{{ notice.daysLeft ? ` — còn ${notice.daysLeft} ngày` : ' — hôm nay là ngày cuối' }}
        </p>
        <p class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">
          <span>Doanh thu <b class="money">{{ formatVnd(report.netRevenue) }}đ</b></span>
          <span>Lãi gộp <b class="money">{{ formatVnd(report.grossProfit) }}đ</b></span>
          <span><b>{{ formatVnd(report.invoiceCount) }}</b> hoá đơn</span>
          <span v-if="change !== null" class="font-semibold" :class="change >= 0 ? 'text-emerald-700' : 'text-red-700'">
            {{ change >= 0 ? '▲' : '▼' }} {{ Math.abs(change) }}% so với cùng kỳ trước
          </span>
        </p>
      </div>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <UButton to="/admin/reports?range=month" label="Xem thống kê" icon="i-lucide-chart-column" color="neutral" variant="outline" @click="dismiss" />
        <UButton label="Tải Excel" icon="i-lucide-file-spreadsheet" :loading="exporting" @click="exportExcel" />
        <UButton icon="i-lucide-x" color="neutral" variant="ghost" aria-label="Đóng thông báo" @click="dismiss" />
      </div>
    </div>
  </div>
</template>
