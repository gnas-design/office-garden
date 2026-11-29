// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đèn đường cố định khắp sân Vườn Pet: LUÔN có (không theo công tắc 🎃), 4 đèn cũ giữa dãy chuồng sau + 22 đèn mới.
// Gộp 4 draw call: cột + nắp (1 InstancedMesh), bầu (1), vòng sáng dưới chân (1), quầng billboard (1). Đứng yên; 1/6 số đèn nhấp 0,92↔1,0 chu kỳ 3 s (máy yếu đứng yên).
// Chỉ cảnh: tất định theo G, 0 Convex / relay. Chunk riêng nạp sau garden.js (giữ chunk vườn ≤ 90 KB).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const WARM = '#ffd27a', EMIT = '#ffb347', CAP = '#2b1d14', POLE = '#4a3322', POLE_H = 1.7, BULB_Y = 1.82;

/** opts: { G, root, nav, avoid(x, z, r) → true nếu đụng ô chuồng, old: [[x, z]…] đèn cũ, weak } → { update(t, camera), dispose() } */
export function createLamps({ G, root, nav, avoid, old = [], weak = false }) {
  const [BIG, BATH] = G.ponds;
  const segD = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * u, pz - az - dz * u); };
  const wet = (x, z) => G.ponds.some((p) => G.inPond(p, x, z, 0.45)) || Math.hypot(x - G.mud.x, z - G.mud.z) < G.mud.r + 0.4;
  const ok = (x, z) => x > G.x0 + 1.2 && x < G.x1 - 0.4 && z > G.z0 + 0.4 && z < G.z1 - 0.4 && !wet(x, z) && !avoid(x, z, 0.3) && !G.nearStream?.(x, z, 0.3); // 💧 né suối thác // avoid: tâm ô + 1,9 + r → mép ô ≥ ~0,8 m (không che nhãn ô)
  const pts = []; // [x, z]: chỉ nhận chỗ hợp lệ, không trùng đèn khác < 1,5 m
  const add = (x, z) => { if (ok(x, z) && !pts.some(([a, b]) => Math.hypot(a - x, b - z) < 1.5) && !old.some(([a, b]) => Math.hypot(a - x, b - z) < 1.5)) { pts.push([x, z]); return true; } return false; };
  const addNear = (x, z, dirx = 0, dirz = 0) => { for (const d of [0, 0.5, 1, 1.5]) if (add(x + dirx * d, z + dirz * d)) return true; return false; };

  // Lối chữ U từ cổng: cổng → đầu cầu bắc → suối → hồ tắm (8 đèn, mỗi ~4–6 m, xen kẽ hai bên lối, lệch 1,3 m).
  const gate = [G.x1 - 0.6, G.doorZ], B0 = [BIG.x, BIG.z - 2.55], S2 = [BIG.x - BIG.rx * 0.55, BIG.z - BIG.rz * 0.72], S0 = [BATH.x - BATH.rx * 0.45, BATH.z + BATH.rz * 0.85];
  const path = [gate, B0, S2, S0], seg = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])), total = seg.reduce((a, b) => a + b, 0);
  for (let k = 0, side = 1; k < 8; k++, side = -side) {
    let d = (total * (k + 0.5)) / 8, i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
    const [a, b] = [path[i], path[i + 1]], l = seg[i] || 1, u = d / l, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
    const x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u;
    if (!addNear(x + nx * 1.3 * side, z + nz * 1.3 * side, nx * side, nz * side)) addNear(x - nx * 1.3 * side, z - nz * 1.3 * side, -nx * side, -nz * side);
  }
  // Quanh một hồ: n đèn cách mép nước ~1 m (đi theo hướng tâm hồ, xa dần nếu đụng ô / nước).
  const ring = (p, n, a0) => { for (let k = 0; k < n; k++) { const a = a0 + (k / n) * Math.PI * 2; let done = false;
    for (const pad of [1.1, 1.6, 2.2]) { const R = G.pondR(p, a); if (add(p.x + Math.cos(a) * (p.rx + pad) * R, p.z + Math.sin(a) * (p.rz + pad) * R)) { done = true; break; } } if (!done) addNear(p.x + Math.cos(a) * (p.rx + 1.1), p.z + Math.sin(a) * (p.rz + 1.1)); } };
  ring(BIG, 5, 0.7); // hồ lớn 5
  addNear(BIG.x + 1.3, BIG.z - 2.9, 0, -1); addNear(BIG.x - 1.3, BIG.z + 2.9, 0, 1); // 2 đầu cầu (bắc / nam)
  ring(BATH, 2, 0.4); // hồ nhỏ 2
  addNear(G.x1 - 0.8, G.doorZ - 2.5, 0, -1); addNear(G.x1 - 0.8, G.doorZ + 2.5, 0, 1); // cổng hông 2
  addNear(BIG.x - 8.2 + 2.0, BIG.z - 5.5 + 0.6, 1, 0); // cây lớn
  addNear(G.x0 + 5.5 + 5 * 4.4 + 2.6, G.z0 + 2.2, 0, 1); addNear(G.x0 + 5.5 + 5 * 4.4 + 2.6, G.z1 - 2.2, 0, -1); // hai đầu dãy chuồng trước (cánh bắc / nam, phía cổng)
  for (const [x, z] of pts) nav.block(x - 0.15, x + 0.15, z - 0.15, z + 0.15); // mỗi cột chặn 0,3 × 0,3

  // ---------- Hình: tất cả đèn (cũ + mới) trong 4 InstancedMesh ----------
  const all = [...old, ...pts], N = all.length;
  const tint = (geo, hex) => { const c = new THREE.Color(hex), n = geo.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(col, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.deleteAttribute('uv'); return geo.index ? geo.toNonIndexed() : geo; };
  const poleG = mergeGeometries([tint(new THREE.CylinderGeometry(0.03, 0.04, POLE_H, 6).translate(0, POLE_H / 2, 0), POLE), tint(new THREE.ConeGeometry(0.2, 0.1, 6).translate(0, BULB_Y + 0.2 + 0.05, 0), CAP)]);
  const bulbG = new THREE.SphereGeometry(0.16, 10, 8); bulbG.scale(1, 1.2, 1); bulbG.translate(0, BULB_Y, 0);
  const mk = (geo, mat, order) => { const m = new THREE.InstancedMesh(geo, mat, N); m.frustumCulled = false; if (order) m.renderOrder = order; m.castShadow = m.receiveShadow = false; root.add(m); return m; };
  const poles = mk(poleG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  const bulbs = mk(bulbG, new THREE.MeshStandardMaterial({ color: WARM, emissive: EMIT, emissiveIntensity: 1.0, roughness: 0.6 }));
  const glowTex = (rgba, stops) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, rgba); for (const [o, a] of stops) gr.addColorStop(o, a); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const addM = (tex, o = 1) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const floorTex = glowTex('rgba(255,210,122,.45)', [[1, 'rgba(255,210,122,0)']]), haloTex = glowTex('rgba(255,210,122,1)', [[0.35, 'rgba(255,210,122,.45)'], [1, 'rgba(255,210,122,0)']]);
  const decals = mk(new THREE.PlaneGeometry(2.8, 2.8).rotateX(-Math.PI / 2).translate(0, 0.02, 0), addM(floorTex), 1); // vòng sáng dưới chân r 1,4
  const halos = mk(new THREE.PlaneGeometry(0.6, 0.6), addM(haloTex, 0.35), 2); // quầng billboard 0,6 m
  const m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), q0 = new THREE.Quaternion(), pos = new THREE.Vector3();
  all.forEach(([x, z], i) => { m4.compose(pos.set(x, 0, z), q0, one); poles.setMatrixAt(i, m4); bulbs.setMatrixAt(i, m4); decals.setMatrixAt(i, m4); });
  const lastQ = new THREE.Quaternion(NaN, 0, 0, 1);
  const face = (camera) => { if (lastQ.angleTo(camera.quaternion) < 0.002) return; lastQ.copy(camera.quaternion); all.forEach(([x, z], i) => { m4.compose(pos.set(x, BULB_Y, z), camera.quaternion, one); halos.setMatrixAt(i, m4); }); halos.instanceMatrix.needsUpdate = true; };
  const flick = weak ? [] : all.map((_, i) => i).filter((i) => i % 6 === 2); // 1/6 số đèn nhấp
  const col = new THREE.Color(), hcol = new THREE.Color(), base = new THREE.Color(WARM);
  for (let i = 0; i < N; i++) { bulbs.setColorAt(i, base); halos.setColorAt(i, col.set('#ffffff')); }
  let lastK = -1;
  const api = {
    count: N, added: pts, spots: all,
    show(v) { for (const m of [poles, bulbs, decals, halos]) m.visible = v; }, // ẩn / hiện cả bộ (móc cho lớp trang trí theo mùa; chunk Halloween dùng, đã gỡ 02/11/2026)
    update(t, camera) {
      face(camera);
      if (!flick.length) return;
      const k = Math.round((0.96 + 0.04 * Math.sin((t * Math.PI * 2) / 3)) * 100) / 100; // 0,92 ↔ 1,0
      if (k === lastK) return; lastK = k;
      for (const i of flick) { bulbs.setColorAt(i, col.copy(base).multiplyScalar(k)); halos.setColorAt(i, hcol.setScalar(k)); }
      bulbs.instanceColor.needsUpdate = halos.instanceColor.needsUpdate = true;
    },
    dispose() { for (const m of [poles, bulbs, decals, halos]) { m.removeFromParent(); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); m.dispose?.(); } },
  };
  window.gardenLamps = api; dispatchEvent(new CustomEvent('garden-lamps', { detail: api })); // cho chunk mùa móc vào (nạp trước hoặc sau)
  return api;
}
