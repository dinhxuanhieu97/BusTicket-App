#!/usr/bin/env bash
# deploy/backup.sh — sao lưu DB của stack docker-compose.prod.yml bằng pg_dump (định dạng custom, nén).
# Chạy từ bất kỳ đâu: /path/BusTicket-App/deploy/backup.sh
# Cron hằng ngày (user deploy, 02:30):
#   30 2 * * * /home/deploy/pnticket/BusTicket-App/deploy/backup.sh >> /home/deploy/pnticket/backup.log 2>&1
# Biến: BACKUP_DIR (mặc định /var/backups/pnticket), BACKUP_KEEP (mặc định 14 bản mới nhất).
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/pnticket}"
BACKUP_KEEP="${BACKUP_KEEP:-14}"
COMPOSE=(docker compose -f "$REPO_DIR/docker-compose.prod.yml" --env-file "$REPO_DIR/.env.production")

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
umask 077

stamp="$(date +%Y%m%d-%H%M%S)"
out="$BACKUP_DIR/pnticket-$stamp.dump"
tmp="$out.partial"

# Ghi ra file tạm rồi mới đổi tên: bản lỗi giữa chừng không bị tính là bản sao lưu hợp lệ.
"${COMPOSE[@]}" exec -T db pg_dump -U pnticket -d pnticket -Fc --no-owner > "$tmp"
# Kiểm tra file đọc được (danh mục không rỗng) trước khi giữ lại.
if ! "${COMPOSE[@]}" exec -T db pg_restore --list < "$tmp" > /dev/null; then
  echo "$(date "+%Y-%m-%dT%H:%M:%S%z") backup FAILED: dump không đọc được" >&2
  rm -f "$tmp"
  exit 1
fi
mv "$tmp" "$out"
echo "$(date "+%Y-%m-%dT%H:%M:%S%z") backup OK: $out ($(du -h "$out" | cut -f1))"

# Giữ BACKUP_KEEP bản mới nhất.
ls -1t "$BACKUP_DIR"/pnticket-*.dump 2>/dev/null | tail -n +"$((BACKUP_KEEP + 1))" | while read -r old; do
  rm -f -- "$old"
  echo "$(date "+%Y-%m-%dT%H:%M:%S%z") removed old backup: $old"
done
