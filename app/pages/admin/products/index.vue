<script setup lang="ts">
/** Danh sách hàng hoá — FE/quan-tri.md §2.1. API: GET /api/products (BE/api.md §3) */
import type { Paged, ProductListItem } from '#shared/types/catalog'

definePageMeta({ layout: 'admin', roles: ['owner'], wide: true })
useHead({ title: 'Hàng hoá · Tạp hoá' })

const api = useApi()
const route = useRoute()
const router = useRouter()
const { active: categories } = useCategories()

// Bộ lọc lưu trên URL → tải lại / bấm Back vẫn giữ (FE/quan-tri.md §1)
type Tab = 'active' | 'low' | 'inactive' | 'all'
const tabs: { value: Tab; label: string; icon: string }[] = [
  { value: 'active', label: 'Đang bán', icon: 'i-lucide-circle-check' },
  { value: 'low', label: 'Sắp hết', icon: 'i-lucide-triangle-alert' },
  { value: 'inactive', label: 'Ngừng bán', icon: 'i-lucide-circle-pause' },
  { value: 'all', label: 'Tất cả', icon: 'i-lucide-list' },
]
const tab = computed<Tab>(() => (tabs.some(t => t.value === route.query.tab) ? route.query.tab as Tab : 'active'))
const categoryId = computed(() => (route.query.cat ? Number(route.query.cat) : null))
const page = computed(() => Math.max(1, Number(route.query.page) || 1))
const search = ref(typeof route.query.q === 'string' ? route.query.q : '')

function setQuery(patch: Record<string, string | number | null | undefined>) {
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries({ ...route.query, ...patch })) if (v !== null && v !== undefined && v !== '') query[k] = String(v)
  router.replace({ query })
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => setQuery({ q: v.trim() || null, page: null }), 300)
})

const params = computed(() => ({
  search: (route.query.q as string) || undefined,
  categoryId: categoryId.value ?? undefined,
  status: tab.value === 'inactive' ? 'inactive' : tab.value === 'all' ? 'all' : 'active',
  lowStock: tab.value === 'low' ? 'true' : undefined,
  page: page.value,
  pageSize: 20,
}))

const { data, status, error, refresh } = await useAsyncData(
  'products', () => api.get<Paged<ProductListItem>>('/api/products', params.value),
  { server: false, watch: [params] },
)
const filtering = computed(() => !!(params.value.search || params.value.categoryId || tab.value !== 'active'))
// Bấm 1 dòng → mở khung chi tiết ngay dưới dòng đó (bấm lại để đóng)
const expanded = ref<number | null>(null)
const closing = ref<number | null>(null)          // khung đang thu lại (còn trên trang tới khi chạy xong)
/**
 * Chống "giật" khi đang mở dòng A mà bấm dòng B:
 * - A nằm trên B và trang đủ chỗ cuộn → gỡ A ngay + cuộn bù đúng chiều cao A → B đứng yên dưới ngón tay/chuột.
 * - Không cuộn bù được (đang ở đầu trang) → A thu lại mượt, B trượt lên từ từ thay vì nhảy.
 */
async function toggle(id: number, e: MouseEvent) {
  const row = e.currentTarget as HTMLElement
  const prev = expanded.value
  if (prev === id) { closing.value = id; expanded.value = null; return }
  if (prev === null) { expanded.value = id; return }

  // Tìm trong ĐÚNG danh sách vừa bấm (bảng máy tính và thẻ điện thoại cùng nằm trong trang, 1 cái bị ẩn)
  const prevPanel = row.closest('table, ul')?.querySelector<HTMLElement>(`[data-panel="${prev}"]`)
  const box = (prevPanel?.closest('tr') as HTMLElement | null) ?? prevPanel
  const rect = box?.getBoundingClientRect()
  const above = !!rect && rect.top < row.getBoundingClientRect().top
  if (rect && above && window.scrollY >= rect.height) {
    const before = row.getBoundingClientRect().top
    closing.value = null
    expanded.value = id
    await nextTick()
    window.scrollBy({ top: row.getBoundingClientRect().top - before, behavior: 'instant' })
  } else {
    closing.value = prev
    expanded.value = id
  }
}
const shown = (id: number) => expanded.value === id || closing.value === id
watch(params, () => { expanded.value = null; closing.value = null })

const categoryItems = computed(() => [{ label: 'Tất cả danh mục', value: null }, ...categories.value.map(c => ({ label: c.name, value: c.id }))])
</script>

<template>
  <CommonPageHeader title="Hàng hoá" description="Danh sách đồ uống, giá bán, tồn kho" icon="i-lucide-package">
    <template #actions>
      <UButton to="/admin/categories" icon="i-lucide-folder-tree" color="neutral" variant="outline" size="lg" aria-label="Danh mục">
        <span class="hidden sm:inline">Danh mục</span>
      </UButton>
      <UButton to="/admin/products/import" icon="i-lucide-file-spreadsheet" color="neutral" variant="outline" size="lg" aria-label="Nhập Excel">
        <span class="hidden sm:inline">Nhập Excel</span>
      </UButton>
      <UButton to="/admin/products/new" icon="i-lucide-plus" label="Thêm hàng hoá" size="lg" />
    </template>
  </CommonPageHeader>

  <!-- Bộ lọc -->
  <div class="mb-4 space-y-3 rounded-3xl border border-paper-line bg-white p-3 md:p-4">
    <div class="flex flex-col gap-3 md:flex-row">
      <UInput
        v-model="search" icon="i-lucide-search" placeholder="Tìm tên, mã, mã vạch… (không dấu cũng được)"
        size="xl" class="flex-1" :ui="{ base: 'bg-paper' }" aria-label="Tìm hàng hoá"
      >
        <template v-if="search" #trailing>
          <UButton icon="i-lucide-x" color="neutral" variant="link" aria-label="Xoá tìm kiếm" @click="search = ''" />
        </template>
      </UInput>
      <USelect
        :model-value="categoryId" :items="categoryItems" size="xl" class="md:w-60" aria-label="Lọc theo danh mục"
        @update:model-value="v => setQuery({ cat: v as number | null, page: null })"
      />
    </div>
    <div class="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="tablist">
      <UButton
        v-for="t in tabs" :key="t.value" :icon="t.icon" :label="t.label" role="tab" :aria-selected="tab === t.value"
        :color="tab === t.value ? (t.value === 'low' ? 'warning' : 'primary') : 'neutral'"
        :variant="tab === t.value ? 'solid' : 'ghost'" class="shrink-0 rounded-full"
        @click="setQuery({ tab: t.value === 'active' ? null : t.value, page: null })"
      />
    </div>
  </div>

  <!-- Đang tải -->
  <div v-if="status === 'pending' && !data" class="space-y-2">
    <USkeleton v-for="i in 5" :key="i" class="h-20 w-full rounded-2xl" />
  </div>

  <!-- Lỗi -->
  <div v-else-if="error" class="rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
    <p class="font-semibold text-red-800">Không tải được danh sách hàng hoá</p>
    <UButton label="Thử lại" icon="i-lucide-refresh-cw" color="error" variant="outline" class="mt-3" @click="refresh()" />
  </div>

  <!-- Trống -->
  <div v-else-if="data && !data.items.length" class="flex flex-col items-center rounded-3xl border-2 border-dashed border-paper-line bg-white/60 px-6 py-14 text-center">
    <span class="flex size-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
      <UIcon :name="filtering ? 'i-lucide-search-x' : 'i-lucide-package-open'" class="size-8" />
    </span>
    <template v-if="filtering">
      <p class="mt-4 text-lg font-bold">Không có hàng hoá phù hợp</p>
      <UButton label="Xoá bộ lọc" color="neutral" variant="outline" class="mt-3" @click="search = ''; router.replace({ query: {} })" />
    </template>
    <template v-else>
      <p class="mt-4 text-lg font-bold">Chưa có hàng hoá nào</p>
      <p class="mt-1 max-w-sm text-slate-500">Thêm từng món, hoặc nhập cả danh sách từ file Excel (kể cả file xuất từ KiotViet).</p>
      <div class="mt-5 flex flex-wrap justify-center gap-2">
        <UButton to="/admin/products/new" icon="i-lucide-plus" label="Thêm hàng hoá" size="lg" />
        <UButton to="/admin/products/import" icon="i-lucide-file-spreadsheet" label="Nhập từ Excel" color="neutral" variant="outline" size="lg" />
      </div>
    </template>
  </div>

  <template v-else-if="data">
    <p class="mb-2 text-sm text-slate-500">{{ formatVnd(data.total) }} mặt hàng</p>

    <!-- Điện thoại: thẻ -->
    <ul class="space-y-2 md:hidden">
      <li v-for="p in data.items" :key="p.id" class="overflow-hidden rounded-2xl border bg-white" :class="expanded === p.id ? 'border-brand-400 ring-2 ring-brand-100' : 'border-paper-line'">
        <button type="button" class="flex w-full items-center gap-3 p-3 text-left active:bg-paper" :class="{ 'opacity-60': !p.isActive && expanded !== p.id }" :aria-expanded="expanded === p.id" @click="toggle(p.id, $event)">
          <span class="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-50 font-bold text-brand-700">
            <img v-if="p.imageVersion" :src="productImageUrl(p)!" alt="" class="size-full object-cover" loading="lazy">
            <template v-else>{{ p.name.charAt(0).toUpperCase() }}</template>
          </span>
          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-1.5 font-semibold">
              <span class="truncate">{{ p.name }}</span>
              <UIcon v-if="p.isQuickPick" name="i-lucide-star" class="size-3.5 shrink-0 text-awning" />
            </span>
            <span class="mt-0.5 block truncate text-xs text-slate-500">{{ p.code }} · {{ p.categoryName ?? 'Chưa phân loại' }}<template v-if="p.unitCount"> · +{{ p.unitCount }} đơn vị</template></span>
          </span>
          <span class="shrink-0 text-right">
            <span class="money block font-bold">{{ formatVnd(p.salePrice) }}đ</span>
            <CommonStockBadge :qty="p.stockQty" :min="p.minStock" class="mt-1" />
          </span>
        </button>
        <CommonExpand v-if="shown(p.id)" :data-panel="p.id" :closing="closing === p.id && expanded !== p.id" @closed="closing = null">
          <AdminProductDetailPanel :product="p" class="border-t border-paper-line" @changed="refresh()" />
        </CommonExpand>
      </li>
    </ul>

    <!-- Máy tính: bảng -->
    <div class="hidden overflow-hidden rounded-3xl border border-paper-line bg-white md:block">
      <table class="w-full text-left">
        <thead class="border-b border-paper-line bg-paper/70 text-sm text-slate-500">
          <tr>
            <th class="px-5 py-3 font-semibold">Hàng hoá</th>
            <th class="px-4 py-3 font-semibold">Danh mục</th>
            <th class="px-4 py-3 text-right font-semibold">Giá bán</th>
            <th class="px-4 py-3 text-right font-semibold">Giá vốn</th>
            <th class="px-4 py-3 text-right font-semibold">Tồn kho</th>
            <th class="w-14 px-4 py-3" />
          </tr>
        </thead>
        <tbody class="divide-y divide-paper-line">
          <template v-for="p in data.items" :key="p.id">
          <tr
            class="cursor-pointer transition" :aria-expanded="expanded === p.id"
            :class="[expanded === p.id ? 'bg-brand-50/60' : 'hover:bg-brand-50/40', { 'opacity-60': !p.isActive && expanded !== p.id }]"
            @click="toggle(p.id, $event)"
          >
            <td class="px-5 py-3">
              <div class="flex items-center gap-3">
              <span class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-paper">
                <img v-if="p.imageVersion" :src="productImageUrl(p)!" alt="" class="size-full object-cover" loading="lazy">
                <UIcon v-else name="i-lucide-package" class="size-5 text-slate-300" />
              </span>
              <div class="min-w-0">
              <p class="flex items-center gap-1.5 font-semibold">
                {{ p.name }}
                <UIcon v-if="p.isQuickPick" name="i-lucide-star" class="size-3.5 text-awning" title="Hay bán" />
                <UBadge v-if="!p.isActive" color="neutral" variant="soft" size="sm">Ngừng bán</UBadge>
              </p>
              <p class="mt-0.5 text-xs text-slate-500">
                {{ p.code }}<template v-if="p.barcode"> · {{ p.barcode }}</template><template v-if="p.unitCount"> · +{{ p.unitCount }} đơn vị quy đổi</template>
              </p>
              </div>
              </div>
            </td>
            <td class="px-4 py-3 text-sm text-slate-600">{{ p.categoryName ?? '—' }}</td>
            <td class="money px-4 py-3 text-right font-semibold">{{ formatVnd(p.salePrice) }}<span class="text-xs font-normal text-slate-400">/{{ p.baseUnit }}</span></td>
            <td class="money px-4 py-3 text-right text-slate-600">{{ p.costPrice ? formatVnd(p.costPrice) : '—' }}</td>
            <td class="px-4 py-3 text-right"><CommonStockBadge :qty="p.stockQty" :min="p.minStock" :unit="p.baseUnit" /></td>
            <td class="px-4 py-3 text-right">
              <UIcon :name="expanded === p.id ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-5 text-slate-400" />
            </td>
          </tr>
          <tr v-if="shown(p.id)">
            <td colspan="6" class="border-x-2 border-b-2 border-brand-300 p-0">
              <CommonExpand :data-panel="p.id" :closing="closing === p.id && expanded !== p.id" @closed="closing = null">
                <AdminProductDetailPanel :product="p" @changed="refresh()" />
              </CommonExpand>
            </td>
          </tr>
          </template>
        </tbody>
      </table>
    </div>

    <div v-if="data.total > data.pageSize" class="mt-5 flex justify-center">
      <UPagination :page="page" :total="data.total" :items-per-page="data.pageSize" @update:page="v => setQuery({ page: v === 1 ? null : v })" />
    </div>
  </template>
</template>
