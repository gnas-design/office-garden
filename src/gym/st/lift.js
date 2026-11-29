// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạm 🏋️ Tạ thân trên v2 (chunk riêng, nạp khi ngồi vào máy, thiết kế gym). Camera ngang hông.
// Cảm giác nặng (chỉ máy mình; e.plates / e.shake do engines/stack.js đặt): mỗi hiệp gắn thêm 1 cặp đĩa màu lên thanh của ghế đang tập (drop set: tháo dần), thanh rung khi giữ lâu / rep vàng.
import './repSfx.js';
export { make } from '../engines/stack.js'; // STACK chồng đĩa (thiết kế 26.2, đã duyệt mockup 63 ngày 02/11): mọi dạng tạ (cả tạ đơn), chỉ Space
export const lane = [440, 250];
export const slug = 'ta';
export const cam = { az: -1.0, el: 0.48, h: 3.8, clip: 2.2 }; // (01/11: ngẩng cao hơn 0,3 → 0,48 cho khỏi bị PT che, cắt vật gần camera) chéo phía chân ghế: PT đứng sau đầu ghế (coach.js, ptSpot) nằm phía xa, không che
const COL = ['#dc2626', '#2563eb'];
export function fx(A) {
  const s = A.me().sitting, bench = s && (A.rooms.benches || []).find((b) => Math.hypot(b.position.x - s.x, b.position.z - s.z) < 0.8), bar = bench?.userData.bar;
  if (!bar) return {};
  const { THREE } = A, geo = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14), mats = COL.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })), extra = [];
  let e = null, shown = 0;
  return {
    bind(x) { e = x; },
    frame() {
      const want = Math.max(0, Math.min(2, (e.plates || 1) - 1));
      while (shown < want) { for (const sx of [-1, 1]) { const p = new THREE.Mesh(geo, mats[shown]); p.rotation.z = Math.PI / 2; p.position.x = sx * (1.07 + shown * 0.06); bar.add(p); extra.push(p); } shown++; }
      while (shown > want) { for (let i = 0; i < 2; i++) bar.remove(extra.pop()); shown--; }
      const k = e.shake || 0, t = performance.now() / 1000;
      for (const c of bar.children) c.position.y = k ? Math.sin(t * 70 + c.position.x) * 0.012 * k : 0;
    },
    end() { for (const p of extra) bar.remove(p); for (const c of bar.children) c.position.y = 0; geo.dispose(); mats.forEach((x) => x.dispose()); },
  };
}
// Onboarding lần đầu (onboarding.js runOnb, cờ gymOnb:lift_lift): mẫu 👆 2 rep → thử 2 rep đĩa chậm 50 % không mất tim → 2 rep thật chậm 50 %.
export const onb = {
  lift_lift: {
    total: () => 12, qOf: (q, k) => ({ ...q, stackN: k }),
    goal: (q, n) => ['Đĩa cam trượt qua lại: bấm Space đúng lúc nó TRÙNG chồng đĩa = đẩy 1 rep.', `lệch thì phần thừa bị cắt, đĩa sau nhỏ lại · ${n} rep là đạt · trượt hẳn mất 1 tim`],
    demo: 'Chờ trùng… Space!', demoSub: 'Tay 👆 bấm Space khi đĩa cam nằm ngay trên chồng đĩa.',
    ph: { slide: 'Đĩa đang trượt… chờ nó tới ngay trên chồng', now: 'Trùng rồi! Bấm Space', rest: 'Nghỉ…' },
    tryN: 2, tryOk: '✓ Thẳng tắp! Giờ 2 rep thật, chậm 50 %…', tryOkTitle: '✓ Chồng ngon!', slow: '2 rep thật · chậm 50 %', slowSub: 'Lệch là bị cắt, trượt hẳn mất tim (lượt tập không tính).', slowN: 2, slowAgain: 'Rớt đĩa rồi, thử lại nha', slowOk: '✓ Chuẩn rồi!',
    start: 'Ổn áp! Đẩy thật nha?',
  },
};
