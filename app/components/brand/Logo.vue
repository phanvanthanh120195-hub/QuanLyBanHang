<script setup lang="ts">
/** Logo: tiệm nhỏ có mái hiên sọc + tên. `inverted` dùng trên nền tối. */
withDefaults(defineProps<{
  size?: number
  inverted?: boolean
  showText?: boolean
  subtitle?: string
}>(), {
  size: 44,
  inverted: false,
  showText: true,
  subtitle: 'Phần mềm bán hàng',
})
</script>

<template>
  <div class="flex items-center gap-3">
    <svg :width="size" :height="size" viewBox="0 0 40 40" role="img" aria-label="Logo Tạp hoá" class="shrink-0">
      <rect width="40" height="40" rx="11" :fill="inverted ? '#ffffff' : '#0f766e'" />
      <!-- mái hiên -->
      <path d="M6 9h7v6a3.5 3.5 0 0 1-7 0z" fill="#f59e0b" />
      <path d="M13 9h7v6a3.5 3.5 0 0 1-7 0z" :fill="inverted ? '#ccfbf1' : '#ffffff'" />
      <path d="M20 9h7v6a3.5 3.5 0 0 1-7 0z" fill="#f59e0b" />
      <path d="M27 9h7v6a3.5 3.5 0 0 1-7 0z" :fill="inverted ? '#ccfbf1' : '#ffffff'" />
      <!-- thân tiệm, cửa, cửa sổ -->
      <rect x="8.5" y="20" width="23" height="12" rx="1.5" :fill="inverted ? '#0f766e' : '#ffffff'" />
      <rect x="17" y="24" width="6" height="8" rx="1" :fill="inverted ? '#ffffff' : '#0f766e'" />
      <rect x="11" y="23" width="4" height="4" rx="0.8" fill="#fde68a" />
      <rect x="25" y="23" width="4" height="4" rx="0.8" fill="#fde68a" />
    </svg>
    <div v-if="showText" class="leading-tight">
      <p class="text-xl font-extrabold tracking-tight" :class="inverted ? 'text-white' : 'text-brand-800'">Tạp Hoá</p>
      <p class="text-sm" :class="inverted ? 'text-brand-100/80' : 'text-slate-500'">{{ subtitle }}</p>
    </div>
  </div>
</template>
