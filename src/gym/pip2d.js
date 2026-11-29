// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🦇 Píp bản 2D trong sân chơi canvas của trạm máy chạy (st/run.js, thanh một dải) và xe đạp Flappy (st/bike.js)
// "Trạm canvas 2D: Píp vẽ thêm bản 2D nhỏ cạnh nhân vật 2D, cùng màu tím đen, mắt tím".
// Chỉ vẽ khi Píp đang bay theo MÌNH (season/bip.js đặt globalThis.__bipMine); phản ứng lấy từ globalThis.__bipCheer { r, at } do bip.js ghi
// (cùng bộ đếm với Píp 3D cạnh vai: flap · flip · sad · cover · loop · pat). Chỉ vẽ, 0 tin mạng, không đổi điểm. Máy yếu (__bipStill): chỉ bay đứng.
const DUR = { flap: 0.3, flip: 0.7, sad: 1.0, cover: 1.0, loop: 1.8, pat: 1.6 };
export function pipMine() { return !!globalThis.__bipMine; }
// (x, y): tâm Píp; s: bán kính thân (px); t: giây (đồng hồ bất kỳ, chỉ để vỗ cánh).
export function drawPip2D(g, x, y, s, t) {
  const c = globalThis.__bipCheer, a = c && !globalThis.__bipStill ? (performance.now() - c.at) / 1000 : 9, r = c && a < (DUR[c.r] || 0) ? c.r : null, k = r ? a / DUR[r] : 0, hump = Math.sin(Math.PI * Math.min(1, k));
  let dx = 0, dy = Math.sin(t * 3) * s * 0.15, rot = 0, flap = Math.sin(t * 6 * Math.PI * 2 * (r === 'flap' ? 2 : 1)), droop = 0, cover = 0;
  if (r === 'flap') dy -= s * 0.6 * hump;
  else if (r === 'flip') rot = k * Math.PI * 2;
  else if (r === 'sad') { dy += s * 0.7 * hump; droop = hump; }
  else if (r === 'cover') cover = hump;
  else if (r === 'loop') { dx = Math.cos(k * Math.PI * 4) * s * 1.6; dy += Math.sin(k * Math.PI * 4) * s * 0.8 - s * 0.5; }
  else if (r === 'pat') dy += s * 0.4 * hump;
  g.save(); g.translate(x + dx, y + dy); g.rotate(rot);
  // cánh màng (tím sẫm), vỗ theo nhịp; rũ khi buồn; khép che mắt khi "che mắt"
  for (const sg of [-1, 1]) {
    g.save(); g.scale(sg, 1); g.rotate(cover ? -1.2 * cover : 0.35 * flap * (1 - droop) + 0.6 * droop);
    g.fillStyle = '#2e1065'; g.beginPath(); g.moveTo(s * 0.6, -s * 0.1); g.lineTo(s * 1.9, -s * 0.55); g.quadraticCurveTo(s * 1.6, s * 0.15, s * 1.75, s * 0.45); g.quadraticCurveTo(s * 1.2, s * 0.2, s * 1.0, s * 0.5); g.quadraticCurveTo(s * 0.8, s * 0.2, s * 0.5, s * 0.35); g.closePath(); g.fill();
    g.restore();
  }
  // tai nhọn, thân cầu lông đen ánh tím, mắt tím phát sáng, 2 nanh
  g.fillStyle = '#1e1033';
  for (const sg of [-1, 1]) { g.beginPath(); g.moveTo(sg * s * 0.35, -s * 0.75); g.lineTo(sg * s * (0.75 + 0.25 * droop), -s * (1.45 - 0.5 * droop)); g.lineTo(sg * s * 0.8, -s * 0.45); g.closePath(); g.fill(); }
  g.beginPath(); g.arc(0, 0, s, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#7c3aed'; g.lineWidth = Math.max(1, s * 0.12); g.stroke();
  g.fillStyle = '#c084fc'; g.shadowColor = '#a855f7'; g.shadowBlur = s * 0.8;
  for (const sg of [-1, 1]) { g.beginPath(); g.ellipse(sg * s * 0.36, -s * 0.12, s * 0.24, s * (r === 'flip' || r === 'loop' ? 0.1 : 0.26), 0, 0, Math.PI * 2); g.fill(); }
  g.shadowBlur = 0; g.fillStyle = '#f8fafc'; for (const sg of [-1, 1]) { g.beginPath(); g.moveTo(sg * s * 0.18, s * 0.45); g.lineTo(sg * s * 0.1, s * 0.7); g.lineTo(sg * s * 0.02, s * 0.45); g.fill(); }
  g.restore();
  if (r && a < 0.9) { const em = { flip: 'píp! 💜', sad: '💧', cover: '🙈', loop: '💜✨', pat: '🫶', flap: '' }[r]; if (em) { g.font = `800 ${Math.round(s * 1.1)}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#7c3aed'; g.globalAlpha = 1 - a / 0.9; g.fillText(em, x + dx, y + dy - s * 2 - a * s * 1.5); g.globalAlpha = 1; } }
}
// Bọc bộ máy của trạm: vẽ Píp sau sân chơi gốc. at(e, w, h) → { x, y, s, scale? } trong toạ độ canvas (hoặc toạ độ thế giới nếu có scale).
export function withPip2D(e, at) {
  const lane0 = e.lane; if (!lane0) return e;
  e.lane = (g, w, h) => { lane0(g, w, h); if (!pipMine()) return; const p = at(e, w, h); if (!p) return; g.save(); if (p.scale) g.scale(p.scale, p.scale); drawPip2D(g, p.x, p.y, p.s, e.t || 0); g.restore(); };
  return e;
}
