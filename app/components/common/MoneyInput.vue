<script setup lang="ts">
/**
 * Ô nhập tiền VNĐ (FE/kien-truc.md §5): chỉ nhận chữ số, hiển thị "15.000", trả về số NGUYÊN (hoặc null).
 * Không bao giờ ra số lẻ — đúng BR01.
 */
const model = defineModel<number | null | undefined>()
withDefaults(defineProps<{ placeholder?: string; size?: 'md' | 'lg' | 'xl'; max?: number; disabled?: boolean }>(), {
  placeholder: '0', size: 'xl', max: 100_000_000, disabled: false,
})

const text = ref(model.value != null ? formatVnd(model.value) : '')
watch(model, (v) => {
  const cur = text.value.replace(/\D/g, '')
  if ((v ?? null) !== (cur === '' ? null : Number(cur))) text.value = v != null ? formatVnd(v) : ''
})

function onInput(raw: string) {
  const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12)
  const n = digits === '' ? null : Number(digits)
  text.value = n == null ? '' : formatVnd(n)
  model.value = n
}
</script>

<template>
  <UInput
    :model-value="text" inputmode="numeric" autocomplete="off" :placeholder="placeholder" :size="size" :disabled="disabled"
    class="w-full" :ui="{ base: 'bg-white money text-right pe-9', trailing: 'pe-3' }"
    @update:model-value="v => onInput(String(v ?? ''))"
  >
    <template #trailing>
      <span class="text-sm text-slate-400">đ</span>
    </template>
  </UInput>
</template>
