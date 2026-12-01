<script setup lang="ts">
/** Form sản phẩm dùng chung cho Thêm / Sửa — FE/quan-tri.md §2.2 */
import type { Form, FormErrorEvent } from '@nuxt/ui'
import {
  BASE_UNITS, productCreateSchema, productUpdateSchema,
  type ProductCreateInput, type UnitInput,
} from '#shared/schemas/catalog'
import type { ProductDetail } from '#shared/types/catalog'
import type { CompressedImage } from '~/utils/image'

const props = defineProps<{ product?: ProductDetail }>()
const emit = defineEmits<{ saved: [ProductDetail] }>()

const isEdit = computed(() => !!props.product)
const api = useApi()
const toast = useToast()
const { active: categories } = useCategories()
const form = useTemplateRef<Form<ProductCreateInput>>('form')

type State = Omit<ProductCreateInput, 'units'> & { units: UnitInput[]; isActive: boolean }
const p = props.product
const state = reactive<State>({
  name: p?.name ?? '',
  code: p?.code ?? null,
  categoryId: p?.categoryId ?? null,
  baseUnit: p?.baseUnit ?? 'lon',
  barcode: p?.barcode ?? null,
  salePrice: p?.salePrice ?? (undefined as unknown as number),
  minStock: p?.minStock ?? 0,
  maxStock: p?.maxStock ?? null,
  brand: p?.brand ?? null,
  location: p?.location ?? null,
  weight: p?.weight ?? null,
  trackExpiry: p?.trackExpiry ?? false,
  isQuickPick: p?.isQuickPick ?? false,
  units: p?.units.map(u => ({ id: u.id, unitName: u.unitName, factor: u.factor, barcode: u.barcode, salePrice: u.salePrice })) ?? [],
  openingStock: undefined,
  costPrice: undefined,
  isActive: p?.isActive ?? true,
})

// ===== Ảnh: chọn ở form, gửi sau khi lưu sản phẩm =====
const currentImage = props.product ? productImageUrl(props.product) : null
const pendingImage = ref<CompressedImage | null>(null)
const removeImage = ref(false)
const imagePreview = computed(() => pendingImage.value?.url ?? (removeImage.value ? null : currentImage))
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const imageBusy = ref(false)
async function onPickImage(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  imageBusy.value = true
  try {
    if (pendingImage.value) URL.revokeObjectURL(pendingImage.value.url)
    pendingImage.value = await compressImage(file)
    removeImage.value = false
  } catch (err) {
    toast.add({ title: (err as Error).message, color: 'error' })
  } finally { imageBusy.value = false }
}
function clearImage() {
  if (pendingImage.value) URL.revokeObjectURL(pendingImage.value.url)
  pendingImage.value = null
  removeImage.value = !!currentImage
}
onBeforeUnmount(() => { if (pendingImage.value) URL.revokeObjectURL(pendingImage.value.url) })

/** Gửi ảnh sau khi đã có id sản phẩm. Lỗi ảnh không làm mất sản phẩm đã lưu. */
async function syncImage(saved: ProductDetail): Promise<ProductDetail> {
  try {
    if (pendingImage.value) {
      const { imageVersion } = await api.put<{ imageVersion: number }>(`/api/products/${saved.id}/image`, { mime: pendingImage.value.mime, data: pendingImage.value.data })
      return { ...saved, imageVersion }
    }
    if (removeImage.value) {
      await api.del(`/api/products/${saved.id}/image`)
      return { ...saved, imageVersion: null }
    }
  } catch {
    toast.add({ title: 'Đã lưu hàng hoá nhưng chưa lưu được ảnh — thử chọn lại ảnh', color: 'warning' })
  }
  return saved
}

const categoryItems = computed(() => [{ label: 'Không có danh mục', value: null }, ...categories.value.map(c => ({ label: c.name, value: c.id }))])
const schema = computed(() => (isEdit.value ? productUpdateSchema : productCreateSchema))
const formState = computed(() => (isEdit.value
  ? { ...withoutCreateOnly(state), version: props.product!.version }
  : withoutEditOnly(state)))

function withoutCreateOnly(s: State) {
  const { openingStock: _o, costPrice: _c, ...rest } = s
  return rest
}
function withoutEditOnly(s: State) {
  const { isActive: _a, ...rest } = s
  return rest
}

const saving = ref(false)
const serverError = ref('')
const conflict = ref(false)

async function onSubmit() {
  saving.value = true
  serverError.value = ''
  conflict.value = false
  try {
    const body = formState.value as Record<string, unknown>
    const saved = await syncImage(isEdit.value
      ? await api.patch<ProductDetail>(`/api/products/${props.product!.id}`, body)
      : await api.post<ProductDetail>('/api/products', body))
    toast.add({ title: isEdit.value ? 'Đã lưu thay đổi' : `Đã thêm "${saved.name}"`, color: 'success', icon: 'i-lucide-check' })
    emit('saved', saved)
  } catch (e) {
    if (!(e instanceof ApiError)) throw e
    if (e.code === 'VALIDATION_ERROR' && e.details) {
      form.value?.setErrors(Object.entries(e.details).map(([name, message]) => ({ name, message })))
    } else if (e.code === 'VERSION_CONFLICT') {
      conflict.value = true
    } else if (e.status && e.status < 500) {
      serverError.value = e.message
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } finally {
    saving.value = false
  }
}

function onError(e: FormErrorEvent) {
  const first = e.errors[0]
  if (first?.id) document.getElementById(first.id)?.focus()
}
</script>

<template>
  <UForm
    ref="form" :schema="schema" :state="formState" novalidate
    class="space-y-5 pb-24 md:pb-0" @submit="onSubmit" @error="onError"
  >
    <UAlert v-if="serverError" color="error" variant="subtle" icon="i-lucide-circle-alert" :title="serverError" data-testid="form-error" />
    <UAlert
      v-if="conflict" color="warning" variant="subtle" icon="i-lucide-refresh-cw"
      title="Sản phẩm vừa được sửa ở nơi khác"
      description="Tải lại để xem bản mới nhất rồi sửa tiếp — tránh ghi đè thay đổi của người khác."
      :actions="[{ label: 'Tải lại trang', color: 'warning', onClick: () => reloadNuxtApp() }]"
    />

    <!-- Thông tin hàng -->
    <section class="rounded-3xl border border-paper-line bg-white p-5 md:p-6">
      <h2 class="mb-4 flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-package" class="size-5 text-brand-700" />Thông tin hàng</h2>
      <div class="flex flex-col gap-5 md:flex-row">
        <!-- Ảnh -->
        <div class="flex shrink-0 items-center gap-4 md:flex-col md:items-stretch">
          <button
            type="button" class="relative flex size-28 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-paper-line bg-paper transition hover:border-brand-300 md:size-36"
            :aria-label="imagePreview ? 'Đổi ảnh' : 'Thêm ảnh'" @click="fileInput?.click()"
          >
            <img v-if="imagePreview" :src="imagePreview" alt="" class="size-full object-contain">
            <span v-else class="flex flex-col items-center gap-1 text-slate-400">
              <UIcon :name="imageBusy ? 'i-lucide-loader-circle' : 'i-lucide-image-plus'" class="size-8" :class="{ 'animate-spin': imageBusy }" />
              <span class="text-xs font-medium">Thêm ảnh</span>
            </span>
          </button>
          <input ref="fileInput" type="file" accept="image/*" class="hidden" data-testid="image-input" @change="onPickImage">
          <div class="flex flex-wrap gap-1 md:justify-center">
            <template v-if="imagePreview">
              <UButton icon="i-lucide-image-up" label="Đổi" color="neutral" variant="ghost" size="sm" @click="fileInput?.click()" />
              <UButton icon="i-lucide-trash-2" label="Gỡ" color="error" variant="ghost" size="sm" @click="clearImage" />
            </template>
            <p v-else class="max-w-36 text-xs text-slate-500 md:text-center">Chụp hoặc chọn ảnh — tự thu nhỏ</p>
          </div>
        </div>
        <div class="grid flex-1 content-start gap-4 md:grid-cols-2">
        <UFormField label="Tên hàng" name="name" required class="md:col-span-2">
          <UInput v-model="state.name" placeholder="VD: Coca-Cola lon 320ml" size="xl" class="w-full" :autofocus="!isEdit" />
        </UFormField>
        <UFormField label="Danh mục" name="categoryId">
          <USelect v-model="state.categoryId" :items="categoryItems" size="xl" class="w-full" placeholder="Chọn danh mục" />
        </UFormField>
        <UFormField label="Đơn vị bán lẻ (đơn vị gốc)" name="baseUnit" required>
          <UInput v-model="state.baseUnit" list="base-units" size="xl" class="w-full" />
          <datalist id="base-units"><option v-for="b in BASE_UNITS" :key="b" :value="b" /></datalist>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <UButton
              v-for="b in BASE_UNITS" :key="b" :label="b" size="xs" :variant="state.baseUnit === b ? 'solid' : 'soft'"
              :color="state.baseUnit === b ? 'primary' : 'neutral'" @click="state.baseUnit = b"
            />
          </div>
        </UFormField>
        <UFormField label="Mã hàng" name="code" :help="isEdit ? undefined : 'Để trống để tự sinh (SP00001…)'">
          <UInput v-model="state.code as string" placeholder="Tự sinh" size="xl" class="w-full" />
        </UFormField>
        <UFormField label="Mã vạch" name="barcode" help="Mã in trên lon/chai — quét bằng máy quét">
          <UInput v-model="state.barcode as string" inputmode="numeric" placeholder="Không bắt buộc" icon="i-lucide-scan-barcode" size="xl" class="w-full" />
        </UFormField>
        </div>
      </div>
    </section>

    <!-- Thông tin thêm -->
    <section class="rounded-3xl border border-paper-line bg-white p-5 md:p-6">
      <h2 class="mb-4 flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-info" class="size-5 text-brand-700" />Thông tin thêm</h2>
      <div class="grid gap-4 md:grid-cols-3">
        <UFormField label="Thương hiệu" name="brand">
          <UInput v-model="state.brand as string" placeholder="VD: Coca-Cola" size="xl" class="w-full" />
        </UFormField>
        <UFormField label="Vị trí" name="location" help="Để ở đâu trong tiệm">
          <UInput v-model="state.location as string" placeholder="VD: Tủ lạnh 1, kệ A" size="xl" class="w-full" />
        </UFormField>
        <UFormField label="Trọng lượng / dung tích" name="weight">
          <UInput v-model="state.weight as string" placeholder="VD: 320ml, 55gr" size="xl" class="w-full" />
        </UFormField>
      </div>
    </section>

    <!-- Giá & tồn kho -->
    <section class="rounded-3xl border border-paper-line bg-white p-5 md:p-6">
      <h2 class="mb-4 flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-tag" class="size-5 text-brand-700" />Giá & tồn kho</h2>
      <div class="grid gap-4 md:grid-cols-2">
        <UFormField :label="`Giá bán 1 ${state.baseUnit || 'đơn vị'}`" name="salePrice" required>
          <CommonMoneyInput v-model="state.salePrice" />
        </UFormField>
        <UFormField label="Cảnh báo khi tồn còn ≤" name="minStock" :help="`Tính theo ${state.baseUnit || 'đơn vị gốc'}`">
          <UInputNumber v-model="state.minStock" :min="0" :max="100000" size="xl" class="w-full" />
        </UFormField>
        <UFormField label="Tồn tối đa" name="maxStock" help="Không bắt buộc — để biết định mức tồn">
          <UInputNumber v-model="state.maxStock as number" :min="0" :max="1000000" placeholder="Không giới hạn" size="xl" class="w-full" />
        </UFormField>
        <div class="hidden md:block" />

        <template v-if="!isEdit">
          <UFormField label="Tồn đầu kỳ" name="openingStock" :help="`Số ${state.baseUnit || 'đơn vị'} đang có (chuyển từ sổ cũ). Sau này tồn tự đổi theo nhập/bán.`">
            <UInputNumber v-model="state.openingStock" :min="0" placeholder="0" size="xl" class="w-full" />
          </UFormField>
          <UFormField :label="`Giá vốn 1 ${state.baseUnit || 'đơn vị'}`" name="costPrice" help="Giá nhập ước tính — để tính lãi">
            <CommonMoneyInput v-model="state.costPrice" />
          </UFormField>
        </template>
        <div v-else class="grid grid-cols-2 gap-3 rounded-2xl bg-paper p-4 md:col-span-2">
          <div>
            <p class="text-sm text-slate-500">Tồn kho hiện tại</p>
            <p class="mt-1"><CommonStockBadge :qty="product!.stockQty" :min="product!.minStock" :unit="product!.baseUnit" /></p>
          </div>
          <div>
            <p class="text-sm text-slate-500">Giá vốn bình quân</p>
            <p class="money mt-1 font-semibold">{{ formatVnd(product!.costPrice ?? 0) }}đ</p>
          </div>
          <p class="col-span-2 flex items-start gap-1.5 text-xs text-slate-500">
            <UIcon name="i-lucide-info" class="mt-0.5 size-3.5 shrink-0" />
            Tồn kho và giá vốn tự cập nhật khi nhập hàng, bán hàng, kiểm kho — không sửa tay ở đây.
          </p>
        </div>
      </div>
    </section>

    <!-- Đơn vị quy đổi -->
    <section class="rounded-3xl border border-paper-line bg-white p-5 md:p-6">
      <h2 class="mb-1 flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-boxes" class="size-5 text-brand-700" />Đơn vị quy đổi</h2>
      <p class="mb-4 text-sm text-slate-500">Nhập theo thùng, bán theo {{ state.baseUnit || 'lon' }} — tồn kho luôn tính theo {{ state.baseUnit || 'đơn vị gốc' }}.</p>
      <AdminUnitsEditor v-model="state.units" :base-unit="state.baseUnit" :sale-price="state.salePrice" />
    </section>

    <!-- Tuỳ chọn -->
    <section class="space-y-4 rounded-3xl border border-paper-line bg-white p-5 md:p-6">
      <h2 class="flex items-center gap-2 text-lg font-bold"><UIcon name="i-lucide-sliders-horizontal" class="size-5 text-brand-700" />Tuỳ chọn</h2>
      <USwitch v-model="state.isQuickPick" size="lg" label="Hiện ở lưới “Hay bán”" description="Nút bấm nhanh trên màn hình bán hàng" />
      <USwitch v-model="state.trackExpiry" size="lg" label="Theo dõi hạn sử dụng" description="Sữa, nước ép… — nhập hạn khi nhập hàng, cảnh báo sắp hết hạn" />
      <USwitch v-if="isEdit" v-model="state.isActive" size="lg" label="Đang bán" description="Tắt để ngừng bán (không xoá, lịch sử vẫn giữ)" />
    </section>

    <!-- Thanh lưu (dính đáy trên điện thoại) -->
    <div class="fixed inset-x-0 bottom-0 z-20 border-t border-paper-line bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
      <div class="mx-auto flex max-w-6xl gap-2 md:justify-end">
        <UButton to="/admin/products" label="Huỷ" color="neutral" variant="outline" size="xl" class="flex-1 justify-center md:flex-none" />
        <UButton
          type="submit" :label="isEdit ? 'Lưu thay đổi' : 'Thêm hàng hoá'" icon="i-lucide-check" size="xl"
          :loading="saving" class="flex-[2] justify-center md:flex-none"
        />
      </div>
    </div>
  </UForm>
</template>
