<script setup lang="ts">
/** Cài đặt cửa hàng — FE/quan-tri.md §6. API: GET/PUT /api/settings */
import { settingsUpdateSchema, type ShopSettings } from '#shared/schemas/settings'

definePageMeta({ layout: 'admin', roles: ['owner'], focus: true })
useHead({ title: 'Cài đặt · Tạp hoá' })

const api = useApi()
const toast = useToast()
const { data, status, refresh } = await useAsyncData('settings', () => api.get<ShopSettings>('/api/settings'), { server: false })

const form = reactive({
  shopName: '', allowNegativeStock: true, sellerMaxDiscount: 0 as number | null, sellerCanPurchase: false,
  hasBank: false, bin: '', accountNo: '', accountName: '',
})
watch(data, (s) => {
  if (!s) return
  Object.assign(form, {
    shopName: s.shopName, allowNegativeStock: s.allowNegativeStock, sellerMaxDiscount: s.sellerMaxDiscount,
    sellerCanPurchase: s.sellerCanPurchase, hasBank: !!s.bankAccount,
    bin: s.bankAccount?.bin ?? '', accountNo: s.bankAccount?.accountNo ?? '', accountName: s.bankAccount?.accountName ?? '',
  })
}, { immediate: true })

// Một số ngân hàng phổ biến (mã BIN theo chuẩn VietQR/NAPAS)
const banks = [
  { label: 'Vietcombank', value: '970436' }, { label: 'VietinBank', value: '970415' }, { label: 'BIDV', value: '970418' },
  { label: 'Agribank', value: '970405' }, { label: 'Techcombank', value: '970407' }, { label: 'MB Bank', value: '970422' },
  { label: 'ACB', value: '970416' }, { label: 'VPBank', value: '970432' }, { label: 'TPBank', value: '970423' },
  { label: 'Sacombank', value: '970403' }, { label: 'VIB', value: '970441' }, { label: 'MSB', value: '970426' },
]

const saving = ref(false)
const errors = ref<Record<string, string>>({})
async function save() {
  errors.value = {}
  const body = {
    shopName: form.shopName, allowNegativeStock: form.allowNegativeStock, sellerMaxDiscount: form.sellerMaxDiscount ?? 0,
    sellerCanPurchase: form.sellerCanPurchase,
    bankAccount: form.hasBank ? { bin: form.bin, accountNo: form.accountNo, accountName: form.accountName } : null,
  }
  const parsed = settingsUpdateSchema.safeParse(body)
  if (!parsed.success) {
    errors.value = Object.fromEntries(parsed.error.issues.map(i => [i.path.join('.'), i.message]))
    return toast.add({ title: 'Kiểm tra lại các ô được tô đỏ', color: 'warning' })
  }
  saving.value = true
  try {
    data.value = await api.put<ShopSettings>('/api/settings', parsed.data)
    toast.add({ title: 'Đã lưu cài đặt', color: 'success', icon: 'i-lucide-check' })
  } catch (e) {
    if (e instanceof ApiError && e.details) errors.value = e.details
  } finally { saving.value = false }
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <CommonPageHeader title="Cài đặt" description="Thông tin tiệm và quyền của người bán" icon="i-lucide-settings" />

    <div v-if="status === 'pending' && !data" class="space-y-4"><USkeleton v-for="i in 3" :key="i" class="h-40 w-full rounded-3xl" /></div>

    <div v-else class="space-y-5 pb-24 md:pb-0">
      <section class="rounded-3xl border border-paper-line bg-white p-5 md:p-6">
        <h2 class="mb-4 flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-store" class="size-5 text-brand-700" />Cửa hàng</h2>
        <UFormField label="Tên tiệm" :error="errors.shopName">
          <UInput v-model="form.shopName" size="xl" class="w-full" placeholder="VD: Tạp hoá Cô Ba" />
        </UFormField>
      </section>

      <section class="space-y-5 rounded-3xl border border-paper-line bg-white p-5 md:p-6">
        <h2 class="flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-shield" class="size-5 text-brand-700" />Bán hàng & quyền người bán</h2>
        <USwitch
          v-model="form.allowNegativeStock" size="lg" label="Cho bán khi tồn kho không đủ (tồn âm)"
          description="Bật: ngày đông vẫn bán được dù quên nhập phiếu — có cảnh báo, nhập bù sau. Tắt: chặn bán khi hết hàng."
        />
        <USwitch v-model="form.sellerCanPurchase" size="lg" label="Người bán được lập phiếu nhập hàng" description="Tắt: chỉ Chủ tiệm nhập hàng." />
        <UFormField label="Người bán được giảm giá tối đa (mỗi đơn)" help="0 = không được giảm giá. Chủ tiệm không bị giới hạn." :error="errors.sellerMaxDiscount">
          <CommonMoneyInput v-model="form.sellerMaxDiscount" class="max-w-xs" />
        </UFormField>
      </section>

      <section class="space-y-4 rounded-3xl border border-paper-line bg-white p-5 md:p-6">
        <h2 class="flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-qr-code" class="size-5 text-brand-700" />Tài khoản nhận chuyển khoản</h2>
        <p class="text-sm text-slate-500">Dùng để tạo mã VietQR có sẵn số tiền ở màn hình bán hàng (giai đoạn 3).</p>
        <USwitch v-model="form.hasBank" size="lg" label="Có tài khoản ngân hàng" />
        <div v-if="form.hasBank" class="grid gap-4 md:grid-cols-2">
          <UFormField label="Ngân hàng" :error="errors['bankAccount.bin']">
            <USelect v-model="form.bin" :items="banks" size="xl" class="w-full" placeholder="Chọn ngân hàng" />
          </UFormField>
          <UFormField label="Số tài khoản" :error="errors['bankAccount.accountNo']">
            <UInput v-model="form.accountNo" inputmode="numeric" size="xl" class="w-full" />
          </UFormField>
          <UFormField label="Tên chủ tài khoản (không dấu)" class="md:col-span-2" :error="errors['bankAccount.accountName']">
            <UInput v-model="form.accountName" size="xl" class="w-full uppercase" placeholder="NGUYEN VAN A" />
          </UFormField>
        </div>
      </section>

      <div class="fixed inset-x-0 bottom-0 z-20 border-t border-paper-line bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
        <div class="mx-auto flex max-w-3xl justify-end gap-2">
          <UButton label="Hoàn tác" color="neutral" variant="outline" size="xl" @click="refresh()" />
          <UButton label="Lưu cài đặt" icon="i-lucide-check" size="xl" :loading="saving" class="flex-1 justify-center md:flex-none" @click="save" />
        </div>
      </div>
    </div>
  </div>
</template>
