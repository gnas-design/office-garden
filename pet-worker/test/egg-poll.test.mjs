// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Nhịp đọc trứng do Worker quyết (1 s quanh lúc rơi, 20 s ngoài): eggPollMs + /garden không lộ giờ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appearAt, eggPollMs, EGG_POLL, viewEgg, eggAnnounce, EGG_ANNOUNCE, EGG_FLEX_MS, HATCH_MS } from '../src/egg.js';
import { dayStart, vnDay } from '../src/time.js';

const hol = new Map(), T = appearAt(hol);
test('20 s ngoài cửa sổ, 1 s từ T − (10..25 s) tới T + 10 s, ≤ 10 s từ 16:40', () => {
  assert.ok(T > 0);
  assert.equal(eggPollMs(T - 3_600_000, hol), EGG_POLL.slowMs);
  assert.equal(eggPollMs(T - 26_000, hol), EGG_POLL.annMs); // sau 16:40: ≤ 10 s (báo giờ), trước nhịp 1 s
  assert.equal(eggPollMs(T - 10_000, hol), EGG_POLL.fastMs);
  assert.equal(eggPollMs(T, hol), EGG_POLL.fastMs);
  assert.equal(eggPollMs(T + 10_000, hol), EGG_POLL.fastMs);
  assert.equal(eggPollMs(T + 11_000, hol), EGG_POLL.slowMs);
  let lead = 0; for (let s = 25; s >= 10; s--) if (eggPollMs(T - s * 1000, hol) === EGG_POLL.fastMs) { lead = s; break; }
  assert.ok(lead >= 10 && lead <= 25);
});
test('soon: có nextPollMs, vẫn không có appearAt / seed', () => {
  const v = viewEgg(null, { email: 'a@x.vn' }, T - 12_000, hol);
  if (v.state === 'soon') { assert.ok(v.nextPollMs === EGG_POLL.fastMs || v.nextPollMs === EGG_POLL.slowMs); assert.equal(v.appearAt, undefined); assert.equal(v.seed, undefined); }
});
test('announce "HH:MM" từ EGG_ANNOUNCE (18:12) tới lúc rơi, không có giây; trước mốc / sau khi rơi không trả', () => {
  const d0 = dayStart(vnDay(T)), [h, m] = EGG_ANNOUNCE.split(':').map(Number), from = d0 + (h * 60 + m) * 60_000;
  assert.equal(eggAnnounce(from - 1000, hol), null);
  const a = eggAnnounce(from, hol);
  assert.match(a, /^\d\d:\d\d$/);
  assert.equal(a, new Date(T + 7 * 3_600_000).toISOString().slice(11, 16));
  assert.equal(eggAnnounce(T, hol), null);
  const v = viewEgg(null, { email: 'a@x.vn' }, from + 5000, hol);
  if (v.state === 'soon') { assert.equal(v.announce, a); assert.equal(v.appearAt, undefined); assert.ok(!JSON.stringify(v).includes(new Date(T + 7 * 3_600_000).toISOString().slice(11, 19))); }
});
test('nhịp ≤ 10 s từ 30 s trước 16:40 tới khi vào nhịp 1 s', () => {
  const d0 = dayStart(vnDay(T)), [h, m] = EGG_ANNOUNCE.split(':').map(Number), from = d0 + (h * 60 + m) * 60_000;
  assert.equal(eggPollMs(from - 31_000, hol), EGG_POLL.slowMs);
  assert.equal(eggPollMs(from - 29_000, hol), EGG_POLL.annMs);
  assert.equal(eggPollMs(from + 60_000, hol), EGG_POLL.annMs);
});
test('claimedAt chỉ trong 3 phút đầu sau khi nhặt (dải khoe), có tên người nhặt', () => {
  const at = T + 60_000, raw = { n: 1, state: 'incubating', by: 'b@x.vn', byName: 'Lan', claimAt: at, hatchAt: at + HATCH_MS, warm: [], warmN: 0 };
  const v1 = viewEgg(raw, { email: 'a@x.vn' }, at + 30_000, hol);
  assert.equal(v1.state, 'incubating'); assert.equal(v1.holder, 'Lan'); assert.equal(v1.claimedAt, at);
  const v2 = viewEgg(raw, { email: 'a@x.vn' }, at + EGG_FLEX_MS + 1000, hol);
  assert.equal(v2.claimedAt, undefined);
});
