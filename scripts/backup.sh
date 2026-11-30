#!/usr/bin/env bash
# Sao lưu DB (docs/BE/trien-khai.md §3.2) — chạy trong GitHub Actions hoặc tay.
#   ./scripts/backup.sh <daily|pre-deploy|manual>
# Cần: BACKUP_DATABASE_URL (role taphoa_backup, chỉ đọc), AGE_PUBLIC_KEY (chỉ mã hoá được),
#      R2_ENDPOINT, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY (token R2 CHỈ ghi), R2_BUCKET (mặc định taphoa-backups)
set -euo pipefail
kind="${1:-manual}"
bucket="${R2_BUCKET:-taphoa-backups}"
: "${BACKUP_DATABASE_URL:?Thiếu BACKUP_DATABASE_URL}" "${AGE_PUBLIC_KEY:?Thiếu AGE_PUBLIC_KEY}" "${R2_ENDPOINT:?Thiếu R2_ENDPOINT}"

ts="$(date -u +%Y%m%dT%H%M%SZ)"
file="taphoa-${ts}.dump.age"

# Dump định dạng custom (pg_restore được), chỉ schema public, không gán owner
pg_dump --format=custom --no-owner --no-privileges --schema=public "$BACKUP_DATABASE_URL" \
  | age -r "$AGE_PUBLIC_KEY" > "$file"

size=$(stat -c %s "$file")
if [ "$size" -lt 1024 ]; then echo "✗ File sao lưu quá nhỏ ($size byte) — có lỗi"; exit 1; fi

aws s3 cp "$file" "s3://${bucket}/${kind}/${file}" --endpoint-url "$R2_ENDPOINT" --only-show-errors
# Ngày 01 hằng tháng: giữ thêm 1 bản ở monthly/ (vòng đời R2 giữ 400 ngày)
if [ "$kind" = "daily" ] && [ "$(date -u +%d)" = "01" ]; then
  aws s3 cp "$file" "s3://${bucket}/monthly/${file}" --endpoint-url "$R2_ENDPOINT" --only-show-errors
fi
rm -f "$file"
echo "✓ Đã sao lưu ${kind}/${file} (${size} byte, đã mã hoá)"
