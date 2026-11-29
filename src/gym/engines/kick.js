// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy LEG DAY "ĐÁ ĐỔ CHAI" (thiết kế gym Ⓐ; bản 2: PHÍM + THANH NĂNG LƯỢNG + 3 KIỂU ĐÁ).
// Mỗi quả: chọn KIỂU (1 Thẳng · 2 Vòng cầu · 3 Xoáy; ← → đổi vòng), canh GÓC (giữ ↑ / ↓ hoặc W / S; chuột: nhấn trên bóng kéo lùi để ngắm),
// rồi CHỐT LỰC trên thanh năng lượng chạy tới chạy lui (Space, hoặc click / thả chuột trên sân):
//   vạch giữa PERFECT (12 % bề rộng) = đá MẠNH (bóng nhanh, xuyên tháp) · hai bên vùng xanh "Ổn" (38 % mỗi bên) = đá NHẸ (bóng chậm, dội lại khi chạm lon)
//   · hai đầu đỏ (6 % mỗi đầu) = HỤT (chân vung trượt, bóng chỉ lăn nhẹ, vẫn mất quả).
// Thanh: một lượt qua-lại 1,6 s, nhanh dần 0,08 s mỗi quả đã đá và 0,1 s mỗi cấp tháp (sàn 1,2 s). Mỗi lượt 5 quả, tháp 10 lon (1 lon trà sữa 🧋 +1 điểm);
// đổ ≥ 6 / 10 lon là đạt (★ 6–7, ★★ 8–9, ★★★ 10). Hết 90 s (q.sec) mà chưa xong = thua. Tháp xa / cao dần theo số lượt hôm nay (o.tries 0 / 1 / 2+).
// Toạ độ thiết kế 1000 × 560 (mặt sàn y 500), canvas tự co. o.teach (onboarding): tháp 3 lon gần, bóng không giới hạn, thanh chậm, PERFECT rộng;
// o.auto: tự ngắm + bấm đúng PERFECT (xem mẫu, script kiểm). e.done = số quả làm đổ ≥ 1 lon, e.ko = số lon đổ. Không DOM: script kiểm Node chạy thẳng;
// trạm (st/kick.js) chuyển chuột thành e.press / e.drag / e.release (toạ độ thiết kế), phím qua e.down / e.up (index.js; chữ W S 1 2 3 khai ở e.letters).
import { clamp, JC, clear, text } from './kit.js';

export const W0 = 1000, H0 = 560, FLOOR = 500, G = 900, BALL = { x: 170, y: 486, r: 14 }, PULL_MIN = 25, CAN = { w: 30, h: 42 };
export const V_HARD = 1000, V_SOFT = 0.8, PERF = 0.06, OKZ = 0.44, ANG = [0.12, 1.1], ANG0 = 0.55, ANG_V = 0.9; // PERF / OKZ: nửa bề rộng vùng quanh tâm 0,5
// Kiểu đá: da = cộng góc (rad), vk = nhân tốc, gk = nhân trọng lực (xoáy: bóng cắm xuống nhanh), col = màu vệt.
export const KINDS = [
  { name: 'Thẳng', da: 0, vk: 1, gk: 1, col: '#facc15' },
  { name: 'Vòng cầu', da: 0.32, vk: 1.05, gk: 1, col: '#38bdf8' },
  { name: 'Xoáy', da: -0.1, vk: 1.12, gk: 1.45, col: '#f472b6' },
];
// Vùng của vị trí thanh u (0..1): 2 PERFECT (mạnh), 1 Ổn (nhẹ), 0 HỤT.
export const zoneOf = (u, perf = PERF) => { const d = Math.abs(u - 0.5); return d <= perf ? 2 : d <= OKZ ? 1 : 0; };
export const barPeriod = (balls, level, teach) => (teach ? 2.6 : Math.max(1.2, 1.6 - 0.08 * balls - 0.1 * Math.min(2, level)));
// Tháp theo cấp: kệ [{ x (tâm), y (mặt kệ), rows (số lon từng hàng từ dưới lên) }]; tổng 10 lon (teach: 3).
export const TOWERS = [
  [{ x: 700, y: 430, rows: [4, 3, 2, 1] }],
  [{ x: 800, y: 360, rows: [4, 3, 2, 1] }],
  [{ x: 760, y: 420, rows: [3, 2, 1] }, { x: 900, y: 290, rows: [2, 2] }],
];
export function buildCans(level, teach = false) {
  const shelves = teach ? [{ x: 560, y: 450, rows: [2, 1] }] : TOWERS[Math.min(2, level)], cans = [];
  for (const sh of shelves) sh.rows.forEach((n, r) => { for (let i = 0; i < n; i++) cans.push({ x: sh.x + (i - (n - 1) / 2) * (CAN.w + 2), y: sh.y - CAN.h / 2 - r * CAN.h, vx: 0, vy: 0, rot: 0, vr: 0, down: false, shelf: sh }); });
  for (const c of cans) c.sup = cans.filter((d) => d !== c && Math.abs(d.x - c.x) < CAN.w * 0.95 && Math.abs(d.y - (c.y + CAN.h)) < 3).length; // số lon đỡ ban đầu
  if (!teach) cans[cans.length - 1].bonus = true; // lon trên cùng = trà sữa
  return { shelves, cans };
}
// Vận tốc ra chân cho kiểu k, góc a, vùng z (2 mạnh / 1 nhẹ).
export const launch = (k, a, z) => { const K = KINDS[k], v = V_HARD * K.vk * (z === 2 ? 1 : V_SOFT), an = clamp(a + K.da, 0.05, 1.45); return { vx: Math.cos(an) * v, vy: -Math.sin(an) * v, gk: K.gk }; };
export function make(q, o) {
  const teach = !!o.teach, auto = !!o.auto, say = (s, c) => o.say?.(s, c), total = teach ? 999 : q.balls || 5, level = q.level ?? o.tries ?? 0;
  const T = buildCans(level, teach), need = q.needCans ?? (teach ? 1 : 6), perf = teach ? 0.12 : PERF, sec = teach ? 1e9 : q.sec || 90;
  const e = { t: 0, res: null, balls: 0, done: 0, ko: 0, score: 0, ball: null, aim: null, kickAt: -9, cans: T.cans, shelves: T.shelves, drive: { phase: 0, side: 'right' }, msgAt: -9,
    kind: 0, ang: ANG0, u: 0, bt: 0, lastZ: -1, zAt: -9, letters: ['w', 's', '1', '2', '3'], useDown: true };
  let autoAt = 0.9, autoGo = false, shotDown = 0, held = { up: 0, down: 0 }, seed = 23 + level + (o.seed ?? 0); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const end = (ok, why) => { if (!e.res) e.res = { ok, stars: ok ? (e.ko >= 10 ? 3 : e.ko >= 8 ? 2 : 1) : 0, why }; };
  const ready = () => !e.res && !e.ball && e.balls < total;
  // Chốt lực ở vị trí thanh hiện tại.
  e.lock = () => {
    if (!ready()) return false;
    const z = zoneOf(e.u, perf); e.lastZ = z; e.zAt = e.t; e.balls++; e.kickAt = e.t; shotDown = e.ko;
    if (z === 0) { e.ball = { x: BALL.x, y: BALL.y, r: BALL.r, vx: 90, vy: 0, gk: 1, rest: 0, z }; e.tmsg = 'HỤT! Chốt lực khi con trỏ trong vùng xanh'; e.msgAt = e.t; say('HỤT!', JC[0]); o.sfx?.('miss'); }
    else { const L = launch(e.kind, e.ang, z); e.ball = { x: BALL.x, y: BALL.y, r: BALL.r, ...L, rest: 0, z, k: e.kind, tr: [] }; say(z === 2 ? 'PERFECT!' : 'Ổn', z === 2 ? JC[2] : JC[1]); o.sfx?.(z === 2 ? 'golden' : 'puff'); }
    o.fx?.('kick'); return true;
  };
  const setKind = (k) => { if (e.ball || e.res) return; e.kind = (k + KINDS.length) % KINDS.length; e.tmsg = `Kiểu ${KINDS[e.kind].name}`; e.msgAt = e.t; o.sfx?.('tick'); };
  e.down = (k) => {
    if (k === 'space') { e.lock(); return; }
    if (k === 'up' || k === 'w') held.up = 1; else if (k === 'down' || k === 's') held.down = 1;
    else if (k === '1' || k === '2' || k === '3') setKind(+k - 1); else if (k === 'left') setKind(e.kind - 1); else if (k === 'right') setKind(e.kind + 1);
  };
  e.up = (k) => { if (k === 'up' || k === 'w') held.up = 0; else if (k === 'down' || k === 's') held.down = 0; };
  // Chuột: nhấn gần bóng = ngắm (kéo lùi như ná, chỉ đổi GÓC), thả = chốt lực; nhấn chỗ khác trên sân = chốt lực ngay (1 cú).
  e.press = (x, y) => { if (!ready()) return false; if (Math.hypot(x - BALL.x, y - BALL.y) > 90) { e.lock(); return false; } e.aim = { x, y }; return true; };
  e.drag = (x, y) => { if (!e.aim) return; e.aim.x = x; e.aim.y = y; const dx = BALL.x - x, dy = BALL.y - y; if (Math.hypot(dx, dy) >= PULL_MIN && dx > 0) e.ang = clamp(Math.atan2(-dy, dx), ANG[0], ANG[1]); };
  e.release = () => { if (!e.aim) return; e.aim = null; e.lock(); };
  // Chấm đường bay (luôn theo cú MẠNH của kiểu + góc đang chọn): 10 chấm đầu.
  e.preview = () => { if (!ready()) return []; const L = launch(e.kind, e.ang, 2), pts = []; for (let i = 1; i <= 10; i++) { const t = i * 0.055; pts.push([BALL.x + L.vx * t, BALL.y + L.vy * t + 0.5 * G * L.gk * t * t]); } return pts; };
  // Ngắm tự động: kiểu Thẳng, dò góc để cú MẠNH bay qua lon đứng gần nhất, thấp nhất.
  const autoAim = () => {
    const up = e.cans.filter((c) => !c.down); if (!up.length) return null; const t0 = up.reduce((a, c) => (c.x - c.y * 0.2 < a.x - a.y * 0.2 ? c : a)), tx = t0.x - CAN.w / 2, ty = t0.y;
    let best = null; for (let a = ANG[0]; a <= ANG[1]; a += 0.01) { const L = launch(0, a, 2), t = (tx - BALL.x) / L.vx, y = BALL.y + L.vy * t + 0.5 * G * t * t, err = Math.abs(y - ty); if (!best || err < best.err) best = { a, err }; }
    return best.a;
  };
  e.step = (dt) => {
    if (e.res) return;
    e.t += dt;
    if (e.t > sec) return end(false, `Hết giờ · đổ ${e.ko}/${e.cans.length} lon (cần ${need})`);
    if (ready()) { // thanh năng lượng chạy tới chạy lui (tam giác), góc theo phím đang giữ
      e.bt += dt; const P = barPeriod(e.balls, level, teach), ph = (e.bt / P) % 1; e.u = 1 - Math.abs(ph * 2 - 1);
      if (held.up !== held.down) e.ang = clamp(e.ang + (held.up ? 1 : -1) * ANG_V * dt, ANG[0], ANG[1]);
      if (auto && e.t >= autoAt) { if (!autoGo) { const a = autoAim(); if (a != null) { e.kind = 0; e.ang = a; } autoGo = true; } if (zoneOf(e.u, perf) === 2 && Math.abs(e.u - 0.5) < perf * 0.5) { e.lock(); autoGo = false; autoAt = e.t + 1.6; } }
    }
    const b = e.ball;
    if (b) {
      b.vy += G * (b.gk || 1) * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.tr) { b.tr.push([b.x, b.y]); if (b.tr.length > 14) b.tr.shift(); }
      if (b.y > FLOOR - b.r) { b.y = FLOOR - b.r; b.vy *= -0.35; b.vx *= b.z === 0 ? 0.98 : 0.7; if (Math.abs(b.vy) < 40) b.vy = 0; if (b.z === 0) b.vx *= Math.pow(0.4, dt); }
      for (const sh of e.shelves) if (b.vy > 0 && Math.abs(b.x - sh.x) < 90 && b.y + b.r > sh.y && b.y + b.r < sh.y + 20) { b.y = sh.y - b.r; b.vy *= -0.3; b.vx *= 0.8; if (Math.abs(b.vy) < 60) b.vy = 0; } // nảy trên kệ
      if (!b.dead) for (const c of e.cans) { // bóng chạm lon: lon bay theo đà bóng; cú mạnh xuyên tiếp (mất 38 % đà), cú nhẹ / bóng đã yếu dội lại và thôi va (1 lon)
        if (Math.abs(b.x - c.x) < CAN.w / 2 + b.r && Math.abs(b.y - c.y) < CAN.h / 2 + b.r && !c.hitBy) {
          if (b.z !== 2 && e.cans.some((d) => !d.down && d !== c && Math.abs(d.x - c.x) < CAN.w * 1.1 && Math.abs(c.y - (d.y + CAN.h)) < 3)) { c.wob = e.t; b.vx *= -0.3; b.vy *= 0.5; b.dead = 1; o.sfx?.('clang'); break; } // cú nhẹ chạm lon đang bị đè: lon chỉ rung
          c.hitBy = b; c.down = true; c.vx = b.vx * 0.55 + 40; c.vy = Math.min(-80, b.vy * 0.4); c.vr = (rnd() - 0.5) * 12; if (b.z === 2 && Math.abs(b.vx) > 380) { b.vx *= 0.62; } else { b.vx *= -0.35; b.vy *= 0.5; b.dead = 1; } o.sfx?.('clang'); break; }
      }
      if (b.x > W0 + 40 || b.x < -40 || (Math.abs(b.vy) < 60 && Math.abs(b.vx) < 25) || e.t - e.kickAt > 6) { if (!b.rest) b.rest = e.t; }
    }
    // Lon mất đỡ: lon nào mất bất kỳ lon đỡ nào bên dưới (tháp kim tự tháp: 2 lon đỡ) cũng đổ theo.
    for (const c of e.cans) if (!c.down) { const base = Math.abs(c.y + CAN.h / 2 - c.shelf.y) < 2; if (!base && e.cans.filter((d) => !d.down && d !== c && Math.abs(d.x - c.x) < CAN.w * 0.95 && Math.abs(d.y - (c.y + CAN.h)) < 3).length < (c.sup > 1 ? 1 : c.sup)) { c.down = true; c.vx = (rnd() - 0.5) * 60; c.vy = 0; c.vr = (rnd() - 0.5) * 6; } }
    for (const c of e.cans) if (c.down) { c.vy += G * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt; if (c.y > FLOOR - CAN.w / 2) { c.y = FLOOR - CAN.w / 2; c.vy = 0; c.vx *= 0.8; c.vr *= 0.8; } }
    e.ko = e.cans.filter((c) => c.down).length; e.score = e.ko + (e.cans.some((c) => c.bonus && c.down) ? 1 : 0); // lon trà sữa +1
    if (b?.rest && e.t - b.rest > (b.z === 0 ? 0.3 : 0.6)) { // quả này xong
      const got = e.ko - shotDown; if (got > 0) { e.done++; say(got >= 5 ? 'STRIKE!' : `+${got} lon`, got >= 5 ? JC[2] : JC[1]); } else if (b.z !== 0) say('Trượt rồi!', JC[0]);
      e.ball = null; e.bt = 0; e.u = 0;
      if (!teach && (e.ko >= e.cans.length || e.balls >= total)) { o.fx?.('legdone', e.ko); return end(e.ko >= need, `Đổ ${e.ko}/${e.cans.length} lon (cần ${need})`); }
      if (teach && e.ko >= e.cans.length) { const R = buildCans(0, true); e.cans = R.cans; e.shelves = R.shelves; e.ko = 0; shotDown = 0; }
    }
    // Chân nhân vật 3D (máy đá đùi, index.js đọc drive.phase): chờ = co chân theo thanh lực, vừa đá = duỗi hết rồi hạ (hụt cũng vung).
    const k = e.t - e.kickAt; e.drive.phase = k < 0.5 ? 0.86 * Math.max(0, 1 - Math.max(0, k - 0.15) / 0.35) : ready() ? 0.12 * e.u : 0;
  };
  e.teachSt = () => ({ st: e.ball ? 'fly' : 'aim', msg: e.t - e.msgAt < 2 ? e.tmsg : null, done: e.done, kl: '' });
  e.cue = () => ({ balls: e.balls, ko: e.ko, ball: e.ball, aim: e.aim, side: 'right' }); // side: chân sút phải (index.js hoạt ảnh máy đá đùi)
  // Sân chơi trong cụm HUD: sàn + kệ + tháp lon, bóng + vệt, mũi tên góc + chấm đường bay, nhân vật 2D, THANH NĂNG LƯỢNG trên dải sàn dưới chân,
  // hàng 3 kiểu đá + chip ⚽ quả còn · 🥫 lon đổ, chữ PERFECT! / Ổn / HỤT! khi chốt.
  e.lane = (g, w, h) => {
    const k = Math.min(w / W0, h / H0); clear(g, w, h); g.save(); g.scale(k, k);
    g.fillStyle = '#cbd5e1'; g.fillRect(0, 0, W0, FLOOR); g.fillStyle = '#64748b'; g.fillRect(0, FLOOR, W0, H0 - FLOOR);
    for (const sh of e.shelves) { g.fillStyle = '#92400e'; g.fillRect(sh.x - 90, sh.y, 180, 12); g.fillStyle = '#78350f'; g.fillRect(sh.x - 6, sh.y + 12, 12, FLOOR - sh.y - 12); }
    const COLS = ['#3b82f6', '#22c55e', '#f97316', '#ef4444'];
    e.cans.forEach((c, i) => { g.save(); g.translate(c.x, c.y); g.rotate(c.rot + (e.t - (c.wob ?? -9) < 0.5 ? Math.sin((e.t - c.wob) * 40) * 0.12 : 0)); g.fillStyle = c.bonus ? '#a16207' : COLS[i % 4]; g.beginPath(); g.roundRect(-CAN.w / 2, -CAN.h / 2, CAN.w, CAN.h, 5); g.fill(); g.fillStyle = '#ffffff99'; g.fillRect(-CAN.w / 2 + 4, -CAN.h / 2 + 6, 5, CAN.h - 12); if (c.bonus) { g.font = '20px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🧋', 0, 2); } g.restore(); });
    // nhân vật 2D (chân trụ trên sàn, chân sút co theo thanh lực, vung khi đá)
    const kk = e.t - e.kickAt, sw = kk < 0.4 ? Math.sin((kk / 0.4) * Math.PI) : 0, back = ready() ? e.u : 0;
    g.lineCap = 'round'; g.strokeStyle = '#1d4ed8'; g.lineWidth = 16; g.beginPath(); g.moveTo(118, 400); g.lineTo(112, FLOOR - 4); g.stroke(); // chân trụ
    const ang = -0.4 - back * 0.9 + sw * 1.9; g.beginPath(); g.moveTo(122, 400); g.lineTo(122 + Math.sin(ang) * 95, 400 + Math.cos(ang) * 95); g.stroke(); // chân sút
    g.strokeStyle = '#ef4444'; g.lineWidth = 34; g.beginPath(); g.moveTo(118, 395); g.lineTo(114, 300); g.stroke(); g.fillStyle = '#fcd34d'; g.beginPath(); g.arc(112, 266, 26, 0, 7); g.fill(); g.fillStyle = '#111827'; g.fillRect(86, 252, 52, 8);
    const KC = KINDS[e.kind];
    if (ready()) { // mũi tên góc + chấm đường bay (màu theo kiểu)
      const an = clamp(e.ang + KC.da, 0.05, 1.45); g.strokeStyle = KC.col; g.lineWidth = 6; g.beginPath(); g.moveTo(BALL.x, BALL.y); g.lineTo(BALL.x + Math.cos(an) * 70, BALL.y - Math.sin(an) * 70); g.stroke();
      g.fillStyle = KC.col; for (const [x, y] of e.preview()) { g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); }
      text(g, `${Math.round((an * 180) / Math.PI)}°`, BALL.x + Math.cos(an) * 100, BALL.y - Math.sin(an) * 100, 30, '#0f172a', 'center', 900);
    }
    if (e.aim) { g.strokeStyle = '#f97316'; g.lineWidth = 4; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(BALL.x, BALL.y); g.lineTo(e.aim.x, e.aim.y); g.stroke(); g.setLineDash([]); }
    const b = e.ball; if (b?.tr) { g.fillStyle = KINDS[b.k].col + '88'; b.tr.forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, 3 + i * 0.6, 0, 7); g.fill(); }); }
    const bx = b ? b.x : BALL.x, by = b ? b.y : BALL.y;
    if (b || e.balls < total) { g.fillStyle = '#fff'; g.strokeStyle = '#111827'; g.lineWidth = 3; g.beginPath(); g.arc(bx, by, BALL.r, 0, 7); g.fill(); g.stroke(); if (b?.k === 2) { g.strokeStyle = '#f472b6'; g.beginPath(); g.arc(bx, by, BALL.r - 4, e.t * 14, e.t * 14 + 2.4); g.stroke(); } }
    // Thanh năng lượng trên dải sàn (x 30..610): đỏ HỤT hai đầu, xanh Ổn, vàng PERFECT giữa; con trỏ trắng nảy qua lại.
    const BX = 24, BW = 640, BY = 506, BH = 48, pz = perf, zc = (a, c) => { g.fillStyle = c; g.fillRect(BX + BW * a[0], BY, BW * (a[1] - a[0]), BH); };
    zc([0, 1], '#dc2626'); zc([0.5 - OKZ, 0.5 + OKZ], '#16a34a'); zc([0.5 - pz, 0.5 + pz], '#facc15');
    g.strokeStyle = '#0f172a'; g.lineWidth = 4; g.strokeRect(BX, BY, BW, BH);
    text(g, 'PERFECT', BX + BW / 2, BY - 16, 26, '#a16207', 'center', 900); text(g, 'nhẹ', BX + BW * 0.26, BY + BH / 2, 26, '#dcfce7', 'center', 900); text(g, 'nhẹ', BX + BW * 0.74, BY + BH / 2, 26, '#dcfce7', 'center', 900);
    if (ready()) { const cx = BX + BW * e.u; g.fillStyle = '#fff'; g.strokeStyle = '#0f172a'; g.lineWidth = 4; g.beginPath(); g.roundRect(cx - 9, BY - 8, 18, BH + 16, 6); g.fill(); g.stroke(); }
    text(g, 'Space: ĐÁ', BX + BW + 16, BY + BH / 2, 30, '#f8fafc', 'left', 900);
    // Hàng kiểu đá (1 2 3) phía trên giữa (góc trái trên dành Píp 2D, góc phải chip số quả).
    KINDS.forEach((K, i) => { const x = 250 + i * 176, on = i === e.kind; g.fillStyle = on ? K.col : 'rgba(15,23,42,.6)'; g.beginPath(); g.roundRect(x - 82, 12, 164, 50, 12); g.fill(); text(g, `${i + 1} ${K.name}`, x, 38, 28, on ? '#0f172a' : '#e2e8f0', 'center', 900); });
    const zt = e.t - e.zAt; if (zt < 0.9 && e.lastZ >= 0) { const s = ['HỤT!', 'Ổn', 'PERFECT!'][e.lastZ]; g.globalAlpha = 1 - zt / 0.9; text(g, s, BX + BW / 2, BY - 34 - zt * 40, 40, ['#ef4444', '#16a34a', '#f59e0b'][e.lastZ], 'center', 900); g.globalAlpha = 1; }
    g.restore();
    const chip = `⚽ ${Math.max(0, total - e.balls)}/${total} · 🥫 ${e.ko}`; g.fillStyle = 'rgba(15,23,42,.85)'; g.beginPath(); g.roundRect(w - 118, 6, 112, 26, 8); g.fill(); text(g, teach ? `🥫 ${e.ko}` : chip, w - 62, 19, 13, '#fff', 'center', 900);
    if (e.t - e.kickAt < 2 && e.ball == null && e.ko - shotDown >= 5) text(g, 'STRIKE!', w / 2, 80, 22, '#f59e0b', 'center', 900);
    const tm = teach && e.teachSt().msg; if (tm) text(g, tm, w / 2, h * 0.84, 13, '#b91c1c', 'center', 900);
  };
  e.stat = () => ({ big: `${e.ko}/${e.cans.length}`, label: 'LON ĐỔ', sub: `${q.name} · quả ${Math.min(total, e.balls)}/${total}` });
  e.goal = () => ({ text: `Đổ ${e.ko}/${e.cans.length} lon (cần ${need}) · còn ${Math.max(0, total - e.balls)} quả`, p: e.ko / e.cans.length });
  e.howto = { goal: `Chọn kiểu 1 2 3, giữ ↑↓ canh góc, bấm Space khi con trỏ vào vạch vàng PERFECT = đá mạnh (xanh = nhẹ, đỏ = hụt). 5 quả, đổ ≥ ${need}/10 lon là đạt.` };
  e.gkeys = [['↑↓', 'góc'], ['1 2 3', 'kiểu'], ['space', 'ĐÁ']];
  e.hint = [];
  return e;
}
