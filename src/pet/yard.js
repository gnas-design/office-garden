// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Cảnh sân v2 Vườn Pet (thiết kế pet-chuong-va-don-phan 5.3, 5.7, 5.11): hai hồ + suối + cầu gỗ, bãi bùn, cây xanh instancing
// cây to giữa sân, 2 góc nghỉ, lối cát từ cổng tới cầu, rào phía đông đoạn sân nhô quá văn phòng. Chỉ cảnh: tất định theo seed, 0 relay, 0 D1.
// Chunk riêng (garden.js nạp sau khi dựng ô) để chunk vườn nhẹ. Hình hồ (G.ponds, G.inPond, G.bridgeY) khai ở main.js vì người bơi cần biết ngay.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** opts: { G, root, nav, avoid(x, z, r) → true nếu đụng ô chuồng, weak } → { update(t) } */
export function createYard({ G, root, nav, avoid, weak }) {
  const [BIG, BATH] = G.ponds;
  let seed = 1234; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), rr = (a, b) => a + (b - a) * rnd();
  const parts = [], glow = [];
  const tint = (geo, hex) => {
    const c = new THREE.Color(hex), n = geo.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.deleteAttribute('uv');
    return geo.index ? geo.toNonIndexed() : geo;
  };
  // Vật cao (lau, đèn, ghế, cây to, đồ chơi) gom thành khối riêng theo nhóm (group) để màn Đồng hành ẩn được khi nằm gần pet (clearAround).
  let bucket = null; const decor = [];
  const group = (x, z, fn) => { bucket = { x, z, geos: [], glow: [], meshes: [] }; fn(); decor.push(bucket); bucket = null; };
  const put = (geo, hex, x, y, z, ry = 0, list = parts) => { geo.rotateY(ry); geo.translate(x, y, z); (list === parts ? bucket?.geos ?? parts : list === glow ? bucket?.glow ?? glow : list).push(tint(geo, hex)); };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const vcol = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o });

  // ---------- Hồ: lưới vòng (tâm + 5 vòng) theo đường viền hạt đậu, màu theo vòng (giữa sâu, mép nông) ----------
  const SEG = 64, RINGS = [0, 0.35, 0.65, 0.85, 1];
  function pondGeo(p, pad, y, cols) {
    const pos = [], col = [], c = new THREE.Color(), at = (k, s) => { const a = (s / SEG) * Math.PI * 2, R = G.pondR(p, a) * RINGS[k]; return [p.x + Math.cos(a) * (p.rx + pad) * R, p.z + Math.sin(a) * (p.rz + pad) * R]; };
    const push = (k, s) => { const [x, z] = at(k, s); pos.push(x, y, z); c.set(cols ? cols[k] : '#ffffff').toArray(col, col.length); };
    for (let k = 0; k < RINGS.length - 1; k++) for (let s = 0; s < SEG; s++) { push(k, s); push(k + 1, s + 1); push(k + 1, s); if (k) { push(k, s); push(k, s + 1); push(k + 1, s + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / 3, pos[i + 2] / 3); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals(); return g;
  }
  // Nước 2 tông (thiết kế vòng 2): giữa #3fb0c4, mép #7fd3e0; hồ tắm trong hơn, thấy đáy cát.
  const bottoms = [pondGeo(BIG, 0, 0.006, ['#3fb0c4', '#45b5c8', '#57bfd0', '#6cc9d8', '#7fd3e0']), pondGeo(BATH, 0, 0.006, ['#86d2d2', '#98d8d2', '#b5dcc8', '#d3dab4', '#e2d5a6'])];
  const sand = pondGeo(BATH, 1.0, 0.004, ['#e8d6a6', '#e8d6a6', '#e8d6a6', '#e2cd98', '#d9c48c']); // bờ cát hồ tắm
  const mudG = pondGeo({ x: G.mud.x, z: G.mud.z, rx: G.mud.r, rz: G.mud.r * 0.75, pinch: 0 }, 0, 0.012, ['#5a3b22', '#5f3f25', '#6b4a2f', '#755234', '#7d5a3a']);
  root.add(new THREE.Mesh(mergeGeometries([...bottoms, sand, mudG].map((g) => { g.deleteAttribute('uv'); return g; })), vcol({ roughness: 0.9 })));
  const waterMat = new THREE.MeshStandardMaterial({ color: '#bfeaf2', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false });
  const water = new THREE.Mesh(mergeGeometries([pondGeo(BIG, 0, 0.02), pondGeo(BATH, 0, 0.02)]), waterMat); water.renderOrder = 1; root.add(water);
  // Caustics giả: texture 64² vệt sáng trôi chậm, cộng sáng (máy yếu bỏ).
  const cTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 0.7;
    for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(rr(0, 64), rr(0, 64)); x.bezierCurveTo(rr(0, 64), rr(0, 64), rr(0, 64), rr(0, 64), rr(0, 64), rr(0, 64)); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const caus = weak ? null : new THREE.Mesh(mergeGeometries([pondGeo(BIG, -0.1, 0.022), pondGeo(BATH, -0.1, 0.022)]), new THREE.MeshBasicMaterial({ map: cTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.15 })); // thiết kế vòng 2: nhạt thêm một nấc
  if (caus) { caus.renderOrder = 2; root.add(caus); }

  // Bờ đá to nhỏ xen kẽ quanh hai hồ (1 InstancedMesh), đá bước qua suối dùng chung.
  const stones = [];
  for (const p of [BIG, BATH]) {
    const per = Math.round(((p.rx + p.rz) * Math.PI) / 0.45);
    for (let s = 0; s < per; s++) { const a = (s / per) * Math.PI * 2 + rr(-0.03, 0.03), R = G.pondR(p, a), sc = rr(0.12, 0.3); stones.push([p.x + Math.cos(a) * (p.rx * R + 0.12), p.z + Math.sin(a) * (p.rz * R + 0.12), sc, rr(0, 6.28)]); }
  }
  // Suối nối hồ tắm → hồ lớn: Bezier bậc 2, dải nước 0,6 m, nước chảy = dịch UV; 4 bậc đá bước ngang.
  const S0 = [BATH.x - BATH.rx * 0.45, BATH.z + BATH.rz * 0.85], S2 = [BIG.x - BIG.rx * 0.55, BIG.z - BIG.rz * 0.72], S1 = [(S0[0] + S2[0]) / 2 - 2.2, (S0[1] + S2[1]) / 2];
  const bez = (u) => [(1 - u) ** 2 * S0[0] + 2 * (1 - u) * u * S1[0] + u * u * S2[0], (1 - u) ** 2 * S0[1] + 2 * (1 - u) * u * S1[1] + u * u * S2[1]];
  const streamTex = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#3fa7c8'; x.fillRect(0, 0, 32, 64);
    x.strokeStyle = 'rgba(255,255,255,0.45)'; for (let i = 0; i < 7; i++) { const y = rr(0, 64); x.beginPath(); x.moveTo(rr(2, 10), y); x.lineTo(rr(20, 30), y + rr(-3, 3)); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const stream = (() => {
    const N = 40, pos = [], uv = [], idx = []; let len = 0, prev = bez(0);
    for (let i = 0; i <= N; i++) {
      const u = i / N, [x, z] = bez(u), [x2, z2] = bez(Math.min(1, u + 0.01)), [x1, z1] = bez(Math.max(0, u - 0.01)), dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz) || 1, w = 0.3 + 0.05 * Math.sin(u * 9);
      len += Math.hypot(x - prev[0], z - prev[1]); prev = [x, z];
      pos.push(x - (dz / l) * w, 0.018, z + (dx / l) * w, x + (dz / l) * w, 0.018, z - (dx / l) * w); uv.push(0, len / 1.5, 1, len / 1.5);
      if (i) { const b = (i - 1) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      if (i % 3 === 0 && i > 1 && i < N - 1) for (const sd of [-1, 1]) stones.push([x + (dz / l) * (w + 0.12) * sd, z - (dx / l) * (w + 0.12) * sd, rr(0.08, 0.17), rr(0, 6.28)]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: streamTex, roughness: 0.15, transparent: true, opacity: 0.9 })); m.renderOrder = 1; root.add(m); return m;
  })();
  for (const u of [0.22, 0.42, 0.62, 0.8]) { const [x, z] = bez(u); put(new THREE.CylinderGeometry(0.22, 0.25, 0.08, 9), '#a3a39a', x, 0.04, z); } // đá bước qua suối
  { const st = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), stones.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    stones.forEach(([x, z, s, a], i) => { m4.compose(new THREE.Vector3(x, s * 0.25, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(s, s * 0.6, s * 0.85)); st.setMatrixAt(i, m4); st.setColorAt(i, c.set(['#8b9097', '#9aa0a6', '#7c838b', '#a8a294'][i % 4])); });
    root.add(st); }

  // Cầu gỗ cong ngang eo hồ lớn (dải |dx| < bridge, chiều cao = G.bridgeY để người / pet đi trên mặt cầu).
  { const HZ = 2.4, N = 12;
    for (let i = 0; i < N; i++) { const z0 = BIG.z - HZ + (i * 2 * HZ) / N, z1 = z0 + (2 * HZ) / N, y = (G.bridgeY(BIG.x, z0) + G.bridgeY(BIG.x, z1)) / 2, g = box(1.5, 0.06, z1 - z0 + 0.02); g.rotateX(-Math.atan2(G.bridgeY(BIG.x, z1) - G.bridgeY(BIG.x, z0), z1 - z0)); put(g, i % 2 ? '#a0703f' : '#946538', BIG.x, y - 0.03, (z0 + z1) / 2); }
    for (const sx of [-0.72, 0.72]) for (let i = 0; i <= 6; i++) { const z = BIG.z - HZ + (i * 2 * HZ) / 6; put(box(0.06, 0.5, 0.06), '#7a5230', BIG.x + sx, G.bridgeY(BIG.x, z) + 0.25, z); }
    for (const sx of [-0.72, 0.72]) for (let i = 0; i < 6; i++) { const za = BIG.z - HZ + (i * 2 * HZ) / 6, zb = za + (2 * HZ) / 6, ya = G.bridgeY(BIG.x, za) + 0.48, yb = G.bridgeY(BIG.x, zb) + 0.48, g = box(0.05, 0.05, Math.hypot(zb - za, yb - ya)); g.rotateX(-Math.atan2(yb - ya, zb - za)); put(g, '#b88452', BIG.x + sx, (ya + yb) / 2, (za + zb) / 2); }
  }
  // Lau sậy 3 cụm quanh hồ lớn, sen + lá súng, đèn lồng đá hồ tắm.
  for (const a of [2.4, 3.6, 5.6]) { const R = G.pondR(BIG, a), cx = BIG.x + Math.cos(a) * BIG.rx * R * 0.98, cz = BIG.z + Math.sin(a) * BIG.rz * R * 0.98;
    group(cx, cz, () => { for (let k = 0; k < 9; k++) { const h = rr(0.7, 1.2), g = new THREE.CylinderGeometry(0.012, 0.018, h, 4); g.rotateZ(rr(-0.15, 0.15)); put(g, '#6f8f3a', cx + rr(-0.35, 0.35), h / 2, cz + rr(-0.35, 0.35)); if (k % 3 === 0) put(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6), '#6b4423', cx + rr(-0.3, 0.3), h, cz + rr(-0.3, 0.3)); } }); }
  const pads = new THREE.InstancedMesh(new THREE.CircleGeometry(0.32, 10, 0.4, Math.PI * 2 - 0.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4f9a3c', roughness: 0.7 }), 10);
  { const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    [[BIG, 0.55, 0.3], [BIG, 0.6, 1.1], [BIG, 0.45, 2.3], [BIG, 0.62, 3.4], [BIG, 0.5, 4.2], [BIG, 0.58, 5.4], [BATH, 0.5, 0.6], [BATH, 0.55, 2.2], [BATH, 0.45, 3.9], [BATH, 0.6, 5.1]].forEach(([p, f, a], i) => {
      const R = G.pondR(p, a) * f, x = p.x + Math.cos(a) * p.rx * R, z = p.z + Math.sin(a) * p.rz * R, s = rr(0.8, 1.3);
      m4.compose(new THREE.Vector3(x, 0.026, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr(0, 6.28)), new THREE.Vector3(s, 1, s)); pads.setMatrixAt(i, m4);
      if (i < 3 || i === 7) put(new THREE.ConeGeometry(0.09, 0.14, 6), i === 1 ? '#fdf2f8' : '#f472b6', x + 0.12, 0.09, z); });
    root.add(pads); }
  for (const a of [-0.8, 0.4]) { const x = BATH.x + Math.cos(a) * (BATH.rx + 1.1), z = BATH.z + Math.sin(a) * (BATH.rz + 1.1); group(x, z, () => {
    put(box(0.34, 0.1, 0.34), '#9ca3af', x, 0.05, z); put(box(0.14, 0.5, 0.14), '#a8adb5', x, 0.35, z); put(box(0.3, 0.2, 0.3), '#d6d3c4', x, 0.7, z, 0, glow); put(box(0.42, 0.08, 0.42), '#8b9097', x, 0.84, z); nav.blockCircle(x, z, 0.3); }); }

  // Cá koi 8 con dưới mặt nước hồ lớn (máy yếu 4), bơi theo vòng elip lệch pha.
  const KOI = weak ? 4 : 8, koi = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6).scale(1, 0.45, 2.4), new THREE.MeshStandardMaterial({ roughness: 0.5 }), KOI);
  { const c = new THREE.Color(); for (let i = 0; i < KOI; i++) koi.setColorAt(i, c.set(['#ef4444', '#fafafa', '#f97316', '#fb923c'][i % 4])); root.add(koi); }
  const koiPath = Array.from({ length: KOI }, (_, i) => ({ f: rr(0.35, 0.7), w: rr(0.08, 0.16) * (i % 2 ? 1 : -1), a0: rr(0, 6.28), lobe: i % 2 ? 1 : -1 }));

  // Lối cát: cổng → đầu bắc cầu (2 m), hai lối phụ 1,2 m tới hai góc nghỉ.
  // Lối cát #e9d8ad, mép cỏ đậm hơn 1 tông (dải rộng hơn 0,35 m nằm dưới), đầu nối bo tròn (thiết kế vòng 2: lối phải thấy rõ).
  const path = (ax, az, bx, bz, w) => { for (const [ww, y, hex] of [[w + 0.35, 0.004, '#3a6a30'], [w, 0.007, '#e9d8ad']]) { const g = new THREE.PlaneGeometry(ww, Math.hypot(bx - ax, bz - az)).rotateX(-Math.PI / 2); g.rotateY(Math.atan2(bx - ax, bz - az)); g.translate((ax + bx) / 2, y, (az + bz) / 2); parts.push(tint(g, hex));
    for (const [cx, cz] of [[ax, az], [bx, bz]]) { const c = new THREE.CircleGeometry(ww / 2, 14).rotateX(-Math.PI / 2); c.translate(cx, y, cz); parts.push(tint(c, hex)); } } };
  const gate = [G.x1 - 0.6, G.doorZ], B0 = [BIG.x, BIG.z - 2.55], REST = [[G.x0 + 24, G.z0 + 7, 0], [G.x0 + 24, G.z1 - 7, Math.PI]];
  path(gate[0], gate[1], B0[0] + 1.5, B0[1] - 0.4, 2); path(B0[0] + 1.5, B0[1] - 0.4, B0[0], B0[1], 2); path(B0[0], B0[1] - 0.2, BATH.x + 0.6, BATH.z + BATH.rz + 0.9, 1.6); // cổng → cầu → hồ tắm
  for (const [x, z] of REST) path(gate[0] - 3, gate[1] + Math.sign(z - gate[1]) * 1.2, x, z, 1.2);
  // 🌾 Nông Trại (chỉnh hình v1): lối cát chính đi tiếp từ đầu cầu sang tây, qua cầu ván trên suối, ra lối hàng hoa tới quảng trường giếng (src/farm/index.js vẽ phần ngoài vườn)
  // lối phụ là đá bước từ lối chính tới khe hàng hoa thứ hai (giữa chuồng 13 và 14). Bụi / cỏ / cây rơi trên lối bị bỏ (lọc sau, không đổi chuỗi ngẫu nhiên).
  const FARM = [];
  if (G.farmGates) {
    const dz = G.doorZ, x0 = G.x0, line = [[B0[0] - 0.4, dz + 0.5], [x0 + 11, dz + 0.55], [x0 + 8.8, dz + 0.7], [x0 + 3.2, dz + 0.1], [x0 - 0.6, dz]];
    for (let i = 1; i < line.length; i++) { path(...line[i - 1], ...line[i], 2); FARM.push([...line[i - 1], ...line[i], 1.2]); }
    for (let k = 0; k < 7; k++) put(box(0.28, 0.07, 2.2), k % 2 ? '#a0703f' : '#946538', x0 + 13.0 + k * 0.3, 0.045, dz + 0.55); // cầu ván qua suối (cửa suối vào hồ lớn)
    const g2 = G.farmGates.find((q) => Math.abs(q.z - dz) > 3);
    if (g2) { const st = [[x0 - 0.4, g2.z], [x0 + 3.6, g2.z], [x0 + 5.4, dz + 1.5]];
      for (let i = 1; i < st.length; i++) { const [ax, az] = st[i - 1], [bx, bz] = st[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 0.95)); FARM.push([ax, az, bx, bz, 0.7]);
        for (let k = i === 1 ? 0 : 1; k <= n; k++) put(new THREE.CylinderGeometry(0.36, 0.38, 0.07, 9), '#cfc8ba', ax + ((bx - ax) * k) / n, 0.035, az + ((bz - az) * k) / n); } }
  }
  if (G.farmGates) { // 🌾 hàng hoa thấp 0,5 m thay rặng tre (chỉnh hình Nông Trại v1): 2 hàng bụi tròn + hoa, chừa 2 lối 3 m (vật cản ở garden.js)
    const FL = ['#ff8fb0', '#ffd23f', '#ffffff', '#c9a0f2', '#ff9f6b'];
    for (const [dx, off] of [[-0.28, 0], [0.28, 0.21]]) for (let z = G.z0 + 0.3 + off, i = 0; z < G.z1 - 0.2; z += 0.42, i++) {
      if (G.farmGates.some((q) => Math.abs(z - q.z) < q.hw)) continue;
      put(new THREE.IcosahedronGeometry(0.25, 1), i % 2 ? '#5fa04a' : '#6fae55', G.x0 + dx, 0.24, z);
      put(new THREE.OctahedronGeometry(0.075, 0), FL[(i + (dx > 0 ? 2 : 0)) % 5], G.x0 + dx + (((i * 37) % 7) - 3) * 0.03, 0.47, z + (((i * 53) % 5) - 2) * 0.04);
    }
  }
  const onFarmPath = (x, z, r) => FARM.some(([ax, az, bx, bz, w]) => segD(x, z, ax, az, bx, bz) < w + r);
  // Hai góc nghỉ: ghế dài gỗ + đèn lồng (người ngồi xem pet; ngồi được để sau).
  for (const [x, z, ry] of REST) group(x, z, () => {
    const L = (g, hex, lx, ly, lz, list) => { const c = Math.cos(ry), s = Math.sin(ry); put(g, hex, x + lx * c + lz * s, ly, z - lx * s + lz * c, ry, list); };
    L(box(1.8, 0.07, 0.45), '#a0703f', 0, 0.45, 0); L(box(1.8, 0.4, 0.06), '#946538', 0, 0.75, -0.22); for (const lx of [-0.75, 0.75]) L(box(0.08, 0.45, 0.4), '#6b4a2b', lx, 0.22, 0);
    L(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), '#4a3322', 1.3, 0.8, 0); L(new THREE.SphereGeometry(0.17, 10, 8).scale(1, 1.2, 1), '#ff8a3d', 1.3, 1.65, 0, glow);
    nav.block(x - 1, x + 1, z - 0.4, z + 0.4);
  });
  // Cây to giữa sân cạnh hồ lớn + bục 3 bậc (mốc nhìn).
  const BT = [BIG.x - 8.2, BIG.z - 5.5]; // phía tây bắc hồ lớn: xa camera, không che hồ / cầu (chủ sản phẩm: cây che)
  group(BT[0], BT[1], () => { for (let k = 0; k < 3; k++) put(new THREE.CylinderGeometry(1.5 - k * 0.35, 1.55 - k * 0.35, 0.12, 20), ['#c9b48a', '#d6c299', '#e2cfa8'][k], BT[0], 0.06 + k * 0.12, BT[1]);
  put(new THREE.CylinderGeometry(0.26, 0.38, 2.8, 9), '#6b4a2b', BT[0], 1.7, BT[1]);
  for (const [dx, dy, dz, r] of [[0, 3.6, 0, 1.6], [0.9, 3.2, 0.5, 1.15], [-0.8, 3.3, -0.4, 1.2], [0.2, 4.4, -0.3, 1.0]]) put(new THREE.IcosahedronGeometry(r, 1), dy > 4 ? '#5fa84a' : '#4c9a3e', BT[0] + dx, dy, BT[1] + dz);
  }); nav.blockCircle(BT[0], BT[1], 0.6);
  // Rào phía đông cho đoạn sân nhô quá mép trước văn phòng (main.js chặn đường đi tương ứng).
  if (G.z1 > G.wallZ1) { const n = Math.round((G.z1 - G.wallZ1) / 1.1); for (let i = 0; i <= n; i++) put(new THREE.CylinderGeometry(0.04, 0.045, 0.75, 6), '#7aa14a', G.x1 - 0.05, 0.37, G.wallZ1 + ((G.z1 - G.wallZ1) * i) / n);
    for (const h of [0.3, 0.58]) put(box(0.035, 0.035, G.z1 - G.wallZ1), '#9cb85f', G.x1 - 0.05, h, (G.wallZ1 + G.z1) / 2); }

  // ---------- Cây xanh và cỏ (5.3): instancing, vị trí theo seed, né ô, hồ, bùn, lối, góc nghỉ, cổng ----------
  const segD = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * u, pz - az - dz * u); };
  const free = (x, z, r) => !avoid(x, z, r) && !G.ponds.some((p) => G.inPond(p, x, z, r)) && Math.hypot(x - G.mud.x, z - G.mud.z) > G.mud.r + r && segD(x, z, gate[0], gate[1], B0[0], B0[1]) > 1 + r
    && Math.hypot(x - BT[0], z - BT[1]) > 1.6 + r && !REST.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < 1.6 + r) && !(x > G.x1 - 5 && Math.abs(z - G.doorZ) < 9) && segD(x, z, ...S0, ...S2) > 0.6 + r && !G.nearStream?.(x, z, r); // 💧 né suối thác (main.js layout)
  // Cây (cây che chuồng / pet → bớt, dời ra rìa và sau lưng; thiết kế: ≥ 3 dáng, cỡ 0,8–1,4): chỉ đặt ở dải sau lưng dãy sau
  // (sát rặng tre) và sau lưng cánh bắc (camera nhìn từ đông nam nên cây ở đó không che pet); cánh nam và giữa sân chỉ có bụi thấp ≤ 0,6 m có hoa.
  const trees = [], bushes = [], tufts = [], flowers = [];
  const SHAPES = ['round', 'pine', 'wide'];
  // Chỗ trồng: khe giữa hai ô cánh bắc (lùi sát rào) và khe giữa hai ô dãy sau (lùi sát rặng tre), cộng hai góc sau; mỗi khe tối đa 1 cây.
  const slots = [[G.x0 + 1.4, G.z0 + 1.2], [G.x0 + 1.4, G.z1 - 1.4]];
  for (let k = 0; k < 5; k++) slots.push([G.x0 + 7.7 + 4.4 * k, G.z0 + 0.9]);
  for (let k = 0; k < 7; k++) slots.push([G.x0 + 1.0, G.z0 + 7.65 + 4.1 * k]);
  for (const [sx, sz] of slots) { if (trees.length >= 14 || rnd() < 0.15) continue; trees.push([sx + rr(-0.25, 0.25), sz + rr(-0.2, 0.2), rr(0.8, 1.4), SHAPES[trees.length % 3]]); }
  for (let g = 0; g < 600 && bushes.length < 22; g++) { const x = rr(G.x0 + 3, G.x1 - 3), z = rr(G.z0 + 4.5, G.z1 - 4.5); if (!free(x, z, 0.6) || bushes.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 2.2)) continue; bushes.push([x, z, rr(0.7, 1.1)]); }
  if (FARM.length) for (const L of [trees, bushes]) for (let i = L.length - 1; i >= 0; i--) if (onFarmPath(L[i][0], L[i][1], L === tufts ? 0.1 : 0.5) || G.farmGates.some((q) => L[i][0] < G.x0 + 2.2 && Math.abs(L[i][1] - q.z) < q.hw + 0.4)) L.splice(i, 1); // 🌾 lối Nông Trại
  for (const [x, z, sc] of bushes) for (let k = 0; k < 5; k++) { const a = k * 1.26 + x, r = 0.28 * sc; flowers.push([x + Math.cos(a) * r, z + Math.sin(a) * r, 1, 0.28 * sc + 0.04]); }
  for (let g = 0; g < 1500 && tufts.length < (weak ? 0 : 360); g++) { const x = rr(G.x0 + 1, G.x1 - 1), z = rr(G.z0 + 1, G.z1 - 1); if (free(x, z, 0.15)) tufts.push([x, z, rr(0.6, 1.3)]); }
  if (FARM.length) for (let i = tufts.length - 1; i >= 0; i--) if (onFarmPath(tufts[i][0], tufts[i][1], 0.1)) tufts.splice(i, 1);
  const ims = []; // [mesh, list] để ẩn quanh pet ở màn Đồng hành (clearAround)
  const IM = (geo, mat, list, y, cols, sy = 1) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); ims.push([m, list]); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    m.count = list.length; list.forEach(([x, z, s, yy], i) => { m4.compose(new THREE.Vector3(x, (yy ?? y) * (yy != null ? 1 : s), z), q.setFromAxisAngle(up, (x * 7 + z * 3) % 6.28), new THREE.Vector3(s, s * sy, s)); m.setMatrixAt(i, m4); if (cols) m.setColorAt(i, c.set(cols[(i * 7 + 3) % cols.length])); }); root.add(m); return m; };
  const leafM = new THREE.MeshStandardMaterial({ roughness: 0.9 }), trunkM = new THREE.MeshStandardMaterial({ color: '#6b4a2b', roughness: 1 }), GREENS = ['#4c9a3e', '#5aa64a', '#3f8a37', '#6bb055'];
  const by = (sh) => trees.filter((t) => t[3] === sh);
  IM(new THREE.CylinderGeometry(0.09, 0.13, 1.4, 6), trunkM, trees, 0.7);
  IM(new THREE.IcosahedronGeometry(0.85, 1), leafM, by('round'), 1.9, GREENS); // tán tròn
  IM(mergeGeometries([[0.75, 1.0, 1.4], [0.58, 0.9, 2.0], [0.4, 0.75, 2.55]].map(([r, h, y]) => new THREE.ConeGeometry(r, h, 8).translate(0, y, 0))), leafM, by('pine'), 0, ['#2f6b34', '#3a7a3c', '#2b6130']); // thông cao thon
  IM(new THREE.SphereGeometry(1, 12, 8).scale(1.25, 0.45, 1.25), leafM, by('wide'), 1.5, GREENS); // tán thấp rộng
  IM(new THREE.IcosahedronGeometry(0.42, 1).scale(1, 0.7, 1), leafM, bushes, 0.24, ['#4f9a3c', '#5fae4a', '#468a36']); // bụi thấp
  IM(new THREE.SphereGeometry(0.055, 6, 4), new THREE.MeshStandardMaterial({ roughness: 0.7 }), flowers, 0, ['#f472b6', '#fde047', '#f9a8d4', '#fb923c'].slice(0, 4)); // hoa 2 màu mỗi bụi
  if (tufts.length) { const blade = mergeGeometries([-0.05, 0, 0.05].map((dx, k) => { const g = new THREE.ConeGeometry(0.035, 0.28, 3); g.rotateZ(dx * 4); g.translate(dx, 0.13, k * 0.02); g.deleteAttribute('uv'); return g; }));
    IM(blade, new THREE.MeshStandardMaterial({ roughness: 1 }), tufts, 0, ['#5d9a3e', '#6aa847', '#4f8c37', '#78b552', '#5d9a3e', '#f9a8d4', '#fde047']); }
  // Khóm tre cạnh rào (góc đông bắc / đông nam cạnh cổng).
  // khóm đông nam dời lên dọc rào đông: góc nam là khe cổng Đảo Đền
  for (const [cx, cz] of [[G.x1 - 1.2, G.z0 + 0.6], [G.x1 - 0.6, G.z1 - 7.4]]) for (let k = 0; k < 6; k++) { const x = cx + rr(-0.5, 0.5), z = cz + rr(-0.3, 0.3), h = rr(2.4, 3.6); for (let q = 0; q < Math.round(h / 0.4); q++) put(new THREE.CylinderGeometry(0.04, 0.042, 0.39, 6), q % 2 ? '#3f7a34' : '#4b8a3b', x, q * 0.4 + 0.2, z); }
  // Vật thể chơi (5.4, nhận ra được): lốp đen + ống hầm xanh ở cánh trái (nam), bóng giữa sân, khúc gỗ cào gần dãy sau, vườn nấm góc sau trái.
  { const TY = [G.x0 + 7.5, G.z0 + 28.5];
    group(TY[0] + 0.6, TY[1] + 0.2, () => { const tire = new THREE.TorusGeometry(0.32, 0.12, 8, 16); tire.rotateX(-Math.PI / 2.4); put(tire, '#1f2937', TY[0], 0.2, TY[1]);
    const tun = new THREE.CylinderGeometry(0.32, 0.32, 1.4, 14, 1, true); tun.rotateZ(Math.PI / 2); put(tun, '#22c55e', TY[0] + 1.3, 0.32, TY[1] + 0.4, 0.4);
    for (const sx of [-0.7, 0.7]) { const rim = new THREE.TorusGeometry(0.32, 0.03, 6, 14); rim.rotateY(Math.PI / 2); put(rim, '#15803d', TY[0] + 1.3 + sx * Math.cos(0.4), 0.32, TY[1] + 0.4 - sx * Math.sin(0.4)); }
    }); nav.blockCircle(TY[0], TY[1], 0.45); nav.block(TY[0] + 0.6, TY[0] + 2, TY[1], TY[1] + 0.8);
    const ball = mergeGeometries([new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)].map((g, k) => tint(g, k ? '#f8fafc' : '#ef4444')));
    ball.translate(G.x0 + 21, 0.2, G.z0 + 15); parts.push(ball);
    const LG = [G.x0 + 6.5, G.z0 + 13]; group(LG[0], LG[1], () => { const log = new THREE.CylinderGeometry(0.2, 0.22, 1.5, 10); log.rotateZ(Math.PI / 2); log.rotateY(0.5); put(log, '#8b5a2b', LG[0], 0.2, LG[1]);
    for (const sx of [-0.75, 0.75]) { const e = new THREE.CircleGeometry(0.2, 10); e.rotateY(Math.PI / 2 + 0.5); put(e, '#d6b27a', LG[0] + sx * Math.cos(0.5), 0.2, LG[1] - sx * Math.sin(0.5)); }
    }); nav.blockCircle(LG[0], LG[1], 0.5);
    group(G.x0 + 6, G.z1 - 5, () => { for (let k = 0; k < 7; k++) { const x = G.x0 + 6 + rr(-0.8, 0.8), z = G.z1 - 5 + rr(-0.8, 0.8), h = rr(0.12, 0.26); put(new THREE.CylinderGeometry(0.035, 0.045, h, 6), '#f5f5f4', x, h / 2, z); put(new THREE.SphereGeometry(0.11 + h * 0.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), k % 2 ? '#dc2626' : '#f59e0b', x, h, z); }}); }
  // Mảng cỏ đậm / nhạt lớn (6–10 m, mờ) cho sân có "da".
  for (const [x, z, r, hex] of [[G.x0 + 11, G.z0 + 14, 5, '#3d6f33'], [G.x0 + 24, G.z0 + 24, 4.5, '#58904a'], [G.x0 + 9, G.z0 + 31, 4, '#43773a']]) { const c = new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2); c.scale(1, 1, 0.75); c.translate(x, 0.002, z); parts.push(tint(c, hex)); }
  for (const [x, z] of trees) nav.blockCircle(x, z, 0.25);

  root.add(new THREE.Mesh(mergeGeometries(parts), vcol()));
  for (const b of decor) { if (b.geos.length) b.meshes.push(new THREE.Mesh(mergeGeometries(b.geos), vcol())); if (b.glow.length) b.meshes.push(new THREE.Mesh(mergeGeometries(b.glow), vcol({ emissive: '#ff6a1a', emissiveIntensity: 0.8 }))); root.add(...b.meshes); }
  if (glow.length) root.add(new THREE.Mesh(mergeGeometries(glow), vcol({ emissive: '#ff6a1a', emissiveIntensity: 0.8 })));

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  // Màn Đồng hành (ảnh 19: bụi / cây che gần hết Mướp): ẩn mọi cây, bụi, hoa, cụm cỏ trong bán kính 4 m quanh pet (scale 0), trả lại khi thoát.
  const hidden = []; const Z0 = new THREE.Matrix4().makeScale(0, 0, 0);
  function clearAround(x, z) {
    for (const [m, i, mat] of hidden.splice(0)) { m.setMatrixAt(i, mat); m.instanceMatrix.needsUpdate = true; }
    for (const b of decor) for (const m of b.meshes) m.visible = x == null || Math.hypot(b.x - x, b.z - z) > 4.5; // lau, đèn, ghế, cây to, đồ chơi
    if (x == null) return;
    for (const [m, list] of ims) list.forEach(([lx, lz], i) => { if (Math.hypot(lx - x, lz - z) < 4) { const mat = new THREE.Matrix4(); m.getMatrixAt(i, mat); hidden.push([m, i, mat]); m.setMatrixAt(i, Z0); m.instanceMatrix.needsUpdate = true; } });
  }
  return {
    clearAround,
    update(t) {
      if (caus) { cTex.offset.set(t * 0.02, t * 0.013); }
      streamTex.offset.y = -t * 0.6;
      for (let i = 0; i < KOI; i++) { const k = koiPath[i], a = k.a0 + t * k.w, cx = BIG.x + k.lobe * BIG.rx * 0.45;
        v.set(cx + Math.cos(a) * BIG.rx * 0.35 * k.f, 0.012, BIG.z + Math.sin(a) * BIG.rz * 0.55 * k.f); m4.compose(v, q.setFromAxisAngle(up, Math.atan2(-Math.sin(a), Math.cos(a)) * Math.sign(k.w) + (k.w > 0 ? 0 : Math.PI) + 0.25 * Math.sin(t * 3 + i)), ONE); koi.setMatrixAt(i, m4); }
      koi.instanceMatrix.needsUpdate = true;
    },
  };
}
