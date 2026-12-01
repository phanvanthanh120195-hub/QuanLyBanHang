<script setup lang="ts">
// Trang cũ → trang Báo cáo mới (giữ ?date= để link/đánh dấu cũ vẫn dùng được)
definePageMeta({
  layout: 'admin',
  roles: ['owner'],
  redirect: to => ({ path: '/admin/reports', query: typeof to.query.date === 'string' ? { date: to.query.date } : {} }),
})
</script>

<template>
  <div />
</template>
