// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Sinh kho 100 BỘ PHÍM bơi ("bộ phím khó hơn") → src/gym/swimKeys.js (dữ liệu tĩnh trong chunk bơi, KHÔNG Convex).
// Chạy lại khi muốn đổi kho: node scripts/gen-swim-keys.mjs   (hạt giống cố định → cùng kết quả). Kiểm: scripts/check-gym-swim.mjs.
// Mỗi bộ là chuỗi gọn "<mức><kiểu?><phím>": mức 1–5; kiểu tuỳ chọn p = nhiều cặp (hợp Ếch), t = cụm 3 (hợp Bướm); phím l u r d = ← ↑ → ↓,
// chữ HOA = ô ĐỎ (bấm NGƯỢC hướng). Mức: 1 = 6–7 phím, 0 đỏ, ít đổi hướng · 2 = 7–8 phím, 1 đỏ · 3 = 8–9 phím, 1 đỏ, đổi hướng nhiều ·
// 4 = 8–9 phím, 2 đỏ · 5 = 9 phím, 3 đỏ (trần). Ô đỏ không ở ô đầu, không hai ô đỏ liền nhau. 20 bộ mỗi mức (10 thường, 5 cặp, 5 cụm 3), không trùng.
import { writeFileSync } from 'node:fs';

let seed = 20261101; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const K = 'lurd', pick = () => K[Math.floor(rnd() * 4)];
const LV = { 1: { len: [6, 7], red: 0, turn: 0.45 }, 2: { len: [7, 8], red: 1, turn: 0.6 }, 3: { len: [8, 9], red: 1, turn: 0.8 }, 4: { len: [8, 9], red: 2, turn: 0.8 }, 5: { len: [9, 9], red: 3, turn: 0.85 } };
function keys(n, kind, turn) {
  const s = [];
  while (s.length < n) {
    if (kind === 'p') { const k = pick(); s.push(k, k); }
    else if (kind === 't' && rnd() < 0.5) { const k = pick(); s.push(k, k, k); }
    else { let k = pick(); if (s.length && rnd() > turn) k = s[s.length - 1]; s.push(k); } // turn: xác suất đổi hướng (mức cao đổi nhiều)
  }
  return s.slice(0, n);
}
function reds(n, m) {
  for (let t = 0; t < 50; t++) { const r = new Set(); while (r.size < m) r.add(1 + Math.floor(rnd() * (n - 1))); const a = [...r].sort((x, y) => x - y); if (a.every((v, i) => !i || v - a[i - 1] > 1)) return a; }
  return null;
}
const out = [], seen = new Set();
for (const lv of [1, 2, 3, 4, 5]) {
  const L = LV[lv];
  for (const kind of ['', '', '', '', '', '', '', '', '', '', 'p', 'p', 'p', 'p', 'p', 't', 't', 't', 't', 't']) {
    for (let tries = 0; tries < 200; tries++) {
      const n = L.len[0] + Math.floor(rnd() * (L.len[1] - L.len[0] + 1)), s = keys(n, kind, L.turn), r = reds(n, L.red); if (!r) continue;
      if (lv === 1 && new Set(s).size > 3) continue; // mức 1: tối đa 3 hướng
      if (lv >= 3 && new Set(s).size < 4) continue; // mức 3+: đủ 4 hướng
      const str = s.map((k, i) => (r.includes(i) ? k.toUpperCase() : k)).join(''), key = str;
      if (seen.has(key)) continue; seen.add(key); out.push(`${lv}${kind}${str}`); break;
    }
  }
}
if (out.length !== 100) throw new Error(`chỉ sinh được ${out.length} bộ`);
const body = `// Kho 100 BỘ PHÍM bơi (sinh bởi scripts/gen-swim-keys.mjs, đừng sửa tay; luật mã hoá ở đầu script đó). Dữ liệu tĩnh trong chunk bơi, không Convex.
// "<mức 1–5><p cặp | t cụm 3 | (trống)><phím l u r d, HOA = ô ĐỎ bấm ngược>", cách nhau dấu phẩy. 20 bộ / mức.
export const SWIM_KEYS = '${out.join(',')}';
`;
writeFileSync(new URL('../src/gym/swimKeys.js', import.meta.url), body);
console.log(`ghi ${out.length} bộ, ${body.length} byte`);
