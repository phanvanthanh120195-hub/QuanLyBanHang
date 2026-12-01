<script setup lang="ts">
/** Khung chi tiết mở ra khi bấm 1 dòng ở danh sách hàng hoá. */
import type { ProductDetail, ProductListItem } from '#shared/types/catalog'

const props = defineProps<{ product: ProductListItem }>()
const emit = defineEmits<{ changed: [] }>()
const api = useApi()
const toast = useToast()

const img = computed(() => productImageUrl(props.product))
const minMax = computed(() => {
  const p = props.product
  if (!p.minStock && p.maxStock === null) return null
  return `${formatVnd(p.minStock)} – ${p.maxStock === null ? '∞' : formatVnd(p.maxStock)}`
})
const fields = computed(() => {
  const p = props.product
  return [
    { label: 'Mã hàng', value: p.code },
    { label: 'Mã vạch', value: p.barcode },
    { label: 'Tồn kho', value: `${formatVnd(p.stockQty)} ${p.baseUnit}` },
    { label: 'Định mức tồn', value: minMax.value },
    { label: 'Giá vốn', value: p.costPrice !== undefined ? `${formatVnd(p.costPrice)}đ` : null },
    { label: 'Giá bán', value: `${formatVnd(p.salePrice)}đ / ${p.baseUnit}` },
    { label: 'Thương hiệu', value: p.brand },
    { label: 'Vị trí', value: p.location },
    { label: 'Trọng lượng', value: p.weight },
  ]
})

// Không xoá hàng hoá (hoá đơn, sổ kho cũ còn tham chiếu) → "Ngừng bán" thay cho "Xoá"
const toggling = ref(false)
async function toggleActive() {
  toggling.value = true
  try {
    const d = await api.get<ProductDetail>(`/api/products/${props.product.id}`)
    await api.patch(`/api/products/${props.product.id}`, { isActive: !d.isActive, version: d.version })
    toast.add({ title: d.isActive ? `Đã ngừng bán “${d.name}”` : `Đã bán lại “${d.name}”`, color: 'success' })
    emit('changed')
  } catch { /* useApi đã báo */ } finally { toggling.value = false }
}
</script>

<template>
  <div class="bg-white" data-testid="product-detail">
    <div class="flex gap-4 p-5 sm:gap-5">
      <div class="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-paper sm:size-28">
        <img v-if="img" :src="img" :alt="product.name" class="size-full object-contain" loading="lazy">
        <UIcon v-else name="i-lucide-image" class="size-10 text-slate-300" />
      </div>
      <div class="min-w-0">
        <p class="text-lg font-bold sm:text-xl">{{ product.name }}</p>
        <p class="mt-1 text-sm text-slate-500">Nhóm hàng: <span class="text-slate-700">{{ product.categoryName ?? 'Chưa phân loại' }}</span></p>
        <div class="mt-2 flex flex-wrap gap-1.5">
          <UBadge :color="product.isActive ? 'success' : 'neutral'" variant="subtle">{{ product.isActive ? 'Đang bán' : 'Ngừng bán' }}</UBadge>
          <UBadge v-if="product.isQuickPick" color="warning" variant="subtle" icon="i-lucide-star">Hay bán</UBadge>
          <UBadge v-if="product.trackExpiry" color="info" variant="subtle">Theo dõi hạn sử dụng</UBadge>
          <UBadge v-if="product.unitCount" color="neutral" variant="subtle">+{{ product.unitCount }} đơn vị quy đổi</UBadge>
        </div>
      </div>
    </div>

    <dl class="grid grid-cols-2 gap-x-6 px-5 pb-4 md:grid-cols-4">
      <div v-for="f in fields" :key="f.label" class="border-b border-paper-line py-2.5">
        <dt class="text-xs text-slate-500">{{ f.label }}</dt>
        <dd class="mt-1 truncate" :class="f.value ? 'font-medium' : 'text-slate-400'">{{ f.value ?? 'Chưa có' }}</dd>
      </div>
    </dl>

    <div class="flex flex-wrap items-center gap-2 border-t border-paper-line px-5 py-3">
      <UButton
        :icon="product.isActive ? 'i-lucide-circle-pause' : 'i-lucide-circle-play'" :label="product.isActive ? 'Ngừng bán' : 'Bán lại'"
        :color="product.isActive ? 'error' : 'success'" variant="ghost" :loading="toggling" @click="toggleActive"
      />
      <UButton :to="`/admin/products/${product.id}`" icon="i-lucide-pencil" label="Chỉnh sửa" class="ms-auto" />
    </div>
  </div>
</template>
