// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Khu làm việc mang tính cách phòng ban (thiết kế, đợt 1: Engineering, QC, HR, Marketing).
// Hàm thuần: nhận ZONES + danh sách chỗ ngồi, trả về các nhóm đồ (đã đặt toạ độ thế giới) kèm cờ `solid` (chặn đường A*).
// - Đồ màu đặc (MeshStandardMaterial không texture) -> batchStatic tô xuống đỉnh, gộp vào mesh sẵn có: +0 lệnh vẽ.
// - Mọi biển chữ / mặt bảng vẽ chung MỘT canvas atlas 1024² (MeshBasicMaterial, không trong suốt) -> batchStatic gộp thành 1 mesh: +1 lệnh vẽ.
// - Đèn LED, màn hình phụ, đèn giao thông dùng emissive (tô xuống đỉnh), không thêm đèn thật. Không bấm được (vòng 1).
// Toạ độ tính theo khu (zone.c, zone.w, zone.top, zone.d, nhóm văn phòng) và theo chỗ ngồi; khu thiếu chỗ thì bỏ món đó.
import * as THREE from 'three';
import { compactGroups, surfaceMaterial } from './batch.js';

// Màu nền khu (main.js đặt vào TEAMS[].color). tint: mảng nền từng văn phòng (đặt thẳng, không pha trắng).
export const ZONE_COLORS = {
  eng: { rug: '#3f4a5c', label: '#67e8f9', tint: { HN: '#4a3f5c', SG: '#3f5560' } }, // "hang dev": xám than, chữ nhãn xanh ngọc
  hr: { rug: '#f9c9a8', label: '#9a3412' }, // cam đào ấm, chữ nâu ấm (dễ đọc hơn xanh đậm trên nền cam)
  mkt: { rug: '#ffe9a8', label: '#a21caf' }, // vàng nắng, chữ hồng tím
};

// ---------- Atlas biển chữ: một canvas 1024², vùng [x0, y0, x1, y1] theo pixel ----------
// Mặt bảng 512 × 280 (tỉ lệ ≈ mặt createBoard: (w − 0,15) / (0,575w − 0,15) ≈ 1,82); biển dải cao 44–96 px, tỉ lệ ô = tỉ lệ biển.
// Đợt 2a (05/11) xếp lại để thêm 5 biển (studio, ON AIR, podcast, gấu bông, sân vịt) vẫn trong 1 atlas (+0 lệnh vẽ); còn trống [900,928,1024,1024] và [872,700,1024,752].
export const ATLAS = {
  arch: [0, 0, 512, 280], bug: [512, 0, 1024, 280],
  thanks: [0, 280, 512, 560], viral: [512, 280, 1024, 560],
  reach: [0, 560, 512, 840],
  neon: [512, 560, 1024, 656], duck: [512, 656, 872, 752], onair: [872, 656, 1024, 700],
  pass: [512, 752, 864, 840], studio: [864, 752, 1024, 840],
  device: [0, 840, 360, 928], tamsu: [360, 840, 760, 928], podcast: [760, 840, 1024, 928],
  gau: [0, 928, 420, 1024], sanvit: [420, 928, 900, 1024],
};
const INK = '#53616e'; // mực chữ ký nhỏ trên bảng
const FONT = 'Inter, system-ui, "Segoe UI", sans-serif, "Apple Color Emoji", "Segoe UI Emoji"'; // emoji để cuối: font emoji đứng đầu làm dấu cách rộng ra
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
// Biển dải một dòng: nền đặc, chữ căn giữa, cỡ chữ tự co cho vừa ô.
function strip(bg, fg, text) {
  return (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center';
    let px = Math.round(h * 0.56);
    do g.font = `900 ${px--}px ${FONT}`; while (g.measureText(text).width > w - 24 && px > 10);
    g.fillText(text, w / 2, h * 0.68); g.textAlign = 'left';
  };
}
const DRAW = {
  arch(g, w, h) {
    g.fillStyle = '#f8fafc'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0f172a'; g.font = `900 28px ${FONT}`; g.fillText('KIẾN TRÚC v3', 20, 40);
    g.strokeStyle = '#334155'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(150, 105); g.lineTo(190, 105); g.moveTo(320, 105); g.lineTo(360, 105); g.moveTo(255, 135); g.lineTo(255, 180); g.stroke();
    for (const [x, y, c, t] of [[30, 75, '#38bdf8', 'Web'], [190, 75, '#a78bfa', 'Convex'], [360, 75, '#f472b6', 'Relay'], [190, 180, '#4ade80', 'Worker']]) {
      g.fillStyle = c; rr(g, x, y, 125, 58, 10); g.fillStyle = '#0f172a'; g.font = `800 22px ${FONT}`; g.fillText(t, x + 16, y + 37);
    }
    g.fillStyle = '#16a34a'; g.font = `900 26px ${FONT}`; g.fillText('✓ deploy', 350, 258);
    g.fillStyle = INK; g.font = `600 11px ${FONT}`; g.fillText('SangLN', 22, h - 8);
  },
  bug(g, w, h) {
    g.fillStyle = '#fefce8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7c2d12'; g.font = `900 34px ${FONT}`; g.fillText('🐞 BUG BOARD', 20, 44);
    g.fillStyle = '#334155'; g.font = `700 20px ${FONT}`; g.fillText('Tuần này đã bắt: 128', 22, 74);
    for (let i = 0; i < 12; i++) {
      const x = 22 + (i % 6) * 80, y = 92 + Math.floor(i / 6) * 90;
      g.fillStyle = i % 4 === 0 ? '#fecaca' : '#bbf7d0'; rr(g, x, y, 70, 76, 9);
      g.font = `400 38px ${FONT}`; g.fillText(i % 4 === 0 ? '🐛' : '✅', x + 12, y + 52);
    }
  },
  thanks(g, w, h) {
    g.fillStyle = '#fff1f2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#be123c'; g.font = `900 32px ${FONT}`; g.fillText('💌 Cảm ơn nhau', 20, 44);
    g.fillStyle = INK; g.font = `italic 600 12px ${FONT}`; g.textAlign = 'right'; g.fillText('— SangLN', w - 14, h - 8); g.textAlign = 'left';
    for (let i = 0; i < 10; i++) {
      const x = 22 + (i % 5) * 96, y = 70 + Math.floor(i / 5) * 102;
      g.fillStyle = ['#fecdd3', '#fde68a', '#bbf7d0', '#bfdbfe', '#e9d5ff'][i % 5]; rr(g, x, y, 84, 90, 12);
      g.font = `400 40px ${FONT}`; g.fillText(['❤️', '🙏', '🌟', '💐', '🤗'][i % 5], x + 18, y + 60);
    }
  },
  viral(g, w, h) {
    g.fillStyle = '#1e1b4b'; g.fillRect(0, 0, w, h);
    g.shadowBlur = 26; g.shadowColor = '#f0abfc'; g.fillStyle = '#f5d0fe'; g.font = `900 86px ${FONT}`; g.fillText('GO', 34, 118);
    g.shadowColor = '#fde047'; g.fillStyle = '#fef08a'; g.fillText('VIRAL!', 34, 222);
    g.shadowBlur = 0; g.font = `400 110px ${FONT}`; g.fillText('📣', 350, 200);
  },
  reach(g, w, h) {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0f172a'; g.font = `900 30px ${FONT}`; g.fillText('📈 Reach tuần này', 20, 42);
    [50, 80, 70, 115, 150, 190].forEach((v, i) => { g.fillStyle = i === 5 ? '#d946ef' : '#fb923c'; g.fillRect(40 + i * 72, 262 - v, 48, v); });
    g.strokeStyle = '#16a34a'; g.lineWidth = 8; g.beginPath(); g.moveTo(50, 215); g.lineTo(200, 170); g.lineTo(330, 130); g.lineTo(450, 70); g.stroke();
    g.fillStyle = '#16a34a'; g.font = `900 34px ${FONT}`; g.fillText('+38 %', 340, 100);
  },
  neon(g, w, h) {
    g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h);
    g.shadowBlur = 18; g.shadowColor = '#22d3ee'; g.fillStyle = '#a5f3fc'; g.font = `900 60px ${FONT}`; g.fillText('</> ENG', 18, 70);
    g.shadowColor = '#f472b6'; g.fillStyle = '#f9a8d4'; g.font = `800 30px ${FONT}`; g.fillText('ship it 🚀', 330, 64); g.shadowBlur = 0;
  },
  duck: strip('#0f172a', '#fde047', '🦆 Vịt gỡ lỗi'),
  pass: strip('#14532d', '#bbf7d0', '✓ PASS'),
  device: strip('#0f172a', '#e2e8f0', '📱 Device Lab'),
  tamsu: strip('#9a3412', '#fff7ed', '☕ Góc tâm sự'),
  onair: strip('#7f1d1d', '#fecaca', '● ON AIR'),
  podcast: strip('#2e1065', '#f5d0fe', '🎙️ Podcast · Live'),
  gau: strip('#fff1f2', '#be185d', '🧸 Góc gấu bông'),
  sanvit: strip('#fef9c3', '#854d0e', '🎠 Sân thú nhún'),
  studio(g, w, h) { // chữ trên phông studio: nền tím trùng dải trên của phông
    g.fillStyle = '#7c3aed'; g.fillRect(0, 0, w, h);
    g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = `900 46px ${FONT}`; g.fillText('COMPANY', w / 2, 50);
    g.font = `700 14px ${FONT}`; g.fillText('NAME · STUDIO', w / 2, 72); g.textAlign = 'left';
  },
};
let _atlas = null;
export function atlasMaterial() {
  if (_atlas) return _atlas;
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.textBaseline = 'alphabetic';
  for (const [k, [x0, y0, x1, y1]] of Object.entries(ATLAS)) {
    g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.translate(x0, y0);
    DRAW[k](g, x1 - x0, y1 - y0);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _atlas = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); // không trong suốt -> batchStatic gộp mọi mặt dùng atlas thành 1 mesh
  return _atlas;
}
// Mặt phẳng w × h (mặt trước +z), UV lấy đúng vùng `key` của atlas (lùi vào 2 px để mipmap không lem sang ô bên cạnh).
export function atlasDecal(w, h, key) {
  const geo = new THREE.PlaneGeometry(w, h);
  const [x0, y0, x1, y1] = ATLAS[key].map((v, i) => v + (i < 2 ? 2 : -2));
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * (x1 - x0)) / 1024, 1 - (y0 + (1 - uv.getY(i)) * (y1 - y0)) / 1024);
  const m = new THREE.Mesh(geo, atlasMaterial());
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

// ---------- Khối hình màu đặc ----------
const mats = new Map();
const M = (c, e = 0) => {
  const k = `${c}|${e}`;
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.05, emissive: e ? c : '#000000', emissiveIntensity: e || 1 }));
  return mats.get(k);
};
const mk = (geo, c, e = 0, cast = true) => { const m = new THREE.Mesh(geo, M(c, e)); m.castShadow = cast; m.receiveShadow = true; return m; };
const at = (m, x, y, z, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };
const box = (w, h, d, c, e = 0, cast = true) => mk(new THREE.BoxGeometry(w, h, d), c, e, cast);
const cyl = (a, b, h, n, c, e = 0) => mk(new THREE.CylinderGeometry(a, b, h, n), c, e);
const ball = (r, c, e = 0, ws = 8, hs = 6) => mk(new THREE.SphereGeometry(r, ws, hs), c, e);
const group = (...ms) => { const g = new THREE.Group(); for (const m of ms) g.add(m); return g; };
// Bảng đứng 2 cột như createBoard (world.js) nhưng mặt dùng atlas: rộng `width`, cao 0,575·width, đáy mặt bảng ở y 0,5.
function atlasBoard(width, key, frameColor = '#f1f5f9') {
  const h = width * 0.575, g = new THREE.Group();
  for (const x of [-width / 2 + 0.1, width / 2 - 0.1]) g.add(at(box(0.07, h + 0.5, 0.07, '#9aa3b2'), x, (h + 0.5) / 2, 0));
  g.add(at(box(width, h, 0.08, frameColor), 0, 0.5 + h / 2, 0));
  g.add(at(atlasDecal(width - 0.15, h - 0.15, key), 0, 0.5 + h / 2, 0.045));
  return g;
}

// Khoảng trống [a, b] trên trục x đủ cho món rộng `need` thì trả tâm, không thì null.
// Chậu cây nhỏ (không chặn).
const plant = (s) => { const g = group(at(cyl(0.28, 0.22, 0.45, 10, '#c2703d'), 0, 0.22, 0)); for (const [px, py, pz, r] of [[0, 0.75, 0, 0.38], [0.18, 0.95, 0.1, 0.28], [-0.15, 1.0, -0.08, 0.26]]) g.add(at(mk(new THREE.IcosahedronGeometry(r, 0), '#4d9a5b'), px, py, pz)); g.scale.setScalar(s); return g; };
const slot = (a, b, need) => (b - a >= need ? (a + b) / 2 : null);
// Góc xoay y để mặt +z cục bộ nhìn về điểm (tx, tz).
const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
// Thảm tròn mỏng (16 cạnh cho nhẹ).
const rug = (r, c, y = 0.068) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.012, 16), M(c)); m.receiveShadow = true; m.position.y = y; return m; };
// Sofa dài `len` dọc trục z, lưng ở −x, MẶT QUAY +x (đệm ngồi cao 0,48 như createArmchair -> seat h 0,6). n đệm ngồi + n gối tựa.
function sofa(len, c, c2) {
  const g = group(at(box(0.85, 0.36, len, c), 0, 0.18, 0), at(box(0.22, 0.62, len, c), -0.33, 0.55, 0),
    at(box(0.85, 0.5, 0.16, c), 0, 0.3, len / 2 - 0.08), at(box(0.85, 0.5, 0.16, c), 0, 0.3, -len / 2 + 0.08));
  const n = Math.max(1, Math.round((len - 0.3) / 0.62)), seg = (len - 0.32) / n;
  for (let i = 0; i < n; i++) {
    const zc = -(len - 0.32) / 2 + (i + 0.5) * seg;
    g.add(at(box(0.6, 0.12, seg - 0.03, c2), 0.05, 0.42, zc));
    g.add(at(box(0.12, 0.34, seg - 0.06, c2), -0.17, 0.66, zc, 0, 0, -0.15));
  }
  return g;
}
// Gấu bông low-poly (cầu 5 × 3 = 20 tam giác mỗi phần), mặt quay +z; s = 1 ≈ cao 0,6 m khi ngồi. tiny: chỉ thân + đầu + tai.
function bear(s, c, cl, tiny = false) {
  const g = new THREE.Group();
  const sp = (r, cc, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = mk(new THREE.SphereGeometry(r, 5, 3), cc); m.scale.set(sx, sy, sz); return at(m, x, y, z); };
  g.add(sp(0.2, c, 0, 0.2, 0, 1, 1.1, 0.9), sp(0.15, c, 0, 0.47, 0.01));
  for (const sx of [-1, 1]) {
    g.add(sp(0.06, c, sx * 0.11, 0.6, -0.01));
    if (tiny) continue;
    g.add(sp(0.07, c, sx * 0.18, 0.25, 0.06, 0.8, 1.3, 0.8), sp(0.08, c, sx * 0.1, 0.06, 0.15, 0.9, 0.8, 1.3));
    g.add(at(box(0.03, 0.03, 0.02, '#1f2937'), sx * 0.055, 0.5, 0.14));
  }
  if (!tiny) g.add(sp(0.06, cl, 0, 0.43, 0.13, 1, 0.8, 0.7), at(box(0.035, 0.025, 0.02, '#3f2a1d'), 0, 0.45, 0.18));
  g.scale.setScalar(s);
  return g;
}
// Vịt cao su nhỏ (≈ 46 tam giác), mỏ hướng +x.
function rubberDuck(s) {
  const b = mk(new THREE.SphereGeometry(0.06, 5, 3), '#facc15'); b.scale.set(1.25, 0.85, 1);
  const g = group(at(b, 0, 0.05, 0), at(mk(new THREE.SphereGeometry(0.04, 5, 3), '#facc15'), 0.05, 0.12, 0), at(mk(new THREE.ConeGeometry(0.018, 0.04, 3).rotateZ(-Math.PI / 2), '#f97316'), 0.1, 0.115, 0));
  g.scale.setScalar(s);
  return g;
}
// Thú nhún ("tối đa 5 con, mỗi con 1 kiểu, ngồi lên thì nhún lại nhún xuống luôn"): đế tĩnh (batchStatic) + thân là nhóm động
// gộp 1 mesh (compactGroups, vật liệu tô-đỉnh dùng chung) + lò xo: MỘT InstancedMesh chung cho mọi con (1 lệnh vẽ). Đầu thú hướng +x cục bộ,
// yên ở (−0,05; ≈0,925) -> seat h 0,95, người ngồi quay +x. p = nhịp riêng mỗi kiểu: a biên độ (m), T chu kỳ (s), tz nghiêng dọc (rad), tx nghiêng ngang.
let _ridePaint = null;
const ridePaint = () => (_ridePaint ??= surfaceMaterial(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, metalness: 0.05 })));
const RIDE_TOP_Y = 0.66, SPRING_H = 0.4;
const saddle = (c = '#2563eb', y = 0.24) => at(cyl(0.2, 0.22, 0.05, 10, c), -0.05, y, 0);
const pegs = (x, y, c = '#ef4444') => [at(box(0.03, 0.03, 0.62, c), x, y, 0), at(box(0.05, 0.08, 0.05, c), x, y, 0.33), at(box(0.05, 0.08, 0.05, c), x, y, -0.33)]; // tay cầm hai bên đầu
const eyes = (x, y, dz, c = '#0f172a', e = 0) => [at(box(0.04, 0.04, 0.02, c, e), x, y, dz), at(box(0.04, 0.04, 0.02, c, e), x, y, -dz)];
export const RIDE_KINDS = [
  { key: 'vit', name: 'vịt thú nhún', p: { a: 0.06, T: 0.9, tz: 0.105, tx: 0 }, make() {
    const b = mk(new THREE.SphereGeometry(0.34, 7, 5), '#facc15'); b.scale.set(1.25, 0.75, 0.9);
    return group(b, at(mk(new THREE.SphereGeometry(0.2, 7, 5), '#facc15'), 0.32, 0.3, 0), at(mk(new THREE.ConeGeometry(0.08, 0.2, 6).rotateZ(-Math.PI / 2), '#f97316'), 0.53, 0.27, 0),
      at(mk(new THREE.ConeGeometry(0.1, 0.2, 5).rotateZ(Math.PI / 2 + 0.6), '#facc15'), -0.45, 0.12, 0), saddle(), ...pegs(0.3, 0.38), ...eyes(0.44, 0.36, 0.12));
  } },
  { key: 'ngua', name: 'ngựa gỗ thú nhún', p: { a: 0.08, T: 1.1, tz: 0.14, tx: 0 }, make() { // ngựa gỗ đỏ, bờm nâu: bập bênh dọc mạnh nhất
    return group(at(box(0.78, 0.3, 0.3, '#dc2626'), 0, 0, 0), at(box(0.2, 0.42, 0.2, '#dc2626'), 0.34, 0.22, 0, 0, 0, -0.45), at(box(0.36, 0.17, 0.18, '#dc2626'), 0.52, 0.44, 0, 0, 0, -0.2),
      at(box(0.08, 0.36, 0.06, '#7c2d12'), 0.27, 0.32, 0, 0, 0, -0.45), at(mk(new THREE.ConeGeometry(0.035, 0.1, 4), '#7c2d12'), 0.44, 0.58, 0.05), at(mk(new THREE.ConeGeometry(0.035, 0.1, 4), '#7c2d12'), 0.44, 0.58, -0.05),
      at(mk(new THREE.ConeGeometry(0.07, 0.34, 5).rotateZ(Math.PI / 2 + 0.7), '#7c2d12'), -0.47, -0.02, 0), at(box(0.06, 0.05, 0.19, '#f8fafc'), 0.7, 0.4, 0),
      saddle('#facc15', 0.17), ...pegs(0.42, 0.47, '#facc15'), ...eyes(0.6, 0.48, 0.095));
  } },
  { key: 'rong', name: 'rồng Python thú nhún', p: { a: 0.07, T: 0.95, tz: 0.05, tx: 0.09 }, make() { // xanh dương + vàng như logo Python: lắc ngang
    const b = mk(new THREE.SphereGeometry(0.3, 7, 5), '#3776ab'); b.scale.set(1.5, 0.72, 0.85);
    const g = group(b, at(mk(new THREE.SphereGeometry(0.2, 7, 5), '#3776ab'), 0.45, 0.28, 0), at(box(0.18, 0.12, 0.2, '#ffd43b'), 0.62, 0.23, 0),
      at(mk(new THREE.ConeGeometry(0.04, 0.14, 4), '#ffd43b'), 0.4, 0.48, 0.08), at(mk(new THREE.ConeGeometry(0.04, 0.14, 4), '#ffd43b'), 0.4, 0.48, -0.08),
      at(mk(new THREE.ConeGeometry(0.11, 0.42, 5).rotateZ(Math.PI / 2 + 0.35), '#3776ab'), -0.58, 0.05, 0),
      at(box(0.3, 0.02, 0.22, '#ffd43b'), -0.05, 0.12, 0.3, 0.6, 0, 0), at(box(0.3, 0.02, 0.22, '#ffd43b'), -0.05, 0.12, -0.3, -0.6, 0, 0), // cánh nhỏ
      saddle('#ffd43b'), ...pegs(0.38, 0.4, '#ffd43b'), ...eyes(0.6, 0.36, 0.1));
    for (const x of [-0.25, -0.4]) g.add(at(mk(new THREE.ConeGeometry(0.05, 0.13, 4), '#ffd43b'), x, 0.22, 0)); // gai lưng
    return g;
  } },
  { key: 'rua', name: 'rùa thú nhún', p: { a: 0.05, T: 1.05, tz: 0.05, tx: 0.03 }, make() { // rùa xanh lá: nhún chậm, nhẹ
    const sh = mk(new THREE.SphereGeometry(0.36, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), '#16a34a'); sh.scale.set(1.2, 0.72, 1.0);
    return group(at(sh, 0, -0.04, 0), at(cyl(0.42, 0.42, 0.06, 10, '#15803d'), 0, -0.05, 0), at(mk(new THREE.SphereGeometry(0.13, 6, 4), '#86efac'), 0.5, 0.06, 0),
      at(box(0.2, 0.05, 0.12, '#86efac'), 0.28, -0.1, 0.34, 0, -0.5, 0), at(box(0.2, 0.05, 0.12, '#86efac'), 0.28, -0.1, -0.34, 0, 0.5, 0),
      at(box(0.16, 0.05, 0.1, '#86efac'), -0.3, -0.1, 0.32, 0, 0.5, 0), at(box(0.16, 0.05, 0.1, '#86efac'), -0.3, -0.1, -0.32, 0, -0.5, 0),
      at(box(0.12, 0.12, 0.12, '#22c55e'), 0.1, 0.2, 0.1), at(box(0.12, 0.12, 0.12, '#22c55e'), -0.12, 0.17, -0.12), // vảy mai
      saddle('#f97316', 0.24), ...pegs(0.32, 0.36, '#f97316'), ...eyes(0.6, 0.1, 0.06));
  } },
  { key: 'robot', name: 'robot thú nhún', p: { a: 0.065, T: 0.8, tz: 0.06, tx: 0.05 }, make() { // robot bạc, mắt xanh ngọc phát sáng: nhịp nhanh nhất
    return group(at(box(0.62, 0.34, 0.36, '#94a3b8'), 0, 0, 0), at(box(0.28, 0.26, 0.28, '#cbd5e1'), 0.36, 0.3, 0), at(box(0.012, 0.15, 0.2, '#0f172a'), 0.505, 0.3, 0),
      ...eyes(0.512, 0.32, 0.05, '#22d3ee', 1.8), at(cyl(0.012, 0.012, 0.16, 4, '#475569'), 0.36, 0.5, 0), at(box(0.06, 0.06, 0.06, '#ef4444', 1.5), 0.36, 0.6, 0),
      at(box(0.3, 0.1, 0.02, '#38bdf8', 0.8, false), 0, 0.02, 0.185), at(box(0.3, 0.1, 0.02, '#38bdf8', 0.8, false), 0, 0.02, -0.185),
      saddle('#334155', 0.2), ...pegs(0.36, 0.24, '#f59e0b'));
  } },
];
function makeRide(kind) {
  const base = group(at(cyl(0.38, 0.42, 0.06, 12, '#475569'), 0, 0.03, 0));
  const top = kind.make();
  top.position.y = RIDE_TOP_Y;
  top.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  compactGroups(top, { paint: ridePaint() });
  top.userData.dynamic = true;
  return { base, top };
}
// Lò xo chung: MỘT InstancedMesh (lõi tối + 5 vòng đỏ, gộp tô-đỉnh) cho mọi thú nhún; mỗi con một instance, co giãn bằng ma trận.
function springInstances(n) {
  const g = group(at(cyl(0.03, 0.03, SPRING_H, 6, '#1f2937'), 0, SPRING_H / 2, 0));
  for (let i = 0; i < 5; i++) g.add(at(mk(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 8, 1, true), '#ef4444'), 0, 0.04 + i * 0.08, 0));
  compactGroups(g, { paint: ridePaint() });
  const im = new THREE.InstancedMesh(g.children[0].geometry, ridePaint(), n);
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.userData.dynamic = true;
  return im;
}
const _m4 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const setSpring = (r, sy) => { _p.set(r.x, 0.06, r.z); _s.set(1, sy, 1); r.im.setMatrixAt(r.i, _m4.compose(_p, _q, _s)); };
// Máy yếu: thú nhún đứng yên (cùng ngưỡng PT gym: ≤ 4 nhân hoặc ≤ 4 GB).
const WEAK = typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4);
/** Mỗi khung: rides từ buildZoneDecor (item.ride); occupied(seat) = có người đang ngồi đúng chỗ đó.
 *  Vừa có người: nhún NGAY (biên độ đủ từ khung đầu, pha tính từ lúc ngồi); hết người: tắt dần trong 0,4 s. */
export function tickRides(rides, occupied, t, dt) {
  let moved = false;
  for (const r of rides) {
    const on = !WEAK && occupied(r.seat);
    if (on && !r.on) r.t0 = t;
    r.on = on;
    r.amp = on ? 1 : Math.max(0, (r.amp || 0) - dt / 0.4);
    if (!r.amp && !r.lift) continue;
    const w = Math.sin(((t - (r.t0 || 0)) / r.p.T) * Math.PI * 2) * r.amp;
    r.lift = r.amp ? w * r.p.a : 0;
    r.top.position.y = RIDE_TOP_Y + r.lift;
    r.top.rotation.z = w * r.p.tz;
    r.top.rotation.x = Math.sin(((t - (r.t0 || 0)) / r.p.T) * Math.PI) * r.amp * r.p.tx; // lắc ngang nửa nhịp
    setSpring(r, (SPRING_H + r.lift) / SPRING_H);
    moved = true;
  }
  if (moved && rides[0]) rides[0].im.instanceMatrix.needsUpdate = true;
}
/** Độ nhấc thêm cho người đang ngồi ở (x, z) nếu đó là thú nhún (0 nếu không). */
export function rideLift(rides, x, z) {
  for (const r of rides) if (Math.abs(r.seat.x - x) < 0.05 && Math.abs(r.seat.z - z) < 0.05) return r.lift || 0;
  return 0;
}

/**
 * @param {object} p
 * @param {Record<string, any>} p.zones ZONES (main.js): c, w, top, d, groups[{x0, w, office}], innerW, deskZ
 * @param {{role: string, zone: string, x: number, z: number, stand: boolean}[]} p.seats chỗ ngồi (bàn xoay π: mặt bàn ở phía −z của ghế, cao 0,88)
 * @param {number} p.wallX mặt trong tường trái văn phòng (layout.floor.x0)
 * @returns {{ obj: THREE.Object3D | null, solid: boolean, zone: string, block?: [number, number, number], seat?: object, ride?: object }[]}
 *   solid: chặn A* theo hộp bao của obj; block: chặn tròn [x, z, r] (nav.blockCircle); seat: chỗ ngồi được (toạ độ thế giới, đưa vào `seats` của main.js);
 *   ride: thú nhún { kind, top, seat, im, i, x, z, p } cho tickRides / rideLift (im = InstancedMesh lò xo chung).
 */
export function buildZoneDecor({ zones, seats, wallX }) {
  const out = [];
  let ZK = '';
  const put = (obj, x, z, ry = 0, solid = false, y = 0) => { obj.position.set(x, y, z); obj.rotation.y = ry; out.push({ obj, solid, zone: ZK }); return obj; };
  const sit = (x, z, rot, h, name, extra = {}) => { const st = { x, z, rot, h, name, ...extra }; out.push({ obj: null, solid: false, zone: ZK, seat: st }); return st; };
  const deskSeats = (zk, roles) => seats.filter((s) => s.zone === zk && !s.stand && (!roles || roles.includes(s.role)));
  const edges = (z) => ({ zx0: z.c[0] - z.w / 2, zx1: z.c[0] + z.w / 2, bottom: z.top + z.d, gx0: z.c[0] - z.innerW / 2, gx1: z.c[0] + z.innerW / 2 });
  // Viền quanh mép khu: 4 dải mỏng y 0,068 nằm trên thảm (0,04) và mảng nền văn phòng (0,06); nhãn sàn ở giữa mép dưới, viền chỉ sát mép nên không đè.
  const frame = (z, c, wd, e) => {
    const { zx0, zx1, bottom } = edges(z), cz = z.top + z.d / 2, y = 0.068;
    const g = group(
      at(box(z.w, 0.014, wd, c, e, false), z.c[0], y, z.top + wd / 2), at(box(z.w, 0.014, wd, c, e, false), z.c[0], y, bottom - wd / 2),
      at(box(wd, 0.014, z.d - 2 * wd, c, e, false), zx0 + wd / 2, y, cz), at(box(wd, 0.014, z.d - 2 * wd, c, e, false), zx1 - wd / 2, y, cz),
    );
    out.push({ obj: g, solid: false, zone: ZK });
  };

  // ================= ENGINEERING: "hang dev" =================
  if (zones.eng) {
    ZK = 'eng';
    const z = zones.eng, { zx0, zx1, bottom } = edges(z);
    frame(z, '#22d3ee', 0.06, 1.4); // viền LED xanh ngọc
    deskSeats('eng').forEach((s, i) => {
      // Màn hình thứ 2 bên phải màn chính, nghiêng −0,5 rad về phía người ngồi; mặt sáng màu đặc (không texture -> không thêm lệnh vẽ).
      const mon = group(at(box(0.62, 0.4, 0.04, '#111827'), 0, 0, 0), at(box(0.56, 0.34, 0.004, ['#0ea5e9', '#22c55e', '#8b5cf6'][i % 3], 0.9), 0, 0, 0.022),
        at(box(0.05, 0.24, 0.05, '#111827'), 0, -0.3, 0), at(box(0.2, 0.02, 0.14, '#111827'), 0, -0.41, 0));
      put(mon, s.x + 0.8, s.z - 0.98, -0.5, false, 1.3);
      put(box(1.4, 0.025, 0.025, '#22d3ee', 1.6, false), s.x, s.z - 0.44, 0, false, 0.8); // dải LED dưới mép trước bàn
      const duck = group(at(ball(0.06, '#facc15'), 0, 0.05, 0), at(ball(0.04, '#facc15'), 0.03, 0.12, 0), at(mk(new THREE.ConeGeometry(0.018, 0.04, 4).rotateZ(-Math.PI / 2), '#f97316'), 0.08, 0.115, 0));
      put(duck, s.x - 0.42, s.z - 0.62, Math.PI * 0.75, false, 0.88); // vịt cao su nhỏ bên trái bàn phím
    });
    // 2 tủ server góc sau trái, mặt +x có 21 đèn LED mỗi tủ (chỉ đặt khi bàn đầu cách mép khu đủ lối đi ≥ 0,6 m).
    const firstDesk = Math.min(...deskSeats('eng').map((s) => s.x - 0.75), z.c[0]);
    if (firstDesk - (zx0 + 0.95) >= 0.6) {
      for (const dz of [0.75, 1.6]) {
        const rack = group(at(box(0.75, 2.0, 0.8, '#0f172a'), 0, 1.0, 0));
        for (let r = 0; r < 7; r++) for (let c = 0; c < 3; c++) rack.add(at(box(0.04, 0.035, 0.035, (r + c) % 3 ? '#22c55e' : '#38bdf8', 1.8, false), 0.39, 0.4 + r * 0.22, -0.2 + c * 0.2));
        if (dz > 1) for (let i = 0; i < 2; i++) rack.add(at(rubberDuck(1.4), -0.1 + i * 0.2, 2.0, (i - 0.5) * 0.2, 0, 0.8 * i, 0)); // đợt 2a: 2 vịt nhỏ trên nóc tủ thứ 2
        put(rack, zx0 + 0.55, z.top + dz, 0, true);
      }
    }
    // Bảng trắng "KIẾN TRÚC v3" sau lưng dãy bàn nhóm đầu (HN), cùng kiểu bảng Kanban.
    const g0 = z.groups[0];
    if (g0) put(atlasBoard(Math.min(2.8, g0.w), 'arch'), g0.x0 + g0.w / 2, z.top + 0.3, 0, true);
    // Biển neon trên tường trái ngang khu, đặt cao (y 2,6–3,16) trên ô cửa sổ / tranh treo để khỏi che.
    if (Math.abs(zx0 - wallX - 2.6) < 0.5) put(group(at(box(3.08, 0.62, 0.05, '#0b1220'), 0, 0, -0.03), at(atlasDecal(3.0, 0.56, 'neon'), 0, 0, 0.001)), wallX + 0.06, z.c[1], Math.PI / 2, false, 2.88);
    // Biểu tượng: vịt cao su khổng lồ ~1,5 m trên bệ tròn ở góc trước phải + biển "🦆 Vịt gỡ lỗi".
    {
      const dx = zx1 - 1.6, dz = bottom - 1.7;
      const body = ball(0.5, '#facc15', 0, 10, 7); body.scale.set(1.15, 0.85, 1);
      const duck = group(at(cyl(0.62, 0.7, 0.3, 14, '#1e293b'), 0, 0.15, 0), at(body, 0, 0.75, 0), at(ball(0.32, '#facc15', 0, 8, 6), 0.32, 1.32, 0.1),
        at(mk(new THREE.ConeGeometry(0.11, 0.3, 8).rotateZ(-Math.PI / 2), '#f97316'), 0.7, 1.28, 0.12), at(ball(0.045, '#0f172a'), 0.52, 1.42, 0.32), at(ball(0.045, '#0f172a'), 0.58, 1.42, -0.05));
      put(duck, dx, dz, 0, true);
      put(atlasDecal(1.4, 0.37, 'duck'), dx, dz + 0.72, 0, false, 0.2);
      // Đợt 2a: đàn 3 vịt con nối đuôi vịt khổng lồ (cùng hướng mẹ, +x), phía trước bệ. Không chặn.
      const kids = new THREE.Group();
      for (let i = 0; i < 3; i++) kids.add(at(rubberDuck(2.3), dx - 1.0 - i * 0.38, 0.07, Math.min(dz + 0.95, bottom - 0.25) + Math.sin(i * 1.3) * 0.08));
      out.push({ obj: kids, solid: false, zone: ZK });
    }
    // "Sân thú nhún": tối đa 5 thú nhún NGỒI ĐƯỢC, mỗi con một kiểu (RIDE_KINDS: vịt, ngựa gỗ, rồng Python, rùa, robot), xếp một hàng ở dải trước
    // khu giữa hồ vịt (trái) và vịt khổng lồ (phải), cách nhau ≥ 1,6 m; khu hẹp thì bớt con. Người ngồi quay +x (camera thấy nghiêng). 0 tin mạng.
    {
      const rz = bottom - 1.5, xL = zx0 + 4.6, xR = zx1 - 3.5; // lùi khỏi nhãn sàn (z bottom − 0,98…), hồ vịt (tới zx0 + 4,0) và đàn vịt con
      const n = xR >= xL ? Math.min(RIDE_KINDS.length, Math.floor((xR - xL) / 1.6) + 1) : 0;
      if (n) {
        const im = springInstances(n), gap = n > 1 ? Math.min(1.9, (xR - xL) / (n - 1)) : 0;
        out.push({ obj: im, solid: false, zone: ZK });
        for (let i = 0; i < n; i++) {
          const kind = RIDE_KINDS[i], x = xR - i * gap, r = makeRide(kind);
          put(r.base, x, rz);
          put(r.top, x, rz, 0, false, RIDE_TOP_Y);
          const st = sit(x - 0.05, rz, Math.PI / 2, 0.95, kind.name, { hitBoxes: [{ x, y: 0.75, z: rz, w: 1.1, h: 0.9, d: 0.8 }] });
          const ride = { kind: kind.key, top: r.top, seat: st, im, i, x, z: rz, p: kind.p, amp: 0, lift: 0 };
          setSpring(ride, 1);
          out.push({ obj: null, solid: false, zone: ZK, block: [x, rz, 0.55], ride });
        }
        im.instanceMatrix.needsUpdate = true;
        put(atlasDecal(1.7, 0.34, 'sanvit'), xR, bottom - 0.12, 0, false, 0.25);
      }
    }
    // Đợt 2a: hồ vịt bơm hơi góc trước trái + 4 vịt cao su nổi (hồ chặn đường, vịt không).
    {
      const hx = zx0 + 3.0, hz = bottom - 1.4;
      put(group(at(mk(new THREE.TorusGeometry(0.85, 0.17, 4, 12).rotateX(Math.PI / 2), '#38bdf8'), 0, 0.17, 0),
        at(mk(new THREE.TorusGeometry(0.85, 0.12, 4, 12).rotateX(Math.PI / 2), '#f8fafc'), 0, 0.38, 0),
        at(mk(new THREE.CircleGeometry(0.8, 12).rotateX(-Math.PI / 2), '#7dd3fc', 0.15), 0, 0.3, 0)), hx, hz, 0, true);
      const ducks = new THREE.Group();
      for (let i = 0; i < 4; i++) { const a = i * 1.6, r = 0.25 + 0.4 * ((i * 0.618) % 1); ducks.add(at(rubberDuck(1.8), hx + Math.cos(a) * r, 0.28, hz + Math.sin(a) * r, 0, a * 2, 0)); }
      out.push({ obj: ducks, solid: false, zone: ZK });
    }
  }

  // ================= QC: phòng lab săn bug =================
  if (zones.qc) {
    ZK = 'qc';
    const z = zones.qc, { zx1, bottom, gx1 } = edges(z);
    frame(z, '#16a34a', 0.12, 0); // băng dính dán sàn lab
    for (const s of deskSeats('qc')) put(group(at(ball(0.07, '#dc2626'), 0, 0, 0), at(ball(0.04, '#111827'), 0, 0.01, 0.1)), s.x + 0.42, s.z - 0.62, 0, false, 0.9); // bọ rùa
    // Khoảng trống bên phải dãy bàn (khu QC giãn hết hàng): từ gx1 tới mép phải, phía trên dải Photobooth (bottom − 1,6).
    const free = zx1 - gx1, zMax = bottom - 1.6;
    // Biểu tượng: đèn giao thông PASS cao ~2,8 m cạnh dãy bàn (xanh sáng, đỏ / vàng mờ).
    if (free >= 1.6) {
      const x = gx1 + 0.7, zz = Math.min(z.top + z.deskZ + 3.3, zMax - 0.6);
      const tl = group(at(cyl(0.05, 0.05, 2.0, 6, '#334155'), 0, 1.0, 0), at(box(0.34, 0.9, 0.3, '#111827'), 0, 2.3, 0),
        at(ball(0.11, '#ef4444', 0.25), 0, 2.6, 0.16), at(ball(0.11, '#f59e0b', 0.25), 0, 2.3, 0.16), at(ball(0.11, '#22c55e', 2.2), 0, 2.0, 0.16), at(cyl(0.3, 0.34, 0.06, 10, '#334155'), 0, 0.03, 0));
      put(tl, x, zz, 0, true);
      put(atlasDecal(1.2, 0.3, 'pass'), x, zz + 0.08, 0, false, 1.45);
    }
    if (free >= 4.2) {
      // Bảng "🐞 BUG BOARD" sau khu, bên phải.
      put(atlasBoard(2.6, 'bug'), zx1 - 2.4, z.top + 0.35, 0, true);
      // Bàn "📱 Device Lab": 6 máy dựng đứng, màn sáng nhiều màu.
      const x = zx1 - 2.4, zz = Math.min(z.top + 3.2, zMax - 3);
      const t = group(at(box(2.6, 0.06, 0.8, '#e2e8f0'), 0, 0.85, 0), at(box(0.06, 0.82, 0.7, '#94a3b8'), -1.2, 0.42, 0), at(box(0.06, 0.82, 0.7, '#94a3b8'), 1.2, 0.42, 0));
      [[-1.0, 0.16, 0.3], [-0.6, 0.16, 0.3], [-0.2, 0.3, 0.42], [0.25, 0.16, 0.3], [0.65, 0.3, 0.42], [1.05, 0.16, 0.3]].forEach(([dx, w, h], i) => {
        t.add(at(box(w, h, 0.02, '#111827'), dx, 0.9 + h / 2, -0.1));
        t.add(at(box(w - 0.03, h - 0.04, 0.004, ['#38bdf8', '#4ade80', '#f472b6', '#facc15', '#a78bfa', '#22d3ee'][i], 0.9, false), dx, 0.9 + h / 2, -0.088));
      });
      put(t, x, zz, 0, true);
      put(atlasDecal(1.4, 0.3, 'device'), x, zz + 0.41, 0, false, 0.6);
      // Kính lúp khổng lồ dựng đứng ở mép phải (mặt kính màu đặc hơi sáng, không trong suốt).
      const mx = zx1 - 0.8, mz = Math.min(z.top + 6.2, zMax - 0.5);
      const lens = group(at(mk(new THREE.TorusGeometry(0.55, 0.07, 6, 18), '#334155'), 0, 0, 0), at(mk(new THREE.CircleGeometry(0.52, 18), '#cffafe', 0.25), 0, 0, 0.01),
        at(cyl(0.07, 0.08, 1.1, 6, '#92400e'), 0, -1.05, 0));
      lens.position.y = 1.8;
      put(group(lens, at(cyl(0.3, 0.34, 0.08, 8, '#334155'), 0, 0.04, 0)), mx, mz, 0.75, true); // +0,75: mặt kính quay về camera (đợt 2a; −0,5 chỉ thấy cạnh)
    }
  }

  // ================= HR: ấm áp như ở nhà =================
  if (zones.hr) {
    ZK = 'hr';
    const z = zones.hr, { zx0, zx1, bottom } = edges(z);
    // Biểu tượng "☕ Góc tâm sự" góc trước phải = BỘ SOFA QUÂY QUẦN (đợt 2a, chủ sản phẩm: "quay vào trong / đối diện / 1 bộ sofa")
    // sofa 3 chỗ bên trái mặt +x, 2 ghế bành bên phải mặt −x, đối diện qua bàn trà; 5 chỗ ngồi được; đèn đứng, dây đèn phía sau, 2 chậu cây.
    {
      const cx = zx1 - 2.35, cz = bottom - 1.75;
      put(rug(2.05, '#f3e1cf'), cx, cz, 0, false, 0.066); put(rug(1.75, '#fff7ed'), cx, cz, 0, false, 0.07);
      const s3 = put(sofa(2.0, '#e9a07a', '#f4c3a3'), cx - 1.75, cz, 0, true);
      for (const [dz, c] of [[-0.75, '#fde68a'], [0.75, '#f9a8d4']]) s3.add(at(box(0.12, 0.3, 0.3, c), -0.2, 0.68, dz)); // gối vàng / hồng
      for (const dz of [-0.56, 0, 0.56]) sit(cx - 1.7, cz + dz, Math.PI / 2, 0.6, 'sofa');
      [['#c9a3d9', '#dfc6ea', -0.55], ['#a7c7a1', '#c8dfc3', 0.55]].forEach(([c, c2, dz]) => { put(sofa(0.95, c, c2), cx + 1.75, cz + dz, Math.PI, true); sit(cx + 1.7, cz + dz, -Math.PI / 2, 0.6, 'ghế bành'); });
      const tb = group(at(box(1.0, 0.06, 1.25, '#b98b5e'), 0, 0.42, 0), at(box(0.9, 0.03, 1.15, '#a87b52'), 0, 0.12, 0));
      for (const sx of [-0.42, 0.42]) for (const sz of [-0.55, 0.55]) tb.add(at(box(0.06, 0.4, 0.06, '#7c5a3a'), sx, 0.2, sz));
      const pot = ball(0.1, '#f8fafc', 0, 8, 6); pot.scale.set(1, 0.8, 1); tb.add(at(pot, 0, 0.53, -0.2));
      for (const [dx, dz, c] of [[-0.3, 0.25, '#fb7185'], [0.3, 0.2, '#fbbf24'], [-0.25, -0.4, '#34d399']]) tb.add(at(cyl(0.045, 0.035, 0.06, 8, c), dx, 0.48, dz));
      tb.add(at(cyl(0.15, 0.15, 0.02, 10, '#fde68a'), 0.15, 0.46, 0.35));
      for (let i = 0; i < 3; i++) tb.add(at(ball(0.04, '#d97706', 0, 5, 4), 0.1 + i * 0.05, 0.49, 0.35));
      tb.add(at(cyl(0.05, 0.07, 0.16, 8, '#93c5fd'), 0.25, 0.53, -0.35));
      for (let i = 0; i < 3; i++) tb.add(at(ball(0.05, ['#f472b6', '#fde047', '#ffffff'][i], 0, 5, 4), 0.22 + i * 0.04, 0.66, -0.35 + (i - 1) * 0.04));
      put(tb, cx, cz, 0, true);
      put(group(at(cyl(0.025, 0.025, 1.6, 6, '#2a2f3d'), 0, 0.8, 0), at(cyl(0.2, 0.2, 0.04, 10, '#2a2f3d'), 0, 0.02, 0), at(cyl(0.18, 0.3, 0.35, 12, '#ffe8b0', 0.6), 0, 1.7, 0)), cx - 2.45, cz - 1.15, 0, true);
      const lights = new THREE.Group();
      for (let i = 0; i < 11; i++) { const t = i / 10; lights.add(at(box(0.07, 0.09, 0.07, ['#fde68a', '#fdba74', '#fca5a5'][i % 3], 2.2, false), -2.0 + 4 * t, 2.35 - Math.sin(t * Math.PI) * 0.3, 0)); }
      for (const dx of [-2.1, 2.1]) lights.add(at(cyl(0.025, 0.025, 2.4, 4, '#a16207'), dx, 1.2, 0));
      put(lights, cx, cz - 1.55); // dây đèn sau lưng bộ sofa (phía bàn làm việc); cột mảnh, không chặn
      put(plant(0.75), cx + 2.2, cz - 1.25); put(plant(0.65), cx + 2.2, cz + 1.3);
      put(atlasDecal(1.6, 0.35, 'tamsu'), cx, bottom - 0.12, 0, false, 0.25);
    }
    // 🧸 Góc gấu bông = GÓC DECOR CHỤP ẢNH ("kiểu đặt trong góc decor chụp ảnh, k cần sofa") ở góc trước trái: tấm phông pastel dựng sát
    // mép trái khu mặt +x (camera góc A thấy chính diện chéo) có chữ nhỏ, gấu khổng lồ ngồi sát phông, gấu vừa, kệ 2 tầng + giỏ gấu nhỏ, chùm bóng bay,
    // dây cờ + đèn dây trên đỉnh phông, hộp quà, gối, thảm tròn. KHÔNG ghế; chừa khoảng trống phía +x (zx0 + 2…3) cho người đứng chụp.
    {
      const ox = zx0, cz = bottom - 2.15, toCam = Math.PI / 2 - 0.35; // mặt +x hơi xoay về camera (+z)
      put(rug(1.05, '#fbcfe8'), ox + 1.35, cz, 0, false, 0.066);
      const wall = group(at(box(0.06, 2.0, 2.4, '#fbcfe8'), 0, 1.1, 0), at(box(0.07, 0.1, 2.44, '#f9a8d4'), 0, 0.12, 0), at(box(0.07, 0.08, 2.44, '#f9a8d4'), 0, 2.12, 0),
        at(box(0.35, 0.04, 0.08, '#f9a8d4'), 0.1, 0.02, -1.1), at(box(0.35, 0.04, 0.08, '#f9a8d4'), 0.1, 0.02, 1.1),
        at(atlasDecal(1.3, 0.297, 'gau'), 0.035, 1.72, 0, 0, Math.PI / 2, 0));
      for (let i = 0; i < 6; i++) wall.add(at(box(0.02, 0.18, 0.18, ['#fde68a', '#bfdbfe', '#ddd6fe', '#bbf7d0', '#fecdd3', '#fed7aa'][i]), 0.04, 1.3 + (i % 2) * 0.14, -0.95 + i * 0.38, Math.PI / 4, 0, 0)); // ô trám pastel trên phông
      for (let i = 0; i < 9; i++) { const t = i / 8; wall.add(at(mk(new THREE.ConeGeometry(0.09, 0.18, 3), ['#f9a8d4', '#fde68a', '#a7f3d0', '#bfdbfe', '#ddd6fe'][i % 5]), 0.06, 2.0 - Math.sin(t * Math.PI) * 0.18, -1.1 + 2.2 * t, Math.PI, 0, 0)); }
      for (let i = 0; i < 10; i++) wall.add(at(box(0.05, 0.06, 0.05, ['#fde68a', '#fdba74', '#fca5a5'][i % 3], 2.2, false), 0.08, 1.88 - Math.sin(i / 9 * Math.PI) * 0.22, -1.08 + i * 0.24)); // đèn dây
      put(wall, ox + 0.3, cz, 0, true);
      const deco = new THREE.Group();
      deco.add(at(bear(2.1, '#d6a273', '#f6dcc0'), ox + 0.78, 0.07, cz - 0.3, 0, toCam, 0)); // gấu khổng lồ ~1,3 m ngồi sát phông
      deco.add(at(bear(0.9, '#f4a7b9', '#fde2ea'), ox + 0.9, 0.07, cz + 0.6, 0, toCam, 0));
      deco.add(at(box(0.36, 0.04, 0.6, '#d6b48a'), ox + 0.55, 0.45, cz + 1.05), at(box(0.36, 0.04, 0.6, '#d6b48a'), ox + 0.55, 0.85, cz + 1.05),
        at(box(0.36, 0.86, 0.04, '#b98b5e'), ox + 0.55, 0.43, cz + 0.77), at(box(0.36, 0.86, 0.04, '#b98b5e'), ox + 0.55, 0.43, cz + 1.33)); // kệ 2 tầng
      [[0.47, cz + 0.92, '#93c5fd', '#e0f2fe'], [0.87, cz + 1.18, '#fcd34d', '#fef3c7'], [0.87, cz + 0.9, '#c4b5fd', '#ede9fe']].forEach(([y, z2, c, cl]) => deco.add(at(bear(0.42, c, cl, true), ox + 0.6, y, z2, 0, toCam, 0)));
      const bx = ox + 1.55, bz = cz + 1.05;
      deco.add(at(mk(new THREE.CylinderGeometry(0.3, 0.24, 0.3, 10, 1, true), '#c08a4a'), bx, 0.15, bz), at(cyl(0.24, 0.24, 0.02, 10, '#a16207'), bx, 0.01, bz));
      [['#efe1c6', '#ffffff', -0.1], ['#a7f3d0', '#ecfdf5', 0.1]].forEach(([c, cl, dz]) => deco.add(at(bear(0.38, c, cl, true), bx, 0.17, bz + dz, 0, toCam, 0)));
      for (const [dx, dz, w, h, c, rb] of [[1.15, -0.95, 0.34, 0.3, '#f9a8d4', '#be185d'], [1.45, -1.05, 0.26, 0.22, '#bfdbfe', '#1d4ed8'], [1.28, -0.7, 0.2, 0.18, '#fde68a', '#dc2626']]) // hộp quà + ruy băng
        deco.add(at(box(w, h, w, c), ox + dx, 0.07 + h / 2, cz + dz), at(box(w + 0.01, h + 0.01, 0.04, rb), ox + dx, 0.07 + h / 2, cz + dz), at(box(0.04, h + 0.01, w + 0.01, rb), ox + dx, 0.07 + h / 2, cz + dz));
      deco.add(at(box(0.12, 0.14, 0.14, '#ef4444'), ox + 1.25, 0.16, cz + 0.15, 0, 0, Math.PI / 4), at(ball(0.075, '#ef4444', 0, 5, 4), ox + 1.25, 0.22, cz + 0.09), at(ball(0.075, '#ef4444', 0, 5, 4), ox + 1.25, 0.22, cz + 0.21)); // gối tim
      const pil = ball(0.18, '#ddd6fe', 0, 6, 4); pil.scale.set(1, 0.45, 1); deco.add(at(pil, ox + 1.6, 0.13, cz - 0.3));
      deco.add(at(cyl(0.12, 0.14, 0.1, 8, '#f9a8d4'), ox + 0.6, 0.05, cz - 1.0)); // chùm bóng bay pastel
      for (const [c, dx, y, dz] of [['#fbcfe8', 0, 2.25, 0], ['#bfdbfe', 0.25, 2.0, 0.15], ['#fde68a', -0.2, 1.95, 0.2], ['#ddd6fe', 0.1, 2.45, -0.2]]) {
        const b = ball(0.2, c, 0.1, 6, 4); b.scale.set(1, 1.15, 1);
        deco.add(at(b, ox + 0.6 + dx, y, cz - 1.0 + dz), at(mk(new THREE.CylinderGeometry(0.005, 0.005, y - 0.25, 3), '#e5e7eb'), ox + 0.6 + dx / 2, (y - 0.15) / 2 + 0.05, cz - 1.0 + dz / 2));
      }
      out.push({ obj: deco, solid: false, zone: ZK });
      out.push({ obj: null, solid: false, zone: ZK, block: [ox + 0.78, cz - 0.3, 0.45] }, { obj: null, solid: false, zone: ZK, block: [ox + 0.55, cz + 1.05, 0.35] }); // gấu khổng lồ, kệ
    }
    // Bảng "💌 Cảm ơn nhau" bên phải bảng sinh nhật (giữa bảng sinh nhật và cây monstera góc phải).
    {
      const bw = Math.min(3.3, z.w - 4.4), cx = slot(z.c[0] + bw / 2 + 0.3, zx1 - 1.4, 1.6);
      if (cx != null) put(atlasBoard(Math.min(2.2, zx1 - 1.4 - z.c[0] - bw / 2 - 0.3), 'thanks', '#fecdd3'), cx, z.top + 0.45, 0, true);
    }
    // Xe trà bên trái hàng trưởng nhóm: ấm trà, 3 tách màu, giỏ bánh (chỉ khi bàn trái nhất cách mép đủ chỗ).
    {
      const mgrs = deskSeats('hr').filter((s) => Math.abs(s.z - (z.top + z.deskZ)) < 0.1);
      const left = Math.min(...mgrs.map((s) => s.x - 1.05), z.c[0]);
      const x = zx0 + 1.1, zz = z.top + z.deskZ + 0.2;
      if (left - (x + 0.5) >= 0.7) {
        const cart = group(at(box(1.0, 0.05, 0.6, '#d6b48a'), 0, 0.8, 0), at(box(1.0, 0.05, 0.6, '#d6b48a'), 0, 0.35, 0));
        for (const dx of [-0.45, 0.45]) for (const dz of [-0.25, 0.25]) cart.add(at(cyl(0.02, 0.02, 0.8, 4, '#a16207'), dx, 0.4, dz));
        const pot = ball(0.13, '#f8fafc'); pot.scale.set(1, 0.8, 1); cart.add(at(pot, -0.2, 0.93, 0));
        cart.add(at(mk(new THREE.CylinderGeometry(0.015, 0.03, 0.16, 5).rotateZ(-1.0), '#f8fafc'), -0.04, 0.95, 0));
        for (let i = 0; i < 3; i++) cart.add(at(cyl(0.045, 0.035, 0.06, 8, ['#fb7185', '#fbbf24', '#34d399'][i]), 0.1 + i * 0.12, 0.855, 0.12));
        cart.add(at(cyl(0.13, 0.1, 0.09, 8, '#b45309'), 0.28, 0.87, -0.12));
        for (let i = 0; i < 3; i++) cart.add(at(ball(0.04, '#fde68a', 0, 6, 4), 0.24 + i * 0.04, 0.93, -0.12));
        put(cart, x, zz, 0, true);
      }
    }
    // Chậu cây góc sau (cây góc trước trái đợt 1 bỏ ở đợt 2a vì che kệ gấu của góc chụp ảnh). Không chặn.
    put(plant(0.8), zx0 + 3.0, z.top + 0.6);
  }

  // ================= MARKETING: sôi động, nổi bật =================
  if (zones.mkt) {
    ZK = 'mkt';
    const z = zones.mkt, { zx0, zx1, bottom } = edges(z);
    frame(z, '#d946ef', 0.18, 0.5); // viền hồng tím hơi sáng
    const bw = Math.min(3.3, z.w - 4.4);
    // Bảng neon "GO VIRAL! 📣" sau khu bên phải (giữa moodboard và cây cao góc phải).
    { const a = z.c[0] + bw / 2 + 0.3, b = zx1 - 1.4, cx = slot(a, b, 1.6); if (cx != null) put(atlasBoard(Math.min(2.4, b - a), 'viral', '#312e81'), cx, z.top + 0.45, 0, true); }
    // Bảng "📈 Reach tuần này +38 %" bên trái moodboard (giữa kệ sản phẩm góc trái và moodboard).
    { const a = zx0 + 2.4, b = z.c[0] - bw / 2 - 0.3, cx = slot(a, b, 1.6); if (cx != null) put(atlasBoard(Math.min(2.0, b - a), 'reach'), cx, z.top + 0.45, 0, true); }
    // STUDIO (đợt 2a; bỏ ring light / máy ảnh / ghế lười góc trước trái của đợt 1): LUÔN có, đặt cố định ở dải trước bên phải khu
    // (sx = zx1 − 3,9, phông ở bottom − 2,8, gọn sâu ~2,6 m), không phụ thuộc khe nhóm HN / SG (prod 05/11: Marketing chỉ có nhóm HN nên bản đầu bị bỏ).
    // Phông quay về camera, ghế đẩu người dẫn trên phông mặt +z, máy quay + ring light phía trước và 2 softbox hai bên đều chĩa vào người dẫn.
    // Bàn hàng cuối cách phông ≥ 1,5 m (d ≥ deskZ + … + 4,3); bên phải chừa chùm bóng bay (zx1 − 1), bên trái không lấn nhãn sàn (tới c + 2,3).
    {
      const sx = zx1 - 3.9, sz = bottom - 2.8, hz = sz + 0.9;
      const frameG = group(at(box(2.6, 0.65, 0.02, '#7c3aed'), 0, 1.775, 0.05), at(box(2.6, 0.65, 0.02, '#ec4899'), 0, 1.125, 0.05), at(box(2.6, 0.55, 0.02, '#fb923c'), 0, 0.525, 0.05),
        at(atlasDecal(1.1, 0.6, 'studio'), 0, 1.77, 0.065),
        at(cyl(0.02, 0.02, 2.9, 5, '#1f2937'), 0, 2.22, 0, 0, 0, Math.PI / 2), at(cyl(0.07, 0.07, 2.6, 8, '#e2e8f0'), 0, 2.15, 0.02, 0, 0, Math.PI / 2));
      for (const dx of [-1.4, 1.4]) frameG.add(at(cyl(0.025, 0.025, 2.3, 5, '#1f2937'), dx, 1.15, 0), at(cyl(0.17, 0.17, 0.03, 6, '#1f2937'), dx, 0.015, 0));
      put(frameG, sx, sz, 0, true);
      // phông giấy cong xuống sàn (không chặn: người dẫn đứng / ngồi trên đó)
      put(group(at(box(2.6, 0.012, 0.42, '#fdba74', 0, false), 0, 0.14, 0.2, Math.PI / 4.6, 0, 0), at(box(2.6, 0.008, 0.85, '#fdba74', 0, false), 0, 0.07, 0.82)), sx, sz);
      put(group(at(cyl(0.22, 0.22, 0.06, 10, '#f8fafc'), 0, 0.62, 0), at(cyl(0.03, 0.03, 0.6, 6, '#94a3b8'), 0, 0.31, 0), at(cyl(0.18, 0.18, 0.02, 8, '#94a3b8'), 0, 0.08, 0)), sx, hz);
      sit(sx, hz, 0, 0.68, 'ghế người dẫn');
      for (const dx of [-1.25, 1.25]) {
        const x = sx + dx, zz = sz + 1.5;
        const sb = group(at(cyl(0.02, 0.02, 1.8, 5, '#111827'), 0, 0.9, 0), at(cyl(0.16, 0.16, 0.03, 6, '#111827'), 0, 0.015, 0),
          at(mk(new THREE.CylinderGeometry(0.42, 0.06, 0.42, 4, 1, true).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4), '#111827'), 0, 1.85, -0.12, -0.25, 0, 0),
          at(mk(new THREE.PlaneGeometry(0.56, 0.56), '#fffbeb', 1.6, false), 0, 1.85, 0.1, -0.25, 0, 0));
        put(sb, x, zz, face(x, zz, sx, hz), true); // mặt sáng (+z cục bộ) chĩa vào người dẫn
      }
      { const x = sx, zz = sz + 2.3, cam = group(at(box(0.2, 0.2, 0.32, '#111827'), 0, 1.32, 0), at(cyl(0.07, 0.08, 0.18, 8, '#374151'), 0, 1.32, -0.24, Math.PI / 2, 0, 0),
          at(ball(0.025, '#ef4444', 2, 5, 4), 0.06, 1.45, 0.1), at(box(0.02, 0.1, 0.14, '#38bdf8', 0.8), 0.11, 1.33, 0.04));
        for (let k = 0; k < 3; k++) { const a = k * 2.09; cam.add(at(cyl(0.015, 0.02, 1.35, 4, '#1f2937'), Math.cos(a) * 0.2, 0.62, Math.sin(a) * 0.2, Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3)); }
        put(cam, x, zz, face(x, zz, sx, hz) + Math.PI, true); } // ống kính ở −z cục bộ -> quay −z về người dẫn
      { const x = sx + 0.6, zz = sz + 2.15; put(group(at(mk(new THREE.TorusGeometry(0.26, 0.03, 4, 14), '#fef9c3', 2.2), 0, 1.45, 0), at(cyl(0.02, 0.02, 1.3, 4, '#111827'), 0, 0.65, 0), at(cyl(0.18, 0.2, 0.04, 6, '#111827'), 0, 0.02, 0)), x, zz, face(x, zz, sx, hz), true); }
    }
    // Đợt 2a: góc PODCAST trước trái (chỗ máy ảnh cũ): thảm tím, bàn chân giữa, 2 ghế đẩu ngồi được ĐỐI DIỆN theo trục x, mic tay đòn chĩa vào từng người, cột ON AIR.
    const px = zx0 + 2.1, pz = bottom - 2.1;
    {
      put(rug(1.35, '#4c1d95'), px, pz, 0, false, 0.066);
      const t = group(at(box(1.1, 0.06, 0.7, '#e2e8f0'), 0, 0.78, 0), at(cyl(0.06, 0.08, 0.75, 8, '#94a3b8'), 0, 0.38, 0), at(cyl(0.3, 0.32, 0.04, 10, '#94a3b8'), 0, 0.02, 0),
        at(box(0.26, 0.16, 0.02, '#334155'), 0, 0.9, -0.05), at(box(0.22, 0.12, 0.004, '#38bdf8', 0.8, false), 0, 0.9, -0.038));
      for (const sd of [-1, 1]) {
        t.add(at(cyl(0.05, 0.05, 0.03, 8, '#111827'), sd * 0.42, 0.82, -0.22), at(box(0.02, 0.36, 0.02, '#111827'), sd * 0.42, 1.0, -0.22),
          at(box(0.02, 0.02, 0.32, '#111827'), sd * 0.5, 1.18, -0.08, 0, sd * 0.45, 0), at(cyl(0.035, 0.035, 0.15, 6, '#9ca3af'), sd * 0.6, 1.1, 0.02, 0, 0, sd * 0.6),
          at(box(0.14, 0.04, 0.12, '#111827'), sd * 0.25, 0.83, 0.2)); // mic chĩa về ghế cùng phía; tai nghe đặt bàn
        put(group(at(cyl(0.2, 0.2, 0.07, 10, '#7c3aed'), 0, 0.55, 0), at(cyl(0.04, 0.04, 0.52, 6, '#9ca3af'), 0, 0.27, 0), at(cyl(0.16, 0.16, 0.02, 8, '#9ca3af'), 0, 0.01, 0)), px + sd * 0.95, pz);
        sit(px + sd * 0.95, pz, -sd * Math.PI / 2, 0.62, 'ghế podcast');
      }
      put(t, px, pz, 0, true);
      put(group(at(cyl(0.025, 0.025, 1.9, 5, '#111827'), 0, 0.95, 0), at(cyl(0.22, 0.24, 0.04, 10, '#111827'), 0, 0.02, 0), at(box(0.74, 0.24, 0.03, '#111827'), 0, 1.95, -0.02), at(atlasDecal(0.7, 0.2, 'onair'), 0, 1.95, 0.0)), px, pz - 1.15);
      put(atlasDecal(1.26, 0.42, 'podcast'), px, bottom - 0.12, 0, false, 0.25);
    }
    // Loa cầm tay đỏ trên bàn trưởng nhóm.
    for (const s of deskSeats('mkt', ['mktm'])) put(group(at(mk(new THREE.ConeGeometry(0.11, 0.28, 10, 1, true).rotateZ(Math.PI / 2), '#ef4444'), 0, 0.12, 0),
      at(cyl(0.035, 0.035, 0.1, 6, '#111827'), 0.17, 0.12, 0, 0, 0, Math.PI / 2), at(box(0.04, 0.1, 0.04, '#111827'), 0.14, 0.05, 0)), s.x + 0.42, s.z - 0.62, 0.6, false, 0.88);
    // Biểu tượng: chùm 4 bóng bay góc trước phải (chân đế chặn đường, dây + bóng ở trên cao).
    {
      const bal = group(at(cyl(0.14, 0.16, 0.12, 8, '#d946ef'), 0, 0.06, 0));
      for (const [c, dx, y, dz] of [['#f43f5e', 0, 2.3, 0], ['#facc15', 0.35, 2.05, 0.2], ['#22d3ee', -0.3, 2.0, 0.25], ['#a855f7', 0.1, 2.55, -0.25]]) {
        const b = ball(0.24, c, 0.15, 10, 8); b.scale.set(1, 1.15, 1);
        bal.add(at(b, dx, y, dz));
        bal.add(at(mk(new THREE.CylinderGeometry(0.005, 0.005, y - 0.3, 3), '#e5e7eb'), dx / 2, (y - 0.2) / 2 + 0.1, dz / 2));
      }
      put(bal, zx1 - 0.8, bottom - 0.8, 0, false); // sát góc trước phải: khỏi che phông studio
      out.push({ obj: null, solid: false, zone: ZK, block: [zx1 - 0.8, bottom - 0.8, 0.3] }); // chân bóng bay: chặn tròn nhỏ (bóng vươn rộng nên không chặn theo hộp bao)
    }
    // Giấy kim tuyến rải quanh góc podcast (ngoài mép thảm tím; đợt 1 quanh ghế lười đã bỏ). Không chặn.
    {
      const conf = new THREE.Group(), cx = px, cz = pz;
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39996, r = 1.45 + ((i * 0.618) % 1) * 0.6, x = cx + Math.cos(a) * r, zz = cz + Math.sin(a) * r * 0.8;
        if (x < zx0 + 0.15 || zz > bottom - 0.15) continue;
        conf.add(at(box(0.09, 0.006, 0.05, ['#f43f5e', '#facc15', '#22d3ee', '#a855f7', '#22c55e'][i % 5], 0, false), x, 0.066, zz, 0, a));
      }
      out.push({ obj: conf, solid: false, zone: ZK });
    }
  }
  return out;
}
