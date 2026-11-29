// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạm 🏃 Máy chạy (chunk riêng, nạp khi ngồi vào máy, thiết kế gym). Camera nghiêng ¾ phía trước.
import { sfx, kit } from '../../sfx.js';
// Thiết kế 26.1 (đã duyệt mockup 62 ngày 02/11): CHROME DINO trên băng chạy (engines/dino.js), mọi dạng chạy; thay "một thanh" 21.1.
// Nhân vật 3D vẫn chạy tại chỗ trên máy (tốc độ theo băng), nhảy thì nhấc hông theo độ cao nhảy 2D.
import { make as dinoMake } from '../engines/dino.js';
import { withPip2D } from '../pip2d.js';
// 🦇 Píp 2D: chỉ khi Píp đang bay theo mình, bay góc phải trên sân chạy, phản ứng cùng Píp 3D cạnh vai.
export const make = (q, o) => withPip2D(dinoMake(q, o), (e, w) => ({ x: w - 24, y: 30, s: 9 }));
export const lane = [440, 250];
// Nhảy: hông nhấc theo độ cao nhảy 2D (tối đa ~0,3 m, chỉ máy mình; người khác thấy qua act run:hop). Vấp: chúi người 0,5 s.
export function fx() {
  let e = null;
  return {
    bind(x) { e = x; },
    pose(m) { if (!e) return; if (e.air) m.ch.pelvis.position.y += Math.min(1, -e.y / 140) * 0.3; if (e.drive.stumble) { m.ch.spine.rotation.x += 0.35; m.ch.head.rotation.z += 0.2; } },
  };
}
sfx.add({ gymBeat: () => kit.note(1000, { dur: 0.03, type: 'sine', vol: 0.05 }) }); // phách bài "Chạy theo nhạc" (rất nhỏ)
export const slug = 'chay';
export const cam = { az: Math.PI + 0.6, el: 0.34, h: 4, clip: 2.5 }; // ¾ sau-trái: máy quay mặt vào vách kính (nhìn trước bị vách che), PT đứng sau-phải (coach.js SPOT); cắt vật gần camera hơn 2,5 m (máy bên)
// Onboarding lần đầu (onboarding.js runOnb, cờ gymOnb:run_run): mẫu 👆 1 tạ lăn + 1 bình nước → thử băng 50 % không mất tim → 3 đồ thật chậm 50 %.
export const onb = {
  run_run: {
    total: (q) => q.dist || 500, qOf: (q, k) => ({ ...q, obsN: k }),
    goal: (q, n) => ['CHẠM Space nhảy thấp qua tạ lăn, GIỮ Space nhảy cao qua bình nước. Đĩa bay ngang đầu: đừng bấm.', `chạy đủ ${n} m là đạt · 3 tim · đụng mất 1 tim`],
    demo: 'Chạm… giữ!', demoSub: 'Tay 👆 chạm Space qua tạ lăn, giữ Space qua bình nước.',
    ph: { run: 'Băng đang chạy… đồ sắp tới', low: 'Tạ lăn tới! CHẠM Space nhảy thấp', high: 'Bình nước cao! GIỮ Space nhảy cao', duck: 'Đĩa bay! ĐỪNG bấm' },
    tryN: 2, tryOk: '✓ Ngon! Giờ 3 đồ thật, chậm 50 %…', tryOkTitle: '✓ Nhảy ngon!', slow: '3 đồ thật · chậm 50 %', slowSub: 'Đụng là mất tim (lượt tập không tính).', slowN: 3, slowAgain: 'Vấp rồi, thử lại nha', slowOk: '✓ Chuẩn rồi!',
    start: 'Ổn áp! Chạy thật nha?',
  },
};
