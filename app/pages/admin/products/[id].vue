<script setup lang="ts">
import type { ProductDetail } from '#shared/types/catalog'

definePageMeta({ layout: 'admin', roles: ['owner'], focus: true })

const route = useRoute()
const api = useApi()
const id = computed(() => Number(route.params.id))
const { data: product, status, error, refresh } = await useAsyncData(
  `product-${id.value}`, () => api.get<ProductDetail>(`/api/products/${id.value}`), { server: false },
)
useHead({ title: () => `${product.value?.name ?? 'Sửa hàng hoá'} · Tạp hoá` })

// Form khởi tạo lại sau khi lưu (version mới)
const formKey = ref(0)
function onSaved(p: ProductDetail) {
  product.value = p
  formKey.value++
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <UButton to="/admin/products" icon="i-lucide-arrow-left" label="Hàng hoá" color="neutral" variant="link" class="mb-2 -ms-2.5" />

    <div v-if="status === 'pending' && !product" class="space-y-4">
      <USkeleton class="h-12 w-2/3" />
      <USkeleton v-for="i in 3" :key="i" class="h-48 w-full rounded-3xl" />
    </div>

    <div v-else-if="error" class="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
      <p class="font-semibold text-red-800">{{ error.statusCode === 404 ? 'Không có sản phẩm này' : 'Không tải được sản phẩm' }}</p>
      <UButton label="Thử lại" icon="i-lucide-refresh-cw" color="error" variant="outline" class="mt-3" @click="refresh()" />
    </div>

    <template v-else-if="product">
      <CommonPageHeader :title="product.name" :description="`${product.code}${product.categoryName ? ' · ' + product.categoryName : ''}`" icon="i-lucide-package" />
      <div v-if="product.lastPurchase" class="mb-5 flex items-center gap-3 rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
        <UIcon name="i-lucide-truck" class="size-5 shrink-0" />
        Lần nhập gần nhất: {{ formatVnd(product.lastPurchase.unitCost) }}đ / {{ product.lastPurchase.unitName }} · {{ formatDateTime(product.lastPurchase.receivedAt) }}
      </div>
      <AdminProductForm :key="formKey" :product="product" @saved="onSaved" />
    </template>
  </div>
</template>
