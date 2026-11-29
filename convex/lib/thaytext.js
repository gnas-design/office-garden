// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🙏 Sổ cảm ơn Thầy xem: hằng số + làm sạch lời nhắn (dùng chung máy chủ convex/thay.js và test scripts/check-thay.mjs).
//: từ chối > 2.000 ký tự TRƯỚC mọi xử lý; NFC; mọi khoảng trắng (\n, tab, U+2028/2029) → 1 dấu cách
// bỏ \p{Cc} \p{Cf} (zero-width, U+200E/F, U+202A–E, U+2066–9, U+061C) \p{Cs} \p{Co}; dấu kết hợp \p{M} tối đa 3 mỗi ký tự gốc (chống Zalgo);
// gộp cách, trim, cắt 120 code point (Array.from, không cắt đôi cặp thay thế).
export const THAY_EMO = ['🙏', '💗', '✨', '🍵', '🌙', '😂'];
export const TEXT_MAX = 120, RAW_MAX = 2000, EDIT_MAX = 3, EDIT_GAP_MS = 10_000, WALL_TAKE = 200, WALL_LIST = 20;

export function cleanText(t) {
  if (typeof t !== 'string' || t.length > RAW_MAX) return null; // null = từ chối
  let s = t.normalize('NFC').replace(/\s/gu, ' ').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}]/gu, '');
  let out = '', marks = 0;
  for (const ch of s) {
    if (/\p{M}/u.test(ch)) { if (++marks > 3) continue; } else marks = 0;
    out += ch;
  }
  out = out.replace(/ {2,}/g, ' ').trim();
  return Array.from(out).slice(0, TEXT_MAX).join('').trim();
}
