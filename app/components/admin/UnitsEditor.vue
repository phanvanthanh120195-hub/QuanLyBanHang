<script setup lang="ts">
/**
 * Đơn vị quy đổi (lon ↔ lốc ↔ thùng) — FE/quan-tri.md §2.2.
 * Mỗi dòng: tên đơn vị, số đơn vị gốc, mã vạch, giá bán (để trống = chỉ dùng khi nhập hàng).
 */
import { PACK_UNITS, type UnitInput } from '#shared/schemas/catalog'

const units = defineModel<UnitInput[]>({ required: true })
const props = defineProps<{ baseUnit: string; salePrice: number | null | undefined }>()

function add() {
  const used = new Set(units.value.map(u => u.unitName))
  const name = PACK_UNITS.find(n => !used.has(n)) ?? ''
  units.value.push({ unitName: name, factor: name === 'lốc' ? 6 : 24, barcode: null, salePrice: null })
}
function remove(i: number) { units.value.splice(i, 1) }

/** So giá thùng với giá lẻ cộng lại */
function compare(u: UnitInput) {
  if (!props.salePrice || !u.factor || u.salePrice == null) return null
  const retail = props.salePrice * u.factor
  return { retail, diff: retail - u.salePrice }
}
</script>

<template>
  <div class="space-y-3">
    <p v-if="!units.length" class="rounded-2xl border border-dashed border-paper-line bg-paper px-4 py-5 text-center text-sm text-slate-500">
      Chưa có đơn vị quy đổi. Thêm nếu nhập hàng theo thùng/lốc hoặc bán nguyên thùng.
    </p>

    <div v-for="(u, i) in units" :key="u.id ?? `new-${i}`" class="rounded-2xl border border-paper-line bg-paper/60 p-4" :data-testid="`unit-${i}`">
      <div class="mb-3 flex items-center justify-between">
        <p class="font-semibold text-slate-700">
          1 <span class="text-brand-700">{{ u.unitName || '…' }}</span> = {{ u.factor || '…' }} {{ baseUnit || 'đơn vị gốc' }}
        </p>
        <UButton icon="i-lucide-trash-2" color="error" variant="ghost" :aria-label="`Bỏ đơn vị ${u.unitName}`" @click="remove(i)" />
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <UFormField label="Tên đơn vị" :name="`units.${i}.unitName`">
          <UInput v-model="u.unitName" :list="`pack-units-${i}`" placeholder="thùng" size="lg" class="w-full" :ui="{ base: 'bg-white' }" />
          <datalist :id="`pack-units-${i}`"><option v-for="n in PACK_UNITS" :key="n" :value="n" /></datalist>
        </UFormField>
        <UFormField :label="`Số ${baseUnit || 'đơn vị gốc'} / ${u.unitName || 'đơn vị'}`" :name="`units.${i}.factor`">
          <UInputNumber v-model="u.factor" :min="2" :max="1000" size="lg" class="w-full" :ui="{ base: 'bg-white' }" />
        </UFormField>
        <UFormField label="Giá bán nguyên đơn vị" :name="`units.${i}.salePrice`" help="Để trống nếu chỉ dùng khi nhập hàng">
          <CommonMoneyInput v-model="u.salePrice" size="lg" placeholder="Không bán lẻ theo đơn vị này" />
        </UFormField>
        <UFormField label="Mã vạch (in trên thùng)" :name="`units.${i}.barcode`">
          <UInput v-model="u.barcode as string" inputmode="numeric" placeholder="Không bắt buộc" size="lg" class="w-full" :ui="{ base: 'bg-white' }" />
        </UFormField>
      </div>
      <p v-if="compare(u)" class="mt-3 flex items-center gap-1.5 text-sm" :class="compare(u)!.diff > 0 ? 'text-brand-700' : 'text-amber-700'">
        <UIcon name="i-lucide-calculator" class="size-4" />
        Lẻ: {{ u.factor }} × {{ formatVnd(salePrice!) }} = {{ formatVnd(compare(u)!.retail) }}đ
        <template v-if="compare(u)!.diff > 0">— mua nguyên {{ u.unitName }} rẻ hơn {{ formatVnd(compare(u)!.diff) }}đ</template>
        <template v-else-if="compare(u)!.diff < 0">— giá {{ u.unitName }} đang CAO hơn mua lẻ {{ formatVnd(-compare(u)!.diff) }}đ</template>
      </p>
    </div>

    <UButton
      v-if="units.length < 5" icon="i-lucide-plus" label="Thêm đơn vị quy đổi" color="neutral" variant="outline"
      size="lg" block class="border-dashed" @click="add"
    />
  </div>
</template>
