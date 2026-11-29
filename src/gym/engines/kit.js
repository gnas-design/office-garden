// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đồ dùng chung cho các bộ máy quest gym: chấm nhịp, sao, vẽ thước / vòng nhịp / chấm rep lên canvas HUD.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
// Chấm nhịp: Hoàn hảo ±0,12 s, Tốt ±0,25 s, còn lại Trượt. Trả 2 / 1 / 0.
export const J = (err, k = 1) => (Math.abs(err) <= 0.12 * k ? 2 : Math.abs(err) <= 0.25 * k ? 1 : 0);
export const JT = ['Trượt', 'Tốt!', 'Hoàn hảo!'], JC = ['#f87171', '#86efac', '#facc15'];
// Sao chỉ để khoe: đạt là ★, tốt hơn nửa đường tới 95 % là ★★, ≥ 95 % là ★★★.
export const starsOf = (r, pass) => (r >= 0.95 ? 3 : r >= pass + (0.95 - pass) / 2 ? 2 : 1);
export const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const F = (px, w = 700) => `${w} ${px}px Inter, system-ui, sans-serif`;
export function clear(g, w, h) { g.clearRect(0, 0, w, h); }
// Thước dọc (cột cạnh hông nhân vật, 22 × 120): bands = [[lo, hi, màu]], v = kim 0..1.
export function vGauge(g, w, h, v, bands = [], fill = false) {
  const bw = Math.min(30, w - 6), x = (w - bw) / 2, y = 4, H = h - 8;
  g.fillStyle = 'rgba(30,41,59,.92)'; g.fillRect(x, y, bw, H);
  for (const [lo, hi, c] of bands) { g.fillStyle = c; g.fillRect(x, y + H * (1 - hi), bw, H * (hi - lo)); }
  if (fill) { g.fillStyle = 'rgba(248,250,252,.35)'; g.fillRect(x + bw * 0.2, y + H * (1 - v), bw * 0.6, H * v); }
  g.fillStyle = '#fff'; g.fillRect(x - 3, y + H * (1 - clamp(v)) - 2, bw + 6, 4);
  g.strokeStyle = '#94a3b8'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, bw - 1, H - 1);
}
// Vòng nhịp: vòng vàng thu dần vào vòng xám, trùng nhau là đúng nhịp (u = thời gian còn tới nhịp, giây).
export function ring(g, cx, cy, r, u, label, col = '#facc15') {
  g.lineWidth = 3; g.strokeStyle = '#64748b'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
  if (u >= 0 && u < 1.2) { g.strokeStyle = col; g.beginPath(); g.arc(cx, cy, r * (1 + u * 1.6), 0, 7); g.stroke(); }
  if (label) { g.fillStyle = '#f8fafc'; g.font = F(15, 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, cx, cy); }
}
// Hàng chấm rep: 1 xanh đúng, -1 đỏ trượt, 0 xám chưa.
export function dots(g, x, y, list, cur = -1) {
  list.forEach((s, i) => { g.fillStyle = s > 0 ? '#22c55e' : s < 0 ? '#ef4444' : '#475569'; g.beginPath(); g.arc(x + i * 14, y, i === cur ? 6 : 5, 0, 7); g.fill(); });
}
export function text(g, s, x, y, px = 13, col = '#e2e8f0', align = 'center', w = 700) { g.fillStyle = col; g.font = F(px, w); g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); }
export function bar(g, x, y, w, h, p, col) { g.fillStyle = '#334155'; g.fillRect(x, y, w, h); g.fillStyle = col; g.fillRect(x, y, w * clamp(p), h); }
