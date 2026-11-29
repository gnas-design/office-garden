#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (c) 2026 SangLN
# Đặt TOP3_SECRET (khoá chung Convex prod ↔ Worker pet prod) cho TOP 3 các game theo tuần ().
# Sinh ngẫu nhiên tại máy, KHÔNG in ra màn hình, KHÔNG ghi file, KHÔNG dán chat / repo.
# Chạy ĐÚNG lúc phát hành top3-week, theo thứ tự: npx convex deploy → script này → wrangler deploy Worker → push client.
# Lưu ý: `wrangler secret put` tạo một phiên bản Worker mới với code đang chạy; chạy ngay trước khi deploy Worker top3.
# Mất khoá thì chạy lại script (đặt khoá mới cả hai phía cùng lúc); không cần biết giá trị cũ.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v openssl >/dev/null || { echo "Thiếu openssl"; exit 1; }
S="$(openssl rand -hex 32)"
printf '%s' "$S" | npx --no-install convex env set TOP3_SECRET --prod >/dev/null 2>&1 || npx --no-install convex env set TOP3_SECRET "$S" --prod >/dev/null
echo "✓ Convex prod: đã đặt TOP3_SECRET"
( cd pet-worker && printf '%s' "$S" | npx --no-install wrangler secret put TOP3_SECRET --env production >/dev/null )
echo "✓ Worker pet prod: đã đặt TOP3_SECRET"
unset S
echo "Xong. Kiểm: npx convex env list --prod | grep -c TOP3_SECRET ; cd pet-worker && npx wrangler secret list --env production | grep -c TOP3_SECRET"
