<script setup lang="ts">
/**
 * Ô chọn sản phẩm: gõ tên (không dấu) / mã / quét mã vạch → chọn. Dùng cho phiếu nhập, kiểm kho…
 * Quét mã vạch (máy quét gõ nhanh + Enter) khớp đúng 1 sản phẩm → tự chọn luôn.
 */
import type { Paged, ProductListItem } from '#shared/types/catalog'

const emit = defineEmits<{ select: [ProductListItem, string] }>()
withDefaults(defineProps<{ placeholder?: string }>(), { placeholder: 'Tìm hàng: gõ tên, mã hoặc quét mã vạch…' })

const api = useApi()
const term = ref('')
const items = ref<ProductListItem[]>([])
const open = ref(false)
const loading = ref(false)
const active = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0

async function search(q: string) {
  const my = ++seq
  loading.value = true
  try {
    const res = await api.get<Paged<ProductListItem>>('/api/products', { search: q, pageSize: 8 })
    if (my !== seq) return
    items.value = res.items
    active.value = 0
    open.value = true
  } catch { /* useApi đã báo lỗi */ } finally { if (my === seq) loading.value = false }
}

watch(term, (v) => {
  clearTimeout(timer)
  if (!v.trim()) { items.value = []; open.value = false; return }
  timer = setTimeout(() => search(v.trim()), 250)
})

function pick(p: ProductListItem) {
  emit('select', p, term.value.trim())
  term.value = ''
  items.value = []
  open.value = false
}

async function onEnter() {
  const q = term.value.trim()
  if (!q) return
  clearTimeout(timer)
  if (!open.value || loading.value) await search(q)
  const list = items.value
  // Mã vạch / mã hàng khớp chính xác → chọn luôn
  const exact = list.find(p => p.barcode === q || p.code.toLowerCase() === q.toLowerCase())
  if (exact) return pick(exact)
  if (list.length === 1 || (list.length && open.value)) pick(list[Math.min(active.value, list.length - 1)]!)
}

// Đóng danh sách sau khi rời ô (chờ để kịp nhận cú bấm chọn)
function onBlur() { setTimeout(() => { open.value = false }, 150) }

function move(d: number) {
  if (!items.value.length) return
  active.value = (active.value + d + items.value.length) % items.value.length
}
</script>

<template>
  <div class="relative">
    <UInput
      v-model="term" :placeholder="placeholder" icon="i-lucide-search" size="xl" class="w-full" :loading="loading"
      :ui="{ base: 'bg-white' }" autocomplete="off" aria-label="Tìm sản phẩm" role="combobox" :aria-expanded="open"
      @keydown.enter.prevent="onEnter" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)"
      @keydown.esc="open = false" @blur="onBlur" @focus="items.length && (open = true)"
    >
      <template #trailing>
        <UIcon name="i-lucide-scan-barcode" class="size-5 text-slate-400" />
      </template>
    </UInput>

    <div
      v-if="open" class="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-2xl border border-paper-line bg-white shadow-xl"
      role="listbox"
    >
      <p v-if="!items.length" class="px-4 py-3 text-sm text-slate-500">
        Không tìm thấy “{{ term }}”. <NuxtLink to="/admin/products/new" class="font-semibold text-brand-700 underline">Thêm hàng mới</NuxtLink>
      </p>
      <button
        v-for="(p, i) in items" :key="p.id" type="button" role="option" :aria-selected="i === active"
        class="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-brand-50"
        :class="{ 'bg-brand-50': i === active, 'opacity-50': !p.isActive }"
        @mousedown.prevent="pick(p)"
      >
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold">{{ p.name }}</span>
          <span class="block truncate text-xs text-slate-500">{{ p.code }}<template v-if="p.unitCount"> · +{{ p.unitCount }} đơn vị</template><template v-if="!p.isActive"> · ngừng bán</template></span>
        </span>
        <CommonStockBadge :qty="p.stockQty" :min="p.minStock" :unit="p.baseUnit" />
      </button>
    </div>
  </div>
</template>
