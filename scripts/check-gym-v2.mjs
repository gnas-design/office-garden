// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm gym v2 (thiết kế gym) bằng bot mô phỏng bước 1/60 s, không DOM: node scripts/check-gym-v2.mjs
// Boxing 6 dạng (cụm combo, lên / xuống cấp, Finisher nốt đỏ ngược, boss có máu, choáng), tạ 5 dạng (rep cuối gồng 10 lần / 3 s), chân (Squat nhảy),
// chạy theo nhạc, xe đạp đua đồi, chèo thuyền rồng lướt. Bot "giỏi" phải Đạt, bot "lười" phải Fail; thời lượng trong khoảng thiết kế.
import { make as box, OPP } from '../src/gym/engines/box.js';
import { make as rep } from '../src/gym/engines/rep.js';
import { make as runE } from '../src/gym/engines/run.js';
import { make as rowE } from '../src/gym/engines/row.js';
import { make as bikeE } from '../src/gym/engines/bike.js';
import { QUESTS, questOf } from '../src/gym/quests.js';
import { make as flapE, makePipe, STAGE, GROUND, HIT_X, HIT_Y, BR, BX } from '../src/gym/engines/flap.js';
import { make as kickE, buildCans, TOWERS, BALL, KINDS, zoneOf, barPeriod, launch, PERF, OKZ, ANG } from '../src/gym/engines/kick.js';
import { sideAnchor } from '../src/gym/rhythmHud.js';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('✗', msg); } };
const DT = 1 / 60;
const log = (...a) => { if (process.argv.includes('-v')) console.log(...a); };

// ---- Boxing ----
// skill: xác suất bấm đúng mỗi nốt; err: lệch giờ (s); fx: ghi sự kiện.
function playBox(q, { skill = 1, err = 0.03, seed = 1, ghost = null, reverseRed = true, maxT = 200 } = {}) {
  const fx = {}, inc = (k) => { fx[k] = (fx[k] || 0) + 1; }, o = { hard: 1, seed, ghost, fx: (k, v) => { inc(k); if (k === 'move') { inc(`m:${v.k}`); if (v.variant) inc(`v:${v.variant}`); } }, sfx: () => {}, say: () => {}, warn: () => {}, ev: () => {} };
  const e = box(q, o); let r = 7 + seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  fx.cueOk = 0; fx.cueAll = 0;
  const plan = new Map(), maxLv = { v: 1 };
  while (!e.res && e.t < maxT) {
    e.step(DT); maxLv.v = Math.max(maxLv.v, e.level);
    const cu = e.drive.cue; if (cu && cu.id !== fx.lastCue) { fx.lastCue = cu.id; fx.cueAll++; const lead = cu.hitAt - e.t; if (lead <= cu.windup + 0.02 + DT && lead >= cu.windup - 0.03) fx.cueOk++; } // lấy đà bắt đầu đúng lúc
    for (const n of e.notes) {
      if (n.s) continue;
      if (!plan.has(n)) plan.set(n, { hit: rnd() < skill, at: n.t + (rnd() * 2 - 1) * err, done: false, up: false });
      const p = plan.get(n);
      if (!p.hit || p.done || e.t < p.at) continue;
      p.done = true;
      if (n.need === 'space') { e.down('space'); if (!n.block) e.up('space'); else p.hold = true; continue; }
      e.down(n.red && !reverseRed ? n.lane : n.need);
    }
    for (const [n, p] of plan) if (p.hold && !p.up && n.block && e.t >= n.t + n.len) { p.up = true; e.up('space'); }
  }
  return { e, fx, maxLv: maxLv.v };
}
const B = QUESTS.box;
ok(B.length === 6, 'Boxing 6 dạng');
for (let d = 20000; d < 20014; d++) { const q = questOf({ type: 'box', variant: 0 }, { dayNo: d }); ok(q.v === d % 6, `boxing ngày ${d}: dạng ${d % 6} (xoay mod 6 cả thứ Sáu; Boss riêng thứ Sáu đã thay bằng Boss chung mục 28)`); }
for (const [i, q] of B.entries()) {
  const g = playBox(q, { skill: 1, ghost: q.mode === 'ghost' ? { score: 5000, dur: 50 } : null });
  log(q.name, g.e.res, 't', g.e.t.toFixed(1), 'lv', g.maxLv, g.e.stats(), g.fx);
  ok(g.e.res?.ok, `boxing ${q.name}: bot giỏi Đạt (${g.e.res?.why})`);
  ok(g.e.t >= 40 && g.e.t <= 92, `boxing ${q.name}: dài 45–90 s (được ${g.e.t.toFixed(1)} s)`);
  ok(g.fx.combo >= 4, `boxing ${q.name}: có cụm combo trọn`);
  ok(g.fx.ko === 1, `boxing ${q.name}: Finisher K.O.`);
  if (q.mode !== 'boss') ok(g.maxLv >= Math.min(5, (q.level || 1) + 2), `boxing ${q.name}: lên cấp (tới ${g.maxLv})`);
  const lazy = playBox(q, { skill: 0.25, seed: 3 });
  ok(lazy.e.res && !lazy.e.res.ok, `boxing ${q.name}: bot lười Fail (${lazy.e.res?.why})`);
  // Finisher: bấm theo hình nốt đỏ (không ngược) thì không K.O.
  const noRev = playBox(q, { skill: 1, reverseRed: false, ghost: q.mode === 'ghost' ? { score: 5000, dur: 50 } : null, maxT: 95 });
  ok(!noRev.fx.ko, `boxing ${q.name}: nốt đỏ phải bấm NGƯỢC`);
  if (i === 0) {
    const fin = g.e.clusters.find((c) => c.fin);
    ok(fin && fin.notes.length === 6 && fin.notes.filter((n) => n.red).length === 1 && fin.notes.every((n) => !n.red || n.lane === OPP[n.need]), 'Finisher 6 đòn, đúng 1 nốt đỏ hiện ngược chiều');
    ok(g.e.clusters.every((c) => c.fin || /^[123↑](-[123↑])+$/.test(c.name)), 'cụm có tên dạng 1-2-3');
    ok(g.e.clusters.filter((c) => !c.fin).every((c) => c.notes.every((n) => n.need === 'left' || n.need === 'up')), 'dạng Cơ bản chỉ jab / cross');
  }
}
// Hoạt ảnh v3: lấy đà khớp nốt, biến thể A / B / C, đòn mạnh, hụt có sự kiện.
{
  const g = playBox(B[1], { skill: 1, err: 0.02 });
  ok(g.fx.cueAll > 50 && g.fx.cueOk / g.fx.cueAll > 0.95, `lấy đà bắt đầu đúng lúc nốt còn cách vạch đúng thời gian lấy đà (${g.fx.cueOk}/${g.fx.cueAll})`);
  ok(g.fx['m:super'] === 1 && !g.fx['m:jump'], 'Finisher Perfect cả cụm → SIÊU CÚ ĐẤM');
  ok(g.fx['m:double'] >= 1, 'lên cấp 3+ → Móc đôi');
  ok(g.fx['v:C'] > 0, 'có biến thể C (nặng) khi Perfect / cấp ≥ 3');
  const m = playBox(B[1], { skill: 1, err: 0.16, seed: 2 });
  ok(m.fx['v:B'] > 0 && m.fx['v:A'] > 0, `biến thể B (đầu cụm) và A khi Tốt ở cấp thấp (A ${m.fx['v:A'] || 0}, B ${m.fx['v:B'] || 0})`);
  const e = box(B[0], { hard: 1, fx: (k, v) => { if (k === 'move' && v.result === 'miss') e.whiff = (e.whiff || 0) + 1; }, sfx: () => {}, say: () => {} });
  e.step(0.5); e.down('left'); ok(e.whiff === 1, 'đấm khi không có nốt: sự kiện hụt (vút)');
  const b = playBox(B[5], { skill: 1, err: 0.15 }); ok(b.fx['m:super'] === 1, 'Boss: đòn kết là SIÊU CÚ ĐẤM');
}
// Dạng 3: phải né / đỡ ≥ 6/8; bot không bấm Space thì Fail dù đấm đủ.
{
  const q = B[2]; const o = { hard: 1, fx: () => {}, sfx: () => {}, say: () => {} }; const e = box(q, o);
  while (!e.res && e.t < 200) { e.step(DT); for (const n of e.notes) if (!n.s && n.need !== 'space' && e.t >= n.t) e.down(n.red ? n.need : n.need); }
  ok(e.res && !e.res.ok && e.stats().counterTot === 8, `Né và phản: 8 lần bao đánh trả, không né thì Fail (${e.res?.why})`);
}
// Boss: có máu, hạ được; bot trung bình hết giờ còn máu.
{
  const g = playBox(B[5], { skill: 1 });
  ok(g.e.hp === 0 && g.e.res.ok && g.e.t < 90, `Boss: hạ trong ${g.e.t.toFixed(1)} s`);
  const mid = playBox(B[5], { skill: 0.55, seed: 5 });
  ok(mid.e.res && mid.e.hp > 0, `Boss: bot 55 % chưa hạ được (máu ${Math.round((mid.e.hp || 0) * 100)} %)`);
}
// Choáng: 3 cụm trượt hẳn liền → fail sớm.
{
  const g = playBox(B[1], { skill: 0 });
  ok(g.e.res && !g.e.res.ok && /Choáng/.test(g.e.res.why) && g.e.t < 25, `không đấm: choáng sớm (${g.e.t.toFixed(1)} s)`);
}
// Bóng ma: thắng bóng ma +1 sao.
{
  const a = playBox(B[4], { skill: 1, err: 0.15, ghost: { score: 1, dur: 50 } }), b = playBox(B[4], { skill: 1, err: 0.15, ghost: { score: 1e9, dur: 50 } });
  ok(a.e.res.ok && b.e.res.ok && a.e.res.stars === Math.min(3, b.e.res.stars + 1), `bóng ma: thắng +1 sao (${a.e.res.stars} so với ${b.e.res.stars})`);
}

// ---- Tạ / chân (rep) ----
function playRep(q, { skill = 1, mash = 14, golden = true, seed = 2 } = {}) {
  const fx = {}, o = { hard: 1, golden, fx: (k) => { fx[k] = (fx[k] || 0) + 1; }, sfx: () => {}, say: () => {}, warn: () => {}, ev: () => {} };
  const e = rep(q, o); let r = 5 + seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  let lastCue = null, plan = null, mashAt = -1, mashed = 0;
  while (!e.res && e.t < 400) {
    e.step(DT);
    const c = e.cue(); if (!c) continue;
    if (c.golden) { // rep vàng: bấm Space liên tục
      if (mashed < mash && e.t - mashAt > (3 / mash) * 0.9) { mashAt = e.t; mashed++; e.down('space'); e.up('space'); }
      continue;
    }
    if (c.mash) { if (e.t - mashAt > 0.18) { mashAt = e.t; e.down('space'); e.up('space'); } continue; } // giữ đỉnh + gồng
    if (c.id !== lastCue) { lastCue = c.id; plan = { hit: rnd() < skill, down: false, up: false }; }
    if (!plan.hit) continue;
    const key = c.side || 'space';
    if (!plan.down && e.t >= c.t0 - 0.02) { plan.down = true; e.down(key); if (c.tap) { e.up(key); plan.up = true; } }
    if (plan.down && !plan.up && e.t >= c.td) { plan.up = true; e.up(key); }
  }
  return { e, fx };
}
const LIFT = QUESTS.lift;
ok(LIFT.length === 5, 'Tạ 5 dạng');
for (let d = 20000; d < 20010; d++) ok(questOf({ type: 'lift', variant: 0 }, { dayNo: d }).v === d % 5, `tạ ngày ${d}: dạng ${d % 5} (mod 5)`);
for (const q of LIFT) {
  const g = playRep(q);
  log(q.name, g.e.res, g.e.t.toFixed(1), g.fx);
  ok(g.e.res?.ok, `tạ ${q.name}: bot giỏi Đạt (${g.e.res?.why})`);
  ok(g.fx.golden === 1 && g.e.golden === 'ok', `tạ ${q.name}: rep cuối gồng 10 lần / 3 s → REP VÀNG`);
  ok(g.e.res?.stars >= 2, `tạ ${q.name}: rep vàng +1 sao (${g.e.res?.stars})`);
  ok(q.drop || g.fx.plate === q.sets.length - 1, `tạ ${q.name}: thêm đĩa theo hiệp`);
  const slow = playRep(q, { mash: 5 });
  ok(slow.e.res?.ok && slow.e.golden === 'miss', `tạ ${q.name}: gồng không đủ vẫn không fail`);
  const lazy = playRep(q, { skill: 0.3, seed: 4 });
  ok(lazy.e.res && !lazy.e.res.ok, `tạ ${q.name}: bot lười Fail (${lazy.e.res?.why})`);
}
ok(playRep(LIFT[3]).fx.unplate >= 2, 'Drop set: PT tháo đĩa giữa các mức');
const LEGS = QUESTS.legs.filter((q) => q.mode !== 'kick'); // Đá đổ chai (19.8) có ca riêng bên dưới
const sj = LEGS.find((q) => q.mode === 'jump');
ok(!!sj, 'Chân có dạng Squat nhảy');
{
  const fx = {}; const e = rep(sj, { hard: 1, fx: (k) => { fx[k] = (fx[k] || 0) + 1; }, sfx: () => {}, say: () => {} }); let held = false, id = null;
  while (!e.res && e.t < 300) { e.step(DT); const c = e.cue(); if (!c) continue; if (c.id !== id) { id = c.id; held = false; } if (!held && !c.holding && e.t >= c.t0) { e.down('space'); held = true; } if (c.holding && e.t >= c.td) e.up('space'); }
  ok(e.res?.ok && fx.jump >= 18, `Squat nhảy: bot giỏi Đạt, nhảy ${fx.jump} lần (${e.res?.why})`);
}
for (const q of LEGS) { const g = playRep(q, { golden: false }); ok(g.e.res?.ok && !g.fx.golden, `chân ${q.name}: Đạt, ngày thường không có rep vàng`); }
ok(playRep(LEGS[0], { golden: true }).fx.golden === 1, 'Leg Day: chân có rep cuối thử thách');

// ---- Chạy theo nhạc ----
{
  const q = QUESTS.run.find((x) => x.mode === 'music'); ok(!!q, 'Chạy có dạng Chạy theo nhạc');
  const fx = {}; const e = runE(q, { hard: 1, fx: (k) => { fx[k] = (fx[k] || 0) + 1; }, sfx: () => {}, say: () => {}, warn: () => {}, ev: () => {} });
  while (!e.res && e.t < 200) { e.step(DT); const c = e.cue(); if (c.v < c.c - 0.02) e.down('space'); else e.up('space'); }
  ok(e.res?.ok && fx.song >= 3, `Chạy theo nhạc: bám tốc Đạt, đổi bài ${fx.song} lần (${e.res?.why})`);
  const lazy = runE(q, { hard: 1, sfx: () => {}, say: () => {} }); while (!lazy.res && lazy.t < 200) lazy.step(DT);
  ok(lazy.res && !lazy.res.ok, 'Chạy theo nhạc: đứng yên thì Fail');
  ok(fx.sprint === 1, 'Chạy: 5 s cuối nước rút');
}
// ---- Chèo thuyền rồng: combo 5 nhát đúng thì lướt ----
{
  const q = QUESTS.row.find((x) => x.drum); const fx = {}; const e = rowE(q, { hard: 1, fx: (k) => { fx[k] = (fx[k] || 0) + 1; }, sfx: () => {}, say: () => {}, warn: () => {} });
  while (!e.res && e.t < 200) { e.step(DT); const c = e.cue(); if (!c) continue; if (!c.holding && e.t >= c.t) e.down('space'); if (c.holding && e.t >= c.t + 0.8) e.up('space'); }
  ok(e.res?.ok && fx.glide >= 5, `Thuyền rồng: Đạt, lướt ${fx.glide} lần`);
}
// ---- Xe đạp leo đèo: gió ngược + pháo giấy qua đỉnh ----
{
  const q = QUESTS.bike.find((x) => x.mode === 'climb'); const fx = {}; const e = bikeE(q, { hard: 1, fx: (k) => { fx[k] = (fx[k] || 0) + 1; }, sfx: () => {}, say: () => {} });
  let k = 'left', at = 0;
  while (!e.res && e.t < 200) { e.step(DT); const c = e.cue(); if (c.sign != null && e.t >= c.sign && e.t < c.sign + 1) e.down('space'); const per = 60 / c.c; if (e.t - at >= per) { at = e.t; k = k === 'left' ? 'right' : 'left'; e.down(k); } }
  ok(e.res?.ok && fx.wind >= 1 && fx.peak >= 1, `Leo đèo: Đạt, có gió ngược (${fx.wind}) và qua đỉnh (${fx.peak}) (${e.res?.why})`);
}
// ---- Hướng dẫn cách chơi: mọi bộ máy có màn CÁCH CHƠI (mục tiêu + nút), dòng mục tiêu, gợi ý tức thì; xe đạp có phím kế ----
{
  const mk = { run: runE, bike: bikeE, row: rowE, lift: rep, legs: rep, box };
  for (const [t, f] of Object.entries(mk)) for (const q of QUESTS[t].filter((x) => x.mode !== 'kick')) {
    const e = f(q, { hard: 1, sfx: () => {}, say: () => {}, fx: () => {} }); for (let i = 0; i < 300; i++) e.step(DT);
    ok(e.howto?.goal && e.howto.keys?.length && e.goal?.()?.text && (t === 'box' || e.tip?.()?.[0]), `${t} ${q.name}: có cách chơi + mục tiêu + gợi ý`);
  }
  const b = bikeE(QUESTS.bike[0], { hard: 1, sfx: () => {}, say: () => {} }); b.step(0.1); b.down('left'); ok(b.nextKey() === 'right', 'xe đạp: bấm ← rồi phím kế sáng là →');
  ok(LEGS.every((q) => q.tol >= 1.3), 'chân: cửa sổ chấm rộng 30 % (Leg Day chậm hơn)');
}
// Onboarding squat (thiết kế 17.2): bộ máy rep chế độ teach đứng chờ, đè lúc nào cũng được, nhả sớm thì hỏng, giữ đủ rồi thả là đúng.
{
  const q0 = QUESTS.legs.find((q) => q.name.startsWith('Squat giữ')), one = { ...q0, sets: [1], need: 1, rest: [0] };
  const run = (holdS) => { const why = []; const e = rep(one, { hard: 1, teach: true, say: (x) => why.push(x), sfx: () => {} }); for (let i = 0; i < 600; i++) e.step(DT); const st0 = e.teachSt().st, s0 = e.reps[0].s; e.down('space'); let seen = new Set(); for (let t = 0; t < holdS; t += DT) { e.step(DT); seen.add(e.teachSt().st); } e.up('space'); return { st0, s0, s: e.reps[0].s, why, seen }; };
  const a = run(3.4); ok(a.st0 === 'wait' && a.s0 === 0, 'teach: 10 s không đè vẫn chờ (không tự Trượt)'); ok(a.s === 1 && ['up', 'hold', 'down'].every((k) => a.seen.has(k)), `teach: đè → lên → giữ → XUỐNG → thả = đúng (${[...a.seen]})`);
  const b2 = run(1.6); ok(b2.s === -1 && b2.why.includes('Nhả sớm!'), 'teach: thả trước khi hết giữ = "Nhả sớm!"');
  const c = run(8); ok(c.s === 1, 'teach: giữ quá nhịp Xuống không bị "Giữ lâu quá"');
}
// (Thanh một dải engines/bar.js đã gỡ 02/11: mọi máy giữ-buông thành minigame, kiểm ở scripts/check-gym-mini.mjs.)
// Xe đạp FLAPPY (24): ← → luân phiên vỗ lên, hụt bàn đạp, rơi, chạm đường không chết, cột đĩa tạ có khe, 3 tim, 15 cột, khó theo chặng.
{
  let r = 9; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); let bad = 0;
  for (let i = 0; i < 3000; i++) { const k = i % 15, p = makePipe(k, 0, rnd, { hard: 1 + 0.05 * (i % 5) }); const S = STAGE[Math.floor(k / 5)]; if (p.gc - p.gap / 2 - p.bob < 60 - 1e-9 || p.gc + p.gap / 2 + p.bob > GROUND - 40 + 1e-9 || p.gap < 150 || p.gap > S.gap + 1e-9) bad++; }
  ok(!bad, `xe đạp: 3000 cột hợp lệ (khe trọn giữa trần / đường kể cả nhấp nhô, khe ≥ 150, ≤ khe chặng), lỗi ${bad}`);
  ok(STAGE.map((x) => x.gap).join() === '230,210,190' && STAGE.map((x) => x.sp).join() === '200,230,260' && !STAGE[0].bob && STAGE[1].bob > 0 && STAGE[2].pw > STAGE[0].pw && STAGE[2].pairs, 'xe đạp: chặng khe 230 → 210 → 190, tốc 200 → 230 → 260, chặng 2 nhấp nhô, chặng 3 cột dày + cặp sát');
  const hardP = makePipe(0, 0, () => 0.5, { hard: 1.2 }); ok(Math.abs(hardP.gap - 230 * 0.8) < 1e-6, 'xe đạp: nấc thân hình −5 % khe mỗi nấc');
  for (const q0 of QUESTS.bike) {
    const q = { ...q0, type: 'bike' }; let okN = 0, minH = 3;
    for (let sd = 0; sd < 5; sd++) { const fx = {}, e = flapE(q, { hard: 1, auto: true, seed: sd, fx: (k) => { fx[k] = (fx[k] || 0) + 1; } }); for (let i = 0; i < 60 * 200 && !e.res; i++) e.step(DT); if (e.res?.ok && e.done === 15) okN++; minH = Math.min(minH, e.hearts); }
    ok(okN === 5 && minH >= 2, `${q.name}: bot giỏi qua 15 cột cả 5 lần, còn ≥ 2 tim (thấp nhất ${minH})`);
    const lz = flapE(q, { hard: 1, say: () => {}, sfx: () => {} }); for (let i = 0; i < 60 * 200 && !lz.res; i++) lz.step(DT); ok(lz.res && !lz.res.ok && lz.hearts === 0, `${q.name}: không đạp → đụng cột hết tim (${lz.res?.why})`);
  }
  const q = { ...QUESTS.bike[0], type: 'bike' }, e = flapE(q, { hard: 1, sfx: () => {}, fx: (k) => (e.fx = (e.fx || '') + k + ',') });
  e.step(DT); e.down('left'); const v1 = e.vy; for (let i = 0; i < 24; i++) e.step(DT); const y1 = e.y; e.down('left'); ok(v1 < -400 && e.miss === 1 && e.vy > 0, 'xe đạp: ← = vút lên; bấm ← lần nữa = hụt bàn đạp, không lên');
  ok(/fly,/.test(e.fx || ''), 'xe đạp: rời mặt đường phát fx fly (index.js → act bike:fly)');
  for (let i = 0; i < 60; i++) e.step(DT); ok(e.y > y1 && e.onGround && e.hearts === 3, 'xe đạp: ngừng đạp thì rơi xuống đường, chạm đường không mất tim');
  const h = flapE(q, { hard: 1, say: () => {}, sfx: () => {}, fx: (k) => (h.fx = (h.fx || '') + k + ',') }); let hitT = null; for (let i = 0; i < 60 * 40 && h.hearts === 3; i++) h.step(DT); hitT = h.t; const h1 = h.hearts; for (let i = 0; i < 60; i++) h.step(DT);
  ok(h1 === 2 && /ko,/.test(h.fx) && h.hearts === 2, 'xe đạp: đụng cột −1 tim, fx ko, bất tử 1,5 s (không mất thêm ngay)');
  const t = flapE({ ...q, pipes: 2 }, { hard: 1, teach: true, say: () => {}, sfx: () => {} }); for (let i = 0; i < 60 * 30; i++) t.step(DT); ok(t.hearts === 3 && t.done === 0 && /khe/.test(t.teachSt().msg || t.tmsg || ''), 'xe đạp teach: không đạp thì cột lùi lại, không mất tim, nhắc bấm ← →');
  const au = flapE({ ...q, pipes: 2 }, { hard: 1, teach: true, auto: true, say: () => {}, sfx: () => {} }); for (let i = 0; i < 60 * 30 && au.done < 2; i++) au.step(DT); ok(au.done === 2, 'xe đạp xem mẫu: tự đạp qua 2 cột');
  { const c = flapE({ ...q, pipes: 3 }, { hard: 1, say: () => {}, sfx: () => {}, fx: (k) => (c.fx = (c.fx || '') + k + ',') }); // click chuột / Space
    ok(c.press() === false && c.y === GROUND - BR && c.vy === 0, 'xe đạp click: chưa step (Cách chơi / đếm ngược) bị bỏ qua, xe vẫn trên đường'); c.step(DT);
    ok(c.press() === true && c.vy < 0 && c.last === null && /fly/.test(c.fx || ''), 'xe đạp click: press() vỗ lên, rời đường (fly), không hụt');
    c.press(); c.press(); ok(c.miss === 0, 'xe đạp click: bấm liên tiếp không bao giờ hụt'); c.down('left'); c.down('left'); ok(c.miss === 1, 'xe đạp: ← ← cũ vẫn hụt khi trùng phím'); c.down('space'); c.down('left'); c.down('right'); ok(c.miss === 1, 'xe đạp: Space xong ← → hợp lệ');
    const bot = flapE({ ...q, pipes: 15 }, { hard: 1, say: () => {}, sfx: () => {} }); let n = 0; for (let i = 0; i < 60 * 200 && !bot.res; i++) { const nx = bot.pipes.find((p) => !p.s); if ((bot.vy > 0 || bot.onGround) && bot.y > (nx ? nx.gc : 500) + 25) { bot.press(); n++; } bot.step(DT); } ok(bot.done >= 3 && bot.miss === 0, `xe đạp bot chỉ click qua ≥ 3 cột, không hụt (${bot.done} cột, ${n} click)`);
    { const h = flapE({ ...q, pipes: 3 }, { hard: 1, say: () => {}, sfx: () => {} }), p = h.pipes[0]; p.x = BX; p.bob = 0; h.vy = -1500 * DT; h.y = p.gc + p.gap / 2 - 20; h.step(DT); ok(h.hearts === 3, 'xe đạp hitbox khoan dung: cách mép khe 20 px không đụng (cũ ngưỡng 25,5 px sẽ đụng)');
      const m = flapE({ ...q, pipes: 3 }, { hard: 1, say: () => {}, sfx: () => {} }), pm = m.pipes[0]; pm.x = BX; pm.bob = 0; m.y = pm.gc + pm.gap / 2 - 5; m.vy = 0; m.step(DT); ok(m.hearts === 2, 'xe đạp: sát mép khe 5 px vẫn đụng cột'); ok(HIT_X === 0.5 && HIT_Y === 0.55 && BR === 34, 'xe đạp hitbox: nửa rộng 17 px, cạnh khe 18,7 px'); }
    const au2 = flapE({ ...q, pipes: 2 }, { hard: 1, auto: true, say: () => {}, sfx: () => {} }); au2.step(DT); ok(au2.press() === false, 'xe đạp mẫu tự chơi: bỏ qua click'); }
}
// Leg Day ĐÁ ĐỔ CHAI (19.8 Ⓐ): kéo lùi chuột → sút, 5 quả, tháp 10 lon xa / cao dần theo lượt, đổ ≥ 6 là đạt; chỉ Leg Day.
{
  const kq = QUESTS.legs.find((q) => q.mode === 'kick'), q = { ...kq, type: 'legs' };
  ok(kq && kq.legDayOnly && kq.seat[0] === 'legext' && kq.balls === 5 && kq.needCans === 6, 'Đá đổ chai: dạng Leg Day ở máy đá đùi, 5 quả, cần 6 lon');
  ok(questOf({ type: 'legs' }, { dayNo: 7, legDay: true }).mode === 'kick' && [0, 1, 2, 3, 4, 5, 6, 7].every((d) => questOf({ type: 'legs' }, { dayNo: d, legDay: false }).mode !== 'kick'), 'Đá đổ chai: Leg Day luôn bốc, ngày thường không bốc (vẫn xoay 4 dạng cũ)');
  for (let lv = 0; lv < 3; lv++) { const T = buildCans(lv); ok(T.cans.length === 10 && T.cans.filter((c) => c.bonus).length === 1 && T.cans.every((c) => c.y < c.shelf.y), `tháp cấp ${lv}: 10 lon trên kệ, 1 lon trà sữa`); }
  ok(TOWERS[1][0].x > TOWERS[0][0].x && TOWERS[1][0].y < TOWERS[0][0].y && TOWERS[2].length === 2, 'tháp xa hơn, cao hơn, cấp 3 có hai kệ');
  const still = kickE(q, { tries: 0 }); for (let i = 0; i < 300; i++) still.step(DT); ok(still.ko === 0 && still.cans.every((c) => !c.down), 'tháp đứng yên khi chưa sút (lon có đỡ)');
  for (let lv = 0; lv < 3; lv++) { let okN = 0; for (let sd = 0; sd < 3; sd++) { const e = kickE(q, { auto: true, tries: lv, seed: sd, fx: (k, v) => (e.fxd = [k, v]) }); for (let i = 0; i < 60 * 80 && !e.res; i++) e.step(DT); if (e.res?.ok && e.balls <= 5 && e.fxd?.[0] === 'legdone') okN++; } ok(okN === 3, `cấp ${lv}: bot ngắm giỏi + bấm PERFECT đạt cả 3 lần, phát fx legdone`); }
  // Bản 2: thanh năng lượng + phím góc + 3 kiểu đá.
  ok(PERF === 0.06 && OKZ === 0.44 && zoneOf(0.5) === 2 && zoneOf(0.44) === 2 && zoneOf(0.43) === 1 && zoneOf(0.07) === 1 && zoneOf(0.05) === 0 && zoneOf(0.97) === 0, 'vùng thanh: PERFECT 12 % giữa, Ổn 38 % mỗi bên, HỤT 6 % mỗi đầu');
  ok(barPeriod(0, 0) === 1.6 && barPeriod(4, 2) >= 1.2 && barPeriod(4, 2) < barPeriod(0, 0) && barPeriod(0, 0, true) > 2, `thanh qua-lại 1,6 s, nhanh dần theo quả / cấp, sàn 1,2 s (${barPeriod(4, 2).toFixed(2)} s), onboarding chậm`);
  { const e = kickE(q, { tries: 0 }); let lo = 1, hi = 0; for (let i = 0; i < 200; i++) { e.step(DT); lo = Math.min(lo, e.u); hi = Math.max(hi, e.u); } ok(lo < 0.03 && hi > 0.97 && !e.ball && e.balls === 0, 'con trỏ chạy tới chạy lui hết thanh, chưa bấm thì không đá'); }
  { const e = kickE(q, { tries: 0 }), a0 = e.ang; e.down('up'); for (let i = 0; i < 30; i++) e.step(DT); e.up('up'); const a1 = e.ang; e.down('s'); for (let i = 0; i < 60; i++) e.step(DT); e.up('s'); ok(a1 > a0 + 0.3 && e.ang < a1 - 0.5, `giữ ↑ tăng góc, giữ S giảm góc (${a0.toFixed(2)} → ${a1.toFixed(2)} → ${e.ang.toFixed(2)})`); for (let i = 0; i < 200; i++) { e.down('down'); e.step(DT); } ok(e.ang >= ANG[0] - 1e-9, 'góc bị kẹp ở mức thấp nhất'); }
  { const e = kickE(q, { tries: 0 }); e.down('2'); const k2 = e.kind; e.down('right'); const k3 = e.kind; e.down('right'); const k0 = e.kind; e.down('1'); ok(k2 === 1 && k3 === 2 && k0 === 0 && e.kind === 0 && KINDS.length === 3, 'phím 1 2 3 / ← → chọn kiểu Thẳng · Vòng cầu · Xoáy'); }
  { const L0 = launch(0, 0.5, 2), L1 = launch(1, 0.5, 2), L2 = launch(2, 0.5, 2), Ls = launch(0, 0.5, 1); ok(-L1.vy / L1.vx > -L0.vy / L0.vx && L2.gk > 1 && Math.hypot(Ls.vx, Ls.vy) < Math.hypot(L0.vx, L0.vy) * 0.85, 'vòng cầu bay cao hơn, xoáy cắm nhanh hơn, cú nhẹ chậm hơn cú mạnh'); }
  { const e = kickE(q, { tries: 0, say: (x) => (e.last = x) }); e.step(DT); e.u = 0.98; e.lock(); const vx = e.ball.vx; for (let i = 0; i < 240; i++) e.step(DT); ok(e.balls === 1 && vx < 100 && e.ko === 0 && e.lastZ === 0, `chốt ở vùng đỏ = HỤT: mất quả, bóng chỉ lăn, 0 lon (${e.last})`); }
  { const e = kickE(q, { tries: 0 }); e.step(DT); e.u = 0.5; e.lock(); ok(e.lastZ === 2 && Math.abs(Math.hypot(e.ball.vx, e.ball.vy) - 1000) < 1, 'chốt giữa = PERFECT, đá mạnh hết lực'); e.down('space'); ok(e.balls === 1, 'bóng đang bay: Space không đá thêm'); }
  { let pass = 0; const N = 30; for (let sd = 0; sd < N; sd++) for (let lv = 0; lv < 3; lv++) { const e = kickE(q, { tries: lv, seed: sd }); let r = sd * 7919 + lv * 31 + 13, nx = 0.4; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 60 * 100 && !e.res; i++) { e.step(DT); if (!e.ball && e.t > nx) { e.lock(); nx = e.t + 0.3 + rnd() * 2; } } if (e.res?.ok) pass++; } ok(pass <= N * 3 * 0.15, `bấm bừa (góc mặc định, lúc nào cũng bấm): hiếm khi đạt (${pass}/${N * 3})`); }
  { const e = kickE(q, { tries: 0 }); for (let i = 0; i < 60 * 95 && !e.res; i++) e.step(DT); ok(e.res && !e.res.ok && /Hết giờ/.test(e.res.why) && e.balls === 0, 'không bấm gì: hết 90 s thì thua'); }
  { const e = kickE(q, { tries: 0 }); ok(!e.press(BALL.x + 300, BALL.y - 200) && e.balls === 1 && e.ball, 'click chuột ngoài bóng = chốt lực (đá 1 quả)'); const f = kickE(q, { tries: 0 }); f.step(DT); ok(f.press(BALL.x, BALL.y), 'nhấn trên bóng = cầm ngắm'); f.drag(BALL.x - 60, BALL.y + 60); ok(Math.abs(f.ang - Math.PI / 4) < 0.01 && !f.ball, 'kéo lùi xuống 45° = góc 45°, chưa đá'); f.release(); ok(f.balls === 1 && f.ball, 'thả chuột = chốt lực, đá'); }
  ok(['w', 's', '1', '2', '3'].every((k) => kickE(q, {}).letters.includes(k)) && kickE(q, {}).useDown && kickE(q, {}).gkeys.length === 3, 'khai phím chữ W S 1 2 3 + ↓ cho index.js, 3 chip phím trong cụm');
  const t = kickE({ ...q, balls: 1, needCans: 1 }, { teach: true, auto: true }); for (let i = 0; i < 60 * 20 && t.done < 1; i++) t.step(DT); ok(t.done >= 1 && t.cans.length === 3, 'onboarding: tháp 3 lon gần, tự sút mẫu đổ được');
}
// Khung HUD v4 neo NGAY CẠNH nhân vật: sideAnchor.
{
  const P = (hx, W = 1920, H = 1080, h = 360) => ({ W, H, hip: [hx, 600], feet: [hx, 780], head: [hx, 420], h, cw: 480, chh: 420 });
  const a = sideAnchor(P(1190)); ok(a.side === 'l' && a.x + 480 <= 1190 - 60 && 1190 - (a.x + 480) <= 120, `nhân vật ~62 % ngang: cụm sát bên TRÁI, cách hông ${Math.round(1190 - a.x - 480)} px (≤ 120, không che)`);
  const b = sideAnchor(P(400)); ok(b.side === 'r' && b.x >= 400 + 90 && b.x - 400 <= 180 && b.x + 480 <= 1920 - 16, `nhân vật sát mép trái: cụm tự sang PHẢI (x ${Math.round(b.x)})`);
  const c = sideAnchor({ ...P(520), prev: 'r' }); ok(c.side === 'r', 'có trễ: đang bên phải, trái chỉ vừa đủ thì giữ bên phải (không nhảy qua lại)');
  const d = sideAnchor(P(560, 1000, 700, 300)); ok(d.x >= 16 && d.x + 480 <= 1000 - 16 && d.y >= 64 && d.y + 420 <= 700 - 16, 'màn hẹp: cụm vẫn nằm trong màn (mép ≥ 16, trên ≥ 64, đáy ≥ 16)');
  const e = sideAnchor({ ...P(1190), drag: [-300, 50] }); ok(Math.abs(e.x - (a.x - 300)) < 1 && Math.abs(e.y - (a.y + 50)) < 1, 'kéo tiêu đề: cụm lệch theo tay, vẫn kẹp trong màn');
  const f = sideAnchor(P(1500)); ok(f.side === 'l' && Math.abs((1500 - f.x) - (1190 - a.x)) < 1, 'camera đổi (nhân vật trôi ngang): cụm đi theo, giữ khoảng cách');
}
// Act relay mới (21.1 / 21.2): đúng danh sách trắng ACT_OK (main.js), act lạ / độc hại bị chặn.
{
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), re = new RegExp(main.match(/const ACT_OK = \/(.+)\/;/)[1]);
  ok(['run:hop', 'run:sprint', 'bike:fly', 'bike:ko', 'leg:strike', 'leg:win', 'leg:miss'].every((a) => re.test(a) && a.length <= 12 && a === a.toLowerCase()), 'ACT_OK nhận run:hop / run:sprint / bike:fly / bike:ko / leg:strike|win|miss (chữ thường, ≤ 12 ký tự, khớp luật relay /^[a-z:]{1,12}$/)');
  ok(!['run:', 'run:hop2', 'run:hopx', 'RUN:HOP', 'run:hop ', ' run:hop', 'run:constructor', 'bike:', 'bike:top', 'bike:top2', 'bike:__proto__', 'bike:fly2', 'bike:flyx', 'BIKE:KO', 'bike:ko ', 'bike:ko:x', 'bike:constructor', 'leg:', 'leg:k6', 'leg:k10', 'leg:strikex', 'LEG:WIN', 'leg:win ', 'leg:constructor', 'leg:__proto__', 'leg:miss:x', '__proto__', 'constructor', 'run:sprint:x', 'bike:top\n', 'run:<img>'].some((a) => re.test(a)), 'ACT_OK chặn act lạ / độc hại cho máy chạy / xe đạp (gồm bike:top cũ)');
}
console.log(`${fail ? '✗' : '✓'} gym v2: ${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
