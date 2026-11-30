import { defineStore } from 'pinia'
import { normalize } from '#shared/core/text'
import type { PosCatalog } from '#shared/types/catalog'

export type PosProduct = PosCatalog['products'][number]
export type PosUnit = PosProduct['units'][number]
export interface BarcodeHit { product: PosProduct; unit: PosUnit | null }

/**
 * Catalog cho màn hình bán hàng (FE/ban-hang-pos.md §2): tải 1 lần, tìm & tra mã vạch NGAY TRONG MÁY.
 * Không lưu localStorage ở GĐ1 (GĐ3 offline: IndexedDB).
 */
export const useCatalogStore = defineStore('catalog', {
  state: () => ({
    data: null as PosCatalog | null,
    loadedAt: 0,
    loading: false,
    error: false,
  }),
  getters: {
    products: s => s.data?.products ?? [],
    categories: s => s.data?.categories ?? [],
    byId(): Map<number, PosProduct> { return new Map(this.products.map(p => [p.id, p])) },
    /** Mã vạch của sản phẩm VÀ của đơn vị (thùng) → tra 1 lần */
    byBarcode(): Map<string, BarcodeHit> {
      const m = new Map<string, BarcodeHit>()
      for (const p of this.products) {
        if (p.barcode) m.set(p.barcode, { product: p, unit: null })
        for (const u of p.units) if (u.barcode) m.set(u.barcode, { product: p, unit: u })
      }
      return m
    },
    searchIndex(): { p: PosProduct; key: string }[] {
      return this.products.map(p => ({ p, key: normalize(p.name) }))
    },
  },
  actions: {
    async load(force = false) {
      if (this.loading) return
      if (!force && this.data && Date.now() - this.loadedAt < 5 * 60_000) return
      this.loading = true
      try {
        this.data = await useApi().get<PosCatalog>('/api/pos/catalog')
        this.loadedAt = Date.now()
        this.error = false
      } catch {
        this.error = true
      } finally {
        this.loading = false
      }
    },
    search(q: string): PosProduct[] {
      const n = normalize(q)
      if (!n) return []
      const exact = this.byBarcode.get(q.trim())
      if (exact) return [exact.product]
      return this.searchIndex.filter(x => x.key.includes(n)).map(x => x.p).slice(0, 60)
    },
  },
})
