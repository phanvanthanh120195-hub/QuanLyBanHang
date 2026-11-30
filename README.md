# Tạp hoá – Phần mềm bán hàng

Phần mềm bán hàng cho tiệm tạp hoá nhỏ (chủ yếu đồ uống bán lẻ), chạy trên web và điện thoại.

**Stack:** Nuxt 4 (Vue, TypeScript) · Nuxt UI · Supabase (PostgreSQL + Auth) · Cloudflare Workers.
Tài liệu đầy đủ: [docs/README.md](docs/README.md).

## Chạy ở máy

Cần: Node.js ≥ 22.21 (khuyên dùng LTS mới nhất), pnpm 10, Docker Desktop.

```bash
pnpm install            # cài package (tự chạy nuxt prepare)
cp .env.example .env    # biến môi trường dev
pnpm db:up              # PostgreSQL dev trong Docker, cổng 5440 (dùng từ M1)
pnpm dev                # http://localhost:3000
```

## Lệnh thường dùng

| Lệnh | Làm gì |
|---|---|
| `pnpm dev` | Chạy dev, tự tải lại khi sửa code |
| `pnpm test:unit` | Unit test (Vitest) |
| `pnpm typecheck` | Kiểm tra kiểu TypeScript |
| `pnpm build` | Build cho Cloudflare Workers |
| `pnpm preview` | Chạy bản build trong runtime Workers ở máy (http://127.0.0.1:8787) |
| `pnpm test:e2e` | E2E (Playwright) trên bản build — chạy `pnpm build` trước |
| `pnpm deploy` | Build + deploy lên Cloudflare (cần `wrangler login`) |

## Cấu trúc

```
app/      FE — giao diện Vue (docs/FE)
server/   BE — API chạy trên Cloudflare Workers (docs/BE)
shared/   Dùng chung FE + BE: tính tiền, ngày kinh doanh, schema Zod
tests/    unit/ (Vitest) · e2e/ (Playwright)
docs/     Kế hoạch & tài liệu triển khai
```
