<script setup lang="ts">
// Khung màn hình bán hàng. Đầy đủ ở M4 (FE/ban-hang-pos.md).
definePageMeta({ layout: 'pos', roles: ['owner', 'seller'] })
const auth = useAuthStore()
</script>

<template>
  <header class="flex items-center justify-between border-b border-slate-200 px-4 py-2">
    <span class="text-lg font-bold text-brand-700">Bán hàng</span>
    <div class="flex items-center gap-1">
      <span class="mr-1 max-w-32 truncate text-sm text-slate-600" data-testid="current-user">{{ auth.user?.displayName }}</span>
      <UButton v-if="auth.isOwner" to="/admin" icon="i-lucide-layout-dashboard" aria-label="Quản lý" color="neutral" variant="ghost" />
      <UButton icon="i-lucide-log-out" aria-label="Đăng xuất" color="neutral" variant="ghost" @click="auth.logout()" />
    </div>
  </header>
  <div class="flex flex-1 items-center justify-center p-6 text-center text-slate-500">
    Màn hình bán hàng sẽ có ở bước M4.
  </div>
  <footer class="border-t border-slate-200 p-4">
    <div class="money flex justify-between text-2xl font-bold">
      <span>TỔNG</span><span>{{ formatVnd(0) }}</span>
    </div>
  </footer>
</template>
