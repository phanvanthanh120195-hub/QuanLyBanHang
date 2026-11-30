import { defineStore } from 'pinia'
import { vnd } from '#shared/core/money'
import { invoiceTotals } from '#shared/core/pricing'
import type { PosProduct, PosUnit } from './catalog'

export interface CartLine {
  key: string                 // `${productId}:${unitId ?? 'base'}` — cùng món cùng đơn vị thì cộng dồn
  productId: number
  unitId: number | null
  name: string
  unitName: string
  factor: number
  unitPrice: number           // từ catalog — CHỈ để hiển thị; server tự lấy giá (BR02)
  quantity: number
}

export type PayMethod = 'cash' | 'transfer'

/**
 * Giỏ hàng (FE/ban-hang-pos.md §3). Lưu localStorage: lỡ tải lại trang vẫn còn.
 * pendingRequestId cũng được lưu → gửi lại sau sự cố KHÔNG tạo hoá đơn trùng.
 */
export const useCartStore = defineStore('cart', {
  state: () => ({
    lines: [] as CartLine[],
    method: 'cash' as PayMethod,
    cashReceived: null as number | null,     // null = khách đưa đủ tiền
    pendingRequestId: null as string | null,
  }),
  getters: {
    totals: s => invoiceTotals(s.lines.map(l => ({ unitPrice: vnd(l.unitPrice), quantity: l.quantity, lineDiscount: vnd(0) })), vnd(0)),
    count: s => s.lines.reduce((n, l) => n + l.quantity, 0),
    isEmpty: s => s.lines.length === 0,
  },
  actions: {
    add(p: PosProduct, unit: PosUnit | null = null, qty = 1) {
      const key = `${p.id}:${unit?.id ?? 'base'}`
      const found = this.lines.find(l => l.key === key)
      if (found) {
        found.quantity += qty
        // đưa lên đầu để thấy ngay món vừa bấm
        this.lines = [found, ...this.lines.filter(l => l !== found)]
      } else {
        this.lines.unshift({
          key, productId: p.id, unitId: unit?.id ?? null,
          name: p.name, unitName: unit?.unitName ?? p.baseUnit, factor: unit?.factor ?? 1,
          unitPrice: unit?.salePrice ?? p.salePrice, quantity: qty,
        })
      }
      this.pendingRequestId = null      // nội dung đơn đã đổi → yêu cầu mới
    },
    setQuantity(key: string, n: number) {
      const l = this.lines.find(x => x.key === key)
      if (!l) return
      if (n <= 0) this.lines = this.lines.filter(x => x.key !== key)
      else l.quantity = Math.min(Math.floor(n), 10_000)
      this.pendingRequestId = null
    },
    remove(key: string) { this.setQuantity(key, 0) },
    /** Cập nhật giá/tên theo catalog mới. Trả về các món không còn bán (đã bỏ khỏi giỏ). */
    reprice(byId: Map<number, PosProduct>): string[] {
      const removed: string[] = []
      this.lines = this.lines.filter((l) => {
        const p = byId.get(l.productId)
        const unit = l.unitId === null ? null : p?.units.find(u => u.id === l.unitId)
        if (!p || (l.unitId !== null && (!unit || unit.salePrice === null))) { removed.push(l.name); return false }
        l.name = p.name
        l.unitPrice = unit ? unit.salePrice! : p.salePrice
        return true
      })
      return removed
    },
    clear() {
      this.lines = []
      this.cashReceived = null
      this.method = 'cash'
      this.pendingRequestId = null
    },
  },
  persist: {
    storage: piniaPluginPersistedstate.localStorage(),
    pick: ['lines', 'method', 'cashReceived', 'pendingRequestId'],
  },
})
