/**
 * Cấu hình Cloudflare từ .env — KHÔNG in mật khẩu/khoá ra màn hình.
 *
 *   pnpm cf:setup hyperdrive   # tạo Hyperdrive "taphoa-db" (tắt cache) + ghi id vào wrangler.toml
 *   pnpm cf:setup secrets      # đẩy NUXT_SUPABASE_URL, NUXT_SUPABASE_PUBLISHABLE_KEY lên Worker (sau lần deploy đầu)
 *
 * Gọi thẳng wrangler bằng node (không qua shell) → ký tự đặc biệt trong mật khẩu không bị shell hiểu sai.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const WRANGLER = 'node_modules/wrangler/bin/wrangler.js'
const NAME = 'taphoa-db'

function wrangler(args: string[], input?: string) {
  const r = spawnSync(process.execPath, [WRANGLER, ...args], { encoding: 'utf8', input, env: { ...process.env, FORCE_COLOR: '0' } })
  return { ok: r.status === 0, out: `${r.stdout ?? ''}\n${r.stderr ?? ''}` }
}
/** Che mọi chuỗi kết nối có mật khẩu nếu wrangler lỡ in ra */
const mask = (s: string) => s.replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/gi, '$1***@')

function hyperdrive() {
  const url = process.env.NUXT_DATABASE_URL
  if (!url) throw new Error('Thiếu NUXT_DATABASE_URL trong .env')
  const u = new URL(url)
  if (!decodeURIComponent(u.username).startsWith('taphoa_app')) throw new Error('NUXT_DATABASE_URL phải dùng user taphoa_app (không dùng postgres)')
  if (u.port === '6543') throw new Error('Dùng session pooler (cổng 5432), không dùng transaction pooler (6543)')

  let id = wrangler(['hyperdrive', 'list']).out.match(new RegExp(`([0-9a-f]{32})\\s*│\\s*${NAME}\\b`))?.[1]
  if (id) {
    console.log(`· Hyperdrive "${NAME}" đã có (id ${id})`)
  } else {
    // --caching-disabled: mặc định Hyperdrive cache SELECT 60 giây → tồn kho/giá hiện số cũ. Phần mềm bán hàng phải tắt.
    const r = wrangler(['hyperdrive', 'create', NAME, `--connection-string=${url}`, '--caching-disabled'])
    if (!r.ok) throw new Error(`Tạo Hyperdrive lỗi:\n${mask(r.out)}`)
    id = r.out.match(/"id":\s*"([0-9a-f]{32})"/)?.[1] ?? r.out.match(/id\s*=\s*"([0-9a-f]{32})"/)?.[1]
    if (!id) throw new Error(`Không đọc được id Hyperdrive:\n${mask(r.out)}`)
    console.log(`✓ Đã tạo Hyperdrive "${NAME}" (id ${id}, đã tắt cache)`)
  }

  const toml = readFileSync('wrangler.toml', 'utf8')
  const block = `[[hyperdrive]]\nbinding = "HYPERDRIVE"\nid = "${id}"\n# wrangler dev / e2e: dùng DB Docker ở máy\nlocalConnectionString = "postgres://postgres:dev@localhost:5440/taphoa"\n`
  let next: string
  if (/^\[\[hyperdrive\]\]/m.test(toml)) next = toml.replace(/^\[\[hyperdrive\]\][\s\S]*?(?=\n\[|\n*$)/m, block.trimEnd())
  else next = toml.replace(/# M1: thêm Hyperdrive[\s\S]*$/m, `# Kết nối Supabase qua Hyperdrive (scripts/cf-setup.ts)\n${block}`)
  if (next === toml && !toml.includes(id)) next = `${toml.trimEnd()}\n\n${block}`
  writeFileSync('wrangler.toml', next)
  console.log('✓ Đã ghi id vào wrangler.toml')
}

function secrets() {
  const keys = ['NUXT_SUPABASE_URL', 'NUXT_SUPABASE_PUBLISHABLE_KEY'] as const
  const body: Record<string, string> = {}
  for (const k of keys) {
    const v = process.env[k]
    if (!v) throw new Error(`Thiếu ${k} trong .env`)
    body[k] = v
  }
  const r = wrangler(['secret', 'bulk'], JSON.stringify(body))
  if (!r.ok) throw new Error(`Đặt secret lỗi:\n${mask(r.out).replace(/sb_[a-z]+_[A-Za-z0-9_-]+/g, 'sb_***')}`)
  console.log(`✓ Đã đặt ${keys.length} secret cho Worker: ${keys.join(', ')}`)
}

try {
  const step = process.argv[2]
  if (step === 'hyperdrive') hyperdrive()
  else if (step === 'secrets') secrets()
  else console.log('Cách dùng: pnpm cf:setup hyperdrive | secrets')
} catch (e) {
  console.error('✗', (e as Error).message)
  process.exitCode = 1
}
