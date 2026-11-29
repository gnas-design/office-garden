// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạm 🥊 Boxing v5 "MỘT HÀNG PHÍM" (chunk riêng, nạp khi tới bao cát; thiết kế gym, đã duyệt mockup 40–42 ngày 01/11; thay v4).
// Bộ máy engines/box4.js. Màn chơi chỉ còn: MỘT hàng ô giữa đáy màn (W A S D bước / né · H jab · J móc · K đá · SPACE luôn là ô cuối = đòn kết; ô đè
// dài ra theo chiều ngang 2 / 3 nhịp, xanh chạy dần khi đè) + 10 chấm vòng phía trên (xanh đạt · đỏ sẫm không đạt · trắng đang chơi) + chữ PERFECT / GREAT / MISS
// trên đầu nhân vật (rhythmHud judge). Không chữ chú thích, không bản đồ / ô sàn / thanh nhịp / chip; cụm HUD trái của rhythmHud bị ẩn (ctl.draw thay phần vẽ chung).
// Trạng thái ô (CSS, không chữ): chưa tới xám tối · tới lượt trắng viền vàng to 12 % · đúng xanh lá · sai đỏ rung 0,2 s · ô đè có vạch mảnh bên trong.
// Viền hàng ô sáng dần theo hệ số ×1 → ×2. Onboarding (o.auto xem mẫu / o.teach thử): 👆 dưới ô tới lượt, góc phải "Esc ⏭".
// Cảnh của máy MÌNH: ô bước → trượt 0,4 s (dời pelvis, chân không rời sàn); đòn: clip boxAnim.js (đòn mạnh = biến thể B bước tới / đá C, khựng 90 ms, bao lắc mạnh, bụi; không rung camera);
// ô né: bao lao tới lúc ô sáng (báo trước 1 nhịp), bấm = dodge (S ngả lùi / D lách phải / A, W lách trái), chậm = hurt + chớp đỏ + bị đẩy lùi;
// SPACE: uppercut + bao văng xa; vòng cuối đạt / boss hết máu = SIÊU CÚ ĐẤM. Mạng: act do bộ máy phát (1 / vòng) → me.act + sendPos; hết lượt xoá act (1 tin).
// Clip đi qua 'gym-move' kèm noAct để anim.js không tự gửi act box:ko / box:combo.
import { sfx, kit } from '../../sfx.js';
import { newBag, hitBag, stepBag } from '../bagSwing.js';
export { make } from '../engines/box4.js';
export const slug = 'boxing';
// Camera MỘT góc cố định suốt lượt (không đổi góc / zoom / rung camera khi đòn mạnh, kết, siêu cú đấm, K.O.): đặt một lần lúc vào trạm
// (index.js camOf), trạm KHÔNG gọi A.shake, ctl.fixedCam để index.js bỏ qua mọi rung / zoom giật; lực chỉ thể hiện bằng bao lắc (con lắc đàn hồi bagSwing.js), hit-stop, bụi, chữ.
export const cam = { az: Math.PI - 0.8, el: 0.3, h: 3.8, dy: 0.1, up: 0.06, clip: 2.2 }; // ¾ sau vai bên trái, PT đứng bên phải trước (coach.js SPOT.box) nên không che; clip 2,2 cắt cây / vật sát camera; nhân vật + bao giữa màn (ctl.ox 0), hàng ô ở đáy

const { note, hiss } = kit;
sfx.add({
  gymPunch: (a = {}) => {
    const g = 1 + 0.1 * Math.min(5, Math.floor((a.combo || 0) / 10)), p = a.j === 2 ? 1.35 : 1;
    note(a.k === 'kick' ? 75 : 90, { dur: 0.14, vol: 0.45 * g * p, to: 50 }); hiss({ dur: 0.06, vol: 0.16 * g, type: 'lowpass', f: 600 });
    if ((a.combo || 0) >= 5 || a.j === 2) note(55, { dur: 0.18, vol: 0.3 * g, to: 40 });
    if (a.k === 'hook') for (let i = 0; i < 2; i++) note(2600 + i * 400, { at: 0.04 + i * 0.05, dur: 0.05, type: 'square', vol: 0.03 });
  },
  gymWhoosh: () => hiss({ dur: 0.16, vol: 0.08, type: 'highpass', f: 2500, to: 5000 }),
  gymChain: () => { for (let i = 0; i < 3; i++) note(2400 + i * 300, { at: i * 0.05, dur: 0.06, type: 'square', vol: 0.05 }); },
  gymSuper: () => { note(60, { dur: 0.6, vol: 0.7, to: 30 }); hiss({ dur: 0.5, vol: 0.3, type: 'lowpass', f: 900, to: 200 }); [523, 784, 1047].forEach((f, i) => note(f, { at: 0.35 + i * 0.09, dur: 0.3, type: 'triangle', vol: 0.3 })); },
});
const emit = (d) => dispatchEvent(new CustomEvent('gym-move', { detail: { at: performance.now(), noAct: true, ...d } }));
const particles = (A, pos, n, kind) => { const P = window.__gymParticles; if (P?.burst) P.burst(pos, n, kind, 0.6); else A.burst({ sand: '💥', spark: '✨' }[kind] || '💦', Math.min(12, n), 0.62); };
const BAG_Z = 0.8, PART_TS = 0.6; // hạt bay chậm ×0,6; bao: con lắc lò xo giảm chấn thời gian thật (bagSwing.js, sửa 03/11: về thẳng ~2 s)
const CSS = `.bx5{position:absolute;left:50%;bottom:6vh;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:14px;--s:clamp(46px,4.4vw,64px)}
.bx5 .bx5d{display:flex;gap:10px}.bx5 .bx5d i{width:12px;height:12px;border-radius:50%;background:#64748b99}.bx5 .bx5d i.ok{background:#22c55e}.bx5 .bx5d i.bad{background:#991b1b}.bx5 .bx5d i.cur{background:#fff}.bx5 .bx5d:empty{display:none}
.bx5 .bx5r{display:flex;gap:10px;align-items:center;padding:8px 12px;border-radius:20px;transition:box-shadow .3s}
.bx5 .bx5c{position:relative;flex:none;height:var(--s);width:var(--s);border-radius:12px;background:#1e293b;border:3px solid #64748b;border-bottom-width:6px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font:900 calc(var(--s)*.44) Inter,system-ui,sans-serif;color:#94a3b8;overflow:hidden;transition:transform .08s,background .08s}
.bx5 .bx5c.sp{font-size:calc(var(--s)*.23);letter-spacing:.5px}.bx5 .bx5c.h2{width:calc(var(--s)*2.3)}.bx5 .bx5c.h3{width:calc(var(--s)*3.4)}.bx5 .bx5c.h2,.bx5 .bx5c.h3{justify-content:flex-start}
.bx5 .bx5c b{position:relative;z-index:1;font:inherit}.bx5 .bx5c.h2 b,.bx5 .bx5c.h3 b{margin-left:calc(var(--s)*.28)}
.bx5 .bx5c .bx5l{position:absolute;left:calc(var(--s)*.85);right:12%;top:50%;height:4px;margin-top:-2px;border-radius:2px;background:#94a3b8;z-index:1}
.bx5 .bx5c .bx5f{position:absolute;left:0;top:0;bottom:0;width:0;background:#22c55e}
.bx5 .bx5c.cur{background:#f8fafc;color:#0f172a;border-color:#facc15;transform:scale(1.12);box-shadow:0 0 20px #facc15aa;z-index:2}
.bx5 .bx5c.ok{background:#22c55e;border-color:#bbf7d0;color:#fff;box-shadow:0 0 14px #22c55e88}.bx5 .bx5c.ok .bx5l{background:#bbf7d0}
.bx5 .bx5c.err{background:#ef4444;border-color:#fecaca;color:#fff;animation:bx5s .2s linear}@keyframes bx5s{25%{translate:-6px}75%{translate:6px}}
.bx5 .bx5h{position:absolute;top:100%;margin-top:2px;font-size:34px;line-height:1;transform:translateX(-50%);transition:left .15s;filter:drop-shadow(0 2px 3px #000)}.bx5 .bx5h[hidden]{display:none}
.bx5 .bx5h.press{animation:bx5p .5s ease-in-out infinite alternate}@keyframes bx5p{to{translate:0 -6px}}
.rh.bx5on .jt.go{animation-duration:1.45s}.rh.bx5on .jt.sm{font-size:26px}
.rh .bx5k{position:absolute;right:20px;top:70px;font:800 13px Inter,system-ui,sans-serif;color:#e2e8f0;background:#0f172acc;border:1px solid #475569;border-radius:8px;padding:5px 10px}.rh .bx5k[hidden]{display:none}`;

export function fx(A) {
  const { THREE } = A, m0 = A.me(), s = m0.sitting, v = new THREE.Vector3(); let bag = null, best = 2.5;
  if (s) A.scene.traverse((o) => { if (o.userData?.dynamic === 'bag') { o.getWorldPosition(v); const d = Math.hypot(v.x - s.x, v.z - s.z); if (d < best) { best = d; bag = o; } } });
  if (bag) bag.getWorldPosition(v); v.y -= 0.5;
  const st = { ...newBag(), drop: 0, y0: bag?.position.y ?? 0 };
  let e = null, freeze = 0, slow = null, sent = false, ui = null, rowRef = null, cells = [], lastSt = '';
  const bpm = () => e?.bpm?.() || 100;
  const kick = (k, mul = 1) => hitBag(st, k, mul, Math.random() < 0.5 ? -1 : 1); // cộng xung lượng, không ghim góc
  function mount(sg) {
    if (!document.getElementById('bx5-css')) { const c = document.createElement('style'); c.id = 'bx5-css'; c.textContent = CSS; document.head.appendChild(c); }
    for (const sel of ['.cl', '.sc', '.gl', '.gg']) { const n = sg.el.querySelector(sel); if (n) n.style.display = 'none'; } // HUD v5: chỉ hàng ô (rhythmHud giữ nguyên, trạm ẩn phần không dùng)
    const w = document.createElement('div'); w.className = 'bx5'; w.innerHTML = '<div class="bx5d"></div><div class="bx5r"></div><div class="bx5h" hidden>👆</div>';
    const k = document.createElement('div'); k.className = 'bx5k'; k.textContent = 'Esc ⏭'; k.hidden = true;
    sg.el.classList.add('bx5on'); sg.el.append(w, k); ui = { w, dt: w.firstChild, rw: w.children[1], hd: w.children[2], k };
  }
  function buildRow(row) {
    rowRef = row; ui.rw.innerHTML = '';
    cells = row.map((c) => {
      const d = document.createElement('div'); d.className = `bx5c${c.k === 'space' ? ' sp' : ''}${c.beats ? ` h${c.beats}` : ''}`;
      d.innerHTML = `${c.beats ? '<i class="bx5f"></i><i class="bx5l"></i>' : ''}<b>${c.k === 'space' ? 'SPACE' : c.k.toUpperCase()}</b>`;
      ui.rw.appendChild(d); return d;
    });
  }
  const ctl = {
    quick: true, ox: 0, fixedCam: true,
    bind(x) { e = x; rowRef = null; },
    // Thay phần vẽ chung của index.js (mọi pha: onboarding, đếm ngược, chơi).
    draw(sg) {
      if (!ui) mount(sg);
      if (!e) return;
      sg.title('🥊 Boxing', e.stat?.().sub); sg.boss(e.hp ?? null); sg.ghost(e.ghost != null ? `👻 bóng ma ${e.ghost.toLocaleString('en-US')} điểm` : null);
      const c = e.cue(), row = c.row; if (!row) return;
      if (row !== rowRef) buildRow(row);
      const onb = e.onbKind, now = e.t;
      let key = `${c.idx}|${e.phase}|${onb}`;
      row.forEach((x, i) => {
        const el = cells[i], err = now - x.err < 0.2, cur = i === c.idx && e.phase === 'play';
        const cls = x.s > 0 ? 'ok' : err ? 'err' : cur ? 'cur' : '';
        key += cls;
        if (el.dataset.s !== cls) { el.classList.remove('ok', 'err', 'cur'); if (cls) el.classList.add(cls); el.dataset.s = cls; }
        if (x.beats) { const f = x.s > 0 ? 1 : e.holding?.c === x ? e.fill : 0; el.firstChild.style.width = `${(f * 100).toFixed(1)}%`; }
      });
      ui.rw.style.boxShadow = `0 0 0 2px rgba(250,204,21,${(0.15 + 0.6 * (e.mult - 1)).toFixed(2)}),0 0 ${Math.round(28 * (e.mult - 1))}px rgba(250,204,21,${(0.5 * (e.mult - 1)).toFixed(2)})`;
      if (key !== lastSt) {
        lastSt = key;
        ui.dt.innerHTML = onb ? '' : Array.from({ length: e.rounds || 10 }, (_, i) => `<i class="${e.hist[i] === 'ok' ? 'ok' : e.hist[i] === 'bad' ? 'bad' : i === e.i ? 'cur' : ''}"></i>`).join('');
      }
      ui.k.hidden = !onb;
      const tg = onb && e.phase === 'play' ? cells[c.idx] : null; ui.hd.hidden = !tg;
      if (tg) { const x = ui.rw.offsetLeft + tg.offsetLeft + (row[c.idx].beats ? tg.offsetWidth * (e.holding ? 0.5 : 0.18) : tg.offsetWidth / 2); ui.hd.style.left = `${x}px`; ui.hd.classList.toggle('press', !!e.holding); }
    },
    fx(k, d) {
      if (k !== 'move' || !d) return;
      const now = performance.now(), sg = A.stage(), m = A.me();
      if (d.ev === 'act') { if (m && typeof d.act === 'string') { m.act = d.act; sent = true; A.sendPos(); } return; } // 1 tin / vòng
      // Đòn: clip xếp hàng (queue) ở anim.js; bao văng / khựng / bụi / tiếng "bụp" chạy lúc clip TỚI va chạm ('gym-impact' → impact() dưới), không lúc bấm.
      if (d.ev === 'hit') emit({ move: d.k, variant: d.strong ? (d.k === 'kick' ? 'C' : 'B') : 'A', result: d.strong || d.perf ? 'perfect' : 'good', bpm: bpm(), fromSwing: true, queue: true, fx: { kind: 'hit', k: d.k, strong: d.strong, combo: e?.combo || 0 } });
      else if (d.ev === 'wrong') emit({ move: d.k === 'kick' ? 'jab' : d.k, variant: 'A', result: 'miss', bpm: bpm(), fromSwing: true, queue: true });
      else if (d.ev === 'dodgeCue') { kick('back', 1.1); A.sfx('whoosh'); } // bao lao tới: báo trước 1 nhịp
      else if (d.ev === 'dodge') emit({ move: 'dodge', variant: { s: 'B', d: 'R' }[d.k] || 'A', queue: true });
      else if (d.ev === 'hurt') { sg?.flash('red'); emit({ move: 'hurt' }); }
      else if (d.ev === 'fin') emit(d.super ? { move: 'super', variant: 'A', result: 'perfect', bpm: bpm(), queue: true, fx: { kind: 'super' } } : { move: 'upper', variant: 'A', result: 'perfect', bpm: bpm(), fromSwing: true, queue: true, fx: { kind: 'fin', good: d.good } }); // uppercut + bao văng xa
    },
    // Khung va chạm của clip (anim.js 'gym-impact'): bao văng theo lực rồi dao động tắt dần, khựng HIT_STOP (×1,6 so với v4), bụi bay chậm (PART_TS).
    impact(x) {
      const now = performance.now(), sg = A.stage();
      if (x.kind === 'hit') {
        freeze = now + (x.strong ? 145 : 80); A.sfx('punch', { j: x.strong ? 2 : 1, combo: x.combo, k: x.k });
        particles(A, v, x.strong ? 8 : 4, 'sweat'); if (x.strong) { particles(A, v, 6, 'sand'); particles(A, v, 1, 'spark'); }
        kick(x.k, x.strong ? 1.5 : 1);
      } else if (x.kind === 'fin') { freeze = now + 145; A.sfx('punch', { j: 2, combo: 9, k: 'upper' }); kick('big', x.good ? 1 : 0.6); particles(A, v, x.good ? 12 : 6, 'sand'); if (x.good) A.sfx('chain'); }
      else if (x.kind === 'super') { slow = { until: now + 700, k: 0.25 }; particles(A, v, 32, 'sand'); A.sfx('super'); A.sfx('chain'); sg?.ko('SUPER!'); kick('super'); if (e?.hp === 0) st.drop = 0.01; }
    },
    frame(dt) {
      if (!e || !bag) return;
      const now = performance.now();
      if (now < freeze) return;
      if (slow && now >= slow.until) slow = null;
      stepBag(st, dt * (slow ? slow.k : 1)); // siêu cú đấm: chậm ×0,25 trong 0,7 s
      if (st.drop) { st.drop = Math.min(1, st.drop + dt * 1.3); bag.position.y = st.y0 - 1.45 * st.drop * st.drop; } // boss hết máu: bao rơi
      bag.rotation.set(st.x, st.y, st.z);
    },
    // (gối được anim.js đặt về 0 mỗi khung trước clip, nên cộng ở đây không dồn lại)
    // Sau clip boxAnim (index.js pose): trượt theo ô bước (dời pelvis theo thân), xoay về phía bao, gồng khi đè. Chân không rời sàn.
    after(m) {
      if (!e?.posOff) return;
      const c = m.ch, [x, z] = e.posOff();
      c.pelvis.position.x += x; c.pelvis.position.z += z;
      c.pelvis.rotation.y += Math.atan2(-x, Math.max(0.2, BAG_Z - z)) * 0.8;
      if (e.sliding()) { const u = Math.min(1, Math.max(0, (e.t - e.offAt) / 0.4)), k = Math.sin(u * Math.PI); for (const l of [c.legL, c.legR]) { l.hip.rotation.x -= 0.18 * k; l.knee.rotation.x += 0.32 * k; } c.pelvis.position.y -= 0.035 * k; }
      if (e.holding) { const k = e.fill; c.spine.rotation.y += 0.45 * k; c.pelvis.rotation.y += 0.15 * k; for (const l of [c.legL, c.legR]) { l.hip.rotation.x -= 0.08 * k; l.knee.rotation.x += 0.14 * k; } c.pelvis.position.y -= 0.02 * k; c.armR.sh.rotation.x += 0.3 * k; }
    },
    end() {
      removeEventListener('gym-impact', onImp);
      if (bag) { bag.rotation.set(0, 0, 0); bag.position.y = st.y0; }
      ui?.w.remove(); ui?.k.remove();
      const m = A.me(); if (sent && m && typeof m.act === 'string' && m.act.startsWith('box:')) { m.act = null; A.sendPos(); } // hết lượt: xoá act (1 tin)
    },
  };
  const onImp = (ev) => { if (ev.detail) ctl.impact(ev.detail); };
  addEventListener('gym-impact', onImp);
  return ctl;
}
