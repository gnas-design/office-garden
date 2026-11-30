// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌾 Nông Trại Vui Vẻ, đợt 1, chỉnh hình.
// Chunk lười: main.js nạp khi cách khu ≤ 15 m hoặc bấm 🌾. MỘT khu liền phía tây Vườn Pet: quảng trường giếng ở giữa, 2 làng × 6 ruộng 6 × 6 m
// (Làng Giếng Đình phía bắc 1–6, Làng Bờ Tre phía nam 7–12; số 1–3 / 7–9 hàng sát quảng trường, tây → đông), mỗi ruộng lưới 4 × 4 luống 1,2 m, cổng quay về quảng trường.
// Nền cỏ cùng màu Vườn Pet trải ra mọi phía, vành rừng ngoài cùng (không thấy nền tối). Dữ liệu: Worker pet /farm/* (src/farm/rules.js là luật chung; máy chỉ gửi ý định). 0 relay, 0 Convex.
// Nhịp mạng: /farm/map ≤ 1 lần / 60 s khi đứng trong khu, tab hiện, rảnh < 3 phút; POST lỗi không tự thử lại theo vòng (chỉ 1 lần sau 2 s khi lỗi mạng).
// Vẽ (≤ 10 lệnh): tĩnh gộp 1 lưới màu đỉnh + 1 lưới chữ (atlas); InstancedMesh: luống, hoa dại trên ô cỏ, cây trồng, quả, rào, đồ trước ruộng có chủ, rô-bốt, cây rừng.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as F from './rules.js';
import { sharedStore } from '../pet/store.js';
import { el, esc, num, toast, openCard, closeCard, cardOpen, errText, ICON, POOP } from './ui.js';
import { makeWin } from './bin.js';
import { winSeen, winWaterAt } from './binview.js';
import { makeCrops, WEAK } from './cropmesh.js';
import { FR_OF } from './cropviz.js';
import { makeDryMarks } from './drymark.js';
import { makeMeritView, growOf, styleOf, meritTing } from './merit3d.js';

// Nhịp làm mới bản đồ ruộng (GET /farm/map: ruộng người khác, rô-bốt Win, luống): tối đa 1 lần / FARM_MAP_REFRESH_MS khi đứng trong khu.
// Đổi theo kết quả vận hành đo hạn mức (chủ sản phẩm muốn 10 s, có thể 3 s). Lưu ý: Worker còn cache /farm/map 60 s trong isolate (pet-worker/src/farm.js map), hạ số này thì hạ cả cache đó mới thấy nhanh hơn.
const FARM_MAP_REFRESH_MS = 3_000; // thử 3 s trên local; đổi theo kết quả vận hành đo hạn mức
const R = F.R, PLOTS = 12, BEDS = R.cells, MAP_MS = FARM_MAP_REFRESH_MS;
// "Đang di chuyển": chỉ tải lại bản đồ khi nhân vật vừa đổi chỗ (phím đi, bấm đất tự đi, việc xếp hàng)
// hoặc có thao tác (chuột / phím / lăn camera, host.idleMs) trong FARM_MOVING_MS gần nhất. Đứng yên quá ngưỡng thì ngừng tải;
// các loadMap(true) sau hành động vẫn giữ luống đúng.
const FARM_MOVING_MS = 4_000;
const COLX = [-28.5, -17.5, -6.5], ROWZ = [9.4, 18.2]; // toạ độ thiết kế: x từ rào tây vườn, z từ lối chính
// Ruộng 7 × 7 m (chủ sản phẩm: lối giữa luống chật): rào ở ±3,5 m, luống 1,2 m, lối giữa luống 0,6 m (bước 1,8), lề 0,2 m trong rào; khe giữa các ruộng 4 m.
const HALF = 3.5, BSTEP = 1.8, BEDGE = 0.8, LANE1 = 5.4, LANE2 = 13.8; // LANE1 lối trước cổng hàng sát quảng trường, LANE2 lối giữa hai hàng
// Dời riêng hai ruộng khỏi lưới (ruộng bị che): 9 và 12 (Làng Bờ Tre, cột đông) cùng dịch 2,3 m về bắc (−z = phải-trên màn hình, camera góc A)
// 12 nối đuôi 9 giữ khe 1,8 m; ruộng 12 bớt nhô ra mép vách nam (bụi vách tây nam hết che luống). Lối làng nam vẽ lại theo (xem lối đất bên dưới).
const PLOT_NUDGE = { 9: [0, -2.3], 12: [0, -2.3] };
const VILLAGE = ['🏡 Làng Giếng Đình', '🎋 Làng Bờ Tre'];
const rnd = (n = 14) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const TOOLS = [['plant', 'seed', 'Gieo hạt'], ['water', 'can', 'Tưới'], ['harvest', 'basket', 'Thu hoạch'], ['fert', 'fert', 'Bón phân'], ['clear', 'hoe', 'Dọn']];
const ST_TEXT = { empty: 'Trống · gieo hạt', hard: 'Đất chai · ⛏ cuốc lại đất 1 🪷 (nghỉ 2 giờ)', needfert: 'Đã cày · bón lót', seed: 'Hạt', sprout: 'Mầm', grow: 'Đang lớn', ripe: '✨ Chín · tươi', wilt: '🍂 Héo · còn 50 %', mush: '🟤 Dập · còn 30 %', dead: '🦠 Hư · cuốc lại đất', locked: 'Ô cỏ chưa mở' };
const FONT = '"Baloo 2", Inter, system-ui, sans-serif';

export function mountFarm(host) {
  const { scene, camera, nav, actionHits, F: L, G: GD } = host, V = L.v, X = L.cx, Z = L.cz;
  const store = sharedStore(host.session), root = new THREE.Group();
  root.name = 'farm'; scene.add(root);
  // Nền khu (cỏ, mây, rừng vành ngoài, nhà tĩnh gộp): nhóm riêng LUÔN hiện (three tự cắt theo khung nhìn); root (ruộng, cây trồng, Cây Công Đức, Win, biển…) ẩn khi ngoài khung nhìn (chống lag 17/11, QA: rừng trải rộng hơn ruộng).
  const bgRoot = new THREE.Group(); bgRoot.name = 'farm-bg'; scene.add(bgRoot);
  let skew = 0; const now = () => Date.now() + skew;
  let seed0 = 20261111; const rr = (a = 0, b = 1) => a + (b - a) * ((seed0 = (seed0 * 16807) % 2147483647) / 2147483647); // tất định: mọi máy cùng cảnh
  const pick = (a) => a[Math.floor(rr(0, a.length))];
  // Ruộng n: làng (bắc / nam), hàng sát quảng trường / hàng sau, cột tây → đông; gz = mép có cổng, dir = hướng từ ruộng về quảng trường.
  const plotBox = (n) => { const k = n - 1, south = k >= 6, j = k % 6, far = j >= 3, c = j % 3, [ox, oz] = PLOT_NUDGE[n] || [0, 0], cx = X + COLX[c] + ox, cz = Z + (south ? 1 : -1) * ROWZ[far ? 1 : 0] + oz;
    return { n, south, far, c, x0: cx - HALF, x1: cx + HALF, z0: cz - HALF, z1: cz + HALF, cx, cz, gz: south ? cz - HALF : cz + HALF, dir: south ? -1 : 1 }; };
  const BOX = Array.from({ length: PLOTS + 1 }, (_, n) => (n ? plotBox(n) : null));
  // Luống i: hàng 0 sát cổng (6 ô miễn phí 3 × 2 "góc trước"), ruộng làng nam xoay 180°.
  const bedXZ = (n, i) => { const P = BOX[n]; return P.south ? [P.x1 - BEDGE - (i & 3) * BSTEP, P.z0 + BEDGE + (i >> 2) * BSTEP] : [P.x0 + BEDGE + (i & 3) * BSTEP, P.z1 - BEDGE - (i >> 2) * BSTEP]; };
  const postXZ = (P) => [P.cx + 1.9, P.gz + P.dir * 0.55]; // cọc tên ngay cạnh cổng, phía quảng trường
  const SPOT = { well: { x: X - 17.5, z: Z + 0.3 }, stall: { x: X - 21.4, z: Z - 3.7 }, shop: { x: X - 27.4, z: Z + 2.9 }, board: { x: X - 22.2, z: Z + 4.0 }, robot: { x: X - 13.4, z: Z + 3.4 } }; // robot: Trạm Rô-bốt, góc đông nam quảng trường, đối xứng Tiệm qua lối chính // shop: Tiệm dời ra mép tây quảng trường (chỗ cũ X − 13,3 · Z − 3,6 che luống ruộng 2), cửa quay về đông
  const BANYAN = { x: X - 40.5, z: Z - 4.5 }, // (ui-v2/06): cây đa cổ thụ ra ngoài làng, bãi cỏ phía tây (≈ 7 m ngoài ruộng tây), cạnh biển "Đất mở thêm sau", ghế đá dưới gốc; giữ cỡ
    SQ = { x0: X - 23.8, x1: X - 11.2, z0: Z - 5.8, z1: Z + 5.8 };
  const gate2 = L.gates?.find((q) => Math.abs(q.z - Z) > 3);

  // ---------- Tĩnh: một lưới màu đỉnh ----------
  const parts = [];
  const tint = (g, hex, k = 1) => { const c = new THREE.Color(hex).multiplyScalar(k), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); return g; };
  const put = (g, hex, x, y, z, ry = 0) => { g.rotateY(ry); g.translate(x, y, z); parts.push(tint(g, hex)); };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, s = 6) => new THREE.CylinderGeometry(a, b, h, s), ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
  const flat = (w, d, hex, x, z, y = 0.006, ry = 0) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); put(g, hex, x, y, z, ry); };
  const disc = (r, hex, x, z, y, sz = 1) => { const g = new THREE.CircleGeometry(r, 18); g.rotateX(-Math.PI / 2); g.scale(1, 1, sz); put(g, hex, x, y, z); };
  // Nền: cùng màu sân Vườn Pet (main.js #4a7a3c), trải ≥ 40 m ra tây / bắc; mép nam là vách đất xuống biển mây Đảo Đền.
  const GRASS = '#4a7a3c', gx1 = GD?.x1 ?? X + 32, gz0 = GD?.z0 ?? Z - 20, gz1 = GD?.z1 ?? Z + 20;
  const quad = (x0, x1, z0, z1, hex, y) => flat(x1 - x0, z1 - z0, hex, (x0 + x1) / 2, (z0 + z1) / 2, y);
  const DX0 = L.denX0 ?? X - 43; // Đảo Đền (biển mây) chiếm phía nam từ x = garden.x1 − 75; phía tây đó vẫn là cỏ + rừng
  quad(X - 80, X - 0.02, Z - 75, gz1 + 0.3, GRASS, -0.002); quad(X - 0.02, gx1, Z - 75, gz0 - 0.02, GRASS, -0.002); quad(X - 80, DX0 - 0.3, gz1 + 0.28, gz1 + 50, GRASS, -0.002);
  const SX = X - 33.5, SZ = Z + ROWZ[1] + HALF + 0.3 - gz1; quad(SX, X - 0.02, gz1 + 0.28, gz1 + SZ, GRASS, -0.002); // hàng ruộng sau phía nam nhô quá mép vườn: nền + vách lùi theo
  put(box(SX - DX0 + 0.3, 6, 0.3), '#8a6a4a', (DX0 - 0.3 + SX) / 2, -3, gz1 + 0.45); put(box(X - SX, 6, 0.3), '#8a6a4a', (SX + X) / 2, -3, gz1 + SZ + 0.15); for (const x of [SX, X - 0.15]) put(box(0.3, 6, SZ), '#8a6a4a', x, -3, gz1 + SZ / 2); put(box(0.3, 6, 50), '#8a6a4a', DX0 - 0.15, -3, gz1 + 25.3); // vách đất xuống biển mây
  for (let i = 0; i < 34; i++) { const x = rr(X - 44, X - 1), z = rr(Z - 34, gz1 - 2); disc(rr(2.5, 6), pick(['#3d6f33', '#58904a', '#43773a', '#52884a']), x, z, 0.001 + i * 0.00002, rr(0.6, 1)); } // mảng cỏ đậm / nhạt
  // Lối đất: cùng màu, cùng kiểu lối cát Vườn Pet (yard.js: mép cỏ đậm + cát #e9d8ad, đầu bo tròn).
  const path = (ax, az, bx, bz, w, y = 0) => { for (const [ww, yy, hex] of [[w + 0.35, 0.004, '#3a6a30'], [w, 0.007, '#e9d8ad']]) { const g = new THREE.PlaneGeometry(ww, Math.hypot(bx - ax, bz - az)).rotateX(-Math.PI / 2); g.rotateY(Math.atan2(bx - ax, bz - az)); g.translate((ax + bx) / 2, yy + y, (az + bz) / 2); parts.push(tint(g, hex));
    for (const [cx, cz] of [[ax, az], [bx, bz]]) { const c = new THREE.CircleGeometry(ww / 2, 12).rotateX(-Math.PI / 2); c.translate(cx, yy + y, cz); parts.push(tint(c, hex)); } } };
  path(X + 0.4, Z, SQ.x1 + 0.5, Z, 2); // đường vườn đi thẳng tới giếng (nối lối cát trong vườn, yard.js)
  quad(SQ.x0 - 0.18, SQ.x1 + 0.18, SQ.z0 - 0.18, SQ.z1 + 0.18, '#3a6a30', 0.0045); quad(SQ.x0, SQ.x1, SQ.z0, SQ.z1, '#dcc394', 0.0075); // quảng trường đất nện
  path(SQ.x0 - 0.5, Z, X - 31.6, Z, 2); path(X - 31.6, Z, BANYAN.x + 2.4, BANYAN.z + 2.0, 1.4); // lối nhỏ ra gốc đa ngoài làng disc(3.3, '#dcc394', BANYAN.x, BANYAN.z, 0.008);
  for (const s of [-1, 1]) { const xe = s > 0 ? X - 12 : X - 3.4; // làng nam: ruộng 9 / 12 dịch bắc (PLOT_NUDGE) ⇒ lối trước cổng · lối giữa hai hàng dừng ở lối dọc x − 12, không chui dưới nền ruộng
    path(X - 31.6, Z + s * LANE1, xe, Z + s * LANE1, 1.0); path(X - 31.6, Z + s * LANE2, xe, Z + s * LANE2, 1.5); // lối trước cổng hàng sát quảng trường · lối giữa hai hàng
    for (const x of [-23, -12]) path(X + x, Z + s * (LANE1 + 0.5), X + x, Z + s * (LANE2 - 0.5), 1.6); // lối dọc giữa các cột ruộng
  }
  { const P9 = BOX[9], P12 = BOX[12], mz = (P9.z1 + P12.z0) / 2; // lối riêng cho ruộng 9 / 12 đã dịch bắc; cổng ruộng 9 mở thẳng ra bãi cỏ trước lối chính (không vẽ nhánh đất: chủ sản phẩm bảo lấp cho liền cỏ)
    path(X - 12, mz, P9.x1, mz, 1.0); // lối giữa ruộng 9 và 12 (cổng ruộng 12), nối lối dọc x − 12
    if (gate2) path(X + 0.4, gate2.z, P9.x1, mz, 1.0); } // lối qua khe hàng hoa thứ hai: chéo nhẹ vào giữa khe hai ruộng, không lấn góc ruộng 12
  // Ruộng: nền cỏ sẫm hơn (rào, luống, hoa dại là instanced bên dưới).
  for (let n = 1; n <= PLOTS; n++) { const P = BOX[n]; flat(2 * HALF + 0.3, 2 * HALF + 0.3, '#5f8f45', P.cx, P.cz, 0.009); const [px, pz] = postXZ(P); put(cyl(0.05, 0.06, 1.15), '#7a4f2c', px, 0.57, pz); nav.blockCircle(px, pz, 0.12); }
  // 🪣 giếng, 🛒 chợ phiên, 🛠️ tiệm nông cụ, 🏆 bảng nông dân tuần, 🌳 cây đa (ghế đá dưới gốc), đèn lồng, chậu hoa, ụ rơm (ảnh 01–02).
  const w0 = parts.length; // giếng tách lưới riêng: mờ 35 % khi che sạp Chợ phiên
  { const W = SPOT.well; // 🪣 giếng quê (ui-v2/05): thành đá xếp 3 lớp + rêu, vành gỗ, lòng nước tối, 2 cột gỗ, mái ngói đỏ nâu, trục quay + dây + gầu, gầu dưới đất, đá lót; ≈ 1.200 tam giác, cùng khối tĩnh
    for (let L = 0; L < 3; L++) for (let k = 0; k < 14; k++) { const a = ((k + (L % 2) * 0.5) / 14) * Math.PI * 2, g = box(0.44, 0.25, 0.3); g.rotateY(-a); put(g, (k + L) % 3 ? '#dcd8cc' : '#c6c1b3', W.x + Math.cos(a) * 0.92, 0.13 + L * 0.26, W.z + Math.sin(a) * 0.92); }
    for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.4, g = ico(0.12); g.scale(1.4, 0.6, 1); put(g, '#7fb860', W.x + Math.cos(a) * 1.02, 0.12 + (k % 3) * 0.26, W.z + Math.sin(a) * 1.02); } // rêu
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, g = box(0.5, 0.08, 0.26); g.rotateY(-a); put(g, k % 2 ? '#d9ad73' : '#c99a60', W.x + Math.cos(a) * 0.9, 0.8, W.z + Math.sin(a) * 0.9); } // vành gỗ
    put(cyl(0.78, 0.78, 0.04, 14), '#2f5f78', W.x, 0.62, W.z); // lòng giếng nước xanh tối
    for (const sx of [-1, 1]) put(box(0.16, 2.2, 0.16), '#7a4f2c', W.x + sx * 1.18, 1.1, W.z); // cột + mái giếng hạ 0,3 m (đỡ che sạp)
    for (const sz of [-1, 1]) { const g = box(2.9, 0.1, 0.95); g.rotateX(sz * 0.55); put(g, '#c0553d', W.x, 2.32, W.z + sz * 0.4); for (let k = 0; k < 7; k++) { const r2 = box(0.07, 0.07, 0.95); r2.rotateX(sz * 0.55); put(r2, '#a8432f', W.x - 1.25 + k * 0.42, 2.39, W.z + sz * 0.4); } } // mái ngói 2 mái + gờ ngói
    put(cyl(0.07, 0.07, 3.0, 6).rotateZ(Math.PI / 2), '#a8432f', W.x, 2.6, W.z); for (const sx of [-1, 1]) put(new THREE.SphereGeometry(0.17, 8, 6), '#a8432f', W.x + sx * 1.5, 2.62, W.z); // nóc + 2 đầu ngói tròn
    put(cyl(0.07, 0.07, 2.36, 6).rotateZ(Math.PI / 2), '#7a4f2c', W.x, 1.75, W.z); put(cyl(0.16, 0.16, 0.5, 10).rotateZ(Math.PI / 2), '#e6d3a3', W.x, 1.75, W.z); // trục quay + cuộn dây
    put(box(0.06, 0.4, 0.06), '#7a4f2c', W.x + 1.32, 1.6, W.z); put(box(0.3, 0.06, 0.06), '#7a4f2c', W.x + 1.45, 1.42, W.z); // tay quay
    put(cyl(0.012, 0.012, 0.62, 4), '#cdb889', W.x, 1.4, W.z); put(cyl(0.17, 0.14, 0.24, 10), '#9a6a3e', W.x, 1.0, W.z); put(cyl(0.18, 0.18, 0.03, 10), '#5a3b22', W.x, 1.06, W.z); // dây + gầu treo
    put(cyl(0.2, 0.16, 0.28, 10), '#9a6a3e', W.x + 0.9, 0.14, W.z + 1.3); put(cyl(0.21, 0.21, 0.03, 10), '#5a3b22', W.x + 0.9, 0.2, W.z + 1.3); // gầu dưới đất
    for (let k = 0; k < 8; k++) { const a = k * 0.8 + 0.2, g = new THREE.CylinderGeometry(0.32, 0.36, 0.06, 7); put(g, k % 2 ? '#b9b4a8' : '#cfcabd', W.x + Math.cos(a) * 1.7, 0.03, W.z + Math.sin(a) * 1.7); } // đá lót quanh giếng
    nav.blockCircle(W.x, W.z, 1.2); }
  const wellParts = parts.splice(w0);
  const CROPC = ['#f08a24', '#5fae3e', '#e3323f', '#f2c640', '#b9dd8e', '#ff8fb0'];
  const basket = (x, y, z, r, k) => { put(cyl(r, r * 0.78, r * 0.85, 10), '#c9a066', x, y + r * 0.42, z); put(cyl(r * 1.04, r * 1.04, 0.04, 10), '#9a6a3e', x, y + r * 0.85, z); for (let j = 0; j < 5; j++) { const a = j * 1.3 + k; put(ico(r * 0.36), CROPC[(k + j) % CROPC.length], x + Math.cos(a) * r * 0.45 * (j ? 1 : 0), y + r * 0.95, z + Math.sin(a) * r * 0.45 * (j ? 1 : 0)); } }; // sọt tre đầy củ quả
  // 🛒 Chợ phiên: sạp không tường, mái bạt sọc đỏ trắng có diềm răng cưa, sọt tre trên mặt sạp, 2 sọt + bao phân trước sạp, cân đòn, bảng phấn, dây cờ đuôi nheo
  { const S = SPOT.stall; put(box(3.0, 0.95, 1.2), '#b07a45', S.x, 0.48, S.z); for (const sx of [-1.4, 1.4]) for (const sz of [-0.5, 0.5]) put(box(0.09, 2.2, 0.09), '#7a4f2c', S.x + sx, 1.1, S.z + sz);
    for (let i = 0; i < 7; i++) { const g = box(3.3 / 7, 0.06, 1.7); g.rotateX(-0.22); put(g, i % 2 ? '#fff4e0' : '#e8604a', S.x - 1.65 + (i + 0.5) * (3.3 / 7), 2.25, S.z + 0.05); }
    for (let i = 0; i < 7; i++) { const g = new THREE.ConeGeometry(0.235, 0.24, 3); g.rotateX(Math.PI); g.scale(1, 1, 0.25); put(g, i % 2 ? '#fff4e0' : '#e8604a', S.x - 1.65 + (i + 0.5) * (3.3 / 7), 2.31, S.z + 0.9); } // diềm răng cưa mép trước
    for (let i = 0; i < 4; i++) basket(S.x - 1.05 + i * 0.7, 0.95, S.z + 0.1, 0.24, i);
    basket(S.x - 0.9, 0, S.z + 1.0, 0.27, 2); basket(S.x + 0.1, 0, S.z + 1.05, 0.25, 4);
    { const g = new THREE.SphereGeometry(1, 10, 8); g.scale(0.3, 0.36, 0.26); put(g, '#b08a5a', S.x + 1.0, 0.34, S.z + 1.0); put(cyl(0.08, 0.12, 0.12, 8), '#9a7448', S.x + 1.0, 0.72, S.z + 1.0); const d = new THREE.SphereGeometry(0.09, 8, 6); d.scale(1, 0.8, 0.4); put(d, '#6b4423', S.x + 1.0, 0.36, S.z + 1.25); } // bao tải phân pet
    put(box(0.6, 0.03, 0.03), '#5a3b22', S.x - 1.15, 1.78, S.z + 0.56); for (const dx of [-0.25, 0.25]) put(cyl(0.008, 0.008, 0.3, 3), '#cdb889', S.x - 1.15 + dx, 1.62, S.z + 0.56); put(cyl(0.13, 0.1, 0.03, 10), '#c9a066', S.x - 1.4, 1.46, S.z + 0.56); put(ico(0.06), '#64748b', S.x - 0.9, 1.46, S.z + 0.56); // cân đòn treo cột trước
    { const g = box(0.55, 0.7, 0.05); g.rotateX(-0.22); put(g, '#7a4f2c', S.x + 1.85, 0.4, S.z + 0.75); const g2 = box(0.45, 0.58, 0.03); g2.rotateX(-0.22); put(g2, '#2f4f3a', S.x + 1.85, 0.41, S.z + 0.785); nav.blockCircle(S.x + 1.85, S.z + 0.75, 0.3); } // bảng phấn "Giá hôm nay"
    put(box(2.8, 0.015, 0.015), '#5a3b22', S.x, 2.02, S.z + 0.52); for (let i = 0; i < 9; i++) { const g = new THREE.ConeGeometry(0.09, 0.2, 3); g.rotateX(Math.PI); g.scale(1, 1, 0.2); put(g, ['#e8453f', '#ffd23f', '#3b9be8', '#5fb53a', '#ff8fb0'][i % 5], S.x - 1.2 + i * 0.3, 1.92 - Math.sin((i / 8) * Math.PI) * 0.1, S.z + 0.52); } // dây cờ đuôi nheo
    nav.block(S.x - 1.55, S.x + 1.55, S.z - 0.65, S.z + 0.65); nav.block(S.x - 1.2, S.x + 1.3, S.z + 0.7, S.z + 1.3); }
  // 🛠️ Tiệm Nông Cụ: tường kem + chân tường đá, mái ngói xanh lá có gờ, bảng gỗ cuốc + cào bắt chéo trên cửa, giá dụng cụ phải cửa, thùng bao hạt trái cửa, cửa sổ khung chữ thập
  const p0 = parts.length; // Tiệm dựng theo trục riêng (cửa +z) rồi xoay 90° quanh tâm: cửa quay về đông
  { const S = SPOT.shop, fz = S.z + 1.17; put(box(3.3, 1.9, 2.3), '#f0d3a0', S.x, 0.95, S.z); put(box(3.42, 0.32, 2.42), '#a9a397', S.x, 0.16, S.z);
    for (const s of [-1, 1]) { const g = box(2.0, 0.16, 2.7); g.rotateZ(-s * 0.62); put(g, '#4f8a3c', S.x + s * 0.82, 2.35, S.z);
      for (const u of [-0.6, -0.2, 0.2, 0.6]) put(box(0.07, 0.07, 2.75), '#3c6e2e', S.x + s * 0.82 + u * Math.cos(0.62) + 0.1 * s * Math.sin(0.62), 2.35 - s * u * Math.sin(0.62) + 0.1 * Math.cos(0.62), S.z); } // gờ ngói
    put(box(1.6, 0.42, 2.3), '#f0d3a0', S.x, 2.05, S.z); put(box(0.3, 0.2, 2.8), '#3c6e2e', S.x, 2.98, S.z);
    put(box(0.85, 1.35, 0.06), '#8a5a2b', S.x - 0.75, 0.68, fz); put(box(0.8, 0.6, 0.06), '#bfe6ff', S.x + 0.55, 1.0, fz); put(box(0.88, 0.05, 0.04), '#8a5a2b', S.x + 0.55, 1.0, fz + 0.03); put(box(0.05, 0.66, 0.04), '#8a5a2b', S.x + 0.55, 1.0, fz + 0.03); put(box(0.9, 0.06, 0.08), '#8a5a2b', S.x + 0.55, 0.68, fz + 0.04); // cửa + cửa sổ khung chữ thập
    put(box(1.3, 0.42, 0.06), '#9a6a3e', S.x, 2.58, S.z + 1.4); for (const s of [-1, 1]) { const g = box(0.05, 0.5, 0.03); g.rotateZ(s * 0.7); put(g, '#5a3b22', S.x, 2.58, S.z + 1.44); put(box(0.16, 0.06, 0.03), s < 0 ? '#9aa4ad' : '#7a8590', S.x - s * 0.17, 2.77, S.z + 1.45); } // bảng gỗ: cuốc + cào bắt chéo
    put(box(0.5, 0.05, 0.08), '#7a4f2c', S.x + 1.3, 1.5, fz + 0.04); // giá treo dụng cụ
    put(cyl(0.018, 0.018, 0.75, 5), '#c9934f', S.x + 1.13, 1.12, fz + 0.07); put(box(0.14, 0.05, 0.03), '#9aa4ad', S.x + 1.13, 0.76, fz + 0.09); // cuốc
    put(cyl(0.018, 0.018, 0.6, 5), '#c9934f', S.x + 1.3, 1.18, fz + 0.07); put(box(0.13, 0.18, 0.02), '#9aa4ad', S.x + 1.3, 0.82, fz + 0.08); // xẻng
    put(cyl(0.018, 0.018, 0.3, 5), '#c9934f', S.x + 1.47, 1.33, fz + 0.07); { const g = new THREE.TorusGeometry(0.1, 0.015, 4, 10, Math.PI); put(g, '#9aa4ad', S.x + 1.47, 1.16, fz + 0.08); } // liềm
    put(cyl(0.11, 0.12, 0.2, 10), '#4fa3d9', S.x + 1.3, 0.1, fz + 0.25); put(cyl(0.015, 0.025, 0.22, 5).rotateX(Math.PI / 2.4), '#3a8cc4', S.x + 1.3, 0.16, fz + 0.4); // bình tưới dưới chân giá
    put(box(0.62, 0.36, 0.46), '#b07a45', S.x - 1.4, 0.18, S.z + 1.55); for (let i = 0; i < 3; i++) { const g = new THREE.SphereGeometry(1, 8, 6); g.scale(0.13, 0.17, 0.12); put(g, '#ece0c4', S.x - 1.57 + i * 0.17, 0.48, S.z + 1.55); put(cyl(0.04, 0.05, 0.05, 6), '#8a5a2b', S.x - 1.57 + i * 0.17, 0.66, S.z + 1.55); } // thùng bao hạt giống trước tường, trái cửa
    for (const g of parts.slice(p0)) { g.translate(-S.x, 0, -S.z); g.rotateY(Math.PI / 2); g.translate(S.x, 0, S.z); } // cửa +z ⇒ +x
    nav.blockCircle(S.x + 1.55, S.z + 1.4, 0.35); nav.block(S.x - 1.25, S.x + 1.25, S.z - 1.75, S.z + 1.75); } // khung xoay: x ± 1,25 · z ± 1,75 (mái tới z ± 1,7); cách lối chính và lối trước cổng làng nam, không chạm ruộng 7
  // 🤖 Trạm Rô-bốt: nhỏ, thân hộp xám nhạt bo góc, mái vòm xanh ngọc, cửa cuốn sọc + bánh răng vàng + ô cửa tròn; cửa quay về NAM (camera 45° thấy mặt cửa).
  // Ăng-ten đèn (vàng: chưa thuê · xanh lá: đang thuê, nháy 1 s) và rô-bốt nhỏ vẫy tay cạnh cửa là vật động riêng (bên dưới).
  { const S = SPOT.robot, fz = S.z + 0.76; put(box(2.3, 0.12, 1.7), '#9aa7ad', S.x, 0.06, S.z); put(box(2.0, 1.45, 1.4), '#cfd8dc', S.x, 0.8, S.z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(cyl(0.12, 0.12, 1.45, 8), '#c2ccd1', S.x + sx * 1.0, 0.8, S.z + sz * 0.7); put(box(2.15, 0.1, 1.55), '#b8c4c9', S.x, 1.55, S.z);
    { const g = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1.1, 0.4, 0.82); put(g, '#4fb3b0', S.x, 1.6, S.z); }
    put(box(0.9, 1.05, 0.05), '#90a4ae', S.x - 0.3, 0.62, fz); for (let k = 0; k < 5; k++) put(box(0.9, 0.035, 0.03), '#6b7f89', S.x - 0.3, 0.2 + k * 0.2, fz + 0.03); // cửa cuốn sọc ngang
    put(cyl(0.13, 0.13, 0.04, 10).rotateX(Math.PI / 2), '#f2c640', S.x - 0.3, 1.3, fz + 0.03); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, g = box(0.06, 0.06, 0.04); g.rotateZ(-a); put(g, '#f2c640', S.x - 0.3 + Math.cos(a) * 0.16, 1.3 + Math.sin(a) * 0.16, fz + 0.03); } // bánh răng vàng
    put(new THREE.TorusGeometry(0.17, 0.05, 6, 16), '#4fb3b0', S.x + 0.55, 0.95, fz + 0.03); put(new THREE.CircleGeometry(0.15, 14), '#bfe6ff', S.x + 0.55, 0.95, fz + 0.02); // ô cửa tròn như cửa tàu
    put(cyl(0.025, 0.025, 0.6, 5), '#64748b', S.x + 0.45, 2.15, S.z); // ăng-ten
    put(cyl(0.05, 0.06, 1.4), '#7a4f2c', S.x + 1.5, 0.7, fz + 0.35); nav.blockCircle(S.x + 1.5, fz + 0.35, 0.12); // cọc biển tên cạnh cửa
    nav.block(S.x - 1.15, S.x + 1.15, S.z - 0.85, S.z + 0.85); }
  { const B = SPOT.board; put(box(2.2, 1.3, 0.1), '#8a5a32', B.x, 1.45, B.z, Math.PI / 6); for (const sx of [-0.95, 0.95]) put(box(0.12, 2.1, 0.12), '#6b4423', B.x + sx * Math.cos(Math.PI / 6), 1.05, B.z - sx * Math.sin(Math.PI / 6)); nav.blockCircle(B.x, B.z, 1.0); }
  { const { x, z } = BANYAN; put(cyl(0.75, 1.2, 3.2, 10), '#7a5a3c', x, 1.6, z); // 🌳 cây đa: thân to, rễ, tán rộng nhiều khối
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, g = ico(0.45); g.scale(1.5, 0.5, 0.9); put(g, '#7a5a3c', x + Math.cos(a) * 1.15, 0.12, z + Math.sin(a) * 1.15, -a); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05; put(cyl(0.05, 0.07, 3.0, 5), '#8a6a48', x + Math.cos(a) * 2.2, 1.5, z + Math.sin(a) * 2.2); }
    const TC = ['#5f9a55', '#6fa857', '#7db562', '#5a9450']; { const g = ico(3.0, 1); g.scale(1.3, 0.72, 1.3); put(g, TC[1], x, 5.2, z); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, g = ico(rr(1.7, 2.2), 1); g.scale(1.1, 0.75, 1.1); put(g, TC[i % 4], x + Math.cos(a) * 2.9, rr(4.1, 4.7), z + Math.sin(a) * 2.9); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.5, g = ico(1.5, 1); g.scale(1.1, 0.7, 1.1); put(g, TC[(i + 2) % 4], x + Math.cos(a) * 1.5, 6.4, z + Math.sin(a) * 1.5); }
    for (const [a, c] of [[0.6, '#e8453f'], [1.6, '#ffb347'], [2.4, '#e8453f']]) put(new THREE.SphereGeometry(0.2, 8, 6).scale(1, 1.25, 1), c, x + Math.cos(a) * 2.5, 3.1, z + Math.sin(a) * 2.5);
    for (const [dx, dz, ry] of [[2.6, 1.6, 0.6], [-1.0, 2.9, -0.2]]) { put(box(1.5, 0.12, 0.5), '#bdb8ab', x + dx, 0.42, z + dz, ry); for (const s2 of [-0.55, 0.55]) put(box(0.18, 0.4, 0.4), '#a9a497', x + dx + s2 * Math.cos(ry), 0.2, z + dz - s2 * Math.sin(ry), ry); } // ghế đá dưới gốc
    nav.blockCircle(x, z, 1.35); }
  const lamp = (x, z, col) => { put(cyl(0.06, 0.08, 2.4), '#7a4f2c', x, 1.2, z); put(box(0.7, 0.07, 0.07), '#7a4f2c', x + 0.3, 2.3, z); put(new THREE.SphereGeometry(0.2, 8, 6).scale(1, 1.25, 1), col, x + 0.58, 2.0, z); nav.blockCircle(x, z, 0.15); };
  for (const [x, z, c] of [[-11.6, -5.2, '#e8453f'], [-23.6, -5.2, '#ffb347'], [-11.6, 5.2, '#ffb347'], [-1.4, -2.2, '#ff8fb0'], [-1.4, 2.2, '#ff8fb0']]) lamp(X + x, Z + z, c);
  const FLC = ['#ff8fb0', '#ffd23f', '#ffffff', '#c9a0f2', '#ff9f6b'];
  const potAt = (x, z, col) => { put(cyl(0.3, 0.21, 0.4, 8), '#c9683f', x, 0.2, z); put(ico(0.32), '#6fae55', x, 0.55, z); for (let i = 0; i < 4; i++) put(new THREE.OctahedronGeometry(0.1, 0), col, x + Math.cos(i * 1.6) * 0.2, 0.75, z + Math.sin(i * 1.6) * 0.2); nav.blockCircle(x, z, 0.3); };
  for (const [x, z] of [[-18.9, 4.3], [-16.2, 4.3], [-10.8, 2.6]]) potAt(X + x, Z + z, pick(FLC)); // 2 chậu cạnh cổng ruộng 8 dời z 4,6 / 4,9 → 4,3: khỏi lối trước cổng (z = Z + 5,4), chậu 4,9 từng chạm mép rào cổng làm đứt lối
  const hay = (x, z, s) => { const g = new THREE.SphereGeometry(1, 10, 7); g.scale(s, s * 1.0, s); put(g, '#d9b660', x, 0.75 * s, z); const g2 = new THREE.SphereGeometry(1.05, 10, 5); g2.scale(s * 1.05, s * 0.5, s * 1.05); put(g2, '#c9a650', x, 0.25 * s, z); nav.blockCircle(x, z, s * 0.9); };
  hay(X - 33.4, Z + 2.6, 0.8); hay(X - 33.8, Z + 4.1, 0.6); hay(X - 36.5, Z - 14.6, 1.0); hay(X - 37.6, Z - 13.0, 0.75);
  for (const s of [-1, 1]) put(cyl(0.07, 0.08, 1.5), '#7a4f2c', X - 39.2 + s * 1.2 * Math.cos(0.8), 0.75, Z + 2.2 - s * 1.2 * Math.sin(0.8)); // biển "đất mở thêm sau"
  put(cyl(0.07, 0.08, 2.0), '#7a4f2c', X - 3.0, 1.0, Z - 1.7); // biển lối vào
  // Hoa dại lốm đốm trên cỏ quanh làng (né ruộng, quảng trường, lối).
  const onRoad = (x, z) => Math.abs(z - Z) < 1.6 || (x > X - 32 && x < X - 3 && [LANE1, LANE2].some((r) => Math.abs(Math.abs(z - Z) - r) < 1.1)) || [-23, -12].some((c) => Math.abs(x - X - c) < 1.1) || (x > X - 12 && x < X + 0.5 && Math.abs(z - (BOX[9].z1 + BOX[12].z0) / 2) < 1.2); // + lối riêng ruộng 9 · 12
  for (let i = 0; i < 160; i++) { const x = rr(X - 42, X - 0.8), z = rr(Z - 26, gz1 - 0.6);
    if (BOX.some((P) => P && Math.abs(P.cx - x) < HALF + 0.7 && Math.abs(P.cz - z) < HALF + 0.7) || (x > SQ.x0 - 1 && x < SQ.x1 + 1 && z > SQ.z0 - 1 && z < SQ.z1 + 1) || Math.hypot(x - BANYAN.x, z - BANYAN.z) < 3.6 || (Math.abs(x - SPOT.shop.x) < 2.2 && Math.abs(z - SPOT.shop.z) < 2.4) || onRoad(x, z)) continue;
    put(new THREE.OctahedronGeometry(0.09, 0), pick(FLC), x, 0.07, z); put(new THREE.TetrahedronGeometry(0.1, 0), '#7fb060', x + 0.15, 0.05, z + 0.1); }
  // Mây phủ dải nam làng (khe giữa biển mây của vườn và mép tây Đảo Đền): đỉnh mây dưới mặt cỏ như thac-base.js, gộp vào khối tĩnh.
  for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) { const r = rr(2.6, 4.0), y = -1.7 - 0.45 * j - rr(0, 0.6), g = new THREE.SphereGeometry(1, 6, 4); g.scale(r * 1.3, Math.max(0.3, Math.min(r * 0.55, -0.25 - y)), r); put(g, '#f4f7fb', DX0 - 2 + i * 4.4 + rr(-1.2, 1.2), y, gz1 + 2.5 + j * 3.6 + rr(-0.8, 0.8)); }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const statics = new THREE.Mesh(mergeGeometries(parts), mat); statics.receiveShadow = true; bgRoot.add(statics);
  parts.length = 0;
  const wellMesh = new THREE.Mesh(mergeGeometries(wellParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); root.add(wellMesh); let wellOp = 1; // +1 lệnh vẽ: giếng mờ 35 % khi che sạp
  // 🤖 Vật động của Trạm Rô-bốt: đèn ăng-ten (đổi emissive, không thêm đèn thật) + rô-bốt nhỏ vẫy tay cạnh cửa (ẩn khi đang thuê: rô-bốt ra ruộng làm).
  const robLight = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffd23f', emissiveIntensity: 1.2 })); robLight.position.set(SPOT.robot.x + 0.45, 2.5, SPOT.robot.z); root.add(robLight);
  // 🤖 Win đứng chờ cạnh cửa Trạm: nhún 2 cm, chớp mắt; người chơi tới gần < 4 m thì quay sang, mắt cười, vẫy tay + bong bóng "Thuê Win làm ruộng nhé!"; đang thuê thì ẩn (Win ra ruộng).
  const ST0 = { x: SPOT.robot.x - 1.5, z: SPOT.robot.z + 1.15, ry: 0.5 }, stWin = makeWin(); stWin.g.position.set(ST0.x, 0, ST0.z); stWin.g.rotation.y = ST0.ry; root.add(stWin.g); nav.blockCircle(ST0.x, ST0.z, 0.3);

  // ---------- Cây: 1 InstancedMesh (thân + tán, màu đỉnh × màu từng cây): vài cây quanh làng + vành rừng ngoài cùng ----------
  const treeGeo = mergeGeometries([tint(cyl(0.2, 0.3, 1.6, 5).translate(0, 0.8, 0), '#5a3b22'), tint(ico(1.25).scale(1, 1.05, 1).translate(0, 2.3, 0), '#ffffff'), tint(ico(0.85).translate(0.7, 1.8, 0.3), '#e8f0e0'), tint(ico(0.8).translate(-0.6, 1.9, -0.25), '#f4f8ee')]);
  const TREES = [];
  for (const [x, z, s] of [[-23, -24.0, 1.1], [-12, -24.2, 1.0], [-34.6, -13.8, 1.2], [-34.8, 13.8, 1.1], [-1.2, -23.4, 0.95], [-36.5, -22, 1.3], [-41, 11, 1.4], [-3.5, -26.5, 1.2], [-17, -26.0, 1.3], [-29, -25.6, 1.2], [-40, 18, 1.2], [-1.2, -9.9, 0.75], [-1.2, 9.4, 0.75]]) { TREES.push([X + x, Z + z, s]); nav.blockCircle(X + x, Z + z, 0.35); }
  for (let k = 0; k < 22; k++) { const x = X + 2 + (k % 11) * 2.7 + rr(-0.8, 0.8), z = gz0 - 4 - Math.floor(k / 11) * 3.2 - rr(0, 1.4); TREES.push([x, z, rr(1.0, 1.5)]); } // 🌲 rừng phía bắc Vườn Pet (cây cảnh, chừa lối cỏ 3 m trước rào bắc)
  { const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4, stp = weak ? 5 : 3.6;
    for (let x = X - 79; x < gx1 - 1; x += stp) for (let z = Z - 74; z < gz1 + 49; z += stp) {
      const tx = x + rr(-1.2, 1.2), tz = z + rr(-1.2, 1.2), d = Math.max(X - 46 - tx, Z - 32 - tz); // ngoài khu trống (≥ 12 m quanh làng)
      if (d < 0 || (tx > X - 1 && tz > gz0 - 6) || (tz > gz1 - 1 && tx > DX0 - 2.5)) { rr(); rr(); continue; }
      const far = Math.min(d, 14) / 14; if (rr() > 0.62 + far * 0.38) { rr(); continue; }
      TREES.push([tx, tz, rr(1.15, 1.7) + far * 0.5]);
    } }
  const TCOL = ['#5f9a55', '#6fa857', '#82b562', '#4f8a4c', '#74ad5c', '#8fbf6a'];
  const trees = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), TREES.length);
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    TREES.forEach(([x, z, s], i) => { m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, (x * 7 + z * 3) % 6.28), new THREE.Vector3(s, s, s)); trees.setMatrixAt(i, m); trees.setColorAt(i, c.set(TCOL[(i * 7 + 3) % TCOL.length])); }); }
  trees.castShadow = false; bgRoot.add(trees);

  // ---------- Chữ: một atlas 1024 × 1024 (32 ô 256 × 128) cho cọc tên + biển ----------
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024;
  const cx2 = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const SLOTS = {};
  const slot = (k, l1, l2 = '', bg = '#f0d39a', fg = '#4a2e1a', bd = '#8a5a2b', force = false) => { // force: vẽ lại dù không đổi (font vừa tải)
    const o = SLOTS[k]; if (!force && o && o[0] === l1 && o[1] === l2 && o[2] === bg && o[3] === fg && o[4] === bd) return; // đo 13/11: renderSigns mỗi lần /farm/map về vẽ lại 12 ô + tải lại texture 1024² dù chữ không đổi
    SLOTS[k] = [l1, l2, bg, fg, bd];
    const x = (k % 4) * 256, y = Math.floor(k / 4) * 128; cx2.clearRect(x, y, 256, 128); cx2.fillStyle = bd; cx2.beginPath(); cx2.roundRect(x + 2, y + 2, 252, 124, 22); cx2.fill();
    cx2.fillStyle = bg; cx2.beginPath(); cx2.roundRect(x + 9, y + 9, 238, 110, 16); cx2.fill();
    cx2.fillStyle = fg; cx2.textAlign = 'center'; cx2.font = `800 ${l2 ? 46 : 50}px ${FONT}`; cx2.fillText(l1, x + 128, y + (l2 ? 64 : 84), 228);
    if (l2) { cx2.font = `700 28px ${FONT}`; cx2.fillText(l2, x + 128, y + 104, 228); }
    tex.needsUpdate = true;
  };
  const signs = [];
  const signGeo = (k, w, h, x, y, z, ry = 0) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, u0 = (k % 4) / 4, v0 = 1 - (Math.floor(k / 4) + 1) / 8; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) / 4, v0 + uv.getY(i) / 8); g.rotateY(ry); g.translate(x, y, z); return g; };
  const sign = (...a) => signs.push(signGeo(...a));
  const FACE = Math.PI / 4; // mặt biển quay về camera mặc định (từ đông nam)
  const SW = 1.1, SH = 0.55, SY = 1.2; // cọc tên ruộng ≈ 60 % cỡ cũ (biển to che nhân vật)
  for (let n = 1; n <= PLOTS; n++) { const [px, pz] = postXZ(BOX[n]); sign(n - 1, SW, SH, px + 0.06, SY, pz + 0.06, FACE); slot(n - 1, 'Còn trống', `🌱 nhận ruộng ${n}`, '#c9f0b0'); }
  const plotSignGeo = mergeGeometries(signs.splice(0)); // 12 cọc tên: lưới riêng, alpha từng biển (biển giữa camera và nhân vật mình thì mờ 50 %)
  { const a = new Float32Array(plotSignGeo.attributes.position.count * 4).fill(1); plotSignGeo.setAttribute('color', new THREE.BufferAttribute(a, 4)); }
  const plotSigns = new THREE.Mesh(plotSignGeo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true })); plotSigns.renderOrder = 1; root.add(plotSigns);
  const signFade = new Array(PLOTS).fill(1);
  slot(12, '🛒 Chợ phiên', 'Space · mua và bán', '#fff0c8'); sign(12, 2.0, 1.0, SPOT.stall.x, 2.9, SPOT.stall.z + 0.75);
  slot(13, '🏆 Nông dân tuần', 'Space · xem bảng', '#fde68a'); sign(13, 2.0, 1.0, SPOT.board.x + 0.03, 1.45, SPOT.board.z + 0.06, Math.PI / 6);
  slot(14, '🪣 Giếng làng', 'Space · múc nước', '#dbeafe'); sign(14, 1.2, 0.6, SPOT.well.x + 1.27, 1.25, SPOT.well.z + 0.1, Math.PI / 2); // bảng gắn vào cột giếng
  slot(15, '🛠️ Tiệm Nông Cụ', 'Space · dụng cụ', '#e3f3d6'); sign(15, 2.4, 1.2, SPOT.shop.x + 1.22, 1.75, SPOT.shop.z, Math.PI / 2); // biển trên mặt cửa (quay về đông)
  slot(18, '🤖 Trạm Rô-bốt', 'Space · thuê Win', '#dff4f3'); sign(18, 1.4, 0.7, SPOT.robot.x + 1.5, 1.5, SPOT.robot.z + 1.13, FACE);
  slot(16, '🌾 Nông Trại', 'thẳng tới giếng', '#e6f5c8'); sign(16, 1.6, 0.8, X - 3.0, 1.75, Z - 1.6, FACE);
  slot(17, '🌱 Đất mở thêm sau', '', '#e6f5c8'); sign(17, 2.4, 1.2, X - 39.2, 1.25, Z + 2.25, 0.8);
  const signMesh = new THREE.Mesh(mergeGeometries(signs), new THREE.MeshBasicMaterial({ map: tex }));
  root.add(signMesh);
  // Biển treo cửa Trạm khi mình đang thuê: "Win đang ra ruộng · còn 1 ngày 4 giờ" (ô atlas 19, đổi chữ mỗi phút; chỉ người thuê thấy)
  slot(19, 'Win đang ra ruộng', '', '#dff4f3');
  const doorSign = new THREE.Mesh(signGeo(19, 1.1, 0.55, SPOT.robot.x - 0.3, 0.95, SPOT.robot.z + 0.84, 0), new THREE.MeshBasicMaterial({ map: tex })); doorSign.visible = false; root.add(doorSign);
  document.fonts?.load(`800 40px ${FONT}`).then(() => { for (const [k, a] of Object.entries(SLOTS)) slot(Number(k), ...a, true); host.dirty?.(); }).catch(() => {}); // vẽ lại chữ khi font Baloo 2 tải xong

  // ---------- Động: luống (có mép đất), hoa dại trên ô cỏ, cây, quả, rào, đồ trước ruộng, rô-bốt ----------
  const N = PLOTS * BEDS, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color();
  const inst = (geo, count, matOpts = {}) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.85, ...matOpts }), count); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; root.add(m); return m; };
  const soilGeo = mergeGeometries([tint(box(1.2, 0.12, 1.2).translate(0, 0.06, 0), '#ffffff'), tint(box(1.42, 0.05, 1.42).translate(0, 0.025, 0), '#ffffff', 0.7)]); // mép đất nhô 5 cm, tối hơn mặt luống
  const soil = inst(soilGeo, N, { vertexColors: true });
  for (let n = 1; n <= PLOTS; n++) for (let i = 0; i < BEDS; i++) { const [x, z] = bedXZ(n, i); m4.makeTranslation(x, 0, z); soil.setMatrixAt((n - 1) * BEDS + i, m4); soil.setColorAt((n - 1) * BEDS + i, col.set('#6f9a50')); }
  soil.count = N; soil.instanceMatrix.needsUpdate = true;
  const wildGeo = mergeGeometries([...[[-0.35, -0.3], [0.3, -0.2], [-0.1, 0.35], [0.38, 0.32], [0.05, -0.05]].map(([x, z], k) => tint(new THREE.OctahedronGeometry(0.075, 0).scale(1, 0.75, 1).translate(x, 0.16, z), FLC[k])),
    ...[[-0.2, 0.1], [0.15, 0.2], [0.25, -0.38], [-0.4, 0.4]].map(([x, z]) => tint(new THREE.TetrahedronGeometry(0.09, 0).scale(1, 1.8, 1).translate(x, 0.17, z), '#5f8f45'))]);
  const wild = inst(wildGeo, N, { vertexColors: true, roughness: 0.8 });
  const STILL = WEAK || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const marks = makeDryMarks(root, N, { low: WEAK, still: STILL }); // 💧 khô / ẩm (kho-am): decal nứt / bóng ướt + icon 💧 🐛, +2 lệnh vẽ (máy yếu +1, không nhảy)
  const crops = makeCrops(root, N); // 🌱 cây 3 trạng thái (cropviz.js / cropmesh.js): 3 lưới dùng chung, thay bụi + quả cũ
  // 🌟 Cây Công Đức (thiết kế qua-len-cap 3.2b, đã duyệt ảnh): dáng theo mốc, cả khu chung 7 lưới (src/farm/merit3d.js).
  const merit = makeMeritView({ root, camera, viewH: () => host.renderer.domElement.clientHeight || innerHeight }), meritRipe = {}; let meritSeen = false;
  // Rào gỗ pastel: cọc 0,12 m + nắp trắng, 2 thanh ngang, cổng 1,6 m giữa mép quay về quảng trường; màu theo trạng thái ruộng (vẽ lại khi bản đồ đổi).
  const FENCE = ['#e8a0b4', '#9cc7f0', '#f2cf6b', '#b9e09a', '#d9b3f0', '#f6b48a', '#8fd6c8', '#ffb3c7', '#f59e9e', '#a7b8f5', '#c7e39a', '#f7c6a3'];
  const fence = inst(new THREE.BoxGeometry(1, 1, 1), PLOTS * 48, { roughness: 0.75 }); const fenceOf = [];
  { let k = 0; const add = (n, w, h, d, x, y, z, cap) => { m4.compose(ps.set(x, y, z), q.identity(), sc.set(w, h, d)); fence.setMatrixAt(k, m4); fenceOf[k++] = cap ? -n : n; };
    for (let n = 1; n <= PLOTS; n++) { const P = BOX[n], gate = (x, z) => Math.abs(z - P.gz) < 0.01 && Math.abs(x - P.cx) < 0.9;
      const posts = []; for (let t = 0; t <= 4; t++) { const v = -HALF + t * (HALF / 2); posts.push([P.cx + v, P.z0], [P.cx + v, P.z1]); if (t > 0 && t < 4) posts.push([P.x0, P.cz + v], [P.x1, P.cz + v]); }
      for (const [x, z] of posts) { if (gate(x, z)) continue; add(n, 0.12, 0.72, 0.12, x, 0.36, z); add(n, 0.17, 0.06, 0.17, x, 0.74, z, true); }
      for (const sx of [-1, 1]) { add(n, 0.15, 1.0, 0.15, P.cx + sx * 0.8, 0.5, P.gz); add(n, 0.2, 0.07, 0.2, P.cx + sx * 0.8, 1.03, P.gz, true); }
      for (const y of [0.24, 0.5]) { add(n, 2 * HALF, 0.1, 0.07, P.cx, y, P.south ? P.z1 : P.z0); add(n, 0.07, 0.1, 2 * HALF, P.x0, y, P.cz); add(n, 0.07, 0.1, 2 * HALF, P.x1, y, P.cz); for (const sx of [-1, 1]) add(n, HALF - 0.8, 0.1, 0.07, P.cx + sx * (HALF + 0.8) / 2, y, P.gz); }
      const g0 = P.cx - 0.8, g1 = P.cx + 0.8, zb = P.south ? P.z1 : P.z0; // vật cản: 3 mặt kín + mặt cổng chừa khe 1,6 m
      nav.block(P.x0 - 0.06, g0, P.gz - 0.06, P.gz + 0.06); nav.block(g1, P.x1 + 0.06, P.gz - 0.06, P.gz + 0.06);
      nav.block(P.x0 - 0.06, P.x1 + 0.06, zb - 0.06, zb + 0.06); nav.block(P.x0 - 0.06, P.x0 + 0.06, P.z0, P.z1); nav.block(P.x1 - 0.06, P.x1 + 0.06, P.z0, P.z1); }
    fence.count = k; fence.instanceMatrix.needsUpdate = true; fence.castShadow = true; }
  // Đồ nhỏ trước ruộng có chủ (thùng nông sản + chậu hoa), 1 instance / ruộng.
  const propGeo = mergeGeometries([tint(box(0.62, 0.36, 0.5).translate(0, 0.18, 0), '#d9ad73'), tint(box(0.66, 0.05, 0.54).translate(0, 0.28, 0), '#9a6a3e'), ...[0, 1, 2, 3, 4].map((i) => tint(new THREE.OctahedronGeometry(0.1, 0).translate(-0.18 + (i % 3) * 0.18, 0.42, -0.08 + (i > 2 ? 0.16 : 0)), ['#e8604a', '#ff9f3a', '#ffd23f', '#e8604a', '#9ad08a'][i])),
    tint(cyl(0.2, 0.14, 0.26, 8).translate(-0.85, 0.13, 0.05), '#c9683f'), tint(ico(0.22).translate(-0.85, 0.38, 0.05), '#6fae55'), ...[0, 1, 2].map((i) => tint(new THREE.OctahedronGeometry(0.07, 0).translate(-0.85 + Math.cos(i * 2.1) * 0.13, 0.52, 0.05 + Math.sin(i * 2.1) * 0.13), FLC[i]))]);
  const props = inst(propGeo.scale(1.2, 1.2, 1.2), PLOTS, { vertexColors: true });
  // Ruộng của mình (bỏ biển "RUỘNG CỦA BẠN", nhận ra bằng rào sáng): rào vàng sáng (màu instance > 1 nên sáng hơn ánh đèn thường)
  // + một khung quầng vàng mờ trên đất ôm sát rào (1 lệnh vẽ, cộng sáng, không ghi chiều sâu). Ruộng người khác giữ màu nhạt.
  const WHITE = new THREE.Color('#ffffff'), MINE_RAIL = new THREE.Color().setRGB(1.2, 0.58, 0.0), MINE_POST = new THREE.Color().setRGB(1.3, 1.0, 0.3);
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending });
  const mineGlow = new THREE.Mesh(new THREE.BufferGeometry(), glowMat); mineGlow.visible = false; mineGlow.renderOrder = 1; root.add(mineGlow); let glowFor = 0;
  const glowFrame = (P) => { const w = 0.55, y = 0.03, x0 = P.x0 - w / 2, x1 = P.x1 + w / 2, z0 = P.z0 - w / 2, z1 = P.z1 + w / 2, L = x1 - x0, D = z1 - z0;
    const bar = (lx, lz, cx, cz) => new THREE.PlaneGeometry(lx, lz).rotateX(-Math.PI / 2).translate(cx, y, cz);
    return mergeGeometries([bar(L, w, (x0 + x1) / 2, z0), bar(L, w, (x0 + x1) / 2, z1), bar(w, D - w, x0, (z0 + z1) / 2), bar(w, D - w, x1, (z0 + z1) / 2)]); };
  const hoverBox = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 1.3), new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.55, depthWrite: false })); hoverBox.visible = false; root.add(hoverBox);
  const signHitGeo = new THREE.PlaneGeometry(1.15, 0.9).rotateY(FACE); // vùng bấm cọc tên: đứng đúng mặt biển (mặt phẳng nằm ngang cũ phủ lên luống)
  const plotHit = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));

  // ---------- Dữ liệu ----------
  let me = null, map = null, mapAt = 0, mapBusy = false, sending = false, tool = 'plant', seed = 'raumuong', inside = false, ui = null, lastBedKey = '', redraw = true;
  const can = { get n() { try { const v = Number(localStorage.getItem('farm-can')); return Number.isFinite(v) && localStorage.getItem('farm-can') != null ? Math.min(R.canSize, Math.max(0, v)) : R.canSize; } catch { return R.canSize; } }, set n(v) { try { localStorage.setItem('farm-can', String(v)); } catch { /* */ } } }; // bình tưới chỉ lưu ở máy (gameflow 2b.1)
  const myPlot = () => me?.plot?.plot || 0;
  const bedsMemo = new Map(); let bedsMemoMap = null, bedsMemoT = -1;
  const bedsOf = (n, t = now()) => { if (n === myPlot()) return me.plot.beds; const tk = Math.floor(t / 250); if (bedsMemoMap !== map || bedsMemoT !== tk) { bedsMemo.clear(); bedsMemoMap = map; bedsMemoT = tk; } let r = bedsMemo.get(n); if (r) return r; const p = map?.plots?.find((q) => q.plot === n); r = (p?.beds || []).map(F.expandBed).map((b) => winSeen(b, t, p.rob)); bedsMemo.set(n, r); return r; }; // ruộng người khác: luống chín đủ 15 phút (F.BIN_HARVEST_DELAY) trong khoảng thuê Win hiện như đã thu
  const robOf = (n) => (n === myPlot() ? (me.me.robot ? [me.me.robot.from, me.me.robot.until] : null) : map?.plots?.find((p) => p.plot === n)?.rob || null);
  const plotInfo = (n) => map?.plots?.find((p) => p.plot === n) || null;
  const myName = () => String(plotInfo(myPlot())?.n || me?.me?.name || 'Bạn');
  // Vừa lên đúng cấp mốc quà (5, 10, …) mà chưa nhận: một dòng nổi "🎁 Có quà mốc Cấp N, bấm thanh cấp để nhận" (thiết kế 1.1; không toast, chỉ một lần lúc đó).
  const giftHint = (d) => { const a = me?.me?.lv, b = d.me.lv; if (!a || !(b > a)) return; const N = F.LV_GIFTS.filter((x) => x > a && x <= b && !((d.me.lvg || 0) & F.lvBit(x))).pop(); if (N) setTimeout(() => floatText(`🎁 Có quà mốc Cấp ${N}, bấm thanh cấp để nhận`, '#b45309'), 900); };
  const setData = (d) => { if (d?.now) skew = d.now - Date.now(); if (d?.me && d.season) { giftHint(d); me = d; redraw = true; renderHud(); renderSigns(); host.onMe?.(d); if (d.wallet !== false) host.onBalance?.(d.balance); } if (d?.plots) { map = d; mapAt = Date.now(); redraw = true; renderSigns(); } };

  async function call(method, path, body, { retried = false } = {}) {
    try { return await store.call(method, path, body); } catch (e) {
      if (e.code === 'net' && !retried) { await new Promise((r) => setTimeout(r, 2000)); return call(method, path, body, { retried: true }); } // chỉ 1 lần tự thử sau 2 s khi lỗi mạng
      throw e;
    }
  }
  async function loadMe() { try { setData(await call('GET', '/farm/me')); } catch (e) { if (e.code !== 'off') toast(errText(e), loadMe); } }
  async function loadMap(force = false) {
    if (mapBusy || (!force && Date.now() - mapAt < MAP_MS)) return;
    mapBusy = true;
    try { setData(await call('GET', '/farm/map')); } catch (e) { mapAt = Date.now(); if (e.code !== 'off') console.warn('[farm] map', e.code); } finally { mapBusy = false; }
  }
  // POST: không tự thử lại theo vòng; lỗi thì toast "Thử lại" để người bấm.
  async function post(path, body, { quiet = false, soft = null } = {}) { // soft(e) true: người gọi tự xử lỗi nhẹ (không toast lỗi, không tải lại)
    if (sending) return null;
    sending = true;
    try { const r = await call('POST', path, { aid: rnd(), ...body }); setData(r); return r; } catch (e) {
      if (soft?.(e)) return null;
      if (!quiet) toast(errText(e), e.code === 'net' || e.code === 'busy' ? () => post(path, body) : null);
      if (e.status === 409 || e.status === 429) loadMe();
      return null;
    } finally { sending = false; }
  }

  // ---------- Vẽ lại trạng thái ----------
  const SOIL = { locked: '#6f9a50', empty: '#d9b98a', wet: '#3e2410', hard: '#9a948a', rest: '#b9773f', needfert: '#a86a36', rot: '#4a3a2a' }; // rot: luống hư xám nâu (do-tuoi)
  const DRY_SOON = 2 * 3600_000; // "sắp khô": ẩm còn < 2 giờ thì 💧 mờ báo trước
  // Mốc còn ẩm (ms): ẩm nhờ tưới (b.w) hoặc nhờ Win đang thuê (F.winWet); khô thì 0.
  const wetLeft = (s, t, rob) => (!s.wet || !s.b ? 0 : t < s.b.w ? s.b.w - t : Math.max(0, F.winWet(s.b, t, rob).next - t));
  const plotState = (n) => { const p = plotInfo(n), mine = n === myPlot(); return mine ? 'mine' : !p || p.free ? 'free' : p.held ? 'held' : 'own'; };
  const popAt = {}; // khoá luống → mốc bắt đầu hoạt ảnh (giờ đã chỉnh lệch máy chủ)
  function draw(t) {
    let nw = 0, np = 0; crops.begin(); merit.begin(); marks.begin();
    for (let n = 1; n <= PLOTS; n++) {
      const beds = bedsOf(n, t), rob = robOf(n), P = BOX[n], st = plotState(n);
      if (st === 'mine' || st === 'own') { m4.compose(ps.set(P.cx - 1.6, 0, P.gz + P.dir * 0.75), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, P.south ? Math.PI : 0), sc.set(1, 1, 1)); props.setMatrixAt(np++, m4); }
      for (let i = 0; i < BEDS; i++) {
        const k = (n - 1) * BEDS + i, b = beds[i] || F.emptyBed(0), s = F.stageOf(b, t, rob), [x, z] = bedXZ(n, i);
        soil.setColorAt(k, col.set(s.st === 'locked' ? SOIL.locked : s.st === 'dead' && b.c && !F.isMerit(b.c) ? SOIL.rot : s.st === 'hard' ? SOIL.hard : s.st === 'rest' ? SOIL.rest : s.st === 'needfert' ? SOIL.needfert : s.wet ? SOIL.wet : SOIL.empty));
        if (s.st === 'locked') { m4.compose(ps.set(x, 0, z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, (k * 2.3) % 6.28), sc.set(1, 1, 1)); wild.setMatrixAt(nw++, m4); continue; } // ô cỏ chưa mở: cỏ sẫm có hoa dại
        // 💧 khô / ẩm (kho-am): khô + cây đang lớn = đất cát nứt + 💧 nhảy + cây rũ; ẩm = nâu sẫm bóng ướt; ẩm còn < 2 giờ = 💧 mờ; có sâu = 🐛 (khô + sâu hiện cả hai).
        // Trống khô: cát, không nứt, không icon. Cây Công Đức luôn ẩm (không khô); chín / héo / dập / hư không 💧.
        const grow = s.st === 'seed' || s.st === 'sprout' || s.st === 'grow', thirsty = !!b.c && grow && !s.wet && !F.isMerit(b.c);
        if (thirsty) marks.soil(x, z, 0); else if (s.wet && (b.c || s.st === 'empty')) marks.soil(x, z, 1);
        if (b.c && grow) { const drop = thirsty ? 1 : !F.isMerit(b.c) && wetLeft(s, t, rob) < DRY_SOON ? 2 : 0; if (drop || s.pest) marks.icon(x, 0.55, z, drop, !!s.pest); }
        // 🟤 độ tươi (do-tuoi): đất chai / nghỉ có 4 rãnh cuốc; dập viền cam nhấp nháy chậm; hư ⛏ trên đầu luống (dùng chung 2 lưới khô / ẩm, không thêm lệnh vẽ)
        if (s.st === 'hard' || s.st === 'rest') marks.soil(x, z, 2);
        if (!b.c) continue;
        const fresh = F.isMerit(b.c) ? -1 : FR_OF[s.st] ?? -1;
        if (fresh === 2 && (t / 900 | 0) % 3) marks.soil(x, z, 3);
        if (fresh === 3) marks.pick(x, 0.55, z);
        if (F.isMerit(b.c)) { // 🌟 Cây Công Đức: dáng theo mốc, giai đoạn theo tiến độ thật (mầm → 2 giờ → 6 giờ → chín)
          const ripe = s.st === 'ripe', sv = screenOf(x, 1, z), cv = canvasRect();
          merit.add({ k, x, y: 0.12, z, i: Math.max(0, styleOf(F.MERIT[b.c].lv)), sd: b.sd || k, p: b.p, g: growOf(s.pct || 0, ripe), ripe, pest: !!s.pest, scr: Math.hypot(sv.x - cv.left - cv.width / 2, sv.y - cv.top - cv.height / 2) });
          if (n === myPlot() && ripe && meritRipe[k] === false && meritSeen && inside) meritTing(); // vừa chín trước mắt: "ting"
          meritRipe[k] = ripe;
          continue;
        }
        const bob = s.st === 'ripe' ? Math.sin(t / 260 + k) * 0.03 : 0;
        const pe = popAt[k] ? (t - popAt[k]) / 600 : 2, pop = pe < 1 ? 1 + 0.25 * Math.sin(pe * Math.PI) : 1; // mầm bật 1,2 → 1,0 trong 0,6 s
        const top = crops.add(x, 0.12 + bob, z, k * 1.3, b.c, s, pop, thirsty); // hình theo họ + trạng thái (cropviz.js), xoay tất định k × 1,3
        if (fresh >= 0) marks.fx(x, 0.12 + top, z, [0, 0, 2, 3][fresh], fresh === 3 ? 2 : 0, fresh === 0 ? 2 : 0); // tươi 2 lấp lánh · dập 2 ruồi · hư 3 ruồi + 2 làn mùi (máy yếu: không)
      }
    }
    for (const m of [soil, wild, props]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    wild.count = nw; props.count = np; crops.end(); merit.end(); marks.end(); meritSeen = true;
    for (const m of [wild, props]) m.visible = m.count > 0; // không tốn lệnh vẽ khi trống
    host.dirty?.();
  }
  // Cọc tên + màu rào theo trạng thái: trống (kem, "Còn trống"), đang giữ (vàng nhạt), có chủ (màu pastel riêng), của mình (vàng đậm).
  function renderSigns() {
    for (let n = 1; n <= PLOTS; n++) {
      const p = plotInfo(n), st = plotState(n);
      if (st === 'free') slot(n - 1, 'Còn trống', `🌱 nhận ruộng ${n}`, '#c9f0b0');
      else if (st === 'mine') slot(n - 1, `Ruộng ${n} · ${myName()}`, '⚙️ bấm để cài đặt', '#ffd23f', '#4a2e1a', '#f0a800'); // bảng tên ruộng mình mở Cài đặt
      else slot(n - 1, p?.n || '?', st === 'held' ? '⏳ đang giữ chỗ' : `cấp ${p?.lv || 1}`, `#${col.set(FENCE[n - 1]).lerp(WHITE, 0.45).getHexString()}`);
    }
    // Ruộng của mình nổi bật: rào vàng sáng + quầng vàng mờ dưới chân rào, không còn biển lớn; ruộng người khác màu nhạt.
    for (let k = 0; k < fence.count; k++) { const n = Math.abs(fenceOf[k]), st = plotState(n); fence.setColorAt(k, fenceOf[k] < 0 ? (st === 'mine' ? col.copy(MINE_POST) : col.set('#fffaf0')) : st === 'free' ? col.set('#f4efe2') : st === 'held' ? col.set('#fff1c8') : st === 'mine' ? col.copy(MINE_RAIL) : col.set(FENCE[n - 1]).lerp(WHITE, 0.45)); }
    const mp = myPlot(); mineGlow.visible = !!mp; if (mp && glowFor !== mp) { mineGlow.geometry.dispose(); mineGlow.geometry = glowFrame(BOX[mp]); glowFor = mp; }
    if (fence.instanceColor) fence.instanceColor.needsUpdate = true;
    host.dirty?.();
  }

  // ---------- HUD (thẻ trên trái, ảnh 02) + thanh công cụ ô to ----------
  function renderHud() {
    if (!ui || !me) return;
    const L2 = me.me, gifts = F.lvGiftsReady(L2.xp, L2.lvg || 0).length, S = F.SEASONS[me.season], day = Math.floor((now() - (me.seasonEnd - 92 * F.DAY)) / F.DAY) + 1;
    ui.hud.innerHTML = `${myPlot() ? `<button class="home" data-a="home" title="Về ruộng của bạn">🏡 <span class="hw">Ruộng </span>${myPlot()}</button><i class="sep"></i>` : ''}<span class="coin" title="Ví Công Đức"><em>🪷</em>${num(me.balance)}</span><i class="dot">·</i><span class="poop${F.poopHave(me.inv) < R.fertCost ? ' low' : ''}" title="Phân pet: ${num(F.poopHave(me.inv))} · bón 1 luống cần ${R.fertCost} · dọn phân ở Vườn Pet">${POOP} <b>${num(F.poopHave(me.inv))}</b></span><i class="sep"></i><button class="lvg${gifts ? ' has' : ''}" data-a="lvg" title="🎁 Quà lên cấp${gifts ? ` · ${gifts} mốc chờ nhận` : ''}"><span class="lv">Cấp ${L2.lv}${gifts ? '<i class="rd"></i>' : ''}</span>
      <span class="xp" title="Thanh kinh nghiệm (XP = điểm thu hoạch)"><u style="width:${L2.max ? 100 : Math.round((100 * L2.into) / L2.need)}%"></u></span><small>${L2.max ? 'tối đa' : `${num(L2.into)} / ${num(L2.need)}`}</small>${gifts ? '<em class="gift">🎁</em>' : ''}</button><i class="sep"></i>
      <span class="ss" title="Mùa ${S.name}: ngày ${Math.max(1, Math.min(92, day))} / 92">${S.emoji} ${S.name} · ngày ${Math.max(1, Math.min(92, day))}</span>${me.event ? `<i class="sep"></i><span class="ss" title="Event admin">🎉 ${esc(me.event.name || 'Event')}</span>` : ''}
      <button data-a="rank" title="Bảng xếp hạng nông dân">🏆</button>`;
    ui.hud.querySelector('[data-a=rank]').onclick = () => openBook('rank'); ui.hud.querySelector('[data-a=lvg]').onclick = openGifts; ui.hud.querySelector('[data-a=home]')?.addEventListener('click', goPlot);
    renderBar();
  }
  function renderBar() {
    if (!ui || !me) return;
    const inv = me.inv || {}, fert = F.poopHave(inv), has = !!myPlot();
    ui.bar.hidden = !has;
    const badge = (k) => (k === 'water' ? `${can.n}/${R.canSize}` : k === 'fert' ? fert : k === 'plant' ? `${F.plantOf(seed)?.emoji || ''}${inv[`s:${seed}`] || 0}` : '');
    ui.bar.innerHTML = `<div class="tb">${TOOLS.map(([k, ic, nm], i) => `<button class="sl${tool === k ? ' on' : ''}" data-t="${k}" title="${nm} (phím ${i + 1})"><kbd>${i + 1}</kbd>${ICON[ic]}<b>${nm}</b>${badge(k) !== '' ? `<i class="n">${badge(k)}</i>` : ''}</button>`).join('')}</div>`;
    ui.bar.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { if (b.dataset.t === 'plant' && tool === 'plant') toggleSeeds(); setTool(b.dataset.t); }; });
  }
  const setTool = (t) => { tool = t; if (t !== 'plant') ui?.seeds?.remove(); renderBar(); };
  function toggleSeeds() {
    if (ui.seeds?.isConnected) { ui.seeds.remove(); return; }
    const t = now(), list = Object.entries(F.CROPS).filter(([id]) => F.cropInSeason(id, t));
    ui.seeds = el('div', 'nt-seeds', list.map(([id, c]) => `<button class="nt-seed${id === seed ? ' on' : ''}" data-c="${id}">${c.emoji} ${esc(c.name)}<small>${c.h} giờ · có ${me.inv[`s:${id}`] || 0} · hạt ${c.seed} 🪷 · bán ${c.sell} 🪷</small></button>`).join(''));
    ui.seeds.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { seed = b.dataset.c; ui.seeds.remove(); renderBar(); }; });
    document.body.appendChild(ui.seeds);
  }

  // ---------- Hành động trên ruộng mình ----------
  const myBeds = () => (myPlot() ? me.plot.beds : []);
  const rob0 = () => robOf(myPlot());
  // Mỗi cú bấm = một việc trên MỘT luống (bỏ Tưới hết / Thu hết / Gieo lại hết). Bấm nhiều luống liền tay chỉ gom 300 ms thành một request
  // (≤ 32 việc: ít POST hơn); không bao giờ gửi `buy`: hết hạt / phân thì báo ra Tiệm mua, không tự mua.
  let qActs = [], qT = 0;
  function act(acts) { qActs.push(...acts); clearTimeout(qT); qT = setTimeout(flushActs, 300); }
  async function flushActs() {
    if (sending) { qT = setTimeout(flushActs, 200); return; }
    const acts = qActs.splice(0, 32);
    if (!acts.length) return;
    const r = await post('/farm/act', { acts });
    if (qActs.length) qT = setTimeout(flushActs, 50);
    if (!r) return;
    const bad = r.results?.filter((x) => !x.ok) || [];
    if (r.harvests?.length) showHarvest(r.harvests);
    else if (bad.length && bad.length === r.results.length) toast(WHY[bad[0].why] || 'Chưa làm được');
    if (r.cost) floatText(`−${r.cost} 🪷`, '#b45309');
    for (const x of r.results || []) if (x.ok && x.pest) { const [bx, bz] = bedXZ(myPlot(), x.i); setTimeout(() => floatAt(bx, bz, '🌱 Cây phát triển bình thường', '#16a34a', 2000), 300); }
    { const rb = r.robot; if (rb?.harvest || rb?.water || rb?.fert || rb?.bug) toast(`🤖 ${WIN()} vừa ${[rb.harvest ? `thu ${rb.harvest} luống` : '', rb.water ? `tưới ${rb.water} luống (−${R.boostMin} phút mỗi luống)` : '', rb.bug ? `bắt sâu ${rb.bug} luống` : '', rb.fert ? `bón ${rb.fert} luống (−${rb.poop} 💩)` : ''].filter(Boolean).join(', ')}`); } // Win không gieo; CS-20261114-05: thêm tưới: bắt sâu / tưới sau 15 phút
  }
  const WHY = { khoa: 'Ô cỏ chưa mở', 'co-cay': 'Luống đã có cây', 'phai-cay': 'Đất chai, cày bừa trước (công cụ Dọn)', 'dat-nghi': 'Đất đang nghỉ sau khi cày', 'can-bon-lot': 'Bón lót trước khi gieo (công cụ Bón)', 'trai-mua': 'Hạt không đúng mùa', 'het-hat': 'Hết hạt: mua ở 🛒 Chợ phiên', 'chua-chin': 'Chưa chín', chet: 'Cây chết rồi: dọn đi (công cụ Dọn)', 'cho-bon': 'Luống này vừa bón, 1 giờ mới bón tiếp được', 'het-phan': 'Cần 3 phân pet: dọn phân ở Vườn Pet hoặc mua ở 🛒 Chợ phiên', trong: 'Luống trống', 'khong-chai': 'Đất không chai', 'khong-sau': 'Không có sâu để bắt', 'cay-cong-duc': '🌟 Cây Công Đức không cần tưới, không bón, không nhổ · chín rồi thu ngay' };
  // Vật phẩm chỉ dùng khi có trong kho; mỗi lần dùng trừ ngay 1 đơn vị trên thanh công cụ (máy chủ trừ thật, trả kho mới sau POST).
  const use1 = (item) => { me.inv[item] = Math.max(0, (me.inv[item] || 0) - 1); renderBar(); };
  const usePoop = () => { const a = Math.min(me.inv.fert || 0, R.fertCost); me.inv.fert = (me.inv.fert || 0) - a; me.inv.poop = Math.max(0, (me.inv.poop || 0) - (R.fertCost - a)); renderHud(); }; // HUD 💩 đổi ngay khi bón //: bón = 3 phân pet, 'fert' trước (như máy chủ)
  function useTool(i) {
    const b = myBeds()[i], t = now(), s = F.stageOf(b, t, rob0());
    if (s.st === 'locked') return buyCell(i);
    if (tool === 'plant') {
      if (s.st === 'hard') return toast('Đất chai: cày bừa trước (công cụ Dọn)');
      if (s.st === 'needfert' || s.st === 'rest') return toast(s.st === 'rest' ? `Đất đang nghỉ · còn ${F.durText(s.restLeft)}` : 'Bón lót trước khi gieo (công cụ Bón)');
      if (b.c) return toast('Luống đã có cây');
      if (!F.isMerit(seed) && !F.cropInSeason(seed, t)) return toast('Hạt không đúng mùa'); // Hạt Công Đức: mọi mùa
      if (!(me.inv[`s:${seed}`] > 0)) return toast(F.isMerit(seed) ? 'Hết Hạt Công Đức · nhận ở 🎁 Quà lên cấp (bấm thanh cấp)' : `Hết hạt ${F.CROPS[seed].name} · mua ở 🛒 Chợ phiên (Space cạnh sạp)`);
      use1(`s:${seed}`); fx('plant', i); return act([{ do: 'plant', i, c: seed }]);
    }
    if (tool === 'water') { if (can.n <= 0) return toast('Bình hết nước · ra 🪣 giếng làng múc (Space)'); can.n = can.n - 1; renderBar(); fx('water', i); return act([{ do: 'water', i }]); }
    if (tool === 'pest') { if (!s.pest) return toast('Luống không có sâu'); fx('pest', i); return act([{ do: 'bug', i }]); }
    if (tool === 'harvest') { if (['ripe', 'wilt', 'mush'].includes(s.st)) fx('harvest', i); return act([{ do: 'harvest', i }]); }
    if (tool === 'fert') { if (F.poopHave(me.inv) < R.fertCost) return toast(`Cần ${R.fertCost} phân pet · dọn phân ở Vườn Pet hoặc mua ở 🛒 Chợ phiên`); usePoop(); fx('fert', i); return act([{ do: 'fert', i }]); }
    if (tool === 'till') { // ⛏ Cuốc lại đất (thẻ luống hư / đất chai): luống hư = dọn + cày một lần gửi; 1 🪷, đất nghỉ R.restDeadMs
      if (s.st === 'dead') { fx('clear', i); return act([{ do: 'clear', i }, { do: 'plow', i }]); }
      if (s.st === 'hard') { fx('clear', i); return act([{ do: 'plow', i }]); }
      return toast('Luống này không cần cuốc');
    }
    if (tool === 'clear') {
      if (s.st === 'hard') { if (confirm('Cuốc lại đất luống này? 1 🪷, đất nghỉ 2 giờ rồi bón lót mới gieo được.')) { fx('clear', i); act([{ do: 'plow', i }]); } return; }
      if (!b.c) return toast('Luống trống');
      if (F.isMerit(b.c)) return toast(WHY['cay-cong-duc']);
      if (s.st !== 'dead' && !confirm(`Nhổ bỏ ${F.CROPS[b.c].name}? Mất cây đang trồng.`)) return;
      fx('clear', i); return act([{ do: 'clear', i }]);
    }
  }
  function buyCell(i) {
    const n = F.popcount(me.me.cells) + 1, price = F.cellPrice(n, me.cfg.cell, me.event?.cell);
    if (n > BEDS) return;
    const { body, close } = openCard({ title: `Mua ô đất thứ ${n}`, sub: 'Ô mới đã cày sẵn · không bán lại', tone: 'y' });
    body.innerHTML = `<div class="nt-row"><div class="f">Giá ô ${n}: <b>${num(price)} 🪷</b>${me.event?.cell ? ` <small>(event −${Math.round(me.event.cell * 100)} %)</small>` : ''}<br><small>Ô sau đắt hơn ô trước (× ${me.cfg.cell.mult}). Ví: ${num(me.balance)} 🪷</small></div></div><button class="nt-btn g" ${me.balance < price ? 'disabled' : ''}>Mua ô này</button>`;
    body.querySelector('button').onclick = async () => { close(); const r = await post('/farm/expand', { cell: i }); if (r?.ok) floatText(`🌱 Ô ${n} · −${num(price)} 🪷`, '#16a34a'); };
  }

  // ---------- Thu hoạch ruộng mình: không mở thẻ ----------
  // Mỗi luống: "+điểm ⭐" nổi trên luống + dòng nhỏ "10 trái vào kho" (+ 🥕✨ Cà rốt vàng). Hàng chờ nhiều luống: hết hàng chờ mới hiện MỘT dòng toast nhỏ tổng.
  // Thu hộ ruộng người khác giữ toast riêng (visit). Ra chợ bán: nút 📖 Sổ → Chợ & Tiệm / Space cạnh sạp Chợ phiên.
  const harvBag = [];
  function showHarvest(list) {
    for (const h of list) {
      const [x, z] = bedXZ(myPlot(), h.i), q2 = screenOf(x, 0.6, z);
      const fl = (cls, html, dy, ms) => { const e = el('div', `nt-fx float ${cls}`, html); e.style.left = `${q2.x}px`; e.style.top = `${q2.y - 20 + dy}px`; e.style.setProperty('--dx', '0px'); e.style.setProperty('--dy', '-56px'); e.style.animationDuration = `${ms}ms`; document.body.appendChild(e); setTimeout(() => e.remove(), ms + 50); };
      if (h.merit) { fl('pts', `+${num(h.merit)} 🪷`, 0, 1300); if (h.extra) fl('kg', '✨ Ra thêm 1 Hạt Công Đức!', 20, 1800); continue; } // 🌟 Cây Công Đức: 0 điểm, 🪷 vào ví
      fl('pts', `+${h.pts} ⭐`, 0, 1100); fl('kg', `${F.trai(h.q)} vào kho${h.rare ? ' · 🥕✨ Cà rốt vàng!' : ''}`, 20, 1300);
    }
    harvBag.push(...list);
    if (job || jobs.length) return; // đang làm hàng chờ: gom, hết hàng mới báo một dòng
    const all = harvBag.splice(0); if (all.length < 2 && !all.some((h) => h.raw > h.pts)) return; // một luống: chỉ chữ nổi
    const pts = all.reduce((s2, h) => s2 + h.pts, 0), kg = all.reduce((s2, h) => s2 + h.q, 0), lotus = all.reduce((s2, h) => s2 + (h.merit || 0), 0);
    toast(`🧺 Thu ${all.length} luống · +${num(pts)} ⭐ · ${F.trai(kg)} vào kho${lotus ? ` · +${num(lotus)} 🪷` : ''}${all.some((h) => h.raw > h.pts) ? ` · đã chạm trần ${num(R.dayCap)} điểm / ngày` : ''}`);
  }
  function floatText(text, color) {
    const p = host.me(); if (!p) return;
    const v = new THREE.Vector3(p.x, 2.2, p.z).project(camera), r = host.renderer.domElement.getBoundingClientRect();
    const e = el('div', 'nt-float', esc(text)); e.style.left = `${r.left + ((v.x + 1) / 2) * r.width}px`; e.style.top = `${r.top + ((1 - v.y) / 2) * r.height}px`; e.style.color = color;
    document.body.appendChild(e); setTimeout(() => e.remove(), 1500);
  }

  // ---------- Thẻ nhận ruộng: bản đồ minh hoạ nhìn từ trên xuống (ảnh 03, gameflow S02–S03) ----------
  const wellSteps = (n) => { const P = BOX[n]; return Math.max(1, Math.round(Math.hypot(P.cx - SPOT.well.x, P.gz - SPOT.well.z) / 1.6)); };
  const neighbors = (n) => { const P = BOX[n]; return BOX.filter((Q) => Q && Q.n !== n && Q.south === P.south && ((Q.far === P.far && Math.abs(Q.c - P.c) === 1) || (Q.c === P.c && Q.far !== P.far))).map((Q) => plotInfo(Q.n)).filter((p) => p && !p.free && p.n).map((p) => p.n); };
  const spotText = (n) => { const P = BOX[n]; return !P.far ? (P.c === 2 ? 'sát lối qua Vườn Pet' : P.c === 1 ? 'ngay trước quảng trường' : 'cạnh cây đa') : P.c === 2 ? 'hàng sau, gần Vườn Pet' : 'hàng sau, yên tĩnh'; };
  // Bản đồ ruộng xoay 45° + ép dẹt theo góc nghiêng camera (ui-v2/09): ruộng nằm đúng chỗ như trên màn hình (Vườn Pet dưới phải, Giếng Đình trên phải, Bờ Tre dưới trái).
  // Toạ độ màn: u = (x − z)/√2, v = (x + z)/√2 × 0,6; chữ không xoay. Cây đa vẽ đúng chỗ ngoài làng phía tây.
  function claimMap(sel, sug, k) {
    const K = 0.6, S2 = Math.SQRT1_2, uv = (x, z) => [(x - z) * S2, (x + z) * S2 * K];
    const pts = [...BOX.filter(Boolean).flatMap((Q) => [[Q.x0, Q.z0], [Q.x1, Q.z1], [Q.x0, Q.z1], [Q.x1, Q.z0]]), [BANYAN.x - 3, BANYAN.z], [BANYAN.x, BANYAN.z - 3], [X + 8, Z - 6], [X + 8, Z + 6]].map(([x, z]) => uv(x, z)); // khung theo nội dung (ruộng, cây đa, lối vườn)
    const u0 = Math.min(...pts.map((c) => c[0])) - 3, u1 = Math.max(...pts.map((c) => c[0])) + 3, v0 = Math.min(...pts.map((c) => c[1])) - 3, v1 = Math.max(...pts.map((c) => c[1])) + 3;
    const mw = Math.round(k * 61), mh = Math.round(k * 40), sc = Math.min(mw / (u1 - u0), mh / (v1 - v0)), ou = (mw - (u1 - u0) * sc) / 2, ov = (mh - (v1 - v0) * sc) / 2;
    const P = (x, z) => { const [u, v] = uv(x, z); return [((u - u0) * sc + ou).toFixed(1), ((v - v0) * sc + ov).toFixed(1)]; };
    const poly = (x0, z0, x1, z1, fill, extra = '') => `<polygon points="${[P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)].map((q) => q.join(',')).join(' ')}" fill="${fill}" ${extra}/>`;
    const tx = (x, z, t, cls, dy = 0, fill = '') => { const [a, b] = P(x, z); return `<text x="${a}" y="${(+b + dy).toFixed(1)}" class="${cls}"${fill ? ` fill="${fill}"` : ''}>${t}</text>`; };
    let s = `<svg class="nt-map" width="${mw}" height="${mh}" viewBox="0 0 ${mw} ${mh}"><defs><filter id="ntG" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#35d14a"/></filter><filter id="ntY" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="#ffc400"/></filter><clipPath id="ntC"><rect width="${mw}" height="${mh}" rx="18"/></clipPath></defs><g clip-path="url(#ntC)">`;
    s += `<rect width="${mw}" height="${mh}" fill="#b5d48a"/>` + poly(X + 0.5, Z - 25, X + 10, Z + 25, '#c5e0a0');
    const D = '#e3c594';
    s += poly(X - 12, Z - 1, X + 10, Z + 1, D) + poly(SQ.x0, SQ.z0, SQ.x1, SQ.z1, D) + poly(X - 31.6, Z - 1, SQ.x0, Z + 1, D);
    for (const sg of [-1, 1]) { s += poly(X - 31.6, Z + sg * LANE1 - 0.5, X - 3.4, Z + sg * LANE1 + 0.5, D) + poly(X - 31.6, Z + sg * LANE2 - 0.75, X - 3.4, Z + sg * LANE2 + 0.75, D); for (const x of [-23, -12]) s += poly(X + x - 0.8, Z + sg * LANE1, X + x + 0.8, Z + sg * LANE2, D); }
    if (gate2) s += poly(X - 3.4, Math.min(gate2.z, Z + LANE2) - 0.75, X + 10, Math.max(gate2.z, Z + LANE2) + 0.75, D);
    for (let z = Z - 24; z < Z + 24.5; z += 1.05) if (!(L.gates || []).some((q) => Math.abs(z - q.z) < q.hw)) { const [a, b] = P(X, z); s += `<circle cx="${a}" cy="${b}" r="${(0.5 * sc).toFixed(1)}" fill="#6fae55"/><circle cx="${a}" cy="${b}" r="${(0.22 * sc).toFixed(1)}" fill="${FLC[Math.abs(Math.round(z * 3)) % 5]}"/>`; }
    { const [a, b] = P(BANYAN.x, BANYAN.z); s += `<ellipse cx="${a}" cy="${b}" rx="${(3 * sc).toFixed(1)}" ry="${(3 * sc * 0.75).toFixed(1)}" fill="#5f9a55" stroke="#4a7f44" stroke-width="3"/>`; s += tx(BANYAN.x, BANYAN.z, 'cây đa', 'mg', 4, '#fff'); }
    { const [a, b] = P(SPOT.well.x, SPOT.well.z); s += `<ellipse cx="${a}" cy="${b}" rx="${(1.4 * sc).toFixed(1)}" ry="${(1.4 * sc * 0.75).toFixed(1)}" fill="#4f9fc4" stroke="#fff" stroke-width="3"/>`; }
    s += poly(SPOT.stall.x - 1.6, SPOT.stall.z - 0.8, SPOT.stall.x + 1.6, SPOT.stall.z + 0.8, '#e8604a', 'stroke="#8a5a2b" stroke-width="2"') + poly(SPOT.shop.x - 1.2, SPOT.shop.z - 1.7, SPOT.shop.x + 1.2, SPOT.shop.z + 1.7, '#4f8a3c', 'stroke="#8a5a2b" stroke-width="2"') + poly(SPOT.robot.x - 1.1, SPOT.robot.z - 0.8, SPOT.robot.x + 1.1, SPOT.robot.z + 0.8, '#4fb3b0', 'stroke="#8a5a2b" stroke-width="2"'); // tiệm xanh lá (khớp mái), trạm rô-bốt xanh ngọc
    for (let n = 1; n <= PLOTS; n++) {
      const Q = BOX[n], p = plotInfo(n), st = plotState(n), on = n === sel, y2 = st === 'free' && n === sug;
      const fill = st === 'free' ? (y2 ? '#fff6c2' : '#e9ffd6') : st === 'mine' ? '#ff9ec4' : st === 'held' ? '#fff1c2' : FENCE[n - 1];
      const stroke = st === 'free' ? (y2 ? '#f0a800' : '#2fbf3a') : st === 'mine' ? '#d6336c' : on ? '#2563eb' : '#8a5a2b';
      s += `<g class="pl${st === 'free' ? ' fr' : ''}${on ? ' on' : ''}" data-n="${n}">` + poly(Q.x0, Q.z0, Q.x1, Q.z1, fill, `stroke="${stroke}" stroke-width="${on ? 6 : st === 'free' ? 4 : 3}" stroke-linejoin="round"${st === 'free' ? ` filter="url(#${y2 ? 'ntY' : 'ntG'})"` : ''}`);
      s += st === 'free' ? tx(Q.cx, Q.cz, `${y2 ? '⭐ ' : ''}${n}`, 'mn', 0, y2 ? '#8a5a00' : '#1f8a2a') + tx(Q.cx, Q.cz, y2 ? 'gợi ý' : 'trống', 'ms', 15, y2 ? '#8a5a00' : '#1f8a2a')
        : tx(Q.cx, Q.cz, esc(String(st === 'mine' ? 'Bạn' : p?.n || '?').slice(0, 9)), 'mo') + tx(Q.cx, Q.cz, st === 'held' ? '⏳ giữ' : `ruộng ${n}`, 'ms', 14, '#6a4424');
      s += '</g>';
    }
    s += tx(SPOT.well.x, SPOT.well.z + 3.2, '💧 giếng', 'mt2') + `<text x="${mw - 14}" y="26" class="mv" text-anchor="end" style="text-anchor:end">${VILLAGE[0]} ↗</text><text x="14" y="${mh - 14}" class="mv" style="text-anchor:start">↙ ${VILLAGE[1]}</text>` + tx(X + 6, Z - 3, '🐾 Vườn Pet', 'mg');
    { const [a1, b1] = P(X + 8, Z), [a0, b0] = P(X + 1.4, Z); s += `<path d="M${a1} ${b1}L${a0} ${b0}" stroke="#ff7fae" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 10"/><circle cx="${a0}" cy="${b0}" r="7" fill="#ff4f8f" stroke="#fff" stroke-width="2"/>`; }
    return `${s}</g><rect x="1.5" y="1.5" width="${mw - 3}" height="${mh - 3}" rx="17" fill="none" stroke="#8a5a2b" stroke-width="3"/></svg>`;
  }
  function openClaim() {
    const { body, root, close } = openCard({ title: '🌾 Nhận ruộng · 12 suất đầu tiên', tone: 'c', mid: true, wide: true });
    const draw2 = () => {
      const plots = map?.plots || [], freeN = Array.from({ length: PLOTS }, (_, i) => i + 1).filter((n) => plotState(n) === 'free');
      const sug = freeN.slice().sort((a, b) => wellSteps(a) - wellSteps(b) || a - b)[0] || 0, mine = myPlot();
      let sel = body.dataset.sel ? Number(body.dataset.sel) : mine || sug || 0;
      const k = innerHeight < 860 || innerWidth < 1200 ? 8 : 9.6, P = sel ? BOX[sel] : null, st = sel ? plotState(sel) : '', nb = sel ? neighbors(sel) : [];
      root.querySelector('header .pill')?.remove();
      root.querySelector('header').insertAdjacentHTML('beforeend', `<span class="pill">Còn ${freeN.length} / ${PLOTS} suất</span>`);
      const pick = !sel ? '<div class="pick"><b>Hết ruộng trống</b><span>ghi tên hàng chờ nhé</span></div>'
        : `<div class="pick${sel === sug ? '' : ' plain'}">${sel === sug ? '<em>⭐</em>' : ''}<b>Ruộng ${sel}</b><span>${VILLAGE[P.south ? 1 : 0].slice(3)}</span></div>
          <ul><li>💧 Cách giếng <b>${wellSteps(sel)} bước</b></li><li>📍 ${spotText(sel)}</li><li>🟫 <b>6 luống</b> mở sẵn, lên tới 16</li>${nb.length ? `<li>👋 Hàng xóm: ${esc(nb.slice(0, 3).join(', '))}</li>` : ''}${st !== 'free' ? `<li>${st === 'mine' ? '💗 Ruộng của bạn' : st === 'held' ? `⏳ ${esc(plotInfo(sel)?.n || '')} đang giữ chỗ` : `🧑‍🌾 ${esc(plotInfo(sel)?.n || '')} · cấp ${plotInfo(sel)?.lv || 1}`}</li>` : ''}</ul>`;
      const btn = mine ? `<button class="nt-go" data-a="go">🚶 Tới ruộng ${mine} của bạn</button>`
        : freeN.length ? `<button class="nt-go" data-a="claim" ${st === 'free' ? '' : 'disabled'}>🌱 Nhận ruộng này</button>`
        : `<button class="nt-go y" data-a="queue">${me?.queue?.pos ? `Hàng chờ: bạn số ${me.queue.pos}` : '📝 Ghi tên hàng chờ'}</button>`;
      body.innerHTML = `<div class="cb"><div class="colL"><h4>Chọn một ô trên bản đồ</h4>
          <p><i class="k free"></i><span><b>Ruộng trống</b>viền xanh phát sáng, bấm để chọn</span></p><p><i class="k sug">⭐</i><span><b>Gợi ý cho bạn</b>gần giếng, tưới nhanh nhất</span></p><p><i class="k own"></i><span><b>Đã có chủ</b>ghi tên người trồng</span></p>
          <div class="tip">🧭 Bản đồ nhìn từ trên xuống: lối hàng hoa từ Vườn Pet ở bên phải, đi thẳng là tới giếng.</div></div>
        <div class="mapw">${claimMap(sel, sug, k)}</div><div class="colR">${pick}</div></div>
        <div class="cf">${sel ? `<div class="nt-claimsel"><b>Ruộng ${sel}</b> · ${spotText(sel)}${sel === sug ? ' · <span>⭐ gợi ý cho bạn</span>' : ''}</div>` : ''}${btn}
        <small>Mỗi người 1 ruộng · trả ruộng thì 7 ngày sau mới nhận ruộng khác · bỏ hoang 45 ngày ruộng về làng · cấp, kho, ô đã mua đi theo bạn</small></div>`;
      body.querySelectorAll('[data-n]').forEach((g) => { g.onclick = () => { body.dataset.sel = g.dataset.n; draw2(); }; });
      body.querySelector('[data-a=go]')?.addEventListener('click', () => { close(); goPlot(); });
      body.querySelector('[data-a=claim]')?.addEventListener('click', async () => {
        const r = await post('/farm/claim', { plot: sel });
        if (r?.ok) { close(); await loadMap(true); toast(`🎉 Nhận ruộng ${sel}! Bác Ba Lúa tặng 4 hạt rau muống, 2 hạt cải bắp, 3 phân pet · Bấm bảng tên ruộng để cài đặt`); goPlot(); }
        else { await loadMap(true); delete body.dataset.sel; draw2(); }
      });
      body.querySelector('[data-a=queue]')?.addEventListener('click', async () => { const r = await post('/farm/queue', { join: true }); if (r?.queue) { me.queue = r.queue; draw2(); } });
      void plots;
    };
    draw2();
    loadMap(true).then(draw2);
  }

  // ---------- Ghé ruộng người khác: bảng nhỏ cạnh ô ruộng (ngắn gọn) · 💧 Tưới giùm · 🐛 Bắt sâu giùm · 🧺 Thu hoạch hộ (luật ở Worker) ----------
  let cvRect = null, cvRectAt = -1e9; const _sv = new THREE.Vector3(); // khung canvas đọc 1 lần mỗi khung hình (đặt lại ở update, tối đa 100 ms)
  const canvasRect = () => { const t = performance.now(); if (!cvRect || t - cvRectAt > 100) { cvRect = host.renderer.domElement.getBoundingClientRect(); cvRectAt = t; } return cvRect; };
  const screenOf = (x, y, z) => { const v = _sv.set(x, y, z).project(camera), r = canvasRect(); return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }; };
  const ripe8Of = (n) => { const p = plotInfo(n), t = now(); return bedsOf(n, t).map((b, i) => [F.stageOf(b, t, p.rob), i, b]).filter(([s]) => s.age >= R.pickMin && s.keep > 0); };
  // Bấm một luống ruộng hàng xóm (ảnh 12 / 15 / 16): bảng ≈ 300 px, 1 dòng thông tin + đúng 1 hành động hợp với luống đó.
  // Ruộng chưa trồng gì: chỉ đầu bảng + "Chưa có gì để giúp". Đang lớn mà khô: Tưới giùm (cả ruộng, +1 🪷 / lần). Có sâu (cả Cây Công Đức): Bắt sâu giùm (cả ruộng, +1 🪷 / lần;
  // thiết kế qua-len-cap; hai nút liền nhau. Chín: Hái giùm (1 luống). Đã hư: Dọn dẹp giùm (1 🪷 bạn · chủ −1 🪷).
  function openVisit(n, bed0 = -1) {
    const p = plotInfo(n);
    if (!p || p.free) return myPlot() ? toast('Ruộng còn trống') : openClaim();
    if (!me) return;
    tip.hidden = true;
    const t = now(), rob = p.rob, beds = bedsOf(n, t), T = me.me.today, mine0 = myPlot(), [px, pz] = postXZ(BOX[n]);
    const st = beds.map((b) => (b.o && b.c ? F.stageOf(b, t, rob) : null));
    const dryN = beds.filter((b, i) => st[i] && ['seed', 'sprout', 'grow'].includes(st[i].st) && !st[i].wet && !b.x).length;
    const bugN = st.filter((x) => x && x.pest && ['seed', 'sprout', 'grow'].includes(x.st)).length; // 🐛 sâu khi đang lớn (Worker tính lại bằng F.catchPest)
    const bugBtn = bugN ? `<button class="nt-help g" data-a="bug" ${mine0 ? '' : 'disabled'} title="${mine0 ? '' : 'Cần có ruộng mới bắt sâu giùm được'}"><span>🐛 Bắt sâu giùm · +1 🪷</span></button>` : '';
    const canPick = (i) => st[i] && st[i].b?.r != null && st[i].st !== 'dead' && st[i].keep > 0, isDead = (i) => st[i]?.st === 'dead';
    let i = bed0 >= 0 ? bed0 : st.findIndex((x, k) => canPick(k)); if (i < 0) i = st.findIndex((x, k) => isDead(k)); if (i < 0) i = st.findIndex(Boolean);
    const s0 = i >= 0 ? st[i] : null, c = s0 ? F.plantOf(beds[i].c) : null, anyCrop = st.some(Boolean);
    const { body, root, close } = openCard({ title: `🧑‍🌾 Ruộng của ${p.n}${anyCrop ? '' : ' · đang trống'}`, sub: VILLAGE[BOX[n].south ? 1 : 0].slice(3), tone: 'c', at: screenOf(px, 1.4, pz) });
    watchAway(root, ...(i >= 0 ? bedXZ(n, i) : [px, pz]));
    root.classList.add('nb');
    if (!anyCrop) { body.innerHTML = '<div class="nt-help-n big">Chưa có gì để giúp</div>'; return; }
    let info = '', btn = '';
    const left = (ms) => F.durText(Math.max(0, ms - s0.age));
    if (canPick(i) && s0.merit) { // 🌟 Cây Công Đức chín: hái giùm 20 % bằng 🪷 vào ví, chủ 80 % (thiết kế 3.3); rẽ nhánh TRƯỚC nông sản (không có "trái")
      info = `🌟 Cây Công Đức <b class="g">${num(s0.merit)} 🪷</b> · đã chín · bạn <b class="g">+${num(F.meritPick(s0.merit))} 🪷</b> (20%)`;
      btn = `<button class="nt-help y" data-a="pick" ${mine0 ? '' : 'disabled'} title="${mine0 ? '' : 'Cần có ruộng mới hái giùm được'}"><span>🧺 Hái giùm · +${num(F.meritPick(s0.merit))} 🪷</span></button>`;
    } else if (canPick(i)) { const me1 = Math.round(F.pickShareOf(s0.age) * 100), take = F.pickSplit(F.harvestOf(s0.b, t).q, s0.age).mine; // hái trộm nông sản thật
      info = `${c.emoji} ${esc(c.name)} · <b class="${s0.keep < 1 ? 'o' : 'g'}">${Math.round(s0.keep * 100)}%</b> · ${s0.st === 'ripe' ? `héo trong ${left(R.fresh)}` : s0.st === 'wilt' ? `🍂 héo · dập trong ${left(R.wilt)}` : `🥴 dập · hư trong ${left(R.dead)}`} · bạn lấy <b class="g">${me1}%</b>${take ? ` (${F.trai(take)})` : ''}`;
      btn = `<button class="nt-help y" data-a="pick" ${mine0 ? '' : 'disabled'} title="${mine0 ? '' : 'Cần có ruộng mới hái giùm được'}"><span>🧺 Hái giùm</span>${T.picks ? `<i>${T.picks}</i>` : ''}</button>`;
    } else if (isDead(i)) {
      info = `${c.emoji} ${esc(c.name)} · đã hư`;
      btn = `<button class="nt-help o" data-a="clean" ${mine0 ? '' : 'disabled'} title="${mine0 ? '' : 'Cần có ruộng mới dọn giùm được'}"><span>🧹 Dọn dẹp giùm</span></button><div class="nt-help-n">+1 🪷 cho bạn · ${esc(p.n)} −1 🪷</div>`;
    } else if (dryN && (bed0 < 0 || (s0 && ['seed', 'sprout', 'grow'].includes(s0.st) && !s0.wet))) { // luống bấm đang khô (hoặc bấm cọc tên): tưới giùm cả ruộng
      info = `🌵 Ruộng của ${esc(p.n)} · ${dryN} luống khô${bugN ? ` · 🐛 ${bugN} luống có sâu` : ''}`;
      btn = `<button class="nt-help b" data-a="water"><span>💧 Tưới giùm · +1 🪷</span></button>${bugBtn}`; // không còn trần ruộng / ngày
    } else if (bugN && (bed0 < 0 || s0?.pest)) { // luống bấm có sâu (hoặc bấm cọc tên): bắt sâu giùm cả ruộng; tưới mờ "Đất còn ẩm"
      info = `🐛 Ruộng của ${esc(p.n)} · ${bugN} luống có sâu`;
      btn = `<button class="nt-help b" data-a="water" disabled title="Đất còn ẩm"><span>💧 Đất còn ẩm</span></button>${bugBtn}`;
    } else if (s0) {
      info = ['seed', 'sprout', 'grow'].includes(s0.st) ? `${c.emoji} ${esc(c.name)} · ${s0.eta ? `chín sau ${F.durText(s0.eta - t)}` : 'đang đợi nước'}` : `${c.emoji} ${esc(c.name)} · ${esc(F.bedTip(s0, t, false))}`;
    }
    body.innerHTML = `<div class="nt-vinfo">${info}</div>${btn || '<div class="nt-help-n">Chưa có gì để giúp</div>'}`;
    body.querySelector('[data-a=water]')?.addEventListener('click', () => { // ảnh 13: đi tới mép ruộng (trong cổng), tưới lần lượt từng luống khô ≈ 0,4 s
      close(); const Q = BOX[n], dry = beds.map((b, k) => (st[k] && ['seed', 'sprout', 'grow'].includes(st[k].st) && !st[k].wet && !b.x ? k : -1)).filter((k) => k >= 0);
      walkThen(Q.cx, Q.gz - Q.dir * 0.7, null, async () => {
        const r = await post('/farm/visit', { plot: n, do: 'water' }); if (!r?.ok) { loadMap(true); return; }
        helpOn(n, p.n, 600 + dry.length * 450);
        dry.forEach((k, j) => setTimeout(() => fx('hwater', k, n), j * 450));
        if (r.lotus) setTimeout(() => floatAt(Q.cx, Q.gz - Q.dir * 0.7, '+1 🪷', '#b45309'), 300 + dry.length * 450);
        setTimeout(() => { toast(`💧 Tưới giùm ${r.watered || dry.length} luống${r.lotus ? ' · +1 🪷' : ''}${r.boosted ? ` · ${r.boosted > 1 ? `${r.boosted} luống ` : ''}chín sớm ${R.boostMin} phút` : ''}`); loadMe(); loadMap(true); }, 300 + dry.length * 450);
      }, 600 + dry.length * 450);
    });
    body.querySelector('[data-a=bug]')?.addEventListener('click', () => { // 🐛 bắt sâu giùm cả ruộng: đi tới mép ruộng, sâu bay vào tay từng luống ≈ 0,3 s
      close(); const Q = BOX[n], pests = st.map((x, k) => (x && x.pest && ['seed', 'sprout', 'grow'].includes(x.st) ? k : -1)).filter((k) => k >= 0);
      walkThen(Q.cx, Q.gz - Q.dir * 0.7, null, async () => {
        const r = await post('/farm/visit', { plot: n, do: 'bug' }); if (!r?.ok) { loadMap(true); return; }
        helpOn(n, p.n, 600 + pests.length * 300);
        pests.forEach((k, j) => setTimeout(() => fx('pest', k, n), j * 300));
        if (r.lotus) setTimeout(() => floatAt(Q.cx, Q.gz - Q.dir * 0.7, '+1 🪷', '#b45309'), 300 + pests.length * 300);
        setTimeout(() => { toast(`🐛 Bắt ${r.bugs || pests.length} con sâu${r.merit ? ' (có Cây Công Đức)' : ''}${r.lotus ? ' · +1 🪷' : ''}`); loadMe(); loadMap(true); }, 300 + pests.length * 300);
      }, 600 + pests.length * 300);
    });
    body.querySelector('[data-a=pick]')?.addEventListener('click', () => { // ảnh 18: đi tới luống, ngồi hái, ném vào giỏ; mỗi lần đúng 1 luống
      close(); const me1 = Math.round(F.pickShareOf(s0.age) * 100), [bx, bz] = bedXZ(n, i);
      walkThen(...standAt(n, bx, bz), [bx, bz], async () => {
        let winGot = false; const line = Math.floor(Math.random() * F.LINES.length), r = await post('/farm/visit', { plot: n, do: 'pick', beds: [i], line }, { soft: (e) => (winGot = e.status === 409 && (e.code === 'bin-da-thu' || (e.code === 'chua-chin' && !!robOf(n)))) });
        if (!r?.ok) { if (winGot) winTook(n, i); else loadMap(true); return; } // Win của chủ vừa thu: dòng nhẹ + chỉ sửa luống đó; lỗi khác: vẽ lại theo máy chủ
        helpOn(n, p.n, 1200); fx('pick', i, n);
        const mx = r.picked.find((x) => x.merit); // 🌟 Cây Công Đức: 🪷 vào ví, không có nông sản (máy gửi 1 luống / lần)
        if (mx) { floatAt(bx, bz, `+${num(r.lotus || mx.mine)} 🪷`, '#b45309'); toast(`🧺 Hái giùm Cây Công Đức của ${p.n} · bạn +${num(mx.mine)} 🪷, ${p.n} +${num(mx.theirs)} 🪷${mx.extra ? ' · ✨ Cây ra thêm 1 hạt cho chủ ruộng' : ''}`); loadMe(); loadMap(true); return; }
        // (hái giùm = hái trộm nông sản thật, thiết kế qua-len-cap 7.2; đơn vị trái): "🧺 Hái được 2 trái 🥬 Rau muống · +3 điểm"; nhiều luống "Hái được 4 luống: 8 trái nông sản".
        const mine = r.picked.reduce((a, x) => a + x.me, 0), took = r.picked.reduce((a, x) => a + (x.mine || 0), 0), c1 = F.CROPS[r.picked[0]?.c];
        const what = r.picked.length > 1 ? `${r.picked.length} luống: ${F.trai(took)} nông sản` : `${F.trai(took)} ${c1?.emoji || ''} ${c1?.name || ''}`;
        let hint = ''; if (took) { try { if (!localStorage.getItem('farm-steal-hint')) { localStorage.setItem('farm-steal-hint', '1'); hint = ' · Gom đủ 10 trái là bán được 1 phần ở Chợ nhé'; } } catch { /* ẩn danh */ } }
        floatAt(bx, bz, `+${mine} ⭐`, '#16a34a'); toast(took ? `🧺 Hái được ${what} · +${mine} điểm${hint}` : `🧺 Hái giùm ${p.n} · luống còn ít, không chia được nông sản · +${mine} điểm (${me1}%)`); loadMe(); loadMap(true);
      });
    });
    body.querySelector('[data-a=clean]')?.addEventListener('click', () => { // ảnh 19: đi tới luống, giơ cuốc bổ 2 nhát; +1 🪷 nổi lên
      close(); const [bx, bz] = bedXZ(n, i);
      walkThen(...standAt(n, bx, bz), [bx, bz], async () => {
        const r = await post('/farm/visit', { plot: n, do: 'clean', bed: i }); if (!r?.ok) return;
        helpOn(n, p.n, 1200); fx('clean', i, n); setTimeout(() => floatAt(bx, bz, '+1 🪷', '#b45309'), 700);
        toast(`🧹 Đã dọn giùm ${p.n} · +1 🪷`); loadMe(); loadMap(true);
      });
    });
  }
  // Bảng luống / ruộng tự đóng khi nhân vật mình đi ra xa: đã rời chỗ đứng lúc mở ≥ 1 m và cách luống > 3 m (bấm từ xa thì không đóng ngay).
  let away = null;
  const awayGone = (a, p) => !!(a && p && Math.hypot(p.x - a.px, p.z - a.pz) >= 1 && Math.hypot(p.x - a.x, p.z - a.z) > 3);
  function watchAway(root, x, z) { const p = host.me(); away = p ? { root, x, z, px: p.x, pz: p.z } : null; }
  function awayTick() { // QA QA 0be87a85: đang đi làm việc đã xếp hàng (job / jobs) thì không đóng, đặt lại mốc chỗ đứng theo vị trí hiện tại
    if (!away) return; if (!away.root.isConnected) { away = null; return; }
    const p = host.me(); if (!p) return;
    if (job || jobs.length) { away.px = p.x; away.pz = p.z; return; }
    if (awayGone(away, p)) { away.root.close?.(); away = null; }
  }
  // Thu hộ trúng luống Win của chủ vừa thu (máy chủ trả bin-da-thu, hoặc chua-chin trên ruộng có Win): không toast lỗi, không tải lại cả ruộng (giật);
  // chỉ một dòng nhẹ và đánh dấu luống đó đã thu trên bản đồ đang giữ (lần đọc bản đồ định kỳ sau sẽ lấy đúng số máy chủ).
  function winTook(n, i) {
    toast('🤖 Rô-bốt Win của chủ ruộng vừa thu luống này', null, true);
    const p = plotInfo(n), a = p?.beds?.[i]; if (!a) return;
    const t = now(), b = F.settle(F.expandBed(a), t, p.rob);
    if (b.c && b.r != null && !b.x) { bedsMemoMap = null; p.beds[i] = F.compactBed(F.afterHarvest(b, Math.min(t, Math.max(b.r + F.BIN_HARVEST_DELAY, p.rob?.[0] || 0)))); redraw = true; }
  }
  function floatAt(x, z, text, color, ms = 1500) { const q2 = screenOf(x, 0.8, z), e = el('div', 'nt-float', esc(text)); e.style.left = `${q2.x}px`; e.style.top = `${q2.y}px`; e.style.color = color; if (ms !== 1500) { e.style.animationDuration = `${ms}ms`; e.classList.add('long'); } document.body.appendChild(e); setTimeout(() => e.remove(), ms); }

  // ---------- Đi tới luống rồi mới làm + hàng chờ việc ----------
  // Mọi việc trên luống / ruộng: nhân vật đi tới sát chỗ đó (A*), luống đánh dấu; tới nơi mới gửi máy chủ rồi chạy động tác ≈ 1 s.
  // Bấm luống khác khi đang làm / đang đi: việc mới XẾP HÀNG (tối đa 5), xong việc này tự đi sang việc kế. Phím di chuyển hoặc bấm chỗ trống trên cảnh: huỷ cả hàng.
  // Đứng sẵn trong 1,2 m thì làm luôn. Không tới được trong 20 s thì huỷ cả hàng, báo một dòng. Vị trí chỉ kiểm ở máy người chơi.
  const NEAR = 1.2, QMAX = 5, jobs = []; let job = null, busyUntil = 0;
  const qMarks = new THREE.InstancedMesh(new THREE.RingGeometry(0.45, 0.6, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.85, depthWrite: false }), QMAX);
  qMarks.count = 0; qMarks.frustumCulled = false; root.add(qMarks);
  const showQ = () => { jobs.forEach((q, k) => { m4.makeTranslation(q.mark?.[0] ?? q.tx, 0.16, q.mark?.[1] ?? q.tz); qMarks.setMatrixAt(k, m4); }); qMarks.count = jobs.filter(Boolean).length; qMarks.instanceMatrix.needsUpdate = true; host.dirty?.(); };
  const cancelAll = (why) => { if (!job && !jobs.length) return; job = null; jobs.length = 0; showQ(); hoverBox.visible = false; host.dirty?.(); if (why) toast(why); };
  const downR = new THREE.Raycaster(), downV = new THREE.Vector2();
  host.renderer.domElement.addEventListener('pointerdown', (e) => { // bấm luống / cọc tên: không huỷ (việc mới sẽ xếp hàng); bấm chỗ khác: huỷ
    if (!job && !jobs.length) return;
    const r = host.renderer.domElement.getBoundingClientRect(); downV.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); downR.setFromCamera(downV, camera);
    if (!downR.intersectObjects([soil, ...spotHits], false).length) cancelAll();
  }, true);
  addEventListener('keydown', (e) => { if (/^(Arrow|Key[WASD]$)/.test(e.code) && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) cancelAll(); }, true); // phím di chuyển: huỷ hết
  const standAt = (n, x, z) => { const Q = BOX[n]; return [x + Math.sign(Q.cx - x || 1) * 0.9, z]; }; // đứng ở lối 0,6 m giữa hai cột luống, phía tâm ruộng
  function walkThen(tx, tz, mark, fn, dur = 1100) {
    if (jobs.length >= QMAX) return toast(`Đang chờ ${QMAX} việc rồi, làm xong đã nhé`);
    jobs.push({ tx, tz, mark, fn, dur }); showQ(); if (!job) nextJob();
  }
  function nextJob() {
    job = jobs.shift() || null; showQ();
    if (!job) { hoverBox.visible = false; host.dirty?.(); if (harvBag.length) showHarvest([]); return; } // hết hàng chờ: một dòng thu tổng
    job.at = performance.now();
    if (job.mark) { hoverBox.position.set(job.mark[0], 0.14, job.mark[1]); hoverBox.material.color.set('#fde047'); hoverBox.visible = true; }
    const p = host.me();
    if (!p || Math.hypot(p.x - job.tx, p.z - job.tz) <= NEAR || (job.mark && Math.hypot(p.x - job.mark[0], p.z - job.mark[1]) <= NEAR)) return arrive();
    host.walkTo(job.tx, job.tz, Math.atan2((job.mark?.[0] ?? job.tx) - job.tx, (job.mark?.[1] ?? job.tz) - job.tz) || 0); host.dirty?.();
  }
  function arrive() { const f = job.fn; job.arrived = true; hoverBox.visible = false; busyUntil = performance.now() + job.dur; host.dirty?.(); try { f(); } catch (e) { console.warn('[farm] job', e); } }
  const goBed = (i, fn) => { const n = myPlot(), [bx, bz] = bedXZ(n, i); walkThen(...standAt(n, bx, bz), [bx, bz], fn); };
  function pendTick() {
    if (!job) return;
    if (job.arrived) { if (performance.now() >= busyUntil) nextJob(); return; } // xong động tác (≈ 1 s) mới sang việc kế
    const p = host.me(), d = p ? Math.hypot(p.x - job.tx, p.z - job.tz) : 99;
    if (d <= 0.7 || (job.mark && p && Math.hypot(p.x - job.mark[0], p.z - job.mark[1]) <= NEAR)) return arrive();
    if (performance.now() - job.at > 20000) cancelAll('Chưa tới được chỗ đó, bấm lại nhé');
  }

  // ---------- Động tác nhân vật + đồ cầm tay (ui-v2/20 gieo, 21 tưới, 22 bón, 23 thu, 17 dọn; bản hộ 13, 18, 19 thêm huy hiệu "🤝 giúp …" + cọc tên chủ sáng viền) ----------
  const PM = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6 });
  const PROPS = (() => { const g = (...ms) => { const o = new THREE.Group(); o.add(...ms); o.visible = false; return o; }, mk = (geo, hex, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, PM(hex)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); return m; };
    return {
      can: (() => { const o = g(mk(new THREE.CylinderGeometry(0.15, 0.17, 0.26, 12), '#4fa3d9', 0, 0, 0), mk(new THREE.CylinderGeometry(0.022, 0.034, 0.36, 6), '#3a8cc4', 0, 0.06, 0.24, Math.PI / 2.4), mk(new THREE.CylinderGeometry(0.05, 0.035, 0.05, 8), '#2f7fb0', 0, 0.12, 0.41, Math.PI / 2.4), mk(new THREE.TorusGeometry(0.1, 0.018, 6, 12, Math.PI), '#2f7fb0', 0, 0.12, -0.04)); o.position.set(0.24, 1.0, 0.36); return o; })(), // bình tưới to, gắn trước ngực (hai tay ôm), vòi hướng +z
      sack: g(mk(new THREE.BoxGeometry(0.24, 0.3, 0.16), '#b98452', 0, -0.36, 0.08), mk(new THREE.BoxGeometry(0.25, 0.04, 0.17), '#7a4f2c', 0, -0.22, 0.08)),
      seeds: g(mk(new THREE.BoxGeometry(0.14, 0.18, 0.08), '#f0d39a', 0, -0.34, 0.07), mk(new THREE.BoxGeometry(0.15, 0.04, 0.09), '#6fbf4a', 0, -0.25, 0.07)),
      broom: (() => { const o = g(mk(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6), '#c9a46a', 0, -0.25, 0.14, 0.25)); for (let k = 0; k < 9; k++) o.add(mk(new THREE.BoxGeometry(0.03, 0.34, 0.02), k % 2 ? '#d9b660' : '#c9a650', -0.16 + k * 0.04, -0.95, 0.31, 0.25, (k - 4) * 0.06)); o.add(mk(new THREE.BoxGeometry(0.36, 0.06, 0.06), '#8a5a2b', 0, -0.8, 0.27, 0.25)); return o; })(), // chổi tre to (dọn giùm)
      hoe: g(mk(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), '#9a6a3e', 0, -0.3, 0.12, 0.25), mk(new THREE.BoxGeometry(0.16, 0.05, 0.2), '#9aa3ad', 0, -0.78, 0.25)),
      basket: g(mk(new THREE.CylinderGeometry(0.17, 0.13, 0.26, 10, 1, true), '#d9ad73', 0, 0.42, -0.24), mk(new THREE.CircleGeometry(0.13, 10).rotateX(Math.PI / 2), '#a8753f', 0, 0.3, -0.24)),
    }; })();
  const POSE = { plant: ['farmSow', 'seeds', 'armL'], water: ['farmWater', 'can', 'root'], fert: ['farmFert', 'sack', 'armL'], harvest: ['farmPick', 'basket', 'spine'], clear: ['farmHoe', 'hoe', 'armR'], hwater: ['farmWater', 'can', 'root'], pick: ['farmPick', 'basket', 'spine'], clean: ['farmHoe', 'broom', 'armR'], pest: ['farmPick', null, null] }; // bắt sâu: cúi nhặt (cùng dáng ngồi xổm của thu, tay không)
  function canTilt() { const P = PROPS.can, u = Math.min(1, (performance.now() - P.userData.t0) / P.userData.ms), on = u < 0.22 ? u / 0.22 : u > 0.8 ? (1 - u) / 0.2 : 1, tilt = u > 0.25 && u < 0.8 ? 1 : Math.max(0, Math.min(1, u < 0.5 ? (u - 0.2) / 0.05 : (0.85 - u) / 0.05)); P.rotation.x = (40 * Math.PI / 180) * tilt; P.position.y = 0.85 + 0.15 * on; if (P.visible && u < 1) requestAnimationFrame(canTilt); host.dirty?.(); }
  function doPose(kind, x, z, ms = 1000) {
    const ch = host.meChar?.(), [key, prop, bone] = POSE[kind] || [];
    if (!ch || !key) return;
    host.actPose?.(key, ms, x, z);
    if (!prop) return;
    const P = PROPS[prop], at = bone === 'spine' ? ch.spine : bone === 'root' ? ch.root : ch[bone].el;
    if (prop === 'can') { P.userData.t0 = performance.now(); P.userData.ms = ms; canTilt(); } // bình giữ hai tay trước ngực, nghiêng theo thời gian
    if (P.parent !== at) at.add(P); P.visible = true; clearTimeout(P.hideT); P.hideT = setTimeout(() => { P.visible = false; host.dirty?.(); }, ms);
  }
  // Huy hiệu "🤝 giúp <tên>" trên đầu + vòng sáng quanh cọc tên chủ ruộng (bản hộ, ảnh 13 / 18 / 19)
  const badge = el('div', 'nt-badge'); badge.hidden = true; document.body.appendChild(badge);
  const glow = (() => { const o = new THREE.Shape(), w = SW / 2 + 0.12, h = SH / 2 + 0.12, iw = SW / 2 + 0.01, ih = SH / 2 + 0.01; o.moveTo(-w, -h); o.lineTo(w, -h); o.lineTo(w, h); o.lineTo(-w, h); o.lineTo(-w, -h); const hole = new THREE.Path(); hole.moveTo(-iw, -ih); hole.lineTo(-iw, ih); hole.lineTo(iw, ih); hole.lineTo(iw, -ih); hole.lineTo(-iw, -ih); o.holes.push(hole);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(o).rotateY(FACE), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })); m.visible = false; m.renderOrder = 2; return m; })(); root.add(glow); // viền phát sáng ôm khung biển tên chủ, nhấp nháy nhẹ
  let helpUntil = 0;
  function helpOn(n, who, ms) { const [px, pz] = postXZ(BOX[n]); glow.position.set(px + 0.08, SY, pz + 0.08); glow.visible = true; badge.textContent = `🤝 giúp ${who}`; badge.hidden = false; helpUntil = performance.now() + ms; host.dirty?.(); }
  // Cọc tên nằm giữa camera và nhân vật mình (chồng nhau trên màn, gần camera hơn) thì mờ 50 %.
  const _v = new THREE.Vector3(), _w = new THREE.Vector3();
  function fadeSigns() {
    const p = host.me(); if (!p) return; let dirty = false;
    _w.set(p.x, 1.0, p.z).project(camera); const pd = camera.position.distanceTo(_v.set(p.x, 1, p.z));
    const col = plotSignGeo.attributes.color;
    for (let n = 1; n <= PLOTS; n++) {
      const [px, pz] = postXZ(BOX[n]); _v.set(px, SY - 0.2, pz); const sd = camera.position.distanceTo(_v); _v.project(camera);
      const over = Math.abs(_v.x - _w.x) < 0.09 / Math.max(0.3, camera.zoom) && Math.abs(_v.y - _w.y) < 0.12 / Math.max(0.3, camera.zoom) && sd < pd;
      const a = over ? 0.5 : 1; if (signFade[n - 1] === a) continue; signFade[n - 1] = a; dirty = true;
      for (let v = (n - 1) * 4; v < n * 4; v++) col.setW(v, a);
    }
    if (dirty) { col.needsUpdate = true; host.dirty?.(); }
  }
  // Giếng mờ 35 % khi che sạp Chợ phiên (nhân vật đứng gần sạp hoặc con trỏ trên sạp, ≈ 0,2 s); đang mờ thì không chặn cú bấm (vùng bấm giếng tắt).
  // Trạm Rô-bốt: đèn ăng-ten nháy 1 s (vàng: chưa thuê · xanh lá: đang thuê), rô-bốt cạnh cửa ẩn khi đang thuê, tay vẫy chậm (≤ 12 lần vẽ / giây, chỉ khi trong khu).
  const WIN = () => String(me?.cfg?.botName || 'Win'); // tên rô-bốt (chủ sản phẩm đổi được: cfg.botName từ Worker khi có, mặc định "Win")
  const dayText = (ms) => { const m = Math.max(0, Math.round(ms / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? `${d} ngày${h ? ` ${h} giờ` : ''}` : h ? `${h} giờ${m % 60 ? ` ${m % 60} phút` : ''}` : `${m % 60} phút`; };
  let botAt = 0, blinkOn = null, rentOn = null, wasNear = false, bubUntil = 0, rentAnimAt = -1e9, doorTxt = '';
  const winBub = el('div', 'nt-near g'); winBub.hidden = true; document.body.appendChild(winBub);
  function houseTick(tm) {
    const p = host.me(), pnow = performance.now(), want = inside && ((p && Math.hypot(p.x - SPOT.stall.x, p.z - SPOT.stall.z) < 3.4) || stallHover) ? 0.35 : 1;
    if (wellOp !== want) { wellOp = want < wellOp ? Math.max(want, wellOp - 0.11) : Math.min(want, wellOp + 0.11); const m = wellMesh.material; m.opacity = wellOp; m.transparent = wellOp < 1; m.depthWrite = wellOp >= 1; m.needsUpdate = true; HIT.well.visible = wellOp > 0.7; host.dirty?.(); }
    const rent = !!(me?.me?.robot && tm < me.me.robot.until), on = !inside || pnow % 1000 < 500; // ngoài khu: đèn đứng yên, không vẽ lại
    if (rentOn === true && !rent && me) toast(`🤖 ${WIN()} đã về Trạm · thuê lại ở 🤖 Trạm Rô-bốt`); // hết giờ thuê
    if (rent !== rentOn || on !== blinkOn) { rentOn = rent; blinkOn = on; const c = rent ? '#4ade80' : '#ffd23f'; robLight.material.color.set(c); robLight.material.emissive.set(c); robLight.material.emissiveIntensity = on ? 1.6 : 0.25; host.dirty?.(); }
    // biển cửa khi mình đang thuê
    const dt = rent ? `còn ${dayText(me.me.robot.until - tm)}` : ''; if (dt !== doorTxt) { doorTxt = dt; if (dt) slot(19, `${WIN()} đang ra ruộng`, dt, '#dff4f3'); doorSign.visible = !!dt; host.dirty?.(); }
    // Win ở Trạm: vừa thuê thì nhảy (0,6 s) rồi chạy ra lối chính 2 m, thu nhỏ dần (1,5 s); đang thuê thì ẩn
    const ra = pnow - rentAnimAt, anim = ra < 2100;
    stWin.g.visible = anim || !rent;
    if (!stWin.g.visible || !inside || pnow - botAt < 80) { winBub.hidden = true; if (!inside) winTick(tm, pnow, 1000); else winTick(tm, pnow, 83); return; }
    botAt = pnow;
    if (anim) {
      const jump = ra < 600, k = jump ? 0 : (ra - 600) / 1500;
      stWin.g.position.set(ST0.x, jump ? Math.sin((ra / 600) * Math.PI) * 0.15 : 0, ST0.z - 2 * k); stWin.g.rotation.y = jump ? ST0.ry : Math.PI; stWin.g.scale.setScalar(1 - Math.max(0, k - 0.6) * 2.2);
      stWin.set({ eyes: 'smile', lamp: 'green', dots: 0, wave: jump, lean: jump ? 0 : 0.14, t: pnow }); winBub.hidden = true;
    } else {
      stWin.g.scale.setScalar(1);
      const d = p ? Math.hypot(p.x - ST0.x, p.z - ST0.z) : 99, near = d < 4, goal = near ? Math.atan2(p.x - ST0.x, p.z - ST0.z) : ST0.ry;
      let dr = goal - stWin.g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); stWin.g.rotation.y += dr * 0.3; // quay mượt ≈ 0,4 s
      stWin.g.position.set(ST0.x, 0.01 + Math.sin(pnow / 318) * 0.01, ST0.z); // nhún 2 cm, chu kỳ 2 s
      stWin.set({ eyes: near ? 'smile' : pnow % 3600 < 160 ? 'squint' : 'round', lamp: 'yellow', dots: 0, wave: near, t: pnow });
      if (near && !wasNear) bubUntil = pnow + 2600; wasNear = near; // bong bóng một lần mỗi lần tới gần
      if (pnow < bubUntil) { const q2 = screenOf(ST0.x, 1.3, ST0.z); winBub.textContent = `Thuê ${WIN()} làm ruộng nhé!`; winBub.style.left = `${q2.x}px`; winBub.style.top = `${q2.y}px`; winBub.hidden = false; } else winBub.hidden = true;
    }
    host.dirty?.();
    winTick(tm, pnow, 83);
  }
  // 🤖 Win trên ruộng đang thuê: đi từng luống mở theo thứ tự (1,2 m/s trên lối, dừng 3 s), làm đúng việc của luống: đang lớn = tưới (mắt nheo, tia nước)
  // chín = giơ giỏ (mắt cười, "+N" vàng), trống = đứng nhìn (Win không gieo), đất chờ bón lót = cúi rắc phân nâu. Chỉ là hoạt ảnh ở máy người xem, tính từ /farm sẵn có
  // ngực 3 chấm = số ngày thuê còn lại; bi ăng-ten xanh nháy 1 s. Không request, không relay, không Convex. Trong khu ≤ 12 lần / giây, ngoài khu 1 lần / giây.
  const fieldWins = new Map(), winBodies = [], winDwell = {}; let winAt = 0;
  function winTick(tm, pnow, every) {
    if (pnow - winAt < every) return; winAt = pnow;
    const live = new Set();
    for (let n = 1; n <= PLOTS; n++) {
      const rob = robOf(n); if (!rob || tm < rob[0] || tm >= rob[1]) continue;
      const P = BOX[n], beds = bedsOf(n, tm), S = [];
      for (let i = 0; i < BEDS; i++) if (beds[i]?.o) { const [bx, bz] = bedXZ(n, i); S.push([i, bx, bz + (bz > P.cz ? -0.9 : 0.9), bx, bz]); }
      if (!S.length) continue; live.add(n);
      let b = fieldWins.get(n); if (!b) { b = makeWin(); root.add(b.g); fieldWins.set(n, b); b.body.userData.plot = n; winBodies.push(b.body); }
      let total = 0; const seg = S.map((s, k) => { const pv = S[(k + S.length - 1) % S.length], d = Math.max(0.01, Math.hypot(s[1] - pv[1], s[2] - pv[2]) / 1.2); total += d + 3; return d; });
      let ph = (tm / 1000 + n * 7.3) % total, k = 0; while (k < S.length - 1 && ph > seg[k] + 3) { ph -= seg[k] + 3; k++; }
      const s = S[k], pv = S[(k + S.length - 1) % S.length], moving = ph < seg[k], f = moving ? ph / seg[k] : 1, x = pv[1] + (s[1] - pv[1]) * f, z = pv[2] + (s[2] - pv[2]) * f;
      b.g.position.set(x, 0, z); b.g.rotation.y = moving ? Math.atan2(s[1] - pv[1], s[2] - pv[2]) : Math.atan2(s[3] - x, s[4] - z);
      const o = { eyes: 'round', lamp: inside && pnow % 1000 >= 500 ? 'off' : 'green', dots: Math.min(3, Math.ceil((rob[1] - tm) / F.DAY)), t: pnow };
      if (moving) o.lean = 0.14;
      else {
        const bed = beds[s[0]] || F.emptyBed(1), st = F.stageOf(bed, tm, rob).st, key = `${k}:${Math.floor(tm / 1000 / total)}`, first = winDwell[n] !== key; winDwell[n] = key;
        if (['seed', 'sprout', 'grow'].includes(st)) { if (F.isMerit(bed.c)) { /* Cây Công Đức: Win không tưới */ } else { const wa = winWaterAt(bed, tm, rob); if (wa != null && tm - wa < total * 1000) Object.assign(o, { eyes: 'squint', lean: 0.22, drops: true, dropColor: '#7dd3fc' }); } } // CS-20261114-05: chỉ tưới ở lần dừng đầu sau khi đất khô (luật Worker: khô mới tưới, ẩm 18 giờ); đất ẩm hoặc thiếu w thì đứng nhìn
        else if (['ripe', 'wilt', 'mush'].includes(st) && !F.isMerit(bed.c)) { Object.assign(o, { eyes: 'smile', basket: 'up' }); const c = F.CROPS[bed.c]; if (first && inside && c) floatAt(s[3], s[4], `+${Math.max(1, Math.round(c.pts * R.robotRate))}`, '#eab308', 1200); }
        else if (st === 'needfert') Object.assign(o, { eyes: 'squint', lean: 0.25, drops: true, dropColor: '#8b5a2b' }); // bón lót (Worker chỉ bón khi chủ đủ phân)
      }
      b.set(o);
    }
    for (const [n, b] of fieldWins) if (!live.has(n)) { root.remove(b.g); b.dispose(); fieldWins.delete(n); winBodies.splice(winBodies.indexOf(b.body), 1); }
    if (live.size || fieldWins.size) host.dirty?.();
  }
  function helpTick() {
    if (badge.hidden) return;
    if (performance.now() > helpUntil) { badge.hidden = true; glow.visible = false; host.dirty?.(); return; }
    const p = host.me(); if (!p) return; const q2 = screenOf(p.x, 2.35, p.z); badge.style.left = `${q2.x}px`; badge.style.top = `${q2.y}px`;
    const k2 = 0.5 + 0.5 * Math.sin(performance.now() / 140); glow.material.opacity = 0.55 + 0.45 * k2; glow.material.color.setHSL(0.13, 1, 0.55 + 0.15 * k2); glow.scale.setScalar(1 + 0.04 * k2);
  }


  // ---------- Bảng luống của mình (ui-v2/01): bấm luống → bảng nhỏ cạnh luống, 5 việc, mỗi việc 1 luống; bỏ thanh công cụ dưới ----------
  function openBed(i) {
    const b = myBeds()[i], t = now(), s0 = F.stageOf(b, t, rob0());
    if (s0.st === 'locked') return buyCell(i);
    tip.hidden = true;
    if (!b.c && s0.st === 'empty') return openSeeds(i); // đất trống mở thẳng khung "Gieo vào Luống N", không qua bảng luống
    if (F.isMerit(b.c)) return openMeritBed(i, b, s0, t);
    const n = myPlot(), [bx, bz] = bedXZ(n, i), inv = me.inv || {}, fert = F.poopHave(inv), c = b.c ? F.CROPS[b.c] : null;
    if (['mush', 'dead', 'hard', 'rest', 'needfert'].includes(s0.st)) return openFreshBed(i, b, s0, c, bx, bz, fert);
    const growing = ['seed', 'sprout', 'grow'].includes(s0.st), ripe = ['ripe', 'wilt', 'mush'].includes(s0.st);
    const wetTxt = s0.wet && s0.st !== 'dead' ? `💧 ẩm còn ${F.durText(wetLeft(s0, t, rob0()))}` : '🌵 đất khô', thirsty = growing && !s0.wet; // ẩm tính cả Win đang thuê
    const hm = (ms) => { const m = Math.max(0, Math.round(ms / 60_000)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }; // h:mm ("còn 3:20")
    const ripeTxt = c && s0.st === 'ripe' ? `${c.name} - Đã chín - tươi - còn ${hm(R.fresh - s0.age)}` : c && s0.st === 'wilt' ? `${c.name} - Héo - còn 50% - dập sau ${hm(R.wilt - s0.age)}` : c && s0.st === 'mush' ? `${c.name} - Dập - còn 30% - hư sau ${hm(R.dead - s0.age)}` : ''; // tươi 0–4 giờ (R.fresh) · héo 4–8 giờ 50 % (R.wilt) · dập 8–12 giờ 30 % · từ 12 giờ hư, tính từ mốc chín b.r
    const head = ripeTxt || (c ? `${c.emoji} ${c.name} · ${ST_TEXT[s0.st] || ''}` : s0.st === 'empty' ? 'đất trống' : ST_TEXT[s0.st] || '');
    const timers = growing && s0.wet && !!s0.eta; // ảnh 27: cây đang lớn, đất còn ẩm ⇒ hai đồng hồ "Chín sau" / "Tưới nước sau" (tới lúc đất khô), không nút Tưới
    const sub = timers ? (s0.pest ? '🐛 có sâu · lớn chậm' : '') : c ? [s0.pest ? '🐛 có sâu · lớn chậm' : '', growing && s0.eta ? `chín ${F.clockText(s0.eta, t)}` : '', wetTxt].filter(Boolean).join(' · ') : `${wetTxt} · chưa gieo gì`;
    const fresh = !!c && growing && !s0.b?.wa; // vừa gieo, chưa tưới lần nào sau gieo (wa = mốc tưới tăng tốc, gieo mới đặt 0)
    const A = [ // [khoá, biểu tượng, tên, dòng phụ, bấm được, màu]
      ['pest', '🐛', 'Bắt sâu', 'miễn phí · cây lớn lại bình thường', !!s0.pest, 'r'], // sâu khi đang lớn (thời gian chín còn lại × 1,5)
      ['water', '💧', thirsty ? 'Tưới ngay' : 'Tưới nước', !c ? 'chưa có cây' : s0.st === 'dead' ? 'cây đã chết' : can.n <= 0 ? 'không đủ nước · ra giếng múc (Space)' : s0.wet && fresh ? 'vừa gieo · tưới luôn cho hạt nảy mầm' : s0.wet ? `đất còn ẩm ${F.durText(wetLeft(s0, t, rob0()))}` : `bình ${can.n}/${R.canSize} lượt`, F.waterShown(b, s0) && can.n > 0, 'b', F.waterShown(b, s0) && can.n <= 0], // đất khô hoặc mới gieo (chưa tưới lần nào) thì luôn có nút; bình hết thì đi múc giếng trước
      ['fert', POOP, 'Bón phân', fert < R.fertCost ? (host.petRest?.() ? 'không đủ phân pet · đang tạm gác xẻng, mua phân ở Chợ làng' : `không đủ phân pet · cần ${R.fertCost}, có ${fert}`) : growing || s0.st === 'needfert' ? `−${R.fertCost} phân pet · còn ${fert}` : 'gieo hạt trước đã', fert >= R.fertCost && (growing || s0.st === 'needfert'), 'y', fert < R.fertCost && (growing || s0.st === 'needfert')], // bón = 3 phân pet
      ['harvest', '🧺', 'Thu hoạch', ripe ? (s0.st === 'ripe' ? 'chín · thu ngay giữ ★' : `còn ${s0.st === 'wilt' ? 50 : 30}% · thu ngay`) : growing && s0.eta ? `chín sau ${F.durText(s0.eta - t)}` : 'chưa có cây chín', ripe, 'o'],
      ['clear', '🧹', 'Dọn dẹp', s0.st === 'dead' ? 'cây hư · dọn đi' : s0.st === 'hard' ? 'đất chai · cuốc lại đất 1 🪷 · nghỉ 2 giờ' : c ? 'nhổ cây (mất cây)' : 'luống sạch, không cần dọn', !!c || s0.st === 'hard', 'w'],
    ];
    const { body, root, close } = openCard({ title: head, sub, tone: 'c', at: screenOf(bx, 0.4, bz) });
    watchAway(root, bx, bz);
    root.classList.add('bed');
    // chỉ hiện việc dùng được cho luống này (không hiện nút mờ): có cây thì ẩn Gieo, đất ẩm ẩn Tưới, chưa chín / trống ẩn Thu.
    const need = A.filter(([, , , , ok, , short]) => ok || short); // hết phân / hết nước vẫn hiện, nút xám ghi "không đủ …", bấm không làm gì // Aha 12/11: nút Dọn dẹp (nhổ cây) vẫn hiện cho mọi luống có cây
    const note = growing ? (s0.wet ? '' : '🌵 Đất khô · cây đứng lại') : !need.length ? 'Chưa cần làm gì' : ''; // ảnh 27: bỏ dòng "🌱 chín sau …" cuối bảng; kho-am: khô thì dòng đỏ nâu + nút to "💧 Tưới ngay"
    if (timers) { // đồng hồ đếm ngược trong đầu bảng, cập nhật mỗi giây tới khi bảng đóng
      const hd = root.querySelector('header'), cd = el('div', 'nt-cd', '<div>Chín sau: <b data-cd="eta"></b></div><div>Tưới nước sau: <b data-cd="dry"></b></div>'); hd.appendChild(cd);
      const tickCd = () => { if (!root.isConnected) return clearInterval(iv); const tt = now(); cd.querySelector('[data-cd=eta]').textContent = F.durText(Math.max(0, s0.eta - tt)); cd.querySelector('[data-cd=dry]').textContent = F.durText(wetLeft(s0, tt, rob0())); };
      const iv = setInterval(tickCd, 1000); tickCd();
    }
    body.innerHTML = need.map(([k, ic, nm, sb, ok, cl]) => `<button class="nt-act ${cl}${k === 'water' && thirsty && ok ? ' now' : ''}" ${ok ? `data-k="${k}"` : 'disabled'}><em>${ic}</em><span><b>${nm}</b>${esc(sb)}</span></button>`).join('') + (note ? `<div class="nt-help-n big${thirsty ? ' dry' : ''}">${esc(note)}</div>` : '');
    body.querySelectorAll('[data-k]').forEach((btn) => { btn.onclick = () => {
      const k = btn.dataset.k;
      close(); goBed(i, () => { tool = k; useTool(i); });
    }; });
  }
  // 🟤 Thẻ luống theo độ tươi (do-tuoi ảnh 48): Dập (Thu ngay · 30 %, đếm tới THỐI) → Hư (⛏ Cuốc lại đất) → Đất nghỉ (đếm ngược) → Sẵn sàng (bón lót).
  // Chỉ client, luật như cũ: "Cuốc lại đất" luống hư = dọn + cày trong MỘT lần gửi (Worker: clear → đất chai → plow 1 🪷, nghỉ R.restDeadMs); đất chai sót lại chỉ cày.
  function openFreshBed(i, b, s0, c, bx, bz, fert) {
    const st = s0.st, nm = c ? `${c.emoji} ${c.name}` : '🟫 Luống', rest = R.restDeadMs / F.HOUR, bal = Number(me.balance ?? Infinity), poor = bal < R.plowCost; // ví thiếu 🪷: nút cuốc xám (Worker trả 409 'money' cho cả lượt)
    const tillSub = poor ? `cần ${R.plowCost} 🪷 · ví còn ${num(bal)} 🪷` : `${R.plowCost} 🪷 · đất nghỉ ${rest} giờ`;
    const V = {
      mush: [`${nm} · DẬP`, 'fr-mush', ['o', '🟤 Dập · thu được 30 %'], ['', '⏱ còn <b data-cd="rot"></b> nữa là THỐI'], ['', 'Thu ngay kẻo hư hẳn'], ['harvest', '🧺', 'Thu ngay · 30 %', 'thu ngay kẻo thối', 'y'], 'bạn bè vẫn hái giùm được'],
      dead: [`${nm} · HƯ`, 'fr-rot', ['r', '🦠 Đã thối · không thu được'], ['', 'Cuốc lại đất để trồng mới'], ['', `Đất phải nghỉ ${rest} giờ sau khi cuốc`], ['till', '⛏', 'Cuốc lại đất', tillSub, 'br'], 'chỉ chủ ruộng cuốc được'],
      hard: ['🟫 Đất chai', 'fr-rot', ['r', '🪨 Đất chai sau cây hư'], ['', 'Cuốc lại đất để trồng mới'], ['', `Đất phải nghỉ ${rest} giờ sau khi cuốc`], ['till', '⛏', 'Cuốc lại đất', tillSub, 'br'], 'chỉ chủ ruộng cuốc được'],
      rest: ['🟫 Đất đang nghỉ', 'fr-rest', ['b', '⏳ Nghỉ còn <b data-cd="rest"></b>'], ['', `Gieo được lúc ${F.clockText(b.ru, now())}`], ['', `Đất cuốc lại nghỉ ${rest} giờ`], null, ''],
      needfert: ['🟫 Đất sẵn sàng', 'fr-ready', ['g', '✅ Nghỉ xong'], ['', 'Bón lót rồi gieo như thường'], ['', ''], ['fert', POOP, 'Bón lót', fert < R.fertCost ? `không đủ phân pet · cần ${R.fertCost}, có ${fert}` : `−${R.fertCost} phân pet · còn ${fert}`, 'y'], ''],
    }[st];
    const [title, tone, l1, l2, l3, btn, foot] = V, short = (btn?.[0] === 'fert' && fert < R.fertCost) || (btn?.[0] === 'till' && poor);
    const { body, root, close } = openCard({ title, tone: `c ${tone}`, at: screenOf(bx, 0.4, bz) });
    watchAway(root, bx, bz); root.classList.add('bed');
    body.innerHTML = `<div class="nt-frl">${[l1, l2, l3].filter((l) => l[1]).map(([cl, h]) => `<p class="${cl}">${h}</p>`).join('')}</div>`
      + (btn ? `<button class="nt-act ${btn[4]}" ${short ? 'disabled' : `data-k="${btn[0]}"`}><em>${btn[1]}</em><span><b>${btn[2]}</b>${esc(btn[3])}</span></button>` : '')
      + (foot ? `<div class="nt-help-n">${esc(foot)}</div>` : '');
    const cdRot = body.querySelector('[data-cd=rot]'), cdRest = body.querySelector('[data-cd=rest]');
    if (cdRot || cdRest) { // đếm mỗi giây tới khi bảng đóng (tuổi tính từ mốc chín đã settle: s0.age lúc mở + thời gian trôi)
      const t0 = now(), tick = () => { if (!root.isConnected) return clearInterval(iv); const tt = now(); if (cdRot) cdRot.textContent = F.durText(R.dead - (s0.age || 0) - (tt - t0)); if (cdRest) cdRest.textContent = F.durText(b.ru - tt); };
      const iv = setInterval(tick, 1000); tick();
    }
    body.querySelector('[data-k]')?.addEventListener('click', (e) => { const k = e.currentTarget.dataset.k; close(); goBed(i, () => { tool = k; useTool(i); }); });
  }
  // 🌟 Bảng luống Cây Công Đức (thiết kế 3.1–3.3): chỉ Bắt sâu (khi có) và Thu hoạch (khi chín); không tưới / bón / nhổ.
  function openMeritBed(i, b, s0, t) {
    const n = myPlot(), [bx, bz] = bedXZ(n, i), ripe = s0.st === 'ripe';
    const sub = ripe ? `🪷 ${num(s0.merit)} · thu ngay` : [s0.pest ? '🐛 có sâu · chín chậm một nửa' : '', s0.eta ? `chín ${F.clockText(s0.eta, t)} (sau ${F.durText(s0.eta - t)})` : ''].filter(Boolean).join(' · ');
    const A = [['pest', '🐛', 'Bắt sâu', 'miễn phí · cây lớn lại bình thường', !!s0.pest, 'r'], ['harvest', '🪷', 'Thu hoạch', ripe ? `+${num(s0.merit)} 🪷 vào ví · 0 XP` : 'chưa chín', ripe, 'o']].filter((a) => a[4]);
    const { body, root, close } = openCard({ title: `🌟 Cây Công Đức · ${num(s0.merit)} 🪷`, sub, tone: 'c', at: screenOf(bx, 0.4, bz) });
    watchAway(root, bx, bz); root.classList.add('bed');
    body.innerHTML = A.map(([k, ic, nm, sb, , cl]) => `<button class="nt-act ${cl}" data-k="${k}"><em>${ic}</em><span><b>${nm}</b>${esc(sb)}</span></button>`).join('') + `<div class="nt-help-n${A.length ? '' : ' big'}">${A.length ? 'Không cần tưới, không héo, không chết' : 'Đang lớn · không cần tưới, không bón'}</div>`;
    body.querySelectorAll('[data-k]').forEach((btn) => { btn.onclick = () => { const k = btn.dataset.k; close(); goBed(i, () => { tool = k; useTool(i); }); }; });
  }
  // 🎁 Bảng Quà lên cấp: chunk lười src/farm/lvgift.js (thiết kế qua-len-cap), mở khi bấm cụm "Cấp + thanh XP" trên HUD.
  function openGifts() {
    import('./lvgift.js').then(({ openLvGift }) => openLvGift({ me: () => me, post, after: () => renderHud(), seeds: () => { const k = myBeds().findIndex((b) => b.o && !b.c && !b.s); if (k < 0) return toast(myPlot() ? 'Chưa có luống trống · thu hoạch hoặc dọn một luống trước' : 'Bạn chưa có ruộng'); closeCard(); openSeeds(k); } })).catch(() => toast('Mạng chập chờn, thử lại nhé'));
  }
  // Khung "🌱 Gieo vào Luống N": bấm đất trống mở thẳng; bấm một thẻ còn hạt = gieo ngay (không nút Gieo, không nhấn đúp); không có giá.
  // Thẻ: "có N" / "hết hạt", emoji, tên, số giờ, "chín hh:mm". Hạt vừa gieo lần trước đứng đầu lưới. Khung vừa khung nhìn, nằm trên Dock, lưới cuộn bên trong.
  let lastSown = '';
  function openSeeds(i) {
    const n = myPlot(), [bx, bz] = bedXZ(n, i), t = now(), inv = me.inv || {}, at = screenOf(bx, 0.4, bz);
    let list = Object.entries(F.CROPS).filter(([id]) => F.cropInSeason(id, t));
    if (lastSown) list = [...list.filter(([id]) => id === lastSown), ...list.filter(([id]) => id !== lastSown)];
    const merits = Object.entries(F.MERIT).filter(([id]) => inv[`s:${id}`] > 0); // ✨ Hạt Công Đức trong kho: nhóm riêng đầu bảng, viền vàng (thiết kế 3.1)
    const any = merits.length || list.some(([id]) => inv[`s:${id}`] > 0);
    const { body, root, close } = openCard({ title: `🌱 Gieo vào Luống ${i + 1}`, tone: 'c', at });
    root.classList.add('nt-seedpick'); watchAway(root, bx, bz);
    root.querySelector('header').insertAdjacentHTML('beforeend', '<button class="shop" data-a="shop" title="Mua hạt ở Chợ phiên">🛒 Cửa hàng</button>');
    body.innerHTML = `<div class="nt-seedgrid">${merits.length ? `<div class="nt-sdhd">✨ Hạt Công Đức</div>${merits.map(([id, x]) => `<button class="nt-sd cd" data-c="${id}" title="Gieo Hạt Công Đức · thu ${num(x.pay)} 🪷"><i>có ${inv[`s:${id}`]}</i><em>🌟</em><b>${num(x.pay)} 🪷</b><small>chín 12 giờ · mọi mùa</small></button>`).join('')}<div class="nt-sdhd">🌱 Hạt thường</div>` : ''}${list.map(([id, x]) => { const have = inv[`s:${id}`] || 0;
      return `<button class="nt-sd${have ? '' : ' off'}" data-c="${id}" title="${have ? `Gieo ${esc(x.name)}` : 'Hết hạt · mua ở Chợ phiên'}"><i>${have ? `có ${have}` : 'hết hạt'}</i><em>${x.emoji}</em><b>${esc(x.name)}</b><small>thu hoạch - ${x.h} giờ</small></button>`; }).join('')}</div>
      <div class="nt-sdfoot">${any ? '👆 Bấm một loại hạt để gieo ngay' : 'hết hạt · <a href="#" data-a="shop">🛒 Mua ở Chợ làng</a>'}</div>`;
    let sown = false; // một lần mở khung = tối đa một lệnh gieo
    body.querySelectorAll('[data-c]').forEach((x) => { x.onclick = () => {
      const id = x.dataset.c;
      if (!(inv[`s:${id}`] > 0)) { close(); return openShop('stall', 'buy'); } // thẻ hết hạt: mở Chợ phiên cột Mua, không gieo
      if (sown) return; sown = true; seed = id; lastSown = id; close();
      goBed(i, () => { tool = 'plant'; useTool(i); });
    }; });
    root.querySelectorAll('[data-a=shop]').forEach((x) => { x.onclick = (e) => { e.preventDefault(); close(); openShop('stall', 'buy'); }; }); // nút 🛒 Cửa hàng + "Mua ở Chợ làng": mở Chợ phiên, cột Mua hạt
    // Vị trí: lệch trái luống (thiếu chỗ thì bên phải); đáy không vượt mép trên Dock (đo thật, chừa 12 px), đỉnh ≥ 88 px; vẫn cao quá thì lưới cuộn.
    const W = Math.min(460, innerWidth - 16), dock = document.getElementById('mebar'), dr = dock && !dock.hidden ? dock.getBoundingClientRect() : null;
    const bottom = dr && dr.height ? dr.top - 12 : innerHeight - 12;
    root.style.width = `${W}px`;
    let left = at.x - W - 30; if (left < 8) left = Math.min(innerWidth - W - 8, at.x + 30);
    root.style.left = `${Math.max(8, left)}px`; root.style.top = '88px'; root.style.maxHeight = `${Math.max(260, bottom - 88)}px`;
    const h = root.offsetHeight, top = Math.max(88, Math.min(at.y - h / 2, bottom - h));
    root.style.top = `${top}px`; root.style.maxHeight = `${Math.max(260, bottom - top)}px`;
  }

  // ---------- Sổ nông trại (Tab): 🏆 Xếp hạng · 🧺 Chợ & Tiệm · 📬 Tin (bỏ tab Rô-bốt, Cài đặt) ----------
  let bookTab = 'rank';
  async function openBook(tab = bookTab) {
    bookTab = ['rank', 'trade', 'inbox'].includes(tab) ? tab : 'rank';
    const { body } = openCard({ title: '📖 Sổ nông trại', sub: myPlot() ? `Ruộng ${myPlot()} · ${VILLAGE[BOX[myPlot()].south ? 1 : 0].slice(3)}` : 'Chưa có ruộng', mid: true });
    const tabs = [['rank', '🏆 Xếp hạng'], ['trade', '🧺 Chợ & Tiệm'], ['inbox', '📬 Tin']];
    const head = `<div class="nt-tabs">${tabs.map(([k, v]) => `<button data-tab="${k}" class="${k === bookTab ? 'on' : ''}">${v}</button>`).join('')}</div>`;
    const wire = () => body.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => openBook(b.dataset.tab); });
    body.innerHTML = `${head}<div data-p>…</div>`; wire();
    const pane = body.querySelector('[data-p]');
    if (bookTab === 'rank') rankPane(pane, 'week');
    else if (bookTab === 'trade') tradePane(pane);
    else inboxPane(pane);
  }
  // Tab "🧺 Chợ & Tiệm": mua bán từ xa, 2 nút mở đúng hai khung như khi bấm nhà (chủ sản phẩm không phản đối nên giữ).
  function tradePane(pane) {
    pane.innerHTML = `<div class="nt-trade"><button data-o="stall"><em>🛒</em><span><b>Chợ phiên</b>Mua và bán: nông sản, hạt giống, phân pet</span></button><button data-o="shop" class="g"><em>🛠️</em><span><b>Tiệm Nông Cụ</b>Dụng cụ</span></button></div>
      <div class="nt-help-n">Mua bán từ xa ở đây, hoặc đi tới sạp / tiệm ở quảng trường rồi bấm Space. Thuê rô-bốt ở 🤖 Trạm Rô-bốt.</div>`;
    pane.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => openShop(b.dataset.o); });
  }
  const rankCache = {};
  async function rankPane(pane, k) {
    const c = rankCache[k];
    let d = c && Date.now() - c.at < 300_000 ? c.d : null; // Worker cache 5 phút; máy xin ≤ 1 lần / 5 phút mỗi bảng
    if (!d) { try { d = await call('GET', `/farm/rank?k=${k}`); rankCache[k] = { at: Date.now(), d }; } catch (e) { pane.textContent = errText(e); return; } }
    const close = new Date(d.closeAt).toLocaleString('vi-VN', { weekday: 'long', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
    pane.innerHTML = `<div class="nt-tabs"><button data-k="week" class="${k === 'week' ? 'on' : ''}">Tuần này</button><button data-k="season" class="${k === 'season' ? 'on' : ''}">Mùa ${F.SEASONS[F.seasonOf(now())].name}</button></div>
      ${d.top.length ? d.top.slice(0, 20).map((r) => `<div class="nt-row" style="${r.me ? 'background:#fff1c2' : ''}"><b style="width:28px">${['🥇', '🥈', '🥉'][r.rank - 1] || r.rank}</b><div class="f">${esc(r.name)} <small>cấp ${r.lv} · ${r.n} lần thu · ${r.s3} ★★★</small></div><b>${num(r.pts)}</b></div>`).join('') : '<div class="nt-row">Chưa ai thu hoạch kỳ này. Bạn là người đầu tiên?</div>'}
      <div class="nt-row" style="background:#fdf2f8;border-radius:10px;padding:8px"><div class="f">${d.me ? `Bạn hạng <b>${d.me.rank}</b> · ${num(d.me.pts)} điểm${d.me.above ? ` · còn ${num(d.me.above.gap)} điểm để vượt ${esc(d.me.above.name)}` : d.me.lead != null ? ` · hơn hạng 2: ${num(d.me.lead)} điểm` : ''}` : 'Bạn chưa có điểm kỳ này'}<br><small>Chốt ${esc(close)} · điểm = 1,5 × lãi × ★ (trần ${num(R.dayCap)} / ngày)</small></div></div>`;
    pane.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => rankPane(pane, b.dataset.k); });
  }
  // ---------- Ba nhà, ba khung: 🛒 Chợ phiên = mua và bán (Bán nông sản + phân pet · Mua hạt + phân pet) · 🛠️ Tiệm Nông Cụ = chỉ dụng cụ · 🤖 Trạm Rô-bốt = thuê rô-bốt ----------
  // Chợ làm lại: không giỏ; mỗi dòng / thẻ tự có nút chỉ ghi "Bán" / "Mua"; số lượng ở bộ đếm, tổng tiền là dòng nhỏ dưới bộ đếm.
  // Luật, giá (rules.js, bảng BA), route /farm/shop, sổ cái giữ nguyên; mỗi lần bấm gửi một món ("Bán hết" một request nhiều món).
  function openShop(kind, focus = '') { // focus 'buy': mở thẳng tab Mua của Chợ phiên
    const [title, sub, tone] = { stall: ['🛒 Chợ phiên', 'Mua và bán: nông sản, hạt giống, phân pet', ''], shop: ['🛠️ Tiệm Nông Cụ', 'Dụng cụ làm ruộng', 'g'], robot: ['🤖 Thuê Rô-bốt', `Trạm Rô-bốt · thuê ${R.robotHours} giờ`, 'b'] }[kind] || [];
    if (!title || !me) return;
    const { body, root } = openCard({ title, sub, tone, mid: true, wide: kind !== 'robot' });
    if (kind === 'robot') root.classList.add('nt-winc'); // bảng Thuê Win: ba trạng thái cùng cỡ cố định (thiết kế bản 2)
    if (kind === 'stall') root.classList.add('nt-fixed'); // (ảnh 39c): khung Chợ phiên cố định cỡ cho cả hai tab, chỉ lưới thẻ cuộn
    const pane = el('div'); body.appendChild(pane); if (kind === 'stall') pane.dataset.tab = focus === 'sell' ? 'sell' : 'buy'; // tab Mua đứng trước và mở mặc định (code chưa từng có luật "kho có hàng thì mở Bán")
    (kind === 'stall' ? stallPane : kind === 'shop' ? toolPane : robotPane)(pane);
  }
  // sau mỗi lần mua / bán thành công, số 🪷 (ô chợ + thanh trên + chip góc trên phải Vườn Pet) và số phân phải khớp ngay. Câu trả lời /farm/shop đã kèm ví + kho
  // nếu ví trong đó chưa đổi (đọc trễ) thì tạm cộng / trừ đúng số tiền, rồi đọc lại /farm/me một lần (1 request mỗi giao dịch) để chốt.
  async function afterTrade(pane, b0, delta, paint) {
    if (delta && me.balance === b0) { me.balance = b0 + delta; renderHud(); host.onBalance?.(me.balance); }
    if (pane.isConnected) paint(pane);
    await loadMe();
    if (pane.isConnected) paint(pane);
  }
  // Bộ đếm [− n +] (bấm vào số để gõ) + nút nhanh ×5 / ×10 (đặt số, không cộng dồn). o = { min, max, step, snap }.
  const qtyBox = (v, extra = '') => `<div class="nt-q3"><button class="q" data-d="-1">−</button><input data-q type="number" inputmode="numeric" value="${v}"><button class="q" data-d="1">+</button>${extra}</div>`;
  function wireQty(row, o, cb) {
    const inp = row.querySelector('[data-q]');
    const set = (v) => { v = Math.round(Number(v) || 0); if (o.snap && o.step > 1) v -= v % o.step; v = Math.max(o.min, Math.min(o.max, v)); inp.value = v; cb(v); };
    row.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => set(Number(inp.value) + Number(b.dataset.d) * o.step); });
    row.querySelectorAll('[data-set]').forEach((b) => { b.onclick = () => set(Number(b.dataset.set)); });
    inp.onchange = () => set(inp.value); inp.onfocus = () => inp.select();
    set(inp.value);
    return set;
  }
  const cropOf = (id) => F.CROPS[id] || F.RARE[id];
  // 🛒 Chợ phiên: MUA và BÁN đều gom giỏ, mỗi cột MỘT nút gửi cả giỏ trong MỘT request /farm/shop (Worker kiểm đủ cả giỏ rồi ghi một batch; một món thiếu thì từ chối cả giỏ).
  // Trái cột Bán (tím): dòng nông sản + phân pet, bộ đếm − n + ×5 ×10 (mặc định 0), "Bán hết" đưa cả kho vào giỏ; đáy "Giỏ: N món · nhận X 🪷" + "Bán giỏ này".
  // Phải cột Mua (xanh): thẻ phân pet (kho chung) + hạt đúng mùa, chỉ bộ đếm (không nút Mua từng thẻ); đáy "Giỏ: N món · trả X 🪷" + "Mua giỏ này", thiếu 🪷 thì nút xám + chữ đỏ "thiếu N 🪷".
  function stallPane(pane) {
    // 🎁 Chip "Cửa hàng đặc biệt": mốc cfg.specialShopAt (admin dời được), mặc định 20/11/2026 00:00 giờ VN; null / 0 thì ẩn. Đếm ngày → giờ → "sắp mở!"; tới mốc thành nút vàng "đang mở" (chưa có hàng).
    const spAt = me.cfg?.specialShopAt === undefined ? Date.UTC(2026, 10, 19, 17) : Number(me.cfg.specialShopAt) || 0, spLeft = spAt - now();
    const special = () => !spAt ? '' : `<button class="nt-special${spLeft <= 0 ? ' open' : ''}" data-sp>🎁 Cửa hàng đặc biệt · ${spLeft <= 0 ? 'đang mở' : spLeft >= F.DAY ? `trong <b>${Math.ceil(spLeft / F.DAY)}</b> ngày nữa` : spLeft >= F.HOUR ? `trong <b>${Math.ceil(spLeft / F.HOUR)}</b> giờ nữa` : '<b>sắp mở!</b>'}<span class="bub">Đang chuẩn bị hàng hiếm… quay lại sau nhé 👀</span></button>`;
    const tab = pane.dataset.tab === 'sell' ? 'sell' : 'buy'; // Bán / Mua là 2 tab, mỗi tab một giỏ riêng (đổi tab không xoá giỏ, không lẫn giỏ)
    const inv = me.inv || {}, mult = (me.cfg.sellMult || 1) * Math.min(2, Math.max(1, me.event?.sell || 1)), T = me.me.today;
    const sells = Object.entries(inv).filter(([k, n]) => k.startsWith('c:') && n > 0 && F.SELLABLE.has(k.slice(2)));
    const per = (k) => F.itemSellPrice(k.slice(2)) * mult, parts = (k) => Math.ceil(inv[k] / 10); // 🪷 / phần (1 phần = 10 trái; phần cuối có thể lẻ)
    const lang = (k, q) => Math.min(inv[k], q * 10);
    const PS = R.poopSellPer, poopN = inv.poop || 0, have = F.poopHave(inv), poopLeft = Math.max(0, (T.poopSellMax ?? R.poopSellDay) - (T.poopSell || 0));
    const poopMax = Math.min(poopN - (poopN % PS), poopLeft - (poopLeft % PS)), stock = me.stock?.poop || 0, off = stock <= 0;
    const t0 = now(), seeds = Object.entries(F.CROPS).filter(([id]) => F.cropInSeason(id, t0));
    // Thẻ theo mẫu chủ sản phẩm (13/11): "Đang có N" · icon · "Tên - giá công đức" · bộ đếm − n + · đường kẻ · dòng thông tin.
    const cd = (n) => `${Math.round(n * 10) / 10} 🪷`; // icon 🪷, không ghi chữ
    const row = (k, ic, head, info, have2) => `<div class="nt-it s" data-k="${k}"><i>Đang có ${have2}</i><em>${ic}</em><b>${head}</b><div class="nt-ctr">${qtyBox(0)}</div><hr><small class="inf">${info}</small></div>`;
    const seedCard = ([id, c]) => { const n = inv[`s:${id}`] || 0;
      return `<div class="nt-it m" data-k="s:${id}"><i>Đang có ${n}</i><em>${c.emoji}</em><b>${esc(c.name)} · ${cd(c.seed)}</b><div class="nt-ctr">${qtyBox(0)}</div><hr><small class="inf">${c.h} tiếng · ${cd(Math.floor(c.sell * mult))}</small></div>`; };
    pane.innerHTML = `<div class="nt-shop"><div class="nt-awn"><span>Chợ phiên · mở cả ngày</span><b>🪷 ${num(me.balance)}</b></div>
      <div class="nt-tabs nt-mtab"><button data-mt="buy" class="${tab === 'buy' ? 'on' : ''}">🛒 Mua</button><button data-mt="sell" class="${tab === 'sell' ? 'on' : ''}">🧺 Bán</button></div><div class="nt-cols one">
      <section class="sell"${tab === 'sell' ? '' : ' hidden'}><h3>🧺 Bán · nhận 🪷 <small>nông sản trong kho</small>${special()}</h3>
        ${sells.length || poopN ? `<div class="nt-basket top"><button class="nt-link" data-all>Bán hết</button><div><b data-ssum>Giỏ: 0 món · nhận 0 🪷</b></div><button class="nt-sellall go" data-sgo disabled>Bán giỏ này</button></div>
        <div class="nt-grid4">${sells.map(([k]) => { const c = cropOf(k.slice(2)); return row(k, c.emoji, `${esc(c.name)} · ${cd(per(k))}`, `${num(inv[k])} trái (1 phần = 10 trái)`, `${parts(k)} phần`); }).join('')}
        ${poopN ? row('poop', POOP, `Phân pet · ${PS} phân = 1 🪷`, poopMax < have ? `bán được ${poopMax} / ${have}` : 'phân tự dọn ở Vườn Pet', have) : ''}</div>`
        : '<div class="nt-empty">Kho chưa có nông sản. Thu hoạch xong quay lại đây nhé<br><button class="nt-btn" data-a="home">🏡 Về ruộng</button></div>'}
        ${poopN ? `<div class="nt-help-n">${POOP} Phân đã bán hôm nay ${num(T.poopSell || 0)} / ${num(T.poopSellMax ?? R.poopSellDay)} · chỉ phân tự dọn ở Vườn Pet mới bán được</div>` : ''}</section>
      <section class="buy"${tab === 'buy' ? '' : ' hidden'}><h3>🛒 Mua · trả 🪷 <small>hạt giống, phân pet · chọn số lượng vào giỏ</small>${special()}</h3>
        <div class="nt-basket b top"><div><b data-bsum>Giỏ: 0 món · trả 0 🪷</b><small data-bshort></small></div><button class="nt-buyall" data-bgo disabled>Mua giỏ này</button></div><div class="nt-grid4">
        <div class="nt-it m${off ? ' off' : ''}" data-k="fert"><i>Đang có ${have}</i><em>${POOP}</em><b>Phân pet · ${cd(R.poopBuyPrice)}</b>
          <div class="nt-ctr">${qtyBox(0)}</div><hr>
          <small class="inf">kho chợ: ${num(stock)} · bón 1 luống = ${R.fertCost} phân</small>${off ? '<span class="nt-out">Hết hàng · chờ người bán</span>' : ''}${!off && stock < R.fertCost ? `<small class="warn">còn ${stock} phân, chưa đủ 1 lần bón</small>` : ''}
          <button class="nt-chip" data-a="dung">🐾 Đi dọn phân pet</button></div>${seeds.map(seedCard).join('')}</div>
</section></div></div>`;
    pane.querySelectorAll('[data-sp]').forEach((b) => { b.onclick = () => { b.classList.add('show'); clearTimeout(b.t); b.t = setTimeout(() => b.classList.remove('show'), 2600); }; });
    pane.querySelectorAll('[data-mt]').forEach((b) => { b.onclick = () => { pane.dataset.tab = b.dataset.mt; pane.querySelectorAll('[data-mt]').forEach((x) => x.classList.toggle('on', x === b)); pane.querySelector('section.sell').hidden = b.dataset.mt !== 'sell'; pane.querySelector('section.buy').hidden = b.dataset.mt !== 'buy'; }; });
    // ----- giỏ bán -----
    const sbag = {}, setS = {};
    const sellSum = () => { let tenths = 0; for (const [k] of sells) if (sbag[k]) tenths += F.itemSellPrice(k.slice(2)) * lang(k, sbag[k]); return Math.floor((tenths * mult) / 10) + Math.floor((sbag.poop || 0) / PS); }; // như Worker: cộng cả giỏ rồi mới làm tròn
    const updS = () => { const n = Object.values(sbag).filter(Boolean).length, sum = sellSum(), sb = pane.querySelector('[data-ssum]'); if (!sb) return; sb.textContent = `Giỏ: ${n} món · nhận ${num(sum)} 🪷`; pane.querySelector('[data-sgo]').disabled = !n || !sum; };
    pane.querySelectorAll('.nt-it.s[data-k]').forEach((rw) => {
      const k = rw.dataset.k, isPoop = k === 'poop';
      const o = isPoop ? { min: 0, max: poopMax, step: PS, snap: true } : { min: 0, max: parts(k), step: 1 };
      setS[k] = wireQty(rw, o, (v) => { sbag[k] = v; rw.classList.toggle('picked', v > 0); updS(); });
    });
    pane.querySelector('[data-all]')?.addEventListener('click', () => { for (const [k] of sells) setS[k]?.(parts(k)); setS.poop?.(poopMax); }); // "Bán hết": đưa cả kho vào giỏ
    pane.querySelector('[data-sgo]')?.addEventListener('click', async () => {
      const items = [...sells.filter(([k]) => sbag[k]).map(([k]) => ({ item: k, n: lang(k, sbag[k]) })), ...(sbag.poop >= PS ? [{ item: 'poop', n: sbag.poop }] : [])]; if (!items.length) return;
      const b0 = me.balance, r = await post('/farm/shop', { op: 'sell', items });
      if (r?.ok) { toast(`Đã bán giỏ ${items.length} món · +${num(r.amount)} 🪷`); floatText(`+${r.amount} 🪷`, '#16a34a'); afterTrade(pane, b0, r.amount, stallPane); }
    });
    pane.querySelector('[data-a=home]')?.addEventListener('click', () => { closeCard(); if (myPlot()) goPlot(); else openClaim(); });
    pane.querySelector('[data-a=dung]')?.addEventListener('click', () => { closeCard(); host.goPets?.(); });
    // ----- giỏ mua -----
    const bbag = {}, PRICE = { fert: R.poopBuyPrice };
    const updB = () => { let n = 0, sum = 0; for (const [k, q] of Object.entries(bbag)) if (q) { n++; sum += q * PRICE[k]; } const short = sum - me.balance;
      pane.querySelector('[data-bsum]').textContent = `Giỏ: ${n} món · trả ${num(sum)} 🪷`; const sh = pane.querySelector('[data-bshort]'); sh.textContent = short > 0 ? `thiếu ${num(short)} 🪷` : ''; sh.classList.toggle('bad', short > 0);
      pane.querySelector('[data-bgo]').disabled = !n || short > 0; };
    pane.querySelectorAll('.nt-it.m[data-k]').forEach((card) => {
      const k = card.dataset.k;
      if (k === 'fert' && off) { card.querySelectorAll('[data-q],[data-d]').forEach((x) => { x.disabled = true; }); return; }
      if (k !== 'fert') PRICE[k] = F.CROPS[k.slice(2)].seed;
      wireQty(card, k === 'fert' ? { min: 0, max: Math.min(99, stock), step: R.fertCost } : { min: 0, max: 99, step: 1 }, (v) => { bbag[k] = v; card.classList.toggle('picked', v > 0); updB(); });
    });
    pane.querySelector('[data-bgo]').onclick = async () => {
      const items = Object.entries(bbag).filter(([, n]) => n > 0).map(([item, n]) => ({ item, n })); if (!items.length) return;
      const b0 = me.balance, r = await post('/farm/shop', { op: 'buy', items });
      if (r?.ok) { toast(`Đã mua giỏ ${items.length} món · −${num(r.amount)} 🪷`); afterTrade(pane, b0, -r.amount, stallPane); } else { await loadMe(); if (pane.isConnected) stallPane(pane); } // một món thiếu: Worker từ chối cả giỏ (toast lý do), vẽ lại theo ví / kho chợ mới
    };
  }
  // 🛠️ Tiệm Nông Cụ: chỉ bán dụng cụ, không bán hạt / phân. Worker chưa có món dụng cụ nào (bình, giỏ, cuốc đang dùng là đồ có sẵn) ⇒ ghi "chưa có món".
  function toolPane(pane) {
    const TOOLS_SOLD = []; // món dụng cụ từ Worker khi có (op buy hiện chỉ nhận 'fert' và 's:<hạt>')
    pane.innerHTML = `<div class="nt-shop"><div class="nt-awn g"><span>Tiệm Nông Cụ · dụng cụ</span><b>🪷 ${num(me.balance)}</b></div>
      <section class="nt-mua"><h3>🛠️ Dụng cụ <small>bình tưới, giỏ, cuốc…</small></h3>${TOOLS_SOLD.length ? '' : '<div class="nt-empty">Tiệm chưa có món nào để bán. Bình tưới, giỏ, cuốc bạn đang dùng là đồ có sẵn.<br>Hạt giống và phân pet mua ở <a href="#" data-a="stall">🛒 Chợ phiên</a>.</div>'}</section></div>`;
    pane.querySelector('[data-a=stall]')?.addEventListener('click', (e) => { e.preventDefault(); openShop('stall', 'buy'); });
  }
  // 🤖 Khung thuê ở Trạm (bảng đọc dễ hơn "bản 2", ``, đã duyệt): đầu thẻ xanh (mặt Win + "Thuê Win · 12 giờ" / "Win đang làm ruộng · Ruộng n · thuê tới …")
  // dòng trạng thái (chưa thuê: xanh dương · đang thuê: thanh còn bao lâu / 3 ngày · không thuê được: KHUNG ĐỎ một câu theo lý do: chưa có ruộng / chỉ được thuê tối đa 3 ngày / không đủ 🪷),
  // 4 ô việc "Win sẽ làm" + chip "Win không" GIỮ NGUYÊN ở cả 3 trạng thái, chân thẻ giá bên trái + nút cam to (không bấm được: xám, disabled). Ba trạng thái cùng cỡ cố định (.nt-winc). Không nhắc tới bạn bè.
  // Chỉ chữ / bố cục: luật, giá, route /farm/robot giữ nguyên (R.robotHours, R.robotPrice, R.robotMaxMs).
  function robotPane(pane) {
    const rb = me.me.robot, left = rb ? Math.max(0, rb.until - now()) : 0, B = esc(WIN()), H = R.robotHours, maxDays = Math.round(R.robotMaxMs / F.DAY), maxLeft = R.robotMaxMs - H * F.HOUR;
    const aid = Math.round(F.BIN_AID_DELAY / 60_000), hv = Math.round(F.BIN_HARVEST_DELAY / 60_000);
    const noPlot = !myPlot(), over = left > maxLeft, poor = me.balance < R.robotPrice;
    const why = noPlot ? 'Bạn chưa có ruộng · nhận ruộng trước' : over ? `Chỉ được thuê tối đa ${maxDays} ngày · thuê thêm khi còn dưới ${dayText(maxLeft)}` : poor ? `Bạn không đủ 🪷 · có ${num(me.balance)}, cần ${R.robotPrice}` : '';
    const until = rb ? `${new Date(rb.until).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })} ${new Date(rb.until).toLocaleDateString('vi-VN', { weekday: 'long' })}` : '';
    const card = pane.closest('.nt-card'), hd = card?.querySelector('header');
    if (hd) { hd.className = 'b w'; hd.innerHTML = `<em>🤖</em><div><b>${left ? `${B} đang làm ruộng` : `Thuê ${B} · ${H} giờ`}</b><small>${left ? `Ruộng ${myPlot()} · thuê tới ${esc(until)}` : `${B} làm ruộng giúp bạn khi bạn vắng`}</small></div>`; }
    const job = (bg, ic, t, d) => `<div class="j"><em style="background:${bg}">${ic}</em><div><b>${t}</b><span>${d}</span></div></div>`;
    const alert = why ? `<div class="wal" role="alert">⚠️ ${why}</div>` : '';
    pane.innerHTML = `<div class="nt-wbody">${left
      ? `<div class="wst on">✅ <span>Còn <b>${dayText(left)}</b></span><div class="bar" title="còn ${dayText(left)} / ${maxDays} ngày"><u style="width:${Math.min(100, Math.round(left / R.robotMaxMs * 100))}%"></u><i style="left:33.3%"></i><i style="left:66.6%"></i></div><small>/ ${maxDays} ngày</small></div>`
      : why ? alert : `<div class="wst idle">🤖 Thuê ${H} giờ, ${B} ra ruộng làm ngay</div>`}
      <div class="wsec">${B} sẽ làm</div>
      <div class="nt-wjobs">${job('#e3f1ff', '💧', 'Tưới nước', `luống khô ${aid} phút · chín sớm ${R.boostMin} phút`)}${job('#fde8e4', '🐛', 'Bắt sâu', `sâu xuất hiện ${aid} phút`)}${job('#fff2c4', '🧺', 'Thu hoạch', `luống chín ${hv} phút · ${R.robotRate >= 1 ? 'đủ điểm' : `${Math.round(R.robotRate * 100)} % điểm`}`)}${job('#f1e6da', '💩', 'Bón phân', `${R.fertCost} phân / luống · mỗi vụ 1 lần, lấy từ kho`)}</div>
      <div class="nt-wno">${B} không: <span>🌱 gieo hạt</span><span>🛒 mua hạt / phân</span><span>⛏ cuốc lại đất hư</span></div></div>
      <div class="nt-wft">${left && why ? alert : ''}<div class="wrow"><div class="pr">${left ? `<b>+${H} giờ · ${R.robotPrice} 🪷</b>${over ? `tối đa ${maxDays} ngày` : `sẽ còn ${dayText(left + H * F.HOUR)}`}` : `<b>${R.robotPrice} 🪷 / ${H} giờ</b>thuê nối tiếp, tối đa ${maxDays} ngày`}</div><button class="nt-wgo" data-rent ${why ? 'disabled' : ''}>${left ? `Thuê thêm ${H} giờ` : `Thuê ${H} giờ · ${R.robotPrice} 🪷`}</button></div></div>`;
    pane.querySelectorAll('[data-rent]').forEach((b) => { b.onclick = async () => { const r = await post('/farm/robot', { hours: R.robotHours }); if (r?.ok) { toast(`🤖 Đã thuê ${WIN()} · −${r.price} 🪷`); if (!left) rentAnimAt = performance.now(); robotPane(pane); } }; }); // vừa thuê: Win ở Trạm nhảy rồi chạy ra ruộng
  }
  // 📬 Tin: chỉ thông báo, không trả lời; dữ liệu lấy từ GET /farm/me, không dùng relay.
  // ("ghi nhận rõ hơn ai làm gì với luống của bạn"): gộp các dòng cùng người + cùng việc + cùng lần gửi (thu hộ nhiều luống một lần = 1 dòng)
  // ghi số luống, giờ + "n phút trước". Chỉ client: Worker vẫn trả 20 dòng gần nhất trong 14 ngày (thu hộ ghi mỗi luống một dòng).
  const agoText = (at) => { const m = Math.round((Date.now() - at) / 60_000); return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 24 * 60 ? `${Math.floor(m / 60)} giờ trước` : `${Math.floor(m / 1440)} ngày trước`; };
  const whenText = (at) => new Date(at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
  const cropsOf = (cs) => [...new Set(cs)].map((c) => F.CROPS[c]?.emoji || '').join('');
  function helpEvents(ib) { // mới nhất trước; mỗi sự kiện = 1 lần giúp (cùng người, cùng việc, cùng mốc giờ)
    const out = [], by = new Map();
    for (const m of [...ib].sort((x, y) => y.at - x.at)) {
      const k = `${m.from_name}|${m.kind}|${m.at}`; let e = by.get(k);
      if (!e) { e = { at: m.at, who: m.from_name, kind: m.kind, beds: 0, kg: 0, took: 0, left: 0, steal: 0, pts: 0, fee: 0, crops: [] }; by.set(k, e); out.push(e); }
      if (m.kind === 'water' || m.kind === 'bug') { e.beds += m.n || 0; if (m.crop === 'cd') e.cd = 1; } // 🐛 bug: n = số luống bắt sâu, crop 'cd' = có Cây Công Đức
      else if (m.kind === 'pick') F.pickAdd(e, m); // hái trộm: dòng mới gộp mỗi cây một dòng (n = phần người hái, q = cả luống); dòng cũ q null mỗi luống một dòng
      else if (m.kind === 'merit') { e.beds++; e.lotus = (e.lotus || 0) + (m.n || 0); e.pay = (e.pay || 0) + (F.MERIT[m.crop]?.pay || 0); } // 🌟 hái giùm Cây Công Đức: n = 🪷 chủ còn nhận
      else { e.beds++; if (m.crop) e.crops.push(m.crop); if (m.n) e.fee++; }
    }
    return out;
  }
  const feeText = (n) => `<span class="nt-m">−${n}</span> 🪷`; // dấu trừ font Inter (Baloo 2 vẽ '−' như dấu chấm)
  const evText = (e) => (e.kind === 'merit' ? `🧺 hái trộm <b>Cây Công Đức ${num(e.pay)} 🪷</b> của bạn · bạn còn +${num(e.lotus)} 🪷`
    : e.kind === 'water' ? `💧 tưới giùm <b>${e.beds}</b> luống của bạn`
    : e.kind === 'bug' ? `🐛 bắt sâu giùm <b>${e.beds}</b> luống của bạn${e.cd ? ' (có Cây Công Đức)' : ''}`
    : e.kind === 'pick' ? (e.steal ? `🧺 ${F.stealText(e, (x) => `<b>${x}</b>`)} · bạn +${num(e.pts)} điểm` : `🧺 thu hoạch hộ <b>${e.beds}</b> luống ${cropsOf(e.crops)} · ${F.trai(e.kg)} về kho · bạn +${num(e.pts)} điểm`)
      : `🧹 dọn giùm <b>${e.beds}</b> luống hư ${cropsOf(e.crops)}${e.fee ? ` · ${feeText(e.fee)}` : ''}`);
  function helpPeople(ib) { // gom theo người, người giúp gần nhất trước
    const by = new Map();
    for (const e of helpEvents(ib)) {
      let p = by.get(e.who); if (!p) by.set(e.who, (p = { who: e.who, last: e.at, water: 0, bug: 0, pick: 0, pts: 0, took: 0, left: 0, steal: 0, clean: 0, fee: 0, crops: [] }));
      if (e.kind === 'merit') { p.merit = (p.merit || 0) + e.beds; p.lotus = (p.lotus || 0) + e.lotus; } else if (e.kind === 'water') p.water += e.beds; else if (e.kind === 'bug') p.bug += e.beds; else if (e.kind === 'pick') { p.pick += e.beds; p.pts += e.pts; p.crops.push(...e.crops); p.took += e.took; p.left += e.left; p.steal ||= e.steal; } else { p.clean += e.beds; p.fee += e.fee; }
    }
    return [...by.values()];
  }
  const personText = (p) => [p.merit && `🧺 hái trộm <b>${p.merit}</b> Cây Công Đức (bạn còn +${num(p.lotus)} 🪷)`, p.water && `💧 tưới giùm <b>${p.water}</b> luống`, p.bug && `🐛 bắt sâu giùm <b>${p.bug}</b> luống`, p.pick && (p.steal ? `🧺 hái trộm <b>${p.pick}</b> luống ${cropsOf(p.crops)}: <b>${F.trai(p.took)}</b> (bạn còn ${F.trai(p.left)}, +${num(p.pts)} điểm)` : `🧺 thu hoạch hộ <b>${p.pick}</b> luống ${cropsOf(p.crops)} (bạn +${num(p.pts)} điểm)`),
    p.clean && `🧹 dọn giùm <b>${p.clean}</b> luống hư${p.fee ? ` (${feeText(p.fee)})` : ''}`].filter(Boolean).join(' · ');
  const evRows = (evs) => evs.map((e) => `<div class="nt-row nt-ev"><div class="f"><b class="nt-who">${esc(e.who)}</b> ${evText(e)}<br><small>${whenText(e.at)} · ${agoText(e.at)}</small></div></div>`).join('');
  function inboxPane(pane) {
    const ib = me.inbox || [];
    pane.innerHTML = ib.length ? evRows(helpEvents(ib)) + (ib.length >= 20 ? '<div class="nt-help-n">Hiện 20 tin gần nhất trong 14 ngày</div>' : '') : '<div class="nt-row"><small>Chưa có ai giúp ruộng bạn trong 14 ngày qua.</small></div>';
  }
  // ⚙️ Cài đặt ruộng: chỉ mở khi bấm bảng tên ruộng mình; không còn tab trong Sổ, không phím tắt.
  function openSettings() {
    const n = myPlot(); if (!n || !me) return;
    const { body } = openCard({ title: `⚙️ Ruộng ${n} · ${myName()}`, tone: 'y' });
    setPane(body);
  }
  function setPane(pane) {
    const M2 = me.me;
    pane.innerHTML = `<div class="nt-row"><div class="f">${POOP} Phân pet: ${F.poopHave(me.inv)} <small>(tự dọn, bán được: ${me.inv.poop || 0})</small><br><small>Dọn 1 cục phân ở Vườn Pet = 1 phân, tối đa ${R.dungDay} / ngày (hôm nay ${M2.today.dung}/${R.dungDay}) · bón 1 luống = ${R.fertCost} phân</small></div></div>
      <div class="nt-row"><div class="f">🌟 Hôm nay: ${num(M2.today.pts)} / ${num(M2.today.cap)} điểm thu · hái giùm ${M2.today.picks} luống · tưới giùm ${M2.today.waterN || 0} lần · bắt sâu giùm ${M2.today.bugs || 0} lần</div></div>
      ${myPlot() ? '<div class="nt-row"><div class="f">🪧 Trả ruộng<br><small>Trả xong 7 ngày mới nhận ruộng khác. Cây, luống mất; kho, cấp, ô đã mua giữ.</small></div><button class="nt-btn ghost" data-a="leave">Trả ruộng</button></div>' : ''}`;
    pane.querySelector('[data-a=leave]')?.addEventListener('click', async () => { if (!confirm('Trả ruộng? Cây đang trồng sẽ mất, 7 ngày nữa mới nhận ruộng khác.')) return; const r = await post('/farm/leave', { confirm: true }); if (r?.ok) { closeCard(); loadMap(true); } });
  }
  // "Trong lúc bạn vắng" (gameflow 2.1a; tóm tắt theo người): tin mới hơn lần vào khu trước (hiện khi vào khu, chỉ tin chưa xem).
  // Mốc "đã xem" lưu localStorage farm-away-at:<tên>, đặt mỗi lần vào khu (có hay không có thẻ); máy mới thì lấy readAt (lần làm ruộng gần nhất).
  // Thẻ: một dòng mỗi người (gom việc + số luống + lần gần nhất); nút "Xem chi tiết" mở danh sách từng lần theo giờ ngay trong thẻ.
  let awaySeen = 0; // dự phòng khi localStorage hỏng (ẩn danh): không hiện lại cùng tin trong phiên
  const awayKey = () => `farm-away-at:${me?.me?.name || ''}`;
  function maybeAway() {
    if (!me?.me) return;
    let seen = awaySeen; try { seen = Math.max(seen, Number(localStorage.getItem(awayKey())) || 0); } catch { /* ẩn danh */ }
    const ib = me.inbox || [], since = seen || me.me.readAt || 0, fresh = ib.filter((m) => m.at > since);
    awaySeen = Math.max(since, ...ib.map((m) => m.at)); try { localStorage.setItem(awayKey(), String(awaySeen)); } catch { /* ẩn danh */ }
    if (!fresh.length || !myPlot()) return;
    const ppl = helpPeople(fresh), evs = helpEvents(fresh), moreText = `📋 Xem chi tiết · ${evs.length} lần`;
    const { body } = openCard({ title: '☀️ Trong lúc bạn vắng', sub: since ? `Từ lần bạn vào trước · ${whenText(since)}` : '', tone: 'y' });
    body.innerHTML = `<div class="nt-away-hd">${ppl.length} người đã giúp ruộng bạn</div>
      ${ppl.map((p) => `<div class="nt-row nt-ev"><div class="f"><b class="nt-who">${esc(p.who)}</b> ${personText(p)}<br><small>gần nhất ${agoText(p.last)}</small></div></div>`).join('')}
      <div class="nt-row nt-away-ft"><button class="nt-btn ghost" data-more>${moreText}</button></div><div data-list hidden></div>
      ${ib.length >= 20 && fresh.length === ib.length ? '<div class="nt-help-n">Có thể còn tin cũ hơn (chỉ giữ 20 tin gần nhất)</div>' : ''}`;
    const more = body.querySelector('[data-more]'), list = body.querySelector('[data-list]');
    more.onclick = () => { list.hidden = !list.hidden; if (!list.hidden && !list.firstChild) list.innerHTML = evRows(evs); more.textContent = list.hidden ? moreText : 'Thu gọn'; };
  }

  // ---------- Bấm vào luống / ruộng ----------
  soil.userData.action = () => {
    const id = soil.userData.action.hit?.instanceId;
    if (id == null || host.busy()) return;
    const n = Math.floor(id / BEDS) + 1, i = id % BEDS;
    if (!me) return;
    if (n === myPlot()) return openBed(i);
    openVisit(n, i);
  };
  soil.userData.title = ''; // '' (không phải null: main.js lấy null làm 'Bật nhạc chill ♪', chủ sản phẩm ảnh 30) · ảnh 14: chỉ một bong bóng (của chunk này), bỏ khung đen trùng của main.js
  // cọc tên (vùng bấm cao hơn) không được "ăn" cú bấm khi dưới con trỏ có luống: luống thắng.
  const downNdc = new THREE.Vector2(), downRay = new THREE.Raycaster();
  host.renderer.domElement.addEventListener('pointerdown', (e) => { const r = host.renderer.domElement.getBoundingClientRect(); downNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); document.querySelector('.nt-card.nt-seedpick')?.close?.(); }, true); // bấm ra ngoài khung chọn hạt: đóng, không gieo
  function bedFirst() { downRay.setFromCamera(downNdc, camera); const h = downRay.intersectObject(soil, false)[0]; if (!h) return false; soil.userData.action.hit = h; soil.userData.action(); return true; }
  actionHits.push(soil);
  const spotHits = [];
  const HIT = {};
  for (const [k, S, w, d] of [['well', SPOT.well, 2.2, 2.2], ['stall', SPOT.stall, 3.2, 1.8], ['shop', SPOT.shop, 2.4, 3.4], ['board', SPOT.board, 2.2, 0.8], ['robot', SPOT.robot, 2.4, 1.8]]) {
    const h = plotHit.clone(); h.scale.set(w, 1, d); h.position.set(S.x, 1, S.z); h.userData.action = () => interact(k); h.userData.title = { well: '🪣 Giếng làng: múc nước', stall: '🛒 Chợ phiên · mua và bán', shop: '🛠️ Tiệm Nông Cụ · dụng cụ', board: '🏆 Bảng nông dân tuần', robot: '🤖 Trạm Rô-bốt · thuê rô-bốt' }[k]; root.add(h); actionHits.push(h); spotHits.push(h); HIT[k] = h;
  }
  for (let n = 1; n <= PLOTS; n++) { const [px, pz] = postXZ(BOX[n]), h = new THREE.Mesh(signHitGeo, plotHit.material); h.position.set(px + 0.06, 1.05, pz + 0.06); h.userData.action = function act() { const y = act.hit?.point?.y; return (y != null && Math.abs(y - SY) <= SH / 2 + 0.06) || !bedFirst() ? (n === myPlot() ? openSettings() : plotInfo(n)?.free !== false ? (myPlot() ? toast('Ruộng còn trống') : openClaim()) : openVisit(n)) : undefined; }; Object.defineProperty(h.userData, 'prio', { get: () => n === myPlot() }); /* bấm vào mặt biển (phần thấy được) thì biển thắng luống phía sau; phần vùng bấm dưới biển vẫn nhường luống; biển ruộng mình ưu tiên trong main.js */ h.userData.title = () => (n === myPlot() ? `Ruộng ${n} · ${myName()} · ⚙️ cài đặt ruộng` : `Ruộng ${n}${plotInfo(n)?.n ? ` · ${plotInfo(n).n}` : ' · còn trống'}`); root.add(h); actionHits.push(h); spotHits.push(h); }
  // Nhãn luống: [biểu tượng, dòng đậm, dòng phụ] (bong bóng tròn khi trỏ chuột).
  function tipParts(id) {
    if (id == null || !me) return null;
    const n = Math.floor(id / BEDS) + 1, i = id % BEDS, b = bedsOf(n)[i] || F.emptyBed(0), t = now(), s = F.stageOf(b, t, robOf(n)), mine = n === myPlot(), who = mine ? '' : `${plotInfo(n)?.n || `Ruộng ${n}`} · `;
    if (s.st === 'locked') return mine ? ['🌿', `Ô cỏ · mua ô thứ ${F.popcount(me.me.cells) + 1}`, `${num(F.cellPrice(F.popcount(me.me.cells) + 1, me.cfg.cell, me.event?.cell))} 🪷 · bấm để mua`] : ['🌿', `Ruộng ${n}`, plotInfo(n)?.n ? `của ${plotInfo(n).n}` : 'còn trống'];
    // dòng ẩm / khô (kho-am): [chữ, 'w' ẩm | 'd' khô, dòng gợi ý]; chín / hư / Cây Công Đức / trống khô thì không có
    const grow = s.st === 'seed' || s.st === 'sprout' || s.st === 'grow', wl = s.st === 'empty' || (grow && !F.isMerit(b.c)) ? (s.wet ? [`💧 Ẩm còn ${F.durText(wetLeft(s, t, robOf(n)))}`, 'w'] : b.c ? ['🌵 Đất khô · cây đứng lại', 'd', mine ? `Bấm 💧 tưới · ẩm ${Math.round(R.wetMs / 3600_000)} giờ` : ''] : null) : null;
    if (!b.c) return ['🟫', `${who}Luống ${i + 1}`, `${ST_TEXT[s.st]}${s.st === 'rest' ? ` · còn ${F.durText(s.restLeft)}` : ''}`, wl];
    const c = F.plantOf(b.c) || { emoji: '🌱', name: 'Cây' };
    if (s.st === 'dead' && mine) return [c.emoji, c.name, '🦠 đã thối · ⛏ cuốc lại đất', wl]; // do-tuoi: luống hư của mình cuốc lại đất (ruộng bạn giữ "dọn giùm +1 🪷")
    return [c.emoji, c.name, F.bedTip(wl ? { ...s, wet: true } : s, t, mine).replace('🥴', '🟤'), wl]; // một dòng theo giai đoạn hiện tại; 🌵 khô chuyển xuống dòng ẩm / khô
  }
  const tipOf = (id) => { const p = tipParts(id); return p ? `${p[0]} ${p[1]} · ${p[2]}` : ''; };
  // Nhãn nổi theo chuột (title của actionHits main.js chỉ là title HTML: thêm tip riêng cho luống).
  const tip = el('div', 'nt-tip'); tip.hidden = true; document.body.appendChild(tip);
  const placeTip = (x, y) => { tip.hidden = false; const w = Math.min(tip.offsetWidth, innerWidth) / 2 + 8; tip.style.left = `${Math.min(Math.max(x, w), innerWidth - w)}px`; tip.style.top = `${y - 14}px`; }; /* kẹp trong màn: chạm sát mép điện thoại không làm thẻ tràn (CS-20261114-01) */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let stallHover = false;
  const onMove = (e) => {
    if (!inside || cardOpen()) { tip.hidden = true; hoverBox.visible = false; stallHover = false; return; }
    const r = host.renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    stallHover = !!ray.intersectObject(HIT.stall, false)[0];
    const hb = winBodies.length ? ray.intersectObjects(winBodies, false)[0] : null; // trỏ chuột lên Win: "🤖 Win · ruộng của Lực · còn 1 ngày 4 giờ"
    if (hb) { const n = hb.object.userData.plot, rob = robOf(n); tip.classList.add('one'); tip.innerHTML = `<span>🤖 ${esc(WIN())} · ruộng của ${n === myPlot() ? 'bạn' : esc(plotInfo(n)?.n || `Ruộng ${n}`)}${rob ? ` · còn ${dayText(rob[1] - now())}` : ''}</span>`; placeTip(e.clientX, e.clientY); hoverBox.visible = false; return; }
    const h = ray.intersectObject(soil, false)[0];
    if (!h) { tip.hidden = true; if (hoverBox.visible && !(job && !job.arrived)) { hoverBox.visible = false; host.dirty?.(); } return; }
    const id = h.instanceId, n = Math.floor(id / BEDS) + 1, [x, z] = bedXZ(n, id % BEDS);
    if (!(job && !job.arrived)) { hoverBox.position.set(x, 0.14, z); hoverBox.visible = true; hoverBox.material.color.set(n === myPlot() ? '#fde047' : '#93c5fd'); } // đang đi tới luống: giữ dấu luống đó
    const tp = tipParts(id); if (!tp) { tip.hidden = true; return; }
    const one = n !== myPlot(); tip.classList.toggle('one', one); // ruộng hàng xóm: một dòng
    const wl = tp[3] ? `<i class="wl ${tp[3][1]}">${esc(tp[3][0])}${tp[3][2] ? `<small>${esc(tp[3][2])}</small>` : ''}</i>` : '';
    tip.innerHTML = one ? `<span>${tp[0]} ${esc(tp[1])} · ${esc(tp[2])}${wl}</span>` : `<em>${tp[0]}</em><span><b>${esc(tp[1])}</b>${esc(tp[2])}${wl}</span>`; placeTip(e.clientX, e.clientY); host.dirty?.();
  };
  host.renderer.domElement.addEventListener('pointermove', onMove);

  // ---------- Phím: 1–5 công cụ, Space tương tác, Tab sổ, Esc đóng ----------
  function interact(k) {
    if (k === 'well') { can.n = R.canSize; renderBar(); return toast(`🪣 Bình đầy nước: ${R.canSize}/${R.canSize} lượt tưới`); }
    if (k === 'stall' || k === 'shop' || k === 'robot') return openShop(k); // mỗi nhà một khung
    if (k === 'board') return openBook('rank');
  }
  function nearest() {
    const p = host.me(); if (!p) return null;
    let best = null;
    const tryK = (k, x, z, r) => { const d = Math.hypot(p.x - x, p.z - z); if (d < r && (!best || d < best.d)) best = { k, d }; };
    tryK('well', SPOT.well.x, SPOT.well.z, 2.6); tryK('stall', SPOT.stall.x, SPOT.stall.z, 2.8); tryK('shop', SPOT.shop.x, SPOT.shop.z, 2.9); tryK('board', SPOT.board.x, SPOT.board.z, 2.2); tryK('robot', SPOT.robot.x, SPOT.robot.z, 2.4);
    for (let n = 1; n <= PLOTS; n++) if (n !== myPlot()) { const [px, pz] = postXZ(BOX[n]); tryK(`p${n}`, px, pz, 2.2); }
    return best;
  }
  const onKey = (e) => {
    if (!inside || host.busy() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) return;
    if (e.key === 'Escape' && cardOpen()) { closeCard(); ui?.seeds?.remove(); e.stopPropagation(); return; }
    if (e.key === 'Tab') { e.preventDefault(); if (cardOpen()) closeCard(); else openBook(); return; }
    if (e.key === ' ' && !e.repeat) {
      const nb = nearest(); if (!nb) return;
      e.preventDefault(); e.stopPropagation();
      if (nb.k[0] === 'p') { const n = Number(nb.k.slice(1)); return plotInfo(n)?.free !== false && !myPlot() ? openClaim() : openVisit(n); }
      interact(nb.k);
    }
  };
  addEventListener('keydown', onKey, true);

  // ---------- Hoạt ảnh làm luống (ui-v2/10, ≈ 1,2 s, không chặn bấm): hạt bay từ tay xuống luống → "−1 hạt" → mầm bật + vòng sáng → nhãn giờ; tưới: giọt nước rơi; bón: hạt phân rơi + lấp lánh ----------
  const fxSnd = () => { try { if (localStorage.getItem('office-garden-sfx') === 'off') return; } catch { /* */ } try { const A = fxSnd.ctx ||= new AudioContext(), o = A.createOscillator(), g = A.createGain(); o.frequency.setValueAtTime(420, A.currentTime); o.frequency.exponentialRampToValueAtTime(140, A.currentTime + 0.12); g.gain.setValueAtTime(0.08, A.currentTime); g.gain.exponentialRampToValueAtTime(0.001, A.currentTime + 0.15); o.connect(g).connect(A.destination); o.start(); o.stop(A.currentTime + 0.16); } catch { /* */ } }; // tiếng "bụp" nhẹ, theo công tắc âm thanh của app
  function fx(kind, i, n = myPlot()) {
    if (!n) return;
    const [x0, z0] = bedXZ(n, i); doPose(kind, x0, z0); // động tác nhân vật (ui-v2/20–23, 17)
    const [x, z] = bedXZ(n, i), at = screenOf(x, 0.25, z), p0 = host.me(), from = p0 ? screenOf(p0.x, 1.2, p0.z) : at, k = (n - 1) * BEDS + i;
    const bit = (cls, html, x0, y0, x1, y1, delay, dur) => { const e = el('div', `nt-fx ${cls}`, html); e.style.left = `${x0}px`; e.style.top = `${y0}px`; e.style.setProperty('--dx', `${x1 - x0}px`); e.style.setProperty('--dy', `${y1 - y0}px`); e.style.animationDelay = `${delay}ms`; e.style.animationDuration = `${dur}ms`; document.body.appendChild(e); setTimeout(() => e.remove(), delay + dur + 50); };
    if (kind === 'plant') {
      for (let j = 0; j < 4; j++) bit('seed', '', from.x + (j - 1.5) * 6, from.y, at.x + (j - 1.5) * 8, at.y, j * 40, 350); // ② hạt bay theo đường cong
      setTimeout(() => { bit('float', `−1 hạt ${F.plantOf(seed)?.emoji || ''}`, at.x, at.y - 18, at.x, at.y - 60, 0, 700); fxSnd(); }, 350); // ③ đất sẫm (máy chủ trả về) + chữ nổi
      setTimeout(() => { popAt[k] = now(); bit('ring', '', at.x, at.y, at.x, at.y, 0, 600); redraw = true; }, 600); // ④ mầm bật + vòng sáng 0,6 s
    } else if (kind === 'water' || kind === 'hwater') { // tia nước từ vòi bình (nghiêng 40°) rơi trúng luống; đất ướt ngay
      const p1 = host.me(), sp = p1 ? (() => { const a = Math.atan2(x0 - p1.x, z0 - p1.z); return screenOf(p1.x + Math.sin(a) * 0.75, 0.95, p1.z + Math.cos(a) * 0.75); })() : { x: at.x, y: at.y - 60 };
      for (let j = 0; j < 7; j++) bit('drop w', '', sp.x + (j - 3) * 2, sp.y, at.x + (j - 3) * 7, at.y, 250 + j * 45, 330);
      setTimeout(() => { soil.setColorAt(k, col.set(SOIL.wet)); soil.instanceColor.needsUpdate = true; host.dirty?.(); bit('ring b', '', at.x, at.y, at.x, at.y, 0, 450); fxSnd(); }, 560); }
    else if (kind === 'harvest' || kind === 'pick') { // thu (cùng nhịp gieo ≈ 1,2 s): quả nảy lên khỏi luống → bay vào thẻ HUD (giỏ), "bụp" khi tới
      const to = ui?.hud.getBoundingClientRect(), tx2 = to ? to.left + 70 : at.x, ty2 = to ? to.top + to.height / 2 : at.y - 200, em = F.isMerit(bedsOf(n)[i]?.c) ? '🪷' : F.CROPS[bedsOf(n)[i]?.c]?.emoji || '🧺';
      for (let j = 0; j < 3; j++) { bit('drop up', em, at.x + (j - 1) * 14, at.y, at.x + (j - 1) * 14, at.y - 46, j * 60, 380); setTimeout(() => bit('drop', em, at.x + (j - 1) * 14, at.y - 46, tx2, ty2, 0, 750), 380 + j * 60); }
      setTimeout(fxSnd, 1150);
    }
    else if (kind === 'clear' || kind === 'clean') { for (let j = 0; j < 10; j++) { const dx = (j - 4.5) * 7 + (j % 3) * 3; bit('dust', '', at.x + dx * 0.4, at.y - 6, at.x + dx * 1.6, at.y + 10 + (j % 4) * 4, 280 + (j % 2) * 320, 650); } setTimeout(fxSnd, 350); setTimeout(fxSnd, 650); } // 2 nhát: bụi đất nhỏ, tròn, văng ra, rơi xuống rồi mờ dần // 2 nhát cuốc: đất bắn
    else if (kind === 'pest') { for (let j = 0; j < 3; j++) bit('drop up', '🐛', at.x + (j - 1) * 12, at.y, from.x, from.y - 10, 300 + j * 120, 500); setTimeout(fxSnd, 450); } // sâu bay vào tay
    else if (kind === 'fert') { for (let j = 0; j < 4; j++) bit('drop', '🟤', at.x + (j - 1.5) * 9, at.y - 60, at.x + (j - 1.5) * 9, at.y, j * 60, 400); setTimeout(() => { bit('ring y', '', at.x, at.y, at.x, at.y, 0, 600); fxSnd(); }, 400); }
  }

  // ---------- Giờ chín hiện ngay trên luống (ui-v2/11): ruộng mình đủ mọi luống; ruộng người khác đủ đồng hồ cho luống trong khung hình; zoom xa (< 0,75) ẩn hết ----------
  const lblWrap = el('div', 'nt-lbls'); document.body.appendChild(lblWrap);
  const lbls = []; let lblAt = 0, camKey = '';
  const _pv = new THREE.Vector3();
  const onScreen = (x, z) => { _pv.set(x, 0.55, z).project(camera); return _pv.z < 1 && Math.abs(_pv.x) < 1.1 && Math.abs(_pv.y) < 1.15; }; // lề 5–8 % để nhãn không chớp ở mép
  function bedLabels(t) {
    if (camera.zoom < 0.75 || cardOpen()) { if (!lblWrap.hidden) lblWrap.hidden = true; return; }
    lblWrap.hidden = false;
    const ck = `${camera.position.x.toFixed(1)},${camera.position.z.toFixed(1)},${camera.zoom.toFixed(2)}`, camMoved = ck !== camKey && t - lblAt > 150; // camera đổi khung thì làm lại danh sách sớm (≤ 7 lần / s), khỏi thiếu nhãn ở mép
    if (t - lblAt > 1000 || !lbls.length || camMoved) { // nội dung đổi mỗi giây
      lblAt = t; camKey = ck; const mp = myPlot(), want = [];
      for (let n = 1; n <= PLOTS; n++) {
        if (plotState(n) === 'free') continue;
        const beds = bedsOf(n, t), rob = robOf(n);
        for (let i = 0; i < BEDS; i++) {
          const b = beds[i]; if (!b?.o || (!b.c && !(b.s === 3 && t < b.ru))) continue;
          const [x, z] = bedXZ(n, i);
          if (n !== mp && !onScreen(x, z)) continue;
          if (!b.c) { want.push([x, z, `⏳ ${F.durText(b.ru - t)}`, 'n', Math.min(1, Math.max(0, 1 - (b.ru - t) / R.restDeadMs))]); continue; } // đất nghỉ (do-tuoi): vòng đếm ngược nhỏ trên luống //: ruộng người khác hiện đủ đồng hồ, chỉ luống trong khung hình (ruộng mình giữ như cũ)
          const s2 = F.stageOf(b, t, rob), c = F.plantOf(b.c) || { emoji: '🌱' };
          const ripe = s2.st === 'ripe', wilt = s2.st === 'wilt', mush = s2.st === 'mush'; // tươi 0–4 giờ đếm về héo, héo 4–8 giờ đếm về dập, dập 8–12 giờ đếm về hư
          let txt = '', cls = '';
          if (s2.st === 'seed' || s2.st === 'sprout' || s2.st === 'grow') { txt = s2.eta ? `${s2.pest ? '🐛' : c.emoji} ${F.durText(s2.eta - t)}` : s2.pest ? '🐛' : c.emoji; cls = !s2.wet || s2.pest ? 'd' : t - Math.max(s2.b.wa || 0, s2.b.fa || 0) < R.boostGapMs ? 'g' : ''; } // xanh = vừa tưới / bón trong 1 giờ (đã −10 phút), đỏ = chậm phát triển (khô; sâu khi thiết kế chốt %), không màu = bình thường /* kho-am: bỏ 🌵 (đã có 💧 to trên đầu luống); chưa có mốc chín thì chỉ biểu tượng */
          else if (ripe && s2.merit) { txt = `🪷 ${num(s2.merit)}\nthu ngay`; cls = 'r'; } // 🌟 Cây Công Đức chín: không héo
          else if (ripe) { txt = `Đã chín\nHéo trong ${F.durText(Math.max(0, R.fresh - s2.age))}`; cls = 'r'; } // 2 dòng "Đã chín" / "Héo trong mm:ss" (CSS .nt-lbl.r white-space: pre)
          else if (wilt) { txt = `Héo\nDập trong ${F.durText(Math.max(0, R.wilt - s2.age))}`; cls = 'o'; }
          else if (mush) { txt = `Dập\n🟤 thối sau ${F.durText(Math.max(0, R.dead - s2.age))}`; cls = 'm'; } // do-tuoi: nhãn giờ "🟤 thối sau 2:10"
          else if (s2.st === 'dead') { txt = 'Hư · ⛏'; cls = 'x'; }
          if (txt) want.push([x, z, txt, cls]);
        }
      }
      while (lbls.length < want.length) { const e = el('div', 'nt-lbl'); lblWrap.appendChild(e); lbls.push(e); }
      while (lbls.length > want.length) lbls.pop().remove();
      want.forEach(([x, z, txt, cls, pr], j) => { const e = lbls[j]; e._x = x; e._z = z; if (e.dataset.t !== txt) { e.dataset.t = txt; e.textContent = txt; } const cn = `nt-lbl${cls ? ` ${cls}` : ''}`; if (e.className !== cn) e.className = cn; if (pr != null) e.style.setProperty('--p', `${Math.round(pr * 100)}%`); });
    }
    for (const e of lbls) { const q2 = screenOf(e._x, 0.55, e._z), tf = `translate(${q2.x.toFixed(0)}px,${q2.y.toFixed(0)}px) translate(-50%,-100%)`; if (e._tf !== tf) { e._tf = tf; e.style.transform = tf; } } // chỉ ghi khi đổi điểm ảnh
  }

  // ---------- Vào / ra khu ----------
  const inV = (p) => p && p.x > V.x0 - 0.5 && p.x < V.x1 + 1.5 && p.z > V.z0 - 0.5 && p.z < V.z1 + 0.5;
  let claimHinted = false;
  function enter() {
    inside = true;
    ui = { hud: el('div', 'nt-hud'), bar: el('div', 'nt-bar') }; // bỏ hẳn cột nút trái (🏠 Ruộng của tôi, 🗺️ Bản đồ ruộng, 📖 Sổ nông trại); đường thay: nút HUD "🏡 Ruộng n", 🏆 / Tab mở Sổ, bản đồ tự mở khi chưa có ruộng + bấm cọc tên ruộng trống / 🌾 trong menu
    document.body.append(ui.hud); // ui-v2/01: không còn thanh công cụ dưới (bấm luống mở bảng luống)
    loadMe().then(() => { renderHud(); renderSigns(); maybeAway(); if (!myPlot() && !claimHinted && !me?.tester) { claimHinted = true; openClaim(); }
      if (myPlot() && !focusedMine) { focusedMine = true; const P = BOX[myPlot()]; host.focusOn(new THREE.Vector3(P.cx, 0, P.cz), 1.3); } }); // lần đầu vào khu: camera hướng tới ruộng mình
    loadMap(); // bản đồ mới tải < 60 s (lúc nạp module) thì không tải lại khi bước vào xóm
    legendOnce();
  }
  // Chú thích khô / ẩm lần đầu vào khu sau bản này (kho-am): 8 giây ở giữa dưới, nhớ bằng localStorage.
  function legendOnce() {
    try { if (localStorage.getItem('farm-legend-kho-am')) return; localStorage.setItem('farm-legend-kho-am', '1'); } catch { return; }
    const g = el('div', 'nt-legend', `<span><i style="background:${SOIL.wet}"></i>Ẩm · đang lớn</span><span><i style="background:${SOIL.empty}"></i>Khô · cần tưới 💧</span><span>🐛 Có sâu</span>`); document.body.appendChild(g);
    setTimeout(() => g.classList.add('off'), 8000); setTimeout(() => g.remove(), 8500);
  }
  let focusedMine = false;
  // Nhãn khi đứng gần cọc tên: ruộng trống "🌱 Nhận" (chưa có ruộng), ruộng người khác có luống chín còn thu được (tươi / héo / dập) "🧺 Hái giùm".
  const nearEl = el('div', 'nt-near'); nearEl.hidden = true; document.body.appendChild(nearEl);
  function nearHint() {
    const nb = inside && !cardOpen() ? nearest() : null, n = nb?.k[0] === 'p' ? Number(nb.k.slice(1)) : 0, st = n ? plotState(n) : '';
    const txt = st === 'free' && !myPlot() ? `🌱 Nhận ruộng ${n} · Space` : st === 'own' && myPlot() && ripe8Of(n).length ? '🧺 Hái giùm · Space' : '';
    if (!txt) { nearEl.hidden = true; return; }
    const [px, pz] = postXZ(BOX[n]), q2 = screenOf(px, 2.3, pz); nearEl.textContent = txt; nearEl.className = `nt-near${st === 'free' ? ' g' : ''}`; nearEl.style.left = `${q2.x}px`; nearEl.style.top = `${q2.y}px`; nearEl.hidden = false;
  }
  function leaveV() { nearEl.hidden = true; lblWrap.textContent = ''; lbls.length = 0; inside = false; ui?.hud.remove(); ui?.bar.remove(); ui?.seeds?.remove(); ui = null; tip.hidden = true; hoverBox.visible = false; closeCard(); }
  function goPlot(jump = false) { // jump: nút khu trên thanh dịch chuyển tới chỗ đứng, camera đặt ngay; không thì đi bộ + camera trượt
    const n = myPlot(), P = n && BOX[n], [x, z, rot, look, zm] = P ? [P.cx, P.gz + P.dir * 1.0, P.south ? 0 : Math.PI, new THREE.Vector3(P.cx, 0, P.cz), 1.6] : [X - 1.6, Z, -Math.PI / 2, new THREE.Vector3(X - 14, 0, Z), 0.95];
    if (jump && host.jumpTo?.(x, z, rot, zm)) return;
    host.walkTo(x, z, rot); host.focusOn(look, zm);
  }

  // Lần nạp đầu: tải bản đồ + mình (để vẽ ruộng khi đứng xa trong vườn nhìn sang).
  loadMe(); loadMap(true);
  let lastDraw = 0, lastSeen = performance.now();
  const lastPos = { x: 0, z: 0 }; let movedAt = 0; // mốc nhân vật đổi chỗ lần cuối (nhịp tải bản đồ khi đang đi)
  document.addEventListener('visibilitychange', () => { if (!document.hidden && inside) loadMap(); });

  // Ẩn phần nặng của khu khi ngoài khung nhìn (chống lag 17/11, giống Đảo Đền den/index.js): hộp bao làng + ruộng nới 6 m, cao tới 14 m (Cây Công Đức, hạt bay).
  // Nền (bgRoot: cỏ, mây, rừng) không ẩn. Về văn phòng thì bỏ cây trồng / Cây Công Đức; ló vào màn là hiện lại ngay (logic, tải bản đồ, Win vẫn chạy như cũ).
  const viewFr = new THREE.Frustum(), viewPm = new THREE.Matrix4(), viewBox = new THREE.Box3(new THREE.Vector3(Math.min(V.x0, L.x0) - 6, -1, Math.min(V.z0, L.z0) - 6), new THREE.Vector3(Math.max(V.x1, L.x1) + 6, 14, Math.max(V.z1, L.z1) + 6)); // nới 6 m: biển cổng làng thò ra ~1 m ngoài V
  const api = {
    update(dt, t) {
      viewPm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); viewFr.setFromProjectionMatrix(viewPm);
      { const vis = inside || viewFr.intersectsBox(viewBox); if (vis !== root.visible) { root.visible = vis; host.dirty?.(); } }
      cvRect = null; // đo lại khung canvas một lần trong khung hình này (đổi cỡ cửa sổ / thanh cuộn)
      const p = host.me(), inNow = inV(p);
      if (inNow && !inside) enter(); else if (!inNow && inside) leaveV();
      const tm = now();
      // Nhịp tải bản đồ: chỉ khi trong xóm, tab hiện, đang di chuyển / thao tác trong FARM_MOVING_MS (trước: thao tác trong 3 phút)
      if (p && (Math.abs(p.x - lastPos.x) > 0.02 || Math.abs(p.z - lastPos.z) > 0.02)) { lastPos.x = p.x; lastPos.z = p.z; movedAt = performance.now(); }
      const moving = performance.now() - movedAt < FARM_MOVING_MS || host.idleMs() < FARM_MOVING_MS;
      if (inside && !document.hidden && moving && Date.now() - mapAt > MAP_MS) loadMap();
      if (inside) lastSeen = performance.now();
      // Vẽ lại: khi dữ liệu đổi, và mỗi 1 s (giai đoạn đổi theo giờ, quả lắc) khi ở gần
      const near = inside || performance.now() - lastSeen < 5000;
      if (redraw || (near && tm - lastDraw > (inside ? 250 : 1000))) { redraw = false; lastDraw = tm; draw(tm); }
      const key = `${tm / 60000 | 0}`; if (inside && key !== lastBedKey) { lastBedKey = key; if (me) renderHud(); }
      pendTick(); helpTick(); awayTick(); if (inside) fadeSigns(); houseTick(tm);
      if (inside) nearHint();
      if (inside) bedLabels(tm); else if (lblWrap.childElementCount) { lblWrap.textContent = ''; lbls.length = 0; }
      if ((inside || performance.now() - lastSeen < 5000) && merit.tick(tm)) host.dirty?.();
      marks.tick(performance.now(), camera, host.renderer.domElement.clientHeight || innerHeight); // 💧 nhảy theo nhịp vẽ sẵn có (không ép vẽ thêm khung) // 🌟 trái nhấp nháy, hạt bay, quầng phập phồng (chỉ khi ở gần)
      let popOn = false; for (const k in popAt) { if (tm - popAt[k] < 700) popOn = true; else delete popAt[k]; } if (popOn) draw(now()); // xoá mốc cũ (hết hoạt ảnh thì như không có mốc), khỏi lớn dần cả buổi
    },
    get inside() { return inside; },
    lookMine() { const look = () => { const n = myPlot(); if (!n) return; const P = BOX[n]; host.focusOn(new THREE.Vector3(P.cx, 0, P.cz), 1.4); }; if (me) look(); else loadMe().then(look); }, // bấm thẻ thông báo: camera bay tới ruộng mình (không kéo nhân vật)
    go(o) { const j = !!o?.jump; if (!me) loadMe().then(() => goPlot(j)); else goPlot(j); if (!myPlot()) setTimeout(() => { if (!myPlot()) openClaim(); }, 600); },
    get data() { return me; },
    dispose() { winBub.remove(); for (const b of fieldWins.values()) b.dispose(); nearEl.remove(); badge.remove(); lblWrap.remove(); removeEventListener('keydown', onKey, true); host.renderer.domElement.removeEventListener('pointermove', onMove); leaveV(); tip.remove(); scene.remove(root); scene.remove(bgRoot); for (const h of [soil, ...spotHits]) { const i = actionHits.indexOf(h); if (i >= 0) actionHits.splice(i, 1); } },
  };
  if (/^(localhost|127\.)/.test(location.hostname)) window.__farmDbg = { marks, awayGone, queue: () => ({ job: !!job, n: jobs.length }), api, camera, bedXZ, BOX, SPOT, nav, L, focus: host.focusOn, walk: host.walkTo, controls: host.controls, renderer: host.renderer, postXZ, root, bgRoot, viewBox }; // chỉ bản local: script kiểm (CDP) đọc toạ độ luống / đặt camera
  return api;
}
