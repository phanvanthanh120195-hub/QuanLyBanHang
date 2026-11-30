<script setup lang="ts">
/**
 * Tỉ trọng doanh thu theo danh mục — thanh phân đoạn cao 28px + danh sách có số.
 * (Thay cho biểu đồ vòng: dễ so các phần hơn — skill dataviz, choosing-a-form.)
 * Màu: 4 ô đầu của bảng màu phân loại, đã chạy validate_palette (đạt CVD & normal-vision;
 * tương phản thấp ở cam/xanh ngọc/vàng → luôn kèm nhãn + số, không để màu đứng một mình).
 */
const props = defineProps<{ parts: { name: string; value: number }[] }>()

const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600']
// Chữ trên khối màu: trắng trên xanh dương, gần-đen trên các màu sáng
const INK = ['#ffffff', '#1b1b1b', '#1b1b1b', '#1b1b1b']

const total = computed(() => props.parts.reduce((s, p) => s + p.value, 0))
const rows = computed(() => props.parts.map((p, i) => ({
  ...p,
  color: COLORS[i % COLORS.length]!,
  ink: INK[i % INK.length]!,
  share: total.value ? p.value / total.value : 0,
})))
const pctText = (x: number) => `${Math.round(x * 100)}%`
</script>

<template>
  <div>
    <p class="text-4xl font-semibold tracking-tight">{{ formatVnd(total) }} <span class="text-xl font-medium text-slate-500">đ</span></p>
    <p class="mb-5 text-sm text-slate-500">Tổng doanh thu</p>

    <!-- Thanh phân đoạn -->
    <div class="flex h-7 gap-0.5" role="img" :aria-label="rows.map(r => `${r.name} ${pctText(r.share)}`).join(', ')">
      <div
        v-for="r in rows" :key="r.name"
        v-show="r.value > 0"
        class="flex items-center overflow-hidden rounded-[4px] px-2 text-xs font-semibold"
        :style="{ flexGrow: r.value, flexBasis: 0, background: r.color, color: r.ink }"
        :title="`${r.name}: ${formatVnd(r.value)} đ (${pctText(r.share)})`"
      >
        <span v-if="r.share >= 0.12">{{ pctText(r.share) }}</span>
      </div>
    </div>

    <!-- Chú giải kèm số -->
    <ul class="mt-5 grid gap-2.5">
      <li v-for="r in rows" :key="r.name" class="flex items-center gap-2 text-sm">
        <span class="size-2.5 shrink-0 rounded-full" :style="{ background: r.color }" />
        <span class="flex-1 truncate text-slate-700">{{ r.name }}</span>
        <span class="font-semibold tabular-nums text-slate-900">{{ formatVndShort(r.value) }}</span>
        <span class="w-9 text-right tabular-nums text-slate-500">{{ pctText(r.share) }}</span>
      </li>
    </ul>
  </div>
</template>
