#!/usr/bin/env bash
# Quét thông tin nhạy cảm trước khi commit / push. Repo này PUBLIC.
# Cách dùng:  bash scripts/kiem-tra-bi-mat.sh
# Mã thoát 0 = sạch, 1 = phát hiện vấn đề. Chỉ in tên file và số dòng, không in giá trị bí mật.
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1
SELF="scripts/kiem-tra-bi-mat.sh"
FAIL=0

# Danh sách file sẽ được đưa lên repo
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  LIST="$(git ls-files -co --exclude-standard)"
  MODE="git"
else
  LIST="$(find . -type f ! -path './.git/*' ! -path './node_modules/*' ! -name '.DS_Store' \
          ! -name '.env' ! -name '.env.local' ! -name '.env.production' | sed 's|^\./||')"
  MODE="thư mục, chưa phải git repo"
fi

scan() { # $1 = regex; in ra "file:dòng"
  printf '%s\n' "$LIST" | grep -vxF "$SELF" | grep -v '^$' | while IFS= read -r f; do
    [ -f "$f" ] && grep -nIE -- "$1" "$f" 2>/dev/null | cut -d: -f1 | sed "s|^|$f:|"
  done
}
flag() { # $1 = mô tả, $2 = regex
  local hits
  hits="$(scan "$2")"
  if [ -n "$hits" ]; then
    echo "✗ $1"
    printf '%s\n' "$hits" | sed 's/^/    /'
    FAIL=1
  fi
}

# 1. File môi trường thật không được nằm trong danh sách
ENVF="$(printf '%s\n' "$LIST" | grep -E '(^|/)\.env(\..+)?$' | grep -vE '(^|/)\.env\.example$')"
if [ -n "$ENVF" ]; then
  echo "✗ File môi trường sắp bị đẩy lên (phải nằm trong .gitignore):"
  printf '%s\n' "$ENVF" | sed 's/^/    /'
  FAIL=1
fi

# 2. Loại file dễ chứa dữ liệu thật: khóa, sao lưu database, danh sách học viên / đơn hàng
RISKY="$(printf '%s\n' "$LIST" | grep -iE '\.(pem|key|p12|pfx|dump|backup|bak|sqlite|db|csv|xlsx)$')"
if [ -n "$RISKY" ]; then
  echo "✗ File có thể chứa dữ liệu nhạy cảm (khóa, sao lưu, danh sách học viên):"
  printf '%s\n' "$RISKY" | sed 's/^/    /'
  FAIL=1
fi

# 3. Nội dung trông như bí mật
flag "Supabase secret key (sb_secret_…)"            'sb_secret_[A-Za-z0-9_-]{10,}'
flag "JWT: anon / service_role kiểu cũ hoặc token"   'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}'
flag "Chuỗi kết nối database có mật khẩu"           'postgres(ql)?://[^:[:space:]/]+:[^@[:space:]]+@'
flag "Khóa riêng (private key)"                      '-----BEGIN [A-Z ]*PRIVATE KEY-----'
flag "Khóa riêng mã hóa base64 (ví dụ Mux signing key)" 'LS0tLS1CRUdJTi[A-Za-z0-9+/]{20,}'
flag "Token GitHub"                                  '(ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}'
flag "Biến bí mật đang có giá trị"                   "(DB_PASSWORD|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|PAYMENT_API_KEY|PAYMENT_WEBHOOK_SECRET|SESSION_SECRET|VIDEO_API_KEY|DATABASE_URL|BANK_ACCOUNT_NUMBER|MUX_TOKEN_SECRET|MUX_SIGNING_KEY_PRIVATE|MUX_WEBHOOK_SECRET)[[:space:]]*[=:][[:space:]]*[\"']?[^[:space:]\"'#]"
flag "Đường dẫn máy cá nhân"                         '/Users/[^/[:space:]]+/|C:\\Users\\'

# 4. config.js chỉ được chứa publishable key
if [ -f assets/js/config.js ]; then
  K="$(grep -oE "supabaseAnonKey:[[:space:]]*'[^']*'" assets/js/config.js | sed -E "s/.*'([^']*)'/\1/")"
  case "$K" in
    ""|sb_publishable_*) ;;
    *) echo "✗ assets/js/config.js: supabaseAnonKey không phải publishable key (sb_publishable_…)"; FAIL=1 ;;
  esac
fi

N="$(printf '%s\n' "$LIST" | grep -c .)"
if [ "$FAIL" -eq 0 ]; then
  echo "✓ Không phát hiện thông tin nhạy cảm ($MODE, $N file)."
  exit 0
fi
echo
echo "Dừng lại: gỡ các mục trên trước khi commit / push."
echo "Nếu một bí mật đã từng bị push: đổi khóa ngay, xóa khỏi code thôi là không đủ."
exit 1
