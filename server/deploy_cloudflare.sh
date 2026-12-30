#!/usr/bin/env bash
# انتشار سرور «جهان چهارم» روی Cloudflare Workers (پلن رایگان) — یک بار اجرا کنید
# پیش‌نیاز: حساب رایگان Cloudflare + Node.js — وابستگی: npx wrangler
set -euo pipefail
DIR=$(cd "$(dirname "$0")/server" && pwd)
cd "$DIR"
echo "[1/4] ساخت دیتابیس D1 (اگر وجود ندارد)…"
DB_ID=$(npx wrangler d1 list 2>/dev/null | grep -w jahan-db | awk '{print $1}' || true)
if [ -z "${DB_ID:-}" ]; then
  npx wrangler d1 create jahan-db
  DB_ID=$(npx wrangler d1 list 2>/dev/null | grep -w jahan-db | awk '{print $1}')
fi
sed -i.bak "s|database_id = .*|database_id = \"$DB_ID\"|" wrangler.toml && rm -f wrangler.toml.bak
echo "[2/4] انتشار Worker…"
npx wrangler deploy
URL=$(npx wrangler deployments list 2>/dev/null | grep -o 'https://[a-z0-9.-]*workers.dev' | head -1 || true)
[ -z "$URL" ] && URL="https://jahan-chaharom.<نام-حساب-شما>.workers.dev"
echo "[3/4] ساخت نسخهٔ آنلاین برنامه…"
python3 "$DIR/../build.py" --server "$URL" "$DIR/../download/jahan-online.html"
echo "[4/4] تمام شد ✔"
echo "آدرس سرور: $URL"
echo "نسخهٔ آنلاین: download/jahan-online.html (روی GitHub Pages یا هر جایی بگذارید)"
echo "نکته: کلید API هوش مصنوعی را فقط با «npx wrangler secret put AI_API_KEY» روی Worker بگذارید."
