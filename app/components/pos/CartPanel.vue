<script setup lang="ts">
/**
 * Giỏ hàng + thanh toán (FE/ban-hang-pos.md §3–4). Dùng ở cột phải (máy tính) và bảng trượt (điện thoại).
 */
import { CASH_BILLS } from '#shared/core/pricing'

const props = defineProps<{ submitting: boolean; retryable: boolean }>()
const emit = defineEmits<{ pay: [] }>()
const cart = useCartStore()
const toast = useToast()

const total = computed(() => cart.totals.total)
const received = computed(() => cart.cashReceived ?? total.value)
const change = computed(() => Math.max(0, received.value - total.value))
const short = computed(() => cart.method === 'cash' && received.value < total.value)

function decrease(key: string, qty: number, name: string) {
  if (qty > 1) return cart.setQuantity(key, qty - 1)
  const line = cart.lines.find(l => l.key === key)
  const idx = cart.lines.findIndex(l => l.key === key)
  cart.remove(key)
  if (line) {
    toast.add({
      title: `Đã bỏ ${name}`, color: 'neutral', duration: 4000,
      actions: [{ label: 'Hoàn tác', onClick: () => { cart.lines.splice(idx, 0, line) } }],
    })
  }
}
function increase(key: string, qty: number) {
  const err = cart.setQuantity(key, qty + 1)
  if (err) toast.add({ title: err, color: 'warning', icon: 'i-lucide-package-x', duration: 2500 })
}
// Ô số lượng: gõ thẳng số, áp dụng khi Enter / rời ô. Trống hoặc 0 → giữ số cũ (bỏ món bằng nút thùng rác).
// Vượt tồn → đặt bằng số tối đa còn bán được và báo.
function commitQty(e: Event, key: string) {
  const el = e.target as HTMLInputElement
  const line = cart.lines.find(l => l.key === key)
  if (!line) return
  const n = Number.parseInt(el.value.replace(/\D/g, ''), 10)
  if (n > 0 && n !== line.quantity) {
    const err = cart.setQuantity(key, n)
    if (err) {
      const p = useCatalogStore().byId.get(line.productId)
      const max = p ? Math.floor((p.stockQty - cart.usedBase(line.productId, key)) / line.factor) : 0
      if (max > line.quantity) cart.setQuantity(key, max)
      toast.add({ title: err, color: 'warning', icon: 'i-lucide-package-x', duration: 2500 })
    }
  }
  el.value = String(line.quantity)
}
function selectAll(e: FocusEvent) { (e.target as HTMLInputElement).select() }
function pickCash(v: number | null) { cart.method = 'cash'; cart.cashReceived = v }

// Ô "Khách đưa": gõ số tiền → tự chuyển sang tiền mặt; xoá trắng = khách đưa đủ
const cashInput = computed<number | null>({
  get: () => (cart.method === 'cash' ? cart.cashReceived : null),
  set: (v) => { cart.method = 'cash'; cart.cashReceived = v && v > 0 ? v : null },
})
const missing = computed(() => Math.max(0, total.value - received.value))
function onCashEnter() { if (!short.value && !cart.isEmpty) emit('pay') }
</script>

<template>
  <div class="flex h-full flex-col">
    <!-- Dòng giỏ hàng -->
    <div class="flex-1 overflow-y-auto">
      <p v-if="cart.isEmpty" class="flex h-full min-h-32 flex-col items-center justify-center gap-2 p-6 text-center text-slate-400">
        <UIcon name="i-lucide-shopping-basket" class="size-10" />
        Chạm vào món để thêm vào giỏ
      </p>
      <ul v-else class="divide-y divide-paper-line" data-testid="cart-lines">
        <li v-for="l in cart.lines" :key="l.key" class="flex items-center gap-2 px-4 py-2.5">
          <div class="min-w-0 flex-1">
            <p class="flex items-center gap-1.5 font-semibold">
              <span class="truncate">{{ l.name }}</span>
              <UBadge v-if="l.factor > 1" color="primary" variant="subtle" size="sm" class="shrink-0">{{ l.unitName }}</UBadge>
            </p>
            <p class="money text-sm text-slate-500">{{ formatVnd(l.unitPrice) }}/{{ l.unitName }}<template v-if="l.factor > 1"> ({{ l.factor }})</template></p>
          </div>
          <div class="flex items-center rounded-xl border border-paper-line bg-paper">
            <button type="button" class="flex size-10 items-center justify-center text-slate-600 active:bg-white" :aria-label="`Bớt ${l.name}`" @click="decrease(l.key, l.quantity, l.name)">
              <UIcon :name="l.quantity > 1 ? 'i-lucide-minus' : 'i-lucide-trash-2'" class="size-4" :class="{ 'text-red-600': l.quantity === 1 }" />
            </button>
            <input
              :value="l.quantity" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="5" enterkeyhint="done"
              class="money h-10 w-12 rounded-lg bg-transparent text-center font-bold outline-none focus:bg-white focus:ring-2 focus:ring-brand-500"
              :aria-label="`Số lượng ${l.name}`" data-testid="cart-qty"
              @focus="selectAll" @change="commitQty($event, l.key)" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
            >
            <button type="button" class="flex size-10 items-center justify-center text-slate-600 active:bg-white" :aria-label="`Thêm ${l.name}`" @click="increase(l.key, l.quantity)">
              <UIcon name="i-lucide-plus" class="size-4" />
            </button>
          </div>
          <p class="money w-20 text-right font-bold">{{ formatVnd(l.unitPrice * l.quantity) }}</p>
        </li>
      </ul>
    </div>

    <!-- Thanh toán -->
    <div class="space-y-3 border-t border-paper-line bg-white p-4">
      <div class="flex items-baseline justify-between">
        <span class="text-lg font-bold text-slate-600">TỔNG <span class="text-sm font-normal">({{ cart.count }} món)</span></span>
        <span class="money text-3xl font-extrabold" data-testid="cart-total">{{ formatVnd(total) }}<span class="text-lg">đ</span></span>
      </div>

      <!-- Cố định: Đủ tiền + các tờ tiền. Bấm tờ nào cộng dồn tờ đó vào "Khách đưa" (100k + 50k = 150k) -->
      <div class="grid grid-cols-4 gap-2" role="group" aria-label="Khách đưa">
        <button
          type="button" class="h-12 rounded-xl border text-sm font-bold"
          :class="cart.method === 'cash' && cart.cashReceived === null ? 'border-brand-600 bg-brand-700 text-white' : 'border-paper-line bg-paper'"
          @click="pickCash(null)"
        >Đủ tiền</button>
        <button
          v-for="b in CASH_BILLS" :key="b" type="button" :disabled="cart.isEmpty"
          class="money h-12 rounded-xl border border-paper-line bg-paper text-sm font-bold active:bg-white disabled:opacity-40"
          :aria-label="`Cộng ${formatVnd(b)} đồng vào tiền khách đưa`" @click="cart.addCash(b)"
        >{{ formatVndShort(b) }}</button>
      </div>
      <button
        type="button" class="flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-sm font-bold"
        :class="cart.method === 'transfer' ? 'border-sky-600 bg-sky-600 text-white' : 'border-paper-line bg-paper text-slate-700'"
        @click="cart.method = 'transfer'; cart.cashReceived = null"
      ><UIcon name="i-lucide-landmark" class="size-4" />Chuyển khoản</button>

      <div v-if="cart.method === 'cash' && !cart.isEmpty" class="flex items-center gap-3" @keydown.enter.prevent="onCashEnter">
        <label for="cash-received" class="shrink-0 font-semibold text-slate-600">Khách đưa</label>
        <CommonMoneyInput id="cash-received" v-model="cashInput" :placeholder="formatVnd(total)" size="xl" data-testid="cash-input" />
      </div>

      <p v-if="cart.method === 'cash' && !cart.isEmpty && short" class="flex items-baseline justify-between rounded-xl bg-red-50 px-3 py-2" data-testid="change">
        <span class="font-semibold text-red-800">Còn thiếu</span>
        <span class="money text-2xl font-extrabold text-red-700">{{ formatVnd(missing) }}đ</span>
      </p>
      <p v-else-if="cart.method === 'cash' && !cart.isEmpty" class="flex items-baseline justify-between rounded-xl bg-awning-soft/40 px-3 py-2" data-testid="change">
        <span class="font-semibold text-amber-900">Thối lại</span>
        <span class="money text-2xl font-extrabold text-amber-900">{{ formatVnd(change) }}đ</span>
      </p>
      <p v-else-if="cart.method === 'transfer' && !cart.isEmpty" class="rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900">
        Xem ngân hàng báo đã nhận <b class="money">{{ formatVnd(total) }}đ</b> rồi mới bấm thanh toán.
      </p>

      <UButton
        :label="retryable ? 'Thử gửi lại' : 'THANH TOÁN'" :icon="retryable ? 'i-lucide-refresh-cw' : 'i-lucide-check'"
        size="xl" block :loading="props.submitting" :disabled="cart.isEmpty || short"
        :color="retryable ? 'warning' : 'primary'" class="h-14 text-lg font-extrabold" :ui="{ base: 'justify-center' }"
        data-testid="pay" @click="emit('pay')"
      />
      <p class="hidden text-center text-xs text-slate-400 lg:block">Enter: thanh toán · F2 hoặc /: tìm · Esc: đóng</p>
    </div>
  </div>
</template>
