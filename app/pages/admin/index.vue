<script setup lang="ts">
import { SHOP_TIME_ZONE } from '#shared/core/business-date'

// Tổng quan (dashboard) — FE/quan-tri.md §7.
// ⚠️ Số liệu bán hàng hiện là DỮ LIỆU MẪU để xem giao diện; thay bằng API thật ở M4–M5
// (/api/reports/kpi, /revenue, /top-products — BE/api.md §9). Ô Người dùng là số thật.
definePageMeta({ layout: 'admin', roles: ['owner'] })

const auth = useAuthStore()
const { data: users, pendingCount, activeCount } = useUsers()

// ===== Lời chào theo giờ Việt Nam =====
const now = new Date()
const vnHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: SHOP_TIME_ZONE, hour: '2-digit', hour12: false }).format(now))
const greeting = vnHour < 11 ? 'Chào buổi sáng' : vnHour < 13 ? 'Chào buổi trưa' : vnHour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'
const todayText = new Intl.DateTimeFormat('vi-VN', { timeZone: SHOP_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long' }).format(now)
const firstName = computed(() => auth.user?.displayName.split(/\s+/).at(-1) ?? '')

// ===== Dữ liệu mẫu (cố định, không ngẫu nhiên mỗi lần tải) =====
function seeded(seed: number) {
  let s = seed
  return () => { s = (s * 1103515245 + 12345) % 2 ** 31; return s / 2 ** 31 }
}
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const vnToday = new Date(now.getTime() + 7 * 3600_000)   // dùng getUTC* để ra ngày theo giờ VN

function dailyPoints(days: number, seed: number) {
  const rnd = seeded(seed)
  return Array.from({ length: days }, (_, k) => {
    const d = new Date(vnToday.getTime() - (days - 1 - k) * 86_400_000)
    const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6
    const base = weekend ? 2_300_000 : 1_550_000
    return {
      label: days <= 7 ? WEEKDAY[d.getUTCDay()]! : `${d.getUTCDate()}/${d.getUTCMonth() + 1}`,
      value: Math.round((base + rnd() * 900_000) / 1000) * 1000,
    }
  })
}
function monthlyPoints(months: number, seed: number) {
  const rnd = seeded(seed)
  return Array.from({ length: months }, (_, k) => {
    const d = new Date(Date.UTC(vnToday.getUTCFullYear(), vnToday.getUTCMonth() - (months - 1 - k), 1))
    return { label: `T${d.getUTCMonth() + 1}`, value: Math.round((45_000_000 + rnd() * 20_000_000) / 10_000) * 10_000 }
  })
}

const ranges = [
  { key: '7d', label: '7 ngày' },
  { key: '30d', label: '30 ngày' },
  { key: '6m', label: '6 tháng' },
] as const
type RangeKey = (typeof ranges)[number]['key']
const range = ref<RangeKey>('7d')
const points = computed(() =>
  range.value === '7d' ? dailyPoints(7, 7) : range.value === '30d' ? dailyPoints(30, 30) : monthlyPoints(6, 6))
const rangeTotal = computed(() => points.value.reduce((s, p) => s + p.value, 0))
const rangeText = computed(() => ranges.find(r => r.key === range.value)!.label)

const categories = [
  { name: 'Nước ngọt', value: 21_400_000 },
  { name: 'Bia', value: 15_800_000 },
  { name: 'Nước suối & trà', value: 9_600_000 },
  { name: 'Sữa & khác', value: 6_200_000 },
]
</script>

<template>
  <div class="space-y-6">
    <!-- Lời chào -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-3xl font-bold tracking-tight md:text-[2.5rem]">{{ greeting }}, {{ firstName }}</h1>
        <p class="mt-1 text-slate-600">
          <span class="capitalize">{{ todayText }}</span>
          <template v-if="pendingCount"> · {{ pendingCount }} tài khoản chờ kích hoạt</template>
        </p>
      </div>
      <div class="flex gap-2">
        <UButton to="/admin/users" icon="i-lucide-users" label="Người dùng" size="lg" color="neutral" variant="soft" class="rounded-full bg-white/60 px-5" />
        <UButton to="/pos" icon="i-lucide-shopping-cart" label="Mở bán hàng" size="lg" class="rounded-full bg-slate-900 px-5 text-white hover:bg-slate-800" />
      </div>
    </div>

    <UAlert
      color="neutral" variant="outline" icon="i-lucide-flask-conical"
      title="Đang hiển thị dữ liệu mẫu"
      :ui="{ root: 'bg-white/70 ring-white/80 backdrop-blur', title: 'text-slate-900 font-semibold', description: 'text-slate-600', icon: 'text-sky-600' }"
      description="Biểu đồ và các ô doanh thu là số minh hoạ để xem giao diện. Số thật có khi làm xong bán hàng (M4) và báo cáo (M5). Riêng ô Người dùng là số thật."
      class="rounded-2xl"
    />

    <!-- Hàng biểu đồ -->
    <div class="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
      <section class="glass-card p-5 md:p-6" aria-labelledby="rev-title">
        <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="rev-title" class="text-lg font-semibold">Doanh thu</h2>
            <p class="text-sm text-slate-500">{{ formatVnd(rangeTotal) }} đ trong {{ rangeText }} qua</p>
          </div>
          <div class="flex rounded-full bg-white/60 p-1" role="tablist" aria-label="Khoảng thời gian">
            <button
              v-for="r in ranges" :key="r.key" type="button" role="tab" :aria-selected="range === r.key"
              class="rounded-full px-4 py-1.5 text-sm transition"
              :class="range === r.key ? 'bg-slate-900 font-medium text-white' : 'text-slate-600 hover:text-slate-900'"
              @click="range = r.key"
            >{{ r.label }}</button>
          </div>
        </div>
        <AdminRevenueChart :points="points" :caption="`Doanh thu ${rangeText} qua (dữ liệu mẫu)`" />
      </section>

      <section class="glass-card p-5 md:p-6" aria-labelledby="cat-title">
        <h2 id="cat-title" class="text-lg font-semibold">Doanh thu theo danh mục</h2>
        <p class="mb-5 text-sm text-slate-500">Tháng này</p>
        <AdminCategoryBreakdown :parts="categories" />
      </section>
    </div>

    <!-- Lưới chỉ số -->
    <div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
      <AdminStatTile icon="i-lucide-banknote" value="1.850.000 đ" label="Doanh thu hôm nay" sub="so với hôm qua" :delta="{ text: '12%', direction: 'up', good: true }" />
      <AdminStatTile icon="i-lucide-receipt" value="42" label="Hoá đơn hôm nay" sub="trung bình 44.000 đ/đơn" />
      <AdminStatTile icon="i-lucide-trending-up" value="412.000 đ" label="Lãi gộp hôm nay" sub="biên lãi 22,3%" />
      <AdminStatTile icon="i-lucide-package-x" value="5" label="Món sắp hết" sub="Coca lon, Sting, Aquafina…" status="warning" />
      <AdminStatTile
        icon="i-lucide-users" :value="users ? String(activeCount) : '…'" label="Người dùng hoạt động"
        :sub="pendingCount ? `${pendingCount} tài khoản chờ kích hoạt` : 'không có tài khoản chờ'"
        :status="pendingCount ? 'warning' : undefined" to="/admin/users"
      />
      <AdminStatTile icon="i-lucide-ban" value="1" label="Hoá đơn huỷ hôm nay" sub="HD000101 · bấm nhầm" />
      <AdminStatTile icon="i-lucide-wallet" value="1.600.000 đ" label="Tiền mặt trong két" sub="chưa chốt két hôm nay" />
      <AdminStatTile icon="i-lucide-hand-coins" value="350.000 đ" label="Khách đang nợ" sub="3 khách quen" :delta="{ text: '4%', direction: 'down', good: true }" />
    </div>
  </div>
</template>
