<script setup lang="ts">
/** Nhà cung cấp — FE/quan-tri.md §3. Không xoá, chỉ ngừng giao dịch. */
import { supplierCreateSchema } from '#shared/schemas/purchase'
import type { SupplierDto } from '#shared/types/purchase'

definePageMeta({ layout: 'admin', roles: ['owner'] })
useHead({ title: 'Nhà cung cấp · Tạp hoá' })

const api = useApi()
const toast = useToast()
const { suppliers, status, refresh } = useSuppliers()

const open = ref(false)
const editing = ref<SupplierDto | null>(null)
const form = reactive({ name: '', phone: '', note: '' })
const saving = ref(false)

function openNew() { editing.value = null; Object.assign(form, { name: '', phone: '', note: '' }); open.value = true }
function openEdit(s: SupplierDto) { editing.value = s; Object.assign(form, { name: s.name, phone: s.phone ?? '', note: s.note ?? '' }); open.value = true }

async function save() {
  const parsed = supplierCreateSchema.safeParse(form)
  if (!parsed.success) return toast.add({ title: parsed.error.issues[0]!.message, color: 'warning' })
  saving.value = true
  try {
    if (editing.value) await api.patch(`/api/suppliers/${editing.value.id}`, parsed.data)
    else await api.post('/api/suppliers', parsed.data)
    toast.add({ title: editing.value ? 'Đã lưu' : `Đã thêm "${parsed.data.name}"`, color: 'success' })
    open.value = false
    await refresh()
  } catch (e) { if (e instanceof ApiError && e.status < 500) toast.add({ title: e.message, color: 'error' }) } finally { saving.value = false }
}

async function toggle(s: SupplierDto, isActive: boolean) {
  try {
    await api.patch(`/api/suppliers/${s.id}`, { isActive })
    toast.add({ title: isActive ? `Đã mở lại “${s.name}”` : `Đã ngừng giao dịch “${s.name}”`, color: 'success' })
    await refresh()
  } catch { /* useApi đã báo */ }
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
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
          <p class="truncate font-semibold" :class="{ 'text-slate-400 line-through': !s.isActive }">{{ s.name }}</p>
          <p class="truncate text-sm text-slate-500">
            <a v-if="s.phone" :href="`tel:${s.phone.replace(/\s/g, '')}`" class="text-brand-700 hover:underline" @click.stop>{{ s.phone }}</a>
            <template v-if="s.phone"> · </template>{{ s.receiptCount }} phiếu nhập<template v-if="s.note"> · {{ s.note }}</template>
          </p>
        </div>
        <UButton icon="i-lucide-pencil" color="neutral" variant="ghost" :aria-label="`Sửa ${s.name}`" @click="openEdit(s)" />
        <USwitch :model-value="s.isActive" :aria-label="s.isActive ? `Ngừng giao dịch ${s.name}` : `Mở lại ${s.name}`" @update:model-value="v => toggle(s, v)" />
      </li>
    </ul>

    <UModal v-model:open="open" :title="editing ? 'Sửa nhà cung cấp' : 'Thêm nhà cung cấp'">
      <template #body>
        <form class="space-y-4" @submit.prevent="save">
          <UFormField label="Tên" required><UInput v-model="form.name" size="lg" class="w-full" autofocus placeholder="VD: Đại lý Minh Phát" /></UFormField>
          <UFormField label="Số điện thoại"><UInput v-model="form.phone" type="tel" size="lg" class="w-full" /></UFormField>
          <UFormField label="Ghi chú"><UTextarea v-model="form.note" :rows="3" class="w-full" placeholder="Lịch giao hàng, người liên hệ…" /></UFormField>
          <div class="flex justify-end gap-2">
            <UButton label="Huỷ" color="neutral" variant="ghost" @click="open = false" />
            <UButton type="submit" label="Lưu" :loading="saving" />
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
