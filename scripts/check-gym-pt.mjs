// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm PT Bảo đứng / đi (src/gym/ptPath.js) + bao cát con lắc (src/gym/bagSwing.js), sửa 03/11 sau ảnh chủ sản phẩm xem prod
// PT đè lên nhân vật lúc vào trạm boxing, PT đi trên mặt nước hồ bơi, bao "đứng ngang luôn". Chạy: node scripts/check-gym-pt.mjs (không cần three / DOM).
import { SPOT, SPOT_DEF, GAP, spotOf, deckOf, settle, walk, inWater, outRect, segHits, local } from '../src/gym/ptPath.js';
import { newBag, hitBag, stepBag, MAX, MAX_BACK } from '../src/gym/bagSwing.js';

let bad = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { bad++; console.log(`✗ ${msg}`); } };
const hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------- 1. Chỗ đứng cạnh máy: cách chủ ≥ 1 m, bao cát không chồng ----------
for (const pose of [...Object.keys(SPOT), 'zzz']) for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.7]) {
  const s = { x: 3, z: -2, rot, pose }, p = spotOf(s);
  ok(hyp(p, s) >= GAP - 1e-9, `SPOT ${pose} rot ${rot.toFixed(2)} cách chủ ${hyp(p, s).toFixed(2)} < ${GAP}`);
}
ok(SPOT_DEF && Math.hypot(...SPOT_DEF) >= GAP, 'SPOT mặc định < 1 m');
// Boxing: bao ở z +0,9 cục bộ (main.js BOX_SEAT z 0,9 rot π); lắc ngang tối đa MAX → dời đáy ~1,1·sin(MAX). PT cách tâm bao ≥ 1,2 m kể cả khi bao lệch.
{
  const s = { x: 0, z: 0, rot: Math.PI, pose: 'box' }, pt = spotOf(s), bagC = local(s, s.rot, 0, 0.9);
  const sway = 1.1 * Math.sin(MAX);
  ok(hyp(pt, bagC) - sway >= 1.0, `PT boxing sát bao: ${hyp(pt, bagC).toFixed(2)} m − lắc ${sway.toFixed(2)}`);
}
// goTo dẫn đường tới trạm: trước đây đích = đúng chỗ ngồi → settle phải đẩy ra ≥ 1 m.
{
  const owner = { x: 5, z: 5 }, t = { x: 5, z: 5 }; settle(t, owner, { x: 4, z: 5 }, null);
  ok(Math.abs(hyp(t, owner) - GAP) < 1e-6 && t.x < 5, `settle đích trùng chủ → ${hyp(t, owner).toFixed(2)} m về phía PT`);
  const t2 = { x: 5.3, z: 5 }; settle(t2, owner, { x: 9, z: 9 }, null); ok(hyp(t2, owner) >= GAP - 1e-9, 'settle 0,3 m');
}

// ---------- 2. PT đi tới chỗ đứng: không xuyên thân chủ ----------
// Mô phỏng như coach.js frame: v = min(vmax, dist·3), dt 1/60; chủ đứng yên ở trạm, PT xuất phát mọi hướng (kể cả ngay sau lưng, đích phía trước).
for (const pose of ['box', 'run', 'cycle', 'row', 'squat', 'cable', 'lift', 'legpress']) for (let a = 0; a < 16; a++) {
  const s = { x: 0, z: 0, rot: Math.PI, pose }, owner = { x: 0, z: 0 }, pos = { x: Math.cos(a / 16 * 2 * Math.PI) * 2.5, z: Math.sin(a / 16 * 2 * Math.PI) * 2.5 };
  let minD = Infinity, d = 9;
  for (let i = 0; i < 600; i++) {
    const g = settle(spotOf(s), owner, pos, null); d = hyp(pos, g); if (d <= 0.12) break;
    walk(pos, g, owner, null, Math.min(d > 3 ? 5.2 : 2, d * 3), 1 / 60); minD = Math.min(minD, hyp(pos, owner));
  }
  ok(d <= 0.12, `PT ${pose} từ hướng ${a} không tới chỗ đứng (còn ${d.toFixed(2)} m)`);
  ok(minD >= 0.75, `PT ${pose} từ hướng ${a} đi xuyên thân chủ (gần nhất ${minD.toFixed(2)} m)`);
}

// ---------- 3. Hồ bơi: PT không bao giờ vào mặt nước ----------
const P = { x0: 4.2, x1: 28.2, z0: 10.6, z1: 20.2 }; // 24 × 9,6 như main.js layout.pool
const clampG = (v) => { v.x = Math.min(40, Math.max(0.45, v.x)); v.z = Math.min(22.5, Math.max(0.45, v.z)); return v; };
ok(segHits({ x: 0, z: 15 }, { x: 32, z: 15 }, P) && !segHits({ x: 0, z: 9 }, { x: 32, z: 9 }, P), 'segHits sai');
ok(!inWater(outRect({ x: 16, z: 15 }, P), P, 0.3), 'outRect giữa hồ không đẩy ra bờ');
// Đích khi chủ bơi / lặn / bay trên hồ: deckOf luôn ngoài nước, trên bờ trên (phía ghế cứu hộ), ngang theo chủ.
for (let x = P.x0 - 1; x <= P.x1 + 1; x += 0.7) for (let z = P.z0 + 0.1; z < P.z1; z += 0.6) {
  const t = clampG(deckOf({ x, z }, P)); settle(t, { x, z }, { x: 16, z: 5 }, P);
  ok(!inWater(t, P, 0.3), `deckOf (${x.toFixed(1)}, ${z.toFixed(1)}) trong nước`);
  ok(t.z < P.z0, `deckOf (${x.toFixed(1)}, ${z.toFixed(1)}) không ở bờ trên`);
}
// Đường đi: PT xuất phát mọi chỗ quanh hồ (bờ trên / dưới / trái / phải, gần bục nhảy, chân cầu nhảy), chủ bơi qua lại / lặn / nhảy cầu.
const starts = [[16, 8.5], [16, 21.5], [2.5, 15], [30, 15], [3.3, 11.5], [30.5, 12.2], [30.5, 17.0], [10, 21.4], [26, 8.8], [4.2 - 0.2, 20.6]];
const tracks = {
  boi: (t) => ({ x: P.x0 + 1 + (Math.abs(((t * 1.6) % 44) - 22)), z: P.z0 + 2.4, swim: true }), // bơi tới lui làn 2
  boiLanDuoi: (t) => ({ x: P.x1 - 1 - (Math.abs(((t * 1.6) % 44) - 22)), z: P.z1 - 0.8, swim: true }),
  giuaHo: () => ({ x: 16, z: 15.4, swim: true }), // lặn giữa hồ
  nhayCau: (t) => (t < 1 ? { x: 30.5, z: P.z0 + 2.4, sit: { x: 30.5, z: P.z0 + 2.4, rot: -Math.PI / 2, pose: 'board' } } : { x: Math.max(26, 28.6 - (t - 1) * 2), z: P.z0 + 2.4, swim: t > 2 }), // ngồi cầu → bay → bơi
  nhayBuc: (t) => (t < 1 ? { x: P.x0 - 0.9, z: P.z0 + 4.0, sit: { x: P.x0 - 0.9, z: P.z0 + 4.0, rot: Math.PI / 2, pose: 'dive' } } : { x: P.x0 + Math.min(6, (t - 1) * 3), z: P.z0 + 4.0, swim: t > 1.6 }),
};
for (const [name, tr] of Object.entries(tracks)) for (const [sx, sz] of starts) {
  const pos = outRect({ x: sx, z: sz }, P); let wet = 0;
  for (let i = 0; i < 60 * 30; i++) {
    const t = i / 60, o = tr(t);
    const g = o.sit ? spotOf(o.sit) : o.swim || inWater(o, P, 0.2) ? deckOf(o, P) : local(o, 0, -0.6, -1.0);
    clampG(g); settle(g, o, pos, P);
    const d = hyp(pos, g); if (d > 0.12) walk(pos, g, o, P, Math.min(d > 3 ? 5.2 : 2, d * 3), 1 / 60);
    if (inWater(pos, P, 0.3)) wet++;
  }
  ok(!wet, `PT vào nước ${wet} khung (${name}, xuất phát ${sx}, ${sz})`);
  const o = tr(30), g = o.swim ? clampG(deckOf(o, P)) : null;
  if (g) ok(hyp(pos, g) < 1.5 || name.startsWith('boi'), `PT không theo kịp bờ (${name}, ${sx}, ${sz}): cách đích ${hyp(pos, g).toFixed(1)} m`);
}
// Đích bên kia hồ: phải vòng qua góc, tới nơi (không kẹt mép).
{
  const pos = { x: 16, z: 21.4 }, g = { x: 16, z: P.z0 - 0.75 }; let i = 0, wet = 0;
  for (; i < 60 * 40 && hyp(pos, g) > 0.12; i++) { walk(pos, g, null, P, 2, 1 / 60); if (inWater(pos, P, 0.3)) wet++; }
  ok(!wet && hyp(pos, g) <= 0.12, `vòng qua góc hồ: còn ${hyp(pos, g).toFixed(2)} m sau ${(i / 60).toFixed(1)} s, ${wet} khung ướt`);
}

// ---------- 4. Bao cát con lắc ----------
const run = (s, sec, f) => { let peak = 0; for (let i = 0; i < sec * 60; i++) { stepBag(s, 1 / 60); peak = Math.max(peak, Math.abs(s.x), Math.abs(s.z)); f?.(s, i); } return peak; };
const peakOf = (k, mul = 1) => { const s = hitBag(newBag(), k, mul); return run(s, 0.8); };
// Lực: mạnh lệch nhiều hơn thường; trần 35–50° không vượt.
ok(peakOf('jab', 1.5) > peakOf('jab') * 1.3, 'đòn mạnh không lệch nhiều hơn đòn thường');
ok(peakOf('big') > peakOf('jab') * 2, 'đòn kết lệch không đủ');
ok(peakOf('jab') > 0.12, `jab lệch quá ít ${peakOf('jab').toFixed(2)} rad`);
const deg = (r) => (r * 180 / Math.PI).toFixed(0);
{
  const p = peakOf('super', 2); ok(p <= MAX + 1e-9 && p >= 0.6, `siêu cú đấm đỉnh ${deg(p)}° (cần 35–43°, không vượt ${deg(MAX)}°)`);
}
// Tắt dần: sau cú mạnh nhất, ≤ 2,5 s về gần thẳng (< 2°), không đứng yên ở góc lệch; có dao động (đổi dấu ít nhất 1 lần) chứ không trượt về tuyến tính.
for (const k of ['jab', 'hook', 'kick', 'upper', 'big', 'super']) {
  const s = hitBag(newBag(), k, 1.5); let cross = 0, last = 0, settleT = null;
  for (let i = 0; i < 4 * 60; i++) {
    stepBag(s, 1 / 60); const a = Math.max(Math.abs(s.x), Math.abs(s.z));
    if (Math.abs(s.x) > 0.01) { if (last && Math.sign(s.x) !== last) cross++; last = Math.sign(s.x); }
    if (settleT == null && i > 20 && a < 0.035 && Math.abs(s.vx) < 0.15 && Math.abs(s.vz) < 0.15) settleT = i / 60;
  }
  ok(settleT != null && settleT >= 1.0 && settleT <= 2.6, `${k}: về thẳng sau ${settleT ?? '>4'} s (cần ~1,5–2,5 s)`);
  ok(cross >= 1, `${k}: không dao động qua lại (lò xo)`);
}
// Cộng dồn: 3 jab liên tiếp cách 0,25 s (bao đang ra xa) lệch nhiều hơn 1 jab; đấm lúc bao lao về thì hãm (không đẩy văng gấp đôi).
{
  const one = peakOf('jab'), s = newBag(); let peak = 0;
  for (let i = 0; i < 90; i++) { if (i % 15 === 0 && i < 45) hitBag(s, 'jab'); stepBag(s, 1 / 60); peak = Math.max(peak, s.x); }
  ok(peak > one * 1.4, `cộng dồn: 3 jab đỉnh ${deg(peak)}° ≤ 1 jab ${deg(one)}° × 1,4`);
  const s2 = newBag(); for (let i = 0; i < 60 * 6; i++) { if (i % 12 === 0) hitBag(s2, 'big', 1.5); stepBag(s2, 1 / 60); ok(s2.x <= MAX + 1e-9 && s2.x >= -MAX_BACK - 1e-9 && Math.abs(s2.z) <= MAX + 1e-9, `đấm dồn dập vượt trần: x ${s2.x.toFixed(2)} z ${s2.z.toFixed(2)}`); }
  const after = run(s2, 2.6); ok(Math.abs(s2.x) < 0.05 && Math.abs(s2.z) < 0.05, `đấm dồn dập xong 2,6 s chưa về thẳng: ${s2.x.toFixed(3)} (đỉnh sau ${deg(after)}°)`);
}
// Bao lao về phía người (né): không quá MAX_BACK.
{ const s = hitBag(newBag(), 'back', 3); const p = run(s, 1); ok(s.x >= -MAX_BACK - 1e-9 && p <= MAX_BACK + 0.02, `bao lao về ${deg(p)}° > ${deg(MAX_BACK)}°`); }
// Bước khung to / nhỏ cho cùng kết quả (bước con 1/120): 30 fps vs 144 fps lệch ≤ 0,02 rad.
{ const a = hitBag(newBag(), 'big'), b = hitBag(newBag(), 'big'); for (let i = 0; i < 30; i++) stepBag(a, 1 / 30); for (let i = 0; i < 144; i++) stepBag(b, 1 / 144); ok(Math.abs(a.x - b.x) < 0.02, `phụ thuộc fps: ${a.x.toFixed(3)} vs ${b.x.toFixed(3)}`); }

console.log(`${bad ? '✗' : '✓'} check-gym-pt: ${n - bad}/${n}`);
process.exit(bad ? 1 : 0);
