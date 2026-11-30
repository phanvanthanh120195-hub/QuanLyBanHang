<script setup lang="ts">
/**
 * Mái hiên sọc mép lượn sóng — hình ảnh quen thuộc trước cửa tiệm tạp hoá.
 * Vẽ bằng SVG pattern nên co giãn theo mọi chiều rộng mà không méo.
 */
const props = withDefaults(defineProps<{
  /** Màu sọc chính */
  color?: string
  /** Màu sọc xen kẽ */
  alt?: string
  /** Bề rộng 1 sọc (px) */
  size?: number
}>(), {
  color: 'var(--color-awning)',
  alt: '#ffffff',
  size: 22,
})

const id = `awning-${useId()}`
const h = computed(() => props.size * 1.25)           // thân sọc 0.75 + nửa vòng tròn 0.5
const body = computed(() => props.size * 0.75)
const r = computed(() => props.size / 2)
const stripe = (x: number) => `M${x} 0H${x + props.size}V${body.value}A${r.value} ${r.value} 0 0 1 ${x} ${body.value}Z`
</script>

<template>
  <svg class="block w-full" :height="h" aria-hidden="true" focusable="false">
    <defs>
      <pattern :id="id" :width="size * 2" :height="h" patternUnits="userSpaceOnUse">
        <path :d="stripe(0)" :style="{ fill: color }" />
        <path :d="stripe(size)" :style="{ fill: alt }" />
      </pattern>
    </defs>
    <rect width="100%" :height="h" :fill="`url(#${id})`" />
  </svg>
</template>
