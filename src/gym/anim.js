// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Hoạt ảnh gym v2 (thiết kế 13.6) + 8 tư thế PT Bảo Sáu Múi (13.5). CHỈ xoay khớp trên khung createCharacter (pelvis, spine, head,
// armL / armR .sh .el, legL / legR .hip .knee); 0 mesh mới, trừ 1 InstancedMesh hạt dùng chung (mồ hôi / bọt nước / cát) ≤ 64 hạt (+1 lệnh vẽ).
// Chỉ nhân vật MÌNH (máy khác thấy hoạt ảnh thường, 0 tin mạng). index.js gọi fx.tick (trước animateCharacter) và fx.apply (sau pose của chunk).
//
// Bảng keyframe (u = tiến độ 0..1 trong clip; mọi clip vào / ra mượt bằng bao env):
// Đòn boxing (jab / cross / hook / upper / né / đỡ / đòn mạnh) chuyển sang src/gym/boxAnim.js (v3 có lực, 13.6b); gym-move với các tên đó đi vào fx.box().
// | Clip      | Dài   | Khớp chính |
// | jab       | 0,22 s | tay trái duỗi thẳng tới (0,12 s), vai xoay 15°, về 0,1 s |
// | cross     | 0,28 s | tay phải duỗi, hông / thân xoay 30°, gối sau nhón |
// | hook      | 0,32 s | tay trái khuỷu 90° quét ngang từ ngoài vào, thân xoay 40° |
// | upper     | 0,36 s | gối khuỵu 0,1 s rồi bật, tay phải đi từ dưới lên |
// | dodge     | 0,30 s | cúi + nghiêng 25° |
// | block     | 0,40 s | hai găng che mặt (sự kiện giữ thì gọi lại) |
// | stagger   | 0,50 s | thân lắc 2 lần (né trượt) |
// | cheer     | 0,90 s | giơ hai tay, nhún nhẹ (ăn mừng / hết bài ★★★) |
// | yes       | 0,45 s | nắm tay phải "yes" kéo xuống, gật đầu (Perfect / đạt) |
// | slump     | 1,20 s | vai sụp, cúi đầu, lắc đầu (fail) |
// | lockKnee  | 0,40 s | chân duỗi giật, ngửa đầu nhăn (khoá gối) |
// | squatJump | 0,60 s | khuỵu 0,25 s, bật 0,35 s (squat nhảy) |
// | drop      | 0,60 s | tay sụp (rớt tạ, PT đỡ) |
// Liên tục theo trạm: chạy nghiêng 0–12° theo tốc độ + vung tay theo tốc, chậm thì cúi đầu "mệt"; tạ giữ đỉnh thì gồng (vai nhô, đầu ngửa,
// tay rung ±2° ~12 Hz, mạnh dần theo thời gian giữ) + thở; xe đạp tốc cao thì đứng đạp (hông nhấc, thân lắc); chèo ngả lưng 20° lúc kéo;
// combo ≥ 10 thì gật đầu theo nhịp + mồ hôi bay; bơi có bọt; đấm boxing có cát rơi từ bao ở đòn móc / thượng / combo.
import * as THREE from 'three';
import { arm } from './arm.js';
import { boxTiming, boxPose, boxIdle, boxCut as cutAt, ACT_OF, BOX_MOVES } from './boxAnim.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const env = (u, a = 0.18, b = 0.25) => Math.min(clamp01(u / a), clamp01((1 - u) / b)); // vào / ra mượt
const bump = (u, p = 0.45) => (u < p ? u / p : 1 - (u - p) / (1 - p));
const _x = new THREE.Vector3();
// arm(): đặt cánh tay theo hướng (src/gym/arm.js, không phụ thuộc three để script Node kiểm được).
export { arm };
const rot = (o, x, y, z, w) => { o.rotation.x += (x - o.rotation.x) * w; o.rotation.y += (y - o.rotation.y) * w; o.rotation.z += (z - o.rotation.z) * w; };
const mir = (v) => [-v[0], v[1], v[2]];
const hipsL = [0.55, -0.78, -0.25], hipsBend = [-1, 0.35, 0.45];

// ---- 8 tư thế PT (đứng; gọi sau animateCharacter 'walker' không đi). w = độ hoà, t = giây (rung / vỗ) ----
export const PT_POSE = {
  ptFlex(c, w, t) { // gồng hai tay, khuỷu 90°, nắm tay ngang tai
    const p = Math.sin(t * 2.2) * 0.05;
    arm(c.armL, [1, 0.12 + p, 0.05], [0, 1, 0], 1.75, w); arm(c.armR, [-1, 0.12 + p, 0.05], [0, 1, 0], 1.75, w);
    rot(c.spine, -0.06, 0, 0, w); rot(c.head, -0.1, Math.sin(t * 0.7) * 0.25, 0, w);
  },
  ptPoint(c, w, t) { // chỉ tay về máy (trước mặt, hơi phải), tay kia chống hông
    arm(c.armR, [-0.25, 0.28, 1], [0, 1, 0], 0.08, w); arm(c.armL, hipsL, hipsBend, 1.9, w);
    rot(c.spine, 0.02, -0.15, 0, w); rot(c.head, 0, -0.15, 0, w);
  },
  ptHips(c, w, t) { // chống nạnh
    arm(c.armL, hipsL, hipsBend, 1.9, w); arm(c.armR, mir(hipsL), mir(hipsBend), 1.9, w);
    rot(c.spine, -0.05, Math.sin(t * 0.5) * 0.08, 0, w); rot(c.head, -0.05, Math.sin(t * 0.6) * 0.3, 0, w);
  },
  ptThumb(c, w, t) { // giơ ngón cái (cẳng tay phải dựng trước ngực)
    arm(c.armR, [-0.35, -0.25, 1], [0, 1, 0.1], 1.5, w); arm(c.armL, hipsL, hipsBend, 1.9, w);
    rot(c.head, -0.08, 0, -0.12, w);
  },
  ptShake(c, w, t) { // khoanh tay, lắc đầu (khi fail)
    arm(c.armL, [0.4, -0.85, 0.3], [-1, 0.25, 0.25], 2.15, w); arm(c.armR, [-0.4, -0.8, 0.36], [1, 0.3, 0.2], 2.1, w);
    rot(c.head, 0.12, Math.sin(t * 9) * 0.35, 0, w); rot(c.spine, -0.04, 0, 0, w);
  },
  ptClap(c, w, t) { // vỗ tay
    const k = 1.05 + Math.max(0, Math.sin(t * 11)) * 0.45;
    arm(c.armL, [0.38, -0.35, 0.9], [-1, 0.25, 0.25], k, w); arm(c.armR, [-0.38, -0.35, 0.9], [1, 0.25, 0.25], k, w);
    rot(c.head, -0.06, 0, Math.sin(t * 5.5) * 0.06, w);
  },
  ptSpot(c, w, t) { // đứng sau ghế tạ, hai tay đỡ dưới thanh, người chồm tới
    arm(c.armL, [0.25, -0.35, 0.9], [0, 1, 0.2], 0.7, w); arm(c.armR, [-0.25, -0.35, 0.9], [0, 1, 0.2], 0.7, w);
    rot(c.spine, 0.38, 0, 0, w); rot(c.head, 0.25, 0, 0, w);
    for (const l of [c.legL, c.legR]) { rot(l.hip, -0.35, 0, l === c.legL ? 0.08 : -0.08, w); rot(l.knee, 0.55, 0, 0, w); }
    c.pelvis.position.y -= 0.07 * w;
  },
  ptPat(c, w, t) { // vỗ vai người tập
    arm(c.armR, [-0.3, 0.35, 0.95], [0, -1, 0.3], 0.45 + Math.max(0, Math.sin(t * 9)) * 0.45, w); arm(c.armL, hipsL, hipsBend, 1.9, w);
    rot(c.spine, 0.08, -0.12, 0, w); rot(c.head, 0.05, -0.1, 0, w);
  },
};

// ---- Clip ngắn cho nhân vật mình ----
const CLIP = {
  stagger: [0.5, (c, u) => { const e = env(u, 0.1, 0.3); c.spine.rotation.z += Math.sin(u * Math.PI * 4) * 0.25 * e; c.head.rotation.z -= Math.sin(u * Math.PI * 4) * 0.2 * e; c.spine.rotation.x -= 0.15 * e; }],
  cheer: [0.9, (c, u) => { const e = env(u, 0.15, 0.25); arm(c.armL, [0.45, 1, 0.05], [0, 0, 1], 0.2, e); arm(c.armR, [-0.45, 1, 0.05], [0, 0, 1], 0.2, e); c.pelvis.position.y += Math.abs(Math.sin(u * Math.PI * 2)) * 0.1 * e; c.head.rotation.x -= 0.2 * e; }],
  yes: [0.45, (c, u) => { const e = env(u, 0.12, 0.3), pull = clamp01((u - 0.2) / 0.3); arm(c.armR, [-0.3, 0.3 - 0.7 * pull, 0.55], [0, 1, 0.3], 2.1, e); c.head.rotation.x += 0.18 * pull * e; c.spine.rotation.x += 0.1 * pull * e; }],
  slump: [1.2, (c, u) => { const e = env(u, 0.15, 0.25); c.spine.rotation.x += 0.28 * e; c.head.rotation.x += 0.4 * e; c.head.rotation.y += Math.sin(u * Math.PI * 6) * 0.3 * e; for (const a of [c.armL, c.armR]) { a.sh.rotation.x *= 1 - 0.7 * e; a.el.rotation.x *= 1 - 0.6 * e; } }],
  lockKnee: [0.4, (c, u) => { const e = bump(u, 0.25); for (const l of [c.legL, c.legR]) l.knee.rotation.x *= 1 - e; c.head.rotation.x -= 0.25 * e; }],
  squatJump: [0.6, (c, u) => { const k = u < 0.42 ? u / 0.42 : 0, air = u >= 0.42 ? Math.sin(((u - 0.42) / 0.58) * Math.PI) : 0;
    c.pelvis.position.y += -0.3 * k + 0.25 * air; for (const l of [c.legL, c.legR]) { l.hip.rotation.x -= 1.1 * k; l.knee.rotation.x += 1.9 * k; } }],
  drop: [0.6, (c, u) => { const e = env(u, 0.1, 0.35); for (const a of [c.armL, c.armR]) { a.sh.rotation.x *= 1 - 0.8 * e; a.el.rotation.x *= 1 - 0.8 * e; } c.spine.rotation.x += 0.2 * e; }],
};
export const CLIPS = Object.keys(CLIP);

// ---- Pool hạt: 1 InstancedMesh ≤ 64 ----
const MAXP = 64;
const PCOL = { sweat: '#bae6fd', bubble: '#f0f9ff', sand: '#d6b884', gold: '#facc15', fire: '#fb923c' };
function createParticles(scene) {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.028, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }), MAXP);
  mesh.count = 0; mesh.frustumCulled = false; mesh.userData.dynamic = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color()); scene.add(mesh);
  const P = [], col = new THREE.Color(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), qq = new THREE.Quaternion();
  return {
    mesh,
    spawn(kind, at, n, spread = 1, ts = 1) { // ts: hệ số thời gian của hạt (boxing v5 0,6 = bay chậm)
      for (let i = 0; i < n && P.length < MAXP; i++) {
        const a = Math.random() * Math.PI * 2, up = kind === 'bubble' ? 0.6 + Math.random() * 0.4 : kind === 'sand' ? -0.2 : 1.4 + Math.random();
        P.push({ kind, ts, x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * (0.6 + Math.random()) * spread, vy: up, vz: Math.sin(a) * (0.6 + Math.random()) * spread, life: kind === 'bubble' ? 1.2 : 0.9, age: 0 });
      }
    },
    step(dt) {
      let n = 0;
      for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.age += dt * (p.ts || 1); if (p.age > p.life) P.splice(i, 1); }
      for (const p of P) {
        const d = dt * (p.ts || 1), g = p.kind === 'bubble' ? 0.3 : -6; p.vy += g * d; p.x += p.vx * d * (p.kind === 'bubble' ? 0.25 : 1); p.y += p.vy * d; p.z += p.vz * d * (p.kind === 'bubble' ? 0.25 : 1);
        const s = 1 - p.age / p.life; m4.compose(sc.set(p.x, p.y, p.z), qq, _x.setScalar(0.4 + 0.6 * s)); mesh.setMatrixAt(n, m4); mesh.setColorAt(n, col.set(PCOL[p.kind])); n++;
      }
      if (n || mesh.count) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    },
    get n() { return P.length; },
    dispose() { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}

// fx của nhân vật mình: clip + hoạt ảnh liên tục theo trạm + hạt.
export function createGymFx({ scene, weak = false }) {
  const parts = createParticles(scene);
  let clip = null, clipAt = 0, now = 0, punchN = 0, sweatAt = 0, bubbleAt = 0, holdT = 0, lastKey = '', lastPhase = 0;
  let bx = null, fireAt = 0, lastCombo = 0, wiped = false, curRun = null; // bx: clip boxing v3 đang diễn (boxAnim.js)
  const _h = new THREE.Vector3(), _f = new THREE.Vector3();
  const play = (name) => { if (BOX_MOVES.includes(name)) { api.box(name); return; } if (!CLIP[name]) return; clip = name; clipAt = now; };
  const onMove = (e) => { const d = e.detail || {}; if (BOX_MOVES.includes(d.move)) { if (d.result === 'miss' && (d.update || d.windup)) return; api.box(d.move, d.variant, d.result === 'miss' || d.result === 'perfect' ? d.result : 'good', d); } else if (d.move) play(d.move); }; // dev 1: bộ máy boxing v2 / tạ v2 phát window 'gym-move' { move: 'jab' | 'cross' | 'hook' | 'upper' | 'dodge' | 'block' | 'stagger' | 'squatJump' | 'lockKnee' | 'drop' | 'cheer' }
  let gotMove = 0; const onMove2 = (e) => { gotMove = now; onMove(e); };
  addEventListener('gym-move', onMove2);
  const headPos = (m) => m.ch.head.getWorldPosition(_h);
  const api = {
    play, parts,
    get clip() { return clip; },
    // Boxing v3: diễn đòn (move, biến thể A / B / C, kết quả good / perfect / miss). Trả mốc thời gian (boxTiming) để bộ máy căn hit-stop.
    // opts.bpm: nén theo nhịp; opts.hold: block giữ bao lâu (ms). Đòn mạnh gửi act 'box:ko' / 'box:combo' cho máy khác (sendAct do index.js gắn).
    // opts.update: cập nhật biến thể / kết quả của clip đang lấy đà cho đúng nốt vừa chấm (giữ mốc bắt đầu, dev 1 khớp lấy đà theo nốt);
    // opts.cancel: nốt không được bấm → huỷ clip còn ở pha lấy đà (về thế thủ); opts.fromSwing: bấm không có lấy đà trước → vào thẳng pha vung.
    box(move, variant = 'A', result = 'good', opts = {}) {
      if (opts.cancel) { if (bx?.move === move && now - bx.at < bx.tm.wind + bx.tm.swing) bx = null; return null; }
      const tm = boxTiming(move, variant, result, opts.bpm); if (!tm) return null;
      if (opts.update && bx?.move === move && !bx.updated && now - bx.at < bx.tm.wind + bx.tm.swing + 0.25) { bx = { ...bx, variant, result, tm, updated: true }; return tm; }
      if (move === 'block' && opts.hold) tm.dur = (0.1 + 0.15) * (tm.k || 1) + opts.hold / 1000; // giữ đỡ đúng hold ms, vào / ra chậm theo OTHER_SLOW
      // opts.queue (boxing v5): clip đang chạy chưa qua va chạm thì xếp hàng (≤ 3, quá thì bỏ cái cũ nhất), tick() cắt vào ngay sau va chạm + khựng của đòn trước.
      if (opts.queue && bx && now - bx.at < cutAt(bx.tm)) { (bx.q ||= []).push({ move, variant, result, tm, opts }); if (bx.q.length > 3) bx.q.shift(); return tm; }
      const q = opts.queue && bx?.q?.length ? bx.q : null;
      bx = { move, variant, result, tm, at: now - (opts.fromSwing || opts.update ? tm.wind : 0), fx: opts.fx || null, q }; clip = null;
      if (ACT_OF[move] && !opts.noAct) api.sendAct?.(ACT_OF[move]); // boxing v4 tự gửi act (st/box.js), không gửi thêm
      if (move === 'super') api.onSuper?.();
      return tm;
    },
    blockHit() { if (bx?.move === 'block') bx.bump = now; }, // bao dội vào lúc đang đỡ: lùi 5 cm + rung
    timing: boxTiming,
    // Nhịp đấm (coach.blink ← sfx 'punch'): bộ máy chưa phát 'gym-move' thì tự xoay vòng jab → cross → jab → cross → hook → … → uppercut.
    punch(m) {
      if (now - gotMove < 2) return; // dev 1 đã phát đòn cụ thể
      punchN++; const mv = punchN % 8 === 0 ? 'upper' : punchN % 4 === 0 ? 'hook' : punchN % 2 ? 'jab' : 'cross';
      api.box(mv, (curRun?.combo || 0) >= 12 ? 'C' : punchN % 4 === 1 ? 'B' : 'A', 'good');
      if (m && (punchN % 4 === 0)) this.sand(m);
    },
    sand(m) { const r = m.ch.root; _f.set(Math.sin(r.rotation.y), 0, Math.cos(r.rotation.y)).multiplyScalar(0.7).add(r.position); _f.y = 1.5; parts.spawn('sand', _f, weak ? 3 : 6, 0.4); },
    gold(m) { parts.spawn('gold', headPos(m), weak ? 8 : 16, 1.2); },
    tick(m, dt, run) {
      now += dt; parts.step(dt);
      if (clip && now - clipAt > CLIP[clip][0]) clip = null;
      // Va chạm của clip (boxing v5): báo 'gym-impact' { fx } đúng khung va chạm để trạm cho bao văng / khựng / bụi khớp với nhân vật (kể cả khi đòn xếp hàng).
      if (bx?.fx && !bx.hitSent && now - bx.at >= bx.tm.impactAt) { bx.hitSent = true; dispatchEvent(new CustomEvent('gym-impact', { detail: bx.fx })); }
      if (bx?.q?.length && now - bx.at >= cutAt(bx.tm)) { const n = bx.q.shift(), rest = bx.q; bx = { move: n.move, variant: n.variant, result: n.result, tm: n.tm, at: now - (n.opts.fromSwing ? n.tm.wind : 0), fx: n.opts.fx || null, q: rest }; } // đòn sau cắt vào
      if (bx && now - bx.at > bx.tm.dur) { const rest = bx.q; bx = null; if (rest?.length) { const n = rest.shift(); bx = { move: n.move, variant: n.variant, result: n.result, tm: n.tm, at: now - (n.opts.fromSwing ? n.tm.wind : 0), fx: n.opts.fx || null, q: rest }; } }
      curRun = run;
      if (bx?.move === 'super' && now - bx.at < 0.3 && now > fireAt) { fireAt = now + 0.04; parts.spawn('fire', m.ch.armR.el.getWorldPosition(_f), weak ? 1 : 2, 0.25); } // găng toả sáng lúc lấy đà
      if (!run || run.wait) { holdT = 0; lastCombo = 0; wiped = false; return; }
      if (m.sitting?.pose === 'box' && !bx && run.q?.mode !== 'dance') { // giữa các cụm: lau mồ hôi combo ≥ 20 (1 lần / lượt), vỡ combo ≥ 5 thì lắc đầu đập găng (Boss nhảy Audition: không, nhân vật đang nhảy)
        const cb = run.combo || 0;
        if (cb >= 20 && !wiped) { wiped = true; api.box('wipe'); } else if (lastCombo >= 5 && cb === 0) api.box('shake');
        lastCombo = cb;
      }
      if ((run.combo || 0) >= 10 && now > sweatAt && !weak) { sweatAt = now + 0.45; parts.spawn('sweat', headPos(m), 2); }
      if (run.q?.type === 'swim' && m.swimming && now > bubbleAt) { bubbleAt = now + (weak ? 0.5 : 0.25); parts.spawn('bubble', headPos(m), 1, 0.3); }
    },
    // Sau animateCharacter + pose của chunk: chỉnh thêm theo trạm, rồi clip đang chạy.
    apply(m, key, run) {
      const c = m.ch, d = run && !run.wait ? run.eng?.drive : null, t = now;
      if (key !== lastKey) { lastKey = key; holdT = 0; }
      if (d) {
        if (key === 'run' && d.speed != null) { // nghiêng theo tốc, vung tay theo tốc, chậm thì "mệt"
          const k = clamp01((d.speed - 0.6) / 1.4); c.spine.rotation.x += 0.21 * k;
          for (const a of [c.armL, c.armR]) a.sh.rotation.x *= 0.6 + 0.7 * k;
          if (d.speed < 0.45) { c.head.rotation.x += 0.3; c.armL.sh.rotation.z -= 0.1; c.armR.sh.rotation.z += 0.1; }
        } else if (key === 'cycle' && d.speed != null && d.speed > 1.35) { // đứng đạp
          c.pelvis.position.y += 0.12; c.spine.rotation.x += 0.2; c.spine.rotation.z += Math.sin(t * 7) * 0.09; c.pelvis.rotation.z = Math.sin(t * 7) * 0.05;
        } else if (key === 'row' && d.phase != null) { c.spine.rotation.x -= 0.18 * d.phase; c.head.rotation.x -= 0.1 * d.phase; }
        if ((key === 'lift' || key === 'legpress' || key === 'cable' || key === 'squat') && d.phase != null) { // gồng khi giữ đỉnh / đẩy nặng
          const top = d.phase > 0.82, rising = d.phase > lastPhase + 0.002; lastPhase = d.phase;
          holdT = top ? holdT + 1 / 60 : Math.max(0, holdT - 1 / 30);
          const g = Math.min(1, 0.3 + holdT / 2.5) * (top || rising ? 1 : 0.3), tr = Math.sin(t * 75) * 0.035 * g;
          c.armL.sh.rotation.z += tr; c.armR.sh.rotation.z -= tr; c.head.rotation.x -= 0.18 * g; c.spine.rotation.x += Math.sin(t * 2.4) * 0.025; // thở
          if (top && holdT > 1.2 && now > sweatAt && !weak) { sweatAt = now + 0.6; parts.spawn('sweat', headPos(m), 1); }
        }
        if ((run.combo || 0) >= 10) c.head.rotation.x += Math.sin(t * 8) * 0.12; // gật theo nhịp
      }
      if (key === 'box') { // boxing v3: gốc pelvis về 0 rồi đòn / nhún giữa cụm
        c.pelvis.position.x = 0; c.pelvis.position.z = 0; c.pelvis.rotation.y = 0; c.spine.rotation.y = 0;
        c.legL.knee.rotation.x = 0; c.legR.knee.rotation.x = 0; // world.js tư thế 'box' không đặt lại gối (chỉ nhân 0,85 / khung): clip cộng gối mỗi khung sẽ dồn lại thành khuỵu như quỳ (01/11)
        if (bx) boxPose(c, bx, now - bx.at, now); else if (d) boxIdle(c, t, run.eng?.bpm?.() || 120);
      } else if (bx) { bx = null; c.pelvis.position.x = 0; c.pelvis.position.z = 0; }
      if (clip) CLIP[clip][1](c, clamp01((now - clipAt) / CLIP[clip][0]), t);
    },
    dispose() { removeEventListener('gym-move', onMove2); parts.dispose(); },
  };
  return api;
}
