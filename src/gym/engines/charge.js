// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy GIÁ SQUAT = GIỮ LẤY ĐÀ, đập bóng bay (thiết kế gym, đã duyệt mockup 64 ngày 02/11; mọi dạng squat; thay "một thanh" 18.2)
// bóng bay treo trên đầu ở các độ cao khác nhau. GIỮ Space = ngồi sâu dần (vòng lực đầy dần, vạch vàng báo đỉnh nhảy), THẢ = bật nhảy; đỉnh nhảy chạm bóng = BỤP.
// Ngắn quá: hụt dưới (không mất tim). Dài quá: đụng xà trần, −1 ❤️. Giữ quá HOLD_MAX s: đùi mỏi, tự đứng dậy, tính trượt. Mỗi bóng một lần nhảy.
// Đạt: nổ q.needPop (7) / q.balloons (10) bóng; bóng 🧋 +3 điểm. Lượt 2–3 (o.tries ≥ 1): bóng trôi ngang chậm, chỉ nổ khi bóng ở trên đầu lúc chạm đỉnh.
// 3 tim (Khóc ra máu: 1, vùng trúng −30 %). o.hard: vùng trúng −5 % mỗi nấc. o.teach: bóng to, trượt không mất tim và thử lại đúng bóng đó.
// o.auto: tự giữ tới đúng độ cao rồi thả (xem mẫu). e.done = số bóng đã nổ. o.fx('act', 'squat:pop' | 'squat:ko'). Toạ độ thiết kế cao H0 = 300.
import { clamp, JC, clear, text } from './kit.js';

export const H0 = 300, GY = 262, BODY = 84, CEIL = 24, CH = 1.0, HOLD_MAX = 2, J0 = 20, JMAX = 172, R = 18, AIR = 0.6;
export const jumpOf = (d) => J0 + clamp(d) * (JMAX - J0); // độ cao bật (px, đỉnh đầu nhô lên) theo độ sâu 0..1
export function make(q, o) {
  const teach = !!o.teach, auto = !!o.auto, blood = !!q.blood, hard = o.hard || 1, tries = o.tries || 0, total = q.balloons || 10, need = q.needPop ?? Math.min(total, 7), H3 = teach ? 3 : blood ? 1 : 3, say = (s, c) => o.say?.(s, c);
  const tol = R * (teach ? 1.6 : 1) * clamp(2 - hard, 0.75, 1) * (blood ? 0.7 : 1), drift = tries >= 1 && !teach ? 40 : 0;
  let seed = 41 + (o.seed ?? 0) + tries * 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const e = { t: 0, res: null, done: 0, tried: 0, hearts: H3, score: 0, d: 0, hold: false, charging: false, air: -1, J: 0, out: null, ball: null, pops: [], hitAt: -9, popAt: -9, jumpAt: null, wait: 0.4, drive: { phase: 1, w: 1.6, strain: 0, side: null, speed: 1 } };
  let msg = null, msgAt = -9, ph = rnd() * 6;
  const end = (ok, why) => { if (!e.res) e.res = { ok, stars: ok ? (e.done >= total ? 3 : e.done >= need + 2 ? 2 : 1) : 0, why }; };
  const newBall = () => { e.ball = { h: 40 + rnd() * 90, cup: !teach && rnd() < 0.2, x: 0 }; ph = rnd() * 6; };
  const bx = () => (drift ? Math.sin(e.t * 1.2 + ph) * drift : 0);
  const settle = () => { // sau mỗi lần nhảy / mỏi chân: hết bóng thì chấm, không thì bóng mới
    if (teach && e.out !== 'pop') return; // dạy: thử lại đúng bóng đó
    e.tried++; e.ball = null;
    if (e.done >= need && e.tried >= total) return end(true, `Nổ ${e.done}/${total} bóng · còn ${e.hearts} ❤️`);
    if (e.done + (total - e.tried) < need) return end(false, `Nổ ${e.done}/${total} bóng (cần ${need})`);
    if (e.tried >= total) return end(e.done >= need, `Nổ ${e.done}/${total} bóng`);
  };
  const release = () => {
    if (!e.charging) return; e.charging = false; const b = e.ball; if (!b) return;
    e.J = jumpOf(e.d); e.air = 0; e.jumpAt = e.t; e.d = 0; o.sfx?.('tick');
    const off = Math.abs(bx()) > 26, dj = e.J - b.h;
    e.out = Math.abs(dj) <= tol && !off ? 'pop' : dj > tol ? 'ceil' : 'short';
  };
  e.down = (k) => { if (k !== 'space' || e.hold || e.res) return; e.hold = true; if (e.air < 0 && e.ball && e.wait <= 0) { e.charging = true; e.d = 0; e.holdT = 0; } };
  e.up = (k) => { if (k !== 'space') return; e.hold = false; release(); };
  e.step = (dt) => {
    if (e.res) return;
    e.t += dt;
    if (!e.ball && e.air < 0) { e.wait -= dt; if (e.wait <= 0) { newBall(); e.wait = 0.6; } } // bóng mới bay lên vào chỗ trong 0,6 s
    if (e.ball && e.wait > 0) e.wait -= dt;
    if (auto && e.ball && e.air < 0 && e.wait <= 0) { if (!e.charging && Math.abs(bx()) < 12) e.down('space'); else if (e.charging && jumpOf(e.d) >= e.ball.h) e.up('space'); }
    if (e.charging) {
      e.d = Math.min(1, e.d + dt / CH); e.holdT += dt;
      if (e.holdT >= HOLD_MAX) { e.charging = false; e.d = 0; e.out = 'tired'; o.sfx?.('miss'); say('Mỏi đùi! đứng dậy', JC[0]); if (teach) { msg = 'Giữ lâu quá! Thả khi vạch vàng chạm bóng'; msgAt = e.t; } settle(); e.wait = 0.6; }
    }
    if (e.air >= 0) {
      const a0 = e.air; e.air += dt;
      if (a0 < AIR / 2 && e.air >= AIR / 2) { // tới đỉnh: chấm
        const b = e.ball;
        if (e.out === 'pop') { e.done++; e.score += b.cup ? 3 : 1; e.popAt = e.t; e.pops.push({ x: bx(), h: b.h, at: e.t }); o.sfx?.('hit'); say(b.cup ? 'BỤP! 🧋 +3' : 'BỤP!', JC[2]); if (b.cup || e.done === need) o.fx?.('act', 'squat:pop'); }
        else if (e.out === 'ceil') { o.sfx?.('miss'); if (teach) { msg = 'Giữ lâu quá, đụng trần! Thả sớm hơn chút'; msgAt = e.t; } else { e.hearts--; e.hitAt = e.t; o.fx?.('act', 'squat:ko'); say('💫 Đụng trần!', JC[0]); if (e.hearts <= 0) return end(false, `Hết tim · nổ ${e.done}/${total} bóng`); } }
        else { o.sfx?.('miss'); say('Hụt dưới', JC[0]); if (teach) { msg = 'Thấp quá! Giữ lâu hơn chút rồi mới thả'; msgAt = e.t; } }
      }
      if (e.air >= AIR) { e.air = -1; settle(); e.wait = 0.9; }
    }
    e.drive.phase = e.charging ? 1 - 0.86 * e.d : 1; e.drive.strain = e.charging ? e.d : 0;
  };
  e.teachSt = () => ({ st: e.charging ? (jumpOf(e.d) >= (e.ball?.h ?? 0) - tol * 0.5 ? 'let' : 'charge') : e.air >= 0 ? 'air' : 'aim', kl: 'Space', msg: e.t - msgAt < 2 ? msg : null, done: e.done });
  e.nextKey = () => null;
  e.cue = () => ({ ball: e.ball && { ...e.ball, x: bx() }, d: e.d, charging: e.charging, air: e.air, tol, hearts: e.hearts });
  // Sân chơi: tường + xà trần, bóng bay (dây), người squat 2D (ngồi sâu theo lực, bật theo nhảy), vạch vàng đỉnh nhảy, vòng lực; ô HUD trái (🎈 nổ / tổng · tim · giữ Space).
  e.lane = (g, w, h) => {
    const k = h / H0, W0 = w / k, cx = W0 * 0.58; clear(g, w, h); g.save(); g.scale(k, k);
    g.fillStyle = '#cbd5e1'; g.fillRect(0, 0, W0, H0); g.fillStyle = '#94a3b8'; g.fillRect(0, CEIL - 10, W0, 10); // xà trần
    g.fillStyle = '#6b7280'; g.fillRect(0, GY, W0, H0 - GY);
    const head = GY - BODY;
    if (e.ball) { const b = e.ball, x = cx + bx(), y = head - b.h + Math.max(0, e.wait) * 200; g.strokeStyle = '#475569'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y + R); g.quadraticCurveTo(x - 6, y + R + 22, x + 2, y + R + 44); g.stroke(); g.fillStyle = b.cup ? '#a855f7' : '#f43f5e'; g.beginPath(); g.ellipse(x, y, R * (teach ? 1.4 : 1), R * 1.15 * (teach ? 1.4 : 1), 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(x - 6, y - 7, 4, 0, 7); g.fill(); if (b.cup) text(g, '🧋', x, y + 1, 14); }
    for (const p of e.pops) { const a = e.t - p.at; if (a < 0.5) { g.strokeStyle = `rgba(244,63,94,${1 - a * 2})`; g.lineWidth = 3; for (let i = 0; i < 8; i++) { const an = (i / 8) * 6.28, r1 = 10 + a * 50; g.beginPath(); g.moveTo(cx + p.x + Math.cos(an) * r1 * 0.5, head - p.h + Math.sin(an) * r1 * 0.5); g.lineTo(cx + p.x + Math.cos(an) * r1, head - p.h + Math.sin(an) * r1); g.stroke(); } } }
    const up = e.air >= 0 ? Math.min(e.J, head - CEIL) * Math.sin((e.air / AIR) * Math.PI) : 0;
    if (e.charging && e.ball) { const J = Math.min(jumpOf(e.d), head - CEIL), y = head - J; g.strokeStyle = '#facc15'; g.setLineDash([5, 5]); g.lineWidth = 3; g.beginPath(); g.moveTo(cx, head - 4); g.lineTo(cx, y); g.stroke(); g.setLineDash([]); g.fillStyle = '#facc15'; g.beginPath(); g.moveTo(cx - 8, y + 8); g.lineTo(cx, y); g.lineTo(cx + 8, y + 8); g.fill(); }
    const fl = e.t - e.hitAt < 1.5 && Math.floor(e.t * 10) % 2; if (!fl) squatter(g, cx, GY - up, e.charging ? e.d : 0, e.t - e.hitAt < 0.6);
    g.lineWidth = 7; g.strokeStyle = '#334155'; g.beginPath(); g.arc(cx + 70, GY - 50, 20, 0, 7); g.stroke(); g.strokeStyle = e.d > 0.95 ? '#ef4444' : '#22c55e'; g.beginPath(); g.arc(cx + 70, GY - 50, 20, -Math.PI / 2, -Math.PI / 2 + 6.283 * e.d); g.stroke(); // vòng lực
    g.restore();
    g.fillStyle = 'rgba(15,23,42,.88)'; g.beginPath(); g.roundRect(8, 8, 92, 82, 10); g.fill();
    text(g, `🎈 ${e.done} / ${total}`, 54, 24, 15, '#fff', 'center', 900); text(g, '❤️'.repeat(Math.max(0, e.hearts)) + '🤍'.repeat(Math.max(0, H3 - e.hearts)), 54, 44, 11, '#fff', 'center', 900);
    g.fillStyle = e.hold ? '#fef9c3' : '#f8fafc'; g.beginPath(); g.roundRect(14, 58, 80, 22, 6); g.fill(); g.strokeStyle = e.hold ? '#facc15' : '#475569'; g.lineWidth = 2; g.stroke(); text(g, 'giữ Space', 54, 69, 12, '#0f172a', 'center', 900);
    if (e.t - e.popAt < 0.8) text(g, 'BỤP!', w * 0.78, 50 - (e.t - e.popAt) * 18, 20, '#f59e0b', 'center', 900);
  };
  e.stat = () => ({ big: `${e.done}/${total}`, label: 'BÓNG NỔ', sub: `${q.name} · cần ${need}` });
  e.goal = () => ({ text: `🎈 ${e.done}/${total} (cần ${need}) · bóng ${Math.min(total, e.tried + 1)} · ${'❤️'.repeat(Math.max(0, e.hearts))}`, p: e.tried / total });
  e.howto = { goal: `GIỮ Space = ngồi sâu tích lực (vạch vàng báo đỉnh nhảy), THẢ = bật lên. Đỉnh nhảy chạm bóng là BỤP; thấp quá hụt, cao quá đụng trần mất 1 tim. Nổ ${need}/${total} bóng là đạt.`, keys: [['space', 'GIỮ SPACE', 'thả = bật']] };
  e.hint = [];
  e.tip = () => null;
  return e;
}
function squatter(g, x, y, d, hurt) { // người squat 2D nhìn chính diện: ngồi sâu theo d (0..1), gối dang ra
  const sq = d * 30; g.save(); g.translate(x, y); g.lineCap = 'round';
  g.strokeStyle = '#1d4ed8'; g.lineWidth = 10; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 7, -40 + sq); g.lineTo(s * (12 + d * 18), -20 + sq * 0.5); g.lineTo(s * 10, 0); g.stroke(); }
  g.fillStyle = '#ef4444'; g.beginPath(); g.roundRect(-13, -72 + sq, 26, 36, 9); g.fill();
  g.strokeStyle = '#fcd34d'; g.lineWidth = 6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 11, -66 + sq); g.lineTo(s * 22, -50 + sq - d * 10); g.lineTo(s * 14, -40 + sq - d * 14); g.stroke(); }
  g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(0, -82 + sq, 11, 0, 7); g.fill(); g.fillStyle = '#111827'; g.fillRect(-11, -90 + sq, 22, 4);
  if (hurt) text(g, '💫', 0, -102 + sq, 14);
  g.restore();
}
