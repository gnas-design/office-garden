// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📅 MỘT bảng lịch tháng ở Chính Đài ("bảng cắt tóc và lịch ở 4 đền nhỏ đưa ra 1 cái ở đền lớn thôi, xóa hết ở đền nhỏ"; thiết kế, nay thay 4 bảng ở 4 am).
// Bảng gỗ 2,5 × 1,85 m có mái nhỏ, cao ≈ 3,1 m, mặt quay về camera cố định. Mặt bảng là MỘT tấm canvas (1 lệnh vẽ, 2 tam giác): dải đỏ "📅 LỊCH" chữ to + tên 4 loại lịch +
// lưới lịch 7 × 4 có 4 ô biểu tượng 💇 📝 🤝 💅 (trước đây mặt bảng gần trống nên dễ tưởng bảng hỏng). Phần gỗ gộp vào `parts` của cảnh đền (+0 lệnh vẽ, ≈ 80 tam giác).
// Chỗ đặt: spots.js bangSpot (check-den kiểm). Space ≤ 2 m (cùng tầng đảo chính) hoặc bấm bảng: mở màn lịch tháng (lich/ui.js openCal, chunk lười do index.js nạp); trong màn
// đổi loại lịch bằng 4 tab (cắt tóc · thi cử · ký kết · nail). Trong chunk cảnh đền, nhỏ; 0 mạng.
import { bangSpot } from '../spots.js';

export const VIEC0 = 'toc'; // loại lịch mở đầu; 3 loại còn lại ở tab trong màn lịch
export const BANG_LABEL = '📅 Lịch';
export const NEAR = 2;
// Mặt bảng: 1024 × 768. Hàm riêng (không gắn three) để check-den / mockup dùng lại được.
export function drawBangFace(g) {
  g.fillStyle = '#fbf3e2'; g.fillRect(0, 0, 1024, 768);
  const hd = g.createLinearGradient(0, 0, 1024, 0); hd.addColorStop(0, '#b91c1c'); hd.addColorStop(1, '#ea580c'); g.fillStyle = hd; g.fillRect(0, 0, 1024, 196);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff7ed'; g.font = '900 132px Inter, system-ui, sans-serif'; g.fillText('📅 LỊCH', 512, 104);
  g.fillStyle = '#7c2d12'; g.font = '800 46px Inter, system-ui, sans-serif'; g.fillText('Cắt tóc · Thi cử · Ký kết · Nail', 512, 244);
  g.font = '800 34px Inter, system-ui, sans-serif'; g.fillStyle = '#9a3412';
  ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].forEach((w, c) => g.fillText(w, 56 + c * 152, 306));
  const COL = ['#fef3c7', '#ecfdf5', '#f3f4f6', '#ecfdf5', '#fef3c7', '#ecfdf5', '#fde2e2'], ICON = { 3: '💇', 9: '📝', 15: '🤝', 21: '💅' };
  for (let i = 0; i < 28; i++) {
    const c = i % 7, r = (i / 7) | 0, x = 56 + c * 152, y = 342 + r * 104, ic = ICON[i];
    g.fillStyle = ic ? '#fde68a' : COL[(i * 5 + r) % 7]; g.strokeStyle = ic ? '#f59e0b' : '#e5d3b3'; g.lineWidth = 4;
    g.beginPath(); (g.roundRect || g.rect).call(g, x - 62, y - 42, 124, 90, 16); g.fill(); g.stroke();
    g.fillStyle = '#431407'; g.font = ic ? '900 54px Inter, system-ui, sans-serif' : '800 38px Inter, system-ui, sans-serif'; g.fillText(ic || String(i + 1), x, y + 4);
  }
}
// o: { THREE, put, roofG, root, M (đảo chính), nav, actionHits, CSS2DObject, pos(), idle(), walkTo(x, z, rot, open), open(viec) }
export function mountBang(o) {
  const { THREE, put, M } = o, y = M.y, S = bangSpot(M), { x, z, ry, nx, nz } = S, wx = Math.cos(ry), wz = -Math.sin(ry), viec = VIEC0;
  const at = (u, d) => [x + wx * u + nx * d, z + wz * u + nz * d];
  put(new THREE.BoxGeometry(3.1, 0.12, 1.1), '#a8a29e', x, y + 0.06, z, ry); // bệ đá
  for (const k of [-1.32, 1.32]) put(new THREE.CylinderGeometry(0.08, 0.09, 2.9, 5), '#7c2d12', x + wx * k, y + 1.45, z + wz * k); // 2 cột
  put(new THREE.BoxGeometry(2.5, 1.85, 0.1), '#5b3a1e', x, y + 1.75, z, ry); // khung gỗ
  put(o.roofG(3.0, 0.8, 0.45).rotateY(ry), '#c2410c', x, y + 2.95, z); put(new THREE.BoxGeometry(3.0, 0.08, 0.16), '#7c2d12', x, y + 2.7, z, ry); // mái + xà
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 768; drawBangFace(cv.getContext('2d'));
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.34, 1.755), new THREE.MeshBasicMaterial({ map: tex })), [px, pz] = at(0, 0.055);
  face.position.set(px, y + 1.75, pz); face.rotation.y = ry; o.root.add(face);
  for (const u of [-1.15, 0, 1.15]) { const [bx, bz] = at(u, 0); o.nav.blockCircle(bx, bz, 0.45); } // thân bảng rộng 2,1 m: 3 vòng chặn
  const near = () => { const p = o.pos(); return !!p && Math.hypot(p.x - x, p.z - z) <= NEAR && Math.abs(p.y - y) < 1.2; };
  const [fx, fz] = S.front, face0 = Math.atan2(x - fx, z - fz);
  const go = () => { if (!o.idle()) return; if (near()) o.open(viec); else o.walkTo(fx, fz, face0, () => o.open(viec)); };
  const hit = new THREE.Mesh(new THREE.BoxGeometry(2.7, 3.4, 0.7), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, y + 1.7, z); hit.rotation.y = ry;
  hit.userData.action = go; hit.userData.title = `${BANG_LABEL}: xem lịch tháng (cắt tóc, thi cử, ký kết, nail)`; o.root.add(hit); o.actionHits.push(hit);
  const tagEl = document.createElement('div'); tagEl.className = 'den-tag'; tagEl.style.setProperty('--c', '#b91c1c'); tagEl.textContent = BANG_LABEL; // nhãn luôn hiện như tên am; trong 2 m thêm "· Space"
  const tag = new o.CSS2DObject(tagEl); tag.position.set(x, y + 3.6, z); o.root.add(tag);
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key !== ' ' || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (near() && o.idle()) { e.preventDefault(); o.open(viec); }
  });
  let was = false;
  return {
    viec, x, z, near, open: () => o.open(viec),
    hint: () => (near() ? 'Space: xem lịch tháng (cắt tóc, thi cử, ký kết, nail) 📅' : null),
    update() { const v = near(); if (v !== was) { was = v; tagEl.textContent = v ? `${BANG_LABEL} · Space` : BANG_LABEL; } },
  };
}
