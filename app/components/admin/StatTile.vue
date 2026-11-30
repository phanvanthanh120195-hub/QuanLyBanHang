<script setup lang="ts">
/**
 * Thẻ chỉ số: nhãn · giá trị · mô tả · thay đổi so với kỳ trước (tuỳ chọn).
 * Màu của delta = hướng × "tăng là tốt hay xấu"; luôn kèm mũi tên + chữ, không chỉ dựa vào màu.
 */
const props = defineProps<{
  icon: string
  value: string
  label: string
  sub?: string
  delta?: { text: string; direction: 'up' | 'down'; good: boolean }
  status?: 'warning' | 'critical'
  to?: string
}>()

const deltaClass = computed(() => props.delta?.good
  ? 'bg-emerald-100/80 text-emerald-800'
  : 'bg-rose-100/80 text-rose-800')
</script>

<template>
  <component
    :is="to ? resolveComponent('NuxtLink') : 'div'" :to="to"
    class="glass-card flex flex-col p-5 transition"
    :class="{ 'hover:bg-white/70': to }"
  >
    <div class="mb-5 flex items-start justify-between">
      <span
        class="flex size-11 items-center justify-center rounded-full bg-white shadow-sm"
        :class="status === 'warning' ? 'text-amber-600' : status === 'critical' ? 'text-rose-600' : 'text-slate-700'"
      >
        <UIcon :name="icon" class="size-5" />
      </span>
      <span v-if="delta" class="flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium" :class="deltaClass">
        <UIcon :name="delta.direction === 'up' ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'" class="size-4" />
        {{ delta.text }}
      </span>
      <span v-else-if="status === 'warning'" class="rounded-full bg-amber-100/80 px-2.5 py-1 text-sm font-medium text-amber-800">Cần xử lý</span>
    </div>
    <p class="text-3xl font-semibold tracking-tight md:text-[2rem]">{{ value }}</p>
    <p class="mt-1 font-medium text-slate-800">{{ label }}</p>
    <p v-if="sub" class="mt-0.5 text-sm text-slate-500">{{ sub }}</p>
  </component>
</template>
