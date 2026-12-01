/** Kiểu dữ liệu API hàng hoá — BE/api.md §3 */

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface CategoryDto {
  id: number
  name: string
  sortOrder: number
  isActive: boolean
  productCount: number
}

export interface ProductUnitDto {
  id: number
  unitName: string
  factor: number
  barcode: string | null
  salePrice: number | null
}

export interface ProductListItem {
  id: number
  code: string
  name: string
  categoryId: number | null
  categoryName: string | null
  baseUnit: string
  barcode: string | null
  salePrice: number
  /** Chỉ Chủ nhận được */
  costPrice?: number
  stockQty: number
  minStock: number
  maxStock: number | null
  isQuickPick: boolean
  isActive: boolean
  trackExpiry: boolean
  brand: string | null
  location: string | null
  weight: string | null
  /** null = chưa có ảnh. Ảnh: GET /api/products/:id/image?v=<imageVersion> */
  imageVersion: number | null
  unitCount: number
}

export interface ProductDetail extends Omit<ProductListItem, 'unitCount'> {
  version: number
  updatedAt: string
  units: ProductUnitDto[]
  /** Chỉ Chủ: lần nhập gần nhất, để gợi ý giá nhập */
  lastPurchase?: { unitName: string; unitCost: number; receivedAt: string } | null
}

export interface ImportResult {
  created: number
  updated: number
  errors: { row: number; message: string }[]
}

/** GET /api/pos/catalog */
export interface PosCatalog {
  catalogVersion: string
  categories: { id: number; name: string; sortOrder: number }[]
  products: {
    id: number
    name: string
    categoryId: number | null
    baseUnit: string
    barcode: string | null
    salePrice: number
    stockQty: number
    minStock: number
    isQuickPick: boolean
    /** null = chưa có ảnh */
    imageVersion: number | null
    units: { id: number; unitName: string; factor: number; barcode: string | null; salePrice: number | null }[]
  }[]
}
