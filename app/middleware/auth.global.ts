/**
 * Route guard — FE/kien-truc.md §2.
 * Chỉ giúp tiện dùng (không cho thấy trang không có quyền). Bảo mật thật nằm ở API.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const auth = useAuthStore()
  if (!auth.loaded) await auth.fetchMe()

  if (to.meta.public) {
    // Đã đăng nhập mà vào /login → về trang chính theo vai trò
    if (to.path === '/login' && auth.user) return navigateTo(auth.homePath)
    return
  }

  if (!auth.user) {
    return navigateTo({ path: '/login', query: to.fullPath !== '/' ? { next: to.fullPath } : {} })
  }

  const roles = to.meta.roles
  if (roles && !roles.includes(auth.user.role)) return navigateTo('/forbidden')
})
