// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Act boxing qua relay (thiết kế gym 20.4, v5 "một hàng phím"): MỘT tin mỗi vòng khi đánh xong dãy, `box:c:<ô giữa>` chữ thường, ≤ 6 ô → ≤ 12 ký tự,
// đúng luật relay (relay/src/index.js ACT_RE /^[a-z:]{1,12}$/, không đổi relay). Ô bước đầu (W A S D) và SPACE cuối luôn có nên không gửi.
// h j k = jab / móc / đá thường; y u i = đòn mạnh (ô đè) tương ứng; w a s d = né. (Thiết kế ghi bảng [WASDHJKs]: relay chỉ nhận chữ thường và
// 8 ô + tiền tố sẽ quá 12 ký tự, nên bỏ ô đầu / cuối và mã đòn mạnh bằng y u i.)
// Dùng chung: bộ máy engines/box4.js (mã hoá), boxAnim.js boxRemote (máy khác giải mã rồi diễn cả chuỗi + đòn kết). main.js ACT_OK chép đúng mẫu ACT_RE
// (scripts/check-gym-box4.mjs so khớp). Giải mã chỉ tra bảng bằng Object.hasOwn: act lạ / độc hại (constructor, __proto__…) trả null.
export const MOVE = { h: 'jab', j: 'hook', k: 'kick' };
export const STRONG = { h: 'y', j: 'u', k: 'i' };
const PLAIN = { y: 'h', u: 'j', i: 'k' }, DODGE = { w: 1, a: 1, s: 1, d: 1 };
export const MAXK = 6;
export const ACT_RE = /^box:c:[hjkyuiwasd]{1,6}$/;
export const encode = (cells) => `box:c:${cells.slice(0, MAXK).map((x) => (x.hold && Object.hasOwn(STRONG, x.k) ? STRONG[x.k] : x.k)).join('')}`;
export function decode(act) {
  if (typeof act !== 'string' || !ACT_RE.test(act)) return null;
  return [...act.slice(6)].map((ch) => (Object.hasOwn(PLAIN, ch) ? { k: PLAIN[ch], strong: true } : Object.hasOwn(DODGE, ch) ? { k: ch, dodge: true } : { k: ch, strong: false }));
}
