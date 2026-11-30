// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌾 Luật tất định Nông Trại (src/farm/rules.js): giá, lãi, hạn thu, ★, cấp, mùa / kỳ. Hàm thuần, không D1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../src/farm/rules.js';

const H = 3_600_000, t0 = Date.parse('2026-11-11T02:00:00Z'); // 09:00 VN thứ Tư, mùa Đông

test('bảng 5.1: điểm-lãi, lãi 🪷, hạt, bán, điểm gốc theo công thức', () => {
  const want = { 2: [8, 3, 1, 4], 3: [11, 4, 1, 5], 4: [14, 5, 1, 6], 6: [19, 7, 2, 9], 8: [23, 9, 2, 11], 10: [28, 11, 3, 14], 12: [32, 12, 3, 15], 14: [36, 14, 4, 18], 16: [40, 15, 4, 19] }; // lãi 🪷 ×3 (PROFIT_MULT)
  for (const [h, [pp, pl, sd, sl]] of Object.entries(want)) {
    assert.equal(F.profitPts(+h), pp, `điểm-lãi ${h}h`); assert.equal(F.profitLotus(+h), pl); assert.equal(F.seedLotus(+h), sd); assert.equal(F.seedLotus(+h) + F.profitLotus(+h), sl);
  }
  assert.equal(F.CROPS.raumuong.pts, 12); assert.equal(F.CROPS.dautay.pts, 60); // điểm gốc = 1,5 × điểm-lãi
  assert.ok(Object.values(F.CROPS).every((c) => c.h >= 2 && c.h <= 16)); // không cây nào quá 16 giờ
});

test('giá ô đất đúng công thức 100 × 1,8^(n − 7), env kẹp (bảo mật 9.5 số 2)', () => {
  assert.deepEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((n) => F.cellPrice(n)), [100, 180, 324, 583, 1050, 1890, 3401, 6122, 11020, 19836]);
  assert.deepEqual(F.cellCfg({ FARM_CELL_BASE: '5', FARM_CELL_MULT: '9' }), { base: 100, mult: 1.8 }); // ngoài khoảng ⇒ mặc định
  assert.deepEqual(F.cellCfg({ FARM_CELL_BASE: 'abc' }), { base: 100, mult: 1.8 });
  assert.deepEqual(F.cellCfg({ FARM_CELL_BASE: '200', FARM_CELL_MULT: '2' }), { base: 200, mult: 2 });
  assert.equal(F.cellPrice(8, { base: 100, mult: 1.8 }, 0.9), 90); // giảm giá event kẹp ≤ 50 %
  assert.equal(F.popcount(F.R.freeCells), 6);
});

test('cây chỉ lớn khi ẩm; hết ẩm thì đứng lại, không chết', () => {
  let b = F.plantBed(F.emptyBed(1), 'caibap', t0); // 8 giờ
  b = { ...b, w: t0 + 4 * H }; // ẩm 4 giờ
  const s = F.settle(b, t0 + 20 * H);
  assert.equal(s.r, null); assert.equal(Math.round(s.g), 4); assert.equal(s.d, 16 * H);
  assert.equal(F.stageOf(b, t0 + 20 * H).eta, null); // không tưới thêm thì không có giờ chín
  const s2 = F.settle({ ...s, w: t0 + 38 * H }, t0 + 30 * H); // tưới lại lúc 20h: chín sau thêm 4 giờ
  assert.equal(s2.r, t0 + 24 * H);
  // bón không còn ×1,25 (phân chỉ còn −10 phút mỗi lần, xem test tăng tốc)
  const f = F.settle({ ...F.plantBed(F.emptyBed(1), 'raumuong', t0), w: t0 + 18 * H, f: t0 + 24 * H }, t0 + 5 * H);
  assert.equal(f.r, t0 + 2 * H);
});

test('tưới / bón tăng tốc: −10 phút mỗi lần, mỗi việc 1 lần / giờ / luống, chỉ khi đang lớn, không âm', () => {
  const M = 60_000; let b = { ...F.plantBed(F.emptyBed(1), 'raumuong', t0), w: t0 + 18 * H }; // 2 giờ
  let r = F.boostOf(b, t0, 'water'); assert.equal(r.boosted, true); assert.equal(r.b.wa, t0); assert.equal(r.b.bm, 10);
  assert.equal(F.settle(r.b, t0 + 5 * H).r, t0 + 2 * H - 10 * M); // tưới lúc gieo: chín sớm 10 phút
  const w2 = F.boostOf(r.b, t0 + 30 * M, 'water'); assert.equal(w2.boosted, false); assert.equal(w2.wait, 30 * M); // chưa hết 1 giờ
  const f1 = F.boostOf(r.b, t0 + 30 * M, 'fert'); assert.equal(f1.boosted, true); // đồng hồ bón riêng với tưới
  assert.equal(F.settle(f1.b, t0 + 5 * H).r, t0 + 2 * H - 20 * M);
  const w3 = F.boostOf(f1.b, t0 + 61 * M, 'water'); assert.equal(w3.boosted, true); assert.equal(w3.b.bm, 30);
  assert.equal(F.settle(w3.b, t0 + 5 * H).r, t0 + 2 * H - 30 * M);
  // gần chín: tới mức chín thì chín ngay, không âm
  const near = F.settle({ ...b }, t0 + 115 * M); const nb = F.boostOf(near, t0 + 115 * M, 'water');
  assert.equal(nb.b.r, t0 + 115 * M); assert.equal(nb.b.g, F.needH(nb.b));
  // đã chín / chưa gieo: không tăng tốc
  assert.equal(F.boostOf(nb.b, t0 + 3 * H, 'fert').boosted, false); assert.equal(F.boostOf(F.emptyBed(1), t0, 'water').boosted, false);
  // cây mới (gieo lại) thì giờ chờ tính lại
  assert.equal(F.plantBed(w3.b, 'raumuong', t0 + 3 * H).wa, 0);
});

test('độ tươi sau chín: tươi 0–4 giờ 100 % · héo 4–8 giờ 50 % · dập 8–12 giờ 30 % · từ 12 giờ hư 0; bỏ sâu sau chín', () => {
  const b = F.settle({ ...F.plantBed(F.emptyBed(1), 'raumuong', t0), w: t0 + 18 * H }, t0 + 2 * H), r = b.r;
  assert.equal(r, t0 + 2 * H);
  const at = (h) => [F.stageOf(b, r + h * H).st, F.keepOf(F.ageOf(b, r + h * H))];
  assert.deepEqual(at(0), ['ripe', 1]); assert.deepEqual(at(4), ['ripe', 1]); assert.deepEqual(at(4.01), ['wilt', 0.5]);
  assert.deepEqual(at(8), ['wilt', 0.5]); assert.deepEqual(at(8.01), ['mush', 0.3]); assert.deepEqual(at(11.99), ['mush', 0.3]);
  assert.deepEqual(at(12), ['dead', 0]); assert.deepEqual(at(30), ['dead', 0]);
  assert.equal(F.isDead(F.settle(b, r + 12 * H), r + 12 * H), true); assert.equal(F.isDead(b, r + 11.9 * H), false);
  const caught = { ...b, b: r + 9 * H }; // dữ liệu cũ có mốc bắt sâu sau chín: không còn giữ bậc
  assert.equal(F.ageOf(caught, r + 10 * H), 10 * H); assert.equal(F.stageOf(caught, r + 12 * H).st, 'dead');
  assert.equal(F.harvestOf(b, r + 12 * H).q, 0); assert.equal(F.harvestOf(b, r + 9 * H).q, 3); assert.equal(F.harvestOf(b, r + 5 * H).q, 5);
  assert.equal(F.R.restDeadMs, 2 * H); assert.equal(F.R.restMs, H);
});

test('★ và điểm lúc thu; rô-bốt 100 %, không ★ đúng lúc; dâu tây 3 lứa', () => {
  let b = F.settle({ ...F.plantBed(F.emptyBed(1), 'dautay', t0), w: t0 + 18 * H, fed: 1 }, t0 + 16 * H);
  let hv = F.harvestOf(b, b.r + H);
  assert.equal(hv.stars.n, 3); assert.equal(hv.pts, 90); assert.equal(hv.q, 10); // 60 × 1,5
  assert.equal(F.harvestOf(b, b.r + 4 * H).stars.n, 3); // ★ đúng lúc = trong 4 giờ tươi (mặc định)
  assert.equal(F.harvestOf(b, b.r + 5 * H).stars.n, 2); // trễ: mất ★ đúng lúc ⇒ × 1,2 = 72, héo còn 50 % ⇒ 36
  assert.equal(F.harvestOf(b, b.r + 5 * H).pts, 36);
  assert.equal(F.harvestOf(b, b.r, true).pts, Math.round(60 * 1.2)); // rô-bốt 100 % điểm
  const b2 = F.afterHarvest(b, b.r + H);
  assert.equal(b2.c, 'dautay'); assert.equal(b2.k, 1); assert.equal(F.needH(b2), 8);
  const b3 = F.settle({ ...b2, w: b2.p + 18 * H }, b2.p + 8 * H);
  assert.equal(F.harvestOf(b3, b3.r).q, 5); // lứa sau 50 % sản lượng
  assert.equal(F.afterHarvest({ ...b3, k: 2 }, b3.r).c, null); // hết 3 lứa
});

test('cấp theo bảng 7d; mùa VN; kỳ tuần chốt thứ Năm 21:00', () => {
  assert.equal(F.levelOf(2399).lv, 4); assert.equal(F.levelOf(2400).lv, 5); assert.equal(F.levelOf(8400).lv, 10); assert.equal(F.levelOf(21_399).lv, 19); assert.equal(F.levelOf(21_400).lv, 20); assert.equal(F.levelOf(37_400).lv, 30); assert.equal(F.levelOf(80_400).lv, 50);
  assert.equal(F.seasonOf(t0), 'dong'); assert.equal(F.seasonKey(Date.parse('2027-01-10T00:00:00Z')), 's2026-dong');
  assert.equal(F.seasonOf(Date.parse('2027-02-01T00:00:00Z')), 'xuan');
  assert.equal(F.weekKey(t0), 'w2026-11-12');
  assert.equal(F.weekKey(Date.parse('2026-11-12T13:59:00Z')), 'w2026-11-12'); assert.equal(F.weekKey(Date.parse('2026-11-12T14:01:00Z')), 'w2026-11-19');
  assert.ok(F.cropInSeason('carot', t0) && !F.cropInSeason('dauhalan', t0) && F.cropInSeason('raumuong', t0));
});

test('đường cấp 14/11: mốc 9→10, 19→20, 49→50, tổng cấp 10→50 = 72.000, không tụt cấp so với bậc cũ; trần điểm ngày 1.500', () => {
  assert.equal(F.R.dayCap, 1500);
  assert.deepEqual([1, 2, 4, 5, 9, 10, 19, 20, 29, 30, 39, 40, 49, 50, 80].map(F.xpStep), [300, 700, 700, 1200, 1200, 1300, 1300, 1600, 1600, 1900, 1900, 2400, 2400, 2400, 2400]);
  assert.equal(F.levelOf(0).lv, 1); assert.equal(F.levelOf(299).lv, 1); assert.equal(F.levelOf(300).lv, 2);
  assert.equal(F.levelOf(8399).lv, 9); assert.equal(F.levelOf(8400).lv, 10); // 9 → 10
  assert.equal(F.levelOf(21_399).lv, 19); assert.equal(F.levelOf(21_400).lv, 20); // 19 → 20
  assert.equal(F.levelOf(37_399).lv, 29); assert.equal(F.levelOf(37_400).lv, 30);
  assert.equal(F.levelOf(56_399).lv, 39); assert.equal(F.levelOf(56_400).lv, 40);
  assert.equal(F.levelOf(80_399).lv, 49); assert.equal(F.levelOf(80_400).lv, 50); // 49 → 50
  assert.equal(F.levelOf(80_400).max, true); assert.equal(F.levelOf(80_400).need, 2400); assert.equal(F.levelOf(82_799).lv, 50); assert.equal(F.levelOf(1e7).lv, 50); // qua-len-cap 2.1 + bảo mật (d): kẹp Cấp 50 · tối đa (thanh đầy)
  let sum = 0; for (let L = 10; L < 50; L++) sum += F.xpStep(L); assert.equal(sum, 72_000);
  assert.equal(F.levelOf(8400 + 72_000).lv, 50);
  const oldStep = (L) => (L <= 1 ? 300 : L < 5 ? 700 : L < 10 ? 1200 : L < 20 ? 2760 : L < 30 ? 7200 : 8400);
  const oldLv = (xp) => { let L = 1, need = 0; for (; L < 999; L++) { const s = oldStep(L); if (xp < need + s) break; need += s; } return L; };
  for (let L = 1; L < 80; L++) assert.ok(F.xpStep(L) <= oldStep(L), `bậc ${L} không lớn hơn cũ`);
  for (let xp = 0; xp <= 400_000; xp += 37) assert.ok(F.levelOf(xp).lv >= Math.min(50, oldLv(xp)), `không tụt cấp ở ${xp} XP`); // trên 50 kẹp 50
});

test('trái mùa: công tắc R.seasonOn (tắt): tắt = lớn đủ tốc, không héo; bật = ×0,5 và héo quá 7 ngày', () => {
  const p = Date.parse('2027-01-31T10:00:00Z'); // 17:00 VN 31/01: còn 7 giờ là sang Xuân
  const b = { ...F.plantBed(F.emptyBed(1), 'dautay', p), w: p + 10 * H };
  assert.equal(F.R.seasonOn, false);
  const off = F.settle(b, p + 10 * H); assert.equal(Math.round(off.g * 10) / 10, 10); // tắt: 10 giờ đủ tốc
  assert.ok(!F.settle(b, p + 9 * 24 * H).x); assert.notEqual(F.stageOf(b, p + 9 * 24 * H).st, 'dead'); // tắt: không héo trái mùa
  F.R.seasonOn = true;
  try {
    const s = F.settle(b, p + 10 * H);
    assert.equal(Math.round(s.g * 10) / 10, 7 + 1.5); // bật: 7 giờ đúng mùa + 3 giờ × 0,5
    assert.ok(F.settle(b, p + 9 * 24 * H).x); // bật: không tưới tiếp, quá 7 ngày sau đổi mùa: héo
  } finally { F.R.seasonOn = false; }
});

test('luống trống còn ẩm (sau khi thu / ô mới tưới): stageOf trả kèm b để đọc mốc ẩm', () => {
  const t = 1_800_000_000_000, b = { ...F.emptyBed(1), w: t + 5 * F.HOUR };
  const s = F.stageOf(b, t);
  assert.equal(s.st, 'empty'); assert.equal(s.wet, true); assert.equal(s.b.w - t, 5 * F.HOUR);
  const d = F.stageOf({ ...F.emptyBed(1), w: t - 1 }, t); assert.equal(d.wet, false); assert.ok(d.b);
});

test('sâu khi cây đang lớn: ví dụ 02:00 → 03:00 → bắt về 02:00; để 1 giờ: 02:00 → bắt về 01:20', () => {
  const M = 60_000, T = F.dayStartVN(t0) + 2 * H;
  const base = { ...F.plantBed(F.emptyBed(1), 'caibap', T - 6 * H), g: 6, t: T, w: T + 18 * H }; // cải bắp 8 giờ, đã lớn 6 giờ: còn 02:00
  const eta = (b, t) => F.stageOf(b, t).eta - t;
  assert.equal(eta(base, T), 2 * H);
  const pest = { ...base, gb: T }; // vừa bị sâu
  assert.equal(F.stageOf(pest, T).pest, true); assert.equal(eta(pest, T), 3 * H); // × 1,5
  const c0 = F.catchPest(pest, T); assert.equal(c0.gb, 0); assert.equal(eta(c0, T), 2 * H); // bắt ngay: về 02:00
  assert.equal(eta(pest, T + H), 2 * H); // để sâu 1 giờ: lớn 40 phút, còn 01:20 × 1,5 = 02:00
  const c1 = F.catchPest(pest, T + H); assert.equal(eta(c1, T + H), 80 * M); // bắt xong: 01:20
  assert.equal(F.catchPest(base, T), null); // không sâu: không bắt
});

test('sâu khi lớn: 15 % luống / ngày (hash tất định), mốc trong ngày; bỏ pet tự bắt: cờ pc cũ không còn tác dụng; chín rồi thì hết', () => {
  const D = F.dayStartVN(t0); let n = 0; const N = 4000;
  for (let i = 0; i < N; i++) { const on = F.pestOnset({ sd: i, p: t0 }, D); if (on != null) { n++; assert.ok(on >= D && on < D + 24 * H); } }
  assert.ok(n / N > 0.13 && n / N < 0.17, `tỉ lệ ${n / N}`);
  assert.equal(F.pestOnset({ sd: 7, p: t0 }, D), F.pestOnset({ sd: 7, p: t0 }, D)); // tất định
  let sd = 0, on = null; for (; sd < 5000; sd++) { on = F.pestOnset({ sd, p: D }, D); if (on != null && on < D + 11 * H) break; }
  const b = { ...F.plantBed(F.emptyBed(1), 'quyt', D, sd), w: D + 40 * H }; // quýt 14 giờ, gieo 00:00
  const s1 = F.settle(b, D + 11.5 * H); assert.equal(s1.gb, on); // sâu xuất hiện đúng mốc
  const sPet = F.settle({ ...b, pc: 1 }, D + 13 * H); assert.equal(sPet.gb, on); assert.ok(!sPet.gc); // pc = 1 (dữ liệu cũ): 12:00 không ai bắt, vẫn còn sâu
  const sNo = F.settle(b, D + 13 * H); assert.equal(sNo.gb, on);
  assert.equal(F.settle(sNo, D + 30 * H).r, F.settle(sPet, D + 30 * H).r); // pc không đổi kết quả
  const caught = F.catchPest(sNo, D + 13 * H); assert.ok(F.settle(sNo, D + 30 * H).r > F.settle(caught, D + 30 * H).r); // chủ / bạn bè bắt thì chín sớm hơn
  assert.equal(F.compactBed({ ...b, pc: 1 })[16], 0); assert.ok(!('pc' in F.expandBed(F.compactBed(b)))); // ô 16 giữ chỗ, luôn 0
});

test('mới gieo trên đất còn ẩm: lần tưới đầu sau gieo vẫn −10 phút; tưới lần hai trong 1 giờ thì không', () => {
  const M = 60_000, wet = { ...F.emptyBed(1), w: t0 + 10 * H, wa: t0 - 10 * M }; // đất còn ẩm, vừa tưới trước khi gieo
  const b = F.plantBed(wet, 'raumuong', t0); assert.equal(b.wa, 0); // gieo mới: chưa tưới lần nào
  assert.equal(F.stageOf(b, t0).wet, true);
  const w1 = F.boostOf(b, t0 + M, 'water'); assert.equal(w1.boosted, true); assert.equal(w1.b.bm, 10);
  assert.equal(F.settle(w1.b, t0 + 5 * H).r, t0 + 2 * H - 10 * M);
  assert.equal(F.boostOf(w1.b, t0 + 2 * M, 'water').boosted, false); // sau lần tưới đầu: về quy tắc cũ
});

test('bảng luống: cây đang lớn mà đất khô ⇒ luôn có nút Tưới; đất ẩm đã tưới ⇒ không; vừa gieo chưa tưới ⇒ có; cây chết / trống ⇒ không', () => {
  const dry = { ...F.plantBed(F.emptyBed(1), 'hanhla', t0 - 3 * H), g: 1, t: t0 - 2 * H, w: t0 - H, wa: t0 - 5 * H }; // hành lá đang lớn, đã tưới trước đó, giờ khô
  const s = F.stageOf(dry, t0); assert.ok(['seed', 'sprout', 'grow'].includes(s.st), s.st); assert.equal(s.wet, false);
  assert.equal(F.waterShown(dry, s), true);
  const wet = { ...dry, w: t0 + 10 * H }; assert.equal(F.waterShown(wet, F.stageOf(wet, t0)), false);
  const fresh = { ...F.plantBed(F.emptyBed(1), 'hanhla', t0), w: t0 + 10 * H }; assert.equal(F.waterShown(fresh, F.stageOf(fresh, t0)), true);
  const empty = F.emptyBed(1); assert.equal(F.waterShown(empty, F.stageOf(empty, t0)), false);
  const dead = { ...dry, x: 1 }; assert.equal(F.waterShown(dead, F.stageOf(dead, t0)), false);
});

test('bong bóng luống theo giai đoạn: đang lớn rút gọn; tươi đếm về héo; héo đếm về dập; dập đếm về hư; không bao giờ "Chưa chín"', () => {
  const grow = { ...F.plantBed(F.emptyBed(1), 'caibap', t0 - 2 * H), w: t0 + 10 * H };
  const g = F.bedTip(F.stageOf(grow, t0), t0);
  assert.match(g, /^chín sau \d\d:\d\d$/); assert.ok(!/ẩm còn|hôm nay|mai|sâu từ/.test(g)); // không "ẩm còn", không giờ tuyệt đối
  const dry = { ...grow, w: t0 - 1 }; assert.match(F.bedTip(F.stageOf(dry, t0), t0), /🌵 khô/);
  const rip = (age) => { const r = t0 - age; return { ...F.plantBed(F.emptyBed(1), 'caibap', r - 8 * H), g: 8, t: r, r, w: t0 + 5 * H }; };
  const tip = (age, mine = false) => F.bedTip(F.stageOf(rip(age), t0), t0, mine);
  assert.equal(tip(2 * H, true), 'chín · héo trong 02:00'); // tươi 4 giờ
  assert.equal(tip(2 * H), 'chín · héo trong 02:00 · 🧺 Hái giùm · lấy 20% (2 trái)'); // thu hộ được ngay
  assert.equal(tip(4 * H + 60_000), '🍂 héo · còn 50% · dập trong 03:59 · 🧺 Hái giùm · lấy 10% (1 trái)'); // vừa quá 4 giờ
  assert.equal(tip(8 * H + 60_000), '🥴 dập · còn 30% · hư trong 03:59 · 🧺 Hái giùm · lấy 10%'); // vừa quá 8 giờ: dập
  assert.equal(tip(12 * H), 'đã hư 🥀 · dọn giùm +1 🪷'); // từ 12 giờ: thối = hư
  assert.equal(tip(12 * H, true), 'đã hư 🥀 · dọn đi');
  for (const a of [0, 3, 4.1, 8.1, 11.9]) assert.ok(!/[Cc]hưa chín/.test(tip(a * H)), `tuổi ${a} giờ`);
  assert.equal(F.pickShareOf(4 * H), 0.2); assert.equal(F.pickShareOf(4 * H + 1), 0.1); assert.equal(F.pickShareOf(10 * H), 0.1);
});

test('hộp tin hái giùm: dòng mới q != null in "hái trộm … bạn còn …"; dòng cũ q null in kiểu cũ', () => {
  const one = F.pickAdd(F.pickEvent(), { kind: 'pick', crop: 'raumuong', n: 2, q: 10, beds: 1, pts: 3 });
  assert.equal(F.stealText(one), `hái trộm 2 trái ${F.CROPS.raumuong.emoji} ${F.CROPS.raumuong.name} của bạn · bạn còn 8 trái`);
  const three = F.pickAdd(F.pickEvent(), { crop: 'raumuong', n: 6, q: 30, beds: 3, pts: 9 });
  assert.equal(F.stealText(three), `hái trộm 3 luống ${F.CROPS.raumuong.emoji} ${F.CROPS.raumuong.name}: 6 trái · bạn còn 24 trái`);
  const old = F.pickAdd(F.pickAdd(F.pickEvent(), { crop: 'caibap', n: 10, q: null, pts: 5 }), { crop: 'caibap', n: 5, pts: 2 });
  assert.deepEqual([old.steal, old.beds, old.kg, old.pts], [0, 2, 15, 7]);
});

