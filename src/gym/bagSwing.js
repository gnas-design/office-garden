// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bao cát = con lắc treo có lò xo + giảm chấn (sửa 03/11, chủ sản phẩm: "đấm mạnh bao đứng ngang luôn, không đàn hồi"; trước đó cú kết / siêu cú đấm
// ghim góc bao ở 1,55 rad ≈ 89° suốt 1,3–2,2 s). Hàm thuần (scripts/check-gym-pt.mjs kiểm): bao chỉ xoay quanh điểm treo (nhóm userData.dynamic 'bag'),
// x = ra xa / về phía người đấm (+ là ra xa), z = lệch ngang (móc, đá), y = xoắn. Mỗi cú đấm CỘNG xung lượng vào vận tốc góc (đánh lúc bao đang lao về
// thì hãm lại), góc kẹp ±MAX (ra xa 0,75 rad ≈ 43°, về phía người 0,45 rad để không xuyên thân), rồi dao động tắt dần về thẳng đứng ~2 s.
// ω = √K ≈ 3,7 rad/s (chu kỳ ~1,7 s như bao treo 1 m), C = 2·ζω với ζω = 1,4 → biên độ còn 5 % sau ~2,1 s. Tích phân Euler bán ẩn, bước con ≤ 1/120 s.
export const K = 14, C = 2.8, KY = 10, CY = 2.6, MAX = 0.75, MAX_BACK = 0.45, MAX_Y = 0.6;
// Xung lượng (rad/s) theo đòn: [ra xa, xoắn, ngang]. Đấm thường lệch ~10°, đòn mạnh (×1,5) ~16–22°, đòn kết ~28°, siêu cú đấm ~40° (trần 43°).
export const KICK = { jab: [1.1, 0, 0.3], hook: [0.7, 1.6, 1.4], kick: [1.3, 0.8, 1.5], upper: [2.0, 0, 0], big: [3.0, 0.8, 0.5], super: [4.4, 1.0, 0.6], back: [-1.6, 0, 0] };
export const newBag = () => ({ x: 0, vx: 0, y: 0, vy: 0, z: 0, vz: 0 });
const clampAx = (s, a, v, lo, hi) => { if (s[a] > hi) { s[a] = hi; if (s[v] > 0) s[v] *= -0.25; } else if (s[a] < lo) { s[a] = lo; if (s[v] < 0) s[v] *= -0.25; } }; // chạm trần: dội nhẹ lại, không dính
// side: dấu lệch ngang (+1 / −1, máy mình lấy ngẫu nhiên); mul: hệ số lực (đòn mạnh 1,5).
export function hitBag(s, k, mul = 1, side = 1) {
  const c = KICK[k] || KICK.jab;
  s.vx += c[0] * mul; s.vy += c[1] * mul * side; s.vz += c[2] * mul * side;
  const vm = Math.sqrt(K) * MAX * 1.5; // xung lượng dồn quá trần thì cắt (đỉnh dao động không vượt MAX nhiều, clampAx chặn hẳn)
  s.vx = Math.max(-vm, Math.min(vm, s.vx)); s.vz = Math.max(-vm, Math.min(vm, s.vz));
  return s;
}
export function stepBag(s, dt) {
  dt = Math.min(dt, 0.1);
  const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
  for (let i = 0; i < n; i++) {
    s.vx += (-K * s.x - C * s.vx) * h; s.x += s.vx * h;
    s.vz += (-K * s.z - C * s.vz) * h; s.z += s.vz * h;
    s.vy += (-KY * s.y - CY * s.vy) * h; s.y += s.vy * h;
    clampAx(s, 'x', 'vx', -MAX_BACK, MAX); clampAx(s, 'z', 'vz', -MAX, MAX); clampAx(s, 'y', 'vy', -MAX_Y, MAX_Y);
  }
  return s;
}
