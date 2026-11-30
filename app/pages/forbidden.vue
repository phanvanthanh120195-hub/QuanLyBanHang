<script setup lang="ts">
definePageMeta({ layout: 'blank', public: true })
const auth = useAuthStore()
</script>

<template>
  <UCard class="w-full max-w-sm text-center" :ui="{ root: 'rounded-3xl bg-white/70 ring-white/70 backdrop-blur-xl shadow-xl shadow-sky-950/20' }">
    <div class="space-y-4">
      <UIcon name="i-lucide-shield-x" class="size-12 text-red-600" />
      <h1 class="text-xl font-bold">Không có quyền</h1>
      <p class="text-slate-500">Tài khoản của bạn không được mở trang này.</p>
      <UButton :to="auth.user ? auth.homePath : '/login'" label="Về trang chính" size="lg" block />
    </div>
  </UCard>
</template>
