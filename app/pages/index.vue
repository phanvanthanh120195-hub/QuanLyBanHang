<script setup lang="ts">
// Trang gốc: chuyển theo vai trò — Người bán → /pos, Chủ → /admin (FE/kien-truc.md §1)
// (route guard đã đảm bảo đã đăng nhập)
const auth = useAuthStore()
await navigateTo(auth.homePath, { replace: true })
</script>

<template>
  <div />
</template>
