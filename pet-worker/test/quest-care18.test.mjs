// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📋 Nhiệm vụ hằng ngày #18 "Chăm pet hàng xóm" (hotfix CS-20261114-08): mọi lượt chăm HỢP LỆ với pet người khác (cho ăn, uống, dọn lẻ / chung, vuốt, chơi)
// đều tính; pet của mình / pet mình đã từ bỏ / lượt bị từ chối thì không. Hàm thuần applyActs + wFrom (cùng hàm cho GET /quest, claim và bản chụp cron qw:).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyActs } from '../src/act.js';
import { wFrom } from '../src/quest.js';

const DAY = '2026-11-18', NOW = Date.parse(`${DAY}T10:00:00+07:00`), H = 3_600_000;
const daily = () => ({ coin: 0, xpCare: 0, xpGame: 0, feedR: 0, cleanR: 0, strokeR: 0, g1: 0, g2: 0, gCoin: 0, gXp: 0, help: [], helpCoin: 0, strokeO: [], careO: [], cOwn: [0, 0], cHelp: [0, 0], rl: [0, 0], flushAt: 0, aids: [] });
const player = (email, petId) => ({ email, name: email.split('@')[0], pet_id: petId, balance: 0, help_week: {}, daily: daily() });
const pet = (id, owner, extra = {}) => ({ id, owner, species: 'cat', no: 40, vui: 40, sach: 40, than: 10, xp: 0, level: 1, poop: 2, poops: [NOW - 2 * H, NOW - H], poop_age: 0, upd_at: NOW - 3 * H, last_stroke: 0, sulk_until: 0, abandoned: 0, daily: { fed: 0, other: 0, vuiO: 0, helpedBy: [], helpers: [], tap: 0, snack: 0 }, ...extra });
const STROKE = { t: 'stroke', ms: 5000, hit: 12, miss: 2, dt: 0 };
// Một lượt act của `me` lên pet đích; trả { me, res }. owner = chủ pet đích.
function run(acts, { mine = false, targetExtra = {}, me = player('lan@x.vn', 'pet-lan') } = {}) {
  const owner = mine ? me : player('hung@x.vn', 'pet-hung');
  const target = mine ? pet('pet-lan', me.email, targetExtra) : pet('pet-hung', owner.email, targetExtra);
  const own = mine ? null : pet('pet-lan', me.email);
  const res = applyActs({ me, owner, target, own, acts, now: NOW, hol: new Set(), onBoard: false, canReclaim: false, poopToday: 0 });
  return { me, res };
}
const n18 = (me) => wFrom({ pl: { day: DAY, daily: JSON.stringify(me.daily), pet_id: me.pet_id } }, DAY).have[18];

test('#18: cho ăn giùm pet người khác = 1', () => {
  const { me, res } = run([{ t: 'feed', dt: 0 }]);
  assert.equal(res.results[0].ok, true);
  assert.equal(n18(me), 1);
});
test('#18: dọn giùm (dọn lẻ) pet người khác = 1', () => {
  const { me, res } = run([{ t: 'clean', n: 1, dt: 0 }]);
  assert.equal(res.results[0].ok, true);
  assert.deepEqual(me.daily.careO, ['pet-hung']);
  assert.equal(n18(me), 1);
});
test('#18: vuốt pet người khác = 1', () => {
  const { me, res } = run([STROKE]);
  assert.equal(res.results[0].ok, true, JSON.stringify(res.results));
  assert.equal(n18(me), 1);
});
test('#18: chơi tự do với pet người khác = 1', () => {
  const { me, res } = run([{ t: 'play', taps: 20, dt: 0 }]);
  assert.equal(res.results[0].ok, true, JSON.stringify(res.results));
  assert.equal(n18(me), 1);
});
test('#18: cho uống nước pet người khác = 1', () => {
  const { me, res } = run([{ t: 'drink', dt: 0 }]);
  assert.equal(res.results[0].ok, true, JSON.stringify(res.results));
  assert.equal(n18(me), 1);
});
test('#18: chăm pet của MÌNH (cho ăn, dọn, vuốt, chơi) = 0', () => {
  const { me, res } = run([{ t: 'feed', dt: 0 }, { t: 'clean', n: 1, dt: 0 }, { t: 'play', taps: 20, dt: 0 }], { mine: true });
  assert.ok(res.results.every((r) => r.ok), JSON.stringify(res.results));
  assert.equal(n18(me), 0);
});
test('#18: pet mình đã từ bỏ (owner vẫn là mình) không tính', () => {
  const me = player('lan@x.vn', null), owner = me, target = pet('pet-old', me.email, { abandoned: 1 });
  applyActs({ me, owner, target, own: null, acts: [{ t: 'clean', n: 1, dt: 0 }], now: NOW, hol: new Set(), onBoard: false, canReclaim: false, poopToday: 0 });
  assert.equal(n18(me), 0);
});
test('#18: lượt bị từ chối không tính (pet đã no 100 → cho ăn bị từ chối "full")', () => {
  const { me, res } = run([{ t: 'feed', dt: 0 }], { targetExtra: { no: 100 } });
  assert.equal(res.results[0].why, 'full');
  assert.equal(n18(me), 0);
});
test('#18: hai pet khác nhau = 2, cùng một pet vuốt + chơi + cho ăn không cộng hai lần', () => {
  const { me } = run([{ t: 'feed', dt: 0 }, { t: 'play', taps: 20, dt: 0 }, STROKE]);
  assert.equal(n18(me), 1);
  const me2 = me; me2.daily.rl = [0, 0];
  const owner = player('mai@x.vn', 'pet-mai'), target = pet('pet-mai', owner.email);
  applyActs({ me: me2, owner, target, own: null, acts: [{ t: 'clean', n: 1, dt: 0 }], now: NOW + 60_000, hol: new Set(), onBoard: false, canReclaim: false, poopToday: 0 });
  assert.equal(n18(me2), 2);
});
test('#18: dữ liệu làm TRƯỚC bản sửa (chưa có careO) vẫn tính bù: chỉ strokeO / chỉ help / chỉ cHelp', () => {
  const w = (d) => wFrom({ pl: { day: DAY, daily: JSON.stringify(d), pet_id: 'p' } }, DAY).have[18];
  assert.equal(w({ strokeO: ['pet-x'] }), 1);
  assert.equal(w({ help: ['b@x.vn'] }), 1);
  assert.equal(w({ cHelp: [1, 0] }), 1);
  assert.equal(w({ cHelp: [0, 2] }), 1);
  assert.equal(w({ strokeO: ['a'], careO: ['a', 'b'] }), 2);
  assert.equal(w({}), 0);
  assert.equal(wFrom({ pl: { day: '2026-11-17', daily: JSON.stringify({ strokeO: ['a'] }), pet_id: 'p' } }, DAY).have[18], 0, 'số của ngày khác không tính');
});
