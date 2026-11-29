// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đếm khối + đỉnh món kèm của từng bộ Noel bằng three THẬT (không cần trình duyệt). In JSON {id:{nu:[khối,đỉnh], nam:[khối,đỉnh]}}.
// Dùng bởi scripts/check-outfit.mjs (trần riêng xm-haugai) và để đo thủ công: node scripts/count-outfit-verts.mjs
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, next) { try { return await next(s, c); } catch (e) { if (/^\\.{1,2}\\//.test(s) && !/\\.[a-z]+$/.test(s)) return next(s + '.js', c); throw e; } }`));
const X = await import('../src/season/xmas-outfits.js');
const out = {};
for (const id of Object.keys(X.OUTFITS_XM)) {
  out[id] = {};
  for (const f of [true, false]) {
    const parts = X.partsOf(id, { f, s: 1, sx: 1, sz: 0.8, arm: 1, leg: 1, hand: 'elL' });
    out[id][f ? 'nu' : 'nam'] = [parts.length, parts.reduce((a, p) => a + (p.g.index ? p.g.index.count : p.g.attributes.position.count), 0)];
  }
}
console.log(JSON.stringify(out));
