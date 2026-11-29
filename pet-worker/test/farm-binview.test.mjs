// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🤖 Win đã thu (chỉ phía máy người xem): ruộng người khác có Win thuê, luống chín đủ F.BIN_HARVEST_DELAY (15 phút) trong khoảng thuê hiện như đã thu; 15 phút đầu vẫn chín, thu hộ được.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../src/farm/rules.js';
import { winSeen, winWaterAt } from '../../src/farm/binview.js';
import { dayStart } from '../src/time.js';
import { _test } from '../src/farm.js';

const H = 3_600_000, t0 = dayStart('2026-11-11') + 9 * H; // mùa Đông
const planted = (c) => F.plantBed({ ...F.emptyBed(1), w: t0 + 48 * H }, c, t0); // đất ẩm đủ lâu: chín đúng giờ
const ripeAt = (b) => F.settle(b, t0 + 40 * H).r;

test('không Win: giữ nguyên, vẫn chín', () => {
  const b = planted('raumuong'), r = ripeAt(b);
  assert.equal(winSeen(b, r + 3 * H, null), b);
  assert.equal(F.stageOf(winSeen(b, r + 3 * H, null), r + 3 * H).st, 'ripe');
});

test('Win thuê, chín 16 phút: hiện luống trống, không còn chín', () => {
  const b = planted('raumuong'), r = ripeAt(b), rob = [t0, t0 + 12 * H], t = r + F.BIN_HARVEST_DELAY + 60_000;
  const v = winSeen(b, t, rob);
  assert.equal(v.c, null); assert.equal(v.o, 1);
  assert.equal(F.stageOf(v, t, rob).st, 'empty');
});

test('Win thuê, chín 14 phút: vẫn hiện chín (thu hộ được); đúng 15 phút: đã thu', () => {
  const b = planted('raumuong'), r = ripeAt(b), rob = [t0, t0 + 12 * H], t = r + F.BIN_HARVEST_DELAY - 60_000;
  assert.equal(F.BIN_HARVEST_DELAY, 15 * 60_000);
  assert.equal(F.stageOf(winSeen(b, t, rob), t, rob).st, 'ripe');
  assert.equal(winSeen(b, r + F.BIN_HARVEST_DELAY, rob).c, null);
});

test('chín sau khi hết giờ thuê: Win không thu, vẫn chín', () => {
  const b = planted('raumuong'), r = ripeAt(b), rob = [t0, r - H], t = r + 3 * H;
  assert.equal(F.stageOf(winSeen(b, t, rob), t, rob).st, 'ripe');
});

test('chín trước khi thuê (quá 15 phút): còn chín tới lúc bắt đầu thuê, từ đó hiện đã thu', () => {
  const b = planted('raumuong'), r = ripeAt(b), rob = [r + 2 * H, r + 14 * H];
  assert.equal(F.stageOf(winSeen(b, r + H, rob), r + H, rob).st, 'ripe');
  assert.equal(winSeen(b, r + 2 * H, rob).c, null);
});

test('luống đang lớn / trống: không đổi', () => {
  const b = planted('raumuong'), rob = [t0, t0 + 12 * H];
  assert.equal(winSeen(b, t0 + H, rob), b);
  const e = F.emptyBed(1); assert.equal(winSeen(e, t0 + H, rob), e);
});

test('Win tưới (hiển thị): đất ẩm không tưới; khô thì mốc tưới = max(w + 15 phút, bắt đầu thuê), 18 giờ + 15 phút sau mới tưới lại; thiếu w không tưới', () => {
  const b = F.plantBed({ ...F.emptyBed(1), w: t0 + 5 * H }, 'raumuong', t0), rob = [t0, t0 + 12 * H];
  assert.equal(winWaterAt(b, t0 + 4 * H, rob), null); // chủ vừa tưới: còn ẩm
  assert.equal(winWaterAt(b, t0 + 5 * H + 10 * 60_000, rob), null); // khô chưa đủ 15 phút
  assert.equal(winWaterAt(b, t0 + 6 * H, rob), t0 + 5 * H + F.BIN_AID_DELAY);
  assert.equal(winWaterAt({ ...b, w: t0 - 2 * H }, t0 + H, rob), t0); // khô từ trước khi thuê: tưới lúc bắt đầu thuê
  const long = [t0, t0 + 3 * 24 * H];
  assert.equal(winWaterAt(b, t0 + 25 * H, long), t0 + 5 * H + F.BIN_AID_DELAY + F.R.wetMs + F.BIN_AID_DELAY);
  assert.equal(winWaterAt({ ...b, w: undefined }, t0 + 6 * H, rob), null);
  assert.equal(winWaterAt(b, t0 + 6 * H, null), null);
});

test('Win bắt sâu (hiển thị): 15 phút đầu sau sâu nở vẫn thấy sâu (bạn bè bắt giùm được), qua 15 phút thì hết sâu', () => {
  const D = F.dayStartVN(t0); let sd = 0, on = null;
  for (; sd < 2000; sd++) { on = F.pestOnset({ sd, p: t0 }, D); if (on != null && on > t0 + H && on < D + 20 * H) break; }
  const b = F.plantBed({ ...F.emptyBed(1), w: t0 + 48 * H, sd }, 'dautay', t0), rob = [t0, t0 + 48 * H];
  const t1 = on + 10 * 60_000, t2 = on + F.BIN_AID_DELAY + 60_000;
  assert.ok(F.stageOf(winSeen(b, t1, rob), t1, rob).pest); // 10 phút: còn sâu
  assert.ok(!F.stageOf(winSeen(b, t2, rob), t2, rob).pest); // 16 phút: Win đã bắt
  assert.ok(F.stageOf(winSeen(b, t2, null), t2, null).pest); // không thuê Win: sâu còn
});

test('Win giữ ẩm: 15 phút đầu sau khô vẫn hiện KHÔ trong giờ thuê, qua 15 phút thì ẩm', () => {
  const b = F.plantBed({ ...F.emptyBed(1), w: t0 + 5 * H }, 'caibap', t0), rob = [t0, t0 + 48 * H];
  assert.equal(F.stageOf(b, t0 + 5 * H + 10 * 60_000, rob).wet, false);
  assert.equal(F.stageOf(b, t0 + 5 * H + 20 * 60_000, rob).wet, true);
  assert.equal(F.winWet(b, t0 + 5 * H + F.BIN_AID_DELAY + F.R.wetMs + 60_000, rob).wet, false); // hết ẩm lần Win tưới: lại 15 phút khô
  assert.equal(F.winWet(b, t0 + 5 * H + 2 * F.BIN_AID_DELAY + F.R.wetMs + 60_000, rob).wet, true);
});

const diffWinSeen = (t0, crops, pcRand) => {
  let seed = 12345; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const M = 60_000, FAR = t0 + 9999 * H; let n = 0, bad = [];
  for (let it = 0; it < 1500; it++) {
    const crop = crops[Math.floor(rnd() * crops.length)], p = t0 + Math.floor(rnd() * 10 * H), sd = Math.floor(rnd() * 1000), wOff = Math.floor(rnd() * 30 * H) - 5 * H;
    const bed0 = { ...F.plantBed({ ...F.emptyBed(1), sd }, crop, p), w: p + wOff, wa: FAR, fa: FAR, fed: 1, ...(pcRand && rnd() < 0.5 ? { pc: 1 } : {}) }; // wa / fa xa: tắt −10 phút (máy xem không mô phỏng)
    const from = p + Math.floor((rnd() * 20 - 5) * H), until = from + Math.floor((1 + rnd() * 70) * H), rob = [from, until];
    const T = Math.floor(from + rnd() * (until - from + 24 * H)); if (T < p) continue;
    const cuts = [...Array(Math.floor(rnd() * 4))].map(() => from + Math.floor(rnd() * (T - from))).sort((a, b) => a - b).concat([T]);
    const P = { beds: [structuredClone(bed0)] }, o = { email: 'an@x.vn', xp: 0, lv: 1, helps: { pts: 0 }, robot_from: from, robot_until: until, robot_calc_at: from };
    for (const c of cuts) if (c >= p) _test.robotRun(_test.newTx(), P, o, new Map(), c, null);
    const ws = F.settle(P.beds[0], T, rob), cv = winSeen(bed0, T, rob), cs = F.settle(cv, T, rob); n++;
    if (!!P.beds[0].c !== !!cv.c) { bad.push(['c', it]); continue; }
    if (!cv.c) continue;
    if (!!ws.gb !== !!cs.gb || (ws.r == null) !== (cs.r == null) || (ws.r != null && Math.abs(ws.r - cs.r) > 2 * M)) bad.push(['r/gb', it]);
    else if (F.stageOf(ws, T, rob).wet !== F.stageOf(cs, T, rob).wet) bad.push(['wet', it]);
  }
  assert.ok(n > 1000); assert.deepEqual(bad, []);
};
test('Worker robotRun và máy xem winSeen khớp nhau (ngẫu nhiên 1.500 ca, có sâu rồi chín trong giờ thuê)', () => diffWinSeen(t0, ['caibap', 'raumuong', 'suplo', 'suhao'], false));
test('15/11 bỏ pet bắt sâu + tắt trái mùa: Worker ↔ winSeen vẫn khớp (1.500 ca qua mốc đổi mùa 01/02, cờ pc cũ ngẫu nhiên)', () => diffWinSeen(Date.parse('2027-01-31T02:00:00Z'), ['carot', 'quyt', 'suplo', 'caibap'], true));
