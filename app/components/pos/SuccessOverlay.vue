<script setup lang="ts">
/** Màn hình "✓ HD000123 · Thối lại …" to, rõ — tự đóng sau 3 giây hoặc chạm để đóng. */
import type { SaleCreated } from '#shared/types/sale'

const props = defineProps<{ sale: SaleCreated; method: 'cash' | 'transfer' }>()
const emit = defineEmits<{ close: [] }>()
let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => { timer = setTimeout(() => emit('close'), 3000) })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <button
    type="button" class="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-brand-800/95 p-6 text-center text-white backdrop-blur-sm"
    data-testid="sale-success" aria-live="assertive" @click="emit('close')"
  >
    <span class="flex size-24 items-center justify-center rounded-full bg-white/15 ring-8 ring-white/10">
      <UIcon name="i-lucide-check" class="size-14" />
    </span>
    <p class="text-lg font-semibold text-brand-100">Đã thanh toán · {{ props.sale.code }}</p>
    <template v-if="props.method === 'cash' && props.sale.changeGiven > 0">
      <p class="text-xl text-awning-soft">Thối lại</p>
      <p class="money text-6xl font-extrabold">{{ formatVnd(props.sale.changeGiven) }}<span class="text-3xl">đ</span></p>
    </template>
    <p v-else class="money text-5xl font-extrabold">{{ formatVnd(props.sale.total) }}<span class="text-2xl">đ</span></p>
    <p class="mt-6 text-sm text-brand-100/70">Chạm để bán đơn tiếp</p>
  </button>
</template>
