<script setup lang="ts">
/** Ô "sắp có" cho menu chưa làm tới (làm lần lượt từng menu). */
defineProps<{ milestone: string; description?: string }>()
</script>

<template>
  <div class="flex flex-col items-center rounded-3xl border-2 border-dashed border-paper-line bg-white/60 px-6 py-14 text-center">
    <span class="flex size-16 items-center justify-center rounded-2xl bg-awning-soft/60 text-amber-800">
      <UIcon name="i-lucide-hammer" class="size-8" />
    </span>
    <p class="mt-4 text-lg font-bold">Đang làm — bước {{ milestone }}</p>
    <p v-if="description" class="mt-1 max-w-md text-slate-500">{{ description }}</p>
  </div>
</template>
