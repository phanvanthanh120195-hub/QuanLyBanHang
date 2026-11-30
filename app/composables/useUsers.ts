import type { UserProfileDto } from '#shared/types/auth'

/**
 * Danh sách người dùng (chỉ Chủ). Dùng chung khoá 'users' → layout (badge) và
 * trang Người dùng chia sẻ cùng dữ liệu; refresh ở một nơi là nơi kia cập nhật theo.
 */
export function useUsers() {
  const api = useApi()
  const result = useAsyncData('users', () => api.get<UserProfileDto[]>('/api/users'), { server: false })
  const pendingCount = computed(() => result.data.value?.filter(u => !u.isActive).length ?? 0)
  const activeCount = computed(() => result.data.value?.filter(u => u.isActive).length ?? 0)
  return { ...result, pendingCount, activeCount }
}
