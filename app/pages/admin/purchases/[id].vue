<script setup lang="ts">
/** Chi tiết phiếu nhập + huỷ — FE/quan-tri.md §3.2 */
import { cancelSchema } from '#shared/schemas/purchase'
import type { PurchaseDetail } from '#shared/types/purchase'

definePageMeta({ layout: 'admin', roles: ['owner'] })

const route = useRoute()
const api = useApi()
const toast = useToast()
const id = computed(() => Number(route.params.id))
const { data: rec, status, error, refresh } = await useAsyncData(
  `purchase-${id.value}`, () => api.get<PurchaseDetail>(`/api/purchases/${id.value}`), { server: false },
)
useHead({ title: () => `${rec.value?.code ?? 'Phiếu nhập'} · Tạp hoá` })

const cancelOpen = ref(false)
const reason = ref('')
const reasonError = ref('')
const cancelling = ref(false)

async function doCancel() {
  const parsed = cancelSchema.safeParse({ reason: reason.value })
  if (!parsed.success) { reasonError.value = parsed.error.issues[0]!.message; return }
  cancelling.value = true
  try {
    rec.value = await api.post<PurchaseDetail>(`/api/purchases/${id.value}/cancel`, parsed.data)
    toast.add({ title: `Đã huỷ phiếu ${rec.value.code}`, color: 'success' })
    cancelOpen.value = false
    refreshNuxtData(['purchases', 'products'])
  } catch (e) {
    if (e instanceof ApiError && e.status < 500) {
      reasonError.value = e.details?.reason ?? e.message
      if (e.code === 'ALREADY_CANCELLED') { cancelOpen.value = false; refresh() }
    }
  } finally { cancelling.value = false }
}
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <UButton to="/admin/purchases" icon="i-lucide-arrow-left" label="Nhập hàng" color="neutral" variant="link" class="mb-2 -ms-2.5" />

    <div v-if="status === 'pending' && !rec" class="space-y-4"><USkeleton class="h-12 w-1/2" /><USkeleton class="h-64 w-full rounded-3xl" /></div>

    <div v-else-if="error" class="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
      <p class="font-semibold text-red-800">{{ error.statusCode === 404 ? 'Không có phiếu nhập này' : 'Không tải được phiếu nhập' }}</p>
      <UButton label="Thử lại" icon="i-lucide-refresh-cw" color="error" variant="outline" class="mt-3" @click="refresh()" />
    </div>

    <template v-else-if="rec">
      <CommonPageHeader :title="`Phiếu nhập ${rec.code}`" :description="formatDateTime(rec.receivedAt)" icon="i-lucide-file-text">
        <template #actions>
          <UButton v-if="rec.status === 'completed'" icon="i-lucide-ban" label="Huỷ phiếu" color="error" variant="outline" size="lg" @click="cancelOpen = true; reason = ''; reasonError = ''" />
        </template>
      </CommonPageHeader>

      <UAlert
        v-if="rec.status === 'cancelled'" color="error" variant="subtle" icon="i-lucide-ban" class="mb-5"
        :title="`Đã huỷ${rec.cancelledByName ? ' bởi ' + rec.cancelledByName : ''}${rec.cancelledAt ? ' lúc ' + formatDateTime(rec.cancelledAt) : ''}`"
        :description="`Lý do: ${rec.cancelReason}`"
      />

      <div class="mb-5 grid gap-3 sm:grid-cols-3">
        <div class="rounded-2xl border border-paper-line bg-white p-4"><p class="text-sm text-slate-500">Nhà cung cấp</p><p class="mt-1 font-semibold">{{ rec.supplierName ?? '—' }}</p></div>
        <div class="rounded-2xl border border-paper-line bg-white p-4"><p class="text-sm text-slate-500">Người lập</p><p class="mt-1 font-semibold">{{ rec.createdByName ?? '—' }}</p></div>
        <div class="rounded-2xl border border-paper-line bg-white p-4"><p class="text-sm text-slate-500">Ghi chú</p><p class="mt-1 font-semibold">{{ rec.note ?? '—' }}</p></div>
      </div>

      <div class="overflow-x-auto rounded-3xl border border-paper-line bg-white">
        <table class="w-full min-w-[640px] text-left">
          <thead class="border-b border-paper-line bg-paper/70 text-sm text-slate-500">
            <tr>
              <th class="px-5 py-3 font-semibold">Hàng</th>
              <th class="px-4 py-3 text-right font-semibold">Số lượng</th>
              <th class="px-4 py-3 text-right font-semibold">Đơn giá</th>
              <th class="px-5 py-3 text-right font-semibold">Thành tiền</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-paper-line">
            <tr v-for="l in rec.lines" :key="l.id">
              <td class="px-5 py-3">
                <NuxtLink :to="`/admin/products/${l.productId}`" class="font-semibold hover:underline">{{ l.productName }}</NuxtLink>
                <p v-if="l.factor > 1 || l.expiryDate" class="text-xs text-slate-500">
                  <template v-if="l.factor > 1">= {{ formatVnd(l.quantity * l.factor) }} {{ l.baseUnit }}</template>
                  <template v-if="l.expiryDate"> · HSD {{ l.expiryDate.split('-').reverse().join('/') }}</template>
                </p>
              </td>
              <td class="money px-4 py-3 text-right">{{ formatVnd(l.quantity) }} {{ l.unitName }}</td>
              <td class="money px-4 py-3 text-right">{{ formatVnd(l.unitCost) }}</td>
              <td class="money px-5 py-3 text-right font-semibold">{{ formatVnd(l.lineTotal) }}</td>
            </tr>
          </tbody>
          <tfoot class="border-t border-paper-line bg-paper/40">
            <tr><td colspan="3" class="px-5 py-2.5 text-right text-slate-600">Tổng tiền hàng</td><td class="money px-5 py-2.5 text-right text-lg font-extrabold">{{ formatVnd(rec.totalAmount) }}đ</td></tr>
            <tr><td colspan="3" class="px-5 py-1.5 text-right text-slate-600">Đã trả</td><td class="money px-5 py-1.5 text-right">{{ formatVnd(rec.paidAmount) }}đ</td></tr>
            <tr v-if="rec.totalAmount > rec.paidAmount"><td colspan="3" class="px-5 pb-3 pt-1.5 text-right text-amber-700">Còn nợ nhà cung cấp</td><td class="money px-5 pb-3 pt-1.5 text-right font-semibold text-amber-700">{{ formatVnd(rec.totalAmount - rec.paidAmount) }}đ</td></tr>
          </tfoot>
        </table>
      </div>

      <UModal v-model:open="cancelOpen" :title="`Huỷ phiếu ${rec.code}?`">
        <template #body>
          <div class="space-y-4">
            <UAlert color="warning" variant="subtle" icon="i-lucide-triangle-alert" title="Tồn kho sẽ bị trừ lại (có thể âm nếu đã bán)." description="Phiếu vẫn được giữ lại với trạng thái “Đã huỷ” — không xoá. Giá vốn không tính lại." />
            <UFormField label="Lý do huỷ" required :error="reasonError">
              <UTextarea v-model="reason" :rows="3" placeholder="VD: nhập nhầm số lượng" class="w-full" autofocus />
            </UFormField>
            <div class="flex justify-end gap-2">
              <UButton label="Không huỷ" color="neutral" variant="ghost" @click="cancelOpen = false" />
              <UButton label="Huỷ phiếu" icon="i-lucide-ban" color="error" :loading="cancelling" @click="doCancel" />
            </div>
          </div>
        </template>
      </UModal>
    </template>
  </div>
</template>
