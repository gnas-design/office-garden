// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạm 🏊 Nhảy cầu chấm điểm (dạng 8 của bơi; chunk riêng, thiết kế gym). Camera ngang hông, bám theo nhân vật lúc bay.
export { make } from '../engines/dive.js';
export const slug = 'nhay';
export function fx(A) {
  const ry = A.me().ch.root.rotation.y;
  return { cam: () => () => { const p = A.me().ch.root.position; return { x: p.x, z: p.z, y: p.y + 0.9, az: ry + Math.PI / 2, el: 0.22, h: 6.5, up: 0.1 }; } };
}
