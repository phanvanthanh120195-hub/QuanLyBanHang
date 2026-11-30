<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { updateUserSchema, type UpdateUserInput } from '#shared/schemas/user'
import { ROLE_LABELS, ROLES, type UserProfileDto } from '#shared/types/auth'

// Người dùng — FE/quan-tri.md §6. API: GET/PATCH /api/users (BE/api.md §2)
definePageMeta({ layout: 'admin', roles: ['owner'] })

const api = useApi()
const toast = useToast()
const auth = useAuthStore()

const { data: users, status, refresh, pendingCount } = useUsers()

const roleItems = ROLES.map(r => ({ label: ROLE_LABELS[r], value: r }))

async function update(u: UserProfileDto, patch: UpdateUserInput, okMsg: string) {
  try {
    await api.patch(`/api/users/${u.id}`, patch)
    toast.add({ title: okMsg, color: 'success' })
    await refresh()
  } catch (e) {
    if (e instanceof ApiError && e.status !== 403 && e.status < 500) toast.add({ title: e.message, color: 'error' })
  }
}

// ===== Hộp sửa =====
const editing = ref<UserProfileDto | null>(null)
const form = reactive<UpdateUserInput>({})
function openEdit(u: UserProfileDto) {
  editing.value = u
  Object.assign(form, { displayName: u.displayName, role: u.role, isActive: u.isActive })
}
async function onSave(e: FormSubmitEvent<UpdateUserInput>) {
  if (!editing.value) return
  await update(editing.value, e.data, 'Đã lưu')
  editing.value = null
}
const isSelf = (u: UserProfileDto) => u.id === auth.user?.id
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <h1 class="text-2xl font-bold">Người dùng</h1>
      <UButton icon="i-lucide-refresh-cw" aria-label="Tải lại" color="neutral" variant="ghost" :loading="status === 'pending'" @click="refresh()" />
    </div>

    <!-- Ô thông báo kiểu kính sáng: chữ tối, đọc được trên nền xanh -->
    <UAlert
      color="neutral" variant="outline" icon="i-lucide-info"
      title="Thêm người bán"
      description="Vào Supabase → Authentication → Users → Add user / Invite. Tài khoản mới hiện ở đây với trạng thái 'Chưa kích hoạt'."
      :ui="{ root: 'rounded-2xl bg-white/70 ring-white/80 backdrop-blur', title: 'text-slate-900 font-semibold', description: 'text-slate-600', icon: 'text-sky-600' }"
    />

    <UAlert
      v-if="pendingCount" color="neutral" variant="outline" icon="i-lucide-user-plus"
      :title="`${pendingCount} tài khoản đang chờ kích hoạt`"
      :ui="{ root: 'rounded-2xl bg-amber-50/90 ring-amber-200', title: 'text-amber-900 font-semibold', icon: 'text-amber-600' }"
    />

    <div v-if="status === 'pending' && !users" class="space-y-2">
      <USkeleton v-for="i in 3" :key="i" class="h-24 w-full rounded-3xl" />
    </div>

    <div v-else class="grid gap-3 xl:grid-cols-2">
      <UCard v-for="u in users" :key="u.id" :data-testid="`user-${u.email}`" :ui="{ root: 'rounded-3xl bg-white/55 ring-white/70 backdrop-blur-xl' }">
        <!-- Hàng 1: avatar + tên + email -->
        <div class="flex items-center gap-3">
          <UAvatar :alt="u.displayName" size="lg" class="shrink-0" />
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">
              {{ u.displayName }} <span v-if="isSelf(u)" class="text-sm font-normal text-slate-500">(bạn)</span>
            </p>
            <p class="truncate text-sm text-slate-500">{{ u.email }}</p>
          </div>
        </div>
        <!-- Hàng 2: trạng thái + nút -->
        <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-2">
            <UBadge :color="u.role === 'owner' ? 'primary' : 'neutral'" variant="subtle" size="lg">{{ ROLE_LABELS[u.role] }}</UBadge>
            <UBadge v-if="u.isActive" color="success" variant="subtle" size="lg">Đang hoạt động</UBadge>
            <UBadge v-else color="warning" variant="subtle" size="lg">Chưa kích hoạt</UBadge>
          </div>
          <div class="flex gap-2">
            <UButton
              v-if="!u.isActive" label="Kích hoạt" icon="i-lucide-check"
              @click="update(u, { isActive: true }, `Đã kích hoạt ${u.email}`)"
            />
            <UButton label="Sửa" icon="i-lucide-pencil" color="neutral" variant="outline" @click="openEdit(u)" />
          </div>
        </div>
      </UCard>
    </div>

    <UModal :open="!!editing" title="Sửa người dùng" :description="editing?.email" @update:open="v => { if (!v) editing = null }">
      <template #body>
        <UForm :schema="updateUserSchema" :state="form" novalidate class="space-y-4" @submit="onSave">
          <UFormField label="Tên hiển thị" name="displayName">
            <UInput v-model="form.displayName" size="lg" class="w-full" />
          </UFormField>
          <UFormField label="Vai trò" name="role" :help="editing && isSelf(editing) ? 'Không thể tự hạ quyền của chính mình' : undefined">
            <USelect v-model="form.role" :items="roleItems" size="lg" class="w-full" :disabled="!!editing && isSelf(editing)" />
          </UFormField>
          <UFormField name="isActive">
            <USwitch v-model="form.isActive" label="Cho phép đăng nhập" :disabled="!!editing && isSelf(editing)" />
          </UFormField>
          <div class="flex justify-end gap-2">
            <UButton label="Huỷ" color="neutral" variant="ghost" @click="editing = null" />
            <UButton type="submit" label="Lưu" />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
