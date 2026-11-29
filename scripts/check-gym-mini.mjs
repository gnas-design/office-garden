// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm bộ máy minigame từng trạm gym (thiết kế gym) bằng bot mô phỏng bước 1/60 s, không DOM: node scripts/check-gym-mini.mjs [-v]
// Mỗi bộ máy: bot "giỏi" (o.auto) phải Đạt đúng số đạt thiết kế, bot "lười" (không bấm) phải Fail vì hết 3 tim, Khóc ra máu 1 tim,
// onboarding (o.teach) không mất tim, rút gọn (qOf) kết thúc đúng số lượt, act relay khớp /^[a-z:]{1,12}$/ không chữ số.
import { make as dinoE, apexOf, KIND } from '../src/gym/engines/dino.js';
import { QUESTS } from '../src/gym/quests.js';
import { readFileSync } from 'node:fs';
globalThis.addEventListener ||= () => {}; // chunk trạm import sfx.js (gắn sự kiện mở khoá âm thanh)
const { onb: runOnb } = await import('../src/gym/st/run.js');
const { onb: liftOnb } = await import('../src/gym/st/lift.js');
import { make as stackE, BASE, RANGE } from '../src/gym/engines/stack.js';
const { onb: rowOnb } = await import('../src/gym/st/row.js');
import { make as zigE } from '../src/gym/engines/zigzag.js';
const legsMod = await import('../src/gym/st/legs.js');
import { make as chargeE, jumpOf, CH } from '../src/gym/engines/charge.js';
import { make as keepyE } from '../src/gym/engines/keepy.js';

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('✗', msg); } };
const DT = 1 / 60;
const log = (...a) => { if (process.argv.includes('-v')) console.log(...a); };
const ACT = /^[a-z:]{1,12}$/, main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const ACT_OK = new RegExp(main.match(/const ACT_OK = \/(.+)\/;/)[1]);
const opts = (extra = {}) => { const acts = []; return { acts, o: { hard: 1, sfx() {}, say() {}, warn() {}, ev() {}, fx: (k, v) => { if (k === 'act') acts.push(v); }, ...extra } }; };
const play = (e, maxT, bot) => { while (!e.res && e.t < maxT) { bot?.(e); e.step(DT); } return e; };
const actsOk = (acts, name) => { ok(acts.every((a) => ACT.test(a) && ACT_OK.test(a)), `${name}: act hợp lệ relay + ACT_OK (${[...new Set(acts)].join(', ')})`); };

// ---- 🏃 Máy chạy = Chrome Dino (26.1) ----
{
  ok(apexOf(0) < KIND.high.h && apexOf(0) > KIND.low.h + 20, `Dino: chạm nhảy thấp (${apexOf(0).toFixed(0)} px) qua tạ lăn, không qua bình nước`);
  ok(apexOf(1) > KIND.high.h + 30, `Dino: giữ nhảy cao (${apexOf(1).toFixed(0)} px) qua bình nước`);
  for (const q0 of QUESTS.run) {
    const q = { ...q0, type: 'run' };
    for (const tries of [0, 2]) {
      const { acts, o } = opts({ auto: true, tries }), e = play(dinoE(q, o), 200);
      log(q.name, tries, e.res, e.t.toFixed(1), Math.floor(e.m), e.hearts);
      ok(e.res?.ok && e.m >= 500, `Dino ${q.name} lượt ${tries + 1}: bot giỏi chạy đủ 500 m (${Math.floor(e.m)} m, ${e.res?.why})`);
      ok(e.t > 50 && e.t < 90, `Dino ${q.name}: 500 m mất ${e.t.toFixed(0)} s (~70 s)`);
      ok(e.hearts === 3, `Dino ${q.name} lượt ${tries + 1}: bot giỏi không vấp (còn ${e.hearts} tim)`);
      if (tries) ok(e.obs.length >= 0 && e.discSeen, `Dino lượt ${tries + 1}: có đĩa bay`);
      actsOk(acts, 'Dino');
    }
    const { acts, o } = opts(), lazy = play(dinoE(q, o), 200);
    ok(lazy.res && !lazy.res.ok && lazy.hearts === 0, `Dino ${q.name}: không bấm thì vấp hết 3 tim (${lazy.res?.why})`);
    ok(acts.filter((a) => a === 'run:ko').length === 3, 'Dino: mỗi lần vấp phát act run:ko');
  }
  const q = { ...QUESTS.run[0], type: 'run' };
  ok(dinoE({ ...q, blood: 1 }, opts().o).hearts === 1, 'Dino Khóc ra máu: 1 tim');
  { const e = dinoE(q, opts().o); ok(e.hearts === 3, 'Dino: 3 tim'); }
  // nhảy vào đĩa bay = đụng; đứng yên thì luồn dưới
  { const e = dinoE(q, opts().o), d = { k: 'disc', x: 300, ...KIND.disc, s: 0 }; e.obs.push(d); play(e, 1.5, () => {}); ok(d.s === 1, 'Dino: đứng yên luồn dưới đĩa bay'); }
  { const e = dinoE(q, opts().o); e.obs.push({ k: 'disc', x: 220, ...KIND.disc, s: 0 }); let j = 0; const d = e.obs[0]; play(e, 1.5, (x) => { if (!j && d.x < 175) { j = 1; x.down('space'); } }); ok(d.s === -1, 'Dino: nhảy vào đĩa bay là đụng'); }
  // onboarding: teach không mất tim, xong đủ obsN
  { const s = runOnb.run_run, e = play(dinoE(s.qOf(q, 2), opts({ teach: true }).o), 120); ok(e.hearts === 3, 'Dino onboarding thử: không mất tim'); ok(!e.res || e.done < 2 || e.res.ok, 'Dino onboarding thử: không thua'); }
  { const s = runOnb.run_run, e = play(dinoE(s.qOf(q, 2), opts({ auto: true }).o), 60); ok(e.res?.ok && e.done >= 2, `Dino xem mẫu: tự qua 2 đồ (${e.done})`); }
  { const s = runOnb.run_run, e = play(dinoE(s.qOf(q, 3), opts({ auto: true, seed: 7 }).o), 60); ok(e.res?.ok, 'Dino 3 đồ thật (bot): xong'); }
  ok(typeof runOnb.run_run.goal(q, 500)[0] === 'string', 'Dino: kịch bản onboarding có mục tiêu');
}

// ---- 🏋️ Tạ = Stack (26.2) ----
{
  // bot giỏi: bấm khi lệch ≤ err px (đi qua chỗ trùng); err 0 = PERFECT hết
  const bot = (err) => { let prev = null; return (e) => { const c = e.cue(); if (c.rest > 0) { if (c.rest < REST_SKIP) { e.down('space'); e.up('space'); } return; } const d = c.mv.x - c.top.x; if (prev != null && Math.sign(prev) !== Math.sign(d + err * c.mv.dir) ) { e.down('space'); e.up('space'); prev = null; return; } prev = d + err * c.mv.dir; }; };
  var REST_SKIP = 7.5;
  for (const q0 of QUESTS.lift) {
    const q = { ...q0, type: 'lift' };
    const { acts, o } = opts({ auto: true }), e = play(stackE(q, o), 200);
    ok(e.res?.ok && e.done === 12 && e.perfect === 12 && e.res.stars === 3, `Stack ${q.name}: bot giỏi đủ 12 rep, 12 PERFECT, ★★★ (${e.res?.why})`);
    ok(e.t > 15 && e.t < 60, `Stack ${q.name}: lượt mất ${e.t.toFixed(0)} s (có 2 lần nghỉ 8 s)`);
    actsOk(acts, 'Stack');
    const lazy = play(stackE(q, opts().o), 200); ok(lazy.res?.ok === false || !lazy.res, `Stack ${q.name}: không bấm thì không đạt`);
  }
  const q = { ...QUESTS.lift[0], type: 'lift' };
  { const { acts, o } = opts(), e = stackE(q, o); for (let i = 0; i < 3; i++) { e.mv.x = RANGE; e.down('space'); e.up('space'); } ok(e.res && !e.res.ok && e.hearts === 0 && e.done === 0, `Stack: trượt hẳn 3 lần = rớt tạ (${e.res?.why})`); ok(acts.filter((a) => a === 'lift:drop').length === 3, 'Stack: mỗi lần rớt đĩa act lift:drop'); }
  { const e = stackE(q, opts().o); e.mv.x = 40; e.down('space'); e.up('space'); ok(e.done === 1 && e.stack[1].w === BASE - 40 && e.hearts === 3, `Stack: lệch 40 px thì đĩa sau hẹp còn ${e.stack[1].w}`); }
  { const e = stackE(q, opts().o); for (let i = 0; i < 3; i++) { e.mv.x = 30; e.down('space'); e.up('space'); e.restT = 0; } const w = e.mv.w; for (let i = 0; i < 3; i++) { e.mv.x = e.cue().top.x + 2; e.down('space'); e.up('space'); e.restT = 0; } ok(e.mv.w === Math.min(BASE, Math.round(w * 1.1)), `Stack: 3 PERFECT liền đĩa nở 10 % (${w} → ${e.mv.w})`); }
  { const { acts, o } = opts(), e = stackE(q, o); for (let i = 0; i < 3; i++) { e.mv.x = e.cue().top.x; e.down('space'); e.up('space'); } ok(acts.includes('lift:rep'), 'Stack: 3 PERFECT liền act lift:rep'); }
  { const e = stackE(q, opts().o); for (let i = 0; i < 4; i++) { e.mv.x = 0; e.down('space'); e.up('space'); } ok(e.restT > 7.9 && e.plates === 2, 'Stack: hết hiệp 4 rep nghỉ 8 s, thêm cặp đĩa 3D'); e.down('space'); e.up('space'); ok(e.restT === 0, 'Stack: Space bỏ nghỉ'); }
  ok(stackE({ ...q, blood: 1 }, opts().o).hearts === 1, 'Stack Khóc ra máu: 1 tim');
  { const e = stackE(liftOnb.lift_lift.qOf(q, 2), opts({ teach: true }).o); for (let i = 0; i < 4; i++) { e.mv.x = RANGE; e.down('space'); e.up('space'); } ok(e.hearts === 3 && !e.res, 'Stack onboarding thử: trượt không mất tim'); }
  { const e = play(stackE(liftOnb.lift_lift.qOf(q, 2), opts({ auto: true }).o), 30); ok(e.res?.ok && e.done === 2, 'Stack xem mẫu: tự đẩy 2 rep'); }
  { const e = play(stackE(q, opts().o), 200, bot(30)); ok(e.res?.ok === false, `Stack: bot lệch 30 px mỗi rep thì đĩa hẹp dần rồi rớt (${e.res?.why})`); }
}

// ---- 🚣 Máy chèo = Zig Zag (26.4) ----
{
  for (const q0 of QUESTS.row) {
    const q = { ...q0, type: 'row' };
    for (const tries of [0, 2]) {
      const { acts, o } = opts({ auto: true, tries }), e = play(zigE(q, o), 200);
      log(q.name, tries, e.res, e.t.toFixed(1), e.done, e.score);
      ok(e.res?.ok && e.m >= (q.dist || 600) && e.hearts === 3, `ZigZag ${q.name} lượt ${tries + 1}: bot giỏi chèo đủ ${q.dist || 600} m không chạm bờ (${e.res?.why})`);
      ok(e.t > 40 && e.t < 75, `ZigZag ${q.name}: ${q.dist || 600} m mất ${e.t.toFixed(0)} s (~60 s)`);
      ok(acts.includes('row:win'), 'ZigZag: về đích act row:win'); actsOk(acts, 'ZigZag');
    }
    const { acts, o } = opts(), lazy = play(zigE(q, o), 200);
    ok(lazy.res && !lazy.res.ok && lazy.hearts === 0, `ZigZag ${q.name}: không chèo thì chạm bờ hết 3 tim (${lazy.res?.why})`);
    ok(acts.filter((a) => a === 'row:ko').length === 3, 'ZigZag: mỗi lần chạm bờ act row:ko');
  }
  const q = { ...QUESTS.row[0], type: 'row' };
  ok(zigE({ ...q, blood: 1 }, opts().o).hearts === 1, 'ZigZag Khóc ra máu: 1 tim');
  { const a = zigE(q, opts().o).cue().hw, b = zigE(q, opts({ tries: 1 }).o).cue().hw, t = zigE(q, opts({ teach: true }).o).cue().hw; ok(b < a && t >= a * 2, `ZigZag: lượt sau sông hẹp hơn (${a} → ${b}), onboarding rộng gấp đôi (${t})`); }
  { const e = zigE(q, opts().o), d0 = e.dir; e.down('space'); e.up('space'); ok(e.dir === -d0 && e.done === 1, 'ZigZag: Space = đổi hướng'); }
  { const e = play(zigE(rowOnb.row_row.qOf(q, 2), opts({ teach: true }).o), 30); ok(e.hearts === 3, 'ZigZag onboarding thử: chạm bờ không mất tim'); }
  { const e = play(zigE(rowOnb.row_row.qOf(q, 3), opts({ auto: true }).o), 30); ok(e.done >= 3, `ZigZag xem mẫu: tự chèo ≥ 3 nhát (${e.done})`); }
  { const e = play(zigE(rowOnb.row_row.qOf(q, 2), opts({ auto: true }).o), 60); ok(e.res?.ok && e.m >= 50, 'ZigZag 50 m thật (bot): xong'); }
  { const qd = { ...QUESTS.row.find((x) => x.drum), type: 'row' }, sf = [], e = zigE(qd, { ...opts().o, sfx: (x) => sf.push(x) }); play(e, 3); ok(sf.filter((x) => x.startsWith('drum')).length >= 3, 'ZigZag thuyền rồng: có trống'); }
}

// ---- 🦵 Squat = Giữ lấy đà (26.3) ----
{
  const SQ = QUESTS.legs.filter((x) => x.seat[0] === 'squat');
  ok(SQ.length === 2, 'Squat: 2 dạng giá squat');
  for (const q0 of SQ) {
    const q = { ...q0, type: 'legs' };
    ok((legsMod.laneOf?.(q) || legsMod.lane)[1] === 250 && legsMod.make(q, opts().o).cue().ball !== undefined, `Squat ${q.name}: st/legs.js chọn bộ máy giữ lấy đà`);
    for (const tries of [0, 2]) {
      const { acts, o } = opts({ auto: true, tries }), e = play(chargeE(q, o), 200);
      log(q.name, tries, e.res, e.t.toFixed(1));
      ok(e.res?.ok && e.done >= 7 && e.tried === 10 && e.hearts === 3, `Squat ${q.name} lượt ${tries + 1}: bot giỏi nổ ≥ 7 / 10 (${e.res?.why})`);
      ok(e.t > 10 && e.t < 60, `Squat ${q.name}: lượt mất ${e.t.toFixed(0)} s`);
      ok(acts.includes('squat:pop'), 'Squat: đủ 7 bóng act squat:pop'); actsOk(acts, 'Squat');
    }
  }
  const q = { ...SQ[0], type: 'legs' };
  // giữ tới khi vạch vàng = độ cao bóng + lệch dh rồi thả
  const shoot = (e, dh) => { for (let i = 0; i < 600 && !(e.ball && e.wait <= 0 && e.air < 0); i++) e.step(DT); const h = e.ball.h; e.down('space'); while (jumpOf(e.d) < h + dh && e.d < 1) e.step(DT); e.up('space'); for (let i = 0; i < 60; i++) e.step(DT); };
  { const { acts, o } = opts(), e = chargeE(q, o); shoot(e, 0); ok(e.done === 1 && e.hearts === 3, 'Squat: thả đúng độ cao = BỤP'); shoot(e, -40); ok(e.done === 1 && e.hearts === 3 && e.tried === 2, 'Squat: thả sớm = hụt dưới, không mất tim'); shoot(e, 40); ok(e.hearts === 2 && acts.includes('squat:ko'), 'Squat: giữ quá = đụng trần −1 tim, act squat:ko'); }
  { const e = chargeE(q, opts().o); for (let i = 0; i < 600 && !(e.ball && e.wait <= 0); i++) e.step(DT); e.down('space'); for (let i = 0; i < 60 * 2.1; i++) e.step(DT); ok(!e.charging && e.tried === 1 && e.done === 0, 'Squat: giữ quá 2 s = mỏi đùi, tính trượt'); }
  { const e = chargeE(q, opts().o); for (let i = 0; i < 3; i++) shoot(e, 40); ok(e.res && !e.res.ok && e.hearts === 0, `Squat: đụng trần 3 lần = hết tim (${e.res?.why})`); }
  { const e = chargeE(q, opts().o); for (let i = 0; i < 4; i++) shoot(e, -45); ok(e.res && !e.res.ok, `Squat: hụt 4 bóng thì không còn đủ 7 / 10 (${e.res?.why})`); }
  ok(chargeE({ ...q, blood: 1 }, opts().o).hearts === 1, 'Squat Khóc ra máu: 1 tim');
  ok(chargeE(q, opts({ tries: 1 }).o).cue().tol < chargeE(q, opts({ teach: true }).o).cue().tol, 'Squat onboarding: bóng to (vùng trúng rộng hơn)');
  { const e = chargeE(legsMod.onb.legs_squat.qOf(q, 2), opts({ teach: true }).o); shoot(e, 50); shoot(e, -50); ok(e.hearts === 3 && e.tried === 0 && !e.res, 'Squat onboarding thử: trượt không mất tim, thử lại đúng bóng'); shoot(e, 0); ok(e.done === 1, 'Squat onboarding thử: nổ được'); }
  { const e = play(chargeE(legsMod.onb.legs_squat.qOf(q, 1), opts({ auto: true }).o), 30); ok(e.done >= 1, 'Squat xem mẫu: tự nổ 1 bóng'); }
}

// ---- 🦵 Đá đùi + máy đạp chân = Tâng cầu (26.5) ----
{
  const KQ = QUESTS.legs.filter((x) => x.seat[0] === 'legext' && x.mode !== 'kick' || x.seat[0] === 'legpress');
  ok(KQ.length === 2, 'Tâng cầu: máy đá đùi + máy đạp chân');
  for (const q0 of KQ) {
    const q = { ...q0, type: 'legs' }, two = q.seat[0] === 'legext';
    ok(legsMod.make(q, opts().o).cue().balls !== undefined, `Tâng cầu ${q.name}: st/legs.js chọn bộ máy tâng cầu`);
    for (const tries of [0, 2]) {
      const { acts, o } = opts({ auto: true, tries }), e = play(keepyE(q, o), 200);
      log(q.name, tries, e.res, e.t.toFixed(1));
      ok(e.res?.ok && e.done === 20 && e.hearts === 3, `Tâng cầu ${q.name} lượt ${tries + 1}: bot giỏi tâng đủ 20 cú (${e.res?.why})`);
      ok(e.t > 15 && e.t < 50, `Tâng cầu ${q.name}: lượt mất ${e.t.toFixed(0)} s`);
      ok(acts.includes('legs:combo'), 'Tâng cầu: chuỗi 10 act legs:combo'); actsOk(acts, 'Tâng cầu');
    }
    const { acts, o } = opts(), lazy = play(keepyE(q, o), 200);
    ok(lazy.res && !lazy.res.ok && lazy.hearts === 0, `Tâng cầu ${q.name}: không đá thì rơi cầu hết 3 tim (${lazy.res?.why})`);
    ok(acts.filter((a) => a === 'legs:ko').length === 3, 'Tâng cầu: mỗi lần rơi cầu act legs:ko');
    // phím: đá đùi chỉ ← →, đạp chân chỉ Space
    { const e = keepyE(q, opts().o); play(e, 0.7); const b = e.balls[0]; ok(two ? b.side === 'left' || b.side === 'right' : b.side === 'space', `Tâng cầu ${q.name}: cầu rơi ${two ? 'bên trái / phải' : 'giữa (Space)'}`); }
    if (two) {
      const e = keepyE(q, opts().o); play(e, 0.7); const b = e.balls[0]; while (e.t < b.tHit) e.step(DT); e.down(b.side === 'left' ? 'right' : 'left'); e.up('left'); e.up('right'); ok(b.lock && e.done === 0, 'Đá đùi: nhầm chân = hụt (khoá quả)');
      const e2 = keepyE(q, opts().o); e2.down('space'); ok(!e2.hold, 'Đá đùi: Space không dùng');
      let sides = '', bot = keepyE(q, opts({ auto: true }).o); play(bot, 200, (x) => { for (const bb of x.balls) if (!bb.seen) { bb.seen = 1; sides += bb.side[0]; } }); ok(!/llll|rrrr/.test(sides), `Đá đùi: không quá 3 lần liền một bên (${sides.slice(0, 24)}…)`); ok(/ll|rr/.test(sides) && sides.includes('l') && sides.includes('r'), 'Đá đùi: không luân phiên cứng');
    }
  }
  const q = { ...KQ[0], type: 'legs' };
  { const e = keepyE(q, opts().o); play(e, 0.7); const b = e.balls[0]; while (e.t < b.tHit - 0.5) e.step(DT); e.down(b.side); e.up(b.side); ok(b.lock && e.done === 0, 'Tâng cầu: bấm sớm quá = hụt (khoá quả)'); }
  { const e = keepyE(q, opts().o); play(e, 0.7); const b = e.balls[0]; while (e.t < b.tHit - 0.2) e.step(DT); e.down(b.side); e.up(b.side); ok(e.done === 1 && e.perfect === 0, 'Tâng cầu: sớm chút vẫn tính cú (không CHUẨN)'); }
  { const e = keepyE(q, opts().o); play(e, 0.7); const b = e.balls[0]; while (e.t < b.tHit) e.step(DT); e.down(b.side); e.up(b.side); ok(e.done === 1 && e.perfect === 1, 'Tâng cầu: đúng lúc vòng khép = CHUẨN'); }
  ok(keepyE({ ...q, blood: 1 }, opts().o).hearts === 1, 'Tâng cầu Khóc ra máu: 1 tim');
  { const e = play(keepyE(legsMod.onb.legs_legext.qOf(q, 3), opts({ teach: true }).o), 20); ok(e.hearts === 3 && !e.res, 'Tâng cầu onboarding thử: rơi cầu không mất tim'); }
  { const e = play(keepyE(legsMod.onb.legs_legext.qOf(q, 3), opts({ auto: true }).o), 30); ok(e.res?.ok && e.done === 3, 'Tâng cầu xem mẫu: tự tâng 3 cú'); }
  { const e = play(keepyE({ ...q, kicks: 20 }, opts({ auto: true, tries: 2, seed: 4 }).o), 200); ok(e.res?.ok, 'Tâng cầu lượt 3 (có lúc 2 quả): bot vẫn đạt'); }
  ok(!/bar\.js/.test(readFileSync(new URL('../src/gym/st/legs.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '')), 'st/legs.js không còn nạp thanh một dải');
}

console.log(`check-gym-mini: ${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
