// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy MÁY ĐÁ ĐÙI + MÁY ĐẠP CHÂN = TÂNG CẦU (thiết kế gym, đã duyệt mockup 66 ngày 02/11; thay "một thanh" 19.6 cho hai máy này
// Leg Day "Đá đổ chai" giữ bộ máy riêng engines/kick.js). Quả cầu rơi xuống chân; bóng mờ dưới sàn + mũi tên báo bên rơi, VÒNG SÁNG KHÉP DẦN báo lúc đá.
// Đá đùi: rơi bên nào bấm phím bên đó (← chân trái / → chân phải), không luân phiên (tối đa 3 lần liền một bên). Máy đạp chân: cầu rơi lên bàn đạp, Space.
// Đá trong ±W1 s quanh lúc vòng khép = CHUẨN; ±W2 = sớm / muộn (cầu bay lệch nhưng còn, vẫn tính cú). Bấm sớm hơn nữa hoặc nhầm chân khi cầu sắp tới = hụt (khoá quả đó).
// Không đá: cầu rơi đất −1 ❤️ (rồi quả mới). Đạt: q.kicks (20) cú. Cầu rơi nhanh dần; lượt 2–3 (o.tries ≥ 1) nhanh hơn và có lúc 2 quả.
// 3 tim (Khóc ra máu: 1, cửa sổ −30 %). o.hard: cửa sổ −5 % mỗi nấc. o.teach: cầu rơi chậm, rơi đất không mất tim (một câu nhắc). o.auto: tự đá đúng lúc.
// e.done = số cú. o.fx('act', 'legs:combo' | 'legs:ko'). Toạ độ thiết kế cao H0 = 300.
import { clamp, JC, clear, text } from './kit.js';

export const H0 = 300, GY = 262, FOOT_Y = 226, W1 = 0.12, W2 = 0.3, EARLY = 0.6;
export function make(q, o) {
  const teach = !!o.teach, auto = !!o.auto, blood = !!q.blood, hard = o.hard || 1, tries = o.tries || 0, total = q.kicks || 20, H3 = teach ? 3 : blood ? 1 : 3, say = (s, c) => o.say?.(s, c);
  const two = !!q.side || q.seat?.[0] === 'legext', k = clamp(2 - hard, 0.75, 1) * (blood ? 0.7 : 1), w1 = W1 * k, w2 = W2 * k;
  let seed = 53 + (o.seed ?? 0) + tries * 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const e = { t: 0, res: null, done: 0, hearts: H3, chain: 0, best: 0, perfect: 0, balls: [], hold: false, kickAt: -9, kickSide: null, hitAt: -9, perfAt: -9, drive: { phase: 0.1, w: 1.6, strain: 0, side: null, speed: 1 } };
  let msg = null, msgAt = -9, last = null, run = 0, spawnAt = 0.6;
  const end = (ok, why) => { if (!e.res) e.res = { ok, stars: ok ? Math.max(1, Math.min(3, e.hearts)) : 0, why }; };
  const fall = () => (teach ? 1.9 : Math.max(0.8, 1.25 - e.done * 0.015) * (tries >= 1 ? 0.88 : 1));
  const pickSide = () => { if (!two) return 'space'; let s = rnd() < 0.5 ? 'left' : 'right'; if (s === last && run >= 3) s = s === 'left' ? 'right' : 'left'; run = s === last ? run + 1 : 1; last = s; return s; };
  const spawn = (at, side) => { const T = fall(); e.balls.push({ side: side || pickSide(), t0: at, tHit: at + T, T, lock: false, up: 0 }); };
  const keyOf = (b) => b.side;
  const kick = (b, err) => {
    const ok = Math.abs(err) <= w1; e.done++; e.chain++; e.best = Math.max(e.best, e.chain); e.kickAt = e.t; e.kickSide = b.side;
    if (ok) { e.perfect++; e.perfAt = e.t; say(e.chain > 1 ? `CHUẨN! ×${e.chain}` : 'CHUẨN!', JC[2]); } else say(err < 0 ? 'Sớm chút' : 'Muộn chút', JC[1]);
    o.sfx?.('hit'); if (e.chain % 10 === 0) o.fx?.('act', 'legs:combo');
    e.balls.splice(e.balls.indexOf(b), 1);
    if (e.done >= total) return end(true, `Tâng ${total} cú · chuỗi dài nhất ${e.best} · còn ${e.hearts} ❤️`);
    if (e.done + e.balls.length < total) spawn(e.t + 0.15, null); // cầu bay lên rồi rơi lại (bên mới)
    if (tries >= 1 && !teach && e.done >= 8 && e.balls.length < 2 && e.done + 1 < total && rnd() < 0.15) spawn(e.t + 0.5); // có lúc 2 quả
  };
  e.down = (k2) => {
    if (e.hold || e.res || !['space', 'left', 'right'].includes(k2)) return; if (two ? k2 === 'space' : k2 !== 'space') return; e.hold = k2;
    const cand = e.balls.filter((b) => !b.lock && b.tHit - e.t < EARLY).sort((a, b) => a.tHit - b.tHit), b = cand.find((x) => keyOf(x) === k2) || cand[0];
    if (!b) return;
    const err = e.t - b.tHit;
    if (keyOf(b) !== k2) { if (teach) { msg = `Cầu rơi bên ${b.side === 'left' ? 'TRÁI: bấm ←' : 'PHẢI: bấm →'}`; msgAt = e.t; return; } b.lock = true; o.sfx?.('miss'); say('Nhầm chân!', JC[0]); return; }
    if (err < -w2) { if (teach) { msg = 'Sớm quá! Chờ vòng sáng khép vào chân'; msgAt = e.t; return; } b.lock = true; o.sfx?.('miss'); say('Hụt! sớm quá', JC[0]); return; }
    kick(b, err);
  };
  e.up = (k2) => { if (k2 === e.hold) e.hold = false; };
  e.step = (dt) => {
    if (e.res) return;
    e.t += dt;
    if (spawnAt != null && e.t >= spawnAt) { spawnAt = null; spawn(e.t); }
    if (auto) for (const b of [...e.balls]) if (!b.lock && e.t >= b.tHit - 0.005) { e.down(keyOf(b)); e.up(keyOf(b)); }
    for (const b of [...e.balls]) {
      if (e.t <= b.tHit + w2) continue;
      if (teach) { b.t0 = e.t; b.tHit = e.t + b.T; b.lock = false; msg = 'Cầu rơi rồi! Bấm khi vòng sáng khép vào chân'; msgAt = e.t; continue; }
      e.balls.splice(e.balls.indexOf(b), 1); e.hearts--; e.chain = 0; e.hitAt = e.t; o.sfx?.('miss'); o.fx?.('act', 'legs:ko'); say('💫 Rơi cầu!', JC[0]);
      if (e.hearts <= 0) return end(false, `Hết tim · tâng ${e.done}/${total} cú`);
      if (!e.balls.length) spawn(e.t + 0.6);
    }
    const a = e.t - e.kickAt; e.drive.phase = a < 0.45 ? 0.1 + 0.76 * Math.sin((a / 0.45) * Math.PI) : 0.1; e.drive.side = two ? (a < 0.45 ? e.kickSide : null) : null;
  };
  const next = () => e.balls.filter((b) => !b.lock).sort((a, b) => a.tHit - b.tHit)[0];
  e.teachSt = () => { const b = next(), u = b ? b.tHit - e.t : 9; return { st: !b ? 'wait' : u < w2 ? 'now' : 'fall', key: b?.side || 'space', kl: b ? (b.side === 'left' ? '←' : b.side === 'right' ? '→' : 'Space') : 'Space', msg: e.t - msgAt < 2 ? msg : null, done: e.done }; };
  e.nextKey = () => (two ? next()?.side || null : null);
  e.cue = () => ({ side: e.drive.side, balls: e.balls, hearts: e.hearts });
  // Sân chơi: tường, người ngồi máy nhìn chính diện (đá đùi: 2 cẳng chân; đạp chân: bàn đạp giữa), cầu lông rơi xuống chân, bóng mờ + mũi tên, vòng sáng khép;
  // ô HUD trái (số cú 🔁 · tim · ô ← → hoặc Space).
  e.lane = (g, w, h) => {
    const s0 = h / H0, W0 = w / s0, cx = W0 * 0.58; clear(g, w, h); g.save(); g.scale(s0, s0);
    g.fillStyle = '#cbd5e1'; g.fillRect(0, 0, W0, H0); g.fillStyle = '#e2e8f0'; g.strokeStyle = '#94a3b8'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(20 + i * (W0 / 4), 16, W0 / 4 - 40, 40, 6); g.fill(); g.stroke(); }
    g.fillStyle = '#6b7280'; g.fillRect(0, GY, W0, H0 - GY);
    const fx = (sd) => cx + (sd === 'left' ? -46 : sd === 'right' ? 46 : 0), ka = e.t - e.kickAt;
    // máy + người
    g.fillStyle = '#334155'; g.fillRect(cx - 60, 120, 120, 70); g.fillRect(cx - 50, 186, 100, 12); g.fillRect(cx - 6, 198, 12, GY - 198);
    g.fillStyle = '#ef4444'; g.beginPath(); g.roundRect(cx - 22, 130, 44, 56, 10); g.fill(); g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(cx, 116, 14, 0, 7); g.fill(); g.fillStyle = '#111827'; g.fillRect(cx - 14, 106, 28, 5);
    g.strokeStyle = '#fcd34d'; g.lineWidth = 7; g.lineCap = 'round'; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(cx + sd * 20, 140); g.lineTo(cx + sd * 40, 172); g.stroke(); }
    g.strokeStyle = '#1d4ed8'; g.lineWidth = 11;
    if (two) for (const sd of ['left', 'right']) { const up = ka < 0.45 && e.kickSide === sd ? Math.sin((ka / 0.45) * Math.PI) : 0, x = fx(sd); g.beginPath(); g.moveTo(cx + (sd === 'left' ? -12 : 12), 192); g.lineTo(x, FOOT_Y - up * 34); g.stroke(); }
    else { const up = ka < 0.45 ? Math.sin((ka / 0.45) * Math.PI) : 0; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(cx + sd * 12, 192); g.lineTo(cx + sd * 16, FOOT_Y - up * 26); g.stroke(); } g.fillStyle = '#94a3b8'; g.fillRect(cx - 40, FOOT_Y - up * 26 + 4, 80, 8); } // bàn đạp
    for (const b of e.balls) { // bóng mờ + mũi tên, vòng khép, cầu
      const x = fx(b.side), u = clamp((b.tHit - e.t) / b.T), y = FOOT_Y - 8 - 190 * u;
      g.fillStyle = `rgba(15,23,42,${0.12 + 0.2 * (1 - u)})`; g.beginPath(); g.ellipse(x, GY + 8, 22, 5, 0, 0, 7); g.fill();
      if (two) text(g, b.side === 'left' ? '←' : '→', x, GY + 24, 16, '#facc15', 'center', 900);
      if (!b.lock) { g.strokeStyle = Math.abs(b.tHit - e.t) <= w1 ? '#facc15' : 'rgba(250,204,21,.7)'; g.lineWidth = 4; g.beginPath(); g.arc(x, FOOT_Y, 16 + 54 * clamp((b.tHit - e.t) / 0.9), 0, 7); g.stroke(); }
      shuttle(g, x, y, b.lock);
    }
    if (ka < 0.5) shuttle(g, fx(e.kickSide), FOOT_Y - 20 - ka * 380, false);
    g.restore();
    g.fillStyle = 'rgba(15,23,42,.88)'; g.beginPath(); g.roundRect(8, 8, 92, 82, 10); g.fill();
    text(g, `${e.done} 🔁`, 54, 24, 18, '#fff', 'center', 900); text(g, '❤️'.repeat(Math.max(0, e.hearts)) + '🤍'.repeat(Math.max(0, H3 - e.hearts)), 54, 44, 11, '#fff', 'center', 900);
    const nk = e.nextKey(), keys = two ? [['left', '←', 20], ['right', '→', 58]] : [['space', 'Space', 22]];
    for (const [kk, lab, x] of keys) { const on = e.hold === kk, nx = nk === kk, ww = two ? 30 : 64; g.fillStyle = on ? '#fef9c3' : nx ? '#f8fafc' : 'rgba(51,65,85,.9)'; g.beginPath(); g.roundRect(x, 58, ww, 24, 6); g.fill(); g.strokeStyle = on || nx ? '#facc15' : '#475569'; g.lineWidth = 2; g.stroke(); text(g, lab, x + ww / 2, 70, two ? 15 : 12, on || nx ? '#0f172a' : '#94a3b8', 'center', 900); }
    if (e.t - e.perfAt < 0.8) text(g, e.chain > 1 ? `CHUẨN! ×${e.chain}` : 'CHUẨN!', w * 0.78, 50 - (e.t - e.perfAt) * 18, 17, '#f59e0b', 'center', 900);
  };
  e.stat = () => ({ big: `${e.done}/${total}`, label: 'CÚ TÂNG', sub: `${q.name} · chuỗi ${e.chain}` });
  e.goal = () => ({ text: `Tâng ${e.done}/${total} · chuỗi ${e.chain} · ${'❤️'.repeat(Math.max(0, e.hearts))}`, p: e.done / total });
  e.howto = { goal: two ? `Cầu rơi xuống chân nào thì bấm phím chân đó (← trái / → phải) khi vòng sáng khép lại. Để cầu rơi đất mất 1 tim (3 tim). Tâng ${total} cú là đạt.` : `Cầu rơi lên bàn đạp: bấm Space khi vòng sáng khép lại để cầu nảy lên. Để cầu rơi đất mất 1 tim (3 tim). Tâng ${total} cú là đạt.`, keys: two ? [['left', '←', 'chân trái'], ['right', '→', 'chân phải']] : [['space', 'Space', 'đạp']] };
  e.hint = [];
  e.tip = () => null;
  return e;
}
function shuttle(g, x, y, lock) { // quả cầu lông: lông trắng hình nón + đế đỏ
  g.save(); g.translate(x, y); g.globalAlpha = lock ? 0.45 : 1;
  g.fillStyle = '#f8fafc'; g.strokeStyle = '#94a3b8'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-13, -22); g.lineTo(13, -22); g.lineTo(6, 0); g.lineTo(-6, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#dc2626'; g.beginPath(); g.arc(0, 3, 6, 0, 7); g.fill();
  g.restore();
}
