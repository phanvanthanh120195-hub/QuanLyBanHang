import type { SupplierDto } from '#shared/types/purchase'

/** Nhà cung cấp dùng chung giữa các trang. */
export function useSuppliers() {
  const api = useApi()
  const res = useAsyncData('suppliers', () => api.get<SupplierDto[]>('/api/suppliers'), { server: false, default: () => [] })
  const active = computed(() => (res.data.value ?? []).filter(s => s.isActive))
  return { ...res, suppliers: res.data, active }
}
