// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ dựng HÌNH Boss Gym "ĐẠI CA DEADLINE" (đại ca xã hội đen).
// Tách khỏi phần kỹ thuật (bossLook.js: lịch, nạp sớm, bảng tên / máu, vùng bấm, vòng sàn, cảnh báo). Hợp đồng:
//   buildBoss(G): gốc G = tâm bao cát dưới sàn, +x phía trước; 2 chân trong ô nav x −0,42…+0,66, z ±0,95…1,85; chừa bao y 0,88–2,78.
//   Trả { setLook(k), anim(t), lod(zoom), top }: setLook('awake' | 'angry' | 'sleep' | 'dead') dựng lại dáng (khi đổi), anim(t giây) mỗi lần vẽ,
// fx(t, ups, M, look) (tuỳ chọn, gán từ ngoài): chạy sau anim mỗi lần vẽ, phản ứng trúng đòn nhảy Audition (gym, bossFx.js)
//   lod(camera.zoom) chọn 3 mức (gần đủ chi tiết · vừa ẩn khuy / tăm / ghim găng / vệt kính · xa một khối hộp gộp màu), top = đỉnh đầu (m).
// Rẻ: dựng khối thường rồi GỘP theo vật liệu (bake) với màu theo đỉnh → gần ≤ 9 lệnh vẽ, xa 2; ~3 000 tam giác gần, ~300 xa; texture canvas nhỏ
// (sọc vest 32 × 8, mặt 256 × 200, đồng hồ 128, bảng ngủ 512 × 160), 0 file ảnh. Dáng bám ảnh mẫu (ảnh là chuẩn).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HIP = 3.15, HY = 0.6, PI = Math.PI;
// Dáng 4 trạng thái (từ mẫu): thân trên nghiêng, đầu, vai / khuỷu phải (R, +z) và trái (L, −z).
const POSE = {
  awake: [-0.05, [0, 0, 0.02], [-0.3, 0, 0.4], [0, 0, 2.05], [0.12, 0, 1.12], [0, 0, 0.5]],
  angry: [-0.16, [0, 0, -0.1], [-1.05, 0, 0.35], [0, 0, 2], [1.05, 0, 0.35], [0, 0, 2]],
  sleep: [-0.26, [0, 0, -0.42], [0.28, 0, 0.5], [1.32, 0.3, 1], [-0.28, 0, 0.42], [-1.36, -0.3, 0.86]],
  dead: [0.58, [-0.12, 0, 0.3], [-0.25, 0, 2.45], [0, 0, 0.22], [0.75, 0, -0.2], [0, 0, 0.45]],
};
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); return o; };

export function buildBoss(G) {
  const stripe = cv(32, 8, (g) => { g.fillStyle = '#1b1b25'; g.fillRect(0, 0, 32, 8); g.fillStyle = '#d4a72c'; g.fillRect(15, 0, 2, 8); });
  stripe.wrapS = stripe.wrapT = THREE.RepeatWrapping; stripe.repeat.set(14, 1);
  const vc = { vertexColors: true, side: THREE.DoubleSide };
  const M = {
    vc: new THREE.MeshStandardMaterial({ ...vc, roughness: 0.55 }),
    suit: new THREE.MeshStandardMaterial({ ...vc, roughness: 0.8, map: stripe }),
    gl: new THREE.MeshStandardMaterial({ ...vc, roughness: 0.25, metalness: 0.35, emissive: '#3d2f08' }), // vàng / bạc phát sáng nhẹ
  };
  M.det = M.gl;
  const near = new THREE.Group(), far = new THREE.Group(); G.add(near, far);
  let look = '', ups = [], stars = null, clockM = null, detM = null, lodK = -1;

  // Một bản dựng (gần hoặc xa) cho dáng k vào nhóm root; xa = khối hộp, bỏ chi tiết nhỏ.
  function figure(root, k, lo) {
    const sleep = k === 'sleep', angry = k === 'angry', dead = k === 'dead', lit = k === 'awake' || angry, P = POSE[k];
    const grey = new THREE.Color('#8a8f9c'), col = (h) => { const c = new THREE.Color(h); return sleep ? c.lerp(grey, 0.4) : c; };
    const SKIN = angry ? '#e07a5a' : '#d9a07a', SUIT = lo ? '#16161d' : '#ffffff';
    const add = (p, geo, c, b = 'vc', ...t) => { const m = new THREE.Mesh(geo); m.userData = { c: col(c), b: lo ? 'vc' : b }; p.add(at(m, ...t)); return m; };
    const S = (r) => (lo ? new THREE.BoxGeometry(1.7 * r, 1.7 * r, 1.7 * r) : (r < 0.3 ? new THREE.SphereGeometry(r, 6, 4) : new THREE.SphereGeometry(r, 10, 6)));
    const C = (a, b, h, n = 10) => (lo ? new THREE.BoxGeometry(a + b, h, a + b) : new THREE.CylinderGeometry(a, b, h, n, 1, true));
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const grp = (p, ...t) => { const g = at(new THREE.Group(), ...t); p.add(g); return g; };
    // ---- dưới: giày, ống quần chữ A (hông z ±0,82, bàn chân z ±1,4), hông, thắt lưng + khoá ----
    const tilt = Math.atan2(0.58, 2.47);
    for (const s of [-1, 1]) {
      add(root, C(0.6, 0.43, 2.54, 14), SUIT, 'suit', 0, 1.62, 1.11 * s, -tilt * s);
      add(root, B(1.12, 0.36, 0.7), '#101016', 'vc', 0.2, 0.22, 1.4 * s); if (!lo) add(root, S(0.36), '#101016', 'vc', 0.58, 0.22, 1.4 * s, 0, 0, 0, 1.05, 0.62, 0.95);
    }
    add(root, S(1), SUIT, 'suit', 0, HIP - 0.42, 0, 0, 0, 0, 0.62, 0.58, 1.22);
    add(root, lo ? B(1.3, 0.28, 2.5) : new THREE.CylinderGeometry(1, 1, 0.28, 16), '#0d0d12', 'vc', 0, HIP - 0.28, 0, 0, 0, 0, 0.66, 1, 1.25);
    add(root, B(0.16, 0.5, 0.62), '#facc15', 'gl', 0.69, HIP - 0.28, 0);
    if (angry && !lo) for (const [x, z, sx, sz] of [[-2.3, 2.6, 1.7, 1.2], [-1.5, 3.1, 1, 0.8]]) add(root, new THREE.SphereGeometry(1, 7, 4), '#34343f', 'vc', x, 0.22, z, 0, 0.5, 0, sx, 0.3, sz); // áo choàng rơi dưới chân
    if (dead && !lo) for (const [x, y, z] of [[1.9, 5.6, 2.2], [2.6, 3.3, -1.6], [0.6, 6.9, -2.4], [3.3, 4.6, 0.6], [-0.4, 4.2, 3], [1.5, 1.9, 2.9]]) add(root, B(0.03, 0.82, 0.66), '#ffffff', 'vc', x, y, z, x, y, z); // giấy DONE bay
    // ---- thân trên (xoay quanh hông) ----
    const up = grp(root, 0, HIP, 0); up.userData.own = 1; ups.push(up);
    add(up, S(1), SUIT, 'suit', 0, 1.0, 0, 0, 0, 0, 0.95, 1.25, 1.6);
    add(up, new THREE.CircleGeometry(0.62, 3), '#b3122e', 'vc', 0.97, 1.55, 0, 0, PI / 2, -PI / 2, 1.45, 1, 1); // sơ mi đỏ chữ V
    for (const s of [-1, 1]) add(up, B(0.06, 1.25, 0.2), '#2a2a38', 'vc', 0.97, 1.5, 0.3 * s, -0.42 * s, 0, 0); // ve áo satin
    add(up, C(0.44, 0.5, 0.5), SKIN, 'vc', 0, 2.2, 0);
    if (!lo) for (const y of [0.55, 0.95]) for (const s of [-1, 1]) add(up, S(0.085), '#facc15', 'det', 0.92, y, 0.3 * s); // khuy vàng
    // dây chuyền + đồng hồ báo thức
    if (!lo) { const cp = [[-0.46, 2.26, 0], [-0.18, 2.22, 0.5], [0.42, 2, 0.56], [0.8, 1.58, 0.34], [0.865, 1.3, 0]], V = (a) => new THREE.Vector3(...a); add(up, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...cp.map(V), ...cp.slice(1, -1).reverse().map(([x, y, z]) => V([x, y, -z]))], true), 24, 0.062, 4, true), '#facc15', 'gl'); }
    add(up, lo ? B(0.14, 0.55, 0.55) : new THREE.CylinderGeometry(0.27, 0.27, 0.14, 16), '#facc15', 'gl', 0.94, 0.98, 0, 0, 0, PI / 2);
    if (!lo) { for (const s of [-1, 1]) add(up, S(0.1), '#facc15', 'gl', 0.94, 1.25, 0.15 * s); clockM = add(up, new THREE.CircleGeometry(0.225, 16), '#fff', 'keep', 1.015, 0.98, 0, 0, PI / 2, 0); clockM.material = new THREE.MeshBasicMaterial({ map: clock(k) }); }
    // tay: vai, bắp (vest), khuỷu xắn đỏ, cẳng tay xăm, găng bạc + ghim kẹp giấy vàng
    for (const s of [-1, 1]) {
      const R = s > 0, torn = angry && !R, sh = grp(up, 0, 1.72, 1.6 * s, ...(R ? P[2] : P[4])), cloth = torn ? SKIN : SUIT, cb = torn ? 'vc' : 'suit';
      add(sh, S(0.62), cloth, cb); add(sh, C(0.52, 0.44, 1.25), cloth, cb, 0, -0.62, 0);
      if (torn && !lo) for (const y of [-0.4, -0.8]) add(sh, new THREE.TorusGeometry(0.5, 0.04, 3, 10), '#1e3a8a', 'vc', 0, y, 0, PI / 2);
      const el = grp(sh, 0, -1.25, 0, ...(R ? P[3] : P[5]));
      add(el, S(0.45), cloth, cb); if (!lo) add(el, new THREE.TorusGeometry(0.43, 0.085, 4, 12), '#b3122e', 'vc', 0, -0.24, 0, PI / 2);
      add(el, C(0.41, 0.32, 1.05), SKIN, 'vc', 0, -0.78, 0);
      if (!lo) for (const y of [-0.55, -0.85, -1.1]) add(el, new THREE.TorusGeometry(0.37 - (y + 0.55) * 0.12, 0.035, 3, 10), '#1e3a8a', 'vc', 0, y, 0, PI / 2, 0, 0.4 * s); // xăm rồng (nét mực)
      const h = grp(el, 0, -1.36, 0);
      add(h, S(0.5), '#e2e8f0', 'gl', 0, -0.34, 0, 0, 0, 0, 1, 0.92, 1);
      if (!lo) for (let i = 0; i < 4; i++) add(h, B(0.08, 0.26, 0.12), '#facc15', 'det', 0.42, -0.25, -0.3 + i * 0.2);
      if (dead && R) { const f = grp(h, 0, -0.3, 0, 0, 0, 0.15); add(f, C(0.035, 0.035, 2), '#d6b98c', 'vc', 0, -1, 0); add(f, new THREE.PlaneGeometry(1.25, 0.8), '#ffffff', 'vc', 0.66, -1.55, 0); } // cờ trắng
    }
    // ---- áo choàng khoác vai (rủ sau lưng, lót đỏ rượu) + viền lông; sắp gục: rơi xuống đất ----
    if (!angry) {
      const a0 = sleep ? 0.55 : 0.85, n = lo ? 6 : 12;
      add(up, new THREE.CylinderGeometry(1.75, 2.15, 3.1, n, 1, true, a0 * PI, (2 - 2 * a0 + 1) * PI), '#34343f', 'vc', -0.1, 0.95, 0, 0, 0, dead ? 0.12 : 0, 0.62, 1, 1);
      if (!lo) add(up, new THREE.CylinderGeometry(1.7, 2.1, 3.0, n, 1, true, a0 * PI, (2 - 2 * a0 + 1) * PI), '#5c1020', 'vc', -0.1, 0.95, 0, 0, 0, dead ? 0.12 : 0, 0.6, 1, 0.97);
      add(up, lo ? B(1.2, 0.4, 2.4) : new THREE.TorusGeometry(1, 0.25, 5, 12), '#f1ead8', 'vc', 0.05, 2.15, 0, lo ? 0 : PI / 2, 0, 0, 0.72, lo ? 1 : 1.15, lo ? 1 : 0.4);
      if (!lo) for (const s of [-1, 1]) add(up, C(0.4, 0.3, 2.5), '#34343f', 'vc', -0.45, 0.35, 2.3 * s, -s * 0.1, 0, -0.16, 0.5, 1, 1); // tay áo choàng không xỏ
    }
    // ---- đầu hộp: mặt canvas phía trước, tóc vuốt ngược, kính râm to, tăm ----
    const hd = grp(up, 0.04, 2.3, 0, ...P[1], 1.1);
    add(hd, B(1.22, 1.3, 1.28), SKIN, 'vc', 0, HY, 0);
    if (!lo) { const f = add(hd, new THREE.PlaneGeometry(1.28, 1.3), '#fff', 'keep', 0.615, HY, 0, 0, PI / 2, 0); f.material = new THREE.MeshBasicMaterial({ map: face(k, SKIN), transparent: true }); for (const s of [-1, 1]) add(hd, S(0.2), SKIN, 'vc', -0.02, HY, 0.65 * s, 0, 0, 0, 0.7, 1, 0.42); }
    const hair = (r, x, y, sx, sy, sz, rz = 0) => add(hd, S(r), '#121218', 'vc', x, HY + y, 0, 0, 0, rz, sx, sy, sz);
    hair(0.7, -0.1, 0.4, 1, 0.62, 0.98); hair(0.66, -0.36, 0.02, 0.62, 0.95, 0.94); hair(0.52, 0.34, 0.76, 1.05, 0.6, 0.86, 0.42); hair(0.5, -0.12, 0.82, 1.15, 0.52, 0.84, 0.12); hair(0.44, -0.6, 0.62, 1.15, 0.52, 0.8, -0.38);
    if (!lo) add(hd, new THREE.ConeGeometry(0.26, 0.7, 8), '#121218', 'vc', -1, HY + 0.5, 0, 0, 0, 1.15, 1, 1, 1.5); // đuôi tóc nhọn
    const gp = sleep ? [0.56, HY + 0.56, 0, 0, 0, 0.5] : dead ? [0.6, HY - 0.08, -0.22, 0.75, -0.25, -0.1] : [0.63, HY + 0.05, 0];
    const gl = grp(hd, ...gp); gl.scale.set(1, 1.28, 1.28);
    for (const s of [-1, 1]) {
      add(gl, B(0.03, 0.26, 0.46), '#facc15', 'gl', 0, 0, -s * 0.31);
      if (!(angry && s < 0)) add(gl, B(0.05, 0.22, 0.42), '#07070a', 'vc', 0.02, 0, -s * 0.31); // tròng phải vỡ khi sắp gục: lộ mắt đỏ vẽ trên mặt
      if (!lo && !dead && !(angry && s < 0)) add(gl, B(0.01, 0.2, 0.05), '#ffffff', 'det', 0.05, 0, -s * 0.31 - 0.06, 0.6);
      if (!lo) add(gl, B(0.62, 0.05, 0.03), '#facc15', 'gl', -0.3, 0.07, -s * 0.515);
    }
    if (!lo && !dead) { const tp = grp(hd, 0.6, HY - 0.36, 0.22, 0.5, 0, sleep ? -0.25 : -1.25); add(tp, new THREE.CylinderGeometry(0.03, 0.02, angry ? 0.26 : 0.6, 5), '#d6b98c', 'det', 0, angry ? 0.13 : 0.3, 0); } // tăm (sắp gục: gãy)
    if (angry && !lo) for (const [x, y, z, r] of [[-0.5, 1.4, -0.9, 0.4], [0, 1.75, 0.8, 0.32], [-0.2, 2.15, -0.1, 0.26]]) add(hd, new THREE.SphereGeometry(r, 7, 4), '#ffffff', 'vc', x, HY + y, z); // hơi nước bốc
    if (dead && !lo) { stars = grp(hd, 0, HY + 1.2, 0, 0.25, 0, -0.2); stars.userData.own = 1; for (let i = 0; i < 5; i++) add(stars, new THREE.ConeGeometry(0.22, 0.12, 5), '#fde047', 'gl', Math.cos(i * 1.257), 0, Math.sin(i * 1.257), PI / 2); }
    // bảng gỗ "đang ngủ" treo trước bao
    if (sleep && !lo) { const sg = add(root, new THREE.PlaneGeometry(3.3, 1.03), '#fff', 'keep', 0.66, 1.35, 0, 0, PI / 2, -0.06); sg.material = new THREE.MeshBasicMaterial({ map: cv(512, 160, (g) => { g.fillStyle = '#e9c98f'; g.fillRect(0, 0, 512, 160); g.strokeStyle = '#8a6236'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 150); g.fillStyle = '#3b2412'; g.textAlign = 'center'; g.font = '800 50px Inter, system-ui, sans-serif'; g.fillText('😴 Đại ca đang ngủ', 256, 68); g.font = '700 36px Inter, system-ui, sans-serif'; g.fillStyle = '#6b3f17'; g.fillText('dậy thứ Ba & thứ Sáu', 256, 126); }) }); }
    bake(root); bake(up); if (stars && !lo) bake(stars);
    return up;
  }
  // Gộp mọi khối (không thuộc nhóm con tự quay "own", không "keep") theo vật liệu, màu đỉnh từ userData.c.
  function bake(g) {
    g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), L = {}, rm = [];
    g.traverse((o) => {
      if (!o.isMesh || o.userData.b === 'keep') return;
      for (let p = o.parent; p !== g; p = p.parent) if (p.userData.own) return;
      const geo = o.geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)), n = geo.attributes.position.count, a = new Float32Array(n * 3), c = o.userData.c;
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); (L[o.userData.b] ||= []).push(geo); rm.push(o);
    });
    for (const o of rm) o.removeFromParent();
    for (const k in L) { const m = new THREE.Mesh(mergeGeometries(L[k]), M[k]); g.add(m); if (k === 'det') detM = m; for (const x of L[k]) x.dispose(); }
  }
  function face(k, skin) {
    return cv(256, 260, (g) => {
      g.fillStyle = skin; g.fillRect(0, 0, 256, 260);
      g.fillStyle = '#3b2a2066'; for (let i = 0; i < 160; i++) g.fillRect(40 + ((i * 53) % 176), 170 + ((i * 29) % 70), 3, 3); // râu lún phún
      g.strokeStyle = '#e8b4a0'; g.lineWidth = 6; g.beginPath(); g.moveTo(178, 40); g.lineTo(206, 82); g.stroke(); // sẹo lông mày trái
      g.lineCap = 'round'; g.strokeStyle = '#3b1d14'; g.lineWidth = 8; g.beginPath();
      if (k === 'dead') { g.arc(128, 222, 26, 1.15 * PI, 1.85 * PI); g.stroke(); g.lineWidth = 9; for (const x of [66, 190]) { g.beginPath(); g.moveTo(x - 20, 92); g.lineTo(x + 20, 130); g.moveTo(x + 20, 92); g.lineTo(x - 20, 130); g.stroke(); } }
      else { g.moveTo(92, 205); g.quadraticCurveTo(140, 214, 172, 192); g.stroke(); } // miệng nhếch
      if (k === 'angry') { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(66, 112, 26, 18, 0, 0, 7); g.fill(); g.fillStyle = '#dc2626'; g.beginPath(); g.arc(66, 112, 11, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 8; g.beginPath(); g.moveTo(34, 76); g.lineTo(98, 92); g.stroke(); } // mắt đỏ sau tròng vỡ
      if (k === 'sleep') { g.fillStyle = '#f9a8d4'; g.fillRect(0, 88, 256, 54); g.fillStyle = '#9d174d'; g.font = '800 40px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('Z Z Z', 128, 130); } // bịt mắt ngủ
    });
  }
  function clock(k) {
    return cv(128, 128, (g) => {
      g.fillStyle = k === 'sleep' ? '#d4d4d8' : '#fff7ed'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#dc2626'; g.lineWidth = 8; g.stroke();
      g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (k === 'dead') { g.font = '800 34px Inter, system-ui, sans-serif'; g.fillText('00:00', 64, 66); }
      else { g.lineWidth = 7; g.strokeStyle = '#111'; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 24); g.moveTo(64, 64); g.lineTo(94, 76); g.stroke(); }
    });
  }
  function clear(g) { g.traverse((o) => { o.geometry?.dispose(); if (o.material?.isMeshBasicMaterial) { o.material.map?.dispose(); o.material.dispose(); } }); g.clear(); }
  function setLook(k) {
    if (k === look) return; look = k; clear(near); clear(far); ups = []; stars = null; clockM = null; detM = null; lodK = -1;
    figure(near, k, 0); const nearClock = clockM, nearDet = detM; figure(far, k, 1); clockM = nearClock; detM = nearDet;
    M.gl.emissiveIntensity = k === 'awake' || k === 'angry' ? 0.6 : 0.15; M.vc.emissive.set(k === 'angry' ? '#7f1d1d' : '#000');
  }
  // Mức chi tiết theo camera.zoom (camera trực giao: zoom nhỏ = xa): ≥ 1 gần · 0,55–1 vừa (ẩn chi tiết nhỏ) · < 0,55 xa (khối hộp).
  function lod(z) {
    const n = z >= 1 ? 0 : z >= 0.55 ? 1 : 2; if (n === lodK) return; lodK = n;
    near.visible = n < 2; far.visible = n === 2; if (detM) detM.visible = n === 0;
  }
  function anim(t) {
    const P = POSE[look]; if (!P) return; const a = look === 'angry', bob = Math.sin(t * (a ? 7 : 2.2)) * (look === 'sleep' ? 0.01 : 0.02);
    for (const u of ups) { u.rotation.z = P[0] + bob; u.position.x = a ? Math.sin(t * 31) * 0.03 : 0; }
    if (stars) stars.rotation.y = t * 2.2;
    if (clockM) clockM.material.color.set((look === 'awake' || a) && Math.floor(t * 2) % 2 ? '#ff6b6b' : '#ffffff'); // ⏰ nhấp nháy đỏ nhịp 1 s
    if (a) M.vc.emissiveIntensity = 0.3 + Math.sin(t * 8) * 0.3;
    this.fx?.(t, ups, M, look); // gọi model.anim(t): this = bản trả về
  }
  return { setLook, anim, lod, top: 7.4 };
}
