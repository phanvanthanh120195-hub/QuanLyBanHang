<script setup lang="ts">
/**
 * Biểu đồ cột 1 chuỗi (doanh thu theo ngày/tháng). Vẽ bằng HTML/CSS — không cần thư viện.
 * Quy tắc (skill dataviz): cột ≤ 24px, đầu cột bo 4px, gốc vuông; lưới nhạt; chỉ ghi số
 * trực tiếp trên cột hiện tại (dạng rút gọn, số đầy đủ ở tooltip); hover/focus cột nào hiện giá trị cột đó; có bảng ẩn cho trình đọc màn hình.
 */
const props = defineProps<{
  points: { label: string; value: number }[]
  /** Chỉ số cột "kỳ hiện tại" (được tô đậm + ghi số) */
  currentIndex?: number
  caption: string
}>()

const current = computed(() => props.currentIndex ?? props.points.length - 1)

/** Trục Y "đẹp": bước 1–2–5 × 10^k, 4 khoảng */
const axis = computed(() => {
  const max = Math.max(...props.points.map(p => p.value), 1)
  const raw = max / 4
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(m => m * pow).find(s => s >= raw)!
  const top = step * 4
  return { top, ticks: [4, 3, 2, 1, 0].map(i => i * step) }
})

const hover = ref<number | null>(null)
const shown = computed(() => hover.value ?? null)
const pct = (v: number) => (v / axis.value.top) * 100
// Nhãn trục X: dày quá thì chỉ hiện mỗi vài cột
// Cột sát mép trái/phải: neo nhãn vào mép để không tràn ra ngoài thẻ
const edge = (i: number) => (i === props.points.length - 1 ? { right: '0' } : i === 0 ? { left: '0' } : {})
const labelEvery = computed(() => (props.points.length > 14 ? Math.ceil(props.points.length / 7) : 1))
</script>

<template>
  <div class="relative">
    <div class="flex h-64 gap-3">
      <!-- Trục Y -->
      <div class="flex w-12 flex-col justify-between pb-6 text-right text-xs tabular-nums text-slate-500">
        <span v-for="t in axis.ticks" :key="t" class="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{{ formatVndShort(t) }}</span>
      </div>

      <!-- Vùng vẽ -->
      <div class="relative flex-1">
        <!-- Lưới -->
        <div class="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
          <div v-for="t in axis.ticks" :key="t" class="border-t" :class="t === 0 ? 'border-slate-400/50' : 'border-dashed border-slate-400/25'" />
        </div>

        <!-- Cột -->
        <div class="absolute inset-x-0 top-0 bottom-6 flex items-end">
          <button
            v-for="(p, i) in points" :key="p.label"
            type="button"
            class="group relative flex h-full flex-1 items-end justify-center outline-none"
            :aria-label="`${p.label}: ${formatVnd(p.value)} đồng`"
            @mouseenter="hover = i" @mouseleave="hover = null" @focus="hover = i" @blur="hover = null"
          >
            <span
              class="w-[62%] max-w-6 rounded-t-[4px] transition-colors"
              :class="i === current ? 'bg-sky-500' : (hover === i ? 'bg-sky-400/80' : 'bg-sky-300/70')"
              :style="{ height: `${Math.max(pct(p.value), p.value > 0 ? 1 : 0)}%` }"
            />
            <!-- Nhãn trực tiếp: chỉ cột hiện tại -->
            <span
              v-if="i === current && hover === null"
              class="pointer-events-none absolute whitespace-nowrap text-sm font-semibold text-slate-900"
              :style="{ bottom: `calc(${pct(p.value)}% + 6px)`, ...edge(i) }"
            >{{ formatVndShort(p.value) }}</span>
            <!-- Tooltip -->
            <span
              v-if="shown === i"
              class="pointer-events-none absolute z-10 whitespace-nowrap rounded-xl bg-slate-900 px-3 py-2 text-left text-white shadow-lg"
              :style="{ bottom: `calc(${pct(p.value)}% + 8px)`, ...edge(i) }"
            >
              <span class="block text-sm font-semibold">{{ formatVnd(p.value) }} đ</span>
              <span class="block text-xs text-white/70">{{ p.label }}</span>
            </span>
          </button>
        </div>

        <!-- Trục X -->
        <div class="absolute inset-x-0 bottom-0 flex h-5">
          <span
            v-for="(p, i) in points" :key="p.label"
            class="flex-1 text-center text-xs"
            :class="i === current ? 'font-medium text-slate-800' : 'text-slate-500'"
          >{{ i % labelEvery === 0 || i === current ? p.label : '' }}</span>
        </div>
      </div>
    </div>

    <!-- Bảng số liệu cho trình đọc màn hình -->
    <table class="sr-only">
      <caption>{{ caption }}</caption>
      <thead><tr><th>Kỳ</th><th>Doanh thu (đồng)</th></tr></thead>
      <tbody><tr v-for="p in points" :key="p.label"><td>{{ p.label }}</td><td>{{ formatVnd(p.value) }}</td></tr></tbody>
    </table>
  </div>
</template>
