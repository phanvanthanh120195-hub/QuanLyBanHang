<script setup lang="ts">
/** Nhãn tồn kho có màu: hết / âm (đỏ), sắp hết (vàng), còn hàng (xanh). */
const props = defineProps<{ qty: number; min: number; unit?: string }>()
const state = computed(() => {
  if (props.qty < 0) return { color: 'error' as const, label: `Âm ${formatVnd(-props.qty)}` }
  if (props.qty === 0) return { color: 'error' as const, label: 'Hết hàng' }
  if (props.qty <= props.min) return { color: 'warning' as const, label: `Sắp hết · ${formatVnd(props.qty)}` }
  return { color: 'success' as const, label: formatVnd(props.qty) }
})
</script>

<template>
  <UBadge :color="state.color" variant="subtle" class="money whitespace-nowrap">
    {{ state.label }}<span v-if="unit && qty > 0" class="ms-1 opacity-70">{{ unit }}</span>
  </UBadge>
</template>
