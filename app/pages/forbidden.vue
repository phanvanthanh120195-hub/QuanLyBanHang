<script setup lang="ts">
definePageMeta({ layout: 'blank', public: true })
useHead({ title: 'Không có quyền · Tạp hoá' })
const auth = useAuthStore()
</script>

<template>
  <div class="w-full max-w-sm rounded-3xl border border-paper-line bg-white p-8 text-center shadow-sm">
    <span class="mx-auto flex size-16 items-center justify-center rounded-2xl bg-red-50 ring-1 ring-red-100">
      <UIcon name="i-lucide-shield-x" class="size-8 text-red-600" />
    </span>
    <h1 class="mt-5 text-2xl font-extrabold tracking-tight">Không có quyền</h1>
    <p class="mt-2 text-slate-500">Tài khoản của bạn không được mở trang này. Cần quyền thì nhờ Chủ tiệm cấp.</p>
    <UButton
      :to="auth.user ? auth.homePath : '/login'" label="Về trang chính" icon="i-lucide-house"
      size="xl" block class="mt-6 h-12 font-semibold" :ui="{ base: 'justify-center' }"
    />
  </div>
</template>
