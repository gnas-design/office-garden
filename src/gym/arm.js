// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đặt cánh tay theo hướng (không phụ thuộc three, để script Node kiểm được): hướng cánh tay trên `dir`, hướng gập cẳng tay `bend`
// (toạ độ thân: +x trái nhân vật, +y lên, +z trước mặt), gập khuỷu `k` rad; hoà với tư thế đang có theo w (0..1).
// Ghi vào a.sh.quaternion (THREE.Quaternion: getter x/y/z/w + set() tự cập nhật Euler) và a.el.rotation.x.
const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export function arm(a, dir, bend, k, w = 1) {
  if (!(w > 0)) return;
  w = Math.min(1, w);
  const Y = nrm([-dir[0], -dir[1], -dir[2]]); // trục -y cục bộ = hướng cánh tay
  let d = bend[0] * Y[0] + bend[1] * Y[1] + bend[2] * Y[2];
  let Z = [bend[0] - d * Y[0], bend[1] - d * Y[1], bend[2] - d * Y[2]];
  if (Math.hypot(Z[0], Z[1], Z[2]) < 1e-6) Z = Math.abs(Y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  Z = nrm(Z); d = Z[0] * Y[0] + Z[1] * Y[1] + Z[2] * Y[2]; Z = nrm([Z[0] - d * Y[0], Z[1] - d * Y[1], Z[2] - d * Y[2]]);
  const X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]];
  // ma trận cột (X, Y, Z) → quaternion
  const m00 = X[0], m01 = Y[0], m02 = Z[0], m10 = X[1], m11 = Y[1], m12 = Z[1], m20 = X[2], m21 = Y[2], m22 = Z[2], tr = m00 + m11 + m22;
  let qx, qy, qz, qw;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); qw = 0.25 / s; qx = (m21 - m12) * s; qy = (m02 - m20) * s; qz = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); qw = (m21 - m12) / s; qx = 0.25 * s; qy = (m01 + m10) / s; qz = (m02 + m20) / s; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); qw = (m02 - m20) / s; qx = (m01 + m10) / s; qy = 0.25 * s; qz = (m12 + m21) / s; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); qw = (m10 - m01) / s; qx = (m02 + m20) / s; qy = (m12 + m21) / s; qz = 0.25 * s; }
  const q = a.sh.quaternion;
  if (q) {
    let ax = q.x, ay = q.y, az = q.z, aw = q.w, cos = ax * qx + ay * qy + az * qz + aw * qw;
    if (cos < 0) { qx = -qx; qy = -qy; qz = -qz; qw = -qw; cos = -cos; }
    let s0 = 1 - w, s1 = w;
    if (cos < 0.9995) { const th = Math.acos(Math.min(1, cos)), sn = Math.sin(th); s0 = Math.sin((1 - w) * th) / sn; s1 = Math.sin(w * th) / sn; }
    ax = ax * s0 + qx * s1; ay = ay * s0 + qy * s1; az = az * s0 + qz * s1; aw = aw * s0 + qw * s1;
    const l = Math.hypot(ax, ay, az, aw) || 1;
    q.set(ax / l, ay / l, az / l, aw / l);
  }
  a.el.rotation.x += (-k - a.el.rotation.x) * w;
}
