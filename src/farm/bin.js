// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🤖 Rô-bốt nông dân "Win". Một mô hình duy nhất cho Trạm và ruộng, cao ≈ 0,9 m, mặt hướng +z.
// Mỗi Win = 4 lệnh vẽ (+1 khi giỏ đầy, +1 khi đang phun): thân gộp màu đỉnh (bánh, thân viên thuốc, đầu, màn hình, má, nón lá, ba lô, vòi, tay trái + giỏ),
// tay phải (vẫy / giơ giỏ), lưới tự sáng (dải bụng, 3 chấm ngày, bi ăng-ten; đổi màu đỉnh), mặt mắt (atlas 4 ô: tròn · cười · nheo · z z, đổi bằng offset UV).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const EYES = ['round', 'smile', 'squint', 'zz'];
function drawEyes(g, kind, w, h) {
  g.strokeStyle = g.fillStyle = '#22d3ee'; g.shadowColor = '#22d3ee'; g.shadowBlur = h * 0.16; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = h * 0.11;
  for (const sx of [-1, 1]) { const x = w / 2 + sx * w * 0.2, y = h * 0.5, r = h * 0.2;
    if (kind === 'round') { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.save(); g.shadowBlur = 0; g.fillStyle = '#e6fbff'; g.beginPath(); g.arc(x + r * 0.35, y - r * 0.35, r * 0.3, 0, 7); g.fill(); g.restore(); }
    else if (kind === 'smile') { g.beginPath(); g.moveTo(x - r, y + r * 0.5); g.lineTo(x, y - r * 0.6); g.lineTo(x + r, y + r * 0.5); g.stroke(); }
    else if (kind === 'squint') { g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.stroke(); }
    else { g.beginPath(); g.moveTo(x - r * 0.8, y - r * 0.7); g.lineTo(x + r * 0.8, y - r * 0.7); g.lineTo(x - r * 0.8, y + r * 0.7); g.lineTo(x + r * 0.8, y + r * 0.7); g.stroke(); } }
}
let atlas = null;
const eyeAtlas = () => { if (atlas) return atlas; const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d');
  EYES.forEach((k, i) => { g.save(); g.translate(i * 256, 0); drawEyes(g, k, 256, 128); g.restore(); });
  atlas = new THREE.CanvasTexture(c); atlas.colorSpace = THREE.SRGBColorSpace; return atlas; };

const tint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); return g; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s), sph = (r, s = 10) => new THREE.SphereGeometry(r, s, Math.max(6, s - 2));
let geo = null;
function geos() {
  if (geo) return geo;
  const P = [], put = (g, hex, x, y, z) => { g.translate(x, y, z); P.push(tint(g, hex)); };
  // bánh to giữa + 2 bánh phụ + ốp chắn bùn
  put(cyl(0.11, 0.11, 0.09, 16).rotateZ(Math.PI / 2), '#1f2937', 0, 0.11, 0.02); put(cyl(0.045, 0.045, 0.1, 10).rotateZ(Math.PI / 2), '#4fb3b0', 0, 0.11, 0.02);
  for (const sx of [-1, 1]) put(cyl(0.05, 0.05, 0.05, 10).rotateZ(Math.PI / 2), '#1f2937', sx * 0.13, 0.05, -0.1);
  put(box(0.22, 0.05, 0.22), '#64748b', 0, 0.215, 0);
  // thân viên thuốc, đầu + màn hình đen, má hồng
  put(new THREE.CapsuleGeometry(0.17, 0.1, 4, 14), '#f8fafc', 0, 0.4, 0);
  put(box(0.38, 0.27, 0.31), '#f8fafc', 0, 0.7, 0); put(box(0.29, 0.18, 0.03), '#0f172a', 0, 0.7, 0.146);
  for (const sx of [-1, 1]) put(sph(0.035, 8).scale(0.5, 0.8, 1), '#fda4af', sx * 0.168, 0.655, 0.115);
  // nón lá đội lệch + vành + ăng-ten
  { const hat = [tint(new THREE.ConeGeometry(0.275, 0.17, 18).translate(0, 0.085, 0), '#e9c46a'), tint(new THREE.TorusGeometry(0.27, 0.012, 5, 22).rotateX(Math.PI / 2).translate(0, 0.006, 0), '#c9a24a'), tint(cyl(0.008, 0.008, 0.26, 5).translate(0, 0.19, 0), '#64748b')];
    for (const g of hat) { g.rotateZ(-0.13); g.rotateX(-0.1); g.translate(0.015, 0.84, -0.01); P.push(g); } }
  // ba lô bình nước + vòi cong qua vai phải (−x)
  put(box(0.22, 0.26, 0.13), '#3aa7a3', 0, 0.42, -0.2); put(cyl(0.035, 0.035, 0.04, 8), '#64748b', 0, 0.55, -0.2);
  { const v = (x, y, z) => new THREE.Vector3(x, y, z), cv = new THREE.CatmullRomCurve3([v(-0.07, 0.54, -0.2), v(-0.16, 0.62, -0.1), v(-0.215, 0.6, 0.04), v(-0.21, 0.47, 0.22)]); P.push(tint(new THREE.TubeGeometry(cv, 10, 0.016, 5), '#64748b')); }
  // tay trái (+x) cầm giỏ tre, gộp vào thân
  { const L = [tint(sph(0.045, 8), '#cbd5e1'), tint(new THREE.CapsuleGeometry(0.034, 0.1, 3, 8).translate(0, -0.09, 0), '#cbd5e1'), tint(cyl(0.085, 0.06, 0.09, 12).translate(0, -0.31, 0.01), '#d9b46a'), tint(new THREE.TorusGeometry(0.086, 0.008, 4, 12).rotateX(Math.PI / 2).translate(0, -0.222, 0.01), '#b98f4a')];
    for (const g of L) { g.rotateX(-0.75); g.rotateZ(0.25); g.translate(0.2, 0.46, 0.02); P.push(g); } }
  const body = mergeGeometries(P);
  // tay phải: gốc ở vai (xoay quanh vai)
  const arm = mergeGeometries([tint(sph(0.045, 8), '#cbd5e1'), tint(new THREE.CapsuleGeometry(0.034, 0.1, 3, 8).translate(0, -0.09, 0), '#cbd5e1'), tint(box(0.022, 0.06, 0.03).translate(-0.024, -0.185, 0), '#64748b'), tint(box(0.022, 0.06, 0.03).translate(0.024, -0.185, 0), '#64748b')]);
  // lưới tự sáng: [dải bụng][3 chấm ngày][bi ăng-ten] (ghi lại khoảng đỉnh để đổi màu)
  const G = [], rng = {}; let at = 0; const add = (k, g, hex) => { const t = tint(g, hex); rng[k] = [at, t.attributes.position.count]; at += t.attributes.position.count; G.push(t); };
  add('belt', new THREE.TorusGeometry(0.168, 0.022, 6, 24).rotateX(Math.PI / 2).translate(0, 0.34, 0), '#4fb3b0');
  for (let i = 0; i < 3; i++) add(`d${i}`, sph(0.02, 8).scale(1, 1, 0.6).translate(-0.05 + i * 0.05, 0.47, 0.158), '#94a3b8');
  { const g = sph(0.032, 10); g.translate(0, 0.335, 0); g.rotateZ(-0.13); g.rotateX(-0.1); g.translate(0.015, 0.84, -0.01); add('lamp', g, '#ffe36a'); }
  const glow = mergeGeometries(G);
  const fruit = mergeGeometries(['#e3323f', '#f08a24', '#8fc86a', '#e3323f', '#f2c640'].map((c, i) => { const g = sph(0.034, 8); g.translate(Math.cos(i * 1.3) * 0.035 * (i ? 1 : 0), -0.29 + (i ? 0 : 0.025), 0.01 + Math.sin(i * 1.3) * 0.035 * (i ? 1 : 0)); g.rotateX(-0.75); g.rotateZ(0.25); g.translate(0.2, 0.46, 0.02); return tint(g, c); }));
  const drop = mergeGeometries([0, 1, 2, 3, 4].map((i) => tint(sph(0.025, 6).translate((i % 3 - 1) * 0.04, -i * 0.06, i * 0.07), '#ffffff')));
  geo = { body, arm, glow, rng, fruit, drop, eyes: new THREE.PlaneGeometry(0.26, 0.13) };
  return geo;
}
const LAMP = { yellow: '#ffd23f', green: '#4ade80', off: '#64748b' };

/** Một Win. Trả { g, set({ eyes, lamp, dots, wave, basket, lean, drops, dropColor, t }) , dispose }. */
export function makeWin() {
  const G = geos(), g = new THREE.Group(), up = new THREE.Group(); g.add(up);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const body = new THREE.Mesh(G.body, mat); body.castShadow = true; up.add(body);
  const arm = new THREE.Mesh(G.arm, mat); arm.position.set(-0.2, 0.46, 0.02); arm.rotation.z = -0.25; up.add(arm);
  const glowGeo = G.glow.clone(), glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); up.add(glow);
  const tex = eyeAtlas().clone(); tex.needsUpdate = true; tex.repeat.set(0.25, 1);
  const eyes = new THREE.Mesh(G.eyes, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); eyes.position.set(0, 0.7, 0.164); up.add(eyes);
  const fruit = new THREE.Mesh(G.fruit, mat); fruit.visible = false; up.add(fruit);
  const dropMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc' }), drops = new THREE.Mesh(G.drop, dropMat); drops.visible = false; up.add(drops);
  body.userData.win = g; // vùng trỏ chuột (bong bóng tên Win)
  const col = glowGeo.attributes.color, paint = (k, hex) => { const [a, n] = G.rng[k], c = new THREE.Color(hex); for (let i = a; i < a + n; i++) col.setXYZ(i, c.r, c.g, c.b); col.needsUpdate = true; };
  const st = {};
  function set(o) {
    if (o.eyes && o.eyes !== st.eyes) { st.eyes = o.eyes; tex.offset.x = Math.max(0, EYES.indexOf(o.eyes)) * 0.25; }
    if (o.lamp && o.lamp !== st.lamp) { st.lamp = o.lamp; paint('lamp', LAMP[o.lamp] || LAMP.yellow); }
    if (o.dots != null && o.dots !== st.dots) { st.dots = o.dots; for (let i = 0; i < 3; i++) paint(`d${i}`, i < o.dots ? '#fde047' : '#94a3b8'); }
    const t = o.t || 0;
    arm.rotation.set(o.basket === 'up' ? -1.5 : 0, 0, o.wave ? -2.4 + Math.sin(t / 160) * 0.45 : o.basket === 'up' ? -0.2 : -0.25);
    fruit.visible = o.basket === 'full' || o.basket === 'up';
    up.rotation.x = o.lean || 0;
    drops.visible = !!o.drops; if (o.drops) { dropMat.color.set(o.dropColor || '#7dd3fc'); const k = (t % 700) / 700; drops.position.set(-0.2, 0.42 - k * 0.3, 0.3 + k * 0.15); }
  }
  set({ eyes: 'round', lamp: 'yellow', dots: 0 });
  return { g, body, set, dispose() { glowGeo.dispose(); tex.dispose(); mat.dispose(); dropMat.dispose(); glow.material.dispose(); eyes.material.dispose(); } };
}
