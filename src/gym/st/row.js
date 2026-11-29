// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạm 🚣 Máy chèo (chunk riêng, nạp khi ngồi vào máy, thiết kế gym). Camera nghiêng ¾ phía trước.
import { sfx, kit } from '../../sfx.js';
// Mọi dạng máy chèo (nhịp đều / thuyền rồng / nước rút) = ZIG ZAG trên sông (thiết kế 26.4, đã duyệt mockup 65 ngày 02/11; engines/zigzag.js)
// Space = nhát chèo bên kia, thuyền bẻ hướng; thuyền rồng có trống (chèo trúng nhịp thì vọt), nước rút có thuyền HLV mờ để đua.
export { make } from '../engines/zigzag.js';
export const lane = [440, 250];
const { note, hiss } = kit;
sfx.add({ // trống chèo; thuyền rồng nửa sau trống to hơn
  gymDrum: () => { note(90, { dur: 0.18, vol: 0.5, to: 55 }); hiss({ dur: 0.05, vol: 0.12, f: 900 }); },
  gymDrum2: () => { note(80, { dur: 0.24, vol: 0.75, to: 45 }); hiss({ dur: 0.07, vol: 0.2, f: 800 }); },
});
export const slug = 'cheo';
export const cam = { az: Math.PI + 0.6, el: 0.34, h: 4, clip: 2.5 }; // như máy chạy
// Onboarding lần đầu (onboarding.js runOnb, cờ gymOnb:row_row): mẫu 👆 3 nhát → thử 3 nhát trên sông rộng gấp đôi, không mất tim → 50 m thật chậm 50 %.
export const onb = {
  row_row: {
    total: (q) => q.dist || 600, qOf: (q, k) => ({ ...q, dist: k * 25 }),
    goal: (q, n) => ['Thuyền tự trôi chéo. Mỗi lần Space = một nhát chèo bên kia, thuyền BẺ HƯỚNG. Giữ thuyền trong dòng sông.', `chèo ${n} m là đạt · 3 tim · chạm bờ mất 1 tim`],
    demo: 'Space… Space… Space', demoSub: 'Tay 👆 bấm Space mỗi khi thuyền sắp chạm bờ, thuyền đổi hướng.',
    ph: { glide: 'Thuyền đang trôi chéo… chờ gần bờ', turn: 'Sắp chạm bờ! Bấm Space bẻ hướng' },
    tryN: 3, tryOk: '✓ Lái ngon! Giờ 50 m thật, chậm 50 %…', tryOkTitle: '✓ Bẻ lái chuẩn!', slow: '50 m thật · chậm 50 %', slowSub: 'Sông hẹp như thật, chạm bờ mất tim (lượt tập không tính).', slowN: 2, slowAgain: 'Chạm bờ hết tim rồi, thử lại nha', slowOk: '✓ Chuẩn rồi!',
    start: 'Ổn áp! Chèo thật nha?',
  },
};
