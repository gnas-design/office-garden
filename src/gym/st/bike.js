// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạm 🚴 Xe đạp (chunk riêng, nạp khi ngồi vào máy, thiết kế gym). Camera nghiêng ¾ phía trước.
import { make as flapMake, H0, BX } from '../engines/flap.js';
import { withPip2D } from '../pip2d.js';
// 🦇 Píp 2D: bay sau-trên chiếc xe 2D (toạ độ thế giới Flappy, cùng tỉ lệ h / H0), chỉ khi Píp đang theo mình.
export const make = (q, o) => withPip2D(flapMake(q, o), (e, w, h) => ({ x: BX - 80, y: Math.max(60, e.y - 70), s: 22, scale: h / H0 })); // thiết kế 24: XE ĐẠP FLAPPY — ← → luân phiên vỗ lên, cột đĩa tạ có khe, 3 tim, 15 cột
export const slug = 'dap';
export const lane = [440, 250]; // sân Flappy 2D trong cụm HUD (cụm ~480 px); nhân vật 3D vẫn ngồi đạp tại chỗ
export const cam = { az: Math.PI + 0.6, el: 0.34, h: 4, clip: 2.5 }; // ¾ sau-trái: máy quay mặt vào vách kính (nhìn trước bị vách che), PT đứng sau-phải (coach.js SPOT); cắt vật gần camera hơn 2,5 m (máy bên)
export function fx(A) { // Click chuột trái vào sân chơi = vỗ lên; chỉ canvas sân chơi bắt chuột, không lọt xuống nút / 3D bên dưới. Phím ← → / Space vẫn chạy.
  let e = null, cv = null;
  const down = (ev) => { if (ev.button !== 0 || !e?.press) return; ev.preventDefault(); ev.stopPropagation(); e.press(); };
  const stop = (ev) => ev.stopPropagation();
  const hook = () => { if (cv) return; cv = A?.stage?.()?.el.querySelector('.ln canvas'); if (!cv) return; cv.style.pointerEvents = 'auto'; cv.style.cursor = 'pointer'; cv.addEventListener('pointerdown', down); cv.addEventListener('mousedown', stop); cv.addEventListener('click', stop); };
  return {
    bind(x) { e = x; if (x?.press) setTimeout(hook, 0); },
    end() { if (cv) { cv.removeEventListener('pointerdown', down); cv.removeEventListener('mousedown', stop); cv.removeEventListener('click', stop); cv = null; } },
  };
}
