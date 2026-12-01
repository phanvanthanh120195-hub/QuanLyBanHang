<script setup lang="ts">
/** Báo cáo (FE/quan-tri.md §5) — 1 ngày hoặc nhiều ngày. Dùng ở trang Báo cáo và Tổng quan. */
import { vnDate } from '#shared/core/report-range'
import type { EndOfDayOwner } from '#shared/types/report'

const props = withDefaults(defineProps<{ report: EndOfDayOwner; compact?: boolean; periodLabel?: string }>(), { compact: false, periodLabel: 'Hôm nay' })
const multiDay = computed(() => props.report.days > 1)
const maxDay = computed(() => Math.max(1, ...props.report.byDay.map(d => d.revenue)))
/** % tăng/giảm so với kỳ trước liền kề (cùng số ngày) */
const change = computed(() => {
  const prev = props.report.previous.netRevenue
  if (!prev) return null
  return Math.round(((props.report.netRevenue - prev) / Math.abs(prev)) * 100)
})
const compareLabel = computed(() => (props.report.days === 1 ? 'so với hôm trước' : `so với ${props.report.days} ngày trước đó`))
const shortDate = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`
const maxHour = computed(() => Math.max(1, ...props.report.byHour.map(h => h.revenue)))
// Chỉ hiện khung giờ có bán (± 1 giờ), mặc định 6h–22h
const hours = computed(() => {
  const sold = props.report.byHour.filter(h => h.revenue > 0).map(h => h.hour)
  const from = Math.max(0, Math.min(6, ...sold.map(h => h - 1)))
  const to = Math.min(23, Math.max(22, ...sold.map(h => h + 1)))
  return props.report.byHour.slice(from, to + 1)
})
const margin = computed(() => (props.report.netRevenue ? Math.round((props.report.grossProfit / props.report.netRevenue) * 100) : 0))
</script>

<template>
  <div class="space-y-4">
    <!-- 4 thẻ chính -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="rounded-2xl border border-brand-200 bg-brand-50 p-4">
        <p class="flex items-center gap-1.5 text-sm text-brand-800"><UIcon name="i-lucide-banknote" class="size-4" />Doanh thu</p>
        <p class="money mt-1 text-2xl font-extrabold text-brand-900 md:text-3xl" data-testid="eod-revenue">{{ formatVnd(report.netRevenue) }}<span class="text-base">đ</span></p>
        <p v-if="change !== null" class="mt-0.5 flex items-center gap-1 text-xs font-semibold" :class="change >= 0 ? 'text-emerald-700' : 'text-red-700'" :title="`Kỳ trước (${vnDate(report.previous.from)} – ${vnDate(report.previous.to)}): ${formatVnd(report.previous.netRevenue)}đ`">
          <UIcon :name="change >= 0 ? 'i-lucide-trending-up' : 'i-lucide-trending-down'" class="size-3.5" />
          {{ change >= 0 ? '+' : '' }}{{ change }}% <span class="font-normal text-slate-500">{{ compareLabel }}</span>
        </p>
      </div>
      <div class="rounded-2xl border border-paper-line bg-white p-4">
        <p class="flex items-center gap-1.5 text-sm text-slate-500"><UIcon name="i-lucide-trending-up" class="size-4" />Lãi gộp</p>
        <p class="money mt-1 text-2xl font-extrabold md:text-3xl" :class="report.grossProfit < 0 ? 'text-red-700' : ''">{{ formatVnd(report.grossProfit) }}<span class="text-base">đ</span></p>
        <p v-if="report.netRevenue" class="text-xs text-slate-500">{{ margin }}% doanh thu</p>
      </div>
      <div class="rounded-2xl border border-paper-line bg-white p-4">
        <p class="flex items-center gap-1.5 text-sm text-slate-500"><UIcon name="i-lucide-receipt-text" class="size-4" />Số đơn</p>
        <p class="mt-1 text-2xl font-extrabold md:text-3xl">{{ report.invoiceCount }}</p>
        <p v-if="report.invoiceCount" class="money text-xs text-slate-500">TB {{ formatVnd(Math.round(report.netRevenue / report.invoiceCount)) }}đ/đơn</p>
      </div>
      <div class="rounded-2xl border p-4" :class="report.cancelledCount ? 'border-red-200 bg-red-50' : 'border-paper-line bg-white'">
        <p class="flex items-center gap-1.5 text-sm" :class="report.cancelledCount ? 'text-red-800' : 'text-slate-500'"><UIcon name="i-lucide-ban" class="size-4" />Đơn huỷ</p>
        <p class="mt-1 text-2xl font-extrabold md:text-3xl" :class="report.cancelledCount ? 'text-red-700' : ''">{{ report.cancelledCount }}</p>
      </div>
    </div>

    <!-- Tiền (đã trừ tiền hoàn cho khách trả hàng) -->
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div class="flex items-center justify-between rounded-2xl border border-paper-line bg-white p-4">
        <span class="flex items-center gap-2 text-slate-600"><UIcon name="i-lucide-wallet" class="size-5 text-awning" />Tiền mặt</span>
        <span class="money text-lg font-bold">{{ formatVnd(report.byMethod.cash - report.returns.cash) }}đ</span>
      </div>
      <div class="flex items-center justify-between rounded-2xl border border-paper-line bg-white p-4">
        <span class="flex items-center gap-2 text-slate-600"><UIcon name="i-lucide-landmark" class="size-5 text-sky-600" />Chuyển khoản</span>
        <span class="money text-lg font-bold">{{ formatVnd(report.byMethod.transfer - report.returns.transfer) }}đ</span>
      </div>
      <div class="flex items-center justify-between rounded-2xl border p-4" :class="report.returns.count ? 'border-amber-200 bg-amber-50' : 'border-paper-line bg-white'">
        <span class="flex items-center gap-2 text-slate-600"><UIcon name="i-lucide-undo-2" class="size-5 text-amber-600" />Trả hàng ({{ report.returns.count }})</span>
        <span class="money text-lg font-bold" :class="report.returns.count ? 'text-amber-800' : ''">{{ report.returns.total ? '−' : '' }}{{ formatVnd(report.returns.total) }}đ</span>
      </div>
      <div class="flex items-center justify-between rounded-2xl border border-paper-line bg-white p-4">
        <span class="flex items-center gap-2 text-slate-600"><UIcon name="i-lucide-truck" class="size-5 text-slate-500" />Nhập hàng ({{ report.purchases.count }})</span>
        <span class="money text-lg font-bold">{{ formatVnd(report.purchases.total) }}đ</span>
      </div>
    </div>

    <div class="grid gap-4" :class="compact ? '' : 'lg:grid-cols-2'">
      <!-- Theo ngày (nhiều ngày) -->
      <section v-if="multiDay" class="rounded-3xl border border-paper-line bg-white p-5">
        <h3 class="mb-4 font-bold">Doanh thu theo ngày</h3>
        <p v-if="!report.invoiceCount" class="py-6 text-center text-sm text-slate-400">Chưa có hoá đơn</p>
        <div v-else class="flex h-40 items-end gap-px sm:gap-1" role="img" :aria-label="`Doanh thu theo ngày, cao nhất ${formatVnd(maxDay)} đồng`">
          <div v-for="(d, i) in report.byDay" :key="d.date" class="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <div
              class="w-full rounded-t-sm transition-all sm:rounded-t-md" :class="d.revenue > 0 ? 'bg-brand-500 group-hover:bg-brand-700' : 'bg-paper-line'"
              :style="{ height: `${Math.max(2, (Math.max(0, d.revenue) / maxDay) * 100)}%` }"
              :title="`${vnDate(d.date)}: ${formatVnd(d.revenue)}đ · lãi ${formatVnd(d.profit)}đ · ${d.count} đơn`"
            />
            <span class="text-[10px] text-slate-400" :class="{ invisible: report.days > 10 && i % Math.ceil(report.days / 8) !== 0 && i !== report.days - 1 }">{{ shortDate(d.date) }}</span>
          </div>
        </div>
      </section>

      <!-- Theo giờ (1 ngày) -->
      <section v-else class="rounded-3xl border border-paper-line bg-white p-5">
        <h3 class="mb-4 font-bold">Doanh thu theo giờ</h3>
        <p v-if="!report.invoiceCount" class="py-6 text-center text-sm text-slate-400">Chưa có hoá đơn</p>
        <div v-else class="flex h-40 items-end gap-1" role="img" :aria-label="`Doanh thu theo giờ, cao nhất ${formatVnd(maxHour)} đồng`">
          <div v-for="h in hours" :key="h.hour" class="group flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span v-if="h.revenue" class="money hidden text-[10px] text-slate-500 group-hover:block">{{ formatVndShort(h.revenue) }}</span>
            <div class="w-full rounded-t-md transition-all" :class="h.revenue ? 'bg-brand-500 group-hover:bg-brand-700' : 'bg-paper-line'" :style="{ height: `${Math.max(2, (h.revenue / maxHour) * 100)}%` }" :title="`${h.hour}h: ${formatVnd(h.revenue)}đ · ${h.count} đơn`" />
            <span class="text-[10px] text-slate-400">{{ h.hour }}</span>
          </div>
        </div>
      </section>

      <!-- Bán chạy -->
      <section class="rounded-3xl border border-paper-line bg-white p-5">
        <h3 class="mb-3 font-bold">Bán chạy {{ periodLabel.toLowerCase() }}</h3>
        <p v-if="!report.topProducts.length" class="py-6 text-center text-sm text-slate-400">Chưa có</p>
        <ol v-else class="space-y-2.5">
          <li v-for="(p, i) in report.topProducts" :key="p.productId" class="flex items-center gap-3">
            <span class="flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold" :class="i === 0 ? 'bg-awning text-amber-950' : 'bg-paper text-slate-600'">{{ i + 1 }}</span>
            <span class="min-w-0 flex-1 truncate font-semibold">{{ p.name }}</span>
            <span class="money text-sm text-slate-500">{{ formatVnd(p.qty) }} {{ p.baseUnit }}</span>
            <span class="money w-24 text-right font-bold">{{ formatVnd(p.revenue) }}</span>
          </li>
        </ol>
      </section>
    </div>

    <div class="grid gap-4" :class="compact ? '' : 'lg:grid-cols-2'">
      <!-- Sắp hết -->
      <section class="rounded-3xl border border-paper-line bg-white p-5">
        <h3 class="mb-3 flex items-center gap-2 font-bold"><UIcon name="i-lucide-triangle-alert" class="size-5 text-amber-600" />Sắp hết hàng <UBadge v-if="report.lowStock.length" color="warning" variant="soft">{{ report.lowStock.length }}</UBadge></h3>
        <p v-if="!report.lowStock.length" class="py-4 text-center text-sm text-slate-400">Không có món nào dưới mức tối thiểu</p>
        <ul v-else class="divide-y divide-paper-line">
          <li v-for="p in report.lowStock" :key="p.productId" class="flex items-center justify-between gap-3 py-2">
            <NuxtLink :to="`/admin/products/${p.productId}`" class="min-w-0 truncate font-semibold hover:underline">{{ p.name }}</NuxtLink>
            <span class="money shrink-0 text-sm"><CommonStockBadge :qty="p.stockQty" :min="p.minStock" :unit="p.baseUnit" /> <span class="text-slate-400">/ {{ p.minStock }}</span></span>
          </li>
        </ul>
        <UButton v-if="report.lowStock.length" to="/admin/purchases/new" icon="i-lucide-truck" label="Lập phiếu nhập" color="neutral" variant="outline" size="sm" class="mt-3 print:hidden" />
      </section>

      <!-- Huỷ -->
      <section class="rounded-3xl border border-paper-line bg-white p-5">
        <h3 class="mb-3 flex items-center gap-2 font-bold"><UIcon name="i-lucide-ban" class="size-5 text-red-600" />Hoá đơn bị huỷ</h3>
        <p v-if="!report.cancelled.length" class="py-4 text-center text-sm text-slate-400">Không có</p>
        <ul v-else class="divide-y divide-paper-line">
          <li v-for="c in report.cancelled" :key="c.id" class="py-2">
            <p class="flex justify-between gap-3">
              <NuxtLink :to="`/admin/sales/${c.id}`" class="font-semibold hover:underline">{{ c.code }}</NuxtLink>
              <span class="money font-semibold text-red-700">{{ formatVnd(c.total) }}đ</span>
            </p>
            <p class="text-sm text-slate-500">{{ formatTime(c.time) }}<template v-if="c.by"> · {{ c.by }}</template> · “{{ c.reason }}”</p>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
