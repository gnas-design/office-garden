// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm bộ máy S (bơi kiểu Audition, thiết kế gym; src/gym/engines/seq.js) bằng bot mô phỏng bước 1/60 s: node scripts/check-gym-swim.mjs
import { make, TURN_AT, BANK, KEYS, levelAt } from '../src/gym/engines/seq.js';
import { SWIM_KEYS } from '../src/gym/swimKeys.js';
import { QUESTS, questOf } from '../src/gym/quests.js';
import { playAct } from '../src/gym/swim.js';
import { boxTiming, boxPose, boxIdle, boxRemote, BOX_MOVES, BOX_ACT, BOX_SLOW, POWER_SLOW, STRIKE_SLOW as F, HIT_SLOW as HS } from '../src/gym/boxAnim.js';
import { WINDUP } from '../src/gym/engines/box.js';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('✗', msg); } };
const DT = 1 / 60;
// plan(cell, n) → { offB, wrong, skip, noSpace, shown (bấm theo hình ở ô đỏ) }
function play(q, plan = () => ({}), { hard = 1, clockShift = null, ghost = null, maxT = 400 } = {}) {
  const ev = {}, sfx = (n) => { ev[n] = (ev[n] || 0) + 1; }, coach = [], log = [];
  let clk = 0;
  const o = { hard, sfx, say: () => {}, ev: () => {}, warn: () => {}, coach: (k) => coach.push(k), music: (bpm) => log.push(['bpm', bpm]), lane: { x0: 0.9, x1: 23.1, x: 0.9 }, ghost,
    ...(clockShift != null ? { clock: () => clk - clockShift } : {}) };
  const e = make(q, o, (() => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })());
  let last = null, n = 0, p = {};
  while (!e.res && e.t < maxT) {
    clk += DT; e.step(DT);
    const c = e.cell;
    if (!c) continue;
    if (c !== last) { last = c; n++; p = plan(c, n) || {}; p.typed = false; log.push([c.kind, e.style(), c.kind === 'turn' ? c.tk : c.seq.length, Math.round((e.dir > 0 ? 23.1 - e.x : e.x - 0.9) * 10) / 10, c.reds, c.lv, e.done]); }
    const B = 60 / e.bpm();
    if (p.skip) continue;
    if (!p.typed && e.t > c.target - (c.bar - 0.5) * B) {
      p.typed = true;
      const want = e.cue().want;
      if (p.early) e.down('space'); // Space khi chưa gõ: bỏ qua
      if (p.wrong) { e.down(want[0]); e.down(want[1] === 'up' ? 'down' : 'up'); ok(e.cell === c && c.pos === 0 && c.wrong, 'sai phím: dãy về đầu, ô vẫn còn'); if (p.wrong === 'stop') continue; }
      for (let i = 0; i < want.length; i++) e.down(p.shown && c.reds?.includes(i) ? c.seq[i] : want[i]);
      continue;
    }
    if (!p.typed || p.noSpace || p.spaced || e.cell !== c) continue;
    if (c.kind === 'turn' && c.tk === 'deep') { if (!p.held && e.t >= c.target - B) { p.held = true; e.down('space'); } if (p.held && e.t >= c.target + (p.offB || 0) * B) { p.spaced = true; e.up('space'); } continue; }
    if (e.t >= c.target + (p.offB || 0) * B) { p.spaced = true; e.down('space'); }
  }
  return { e, ev, coach, log };
}
const swim = QUESTS.swim;
ok(swim.length === 8 && swim[7].eng === 'd', '8 dạng bơi, dạng 8 là nhảy cầu (bộ máy D)');
for (let d = 20000; d < 20016; d++) { const q = questOf({ type: 'swim', variant: 0 }, { dayNo: d, legDay: false }); ok(q.v === d % 8, `ngày ${d}: dạng ${d % 8}`); }
ok(questOf({ type: 'swim', variant: 1 }, { dayNo: 20003, legDay: true }).name === 'Ếch', 'Leg Day ép Ếch');
ok(questOf({ type: 'bike', variant: 2 }, { dayNo: 20003 }).v === 2, 'loại 3 dạng giữ variant của state.js'); ok(questOf({ type: 'run', variant: 2 }, { dayNo: 20003, legDay: true }).v === 1, 'Leg Day: chạy địa hình (dạng 1) dù chạy có 4 dạng');

for (const q of swim.filter((x) => x.eng === 's')) {
  const r = play(q), turns = r.log.filter((x) => x[0] === 'turn'), fin = r.log.find((x) => x[0] === 'finish');
  ok(r.e.res?.ok && r.e.res.stars === 3, `${q.name}: chơi chuẩn → Đạt ★★★ (${r.e.res?.why})`);
  ok(r.e.done === q.n && r.e.misses === 0, `${q.name}: đủ ${q.n} nhịp`);
  ok(fin && fin[2] === 2 && fin[4].join() === '1' && r.e.fin === 'perfect', `${q.name}: Finish CHỈ 2 phím (thường + ĐỎ bấm ngược), Perfect`);
  ok(turns.length >= 1, `${q.name}: có ô quay đầu (${turns.length})`);
  if (!q.legs) ok(turns.every((x) => x[3] <= TURN_AT + 0.05), `${q.name}: ô quay đầu mở khi còn ≤ 2,5 m tới vách (${turns.map((x) => x[3]).join(', ')})`);
  ok(r.e.t <= 150, `${q.name}: lượt chuẩn ${Math.round(r.e.t)} s (≤ 2,5 phút)`);
  ok(r.e.score > 100 * q.n && r.e.ratio > 0.9 && r.e.ratio <= 1, `${q.name}: điểm ${r.e.score}, ${Math.round(r.e.ratio * 100)} % tối đa (hạng S)`);
  if (q.sprint) ok(r.e.swimTime <= 47 && r.e.time <= 56, `${q.name}: nước rút ${r.e.swimTime.toFixed(1)} s tới nhịp cuối (★★★ ≤ 47), cả Finish ${r.e.time.toFixed(1)} s ≤ 56`);
  if (q.legs) {
    const styles = [...new Set(r.log.filter((x) => x[0] === 'swim').map((x) => x[1]))], want = [...new Set(q.legs.map((l) => l.style))];
    ok(want.every((s) => styles.includes(s)), `${q.name}: đổi kiểu theo đoạn (${styles.join(' → ')})`);
    const seqStyles = r.log.filter((x) => x[0] === 'swim').map((x) => x[1]); let changes = 0; for (let i = 1; i < seqStyles.length; i++) if (seqStyles[i] !== seqStyles[i - 1]) changes++;
    ok(changes === turns.length, `${q.name}: đổi kiểu chỉ sau ô quay đầu (${changes} lần / ${turns.length} lần quay)`);
    const bpms = r.log.filter((x) => x[0] === 'bpm').map((x) => x[1]); ok(bpms.length >= 2 && bpms[0] === q.legs[0].bpm, `${q.name}: nhạc đổi BPM theo đoạn (${bpms.join(' → ')})`);
  }
  // Miss ô quay đầu không tính fail.
  let r2 = play(q, (c) => (c.kind === 'turn' ? { skip: 1 } : {})); ok(r2.e.res?.ok && r2.e.misses === 0 && (r2.ev.miss || 0) >= 1, `${q.name}: miss ô quay đầu không tính vào số miss`);
  r2 = play(q, () => ({ wrong: 1, early: 1 })); ok(r2.e.res?.ok && r2.e.misses === 0 && r2.e.res.stars === 3, `${q.name}: bấm sai rồi gõ lại + Space sớm bỏ qua → không miss, ★★★`);
  // Bấm theo hình ở ô đỏ = sai, Finish trượt nhưng vẫn Đạt.
  r2 = play(q, (c) => (c.kind === 'finish' ? { shown: 1 } : {})); ok(r2.e.res?.ok && r2.e.fin === null, `${q.name}: bấm theo hình ô đỏ → Finish trượt, vẫn Đạt`);
  r2 = play(q, (c) => (c.kind === 'swim' ? { wrong: 'stop' } : {})); ok(!r2.e.res?.ok && r2.e.cramps === 2, `${q.name}: sai phím mà không gõ lại → hết giờ chuột rút, Fail`);
  r2 = play(q, (c) => (c.kind === 'swim' ? { skip: 1 } : {})); ok(!r2.e.res?.ok && r2.e.cramps === 2, `${q.name}: hết nhịp 2 lần → chuột rút, Fail`);
  r2 = play(q, (c) => (c.kind === 'swim' ? { noSpace: 1 } : {})); ok(!r2.e.res?.ok && r2.e.cramps === 0, `${q.name}: quên Space → đứng nước, Fail`);
  r2 = play(q, (c) => (c.kind === 'swim' ? { offB: 0.4 } : {})); ok(r2.e.res?.ok && r2.e.good === q.n && r2.e.perfect === 0, `${q.name}: lệch 0,4 phách → Tốt cả lượt`);
  r2 = play(q, (c) => (c.kind === 'swim' ? { offB: 0.6 } : {})); ok(!r2.e.res?.ok, `${q.name}: lệch 0,6 phách → Miss → Fail`);
  r2 = play(q, () => ({}), { clockShift: 0.37 }); ok(r2.e.res?.ok && r2.e.perfect === q.n, `${q.name}: có đồng hồ nhạc lệch gốc vẫn chấm đúng phách`);
  r2 = play(q, () => ({}), { hard: 1.2 }); ok(r2.e.res?.ok, `${q.name}: nấc 4 vẫn chơi được`);
  if (q.ghost) { r2 = play(q, (c, n) => (n === 2 ? { offB: 0.7 } : {}), { ghost: { time: 999 } }); ok(r2.e.ghostWin && r2.e.res.stars === 3, `${q.name}: thắng bóng ma +1 sao (1 miss ★★ → ★★★)`); ok(r2.e.trace.length > 30, `${q.name}: lưu vết 1 mẫu / giây cho bóng ma`); }
}
// Tin pos từ mạng có `act` lạ: không ném lỗi, không NaN; act thật vẫn diễn.
{
  const bone = () => ({ rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, position: { x: 0, y: 0, z: 0 } });
  const ch = () => { const c = { pelvis: bone(), spine: bone(), head: bone(), armL: { sh: bone(), el: bone() }, armR: { sh: bone(), el: bone() }, legL: { hip: bone(), knee: bone() }, legR: { hip: bone(), knee: bone() }, root: bone(), phase: 0, H: 0.98 }; return c; };
  const finite = (c) => JSON.stringify(c, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? 'NaN' : v)).indexOf('NaN') < 0;
  for (const act of ['constructor', '__proto__', 'turn:constructor', 'constructor:x', 'toString', 'turn:__proto__', 'fin:constructor', 'hasOwnProperty', 'turn:flip', 'fin:p', 'cramp', 'fly', 'back', 'frog', 'combo']) {
    const m = { ch: ch(), animT: 1.3, remoteAct: act }; let err = null, bub = 0;
    try { for (let t = 0; t < 3; t += 1 / 30) playAct(m, 100 + t, () => bub++); } catch (e) { err = e; }
    ok(!err && finite(m.ch), `act '${act}': không lỗi, không NaN${err ? ` (${err.message})` : ''}`);
  }
}
// Boxing v3 (13.6b, src/gym/boxAnim.js): mốc thời gian, mọi đòn × biến thể × kết quả không NaN, act từ mạng chỉ box:ko / box:combo.
{
  const q = () => ({ x: 0, y: 0, z: 0, w: 1, set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; } });
  const bone = () => ({ rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, position: { x: 0, y: 0, z: 0 }, quaternion: q() });
  const ch = () => ({ pelvis: bone(), spine: bone(), head: bone(), armL: { sh: bone(), el: bone() }, armR: { sh: bone(), el: bone() }, legL: { hip: bone(), knee: bone() }, legR: { hip: bone(), knee: bone() }, root: bone(), phase: 0, H: 0.98 });
  const finite = (c) => JSON.stringify(c, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? 'NaN' : v)).indexOf('NaN') < 0;
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  // 01/11 tối (boxing v5, chủ sản phẩm "vẫn nhanh"): mọi pha đòn thường × STRIKE_SLOW 1,8 (đà theo + hồi còn × BOX_SLOW 1,7), khựng × HIT_SLOW 1,5, đòn mạnh × POWER_SLOW 2,55.
  const j = boxTiming('jab', 'A', 'perfect'), cr = boxTiming('cross', 'A', 'good'), hk = boxTiming('hook'), up = boxTiming('upper', 'A', 'perfect'), K = BOX_SLOW, PS = POWER_SLOW;
  ok(K === 1.7 && F === 1.8 && HS === 1.5 && PS === 2.55, `chậm ( + 01/11 tối): mọi pha ×${F}, hồi thêm ×${K}, khựng ×${HS}, đòn mạnh ×${PS}`);
  ok(near(j.wind, 0.06 * F) && near(j.impactAt, 0.13 * F) && near(j.hit, 0.07 * HS) && near(j.dur, 0.13 * F + 0.07 * HS + 0.12 * K * F), `jab 60 / 70 / 70 / 120 ms × chậm (${JSON.stringify(j)})`);
  ok(near(cr.impactAt, 0.18 * F) && near(cr.hit, 0.06 * HS) && near(cr.dur, 0.18 * F + 0.06 * HS + 0.27 * K * F), 'cross 100 / 80 / Tốt 60 / 270 ms × chậm');
  ok(near(hk.impactAt, 0.2 * F) && near(hk.hit, 0.07 * HS) && near(up.impactAt, 0.21 * F) && near(up.hit, 0.09 * HS), 'hook 110 / 90 / 70, uppercut 120 / 90 / Perfect 90 × chậm');
  const j240 = boxTiming('jab', 'A', 'perfect', 240); ok(near(j240.wind, 0.03 * F) && near(j240.hit, 0.07 * HS), '240 BPM: nén lấy đà / vung theo nhịp, khựng không nén');
  // (Bộ máy nốt rơi v2 engines/box.js không còn dùng từ boxing v5: không khớp lấy đà với clip nữa.)
  ok(boxTiming('jab', 'C').impacts.length === 2 && boxTiming('upper', 'C').impacts.length === 2, 'biến thể C jab đôi / thượng đôi có 2 mốc va chạm');
  ok(boxTiming('jab', 'A', 'miss').hit === 0 && boxTiming('jab', 'A', 'miss').dur > j.dur - 0.07, 'hụt: không giữ khung, thêm loạng choạng');
  ok(near(boxTiming('super').wind, 0.3 * PS) && near(boxTiming('super').impactAt, 0.45 * PS), 'SIÊU CÚ ĐẤM: lấy đà 300 ms, lao 150 ms rồi va chạm (× chậm)');
  let bad = 0;
  for (const mv of BOX_MOVES) for (const v of ['A', 'B', 'C']) for (const r of ['good', 'perfect', 'miss']) {
    const c = ch(), tm = boxTiming(mv, v, r); if (!tm) { bad++; continue; }
    try { for (let t = 0; t <= tm.dur + 0.05; t += 1 / 60) boxPose(c, { move: mv, variant: v, result: r, tm, bump: 0.1 }, t, t); } catch (e) { bad++; console.log(mv, v, r, e.message); }
    if (!finite(c)) bad++;
  }
  ok(!bad, `${BOX_MOVES.length} đòn × 3 biến thể × 3 kết quả: không lỗi, không NaN`);
  { const c = ch(); for (let t = 0; t < 3; t += 1 / 60) boxIdle(c, t, 120); ok(finite(c), 'nhún / thở giữa cụm không NaN'); }
  { let up = 0; // không đòn nào nhảy rời sàn (hông không cao hơn tư thế đứng)
    for (const mv of BOX_MOVES) for (const v of ['A', 'B', 'C']) for (const r of ['good', 'perfect', 'miss']) { const tm = boxTiming(mv, v, r); if (!tm) continue; for (let t = 0; t <= tm.dur; t += 1 / 120) { const c = ch(); boxPose(c, { move: mv, variant: v, result: r, tm }, t, t); up = Math.max(up, c.pelvis.position.y); } }
    const c = ch(); for (let t = 0; t < 3; t += 1 / 60) { c.pelvis.position.y = 0; boxIdle(c, t, 120); up = Math.max(up, c.pelvis.position.y); }
    ok(up <= 1e-9, `boxing: chân không rời sàn ở mọi đòn / nhún (hông cao nhất +${up.toFixed(3)} m)`); }
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), re = new RegExp(main.match(/const ACT_OK = \/(.+)\/;/)[1]);
  ok(re.test('box:ko') && re.test('box:combo') && !re.test('box:constructor') && !re.test('box:') && !re.test('box:super'), 'ACT_OK (main.js) nhận box:ko / box:combo, chặn act box lạ');
  for (const act of ['box:ko', 'box:combo', 'constructor', '__proto__', 'box:constructor', 'box:__proto__', 'box:toString', 'toString', 'box:hasOwnProperty', 'turn:flip', null, 42]) {
    const m = { ch: ch(), remoteAct: act }; let err = null;
    try { for (let t = 0; t < 2; t += 1 / 30) boxRemote(m, 50 + t); } catch (e) { err = e; }
    const played = Object.hasOwn(BOX_ACT, act);
    ok(!err && finite(m.ch) && (played ? m.boxSeen === act : m.boxClip == null), `boxRemote act '${act}': ${played ? 'diễn đòn mạnh' : 'bỏ qua'}, không lỗi / NaN${err ? ` (${err.message})` : ''}`);
  }
}
// mọi kiểu bơi, mỗi nhịp bốc ngẫu nhiên 6–9 phím (ô quay đầu / Finish giữ nguyên).
for (const q of swim.filter((x) => x.eng === 's')) {
  for (const seed of [1, 2, 3]) {
    const e = make(q, { hard: 1.2, sfx: () => {}, say: () => {}, ev: () => {}, warn: () => {}, coach: () => {}, music: () => {}, lane: { x0: 0.9, x1: 23.1, x: 0.9 } }, (() => { let r = seed * 7; return () => ((r = (r * 16807) % 2147483647) / 2147483647); })());
    const lens = new Set(); let last = null;
    while (!e.res && e.t < 200) { e.step(1 / 60); const c = e.cell; if (c && c !== last) { last = c; if (c.kind === 'swim') lens.add(c.seq.length); if (c.kind === 'finish') ok(c.seq.length === 2 && c.reds.join() === '1', 'Finish 2 phím, phím 2 đỏ'); } if (c && c.kind !== 'finish') for (const k of e.cue().want) e.down(k); if (c && c.pos >= c.seq.length && e.t >= c.target) e.down('space'); }
    ok(lens.size && [...lens].every((n) => n >= 6 && n <= 9), `${q.name}: dãy phím luôn 6–9 (${[...lens].sort().join(', ')})`);
  }
}
// ---- Kho 100 bộ phím ("khó hơn"): hợp lệ, không trùng, 6–9 phím, 20 bộ / mức, ô đỏ theo mức; phân bố đỏ theo tiến độ lượt ----
{
  ok(BANK.length === 100, `kho đúng 100 bộ (${BANK.length})`);
  ok(new Set(SWIM_KEYS.split(',').map((w) => w.replace(/^\d[pt]?/, ''))).size === 100, 'không trùng bộ (cả chữ hoa / thường)');
  ok(BANK.every((b) => b.seq.length >= 6 && b.seq.length <= 9 && b.seq.every((k) => KEYS.includes(k))), 'mỗi bộ 6–9 phím, chỉ ← ↑ → ↓');
  const RED = { 1: 0, 2: 1, 3: 1, 4: 2, 5: 3 };
  for (const lv of [1, 2, 3, 4, 5]) { const L = BANK.filter((b) => b.lv === lv); ok(L.length === 20 && L.every((b) => b.reds.length === RED[lv]), `mức ${lv}: 20 bộ, ${RED[lv]} ô đỏ mỗi bộ`); ok(L.some((b) => b.kind === 'p') && L.some((b) => b.kind === 't'), `mức ${lv}: có bộ cặp (Ếch) và cụm 3 (Bướm)`); }
  ok(BANK.every((b) => b.reds.every((i, j) => i > 0 && i < b.seq.length && (!j || i - b.reds[j - 1] > 1))), 'ô đỏ không ở ô đầu, không hai ô đỏ liền nhau, trần 3');
  ok(BANK.filter((b) => b.lv === 1).every((b) => new Set(b.seq).size <= 3 && b.seq.length <= 7) && BANK.filter((b) => b.lv >= 3).every((b) => new Set(b.seq).size === 4 && b.seq.length >= 8), 'mức 1 dễ (≤ 3 hướng, ≤ 7 phím), mức 3+ đủ 4 hướng, 8–9 phím');
  ok(levelAt(0, 1, 0) === 1 && levelAt(0, 1, 0.99) <= 2 && levelAt(1, 1, 0) >= 4 && levelAt(1, 1.2, 0.99) === 5, 'mức theo tiến độ: đầu 1–2, cuối 4–5 (trần 5)');
  // Bot giỏi nhiều hạt giống: số ô đỏ theo phần lượt (đầu 0–1, giữa 1–2, cuối 2–3).
  const buckets = [[], [], []];
  for (const q of swim.filter((x) => x.eng === 's')) for (const seed of [1, 2, 3, 4]) {
    const e = make(q, { hard: 1, sfx: () => {}, say: () => {}, ev: () => {}, warn: () => {}, coach: () => {}, music: () => {}, lane: { x0: 0.9, x1: 23.1, x: 0.9 } }, (() => { let r = seed * 13; return () => ((r = (r * 16807) % 2147483647) / 2147483647); })());
    let last = null;
    while (!e.res && e.t < 200) { e.step(1 / 60); const c = e.cell; if (c && c !== last) { last = c; if (c.kind === 'swim') { const p = e.done / Math.max(1, q.n - 1); const bk = p < 0.25 ? 0 : p >= 0.33 && p <= 0.66 ? 1 : p >= 0.75 ? 2 : -1; if (bk >= 0) buckets[bk].push(c.reds.length); } } if (c) for (const k of e.cue().want) e.down(k); if (c && c.pos >= c.seq.length) { if (c.kind === 'turn' && c.tk === 'deep') { if (e.t >= c.target - e.cue().beat) e.down('space'); if (e.t >= c.target) e.up('space'); } else if (e.t >= c.target) e.down('space'); } }
    ok(e.res?.ok, `${q.name} hạt ${seed}: bot gõ đúng (kể cả ô đỏ ngược) vẫn Đạt (${e.res?.why})`);
  }
  const rng = (a) => `${Math.min(...a)}–${Math.max(...a)} (tb ${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2)})`;
  ok(buckets[0].every((n) => n <= 1), `đầu lượt (< ¼) 0–1 ô đỏ: ${rng(buckets[0])}`);
  ok(buckets[1].every((n) => n >= 1 && n <= 2), `giữa lượt (⅓–⅔) 1–2 ô đỏ: ${rng(buckets[1])}`);
  ok(buckets[2].every((n) => n >= 2 && n <= 3), `cuối lượt (≥ ¾) 2–3 ô đỏ: ${rng(buckets[2])}`);
  console.log(`  phân bố ô đỏ / nhịp: đầu ${rng(buckets[0])} · giữa ${rng(buckets[1])} · cuối ${rng(buckets[2])}`);
}
console.log(`${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
