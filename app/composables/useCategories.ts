import type { CategoryDto } from '#shared/types/catalog'

/** Danh mục dùng chung giữa các trang (1 lần tải, dùng lại theo key). */
export function useCategories() {
  const api = useApi()
  const res = useAsyncData('categories', () => api.get<CategoryDto[]>('/api/categories'), { server: false, default: () => [] })
  const active = computed(() => (res.data.value ?? []).filter(c => c.isActive))
  const nameOf = (id: number | null | undefined) => (res.data.value ?? []).find(c => c.id === id)?.name ?? null
  return { ...res, categories: res.data, active, nameOf }
}
