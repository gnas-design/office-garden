// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy TẠ = STACK "chồng đĩa" (thiết kế gym, đã duyệt mockup 63 ngày 02/11; ghế đẩy, tạ đơn, mọi dạng tạ; thay "một thanh" 19.6)
// nhân vật nằm ghế giữ thanh, trên thanh là chồng đĩa tạ (phóng đại cho vui). Đĩa mới (cam) trượt qua lại phía trên; Space = đẩy 1 rep, đĩa rơi xuống chồng.
// Lệch: phần thò ra bị cắt rơi "keng", đĩa sau chỉ rộng bằng phần còn lại. Khớp ±PERF px = PERFECT giữ nguyên bề rộng; 3 PERFECT liền thì đĩa nở lại 10 %.
// Trượt hẳn (chồng lên < MIN px) = rớt đĩa: −1 ❤️, rep không tính, đĩa sau giữ bề rộng. Hết tim = rớt tạ (fail). Đạt: đủ q.stackN rep (mặc định 12 = 3 hiệp × 4),
// nghỉ REST s giữa hiệp (Space tập tiếp luôn). Đĩa trượt nhanh dần mỗi hiệp (× 1,15). Sao theo số PERFECT (≥ 2/3 → 3, ≥ 1/3 → 2). 3 tim (Khóc ra máu: 1, đĩa hẹp 30 %).
// o.hard: đĩa gốc hẹp 5 % mỗi nấc. o.teach: đĩa trượt 50 %, trượt không mất tim (một câu nhắc). o.auto: tự bấm khi đĩa trùng (xem mẫu). o.fx('act', 'lift:rep' | 'lift:drop').
// Toạ độ: logic x quanh 0 (đĩa trượt trong ±RANGE), vẽ cao H0 = 300, canvas tự co.
import { clamp, JC, clear, text } from './kit.js';

export const H0 = 300, BASE = 200, RANGE = 215, PERF = 4, MIN = 10, V = 250, REST = 8, PH = 16, BAR_Y = 222;
export function make(q, o) {
  const teach = !!o.teach, auto = !!o.auto, blood = !!q.blood, hard = o.hard || 1, total = q.stackN || 12, per = q.stackN ? total : 4, H3 = teach ? 3 : blood ? 1 : 3, say = (s, c) => o.say?.(s, c);
  const base = Math.round(BASE * clamp(2 - hard, 0.75, 1) * (blood ? 0.7 : 1));
  const e = { t: 0, res: null, done: 0, hearts: H3, perfect: 0, run: 0, stack: [{ x: 0, w: base }], mv: { x: -RANGE, w: base, dir: 1 }, falls: [], restT: 0, sy: 0, hold: false, set: 0, hitAt: -9, perfAt: -9, pushAt: -9, plates: q.drop ? 3 : 1, shake: 0, drive: { phase: 0.1, w: 1.6, strain: 0, side: null, speed: 1 } };
  let msg = null, msgAt = -9, warned = false;
  const top = () => e.stack[e.stack.length - 1];
  const end = (ok, why) => { if (!e.res) e.res = { ok, stars: ok ? (e.perfect >= total * 0.66 ? 3 : e.perfect >= total / 3 ? 2 : 1) : 0, why }; };
  const sp = () => V * (teach ? 0.5 : 1) * Math.pow(1.15, e.set) * hard;
  const nextPlate = (w) => { const s = e.done % 2 ? 1 : -1; e.mv = { x: s * RANGE, w, dir: -s }; };
  const drop = () => {
    if (e.res || e.restT > 0) return;
    const t0 = top(), m = e.mv, d = m.x - t0.x, ov = m.w - Math.abs(d); e.pushAt = e.t;
    if (ov < MIN) { // trượt hẳn: rớt đĩa
      e.falls.push({ x: m.x, w: m.w, y: 0, vy: 0, at: e.t }); e.run = 0; o.sfx?.('miss');
      if (teach) { msg = 'Chờ đĩa cam trùng chồng rồi mới bấm Space'; msgAt = e.t; return nextPlate(m.w); }
      e.hearts--; e.hitAt = e.t; e.shake = 1; o.fx?.('act', 'lift:drop'); say('Rớt đĩa! 💥', JC[0]);
      if (e.hearts === 1 && !warned) { warned = true; o.warn?.('drop'); }
      if (e.hearts <= 0) { o.ev?.('drop'); return end(false, `Rớt tạ · ${e.done}/${total} rep`); }
      return nextPlate(m.w);
    }
    let w = m.w, x = t0.x;
    if (Math.abs(d) <= PERF) { e.perfect++; e.run++; e.perfAt = e.t; o.sfx?.('hit'); if (e.run % 3 === 0) { w = Math.min(base, Math.round(w * 1.1)); o.fx?.('act', 'lift:rep'); say(`PERFECT ×${e.run} · đĩa nở!`, JC[2]); } else say(e.run > 1 ? `PERFECT ×${e.run}` : 'PERFECT', JC[2]); }
    else { e.run = 0; w = ov; x = t0.x + d / 2; e.falls.push({ x: d > 0 ? x + w / 2 + Math.abs(d) / 2 : x - w / 2 - Math.abs(d) / 2, w: Math.abs(d), y: 0, vy: 0, at: e.t }); o.sfx?.('clang'); say('Keng! cắt bớt', JC[1]); }
    e.stack.push({ x, w }); e.done++; e.shake = 0.4;
    if (e.done >= total) return end(true, `${total}/${total} rep · ${e.perfect} PERFECT · còn ${e.hearts} ❤️`);
    if (e.done % per === 0) { e.set++; e.restT = teach ? 0 : REST; e.plates = q.drop ? 3 - e.set : e.set + 1; if (e.restT) say(`Hiệp ${e.set + 1} · nghỉ chút`, '#a5f3fc'); }
    nextPlate(w);
  };
  e.down = (k) => { if (k !== 'space' || e.hold) return; e.hold = true; if (e.restT > 0) { e.restT = 0; return; } drop(); };
  e.up = (k) => { if (k === 'space') e.hold = false; };
  e.step = (dt) => {
    if (e.res) return;
    e.t += dt;
    if (e.restT > 0) e.restT = Math.max(0, e.restT - dt);
    else {
      const m = e.mv, d0 = m.x - top().x; m.x += m.dir * sp() * dt; if (m.x > RANGE) { m.x = RANGE; m.dir = -1; } else if (m.x < -RANGE) { m.x = -RANGE; m.dir = 1; }
      const d1 = m.x - top().x; if (auto && (Math.abs(d1) < 3 || Math.sign(d0) !== Math.sign(d1))) { m.x = top().x; drop(); } // xem mẫu: bấm đúng lúc trùng
    }
    for (const f of e.falls) { f.vy += 900 * dt; f.y += f.vy * dt; }
    e.falls = e.falls.filter((f) => e.t - f.at < 1.2);
    e.sy += (Math.max(0, (e.stack.length + 1) * PH - 130) - e.sy) * Math.min(1, dt * 5);
    const a = e.t - e.pushAt; e.drive.phase = a < 0.6 ? 0.1 + 0.76 * Math.sin((a / 0.6) * Math.PI) : 0.1; e.shake = Math.max(0, e.shake - dt); e.drive.strain = e.shake;
  };
  e.teachSt = () => ({ st: e.restT > 0 ? 'rest' : Math.abs(e.mv.x - top().x) < 30 ? 'now' : 'slide', kl: 'Space', msg: e.t - msgAt < 2 ? msg : null, done: e.done });
  e.nextKey = () => null;
  e.cue = () => ({ mv: e.mv, top: top(), rest: e.restT, hearts: e.hearts, sp: sp() });
  // Sân chơi: tường + cửa sổ, ghế + người nằm đẩy thanh, chồng đĩa trên thanh, đĩa cam trượt, mảnh cắt rơi; ô HUD trái (rep · tim · Space).
  e.lane = (g, w, h) => {
    const k = h / H0, W0 = w / k, cx = W0 * 0.58; clear(g, w, h); g.save(); g.scale(k, k);
    g.fillStyle = '#cbd5e1'; g.fillRect(0, 0, W0, H0); g.fillStyle = '#e2e8f0'; g.strokeStyle = '#94a3b8'; g.lineWidth = 2;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(20 + i * (W0 / 4), 16, W0 / 4 - 40, 40, 6); g.fill(); g.stroke(); }
    const lift = Math.sin(clamp((e.t - e.pushAt) / 0.6) * Math.PI) * 8, by = BAR_Y - lift, n = e.stack.length - 1;
    g.save(); g.translate(0, e.sy); // chồng cao thì cả cảnh (ghế, sàn) cuộn xuống, đỉnh chồng luôn trong khung
    g.fillStyle = '#6b7280'; g.fillRect(0, 262, W0, H0 + 400);
    g.fillStyle = '#334155'; g.fillRect(cx - 120, 276, 240, 10); g.fillRect(cx - 100, 286, 8, 14); g.fillRect(cx + 92, 286, 8, 14); // ghế
    g.strokeStyle = '#fcd34d'; g.lineWidth = 7; g.lineCap = 'round'; for (const ax of [-36, 36]) { g.beginPath(); g.moveTo(cx + ax, by); g.lineTo(cx + ax * 0.8, 266); g.stroke(); } // tay đẩy
    g.fillStyle = '#ef4444'; g.beginPath(); g.roundRect(cx - 70, 258, 110, 22, 10); g.fill(); g.fillStyle = '#fbbf24'; g.beginPath(); g.arc(cx - 84, 266, 12, 0, 7); g.fill(); g.fillStyle = '#111827'; g.fillRect(cx - 96, 260, 4, 12);
    g.strokeStyle = '#1d4ed8'; g.lineWidth = 9; g.beginPath(); g.moveTo(cx + 36, 268); g.lineTo(cx + 70, 250); g.lineTo(cx + 92, 278); g.stroke(); // chân
    g.fillStyle = '#94a3b8'; g.fillRect(cx - 150, by - 4, 300, 7); g.fillStyle = '#334155'; g.fillRect(cx + 150, by - 14, 14, 28); g.fillRect(cx - 164, by - 14, 14, 28); // thanh tạ
    for (let i = 1; i <= n; i++) plate(g, cx + e.stack[i].x, by - 4 - i * PH, e.stack[i].w, '#334155');
    if (!e.res) { const m = e.mv, y = by - 4 - (n + 1) * PH - (e.restT > 0 ? 18 : 8); plate(g, cx + m.x, y, m.w, '#f97316'); if (e.restT <= 0) { g.fillStyle = '#f97316'; g.font = '800 14px system-ui'; g.textAlign = 'center'; g.fillText(m.dir > 0 ? '→' : '←', cx + m.x + (m.w / 2 + 14) * m.dir, y + 10); } }
    for (const f of e.falls) plate(g, cx + f.x, by - 4 - (n + 1) * PH + f.y, f.w, '#64748b');
    g.restore();
    g.restore();
    g.fillStyle = 'rgba(15,23,42,.88)'; g.beginPath(); g.roundRect(8, 8, 92, 82, 10); g.fill();
    text(g, `${e.done} / ${total}`, 54, 24, 18, '#fff', 'center', 900); text(g, '❤️'.repeat(Math.max(0, e.hearts)) + '🤍'.repeat(Math.max(0, H3 - e.hearts)), 54, 44, 11, '#fff', 'center', 900);
    g.fillStyle = e.hold ? '#fef9c3' : '#f8fafc'; g.beginPath(); g.roundRect(22, 58, 64, 22, 6); g.fill(); g.strokeStyle = e.hold ? '#facc15' : '#475569'; g.lineWidth = 2; g.stroke(); text(g, 'Space', 54, 69, 12, '#0f172a', 'center', 900);
    if (e.restT > 0) text(g, `Nghỉ ${Math.ceil(e.restT)} s · Space tập tiếp`, w * 0.58, h * 0.12, 14, '#0f172a', 'center', 900);
    else if (e.t - e.perfAt < 0.8) text(g, e.run > 1 ? `PERFECT ×${e.run}` : 'PERFECT', w * 0.78, 50 - (e.t - e.perfAt) * 18, 17, '#f59e0b', 'center', 900);
  };
  e.stat = () => ({ big: `${e.done}/${total}`, label: 'REP', sub: `${q.name} · hiệp ${Math.min(Math.ceil(total / per), e.set + 1)}` });
  e.goal = () => ({ text: `Rep ${e.done}/${total} · PERFECT ${e.perfect} · ${'❤️'.repeat(Math.max(0, e.hearts))}`, p: e.done / total });
  e.howto = { goal: `Đĩa cam trượt qua lại: bấm Space đúng lúc nó trùng chồng đĩa = 1 rep. Lệch thì phần thừa bị cắt, đĩa sau nhỏ lại; trượt hẳn mất 1 tim. ${total} rep là đạt.`, keys: [['space', 'Space', 'đẩy 1 rep']] };
  e.hint = [];
  e.tip = () => null;
  return e;
}
function plate(g, x, y, w, c) { g.fillStyle = c; g.beginPath(); g.roundRect(x - w / 2, y, w, PH - 2, 4); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x - w / 2 + 6, y + 4, Math.max(0, w - 12), 2); }
