// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Phòng thử pet (Vườn Pet, bước B0): mở bằng ?petlab=1, chỉ nạp chunk này (main.js không dựng văn phòng).
// Cảnh mẫu ban đêm như ảnh tham khảo: sàn gỗ ướt (phản chiếu giả bằng env map của bầu trời / trăng / đèn lồng, không phản chiếu
// thật), rặng tre, bụi cây hoa vàng, đèn lồng, trăng. Chọn loài (mèo / chó / ngỗng) rồi kiểu: 1 con, 3 kiểu của loài đứng cạnh nhau, hoặc đàn
// trộn mọi loài và kiểu rải trên sân: 20 con (vườn tối đa 20 pet, mốc đo ngân sách) hoặc 40 con (chỉ để tham khảo). Con xa vẽ bằng
// InstancedMesh (mỗi kiểu một đàn, 1–2 draw call), tối đa 6 con gần camera (tính chung mọi kiểu) là bản vừa (rig đầy đủ, vỏ lông thân + đuôi).
// Bảng đo: FPS, ms/khung (CPU + chờ GPU vẽ xong khi bấm "Đo"), draw call, tam giác. window.__petlab để đo bằng script.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCat, createCatHerd, petUniforms, STYLES, strideOf, advanceGait } from './pet-cat.js';

document.body.innerHTML = '';
document.title = 'Pet lab · mèo, chó, ngỗng, heo, rắn';
const css = document.createElement('style');
css.textContent = `body{margin:0;background:#0b1020;overflow:hidden;font:13px Inter,system-ui,sans-serif;color:#e2e8f0}
.pl-ui{position:fixed;left:12px;top:12px;z-index:2;display:grid;gap:6px;padding:10px 12px;border-radius:12px;background:rgba(11,16,32,.78);border:1px solid rgba(255,255,255,.12);max-width:min(560px,calc(100vw - 24px))}
.pl-ui b{font-size:14px}.pl-row{display:flex;gap:5px;flex-wrap:wrap;align-items:center}
.pl-ui button{padding:5px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#e2e8f0;font:inherit;cursor:pointer}
.pl-ui button.on{border-color:#f472b6;background:rgba(244,114,182,.22)}
.pl-stats{font:12px ui-monospace,Menlo,monospace;color:#a5b4fc;white-space:pre}`;
document.head.appendChild(css);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 80);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const rng = (() => { let s = 3; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const rr = (a, b) => a + (b - a) * rng();
const tint = (geo, hex, k = 0) => { // tô màu đỉnh (để gộp nhiều khối khác màu thành 1 mesh), k = độ lệch màu ngẫu nhiên
  const c = new THREE.Color(hex), n = geo.attributes.position.count, col = new Float32Array(n * 3);
  const cc = c.clone().offsetHSL(rr(-k, k) * 0.1, 0, rr(-k, k) * 0.12);
  for (let i = 0; i < n; i++) cc.toArray(col, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (geo.attributes.uv) geo.deleteAttribute('uv'); // cảnh không dùng texture: bỏ uv để mọi khối cùng thuộc tính, gộp được
  return geo.index ? geo.toNonIndexed() : geo;
};
const canvasTex = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
};

// ---------- Bầu trời, trăng ----------
const sky = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#050b24'); gr.addColorStop(0.55, '#14306e'); gr.addColorStop(1, '#2b4f99'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
scene.background = sky;
scene.fog = new THREE.Fog('#132a5e', 9, 26);
const moonTex = canvasTex(256, 256, (g) => {
  const gl = g.createRadialGradient(128, 128, 40, 128, 128, 128); gl.addColorStop(0, 'rgba(220,232,255,0.9)'); gl.addColorStop(0.45, 'rgba(160,190,255,0.25)'); gl.addColorStop(1, 'rgba(120,150,255,0)');
  g.fillStyle = gl; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#eef3ff'; g.beginPath(); g.arc(128, 128, 46, 0, 7); g.fill();
  g.fillStyle = 'rgba(150,165,200,0.35)'; for (const [x, y, r] of [[112, 116, 10], [140, 140, 14], [136, 106, 6], [114, 146, 7]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
});
const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false }));
moon.position.set(-2.6, 3.4, -7); moon.scale.setScalar(3.2); scene.add(moon);

// ---------- Ánh sáng: ấm / lạnh tách nhau ----------
// Đèn lồng cam vàng chiếu nghiêng từ phía trước bên phải (ánh chính). Trăng xanh lạnh từ phía sau bên trái: tạo viền sáng
// (đèn thật + uRimDir trong shader mèo cùng hướng). Bán cầu xanh rất nhẹ cho vùng tối khỏi đen kịt.
scene.add(new THREE.HemisphereLight('#5a74b8', '#2a1e14', 0.25));
const moonLight = new THREE.DirectionalLight('#a8c2ff', 1.7); moonLight.position.set(-1.5, 3, -4); scene.add(moonLight);
petUniforms.uRimDir.value.copy(moonLight.position).normalize();
const lanternKey = new THREE.DirectionalLight('#ffc89a', 2.0); lanternKey.position.set(1.6, 1.25, 2.4); scene.add(lanternKey);
const coolFill = new THREE.DirectionalLight('#8fa6e0', 0.35); coolFill.position.set(-2.2, 1, 1.6); scene.add(coolFill); // ánh trời bên trái, lạnh, rất yếu

// ---------- Sàn ván gỗ, hơi ướt ----------
// Ván 25 cm chạy ngang, mỗi ván một tông nâu, vân gỗ uốn lượn + mắt gỗ, khe ván tối và lõm (bump). Độ nhám vừa (phản chiếu mờ),
// chỗ ướt nhẵn hơn một chút, không thành mặt gương.
const PLANKS = 16;
const plankGaps = (g, w, h, gap) => { for (let i = 0; i < PLANKS; i++) { const y = (i * h) / PLANKS; g.fillStyle = gap; g.fillRect(0, y + h / PLANKS - 3, w, 3); g.fillRect((i * 173) % w, y, 3, h / PLANKS); } };
const plank = canvasTex(512, 512, (g, w, h) => {
  const ph = h / PLANKS;
  for (let i = 0; i < PLANKS; i++) {
    const y = i * ph, k = rr(-16, 14);
    g.fillStyle = `rgb(${118 + k},${80 + k * 0.7},${54 + k * 0.5})`; g.fillRect(0, y, w, ph);
    for (let j = 0; j < 14; j++) { // vân gỗ: đường lượn dài, tối và sáng xen kẽ
      const y0 = y + rr(3, ph - 4), amp = rr(0.6, 2.2), fr = rr(0.008, 0.02), ph0 = rr(0, 6);
      g.strokeStyle = rng() < 0.6 ? `rgba(58,34,20,${rr(0.25, 0.45).toFixed(2)})` : `rgba(176,132,96,${rr(0.15, 0.3).toFixed(2)})`; g.lineWidth = rr(0.8, 2);
      g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * fr + ph0) * amp); g.stroke();
    }
    if (rng() < 0.4) { const x = rr(20, w - 20), cy = y + ph / 2; g.fillStyle = 'rgba(52,30,18,0.55)'; g.beginPath(); g.ellipse(x, cy, rr(5, 9), rr(2.5, 4), 0, 0, 7); g.fill(); } // mắt gỗ
  }
  plankGaps(g, w, h, '#140c08');
});
plank.wrapS = plank.wrapT = THREE.RepeatWrapping; plank.repeat.set(5, 4); plank.anisotropy = 8;
const bump = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); plankGaps(g, w, h, '#000'); }, false);
bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.copy(plank.repeat);
// Độ nhám (nhân với roughness = 1): nền 0,62, vệt ướt mờ dần xuống ~0,38.
const wet = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#9e9e9e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 18; i++) { const x = rr(0, w), y = rr(0, h), r = rr(20, 60), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(96,96,96,0.9)'); gr.addColorStop(1, 'rgba(96,96,96,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); } }, false);
wet.wrapS = wet.wrapT = THREE.RepeatWrapping; wet.repeat.set(3, 3);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 16), new THREE.MeshStandardMaterial({ map: plank, bumpMap: bump, bumpScale: 2, roughness: 1, roughnessMap: wet, metalness: 0, envMapIntensity: 0.55, color: '#b8a89a' }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);
// Môi trường để sàn ướt "phản chiếu" trời, trăng, đèn lồng (PMREM từ một cảnh phụ rất nhẹ).
{
  const env = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide }));
  env.add(dome);
  const glow = (c, p, s) => { const m = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8), new THREE.MeshBasicMaterial({ color: c })); m.position.copy(p); env.add(m); };
  glow('#c9d6f5', new THREE.Vector3(-4, 6, -12), 0.8); glow('#ffb35c', new THREE.Vector3(2.2, 2.2, -2.2), 0.35); glow('#ffb35c', new THREE.Vector3(-2.3, 2.4, -1.8), 0.3);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.02).texture;
  pm.dispose();
}

// ---------- Tre, bụi cây, hoa vàng, đèn lồng (gộp theo vật liệu: ít draw call) ----------
{
  const stalks = [], leaves = [], bush = [], petals = [], stems = [];
  const bamboo = (x, z, h) => {
    const r = rr(0.035, 0.06), seg = Math.round(h / 0.38);
    for (let i = 0; i < seg; i++) { // từng đốt + mắt tre
      const s = new THREE.CylinderGeometry(r, r * 1.02, 0.37, 8); s.translate(x, i * 0.38 + 0.19, z);
      stalks.push(tint(s, i % 2 ? '#3f7a34' : '#4b8a3b', 1));
      const node = new THREE.CylinderGeometry(r * 1.12, r * 1.12, 0.025, 8); node.translate(x, i * 0.38 + 0.37, z); stalks.push(tint(node, '#a7b26b'));
    }
    for (let k = 0; k < 9; k++) { // chùm lá ở phần trên
      const lf = new THREE.PlaneGeometry(0.045, 0.26); lf.translate(0, 0.13, 0); lf.rotateZ(rr(0.7, 1.4) * (rng() < 0.5 ? -1 : 1)); lf.rotateY(rr(0, 6.28));
      lf.translate(x, rr(h * 0.55, h * 1.02), z); leaves.push(tint(lf, '#3f8d3a', 1));
    }
  };
  for (let i = 0; i < 9; i++) bamboo(rr(1, 2.8), rr(-3.2, -1.7), rr(3.2, 4.8));
  for (let i = 0; i < 5; i++) bamboo(rr(-3, -1.8), rr(-3.4, -2.2), rr(3, 4.2));
  // Bụi cây: cầu gộp đỉnh rồi méo theo hàm của vị trí (đỉnh chung dịch như nhau nên mặt liền, không vỡ mảnh).
  const blob = (x, z, s, c) => {
    const g = mergeVertices(new THREE.IcosahedronGeometry(s, 3).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, ph = rr(0, 9);
    for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), k = 1 + 0.16 * Math.sin(X * 11 + ph) * Math.sin(Z * 9 + ph) + 0.1 * Math.sin(Y * 13); p.setXYZ(i, X * k, Y * k * 0.72, Z * k); }
    g.computeVertexNormals(); g.translate(x, s * 0.5, z); bush.push(tint(g, c, 1));
  };
  for (let i = 0; i < 14; i++) blob((i % 2 ? 1 : -1) * rr(1.1, 3.4), rr(-2.6, -1.1), rr(0.28, 0.5), i % 3 ? '#356d3a' : '#43834a');
  const yellow = (x, y, z) => {
    for (let k = 0; k < 6; k++) { const p = new THREE.SphereGeometry(0.045, 8, 5); p.scale(0.9, 0.22, 0.7); p.translate(0, 0, 0.05); p.rotateY((k / 6) * 6.28); p.rotateX(0.9); p.translate(x, y, z); petals.push(tint(p, '#ffd21f', 1)); }
    const c = new THREE.SphereGeometry(0.014, 6, 4); c.translate(x, y + 0.004, z + 0.01); petals.push(tint(c, '#e08a12'));
    const st = new THREE.CylinderGeometry(0.005, 0.006, y, 4); st.translate(x, y / 2, z); stems.push(tint(st, '#3d7a2c'));
  };
  for (let i = 0; i < 46; i++) { const side = i % 2 ? 1 : -1; yellow(side * rr(0.9, 3), rr(0.35, 0.85), rr(-2.4, -0.8)); }
  const mat = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...o });
  scene.add(new THREE.Mesh(mergeGeometries([...stalks, ...stems, ...bush]), mat({})));
  scene.add(new THREE.Mesh(mergeGeometries(leaves), mat({ side: THREE.DoubleSide })));
  scene.add(new THREE.Mesh(mergeGeometries(petals), mat({ emissive: '#5a3a00', roughness: 0.55 })));
  // Đèn lồng giấy đỏ cam treo trên cành; 2 đèn sau rặng tre kèm đèn điểm ấm.
  for (const [x, y, z] of [[1.4, 1.9, -1.2], [-1.7, 2.1, -1.4], [1.25, 1.35, 1.7]]) { // 2 đèn sau rặng tre + 1 đèn phía trước bên phải (nguồn ánh ấm chiếu vào mèo)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10).scale(1, 1.2, 1), new THREE.MeshStandardMaterial({ color: '#ff8a3d', emissive: '#ff6a1a', emissiveIntensity: 1.6, roughness: 0.7 }));
    body.position.set(x, y, z); scene.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10), new THREE.MeshStandardMaterial({ color: '#3a2412' })); cap.position.set(x, y + 0.2, z); scene.add(cap);
    if (z < 0) { const L = new THREE.PointLight('#ffad5c', 5, 5, 1.6); L.position.set(x, y, z); scene.add(L); } // đèn trước: ánh đã có ở lanternKey, bỏ đèn điểm cho nhẹ
  }
}

// ---------- Pet: 1 con, 3 kiểu một loài đứng cạnh nhau, hoặc đàn 20 / 40 con trộn mọi loài, mọi kiểu ----------
const KINDS = Object.keys(STYLES); // mèo ngau / cute / goofy, chó phuquoc / corgi / pug
const GAP = { cat: 0.82, dog: 1.08, goose: 0.9, pig: 1.05, snake: 1.35 }; // khoảng cách 3 con đứng cạnh nhau (nhìn nghiêng không chồng nhau)
const SPECIES = [...new Set(KINDS.map((k) => STYLES[k].species))], kindsOf = (sp) => KINDS.filter((k) => STYLES[k].species === sp);
const NEAR_MAX = 6, NEAR_LOW = 4, HERD = 40;
// Số con bản vừa tự hạ 6 -> 4 khi máy không kịp (khoảng cách khung trung bình 2 s > 18 ms, tức dưới ~55 FPS), nâng lại khi
// ổn định 5 s dưới 17,2 ms; vừa nâng mà lại tụt thì giữ 4 thêm 30 s (có trễ, không nhảy qua lại). Đo bằng khoảng cách giữa
// các khung thật (gồm cả GPU); ngưỡng phải trên 16,7 ms vì màn 60 Hz khoá nhịp khung ở đó.
let nearMax = NEAR_MAX;
const blobTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
const blobGeo = new THREE.PlaneGeometry(0.42, 0.95).rotateX(-Math.PI / 2).translate(0, 0.004, -0.15);
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
const mkCat = (style, lod) => { const c = createCat({ style, lod }); c.root.add(new THREE.Mesh(blobGeo, blobMat)); c.root.visible = false; scene.add(c.root); return c; };
// Mỗi kiểu: 1 con bản đầy đủ + 6 con bản vừa (chỉ tối đa 6 con gần camera nhất hiện bản vừa, tính chung mọi kiểu).
const heroes = {}, near = {}, herds = {};
for (const k of KINDS) { heroes[k] = mkCat(k, 'full'); heroes[k].h = new THREE.Box3().setFromObject(heroes[k].root).max.y; near[k] = []; for (let i = 0; i < NEAR_MAX; i++) near[k].push(mkCat(k, 'mid')); }
// Vị trí tối đa 40 con (20 con dùng 20 vị trí đầu): rải trên sân trước rặng tre, không chồng nhau; kiểu xen kẽ.
const spots = [];
for (let tries = 0; spots.length < HERD && tries < 5000; tries++) { // có giới hạn lần thử: đổi hằng số cũng không treo trang
  const p = new THREE.Vector3(rr(-4.4, 4.4), 0, rr(-1.2, 3.6));
  if (spots.every((q) => q.distanceTo(p) > 0.85)) { p.yaw = rr(-Math.PI, Math.PI); p.kind = KINDS[spots.length % KINDS.length]; p.c = p.clone(); p.a = rr(0, 6.28); p.g = {}; spots.push(p); }
}
for (const k of KINDS) {
  const mine = spots.filter((p) => p.kind === k); mine.forEach((p, i) => { p.hi = i; });
  herds[k] = createCatHerd(Math.max(1, mine.length), k); herds[k].meshes.forEach((m) => scene.add(m));
}
const herdBlob = new THREE.InstancedMesh(blobGeo, blobMat, HERD); scene.add(herdBlob);
let mode = 1, kind = 'ngau', species = 'cat', shellsOn = true;
const CATS = KINDS.flatMap((k) => [heroes[k], ...near[k]]), allCats = () => CATS; // mảng cố định: không cấp phát mỗi khung
const tmpV = new THREE.Vector3(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), UPY = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
const slot = Object.fromEntries(KINDS.map((k) => [k, new Array(NEAR_MAX).fill(null)])); // slot[kiểu][j] = chỉ số con trong đàn đang dùng bản vừa near[kiểu][j]
function placeHerd() {
  // 6 con gần camera nhất (mọi kiểu) dùng bản vừa của kiểu đó, còn lại vẽ instanced (ô của con đang ở bản vừa thu về 0).
  // Gán ổn định: con còn trong nhóm gần thì giữ slot (không nhảy hình, không cắt ngang hoạt ảnh); con mới chỉ thay con
  // đang ở slot khi gần hơn nó rõ rệt (trễ 0,4 m) để không đổi qua lại khi hai con cách camera gần bằng nhau.
  const d = spots.map((p) => p.distanceTo(camera.position));
  const want = d.map((x, i) => [x, i]).filter((x) => x[1] < mode).sort((a, b) => a[0] - b[0]).slice(0, nearMax).map((x) => x[1]);
  const farthestWanted = Math.max(...want.map((i) => d[i]));
  const isHeld = (i) => slot[spots[i].kind].includes(i);
  for (const k of KINDS) for (let j = 0; j < NEAR_MAX; j++) {
    const i = slot[k][j];
    if (i != null && (i >= mode || (!want.includes(i) && d[i] > farthestWanted + 0.4))) slot[k][j] = null; // xa hẳn rồi mới nhả slot
  }
  // Tổng số con bản vừa (mọi kiểu) không quá nearMax: thiếu chỗ cho con mới gần hơn thì nhả con đang giữ (trong dải trễ) xa nhất trước.
  const need = want.filter((i) => !isHeld(i));
  const extra = KINDS.flatMap((k) => slot[k].filter((i) => i != null && !want.includes(i))).sort((x, y) => d[y] - d[x]);
  let held = KINDS.reduce((n, k) => n + slot[k].filter((i) => i != null).length, 0);
  while (held + need.length > nearMax && extra.length) { const i = extra.shift(), sl = slot[spots[i].kind]; sl[sl.indexOf(i)] = null; held--; }
  for (const i of need) { const sl = slot[spots[i].kind], j = sl.indexOf(null); if (j >= 0) sl[j] = i; }
  spots.forEach((p, i) => {
    const hide = slot[p.kind].includes(i) || i >= mode; // đang ở bản vừa, hoặc ngoài số con của chế độ (20 / 40)
    tmpQ.setFromAxisAngle(UPY, p.yaw); tmpV.copy(p); tmpV.y += p.g.amt ? Math.abs(Math.sin(Math.PI * p.g.ph)) * 0.012 * p.g.amt : 0; tmpM.compose(tmpV, tmpQ, ONE); // xa: chỉ nhún thân
    herds[p.kind].set(p.hi, hide ? ZERO : tmpM); herdBlob.setMatrixAt(i, hide ? ZERO : tmpM);
  });
  for (const k of KINDS) {
    herds[k].commit();
    near[k].forEach((c, j) => { const i = slot[k][j]; c.root.visible = i != null; if (i != null) { const q = spots[i]; c.root.position.copy(q); c.root.rotation.y = q.yaw; c.gait(q.g.ph, q.g.amt, q.g.run); } });
  }
  herdBlob.instanceMatrix.needsUpdate = true;
}
// mode 1: một con kiểu đang chọn · 3: ba kiểu của loài đang chọn đứng cạnh nhau · 20 / 40: đàn trộn mọi loài, mọi kiểu (20 = số pet tối đa của vườn).
const herdMode = () => mode >= 20;
function setMode(m) {
  mode = m;
  for (const k of KINDS) herds[k].meshes.forEach((x) => { x.visible = herdMode(); });
  herdBlob.visible = herdMode();
  allCats().forEach((c) => { c.root.visible = false; });
  if (herdMode()) { camera.position.set(0, 2.6, 8.4); controls.target.set(0, 0.25, 1.1); for (const k of KINDS) slot[k].fill(null); placeHerd(); }
  else {
    kindsOf(species).forEach((k, i) => { const c = heroes[k]; c.root.visible = m === 3 || k === kind; c.root.position.set(m === 3 ? (i - 1) * GAP[species] : 0, 0, 0); });
    view('front');
    wst.clear(); resetGaits(); if (walk !== 'stand') walkCam();
  }
  sync();
}
// Ba góc nhìn giống ảnh mẫu: chính diện, nghiêng (mèo quay sang phải), sau lưng (mèo quay đi, thấy lưng và đuôi).
// Camera luôn ở phía trước sân (tre, hoa làm nền như ảnh mẫu); xoay con mèo thay vì đưa camera vào giữa bụi cây.
function view(v) {
  const t = { front: [0, [0.05, 0.52, 2.15], [0, 0.38, 0]], side: [Math.PI / 2, [0.1, 0.5, 2.25], [0, 0.36, 0]], back: [-2.55, [0.35, 0.56, 2.15], [0, 0.34, 0]] }[v];
  for (const k of KINDS) heroes[k].root.rotation.y = t[0];
  // 3 con: lùi camera cho vừa khung. Con cao hơn mèo (chó Ngầu chân dài) thì phóng cả khung nhìn theo chiều cao.
  const far = mode === 3 ? 1.75 * GAP[species] / GAP.cat : 1, hs = mode === 3 ? 1 : Math.max(1, heroes[kind].h / 0.87); // 0,87 m: con mèo cao nhất (Sẹo, tính cả tai, hoa); 3 con: khung đã rộng theo khoảng cách
  camera.position.set(t[1][0] * far * hs, (t[1][1] + (far - 1) * 0.12) * hs, t[1][2] * far * hs); controls.target.set(t[2][0], t[2][1] * hs, t[2][2]); controls.update();
}
const setKind = (k) => { kind = k; species = STYLES[k].species; setMode(mode); };
const setSpecies = (sp) => { if (sp !== species) setKind(kindsOf(sp)[0]); };

// ---------- Dáng đi (G0): cho pet đi qua lại / chạy / quay tại chỗ để xem chân bước ----------
// 1 con / 3 kiểu: mỗi con một làn song song trục x (camera nhìn ngang thấy rõ chân), tới đầu làn thì quay tại chỗ (≤ 180°/s, chân dậm)
// rồi đi ngược lại. Quay: đứng giữa, quay 90° rồi nghỉ 0,6 s. Đàn 20 / 40: mỗi con đi vòng tròn bán kính 0,5 m quanh chỗ của nó
// (con gần: bản vừa có bước chân; con xa: chỉ nhún thân). Pha bước theo quãng đường thật (advanceGait), như trong vườn.
const SPEED = { cat: [0.6, 2.0], dog: [1.0, 2.8], goose: [0.5, 1.4], pig: [0.5, 1.2], snake: [0.4, 1.0] };
let walk = 'stand';
const wst = new Map(); // con (hero) → { x, z, yaw, dir, pause, g }
const TURN = Math.PI; // 180°/s
const turnTo = (o, yawT, dt) => { const d = Math.atan2(Math.sin(yawT - o.yaw), Math.cos(yawT - o.yaw)), m = Math.max(-TURN * dt, Math.min(TURN * dt, d)); o.yaw += m; return [Math.abs(d) - Math.abs(m), m]; };
function walkHeroes(dt, t) {
  if (herdMode()) return;
  kindsOf(species).forEach((k, i) => {
    const c = heroes[k]; if (!c.root.visible) return;
    let o = wst.get(c);
    const lane = mode === 3 ? (i - 1) * 0.75 : 0;
    if (!o) { o = { x: 0, z: lane, yaw: c.root.rotation.y, dir: 1, pause: 0, g: {} }; wst.set(c, o); }
    const run = walk === 'run', R = run ? 2.4 : 1.3, v = SPEED[STYLES[k].species][run ? 1 : 0];
    let ds = 0, dyaw = 0;
    if (walk === 'walk' || walk === 'run') {
      const tx = o.dir * R, yawT = o.dir > 0 ? Math.PI / 2 : -Math.PI / 2, [left, m] = turnTo(o, yawT, dt); dyaw = m;
      if (left < 0.05) { const step = Math.min(v * dt, Math.abs(tx - o.x)); o.x += Math.sign(tx - o.x) * step; ds = step; if (Math.abs(tx - o.x) < 1e-3) o.dir = -o.dir; }
      o.z += (lane - o.z) * Math.min(1, dt * 3);
    } else if (walk === 'turn') {
      o.x += -o.x * Math.min(1, dt * 3);
      if (o.pause > 0) o.pause -= dt; else { const [left, m] = turnTo(o, o.goal ?? (o.goal = o.yaw + Math.PI / 2), dt); dyaw = m; if (left < 1e-3) { o.goal = o.yaw + Math.PI / 2; o.pause = 0.6; } }
    } else if (walk === 'curve' || walk === 'zigzag') { // rượt mồi: mồi chạy theo đường cong số 8 / zíc zắc, có lúc lao nhanh
      const sp = SPEED[STYLES[k].species], burst = Math.max(0, Math.sin(t * 0.9 + i)) ** 3, vL = sp[0] * (1.1 + 1.6 * burst);
      const f = walk === 'curve' ? (a) => [1.7 * Math.sin(a), lane * 1.6 + 0.75 * Math.sin(2 * a)] : (a) => { const u = ((a / (2 * Math.PI)) % 1 + 1) % 1, x = -2 + 4 * (u < 0.5 ? u * 2 : 2 - u * 2), seg = (x + 2) / 0.8; return [x, lane * 1.6 + 0.45 * (1 - 2 * Math.abs((seg % 2) - 1)) * (u < 0.5 ? 1 : -1)]; };
      o.la ??= 0; const p0 = f(o.la), p1 = f(o.la + 0.01), dl = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 0.01 || 1; o.la += (vL * dt) / dl;
      const [tx, tz] = f(o.la), dx = tx - o.x, dz = tz - o.z, dist = Math.hypot(dx, dz);
      if (dist > 0.05) { const [, m] = turnTo(o, Math.atan2(dx, dz), dt * 2); dyaw = m; } // đang đi: quay tối đa 360°/s
      const want = Math.min(sp[1], dist * 2.2), acc = want > (o.v || 0) ? 2.5 : 4; // có đà: tăng tốc 2,5 m/s², hãm 4 m/s²
      o.v = (o.v || 0) + Math.max(-acc * dt, Math.min(acc * dt, want - (o.v || 0)));
      ds = o.v * dt; o.x += Math.sin(o.yaw) * ds; o.z += Math.cos(o.yaw) * ds;
    }
    advanceGait(o.g, c.stride, ds, dyaw, dt, walk === 'curve' || walk === 'zigzag' ? (o.v || 0) > SPEED[STYLES[k].species][0] * 1.5 : run);
    c.root.position.set(o.x, 0, o.z); c.root.rotation.y = o.yaw; c.gait(o.g.ph, o.g.amt, o.g.run);
  });
}
function walkSpots(dt) {
  const run = walk === 'run';
  for (const p of spots) {
    let ds = 0, dyaw = 0;
    if (walk !== 'stand') {
      const v = SPEED[STYLES[p.kind].species][run ? 1 : 0] * (walk === 'curve' || walk === 'zigzag' ? 1 + Math.max(0, Math.sin(p.a * 0.7)) ** 3 : 1), r = 0.5, da = (v * dt) / r;
      p.a += da; ds = v * dt; dyaw = da;
      const ox = p.x, oz = p.z; p.x = p.c.x + Math.cos(p.a) * r; p.z = p.c.z + Math.sin(p.a) * r; ds = Math.hypot(p.x - ox, p.z - oz);
      p.yaw = Math.atan2(p.x - ox, p.z - oz);
    }
    advanceGait(p.g, strideOf(p.kind), ds, walk === 'turn' ? dyaw : 0, dt, run);
  }
}
function walkCam() {
  const hs = mode === 3 ? 1 : Math.max(1, heroes[kind].h / 0.87), far = walk === 'run' ? 1.6 : 1;
  if (walk === 'curve' || walk === 'zigzag') { camera.position.set(0, mode === 3 ? 6.4 : 5.4, mode === 3 ? 5.2 : 3.9); controls.target.set(0, 0, mode === 3 ? 0.5 : 0.1); } // rượt: nhìn chéo từ trên thấy đường cong
  else { camera.position.set(0, 0.7 * hs * far, (mode === 3 ? 5.6 : 5) * hs * far); controls.target.set(0, 0.3 * hs, 0); }
  controls.update();
}
function setWalk(w) {
  walk = w;
  if (herdMode() || w === 'stand') { sync(); return; } // Đứng: dừng tại chỗ, chân / thân thu về dáng đứng (rắn cuộn lại) trong ~1 s
  wst.clear(); resetGaits(); setMode(mode); // setMode: đặt lại vị trí các con, góc nhìn đi bộ
}
function resetGaits() { for (const c of CATS) c.gait(0, 0, 0); }

// ---------- Nhìn theo chuột ----------
const mouse = new THREE.Vector2(), ray = new THREE.Raycaster(), plane = new THREE.Plane(), hitP = new THREE.Vector3(), headW = new THREE.Vector3(), local = new THREE.Vector3();
addEventListener('pointermove', (e) => { mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); });
function aim(c) {
  headW.copy(c.headAt).applyMatrix4(c.root.matrixWorld);
  plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(hitP).negate(), headW);
  ray.setFromCamera(mouse, camera);
  if (!ray.ray.intersectPlane(plane, hitP)) return;
  c.root.worldToLocal(local.copy(hitP)).sub(c.headAt);
  c.lookAt(Math.atan2(local.x, Math.max(0.05, local.z)) * 0.8, Math.atan2(local.y, Math.hypot(local.x, Math.max(0.05, local.z))) * 0.8);
}

// ---------- Giao diện ----------
const ui = document.createElement('div');
ui.className = 'pl-ui';
const ICON = { ngau: '😎', cute: '🥰', goofy: '🤪' }, SP_ICON = { cat: '🐱 Mèo', dog: '🐶 Chó', goose: '🪿 Ngỗng', pig: '🐷 Heo', snake: '🐍 Rắn' };
const ACT = { yawn: '😮 Ngáp', lick: '👅 Liếm vuốt', tilt: '🤔 Nghiêng đầu', bounce: '🎵 Nhún nhảy', tongue: '😛 Lè lưỡi', wink: '😜 Nheo mắt', sneeze: '🤧 Hắt xì', trip: '🙃 Vấp',
  alert: '👀 Nhìn xa', pant: '😛 Thở hổn hển', wiggle: '🍑 Ngoáy mông', wheeze: '😤 Thở khò khè', nosey: '👅 Liếm mũi', flop: '🫠 Ngồi phịch', snort: '🐽 Khịt mũi', snore: '😴 Ngáy', sway: '🐍 Ngóc đầu', hood: '😤 Xoè mang', peek: '👀 Ló đầu', playdead: '💀 Giả chết',
  patrol: '🫡 Đi tuần', honk: '📢 Quác', flap: '🪽 Vỗ cánh', hiss: '😠 Rít doạ', fluff: '☁️ Rũ lông' };
ui.innerHTML = `<b>🐾 Pet lab · mèo, chó, ngỗng, heo, rắn</b>
  <div class="pl-row">${SPECIES.map((sp) => `<button data-sp="${sp}">${SP_ICON[sp] || sp}</button>`).join('')}<span style="width:6px"></span><span class="pl-kinds"></span></div>
  <div class="pl-row"><button data-mode="1">1 con</button><button data-mode="3">3 kiểu</button><button data-mode="20">20 con</button><button data-mode="40" title="Chỉ để tham khảo: vườn tối đa 20 pet">40</button><span style="width:6px"></span>
  <button data-view="front">Chính diện</button><button data-view="side">Nghiêng</button><button data-view="back">Sau</button></div>
  <div class="pl-row">Dáng đi: <button data-walk="stand">🧍 Đứng</button><button data-walk="walk">🚶 Đi qua lại</button><button data-walk="run">🏃 Chạy qua lại</button><button data-walk="turn">🔄 Quay tại chỗ</button><button data-walk="curve" title="Rượt mồi theo đường số 8, có lúc lao nhanh">〰️ Rượt đường cong</button><button data-walk="zigzag" title="Rượt mồi chạy zíc zắc: góc gấp, xem thân có cong theo không">⚡ Zíc zắc</button></div>
  <div class="pl-row"><button data-shell>Lớp vỏ lông</button><span class="pl-acts"></span><button data-measure>⏱ Đo 120 khung</button></div>
  <div class="pl-stats"></div>`;
document.body.appendChild(ui);
const statsEl = ui.querySelector('.pl-stats');
function sync() {
  ui.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', +b.dataset.mode === mode));
  ui.querySelectorAll('[data-sp]').forEach((b) => b.classList.toggle('on', b.dataset.sp === species));
  ui.querySelector('.pl-kinds').innerHTML = kindsOf(species).map((k) => `<button data-kind="${k}" class="${k === kind ? 'on' : ''}">${ICON[STYLES[k].kind]} ${STYLES[k].name}</button>`).join('');
  ui.querySelector('[data-shell]').classList.toggle('on', shellsOn);
  ui.querySelectorAll('[data-walk]').forEach((b) => b.classList.toggle('on', b.dataset.walk === walk));
  ui.querySelector('.pl-acts').innerHTML = heroes[kind].acts.map((a) => `<button data-act="${a}">${ACT[a]}</button>`).join('');
  allCats().forEach((c) => c.setShells(shellsOn));
}
ui.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sp) setSpecies(b.dataset.sp);
  if (b.dataset.kind) setKind(b.dataset.kind);
  if (b.dataset.mode) setMode(+b.dataset.mode);
  if (b.dataset.walk) setWalk(b.dataset.walk);
  if (b.dataset.view) { if (herdMode()) setMode(1); walk = 'stand'; wst.clear(); resetGaits(); view(b.dataset.view); sync(); }
  if (b.dataset.shell != null) { shellsOn = !shellsOn; sync(); }
  if (b.dataset.act) { if (herdMode()) setMode(1); heroes[kind].play(b.dataset.act); }
  if (b.dataset.measure != null) { statsEl.textContent = 'Đang đo…'; holdUntil = Infinity; measure(120).then((r) => { statsEl.textContent = fmt(r); holdUntil = performance.now() + 15000; }); }
});

// ---------- Vòng vẽ + đo ----------
const clock = new THREE.Clock();
let frames = 0, fps = 0, cpu = 0, lastStat = performance.now(), lastPlace = 0, holdUntil = 0; // holdUntil: giữ kết quả "Đo" trên thanh số đo
let simT = 0; // fixDt: bước giả lập cố định (script đo / chụp khi tab bị ẩn, requestAnimationFrame không chạy)
function step(fixDt) {
  const dt = fixDt ?? Math.min(clock.getDelta(), 0.05), t = fixDt ? (simT += fixDt) : (simT = clock.elapsedTime);
  controls.update();
  if (herdMode()) { walkSpots(dt); if (walk !== 'stand' || t - lastPlace > 0.5) { lastPlace = t; placeHerd(); } }
  else if (walk !== 'stand' || wst.size) walkHeroes(dt, t); // Đứng sau khi đi: vẫn chạy để dáng đi thu dần
  herds[kind].setTime(t);
  for (const c of allCats()) if (c.root.visible) { c.root.updateMatrixWorld(); aim(c); c.update(t, dt); }
  renderer.render(scene, camera);
  return dt;
}
const info = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
const fmt = (r) => `${mode} con · đo ${r.n} khung: ${r.ms.toFixed(2)} ms/khung (CPU + chờ GPU, p90 ${r.p90.toFixed(2)})${r.gpu != null ? ` · GPU ${r.gpu.toFixed(2)} ms` : ''} · ${r.calls} draw call · ${(r.tris / 1000).toFixed(0)}k tam giác`;
// Đo đồng bộ: mỗi khung đọc 1 điểm ảnh (buộc chờ GPU vẽ xong; gl.finish của Chrome không chờ) => ms/khung gồm cả CPU lẫn GPU.
// Có EXT_disjoint_timer_query_webgl2 thì đo thêm riêng thời gian GPU. Lấy trung vị và p90.
const px1 = new Uint8Array(4);
async function measure(n = 120) {
  const gl = renderer.getContext(), ts = [], gpu = [], ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1);
  for (let i = 0; i < 10; i++) { step(); sync(); }
  const qs = [];
  for (let i = 0; i < n; i++) {
    let q = null;
    if (ext) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
    const a = performance.now(); step();
    if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); qs.push(q); }
    sync(); ts.push(performance.now() - a);
    if (i % 30 === 29) await new Promise((r) => setTimeout(r));
  }
  await new Promise((r) => setTimeout(r, 50));
  for (const q of qs) { if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
  ts.sort((a, b) => a - b); gpu.sort((a, b) => a - b);
  return { n, ms: ts[Math.floor(n / 2)], p90: ts[Math.floor(n * 0.9)], gpu: gpu.length ? gpu[Math.floor(gpu.length / 2)] : null, ...info() };
}
const pace = { avg: 16.7, raisedAt: -Infinity, last: 0, calmSince: 0, holdUntil: 0 }; // raisedAt: lần nâng lại 6 gần nhất
function adapt(now) {
  const gap = pace.last ? Math.min(100, now - pace.last) : 16.7; pace.last = now;
  pace.avg += (gap - pace.avg) * (1 - Math.exp(-gap / 2000)); // trung bình trượt ~2 s
  if (nearMax === NEAR_MAX && pace.avg > 18) { nearMax = NEAR_LOW; pace.holdUntil = now + (now - pace.raisedAt < 10_000 ? 30_000 : 0); pace.calmSince = 0; }
  else if (nearMax === NEAR_LOW && now > pace.holdUntil) {
    if (pace.avg < 17.2) { pace.calmSince ||= now; if (now - pace.calmSince > 5000) { nearMax = NEAR_MAX; pace.raisedAt = now; } } else pace.calmSince = 0;
  }
}
function loop(ts) {
  if (herdMode()) adapt(ts ?? performance.now());
  const a = performance.now();
  step();
  cpu = cpu * 0.9 + (performance.now() - a) * 0.1;
  frames++;
  const now = performance.now(); // FPS theo đồng hồ thật (dt của hoạt ảnh bị kẹp 0,05 s nên không dùng được)
  if (now - lastStat > 500) {
    fps = (frames * 1000) / (now - lastStat); frames = 0; lastStat = now;
    const i = info();
    if (now > holdUntil) statsEl.textContent = `${mode} con · ${fps.toFixed(0)} FPS · CPU ${cpu.toFixed(2)} ms · ${i.calls} draw call · ${(i.tris / 1000).toFixed(0)}k tam giác${herdMode() ? ` · ${nearMax} con gần` : ''}`;
  }
  requestAnimationFrame(loop);
}
setMode(1);
requestAnimationFrame(loop);
window.__petlab = { get nearMax() { return nearMax; }, get walk() { return walk; }, setWalk, adapt, setMode, setKind, setSpecies, view, measure, step, heroes, get hero() { return heroes[kind]; }, near, renderer, camera, controls, uniforms: petUniforms };
