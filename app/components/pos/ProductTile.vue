<script setup lang="ts">
/** Ô sản phẩm trên lưới bán nhanh: chạm = +1 đơn vị gốc; chip đơn vị (thùng…) = +1 đơn vị đó. */
import type { PosProduct, PosUnit } from '~/stores/catalog'

const props = defineProps<{ product: PosProduct; inCart: number }>()
const emit = defineEmits<{ add: [PosUnit | null] }>()
const low = computed(() => props.product.stockQty <= props.product.minStock)
const out = computed(() => props.product.stockQty <= 0)
</script>

<template>
  <div class="relative flex flex-col overflow-hidden rounded-2xl border bg-white transition active:scale-[0.98]" :class="inCart ? 'border-brand-400 ring-2 ring-brand-200' : 'border-paper-line'">
    <button
      type="button" class="flex min-h-24 flex-1 flex-col items-start gap-1 p-3 text-left active:bg-brand-50"
      :aria-label="`Thêm 1 ${product.baseUnit} ${product.name}, ${formatVnd(product.salePrice)} đồng`"
      :data-testid="`tile-${product.id}`" @click="emit('add', null)"
    >
      <span class="line-clamp-2 pe-6 text-[15px] font-semibold leading-snug">{{ product.name }}</span>
      <span class="money mt-auto text-lg font-extrabold text-brand-800">{{ formatVnd(product.salePrice) }}</span>
      <span class="text-xs" :class="out ? 'font-semibold text-red-600' : low ? 'font-semibold text-amber-700' : 'text-slate-400'">
        {{ out ? (product.stockQty < 0 ? `Âm ${-product.stockQty}` : 'Hết hàng') : `Tồn ${formatVnd(product.stockQty)} ${product.baseUnit}` }}
      </span>
    </button>
    <div v-if="product.units.length" class="flex border-t border-paper-line">
      <button
        v-for="u in product.units" :key="u.id" type="button"
        class="flex-1 px-1 py-2 text-xs font-semibold text-brand-700 active:bg-brand-50 [&:not(:first-child)]:border-l [&:not(:first-child)]:border-paper-line"
        :aria-label="`Thêm 1 ${u.unitName} ${product.name}, ${formatVnd(u.salePrice!)} đồng`" @click="emit('add', u)"
      >
        +{{ u.unitName }} <span class="money font-normal text-slate-500">{{ formatVndShort(u.salePrice!) }}</span>
      </button>
    </div>
    <span v-if="inCart" class="absolute right-2 top-2 flex min-w-6 items-center justify-center rounded-full bg-brand-700 px-1.5 text-xs font-bold text-white">{{ inCart }}</span>
  </div>
</template>
