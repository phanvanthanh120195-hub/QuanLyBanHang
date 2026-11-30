<script setup lang="ts">
/** Nhập danh sách hàng hoá từ Excel/CSV — FE/quan-tri.md §2.3. API: POST /api/products/import */
import type { ImportResult } from '#shared/types/catalog'
import { FIELD_LABEL, parseCsv, templateCsv, toImportRows, type ImportField, type ParsedRow } from '~/utils/import-products'

definePageMeta({ layout: 'admin', roles: ['owner'] })
useHead({ title: 'Nhập Excel · Tạp hoá' })

const api = useApi()
const BATCH = 200

const fileName = ref('')
const rows = ref<ParsedRow[]>([])
const missing = ref<ImportField[]>([])
const readError = ref('')
const reading = ref(false)
const importing = ref(false)
const progress = ref(0)
const result = ref<ImportResult | null>(null)

const valid = computed(() => rows.value.filter(r => r.data))
const invalid = computed(() => rows.value.filter(r => r.error))

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([templateCsv()], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: 'mau-nhap-hang-hoa.csv' })
  a.click()
  URL.revokeObjectURL(url)
}

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!file) return
  reset()
  fileName.value = file.name
  reading.value = true
  try {
    let table: unknown[][]
    if (/\.csv$/i.test(file.name)) {
      table = parseCsv(await file.text())
    } else if (/\.xlsx$/i.test(file.name)) {
      const { readSheet } = await import('read-excel-file/browser')     // tải thư viện khi cần
      try {
        table = await readSheet(file) as unknown[][]
      } catch {
        throw new Error('File Excel bị lỗi hoặc không đúng định dạng .xlsx — thử mở bằng Excel rồi lưu lại')
      }
    } else {
      throw new Error('Chỉ nhận file .xlsx hoặc .csv (file .xls cũ: mở bằng Excel rồi "Lưu thành" .xlsx)')
    }
    const parsed = toImportRows(table)
    missing.value = parsed.missing
    rows.value = parsed.rows
    if (!parsed.missing.length && !parsed.rows.length) readError.value = 'File không có dòng dữ liệu nào'
  } catch (err) {
    readError.value = err instanceof Error ? err.message : 'Không đọc được file'
  } finally {
    reading.value = false
  }
}

function reset() {
  rows.value = []; missing.value = []; readError.value = ''; result.value = null; progress.value = 0; fileName.value = ''
}

async function runImport() {
  importing.value = true
  const total: ImportResult = { created: 0, updated: 0, errors: [] }
  try {
    const list = valid.value
    for (let i = 0; i < list.length; i += BATCH) {
      const chunk = list.slice(i, i + BATCH)
      const res = await api.post<ImportResult>('/api/products/import', { rows: chunk.map(r => r.data!) })
      total.created += res.created
      total.updated += res.updated
      // đổi số thứ tự trong lô → số dòng trong file
      total.errors.push(...res.errors.map(x => ({ row: chunk[x.row - 1]!.line, message: x.message })))
      progress.value = Math.round(((i + chunk.length) / list.length) * 100)
    }
    result.value = total
    refreshNuxtData(['products', 'categories'])
  } catch (e) {
    readError.value = e instanceof ApiError ? e.message : 'Nhập không thành công, thử lại'
  } finally {
    importing.value = false
  }
}

const shown = (r: ParsedRow, f: ImportField) => {
  const v = r.data?.[f] ?? r.raw[f]
  if (v === undefined || v === null || v === '') return '—'
  if (typeof v === 'number' && Number.isNaN(v)) return '⚠ không phải số'
  return typeof v === 'number' && Number.isFinite(v) ? formatVnd(v) : String(v)
}
</script>

<template>
  <div class="mx-auto max-w-5xl">
    <UButton to="/admin/products" icon="i-lucide-arrow-left" label="Hàng hoá" color="neutral" variant="link" class="mb-2 -ms-2.5" />
    <CommonPageHeader title="Nhập từ Excel" description="Thêm hoặc cập nhật nhiều mặt hàng cùng lúc" icon="i-lucide-file-spreadsheet" />

    <!-- Kết quả -->
    <div v-if="result" class="rounded-3xl border border-paper-line bg-white p-6 text-center md:p-8" data-testid="import-result">
      <span class="mx-auto flex size-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <UIcon name="i-lucide-circle-check-big" class="size-8" />
      </span>
      <p class="mt-4 text-2xl font-extrabold">Đã nhập xong</p>
      <div class="mx-auto mt-5 grid max-w-md grid-cols-3 gap-3">
        <div class="rounded-2xl bg-brand-50 p-3"><p class="text-2xl font-bold text-brand-800">{{ result.created }}</p><p class="text-sm text-slate-600">Thêm mới</p></div>
        <div class="rounded-2xl bg-sky-50 p-3"><p class="text-2xl font-bold text-sky-800">{{ result.updated }}</p><p class="text-sm text-slate-600">Cập nhật</p></div>
        <div class="rounded-2xl p-3" :class="result.errors.length ? 'bg-red-50' : 'bg-paper'"><p class="text-2xl font-bold" :class="result.errors.length ? 'text-red-700' : 'text-slate-400'">{{ result.errors.length }}</p><p class="text-sm text-slate-600">Lỗi</p></div>
      </div>
      <ul v-if="result.errors.length" class="mx-auto mt-5 max-w-xl space-y-1 rounded-2xl bg-red-50 p-4 text-left text-sm text-red-800">
        <li v-for="e in result.errors" :key="e.row"><b>Dòng {{ e.row }}:</b> {{ e.message }}</li>
      </ul>
      <div class="mt-6 flex justify-center gap-2">
        <UButton to="/admin/products" label="Xem danh sách hàng hoá" size="lg" />
        <UButton label="Nhập file khác" color="neutral" variant="outline" size="lg" @click="reset" />
      </div>
    </div>

    <template v-else>
      <!-- Hướng dẫn -->
      <div class="mb-5 grid gap-3 md:grid-cols-3">
        <div class="rounded-2xl border border-paper-line bg-white p-4">
          <p class="flex items-center gap-2 font-semibold"><span class="flex size-6 items-center justify-center rounded-full bg-awning text-xs font-bold text-amber-950">1</span>Chuẩn bị file</p>
          <p class="mt-1 text-sm text-slate-500">Dùng file mẫu, hoặc file "Danh sách hàng hoá" xuất từ KiotViet.</p>
          <UButton label="Tải file mẫu (.csv)" icon="i-lucide-download" color="neutral" variant="soft" size="sm" class="mt-3" @click="downloadTemplate" />
        </div>
        <div class="rounded-2xl border border-paper-line bg-white p-4">
          <p class="flex items-center gap-2 font-semibold"><span class="flex size-6 items-center justify-center rounded-full bg-awning text-xs font-bold text-amber-950">2</span>Chọn file &amp; kiểm tra</p>
          <p class="mt-1 text-sm text-slate-500">Bắt buộc có cột <b>Tên hàng</b> và <b>Giá bán</b>. Dòng lỗi được tô đỏ.</p>
        </div>
        <div class="rounded-2xl border border-paper-line bg-white p-4">
          <p class="flex items-center gap-2 font-semibold"><span class="flex size-6 items-center justify-center rounded-full bg-awning text-xs font-bold text-amber-950">3</span>Nhập</p>
          <p class="mt-1 text-sm text-slate-500">Trùng <b>Mã</b> với hàng đã có → cập nhật tên/giá. Tồn đầu kỳ chỉ áp dụng cho hàng mới.</p>
        </div>
      </div>

      <!-- Chọn file -->
      <label
        class="flex cursor-pointer flex-col items-center rounded-3xl border-2 border-dashed border-brand-200 bg-white px-6 py-10 text-center transition hover:border-brand-400 hover:bg-brand-50/30"
      >
        <UIcon :name="reading ? 'i-lucide-loader-circle' : 'i-lucide-upload'" class="size-10 text-brand-600" :class="{ 'animate-spin': reading }" />
        <span class="mt-3 text-lg font-bold">{{ fileName || 'Chọn file Excel (.xlsx) hoặc .csv' }}</span>
        <span class="mt-1 text-sm text-slate-500">File được đọc ngay trên máy bạn, chỉ gửi dữ liệu hàng hoá lên máy chủ</span>
        <input type="file" accept=".xlsx,.csv" class="sr-only" data-testid="import-file" @change="onFile">
      </label>

      <UAlert v-if="readError" color="error" variant="subtle" icon="i-lucide-circle-alert" :title="readError" class="mt-4" />
      <UAlert
        v-if="missing.length" color="error" variant="subtle" icon="i-lucide-columns-3" class="mt-4"
        :title="`Thiếu cột bắt buộc: ${missing.map(f => FIELD_LABEL[f]).join(', ')}`"
        description="Dòng đầu tiên của file phải là tên cột. Xem file mẫu."
      />

      <!-- Xem trước -->
      <div v-if="rows.length" class="mt-5">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm">
            <b class="text-brand-700">{{ valid.length }}</b> dòng hợp lệ<template v-if="invalid.length"> · <b class="text-red-700">{{ invalid.length }}</b> dòng lỗi (sẽ bỏ qua)</template>
          </p>
          <UButton
            :label="importing ? `Đang nhập… ${progress}%` : `Nhập ${valid.length} mặt hàng`" icon="i-lucide-check"
            size="lg" :loading="importing" :disabled="!valid.length" @click="runImport"
          />
        </div>
        <div class="overflow-x-auto rounded-3xl border border-paper-line bg-white">
          <table class="w-full min-w-[720px] text-left text-sm">
            <thead class="border-b border-paper-line bg-paper/70 text-slate-500">
              <tr>
                <th class="px-3 py-2.5 font-semibold">Dòng</th>
                <th v-for="f in (['code','name','categoryName','baseUnit','salePrice','openingStock','costPrice'] as ImportField[])" :key="f" class="px-3 py-2.5 font-semibold">{{ FIELD_LABEL[f] }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-paper-line">
              <template v-for="r in rows.slice(0, 300)" :key="r.line">
                <tr :class="r.error ? 'bg-red-50/70' : ''">
                  <td class="px-3 py-2 text-slate-400">{{ r.line }}</td>
                  <td v-for="f in (['code','name','categoryName','baseUnit','salePrice','openingStock','costPrice'] as ImportField[])" :key="f" class="px-3 py-2" :class="{ 'money text-right': ['salePrice','openingStock','costPrice'].includes(f) }">{{ shown(r, f) }}</td>
                </tr>
                <tr v-if="r.error" class="bg-red-50/70">
                  <td />
                  <td colspan="7" class="px-3 pb-2 text-xs text-red-700"><UIcon name="i-lucide-circle-alert" class="me-1 inline size-3.5 align-[-2px]" />{{ r.error }}</td>
                </tr>
              </template>
            </tbody>
          </table>
          <p v-if="rows.length > 300" class="border-t border-paper-line px-4 py-2 text-xs text-slate-500">Hiện 300/{{ rows.length }} dòng đầu — tất cả dòng hợp lệ vẫn được nhập.</p>
        </div>
      </div>
    </template>
  </div>
</template>
