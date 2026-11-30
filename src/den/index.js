// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ☁️ Đảo Đền An Lành: cảnh + gieo quẻ + 4 am + sổ quẻ + thang cuốn, brief dev.
// Chunk lười: main.js nạp khi mình cách khu ≤ 15 m (loadDen). Hình học đi lại / độ cao / nav ở src/den/height.js (gói chính).
// Gieo quẻ chạy hoàn toàn trên máy: quẻ = hàm xác định (email | id nhân vật + ngày VN), sổ quẻ localStorage. Relay 0, D1 0.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mountBoard as mountCoBoard, GAME as CO_GAME, GAME2 as CO_GAME2, DIMS as CO_DIMS, LABEL as CO_LABEL } from './co/table.js'; // bàn chơi đảo am, luật / máy / màn chơi nạp lười
import { injectCss } from '../css/inject.js';
import { DEN_CSS } from '../css/den.css.js';
import { DEN_SLABS } from './height.js';
import { readBook, writeBook, vnDate, vnDayNum, dateOf, msToMidnight, whoKey, nowMs } from './book.js';
import { createDenSound } from './sound.js';
import { cardHtml, cardClass, cardStyle, esc, themeOf, hanNum, giaiOf, addGiai, GIAI_MAX } from './card.js';
import { openLac, beatK } from './lac.js';
import { mainSpots, amLayout, teaSeats, ben2 } from './spots.js';
import { mountLotoTable, LOTO_LABEL, LOTO_SOON } from './loto/spot.js'; // 🎱 Am Công Việc: bàn Lô tô chơi với nhau (thiết kế, vận hành duyệt), màn chơi nạp lười
import { createCharacter } from '../world.js';
import { mountThienHa } from './thay/thienha.js'; // 🌌 Am Bình An kiểu thiên hà: vòm sao, sàn tinh đồ, hành tinh, tinh vân
import { mountThay, GAME_ID as THAY_ID } from './thay/goc.js'; // 🔮 góc Thầy xem Am Bình An (thiết kế), màn xem nạp lười
import { mountWish } from './wish/spot.js'; // 🎐 Bảng Nguyện Vọng ở Chính Đài: giàn treo thẻ, bảng đọc / viết nạp lười (wish/ui.js), dữ liệu Worker pet GET /wishes
import { mountBang } from './lich/bang.js'; // 📅 MỘT bảng lịch tháng ở Chính Đài (gộp từ 4 am), màn lịch nạp lười
import { mountLa } from './la/spot.js'; // 🍃 đống lá dưới cây bồ đề (Lá của ngày, thiết kế); thẻ lá / sổ / ảnh nạp lười (la/ui.js)
import { mountBatZone } from './bat/zone.js'; // 🥣 góc bát xướng bãi cỏ đông (thiết kế); âm + HUD + bát v2 nạp lười khi tham gia

let queLoad = null;
const loadQue = () => (queLoad ||= import('./que.js').catch((e) => { queLoad = null; throw e; }));
let lichLoad = null; // 📅 thẻ Hôm nay / hộp tuổi / màn lịch (src/den/lich/ui.js)
const loadLich = () => (lichLoad ||= import('./lich/ui.js').catch((e) => { lichLoad = null; throw e; }));
let laLoad = null; // 🍃 chữ 48 lá + thẻ + sổ + ảnh chia sẻ (src/den/la/ui.js)
const loadLa = () => (laLoad ||= import('./la/ui.js').catch((e) => { laLoad = null; throw e; }));
let wishLoad = null; // 🎐 bảng đọc / viết thẻ nguyện vọng (src/den/wish/ui.js)
const loadWishUi = () => (wishLoad ||= import('./wish/ui.js').catch((e) => { wishLoad = null; throw e; }));
const petStore = (session) => import('../pet/store.js').then((m) => m.sharedStore(session));
// 4 am → ô việc của quẻ hôm nay: Bình An = gia đạo, Học Hành = học hành, Công Việc = công danh / tài lộc, Tình Duyên (đổi tên Am Vui Vẻ, khoá đảo 'vv' giữ) = tình duyên
const AM = { ba: { c: '#7c3aed', t: '🌌 Am Bình An · Thầy xem', f: 'gd', roof: '#312e81' }, hh: { c: '#2563eb', t: '📚 Am Học Hành', f: 'hh', roof: '#2563eb' }, cv: { c: '#ea580c', t: '💼 Am Công Việc', f: 'cd', roof: '#ea580c' }, vv: { c: '#db2777', t: '💗 Am Tình Duyên', f: 'td', roof: '#db2777' } };
const AM_TAG = { ba: '🌌 Bình An 🔮', hh: '📚 Học Hành ♟🀄', cv: '💼 Công Việc 🎱', vv: '💗 Tình Duyên ❌' }; // nhãn nổi trên 4 đảo nhỏ
const THU = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export const dayLabel = (date) => { const d = new Date(`${date}T00:00:00Z`); return `${THU[d.getUTCDay()]} ${date.slice(8, 10)}/${date.slice(5, 7)}`; };

export function mountDen(o) {
  const { scene, camera, geo, nav, actionHits, seats, seatHits, me, busy, walkTo } = o;
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  injectCss('den', DEN_CSS);
  const root = new THREE.Group(); root.name = 'den'; scene.add(root);
  const M = geo.main, MX = M.x, MZ = M.z, MY = M.y, B0 = geo.box;
  const sound = createDenSound();

  // ---------- Dựng cảnh tĩnh: gộp theo màu đỉnh (ít lệnh vẽ) ----------
  const parts = [], glows = [];
  const tint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
  const put = (g, hex, x, y, z, ry = 0, list = parts) => { if (ry) g.rotateY(ry); g.translate(x, y, z); list.push(tint(g, hex)); return g; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
  const roofG = (w, d, h) => { const g = new THREE.CylinderGeometry(0.01, 1, h, 4, 1); g.rotateY(Math.PI / 4); g.scale(w * 0.75, 1, d * 0.75); return g; };
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // Biển mây đáy (mây v2: "mây sao kì quá vậy, detail hơn và giống hơn"): tấm phẳng texture, trắng xanh ở giữa, mép tan vào trời
  // 700 đốm bông; tấm vừa khít den.box (mép đã trong suốt) nên không phủ lên Vườn Pet / Gym
  { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), gr = g.createRadialGradient(256, 256, 60, 256, 256, 256);
    gr.addColorStop(0, 'rgba(238,243,252,1)'); gr.addColorStop(0.6, 'rgba(228,236,249,.95)'); gr.addColorStop(0.85, 'rgba(222,231,247,.55)'); gr.addColorStop(1, 'rgba(222,231,247,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 700; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 250, x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r, k = 8 + rnd() * 30, sh = rnd() < 0.35;
      const b = g.createRadialGradient(x, y, 0, x, y, k); b.addColorStop(0, sh ? 'rgba(170,186,214,.28)' : 'rgba(255,255,255,.6)'); b.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = b; g.fillRect(x - k, y - k, 2 * k, 2 * k); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    disc.scale.set(B0.x1 - B0.x0, 1, B0.z1 - B0.z0); disc.position.set((B0.x0 + B0.x1) / 2, 0.02, (B0.z0 + B0.z1) / 2); root.add(disc); }
  // Đảo: mặt cỏ mép lượn + đá treo lộn ngược + dây leo
  // Mặt cỏ nhiều cạnh hơn và chỉ phình ra (≥ 1), để mép hình luôn ngoài mép đi được (rx − 0,5): đảo to thì đa giác 14 cạnh hụt mép tới 1 m
  const island = (I, depth, sd) => {
    const top = new THREE.CylinderGeometry(1, 0.92, 1, I === M ? 28 : 18, 1); top.scale(I.rx, 1.1, I.rz);
    const tp = top.attributes.position; for (let i = 0; i < tp.count; i++) { const k = Math.sin(i * 91.7 + sd) * 999; tp.setX(i, tp.getX(i) * (1 + 0.05 * (k - Math.floor(k)))); }
    top.computeVertexNormals(); put(top, I.k === 'ba' ? '#4b4a78' : '#7aa55a', I.x, I.y - 0.55, I.z); // am Thầy xem: cỏ tím than (thiên hà)
    const und = new THREE.ConeGeometry(1, 1, 12, 4); und.rotateX(Math.PI); und.scale(I.rx * 0.93, depth, I.rz * 0.93);
    const up = und.attributes.position; for (let i = 0; i < up.count; i++) { const k = Math.sin(i * 12.9898 + sd * 3) * 43758.5, j = k - Math.floor(k); if (up.getY(i) < 0.49) { up.setX(i, up.getX(i) * (0.8 + 0.4 * j)); up.setZ(i, up.getZ(i) * (0.8 + 0.4 * j)); } }
    und.computeVertexNormals(); put(und, '#8b7d6b', I.x, I.y - 1.1 - depth / 2, I.z);
    const nv = I === M ? 12 : 8; for (let i = 0; i < nv; i++) { const a = (i / nv) * Math.PI * 2 + sd, h = 1.6 + rnd() * 1.8; put(cyl(0.06, 0.03, h, 4), '#4d7c0f', I.x + Math.cos(a) * I.rx * 0.93, I.y - 1.1 - h / 2, I.z + Math.sin(a) * I.rz * 0.93); }
  };
  geo.isl.forEach((I, i) => island(I, I === M ? 14 : 8, i + 1)); // đá treo: đảo chính sâu 14 m, đảo am 8 m
  const lit = (g, hex, x, y, z, ry) => put(g, hex, x, y, z, ry, glows); // phát sáng (đèn lồng), không đèn thật
  const lantern = (x, y, z) => { put(box(0.34, 0.1, 0.34), '#9ca3af', x, y + 0.05, z); put(box(0.14, 0.55, 0.14), '#a8a29e', x, y + 0.37, z); lit(box(0.3, 0.24, 0.3), '#fde68a', x, y + 0.76, z); put(new THREE.ConeGeometry(0.28, 0.2, 4).rotateY(Math.PI / 4), '#78716c', x, y + 0.98, z); };
  const redGate = (x, y, z, ry, w = 3.4, h = 3.6) => { const c = Math.cos(ry), s = Math.sin(ry); for (const k of [-1, 1]) put(cyl(0.17, 0.2, h), '#b91c1c', x + c * k * w / 2, y + h / 2, z - s * k * w / 2);
    put(box(w + 1.3, 0.3, 0.5), '#7c2d12', x, y + h + 0.1, z, ry); put(box(w + 0.3, 0.2, 0.34), '#b91c1c', x, y + h - 0.55, z, ry); };

  // Đền chính quay mặt về đông (+x): nền 2 bậc, 5 cột đỏ, thân, 2 tầng mái; sân lát đá phía trước
  const SP = mainSpots(M), TX = SP.TX; // cả cụm đền dời về tây 8 m, giữ cỡ; phía đông là bãi cỏ ≈ 25 × 30 m để trống (chạy nhảy, sự kiện sau này)
  put(box(8, 0.5, 13), '#e7dcc9', TX, MY + 0.25, MZ); put(box(7, 0.4, 12), '#f1e8d8', TX, MY + 0.7, MZ);
  for (const dz of [-5, -2.5, 0, 2.5, 5]) put(cyl(0.22, 0.22, 3.4), '#b91c1c', TX + 3.1, MY + 2.6, MZ + dz);
  put(box(4.5, 3.2, 10), '#fde8c8', TX - 0.8, MY + 2.5, MZ); put(box(0.9, 2.1, 1.6), '#9a3412', TX + 1.47, MY + 1.95, MZ);
  put(roofG(9.4, 15, 1.9), '#b45309', TX, MY + 5.15, MZ); put(roofG(6.2, 10.5, 1.8), '#c2410c', TX, MY + 6.8, MZ);
  for (const dz of [-6, -3.75, -1.25, 1.25, 3.75, 6]) { put(cyl(0.01, 0.01, 0.4, 3), '#3f2a1a', TX + 3.4, MY + 3.9, MZ + dz); lit(new THREE.SphereGeometry(0.22, 8, 6).scale(1, 1.3, 1), '#fca5a5', TX + 3.4, MY + 3.5, MZ + dz); }
  nav.block(TX - 4.1, TX + 4.1, MZ - 6.6, MZ + 6.6); // nền đền (cao 0,9 m) không đi lên
  put(box(4.6, 0.06, 7), '#e7dcc9', TX + 7, MY + 0.03, MZ);
  for (const [x, z] of SP.PATH) put(cyl(0.55, 0.6, 0.06, 7), '#d6cfc2', x, MY + 0.03, z); // lối đá bước đầu thang → sân đền, băng qua bãi cỏ
  // Bàn quẻ + ống quẻ (ống tách mesh riêng để lắc), vòng sáng trước bàn
  const { RING, TABLE } = SP;
  put(box(0.9, 0.8, 1.4), '#7c2d12', TABLE.x, MY + 0.4, TABLE.z); put(box(1.05, 0.08, 1.55), '#9a3412', TABLE.x, MY + 0.84, TABLE.z);
  nav.block(TABLE.x - 0.5, TABLE.x + 0.5, TABLE.z - 0.75, TABLE.z + 0.75);
  const tube = new THREE.Group(); tube.position.set(TABLE.x, MY + 0.88, TABLE.z); root.add(tube);
  { const tg = [tint(cyl(0.17, 0.15, 0.55, 10).translate(0, 0.275, 0), '#b45309'), tint(cyl(0.18, 0.18, 0.05, 10).translate(0, 0.53, 0), '#7c2d12')];
    for (let i = 0; i < 7; i++) { const a = i * 0.9; tg.push(tint(box(0.03, 0.4, 0.03).rotateZ(Math.cos(a) * 0.12).translate(Math.cos(a) * 0.08, 0.6, Math.sin(a) * 0.08), '#fde68a')); }
    tube.add(new THREE.Mesh(mergeGeometries(tg), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }))); }
  // Que rơi trước gối khi lắc xong: que sáng + đĩa sáng màu bậc 0,9 s, chỉ máy mình (người khác không biết quẻ)
  const stick = new THREE.Mesh(box(0.03, 0.02, 0.38), new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#fbbf24', emissiveIntensity: 0.9 })); stick.visible = false; root.add(stick);
  const stickGlow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.45, depthWrite: false })); stickGlow.visible = false; root.add(stickGlow);
  // Bồ đoàn đỏ ở tâm vòng sáng (gộp vào cảnh tĩnh) + chỗ quỳ (seat pose 'quy': máy khác nhận ra theo vị trí, như máy tập; không có hộp bấm, chỉ index.js đặt)
  put(cyl(0.42, 0.45, 0.16, 16), '#b91c1c', RING.x, MY + 0.08, RING.z); put(new THREE.TorusGeometry(0.4, 0.04, 4, 16).rotateX(Math.PI / 2), '#fbbf24', RING.x, MY + 0.16, RING.z);
  const KNEEL = { x: RING.x, z: RING.z, rot: -Math.PI / 2, h: 0.56, name: 'bồ đoàn', pose: 'quy' }; seats.push(KNEEL);
  // Ống xăm trong hai tay (~1,3 lần ống mockup 16): một hình gộp, mỗi người đang quỳ một mesh con của nhân vật
  const handTubeG = (() => { const S = 1.3, g = [tint(cyl(0.13 * S, 0.11 * S, 0.42 * S, 12), '#c81e1e')]; for (const y of [0.17, -0.16]) g.push(tint(cyl(0.135 * S, 0.135 * S, 0.03 * S, 12).translate(0, y * S, 0), '#fbbf24'));
    for (let i = 0; i < 11; i++) { const a = i * 0.57, x = Math.cos(a) * 0.06 * S, z = Math.sin(a) * 0.06 * S, y = (0.3 + (i % 3) * 0.02) * S; g.push(tint(box(0.018 * S, 0.34 * S, 0.018 * S).translate(x, y, z), '#e9c98a'), tint(box(0.02 * S, 0.05 * S, 0.02 * S).translate(x, y + 0.17 * S, z), '#b91c1c')); }
    return mergeGeometries(g); })();
  const handTubeM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(RING.r - 0.18, RING.r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.6, depthWrite: false }));
  ring.position.set(RING.x, MY + 0.08, RING.z); root.add(ring);
  // Hồ sen nhỏ + suối ra mép + thác đổ xuống mây
  const POND = SP.POND; // hồ sen to hơn ở góc đông nam bãi cỏ
  const water = []; const wput = (g, x, y, z, ry) => { g.deleteAttribute('uv'); if (ry) g.rotateY(ry); g.translate(x, y, z); water.push(g.index ? g.toNonIndexed() : g); };
  wput(cyl(1, 1, 0.06, 24).scale(POND.rx, 1, POND.rz), POND.x, MY + 0.04, POND.z); wput(box(0.7, 0.05, 2.2), SP.STREAM[0], MY + 0.04, SP.STREAM[1], -Math.PI / 4);
  put(cyl(1, 1, 0.08, 24).scale(POND.rx + 0.25, 1, POND.rz + 0.25), '#a8a29e', POND.x, MY + 0.02, POND.z);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r = 0.5 + (i % 3) * 0.35; put(cyl(0.22, 0.22, 0.03, 8), '#4d8f45', POND.x + Math.cos(a) * r * POND.rx / 1.4, MY + 0.09, POND.z + Math.sin(a) * r); if (i % 2) put(new THREE.SphereGeometry(0.1, 6, 4), '#f9a8d4', POND.x + Math.cos(a) * r * POND.rx / 1.4, MY + 0.16, POND.z + Math.sin(a) * r); }
  nav.blockCircle(POND.x, POND.z, POND.rx);
  const fallTex = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#bae6fd'; g.fillRect(0, 0, 32, 128); g.fillStyle = '#f0f9ff'; for (let i = 0; i < 18; i++) g.fillRect((i * 7) % 30, (i * 37) % 128, 2, 18 + (i % 4) * 6); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 3); return t; })();
  const FALL = SP.FALL;
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.6, MY + 1.2), new THREE.MeshStandardMaterial({ map: fallTex, transparent: true, opacity: 0.85, emissive: '#7dd3fc', emissiveIntensity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  fall.position.set(FALL.x, (MY + 1.2) / 2 - 0.5, FALL.z); fall.rotation.y = Math.PI / 4; root.add(fall);
  // Cây: thông, cây đa (rễ buông) + 2 ghế đá, đào hồng, mai vàng
  const pine = (x, z, y, s = 1) => { put(cyl(0.15 * s, 0.2 * s, 1.2 * s, 6), '#6b4423', x, y + 0.6 * s, z); put(new THREE.ConeGeometry(1.05 * s, 2.5 * s, 7), '#2f7a3a', x, y + 2.2 * s, z); nav.blockCircle(x, z, 0.3 * s); };
  const bloom = (x, z, y, c) => { put(cyl(0.12, 0.16, 1.3, 6), '#6b4423', x, y + 0.65, z); put(new THREE.IcosahedronGeometry(1.1, 1), c, x, y + 1.9, z); nav.blockCircle(x, z, 0.25); };
  for (const [x, z] of SP.PINES) pine(x, z, MY); // 12 thông quanh mép đảo và lưng đền
  bloom(...SP.DAO, MY, '#f9a8d4'); bloom(...SP.MAI, MY, '#fde047'); for (const [x, z, c] of SP.BLOOMS) bloom(x, z, MY, c); // mai dời lên bắc sân: không che người quỳ
  let bodeMotes = null, pileGlow = null; // 🍃 đốm sáng quanh tán bồ đề + vệt sáng đống lá (animate trong update)
  // 🍃 Cây bồ đề v3 chi tiết ("Chi tiết thêm": "đẹp hơn, to hơn, đặc biệt hơn", 05/11: "làm detail hơn"): cao ≈ 8,6 m, tán 5 cụm ≈ 9 m, thân + 3 nhánh hở đầu, rễ bạnh, bệ 2 tầng
  // 32 lá tim (6 lá vàng phát sáng), 3 lá rủ, 7 dải vải mỏng, 3 đèn lồng có tua, lư hương 3 nén, bệ 10 cạnh, 5 rễ (gọt −204 tam giác 05/11 cho trần 64.500 sau Lô tô); phần lớn chi tiết là tô màu đỉnh (shT theo mặt, shV theo đỉnh: 0 tam giác).
  // Tất cả gộp vào `parts` / `glows` (+0 lệnh vẽ tĩnh). Đốm sáng (Points 3 sắc) + quầng nắng lốm đốm (1 tấm) là 2 mesh riêng ngoài khu tĩnh.
  const BAN = SP.BAN, PILE = SP.PILE;
  { const B = BAN, Y = MY + 0.55, leaf = (s) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1.25 * s, 0, -0.5 * s, 0.55 * s, 0, 0, 0, 0, 0.5 * s, 0.55 * s, 0, 0, 1.25 * s, 0], 3)); g.computeVertexNormals(); return g; }; // lá tim đuôi nhọn: 2 tam giác
    const heart = (s) => { const P = [[0, 0], [0.48, 0.4], [0.4, 0.8], [0, 1.25], [-0.4, 0.8], [-0.48, 0.4]], v = []; for (let k = 1; k < 5; k++) v.push(0, 0, 0, P[k][0] * s, P[k][1] * s, 0, P[k + 1][0] * s, P[k + 1][1] * s, 0); // lá tim 4 tam giác (lá vàng)
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; };
    // tô màu đỉnh sau put (0 tam giác): f trả [nhân R, G, B]; shT theo tâm từng bộ 3 đỉnh (mặt lốm đốm), shV theo từng đỉnh (dải mượt)
    const hn = (i) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
    const last = (L = parts) => L[L.length - 1];
    const shV = (g, f) => { const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const m = f(p.getX(i), p.getY(i), p.getZ(i), i); c.setXYZ(i, c.getX(i) * m[0], c.getY(i) * m[1], c.getZ(i) * m[2]); } };
    const shT = (g, f) => { const p = g.attributes.position, c = g.attributes.color; for (let t = 0; t + 2 < p.count; t += 3) { const m = f((p.getX(t) + p.getX(t + 1) + p.getX(t + 2)) / 3, (p.getY(t) + p.getY(t + 1) + p.getY(t + 2)) / 3, (p.getZ(t) + p.getZ(t + 1) + p.getZ(t + 2)) / 3, t / 3);
      for (let i = t; i < t + 3; i++) c.setXYZ(i, c.getX(i) * m[0], c.getY(i) * m[1], c.getZ(i) * m[2]); } };
    const LEAFV = [0.58, 1.38, 1.02, 0.58, 0.9, 1.38]; // gốc lá tối, đầu lá sáng: thấy gân giữa và độ cong
    put(cyl(1.95, 2.1, 0.3, 10), '#cfc6b6', B.x, MY + 0.15, B.z); shT(last(), (x, y, z, t) => { const s = (t >> 1) % 2 ? 0.9 : 1.04; return y < MY + 0.12 ? [0.78, 0.78, 0.76] : [s, s, s * 0.98]; }); // bệ dưới 10 cạnh: viên đá xen 2 sắc, chân bệ tối
    put(cyl(1.5, 1.62, 0.25, 10), '#e7dcc9', B.x, MY + 0.42, B.z); shT(last(), (x, y, z, t) => { const s = (t >> 1) % 3 === 1 ? 0.88 : 1; return y > MY + 0.5 ? [1.03, 1.02, 0.97] : [s, s * 0.98, s * 0.94]; }); // bệ trên: mặt ấm
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; put(box(1.5, 0.42, 0.3).translate(0.75, 0, 0).rotateZ(-0.32).rotateY(-a), '#7a5c3e', B.x + Math.cos(a) * 0.35, Y + 0.25, B.z + Math.sin(a) * 0.35);
      shV(last(), (x, y, z) => { const d = Math.hypot(x - B.x, z - B.z); return y < Y + 0.12 ? [0.62, 0.86, 0.5] : [1.05 - d * 0.18, 1.02 - d * 0.16, 0.95 - d * 0.18]; }); } // rễ bạnh: rêu xanh sát đất, ngọn rễ tối dần
    put(cyl(0.55, 0.9, 3.0, 8).translate(0, 1.5, 0), '#8a6a48', B.x, Y, B.z); // thân chính: vằn vỏ dọc + rêu gốc + tối dần xuống dưới tán
    shV(last(), (x, y, z) => { const a = Math.atan2(z - B.z, x - B.x), h = (y - Y) / 3, s = 0.88 + 0.2 * Math.sin(a * 3 + 0.7) + 0.08 * (((x + z) * 7) % 1); return h < 0.05 ? [0.62 * s, 0.8 * s, 0.52 * s] : [s * (0.8 + 0.25 * h), s * (0.78 + 0.25 * h), s * (0.75 + 0.22 * h)]; });
    for (const [rz, ry] of [[0.42, 0.6], [-0.38, 0.6], [0.35, 2.2]]) { put(new THREE.CylinderGeometry(0.28, 0.46, 2.8, 5, 1, true).translate(0, 1.4, 0).rotateZ(rz).rotateY(ry), '#7f6141', B.x, Y + 2.6, B.z); // 3 nhánh lớn, hở hai đầu (giấu trong thân / tán)
      shV(last(), (x, y) => { const h = (y - Y - 2.6) / 2.6; return [0.85 + 0.25 * h, 0.82 + 0.22 * h, 0.78 + 0.2 * h]; }); }
    const LOBE = [[0, 6.9, 0, 2.5], [2.0, 6.0, 0.9, 2.0], [-1.7, 6.1, 1.3, 2.0], [-0.6, 6.0, -2.0, 2.0], [1.5, 6.3, -1.6, 1.9]]; // [dx, cao, dz, r]
    LOBE.forEach(([dx, cy, dz, r], i) => { put(new THREE.IcosahedronGeometry(r, 1).scale(1.25, 0.72, 1.25), ['#5f9e3f', '#4e8a35', '#6aa846', '#558f3a', '#64a142'][i], B.x + dx, MY + cy, B.z + dz);
      shT(last(), (x, y, z, t) => { const h = (y - MY - cy) / (r * 0.72), se = ((x - B.x - dx) + (z - B.z - dz)) / (r * 1.77), nz = hn(t * 31 + i * 977) - 0.5, m = 0.58 + 0.34 * h + 0.14 * se + nz * 0.42; // nắng trên + phía đông nam, đáy tán tối, lốm đốm từng mặt
        return h > 0.45 && nz > 0.1 ? [m * 1.25, m * 1.2, m * 0.8] : [m * (h > 0.35 ? 1.08 : 0.94), m * (1 + 0.08 * Math.max(h, 0)), m * (h < -0.3 ? 1.08 : 0.88)]; }); });
    // lá tim trên mặt tán, chỉ phía camera (đông nam), mặt nghiêng về camera; 32 lá (≤ 7 mỗi cụm; gọt 05/11 cho trần 64.500 sau Lô tô), cứ 5 lá có 1 lá vàng phát sáng (lõi trắng, mép vàng đậm)
    let n = 0; LOBE.forEach((L, li) => { let m = 0; for (let k = 0; k < 400 && m < 7 && n < 32; k++) { const u = (k * 0.618034 + li * 0.21) % 1, v = (k * 0.381966 + 0.13 + li * 0.07) % 1, th = u * Math.PI * 2, ph = Math.acos(1 - 2 * v);
      const nx = Math.sin(ph) * Math.cos(th), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(th); if (nx + nz + ny * 0.9 < 0.4 || ny < -0.55) continue;
      const gold = n % 5 === 2, q = gold ? heart(0.66) : leaf(0.44 + (n % 4) * 0.06); q.rotateZ(Math.PI + Math.sin(n * 2.3) * 0.6).rotateX(-0.55).rotateY(Math.PI / 4);
      const x = B.x + L[0] + nx * L[3] * 1.25 * 1.02, y = MY + L[1] + ny * L[3] * 0.72 * 1.02 + 0.55, z = B.z + L[2] + nz * L[3] * 1.25 * 1.02;
      if (gold) { lit(q, '#fde047', x, y, z); shV(last(glows), (a, b, c, i) => (i % 3 ? [1, 0.95, 0.75] : [1.25, 1.2, 1.1])); }
      else { put(q, ['#8cc152', '#a5d16b', '#79b84f', '#b5d77a'][n % 4], x, y, z); const sh = 0.9 + 0.12 * ny; shV(last(), (a, b, c, i) => [LEAFV[i] * sh, LEAFV[i] * sh, LEAFV[i] * sh * 0.92]); }
      n++; m++; } });
    for (let i = 0; i < 3; i++) { const a = Math.PI / 4 + (i - 1) * 0.62, r = 3.0 + (i % 2) * 0.45, q = leaf(0.5); q.rotateZ(Math.PI + Math.sin(i * 1.9) * 0.25).rotateY(Math.PI / 4); // 3 lá rủ dưới mép tán, đầu nhọn chĩa xuống
      put(q, '#79b84f', B.x + Math.cos(a) * r, MY + 4.95 + (i % 3) * 0.1, B.z + Math.sin(a) * r); shV(last(), (a2, b, c, k) => [LEAFV[k] * 0.92, LEAFV[k], LEAFV[k] * 0.86]); }
    for (let i = 0; i < 7; i++) { const a = Math.PI / 4 + (i - 3) * 0.38, r = 2.5 + (i % 3) * 0.33, len = 1.0 + (i * 0.37 % 1) * 0.65, q = new THREE.PlaneGeometry(0.16, len).translate(0, -len / 2, 0).rotateZ(Math.sin(i * 1.3) * 0.12).rotateY(Math.PI / 4); // 7 dải vải mỏng (tấm 2 tam giác quay về camera)
      put(q, ['#dc2626', '#facc15', '#ef4444', '#f59e0b'][i % 4], B.x + Math.cos(a) * r, MY + 4.6 + (i % 2) * 0.15, B.z + Math.sin(a) * r); shV(last(), (x, y) => (y > MY + 4.3 ? [0.85, 0.82, 0.82] : [1.1, 1.08, 1.05])); } // đầu dải nhạt như bạc nắng
    for (const [a, r] of [[0.2, 3.1], [1.25, 3.0], [-0.75, 2.7]]) { const x = B.x + Math.cos(a) * r, z = B.z + Math.sin(a) * r; put(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 3, 1, true), '#3f2a1a', x, MY + 4.5, z); lit(box(0.26, 0.32, 0.26), '#fca5a5', x, MY + 4.1, z); // 3 đèn lồng nhỏ + tua đỏ phát sáng
      shV(last(glows), (x2, y) => (Math.abs(y - MY - 4.1) < 0.1 ? [1, 1, 1] : [1.15, 1.1, 0.9])); put(new THREE.ConeGeometry(0.2, 0.14, 4, 1, true).rotateY(Math.PI / 4), '#991b1b', x, MY + 4.33, z);
      lit(new THREE.ConeGeometry(0.045, 0.2, 3, 1, true).rotateX(Math.PI), '#f87171', x, MY + 3.84, z); }
    { const ux = B.x + 0.83, uz = B.z + 0.88, uy = Y; put(new THREE.CylinderGeometry(0.2, 0.14, 0.26, 6, 1, true), '#a16207', ux, uy + 0.13, uz); shV(last(), (x, y) => (y > uy + 0.2 ? [1.3, 1.2, 0.9] : [0.8, 0.75, 0.7])); // lư hương đồng trước gốc (giữa hai rễ, sau đống lá)
      put(new THREE.CircleGeometry(0.19, 6).rotateX(-Math.PI / 2), '#9ca3af', ux, uy + 0.22, uz); // tro
      for (const [ox, oz, lean] of [[-0.06, 0.02, -0.12], [0.02, -0.04, 0.04], [0.07, 0.04, 0.15]]) { const h = 0.42; put(new THREE.CylinderGeometry(0.009, 0.009, h, 3, 1, true).translate(0, h / 2, 0).rotateZ(lean), '#b91c1c', ux + ox, uy + 0.2, uz + oz); // 3 nén nhang đỏ, đầu đốm cam phát sáng
        lit(new THREE.ConeGeometry(0.016, 0.05, 3, 1, true), '#fb923c', ux + ox - Math.sin(lean) * h, uy + 0.2 + Math.cos(lean) * h, uz + oz); } }
    for (let i = 0; i < 22; i++) { const a = i * 2.39996, r = 0.12 + ((i * 0.618034) % 1) * 0.95, gold = i % 4 === 1, q = (gold ? heart(0.5) : leaf(0.46 + (i % 3) * 0.05)).rotateX(-Math.PI / 2).rotateY(a); // 22 lá rụng ở đống lá (điểm nhặt lá của ngày; Aha 04/11: to, rõ, vàng / xanh nổi, 6 lá vàng phát sáng)
      const x = PILE.x + Math.cos(a) * r, y = MY + 0.03 + 0.014 * (i % 4), z = PILE.z + Math.sin(a) * r * 0.85; if (gold) lit(q, '#fde047', x, y, z); else { put(q, ['#facc15', '#84cc16', '#eab308', '#a3e635'][i % 4], x, y, z); shV(last(), (x2, y2, z2, k) => [LEAFV[k], LEAFV[k], LEAFV[k] * 0.92]); } }
    // đốm sáng lơ lửng quanh tán (Points: 0 tam giác, +1 lệnh vẽ, nhấp nháy chậm + xoay trôi trong update): 96 đốm 3 sắc vàng ấm / trắng / xanh non (máy yếu 32) + quầng nắng lốm đốm dưới tán (1 tấm 2 tam giác, +1 lệnh vẽ)
    { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
      const pos = [], col = [], CC = [new THREE.Color('#fde047'), new THREE.Color('#fffbeb'), new THREE.Color('#bef264')]; for (let i = 0; i < (weak ? 32 : 96); i++) { const a = i * 2.39996, r = 1.0 + ((i * 0.618) % 1) * 4.0; pos.push(Math.cos(a) * r, 1.6 + ((i * 0.377) % 1) * 5.0, Math.sin(a) * r); CC[i % 5 === 0 ? 2 : i % 3 === 0 ? 1 : 0].toArray(col, i * 3); }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      bodeMotes = new THREE.Points(pg, new THREE.PointsMaterial({ size: 10, sizeAttenuation: false, vertexColors: true, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); bodeMotes.position.set(B.x, MY, B.z); root.add(bodeMotes); }
    { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 16, 128, 128, 128); gr.addColorStop(0, 'rgba(254,240,138,.42)'); gr.addColorStop(0.6, 'rgba(253,224,71,.16)'); gr.addColorStop(1, 'rgba(253,224,71,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 46; i++) { const a = i * 2.39996, rr = Math.sqrt((i + 0.5) / 46) * 104, x = 128 + Math.cos(a) * rr, y = 128 + Math.sin(a) * rr, s = 4 + (i * 0.618 % 1) * 9, fade = 1 - rr / 120; // 46 đốm nắng lọt lá
        const sp = g.createRadialGradient(x, y, 0, x, y, s); sp.addColorStop(0, `rgba(255,248,200,${0.55 * fade})`); sp.addColorStop(1, 'rgba(255,248,200,0)'); g.fillStyle = sp; g.beginPath(); g.ellipse(x, y, s, s * 0.7, a, 0, Math.PI * 2); g.fill(); }
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); pool.position.set(B.x + 0.4, MY + 0.03, B.z + 0.4); root.add(pool); }
    { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,251,200,.95)'); gr.addColorStop(0.45, 'rgba(250,204,21,.45)'); gr.addColorStop(1, 'rgba(250,204,21,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      pileGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pileGlow.position.set(PILE.x, MY + 0.025, PILE.z); root.add(pileGlow); } } // 🍃 vệt sáng dưới đống lá (2 tam giác, +1 lệnh vẽ ngoài khu tĩnh), thở nhẹ trong update: nhìn thấy từ xa
  nav.blockCircle(BAN.x, BAN.z, 2.1); // bệ đá + gốc: không đi xuyên
  const bench = (x, z, rot) => { put(box(1.3, 0.12, 0.45), '#a8a29e', x, MY + 0.42, z, rot); for (const k of [-0.5, 0.5]) put(box(0.18, 0.38, 0.4), '#78716c', x + Math.cos(rot) * k, MY + 0.19, z - Math.sin(rot) * k, rot);
    const seat = { x, z, rot: rot + Math.PI, h: 0.5, name: 'ghế đá' }; seats.push(seat); const hit = new THREE.Mesh(box(1.3, 0.9, 0.6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, MY + 0.45, z); hit.rotation.y = rot; hit.userData.seat = seat; root.add(hit); seatHits.push(hit); };
  for (const [x, z, r] of SP.BENCHES) bench(x, z, r);
  for (const [x, z] of SP.LANTERNS) lantern(x, MY, z);
  const bat = mountBatZone({ THREE, CSS2DObject, put, lantern, parts, root, seats, nav, actionHits, MX, MZ, MY, weak, pos: () => o.pos?.() || null, me, busy, walkTo, members: () => o.members?.() || [],
    sit: (seat) => !!o.batSit?.(seat), seatTaken: (seat) => !!o.seatTaken?.(seat), lockWalk: (on) => o.lockWalk?.(on), view: (x, z, half) => o.view?.(x, z, half), viewBack: (zoom) => o.viewBack?.(zoom) });
  // ---------- Trang trí 4 đảo am ("mấy cái đền ở đảo nhỏ trang trí cho đẹp hơn nhé, bàn uống trà các kiểu") ----------
  // Khung đặt đồ: spots.js amLayout (La = hướng đầu cầu, am quay mặt về đó; back = sau lưng am so với camera). Đồ cao > 0,8 m chỉ đặt quanh back,
  // góc trà và vòng 2 m quanh bồ đoàn chỉ có đồ thấp nên người ngồi luôn thấy rõ. Mọi thứ gộp vào parts / glows (+0 lệnh vẽ).
  const solid = (x, z, r) => nav.blockCircle(x, z, r);
  const sitAt = (x, y, z, tx, tz, name) => { const seat = { x, z, rot: Math.atan2(tx - x, tz - z), h: 0.18, name }; seats.push(seat); // quay mặt vào kỷ trà
    const hit = new THREE.Mesh(box(0.7, 0.5, 0.7), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, y + 0.25, z); hit.userData.seat = seat; root.add(hit); seatHits.push(hit); return seat; };
  const tree = (x, y, z, trunk, crown, h = 2.6, k = 1) => { put(cyl(0.12 * k, 0.18 * k, h * 0.55, 6), trunk, x, y + h * 0.27, z);
    for (const [dx, dy, dz, r] of [[0, 0.62, 0, 0.95], [0.5, 0.5, 0.2, 0.62], [-0.45, 0.48, -0.25, 0.66], [0.1, 0.82, -0.35, 0.55]]) put(new THREE.IcosahedronGeometry(r * k, 0), crown, x + dx * k, y + h * dy + 0.4, z + dz * k);
    solid(x, z, 0.3 * k); };
  // Góc trà = bàn chơi (18.1) ở 3 am có trò (CO_GAME): chỗ Lo.tea (spots.js amLayout, xoay −3π/4) dựng bàn cờ src/den/co/table.js (mountBoard): chiếu cói, bàn + mặt cờ
  // khay trà, đèn giấy, 2 chỗ chơi + 1 chỗ xem (cùng khung teaSeats). Luật / máy / màn chơi nạp lười khi ngồi vào bàn.
  const coTables = [], bangs = []; let thay = null, gal = null, loto = null;
  const raw = (g) => parts.push(g); // hình đã có màu đỉnh, toạ độ thế giới (thầy nướng sẵn)
  let wishOpen = false; // 🎐 bảng nguyện vọng đang mở
  const idle = () => !overlay && !lac && !wishOpen && !busy();
  // 🔮 Am Bình An (GAME ba = 'thay'): góc Thầy xem đúng chỗ góc trà Lo.tea; NPC nướng vào parts (+0 lệnh vẽ), màn xem src/den/thay/ui.js nạp lười
  const thayCorner = (I, a, T) => { thay = mountThay({ THREE, put, lit, raw, root, seats, seatHits, nav: { blockCircle: (x, z, r) => solid(x, z, r) }, actionHits, CSS2DObject, createCharacter, x: T.x, y: I.y, z: T.z, rot: T.rot, am: a,
    onIsland: (p) => Math.abs(p.y - I.y) < 1.2 && ((p.x - I.x) / (I.rx + 0.5)) ** 2 + ((p.z - I.z) / (I.rz + 0.5)) ** 2 <= 1, pos: () => o.pos?.() || null, busy, idle, walkTo,
    sit: (seat) => o.sit?.(seat), seatTaken: (seat) => !!o.seatTaken?.(seat), lockWalk: (on) => o.lockWalk?.(on), ctx: () => uiCtx,
    view: (x, z, half) => o.view?.(x, z, half), viewBack: (zoom) => o.viewBack?.(zoom), session: () => o.session || null, myName: () => o.self?.()?.name || '', goBat: () => bat?.go?.() }); }; // v2: zoom như bát xướng; session cho sổ 🙏 Cảm ơn thầy
  const GAME = { ...CO_GAME, ba: THAY_ID, cv: 'loto' };
  const coBoard = (I, a, T, game = CO_GAME[I.k]) => coTables.push(mountCoBoard({ THREE, put, lit, root, seats, seatHits, nav: { blockCircle: (x, z, r) => solid(x, z, r) }, actionHits, CSS2DObject, x: T.x, y: I.y, z: T.z, rot: T.rot, am: a, game,
    onIsland: (p) => Math.abs(p.y - I.y) < 1.2 && ((p.x - I.x) / (I.rx + 0.5)) ** 2 + ((p.z - I.z) / (I.rz + 0.5)) ** 2 <= 1, pos: () => o.pos?.() || null, busy, walkTo,
    sit: (seat) => o.sit?.(seat), seatTaken: (seat) => !!o.seatTaken?.(seat), name: () => o.self?.()?.name || '', lockWalk: (on) => o.lockWalk?.(on),
    seatWho: (seat) => o.seatWho?.(seat) || null, session: () => o.session || null, relay: () => o.session?.relay || null, lobby: game === 'caro' ? () => o.openCaro?.() : null })); // chơi với người: cờ ngồi (0 tin) + relay `co`; Elo: Convex co:*
  const lotoCorner = (I, a, T) => { loto = mountLotoTable({ THREE, put, lit, root, nav: { blockCircle: (x, z, r) => solid(x, z, r) }, actionHits, CSS2DObject, x: T.x, y: I.y, z: T.z, rot: T.rot, am: a, weak, pos: () => o.pos?.() || null,
    onIsland: (p) => Math.abs(p.y - I.y) < 1.2 && ((p.x - I.x) / (I.rx + 0.5)) ** 2 + ((p.z - I.z) / (I.rz + 0.5)) ** 2 <= 1, busy, walkTo, relay: () => o.session?.relay || null, session: () => o.session || null, name: () => o.self?.()?.name || '', lockWalk: (on) => o.lockWalk?.(on) }); }; // chơi với nhau: relay `lt`
  const THEME = {
    // ba (Am Bình An · Thầy xem): không có THEME; cảnh thiên hà dựng bằng mountThienHa trong decorAm (thạch anh tím + trụ đèn sao + vòm / sàn / hành tinh)
    hh(y, P) { // 📚 Học Hành: giá sách 3 tầng nhiều màu, cây quế hoa vàng, bia đá, án thư có giấy và bút
      { const [x, z] = P(3.4, 2.2), r = -P.a - Math.PI / 2; put(box(1.3, 1.5, 0.35), '#6b4423', x, y + 0.75, z, r); solid(x, z, 0.7);
        for (let q = 0; q < 3; q++) for (let k = 0; k < 4; k++) { const bx = x + Math.cos(P.a + Math.PI) * 0.05 + (k - 1.5) * 0.28 * Math.cos(P.a + Math.PI / 2), bz = z + Math.sin(P.a + Math.PI) * 0.05 + (k - 1.5) * 0.28 * Math.sin(P.a + Math.PI / 2); put(box(0.2, 0.32, 0.25), ['#1d4ed8', '#b91c1c', '#ca8a04', '#f5f5f4'][(q + k) % 4], bx, y + 0.3 + q * 0.45, bz, r); } }
      { const [x, z] = P(3.8, 1.2); tree(x, y, z, '#6b4423', '#4d7c0f', 2.8); for (let i = 0; i < 6; i++) put(new THREE.SphereGeometry(0.06, 4, 3), '#facc15', x + Math.cos(i) * 0.7, y + 2.2 + (i % 3) * 0.25, z + Math.sin(i) * 0.7); }
      { const [x, z] = P(3.6, 3.2); put(box(0.7, 0.95, 0.22), '#9ca3af', x, y + 0.6, z, -P.a); put(box(0.9, 0.15, 0.4), '#78716c', x, y + 0.075, z, -P.a); solid(x, z, 0.45); } // bia đá: sau lưng am (mockup đặt sát góc trà, cao 1,2 m che người ngồi)
      { const [x, z] = P(2.6, -1.0); put(box(0.9, 0.06, 0.45), '#3f2a16', x, y + 0.36, z, -P.a); for (const k of [-0.35, 0.35]) put(box(0.06, 0.33, 0.35), '#3f2a16', x + Math.cos(P.a + Math.PI / 2) * k, y + 0.165, z + Math.sin(P.a + Math.PI / 2) * k, -P.a);
        put(box(0.5, 0.01, 0.3), '#fafaf9', x, y + 0.4, z, -P.a); put(cyl(0.01, 0.01, 0.28, 3), '#1c1917', x + 0.25, y + 0.45, z); solid(x, z, 0.45); } },
    cv(y, P) { // 💼 Công Việc: cây phát tài treo 10 đồng tiền vàng phát sáng, chum cá Koi (cam / trắng), cóc vàng ngậm tiền
      { const [x, z] = P(3.5, 2.1); tree(x, y, z, '#57534e', '#15803d', 3.0, 1.1); for (let i = 0; i < 10; i++) lit(cyl(0.14, 0.14, 0.03, 8).rotateX(Math.PI / 2), '#fbbf24', x + Math.cos(i * 2.4) * 1.0, y + 1.9 + (i % 4) * 0.28, z + Math.sin(i * 2.4) * 0.85); }
      { const [x, z] = P(3.3, -2.2); put(cyl(0.45, 0.35, 0.55, 10), '#1e3a8a', x, y + 0.27, z); put(cyl(0.42, 0.42, 0.02, 10), '#0ea5e9', x, y + 0.52, z); solid(x, z, 0.5); for (const [dx, dz, c] of [[0.12, 0.05, '#f97316'], [-0.1, -0.12, '#fafaf9']]) put(box(0.16, 0.03, 0.06), c, x + dx, y + 0.54, z + dz); }
      { const [x, z] = P(2.3, 1.5); put(new THREE.SphereGeometry(0.28, 7, 5).scale(1, 0.6, 1.2), '#ca8a04', x, y + 0.17, z); lit(cyl(0.07, 0.07, 0.02, 8), '#fde047', x, y + 0.3, z); solid(x, z, 0.3); } },
    vv(y, P, free) { // 💗 Tình Duyên (tên cũ Vui Vẻ): cây đào hoa hồng + cánh hoa rơi, xích đu gỗ đứng yên, luống hoa 4 màu
      { const [x, z] = P(3.6, 1.6); tree(x, y, z, '#57534e', '#f9a8d4', 2.7, 1.05); for (let i = 0; i < 8; i++) put(cyl(0.08, 0.08, 0.01, 5), '#fbcfe8', x + Math.cos(i * 1.7) * 1.3, y + 0.01, z + Math.sin(i * 1.7) * 1.3); }
      { const [x, z] = P(3.3, 2.75), ax = Math.cos(P.a + Math.PI / 2), az = Math.sin(P.a + Math.PI / 2); for (const k of [-0.75, 0.75]) { put(cyl(0.06, 0.07, 2.2, 5), '#7c4a21', x + ax * k, y + 1.1, z + az * k); solid(x + ax * k, z + az * k, 0.15); }
        put(cyl(0.05, 0.05, 1.7, 5).rotateZ(Math.PI / 2).rotateY(-P.a - Math.PI / 2), '#7c4a21', x, y + 2.2, z); for (const k of [-0.3, 0.3]) put(cyl(0.012, 0.012, 1.55, 3), '#e7e5e4', x + ax * k, y + 1.42, z + az * k); put(box(0.7, 0.05, 0.3), '#d97706', x, y + 0.62, z, -P.a - Math.PI / 2); solid(x, z, 0.35); }
      for (let i = 0; i < 14; i++) { const [x, z] = P(3.2 + (i % 2) * 0.35, -1.4 - i * 0.14); if (!free(x, z)) continue; put(new THREE.SphereGeometry(0.1, 5, 4), ['#f472b6', '#fde047', '#fb7185', '#c084fc'][i % 4], x, y + 0.12, z); put(cyl(0.015, 0.015, 0.1, 3), '#4d7c0f', x, y + 0.05, z); } },
  };
  const FLOWERS = ['#fde047', '#f472b6', '#fafaf9'];
  const decorAm = (I, a, Lo) => {
    const y = I.y, { La, back, sx, sz, P, dif } = Lo; P.a = back;
    put(box(3.2, 0.18, 3.2), I.k === 'ba' ? '#27234a' : '#a8a29e', I.x, y + 0.09, I.z); // bậc đá dưới nền am (Thầy xem: tím đá)
    for (const [x, z] of Lo.path) put(cyl(0.3, 0.32, 0.05, 7), '#d6cfc2', x, y + 0.025, z); // lối đá 7 viên đầu cầu → am
    for (const s of [-1, 1]) lantern(I.x + Math.cos(La + s * 0.42) * 2.6, y, I.z + Math.sin(La + s * 0.42) * 2.6); // 2 đèn đá hai bên lối
    { const lx = I.x + Math.cos(La) * 1.5, lz = I.z + Math.sin(La) * 1.5; put(box(0.3, 0.25, 0.3), '#a8a29e', lx, y + 0.125, lz); put(cyl(0.2, 0.15, 0.22, 8), '#854d0e', lx, y + 0.36, lz); solid(lx, lz, 0.25); // lư hương đá trước am + 3 nén nhang
      for (let i = 0; i < 3; i++) put(cyl(0.008, 0.008, 0.25, 3), '#dc2626', lx + (i - 1) * 0.05, y + 0.6, lz); }
    put(box(1.3, 0.55, 0.5), '#7c2d12', I.x - Math.cos(La) * 0.6, y + 0.52, I.z - Math.sin(La) * 0.6, -La + Math.PI / 2); lit(new THREE.SphereGeometry(0.16, 7, 5), a.c, I.x - Math.cos(La) * 0.6, y + 0.95, I.z - Math.sin(La) * 0.6); // bàn thờ + ngọc sáng màu am
    put(box(1.6, 0.32, 0.06), '#7c2d12', I.x + Math.cos(La) * 1.32, y + 2.05, I.z + Math.sin(La) * 1.32, -La + Math.PI / 2); put(box(1.4, 0.24, 0.07), '#fbbf24', I.x + Math.cos(La) * 1.33, y + 2.05, I.z + Math.sin(La) * 1.33, -La + Math.PI / 2); // hoành phi
    if (GAME[I.k] === THAY_ID) thayCorner(I, a, Lo.tea); else if (GAME[I.k] === 'loto') lotoCorner(I, a, Lo.tea); else coBoard(I, a, Lo.tea); // Am Bình An: góc Thầy xem; Am Công Việc: bàn Lô tô; Học Hành / Tình Duyên: bàn cờ
    const T2 = CO_GAME2[I.k] ? ben2(I, Lo) : null; if (T2) coBoard(I, a, T2, CO_GAME2[I.k]); // Am Học Hành: bàn cờ tướng thứ hai phía đông am
    // nền xanh sau lưng am: cung bụi thấp + đá, 1–2 cây phụ (bỏ cây nếu rơi vào phía đông nam: cos t + sin t ≥ 0,2)
    for (let i = 0; i < (I.k === 'ba' ? 0 : 7); i++) { const t = back + (i - 3) * 0.42; if (dif(t, La) < 0.6) continue; const r = 5.3 + (i % 2) * 0.5, x = I.x + Math.cos(t) * r * sx, z = I.z + Math.sin(t) * r * sz;
      if (i % 3 === 1) put(new THREE.DodecahedronGeometry(0.42 + (i % 2) * 0.2, 0).scale(1.3, 0.7, 1), '#9ca3af', x, y + 0.2, z);
      else { put(new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.75, 1), i % 2 ? '#3f7d20' : '#4d8a2a', x, y + 0.36, z); put(new THREE.IcosahedronGeometry(0.38, 0).scale(1, 0.75, 1), '#5a9a33', x + 0.4, y + 0.27, z + 0.2); } }
    const seat3 = [...teaSeats(Lo.tea, ...(CO_DIMS[CO_GAME[I.k]] || [])).seats, ...(T2 ? [...teaSeats(T2).seats, [T2.x, T2.z]] : [])], nearTea = (x, z, r) => seat3.some(([p, q]) => Math.hypot(p - x, q - z) < r); // + bàn thứ hai (Học Hành)
    for (const [dt, c, h, k] of (I.k === 'ba' ? [] : [[1.15, '#3f7d20', 3.2, 1.15], [-1.15, '#4d8a2a', 2.6, 0.9]])) { const t = back + dt, x = I.x + Math.cos(t) * 5 * sx, z = I.z + Math.sin(t) * 5 * sz; if (dif(t, La) > 0.9 && Math.cos(t) + Math.sin(t) < 0.2 && !nearTea(x, z, 2.2)) tree(x, y, z, '#6b4423', c, h, k); } // cây cao cách bồ đoàn ≥ 2,2 m
    // am thêm chi tiết: 4 góc mái cong vút vàng, 4 đèn lồng đỏ treo dưới mái (sáng), quả đỉnh mái
    for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { put(new THREE.ConeGeometry(0.09, 0.45, 4).rotateZ(-p * 0.9).rotateX(q * 0.9), '#fbbf24', I.x + p * 1.55, y + 2.4, I.z + q * 1.55); lit(cyl(0.12, 0.12, 0.26, 6), '#ef4444', I.x + p * 1.25, y + 1.95, I.z + q * 1.25); }
    put(new THREE.SphereGeometry(0.16, 6, 5), '#fbbf24', I.x, y + 3.5, I.z);
    if (!weak && I.k !== 'ba') { // (Am Thầy xem: trụ đèn sao thay bụi hoa) máy yếu: bỏ 12 bụi hoa mép đảo và viền lốm đốm hoa
      for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2 + 0.2; if (dif(t, La) < 0.45) continue; const x = I.x + Math.cos(t) * I.rx * 0.84, z = I.z + Math.sin(t) * I.rz * 0.84; if (T2 && nearTea(x, z, 1.1)) continue;
        put(new THREE.IcosahedronGeometry(0.28, 0).scale(1.2, 0.7, 1.2), '#4d7c0f', x, y + 0.16, z); for (let k = 0; k < 3; k++) put(new THREE.OctahedronGeometry(0.08, 0), [...FLOWERS, a.c][(i + k) % 4], x + Math.cos(k * 2.1) * 0.2, y + 0.33, z + Math.sin(k * 2.1) * 0.2); }
      for (let i = 0; i < 22; i++) { const t = (i / 22) * Math.PI * 2; if (dif(t, La) < 0.35) continue; put(new THREE.OctahedronGeometry(0.09, 0), [...FLOWERS, a.c][i % 4], I.x + Math.cos(t) * I.rx * 0.86, y + 0.08, I.z + Math.sin(t) * I.rz * 0.86); } }
    // free: không đặt trên lối đá (0,75 m quanh trục tâm am → đầu cầu) và không lấn góc trà (luống hoa Tình Duyên trong mockup chắn lối)
    const ux = Math.cos(La), uz = Math.sin(La), free = (x, z) => ((x - I.x) * ux + (z - I.z) * uz < 0 || Math.abs((x - I.x) * uz - (z - I.z) * ux) > 0.75) && !nearTea(x, z, 0.9);
    if (I.k === 'ba') gal = mountThienHa({ THREE, root, camera, I, y, weak, put, lit, solid, P, La, dif }); // 🌌 thiên hà thay trúc / ao / bonsai / cây / hoa
    else THEME[I.k](y, P, free);
  };
  // 4 am trên 4 đảo nhỏ (am giữ cỡ cũ): nền (trên bậc đá), 4 cột, mái màu, đèn lồng cùng màu, chuông gió; nhãn tên (HTML); trang trí decorAm
  const ams = geo.isl.slice(1).map((I) => {
    const a = AM[I.k], Lo = amLayout(I, M); decorAm(I, a, Lo);
    put(box(2.6, 0.25, 2.6), I.k === 'ba' ? '#3b3561' : '#e7d8c0', I.x, I.y + 0.27, I.z); for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(cyl(0.1, 0.1, 2, 6), I.k === 'ba' ? '#4c1d95' : '#7c2d12', I.x + p, I.y + 1.25, I.z + q); // Thầy xem: nền tím đá, cột tím
    put(roofG(2.93, 2.93, 1.2), a.roof, I.x, I.y + 2.85, I.z); lit(box(0.3, 0.4, 0.3), a.c, I.x + 1.1, I.y + 1.8, I.z + 1.1);
    for (let k = 0; k < 4; k++) put(cyl(0.015, 0.015, 0.3 + k * 0.06, 3), '#cbd5e1', I.x - 0.9 + k * 0.08, I.y + 1.95 - k * 0.03, I.z + 1.15);
    nav.block(I.x - 1.3, I.x + 1.3, I.z - 1.3, I.z + 1.3); // nền am (giữ ±1,3 như cũ: đứng chéo góc vẫn trong 2,5 m để hiện bong bóng am)
    const tagEl = document.createElement('div'); tagEl.className = 'den-tag den-tag-am'; tagEl.style.setProperty('--c', a.c); tagEl.textContent = AM_TAG[I.k]; // nhãn đảo nhỏ rút gọn ("tên đảo nhỏ to quá, rút gọn"): tên 2 từ + biểu tượng trò; tên đầy đủ vẫn ở biển cầu / bong bóng
    const tag = new CSS2DObject(tagEl); tag.position.set(I.x, I.y + 3.7, I.z); root.add(tag);
    const bub = document.createElement('div'); bub.className = 'den-bub'; bub.style.setProperty('--c', a.c);
    const bo = new CSS2DObject(bub); bo.position.set(I.x, I.y + 4.6, I.z); bo.visible = false; root.add(bo);
    return { I, a, tagEl, bub, bo, near: false, tea: Lo.tea };
  });
  bangs.push(mountBang({ THREE, put, roofG, root, M, nav: { blockCircle: (x, z, r) => solid(x, z, r) }, actionHits, CSS2DObject, pos: () => o.pos?.() || null, idle, walkTo, open: (v) => openCal(v) })); // 📅 bảng lịch tháng duy nhất ở Chính Đài (4 am không còn bảng)
  // 🎐 Bảng Nguyện Vọng: giàn ở nửa nam Chính Đài (spots.js wishSpot); thẻ tải từ Worker khi mình tới gần, bảng đọc / viết nạp lười
  const wishB = mountWish({ THREE, put, lit, roofG, root, M, nav: { blockCircle: (x, z, r) => solid(x, z, r) }, actionHits, CSS2DObject, pos: () => o.pos?.() || null, idle, walkTo,
    load: async () => { if (!o.session) return null; const [U, st] = await Promise.all([loadWishUi(), petStore(o.session)]); return st.on ? U.fetchWishes(st) : null; },
    open: async () => { if (wishOpen || !idle() || !o.session) return; wishOpen = true;
      // Lần đầu nạp chunk bảng 1–3 s: quá 150 ms thì hiện "Đang mở bảng…", tắt ngay khi bảng mở / lỗi
      let tip = null; const tipT = setTimeout(() => { tip = document.createElement('div'); tip.className = 'den-toast'; tip.textContent = '🎐 Đang mở bảng…'; document.body.appendChild(tip); }, 150);
      try { const [U, st] = await Promise.all([loadWishUi(), petStore(o.session)]); clearTimeout(tipT); tip?.remove();
        U.openWish({ store: () => st, setWishes: (l) => wishB.setWishes(l), onClose: () => { wishOpen = false; } }); } catch (e) { clearTimeout(tipT); tip?.remove(); wishOpen = false; console.warn('[den] wish', e); } } });
  // Cầu treo gỗ: ván + cọc + dây, võng theo bridgeY (cùng hàm độ cao đi lại)
  for (const br of geo.bridges) {
    const n = Math.max(6, Math.round(br.len / 0.5)), ang = Math.atan2(-br.uz, br.ux), sx = -br.uz, sz = br.ux;
    const at = (u) => [br.ax + (br.bx - br.ax) * u, geo.bridgeY(br, u), br.az + (br.bz - br.az) * u];
    for (let i = 0; i <= n; i++) { const [x, y, z] = at(i / n); put(box(0.45, 0.08, 1.7).rotateY(ang), '#a0703f', x, y - 0.04, z);
      if (i % 3 === 0) for (const s of [-1, 1]) put(cyl(0.04, 0.04, 0.95, 4), '#6b4423', x + sx * 0.9 * s, y + 0.45, z + sz * 0.9 * s); }
    for (const s of [-1, 1]) for (let i = 0; i < n; i += 2) { const [x0, y0, z0] = at(i / n), [x1, y1, z1] = at(Math.min(n, i + 2) / n), l = Math.hypot(x1 - x0, y1 - y0, z1 - z0); // dây tay vịn: mỗi đoạn 2 ván (cầu dài hơn, bớt tam giác)
      const g = box(0.03, 0.03, l); g.lookAt(new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0)); put(g, '#6b4423', (x0 + x1) / 2 + sx * 0.9 * s, (y0 + y1) / 2 + 0.85, (z0 + z1) / 2 + sz * 0.9 * s); }
  }
  // Thang cuốn: vách mảnh giữa 2 làn, đèn lồng đá dọc mép ngoài (cứ 6 phiến), cổng đỏ đầu thang trên đảo
  const up = geo.up, dn = geo.dn;
  for (let i = 1; i < up.pts.length - 1; i++) {
    const p0 = [(up.pts[i - 1][0] + dn.pts[i - 1][0]) / 2, (up.pts[i - 1][1] + dn.pts[i - 1][1]) / 2], p1 = [(up.pts[i][0] + dn.pts[i][0]) / 2, (up.pts[i][1] + dn.pts[i][1]) / 2];
    const y0 = (geo.laneY(up, up.cum[i - 1]) + geo.laneY(dn, dn.cum[i - 1])) / 2, y1 = (geo.laneY(up, up.cum[i]) + geo.laneY(dn, dn.cum[i])) / 2, l = Math.hypot(p1[0] - p0[0], y1 - y0, p1[1] - p0[1]);
    if (i > 2) { const g = box(0.1, 0.45, l + 0.05); g.lookAt(new THREE.Vector3(p1[0] - p0[0], y1 - y0, p1[1] - p0[1])); put(g, '#78716c', (p0[0] + p1[0]) / 2, (y0 + y1) / 2 + 0.2, (p0[1] + p1[1]) / 2); }
  }
  for (const ln of [up, dn]) for (let k = 1; k <= 7; k++) {
    const s = (k * 6 * ln.sB) / DEN_SLABS; if (s > ln.sB - 0.5) break;
    const [x, z] = geo.at(ln, s), p = geo.proj(ln, x, z), side = ln === up ? -1 : 1; // mép ngoài làn (lệch 1,35 m khỏi tâm làn, ngoài phần đi được)
    const lx = x - p.tz * side * 1.35, lz = z + p.tx * side * 1.35, y = geo.laneY(ln, s);
    put(new THREE.DodecahedronGeometry(0.42, 0), '#9c8f7c', lx, y - 0.35, lz); lantern(lx, y - 0.1, lz);
  }
  { const [bx, bz] = geo.at(up, up.sB), [cx, cz] = geo.at(dn, dn.sB), p = geo.proj(up, bx, bz); redGate((bx + cx) / 2, MY, (bz + cz) / 2, Math.atan2(-p.tz, p.tx) + Math.PI / 2, 4.9); }
  // Bãi đá chân thang (y 0,08) ngay sau khe cổng vườn
  { const P = geo.pad; put(box(P.x1 - P.x0, 0.12, P.z1 - (B0.z0 - 0.1)), '#d6cfc2', (P.x0 + P.x1) / 2, 0.02, (P.z1 + B0.z0 - 0.1) / 2); }

  const stdV = (o2 = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, ...o2 });
  const add = (m) => { m.castShadow = m.receiveShadow = false; root.add(m); return m; };
  bat.bind(add(new THREE.Mesh(mergeGeometries(parts), stdV()))); // bát xướng ẩn / hiện bát đơn giản ngay trong lưới gộp này
  add(new THREE.Mesh(mergeGeometries(glows), stdV({ emissive: '#fbbf24', emissiveIntensity: 0.55, flatShading: false })));
  add(new THREE.Mesh(mergeGeometries(water), new THREE.MeshStandardMaterial({ color: '#5fb3d6', roughness: 0.2, transparent: true, opacity: 0.85 })));

  // ---------- Mây v2: cụm bông tròn mịn đáy bằng, sương bông lấp khe (InstancedMesh), bóng mềm đảo, đá nhỏ trôi ----------
  // Cụm mây: 10 bông Icosahedron(r, 1) gộp đỉnh (pháp tuyến mịn), đỉnh dưới −0,3 r ép phẳng (đáy bằng như mây thật), màu đỉnh trắng trên → #aebcd6 dưới.
  const cumG = (() => { const top = new THREE.Color('#ffffff'), bot = new THREE.Color('#aebcd6'), tmp = new THREE.Color(), gs = [];
    for (const [x, y, z, r] of [[0, 0.1, 0, 1], [1.15, -0.05, 0.35, 0.8], [-1.05, -0.05, -0.25, 0.84], [0.25, 0.55, -0.45, 0.7], [0.55, 0.5, 0.5, 0.62], [-0.55, 0.42, 0.55, 0.6], [1.95, -0.2, -0.2, 0.55], [-1.9, -0.22, 0.25, 0.56], [0.1, -0.15, 1.15, 0.6], [-0.2, -0.18, -1.1, 0.58]]) {
      let g = new THREE.IcosahedronGeometry(r, 1); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); const p = g.attributes.position, fl = -r * 0.3;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < fl) p.setY(i, fl + (p.getY(i) - fl) * 0.2);
      g.translate(x, y, z); const col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { tmp.copy(bot).lerp(top, Math.pow(THREE.MathUtils.clamp((p.getY(i) + 0.35) / 1.5, 0, 1), 0.6)); tmp.toArray(col, i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); gs.push(g); }
    return mergeGeometries(gs); })();
  const CUM_HX = 2.5 * 1.35, CUM_HZ = 1.8; // nửa bề ngang cụm (đơn vị k) theo x / z, để kẹp cụm trong khu
  const CX = (B0.x0 + B0.x1) / 2, CZ = (B0.z0 + B0.z1) / 2, HW = (B0.x1 - B0.x0) / 2 - 1, HZ2 = (B0.z1 - B0.z0) / 2 - 1;
  // room: khoảng tới mép khu (mép bắc lùi 1 m khỏi rào vườn). Cụm / tấm sương thu nhỏ khi tới gần mép để không tràn sang Vườn Pet / Gym / văn phòng.
  const room = (x, z) => Math.max(0, Math.min(x - B0.x0, B0.x1 - x, z - B0.z0 - 1, B0.z1 - z));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const cloudSet = (n, y0, y1, k0, k1, mat, zMin) => {
    const im = add(new THREE.InstancedMesh(cumG, mat, n)); im.frustumCulled = false; const list = [];
    for (let i = 0; i < n; i++) { let x, z; do { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()); x = CX + Math.cos(a) * r * HW; z = CZ + Math.sin(a) * r * HZ2; } while (z < zMin);
      list.push({ x, y: y0 + rnd() * (y1 - y0), z, k: k0 + rnd() * (k1 - k0), rot: rnd() * 6.28, ph: rnd() * 6.28, per: 6 + rnd() * 4 }); }
    return { im, list };
  };
  // Cụm to (tỉ lệ 1,9–3,2). Thiết kế 44 cụm nhưng đo thật cả khu 73.800 tam giác > trần 60.000 → dùng phương án dự phòng của thiết kế: 32 cụm
  // sương bông lấp khe; máy yếu 20 cụm, đứng yên. Đếm: scripts/count-den-tris.mjs (check-den).
  const CLOUDS = weak ? 20 : 32, MIDS = 6;
  const sea = cloudSet(CLOUDS, 0.3, 0.9, 1.9, 3.2, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: '#dfe7f7', emissiveIntensity: 0.28 }), B0.z0 + 4.2);
  const midMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false, emissive: '#f1f5ff', emissiveIntensity: 0.4 });
  const mid = weak ? null : cloudSet(MIDS, 2.6, 3.6, 1.2, 1.8, midMat, B0.z0 + 5); // mây giữa bay ngang khe đảo, cùng hình cụm, mờ 0,55 (thiết kế 10, giảm 6 cho trần tam giác)
  const trail = mid && add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.7, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false }), MIDS * 3)); if (trail) trail.frustumCulled = false;
  const wrap = (x) => { const w = 2 * HW; return CX - HW + ((((x - (CX - HW)) % w) + w) % w); };
  function placeClouds(set, t, speed, flat, tr) {
    set.list.forEach((c, i) => {
      const x = speed ? wrap(c.x - speed * t) : c.x, puff = 1 + 0.06 * Math.sin((t / c.per) * 6.283 + c.ph), k0 = c.k * puff;
      // bầu dục: cụm ra ngoài vùng mây thì thu nhỏ; kẹp theo mép khu (room) nên cụm trôi tới mép là nhỏ dần rồi hiện lại bên kia
      const ez = Math.max(0, 1 - Math.max(0, Math.hypot((x - CX) / (HW + 0.5), (c.z - CZ) / (HZ2 + 0.5)) - 0.92) * 8), rm = room(x, c.z);
      const k = k0 * ez * Math.min(1, rm / (k0 * CUM_HX + 0.01), rm / (k0 * CUM_HZ + 0.01));
      p3.set(x, c.y, c.z); q.setFromAxisAngle(Y, c.rot); s3.set(k * 1.35 + 1e-4, k * flat * 1.25 + 1e-4, k + 1e-4); m4.compose(p3, q, s3); set.im.setMatrixAt(i, m4);
      if (tr) for (let j = 1; j <= 3; j++) { const tx = x + j * 1.6, e = Math.min(ez, room(tx, c.z) / 1.6); p3.set(tx, c.y - 0.05 * j, c.z); s3.set(1.6 * (1 - j * 0.2) * e + 1e-4, 0.6 * (1 - j * 0.2) * e + 1e-4, (1 - j * 0.2) * e + 1e-4); m4.compose(p3, q.identity(), s3); tr.setMatrixAt(i * 3 + j - 1, m4); }
    });
    set.im.instanceMatrix.needsUpdate = true; if (tr) tr.instanceMatrix.needsUpdate = true;
  }
  // Sương bông: tấm mềm (texture 7 vệt tròn) luôn quay về camera, y 0,4–1,5, lấp khe giữa các cụm, trôi cùng nhịp mây, mờ ở hai mép
  const hazeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    for (const [x, y, r, o] of [[64, 70, 46, 0.55], [40, 74, 30, 0.5], [88, 72, 32, 0.5], [56, 52, 28, 0.45], [78, 54, 26, 0.45], [26, 80, 18, 0.35], [104, 80, 18, 0.35]]) { const b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, `rgba(255,255,255,${o})`); b.addColorStop(0.7, `rgba(240,245,255,${o * 0.4})`); b.addColorStop(1, 'rgba(240,245,255,0)'); g.fillStyle = b; g.fillRect(0, 0, 128, 128); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const HN = weak ? 40 : 110, haze = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.6), new THREE.MeshBasicMaterial({ map: hazeTex, transparent: true, depthWrite: false }), HN)); haze.frustumCulled = false; haze.renderOrder = 2;
  const hz = []; for (let i = 0; i < HN; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()); hz.push({ x: CX + Math.cos(a) * r * HW, z: CZ + Math.sin(a) * r * HZ2, y: 0.4 + rnd() * 1.1, k: 4 + rnd() * 5 }); }
  const hazeQ = new THREE.Quaternion(1, 1, 1, 1); // hướng camera lần đặt trước (máy yếu: chỉ đặt lại khi camera xoay)
  function placeHaze(t) { hazeQ.copy(camera.quaternion);
    hz.forEach((h, i) => { const x = weak ? h.x : wrap(h.x - 0.25 * t), e = Math.max(0, Math.min(1, (x - (CX - HW)) / 2, (CX + HW - x) / 2, room(x, h.z) / (h.k * 0.5))); p3.set(x, h.y, h.z); s3.set(h.k * e + 1e-4, h.k * e + 1e-4, 1); m4.compose(p3, camera.quaternion, s3); haze.setMatrixAt(i, m4); });
    haze.instanceMatrix.needsUpdate = true; }
  placeHaze(0); placeClouds(sea, 0, 0, 0.45); if (mid) placeClouds(mid, 0, 0, 0.7, trail);
  const shTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(49,46,129,.26)'); gr.addColorStop(0.5, 'rgba(49,46,129,.14)'); gr.addColorStop(1, 'rgba(30,27,75,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const shadows = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }), geo.isl.length)); shadows.renderOrder = 3; shadows.frustumCulled = false;
  const placeShadows = (t) => { geo.isl.forEach((I, i) => { const off = I.y * 0.42, w = Math.sin(t * 0.25 + i) * 0.3; p3.set(I.x + off * 0.45 + w, 1.75, I.z + off * 0.75); s3.set(I.rx * 1.55, 1, I.rz * 1.55); m4.compose(p3, q.identity(), s3); shadows.setMatrixAt(i, m4); }); shadows.instanceMatrix.needsUpdate = true; };
  placeShadows(0);
  const ROCKS = [[-6, 7, 30, 0.8], [-36, 8.5, 62, 0.7], [-70, 6, 28, 1], [-4, 5.5, 50, 0.8], [-60, 9, 4, 0.7], [-44, 4, 70, 0.9]].map(([x, y, z, s]) => ({ x: B0.x1 + x, y, z: B0.z0 - 0.3 + z, s }));
  const rockG = mergeGeometries([tint(new THREE.DodecahedronGeometry(1, 0), '#9c8f7c'), tint(new THREE.ConeGeometry(0.7, 0.6, 6).translate(0, 0.6, 0), '#7aa55a')]);
  const rocks = add(new THREE.InstancedMesh(rockG, stdV(), ROCKS.length)); rocks.frustumCulled = false;
  const placeRocks = (t) => { ROCKS.forEach((r, i) => { p3.set(r.x, r.y + Math.sin(t * 0.5 + i * 1.7) * (weak ? 0 : 0.35), r.z); s3.setScalar(r.s); m4.compose(p3, q.setFromAxisAngle(Y, t * 0.05 + i), s3); rocks.setMatrixAt(i, m4); }); rocks.instanceMatrix.needsUpdate = true; };
  placeRocks(0);

  // ---------- Phiến đá thang cuốn (2 làn × 46, InstancedMesh) + vạch sáng ▲▼ ----------
  const slabG = mergeGeometries([tint(cyl(1.0, 0.75, 0.36, 7).translate(0, -0.18, 0), '#b8ad9c'), tint(new THREE.ConeGeometry(0.65, 0.75, 6).rotateX(Math.PI).translate(0, -0.73, 0), '#9c8f7c')]);
  const slabs = add(new THREE.InstancedMesh(slabG, stdV(), DEN_SLABS * 2)); slabs.frustumCulled = false;
  const marks = weak ? null : add(new THREE.InstancedMesh(cyl(0.42, 0.42, 0.06, 3), new THREE.MeshBasicMaterial({ color: '#ffffff' }), DEN_SLABS));
  if (marks) { marks.frustumCulled = false; const cu = new THREE.Color('#fbbf24'), cd = new THREE.Color('#38bdf8'); for (let i = 0; i < DEN_SLABS; i++) marks.setColorAt(i, i < DEN_SLABS / 2 ? cu : cd); }
  function placeSlabs(T) {
    let mi = 0;
    [up, dn].forEach((ln, li) => {
            for (let i = 0; i < DEN_SLABS; i++) {
        const s = geo.slabS(ln, i, T), u = ln.dir > 0 ? s : ln.sB - s; // u: quãng đã chạy từ đầu làn (theo chiều chạy); geo.slabS dùng chung với chỗ đứng của người trên phiến (height.js ridePos)
        const fade = Math.min(1, u / 0.48, (ln.sB - u) / 0.48), [x, z] = geo.at(ln, s), sink = (1 - fade) * 0.6; // 0,4 s đầu / cuối: chìm vào mây rồi hiện lại
        p3.set(x, geo.laneY(ln, s) - sink * (ln.dir > 0 ? (u < 1 ? 1 : 0.2) : 1), z); s3.setScalar(Math.max(1e-4, 0.35 + 0.65 * fade)); m4.compose(p3, q.identity(), s3); slabs.setMatrixAt(li * DEN_SLABS + i, m4);
        if (marks && i % 2 === 0 && mi < DEN_SLABS) { const pr = geo.proj(ln, x, z); p3.y += 0.03; q.setFromAxisAngle(Y, Math.atan2(pr.tx * ln.dir, pr.tz * ln.dir)); s3.setScalar(fade > 0.5 ? 1 : 1e-4); m4.compose(p3, q, s3); marks.setMatrixAt(mi++, m4); }
      }
    });
    slabs.instanceMatrix.needsUpdate = true; if (marks) marks.instanceMatrix.needsUpdate = true;
  }
  const clockT = () => Date.now() / 1000; // đồng hồ chung, không quấn giờ (người neo trên phiến tính theo cùng giờ, quấn mỗi giờ thì phiến nhảy khỏi chân) (Date.now của máy, đồng bộ NTP): mọi máy thấy phiến cùng chỗ, 0 tin mới
  placeSlabs(clockT());

  // ---------- Gieo quẻ, thẻ quẻ, sổ quẻ ----------
  const key = () => whoKey(o.self?.() || {});
  const mem = {}; // nhớ trong phiên (tab ẩn danh không có localStorage)
  const todayNo = () => readBook()[key()]?.[vnDate()] ?? mem[`${key()}|${vnDate()}`];
  let lac = null, overlay = null, timer = null, kneeling = false, beatAt = -9, beatSign = 1, cardNo = 0;
  const hooks = { firstDraw: [] }; // móc sau lần gieo đầu trong ngày (bảng Quẻ cả nhà đã gỡ 04/11, để trống)
  const endKneel = () => { if (kneeling) { kneeling = false; o.kneel?.(null); } };
  function closeOverlay() { overlay?.remove(); overlay = null; clearInterval(timer); timer = null; cardNo = 0; endKneel(); }
  // Space sau khi bấm chuột vào nút HTML (zoom…): nút giữ focus nên Space bấm nút thêm lần nữa thay vì vào bàn / quẻ. Nhớ nút do CHUỘT focus (pointerdown), Space thì nhả focus nút đó; Tab xoá dấu nên nút focus bằng phím vẫn dùng Space như thường; ô nhập không bị đụng
  let mouseBtn = null;
  addEventListener('pointerdown', (e) => { mouseBtn = e.target.closest?.('button, a') || null; }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Tab') mouseBtn = null; else if (e.key === ' ' && !e.repeat && mouseBtn && document.activeElement === mouseBtn) { mouseBtn.blur(); mouseBtn = null; } }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && overlay) { closeOverlay(); e.stopPropagation(); } }, true);
  const show = (html, cls, style = '') => { overlay?.remove(); clearInterval(timer); timer = null; cardNo = 0; overlay = document.createElement('div'); overlay.className = 'den-ov'; overlay.innerHTML = `<div class="den-card ${cls || ''}" style="${style}">${html}</div>`; overlay.onclick = (e) => { if (e.target === overlay) closeOverlay(); }; document.body.appendChild(overlay); return overlay.firstChild; };
  const hms = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  let toastEl = null, toastT = 0;
  const toast = (text, ms = 3500) => { toastEl?.remove(); clearTimeout(toastT); toastEl = document.createElement('div'); toastEl.className = 'den-toast'; toastEl.textContent = text; document.body.appendChild(toastEl); toastT = setTimeout(() => { toastEl?.remove(); toastEl = null; }, ms); };
  async function openCard(no, { again = false, readOnly = false, who = '', anim = false, stampIn = false } = {}) {
    const Q = await loadQue(), qq = Q.queOf(no); if (!qq) return; // số quẻ lạ (ngoài 1–100) thì không mở
    const mine = !readOnly && !who, giai = mine && Q.BAC[qq.bac]?.xau ? giaiOf(key(), vnDate(), no) : null; // ô hoá giải chỉ cho quẻ Hạ hôm nay của chính mình
    const box2 = show(cardHtml(qq, Q, { again, readOnly, who, giai }), `${cardClass(qq, Q, { giai })}${anim ? ' open-anim' : ''}${stampIn ? ' stamp-in' : ''}`, cardStyle(qq));
    if (mine) cardNo = no;
    box2.querySelector('.x').onclick = closeOverlay;
    const ok = box2.querySelector('.ok'); ok.onclick = ok.classList.contains('vai') ? vai : closeOverlay;
    const bk = box2.querySelector('.book'); if (bk) bk.onclick = openBook;
    const cd = box2.querySelector('.cd'); if (cd) { const tickCd = () => { cd.textContent = hms(msToMidnight()); }; tickCd(); timer = setInterval(tickCd, 1000); }
  }
  async function openBook() {
    const { queOf, BAC } = await loadQue(), U = await loadLich().catch(() => null), mine = readBook()[key()] || {}, today = vnDayNum(), rows = []; // U: ★ vận ngày (tính lại, sổ giữ định dạng)
    for (let d = 0; d < 14; d++) { const date = dateOf(today - d), no = mine[date] ?? (d === 0 ? mem[`${key()}|${date}`] : null), qq = no && queOf(no);
      if (qq) rows.push(`<div class="row"><span>${dayLabel(date)}${U ? ` <i style="font-style:normal;color:#f59e0b;letter-spacing:1px">${'★'.repeat(U.saoFor(date, key(), qq.bac))}</i>` : ''}</span><b>${BAC[qq.bac].ic} Quẻ ${qq.no} · ${esc(qq.ten)}${BAC[qq.bac].xau && giaiOf(key(), date, qq.no) >= GIAI_MAX ? '<i title="Đã hoá giải">🙏</i>' : ''}</b></div>`); }
    const box2 = show(`<button class="x" title="Đóng (Esc)">✕</button><h3>📜 Sổ quẻ của bạn · 14 ngày</h3>${rows.join('') || '<div class="empty">Chưa có quẻ nào. Lên bàn quẻ gieo một quẻ nhé 🙂</div>'}
      <div class="note">Chỉ lưu trên máy này (localStorage), tối đa 30 ngày · ★ vận ngày · 🙏 quẻ Hạ đã hoá giải</div><div class="bt" style="margin-top:12px"><button class="ok">Đóng</button></div>`, 'den-book');
    box2.querySelector('.x').onclick = box2.querySelector('.ok').onclick = closeOverlay;
  }
  // 📅 Ngữ cảnh cho thẻ Hôm nay / màn lịch / Thầy xem (src/den/lich/ui.js, src/den/thay/ui.js: chunk lười)
  const uiCtx = { show, close: closeOverlay, key, todayNo, loadQue, openCard: (no) => openCard(no), openBook, vai: () => vai(), toast, sound, solved: (no) => giaiOf(key(), vnDate(), no) >= GIAI_MAX,
    loadLa, openLa: () => openLa(), goLa: () => la.go(), name: () => o.self?.()?.name || '' };
  // 🍃 Lá Bồ Đề: Space ≤ 1,4 m hoặc bấm đống lá dưới cây (đông bắc sân) → lá rơi → thẻ lá; chỉ ở Chính Đài (Thầy xem không có)
  async function openLa() { if (overlay || lac || busy()) return; try { (await loadLa()).openLa(uiCtx); } catch (e) { console.warn('[den] la', e); } }
  const la = mountLa({ THREE, root, MY, PILE, actionHits, CSS2DObject, pos: () => o.pos?.() || null, idle, walkTo, key, open: openLa, preload: loadLa });
  const openToday = async () => { try { (await loadLich()).openToday(uiCtx); } catch (e) { console.warn('[den] lich', e); } };
  async function openCal(viec) { if (overlay || lac) return; try { (await loadLich()).openCal(uiCtx, viec); } catch (e) { console.warn('[den] lich', e); } }
  // Gieo (19.1): quẻ xác định ngay lúc bấm (thoát giữa chừng vẫn tính đã gieo) → quỳ bồ đoàn (lần đầu trong ngày) → lớp phủ lắc → que rơi → thẻ "Hôm nay của bạn"
  // (lá xăm mở bằng nút "📜 Mở lá xăm ›" trên thẻ). Lần đầu (chưa có tuổi, chưa bỏ qua) hỏi "Bạn tuổi gì?" trước khi lắc.
  async function draw() {
    if (lac || overlay || busy()) return;
    const date = vnDate(), k = key(), had = todayNo();
    const [Q, U] = await Promise.all([loadQue(), loadLich()]); if (lac || overlay || busy()) return;
    if (!had && !U.tuoiNow().asked) { U.askTuoi(uiCtx, () => { closeOverlay(); draw(); }); return; }
    const no = had ?? Q.queNo(k, date), qq = Q.queOf(no), again = !!had, T = themeOf(qq.bac);
    if (!again) { writeBook(k, date, no); mem[`${k}|${date}`] = no; for (const f of hooks.firstDraw) try { f(no, date); } catch (e) { console.warn('[den]', e); } }
    hint(null);
    if (!again) kneeling = !!o.kneel?.(KNEEL); // quỳ: cờ ngồi sẵn có trong tin vị trí, gửi 1 lần lúc quỳ + 1 lần lúc đứng dậy
    lac = openLac({ again, han: hanNum(no), glow: T.glow, sound,
      onBeat: (i, sign) => { beatAt = performance.now() / 1000; beatSign = sign; },
      onOut: () => { stick.material.color.set(T.glow); stick.material.emissive.set(T.glow); stickGlow.material.color.set(T.glow); stick.userData.t = 0; stick.visible = true; },
      onOpen: () => { lac = null; U.openToday(uiCtx); },
      onEsc: () => { lac = null; endKneel(); } });
  }
  const nearRing = () => { const p = o.pos(); return !!p && Math.hypot(p.x - RING.x, p.z - RING.z) <= RING.r + 0.35 && Math.abs(p.y - MY) < 0.5; };
  const goDraw = () => { if (busy()) return; if (nearRing()) draw(); else walkTo(RING.x, RING.z, -Math.PI / 2, () => draw()); };
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if ((e.key === ' ' || e.key.toLowerCase() === 'e') && nearRing() && !overlay && !lac && !busy()) { e.preventDefault(); draw(); }
  });
  const hitBox = (w, h, d, x, y, z, action, title) => { const m = new THREE.Mesh(box(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.userData.action = action; m.userData.title = title; root.add(m); actionHits.push(m); return m; };
  hitBox(1.1, 1.6, 1.6, TABLE.x, MY + 0.9, TABLE.z, goDraw, 'Gieo quẻ hôm nay');
  // Hoá giải vui quẻ Hạ (bỏ chuông đồng): nút "Vái 3 lần" ngay trong thẻ / thẻ Hôm nay, không đi tới đâu cả. 3 lần cách 0,9 s, mỗi lần 1 tiếng khánh + toast đếm; đủ 3 thì mở lại thẻ có dấu 已解
  let vaiBusy = false;
  const vai = async () => {
    if (vaiBusy) return; const no = todayNo(); if (!no) return;
    const Q = await loadQue(), qq = Q.queOf(no), date = vnDate(); if (!qq || !Q.BAC[qq.bac]?.xau || giaiOf(key(), date, no) >= GIAI_MAX) return;
    vaiBusy = true; closeOverlay();
    for (let i = 0; i < GIAI_MAX; i++) { if (i) await new Promise((r) => setTimeout(r, 900)); sound.play('bell'); toast(`🙏 Vái ${addGiai(key(), date, no)}/${GIAI_MAX}`, 900); }
    vaiBusy = false; await new Promise((r) => setTimeout(r, 900));
    toast('🙏🙏🙏 Đã hoá giải · lòng nhẹ tênh, ngày mai gieo quẻ mới nhé 🍀', 4500); setTimeout(() => { if (!overlay && !lac) openCard(no, { again: true, stampIn: true }); }, 900);
  };
  let hintEl = null;
  function hint(text, big = false) { if (!text) { hintEl?.remove(); hintEl = null; return; } if (!hintEl) { hintEl = document.createElement('div'); hintEl.className = 'den-hint'; document.body.appendChild(hintEl); } if (hintEl.textContent !== text) hintEl.textContent = text; hintEl.classList.toggle('big', big); }
  const coNear = () => coTables.some((c) => c.near()); // bong bóng am không che bàn cờ: ẩn khi đang ở vùng Space bàn

  // Am: lại gần ≤ 2,5 m → chuông gió + bong bóng đúng ô chủ đề của quẻ hôm nay; xa > 3 m thì tắt
  async function amBubble(am) {
    const no = todayNo(); let html;
    if (!no) html = `<b>${am.a.t}</b>"Lên Đền An Lành gieo quẻ trước nhé 🙂"`;
    else { const { queOf } = await loadQue(); const qq = queOf(no); html = qq ? `<b>${am.a.t}</b>"${esc(qq[am.a.f])}"<small>từ quẻ hôm nay của bạn · Quẻ ${qq.no} ${esc(qq.ten)}</small>` : `<b>${am.a.t}</b>"Lên Đền An Lành gieo quẻ trước nhé 🙂"`; }
    am.bub.innerHTML = html; am.bo.visible = am.near && !coNear();
  }

  // ---------- Quỳ lắc ----------
  // Ai có m.sitting.pose === 'quy' (mình: index.js đặt qua o.kneel; máy khác: tin vị trí sit + chỗ ngồi KNEEL) thì gắn ống vào nhân vật.
  // ch.quyK (−1..1): nhịp lắc cho tư thế 'quy' ở world.js. Mình: theo nhịp bấm. Máy khác: tự lắc 2 s đầu sau khi quỳ, rồi giữ yên (đang đọc thẻ).
  const held = new Map(); // member → { mesh, t0 }
  function updateKneelers(t) {
    const list = [o.me?.(), ...(o.members?.() || [])].filter((m, i, a) => m?.ch && m.sitting?.pose === 'quy' && a.indexOf(m) === i);
    for (const [m, h] of held) if (!list.includes(m) || h.mesh.parent !== m.ch.root) { h.mesh.removeFromParent(); held.delete(m); if (m.ch) m.ch.quyK = 0; }
    for (const m of list) {
      let h = held.get(m);
      if (!h) { const mesh = new THREE.Mesh(handTubeG, handTubeM); mesh.position.set(0.02, 0.98, 0.5); m.ch.root.add(mesh); h = { mesh, t0: t }; held.set(m, h); }
      const k = m === o.me?.() ? beatSign * beatK(performance.now() / 1000 - beatAt) : t - h.t0 < 2 ? Math.sin((t - h.t0) * 23) : 0;
      m.ch.quyK = k; h.mesh.rotation.set(0.5 + k * 0.35, 0, -0.32 + k * 0.12);
    }
    tube.visible = held.size === 0;
  }

  // ---------- Chỉ đường (UX, "bàn cờ khó thấy"): 4 biển CSS2D ở đầu cầu đảo chính (≤ 12 m)
  // thẻ "☁️ Chào mừng lên Thiên Cảnh Đài" lần đầu chạm Chính Đài (localStorage['den-chao']) + nút nhỏ "❔ Thiên Cảnh" mở lại; 0 tam giác. ----------
  const guide = (() => {
    const SIGN = { hh: [`${CO_LABEL.vua} · ${CO_LABEL.tuong}`, 'Am Học Hành'], cv: [`${LOTO_LABEL} (${LOTO_SOON})`, 'Am Công Việc'], vv: [CO_LABEL.caro, 'Am Tình Duyên'], ba: ['🔮 Thầy xem số & sao', 'Am Bình An'] };
    const signs = geo.bridges.map((br) => { const [g, am] = SIGN[br.o.k] || ['', br.o.name], el = document.createElement('div'); el.className = 'den-sign'; el.textContent = `🪧 ${g} → ${am}\nqua cầu này`;
      const x = br.ax + (M.x - br.ax) * 0.08, z = br.az + (M.z - br.az) * 0.08, obj = new CSS2DObject(el); obj.position.set(x, MY + 2.1, z); obj.visible = false; root.add(obj); return { obj, x, z }; });
    let card = null, qBtn = null, seen = false;
    try { seen = localStorage.getItem('den-chao') === '1'; } catch { /* chế độ riêng tư */ }
    const onMain = (p) => !!p && Math.abs(p.y - MY) < 1.5 && ((p.x - MX) / M.rx) ** 2 + ((p.z - MZ) / M.rz) ** 2 <= 1;
    const btnOf = (t, fn, cls = '') => { const b = document.createElement('button'); b.textContent = t; b.className = cls; b.onclick = fn; return b; };
    function close() { card?.remove(); card = null; }
    function open() {
      close(); card = document.createElement('div'); card.className = 'den-chao';
      const h = document.createElement('b'); h.textContent = '☁️ Chào mừng lên Thiên Cảnh Đài!';
      const ul = document.createElement('ul');
      for (const t of ['🎋 Gieo quẻ ở Đền An Lành trên Chính Đài (vòng sáng trước đền)', '🍃 Nhặt lá của ngày ở gốc cây bồ đề (đông bắc sân)', '🥣 Bát xướng ở bãi cỏ phía đông', `${CO_LABEL.vua} → Am Học Hành`, `${CO_LABEL.tuong} → Am Học Hành (bàn đá phía đông am)`, `${LOTO_LABEL} (${LOTO_SOON}) → Am Công Việc`, `${CO_LABEL.caro} → Am Tình Duyên`, '🔮 Thầy xem số & sao → Am Bình An']) { const li = document.createElement('li'); li.textContent = t; ul.append(li); }
      const row = document.createElement('div'); row.className = 'row';
      row.append(btnOf('Đã hiểu', close, 'ok'), btnOf('🧭 Dẫn tôi tới bàn cờ', () => {
        row.textContent = ''; for (const c of coTables) row.append(btnOf(CO_LABEL[c.game], () => { close(); c.go(); })); row.append(btnOf('Thôi', close));
      }), btnOf('🏆 Xếp hạng', () => { close(); import('../xephang.js').then((m) => m.openRank('co:vua')).catch((e) => console.warn('[xephang]', e)); }));
      card.append(h, ul, row); document.body.appendChild(card);
      try { localStorage.setItem('den-chao', '1'); } catch { /* chế độ riêng tư */ } seen = true;
    }
    return {
      open,
      update(p) {
        for (const s of signs) { const v = !!p && Math.abs(p.y - MY) < 3 && Math.hypot(p.x - s.x, p.z - s.z) <= 12; if (s.obj.visible !== v) s.obj.visible = v; }
        const inD = !!p && geo.inBox(p.x, p.z);
        if (inD && !qBtn) { qBtn = btnOf('❔ Thiên Cảnh', open, 'den-q'); qBtn.title = 'Thiên Cảnh Đài có gì, dẫn tới bàn cờ'; document.body.appendChild(qBtn); } else if (!inD && qBtn) { qBtn.remove(); qBtn = null; close(); }
        if (!seen && onMain(p) && !busy()) open();
      },
    };
  })();

  // ---------- Mỗi khung ----------
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), bounds = new THREE.Box3(new THREE.Vector3(B0.x0 - 2, -9, B0.z0 - 2), new THREE.Vector3(B0.x1 + 2, 16, B0.z1 + 2));
  let wasLane = false, slowAt = 0, shown = true;
  return {
    hooks, openCard, openBook, draw, todayNo, root, RING, MY, coTables, thay, bangs, wishB, openToday, openCal, bat, gal, la, openLa,
    amTables: ams.map((am) => ({ k: am.I.k, x: am.tea.x, z: am.tea.z, rot: am.tea.rot, y: am.I.y })), // chỗ góc trà / bàn chơi mỗi đảo am (bàn cờ gắn vào đây)
    inside: () => { const p = o.pos(); return !!p && geo.inBox(p.x, p.z); },
    update(dt, t) {
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
      const vis = frustum.intersectsBox(bounds); if (vis !== shown) { shown = vis; root.visible = vis; }
      const p = o.pos(), inside = !!p && geo.inBox(p.x, p.z);
      if (p) { const on = geo.denOn(p.x, p.z), lane = on?.k === 'up' || on?.k === 'dn'; if (lane && !wasLane) sound.play('whoosh'); wasLane = lane; }
      // người đang quỳ lắc (mình + máy khác): ống trong tay, vai lắc theo nhịp; ống trên bàn ẩn khi có người cầm; que rơi
      updateKneelers(t);
      if (stick.visible) { const k = (stick.userData.t += dt), f = Math.min(1, k / 0.35); // que rơi từ tay xuống sàn trước gối (0,35 s), đĩa sáng tới 0,9 s
        stick.position.set(RING.x - 0.5, MY + 1.0 - f * f * 0.98, RING.z + 0.3); stick.rotation.set(0, 0.7 + k * 3 * (1 - f), (1 - f) * 1.2); stickGlow.visible = f >= 1; stickGlow.position.set(RING.x - 0.5, MY + 0.015, RING.z + 0.3); stickGlow.material.opacity = 0.45 * Math.max(0, 1 - (k - 0.35) / 0.55);
        if (k > 0.9) stick.visible = stickGlow.visible = false; }
      ring.material.opacity = 0.35 + 0.3 * Math.sin(t * 3);
      bat.update(dt, t); // 🥣 cô Thanh Âm + buổi bát xướng (chạy cả khi khu ngoài tầm nhìn: buổi đang mở thì hẹn giờ vẫn chạy)
      const coHint = inside && !overlay && !lac && !busy() ? coTables.map((c) => c.hint()).find(Boolean) : null; // gợi ý bàn cờ ưu tiên trước bảng lịch, chữ to hơn
      hint(inside && nearRing() && !overlay && !lac ? (todayNo() ? 'Space / E: xem lại quẻ hôm nay' : 'Space / E: gieo quẻ hôm nay 🎋') : coHint || (inside && !overlay && !lac && !wishOpen && !busy() ? [thay, loto, ...bangs, wishB, la].map((c) => c?.hint()).find(Boolean) || bat.hint() : null), !!coHint && !(inside && nearRing()));
      if (t > slowAt) { slowAt = t + 0.25; // am: 4 lần / giây
        for (const c of [...coTables, thay, loto, ...bangs, wishB, la]) c?.update();
        for (const am of ams) { const d = p ? Math.hypot(p.x - am.I.x, p.z - am.I.z) : 99, onIsl = p && Math.abs(p.y - am.I.y) < 1.2;
          if (!am.near && d <= 2.5 && onIsl) { am.near = true; amBubble(am); } // chuông gió am: tắt tiếng 04/11 theo chủ sản phẩm (hình vẫn treo)
          else if (am.near && (d > 3 || !onIsl)) { am.near = false; am.bo.visible = false; }
          if (am.near && am.bub.firstChild && am.bo.visible === coNear()) am.bo.visible = !coNear(); }
        guide.update(p); }
      if (!vis) return; // hoạt hình chỉ chạy khi khu đền trong tầm nhìn (thang vẫn chạy vì phiến tính theo đồng hồ, khung sau vẽ đúng chỗ)
      placeSlabs(clockT());
      if (!weak) { placeClouds(sea, t, 0.25, 0.45); placeHaze(t); if (mid) placeClouds(mid, t, 0.6, 0.7, trail); placeRocks(t); fallTex.offset.y = -t * 0.8; }
      else if (!hazeQ.equals(camera.quaternion)) placeHaze(0); // máy yếu: mây đứng yên, sương chỉ xoay theo camera khi camera xoay
      if (pileGlow) pileGlow.material.opacity = 0.65 + 0.35 * Math.sin(t * 1.6); if (bodeMotes) { bodeMotes.rotation.y = t * 0.06; bodeMotes.position.y = MY + Math.sin(t * 0.5) * 0.25; bodeMotes.material.opacity = 0.75 + 0.25 * Math.sin(t * 1.3); } // 🍃 đốm sáng trôi + nhấp nháy chậm
      placeShadows(t); wishB.anim(t, dt); thay?.anim(t); gal?.update(t, dt, frustum); // 🌌 thiên hà: chỉ vẽ / chạy khi am trong khung hình
    },
  };
}
