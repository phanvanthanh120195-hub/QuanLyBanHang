<script setup lang="ts">
/** Tiêu đề trang thống nhất cho mọi menu quản trị. */
defineProps<{
  title: string
  description?: string
  icon?: string
}>()
</script>

<template>
  <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div class="flex min-w-0 items-center gap-3">
      <span v-if="icon" class="hidden size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-700 sm:flex">
        <UIcon :name="icon" class="size-6" />
      </span>
      <div class="min-w-0">
        <h1 class="text-2xl font-extrabold tracking-tight text-slate-900 md:text-3xl">{{ title }}</h1>
        <p v-if="description" class="mt-0.5 text-slate-500">{{ description }}</p>
      </div>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>
