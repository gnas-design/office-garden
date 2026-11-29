// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạm 🦵 Leg Day "ĐÁ ĐỔ CHAI" (thiết kế 19.8 Ⓐ): chunk riêng (index.js stKey: q.mode 'kick'), ngồi máy đá đùi; bản 2: PHÍM (↑↓ / W S góc, 1 2 3 / ← → kiểu đá, Space chốt thanh năng lượng) + CHUỘT (kéo lùi trên bóng = ngắm góc, thả / click sân = chốt lực).
// Bộ máy engines/kick.js (sân 440 × 250 trong cụm HUD); fx chuyển chuột trên canvas sân chơi → e.press / drag / release (toạ độ thiết kế 1000 × 560).
import './repSfx.js';
import { make as kickMake } from '../engines/kick.js';
import { withPip2D } from '../pip2d.js';
// 🦇 Píp 2D như máy chạy / xe đạp: góc trái trên sân, chỉ khi Píp đang theo mình.
export const make = (q, o) => withPip2D(kickMake(q, o), () => ({ x: 24, y: 16, s: 8 })); // góc trái trên (góc phải có chip số quả)
export const lane = [480, 270]; // 03/11: 440 × 250 → 480 × 270 (tối đa của khung) cho thanh năng lượng + chữ dễ nhìn
export const slug = 'chan';
export const cam = { az: -1.1, el: 0.3, h: 3.6, clip: 2.2 }; // như máy đá đùi (st/legs.js): ¾ trước, thấy cẳng chân đá lên
export function fx(A) {
  let e = null, cv = null, drag = false;
  // Chuột cho Đá đổ chai: nhấn trên canvas sân chơi (pointer-events bật riêng canvas này): gần bóng = kéo ngắm, thả ở đâu cũng được = chốt lực; nhấn chỗ khác = chốt lực ngay. Toạ độ → hệ thiết kế 1000 × 560.
  const toW = (ev) => { const r = cv.getBoundingClientRect(), w = cv.clientWidth, h = cv.clientHeight, k = Math.min(w / 1000, h / 560); return [((ev.clientX - r.left) * (w / r.width)) / k, ((ev.clientY - r.top) * (h / r.height)) / k]; };
  const down = (ev) => { if (!e?.press) return; const [x, y] = toW(ev); if (e.press(x, y)) { drag = true; ev.preventDefault(); } };
  const move = (ev) => { if (drag && e?.drag) { const [x, y] = toW(ev); e.drag(x, y); } };
  const up = () => { if (drag && e?.release) e.release(); drag = false; };
  const hook = () => { if (cv) return; cv = A?.stage?.()?.el.querySelector('.ln canvas'); if (!cv) return; cv.style.pointerEvents = 'auto'; cv.style.cursor = 'pointer'; cv.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); };
  return {
    bind(x) { e = x; if (x?.press) setTimeout(hook, 0); },
    end() { if (cv) { cv.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); } },
  };
}
