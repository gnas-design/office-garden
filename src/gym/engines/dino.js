// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy MÁY CHẠY = CHROME DINO (thiết kế gym, đã duyệt mockup 62 ngày 02/11; thay "một thanh" 21.1): nhân vật chạy tại chỗ trên băng
// đồ vật trôi từ phải tới chân. CHẠM Space = nhảy thấp (tạ lăn, vũng nước) · GIỮ Space = nhảy cao (bình nước, thùng) · ĐĨA BAY ngang đầu: không bấm
// (đang bay mà nhảy là đụng). Đụng: vấp 💫 −1 ❤️, bất tử 1,5 s. Nhảy sát đồ (cất cánh cách mép đồ ≤ NICE px) = NHẢY ĐẸP +5 m.
// Đạt: đủ q.dist m (mặc định 500, ~70 s); băng nhanh dần; lượt 2–3 (o.tries ≥ 1) thêm đồ cao + đĩa bay. 3 tim (Khóc ra máu: 1). Sao = số tim còn.
// o.hard (nấc thân hình / Khó): băng nhanh hơn 5 % mỗi nấc. o.teach: băng 50 %, đụng không mất tim (đồ lùi lại + một câu nhắc). o.auto: tự nhảy (xem mẫu).
// Onboarding: q.obsN = qua đủ n đồ là xong (mẫu: tạ lăn rồi bình nước). Toạ độ thiết kế cao H0 = 300 (mặt băng GY = 250, đủ chỗ nhảy cao), canvas tự co. o.fx('act', 'run:hop' | 'run:ko').
import { clamp, JC, clear, text } from './kit.js';

export const H0 = 300, GY = 250, RX = 175, PX_M = 45, V0 = 560, G = 2400, G_HOLD = 820, HOLD_MAX = 0.24, NICE = 46;
// Đồ vật: w × h (px), y0 = đáy cách mặt băng (đĩa bay: lơ lửng ngang đầu). Đĩa đáy cao 84: người đứng (cao 78) chạy luồn dưới, nhảy là đụng.
export const KIND = { low: { w: 44, h: 26, y0: 0 }, pud: { w: 56, h: 6, y0: 0 }, high: { w: 26, h: 74, y0: 0 }, box: { w: 46, h: 62, y0: 0 }, disc: { w: 54, h: 12, y0: 86 } };
const BODY = 78;
// Bốc đồ thứ i: lượt đầu chủ yếu đồ thấp, ít đồ cao, đĩa bay sau 200 m; lượt sau nhiều đồ cao + đĩa bay.
export function pickKind(i, m, tries, rnd) {
  const r = rnd(), more = tries >= 1;
  if (m > (more ? 60 : 200) && r < (more ? 0.2 : 0.1)) return 'disc';
  const r2 = rnd(); return r2 < (more ? 0.35 : 0.2) ? (rnd() < 0.5 ? 'high' : 'box') : r2 < (more ? 0.55 : 0.45) ? 'pud' : 'low';
}
// Độ cao đỉnh nhảy khi giữ Space h giây (0 = chạm nhẹ): dùng cho script kiểm + bot.
export function apexOf(h) { const th = Math.min(HOLD_MAX, h), v1 = V0 - G_HOLD * th; return V0 * th - (G_HOLD * th * th) / 2 + (v1 * v1) / (2 * G); }

export function make(q, o) {
  const teach = !!o.teach, auto = !!o.auto, blood = !!q.blood, hard = o.hard || 1, tries = o.tries || 0, dist = q.obsN ? 1e9 : q.dist || 500, H3 = teach ? 3 : blood ? 1 : 3, say = (s, c) => o.say?.(s, c);
  let seed = 23 + (o.seed ?? 0) + tries * 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const e = { t: 0, res: null, done: 0, hearts: H3, y: 0, vy: 0, air: false, hold: false, holdT: 0, scroll: 0, m: 0, bonus: 0, nice: 0, obs: [], hitAt: -9, niceAt: -9, jumpAt: null, jumpGap: 1e9, drive: { speed: 1.2, lean: 0.3, stumble: false } };
  let made = 0, nextAt = 0, msg = null, msgAt = -9, autoHold = 0;
  const script = (teach || auto) && q.obsN ? ['low', 'high', 'low', 'high', 'pud'] : null; // onboarding: tạ lăn rồi bình nước
  const end = (ok, why) => { if (!e.res) e.res = { ok, stars: ok ? Math.max(1, Math.min(3, e.hearts)) : 0, why }; };
  const speed = () => (teach ? 0.5 : 1) * Math.min(420, 250 + e.t * 2.6) * hard * (blood ? 1.12 : 1);
  const add = (x) => { const k = script ? script[made % script.length] : pickKind(made, e.m, tries, rnd); e.obs.push({ k, x, ...KIND[k], s: 0, first: k === 'disc' && !e.obs.some((b) => b.k === 'disc') && !e.discSeen }); if (k === 'disc') e.discSeen = 1; made++; };
  const jump = () => { if (e.air || e.res) return; e.air = true; e.vy = -V0; e.holdT = 0; e.jumpAt = e.t; const nx = e.obs.find((b) => !b.s && b.x + b.w > RX - 14); e.jumpGap = nx ? nx.x - (RX + 14) : 1e9; o.sfx?.('tick'); };
  e.down = (k) => { if (k !== 'space' || e.hold || e.res) return; e.hold = true; jump(); };
  e.up = (k) => { if (k === 'space') e.hold = false; };
  const hitBox = (b) => { const top = -e.y + BODY, bot = -e.y; const bTop = b.y0 + b.h, bBot = b.y0; return Math.abs(b.x + b.w / 2 - RX) < b.w / 2 + 6 && bot + 2 < bTop && top - 4 > bBot; }; // độ cao tính từ mặt băng (e.y âm khi bay)
  e.step = (dt) => {
    if (e.res) return;
    e.t += dt; const sp = speed();
    if (auto) { // xem mẫu: nhảy thấp trước đồ thấp, giữ trước đồ cao, đứng yên với đĩa
      const nx = e.obs.find((b) => !b.s && b.x + b.w > RX - 14);
      const hi = nx && (nx.k === 'high' || nx.k === 'box');
      if (!e.air && nx && nx.k !== 'disc' && nx.x - (RX + 14) < sp * (hi ? 0.16 : 0.1) + 6) { e.down('space'); autoHold = hi ? HOLD_MAX : 0.02; }
      if (e.hold && e.holdT >= autoHold) e.up('space');
    }
    if (e.air) {
      if (e.hold && e.vy < 0 && e.holdT < HOLD_MAX) { e.holdT += dt; e.vy += G_HOLD * dt; } else e.vy += G * dt;
      e.y += e.vy * dt;
      if (e.y >= 0) { e.y = 0; e.vy = 0; e.air = false; if (e.holdT >= HOLD_MAX * 0.8) o.fx?.('act', 'run:hop'); }
    }
    e.scroll += sp * dt; e.m = e.scroll / PX_M + e.bonus;
    for (const b of e.obs) b.x -= sp * dt;
    if ((nextAt -= sp * dt) <= 0) { add(560); const gap = sp * (0.95 + rnd() * 0.9); nextAt = Math.max(230, gap); }
    for (const b of e.obs) {
      if (b.s) continue;
      if (hitBox(b)) {
        if (teach) { b.x += 360; msg = b.k === 'disc' ? 'Đĩa bay: ĐỪNG bấm, chạy luồn dưới' : b.k === 'high' || b.k === 'box' ? 'Đồ cao: GIỮ Space để nhảy cao' : 'CHẠM Space để nhảy qua'; msgAt = e.t; continue; }
        if (e.t - e.hitAt > 1.5) { e.hitAt = e.t; e.hearts--; b.s = -1; o.sfx?.('miss'); o.fx?.('act', 'run:ko'); say('💫 Vấp rồi!', JC[0]); if (e.hearts <= 0) return end(false, `Hết tim · chạy ${Math.floor(e.m)} m`); }
        continue;
      }
      if (b.x + b.w < RX - 14) { // qua rồi
        b.s = 1; e.done++;
        if (b.k !== 'disc' && e.jumpGap <= NICE && e.jumpAt != null && e.t - e.jumpAt < 1.2) { e.bonus += 5; e.nice++; e.niceAt = e.t; o.sfx?.('hit'); say('NHẢY ĐẸP! +5 m', JC[2]); e.jumpGap = 1e9; }
        if (q.obsN && e.done >= q.obsN) return end(true, `Qua ${e.done} đồ`);
      }
    }
    e.obs = e.obs.filter((b) => b.x > -120);
    if (e.m >= dist) return end(true, `Chạy ${dist} m · còn ${e.hearts} ❤️ · ${e.nice} cú nhảy đẹp`);
    const st = e.t - e.hitAt < 0.5; e.drive.speed = st ? 0.5 : 1.2 + (sp - 250) / 200; e.drive.lean = e.air ? 0.6 : 0.3; e.drive.stumble = st;
  };
  const next = () => e.obs.find((b) => !b.s && b.x + b.w > RX - 14);
  e.teachSt = () => { const b = next(), near = b && b.x - RX < 260; return { st: !near ? 'run' : b.k === 'disc' ? 'duck' : b.k === 'high' || b.k === 'box' ? 'high' : 'low', kl: 'Space', msg: e.t - msgAt < 2 ? msg : null, done: e.done }; };
  e.nextKey = () => null;
  e.cue = () => ({ y: e.y, air: e.air, next: next(), hearts: e.hearts, sp: speed() });
  // Sân chơi trong cụm HUD: tường phòng gym + cửa sổ cuộn chậm, băng chạy (vạch trôi), đồ vật, người chạy 2D, ô HUD (tim · mét · Space).
  e.lane = (g, w, h) => {
    const k = h / H0, W0 = w / k; clear(g, w, h); g.save(); g.scale(k, k);
    g.fillStyle = '#cbd5e1'; g.fillRect(0, 0, W0, GY * 0.45); g.fillStyle = '#e2e8f0'; g.fillRect(0, GY * 0.45, W0, GY);
    g.fillStyle = '#bae6fd'; g.strokeStyle = '#94a3b8'; g.lineWidth = 2; for (let i = -1; i < W0 / 130 + 1; i++) { const x = i * 130 - (e.scroll * 0.15) % 130; g.beginPath(); g.roundRect(x + 14, 14, 100, 46, 6); g.fill(); g.stroke(); }
    g.fillStyle = '#1f2937'; g.fillRect(0, GY, W0, 26); g.fillStyle = '#4b5563'; for (let x = -((e.scroll) % 40); x < W0; x += 40) g.fillRect(x, GY + 12, 20, 3);
    g.fillStyle = '#6b7280'; g.fillRect(0, GY + 26, W0, H0 - GY - 26);
    for (const b of e.obs) obj(g, b, e.t);
    const fl = e.t - e.hitAt < 1.5 && Math.floor(e.t * 10) % 2;
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(RX, GY + 2, 22 - Math.min(14, -e.y / 8), 4, 0, 0, 7); g.fill();
    if (!fl) runner(g, RX, GY + e.y, e.t, e.air, e.t - e.hitAt < 0.5);
    g.restore();
    // ô HUD trái (mockup 62): tim · số mét · phím Space sáng khi đang giữ
    g.fillStyle = 'rgba(15,23,42,.88)'; g.beginPath(); g.roundRect(8, 8, 92, 78, 10); g.fill();
    text(g, '❤️'.repeat(Math.max(0, e.hearts)) + '🤍'.repeat(Math.max(0, H3 - e.hearts)), 54, 21, 12, '#fff', 'center', 900);
    text(g, q.obsN ? `${e.done}/${q.obsN}` : `${Math.floor(e.m)} m`, 54, 42, 19, '#fff', 'center', 900);
    g.fillStyle = e.hold ? '#fef9c3' : '#f8fafc'; g.beginPath(); g.roundRect(22, 56, 64, 22, 6); g.fill(); g.strokeStyle = e.hold ? '#facc15' : '#475569'; g.lineWidth = 2; g.stroke(); text(g, 'Space', 54, 67, 12, '#0f172a', 'center', 900);
    if (!q.obsN) { g.fillStyle = '#334155'; g.fillRect(108, 10, w - 118, 5); g.fillStyle = '#22c55e'; g.fillRect(108, 10, (w - 118) * clamp(e.m / dist), 5); }
    if (e.t - e.niceAt < 0.9) text(g, 'NHẢY ĐẸP!', w * 0.55, 48 - (e.t - e.niceAt) * 18, 20, '#f59e0b', 'center', 900);
  };
  e.stat = () => ({ big: `${Math.floor(e.m)} m`, label: 'QUÃNG ĐƯỜNG', sub: `${q.name} · ${dist} m là đạt` });
  e.goal = () => ({ text: `${Math.floor(e.m)} / ${dist} m · ${'❤️'.repeat(Math.max(0, e.hearts))}`, p: clamp(e.m / dist) });
  e.howto = { goal: `Chạm Space = nhảy thấp qua tạ lăn / vũng nước; GIỮ Space = nhảy cao qua bình nước / thùng; đĩa bay ngang đầu thì đừng bấm. Chạy đủ ${dist} m là đạt, đụng mất 1 tim (3 tim).`, keys: [['space', 'Space', 'chạm / giữ']] };
  e.hint = [];
  e.tip = () => null;
  return e;
}
function obj(g, b, t) {
  const x = b.x, y = GY - b.y0 - b.h;
  if (b.k === 'low') { g.fillStyle = '#0f172a'; g.fillRect(x + 12, y + 10, b.w - 24, 7); for (const cx of [x + 11, x + b.w - 11]) { g.save(); g.translate(cx, y + 13); g.rotate(-t * 8); g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); g.fillStyle = '#475569'; g.fillRect(-2, -10, 4, 20); g.fillStyle = '#0f172a'; g.restore(); } }
  else if (b.k === 'pud') { g.fillStyle = '#38bdf8'; g.beginPath(); g.ellipse(x + b.w / 2, GY - 1, b.w / 2, 5, 0, 0, 7); g.fill(); }
  else if (b.k === 'high') { g.fillStyle = '#38bdf8'; g.strokeStyle = '#0369a1'; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y + 10, b.w, b.h - 10, 6); g.fill(); g.stroke(); g.fillStyle = '#0369a1'; g.fillRect(x + 7, y, b.w - 14, 11); }
  else if (b.k === 'box') { g.fillStyle = '#d97706'; g.strokeStyle = '#92400e'; g.lineWidth = 2; g.fillRect(x, y, b.w, b.h); g.strokeRect(x, y, b.w, b.h); g.beginPath(); g.moveTo(x, y); g.lineTo(x + b.w, y + b.h); g.moveTo(x + b.w, y); g.lineTo(x, y + b.h); g.stroke(); }
  else { g.fillStyle = '#f97316'; g.strokeStyle = '#7c2d12'; g.lineWidth = 2; g.beginPath(); g.ellipse(x + b.w / 2, y + b.h / 2, b.w / 2, b.h / 2, 0, 0, 7); g.fill(); g.stroke(); if (b.first) text(g, 'đừng nhảy', x + b.w / 2, y - 10, 12, '#334155', 'center', 800); }
}
function runner(g, x, y, t, air, trip) { // người chạy 2D (áo đỏ, quần xanh, băng đô đen): chân tay vung theo bước, bay thì co chân
  const s = air ? 0.6 : Math.sin(t * 16), lean = trip ? 0.5 : 0.12; g.save(); g.translate(x, y); g.rotate(lean); g.lineCap = 'round';
  g.strokeStyle = '#1d4ed8'; g.lineWidth = 9; for (const d of [1, -1]) { g.beginPath(); g.moveTo(0, -36); g.lineTo(d * s * 12 + (air ? 8 : 0), -18); g.lineTo(d * s * 16 - (air ? 4 : 0), air ? -10 : 0); g.stroke(); }
  g.fillStyle = '#ef4444'; g.beginPath(); g.roundRect(-11, -66, 22, 34, 8); g.fill();
  g.strokeStyle = '#fcd34d'; g.lineWidth = 6; for (const d of [1, -1]) { g.beginPath(); g.moveTo(0, -60); g.lineTo(-d * s * 12, -48); g.lineTo(-d * s * 6 + 8, -40); g.stroke(); }
  g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(0, -74, 10, 0, 7); g.fill(); g.fillStyle = '#111827'; g.fillRect(-10, -82, 20, 4);
  if (trip) text(g, '💫', 0, -94, 14);
  g.restore();
}
