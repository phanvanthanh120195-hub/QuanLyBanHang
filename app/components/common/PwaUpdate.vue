<script setup lang="ts">
/**
 * Có bản cập nhật app → hỏi người dùng (FE/pwa-giao-dien.md §1).
 * Giỏ đang có hàng thì chờ thanh toán xong mới hiện, để không tải lại giữa đơn.
 */
const { $pwa } = useNuxtApp()
const cart = useCartStore()
const show = computed(() => !!$pwa?.needRefresh && cart.isEmpty)
</script>

<template>
  <div
    v-if="show" role="status"
    class="fixed inset-x-3 bottom-24 z-[90] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 p-3 pl-4 text-white shadow-xl md:bottom-6"
  >
    <UIcon name="i-lucide-sparkles" class="size-5 shrink-0 text-awning-soft" />
    <span class="flex-1 text-sm">Có bản cập nhật mới</span>
    <UButton label="Tải lại" size="sm" class="bg-awning font-bold text-amber-950 hover:bg-amber-400" @click="$pwa?.updateServiceWorker()" />
  </div>
</template>
