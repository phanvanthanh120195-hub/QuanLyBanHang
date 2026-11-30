<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { loginSchema, type LoginInput } from '#shared/schemas/auth'

definePageMeta({ layout: 'blank', public: true })

const auth = useAuthStore()
const route = useRoute()
const state = reactive<Partial<LoginInput>>({ email: '', password: '' })
const loading = ref(false)
const errorMsg = ref('')

// Chỉ cho quay lại đường dẫn nội bộ (chống chuyển hướng sang trang ngoài)
function safeNext(): string | null {
  const n = route.query.next
  return typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : null
}

async function onSubmit(e: FormSubmitEvent<LoginInput>) {
  loading.value = true
  errorMsg.value = ''
  try {
    await auth.login(e.data)
    await navigateTo(safeNext() ?? auth.homePath, { replace: true })
  } catch (err) {
    errorMsg.value = err instanceof ApiError ? err.message : 'Không đăng nhập được, thử lại'
    state.password = ''
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <UCard class="w-full max-w-sm" :ui="{ root: 'rounded-3xl bg-white/70 ring-white/70 backdrop-blur-xl shadow-xl shadow-sky-950/20' }">
    <template #header>
      <h1 class="text-2xl font-bold text-brand-700">Đăng nhập</h1>
      <p class="text-slate-500">Tạp hoá – phần mềm bán hàng</p>
    </template>

    <!-- novalidate: tắt kiểm tra mặc định (tiếng Anh) của trình duyệt, chỉ dùng thông báo tiếng Việt từ Zod -->
    <UForm :schema="loginSchema" :state="state" novalidate class="space-y-5" @submit="onSubmit">
      <UFormField label="Email" name="email">
        <UInput v-model="state.email" type="email" autocomplete="username" size="xl" class="w-full" />
      </UFormField>

      <UFormField label="Mật khẩu" name="password">
        <UInput v-model="state.password" type="password" autocomplete="current-password" size="xl" class="w-full" />
      </UFormField>

      <UAlert v-if="errorMsg" color="error" variant="subtle" icon="i-lucide-circle-alert" :title="errorMsg" data-testid="login-error" />

      <UButton type="submit" label="Đăng nhập" size="xl" block :loading="loading" />
    </UForm>
  </UCard>
</template>
