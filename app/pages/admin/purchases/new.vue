<script setup lang="ts">
/** Lập phiếu nhập — FE/quan-tri.md §3.1. API: POST /api/purchases */
import { purchaseCreateSchema, supplierCreateSchema } from '#shared/schemas/purchase'
import type { PurchaseCreated, SupplierDto } from '#shared/types/purchase'
import type { PurchaseLineState } from '~/components/admin/PurchaseLinesEditor.vue'

definePageMeta({ layout: 'admin', roles: ['owner'], focus: true })
useHead({ title: 'Lập phiếu nhập · Tạp hoá' })

const api = useApi()
const toast = useToast()
const { active: suppliers, refresh: refreshSuppliers } = useSuppliers()

const lines = ref<PurchaseLineState[]>([])
const supplierId = ref<number | null>(null)
const note = ref('')
// Giờ nhận hàng (mặc định: bây giờ, theo giờ máy)
const localNow = () => { const d = new Date(); d.setSeconds(0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
const receivedAt = ref(localNow())
const paid = ref<number | null>(null)
const paidTouched = ref(false)

const total = computed(() => lines.value.reduce((s, l) => s + (l.unitCost ?? 0) * (l.quantity || 0), 0))
watch(total, (v) => { if (!paidTouched.value) paid.value = v }, { immediate: true })
const remaining = computed(() => total.value - (paid.value ?? 0))

const supplierItems = computed(() => [{ label: 'Không chọn', value: null }, ...suppliers.value.map(s => ({ label: s.name, value: s.id }))])

// ===== Thêm nhà cung cấp nhanh =====
const supOpen = ref(false)
const supForm = reactive({ name: '', phone: '' })
async function addSupplier() {
  const parsed = supplierCreateSchema.safeParse(supForm)
  if (!parsed.success) return toast.add({ title: parsed.error.issues[0]!.message, color: 'warning' })
  try {
    const s = await api.post<SupplierDto>('/api/suppliers', parsed.data)
    await refreshSuppliers()
    supplierId.value = s.id
    supOpen.value = false
    Object.assign(supForm, { name: '', phone: '' })
  } catch (e) { if (e instanceof ApiError && e.status < 500) toast.add({ title: e.message, color: 'error' }) }
}

// ===== Lưu =====
const saving = ref(false)
const errors = ref<Record<string, string>>({})
const serverError = ref('')
const result = ref<PurchaseCreated | null>(null)

async function save() {
  errors.value = {}
  serverError.value = ''
  const body = {
    supplierId: supplierId.value,
    receivedAt: new Date(receivedAt.value).toISOString(),
    paidAmount: paid.value ?? 0,
    note: note.value,
    lines: lines.value.map(l => ({ productId: l.product.id, unitId: l.unitId, quantity: l.quantity, unitCost: l.unitCost as number, expiryDate: l.expiryDate })),
  }
  const parsed = purchaseCreateSchema.safeParse(body)
  if (!parsed.success) {
    errors.value = Object.fromEntries(parsed.error.issues.map(x => [x.path.join('.'), x.message]))
    serverError.value = parsed.error.issues[0]!.path[0] === 'lines' && !lines.value.length ? 'Thêm ít nhất 1 mặt hàng' : 'Kiểm tra lại các ô được tô đỏ'
    return
  }
  saving.value = true
  try {
    result.value = await api.post<PurchaseCreated>('/api/purchases', parsed.data)
    refreshNuxtData(['products', 'suppliers'])
    window.scrollTo({ top: 0 })
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.details) errors.value = e.details
      if (e.status < 500) serverError.value = e.message
    }
  } finally { saving.value = false }
}

function again() {
  result.value = null
  lines.value = []
  note.value = ''
  paidTouched.value = false
  receivedAt.value = localNow()
}
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <UButton to="/admin/purchases" icon="i-lucide-arrow-left" label="Nhập hàng" color="neutral" variant="link" class="mb-2 -ms-2.5" />

    <!-- ===== Đã lưu: tồn kho trước → sau, giá vốn mới ===== -->
    <template v-if="result">
      <div class="rounded-3xl border border-paper-line bg-white p-6 md:p-8" data-testid="purchase-result">
        <div class="flex items-center gap-4">
          <span class="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><UIcon name="i-lucide-circle-check-big" class="size-7" /></span>
          <div>
            <p class="text-2xl font-extrabold">Đã lưu phiếu {{ result.code }}</p>
            <p class="text-slate-500">Tổng tiền hàng <b class="money text-slate-800">{{ formatVnd(result.totalAmount) }}đ</b> · tồn kho và giá vốn đã cập nhật</p>
          </div>
        </div>
        <div class="mt-6 overflow-x-auto rounded-2xl border border-paper-line">
          <table class="w-full min-w-[560px] text-left text-sm">
            <thead class="bg-paper/70 text-slate-500">
              <tr><th class="px-4 py-2.5 font-semibold">Hàng</th><th class="px-4 py-2.5 text-right font-semibold">Tồn kho</th><th class="px-4 py-2.5 text-right font-semibold">Giá vốn / đơn vị gốc</th></tr>
            </thead>
            <tbody class="divide-y divide-paper-line">
              <tr v-for="c in result.stockChanges" :key="c.productId">
                <td class="px-4 py-3 font-semibold">{{ c.productName }}</td>
                <td class="money px-4 py-3 text-right">
                  {{ formatVnd(c.qtyBefore) }} → <b>{{ formatVnd(c.qtyAfter) }}</b> {{ c.baseUnit }}
                  <span class="ms-1 text-brand-700">(+{{ formatVnd(c.qtyChange) }})</span>
                </td>
                <td class="money px-4 py-3 text-right">
                  {{ formatVnd(c.costBefore) }} → <b :class="c.newCostPrice > c.costBefore ? 'text-amber-700' : c.newCostPrice < c.costBefore ? 'text-brand-700' : ''">{{ formatVnd(c.newCostPrice) }}đ</b>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="mt-6 flex flex-wrap gap-2">
          <UButton :to="`/admin/purchases/${result.id}`" icon="i-lucide-file-text" label="Xem phiếu" size="lg" />
          <UButton icon="i-lucide-plus" label="Lập phiếu khác" color="neutral" variant="outline" size="lg" @click="again" />
        </div>
      </div>
    </template>

    <!-- ===== Form ===== -->
    <template v-else>
      <CommonPageHeader title="Lập phiếu nhập" description="Nhập theo thùng/lốc — tồn kho tự quy ra lon, giá vốn tự tính" icon="i-lucide-truck" />
      <UAlert v-if="serverError" color="error" variant="subtle" icon="i-lucide-circle-alert" :title="serverError" class="mb-4" data-testid="form-error" />

      <div class="space-y-5 pb-28 md:pb-0">
        <section class="grid gap-4 rounded-3xl border border-paper-line bg-white p-5 md:grid-cols-2 md:p-6">
          <UFormField label="Nhà cung cấp">
            <div class="flex gap-2">
              <USelect v-model="supplierId" :items="supplierItems" size="xl" class="flex-1" placeholder="Không chọn" />
              <UButton icon="i-lucide-plus" color="neutral" variant="outline" size="xl" aria-label="Thêm nhà cung cấp" @click="supOpen = true" />
            </div>
          </UFormField>
          <UFormField label="Ngày giờ nhận hàng">
            <UInput v-model="receivedAt" type="datetime-local" size="xl" class="w-full" />
          </UFormField>
        </section>

        <section class="rounded-3xl border border-paper-line bg-white p-5 md:p-6">
          <h2 class="mb-4 flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-boxes" class="size-5 text-brand-700" />Hàng nhập <UBadge v-if="lines.length" color="neutral" variant="soft">{{ lines.length }}</UBadge></h2>
          <AdminPurchaseLinesEditor v-model="lines" :errors="errors" />
        </section>

        <section class="grid gap-4 rounded-3xl border border-paper-line bg-white p-5 md:grid-cols-2 md:p-6">
          <div class="space-y-3">
            <div class="flex items-baseline justify-between rounded-2xl bg-paper p-4">
              <span class="text-slate-600">Tổng tiền hàng</span>
              <span class="money text-2xl font-extrabold">{{ formatVnd(total) }}đ</span>
            </div>
            <UFormField label="Đã trả nhà cung cấp" :error="errors.paidAmount">
              <CommonMoneyInput v-model="paid" @update:model-value="paidTouched = true" />
              <div class="mt-2 flex gap-2">
                <UButton label="Trả đủ" size="xs" color="neutral" variant="soft" @click="paid = total; paidTouched = true" />
                <UButton label="Chưa trả" size="xs" color="neutral" variant="soft" @click="paid = 0; paidTouched = true" />
              </div>
            </UFormField>
            <p class="flex justify-between text-sm" :class="remaining > 0 ? 'text-amber-700' : remaining < 0 ? 'text-red-700' : 'text-slate-500'">
              <span>{{ remaining < 0 ? 'Trả dư' : 'Còn nợ nhà cung cấp' }}</span>
              <b class="money">{{ formatVnd(Math.abs(remaining)) }}đ</b>
            </p>
          </div>
          <UFormField label="Ghi chú" :error="errors.note">
            <UTextarea v-model="note" :rows="5" placeholder="VD: giao sáng thứ 2, thiếu 1 thùng…" class="w-full" />
          </UFormField>
        </section>

        <div class="fixed inset-x-0 bottom-0 z-20 border-t border-paper-line bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
          <div class="mx-auto flex max-w-4xl items-center gap-3 md:justify-end">
            <p class="money flex-1 text-lg font-bold md:hidden">{{ formatVnd(total) }}đ</p>
            <UButton to="/admin/purchases" label="Huỷ" color="neutral" variant="outline" size="xl" class="hidden md:inline-flex" />
            <UButton label="Lưu phiếu nhập" icon="i-lucide-check" size="xl" :loading="saving" :disabled="!lines.length" class="justify-center" @click="save" />
          </div>
        </div>
      </div>

      <UModal v-model:open="supOpen" title="Thêm nhà cung cấp">
        <template #body>
          <form class="space-y-4" @submit.prevent="addSupplier">
            <UFormField label="Tên" required><UInput v-model="supForm.name" size="lg" class="w-full" autofocus placeholder="VD: Đại lý Minh Phát" /></UFormField>
            <UFormField label="Số điện thoại"><UInput v-model="supForm.phone" type="tel" size="lg" class="w-full" /></UFormField>
            <div class="flex justify-end gap-2">
              <UButton label="Huỷ" color="neutral" variant="ghost" @click="supOpen = false" />
              <UButton type="submit" label="Thêm" />
            </div>
          </form>
        </template>
      </UModal>
    </template>
  </div>
</template>
