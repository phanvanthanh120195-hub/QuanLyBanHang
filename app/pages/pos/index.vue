<script setup lang="ts">
import { CASH_BILLS } from '#shared/core/pricing'
/**
 * Màn hình bán hàng — FE/ban-hang-pos.md. Mục tiêu: < 10 giây / đơn, bấm bằng 1 tay.
 * API: GET /api/pos/catalog, POST /api/sales (BE/api.md §5)
 */
import type { SaleCreated } from '#shared/types/sale'
import type { PosProduct, PosUnit } from '~/stores/catalog'

definePageMeta({ layout: 'pos', roles: ['owner', 'seller'] })
useHead({ title: 'Bán hàng · Tạp hoá' })

const auth = useAuthStore()
const catalog = useCatalogStore()
const cart = useCartStore()
const api = useApi()
const toast = useToast()

// Chỉ dựng 1 khung giỏ hàng: cột phải (≥ 1024px) HOẶC bảng trượt (điện thoại)
const isDesktop = ref(false)
let mq: MediaQueryList | undefined
const onMq = () => { isDesktop.value = !!mq?.matches; if (isDesktop.value) cartOpen.value = false }

// ===== Catalog =====
async function loadCatalog(force = false) {
  await catalog.load(force)
  const removed = cart.reprice(catalog.byId)
  if (removed.length) toast.add({ title: `Đã bỏ khỏi giỏ (ngừng bán): ${removed.join(', ')}`, color: 'warning' })
}
function onVisible() { if (document.visibilityState === 'visible') loadCatalog() }
onMounted(() => {
  mq = window.matchMedia('(min-width: 1024px)')
  onMq()
  mq.addEventListener('change', onMq)
  loadCatalog(true)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('keydown', onHotkey)
})
onBeforeUnmount(() => {
  mq?.removeEventListener('change', onMq)
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('keydown', onHotkey)
})

// ===== Tab danh mục / tìm kiếm =====
type Tab = 'quick' | 'all' | number
const hasQuick = computed(() => catalog.products.some(p => p.isQuickPick))
const tab = ref<Tab>('quick')
const tabTouched = ref(false)
// Mặc định "Hay bán"; catalog tải xong mới biết có món hay bán không
watch(hasQuick, (v) => { if (!tabTouched.value) tab.value = v ? 'quick' : 'all' }, { immediate: true })
function pickTab(t: Tab) { tab.value = t; tabTouched.value = true }
const search = ref('')
const searchEl = useTemplateRef<{ inputRef?: HTMLInputElement }>('searchEl')

const shown = computed<PosProduct[]>(() => {
  if (search.value.trim()) return catalog.search(search.value)
  if (tab.value === 'quick') return catalog.products.filter(p => p.isQuickPick)
  if (tab.value === 'all') return catalog.products
  return catalog.products.filter(p => p.categoryId === tab.value)
})
const qtyInCart = (id: number) => cart.lines.filter(l => l.productId === id).reduce((n, l) => n + l.quantity * l.factor, 0)

function add(p: PosProduct, unit: PosUnit | null): boolean {
  const err = cart.add(p, unit)
  if (err) { toast.add({ title: err, color: 'warning', icon: 'i-lucide-package-x', duration: 2500 }); return false }
  retryable.value = false
  return true
}

function onSearchEnter() {
  const q = search.value.trim()
  if (!q) return
  const hit = catalog.byBarcode.get(q)
  if (hit) { add(hit.product, hit.unit); search.value = ''; return }
  const list = catalog.search(q)
  if (list.length === 1) { add(list[0]!, null); search.value = '' }
}

// ===== Máy quét mã vạch =====
useBarcodeScanner((code) => {
  const hit = catalog.byBarcode.get(code)
  if (!hit) {
    toast.add({ title: `Không tìm thấy mã ${code}`, color: 'error', icon: 'i-lucide-scan-barcode', duration: 2500 })
    return
  }
  if (!add(hit.product, hit.unit)) return
  toast.add({ title: `+1 ${hit.unit?.unitName ?? hit.product.baseUnit} ${hit.product.name}`, color: 'success', duration: 1200 })
})

// ===== Thanh toán =====
const cartOpen = ref(false)
const submitting = ref(false)
const retryable = ref(false)
const success = ref<SaleCreated | null>(null)
const successMethod = ref<'cash' | 'transfer'>('cash')
const priceChanged = ref<{ before: number; after: number } | null>(null)

async function pay() {
  if (submitting.value || cart.isEmpty) return
  const total = cart.totals.total
  const cashReceived = cart.cashReceived ?? total
  if (cart.method === 'cash' && cashReceived < total) return
  cart.pendingRequestId ??= crypto.randomUUID()        // GIỮ NGUYÊN qua các lần thử lại (BR10)
  submitting.value = true
  try {
    const res = await api.post<SaleCreated>('/api/sales', {
      requestId: cart.pendingRequestId,
      catalogVersion: catalog.data?.catalogVersion,
      lines: cart.lines.map(l => ({ productId: l.productId, unitId: l.unitId, quantity: l.quantity, lineDiscount: 0 })),
      discount: 0,
      expectedTotal: total,
      payment: cart.method === 'cash' ? { cash: total, transfer: 0, debt: 0 } : { cash: 0, transfer: total, debt: 0 },
      ...(cart.method === 'cash' ? { cashReceived } : {}),
    })
    successMethod.value = cart.method
    success.value = res
    cart.clear()
    cartOpen.value = false
    retryable.value = false
    catalog.load(true)                                   // cập nhật tồn kho nền
  } catch (e) {
    if (!(e instanceof ApiError)) throw e
    if (e.code === 'PRICE_CHANGED') {
      const before = total
      await loadCatalog(true)
      cart.pendingRequestId = null                       // nội dung đơn đã khác → yêu cầu mới
      priceChanged.value = { before, after: cart.totals.total }
    } else if (e.status === 0 || e.status >= 500) {
      retryable.value = true                             // giữ requestId: gửi lại không tạo trùng
    } else {
      toast.add({ title: e.message, color: 'error' })
      if (e.code === 'BUSINESS_RULE') cart.pendingRequestId = null
    }
  } finally {
    submitting.value = false
  }
}

async function confirmNewPrice() {
  priceChanged.value = null
  await pay()
}

// ===== Phím tắt (máy tính) =====
function onHotkey(e: KeyboardEvent) {
  const el = e.target as HTMLElement
  const typing = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'
  if (e.key === 'F2' || (e.key === '/' && !typing)) {
    e.preventDefault()
    searchEl.value?.inputRef?.focus()
  } else if (e.key === 'Enter' && !typing && !success.value && !priceChanged.value && !document.querySelector('[role="dialog"]')) {
    e.preventDefault()
    pay()
  } else if (e.key === 'Escape') {
    if (success.value) success.value = null
    else if (search.value) search.value = ''
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col lg:flex-row">
    <!-- ===== Lưới hàng ===== -->
    <section class="flex min-h-0 flex-1 flex-col">
      <header class="bg-brand-900 text-white">
        <div class="flex items-center gap-2 px-3 py-2">
          <BrandLogo inverted :size="34" :show-text="false" class="shrink-0" />
          <UInput
            ref="searchEl" v-model="search" data-scan-ok placeholder="Tìm món / quét mã…" icon="i-lucide-search" size="lg"
            class="min-w-0 flex-1 md:w-[15%] md:min-w-52 md:flex-none" :ui="{ base: 'bg-white text-slate-900' }" aria-label="Tìm món hoặc quét mã vạch"
            @keydown.enter.prevent="onSearchEnter"
          >
            <template v-if="search" #trailing>
              <UButton icon="i-lucide-x" color="neutral" variant="link" aria-label="Xoá tìm kiếm" @click="search = ''" />
            </template>
          </UInput>
          <!-- Khách đưa nhiều tờ lẻ: bấm từng tờ để cộng dồn (máy tính / máy tính bảng) -->
          <div class="hidden min-w-0 items-center gap-1.5 md:flex" role="group" aria-label="Cộng tiền khách đưa">
            <span class="shrink-0 ps-2 text-sm text-brand-100">Khách đưa</span>
            <button
              v-for="b in CASH_BILLS" :key="b" type="button" :disabled="cart.isEmpty"
              class="money h-9 shrink-0 rounded-lg bg-white/10 px-3 text-sm font-bold text-white transition hover:bg-white/20 active:bg-white/30 disabled:opacity-40"
              :aria-label="`Cộng ${formatVnd(b)} đồng vào tiền khách đưa`" @click="cart.addCash(b)"
            >+{{ formatVndShort(b) }}</button>
            <span v-if="cart.method === 'cash' && cart.cashReceived" class="money flex h-9 shrink-0 items-center gap-1 rounded-lg bg-awning px-2.5 text-sm font-extrabold text-amber-950" data-testid="cash-received-chip">
              {{ formatVnd(cart.cashReceived) }}đ
              <button type="button" class="rounded p-0.5 hover:bg-black/10" aria-label="Xoá tiền khách đưa" @click="cart.resetCash()"><UIcon name="i-lucide-x" class="size-3.5" /></button>
            </span>
          </div>
          <span class="flex-1" />
          <UButton to="/pos/history" icon="i-lucide-history" color="neutral" variant="ghost" class="text-white hover:bg-white/10" aria-label="Hoá đơn hôm nay" />
          <UButton v-if="auth.isOwner" to="/admin" icon="i-lucide-layout-dashboard" color="neutral" variant="ghost" class="text-white hover:bg-white/10" aria-label="Quản lý" />
          <UButton icon="i-lucide-log-out" color="neutral" variant="ghost" class="text-white hover:bg-white/10" :aria-label="`Đăng xuất ${auth.user?.displayName ?? ''}`" @click="auth.logout()" />
        </div>
        <BrandAwning :size="10" />
      </header>

      <!-- Tab danh mục -->
      <nav v-if="!search" class="flex gap-1.5 overflow-x-auto border-b border-paper-line bg-white px-3 py-2" aria-label="Danh mục">
        <UButton
          v-if="hasQuick" label="Hay bán" icon="i-lucide-star" class="shrink-0 rounded-full"
          :color="tab === 'quick' ? 'primary' : 'neutral'" :variant="tab === 'quick' ? 'solid' : 'soft'" @click="pickTab('quick')"
        />
        <UButton
          label="Tất cả" class="shrink-0 rounded-full"
          :color="tab === 'all' ? 'primary' : 'neutral'" :variant="tab === 'all' ? 'solid' : 'soft'" @click="pickTab('all')"
        />
        <UButton
          v-for="c in catalog.categories" :key="c.id" :label="c.name" class="shrink-0 rounded-full"
          :color="tab === c.id ? 'primary' : 'neutral'" :variant="tab === c.id ? 'solid' : 'soft'" @click="pickTab(c.id)"
        />
      </nav>

      <div class="min-h-0 flex-1 overflow-y-auto bg-paper p-3 pb-28 lg:pb-3">
        <div v-if="catalog.loading && !catalog.data" class="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          <USkeleton v-for="i in 8" :key="i" class="h-28 rounded-2xl" />
        </div>
        <div v-else-if="catalog.error && !catalog.data" class="flex flex-col items-center gap-3 py-16 text-center">
          <UIcon name="i-lucide-wifi-off" class="size-10 text-red-500" />
          <p class="font-semibold">Không tải được danh sách hàng</p>
          <UButton label="Thử lại" icon="i-lucide-refresh-cw" @click="loadCatalog(true)" />
        </div>
        <div v-else-if="!shown.length" class="flex flex-col items-center gap-2 py-16 text-center text-slate-500">
          <UIcon name="i-lucide-search-x" class="size-10" />
          <p v-if="search">Không có món “{{ search }}”</p>
          <p v-else-if="!catalog.products.length">Chưa có hàng hoá. <NuxtLink v-if="auth.isOwner" to="/admin/products/new" class="font-semibold text-brand-700 underline">Thêm hàng</NuxtLink></p>
          <p v-else>Danh mục này chưa có món</p>
        </div>
        <div v-else class="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          <PosProductTile v-for="p in shown" :key="p.id" :product="p" :in-cart="qtyInCart(p.id)" @add="u => add(p, u)" />
        </div>
      </div>
    </section>

    <!-- ===== Giỏ hàng: cột phải (máy tính) ===== -->
    <aside v-if="isDesktop" class="flex w-[400px] shrink-0 flex-col border-l border-paper-line bg-white">
      <div class="flex items-center justify-between border-b border-paper-line px-4 py-3">
        <p class="text-lg font-bold">Giỏ hàng</p>
        <UButton v-if="!cart.isEmpty" label="Xoá giỏ" icon="i-lucide-trash" color="neutral" variant="ghost" size="sm" @click="cart.clear()" />
      </div>
      <PosCartPanel class="min-h-0 flex-1" :submitting="submitting" :retryable="retryable" @pay="pay" />
    </aside>

    <!-- ===== Thanh dưới (điện thoại) ===== -->
    <div v-if="!isDesktop" class="fixed inset-x-0 bottom-0 z-20 border-t border-paper-line bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <button
        type="button" class="flex h-14 w-full items-center gap-3 rounded-2xl px-4 text-left font-bold transition"
        :class="cart.isEmpty ? 'bg-paper text-slate-400' : 'bg-brand-700 text-white shadow-lg shadow-brand-900/20'"
        :disabled="cart.isEmpty" data-testid="open-cart" @click="cartOpen = true"
      >
        <span class="relative">
          <UIcon name="i-lucide-shopping-cart" class="size-7" />
          <span v-if="cart.count" class="absolute -right-2 -top-1.5 flex min-w-5 items-center justify-center rounded-full bg-awning px-1 text-xs text-amber-950">{{ cart.count }}</span>
        </span>
        <span class="money flex-1 text-xl">{{ cart.isEmpty ? 'Giỏ trống' : `${formatVnd(cart.totals.total)}đ` }}</span>
        <span v-if="!cart.isEmpty" class="flex items-center gap-1">Thanh toán <UIcon name="i-lucide-chevron-right" class="size-5" /></span>
      </button>
    </div>

    <USlideover v-if="!isDesktop" v-model:open="cartOpen" side="bottom" title="Giỏ hàng" :ui="{ content: 'h-[88dvh] rounded-t-3xl', body: 'p-0 sm:p-0 flex flex-col' }">
      <template #body>
        <PosCartPanel class="min-h-0 flex-1" :submitting="submitting" :retryable="retryable" @pay="pay" />
      </template>
    </USlideover>

    <!-- Giá đổi -->
    <UModal :open="!!priceChanged" title="Giá đã thay đổi" :dismissible="false">
      <template #body>
        <div v-if="priceChanged" class="space-y-4 text-center">
          <p class="text-slate-600">Chủ tiệm vừa đổi giá. Tổng tiền mới:</p>
          <p class="money text-4xl font-extrabold">{{ formatVnd(priceChanged.after) }}đ</p>
          <p class="money text-slate-500 line-through">{{ formatVnd(priceChanged.before) }}đ</p>
          <div class="flex gap-2">
            <UButton label="Xem lại giỏ" color="neutral" variant="outline" size="lg" class="flex-1 justify-center" @click="priceChanged = null; cartOpen = true" />
            <UButton label="Thanh toán giá mới" icon="i-lucide-check" size="lg" class="flex-1 justify-center" @click="confirmNewPrice" />
          </div>
        </div>
      </template>
    </UModal>

    <PosSuccessOverlay v-if="success" :sale="success" :method="successMethod" @close="success = null" />
  </div>
</template>
