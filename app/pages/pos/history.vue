<script setup lang="ts">
/** Hoá đơn hôm nay (của mình) — FE/ban-hang-pos.md §8. Người bán không huỷ được. */
import type { SaleDetail, SalePage } from '#shared/types/sale'

definePageMeta({ layout: 'pos', roles: ['owner', 'seller'] })
useHead({ title: 'Hoá đơn hôm nay · Tạp hoá' })

const api = useApi()
const auth = useAuthStore()
const { data, status, refresh } = await useAsyncData('pos-history', () => api.get<SalePage>('/api/sales', { pageSize: 100 }), { server: false })
const detail = ref<SaleDetail | null>(null)
async function open(id: number) { detail.value = await api.get<SaleDetail>(`/api/sales/${id}`) }
</script>

<template>
  <header class="bg-brand-900 text-white">
    <div class="flex items-center gap-2 px-3 py-2.5">
      <UButton to="/pos" icon="i-lucide-arrow-left" color="neutral" variant="ghost" class="text-white hover:bg-white/10" aria-label="Về bán hàng" />
      <p class="flex-1 text-lg font-bold">Hoá đơn hôm nay</p>
      <UButton icon="i-lucide-refresh-cw" color="neutral" variant="ghost" class="text-white hover:bg-white/10" aria-label="Tải lại" :loading="status === 'pending'" @click="refresh()" />
    </div>
    <BrandAwning :size="10" />
  </header>

  <div class="flex-1 overflow-y-auto bg-paper p-3">
    <div v-if="data" class="mb-3 grid grid-cols-3 gap-2">
      <div class="rounded-2xl bg-white p-3 text-center"><p class="text-xs text-slate-500">Số đơn</p><p class="text-xl font-extrabold">{{ data.summary.count }}</p></div>
      <div class="rounded-2xl bg-white p-3 text-center"><p class="text-xs text-slate-500">Tiền mặt</p><p class="money text-xl font-extrabold">{{ formatVndShort(data.summary.cash) }}</p></div>
      <div class="rounded-2xl bg-white p-3 text-center"><p class="text-xs text-slate-500">Chuyển khoản</p><p class="money text-xl font-extrabold">{{ formatVndShort(data.summary.transfer) }}</p></div>
    </div>
    <p v-if="!auth.isOwner" class="mb-2 text-xs text-slate-500">Chỉ hiện hoá đơn bạn bán. Cần huỷ đơn thì nhờ Chủ tiệm.</p>

    <div v-if="status === 'pending' && !data" class="space-y-2"><USkeleton v-for="i in 5" :key="i" class="h-16 rounded-2xl" /></div>
    <p v-else-if="!data?.items.length" class="py-16 text-center text-slate-500">Chưa có hoá đơn nào hôm nay</p>
    <ul v-else class="space-y-2">
      <li v-for="s in data.items" :key="s.id">
        <button type="button" class="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left active:bg-brand-50" :class="{ 'opacity-60': s.status === 'cancelled' }" @click="open(s.id)">
          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-2 font-semibold"><span :class="{ 'line-through': s.status === 'cancelled' }">{{ s.code }}</span><UBadge v-if="s.status === 'cancelled'" color="error" variant="subtle" size="sm">Đã huỷ</UBadge></span>
            <span class="block text-sm text-slate-500">{{ formatTime(s.createdAt) }} · {{ s.itemCount }} món · {{ s.transferAmount ? 'Chuyển khoản' : 'Tiền mặt' }}<template v-if="auth.isOwner && s.createdByName"> · {{ s.createdByName }}</template></span>
          </span>
          <span class="money text-lg font-bold">{{ formatVnd(s.total) }}đ</span>
        </button>
      </li>
    </ul>
  </div>

  <UModal :open="!!detail" :title="detail ? `Hoá đơn ${detail.code}` : ''" :description="detail ? formatDateTime(detail.createdAt) : ''" @update:open="v => { if (!v) detail = null }">
    <template #body>
      <div v-if="detail" class="space-y-3">
        <ul class="divide-y divide-paper-line">
          <li v-for="l in detail.lines" :key="l.id" class="flex justify-between gap-3 py-2">
            <span>{{ l.productName }} <span class="text-slate-500">× {{ l.quantity }} {{ l.unitName }}</span></span>
            <span class="money font-semibold">{{ formatVnd(l.lineTotal) }}</span>
          </li>
        </ul>
        <p class="money flex justify-between border-t border-paper-line pt-2 text-lg font-extrabold"><span>Tổng</span><span>{{ formatVnd(detail.total) }}đ</span></p>
        <p v-if="detail.cashReceived" class="money flex justify-between text-sm text-slate-600"><span>Khách đưa / thối</span><span>{{ formatVnd(detail.cashReceived) }} / {{ formatVnd(detail.changeGiven) }}</span></p>
        <UAlert v-if="detail.status === 'cancelled'" color="error" variant="subtle" :title="`Đã huỷ: ${detail.cancelReason}`" />
        <UButton v-if="auth.isOwner" :to="`/admin/sales/${detail.id}`" label="Mở trong trang quản lý" color="neutral" variant="outline" block />
      </div>
    </template>
  </UModal>
</template>
