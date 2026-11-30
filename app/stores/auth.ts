import { defineStore } from 'pinia'
import type { LoginInput } from '#shared/schemas/auth'
import type { LoginResponse, MeResponse } from '#shared/types/auth'

/**
 * Người đang đăng nhập. KHÔNG lưu localStorage — mỗi lần mở app gọi /api/auth/me.
 * Token nằm trong cookie HttpOnly, FE không bao giờ thấy (FE/kien-truc.md §4).
 */
export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as MeResponse | null,
    loaded: false,
  }),
  getters: {
    isOwner: s => s.user?.role === 'owner',
    homePath: s => (s.user?.role === 'owner' ? '/admin' : '/pos'),
  },
  actions: {
    async fetchMe() {
      try {
        this.user = await useApi().get<MeResponse>('/api/auth/me')
      } catch {
        this.user = null
      } finally {
        this.loaded = true
      }
    },
    async login(input: LoginInput) {
      const res = await useApi().post<LoginResponse>('/api/auth/login', input)
      await this.fetchMe()
      return res
    },
    async logout() {
      await useApi().post('/api/auth/logout').catch(() => undefined)
      this.clear()
      await navigateTo('/login')
    },
    clear() {
      this.user = null
      this.loaded = true
    },
  },
})
