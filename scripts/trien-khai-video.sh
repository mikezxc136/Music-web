#!/usr/bin/env bash
# Đưa phần video (Mux) lên Supabase: nạp khóa Mux vào Edge Function Secrets, rồi deploy 3 function.
#
# Cách dùng (chạy trên máy của bạn, từ thư mục gốc repo):
#   1. Điền các dòng MUX_* và ALLOWED_ORIGINS trong .env (xem .env.example).
#   2. npx supabase@3.6.0 login     # chỉ cần một lần; mở trình duyệt để đăng nhập Supabase
#   3. bash scripts/trien-khai-video.sh
#
# Supabase CLI sẽ hỏi xác nhận (y/N) trước mỗi thay đổi trên project: đọc rồi gõ y.
# Script KHÔNG in giá trị khóa ra màn hình và không ghi chúng vào file nào trong repo.
# Cần Node.js (để chạy npx). Không cần Docker. Khóa phiên bản CLI để cờ lệnh không đổi bất ngờ.
set -euo pipefail

cd "$(dirname "$0")/.."
PROJECT_REF="${SUPABASE_PROJECT_REF:-umdvbwcyumpoxqostshf}"
CLI="supabase@3.6.0"
NEED="MUX_TOKEN_ID MUX_TOKEN_SECRET MUX_SIGNING_KEY_ID MUX_SIGNING_KEY_PRIVATE MUX_WEBHOOK_SECRET ALLOWED_ORIGINS"

if [ ! -f .env ]; then
  echo "Không thấy file .env. Copy .env.example thành .env rồi điền các dòng MUX_*." >&2
  exit 1
fi
if ! command -v npx >/dev/null 2>&1; then
  echo "Chưa có Node.js (lệnh npx). Cài Node.js bản LTS rồi chạy lại." >&2
  exit 1
fi

# Chỉ lấy đúng các biến cần, ghi vào file tạm, xóa ngay khi xong.
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT
chmod 600 "$TMP"
MISSING=""
for k in $NEED; do
  line="$(grep -E "^${k}=" .env | tail -n 1 || true)"
  value="${line#*=}"
  value="${value%\"}"; value="${value#\"}"; value="${value%\'}"; value="${value#\'}"
  if [ -z "$value" ]; then MISSING="$MISSING $k"; continue; fi
  printf '%s=%s\n' "$k" "$value" >> "$TMP"
done
if [ -n "$MISSING" ]; then
  echo "Chưa điền trong .env:$MISSING" >&2
  echo "Lấy các giá trị này trên dashboard.mux.com → Settings (xem supabase/README.md, mục Video)." >&2
  exit 1
fi

echo "1/2  Nạp khóa Mux vào Supabase (Edge Functions → Secrets)…"
npx --yes "$CLI" secrets set --env-file "$TMP" --remote="$PROJECT_REF"
echo "     Đã nạp: $NEED"

echo "2/2  Deploy Edge Functions…"
# --no-verify-jwt: các hàm tự kiểm tra người gọi (mux-playback cho cả khách xem bài học thử,
# mux-webhook do Mux gọi và kiểm tra bằng chữ ký).
for fn in mux-upload mux-playback mux-webhook; do
  npx --yes "$CLI" functions deploy "$fn" --remote="$PROJECT_REF" --no-verify-jwt --use-api
done

echo
echo "Xong. Kiểm tra nhanh:"
echo "  - Supabase → Edge Functions: có mux-upload, mux-playback, mux-webhook."
echo "  - Đã chạy supabase/migrations/0004_video_mux.sql trong SQL Editor chưa? Chưa thì chạy."
echo "  - Vào khu quản lý → Khóa học → chọn bài → Tải video lên."
