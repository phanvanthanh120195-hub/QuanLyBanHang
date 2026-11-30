# Khôi phục dữ liệu

> Mục tiêu: dựng lại hệ thống trong **dưới 2 giờ**, mất tối đa 1 ngày dữ liệu. Diễn tập **mỗi tháng 1 lần**.
> Sao lưu: `.github/workflows/backup.yml` (23:00 hằng đêm) → R2 `taphoa-backups/{daily,monthly,pre-deploy}/`.

## Việc cần chuẩn bị một lần (chưa làm)

- [ ] Tạo cặp khoá `age`: `age-keygen -o khoa-bi-mat.txt`. **Khoá công khai** (dòng `# public key: age1…`) → GitHub secret `AGE_PUBLIC_KEY`. **Khoá bí mật**: in giấy cất két + lưu trình quản lý mật khẩu. **Không** đưa lên GitHub/Cloudflare/Supabase.
- [ ] Cloudflare R2: bucket `taphoa-backups`, bật Bucket lock 30 ngày, vòng đời (daily/ 30 ngày, monthly/ 400 ngày), token API **chỉ ghi** vào bucket này.
- [ ] GitHub secrets: `BACKUP_DATABASE_URL` (role `taphoa_backup` qua session pooler — mật khẩu `TAPHOA_BACKUP_DB_PASSWORD` trong `.env`), `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
- [ ] Bấm chạy tay workflow `backup` 1 lần, kiểm tra file xuất hiện trên R2.

## Diễn tập hằng tháng (trên máy cá nhân)

```bash
aws s3 cp s3://taphoa-backups/daily/<file>.dump.age . --endpoint-url "$R2_ENDPOINT"
age -d -i khoa-bi-mat.txt <file>.dump.age > restore.dump
pnpm db:up                                                    # PostgreSQL dev, cổng 5440
docker compose -f docker-compose.dev.yml exec -T db createdb -U postgres taphoa_restore
MIGRATION_DATABASE_URL=postgres://postgres:dev@localhost:5440/taphoa_restore node scripts/migrate.ts --with-auth-stub
docker compose -f docker-compose.dev.yml exec -T db pg_restore -U postgres -d taphoa_restore --data-only --disable-triggers < restore.dump
```

So sánh với Báo cáo cuối ngày trên production: số đơn, doanh thu, tồn kho vài món.

## Khôi phục thật (Supabase hỏng / đổi chính sách)

1. Tạo project Supabase mới (region Singapore), điền `.env` mới (`MIGRATION_DATABASE_URL`, `NUXT_SUPABASE_*`).
2. `pnpm db:migrate` → `pnpm db:roles` → khôi phục dữ liệu như phần diễn tập (thay đích bằng DB mới, dùng user `postgres`).
3. Tạo lại tài khoản trong Supabase Auth (2–3 người), `pnpm db:set-owner <email>`, kích hoạt người bán. *(Tài khoản đăng nhập không nằm trong bản sao lưu schema public.)*
4. Cập nhật Hyperdrive / biến môi trường Worker, deploy lại, kiểm tra đăng nhập + báo cáo.
