<script setup lang="ts">
/** Danh mục hàng hoá — FE/quan-tri.md §2.4. Không xoá, chỉ ẩn. */
import { categoryCreateSchema } from '#shared/schemas/catalog'
import type { CategoryDto } from '#shared/types/catalog'

definePageMeta({ layout: 'admin', roles: ['owner'] })
useHead({ title: 'Danh mục · Tạp hoá' })

const api = useApi()
const toast = useToast()
const { categories, status, refresh } = useCategories()

const newName = ref('')
const adding = ref(false)
const editingId = ref<number | null>(null)
const editName = ref('')

function errToast(e: unknown) {
  if (e instanceof ApiError && e.status < 500 && e.status !== 403) toast.add({ title: e.details ? Object.values(e.details)[0] : e.message, color: 'error' })
}

async function add() {
  const parsed = categoryCreateSchema.safeParse({ name: newName.value })
  if (!parsed.success) return toast.add({ title: parsed.error.issues[0]!.message, color: 'warning' })
  adding.value = true
  try {
    await api.post('/api/categories', parsed.data)
    toast.add({ title: `Đã thêm "${parsed.data.name}"`, color: 'success' })
    newName.value = ''
    await refresh()
  } catch (e) { errToast(e) } finally { adding.value = false }
}

async function patch(c: CategoryDto, body: Record<string, unknown>, msg: string) {
  try {
    await api.patch(`/api/categories/${c.id}`, body)
    toast.add({ title: msg, color: 'success' })
    editingId.value = null
    await refresh()
  } catch (e) { errToast(e) }
}

function startEdit(c: CategoryDto) { editingId.value = c.id; editName.value = c.name }

/** Đổi chỗ thứ tự với danh mục liền kề */
async function move(i: number, dir: -1 | 1) {
  const list = categories.value ?? []
  const a = list[i]; const b = list[i + dir]
  if (!a || !b) return
  try {
    await Promise.all([
      api.patch(`/api/categories/${a.id}`, { sortOrder: b.sortOrder }),
      api.patch(`/api/categories/${b.id}`, { sortOrder: a.sortOrder }),
    ])
    await refresh()
  } catch (e) { errToast(e) }
}
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <UButton to="/admin/products" icon="i-lucide-arrow-left" label="Hàng hoá" color="neutral" variant="link" class="mb-2 -ms-2.5" />
    <CommonPageHeader title="Danh mục" description="Nhóm hàng — thứ tự này cũng là thứ tự tab ở màn hình bán hàng" icon="i-lucide-folder-tree" />

    <form class="mb-4 flex gap-2" @submit.prevent="add">
      <UInput v-model="newName" placeholder="Tên danh mục mới, vd: Bánh kẹo" size="xl" class="flex-1" :ui="{ base: 'bg-white' }" aria-label="Tên danh mục mới" />
      <UButton type="submit" icon="i-lucide-plus" label="Thêm" size="xl" :loading="adding" />
    </form>

    <div v-if="status === 'pending' && !categories?.length" class="space-y-2">
      <USkeleton v-for="i in 5" :key="i" class="h-16 w-full rounded-2xl" />
    </div>

    <ul v-else class="divide-y divide-paper-line overflow-hidden rounded-3xl border border-paper-line bg-white">
      <li v-for="(c, i) in categories" :key="c.id" class="flex items-center gap-3 px-4 py-3" :class="{ 'bg-paper/60': !c.isActive }">
        <div class="flex flex-col">
          <UButton icon="i-lucide-chevron-up" size="xs" color="neutral" variant="ghost" :disabled="i === 0" :aria-label="`Đưa ${c.name} lên`" @click="move(i, -1)" />
          <UButton icon="i-lucide-chevron-down" size="xs" color="neutral" variant="ghost" :disabled="i === (categories?.length ?? 0) - 1" :aria-label="`Đưa ${c.name} xuống`" @click="move(i, 1)" />
        </div>
        <div class="min-w-0 flex-1">
          <form v-if="editingId === c.id" class="flex gap-2" @submit.prevent="patch(c, { name: editName }, 'Đã đổi tên')">
            <UInput v-model="editName" size="lg" class="flex-1" autofocus />
            <UButton type="submit" icon="i-lucide-check" aria-label="Lưu" />
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" aria-label="Huỷ" @click="editingId = null" />
          </form>
          <template v-else>
            <p class="font-semibold" :class="{ 'text-slate-400 line-through': !c.isActive }">{{ c.name }}</p>
            <p class="text-sm text-slate-500">{{ c.productCount }} mặt hàng đang bán</p>
          </template>
        </div>
        <template v-if="editingId !== c.id">
          <UButton icon="i-lucide-pencil" color="neutral" variant="ghost" :aria-label="`Đổi tên ${c.name}`" @click="startEdit(c)" />
          <USwitch
            :model-value="c.isActive" :aria-label="c.isActive ? `Ẩn ${c.name}` : `Hiện ${c.name}`"
            @update:model-value="v => patch(c, { isActive: v }, v ? `Đã hiện “${c.name}”` : `Đã ẩn “${c.name}”`)"
          />
        </template>
      </li>
    </ul>
  </div>
</template>
