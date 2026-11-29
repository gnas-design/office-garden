// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 💧 Hồ bậc thang đá trắng, phần GÓI CHÍNH "Không còn vết cắt", 3: hiện ngay lúc mở app, kể cả khi vườn / đài chưa nạp.
// - Vách đất đá lởm chởm dưới mép nam vườn + vòng quanh bãi đá chân thang, dải cỏ khe vườn–gym: mỗi màu một mesh MeshStandardMaterial màu đặc
//   → batchStatic (main.js) tô xuống đỉnh, gộp vào mesh cỏ sẵn có: +0 lệnh vẽ.
// - Biển mây phủ kín dải giữa vườn–đài, phía tây vườn và hai bên sườn đá: 1 InstancedMesh cầu 6 × 4 (+1 lệnh vẽ); máy yếu bớt mây.
// Bậc thang, nước, ao to, cây hoa ở chunk lười src/pet/thac.js. Tất định, 0 Convex / relay / D1.
import * as THREE from 'three';

const hn = (i, k = 0) => (Math.imul((i * 374761393 + k * 668265263) | 0, 1274126177) >>> 0) / 4294967296; // 0…1

/** T = thacGeo(G). Thêm vào scene (trước batchStatic). Trả { tris } để đo. */
export function buildThacBase(scene, G, T, { weak = false } = {}) {
  let tris = 0;
  const groups = new Map(); // màu → [toạ độ tam giác]
  const tri = (hex, a, b, c) => { let l = groups.get(hex); if (!l) groups.set(hex, (l = [])); l.push(...a, ...b, ...c); };
  const quad = (hex, a, b, c, d) => { tri(hex, a, c, b); tri(hex, c, d, b); }; // a b trên (theo chiều polyline), c d dưới: mặt quay ra ngoài vách
  const C = { GR: '#4a7a3c', SOIL: '#5d4430', R1: '#7d7266', R2: '#968a78', DK: '#3b2f26' };
  const mix = (h1, h2, k, s = 1) => '#' + new THREE.Color(h1).lerp(new THREE.Color(h2), k).multiplyScalar(s).getHexString();
  // màu đá theo hàng (tối dần) × 2 sắc × 2 độ sáng: 12 màu + cỏ + đất (mỗi màu một mesh, batchStatic gộp hết)
  const ROCK = [2, 3, 4].map((r) => [C.R1, C.R2].map((h) => [0.92, 1.06].map((s) => mix(h, C.DK, ((r - 1.5) / 5) * 0.75, s))));

  // ---------- 1. Vách đất đá: lưới 5 hàng dọc polyline mép (mỗi đoạn ≈ 0,8 m), đáy sâu 3–6,5 m, thót vào trong ----------
  const ROWS = 5; let seg = 0;
  for (let k = 0; k < T.cliff.length - 1; k++) {
    const [ax, az] = T.cliff[k], [bx, bz] = T.cliff[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / 0.8));
    const nx = (bz - az) / L, nz = -(bx - ax) / L; // pháp tuyến hướng VÀO trong (dưới vườn / bãi đá)
    const col = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = ax + (bx - ax) * u, z = az + (bz - az) * u, g = seg + i, end = (k === 0 && i === 0) || (k === T.cliff.length - 2 && i === n);
      const depth = 3.0 + 2.4 * hn(g, 3) + 1.0 * Math.sin(g * 0.37) + (k === 0 && Math.abs(x - T.pond.x) < 3 ? 1.2 : 0); // dưới hồ đón sâu hơn chút (thác đổ qua)
      const c = [];
      for (let r = 0; r <= ROWS; r++) {
        const v = r / ROWS, y = r === 0 ? 0.0 : -0.3 - (depth - 0.3) * v ** 1.15;
        const inn = r === 0 ? 0.03 : end ? 0.05 + v * v * 1.6 : (0.05 + 0.32 * hn(g * 9 + r, 5)) * (1 - v * 0.5) + v * v * 1.6; // lởm chởm, đáy thót vào trong
        c.push([x + nx * inn, y, z + nz * inn]);
      }
      col.push(c);
    }
    for (let i = 0; i < n; i++) for (let r = 0; r < ROWS; r++) {
      const g = seg + i, hex = r === 0 ? C.GR : r === 1 ? C.SOIL : ROCK[r - 2][hn(Math.floor(r * 1.7) * 31 + (g >> 2), 7) > 0.5 ? 1 : 0][hn(g * 13 + r, 9) > 0.5 ? 1 : 0];
      quad(hex, col[i][r], col[i + 1][r], col[i][r + 1], col[i + 1][r + 1]);
    }
    seg += n;
  }
  const meshOf = (pos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
  const add = (geo, hex) => { tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3; const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: hex, roughness: 1, metalness: 0.05 })); m.castShadow = false; m.receiveShadow = true; scene.add(m); return m; };
  for (const [hex, pos] of groups) add(meshOf(pos), hex);

  // ---------- 2. Khe 0,25 m giữa vườn và gym (đoạn sân nhô quá mép trước văn phòng): dải cỏ phủ ----------
  { const g = new THREE.BoxGeometry(0.32, 0.3, 2.3); g.translate(G.x1 + 0.12, -0.15, G.z1 - 1.0); add(g, C.GR); }

  // ---------- 3. Biển mây (cầu 6 × 4, 1 InstancedMesh): đỉnh mây dưới mặt cỏ 0,25 m nên vườn và đài như cùng nằm trên một biển mây ----------
  const blobs = [], pad = T.pad;
  for (let i = 0; i < 20; i++) { const u = i / 19, x = G.x0 + 1 + u * (pad.x1 - G.x0 - 1), z = G.z1 + 2.2 + hn(i, 31) * 2.5 + (x > pad.x0 ? 3 : 0); blobs.push([x, -5.6 - hn(i, 32) * 1.2, z, 2.2 + hn(i, 33) * 1.8]); } // lớp sâu dưới vách
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) { const q = i * 5 + j; if (weak && j % 2) continue; blobs.push([G.x1 - 54 + i * 5.6 + (hn(q, 81) - 0.5) * 2.5, -1.7 - 0.48 * j - 0.6 * hn(q, 84), G.z1 + 1.6 + j * 3.4 + (hn(q, 82) - 0.5) * 1.5, 2.6 + 1.4 * hn(q, 83)]); } // phủ kín dải giữa vườn và đài (x −76 … −22)
  for (let k = 0; k < 6; k++) for (let j = 0; j < 3; j++) { if (weak && j === 2) continue; const q = k * 3 + j; blobs.push([G.x0 - 4 - j * 5 - 2 * hn(q, 88), -1.6 - 0.6 * hn(q, 89), G.z1 + 4 - k * 5, 2.6 + 1.2 * hn(q, 90)]); } // phía tây nam vườn (chỗ chủ sản phẩm khoanh)
  for (let k = 0; k < 8; k++) blobs.push([G.x0 - 2.2 - 1.5 * hn(k, 86), -1.8 - 0.5 * hn(k, 87), G.z1 - 3 - k * 5, 2.4 + 1.2 * hn(k, 85)]); // sát mép tây vườn
  if (!weak) for (let k = 0; k <= 8; k++) for (const sd of [-1, 1]) { const u = k / 8, a = sd * (T.HW + 0.8 + 1.2 * hn(k, 91 + sd)), [x, z] = T.at(u, a); blobs.push([x, T.ycT(u) - 3.4 - 0.8 * hn(k, 93), z, 2.2 + 0.9 * hn(k, 94)]); } // ôm hai bên sườn đá bậc thang
  const ci = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshStandardMaterial({ color: '#f4f7fb', roughness: 1 }), blobs.length);
  const M = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  blobs.forEach(([x, y, z, r], i) => { M.compose(v.set(x, y, z), q0, s.set(r * 1.3, y < 0 ? Math.max(0.3, Math.min(r * 0.55, -0.25 - y)) : r * 0.5, r)); ci.setMatrixAt(i, M); });
  ci.userData.dynamic = true; ci.castShadow = ci.receiveShadow = false; ci.computeBoundingSphere(); scene.add(ci);
  tris += 36 * blobs.length; // cầu 6 × 4 (36 tam giác): tròn hơn khối 20 mặt, rẻ hơn khối 80 mặt
  return { tris: Math.round(tris), clouds: blobs.length };
}
