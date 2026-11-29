// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🥣 Bát v2 chi tiết (thiết kế sound-bath): chỉ dựng khi VÀO buổi, chỉ máy mình; ra buổi dispose.
// Thân lathe 24 đoạn có độ dày (thành ngoài → vành → thành trong → lòng); bát đồng ánh kim + đai khắc tối + 2 chỉ vàng + vành dày;
// bát pha lê trắng mờ thành đứng + vành bóng; đệm gấm tròn phồng màu luân xa + chỉ vàng + 4 tua; dùi gỗ đầu bọc nỉ đỏ.
// Gộp theo 3 vật liệu (vải / đồng / pha lê, màu theo đỉnh) = 3 lệnh vẽ. Mockup dựng mỗi chi tiết một mesh: KHÔNG chép cách đó.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BAT } from './bat.js';

export const SEG = 24;
const KIM = [[0, 0], [0.5, 0], [0.85, 0.18], [0.99, 0.6], [0.985, 1], [0.93, 1], [0.91, 0.62], [0.74, 0.24], [0.4, 0.11], [0, 0.1]];
const PHA = [[0, 0], [0.64, 0], [0.86, 0.08], [0.96, 0.35], [1, 1], [0.97, 1], [0.93, 0.36], [0.82, 0.12], [0, 0.07]];
// L: layout(...) của bat.js (bowls có x, z, t, r); Y: mặt sàn gỗ. Trả { group, bowls: [{ x, z, y (miệng bát), r }], tris, dispose() }
export function buildV2(THREE, L, Y) {
  const vai = [], dong = [], pha = [];
  const tint = (g, hex) => { g.deleteAttribute('uv'); if (g.index) g = g.toNonIndexed(); const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };
  const add = (list, g, hex, x, y, z) => { g.translate(x, y, z); list.push(tint(g, hex)); };
  const torus = (R, r, rs, ts) => new THREE.TorusGeometry(R, r, rs, ts).rotateX(Math.PI / 2);
  const out = [];
  for (const b of L.bowls) {
    const d = BAT[b.k], kim = d.loai === 'kim', R = d.r, bh = R * (kim ? 0.52 : 0.82), CU = 0.16, base = Y + 0.01;
    // đệm gấm phồng + chỉ vàng viền + 4 tua
    add(vai, new THREE.SphereGeometry(R * 0.8, 14, 5).scale(1, CU / (R * 0.8) * 0.5, 1), d.mau, b.x, base + CU * 0.5, b.z);
    add(vai, torus(R * 0.78, 0.011, 3, 16), '#d4a017', b.x, base + CU * 0.55, b.z);
    for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + 0.4; add(vai, new THREE.ConeGeometry(0.024, 0.08, 4), '#d4a017', b.x + Math.cos(a) * R * 0.82, base + CU * 0.32, b.z + Math.sin(a) * R * 0.82); }
    const by = base + CU * 0.82; // bát ngồi lún vào đệm
    const lathe = (P) => { const g = new THREE.LatheGeometry(P.map(([u, v]) => new THREE.Vector2(u * R, v * bh)), SEG); g.computeVertexNormals(); return g; };
    if (kim) {
      add(dong, lathe(KIM), '#b07a2a', b.x, by, b.z);
      add(dong, new THREE.CylinderGeometry(R * 1.004, R * 0.996, bh * 0.1, SEG, 1, true), '#4a2f0e', b.x, by + bh * 0.72, b.z); // đai khắc tối
      for (const dy of [0.66, 0.79]) add(dong, torus(R * 1.0, 0.006, 2, SEG), '#f2c45a', b.x, by + bh * dy, b.z); // 2 chỉ vàng
      add(dong, torus(R * 0.958, R * 0.035, 4, SEG), '#e9b949', b.x, by + bh, b.z); // vành dày vàng sáng
    } else {
      add(pha, lathe(PHA), '#f4f6fb', b.x, by, b.z);
      add(pha, torus(R * 0.985, R * 0.022, 3, SEG), '#ffffff', b.x, by + bh, b.z); // vành bóng
    }
    out.push({ k: b.k, x: b.x, z: b.z, y: by + bh, r: R, h: bh });
  }
  // dùi gỗ đầu bọc nỉ đỏ nằm trước 2 bát đồng
  for (const k of [0, 3]) { const b = L.bowls[k], mx = b.x + Math.cos(b.t) * (b.r + 0.18), mz = b.z + Math.sin(b.t) * (b.r + 0.18), a = -b.t + Math.PI / 2;
    add(vai, new THREE.CylinderGeometry(0.013, 0.017, 0.3, 6).rotateZ(Math.PI / 2).rotateY(a), '#7c4a21', mx, Y + 0.025, mz);
    add(vai, new THREE.SphereGeometry(0.034, 8, 5).scale(1.5, 1, 1).rotateY(a), '#7f1d1d', mx + Math.cos(a) * 0.16, Y + 0.035, mz - Math.sin(a) * 0.16); }
  const group = new THREE.Group(); group.name = 'bat-v2';
  const mats = [
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), // vải (đệm, chỉ, tua, dùi)
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.85, emissive: '#3a2408', emissiveIntensity: 0.4 }), // đồng ánh kim (ánh tự phát nâu nhẹ: không tối khi không có envMap)
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0, emissive: '#e6ecff', emissiveIntensity: 0.32, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false }), // pha lê trắng mờ
  ];
  let tris = 0;
  [vai, dong, pha].forEach((list, i) => { const g = mergeGeometries(list); list.forEach((x) => x.dispose()); tris += g.attributes.position.count / 3; const m = new THREE.Mesh(g, mats[i]); if (i === 2) m.renderOrder = 1; group.add(m); });
  return { group, bowls: out, tris: Math.round(tris), draws: 3,
    dispose() { group.removeFromParent(); group.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); mats.forEach((m) => m.dispose()); } };
}
