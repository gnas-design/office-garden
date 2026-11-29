// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Thanh phím kiểu Audition dùng chung (tách từ st/swim.js 13/11 cho Boss chung nhảy Audition, gym: "lấy nguyên bộ của bơi").
// Pill 9 ô nút tròn xanh (ô đỏ bấm ngược, ô xong xanh lá, ô sai rung đỏ), viền FINISH vàng, 3 đèn quét theo phách, vạch chốt Tốt / Hoàn hảo trên thanh nhịp (rhythmHud beat).
// mountPill(st) → { pill, draw(st, v), remove() }; v = { cell, t, beat, perf, good, rev, fade, combo } (bộ máy engines/seq.js).
const ARW = { up: 0, right: 90, down: 180, left: 270 };
const SVG = '<svg viewBox="0 0 24 24"><path d="M12 2.5 21 12h-5.2v9.5H8.2V12H3z"/></svg>';
const TURN_NAME = { flip: 'Lộn nhào ↓↓↑', touch: 'Chạm tay ←→', dolphin: 'Lướt cá heo ↑↑↑', deep: 'Lặn sâu ↓↓↓ + giữ Space' };
// Lớp chớp nút là .kfl (01/11: tên cũ .fl trùng lớp chớp màn của rhythmHud → nút đúng bị position:absolute + opacity 0, "biến mất").
// Dãy phím: thanh dựng sẵn 9 ô, mỗi nhịp dùng 6–9 ô đầu, ô thừa mờ + thu nhỏ tại chỗ (thanh không đổi bề rộng, không nhảy giữa các nhịp)
// nút 42–58 px theo chiều rộng cửa sổ (3,4 vw) ngay dưới thân; hết nhịp cả thanh mờ đi chờ dãy mới; đèn quét theo phách.
const CSS = `
.rh .beam{position:absolute;top:-10%;width:22%;height:75%;filter:blur(18px);opacity:.25;transform-origin:top center}
.rh .b1{left:12%;background:linear-gradient(#f472b6aa,transparent);transform:rotate(14deg)}.rh .b2{left:40%;background:linear-gradient(#22d3eeaa,transparent)}.rh .b3{right:12%;background:linear-gradient(#fde047aa,transparent);transform:rotate(-14deg)}
.rh .pill{display:flex;gap:6px;padding:6px 10px;border-radius:50px;background:linear-gradient(#374151,#0b0f19);border:3px solid #9ca3af;box-shadow:0 4px 0 #0008;--b:clamp(42px,3.4vw,58px);transition:opacity .3s}.rh .pill.dim{opacity:.45}
.rh .k.off{opacity:.16;transform:scale(.7);border-color:#64748b;background:#334155;box-shadow:none}.rh .k.off svg{opacity:0}.rh .k{transition:transform .15s,opacity .2s}
.rh .pill.rev{flex-direction:row-reverse}.rh .pill.fin{border-color:#fde047;box-shadow:0 0 22px #fde047aa,0 4px 0 #0008}.rh .pill.turn{border-color:#2dd4bf}
.rh .pill.shake{animation:rhs .2s}@keyframes rhs{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
.rh .k{position:relative;width:var(--b);height:var(--b);border-radius:50%;box-sizing:border-box;border:2px solid #dbeafe;background:radial-gradient(circle at 35% 30%,#e0f2fe,#60a5fa 35%,#1d4ed8 70%,#1e3a8a);animation:rhp .18s backwards}
.rh .k svg{position:absolute;inset:12%;width:76%;height:76%;fill:#fff;stroke:#1e3a8a;stroke-width:1.6;stroke-linejoin:round;transition:transform .15s}
.rh .k.ok{background:radial-gradient(circle at 35% 30%,#dcfce7,#4ade80 40%,#16a34a 75%,#14532d);border-color:#bbf7d0;box-shadow:0 0 12px #4ade80;animation:rhok .18s ease-out}.rh .k.ok svg{stroke:#14532d}@keyframes rhok{0%{transform:scale(1.18)}100%{transform:scale(1)}}

.rh .k.red{background:radial-gradient(circle at 35% 30%,#fee2e2,#f87171 35%,#dc2626 70%,#7f1d1d);border-color:#fecaca}
.rh .k.nx{outline:3px solid #22d3ee;outline-offset:2px}.rh .k.bad{background:#dc2626;border-color:#fecaca}.rh .k.hid svg{opacity:0}
.rh .k.kfl::after{content:'';position:absolute;inset:-4px;border-radius:50%;background:#fff;animation:rhf .15s forwards}@keyframes rhf{to{opacity:0;transform:scale(1.3)}}`;
export const css = () => { if (!document.getElementById('rh-swim')) { const s = document.createElement('style'); s.id = 'rh-swim'; s.textContent = CSS; document.head.appendChild(s); } };


export function mountPill(st) {
  css();
  let cell = null, keys = [], lastWrong = null;
  const pill = document.createElement('div'); pill.className = 'pill dim'; st.slot().appendChild(pill);
  const slots = Array.from({ length: 9 }, () => { const b = document.createElement('div'); b.className = 'k off'; b.innerHTML = SVG; pill.appendChild(b); return b; }); // dựng sẵn 9 ô
  const beams = ['b1', 'b2', 'b3'].map((k) => { const b = document.createElement('div'); b.className = `beam ${k}`; st.el.prepend(b); return b; });
  function draw(st, v) {
    const cl = v.cell;
    if (cl !== cell) {
      cell = cl; lastWrong = null;
      keys = [];
      if (!cl) pill.classList.add('dim'); // hết nhịp: cả thanh mờ đi, giữ nguyên chỗ
      if (cl) {
        slots.forEach((b, i) => { const k = cl.seq[i]; delete b.dataset.ok; b.className = k ? `k${cl.reds?.includes(i) ? ' red' : ''}` : 'k off'; if (k) b.firstChild.style.transform = `rotate(${ARW[k]}deg)`; });
        keys = slots.slice(0, cl.seq.length);
        pill.className = `pill${v.rev ? ' rev' : ''}${cl.kind === 'finish' ? ' fin' : cl.kind === 'turn' ? ' turn' : ''}`;
        st.label(`<span class="lv">LEVEL<b>${cl.seq.length}</b></span><span>${cl.kind === 'turn' ? `QUAY ĐẦU · ${TURN_NAME[cl.tk] || ''}` : cl.kind === 'finish' ? 'FINISH! · ô đỏ bấm NGƯỢC' : cl.reds?.length ? 'ô đỏ bấm NGƯỢC' : ''}</span>`);
      }
    }
    const ph = 1 - ((v.t / v.beat) % 1), lo = v.combo >= 10 ? 0.35 : 0.25; for (const b of beams) b.style.opacity = (lo + (v.combo >= 10 ? 0.3 : 0.2) * ph).toFixed(2);
    if (!cl) { st.beat(null); return; }
    const u = (v.t - cl.at) / v.beat;
    keys.forEach((b, i) => {
      const okK = i < cl.pos, red = !!cl.reds?.includes(i);
      b.classList.toggle('ok', okK); b.classList.toggle('nx', i === cl.pos); b.classList.toggle('hid', !!v.fade && !okK && u > v.fade);
      if (okK && !b.dataset.ok) { b.dataset.ok = 1; b.classList.add('kfl'); if (red) { b.classList.remove('red'); b.firstChild.style.transform = `rotate(${ARW[cl.seq[i]] + 180}deg)`; } } // ô đỏ: lật 180° thành mũi tên thật
      if (!okK && b.dataset.ok) { delete b.dataset.ok; b.classList.remove('kfl'); if (red) { b.classList.add('red'); b.firstChild.style.transform = `rotate(${ARW[cl.seq[i]]}deg)`; } }
      b.classList.toggle('bad', !!cl.wrong && i === cl.wrong.i && v.t - cl.wrong.at < 0.2);
    });
    if (cl.wrong && cl.wrong !== lastWrong) { lastWrong = cl.wrong; pill.classList.remove('shake'); void pill.offsetWidth; pill.classList.add('shake'); }
    const W = 0.85 / cl.bar; // vùng Tốt / Hoàn hảo quanh vạch chốt (85 % thanh)
    st.beat({ u: u / cl.bar, good: v.good * W, perf: v.perf * W, hot: Math.abs(u - cl.bar) < v.perf });
  }
  return { pill, beams, draw };
}
