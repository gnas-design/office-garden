// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 💡 Aha trợ lý = +1 người ảo trong dọn chung (làn 3). Hàm thuần applyActs (không D1): node --test test/aha-pile.test.mjs
// Luật: cờ aha:1 chỉ tính trong lượt của CHÍNH người mượn (email từ token), tối đa +1 / đám, cửa sổ 5 phút (+30 s) từ lúc mượn rồi nghỉ 5 phút;
// cú vẫn kẹp tapPerSec 20 và ≥ 90 % thanh; điểm Lao công / Công Đức chỉ chia cho người thật.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyActs } from '../src/act.js';
import { AHA, PILE } from '../src/rules.js';

const HOUR = 3_600_000, T0 = Date.UTC(2026, 10, 3, 3); // 03/11 10:00 VN
const player = (email) => ({ email, pet_id: null, balance: 0, daily: { coin: 0, aids: [], xpCare: 0 } });
const petWith = (ageH) => ({ id: 77, species: 'cat', owner: 'chu@x.vn', abandoned: 0, daily: {}, poop: 3, poops: [0, 1, 2].map((i) => T0 - ageH * HOUR + i * 60_000), sach: 20, upd_at: T0 });
const owner = player('chu@x.vn');
function pile(me, pet, now, extra = {}) {
  const res = applyActs({ me, owner, target: pet, own: null, acts: [{ t: 'pile', pet: pet.id, pile: pet.poops[0], taps: 20, ms: 6000, dt: 0, ...extra }], now, hol: [] });
  return { r: res.results[0], res };
}

test('đống 2 người: người mượn + Aha = dọn được; điểm / Công Đức chỉ cho người thật', () => {
  const pet = petWith(4), an = player('an@x.vn');
  const { r, res } = pile(an, pet, T0, { aha: 1, ahaMs: 30_000 });
  assert.equal(r.cleared, true); assert.equal(r.aha, true); assert.equal(r.n, 2); assert.equal(pet.poop, 0);
  assert.deepEqual(Object.keys(res.pileShares), ['an@x.vn']); assert.deepEqual(Object.keys(res.pileCoins), ['an@x.vn']);
});
test('1 người không cờ Aha = chờ (không dọn)', () => {
  const pet = petWith(4), { r } = pile(player('an@x.vn'), pet, T0);
  assert.equal(r.wait, true); assert.equal(r.n, 1); assert.equal(pet.poop, 3);
});
test('đống 3 người: người mượn + Aha chưa đủ; thêm 1 người thật thì dọn; Aha chỉ +1 dù 2 người cùng gửi cờ', () => {
  const pet = petWith(10), an = player('an@x.vn'), binh = player('binh@x.vn');
  assert.equal(pile(an, pet, T0, { aha: 1, ahaMs: 0 }).r.wait, true);
  const { r } = pile(binh, pet, T0 + 1000, { aha: 1, ahaMs: 0 }); // cờ thứ hai (người khác) không tăng thêm
  assert.equal(r.n, 3); assert.equal(r.cleared, true);
  const pet2 = petWith(10), c = player('c@x.vn'), d = player('d@x.vn');
  pile(c, pet2, T0, { aha: 1, ahaMs: 0 }); const r2 = pile(d, pet2, T0 + 500, { aha: 1, ahaMs: 0 }).r;
  assert.equal(r2.n, 3); // 2 người thật + Aha (1 lần) = 3, không phải 4
});
test('2 người cùng cờ ở đống 3: không đủ nếu chỉ có 1 người thật', () => {
  const pet = petWith(10), an = player('an@x.vn');
  pile(an, pet, T0, { aha: 1, ahaMs: 0 }); const { r } = pile(an, pet, T0 + 2000, { aha: 1, ahaMs: 0 });
  assert.equal(r.n, 2); assert.equal(r.wait, true); assert.equal(pet.poop, 3);
});
test('cờ sau 5 phút kể từ lúc mượn = không tính; nghỉ đủ 5 phút mới có cửa sổ mới', () => {
  const an = player('an@x.vn');
  assert.equal(pile(an, petWith(4), T0, { aha: 1, ahaMs: 60_000 }).r.cleared, true); // mượn từ 1 phút trước
  const late = pile(an, petWith(4), T0 + AHA.winMs - 60_000 + 1000, { aha: 1, ahaMs: 0 }).r; // quá 5 phút 30 s từ lúc mượn, client báo lại 0
  assert.equal(late.wait, true); assert.equal(late.aha, undefined);
  const again = pile(an, petWith(4), T0 - 60_000 + AHA.winMs + AHA.gapMs + 1000, { aha: 1, ahaMs: 0 }).r; // nghỉ xong: lượt mượn mới
  assert.equal(again.cleared, true);
  assert.equal(pile(player('x@x.vn'), petWith(4), T0, { aha: 1, ahaMs: 10 * 60_000 }).r.cleared, true); // ahaMs khai quá dài bị kẹp 5 phút (vẫn trong cửa sổ)
});
test('cờ giả / sai kiểu không tính; Aha mất khi người mượn hết mục (> 30 s); cú vẫn kẹp 20 / s và ≥ 90 % thanh', () => {
  assert.equal(pile(player('an@x.vn'), petWith(4), T0, { aha: true }).r.wait, true); // chỉ đúng số 1
  assert.equal(pile(player('an@x.vn'), petWith(4), T0, { aha: '1' }).r.wait, true);
  const pet = petWith(4), an = player('an@x.vn'), b = player('b@x.vn');
  pile(an, pet, T0, { aha: 1, ahaMs: 0, taps: 1 }); // cú quá ít: chưa đầy thanh (1 × 5 < 90)
  assert.equal(pet.poop, 3);
  const r = pile(b, pet, T0 + PILE.winMs + 1000, { taps: 20 }).r; // 31 s sau: mục của An (và Aha) đã hết
  assert.equal(r.n, 1); assert.equal(r.wait, true);
  const few = pile(player('c@x.vn'), petWith(4), T0, { aha: 1, ahaMs: 0, taps: 17 }).r; // 17 × 5 = 85 < 90 % × 100
  assert.equal(few.wait, true);
  const big = pile(player('d@x.vn'), petWith(4), T0, { aha: 1, ahaMs: 0, taps: 999, ms: 1000 }); // kẹp 20 cú / s → 20 × 5 = 100 đủ, có cờ kẹp
  assert.equal(big.r.cleared, true); assert.equal(big.res.flags.some((f) => f.kind === 'pile'), true);
});

// 🪷 dọn chung = MỖI người góp 1 🪷 / 2 cục của đám (tối thiểu 1), không chia theo cú; trần 150 / ngày kiểm ở SQL (index.js).
const petAges = (ages) => ({ id: 78, species: 'cat', owner: 'chu@x.vn', abandoned: 0, daily: {}, poop: ages.length, poops: ages.map((h, i) => T0 - h * HOUR + i * 1000), sach: 20, upd_at: T0 });
const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
test('🪷 dọn chung: mỗi người 1 🪷 / 2 cục (tối thiểu 1), không chia theo cú; Aha không có phần', () => {
  const one = petAges([4]), a = applyActs({ me: player('a@x.vn'), owner, target: one, own: null, acts: [{ t: 'pile', pet: 78, pile: one.poops[0], taps: 20, ms: 6000, dt: 0, aha: 1, ahaMs: 0 }], now: T0, hol: [] });
  assert.equal(a.results[0].cleared, true); assert.deepEqual(a.pileCoins, { 'a@x.vn': 1 }); // đám 1 cục: tối thiểu 1 🪷
  const four = petAges([4, 4, 5, 6]), b = applyActs({ me: player('b@x.vn'), owner, target: four, own: null, acts: [{ t: 'pile', pet: 78, pile: four.poops[0], taps: 20, ms: 6000, dt: 0, aha: 1, ahaMs: 0 }], now: T0, hol: [] });
  assert.deepEqual(b.pileCoins, { 'b@x.vn': 2 }); assert.equal(b.results[0].removed, 4); // 4 cục / 2
  const p3 = petAges([10, 12, 2]), oldest = p3.poops[1], c = player('c@x.vn'), d = player('d@x.vn'), e = player('e@x.vn');
  const go = (me, taps, dt) => applyActs({ me, owner, target: p3, own: null, acts: [{ t: 'pile', pet: 78, pile: p3.poops[0], taps, ms: 6000, dt: 0 }], now: T0 + dt, hol: [] });
  go(c, 20, 0); go(d, 10, 500); const r = go(e, 10, 1000);
  assert.equal(r.results[0].cleared, true); assert.equal(r.results[0].removed, 2); // 👥3: đám 2 cục (cục 2 giờ không thuộc đám)
  assert.deepEqual(r.pileCoins, { 'c@x.vn': 1, 'd@x.vn': 1, 'e@x.vn': 1 }); // mỗi người 2 / 2 = 1, không theo số cú
  assert.equal(r.pileRef, `78:${oldest}`); // ref idempotent = cục già nhất của đám (12 giờ)
});
