// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Vẽ Rắn 2048 lên canvas 2D 960×540 nhìn từ trên xuống: khối giả 3D (mặt trên bo góc, dải cạnh tối phía dưới phải, bóng đổ),
// màu theo giá trị như bảng 2048, camera bám đầu người chơi và thu nhỏ dần theo √khối lượng.
import { config, R, sizeOf, colorOf } from './data.js';
import { mass, headV, leaderboard, EDGE_OUT } from './sim.js';

export const W = 960, H = 540;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = (v) => clamp(Math.round(v * k), 0, 255); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };

export function createRenderer() {
  const cam = { x: 0, y: 0, half: 16 }; // half = nửa chiều cao nhìn thấy (đơn vị thế giới)
  const fx = []; // hiệu ứng nổi: { type, x, y, t, text, color, big, life }
  const parts = []; // pháo hoa / mảnh vỡ
  let t = 0;

  function popFx(f) { fx.push({ t: 0, life: 1, ...f }); }
  function sparks(x, y, n, colors, speed = 6) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, sp = speed * (0.4 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.7 + Math.random() * 0.6, c: colors[(Math.random() * colors.length) | 0] }); } }

  // Vẽ một khối (bóng đổ, dải cạnh tối, mặt trên, viền, số) với tâm (x, y), cạnh px.
  function paintBlock(g, v, x, y, px, ring) {
    const [face, ink] = colorOf(v), r = px * 0.2, l = x - px / 2, tp = y - px / 2;
    g.fillStyle = 'rgba(0,0,0,0.32)'; g.beginPath(); g.roundRect(l + px * 0.1, tp + px * 0.16, px, px, r); g.fill();   // bóng đổ
    g.fillStyle = shade(face, 0.62); g.beginPath(); g.roundRect(l + px * 0.06, tp + px * 0.1, px, px, r); g.fill();     // dải cạnh tối (dưới phải)
    g.fillStyle = face; g.beginPath(); g.roundRect(l, tp, px, px, r); g.fill();                                          // mặt trên
    if (v >= 2048) { g.strokeStyle = 'rgba(255,248,200,0.9)'; g.lineWidth = Math.max(2, px * 0.06); g.beginPath(); g.roundRect(l, tp, px, px, r); g.stroke(); }
    if (ring) { g.strokeStyle = ring; g.lineWidth = Math.max(1.5, px * 0.07); g.beginPath(); g.roundRect(l, tp, px, px, r); g.stroke(); }
    if (px > 12) {
      const digits = String(v).length;
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(px * (digits <= 2 ? 0.46 : digits === 3 ? 0.38 : digits === 4 ? 0.31 : 0.26))}px Inter, system-ui, sans-serif`;
      g.fillText(String(v), x, y + px * 0.02);
    }
  }
  // Sprite khối vẽ sẵn theo (giá trị, cạnh làm tròn 1 px, màu viền): mỗi khung chỉ còn một drawImage mỗi khối thay vì 3 hình bo góc + chữ
  // (đo 27/10: vẽ khối là phần lớn thời gian một khung của game trên máy yếu). Bộ nhớ đệm xoá hết khi quá SPRITE_MAX (đổi cỡ zoom làm sinh khoá mới): bỏ 1/4 cũ nhất.
  const sprites = new Map(), SPRITE_MAX = 900, mkCanvas = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
  function sprite(v, px, ring) {
    const key = `${v}|${px}|${ring || ''}`;
    let sp = sprites.get(key);
    if (!sp) {
      if (sprites.size >= SPRITE_MAX) { let k = 0; for (const old of sprites.keys()) { sprites.delete(old); if (++k >= SPRITE_MAX / 4) break; } } // bỏ 1/4 cũ nhất (Map giữ thứ tự thêm vào)
      const pad = Math.ceil(px * 0.06) + 2, size = Math.ceil(px * 1.2) + pad * 2, c = mkCanvas(size, size), o = pad + px / 2;
      paintBlock(c.getContext('2d'), v, o, o, px, ring);
      sp = { c, o }; sprites.set(key, sp);
    }
    return sp;
  }
  function block(g, v, x, y, scale, o = {}) {
    const px = Math.max(1, sizeOf(v) * scale * (o.pop ? 1 + 0.28 * Math.sin(clamp(o.pop, 0, 1) * Math.PI) : 1));
    g.globalAlpha = o.alpha ?? 1;
    // cỡ sprite lượng tử thô (≤ 12 px: từng 1 px; ≤ 32: 2 px; lớn hơn: 4 px) rồi co giãn đúng cỡ khi vẽ: camera zoom dần (tăng tốc, sang người xem) không làm sinh sprite mới mỗi khung
    const q = px <= 12 ? Math.round(px) : px <= 32 ? 2 * Math.round(px / 2) : 4 * Math.round(px / 4), sp = sprite(v, q, o.ring), k = px / q;
    g.drawImage(sp.c, x - sp.o * k, y - sp.o * k, sp.c.width * k, sp.c.height * k); // không làm tròn vị trí: rắn trượt mượt dưới 1 px
    if (o.glow > 0) { g.fillStyle = `rgba(255,255,255,${0.55 * o.glow})`; g.beginPath(); g.roundRect(x - px / 2, y - px / 2, px, px, px * 0.2); g.fill(); }
    g.globalAlpha = 1;
  }

  function lockIcon(g, x, y, px) { // khối lớn hơn đầu: viền khoá
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(1.5, px * 0.05); g.fillStyle = 'rgba(0,0,0,0.5)';
    const s = px * 0.22; g.fillRect(x - s, y - s * 0.2, s * 2, s * 1.4); g.beginPath(); g.arc(x, y - s * 0.2, s * 0.7, Math.PI, 0); g.stroke();
  }

  function draw(g, world, dt, opts = {}) {
    t += dt;
    const me = world.player, alive = !!me?.alive, spec = !me; // spec: người xem (bàn đầy) — camera cố định nhìn cả đấu trường
    // ---- camera ----
    const m = alive ? mass(me) : cam.lastMass || 8;
    if (alive) { cam.lastMass = m; cam.x += (me.x - cam.x) * Math.min(1, dt * 8); cam.y += (me.y - cam.y) * Math.min(1, dt * 8); }
    else if (spec) { cam.x += (0 - cam.x) * Math.min(1, dt * 4); cam.y += (0 - cam.y) * Math.min(1, dt * 4); }
    const wantHalf = spec ? R * 1.06 : clamp(11 + 1.05 * Math.sqrt(m), 15, 42) * (me?.boosting ? 1.06 : 1);
    cam.half += (wantHalf - cam.half) * Math.min(1, dt * 2.5);
    const sc = H / (2 * cam.half), cx = W / 2, cy = H / 2;
    const sx = (x) => cx + (x - cam.x) * sc, sy = (y) => cy + (y - cam.y) * sc;
    g.imageSmoothingEnabled = true;
    // ---- nền ----
    g.fillStyle = '#03100b'; g.fillRect(0, 0, W, H);
    const ax = sx(0), ay = sy(0), ar = R * sc;
    const grad = g.createRadialGradient(ax, ay, ar * 0.2, ax, ay, ar); grad.addColorStop(0, '#0f4a35'); grad.addColorStop(1, '#0a3326');
    g.fillStyle = grad; g.beginPath(); g.arc(ax, ay, ar, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.arc(ax, ay, ar, 0, Math.PI * 2); g.clip(); // lưới chấm trong đấu trường
    g.fillStyle = 'rgba(255,255,255,0.1)';
    const step = 4, x0 = Math.floor((cam.x - cam.half * 2) / step) * step, x1 = cam.x + cam.half * 2, y0 = Math.floor((cam.y - cam.half) / step) * step, y1 = cam.y + cam.half;
    for (let gx = x0; gx <= x1; gx += step) for (let gy = y0; gy <= y1; gy += step) g.fillRect(sx(gx) - 1, sy(gy) - 1, 2, 2);
    g.restore();
    for (const [w, a] of [[26, 0.07], [14, 0.12], [6, 0.35]]) { g.strokeStyle = `rgba(239,68,68,${a})`; g.lineWidth = w * Math.min(1.5, sc / 18 + 0.3); g.beginPath(); g.arc(ax, ay, ar + w * 0.2, 0, Math.PI * 2); g.stroke(); } // viền đỏ phát sáng
    if (world.replica || world.edgeGrace) { g.strokeStyle = 'rgba(248,113,113,0.22)'; g.lineWidth = EDGE_OUT * sc; g.beginPath(); g.arc(ax, ay, ar + EDGE_OUT * sc / 2, 0, Math.PI * 2); g.stroke(); } // bàn nhiều người: dải mờ 1 đơn vị ngoài viền = vùng cảnh báo (chết khi đầu ra quá dải này 2 tick liên tiếp, sim.js)
    g.strokeStyle = 'rgba(248,113,113,0.9)'; g.lineWidth = 3; g.beginPath(); g.arc(ax, ay, ar, 0, Math.PI * 2); g.stroke();
    // ---- khối tự do ----
    const hv = alive ? headV(me) : Infinity, lim = cam.half * 1.9;
    for (const f of world.free) {
      if (f.hide || Math.abs(f.x - cam.x) > lim || Math.abs(f.y - cam.y) > cam.half + 3) continue; // f.hide: đã ăn theo dự đoán, chờ chủ trận xác nhận
      const bob = Math.sin(t * 2 + f.t) * 0.06, eat = f.v <= hv * config.eatMul, fade = f.shard && f.ttl < 6 ? (Math.floor(t * 8) % 2 ? 0.4 : 1) : 1;
      block(g, f.v, sx(f.x), sy(f.y + bob), sc, { alpha: (eat ? 1 : 0.4) * fade, ring: f.shard ? 'rgba(255,255,255,0.55)' : null });
      if (!eat) lockIcon(g, sx(f.x), sy(f.y), sizeOf(f.v) * sc);
    }
    // ---- rắn: nhỏ vẽ trước, lớn đè lên; mỗi rắn vẽ từ đuôi tới đầu ----
    const snakes = world.snakes.filter((s) => s.alive); for (const s of snakes) s._m = mass(s); snakes.sort((a, b) => a._m - b._m); // khối lượng tính một lần (trước đây tính lại trong mỗi lần so sánh)
    for (const s of snakes) {
      const ring = s.isPlayer ? '#ffffff' : s.hunting || s.boss ? '#ef4444' : `hsl(${s.hue},70%,62%)`; // bot đang săn: viền đỏ như trùm
      if (s.boosting) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; for (let k = 0; k < 4; k++) { const b = s.blocks[Math.min(s.blocks.length - 1, k)]; g.beginPath(); g.moveTo(sx(b.x), sy(b.y)); g.lineTo(sx(b.x - Math.cos(s.angle) * 2.5), sy(b.y - Math.sin(s.angle) * 2.5)); g.stroke(); } }
      const flick = s.shield > 0; // khiên: mờ nhấp nhô êm (trước đây nháy 12 Hz bật / tắt, 12 rắn hồi sinh liên tục nên màn luôn có chỗ 'chớp')
      for (let i = s.blocks.length - 1; i >= 0; i--) {
        const b = s.blocks[i], X = sx(b.x), Y = sy(b.y);
        if (X < -80 || X > W + 80 || Y < -80 || Y > H + 80) continue;
        block(g, b.v, X, Y, sc, { pop: b.pop, glow: b.glow, ring, alpha: flick ? 0.7 + 0.2 * Math.sin(t * 5) : 1 });
      }
      // đầu: mũi tên chỉ hướng + tên
      const h = s.blocks[0], hx = sx(h.x), hy = sy(h.y), hp = sizeOf(h.v) * sc;
      const ang = s.angle, ar2 = hp * 0.62;
      g.fillStyle = ring; g.beginPath(); g.moveTo(hx + Math.cos(ang) * (hp * 0.5 + ar2 * 0.9), hy + Math.sin(ang) * (hp * 0.5 + ar2 * 0.9)); g.lineTo(hx + Math.cos(ang + 2.5) * ar2 * 0.9 + Math.cos(ang) * hp * 0.5, hy + Math.sin(ang + 2.5) * ar2 * 0.9 + Math.sin(ang) * hp * 0.5); g.lineTo(hx + Math.cos(ang - 2.5) * ar2 * 0.9 + Math.cos(ang) * hp * 0.5, hy + Math.sin(ang - 2.5) * ar2 * 0.9 + Math.sin(ang) * hp * 0.5); g.closePath(); g.fill();
      if (hp > 10) { g.font = `700 ${clamp(Math.round(hp * 0.28), 11, 15)}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const label = s.name; const tw = g.measureText(label).width + 10, ty = hy - hp * 0.5 - 8; g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.roundRect(hx - tw / 2, ty - 12, tw, 16, 6); g.fill(); g.fillStyle = s.boss || s.hunting ? '#fca5a5' : s.isPlayer ? '#fde68a' : s.human ? '#86efac' : '#fff'; g.fillText(label, hx, ty); }
      if (s.hunting && hp > 8) { // mắt đỏ của bot săn
        g.fillStyle = '#ef4444'; for (const k of [-1, 1]) { g.beginPath(); g.arc(hx + Math.cos(ang) * hp * 0.22 - Math.sin(ang) * k * hp * 0.2, hy + Math.sin(ang) * hp * 0.22 + Math.cos(ang) * k * hp * 0.2, Math.max(2, hp * 0.09), 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = '#fecaca'; g.lineWidth = 1; for (const k of [-1, 1]) { g.beginPath(); g.arc(hx + Math.cos(ang) * hp * 0.22 - Math.sin(ang) * k * hp * 0.2, hy + Math.sin(ang) * hp * 0.22 + Math.cos(ang) * k * hp * 0.2, Math.max(2, hp * 0.09), 0, Math.PI * 2); g.stroke(); }
      }
    }
    // ---- đầu mờ của rắn khác (bàn nhiều người, wire.js stepOther): chỗ ước tính BÂY GIỜ (rắn khác vẽ trễ ~0,4 s), đầu + 2 đốt, alpha 0,3 ----
    for (const s of snakes) {
      const gh = s.ghost; if (!gh || s.isPlayer) continue;
      const ring = s.hunting || s.boss ? '#ef4444' : `hsl(${s.hue},70%,62%)`;
      for (let i = Math.min(2, s.blocks.length - 1); i >= 0; i--) {
        const b = s.blocks[i], X = sx(b.x + gh.dx), Y = sy(b.y + gh.dy);
        if (X < -80 || X > W + 80 || Y < -80 || Y > H + 80) continue;
        block(g, b.v, X, Y, sc, { ring, alpha: 0.3 });
      }
    }
    // ---- hiệu ứng ----
    for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
    for (const p of parts) { g.globalAlpha = clamp(1 - p.t / p.life, 0, 1); g.fillStyle = p.c; g.fillRect(sx(p.x) - 2, sy(p.y) - 2, 4, 4); }
    g.globalAlpha = 1;
    for (const f of fx) { f.t += dt; const k = f.t / f.life; if (f.type === 'ring') { g.strokeStyle = f.color || '#fff'; g.globalAlpha = clamp(1 - k, 0, 1); g.lineWidth = 3; g.beginPath(); g.arc(sx(f.x), sy(f.y), (1 + k * 3) * sc * 0.6, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; } else if (f.type === 'text') { g.globalAlpha = clamp(2 - k * 2, 0, 1); g.font = `900 ${f.big ? 30 : 20}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 4; g.strokeText(f.text, sx(f.x), sy(f.y) - k * 50); g.fillStyle = f.color || '#fde68a'; g.fillText(f.text, sx(f.x), sy(f.y) - k * 50); g.globalAlpha = 1; } }
    for (let i = fx.length - 1; i >= 0; i--) if (fx[i].t > fx[i].life) fx.splice(i, 1);
    if (opts.hud !== false) { const hunted = alive && !!world.hunt?.level && world.hunt.targetId === me.id; if (hunted) huntVignette(g, world.hunt.level); hud(g, world, { ...opts, hunted }); }
  }

  // Người bị săn: viền đỏ mờ nhịp nhẹ ở mép màn hình.
  function huntVignette(g, level) {
    const a = 0.16 + 0.07 * level + 0.06 * Math.sin(t * 4);
    const grad = g.createRadialGradient(W / 2, H / 2, H * 0.38, W / 2, H / 2, H * 0.95);
    grad.addColorStop(0, 'rgba(239,68,68,0)'); grad.addColorStop(1, `rgba(239,68,68,${a})`);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
  }

  function hud(g, world, opts) {
    const me = world.player, spec = !me, panel = (x, y, w, h) => { g.fillStyle = 'rgba(5,15,12,0.62)'; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill(); };
    const m = me?.alive ? mass(me) : opts.finalMass || 0;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    if (spec) { panel(16, 16, 168, 40); g.fillStyle = '#bae6fd'; g.font = '800 15px Inter, system-ui, sans-serif'; g.fillText('👁 ĐANG XEM', 30, 42); }
    else {
    panel(16, 16, 150, 62);
    g.fillStyle = '#94a3b8'; g.font = '600 11px Inter, system-ui, sans-serif'; g.fillText('ĐIỂM', 30, 36);
    g.fillStyle = '#fde68a'; g.font = '800 30px Inter, system-ui, sans-serif'; g.fillText(String(m), 30, 66);
    }
    // bảng xếp hạng trong ván
    const lb = leaderboard(world, 5), rowH = 22, h = 34 + lb.top.length * rowH;
    panel(W - 236, 16, 220, h);
    g.fillStyle = '#94a3b8'; g.font = '700 11px Inter, system-ui, sans-serif'; g.fillText('XẾP HẠNG', W - 222, 36);
    lb.top.forEach((r, i) => {
      const y = 56 + i * rowH, rank = r.rank || i + 1;
      g.fillStyle = r.me ? '#fde68a' : r.boss ? '#fca5a5' : '#e2e8f0'; g.font = `${r.me ? 800 : 600} 13px Inter, system-ui, sans-serif`; g.textAlign = 'left';
      g.fillText(`${rank}. ${r.human ? '👤' : '🤖'} ${r.name.length > 11 ? r.name.slice(0, 10) + '…' : r.name}${r.hunted ? ' 🎯' : ''}`, W - 222, y); g.textAlign = 'right'; g.fillText(String(r.mass), W - 26, y);
    });
    if (opts.hunted) { // 🎯 Bị săn ●○○ (số chấm = mức săn)
      const lv = world.hunt.level, txt = `🎯 Bị săn ${'●'.repeat(lv)}${'○'.repeat(Math.max(0, 3 - lv))}`;
      panel(16, 86, 150, 30); g.fillStyle = '#fca5a5'; g.font = '800 14px Inter, system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(txt, 28, 106);
    }
    // thanh tăng tốc (góc trái dưới)
    if (!spec) {
    const bw = 130; panel(16, H - 40, bw + 24, 24);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(28, H - 31, bw, 6);
    g.fillStyle = me.locked ? '#64748b' : me.energy > 0.8 ? '#38bdf8' : '#7dd3fc'; g.fillRect(28, H - 31, bw * clamp(me.energy / 2, 0, 1), 6);
    g.fillStyle = '#94a3b8'; g.font = '600 10px Inter, system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('TĂNG TỐC', 28, H - 34);
    }
    // bản đồ nhỏ
    const mr = 44, mx = W - 16 - mr, my = H - 16 - mr;
    g.fillStyle = 'rgba(5,15,12,0.62)'; g.beginPath(); g.arc(mx, my, mr + 3, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(248,113,113,0.7)'; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.stroke();
    for (const s of world.snakes) { if (!s.alive) continue; g.fillStyle = s.isPlayer ? '#fff' : s.boss ? '#ef4444' : `hsl(${s.hue},70%,62%)`; g.beginPath(); g.arc(mx + (s.x / R) * mr, my + (s.y / R) * mr, s.isPlayer ? 3.5 : s.human ? 3 : 2.2, 0, Math.PI * 2); g.fill(); }
    if (opts.toast && opts.toastT > 0) { g.globalAlpha = clamp(opts.toastT * 1.5, 0, 1); g.fillStyle = 'rgba(5,15,12,0.7)'; const tw = g.measureText(opts.toast).width; g.font = '700 15px Inter, system-ui, sans-serif'; const w2 = g.measureText(opts.toast).width + 28; g.beginPath(); g.roundRect(W / 2 - w2 / 2, H - 92, w2, 34, 10); g.fill(); g.fillStyle = '#e2e8f0'; g.textAlign = 'center'; g.fillText(opts.toast, W / 2, H - 70); g.globalAlpha = 1; }
  }

  return { draw, popFx, sparks, cam, fx };
}
