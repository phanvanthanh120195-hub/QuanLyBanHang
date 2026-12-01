<script setup lang="ts">
/** Chi tiết hoá đơn + huỷ — FE/quan-tri.md §4 */
import { cancelSchema } from '#shared/schemas/purchase'
import type { SaleDetail } from '#shared/types/sale'

definePageMeta({ layout: 'admin', roles: ['owner'] })

const route = useRoute()
const api = useApi()
const toast = useToast()
const id = computed(() => Number(route.params.id))
const { data: sale, status, error, refresh } = await useAsyncData(`sale-${id.value}`, () => api.get<SaleDetail>(`/api/sales/${id.value}`), { server: false })
useHead({ title: () => `${sale.value?.code ?? 'Hoá đơn'} · Tạp hoá` })

const cancelOpen = ref(false)
const reason = ref('')
const reasonError = ref('')
const cancelling = ref(false)
async function doCancel() {
  const parsed = cancelSchema.safeParse({ reason: reason.value })
  if (!parsed.success) { reasonError.value = parsed.error.issues[0]!.message; return }
  cancelling.value = true
  try {
    sale.value = await api.post<SaleDetail>(`/api/sales/${id.value}/cancel`, parsed.data)
    toast.add({ title: `Đã huỷ ${sale.value.code} — tồn kho đã hoàn lại`, color: 'success' })
    cancelOpen.value = false
    refreshNuxtData(['sales'])
  } catch (e) {
    if (e instanceof ApiError && e.status < 500) {
      reasonError.value = e.details?.reason ?? e.message
      if (e.code === 'ALREADY_CANCELLED') { cancelOpen.value = false; refresh() }
    }
  } finally { cancelling.value = false }
}
/** Còn món nào chưa trả hết → cho lập phiếu trả */
const canReturn = computed(() => sale.value?.status === 'completed' && sale.value.lines.some(l => l.returnedQty < l.quantity))
const methodLabel = computed(() => {
  const s = sale.value
  if (!s) return ''
  return s.cashAmount && s.transferAmount ? 'Tiền mặt + chuyển khoản' : s.transferAmount ? 'Chuyển khoản' : 'Tiền mặt'
})
</script>

<template>
  <div>
    <UButton to="/admin/sales" icon="i-lucide-arrow-left" label="Hoá đơn" color="neutral" variant="link" class="mb-2 -ms-2.5" />

    <div v-if="status === 'pending' && !sale" class="space-y-4"><USkeleton class="h-12 w-1/2" /><USkeleton class="h-64 w-full rounded-3xl" /></div>
    <div v-else-if="error" class="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
      <p class="font-semibold text-red-800">{{ error.statusCode === 404 ? 'Không có hoá đơn này' : 'Không tải được hoá đơn' }}</p>
      <UButton label="Thử lại" icon="i-lucide-refresh-cw" color="error" variant="outline" class="mt-3" @click="refresh()" />
    </div>

    <template v-else-if="sale">
      <CommonPageHeader :title="`Hoá đơn ${sale.code}`" :description="`${formatDateTime(sale.createdAt)} · ${sale.createdByName ?? ''}`" icon="i-lucide-receipt-text">
        <template #actions>
          <UButton v-if="canReturn" :to="`/admin/returns/new?invoiceId=${sale.id}`" icon="i-lucide-undo-2" label="Trả hàng" color="neutral" variant="outline" size="lg" />
          <UButton v-if="sale.status === 'completed' && !sale.returns.length" icon="i-lucide-ban" label="Huỷ hoá đơn" color="error" variant="outline" size="lg" @click="cancelOpen = true; reason = ''; reasonError = ''" />
        </template>
      </CommonPageHeader>

      <UAlert
        v-if="sale.status === 'cancelled'" color="error" variant="subtle" icon="i-lucide-ban" class="mb-5"
        :title="`Đã huỷ${sale.cancelledByName ? ' bởi ' + sale.cancelledByName : ''}${sale.cancelledAt ? ' lúc ' + formatDateTime(sale.cancelledAt) : ''}`"
        :description="`Lý do: ${sale.cancelReason}`"
      />

      <div v-if="sale.returns.length" class="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">
        <p class="flex items-center gap-2 font-semibold"><UIcon name="i-lucide-undo-2" class="size-4" />Khách đã trả hàng — hoàn {{ formatVnd(sale.returnedTotal) }}đ</p>
        <p class="mt-1 flex flex-wrap gap-x-3 gap-y-1">
          <NuxtLink v-for="r in sale.returns" :key="r.id" :to="`/admin/returns/${r.id}`" class="font-medium underline-offset-2 hover:underline">
            {{ r.code }} · {{ formatDateTime(r.createdAt) }} · {{ formatVnd(r.totalRefund) }}đ
          </NuxtLink>
        </p>
      </div>

      <div class="overflow-hidden rounded-3xl border border-paper-line bg-white">
        <ul class="divide-y divide-paper-line">
          <li v-for="l in sale.lines" :key="l.id" class="flex items-center gap-3 px-5 py-3">
            <div class="min-w-0 flex-1">
              <p class="font-semibold">{{ l.productName }}</p>
              <p class="money text-sm text-slate-500">{{ formatVnd(l.quantity) }} {{ l.unitName }} × {{ formatVnd(l.unitPrice) }}<template v-if="l.factor > 1"> · = {{ formatVnd(l.quantity * l.factor) }} đơn vị gốc</template></p>
              <p v-if="l.returnedQty" class="text-sm font-medium text-amber-700">Đã trả {{ l.returnedQty }} {{ l.unitName }}</p>
            </div>
            <p class="money font-bold">{{ formatVnd(l.lineTotal) }}</p>
          </li>
        </ul>
        <div class="space-y-1.5 border-t border-paper-line bg-paper/40 px-5 py-4">
          <p v-if="sale.discount" class="money flex justify-between text-slate-600"><span>Tạm tính</span><span>{{ formatVnd(sale.subtotal) }}đ</span></p>
          <p v-if="sale.discount" class="money flex justify-between text-slate-600"><span>Giảm giá</span><span>−{{ formatVnd(sale.discount) }}đ</span></p>
          <p class="money flex justify-between text-xl font-extrabold"><span>Tổng</span><span>{{ formatVnd(sale.total) }}đ</span></p>
          <p class="flex justify-between text-sm text-slate-600"><span>Thanh toán</span><span>{{ methodLabel }}</span></p>
          <p v-if="sale.cashReceived" class="money flex justify-between text-sm text-slate-600"><span>Khách đưa / thối lại</span><span>{{ formatVnd(sale.cashReceived) }} / {{ formatVnd(sale.changeGiven) }}</span></p>
          <p v-if="sale.grossProfit !== undefined" class="money flex justify-between border-t border-paper-line pt-2 text-sm font-semibold" :class="sale.grossProfit >= 0 ? 'text-brand-700' : 'text-red-700'">
            <span>Lãi gộp (theo giá vốn lúc bán)</span><span>{{ formatVnd(sale.grossProfit) }}đ</span>
          </p>
        </div>
      </div>

      <UModal v-model:open="cancelOpen" :title="`Huỷ hoá đơn ${sale.code}?`">
        <template #body>
          <div class="space-y-4">
            <UAlert color="warning" variant="subtle" icon="i-lucide-triangle-alert" title="Hàng được hoàn lại kho, tiền ghi âm vào sổ quỹ." description="Hoá đơn vẫn được giữ lại với trạng thái “Đã huỷ” — không xoá." />
            <UFormField label="Lý do huỷ" required :error="reasonError || undefined">
              <UTextarea v-model="reason" :rows="3" placeholder="VD: khách đổi ý, bấm nhầm" class="w-full" autofocus />
            </UFormField>
            <div class="flex justify-end gap-2">
              <UButton label="Không huỷ" color="neutral" variant="ghost" @click="cancelOpen = false" />
              <UButton label="Huỷ hoá đơn" icon="i-lucide-ban" color="error" :loading="cancelling" @click="doCancel" />
            </div>
          </div>
        </template>
      </UModal>
    </template>
  </div>
</template>
