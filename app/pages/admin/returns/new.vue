<script setup lang="ts">
/** Lập phiếu trả hàng: tìm hoá đơn → chọn món & số lượng → hoàn tiền. API: POST /api/returns */
import { businessDate } from '#shared/core/business-date'
import { returnRefund } from '#shared/core/pricing'
import type { ReturnCreated } from '#shared/types/return'
import type { SaleDetail, SalePage } from '#shared/types/sale'

definePageMeta({ layout: 'admin', roles: ['owner'], focus: true })
useHead({ title: 'Lập phiếu trả · Tạp hoá' })

const api = useApi()
const toast = useToast()
const route = useRoute()

// ---- Tìm hoá đơn ----
const code = ref('')
const searching = ref(false)
const searchError = ref('')
const sale = ref<SaleDetail | null>(null)
const qty = reactive<Record<number, number>>({})
const refundMethod = ref<'cash' | 'transfer'>('cash')
const reason = ref('')
let requestId: string | null = null

function load(s: SaleDetail) {
  sale.value = s
  code.value = s.code
  for (const k of Object.keys(qty)) delete qty[Number(k)]
  for (const l of s.lines) qty[l.id] = 0
  refundMethod.value = s.transferAmount > 0 && s.cashAmount === 0 ? 'transfer' : 'cash'
  reason.value = ''
  requestId = null
}

async function search() {
  searchError.value = ''
  if (!code.value.trim()) { searchError.value = 'Nhập mã hoá đơn'; return }
  searching.value = true
  try {
    load(await api.get<SaleDetail>('/api/sales/lookup', { code: code.value.trim() }))
  } catch (e) {
    if (e instanceof ApiError && e.status < 500) searchError.value = e.message
  } finally { searching.value = false }
}

async function loadById(id: number) {
  searching.value = true
  try { load(await api.get<SaleDetail>(`/api/sales/${id}`)) } catch { /* useApi đã báo */ } finally { searching.value = false }
}

// Hoá đơn hôm nay — bấm để chọn nhanh
const { data: todays } = await useAsyncData('returns-today-sales',
  () => api.get<SalePage>('/api/sales', { date: businessDate(), status: 'completed', pageSize: 8 }), { server: false })

onMounted(() => { if (route.query.invoiceId) loadById(Number(route.query.invoiceId)) })

// ---- Tính tiền hoàn (cùng hàm với server) ----
const rows = computed(() => (sale.value?.lines ?? []).map((l) => {
  const remaining = l.quantity - l.returnedQty
  const q = Math.min(Math.max(0, qty[l.id] ?? 0), remaining)
  const refund = q > 0 && sale.value
    ? returnRefund({ lineTotal: l.lineTotal, subtotal: sale.value.subtotal, invoiceDiscount: sale.value.discount, soldQty: l.quantity, returnedBefore: l.returnedQty, qty: q })
    : 0
  return { line: l, remaining, q, refund }
}))
const picked = computed(() => rows.value.filter(r => r.q > 0))
const totalRefund = computed(() => picked.value.reduce((s, r) => s + r.refund, 0))
const allReturned = computed(() => rows.value.length > 0 && rows.value.every(r => r.remaining === 0))

function returnAll() { for (const r of rows.value) qty[r.line.id] = r.remaining }

// ---- Lưu ----
const saving = ref(false)
async function submit() {
  if (!sale.value || !picked.value.length) return
  requestId ??= crypto.randomUUID()                   // giữ nguyên khi bấm lại → không tạo 2 phiếu (BR10)
  saving.value = true
  try {
    const res = await api.post<ReturnCreated>('/api/returns', {
      requestId, invoiceId: sale.value.id, refundMethod: refundMethod.value, expectedRefund: totalRefund.value,
      reason: reason.value, lines: picked.value.map(r => ({ invoiceLineId: r.line.id, quantity: r.q })),
    })
    toast.add({ title: `Đã lập ${res.code} — hoàn ${formatVnd(res.totalRefund)}đ, hàng đã cộng lại kho`, color: 'success', icon: 'i-lucide-check' })
    refreshNuxtData(['returns', 'sales'])
    await navigateTo(`/admin/returns/${res.id}`)
  } catch (e) {
    // Số tiền/số lượng đổi do phiếu khác vừa lập → tải lại hoá đơn
    if (e instanceof ApiError && e.code === 'BUSINESS_RULE') { requestId = null; await loadById(sale.value.id) }
  } finally { saving.value = false }
}
</script>

<template>
  <div>
    <UButton to="/admin/returns" icon="i-lucide-arrow-left" label="Trả hàng" color="neutral" variant="link" class="mb-2 -ms-2.5" />
    <CommonPageHeader title="Lập phiếu trả" description="Khách trả hàng đã mua — chọn hoá đơn gốc" icon="i-lucide-undo-2" />

    <div class="space-y-5 pb-28 md:pb-0">
      <!-- 1. Tìm hoá đơn -->
      <section class="rounded-3xl border border-paper-line bg-white p-5 md:p-6">
        <h2 class="mb-4 flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-search" class="size-5 text-brand-700" />Hoá đơn gốc</h2>
        <form class="flex gap-2" @submit.prevent="search">
          <UFormField :error="searchError || undefined" class="flex-1">
            <UInput v-model="code" size="xl" class="w-full" placeholder="Mã hoá đơn, VD: HD000123 hoặc 123" icon="i-lucide-receipt-text" autofocus />
          </UFormField>
          <UButton type="submit" label="Tìm" size="xl" :loading="searching" class="self-start" />
        </form>
        <div v-if="todays?.items.length && !sale" class="mt-4">
          <p class="mb-2 text-sm text-slate-500">Hoá đơn hôm nay</p>
          <div class="flex flex-wrap gap-2">
            <UButton
              v-for="s in todays.items" :key="s.id" color="neutral" variant="outline" class="rounded-full"
              :label="`${s.code} · ${formatTime(s.createdAt)} · ${formatVnd(s.total)}đ`" @click="loadById(s.id)"
            />
          </div>
        </div>
      </section>

      <template v-if="sale">
        <UAlert v-if="sale.status === 'cancelled'" color="error" variant="subtle" icon="i-lucide-ban" :title="`Hoá đơn ${sale.code} đã huỷ — không trả hàng được`" />
        <UAlert v-else-if="allReturned" color="neutral" variant="subtle" icon="i-lucide-check-check" :title="`Khách đã trả hết hàng của ${sale.code}`" />

        <!-- 2. Chọn món -->
        <section v-else class="overflow-hidden rounded-3xl border border-paper-line bg-white">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-paper-line px-5 py-4">
            <div>
              <p class="font-bold">{{ sale.code }} · <span class="money">{{ formatVnd(sale.total) }}đ</span></p>
              <p class="text-sm text-slate-500">{{ formatDateTime(sale.createdAt) }}<template v-if="sale.discount"> · giảm giá hoá đơn {{ formatVnd(sale.discount) }}đ (đã chia vào tiền hoàn)</template></p>
            </div>
            <UButton label="Trả tất cả" icon="i-lucide-list-checks" color="neutral" variant="outline" @click="returnAll" />
          </div>
          <ul class="divide-y divide-paper-line">
            <li v-for="r in rows" :key="r.line.id" class="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3" :class="{ 'opacity-50': r.remaining === 0 }">
              <div class="min-w-0 basis-full sm:basis-auto sm:flex-1">
                <p class="font-semibold">{{ r.line.productName }}</p>
                <p class="money text-sm text-slate-500">
                  Mua {{ r.line.quantity }} {{ r.line.unitName }} × {{ formatVnd(r.line.unitPrice) }}
                  <template v-if="r.line.returnedQty"> · <span class="text-amber-700">đã trả {{ r.line.returnedQty }}</span></template>
                </p>
              </div>
              <template v-if="r.remaining > 0">
                <UInputNumber v-model="qty[r.line.id]" :min="0" :max="r.remaining" size="lg" class="w-36" :aria-label="`Số lượng trả ${r.line.productName}`" />
                <p class="money ms-auto w-24 text-right font-bold" :class="r.q ? 'text-amber-800' : 'text-slate-300'">{{ formatVnd(r.refund) }}</p>
              </template>
              <UBadge v-else color="neutral" variant="subtle">Đã trả hết</UBadge>
            </li>
          </ul>
        </section>

        <!-- 3. Hoàn tiền -->
        <section v-if="sale.status === 'completed' && !allReturned" class="space-y-4 rounded-3xl border border-paper-line bg-white p-5 md:p-6">
          <h2 class="flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-hand-coins" class="size-5 text-brand-700" />Hoàn tiền</h2>
          <URadioGroup
            v-model="refundMethod" orientation="horizontal" variant="card" size="lg"
            :items="[{ label: 'Tiền mặt', description: 'Lấy từ két', value: 'cash' }, { label: 'Chuyển khoản', description: 'Chuyển lại cho khách', value: 'transfer' }]"
          />
          <UFormField label="Lý do (không bắt buộc)">
            <UTextarea v-model="reason" :rows="2" class="w-full" placeholder="VD: hàng lỗi, hết hạn, khách đổi ý" />
          </UFormField>
        </section>
      </template>

      <!-- Thanh xác nhận -->
      <div v-if="sale && sale.status === 'completed' && !allReturned" class="fixed inset-x-0 bottom-0 z-20 border-t border-paper-line bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur md:static md:rounded-3xl md:border md:p-5">
        <div class="mx-auto flex max-w-6xl items-center gap-3 md:justify-end">
          <div class="flex-1 md:flex-none md:text-right">
            <p class="text-sm text-slate-500">{{ picked.length ? `${picked.reduce((s, r) => s + r.q, 0)} món · hoàn cho khách` : 'Chọn số lượng khách trả' }}</p>
            <p class="money text-2xl font-extrabold text-amber-800">{{ formatVnd(totalRefund) }}đ</p>
          </div>
          <UButton
            label="Xác nhận trả hàng" icon="i-lucide-check" size="xl" :loading="saving" :disabled="!picked.length"
            @click="submit"
          />
        </div>
      </div>
    </div>
  </div>
</template>
