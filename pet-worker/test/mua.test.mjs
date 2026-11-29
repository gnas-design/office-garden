// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Event Mưa phân 29/10 (rules.js MUA): 20 cục (đã 16:01, trước 10) rơi 16:00–16:30, rải đều các pet, là cục đồng đội ngay, không thả lại sau khi đã ghi / đã dọn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { muaDrops, muaFrom, advance, isMuaTs, needOf, POOP_MAX } from '../src/rules.js';

const ids = ['p1', 'p2', 'p3', 'p4'], drops = muaDrops(ids), from = muaFrom(), hol = Object.assign(new Map(), { mua: drops });
const pet = (id, extra = {}) => ({ id, species: 'cat', no: 80, sach: 80, vui: 80, than: 80, poop: 0, poop_acc: 0, poop_age: 0, poops: [], upd_at: from - 3_600_000, care_at: from - 3_600_000, ...extra });

test('20 cục, trong 16:00–16:30, rải đều, cần 2–3 người, có dấu big', () => {
  assert.equal(drops.length, 20);
  for (const d of drops) { assert.ok(d.at >= from && d.at < from + 20 * 60_000); assert.ok(isMuaTs(d.ts)); assert.ok([2, 3].includes(needOf(d.at - d.ts))); }
  const per = ids.map((id) => drops.filter((d) => d.pet === id).length);
  assert.ok(Math.max(...per) - Math.min(...per) <= 1);
  assert.deepEqual(muaDrops([...ids].reverse()), drops); // thứ tự đọc không đổi kết quả
});
test('thả khi tới giờ, không thả lại, dọn rồi mất hẳn', () => {
  const mine = drops.filter((d) => d.pet === 'p1');
  const a = advance(pet('p1'), from + 31 * 60_000, hol);
  assert.equal(a.poops.filter(isMuaTs).length, mine.length);
  const b = advance(a, from + 40 * 60_000, hol);
  assert.equal(b.poops.filter(isMuaTs).length, mine.length);
  const c = { ...b, poops: b.poops.filter((x) => !isMuaTs(x)) }; c.poop = c.poops.length;
  assert.equal(advance(c, from + 50 * 60_000, hol).poops.filter(isMuaTs).length, 0);
  assert.equal(advance(pet('p1'), from - 60_000, hol).poops.filter(isMuaTs).length, 0); // trước 16:00 chưa có
});
test('đầy 16 cục: giữ cục event, bỏ cục thường mới nhất', () => {
  const poops = Array.from({ length: POOP_MAX }, (_, k) => from - 3_600_000 - (POOP_MAX - k) * 60_000);
  const a = advance(pet('p1', { poop: POOP_MAX, poops, upd_at: from - 3_600_000 }), from + 31 * 60_000, hol);
  assert.equal(a.poop, POOP_MAX); assert.equal(a.poops.length, POOP_MAX);
  assert.equal(a.poops.filter(isMuaTs).length, drops.filter((d) => d.pet === 'p1').length);
});
test('không có hol.mua: như cũ', () => { assert.equal(advance(pet('p1'), from + 31 * 60_000, new Map()).poops.filter(isMuaTs).length, 0); });
