<script setup lang="ts">
/** Các dòng phiếu nhập — FE/quan-tri.md §3.1 */
import type { ProductDetail, ProductListItem } from '#shared/types/catalog'

export interface PurchaseLineState {
  key: string
  product: ProductDetail
  unitId: number | null
  quantity: number
  unitCost: number | null
  costTouched: boolean           // người dùng đã tự sửa giá → không tự gợi ý đè lên
  expiryDate: string | null
}

const lines = defineModel<PurchaseLineState[]>({ required: true })
defineProps<{ errors?: Record<string, string> }>()
const api = useApi()
const toast = useToast()
const adding = ref(false)

const unitsOf = (p: ProductDetail) => [
  { label: `${p.baseUnit} (lẻ)`, value: null as number | null, factor: 1, name: p.baseUnit },
  ...p.units.map(u => ({ label: `${u.unitName} (${u.factor} ${p.baseUnit})`, value: u.id as number | null, factor: u.factor, name: u.unitName })),
]
const factorOf = (l: PurchaseLineState) => unitsOf(l.product).find(u => u.value === l.unitId)?.factor ?? 1
const unitNameOf = (l: PurchaseLineState) => unitsOf(l.product).find(u => u.value === l.unitId)?.name ?? l.product.baseUnit

/** Giá gợi ý: lần nhập trước (cùng đơn vị) → giá vốn × hệ số */
function suggestCost(p: ProductDetail, unitId: number | null): number | null {
  const unit = unitsOf(p).find(u => u.value === unitId)!
  if (p.lastPurchase && p.lastPurchase.unitName === unit.name) return p.lastPurchase.unitCost
  if (p.costPrice) return p.costPrice * unit.factor
  return null
}

async function addProduct(item: ProductListItem, typed: string) {
  adding.value = true
  try {
    const p = await api.get<ProductDetail>(`/api/products/${item.id}`)
    // Quét mã vạch thùng → chọn đúng đơn vị thùng; không thì lấy đơn vị lớn nhất
    const scanned = p.units.find(u => u.barcode && u.barcode === typed)
    const largest = [...p.units].sort((a, b) => b.factor - a.factor)[0]
    const unitId = scanned?.id ?? (p.barcode === typed ? null : largest?.id ?? null)

    const same = lines.value.find(l => l.product.id === p.id && l.unitId === unitId)
    if (same) {
      same.quantity += 1
      toast.add({ title: `${p.name}: +1 ${unitNameOf(same)}`, color: 'info' })
      return
    }
    lines.value.push({
      key: `${p.id}-${unitId}-${Date.now()}`, product: p, unitId, quantity: 1,
      unitCost: suggestCost(p, unitId), costTouched: false, expiryDate: null,
    })
  } catch { /* useApi đã báo */ } finally { adding.value = false }
}

function onUnitChange(l: PurchaseLineState, unitId: number | null) {
  l.unitId = unitId
  if (!l.costTouched) l.unitCost = suggestCost(l.product, unitId)
}
function remove(i: number) { lines.value.splice(i, 1) }
const lineTotal = (l: PurchaseLineState) => (l.unitCost ?? 0) * (l.quantity || 0)
</script>

<template>
  <div class="space-y-3">
    <AdminProductPicker @select="addProduct" />
    <p v-if="adding" class="flex items-center gap-2 text-sm text-slate-500"><UIcon name="i-lucide-loader-circle" class="animate-spin" />Đang thêm…</p>

    <p v-if="!lines.length" class="rounded-2xl border border-dashed border-paper-line bg-paper px-4 py-8 text-center text-slate-500">
      <UIcon name="i-lucide-package-search" class="mx-auto mb-2 block size-8 text-slate-400" />
      Tìm hoặc quét mã vạch để thêm hàng vào phiếu
    </p>

    <div
      v-for="(l, i) in lines" :key="l.key" class="rounded-2xl border bg-white p-4"
      :class="Object.keys(errors ?? {}).some(k => k.startsWith(`lines.${i}.`)) ? 'border-red-300' : 'border-paper-line'"
      :data-testid="`line-${i}`"
    >
      <div class="mb-3 flex items-start justify-between gap-2">
        <div class="min-w-0">
          <p class="truncate font-semibold">{{ l.product.name }}</p>
          <p class="text-xs text-slate-500">
            Tồn {{ formatVnd(l.product.stockQty) }} {{ l.product.baseUnit }}
            <template v-if="l.product.costPrice"> · giá vốn {{ formatVnd(l.product.costPrice) }}đ/{{ l.product.baseUnit }}</template>
            <template v-if="l.product.lastPurchase"> · lần trước {{ formatVnd(l.product.lastPurchase.unitCost) }}đ/{{ l.product.lastPurchase.unitName }}</template>
          </p>
        </div>
        <UButton icon="i-lucide-trash-2" color="error" variant="ghost" :aria-label="`Bỏ ${l.product.name}`" @click="remove(i)" />
      </div>

      <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
        <UFormField label="Đơn vị" :error="errors?.[`lines.${i}.unitId`]">
          <USelect :model-value="l.unitId" :items="unitsOf(l.product)" size="lg" class="w-full" @update:model-value="v => onUnitChange(l, v as number | null)" />
        </UFormField>
        <UFormField label="Số lượng" :error="errors?.[`lines.${i}.quantity`]">
          <UInputNumber v-model="l.quantity" :min="1" :max="100000" size="lg" class="w-full" />
        </UFormField>
        <UFormField :label="`Giá 1 ${unitNameOf(l)}`" :error="errors?.[`lines.${i}.unitCost`]" class="col-span-2 md:col-span-1">
          <CommonMoneyInput v-model="l.unitCost" size="lg" @update:model-value="l.costTouched = true" />
        </UFormField>
        <div class="col-span-2 flex flex-col justify-end md:col-span-1">
          <p class="text-sm text-slate-500">Thành tiền</p>
          <p class="money text-lg font-bold">{{ formatVnd(lineTotal(l)) }}đ</p>
        </div>
      </div>

      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span class="flex items-center gap-1.5 text-brand-700">
          <UIcon name="i-lucide-arrow-right-left" class="size-4" />
          {{ l.quantity || 0 }} {{ unitNameOf(l) }} = <b>{{ formatVnd((l.quantity || 0) * factorOf(l)) }} {{ l.product.baseUnit }}</b>
          <template v-if="factorOf(l) > 1 && l.unitCost"> · {{ formatVnd(Math.round(l.unitCost / factorOf(l))) }}đ/{{ l.product.baseUnit }}</template>
        </span>
        <label v-if="l.product.trackExpiry" class="flex items-center gap-2">
          <span class="text-slate-600">Hạn dùng</span>
          <input v-model="l.expiryDate" type="date" class="rounded-lg border border-slate-300 px-2 py-1 text-sm" :aria-label="`Hạn dùng ${l.product.name}`">
        </label>
      </div>
    </div>
  </div>
</template>
