// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ⛄ 9 người tuyết ngoài trời cao ~1,4 m (mockup noel/16–17).
// Sân văn phòng (quanh khu hút thuốc): 1 cổ điển mũ chóp · 2 mũ len kính tròn · 3 ôm quà; Vườn Pet: 4 mèo tuyết · 5 chó tuyết nằm · 6 dắt cún đội mũ Noel;
// Nông Trại: 7 nông dân nón lá vác cuốc · 8 bù nhìn tuyết · 9 ôm rổ rau. Chỉ nạp cùng chunk noel-office.js (tắt Trang trí Noel = gỡ hết).
// Vẽ: MỘT lưới gộp cho cả 9 con (màu theo đỉnh) + "xương" tự làm: mỗi con 4 ma trận (0 nền + bóng, 1 thân, 2 tay / đuôi / chim, 3 mũ),
// mỗi đỉnh mang chỉ số xương (aBone), vertex shader nhân ma trận ⇒ +1 lệnh vẽ, không đèn thật, không đổ bóng (đĩa bóng vẽ sẵn).
// Bấm: vẫy tay / vẫy đuôi / chim nhảy + bong bóng câu chúc (≤ 1 câu / 3 s). Móc Ném Tuyết: window.xmSnowman.hit(id) hoặc sự kiện
// 'xm-snowman-hit' {detail:{id}} ⇒ mũ bay lên rồi rơi về chỗ cũ trong 2 s (mèo / chó: nhảy cẫng). 0 relay / Convex / D1, không 🪷, không âm thanh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SNOW = '#f5f9fd', COAL = '#1f2937', CARROT = '#f97316', TWIG = '#7a4a26', RED = '#d61f3c', GOLD = '#f6c453', WHITE = '#ffffff';
const SAY = {
  office: ['Giáng sinh an lành! 🎄', 'Nhớ mặc ấm nha ❄️', 'Làm việc vui, nghỉ lễ vui ⛄', 'Đi ngang nhớ vẫy mình nha 👋', 'Cà phê nóng chưa? ☕', 'Chúc deadline nhẹ như tuyết 🌨️'],
  garden: ['Meo~ Giáng sinh an lành 🐾', 'Gâu! Ném tuyết với mình không? ⛄', 'Nhớ cho pet ăn nha 🦴', 'Pet nhà bạn đáng yêu ghê 🎄', 'Dọn phân giúp vườn sạch nha 🧹'],
  farm: ['Hôm nay thu hoạch được bao nhiêu rồi? 🥕', 'Rau Noel tươi ngon đây! 🥬', 'Mùa đông nhớ tưới đều tay 🌱', 'Giáng sinh an lành, bà con! 🎄', 'Chim ơi đừng ăn hạt giống nha 🐦'],
};
const CSS = `.xm-say{position:fixed;z-index:5;transform:translate(-50%,-100%);max-width:240px;padding:7px 12px;border-radius:12px;background:#fff;color:#0f2a44;border:2px solid ${GOLD};
font-size:13px;font-weight:700;line-height:1.35;text-align:center;box-shadow:0 6px 18px rgba(15,42,68,.25);pointer-events:none;animation:xm-in .2s ease-out}
.xm-say::after{content:'';position:absolute;left:50%;bottom:-8px;width:12px;height:12px;margin-left:-7px;background:#fff;border:2px solid ${GOLD};border-top:0;border-left:0;transform:rotate(45deg)}`;

// ---- Hình học: mỗi khối tô 1 màu + mang chỉ số xương ----
const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
function shape(g, color, bone) {
  const p = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(p.attributes)) if (k !== 'position' && k !== 'normal') p.deleteAttribute(k);
  const n = p.attributes.position.count, c = new Float32Array(n * 3), col = new THREE.Color(color);
  for (let i = 0; i < n; i++) col.toArray(c, i * 3);
  p.setAttribute('color', new THREE.BufferAttribute(c, 3)); p.setAttribute('aBone', new THREE.BufferAttribute(new Float32Array(n).fill(bone), 1));
  return p;
}
// Một con: bộ dựng khối theo toạ độ riêng (gốc = chân, mặt quay +z); b(i) = chỉ số xương thứ i của con này.
function kit(k, out) {
  const b = (i) => k * 4 + i;
  const put = (g, color, bone, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    g.applyMatrix4(Mx.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))); out.push(shape(g, color, b(bone)));
  };
  const ball = (r, x, y, z, color, bone = 1, sx = 1, sy = 1, sz = 1, seg = r > 0.12 ? 14 : 6) => put(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.7))), color, bone, x, y, z, 0, 0, 0, sx, sy, sz);
  const stick = (a, c, r, color, bone = 1, seg = 5) => { const A = new THREE.Vector3(...a), C = new THREE.Vector3(...c), d = C.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(r, r, L, seg); g.applyMatrix4(Mx.compose(A.clone().addScaledVector(d, 0.5), Q.setFromUnitVectors(UP, d.normalize()), S1)); out.push(shape(g, color, b(bone))); };
  const face = (y, r, bone = 1, z0 = 0, x0 = 0) => { // mắt than, mũi cà rốt, miệng 5 chấm
    for (const s of [-1, 1]) ball(0.022, x0 + s * 0.065, y + 0.045, z0 + r * 0.92, COAL, bone);
    put(new THREE.ConeGeometry(0.026, 0.14, 7), CARROT, bone, x0, y, z0 + r + 0.055, Math.PI / 2);
    for (let i = 0; i < 5; i++) { const a = -0.5 + i * 0.25; ball(0.011, x0 + Math.sin(a) * 0.08, y - 0.075 + Math.abs(a) * 0.05, z0 + r * 0.9, COAL, bone); }
  };
  const buttons = (y, r, n = 3) => { for (let i = 0; i < n; i++) { const dy = 0.1 - i * 0.1; ball(0.022, 0, y + dy, Math.sqrt(r * r - dy * dy) + 0.005, COAL); } };
  const scarf = (y, c, tail, z = 0) => { put(new THREE.TorusGeometry(0.16, 0.048, 6, 16), c, 1, 0, y, z, Math.PI / 2); put(new THREE.BoxGeometry(0.075, 0.22, 0.035), tail ?? c, 1, 0.08, y - 0.12, z + 0.18, 0.15, 0, 0.12); };
  const body = (o = {}) => { // 3 cầu: chân r .36, giữa r .26, đầu r .19 ⇒ đỉnh đầu 1,34 m (+ mũ ≈ 1,4–1,6 m)
    ball(0.36, 0, 0.34, 0, SNOW, 1, 1, 0.95, 1); ball(0.26, 0, 0.8, 0, SNOW); ball(0.19, 0, 1.15, 0, SNOW);
    face(1.15, 0.19); if (o.buttons !== false) buttons(0.8, 0.26);
    if (o.scarf) scarf(0.99, o.scarf, o.tail);
  };
  const arm = (s, hand, bone, mitt) => { const sh = [s * 0.2, 0.88, 0]; stick(sh, hand, 0.022, TWIG, bone);
    if (mitt) ball(0.05, hand[0], hand[1], hand[2], mitt, bone); else { const h = new THREE.Vector3(...hand); stick(hand, [h.x + s * 0.09, h.y + 0.1, h.z], 0.012, TWIG, bone); stick(hand, [h.x + s * 0.12, h.y - 0.03, h.z], 0.012, TWIG, bone); } };
  const shadow = (rx, rz = rx) => put(new THREE.CircleGeometry(1, 20), '#cfdceb', 0, 0, 0.014, 0, -Math.PI / 2, 0, 0, rx, rz, 1);
  const hats = {
    top: () => { put(new THREE.CylinderGeometry(0.21, 0.21, 0.025, 16), COAL, 3, 0, 1.31, 0); put(new THREE.CylinderGeometry(0.13, 0.14, 0.26, 14), COAL, 3, 0, 1.45, 0); put(new THREE.CylinderGeometry(0.143, 0.143, 0.045, 14), RED, 3, 0, 1.35, 0); },
    beanie: (c, band, pom = WHITE) => { put(new THREE.SphereGeometry(0.2, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), c, 3, 0, 1.2, 0, 0, 0, 0, 1, 1.15, 1); put(new THREE.TorusGeometry(0.19, 0.035, 6, 16), band, 3, 0, 1.21, 0, Math.PI / 2); ball(0.055, 0, 1.45, 0, pom, 3); },
    santa: () => { put(new THREE.ConeGeometry(0.18, 0.34, 12), RED, 3, -0.04, 1.42, 0, 0, 0, 0.35); put(new THREE.TorusGeometry(0.175, 0.048, 6, 16), WHITE, 3, 0, 1.27, 0, Math.PI / 2); ball(0.05, -0.1, 1.57, 0, WHITE, 3); },
    nonla: (dy = 0) => { put(new THREE.ConeGeometry(0.38, 0.24, 18), '#d4b366', 3, 0, 1.41 + dy, 0); for (const r of [0.15, 0.27]) put(new THREE.TorusGeometry(r, 0.01, 3, 18), '#a8873f', 3, 0, 1.53 + dy - r * 0.63 * 0.95, 0, Math.PI / 2); put(new THREE.TorusGeometry(0.17, 0.012, 4, 16), '#8a6a2f', 3, 0, 1.33 + dy, 0, Math.PI / 2); },
  };
  return { b, put, ball, stick, face, buttons, scarf, body, arm, shadow, hats };
}

// 9 kiểu. Trả { pivot: chốt xương 2 (tay vẫy / đuôi / chim), hatY: chốt mũ, sc: tỉ lệ, beast: mèo / chó (bị ném: nhảy thay vì bay mũ) }
const TYPES = {
  1(K) { K.body({ scarf: RED }); K.hats.top(); K.arm(-1, [-0.6, 1.08, 0], 1); K.arm(1, [0.6, 1.08, 0], 2); K.shadow(0.5); return { pivot: [0.2, 0.88, 0], hatY: 1.32 }; },
  2(K) { K.body({ scarf: '#16a34a', tail: '#facc15' }); K.hats.beanie('#16a34a', '#facc15');
    for (const s of [-1, 1]) K.put(new THREE.TorusGeometry(0.048, 0.011, 5, 14), COAL, 1, s * 0.065, 1.195, 0.18); K.stick([-0.017, 1.195, 0.185], [0.017, 1.195, 0.185], 0.008, COAL);
    K.arm(-1, [-0.58, 0.72, 0.05], 1); K.arm(1, [0.5, 1.25, 0.05], 2); K.shadow(0.5); return { pivot: [0.2, 0.88, 0], hatY: 1.32, wave: 1, lift: 0.05 }; },
  3(K) { K.body({ scarf: RED, buttons: false }); K.hats.santa();
    K.put(new THREE.BoxGeometry(0.32, 0.27, 0.22), '#16a34a', 1, 0, 0.78, 0.27); K.put(new THREE.BoxGeometry(0.065, 0.28, 0.23), '#facc15', 1, 0, 0.78, 0.27); K.put(new THREE.BoxGeometry(0.33, 0.065, 0.23), '#facc15', 1, 0, 0.78, 0.27);
    for (const s of [-1, 1]) K.ball(0.045, s * 0.05, 0.94, 0.27, '#facc15', 1, 1.3, 0.8, 0.8);
    K.arm(-1, [-0.17, 0.82, 0.3], 1); K.arm(1, [0.17, 0.82, 0.3], 2); K.shadow(0.5); return { pivot: [0.2, 0.88, 0], hatY: 1.32, hold: 1 }; },
  4(K) { // mèo tuyết ngồi: tai hồng, ria, vòng cổ chuông vàng, đuôi cong (xương 2)
    K.ball(0.34, 0, 0.32, 0, SNOW, 1, 1, 1.02, 0.95); K.ball(0.22, 0, 0.78, 0.02, SNOW, 1, 1.08, 0.95, 1);
    for (const s of [-1, 1]) { K.put(new THREE.ConeGeometry(0.075, 0.16, 8), SNOW, 1, s * 0.12, 0.98, 0.02, 0, 0, -s * 0.3); K.put(new THREE.ConeGeometry(0.042, 0.1, 6), '#f9a8c4', 1, s * 0.118, 0.965, 0.05, 0, 0, -s * 0.3);
      K.ball(0.025, s * 0.075, 0.81, 0.21, COAL); for (let i = 0; i < 3; i++) K.stick([s * 0.07, 0.75 + i * 0.02, 0.22], [s * 0.22, 0.73 + i * 0.045, 0.2], 0.0045, '#94a3b8', 1, 3); }
    K.ball(0.022, 0, 0.75, 0.24, '#f472b6'); K.put(new THREE.TorusGeometry(0.15, 0.03, 6, 16), RED, 1, 0, 0.6, 0.02, Math.PI / 2 + 0.15); K.ball(0.04, 0, 0.53, 0.18, GOLD);
    for (let i = 0; i < 7; i++) { const a = i / 6, x = 0.28 + Math.sin(a * 2.2) * 0.14, y = 0.12 + a * 0.5, z = -0.18 - Math.sin(a * 3) * 0.06; K.ball(0.05 - a * 0.012, x, y, z, SNOW, 2, 1, 1, 1, 8); }
    K.shadow(0.45); return { pivot: [0.26, 0.12, -0.18], sc: 1.25, beast: 1, tailAx: 'y' }; },
  5(K) { // chó tuyết nằm: tai nâu cụp, khăn đỏ, lè lưỡi, đuôi vẫy (xương 2)
    K.ball(0.3, 0.12, 0.27, 0, SNOW, 1, 1.55, 0.88, 1); K.ball(0.22, -0.34, 0.52, 0.12, SNOW);
    for (const s of [-1, 1]) K.ball(0.12, -0.34 + s * 0.2, 0.5, 0.1, '#b4825a', 1, 0.45, 1, 0.8);
    for (const s of [-1, 1]) K.ball(0.024, -0.34 + s * 0.07, 0.57, 0.31, COAL); K.ball(0.035, -0.34, 0.5, 0.34, COAL); K.put(new THREE.BoxGeometry(0.06, 0.07, 0.02), '#f472b6', 1, -0.34, 0.42, 0.32, 0.3);
    K.put(new THREE.TorusGeometry(0.14, 0.04, 6, 16), RED, 1, -0.27, 0.36, 0.08, Math.PI / 2, 0, 0.5);
    for (const [x, z] of [[-0.3, 0.28], [-0.1, 0.3], [0.25, 0.27], [0.45, 0.22]]) K.ball(0.075, x, 0.06, z, SNOW, 1, 1, 0.7, 1.2, 8);
    K.stick([0.52, 0.32, 0], [0.62, 0.62, -0.03], 0.035, SNOW, 2, 6); K.ball(0.045, 0.62, 0.64, -0.03, SNOW, 2, 1, 1, 1, 8);
    K.shadow(0.7, 0.42); return { pivot: [0.52, 0.32, 0], sc: 1.3, beast: 1, tailAx: 'x' }; },
  6(K) { K.body({ scarf: RED }); K.hats.santa(); K.arm(-1, [-0.55, 1.12, 0.05], 2, '#b08968'); K.arm(1, [0.5, 0.62, 0.22], 1);
    // cún cam đội mũ Noel + dây dắt
    const px = 0.62, pz = 0.4; K.ball(0.13, px, 0.13, pz, '#f2b35e', 1, 1.25, 0.9, 1, 10); K.ball(0.1, px - 0.06, 0.29, pz + 0.12, '#f2b35e', 1, 1, 1, 1, 10);
    for (const s of [-1, 1]) { K.ball(0.016, px - 0.06 + s * 0.035, 0.31, pz + 0.21, COAL); K.ball(0.045, px - 0.06 + s * 0.085, 0.3, pz + 0.09, '#c98a3e', 1, 0.6, 1.2, 0.6, 6); }
    K.put(new THREE.ConeGeometry(0.065, 0.13, 8), RED, 1, px - 0.06, 0.42, pz + 0.12, 0, 0, 0.3); K.ball(0.02, px - 0.09, 0.48, pz + 0.12, WHITE);
    K.stick([0.5, 0.62, 0.22], [px - 0.04, 0.24, pz + 0.05], 0.009, '#9f1239', 1, 4);
    K.shadow(0.55); return { pivot: [-0.2, 0.88, 0], hatY: 1.32, wave: -1 }; },
  7(K) { K.body({ scarf: '#3b82f6' }); K.hats.nonla(); K.arm(-1, [-0.58, 0.78, 0.05], 2); K.arm(1, [0.4, 1.12, 0.08], 1);
    K.stick([0.12, 0.66, 0.1], [0.78, 1.6, 0.06], 0.022, '#a16207', 1); K.put(new THREE.BoxGeometry(0.2, 0.05, 0.12), '#94a3b8', 1, 0.82, 1.56, 0.06, 0, 0, -0.95);
    K.shadow(0.5); return { pivot: [-0.2, 0.88, 0], hatY: 1.32, wave: -1 }; },
  8(K) { // bù nhìn: cọc gỗ chữ thập, áo kẻ đỏ, nón lá, rơm ở tay, chim đậu (xương 2)
    K.stick([0, 0, 0], [0, 1.15, 0], 0.04, '#8b5a2b', 1, 6); K.stick([-0.72, 1.02, 0], [0.72, 1.02, 0], 0.035, '#8b5a2b', 1, 6);
    K.ball(0.25, 0, 0.72, 0, SNOW, 1, 1, 0.95, 1); K.ball(0.19, 0, 1.33, 0, SNOW); K.face(1.33, 0.19);
    K.put(new THREE.BoxGeometry(1.0, 0.22, 0.24), '#d24b4b', 1, 0, 1.02, 0); for (let i = 0; i < 7; i++) K.put(new THREE.BoxGeometry(0.02, 0.225, 0.245), '#fde2e2', 1, -0.45 + i * 0.15, 1.02, 0);
    K.put(new THREE.BoxGeometry(1.005, 0.02, 0.245), '#fde2e2', 1, 0, 1.0, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) K.put(new THREE.ConeGeometry(0.02, 0.18, 4), '#e6c55a', 1, s * 0.66, 1.02 + (i - 1.5) * 0.035, 0, 0, 0, -s * Math.PI / 2 + (i - 1.5) * 0.25);
    K.hats.nonla(0.18);
    K.ball(0.055, 0.56, 1.11, 0, '#334155', 2, 1.3, 1, 1, 8); K.ball(0.035, 0.5, 1.17, 0.01, '#334155', 2, 1, 1, 1, 6); K.put(new THREE.ConeGeometry(0.012, 0.04, 4), '#f59e0b', 2, 0.465, 1.165, 0.01, 0, 0, Math.PI / 2);
    K.shadow(0.4); return { pivot: [0.56, 1.06, 0], hatY: 1.5, bird: 1 }; },
  9(K) { K.body({ scarf: '#f97316', buttons: false }); K.hats.beanie('#65803a', '#f5deb3', '#65803a');
    K.put(new THREE.CylinderGeometry(0.21, 0.16, 0.17, 12), '#b7834a', 1, 0, 0.66, 0.28); K.put(new THREE.TorusGeometry(0.205, 0.022, 5, 16), '#8a5a2b', 1, 0, 0.745, 0.28, Math.PI / 2);
    K.ball(0.06, -0.08, 0.78, 0.26, '#ef4444', 1, 1, 0.9, 1, 8); K.ball(0.065, 0.08, 0.78, 0.3, '#a3e635', 1, 1, 1, 1, 8); K.ball(0.05, 0.02, 0.79, 0.18, '#ef4444', 1, 1, 0.9, 1, 8);
    K.put(new THREE.ConeGeometry(0.03, 0.2, 6), CARROT, 1, -0.06, 0.8, 0.36, Math.PI / 2 + 0.3, 0.4); for (const s of [-1, 1]) K.stick([0.08, 0.83, 0.3], [0.08 + s * 0.04, 0.93, 0.3], 0.008, '#4d7c0f', 1, 3);
    K.arm(-1, [-0.2, 0.75, 0.3], 1); K.arm(1, [0.2, 0.75, 0.3], 2); K.shadow(0.5); return { pivot: [0.2, 0.88, 0], hatY: 1.32, hold: 1 }; },
};

/**
 * Dựng 9 người tuyết. spots = { [id]: { x, z, yaw, zone: 'office'|'garden'|'farm' } } (thiếu id nào thì bỏ con đó).
 * parent: nhóm gắn lưới; farmShown(): Nông Trại đã nạp chưa (chưa thì ẩn 3 con ruộng); actionHits: mảng vùng bấm của main.js.
 */
export function mountSnowmen({ parent, camera, renderer, spots, actionHits, blockAt, farmShown = () => true, me = () => null, STILL = false, WEAK = false }) {
  if (!document.getElementById('xm-say-css')) { const st = document.createElement('style'); st.id = 'xm-say-css'; st.textContent = CSS; document.head.appendChild(st); }
  const ids = Object.keys(TYPES).map(Number).filter((id) => spots[id]), N = 9, parts = [], meta = {};
  ids.forEach((id) => { const K = kit(id - 1, parts); meta[id] = { id, ...spots[id], sc: 1, ...TYPES[id](K) }; });
  const geo = mergeGeometries(parts); for (const g of parts) g.dispose();
  const bones = Array.from({ length: N * 4 }, () => new THREE.Matrix4().makeScale(0, 0, 0));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uB = { value: bones };
    sh.vertexShader = `attribute float aBone;\nuniform mat4 uB[${N * 4}];\n${sh.vertexShader}`
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 xmB = uB[int(aBone + 0.5)];\nobjectNormal = normalize(mat3(xmB) * objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (xmB * vec4(transformed, 1.0)).xyz;');
  };
  mat.customProgramCacheKey = () => 'xm-snowmen';
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'xm-snowmen'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; parent.add(mesh);

  // ---- Trạng thái hoạt ảnh từng con: wave (vẫy / vẫy đuôi / chim nhảy, 1,6 s), hat (mũ bay 2 s), hop (thú nhảy), sway (lắc nhẹ khi có người gần) ----
  const st = Object.fromEntries(ids.map((id) => [id, { wave: -1, hat: -1, hop: -1, sway: 0 }]));
  const base = new THREE.Matrix4(), tmp = new THREE.Matrix4(), tmp2 = new THREE.Matrix4(), R2 = new THREE.Matrix4(), AX = new THREE.Vector3(1, 0, 0), P = new THREE.Vector3(), Qa = new THREE.Quaternion(), Sv = new THREE.Vector3();
  const pose = (id, now) => {
    const M = meta[id], s = st[id], k = (id - 1) * 4, shown = M.zone !== 'farm' || farmShown();
    if (!shown) { for (let i = 0; i < 4; i++) bones[k + i].makeScale(0, 0, 0); return; }
    base.compose(P.set(M.x, 0, M.z), Qa.setFromAxisAngle(UP, M.yaw), Sv.setScalar(M.sc)); bones[k].copy(base);
    // thân: lắc nhẹ quanh chân (khi có người gần / vừa bấm), thú bị ném thì nhảy cẫng 0,6 s
    const wv = s.wave >= 0 ? Math.sin(Math.min(1, s.wave / 1.6) * Math.PI) : 0;
    const rock = Math.sin(now / 260 + id) * (0.035 * s.sway + 0.07 * wv) * (M.hold || M.beast ? 1 : 0.6);
    const hop = s.hop >= 0 ? Math.max(0, Math.sin(Math.min(1, s.hop / 0.6) * Math.PI)) * 0.25 : 0, sq = s.hop >= 0 && s.hop < 0.12 ? 1 - s.hop : 1;
    tmp.compose(P.set(0, hop, 0), Qa.setFromEuler(E.set(0, 0, rock)), Sv.set(1, sq < 1 ? 0.92 : 1, 1)); bones[k + 1].multiplyMatrices(base, tmp);
    // xương 2: tay vẫy (quanh trục z ở vai), đuôi vẫy, chim nhảy
    const [px, py, pz] = M.pivot; const r2 = R2.identity();
    if (s.wave >= 0) { const w = Math.sin(s.wave * 11) * Math.min(1, s.wave * 4, (1.6 - s.wave) * 4);
      if (M.bird) r2.compose(P.set(0, Math.abs(Math.sin(s.wave * 7)) * 0.12, 0), Qa.setFromEuler(E.set(0, w * 0.4, 0)), S1);
      else if (M.beast) r2.makeRotationAxis(M.tailAx === 'x' ? AX : UP, w * 0.6);
      else r2.makeRotationZ((M.wave || Math.sign(px) || 1) * ((M.lift ?? 0.55) + w * 0.45) * (M.hold ? 0.3 : 1)); }
    bones[k + 2].multiplyMatrices(bones[k + 1], tmp.makeTranslation(px, py, pz)).multiply(r2).multiply(tmp2.makeTranslation(-px, -py, -pz));
    // xương 3: mũ bay 2 s (lên 0,7 s tới 1,3 m, xoay, rơi về, nảy nhẹ 0,3 s)
    let hm = tmp.identity();
    if (s.hat >= 0 && M.hatY) { const t = s.hat, y = t < 1.4 ? 3.7 * t - 2.64 * t * t : t < 1.8 ? Math.sin(((t - 1.4) / 0.4) * Math.PI) * 0.07 : 0;
      const spin = t < 1.4 ? t * 9 : 0, tilt = t < 1.4 ? Math.sin(t * 6) * 0.5 : 0; hm = tmp.compose(P.set(Math.sin(t * 3) * 0.12 * (t < 1.4 ? 1 : 0), Math.max(0, y), 0), Qa.setFromEuler(E.set(tilt, spin, tilt * 0.6)), S1); }
    bones[k + 3].multiplyMatrices(bones[k + 1], tmp2.makeTranslation(0, M.hatY ?? 0, 0)).multiply(hm).multiply(R2.makeTranslation(0, -(M.hatY ?? 0), 0));
  };
  let farmWas = farmShown();
  for (const id of ids) pose(id, 0);

  // ---- Bong bóng câu chúc trên đầu (theo con khi camera trôi), ≤ 1 câu / 3 s ----
  let say = null, sayAt = 0;
  const v = new THREE.Vector3();
  const place = () => { if (!say) return; const M = meta[say.id]; v.set(M.x, 1.75 * (M.beast ? 0.75 : 1) * Math.min(1.1, M.sc), M.z).project(camera); const r = renderer.domElement.getBoundingClientRect();
    say.el.style.display = v.z > 1 ? 'none' : ''; say.el.style.left = `${r.left + (v.x + 1) / 2 * r.width}px`; say.el.style.top = `${r.top + (1 - v.y) / 2 * r.height}px`; };
  const speak = (id) => { const nowMs = performance.now(); if (nowMs - sayAt < 3000) return; sayAt = nowMs; say?.el.remove();
    const L = SAY[meta[id].zone] || SAY.office, el = document.createElement('div'); el.className = 'xm-say'; el.textContent = L[Math.floor(Math.random() * L.length)];
    document.body.appendChild(el); say = { id, el, until: nowMs + 3000 }; place(); };

  // ---- Vùng bấm vô hình (trụ 1,1 × 1,6 m), 0 lệnh vẽ ----
  const hitGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.6, 10), hitMat = new THREE.MeshBasicMaterial({ visible: false }), hits = [];
  for (const id of ids) { const M = meta[id], h = new THREE.Mesh(hitGeo, hitMat); h.position.set(M.x, 0.8, M.z); h.scale.setScalar(M.sc); h.name = `xm-snowman-${id}`;
    h.userData.title = '⛄ Người tuyết · bấm để chào'; h.userData.action = () => poke(id); h.visible = M.zone !== 'farm' || farmWas; parent.add(h); hits.push(h); actionHits?.push(h);
    blockAt?.(M.x, M.z, M.id === 5 ? 0.55 * M.sc : 0.4 * M.sc); }

  const poke = (id) => { if (!meta[id]) return; if (!STILL) { st[id].wave = 0; if (meta[id].beast) st[id].hop = 0; } speak(id); };
  /** Móc Ném Tuyết: ném trúng người tuyết id (1–9) ⇒ mũ bay lên rồi rơi về chỗ cũ sau 2 s (mèo / chó: nhảy cẫng). Trả true nếu có con đó. */
  const hit = (id) => { const s = st[id]; if (!s) return false; if (STILL) return true; if (meta[id].beast) { s.hop = 0; s.wave = 0.4; } else if (s.hat < 0 || s.hat > 1.4) s.hat = 0; return true; };
  const list = () => ids.filter((id) => meta[id].zone !== 'farm' || farmShown()).map((id) => { const M = meta[id]; return { id, zone: M.zone, x: M.x, z: M.z, r: 0.45 * M.sc, h: 1.45 * M.sc }; });
  const onHit = (e) => hit(Number(e.detail?.id)); addEventListener('xm-snowman-hit', onHit);
  const scr = (id) => { const M = meta[id]; if (!M) return null; v.set(M.x, 0.8, M.z).project(camera); const r = renderer.domElement.getBoundingClientRect(); return { x: Math.round(r.left + (v.x + 1) / 2 * r.width), y: Math.round(r.top + (1 - v.y) / 2 * r.height) }; }; // QA: toạ độ màn hình
  window.xmSnowman = { hit, list, poke, scr };

  let acc = 0;
  return {
    hit, list,
    update(dt, now) {
      const t = now ?? performance.now(); let any = false;
      const fs = farmShown(); if (fs !== farmWas) { farmWas = fs; any = true; for (const h of hits) if (/-(7|8|9)$/.test(h.name)) h.visible = fs; }
      if (!STILL && !WEAK && (acc += dt) >= 0.3) { acc = 0; const pp = me()?.ch?.root?.position;
        for (const id of ids) { const M = meta[id], near = !!pp && Math.hypot(pp.x - M.x, pp.z - M.z) < 3; if ((st[id].sway > 0) !== near) { st[id].sway = near ? 1 : 0; any = true; } } }
      for (const id of ids) { const s = st[id]; let act = s.sway > 0;
        if (s.wave >= 0) { s.wave += dt; act = true; if (s.wave > 1.6) s.wave = -1; }
        if (s.hat >= 0) { s.hat += dt; act = true; if (s.hat > 2) s.hat = -1; }
        if (s.hop >= 0) { s.hop += dt; act = true; if (s.hop > 0.6) s.hop = -1; }
        if (act || any) { pose(id, t); any = true; } }
      if (say) { if (performance.now() > say.until) { say.el.remove(); say = null; } else place(); }
    },
    dispose() {
      removeEventListener('xm-snowman-hit', onHit); if (window.xmSnowman?.hit === hit) delete window.xmSnowman; say?.el.remove();
      for (const h of hits) { const i = actionHits?.indexOf(h) ?? -1; if (i >= 0) actionHits.splice(i, 1); parent.remove(h); }
      parent.remove(mesh); geo.dispose(); mat.dispose(); hitGeo.dispose(); hitMat.dispose();
    },
  };
}
