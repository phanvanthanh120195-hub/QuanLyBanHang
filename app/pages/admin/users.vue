<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import { updateUserSchema, type UpdateUserInput } from '#shared/schemas/user'
import { ROLE_LABELS, ROLES, type UserProfileDto } from '#shared/types/auth'

// Người dùng — FE/quan-tri.md §6. API: GET/PATCH /api/users (BE/api.md §2)
definePageMeta({ layout: 'admin', roles: ['owner'], wide: true })
useHead({ title: 'Người dùng · Tạp hoá' })

const api = useApi()
const toast = useToast()
const auth = useAuthStore()

const { data: users, status, refresh } = await useAsyncData('users', () => api.get<UserProfileDto[]>('/api/users'), { server: false })
const pendingCount = computed(() => users.value?.filter(u => !u.isActive).length ?? 0)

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
    <CommonPageHeader title="Người dùng" description="Kích hoạt, khoá và phân quyền tài khoản" icon="i-lucide-users">
      <template #actions>
        <UButton icon="i-lucide-refresh-cw" label="Tải lại" color="neutral" variant="outline" :loading="status === 'pending'" @click="refresh()" />
      </template>
    </CommonPageHeader>

    <UAlert
      color="info" variant="subtle" icon="i-lucide-info"
      title="Thêm người bán"
      description="Vào Supabase → Authentication → Users → Add user / Invite. Tài khoản mới hiện ở đây với trạng thái 'Chờ kích hoạt'."
    />

    <UAlert
      v-if="pendingCount" color="warning" variant="subtle" icon="i-lucide-user-plus"
      :title="`${pendingCount} tài khoản đang chờ kích hoạt`"
    />

    <div v-if="status === 'pending' && !users" class="space-y-2">
      <USkeleton v-for="i in 3" :key="i" class="h-20 w-full" />
    </div>

    <div v-else class="grid gap-3">
      <div
        v-for="u in users" :key="u.id" :data-testid="`user-${u.email}`"
        class="rounded-2xl border bg-white p-4"
        :class="u.isActive ? 'border-paper-line' : 'border-amber-300 bg-amber-50/40'"
      >
        <div class="flex flex-wrap items-center gap-3">
          <span
            class="flex size-12 shrink-0 items-center justify-center rounded-full text-lg font-bold"
            :class="u.role === 'owner' ? 'bg-brand-100 text-brand-800' : 'bg-awning-soft text-amber-900'"
          >{{ u.displayName.trim().charAt(0).toUpperCase() }}</span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">
              {{ u.displayName }} <span v-if="isSelf(u)" class="text-sm font-normal text-slate-500">(bạn)</span>
            </p>
            <p class="truncate text-sm text-slate-500">{{ u.email }}</p>
            <div class="mt-1 flex gap-2">
              <UBadge :color="u.role === 'owner' ? 'primary' : 'neutral'" variant="subtle">{{ ROLE_LABELS[u.role] }}</UBadge>
              <UBadge v-if="u.isActive" color="success" variant="subtle">Đang hoạt động</UBadge>
              <UBadge v-else color="warning" variant="subtle">Chờ kích hoạt / đã khoá</UBadge>
            </div>
          </div>
          <div class="flex gap-2">
            <UButton
              v-if="!u.isActive" label="Kích hoạt" icon="i-lucide-check"
              @click="update(u, { isActive: true }, `Đã kích hoạt ${u.email}`)"
            />
            <UButton label="Sửa" icon="i-lucide-pencil" color="neutral" variant="outline" @click="openEdit(u)" />
          </div>
        </div>
      </div>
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
