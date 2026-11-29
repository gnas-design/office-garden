// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌌 Am Bình An · Thầy xem kiểu thiên hà (SangLN 04/11: "cái đền thầy xem số cho galaxy 1 tí đi, nhìn cho nó tâm linh, vũ trụ", brief dev).
// Chỉ hình, chạy ở máy mình: 0 Convex, 0 relay, không tải texture ngoài (canvas + hình học). Phần TĨNH (thạch anh tím, 10 trụ đèn sao, 7 sao Bắc Đẩu) gộp vào lưới cảnh
// qua put / lit (+0 lệnh vẽ). Phần ĐỘNG gộp còn tối đa 7 lệnh vẽ, chỉ vẽ khi am trong khung hình (cull cầu bao):
//   ① vòm trời sao (nửa cầu mặt trong) ② sàn tinh đồ (2 tam giác, canvas) ③ 6 hành tinh + vành Sao Thổ (1 mesh màu đỉnh, tự sáng) ④ 3 quỹ đạo + nét nối Bắc Đẩu (1 LineSegments)
//   ⑤ 220 sao điểm (2 Points nhấp nháy lệch pha) ⑥ 3 tinh vân + quầng mái (1 InstancedMesh phẳng hướng camera, cộng màu). Vật liệu tự sáng (MeshBasic), không shader tuỳ biến.
// Máy yếu (weak): bỏ vòm + tinh vân + nhấp nháy; hành tinh đứng yên (≈ +4 lệnh vẽ: sàn, hành tinh, nét, sao).
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TH = { DOME: 0.98, PLANET_TILT: 0.32, ORBIT_SPEED: 0.12, STARS: 220, CULL_R: 8.5 };

export function mountThienHa(o) {
  const { THREE, root, I, y, weak, put, lit, solid, P, La, dif } = o;
  const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
  let sd = 7; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const tex = (w, draw) => { const c = document.createElement('canvas'); c.width = c.height = w; draw(c.getContext('2d'), w); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const col = (g, hex, shade) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); g.deleteAttribute('uv'); g.deleteAttribute('normal');
    for (let i = 0; i < n; i++) { const s = shade ? shade(g.attributes.position, i) : 1; a[i * 3] = c.r * s; a[i * 3 + 1] = c.g * s; a[i * 3 + 2] = c.b * s; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };

  // ---------- Phần tĩnh: gộp vào lưới cảnh ----------
  const blocks = []; // vòng chặn đi lại của thạch anh (check-den kiểm không đè lối cầu / bàn / ghế / bảng)
  for (let k = 0; k < 3; k++) { const [x, z] = P(3.4 + k * 0.4, 2.25 + (k - 1) * 0.5); solid(x, z, 0.4); blocks.push([x, z, 0.4]); // 3 cụm thạch anh tím thay bụi trúc / ao sen / bonsai
    for (let q = 0; q < 5; q++) { const h = 0.5 + ((q * 37 + k * 11) % 7) * 0.12, a = q * 1.3 + k;
      put(new THREE.ConeGeometry(0.09 + (q % 2) * 0.04, h, 4).rotateZ(Math.cos(a) * 0.35).rotateX(Math.sin(a) * 0.35), q % 2 ? '#a78bfa' : '#c4b5fd', x + Math.cos(a) * 0.18, y + h / 2, z + Math.sin(a) * 0.18); } }
  for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2 + 0.3; if (dif(t, La) < 0.45) continue; const x = I.x + Math.cos(t) * I.rx * 0.86, z = I.z + Math.sin(t) * I.rz * 0.86; // 10 trụ đèn sao quanh mép am (chừa lối cầu)
    put(cyl(0.05, 0.07, 0.5, 4), '#312e81', x, y + 0.25, z); lit(new THREE.OctahedronGeometry(0.11, 0), '#c4b5fd', x, y + 0.6, z); }
  const BD = [[-2.2, 6.1, -1.2], [-1.5, 6.3, -1.6], [-0.8, 6.15, -1.7], [-0.2, 6.2, -1.4], [0.3, 6.6, -0.9], [1.1, 6.5, -0.7], [1.2, 6.0, -0.2]], bo = [I.x - 0.5, y - 2.2, I.z - 0.5]; // chòm Bắc Đẩu: 7 sao trên trời am
  for (const [bx, by, bz] of BD) lit(new THREE.OctahedronGeometry(0.1, 0), '#fffbeb', bo[0] + bx, bo[1] + by, bo[2] + bz);

  // ---------- Phần động ----------
  const g = new THREE.Group(); g.name = 'thien-ha'; g.userData.galaxy = true; root.add(g);
  const add = (m) => { m.frustumCulled = false; g.add(m); return m; };
  const floor = tex(1024, (c, W) => { const C = W / 2, bg = c.createRadialGradient(C, C, 0, C, C, C);
    bg.addColorStop(0, 'rgba(250,232,255,.95)'); bg.addColorStop(0.12, 'rgba(167,139,250,.85)'); bg.addColorStop(0.45, 'rgba(49,46,129,.82)'); bg.addColorStop(0.9, 'rgba(15,10,40,.75)'); bg.addColorStop(1, 'rgba(15,10,40,0)'); c.fillStyle = bg; c.fillRect(0, 0, W, W);
    for (let arm = 0; arm < 3; arm++) for (let k = 0; k < 900; k++) { const u = r(), th = arm * 2.094 + u * 7.5, rr = 20 + u * 360 + (r() - 0.5) * 50 * u; c.fillStyle = `rgba(${200 + r() * 55 | 0},${180 + r() * 75 | 0},255,${0.25 + r() * 0.6})`; c.fillRect(C + Math.cos(th) * rr, C + Math.sin(th) * rr, 1 + r() * 2.4, 1 + r() * 2.4); } // ngân hà xoắn 3 nhánh
    c.strokeStyle = 'rgba(253,230,138,.85)'; c.lineWidth = 4; for (const rr of [420, 470]) { c.beginPath(); c.arc(C, C, rr, 0, 7); c.stroke(); }
    c.font = 'bold 36px "Apple Symbols","Segoe UI Symbol","DejaVu Sans",serif'; c.fillStyle = '#fde68a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    '♈♉♊♋♌♍♎♏♐♑♒♓'.split('').forEach((ch, k) => { const a = k / 12 * Math.PI * 2; c.fillText(ch + '\uFE0E', C + Math.cos(a) * 445, C + Math.sin(a) * 445); // U+FE0E: ép dạng chữ, không thành emoji
      c.beginPath(); c.moveTo(C + Math.cos(a + 0.26) * 420, C + Math.sin(a + 0.26) * 420); c.lineTo(C + Math.cos(a + 0.26) * 470, C + Math.sin(a + 0.26) * 470); c.stroke(); }); });
  const fl = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: floor, transparent: true, depthWrite: false }))); // sàn tinh đồ phủ mặt am
  fl.scale.set(I.rx * 1.65, 1, I.rz * 1.65); fl.position.set(I.x, y + 0.03, I.z); fl.renderOrder = 2;

  let dome = null;
  if (!weak) {
    const sky = tex(512, (c, W) => { const gr = c.createLinearGradient(0, 0, 0, W); gr.addColorStop(0, '#05030f'); gr.addColorStop(0.55, '#1e1b4b'); gr.addColorStop(1, '#4c1d95'); c.fillStyle = gr; c.fillRect(0, 0, W, W);
      for (let k = 0; k < 380; k++) { c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; const s2 = r() < 0.08 ? 2.2 : 1.1; c.fillRect(r() * W, r() * W * 0.85, s2, s2); }
      for (let k = 0; k < 5; k++) { const x = r() * W, z = 120 + r() * 260, gg = c.createRadialGradient(x, z, 0, x, z, 90); gg.addColorStop(0, `rgba(${k % 2 ? '236,72,153' : '99,102,241'},.35)`); gg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gg; c.fillRect(0, 0, W, W); } });
    dome = add(new THREE.Mesh(new THREE.SphereGeometry(Math.max(I.rx, I.rz) * TH.DOME, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, transparent: true, opacity: 0.9, depthWrite: false })));
    dome.position.set(I.x, y - 0.05, I.z); dome.renderOrder = 1; // vòm trời sao: từ góc camera thành phông đêm sau am
  }

  // 6 hành tinh (cầu tô sáng tối trên đỉnh, tự sáng) + vành Sao Thổ: một mesh màu đỉnh; mesh quay quanh trục y trong nhóm nghiêng 0,32 rad (1 vòng / 52 s)
  const PL = [['#f59e0b', 0.16, 2.6, 0], ['#38bdf8', 0.12, 2.9, 1.1], ['#f43f5e', 0.1, 3.2, 2.3], ['#a3e635', 0.09, 2.4, 3.4], ['#fde68a', 0.2, 3.5, 4.4], ['#c084fc', 0.11, 3.0, 5.4]], pg = [];
  for (const [c, rad, R, a] of PL) { const px = Math.cos(a) * R, pz = Math.sin(a) * R, ico = new THREE.IcosahedronGeometry(rad, rad >= 0.2 ? 1 : 0);
    pg.push(col(ico, c, (p, i) => 0.55 + 0.45 * Math.max(0, (p.getX(i) * 0.4 + p.getY(i) * 0.8 + p.getZ(i) * 0.4) / rad)).translate(px, 0, pz)); // nửa trên sáng, nửa dưới tối
    if (rad === 0.2) pg.push(col(new THREE.RingGeometry(0.28, 0.38, 20).rotateX(-Math.PI / 2 + 0.4), '#fef3c7').translate(px, 0, pz)); }
  const pivot = new THREE.Group(); pivot.position.set(I.x, y + 3.9, I.z); pivot.rotation.x = TH.PLANET_TILT; g.add(pivot);
  const planets = new THREE.Mesh(mergeGeometries(pg), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); planets.frustumCulled = false; pivot.add(planets);

  // 3 quỹ đạo mảnh (nghiêng sẵn, vòng tròn nên quay quanh y không đổi hình → đứng yên) + nét nối Bắc Đẩu: một LineSegments màu đỉnh
  const lp = [], lc = [], tilt = new THREE.Euler(TH.PLANET_TILT, 0, 0), v = new THREE.Vector3(), cO = new THREE.Color('#c4b5fd').multiplyScalar(0.45), cG = new THREE.Color('#fde68a');
  const seg = (a, b, c) => { lp.push(...a, ...b); lc.push(c.r, c.g, c.b, c.r, c.g, c.b); };
  for (const R of [2.4, 3.0, 3.5]) for (let k = 0; k < 48; k++) { const w = (n) => { v.set(Math.cos(n / 48 * 6.283) * R, 0, Math.sin(n / 48 * 6.283) * R).applyEuler(tilt); return [I.x + v.x, y + 3.9 + v.y, I.z + v.z]; }; seg(w(k), w(k + 1), cO); }
  const B = (k) => [bo[0] + BD[k][0], bo[1] + BD[k][1], bo[2] + BD[k][2]];
  for (let k = 0; k < BD.length - 1; k++) seg(B(k), B(k + 1), cG); seg(B(3), B(6), cG);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8 })));

  // 220 sao điểm quanh am, tách 2 nhóm chẵn / lẻ nhấp nháy lệch pha (đổi opacity, không ghi buffer mỗi khung)
  const N = TH.STARS, SC = ['#ffffff', '#e9d5ff', '#bae6fd', '#fde68a'], stars = [];
  for (let s = 0; s < (weak ? 1 : 2); s++) { const n = weak ? N : N / 2, pos = new Float32Array(n * 3), cc = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { const a = r() * 6.283, rr = 1.6 + r() * (I.rx - 1.8), c2 = new THREE.Color(SC[k % 4]); pos.set([I.x + Math.cos(a) * rr, y + 1 + r() * 5.2, I.z + Math.sin(a) * rr], k * 3); c2.toArray(cc, k * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    stars.push(add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending })))); }

  // 3 tinh vân + quầng sáng trên đỉnh mái: 1 InstancedMesh phẳng hướng camera, cộng màu (instanceColor), tex 256 dùng chung
  let neb = null; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), NB = [[-1.5, 2.6, -2.2, '#a855f7', 3.4, 0.55], [2.2, 3.4, -1.0, '#ec4899', 2.6, 0.5], [0.2, 4.6, -2.8, '#6366f1', 3.8, 0.55], [0, 3.55, 0, '#c4b5fd', 1.3, 0.8]];
  if (!weak) {
    const nt = tex(256, (c, W) => { const gg = c.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); gg.addColorStop(0, 'rgba(255,255,255,.9)'); gg.addColorStop(0.3, 'rgba(255,255,255,.35)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gg; c.fillRect(0, 0, W, W); });
    neb = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.7), new THREE.MeshBasicMaterial({ map: nt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), NB.length));
    NB.forEach((n, i) => neb.setColorAt(i, new THREE.Color(n[3]).multiplyScalar(n[5] / 0.55)));
    neb.renderOrder = 3; neb.userData.q = new THREE.Quaternion();
  }
  const sph = new THREE.Sphere(new THREE.Vector3(I.x, y + 2.5, I.z), TH.CULL_R);
  const place = (t, force) => { // tinh vân quay mặt về camera (4 bản), quầng thở 3 s
    if (!neb) return; const cq = o.camera.quaternion; if (!force && !neb.userData.live && neb.userData.q.equals(cq)) return; neb.userData.q.copy(cq);
    NB.forEach((n, i) => { const br = i === 3 ? 1 + 0.12 * Math.sin(t / 3 * Math.PI * 2) : 1; p3.set(I.x + n[0], y + n[1], I.z + n[2]); s3.set(n[4] * br, n[4] * br, 1); neb.setMatrixAt(i, m4.compose(p3, q.copy(cq), s3)); }); neb.instanceMatrix.needsUpdate = true; };
  g.visible = false;
  return {
    group: g, blocks, planets, pivot, dome, stars, neb,
    // frustum: Frustum của camera (cùng khung với khu); chỉ vẽ + chạy hoạt hình khi cầu bao am trong khung hình
    update(t, dt, frustum) {
      const on = frustum.intersectsSphere(sph); if (g.visible !== on) { g.visible = on; if (on) place(t, true); }
      if (!on) return;
      if (weak) return; // máy yếu: đứng yên
      planets.rotation.y += dt * TH.ORBIT_SPEED; // 1 vòng / ≈ 52 s
      stars[0].material.opacity = 0.55 + 0.4 * Math.sin(t * 4.8); stars[1].material.opacity = 0.55 + 0.4 * Math.sin(t * 3.0 + 2.1); // nhấp nháy chu kỳ ≈ 1,3 s / 2,1 s
      if (neb) { neb.userData.live = true; place(t); }
    },
  };
}
