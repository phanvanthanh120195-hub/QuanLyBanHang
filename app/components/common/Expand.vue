<script setup lang="ts">
/**
 * Khối mở/đóng mượt theo chiều cao. Gắn vào trang → mở ra; `closing` = true → thu lại rồi phát `closed`
 * (cha mới gỡ khỏi trang). Tôn trọng "giảm chuyển động" của hệ điều hành.
 */
const props = defineProps<{ closing?: boolean }>()
const emit = defineEmits<{ closed: [] }>()
const el = useTemplateRef<HTMLElement>('el')
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const EASE = 'cubic-bezier(0.2, 0, 0, 1)'

onMounted(() => {
  const e = el.value
  if (!e || reduced()) return
  e.animate([{ height: '0px', opacity: 0 }, { height: `${e.scrollHeight}px`, opacity: 1 }], { duration: 220, easing: EASE })
})

watch(() => props.closing, (closing) => {
  const e = el.value
  if (!closing) return
  if (!e || reduced()) return emit('closed')
  // Thu lại: tăng/giảm tốc đều 2 đầu → nội dung bên dưới trượt lên êm, không vọt ở khung đầu
  const a = e.animate([{ height: `${e.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 240, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' })
  a.onfinish = () => emit('closed')
  a.oncancel = () => emit('closed')
})
</script>

<template>
  <div ref="el" class="overflow-hidden"><slot /></div>
</template>
