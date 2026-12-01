<script setup lang="ts">
/** Chi tiết phiếu trả hàng. API: GET /api/returns/:id */
import type { ReturnDetail } from '#shared/types/return'

definePageMeta({ layout: 'admin', roles: ['owner'] })

const route = useRoute()
const api = useApi()
const id = computed(() => Number(route.params.id))
const { data: ret, status, error, refresh } = await useAsyncData(`return-${id.value}`, () => api.get<ReturnDetail>(`/api/returns/${id.value}`), { server: false })
useHead({ title: () => `${ret.value?.code ?? 'Phiếu trả'} · Tạp hoá` })
</script>

<template>
  <div>
    <UButton to="/admin/returns" icon="i-lucide-arrow-left" label="Trả hàng" color="neutral" variant="link" class="mb-2 -ms-2.5" />

    <div v-if="status === 'pending' && !ret" class="space-y-4"><USkeleton class="h-12 w-1/2" /><USkeleton class="h-64 w-full rounded-3xl" /></div>
    <div v-else-if="error" class="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
      <p class="font-semibold text-red-800">{{ error.statusCode === 404 ? 'Không có phiếu trả này' : 'Không tải được phiếu trả' }}</p>
      <UButton label="Thử lại" icon="i-lucide-refresh-cw" color="error" variant="outline" class="mt-3" @click="refresh()" />
    </div>

    <template v-else-if="ret">
      <CommonPageHeader :title="`Phiếu trả ${ret.code}`" :description="`${formatDateTime(ret.createdAt)} · ${ret.createdByName ?? ''}`" icon="i-lucide-undo-2">
        <template #actions>
          <UButton :to="`/admin/sales/${ret.invoiceId}`" icon="i-lucide-receipt-text" :label="`Hoá đơn ${ret.invoiceCode}`" color="neutral" variant="outline" size="lg" />
        </template>
      </CommonPageHeader>

      <div class="overflow-hidden rounded-3xl border border-paper-line bg-white">
        <ul class="divide-y divide-paper-line">
          <li v-for="l in ret.lines" :key="l.id" class="flex items-center gap-3 px-5 py-3">
            <div class="min-w-0 flex-1">
              <p class="font-semibold">{{ l.productName }}</p>
              <p class="text-sm text-slate-500">Trả {{ formatVnd(l.quantity) }} {{ l.unitName }}</p>
            </div>
            <p class="money font-bold">{{ formatVnd(l.refundAmount) }}</p>
          </li>
        </ul>
        <div class="space-y-1.5 border-t border-paper-line bg-paper/40 px-5 py-4">
          <p class="money flex justify-between text-xl font-extrabold text-amber-800"><span>Đã hoàn</span><span>{{ formatVnd(ret.totalRefund) }}đ</span></p>
          <p class="flex justify-between text-sm text-slate-600"><span>Hình thức</span><span>{{ ret.refundMethod === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt' }}</span></p>
          <p v-if="ret.reason" class="flex justify-between gap-4 text-sm text-slate-600"><span>Lý do</span><span class="text-right">{{ ret.reason }}</span></p>
        </div>
      </div>
      <p class="mt-3 text-sm text-slate-500">Phiếu trả không sửa, không xoá được — số lượng đã được cộng lại kho.</p>
    </template>
  </div>
</template>
