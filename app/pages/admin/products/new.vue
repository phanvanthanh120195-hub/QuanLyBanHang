<script setup lang="ts">
import type { ProductDetail } from '#shared/types/catalog'

definePageMeta({ layout: 'admin', roles: ['owner'], focus: true })
useHead({ title: 'Thêm hàng hoá · Tạp hoá' })

function onSaved(p: ProductDetail) {
  navigateTo(`/admin/products/${p.id}`, { replace: true })
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <UButton to="/admin/products" icon="i-lucide-arrow-left" label="Hàng hoá" color="neutral" variant="link" class="mb-2 -ms-2.5" />
    <CommonPageHeader title="Thêm hàng hoá" description="Tên, giá bán, quy cách thùng/lốc" icon="i-lucide-package-plus" />
    <AdminProductForm @saved="onSaved" />
  </div>
</template>
