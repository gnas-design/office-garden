// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎋 Lắc xăm giữa màn hình (thiết kế, mockup 12 + storyboard 17): lớp phủ DOM + 1 SVG, không WebGL.
// 4 nhịp: ống hiện lên 0,3 s → lắc (mỗi lần BẤM Space / bấm chuột vào ống = 1 nhịp, đủ 6; giữ phím không tính; không tự lắc, đứng yên 3 s thì nhắc)
// → que vọt ra 0,6 s → mở lá xăm (index.js mở thẻ có hiệu ứng mở 0,5 s). Gieo lại trong ngày: bỏ nhịp lắc, que vọt ra ngay.
// Máy trạng thái thuần (lacNew / lacPress / lacTick) tách riêng để check-den chạy thử không cần DOM.
export const LAC_T = { IN: 0.3, BEATS: 6, TAIL: 0.18, OUT: 0.6, NUDGE: 3 };
export const lacNew = (t, again = false) => ({ ph: 'in', t0: t, beats: 0, last: t, again: !!again, nudge: false });
// Một lần bấm (phím hoặc chuột). repeat = e.repeat (giữ phím): không tính. Trả 'beat' khi được tính, không thì null.
export function lacPress(S, t, repeat = false) {
  if (repeat || S.again || (S.ph !== 'in' && S.ph !== 'shake')) return null;
  S.beats++; S.last = t; S.nudge = false;
  if (S.ph === 'in') { S.ph = 'shake'; S.t0 = t; }
  if (S.beats >= LAC_T.BEATS) { S.ph = 'tail'; S.t0 = t; }
  return 'beat';
}
// Gọi mỗi khung; trả các sự kiện vừa xảy ra: 'shake' (vào nhịp lắc), 'nudge' (đứng yên 3 s), 'out' (que vọt ra), 'open' (mở lá xăm)
export function lacTick(S, t) {
  const ev = [];
  if (S.ph === 'in' && t - S.t0 >= LAC_T.IN) { S.t0 = t; if (S.again) { S.ph = 'out'; ev.push('out'); } else { S.ph = 'shake'; S.last = t; ev.push('shake'); } }
  if (S.ph === 'shake' && !S.nudge && t - S.last >= LAC_T.NUDGE) { S.nudge = true; ev.push('nudge'); }
  if (S.ph === 'tail' && t - S.t0 >= LAC_T.TAIL) { S.ph = 'out'; S.t0 = t; ev.push('out'); }
  if (S.ph === 'out' && t - S.t0 >= LAC_T.OUT) { S.ph = 'open'; S.t0 = t; ev.push('open'); }
  return ev;
}
// Độ nghiêng một nhịp theo thời gian từ lúc bấm: lên nhanh 0,13 s (ease-out), về 0,15 s
export const beatK = (dt) => (dt < 0 ? 0 : dt < 0.13 ? 1 - (1 - dt / 0.13) ** 2 : Math.max(0, 1 - (dt - 0.13) / 0.15));

const FONT_HAN = '"Kaiti SC","STKaiti","KaiTi","Songti SC",serif';
function tubeSvg() {
  let sticks = '';
  for (let i = 0; i < 13; i++) sticks += `<g class="st" data-x="${-34 + i * 5.6}" data-r="${(i - 6) * 1.6}" transform="translate(${-34 + i * 5.6},0) rotate(${(i - 6) * 1.6})"><rect x="-2.6" y="-118" width="5.2" height="130" rx="2" fill="#e9c98a" stroke="#8a5a2b" stroke-width=".8"/><rect x="-2.6" y="-118" width="5.2" height="16" rx="2" fill="#b91c1c"/></g>`;
  const arc = (d, w, op) => `<path d="${d}" stroke="#fde68a" stroke-width="${w}" fill="none" opacity="${op}" stroke-linecap="round"/>`;
  return `<svg viewBox="-150 -170 300 360" width="300" height="360" aria-hidden="true"><g class="arcs" opacity="0">${arc('M-95,-40 Q-120,40 -95,120', 4, 0.55)}${arc('M95,-40 Q120,40 95,120', 4, 0.55)}${arc('M-110,-10 Q-135,40 -110,90', 3, 0.3)}${arc('M110,-10 Q135,40 110,90', 3, 0.3)}</g>
    <g class="tb"><g class="body">${sticks}<defs><linearGradient id="den-lq" x1="0" x2="1"><stop offset="0" stop-color="#7f1d1d"/><stop offset=".35" stop-color="#dc2626"/><stop offset=".55" stop-color="#b91c1c"/><stop offset="1" stop-color="#5b0f0f"/></linearGradient></defs>
    <path d="M-48,0 L-42,150 Q0,162 42,150 L48,0 Z" fill="url(#den-lq)" stroke="#450a0a" stroke-width="2"/><ellipse cx="0" cy="0" rx="48" ry="11" fill="#3b0a0a" stroke="#fbbf24" stroke-width="4"/>
    <rect x="-47" y="18" width="94" height="7" fill="#fbbf24"/><rect x="-43" y="132" width="86" height="7" fill="#fbbf24"/><circle cx="0" cy="78" r="27" fill="#fde68a" stroke="#b45309" stroke-width="2"/>
    <text x="0" y="90" text-anchor="middle" font-family='${FONT_HAN}' font-weight="900" font-size="34" fill="#7f1d1d">籤</text></g></g></svg>`;
}
// opts: { again, han (số chữ Hán), glow (màu hào quang bậc), sound, onBeat(i, sign), onOut(), onOpen(), onEsc() }
export function openLac({ again, han, glow, sound, onBeat, onOut, onOpen, onEsc }) {
  const ov = document.createElement('div'); ov.className = 'den-lac';
  ov.innerHTML = `<div class="lx-t">${again ? 'Hôm nay gieo rồi, mai quay lại nhé' : 'Nghĩ điều muốn hỏi…'}</div><div class="lx-beads">${'<i></i>'.repeat(LAC_T.BEATS)}</div>
    <div class="lx-stage" title="Bấm vào ống để lắc">${tubeSvg()}<div class="lx-que"><svg viewBox="-30 -75 60 150" width="60" height="150"><ellipse rx="26" ry="70" fill="${glow}" opacity=".45"/><rect x="-6" y="-66" width="12" height="132" rx="4" fill="#f5deb0" stroke="#8a5a2b" stroke-width="1.5"/><rect x="-6" y="-66" width="12" height="26" rx="4" fill="#b91c1c"/></svg><b></b></div></div>
    <div class="lx-hint">${again ? '' : 'Bấm <kbd>Space</kbd> để lắc'}</div><div class="lx-esc">Esc: thoát</div>`;
  ov.querySelector('.lx-que b').textContent = han; // số chữ Hán (textContent, không qua HTML)
  ov.style.setProperty('--glow', glow);
  document.body.appendChild(ov);
  const S = lacNew(performance.now() / 1000, again), beads = ov.querySelectorAll('.lx-beads i'), tb = ov.querySelector('.tb'), arcs = ov.querySelector('.arcs');
  const sticks = [...ov.querySelectorAll('.st')].map((g) => ({ g, x: +g.dataset.x, r: +g.dataset.r, up: 0, v: 0 }));
  let beatAt = -9, sign = 1, raf = 0, done = false;
  const press = (repeat) => {
    const t = performance.now() / 1000; if (lacPress(S, t, repeat) !== 'beat') return;
    beatAt = t; sign = -sign; beads[S.beats - 1]?.classList.add('f'); ov.classList.remove('nudge');
    for (const s of sticks) s.up = 2 + Math.random() * 12;
    const pop = document.createElement('div'); pop.className = 'lx-pop'; pop.textContent = S.beats % 2 ? 'lạch' : 'cạch!'; pop.style.left = `${sign < 0 ? 22 : 62}%`; pop.style.setProperty('--r', `${sign < 0 ? -12 : 10}deg`);
    ov.appendChild(pop); setTimeout(() => pop.remove(), 700);
    sound?.play('knock'); onBeat?.(S.beats, sign);
  };
  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopPropagation(); e.preventDefault(); // nuốt phím: không đi lại / không mở gì khác khi đang lắc
    if (e.key === 'Escape') { close(); onEsc?.(); return; }
    if (e.key === ' ' || e.code === 'Space') press(e.repeat);
  };
  const onUp = (e) => { if (!e.metaKey && !e.ctrlKey) e.stopPropagation(); };
  addEventListener('keydown', onKey, true); addEventListener('keyup', onUp, true);
  ov.querySelector('.lx-stage').addEventListener('pointerdown', (e) => { e.preventDefault(); press(false); });
  function close() { if (done) return; done = true; cancelAnimationFrame(raf); removeEventListener('keydown', onKey, true); removeEventListener('keyup', onUp, true); ov.remove(); }
  const loop = () => {
    if (done) return;
    const t = performance.now() / 1000;
    for (const ev of lacTick(S, t)) {
      if (ev === 'nudge') ov.classList.add('nudge');
      if (ev === 'out') { ov.classList.add('out'); ov.classList.remove('nudge'); sound?.play('stick'); onOut?.(); ov.querySelector('.lx-t').textContent = again ? 'Quẻ hôm nay của bạn' : 'Một que rơi ra!'; ov.querySelector('.lx-hint').textContent = ''; }
      if (ev === 'open') { close(); onOpen?.(); return; }
    }
    const k = beatK(t - beatAt);
    tb.setAttribute('transform', `rotate(${(sign * 16 * k).toFixed(2)})`);
    arcs.setAttribute('opacity', (k * 0.9).toFixed(2));
    for (const s of sticks) { s.up *= Math.exp(-(1 / 60) * 9); s.g.setAttribute('transform', `translate(${s.x},${(-s.up * k).toFixed(1)}) rotate(${s.r})`); }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return { close, state: S, press };
}
