// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🤖 Rô-bốt Win / Win: bỏ tự gieo; tự tưới khi khô, bón (3 phân, 'fert' trước) khi đủ phân, bón lót đất đã cày; thu như cũ.: bắt sâu / tưới chỉ sau 15 phút (F.BIN_AID_DELAY) kể từ sâu nở / đất khô; tưới / bón cùng luật người chơi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../src/farm/rules.js';
import { _test } from '../src/farm.js';
import { dayStart } from '../src/time.js';

const H = 3_600_000, R = F.R, t0 = dayStart('2026-11-11') + 9 * H; // mùa Đông
const owner = () => ({ email: 'an@x.vn', xp: 0, lv: 1, helps: { pts: 0 }, robot_from: t0, robot_until: t0 + 24 * H, robot_calc_at: t0 });
const plot = (...beds) => ({ beds: [...beds, ...Array.from({ length: R.cells - beds.length }, () => F.emptyBed(0))] });
const planted = (c, sd = 0) => F.plantBed({ ...F.emptyBed(1), sd }, c, t0);
const run = (P, inv, to, o = owner()) => { const T = _test.newTx(); const rep = _test.robotRun(T, P, o, new Map(Object.entries(inv)), to, null); return { T, rep, d: (k) => T.inv.get(o.email)?.get(k) || 0, o }; };

test('Win không gieo lại: thu xong luống trống, không trừ hạt', () => {
  const P = plot(planted('raumuong'));
  const { rep, d } = run(P, { 's:raumuong': 5 }, t0 + 5 * H);
  assert.equal(rep.harvest, 1); assert.equal(rep.replant, undefined);
  assert.equal(P.beds[0].c, null); assert.equal(d('s:raumuong'), 0); assert.ok(d('c:raumuong') >= 10);
});

test('Win tưới luống đang lớn khi đất khô: ẩm 18 giờ + −10 phút (cùng F.boostOf như người chơi)', () => {
  const P = plot(planted('caibap'));
  const { rep } = run(P, {}, t0 + 2 * H);
  assert.equal(rep.water, 1); // tưới lúc t0, còn ẩm thì không tưới lại
  assert.equal(P.beds[0].w, t0 + R.wetMs); assert.equal(P.beds[0].wa, t0); assert.equal(P.beds[0].bm, R.boostMin);
  const { rep: r2 } = run(P, {}, t0 + 30 * H, { ...owner(), robot_calc_at: t0 + 2 * H, robot_until: t0 + 40 * H });
  assert.ok(r2.water >= 1 || r2.harvest >= 1); // hết ẩm (sau 18 giờ) thì tưới lại nếu chưa chín
});

test('Win bón khi đủ phân: đúng 3 phân, lấy fert trước rồi poop; ★ có bón', () => {
  const P = plot(planted('caibap'));
  const { rep, d } = run(P, { fert: 2, poop: 5 }, t0 + H);
  assert.equal(rep.fert, 1); assert.equal(rep.poop, 3);
  assert.equal(d('fert'), -2); assert.equal(d('poop'), -1);
  assert.equal(P.beds[0].fed, 1); assert.equal(P.beds[0].f, t0 + R.fertMs); assert.equal(P.beds[0].fa, t0);
  const { rep: r2 } = run(P, { fert: 0, poop: 4 }, t0 + 3 * H, { ...owner(), robot_calc_at: t0 + H });
  assert.equal(r2.fert, 0); // vụ này đã bón: không bón lại
});

test('Win không bón khi thiếu phân, và không tiêu quá số phân có', () => {
  const P1 = plot(planted('caibap'));
  const a = run(P1, { fert: 1, poop: 1 }, t0 + H);
  assert.equal(a.rep.fert, 0); assert.equal(a.d('fert'), 0); assert.equal(a.d('poop'), 0); assert.equal(P1.beds[0].fed, 0);
  const P2 = plot(planted('caibap', 1), planted('suplo', 2), planted('suhao', 3));
  const b = run(P2, { fert: 1, poop: 4 }, t0 + H); // 5 phân: chỉ đủ 1 luống
  assert.equal(b.rep.fert, 1); assert.equal(b.d('fert') + b.d('poop'), -3);
  assert.equal(P2.beds.filter((x) => x.fed).length, 1);
});

test('Win bón lót đất đã cày khi hết giờ nghỉ (nếu đủ phân), không gieo', () => {
  const P = plot({ ...F.emptyBed(1), s: 3, ru: t0 + H / 2 });
  const { rep, d } = run(P, { poop: 3 }, t0 + 2 * H);
  assert.equal(rep.fert, 1); assert.equal(d('poop'), -3);
  assert.equal(P.beds[0].s, 0); assert.equal(P.beds[0].f, t0 + H / 2 + R.fertMs); assert.equal(P.beds[0].c, null);
  const P2 = plot({ ...F.emptyBed(1), s: 3, ru: t0 }, { ...F.emptyBed(1), s: 2 });
  const n = run(P2, { poop: 2 }, t0 + 2 * H);
  assert.equal(n.rep.fert, 0); assert.equal(P2.beds[0].s, 3); assert.equal(P2.beds[1].s, 2); // thiếu phân; đất chai không cày (tốn 🪷)
});

test('Win bắt sâu đúng mốc sâu nở + 15 phút, không bắt trước 15 phút', () => {
  let sd = 0, on = null; const D = F.dayStartVN(t0);
  for (; sd < 2000; sd++) { on = F.pestOnset({ sd, p: t0 }, D); if (on != null && on > t0 && on < D + 24 * H - 2 * H) break; }
  assert.ok(on);
  const P = plot(planted('dautay', sd)), o = { ...owner(), robot_until: t0 + 48 * H };
  const a = run(P, {}, on + 10 * 60_000, o);
  assert.equal(a.rep.bug, 0); assert.equal(F.settle(P.beds[0], on + 10 * 60_000).gb, on); // 10 phút: còn sâu cho bạn bè
  const b = run(P, {}, on + 2 * H, a.o);
  assert.equal(b.rep.bug, 1); assert.equal(P.beds[0].gb, 0); assert.equal(P.beds[0].gc, on + F.BIN_AID_DELAY);
});

test('Win tưới đúng mốc khô + 15 phút, không tưới trước; khô từ trước khi thuê thì tưới lúc bắt đầu', () => {
  const P = plot({ ...planted('caibap'), w: t0 + 3 * H + 7 * 60_000 });
  const a = run(P, {}, t0 + 3 * H + 20 * 60_000);
  assert.equal(a.rep.water, 0); // khô 13 phút: chưa tưới
  const b = run(P, {}, t0 + 5 * H, a.o);
  assert.equal(b.rep.water, 1); assert.equal(P.beds[0].wa, t0 + 3 * H + 22 * 60_000); assert.equal(P.beds[0].w, t0 + 3 * H + 22 * 60_000 + R.wetMs);
  const P2 = plot({ ...planted('caibap'), w: t0 - H });
  run(P2, {}, t0 + H); assert.equal(P2.beds[0].wa, t0);
});

test('Win tưới / bón y như người chơi: cùng giờ chờ wa / fa (đang chờ thì tưới chỉ giữ ẩm, bón không trừ phân)', () => {
  const b = F.boostOf(planted('caibap'), t0 + H / 2, 'fert').b; // chủ vừa bón tăng tốc lúc t0 + 30 phút (fa), chưa đánh dấu fed
  const P = plot({ ...b, w: 0, wa: t0 + H / 2 }); // chủ vừa tưới tăng tốc (wa) nhưng đất khô (giả lập)
  const { rep, d } = run(P, { poop: 3 }, t0 + H / 2 + 60_000, { ...owner(), robot_calc_at: t0 + H / 2 }); // Win đi tuần lúc t0 + 30 phút
  assert.equal(rep.water, 1); assert.equal(P.beds[0].bm, R.boostMin); // tưới khi đang chờ: chỉ giữ ẩm, không −10 phút lần nữa
  assert.equal(P.beds[0].w, t0 + H / 2 + R.wetMs);
  assert.equal(rep.fert, 0); assert.equal(d('poop'), 0); // bón đang chờ (fa + 1 giờ): không trừ phân, như /farm/act 'cho-bon'
});

test('robotDid: chỉ ghi khi Win làm việc', () => {
  assert.equal(_test.robotDid({ harvest: 0, water: 0, bug: 0, fert: 0 }), false);
  assert.equal(_test.robotDid({ harvest: 0, water: 0, bug: 1, fert: 0 }), true); // Win bắt sâu (sau 15 phút) cũng ghi
  assert.equal(_test.robotDid({ harvest: 0, water: 1, bug: 0, fert: 0 }), true);
});

test('Win chỉ thu sau 15 phút kể từ mốc chín: trước mốc không thu, sau mốc thu, luống trống', () => {
  const r = F.settle(F.plantBed({ ...F.emptyBed(1), w: t0 + 48 * H }, 'raumuong', t0), t0 + 40 * H).r;
  const mk = () => plot(F.plantBed({ ...F.emptyBed(1), w: t0 + 48 * H }, 'raumuong', t0));
  const P1 = mk(), a = run(P1, {}, r + F.BIN_HARVEST_DELAY - 60_000);
  assert.equal(a.rep?.harvest || 0, 0); assert.equal(P1.beds[0].c, 'raumuong'); assert.equal(a.o.robot_calc_at, r + F.BIN_HARVEST_DELAY - 60_000);
  const b = run(P1, {}, r + F.BIN_HARVEST_DELAY + 60_000, a.o); // lần tính sau (from = lần trước) vẫn thu đúng mốc chín + 15 phút
  assert.equal(b.rep.harvest, 1); assert.equal(P1.beds[0].c, null);
  const P2 = mk(), c = run(P2, {}, r + 2 * H); assert.equal(c.rep.harvest, 1); assert.equal(P2.beds[0].c, null);
});
