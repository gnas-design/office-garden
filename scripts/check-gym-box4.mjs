// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm Boxing v5 "một hàng phím" (thiết kế gym) bằng bot mô phỏng bước 1/60 s, không DOM: node scripts/check-gym-box4.mjs [-v]
// 6 dạng bot giỏi Đạt; độ dài dãy theo vòng; chậm = GREAT (không MISS vì chậm); vòng đạt khi sai ≤ 2; không choáng; ô đè thả sớm = sai, đè lại;
// né chậm quá 1 nhịp = bị đẩy (sai); boss hết máu = K.O.; onboarding (teach chờ, auto tự diễn, không act); act box:c:<ô giữa> đúng luật relay,
// đúng 1 act / vòng, vòng sau khác vòng trước; act lạ / độc hại bị chặn ở main.js ACT_OK, boxAct.decode và boxRemote (không lỗi, không diễn).
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
// 'three' chỉ có qua CDN ở trình duyệt: ca xếp hàng đòn (anim.js) dùng bản giả tối thiểu (pool hạt không vẽ gì).
const THREE_STUB = `class V{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}set(x,y,z){this.x=x;this.y=y;this.z=z;return this}setScalar(v){return this.set(v,v,v)}copy(v){return this.set(v.x,v.y,v.z)}add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this}multiplyScalar(k){this.x*=k;this.y*=k;this.z*=k;return this}clone(){return new V(this.x,this.y,this.z)}}
export const Vector3=V;export class Color{set(){return this}}export class Matrix4{compose(){return this}}export class Quaternion{}export class IcosahedronGeometry{dispose(){}}export class MeshBasicMaterial{dispose(){}}
export class InstancedMesh{constructor(g,m){this.geometry=g;this.material=m;this.count=0;this.userData={};this.instanceMatrix={setUsage(){}}}setColorAt(){}setMatrixAt(){}}export const DynamicDrawUsage=0;`;
registerHooks({ resolve(s, c, next) { if (s === 'three') return { url: 'data:text/javascript,' + encodeURIComponent(THREE_STUB), shortCircuit: true }; return next(s, c); } });
import { make, STEP, HIT, PERF_T, HOLD_T } from '../src/gym/engines/box4.js';
import { ACT_RE, encode, decode } from '../src/gym/boxAct.js';
import { boxRemote, BOX_MOVES, boxTiming, boxPose, boxCut, STRIKE_SLOW, HIT_SLOW, POWER_SLOW, OTHER_SLOW } from '../src/gym/boxAnim.js';
import { QUESTS } from '../src/gym/quests.js';
import { ONB, onbFor } from '../src/gym/onboarding.js';

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('✗', msg); } };
const DT = 1 / 60, log = (...a) => { if (process.argv.includes('-v')) console.log(...a); };
const RELAY_RE = /^[a-z:]{1,12}$/; // relay/src/index.js ACT_RE (không đổi)

// react: giây từ lúc ô sáng tới lúc bấm; wrongPer: số lần gõ nhầm trước mỗi ô (một vòng đầu nếu wrongRounds); early: thả ô đè sớm 1 lần mỗi ô đè.
function play(q, { react = 0.25, wrongPer = 0, wrongMax = 99, early = false, seed = 1, ghost = null, bossMul = 1, maxT = 200, opts = {}, idle = false } = {}) {
  const acts = [], ev = {}, rows = [], inc = (k) => { ev[k] = (ev[k] || 0) + 1; };
  const o = { hard: 1, seed, ghost, bossMul, sfx: () => {}, say: () => {}, warn: () => inc('warn'), ev: (n) => inc(`ev:${n}`), fx: (k, v) => { inc(k); if (k === 'move') { inc(`m:${v.ev}`); if (v.ev === 'act') acts.push(v.act); } }, ...opts };
  const e = make(q, o);
  let holdUntil = 0, holdK = null, lastRow = null, wrongDone = new Map(), earlyDone = new Set(), roundWrong = 0;
  while (!e.res && e.t < maxT) {
    e.step(DT);
    const c = e.cue(); if (idle || c.phase !== 'play' || !c.cur) continue;
    if (c.row !== lastRow) { lastRow = c.row; rows.push(c.row.map((x) => ({ k: x.k, beats: x.beats, dodge: x.dodge }))); roundWrong = 0; }
    if (holdK) { if (e.t >= holdUntil) { e.up(holdK); holdK = null; } continue; }
    const x = c.cur; if (e.t - x.t0 < react || e.t - x.err < 0.25) continue;
    const id = `${e.i}:${c.idx}`, nW = wrongDone.get(id) || 0;
    if (nW < wrongPer && roundWrong < wrongMax) { wrongDone.set(id, nW + 1); roundWrong++; const w = x.k === 'h' ? 'j' : 'h'; e.down(w); e.up(w); continue; }
    e.down(x.k);
    if (x.hold) { holdK = x.k; holdUntil = e.t + (early && !earlyDone.has(id) ? (earlyDone.add(id), x.hold * 0.4) : x.hold + 0.05); } else e.up(x.k);
  }
  return { e, acts, ev, rows };
}

const B = QUESTS.box;
ok(B.length === 6, 'Boxing vẫn 6 dạng (xoay mod 6)');
for (const q of B) {
  const g = play(q, { ghost: q.mode === 'ghost' ? { score: 3000, dur: 60 } : null });
  const st = g.e.stats();
  log(q.name, g.e.res, g.e.t.toFixed(1), st, g.acts, g.ev);
  ok(g.e.res?.ok, `${q.name}: bot giỏi Đạt (${g.e.res?.why})`);
  if (q.mode !== 'boss') {
    ok(g.e.t >= 35 && g.e.t <= 95, `${q.name}: 10 vòng dài 35–95 s (bot nhanh ${g.e.t.toFixed(1)} s; người thật ~60–75 s)`);
    ok(g.e.hist.length === 10 && g.e.hist.every((h) => h === 'ok'), `${q.name}: 10 / 10 vòng đạt`);
    ok(g.rows.length === 10, `${q.name}: 10 dãy`);
    const lenOk = g.rows.every((r, i) => (i < 3 ? r.length === 4 : i < 7 ? r.length === 5 || r.length === 6 : r.length === 7 || r.length === 8));
    ok(lenOk, `${q.name}: độ dài dãy 4 / 5–6 / 7–8 (${g.rows.map((r) => r.length).join(',')})`);
    ok(g.rows.every((r) => STEP.includes(r[0].k) && r.at(-1).k === 'space' && r.slice(1, -1).every((x) => x.k !== 'space')), `${q.name}: ô đầu W A S D, ô cuối SPACE`);
    ok(g.rows.every((r) => r.every((x) => !x.beats || HIT.includes(x.k))), `${q.name}: ô đè chỉ ở H / J / K`);
    ok(g.rows.every((r, i) => { const h = r.filter((x) => x.beats).length; return i < 3 ? h === 1 : i < 7 ? h >= 1 && h <= 2 : h === 2; }), `${q.name}: số ô đè 1 / 1–2 / 2`);
    ok(g.rows.every((r, i) => (i < 3 ? !r.some((x) => x.dodge) : r.some((x) => x.dodge))), `${q.name}: né từ vòng 4`);
    ok(g.rows.every((r) => r.every((x) => !x.dodge || STEP.includes(x.k))), `${q.name}: ô né là W A S D`);
  }
  ok(st.perfect > 30 && st.great === 0 && st.wrongs === 0, `${q.name}: bấm nhanh = toàn PERFECT (${st.perfect}/${st.great}/${st.wrongs})`);
  ok(g.e.mult === 2, `${q.name}: hệ số lên ×2 (${g.e.mult})`);
  const combos = g.acts.filter((a) => a.startsWith('box:c:'));
  ok(combos.length === g.e.done && g.acts.length === g.e.done, `${q.name}: đúng 1 act mỗi vòng (${g.acts.length} / ${g.e.done} vòng)`);
  ok(g.acts.every((a) => RELAY_RE.test(a) && a.length <= 12), `${q.name}: mọi act đúng luật relay ≤ 12 ký tự a–z:`);
  ok(combos.every((a) => ACT_RE.test(a)), `${q.name}: act đúng mẫu box:c:[hjkyuiwasd]{1,6}`);
  ok(combos.every((a, i) => i === 0 || a !== combos[i - 1]), `${q.name}: dãy vòng sau khác vòng trước`);
  if (q.mode !== 'boss') ok(combos.every((a, i) => a === encode(g.rows[i].slice(1, -1).map((x) => ({ k: x.k, hold: x.beats }))) ), `${q.name}: act = ô giữa của dãy (bỏ ô bước + SPACE)`);
}
const base = B[0];
// ---- Chậm = GREAT, không MISS ----
{ const s = play(base, { react: 0.95, seed: 2 }); const st = s.e.stats(); ok(s.e.res?.ok && st.perfect === 0 && st.great > 30 && st.wrongs === 0, `bấm chậm 0,95 s: toàn GREAT, vẫn Đạt (${s.e.res?.why})`); ok(s.e.mult === 1, 'GREAT không tăng hệ số'); }
{ const s = play(base, { react: PERF_T - 0.05, seed: 2 }); ok(s.e.stats().great === 0, `bấm trong ${PERF_T} s = PERFECT`); }
// ---- Sai ≤ 2 / vòng vẫn đạt; sai 3 = vòng không đạt; không choáng ----
{ const s = play(base, { wrongPer: 1, wrongMax: 2, seed: 3 }); ok(s.e.res?.ok && s.e.hist.every((h) => h === 'ok'), `sai 2 lần mỗi vòng (gõ lại đúng ô): mọi vòng vẫn đạt (${s.e.res?.why})`); ok(s.ev['m:wrong'] === 20, `mỗi lần sai một sự kiện wrong (${s.ev['m:wrong']})`); }
{ const s = play(base, { wrongPer: 1, wrongMax: 3, seed: 3 }); ok(s.e.res && !s.e.res.ok && s.e.hist.length === 10 && s.e.hist.every((h) => h === 'bad'), `sai 3 lần mỗi vòng: vòng không đạt, vẫn đánh đủ 10 vòng (không choáng) → Fail (${s.e.res?.why})`); ok(!s.ev['ev:stun'] && !s.ev.warn, 'không còn choáng / nhắc choáng'); }
{ const s = play(base, { wrongPer: 1, seed: 4 }); ok(s.e.res && !s.e.res.ok, 'sai mỗi ô: Fail'); }
// ---- Ô đè thả sớm = sai, đè lại ----
{ const s = play(base, { early: true, seed: 5 }); const st = s.e.stats(); ok(st.wrongs >= 10 && s.e.res, `thả sớm ô đè: tính sai, đè lại được (${st.wrongs} sai, ${s.e.res?.why})`); }
// ---- Né chậm quá 1 nhịp: bị đẩy (sai), gõ lại được ----
{ const s = play(base, { react: 1.35, seed: 6 }); ok(s.ev['m:hurt'] >= 7 && s.e.res, `né chậm 1,35 s (> 2 nhịp): bị bao đẩy (${s.ev['m:hurt']} lần), vẫn chơi tiếp (${s.e.res?.why})`); }
// ---- Không bấm: không tự thua, không lỗi ----
{ const s = play(base, { idle: true, maxT: 60 }); ok(!s.e.res && s.e.t >= 59.9 && s.e.idx === 0, 'không bấm 60 s: ô đầu vẫn chờ (không MISS vì chậm, không choáng)'); }
// ---- Boss ----
{ const bq = B.find((q) => q.mode === 'boss'), g = play(bq, { seed: 7 }); ok(g.e.res?.ok && g.e.hp === 0 && g.e.ko && g.e.done < 10, `Boss: bot giỏi đánh hết máu, K.O. sớm (${g.e.res?.why})`); const h = play(bq, { seed: 7, bossMul: 1.5 }); ok(h.e.res?.ok, `Boss thứ Sáu ×1,5: vẫn qua được (${h.e.res?.why})`); }
// ---- Onboarding ----
{
  const ob = onbFor({ ...base, type: 'box' }, 'box'); ok(ob && ob.key === 'box_box' && ONB.box_box.quick && ONB.box_box.bare, 'kịch bản onboarding box_box (cờ gymOnb:box_box), 2 bước, không chữ');
  const acts = []; const o = { hard: 1, seed: 1, onb: true, fx: (k, v) => { if (v?.ev === 'act') acts.push(v.act); } };
  const a = make({ ...base, rounds: 1 }, { ...o, auto: true });
  ok(a.onbKind === 'demo', 'auto: onbKind demo');
  for (let i = 0; i < 60 * 12 && !a.done; i++) a.step(DT);
  ok(a.done === 1 && a.hist[0] === 'ok', `xem mẫu: tự chơi trọn A H J K━━ SPACE (${a.t.toFixed(1)} s)`);
  ok(a.t <= 8, `xem mẫu ~6 s (${a.t.toFixed(1)} s)`);
  const t = make({ ...base, rounds: 1 }, { ...o, teach: true });
  ok(t.onbKind === 'try' && t.cue().row === null, 'teach: onbKind try');
  for (let i = 0; i < 600; i++) t.step(DT);
  ok(t.cue().row.map((x) => x.k + (x.beats || '')).join(' ') === 'h j k3 space', `thử: vòng ngắn H J K━━━ SPACE (${t.cue().row.map((x) => x.k + (x.beats || '')).join(' ')})`);
  ok(t.cue().idx === 0 && t.done === 0, 'thử: 10 s không bấm vẫn chờ');
  t.down('j'); ok(t.cue().idx === 0 && /H/.test(t.teachSt().msg || ''), 'thử: nhầm phím → ô đỏ, chờ');
  for (let i = 0; i < 20; i++) t.step(DT);
  t.down('h'); t.up('h'); t.down('j'); t.up('j'); ok(t.teachSt().st === 'strong', 'thử: H J → ô đè K');
  t.down('k'); for (let i = 0; i < 20; i++) t.step(DT); t.up('k'); ok(t.cue().idx === 2 && t.teachSt().st === 'strong', 'thử: thả sớm → đè lại');
  t.down('k'); for (let i = 0; i < 60; i++) t.step(DT); ok(t.fill === 1 && t.teachSt().st === 'hold', 'thử: đè, xanh chạy hết'); t.up('k');
  t.down(' '); ok(t.cue().idx === 3, 'phím lạ không tính'); t.down('space');
  for (let i = 0; i < 120; i++) t.step(DT); ok(t.done === 1 && !t.res, 'thử: xong SPACE → hết vòng, không kết quả');
  ok(acts.length === 0, 'onboarding: 0 act relay');
}
// ---- Mã hoá act + act lạ / độc hại ----
{
  const cells = [{ k: 'h' }, { k: 'j', hold: 0.5 }, { k: 's' }, { k: 'k', hold: 0.9 }, { k: 'a' }, { k: 'h' }, { k: 'j' }];
  const a = encode(cells); ok(a === 'box:c:husiah', `mã hoá chữ thường, đòn mạnh y u i, cắt 6 ô (${a})`);
  ok(JSON.stringify(decode('box:c:hyws')) === JSON.stringify([{ k: 'h', strong: false }, { k: 'h', strong: true }, { k: 'w', dodge: true }, { k: 's', dodge: true }]), 'giải mã đòn / đòn mạnh / né');
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), line = src.split('\n').find((l) => l.startsWith('const ACT_OK = '));
  const ACT_OK = new Function(`return ${line.slice('const ACT_OK = '.length).split(';')[0]}`)();
  ok(line.includes('box:c:[hjkyuiwasd]{1,6}'), 'main.js ACT_OK có đúng mẫu box:c:[hjkyuiwasd]{1,6} (khớp boxAct.ACT_RE)');
  for (const good of ['box:c:hj', 'box:c:husiah', 'box:ko', 'box:combo', 'free', 'turn:flip']) ok(ACT_OK.test(good), `ACT_OK nhận ${good}`);
  const EVIL = ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'box:c:', 'box:c:hjkyuiw', 'box:c:HJK', 'box:c:xyz', 'box:c:qer', 'box:c:space', 'box:c:constructor', 'box:c:__proto__', 'box:c:h j', 'box:c:hj\n', 'box:cc:hj', 'box:c:hj:', 'box:', 'box:c', 'box:kok', 'box:c:toString', 'box:c:valueOf', 'box:c:hjyuqwer'];
  for (const bad of EVIL) { ok(!ACT_OK.test(bad), `ACT_OK chặn ${JSON.stringify(bad)}`); ok(decode(bad) === null, `decode chặn ${JSON.stringify(bad)}`); }
  for (const bad of [null, undefined, 123, {}, [], { toString: () => 'box:c:hj' }]) ok(decode(bad) === null, `decode chặn kiểu ${typeof bad}`);
  const J = () => ({ rotation: { x: 0, y: 0, z: 0, set() {} }, position: { x: 0, y: 0, z: 0 } });
  const limb = () => ({ hip: J(), knee: J(), sh: J(), el: J() });
  const ch = { pelvis: J(), spine: J(), head: J(), legL: limb(), legR: limb(), armL: limb(), armR: limb() };
  const m = { ch }; let threw = false;
  try { for (const bad of [...EVIL, null, 42, {}]) { m.remoteAct = bad; boxRemote(m, 1); ok(!m.boxClip && !m.boxQ, `boxRemote bỏ qua ${JSON.stringify(bad)}`); } } catch (er) { threw = er; }
  ok(!threw, `boxRemote không lỗi với act lạ (${threw})`);
  m.remoteAct = 'box:c:hiws'; const moves = []; let tt = 2; threw = false;
  try { for (let i = 0; i < 600; i++) { tt += DT; boxRemote(m, tt); if (m.boxClip && moves.at(-1) !== m.boxClip) moves.push(m.boxClip); } } catch (er) { threw = er; }
  const seq = moves.map((c) => c.move + c.variant).join();
  ok(!threw && seq === 'jabA,kickC,dodgeA,dodgeB,upperA', `boxRemote diễn jab, đá mạnh, né W, né lùi S, uppercut kết (${seq}${threw ? ` lỗi ${threw}` : ''})`);
  ok(Number.isFinite(ch.legR.hip.rotation.x) && Number.isFinite(ch.pelvis.position.z), 'khung không NaN');
  ok(BOX_MOVES.includes('kick') && boxTiming('kick').impactAt > 0 && HOLD_T[2] === 0.5 && HOLD_T[3] === 0.9, 'clip đá + ô đè 0,5 / 0,9 s');
}
// ---- Không nhảy / không bật lùi: mọi clip boxing giữ một chân trên sàn, hông không nhấc ----
// Khung giả + động học thuận phẳng: chân đùi 0,45 m + cẳng 0,45 m; góc đùi = −hip.x, góc cẳng = −hip.x − knee.x; bàn chân y = hông + Δ.
{
  const J = () => ({ rotation: { x: 0, y: 0, z: 0, set(a, b, c) { this.x = a; this.y = b; this.z = c; } }, position: { x: 0, y: 0, z: 0 } });
  const limb = () => ({ hip: J(), knee: J(), sh: J(), el: J() });
  const mk = () => ({ pelvis: J(), spine: J(), head: J(), legL: limb(), legR: limb(), armL: limb(), armR: limb() });
  const foot = (c, l) => c.pelvis.position.y - 0.45 * Math.cos(-l.hip.rotation.x) - 0.45 * Math.cos(-l.hip.rotation.x - l.knee.rotation.x);
  const GROUND = -0.9, TOL = 0.03;
  const check = (c) => ({ lift: c.pelvis.position.y, low: Math.min(foot(c, c.legL), foot(c, c.legR)) - GROUND, back: c.pelvis.position.z });
  let worst = { lift: -9, low: -9, back: 9 }, bad = [];
  for (const move of BOX_MOVES) for (const variant of ['A', 'B', 'C', 'R']) for (const result of ['good', 'perfect', 'miss']) {
    const tm = boxTiming(move, variant, result, 100); if (!tm) continue;
    for (let t = 0; t <= tm.dur + 0.001; t += 1 / 120) {
      const c = mk(); boxPose(c, { move, variant, result, tm }, t, t); const k = check(c);
      worst = { lift: Math.max(worst.lift, k.lift), low: Math.max(worst.low, k.low), back: Math.min(worst.back, k.back) };
      if (k.lift > 0.01 || k.low > TOL || k.back < -0.12) { bad.push(`${move}${variant}/${result}@${t.toFixed(2)} hông ${k.lift.toFixed(3)} chân thấp nhất +${k.low.toFixed(3)} lùi ${k.back.toFixed(2)}`); break; }
    }
  }
  ok(!bad.length, `mọi clip boxing: hông không nhấc (≤ 1 cm), ít nhất một bàn chân trên sàn (≤ 3 cm), hông không bật lùi quá 12 cm (${bad.slice(0, 4).join(' · ') || `xấu nhất: hông ${worst.lift.toFixed(3)}, chân +${worst.low.toFixed(3)}, lùi ${worst.back.toFixed(2)}`})`);
  // Máy người khác (act box:c): mô phỏng khung như world.js 'box' (gối chỉ nhân 0,85 mỗi khung, không đặt lại) → boxRemote phải đặt lại gối, không dồn thành khuỵu / hai chân co ra sau.
  const c = mk(), m = { ch: c, remoteAct: 'box:c:iuiwsd' }; let maxLow = -9, maxLift = -9, tt = 1;
  for (let i = 0; i < 60 * 8; i++) {
    tt += DT; for (const l of [c.legL, c.legR]) { l.knee.rotation.x *= 0.85; l.hip.rotation.x = 0; } c.pelvis.position.y = 0; c.pelvis.position.z = 0;
    boxRemote(m, tt); const k = check(c); maxLow = Math.max(maxLow, k.low); maxLift = Math.max(maxLift, k.lift);
  }
  ok(maxLow <= TOL && maxLift <= 0.01, `máy khác diễn dãy (đá mạnh, móc mạnh, né W / S / D): luôn một chân trên sàn, không nhấc hông (chân +${maxLow.toFixed(3)}, hông ${maxLift.toFixed(3)})`);
  // Bước trượt / bị đẩy của bộ máy: dời ≤ 0,45 m ngang, ≤ 0,35 tới / 0,3 lùi, không có trục y.
  // Bước trượt / bị đẩy / về chỗ sau mỗi vòng: theo dõi vị trí dời MỖI KHUNG suốt lượt (bắt lỗi nội suy vọt ra sau khi về chỗ hẹn giờ).
  { let mx = 0, mz = 0, nz = 0; const t0 = make(base, { hard: 1, seed: 8 }); let next = 0, hold = null;
    while (!t0.res && t0.t < 200) { t0.step(DT); const [x, z] = t0.posOff(); mx = Math.max(mx, Math.abs(x)); mz = Math.max(mz, z); nz = Math.min(nz, z);
      const c = t0.cue(); if (c.phase !== 'play' || !c.cur) continue; if (hold) { if (t0.t >= hold.until) { t0.up(hold.k); hold = null; } continue; } if (t0.t < next) continue;
      const x2 = c.cur; t0.down(x2.k); if (x2.hold) hold = { k: x2.k, until: t0.t + x2.hold + 0.05 }; else t0.up(x2.k); next = t0.t + (x2.dodge ? 1.4 : 0.25); }
    ok(mx <= 0.45 && mz <= 0.35 && nz >= -0.3, `trượt trên sàn trong ô nhỏ suốt lượt, không vọt ra sau (ngang ≤ ${mx.toFixed(2)}, tới ${mz.toFixed(2)}, lùi ${nz.toFixed(2)} m)`); }
}
// ---- Đòn chậm hơn: mọi pha clip ×1,8, khựng ×1,5, đòn mạnh ×1,7, né / bị va ×1,7 so với bản trước ----
{
  const OLD = { jab: [60, 70, [50, 70], 120], cross: [100, 80, [60, 85], 270], hook: [110, 90, [70, 90], 160], upper: [120, 90, [70, 90], 180], kick: [140, 110, [70, 90], 260] };
  const k = 120 / 100; let okT = true, msg = '';
  for (const [mv, [w0, s0, h, f0]] of Object.entries(OLD)) for (const r of ['good', 'perfect']) {
    const tm = boxTiming(mv, 'A', r, 100), oldDur = (w0 * k + s0 * k + h[r === 'perfect' ? 1 : 0] + f0 * k * 1.7) / 1000;
    const rw = tm.wind / (w0 * k / 1000), rs = tm.swing / (s0 * k / 1000), rh = tm.hit / (h[r === 'perfect' ? 1 : 0] / 1000), rf = tm.follow / (f0 * k * 1.7 / 1000), rd = tm.dur / oldDur;
    if (![rw, rs, rf].every((x) => Math.abs(x - 1.8) < 1e-6) || Math.abs(rh - 1.5) > 1e-6 || rd < 1.5 || rd > 2) { okT = false; msg += ` ${mv}/${r}: ${[rw, rs, rh, rf, rd].map((x) => x.toFixed(2)).join('/')}`; }
  }
  ok(okT && STRIKE_SLOW === 1.8 && HIT_SLOW === 1.5, `đòn thường: lấy đà / vung / thu về ×1,8, khựng ×1,5, cả clip ×1,5–2 (jab ${boxTiming('jab', 'A', 'good', 100).dur.toFixed(2)} s, đá ${boxTiming('kick', 'A', 'good', 100).dur.toFixed(2)} s)${msg}`);
  ok(Math.abs(boxTiming('super').dur - 1.45 * 2.55) < 1e-9 && Math.abs(POWER_SLOW / 1.5 - 1.7) < 1e-9, `siêu cú đấm / đòn mạnh ×1,7 (${boxTiming('super').dur.toFixed(2)} s)`);
  ok(Math.abs(boxTiming('dodge').dur - 0.25 * 1.7) < 1e-9 && Math.abs(boxTiming('hurt').dur - 0.45 * 1.7) < 1e-9 && OTHER_SLOW === 1.7, 'né / bị va ×1,7');
  ok(boxCut(boxTiming('jab', 'A', 'good', 100)) < boxTiming('jab', 'A', 'good', 100).dur, 'mốc cắt (đòn sau cắt vào) trước khi đòn trước thu về xong');
}
// ---- Gõ nhanh hơn clip: anim.js xếp hàng, va chạm đúng thứ tự, không chồng / bỏ đòn; chấm vẫn theo lúc bấm ----
{
  const ET = new EventTarget(); globalThis.addEventListener = ET.addEventListener.bind(ET); globalThis.removeEventListener = ET.removeEventListener.bind(ET); globalThis.dispatchEvent = ET.dispatchEvent.bind(ET);
  const { createGymFx } = await import('../src/gym/anim.js');
  const fxA = createGymFx({ scene: { add() {}, remove() {} }, weak: true }); fxA.sendAct = () => { throw new Error('không được tự gửi act'); };
  const hits = []; let tt = 0; addEventListener('gym-impact', (ev) => hits.push({ t: tt, k: ev.detail.k }));
  const fake = { ch: {}, sitting: { pose: 'box' } };
  const seq = ['jab', 'hook', 'kick', 'jab']; const pressAt = [];
  for (let i = 0; i < 60 * 6; i++) {
    if (i % 6 === 0 && pressAt.length < seq.length) { const mv = seq[pressAt.length]; pressAt.push(tt); dispatchEvent(new CustomEvent('gym-move', { detail: { move: mv, variant: 'A', result: 'good', bpm: 100, fromSwing: true, queue: true, noAct: true, fx: { kind: 'hit', k: mv } } })); } // gõ cách 0,1 s
    fxA.tick(fake, DT, null); tt += DT;
  }
  const gaps = hits.slice(1).map((h, i) => h.t - hits[i].t);
  ok(hits.map((h) => h.k).join() === seq.join(), `gõ 4 phím cách 0,1 s: đủ 4 va chạm đúng thứ tự (${hits.map((h) => h.k).join()})`);
  ok(hits.every((h, i) => h.t >= pressAt[i]) && gaps.every((g) => g >= 0.2), `đòn sau cắt vào sau va chạm đòn trước, không chồng (khoảng ${gaps.map((g) => g.toFixed(2)).join(', ')} s)`);
  ok(hits.at(-1).t < 3, `xếp hàng không dồn quá lâu (va chạm cuối ${hits.at(-1).t.toFixed(2)} s)`);
  const e = make(base, { hard: 1, seed: 1 }); e.step(DT); const c = e.cue().cur; e.t = c.t0 + 0.1; e.down(c.k); ok(e.stats().perfect === 1, 'chấm theo lúc bấm (0,1 s sau khi ô sáng = PERFECT), không đợi hoạt ảnh');
  fxA.dispose();
}
console.log(`${fail ? '✗' : '✓'} check-gym-box4: ${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
