// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy MÁY CHÈO = ZIG ZAG trên sông (thiết kế gym, đã duyệt mockup 65 ngày 02/11; mọi dạng chèo; thay "một thanh" 19.6)
// nhìn từ trên, thuyền tự trôi chéo; Space = một nhát chèo bên kia, thuyền bẻ hướng ngược lại. Sông uốn khúc: chạm bờ 💫 −1 ❤️, thuyền dội về giữa, bất tử 1,5 s.
// Phao cam +1, ly 🧋 +3, qua một khúc sát mép (< 10 px, không chạm) = SÁT MÉP +1. Đạt: chèo đủ q.dist m (mặc định 600, ~60 s; 16 px = 1 m).
// Lượt 2–3 (o.tries ≥ 1): sông hẹp hơn, cua gấp hơn. Thuyền rồng (q.drum): trống mỗi 0,75 s, chèo trúng nhịp ±0,13 s thì thuyền vọt (× 1,35 trong 0,5 s).
// Nước rút (q.mode 'rowrace'): thuyền HLV mờ chèo đều 600 m / 62 s để đua (chỉ khoe, không đổi luật đạt). 3 tim (Khóc ra máu: 1, sông hẹp 30 %).
// o.hard: nhanh hơn 5 % mỗi nấc. o.teach: sông rộng gấp đôi, chạm bờ không mất tim (một câu nhắc). o.auto: tự chèo giữ giữa sông. e.done = số nhát chèo.
// o.fx('act', 'row:ko' | 'row:win'). Toạ độ thiết kế cao H0 = 300 (thuyền ở BY), x logic quanh tâm canvas.
import { clamp, JC, clear, text } from './kit.js';

export const H0 = 300, BY = 236, PX_M = 16, SLANT = 0.9, BR = 12;
export function make(q, o) {
  const teach = !!o.teach, auto = !!o.auto, blood = !!q.blood, hard = o.hard || 1, tries = o.tries || 0, dist = q.dist || 600, H3 = teach ? 3 : blood ? 1 : 3, say = (s, c) => o.say?.(s, c);
  const hw = (tries >= 1 ? 62 : 74) * (teach ? 2 : 1) * (blood ? 0.7 : 1) * clamp(2 - hard, 0.8, 1), bend = tries >= 1 ? 0.75 : 0.55, ghost = q.mode === 'rowrace';
  let seed = 31 + (o.seed ?? 0) + tries * 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const e = { t: 0, res: null, done: 0, hearts: H3, s: 0, m: 0, x: 0, dir: 1, score: 0, cups: 0, edge: 0, hitAt: -9, strokeAt: -9, boostAt: -9, edgeAt: -9, hold: false, pts: [{ s: -400, x: 0 }, { s: 140, x: 0 }], items: [], gs: 0, drive: { phase: 0.1, w: 2.2, strain: 0, side: null, speed: 1 } };
  let sg = 1, segMin = 1e9, segEnd = 140, msg = null, msgAt = -9, beatAt = 0.75;
  const end = (ok, why) => { if (!e.res) e.res = { ok, stars: ok ? Math.max(1, Math.min(3, e.hearts)) : 0, why }; };
  const grow = () => { // thêm khúc sông tới quá tầm nhìn
    while (e.pts[e.pts.length - 1].s < e.s + 600) {
      const p = e.pts[e.pts.length - 1], len = 150 + rnd() * 150; let sl = sg * SLANT * bend * (0.7 + 0.3 * rnd()); if (Math.abs(p.x + sl * len) > 140) sl = -sl;
      sg = -Math.sign(sl); e.pts.push({ s: p.s + len, x: p.x + sl * len });
      const r = rnd(); if (!teach && r < 0.55) e.items.push({ s: p.s + len * 0.5, x: p.x + sl * len * 0.5 + (rnd() - 0.5) * hw * 0.8, k: r < 0.12 ? 'cup' : 'buoy', got: false });
    }
  };
  const cx = (s) => { const P = e.pts; for (let i = 1; i < P.length; i++) if (P[i].s >= s) { const a = P[i - 1], b = P[i]; return a.x + ((b.x - a.x) * (s - a.s)) / (b.s - a.s); } return P[P.length - 1].x; };
  grow();
  const sp = () => (teach ? 0.6 : 1) * Math.min(200, 140 + e.t * 0.8) * hard * (e.t - e.boostAt < 0.5 ? 1.35 : 1);
  e.down = (k) => {
    if (k !== 'space' || e.hold || e.res) return; e.hold = true; e.dir = -e.dir; e.done++; e.strokeAt = e.t; o.sfx?.('tick');
    if (q.drum && Math.abs(e.t - (beatAt - 0.75)) < 0.13 || q.drum && Math.abs(e.t - beatAt) < 0.13) { e.boostAt = e.t; say('VỌT! 🥁', '#38bdf8'); o.fx?.('glide'); }
  };
  e.up = (k) => { if (k === 'space') e.hold = false; };
  e.step = (dt) => {
    if (e.res) return;
    e.t += dt; const v = sp();
    if (q.drum && e.t >= beatAt) { beatAt += 0.75; o.sfx?.(e.m > dist / 2 ? 'drum2' : 'drum'); }
    if (auto) { const tx = cx(e.s + 30); if ((e.x < tx - 8 && e.dir < 0) || (e.x > tx + 8 && e.dir > 0)) { e.down('space'); e.up('space'); } }
    e.s += v * dt; e.x += e.dir * SLANT * v * dt; e.m = e.s / PX_M; e.gs += (dist * PX_M / 62) * dt; grow();
    const c = cx(e.s), off = Math.abs(e.x - c), margin = hw - BR - off;
    if (margin < 0) {
      if (teach) { e.x = c; msg = 'Chạm bờ rồi! Bấm Space để bẻ hướng sớm hơn'; msgAt = e.t; }
      else if (e.t - e.hitAt > 1.5) { e.hitAt = e.t; e.hearts--; e.x = c; segMin = 1e9; o.sfx?.('miss'); o.fx?.('act', 'row:ko'); say('💫 Chạm bờ!', JC[0]); if (e.hearts <= 0) return end(false, `Hết tim · chèo ${Math.floor(e.m)} m`); }
      else e.x = c + Math.sign(e.x - c) * (hw - BR);
    } else segMin = Math.min(segMin, margin);
    while (e.s > segEnd) { const nx = e.pts.find((p) => p.s > segEnd); if (!teach && segMin < 10 && e.t - e.hitAt > 1.5) { e.edge++; e.score++; e.edgeAt = e.t; say('SÁT MÉP! +1', JC[2]); o.sfx?.('hit'); } segMin = 1e9; segEnd = nx ? nx.s : e.s + 1e9; }
    for (const it of e.items) if (!it.got && Math.abs(it.s - e.s) < 16 && Math.abs(it.x - e.x) < 20) { it.got = true; if (it.k === 'cup') { e.cups++; e.score += 3; } else e.score++; o.sfx?.('hit'); }
    e.items = e.items.filter((it) => it.s > e.s - 300); if (e.pts.length > 12 && e.pts[2].s < e.s - 400) e.pts.shift();
    if (e.m >= dist) { o.fx?.('act', 'row:win'); return end(true, `Chèo ${dist} m · còn ${e.hearts} ❤️ · ${e.score} điểm`); }
    const a = e.t - e.strokeAt; e.drive.phase = a < 0.7 ? 0.1 + 0.8 * Math.sin((a / 0.7) * Math.PI) : 0.1;
  };
  e.teachSt = () => { const tx = cx(e.s + 60), want = (e.x < tx - 8 && e.dir < 0) || (e.x > tx + 8 && e.dir > 0); return { st: want ? 'turn' : 'glide', kl: 'Space', msg: e.t - msgAt < 2 ? msg : null, done: e.done }; };
  e.nextKey = () => null;
  e.cue = () => ({ x: e.x, dir: e.dir, c: cx(e.s), hw, s: e.s, hearts: e.hearts });
  // Sân chơi: bãi cỏ + cây, sông uốn (cát viền vàng), phao / ly, thuyền + người chèo (mái chèo quạt bên vừa chèo), thuyền HLV mờ; ô HUD trái (mét · tim · Space).
  e.lane = (g, w, h) => {
    const k = h / H0, W0 = w / k, X0 = W0 * 0.56; clear(g, w, h); g.save(); g.scale(k, k);
    g.fillStyle = '#86efac'; g.fillRect(0, 0, W0, H0);
    g.fillStyle = '#22c55e'; for (let i = Math.floor((e.s - 80) / 60); i < (e.s + H0) / 60; i++) { const r = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1, x = r * W0, y = BY - (i * 60 - e.s); g.beginPath(); g.arc(x, y, 10 + r * 10, 0, 7); g.fill(); }
    const L = [], R = []; for (let y = -10; y <= H0 + 10; y += 10) { const c = X0 + cx(e.s + BY - y); L.push([c - hw, y]); R.push([c + hw, y]); }
    g.fillStyle = '#38bdf8'; g.beginPath(); L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]); g.fill();
    g.strokeStyle = '#fde68a'; g.lineWidth = 7; for (const S of [L, R]) { g.beginPath(); S.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
    for (const it of e.items) { if (it.got) continue; const y = BY - (it.s - e.s), x = X0 + it.x; if (it.k === 'cup') { g.font = '22px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🧋', x, y); } else { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillStyle = '#f97316'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); } }
    if (ghost) { const y = BY - (e.gs - e.s); if (y > -30 && y < H0 + 30) { g.globalAlpha = 0.4; boat(g, X0 + cx(e.gs), y, 0, 9, '#64748b'); g.globalAlpha = 1; text(g, 'HLV', X0 + cx(e.gs), y - 30, 11, '#334155', 'center', 900); } }
    const fl = e.t - e.hitAt < 1.5 && Math.floor(e.t * 10) % 2; if (!fl) boat(g, X0 + e.x, BY, e.dir, e.t - e.strokeAt, '#f97316');
    g.restore();
    g.fillStyle = 'rgba(15,23,42,.88)'; g.beginPath(); g.roundRect(8, 8, 92, ghost ? 96 : 82, 10); g.fill();
    text(g, `${Math.floor(e.m)} m`, 54, 24, 18, '#fff', 'center', 900); text(g, '❤️'.repeat(Math.max(0, e.hearts)) + '🤍'.repeat(Math.max(0, H3 - e.hearts)), 54, 44, 11, '#fff', 'center', 900);
    const beat = q.drum && beatAt - e.t > 0.62; g.fillStyle = e.hold ? '#fef9c3' : beat ? '#bae6fd' : '#f8fafc'; g.beginPath(); g.roundRect(22, 58, 64, 22, 6); g.fill(); g.strokeStyle = e.hold ? '#facc15' : beat ? '#38bdf8' : '#475569'; g.lineWidth = 2; g.stroke(); text(g, q.drum ? '🥁 Space' : 'Space', 54, 69, 12, '#0f172a', 'center', 900);
    if (ghost) { const d = Math.round(e.m - e.gs / PX_M); text(g, d >= 0 ? `HLV −${d} m` : `HLV +${-d} m`, 54, 92, 11, d >= 0 ? '#86efac' : '#fca5a5', 'center', 900); }
    g.fillStyle = '#334155'; g.fillRect(108, 10, w - 118, 5); g.fillStyle = '#22c55e'; g.fillRect(108, 10, (w - 118) * clamp(e.m / dist), 5);
    if (e.t - e.edgeAt < 0.9) text(g, 'SÁT MÉP! +1', w * 0.72, 40 - (e.t - e.edgeAt) * 18, 17, '#f59e0b', 'center', 900);
  };
  e.stat = () => ({ big: `${Math.floor(e.m)} m`, label: 'QUÃNG ĐƯỜNG', sub: `${q.name} · ${dist} m là đạt` });
  e.goal = () => ({ text: `${Math.floor(e.m)} / ${dist} m · ${'❤️'.repeat(Math.max(0, e.hearts))} · ${e.score} điểm`, p: clamp(e.m / dist) });
  e.howto = { goal: `Thuyền tự trôi chéo; mỗi lần Space = một nhát chèo bên kia, thuyền bẻ hướng. Giữ thuyền trong dòng sông uốn, chạm bờ mất 1 tim (3 tim). Chèo ${dist} m là đạt.${q.drum ? ' Chèo trúng nhịp trống thì thuyền vọt.' : ''}`, keys: [['space', 'Space', 'đổi hướng']] };
  e.hint = [];
  e.tip = () => null;
  return e;
}
function boat(g, x, y, dir, a, col) { // thuyền nhìn từ trên + người + mái chèo (quạt nước bên vừa chèo trong 0,35 s)
  g.save(); g.translate(x, y); g.rotate(dir * Math.atan(SLANT) * 0.8); g.scale(1.25, 1.25);
  g.fillStyle = col; g.strokeStyle = '#7c2d12'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -26); g.quadraticCurveTo(14, -6, 9, 22); g.lineTo(-9, 22); g.quadraticCurveTo(-14, -6, 0, -26); g.fill(); g.stroke();
  const sw = a < 0.35 ? Math.sin((a / 0.35) * Math.PI) : 0, side = -dir || 1; // chèo bên kia hướng mới
  g.strokeStyle = '#d6a96b'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 2); g.lineTo(side * 30, -4 + sw * 14); g.stroke();
  g.fillStyle = '#facc15'; g.beginPath(); g.ellipse(side * 34, -5 + sw * 14, 8, 4, 0.4 * side, 0, 7); g.fill();
  g.fillStyle = '#ef4444'; g.beginPath(); g.arc(0, 4, 7, 0, 7); g.fill(); g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(0, -4, 6, 0, 7); g.fill(); g.fillStyle = '#111827'; g.fillRect(-6, -7, 12, 3);
  g.restore();
}
