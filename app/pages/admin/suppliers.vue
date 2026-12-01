<script setup lang="ts">
/** Nhà cung cấp — FE/quan-tri.md §3. Không xoá, chỉ ngừng giao dịch. */
import { supplierCreateSchema } from '#shared/schemas/purchase'
import type { SupplierDto } from '#shared/types/purchase'
import { PROVINCES } from '#shared/core/provinces'

definePageMeta({ layout: 'admin', roles: ['owner'] })
useHead({ title: 'Nhà cung cấp · Tạp hoá' })

const api = useApi()
const toast = useToast()
const { suppliers, status, refresh } = useSuppliers()

const open = ref(false)
const editing = ref<SupplierDto | null>(null)
const blank = () => ({ name: '', code: '', phone: '', email: '', address: '', province: undefined as string | undefined, ward: '', note: '' })
const form = reactive(blank())
const addressOpen = ref(true)
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const provinces: string[] = [...PROVINCES]

function openNew() { editing.value = null; errors.value = {}; Object.assign(form, blank()); open.value = true }
function openEdit(s: SupplierDto) {
  editing.value = s
  errors.value = {}
  Object.assign(form, {
    name: s.name, code: s.code, phone: s.phone ?? '', email: s.email ?? '',
    address: s.address ?? '', province: s.province ?? undefined, ward: s.ward ?? '', note: s.note ?? '',
  })
  open.value = true
}

async function save() {
  errors.value = {}
  const parsed = supplierCreateSchema.safeParse({ ...form, province: form.province ?? null })
  if (!parsed.success) {
    errors.value = Object.fromEntries(parsed.error.issues.map(i => [i.path.join('.'), i.message]))
    return
  }
  saving.value = true
  try {
    if (editing.value) await api.patch(`/api/suppliers/${editing.value.id}`, parsed.data)
    else await api.post('/api/suppliers', parsed.data)
    toast.add({ title: editing.value ? 'Đã lưu' : `Đã thêm "${parsed.data.name}"`, color: 'success' })
    open.value = false
    await refresh()
  } catch (e) {
    if (e instanceof ApiError && e.details) errors.value = e.details
    else if (e instanceof ApiError && e.status < 500) toast.add({ title: e.message, color: 'error' })
  } finally { saving.value = false }
}

/** "Số 12 Lê Lợi, P. Bến Thành, TP. Hồ Chí Minh" */
const fullAddress = (s: SupplierDto) => [s.address, s.ward, s.province].filter(Boolean).join(', ')

async function toggle(s: SupplierDto, isActive: boolean) {
  try {
    await api.patch(`/api/suppliers/${s.id}`, { isActive })
    toast.add({ title: isActive ? `Đã mở lại “${s.name}”` : `Đã ngừng giao dịch “${s.name}”`, color: 'success' })
    await refresh()
  } catch { /* useApi đã báo */ }
}
</script>

<template>
  <div>
    <UButton to="/admin/purchases" icon="i-lucide-arrow-left" label="Nhập hàng" color="neutral" variant="link" class="mb-2 -ms-2.5" />
    <CommonPageHeader title="Nhà cung cấp" description="Đại lý, nhà phân phối giao hàng cho tiệm" icon="i-lucide-building-2">
      <template #actions><UButton icon="i-lucide-plus" label="Thêm" size="lg" @click="openNew" /></template>
    </CommonPageHeader>

    <div v-if="status === 'pending' && !suppliers?.length" class="space-y-2"><USkeleton v-for="i in 3" :key="i" class="h-20 w-full rounded-2xl" /></div>

    <div v-else-if="!suppliers?.length" class="flex flex-col items-center rounded-3xl border-2 border-dashed border-paper-line bg-white/60 px-6 py-12 text-center">
      <UIcon name="i-lucide-building-2" class="size-10 text-brand-600" />
      <p class="mt-3 text-lg font-bold">Chưa có nhà cung cấp</p>
      <p class="mt-1 text-slate-500">Không bắt buộc — phiếu nhập vẫn lập được khi không ghi nhà cung cấp.</p>
      <UButton icon="i-lucide-plus" label="Thêm nhà cung cấp" size="lg" class="mt-4" @click="openNew" />
    </div>

    <ul v-else class="divide-y divide-paper-line overflow-hidden rounded-3xl border border-paper-line bg-white">
      <li v-for="s in suppliers" :key="s.id" class="flex items-center gap-3 px-4 py-3" :class="{ 'bg-paper/60': !s.isActive }">
        <span class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 font-bold text-brand-700">{{ s.name.charAt(0).toUpperCase() }}</span>
        <div class="min-w-0 flex-1">
          <p class="truncate font-semibold" :class="{ 'text-slate-400 line-through': !s.isActive }">
            {{ s.name }} <span class="ms-1 text-xs font-medium text-slate-400">{{ s.code }}</span>
          </p>
          <p class="truncate text-sm text-slate-500">
            <a v-if="s.phone" :href="`tel:${s.phone.replace(/\s/g, '')}`" class="text-brand-700 hover:underline" @click.stop>{{ s.phone }}</a>
            <template v-if="s.phone"> · </template>{{ s.receiptCount }} phiếu nhập<template v-if="s.note"> · {{ s.note }}</template>
          </p>
          <p v-if="fullAddress(s)" class="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-400">
            <UIcon name="i-lucide-map-pin" class="size-3.5 shrink-0" /><span class="truncate">{{ fullAddress(s) }}</span>
          </p>
        </div>
        <UButton icon="i-lucide-pencil" color="neutral" variant="ghost" :aria-label="`Sửa ${s.name}`" @click="openEdit(s)" />
        <USwitch :model-value="s.isActive" :aria-label="s.isActive ? `Ngừng giao dịch ${s.name}` : `Mở lại ${s.name}`" @update:model-value="v => toggle(s, v)" />
      </li>
    </ul>

    <UModal v-model:open="open" :title="editing ? 'Sửa nhà cung cấp' : 'Tạo nhà cung cấp'" :ui="{ content: 'sm:max-w-3xl' }">
      <template #body>
        <form class="space-y-4" @submit.prevent="save">
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Tên nhà cung cấp" required :error="errors.name">
              <UInput v-model="form.name" size="lg" class="w-full" autofocus placeholder="Bắt buộc" />
            </UFormField>
            <UFormField label="Mã nhà cung cấp" :error="errors.code" :help="editing ? undefined : 'Để trống để tự sinh (NCC000001…)'">
              <UInput v-model="form.code" size="lg" class="w-full" placeholder="Tự động" />
            </UFormField>
            <UFormField label="Điện thoại" :error="errors.phone">
              <UInput v-model="form.phone" type="tel" inputmode="tel" size="lg" class="w-full" />
            </UFormField>
            <UFormField label="Email" :error="errors.email">
              <UInput v-model="form.email" type="email" inputmode="email" size="lg" class="w-full" placeholder="email@gmail.com" />
            </UFormField>
          </div>

          <section class="rounded-2xl border border-paper-line">
            <button type="button" class="flex w-full items-center justify-between px-4 py-3 font-semibold" :aria-expanded="addressOpen" @click="addressOpen = !addressOpen">
              Địa chỉ
              <UIcon :name="addressOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-4 text-slate-500" />
            </button>
            <div v-show="addressOpen" class="grid gap-4 px-4 pb-4 sm:grid-cols-2">
              <UFormField label="Địa chỉ" class="sm:col-span-2" :error="errors.address">
                <UInput v-model="form.address" size="lg" class="w-full" placeholder="Số nhà, tên đường" />
              </UFormField>
              <UFormField label="Tỉnh/Thành phố" :error="errors.province">
                <USelectMenu
                  v-model="form.province" :items="provinces" size="lg" class="w-full" placeholder="Chọn Tỉnh/Thành phố"
                  :search-input="{ placeholder: 'Tìm tỉnh…' }" clear
                />
              </UFormField>
              <UFormField label="Phường/Xã" :error="errors.ward">
                <UInput v-model="form.ward" size="lg" class="w-full" placeholder="VD: Phường Bến Thành" />
              </UFormField>
            </div>
          </section>

          <UFormField label="Ghi chú" :error="errors.note">
            <UTextarea v-model="form.note" :rows="2" class="w-full" placeholder="Lịch giao hàng, người liên hệ…" />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton label="Huỷ" color="neutral" variant="ghost" @click="open = false" />
            <UButton type="submit" label="Lưu" :loading="saving" />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
