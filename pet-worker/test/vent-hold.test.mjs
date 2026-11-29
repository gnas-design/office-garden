// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Van xả 48 giờ không chạy khi pet đang có trận dọn chung (còn người góp trong 30 s) và 60 s sau khi trận kết thúc
// không bao giờ đặt lại phần đã góp; hết trận mới xả ở lần đọc kế.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayStart, vnDay } from '../src/time.js';
import { advance, ventHold, VENT_MS, VENT_HOLD_MS } from '../src/rules.js';

const HOUR = 3_600_000, now = dayStart('2026-11-04') + 10 * HOUR; // thứ Tư 10:00
const pet = (extra = {}) => ({ id: 'p1', species: 'cat', no: 100, sach: 100, vui: 100, than: 50, poop: 2, poop_acc: 0, poop_age: 1, upd_at: now, care_at: now, care_day: vnDay(now), status: 'ok',
  poops: [now - 49 * HOUR, now - 5 * HOUR], ...extra });

test('không có trận: cục 49 giờ tự tiêu, cục 5 giờ còn', () => {
  const p = advance(pet(), now + 1000);
  assert.equal(p.poop, 1);
  assert.ok(p.poops.every((t) => now - t <= VENT_MS));
});

test('trận dọn chung đang mở (người góp 10 s trước): cục 49 giờ vẫn còn', () => {
  const p = advance(pet({ daily: { piles: { g: { need: 3, pile: now - 49 * HOUR, who: { 'a@x.vn': { k: 4, at: now - 10_000 } } } } } }), now + 1000);
  assert.equal(p.poop, 2);
});

test('đám theo mức g3 đang mở (thiết kế 11c): cục 49 giờ vẫn còn', () => {
  const p = advance(pet({ daily: { piles: { g3: { need: 3, pile: now - 49 * HOUR, who: { 'a@x.vn': { k: 4, at: now - 10_000 } } } } } }), now + 1000);
  assert.equal(p.poop, 2);
});

test('trận vừa kết thúc: giữ 60 s, sau đó mới xả', () => {
  const daily = { piles: { endAt: now } };
  assert.equal(ventHold(pet({ daily })), now + VENT_HOLD_MS);
  assert.equal(advance(pet({ daily }), now + 30_000).poop, 2);
  assert.equal(advance(pet({ daily }), now + VENT_HOLD_MS + 1000).poop, 1);
});

test('trận bỏ dở (người góp cuối đã quá 30 s + 60 s): xả lại bình thường', () => {
  const p = advance(pet({ daily: { piles: { g: { need: 3, pile: now - 49 * HOUR, who: { 'a@x.vn': { k: 4, at: now - 100_000 } } } } } }), now + 1000);
  assert.equal(p.poop, 1);
});
