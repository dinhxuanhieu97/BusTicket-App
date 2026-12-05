#!/usr/bin/env bash
# deploy/restore.sh — khôi phục một file .dump (pg_dump -Fc) vào DB của stack docker-compose.prod.yml.
# Dùng cho: khôi phục bản sao lưu, hoặc nạp dữ liệu chép từ Railway (staging / cutover).
#   deploy/restore.sh /var/backups/pnticket/pnticket-20261205-023000.dump
# CẢNH BÁO: XÓA TOÀN BỘ dữ liệu hiện có của database pnticket rồi nạp lại từ file.
# API và Dashboard được dừng trong lúc khôi phục rồi khởi động lại (API tự chạy migration còn thiếu).
set -euo pipefail

if [ $# -ne 1 ] || [ ! -f "$1" ]; then
  echo "Cách dùng: $0 <file.dump>" >&2
  exit 2
fi
dump="$1"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE=(docker compose -f "$REPO_DIR/docker-compose.prod.yml" --env-file "$REPO_DIR/.env.production")

"${COMPOSE[@]}" exec -T db pg_restore --list < "$dump" > /dev/null || { echo "File dump không hợp lệ." >&2; exit 1; }

echo "Sẽ XÓA toàn bộ dữ liệu database 'pnticket' trên máy này và nạp lại từ: $dump"
read -r -p "Gõ KHOI PHUC để tiếp tục: " answer
[ "$answer" = "KHOI PHUC" ] || { echo "Đã hủy."; exit 1; }

"${COMPOSE[@]}" stop dashboard api
"${COMPOSE[@]}" exec -T db psql -v ON_ERROR_STOP=1 -U pnticket -d postgres <<'SQL'
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'pnticket' AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS pnticket;
CREATE DATABASE pnticket OWNER pnticket;
SQL
# --no-owner/--no-acl: dump từ Railway thuộc user postgres; mọi đối tượng sẽ thuộc user pnticket.
"${COMPOSE[@]}" exec -T db pg_restore -U pnticket -d pnticket --no-owner --no-acl --exit-on-error < "$dump"
"${COMPOSE[@]}" start api dashboard
echo "Khôi phục xong. Kiểm tra: ${COMPOSE[*]} ps"
