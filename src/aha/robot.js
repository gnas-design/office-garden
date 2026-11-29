// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ dựng robot "họ Aha" dùng chung (robot HLV ở gym, Aha trợ lý src/aha/index.js): thân cầu Ø 0,4 m bay lơ lửng, màn hình mắt, hai tay ngắn, ăng-ten.
// Gộp mọi khối màu đặc thành 1 mesh tô màu đỉnh + 1 mesh phát sáng (mắt + bóng đèn ăng-ten) => 2 lệnh vẽ; đổi màu `glow` để nháy đèn / đổi nét mặt.
// extra = khối thêm [geo, màu, x, y, z, rx, ry, rz] (vd. băng đô, còi). Gốc nhóm ở tâm thân (y 0), nơi gọi tự đặt độ cao bay.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const place = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); g.deleteAttribute('uv'); return g; };
export function paintMerge(parts, mat) {
  const geos = parts.map(([geo, color, ...t]) => {
    const g = place(geo, ...t), c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  });
  return new THREE.Mesh(mergeGeometries(geos, false), mat || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 }));
}
let sharedMat = null;
// Tuỳ chọn thêm cho Aha trợ lý (mặc định giữ nguyên dáng robot HLV): eyes:false bỏ mắt vạch (Aha tự vẽ mắt bằng texture), splitArms:true dựng
// hai tay thành 2 mesh riêng gốc ở vai (armL / armR) để vẫy, thay vì gộp vào thân.
export function createRobot({ body = '#38bdf8', dark = '#0f172a', limb = '#e2e8f0', eye = '#67e8f9', extra = [], eyes = true, splitArms = false } = {}) {
  const g = new THREE.Group(), R = 0.2;
  const S = (r, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h), C = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 10);
  const mesh = paintMerge([
    [S(R), body], [new THREE.CircleGeometry(0.13, 22), dark, 0, 0.02, R - 0.008],
    ...(splitArms ? [] : [[new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), body, -R - 0.03, -0.05, 0, 0, 0, 0.5], [new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), body, R + 0.03, -0.05, 0, 0, 0, -0.5]]),
    [C(0.01, 0.01, 0.1), limb, 0, R + 0.05, 0],
    ...extra,
  ], sharedMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 }));
  mesh.castShadow = false; g.add(mesh);
  // Mắt (2 vạch cong) + bóng đèn ăng-ten: 1 mesh, material riêng mỗi robot để nháy / đổi màu.
  const glow = new THREE.Mesh(mergeGeometries([
    ...(eyes ? [place(new THREE.TorusGeometry(0.028, 0.009, 4, 10, Math.PI), -0.045, 0.02, R + 0.002), place(new THREE.TorusGeometry(0.028, 0.009, 4, 10, Math.PI), 0.045, 0.02, R + 0.002)] : []),
    place(S(0.028, 10, 8), 0, R + 0.11, 0),
  ]), new THREE.MeshBasicMaterial({ color: eye }));
  g.add(glow);
  const out = { group: g, mesh, glow, R };
  if (splitArms) for (const sd of [-1, 1]) { // gốc nhóm ở vai, tay thõng chéo xuống như bản gộp; xoay .rotation.z để vẫy
    const pivot = new THREE.Group(); pivot.position.set(sd * (R - 0.01), 0.0, 0);
    const arm = paintMerge([[new THREE.CapsuleGeometry(0.035, 0.1, 4, 8), body, sd * 0.04, -0.05, 0, 0, 0, -sd * 0.5]], sharedMat); arm.castShadow = false;
    pivot.add(arm); g.add(pivot); out[sd < 0 ? 'armL' : 'armR'] = pivot;
  }
  return out;
}
