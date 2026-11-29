// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎄 20 bộ trang phục Noel cho nhân vật người (chunk nạp lười; brief, hình chuẩn mockups/noel/v1.html).
// world.js chỉ gọi dress() khi avatar.outfit bắt đầu bằng 'xm-'. Giá + id bán ở pet-worker/src/shop.js (XM_ITEMS, nguồn duy nhất); bảng này giữ tên / emoji / câu / hình.
// Cách dựng (0 mesh mới cho thân, MỘT lệnh vẽ cho mọi món kèm):
// - Thân: tô lại màu đỉnh của mesh gộp (vùng áo / tay áo / cẳng tay / quần / ống quyển / giày, như đồ tập setOutfit) vào bản GỐC c.wear.baseColor;
//   đồ tập (gym, hồ bơi, tắm nắng, võ đài) tô đè như cũ, ra ngoài setOutfit(null) trả về bản gốc = đồ Noel.
// - Món kèm: khối phẳng gộp thành MỘT SkinnedMesh dùng chung bộ xương của nhân vật (mỗi khối theo một khớp: thân / đầu / tay / chân), vật liệu màu-theo-đỉnh dùng chung.
//   Váy / tà áo: đỉnh trên theo thân, giữa theo đùi, gấu váy dài theo cẳng chân (trái / phải tách theo x) → bước đi váy lay, ngồi thì váy phủ đùi.
//   Mesh nằm trong c.wear.hide.extras nên đồ tập tự ẩn nó.
// - Bản gốc ẩn: phụ kiện áo thường (mũ trùm hoodie, cổ áo, cà vạt, thẻ), đồ cầm theo role (bộ có đồ cầm), mũ đang đội (bộ có đồ đội đầu, kể cả mũ hw-*), kính (bộ 12).
// Toạ độ theo createCharacter (world.js): spine gốc ở hông, thân capsule r 0,25 tâm y 0,36; đầu y 0,84 (sọ tâm 0,2 r 0,24); vai y 0,6; khuỷu −0,32, bàn tay −0,3 (trong khớp khuỷu);
// hông chân ±hipW, gối −0,45, bàn chân −0,48. Mặt hướng +z, tay / chân trái ở +x.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const J = { pelvis: 0, spine: 1, head: 2, shL: 3, elL: 4, shR: 5, elR: 6, hipL: 7, kneeL: 8, hipR: 9, kneeR: 10 }; // thứ tự khớp skinJoints của world.js
const W = '#ffffff', FUR = '#f8fafc', K = '#111827', RED = '#dc2626', GOLD = '#facc15';
const S = [-1, 1];
const cyl = (rt, rb, h, n = 10, open = false, hs = 1) => new THREE.CylinderGeometry(rt, rb, h, n, hs, open);
const ball = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
const cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
const box = (x, y, z, hs = 1) => new THREE.BoxGeometry(x, y, z, 1, hs, 1);
const tor = (r, t, arc = Math.PI * 2, ts = 12) => new THREE.TorusGeometry(r, t, 4, ts, arc);
/** Gộp vài hình (đã dịch / xoay) thành MỘT khối. */
const join = (...gs) => mergeGeometries(gs, false);
/** Sọc màu theo trục y (tô từng tam giác, mép sọc sắc): trả hình không index có sẵn màu đỉnh. */
function stripes(geo, a, b, n) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.computeBoundingBox();
  const p = g.attributes.position, { min, max } = g.boundingBox, h = (max.y - min.y) / n || 1, ca = new THREE.Color(a), cb = new THREE.Color(b), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, c = Math.floor((y - min.y) / h) & 1 ? cb : ca; for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** Mép răng cưa: đẩy đỉnh lẻ của hàng dưới (hoặc trên) trụ hở lên / xuống `d`. */
function jag(geo, d, top = false) {
  const p = geo.attributes.position, n = geo.parameters.radialSegments + 1, s = top ? 0 : p.count - n;
  for (let i = s; i < s + n; i++) if ((i % n) & 1) p.setY(i, p.getY(i) + d);
  return geo;
}
/** Nón cong (mũ Noel / mũ yêu tinh): nón r × h đáy ở y 0, ngọn ngả về +x `k` và sụp xuống. */
function bentCone(r, h, k, n = 10) {
  const g = cone(r, h, n).translate(0, h / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h; p.setX(i, p.getX(i) + k * t * t); p.setY(i, p.getY(i) - Math.abs(k) * 0.55 * t * t); }
  g.computeVertexNormals();
  return { g, tip: [k, h - Math.abs(k) * 0.55] };
}

/** Bộ dụng cụ dựng món kèm cho MỘT nhân vật (k: cỡ thân). Mỗi P() là một khối; j = khớp ('skirt' = váy, đỉnh theo thân + chân). */
function kit(k) {
  const parts = [], q = new THREE.Euler();
  const P = (j, g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    parts.push({ j, g, c, p: new THREE.Vector3(x, y, z), q: new THREE.Quaternion().setFromEuler(q.set(rx, ry, rz)), s: new THREE.Vector3(sx, sy, sz) });
  };
  // Bán kính thân capsule ở độ cao y (toạ độ spine) và mặt trước ngực.
  const rr = (y) => (y > 0.54 ? Math.sqrt(Math.max(0, 0.0625 - (y - 0.54) ** 2)) : y < 0.18 ? Math.sqrt(Math.max(0, 0.0625 - (0.18 - y) ** 2)) : 0.25);
  const fz = (y) => rr(y) * k.sz + 0.012;
  const zf = k.sz / k.sx;
  const t = {
    parts, fz, P,
    /** Vòng quanh thân (thắt lưng, viền lông, sọc): trụ hở cao h ở y. */
    band: (y, h, c, grow = 1.05) => P('spine', cyl(0.25, 0.25, h, 14, true), c, 0, y, 0, 0, 0, 0, k.sx * grow, 1, k.sz * grow),
    btns: (c, ys = [0.62, 0.5, 0.38], r = 0.022) => { for (const y of ys) P('spine', ball(r, 6, 4), c, 0, y, fz(y)); },
    /** Váy / tà áo: trụ cụt hở từ y top (spine) tới gấu ở hemP (đơn vị hông, âm = dưới hông), gấu rộng rb (m). Trả { y, r } của gấu để gắn viền / chấm. */
    skirt: (c, hemP, rb, o = {}) => {
      const top = o.top ?? 0.2, L = top - hemP / k.s, rt = 0.258 * k.sx * (o.grow || 1), r = Math.max(rb, 0.34 * k.sx), n = o.n || 12;
      const g = cyl(rt, r, L, n, true, L > 0.75 ? 4 : 2);
      if (o.jag) jag(g, o.jag);
      P('skirt', o.stripe ? stripes(g, c, o.stripe, o.stripeN || 6) : g, c, 0, top - L / 2, 0, 0, 0, 0, 1, 1, zf);
      return { y: top - L, r, rt, L, top, zf };
    },
    /** Viền lông (hoặc dải màu) quanh gấu váy sk. */
    hem: (sk, c = FUR, h = 0.07) => P('skirt', cyl(sk.r + 0.012, sk.r + 0.02, h, 12, true), c, 0, sk.y + h / 2 - 0.01, 0, 0, 0, 0, 1, 1, sk.zf),
    /** Chấm nhỏ trên mặt váy (góc a, phần f từ trên xuống). */
    dot: (sk, c, a, f, r = 0.024) => { const y = sk.top - sk.L * f, rad = sk.rt + (sk.r - sk.rt) * f + 0.01; P('skirt', ball(r, 6, 4), c, Math.sin(a) * rad, y, Math.cos(a) * rad * sk.zf); },
    cuffs: (c = FUR) => { for (const j of ['elL', 'elR']) P(j, cyl(0.082, 0.082, 0.07, 8), c, 0, -0.22, 0, 0, 0, 0, k.arm, 1, k.arm); },
    puffs: (c) => { for (const j of ['shL', 'shR']) P(j, ball(0.12, 8, 6), c, 0, -0.07, 0, 0, 0, 0, k.arm, 0.9, k.arm); },
    belt: (c = K, buckle = GOLD, y = 0.2) => { t.band(y, 0.07, c); P('spine', box(0.09, 0.08, 0.02), buckle, 0, y, fz(y) + 0.012); },
    /** Khăn quàng: vòng cổ + một đuôi thả trước ngực (sọc khi có c2). */
    scarf: (c, c2) => {
      P('spine', c2 ? stripes(tor(0.13, 0.05, Math.PI * 2, 12), c, c2, 3) : tor(0.13, 0.05), c, 0, 0.78, 0, Math.PI / 2, 0, 0, k.sx * 1.05, 1, k.sz * 1.15);
      P('spine', c2 ? stripes(box(0.075, 0.28, 0.03, 6), c, c2, 6) : box(0.075, 0.28, 0.03), c, 0.07, 0.62, fz(0.62) + 0.02, -0.08, 0, 0.08);
    },
    /** Nơ: 2 cánh nón + nút, ở khớp j vị trí (x,y,z), cỡ s. */
    bow: (j, c, x, y, z, s = 1, ry = 0) => {
      for (const d of S) P(j, cone(0.05 * s, 0.1 * s, 4), c, x + d * 0.05 * s * Math.cos(ry), y, z - d * 0.05 * s * Math.sin(ry), 0, ry, d * Math.PI / 2);
      P(j, ball(0.025 * s, 6, 4), c, x, y, z);
    },
    /** Nơ một khối (2 cánh + nút gộp). */
    bow1: (j, c, x, y, z, s = 1) => P(j, join(cone(0.05 * s, 0.1 * s, 4).rotateZ(-Math.PI / 2).translate(0.05 * s, 0, 0), cone(0.05 * s, 0.1 * s, 4).rotateZ(Math.PI / 2).translate(-0.05 * s, 0, 0), ball(0.025 * s, 6, 4)), c, x, y, z),
    collarW: (c = W) => P('spine', cyl(0.17, 0.2, 0.03, 12), c, 0, 0.76, 0.02, 0.15, 0, 0, k.sx, 1, k.sz * 1.1), // cổ sen
    // ---- Đầu ----
    santa: (c = RED) => {
      const { g, tip } = bentCone(0.27, 0.5, 0.26);
      P('head', g, c, 0, 0.36, -0.01, -0.12);
      P('head', tor(0.275, 0.05, Math.PI * 2, 14), FUR, 0, 0.37, -0.01, Math.PI / 2 - 0.12);
      P('head', ball(0.075, 6, 5), FUR, tip[0], 0.36 + tip[1], -0.01 - tip[1] * 0.12);
    },
    elf: () => {
      const { g, tip } = bentCone(0.27, 0.56, 0.32);
      P('head', g, '#16a34a', 0, 0.36, -0.01, -0.12);
      P('head', jag(cyl(0.285, 0.29, 0.07, 12, true), -0.04), RED, 0, 0.38, -0.01, -0.12);
      P('head', ball(0.05, 6, 4), GOLD, tip[0], 0.36 + tip[1], -0.01 - tip[1] * 0.12);
    },
    pom: (c, rim = W) => {
      P('head', new THREE.SphereGeometry(0.29, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), c, 0, 0.24, -0.01, -0.12);
      P('head', tor(0.28, 0.045, Math.PI * 2, 14), rim, 0, 0.27, -0.01, Math.PI / 2 - 0.12);
      P('head', ball(0.075, 6, 5), rim, 0, 0.56, -0.05);
    },
    muff: (c = FUR, band = '#e2e8f0') => {
      P('head', tor(0.275, 0.018, Math.PI, 12), band, 0, 0.2, -0.02);
      for (const d of S) P('head', ball(0.075, 8, 6), c, 0.265 * d, 0.2, -0.02, 0, 0, 0, 0.6, 1, 1);
    },
    // ---- Đồ cầm (tay trái; EM đã cầm ly tay trái thì tay phải) ----
    H: (g, c, x = 0, y = -0.36, z = 0.07, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => P(k.hand, g, c, x, y, z, rx, ry, rz, sx, sy, sz),
    mug: () => { t.H(join(cyl(0.045, 0.04, 0.1, 8), tor(0.03, 0.009, Math.PI, 6).rotateZ(-Math.PI / 2).translate(0.045, 0, 0)), W, 0, -0.34, 0.08); t.H(cyl(0.047, 0.047, 0.025, 8, true), RED, 0, -0.33, 0.08); },
    gift: (c = '#16a34a', rib = GOLD) => { t.H(box(0.17, 0.15, 0.15), c, 0, -0.38, 0.09); t.H(box(0.04, 0.155, 0.155), rib, 0, -0.38, 0.09); t.H(box(0.175, 0.04, 0.155), rib, 0, -0.38, 0.09); },
  };
  return t;
}

// Danh mục = DỮ LIỆU: { 'xm-<id>': { g: 'u'|'f'|'m', emoji, name, desc, head, held, cap?, glasses?, body, bodyF?, build(t, k, female) } }.
// body: màu thân {shirt, sleeve, fore, pants, shin, shoe} ('skin' = màu da). bodyF: bản nữ của bộ Chung (váy thay quần). Tab: warm / fun / party (một bộ có thể ở hai tab).
// head: có đồ đội đầu → tạm ẩn mũ đang đội. cap: mũ trùm → ẩn tóc dựng / xoăn / búi cho khỏi đâm xuyên. held: thay đồ cầm theo role.
const L = (len) => -(len + 70) * 0.0136; // gấu váy theo số mockup (gốc hông ≈ −70, sàn 0) → đơn vị hông
const longS = (c, p, sh = K, x = {}) => ({ shirt: c, sleeve: c, fore: c, pants: p, shin: p, shoe: sh, ...x });
export const OUTFITS_XM = {
  'xm-aolen': { g: 'u', emoji: '🦌', name: 'Áo len tuần lộc', tabs: ['warm'], desc: 'Áo len đỏ hoạ tiết bông tuyết, ai chưa có 🪷 cũng mặc được.',
    body: longS(RED, '#3b6fb6', '#7c4a2d'), bodyF: { body: longS(RED, '#3b6fb6', '#3b2416', { shin: '#7f1d1d' }), skirt: [L(-36), 0.3] },
    build: (t) => { t.band(0.5, 0.035, W, 1.04); t.band(0.4, 0.025, W, 1.04); t.P('spine', new THREE.OctahedronGeometry(0.05, 0), W, 0, 0.45, t.fz(0.45), 0, 0, Math.PI / 4, 1, 1, 0.3); } },
  'xm-khansoc': { g: 'u', emoji: '🧣', name: 'Len xanh khăn sọc', tabs: ['warm'], head: true, cap: true, desc: 'Khăn sọc kẹo gậy quấn ba vòng, gió bấc cũng phải chào thua.',
    body: longS('#15803d', '#1f2937', '#7c4a2d'), bodyF: { body: longS('#15803d', '#7f1d1d', '#7c4a2d', { shin: '#1f2937' }), skirt: [L(-34), 0.32, { n: 8 }] },
    build: (t) => { t.scarf(RED, W); t.pom(RED); } },
  'xm-pyjama': { g: 'u', emoji: '🍭', name: 'Pyjama kẹo gậy', tabs: ['warm', 'fun'], held: true, desc: 'Mặc đồ ngủ đi làm, lý do: hôm nay Giáng sinh.',
    body: longS(W, W, '#f9a8d4'),
    build: (t, k) => {
      for (const y of [0.62, 0.42, 0.22]) t.band(y, 0.06, '#ef4444', 1.04);
      for (const j of ['hipL', 'hipR']) t.P(j, cyl(0.1, 0.1, 0.06, 10, true), '#ef4444', 0, -0.22, 0, 0, 0, 0, k.leg * 1.05, 1, k.leg * 1.05);
      for (const j of ['kneeL', 'kneeR']) t.P(j, cyl(0.09, 0.09, 0.06, 10, true), '#ef4444', 0, -0.24, 0, 0, 0, 0, k.leg * 1.05, 1, k.leg * 1.05);
      for (const j of ['shL', 'shR']) t.P(j, cyl(0.08, 0.08, 0.05, 10, true), '#ef4444', 0, -0.17, 0, 0, 0, 0, k.arm * 1.05, 1, k.arm * 1.05);
      t.H(stripes(cyl(0.016, 0.016, 0.3, 6), W, RED, 7), W, 0, -0.33, 0.08);
      t.H(stripes(tor(0.045, 0.016, Math.PI, 8), W, RED, 3), W, -0.045, -0.18, 0.08);
    } },
  'xm-aophao': { g: 'u', emoji: '⛄', name: 'Áo phao người tuyết', tabs: ['warm'], head: true, desc: 'Phồng như người tuyết, ôm vào là ấm cả phòng.',
    body: longS('#f1f5f9', '#475569'), bodyF: { body: longS('#f1f5f9', '#475569', '#f8fafc', { shin: '#e2e8f0' }), skirt: [L(-34), 0.32] },
    build: (t) => { t.puffs('#f8fafc'); t.btns(K, [0.6, 0.47, 0.34], 0.026); t.scarf('#f97316'); t.muff(); } },
  'xm-hopxuong': { g: 'u', emoji: '🔔', name: 'Dàn hợp xướng', tabs: ['warm'], held: true, desc: 'Cầm sách nhạc lên là cả văn phòng hát Jingle Bells theo.',
    body: longS('#b91c1c', K), bodyF: { body: longS('#b91c1c', '#b91c1c', K, { shin: K }), skirt: [L(-10), 0.38] },
    build: (t, k, f) => { if (!f) t.skirt('#b91c1c', -0.42, 0.36); t.collarW(); t.bow('spine', GOLD, 0, 0.72, t.fz(0.72) + 0.02, 0.9); t.H(box(0.2, 0.25, 0.03), '#7f1d1d', 0, -0.38, 0.1, -0.3); t.H(box(0.05, 0.07, 0.01), GOLD, 0, -0.37, 0.12, -0.3); } },
  'xm-yeutinh': { g: 'u', emoji: '🧝', name: 'Yêu tinh xưởng quà', tabs: ['fun'], head: true, cap: true, held: true, desc: 'Tới tháng Mười Hai là xưởng quà tăng ca, yêu tinh cũng vậy.',
    body: { shirt: '#16a34a', sleeve: '#16a34a', fore: 'skin', pants: W, shin: RED, shoe: '#15803d' }, bodyF: { body: { shirt: '#16a34a', sleeve: '#16a34a', fore: 'skin', pants: '#16a34a', shin: RED, shoe: '#15803d' }, skirt: [L(-38), 0.32, { jag: 0.05 }] },
    build: (t, k, f) => { if (!f) t.skirt('#16a34a', -0.16, 0.3, { jag: 0.05, top: 0.12 }); t.band(0.06, 0.05, RED, 1.08); t.belt(K, GOLD, 0.2); t.elf(); t.gift(RED); } },
  'xm-banhgung': { g: 'u', emoji: '🍪', name: 'Người bánh gừng', tabs: ['fun'], head: true, desc: 'Thơm mùi quế, đừng ai cắn thử nha.',
    body: longS('#b45309', '#b45309', W),
    build: (t) => { t.P('spine', jag(cyl(0.25, 0.25, 0.06, 14, true), 0.035), W, 0, 0.1, 0, 0, 0, 0, t.k.sx * 1.05, 1, t.k.sz * 1.05); t.P('spine', jag(cyl(0.16, 0.18, 0.05, 12, true), -0.03), W, 0, 0.76, 0, 0, 0, 0, t.k.sx, 1, t.k.sz * 1.1); t.btns('#ef4444', [0.6, 0.48, 0.36], 0.03); t.bow('head', '#ef4444', 0.15, 0.44, 0.06, 1, -0.5); } },
  'xm-hopqua': { g: 'u', emoji: '🎁', name: 'Hộp quà biết đi', tabs: ['fun'], head: true, desc: 'Ai đi qua cũng muốn mở.',
    body: { shirt: RED, sleeve: RED, fore: 'skin', pants: K, shin: K, shoe: GOLD },
    build: (t, k) => { const x = 0.66 * k.sx, z = 0.62 * k.sz; t.P('spine', box(x, 0.7, z), RED, 0, 0.38, 0); t.P('spine', box(0.1, 0.71, z + 0.01), GOLD, 0, 0.38, 0); t.P('spine', box(x + 0.01, 0.1, z + 0.01), GOLD, 0, 0.42, 0); t.bow('head', GOLD, 0, 0.5, 0, 1.6); } },
  'xm-caythong': { g: 'u', emoji: '🎄', name: 'Cây thông biết đi', tabs: ['fun'], head: true, desc: 'Đứng yên một góc là thành cây thông văn phòng.',
    body: { shirt: '#15803d', sleeve: '#15803d', fore: '#15803d', pants: '#7c4a2d', shin: '#7c4a2d', shoe: '#7c4a2d' },
    build: (t, k) => {
      const G = '#15803d', s = k.sx;
      t.P('spine', cone(0.44 * s, 0.4, 9), G, 0, -0.08, 0); t.P('spine', cone(0.37 * s, 0.38, 9), G, 0, 0.24, 0); t.P('spine', cone(0.28 * s, 0.38, 9), G, 0, 0.55, 0);
      // quả châu trên mặt nón: [tầng, góc, phần từ đáy lên, màu]; tầng = [tâm y, r đáy, cao]
      const T = [[-0.08, 0.44 * s, 0.4], [0.24, 0.37 * s, 0.38], [0.55, 0.28 * s, 0.38]];
      [[0, 0.5, 0.3, '#ef4444'], [0, -0.7, 0.2, GOLD], [0, 2.5, 0.25, '#60a5fa'], [1, -0.3, 0.35, '#ef4444'], [1, 0.9, 0.3, '#60a5fa'], [2, 0.2, 0.35, GOLD]].forEach(([i, a, f, c]) => {
        const [yc, R, h] = T[i], r = R * (1 - f) + 0.02; t.P('spine', ball(0.035, 6, 4), c, Math.sin(a) * r, yc - h / 2 + h * f, Math.cos(a) * r);
      });
      for (const r of [0, Math.PI / 4]) t.P('head', new THREE.OctahedronGeometry(0.1, 0), GOLD, 0, 0.6, 0, 0, 0, r, 1, 1, 0.35);
    } },
  'xm-tuanloc': { g: 'u', emoji: '🦌', name: 'Tuần lộc mũi đỏ', tabs: ['fun'], head: true, held: true, desc: 'Đêm nay sương dày, mũi đỏ dẫn đường cho cả đội.',
    body: longS('#92400e', '#92400e', '#3b2416'),
    build: (t) => {
      const B = '#7c4a2d';
      for (const d of S) {
        t.P('head', cyl(0.018, 0.028, 0.26, 5), B, 0.15 * d, 0.55, -0.03, 0, 0, -0.45 * d);
        t.P('head', cyl(0.014, 0.02, 0.13, 5), B, 0.27 * d, 0.6, -0.03, 0, 0, -1.2 * d);
        t.P('head', cone(0.05, 0.13, 4), '#a16207', 0.27 * d, 0.32, -0.03, 0, 0, -1.25 * d, 1, 1, 0.5);
      }
      t.P('head', ball(0.045, 8, 6), '#ef4444', 0, 0.15, 0.245);
      t.H(cyl(0.03, 0.065, 0.09, 8), GOLD, 0, -0.38, 0.07); t.H(ball(0.02, 6, 4), '#a16207', 0, -0.43, 0.07);
    } },
  'xm-onggia': { g: 'm', emoji: '🎅', name: 'Ông già Noel', tabs: ['party'], head: true, cap: true, star: true, desc: 'Râu trắng, túi quà sau lưng, ho ho ho tới từng bàn.',
    body: longS(RED, RED, K, { shin: K, hair: '#e5e7eb' }), // tóc bạc (giữ kiểu tóc người dùng)
    build: (t) => {
      const sk = t.skirt(RED, -0.2, 0.32); t.hem(sk); t.cuffs(); t.belt(K, GOLD, 0.16);
      t.P('spine', box(0.08, 0.56, 0.02), FUR, 0, 0.5, t.fz(0.5) + 0.004);
      t.P('head', join(ball(0.2, 10, 8).scale(1, 1.05, 0.32).translate(0, -0.15, 0.215), box(0.13, 0.022, 0.03).translate(0, 0.148, 0.232), box(0.05, 0.03, 0.03).translate(-0.075, 0.138, 0.226), box(0.05, 0.03, 0.03).translate(0.075, 0.138, 0.226)), FUR); // râu (cằm → giữa ngực, đáy bo tròn) + ria mảnh dưới mũi
      t.santa();
      t.P('spine', ball(0.21, 8, 6), '#a16207', 0.08, 0.5, -0.36, 0, 0, 0.3, 1, 1.15, 0.8);
    } },
  'xm-bagia': { g: 'f', emoji: '🤶', name: 'Bà già Noel', tabs: ['party'], head: true, cap: true, held: true, glasses: true, star: true, desc: 'Váy đỏ viền lông, tạp dề trắng, kính tròn. Ông già Noel bận thì bà đi phát quà.',
    body: longS(RED, RED, K, { shin: K, hair: '#e5e7eb' }), // tóc bạc (giữ kiểu tóc người dùng)
    build: (t) => {
      const sk = t.skirt(RED, L(-8), 0.42); t.hem(sk); t.cuffs();
      t.P('spine', box(0.24, 0.42, 0.02), W, 0, 0.36, t.fz(0.36) + 0.006);
      t.P('skirt', box(0.26, sk.L * 0.8, 0.02), W, 0, sk.top - sk.L * 0.42, (sk.rt + (sk.r - sk.rt) * 0.42) * sk.zf + 0.014, -Math.atan((sk.r - sk.rt) * sk.zf / sk.L));
      t.P('head', join(tor(0.055, 0.012).translate(-0.085, 0, 0), tor(0.055, 0.012).translate(0.085, 0, 0), box(0.06, 0.012, 0.01)), '#1f2937', 0, 0.21, 0.235); // kính tròn
      t.santa(); t.mug();
    } },
  'xm-vaynoel': { g: 'f', emoji: '❤️', name: 'Váy Noel lông trắng', tabs: ['party'], head: true, cap: true, desc: 'Váy đỏ xoè viền lông, xoay một vòng là tuyết rơi.',
    body: { shirt: RED, sleeve: RED, fore: 'skin', pants: RED, shin: W, shoe: K },
    build: (t) => { const sk = t.skirt(RED, L(-34), 0.38); t.hem(sk); t.belt(K, GOLD, 0.22); t.cuffs(); t.santa(); } },
  'xm-damnhung': { g: 'f', emoji: '💚', name: 'Đầm nhung xanh', tabs: ['party'], head: true, desc: 'Nhung xanh rêu, nơ đỏ, tiệc cuối năm cứ thế mà toả sáng.',
    body: { shirt: '#14532d', sleeve: '#14532d', fore: 'skin', pants: '#14532d', shin: 'skin', shoe: RED },
    build: (t) => { t.skirt('#14532d', L(-8), 0.38, { n: 8 }); t.bow('spine', RED, 0, 0.74, t.fz(0.74) + 0.02); t.bow('head', RED, 0.15, 0.44, 0.06, 1, -0.5); } },
  'xm-congchua': { g: 'f', emoji: '❄️', name: 'Công chúa tuyết', tabs: ['party'], head: true, held: true, star: true, desc: 'Vẫy đũa một cái, deadline đóng băng tới sau Tết.',
    body: { shirt: '#7dd3fc', sleeve: '#7dd3fc', fore: 'skin', pants: '#38bdf8', shin: 'skin', shoe: '#e0f2fe' },
    build: (t, k) => {
      t.puffs('#bae6fd');
      const sk = t.skirt('#38bdf8', L(-6), 0.48); t.skirt('#7dd3fc', L(-46), 0.4, { grow: 1.04 });
      for (const [a, f] of [[0.5, 0.75], [-0.6, 0.85], [2.6, 0.8]]) t.dot(sk, W, a, f);
      t.P('spine', cyl(0.36 * k.sx, 0.56 * k.sx, 1.0, 4, false).rotateY(Math.PI / 4).scale(1, 1, 0.04), '#e0f2fe', 0, 0.28, -0.25 * k.sz - 0.04, 0.1); // áo choàng mỏng sau lưng (tấm thang)
      t.P('head', jag(cyl(0.13, 0.12, 0.09, 8, true), 0.05, true), '#bae6fd', 0, 0.48, -0.02);
      t.H(cyl(0.008, 0.008, 0.34, 5), '#e0f2fe', 0, -0.32, 0.18, Math.PI / 2 - 0.4); t.H(new THREE.OctahedronGeometry(0.05, 0), '#7dd3fc', 0, -0.25, 0.34, 0, 0, Math.PI / 4, 1, 1, 0.4);
    } },
  'xm-thienthan': { g: 'f', emoji: '😇', name: 'Thiên thần', tabs: ['party'], head: true, desc: 'Cánh nhỏ, hào quang vàng, chỉ hơi tinh nghịch một chút.',
    body: { shirt: W, sleeve: W, fore: 'skin', pants: W, shin: 'skin', shoe: GOLD },
    build: (t, k) => {
      t.skirt(W, L(-8), 0.4, { n: 8 });
      for (const d of S) {
        const a = [0.3 * d * k.sx + 0.08 * d, 0.68, -0.25 * k.sz - 0.08, 0, 0.45 * d, -0.6 * d, 0.72, 1.12, 1];
        t.P('spine', new THREE.CircleGeometry(0.4, 10), '#e0f2fe', ...a);
        t.P('spine', tor(0.4, 0.014, Math.PI * 2, 20), '#fde68a', ...a);
      }
      t.P('head', tor(0.16, 0.022, Math.PI * 2, 16), GOLD, 0, 0.64, -0.02, Math.PI / 2);
    } },
  'xm-mangto': { g: 'f', emoji: '🧥', name: 'Măng tô dạ đỏ', tabs: ['warm'], head: true, cap: true, desc: 'Áo dạ đỏ, khăn len trắng, đi dạo phố Giáng sinh là hợp.',
    body: longS('#b91c1c', '#b91c1c', '#7c4a2d', { shin: K }),
    build: (t) => { t.skirt('#b91c1c', L(-30), 0.32); t.btns(K); t.scarf('#f8fafc'); t.pom('#f8fafc', '#e2e8f0'); } },
  'xm-truotbang': { g: 'f', emoji: '⛸️', name: 'Đồ trượt băng', tabs: ['party'], head: true, desc: 'Váy tím ánh kim, lướt qua bàn ai cũng ngoái nhìn.',
    body: longS('#a78bfa', '#8b5cf6', '#f8fafc', { shin: '#f8fafc' }),
    build: (t) => {
      const sk = t.skirt('#8b5cf6', L(-40), 0.36); for (const [a, f] of [[0.4, 0.6], [-0.5, 0.75], [2.8, 0.7]]) t.dot(sk, '#f5f3ff', a, f, 0.02);
      for (const j of ['kneeL', 'kneeR']) t.P(j, box(0.025, 0.02, 0.32), '#cbd5e1', 0, -0.545, 0.06);
      t.muff();
    } },
  'xm-vestdo': { g: 'm', emoji: '🤵', name: 'Vest tiệc Giáng sinh', tabs: ['warm'], held: true, desc: 'Vest đỏ rượu, nơ đen, ly ca cao, sẵn sàng cho tiệc cuối năm.',
    body: longS('#7f1d1d', K),
    build: (t) => { t.P('spine', box(0.13, 0.26, 0.02), W, 0, 0.64, t.fz(0.64) + 0.002, 0.25); t.bow('spine', K, 0, 0.72, t.fz(0.72) + 0.03, 0.7); t.btns(GOLD, [0.48, 0.38, 0.28]); t.mug(); } },
  'xm-daxam': { g: 'm', emoji: '🧥', name: 'Măng tô dạ + khăn kẻ', tabs: ['warm'], held: true, desc: 'Măng tô xám, khăn kẻ đỏ, tay xách quà về cho cả nhà.',
    body: longS('#4b5563', '#1f2937', '#3b2416'),
    build: (t) => { t.skirt('#4b5563', -0.48, 0.32); t.btns(K); t.scarf(RED, K); t.gift(RED); } },
};
// 🎀 Bộ 21 Hầu gái Noel RẤT CHI TIẾT kiểu kawaii Nhật ("càng detail càng tốt", nguồn mockups/noel/haugai.html): nữ ≈30 khối, nam butler ≈12; ngân sách riêng ≤ 4.000 đỉnh, vẫn MỘT SkinnedMesh (check-outfit có ngoại lệ).
const CR = '#c81e3a', CR2 = '#9f1239', PINE = '#166534';
const colored = (g, c) => { const n = g.index ? g.toNonIndexed() : g, col = new THREE.Color(c), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([col.r, col.g, col.b], i); n.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'color'].includes(k)) n.deleteAttribute(k); return n; };
const cj = (...pairs) => mergeGeometries(pairs.map(([g, c]) => colored(g, c)), false); // gộp nhiều màu thành MỘT khối
const jagC = (g, d) => { const p = g.attributes.position, n = g.parameters.radialSegments + 1, s = p.count - n; for (let i = s; i < s + n; i++) if ((i % n) & 1) p.setY(i, p.getY(i) + d); return g; };
// Váy chuông: bán kính tăng theo t^1,8 (hẹp ở hông, bồng ở gấu) → tay buông ngoài váy, đồ cầm không cắm vào váy.
function bellGeo(rt, r, Lh, n, jagD = 0, theta = null) { const g = theta ? new THREE.CylinderGeometry(1, 1, Lh, n, 4, true, theta[0], theta[1]) : new THREE.CylinderGeometry(1, 1, Lh, n, 4, true); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = (Lh / 2 - p.getY(i)) / Lh, rad = rt + (r - rt) * Math.pow(u, 1.8), x = p.getX(i), z = p.getZ(i), l = Math.hypot(x, z) || 1; p.setX(i, x / l * rad); p.setZ(i, z / l * rad); }
  if (jagD) { const m = g.parameters.radialSegments + 1, st = p.count - m; for (let i = st; i < st + m; i++) if ((i % m) & 1) p.setY(i, p.getY(i) + jagD); }
  g.computeVertexNormals(); return g; }
const bellR = (sk, u) => sk.rt + (sk.r - sk.rt) * Math.pow(u, 1.8);
// Nơ thật: 2 vòng xuyến dẹt (quai nơ) + nút + 2 đuôi cắt chéo, MỘT khối
function bowLoops(s, c, c2 = c, tails = true) { const lp = (d) => new THREE.TorusGeometry(0.075 * s, 0.03 * s, s < 1 ? 3 : 4, s < 1 ? 6 : 8).scale(1.25, 0.75, 0.45).rotateZ(d * 0.25).translate(d * 0.09 * s, 0.005 * s, 0);
  const parts = [[lp(-1), c], [lp(1), c], [new THREE.SphereGeometry(0.035 * s, 6, 4).scale(1, 1.1, 0.7), c2]];
  if (tails) for (const d of [-1, 1]) parts.push([new THREE.BoxGeometry(0.045 * s, 0.17 * s, 0.012 * s).translate(0, -0.085 * s, 0).rotateZ(d * 0.32).translate(d * 0.02 * s, -0.02 * s, -0.004), c]);
  return cj(...parts); }
// Bèo ren: vỏ sò nhỏ dẹt sát nhau (không còn hạt tròn)
const scallop = (n, w, c = '#ffffff') => cj(...Array.from({ length: n }, (_, i) => [new THREE.CylinderGeometry(0.022, 0.022, 0.008, 6, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(-w / 2 + (w * i) / (n - 1), 0, 0), c]));
function miniHat(rz) { // mũ Noel mini nghiêng: nón cong + vành lông + quả bông (MỘT khối 3 màu)
  const h = 0.27, r = 0.13, g = new THREE.ConeGeometry(r, h, 8).translate(0, h / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h; p.setX(i, p.getX(i) + 0.09 * t * t); p.setY(i, p.getY(i) - 0.05 * t * t); }
  return cj([g, CR], [new THREE.TorusGeometry(r, 0.022, 4, 12).rotateX(Math.PI / 2), W], [new THREE.SphereGeometry(0.04, 6, 4).translate(0.09, h - 0.05, 0), W]);
}
OUTFITS_XM['xm-haugai'] = { g: 'u', emoji: '🎀', name: 'Hầu gái Noel', tabs: ['party'], head: true, held: true, rare: true,
  desc: 'Váy chuông đỏ ren, nơ lưng to, mũ Noel mini, tách trà bánh gừng. "Okaerinasai, chúc Giáng sinh vui!"',
  body: { shirt: K, sleeve: W, fore: W, pants: K, shin: K, shoe: K }, // nam: butler (gi lê đen, sơ mi trắng, găng trắng)
  bodyF: { body: { shirt: CR, sleeve: CR, fore: 'skin', pants: CR, shin: W, shoe: CR } }, // nữ: tất trắng dài, giày búp bê đỏ
  build: (t, k, f) => {
    const PINK = '#fecdd3', SILVER = '#d1d5db', COOKIE = '#b45309';
    const ruffle = (n, r, y, z0, rr = 0.018) => Array.from({ length: n }, (_, i) => [new THREE.SphereGeometry(rr, 6, 4).translate(-r + (2 * r * i) / (n - 1), y, z0), W]); // dải bèo ren = hàng hạt nhỏ
    if (f) {
      // ── VÁY: lót ren 2 tầng + váy đỏ + viền ren gấu + 6 bông tuyết
      const top = 0.2, rt = 0.258 * k.sx, zf = k.sz / k.sx;
      const mkSk = (len, r, c, jagD, grow = 1) => { const Lh = top - L(len) / k.s, g = bellGeo(rt * grow, r, Lh, 16, jagD); t.P('skirt', g, c, 0, top - Lh / 2, 0, 0, 0, 0, 1, 1, zf); return { top, L: Lh, y: top - Lh, rt: rt * grow, r, zf }; };
      mkSk(-40, 0.47, W, -0.035, 0.98); mkSk(-43, 0.49, W, -0.03, 0.99);          // lót ren 2 tầng
      const sk = mkSk(-46, 0.5, CR, 0, 1.02);                                       // váy chuông đỏ, bồng ở gấu
      t.P('skirt', jagC(new THREE.CylinderGeometry(sk.r + 0.01, sk.r + 0.016, 0.05, 20, 1, true), -0.022), W, 0, sk.y + 0.02, 0, 0, 0, 0, 1, 1, sk.zf); // viền ren gấu
      for (let i = 0; i < 6; i++) { const a = Math.PI * (0.62 + i * 0.25), u = 0.62, rr = bellR(sk, u) + 0.012; t.P('skirt', cj([new THREE.OctahedronGeometry(0.022, 0), W], [new THREE.BoxGeometry(0.05, 0.008, 0.008), W], [new THREE.BoxGeometry(0.008, 0.05, 0.008), W]), W, Math.sin(a) * rr, sk.top - sk.L * u, Math.cos(a) * rr * sk.zf); }
      // ── TẠP DỀ: phủ trước váy, gấu ren răng cưa + bèo 2 mép + túi tim
      const apL = sk.L * 0.84, ap = bellGeo(sk.rt + 0.014, bellR(sk, 0.84) + 0.014, apL, 12, -0.032, [-0.85, 1.7]);
      t.P('skirt', ap, W, 0, sk.top - apL / 2, 0, 0, 0, 0, 1, 1, sk.zf);
      const pz = (bellR(sk, 0.55) + 0.014) * sk.zf + 0.012;
      t.P('skirt', cj([new THREE.BoxGeometry(0.12, 0.09, 0.012), W], [new THREE.SphereGeometry(0.018, 6, 4).translate(-0.012, 0.006, 0.008), CR], [new THREE.SphereGeometry(0.018, 6, 4).translate(0.012, 0.006, 0.008), CR], [new THREE.ConeGeometry(0.024, 0.03, 4).rotateZ(Math.PI).translate(0, -0.014, 0.008), CR]), W, 0.06, sk.top - sk.L * 0.55, pz, -0.18); // túi tạp dề + tim đỏ
      // ── YẾM + DÂY VAI BÈO + 2 cúc vàng
      t.P('spine', cj([new THREE.BoxGeometry(0.24, 0.26, 0.02), W], [new THREE.BoxGeometry(0.17, 0.19, 0.022).translate(0, -0.01, 0.002), PINK], [scallop(8, 0.22).translate(0, 0.14, 0.004), W]), W, 0, 0.44, t.fz(0.44) + 0.006); // yếm viền ren + bèo mép trên
      for (const d of S) t.P('spine', cj([new THREE.BoxGeometry(0.045, 0.24, 0.016), W], ...Array.from({ length: 6 }, (_, i) => [new THREE.CylinderGeometry(0.02, 0.02, 0.008, 6, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(d > 0 ? -Math.PI / 2 : Math.PI / 2).translate(0.024 * d, -0.11 + i * 0.044, 0.002), W]), [new THREE.SphereGeometry(0.016, 6, 4).translate(0, -0.08, 0.012), GOLD]), W, 0.095 * d, 0.62, t.fz(0.62) + 0.008, -0.25, 0, -0.12 * d); // dây vai bèo + cúc
      // ── THẮT LƯNG RUY BĂNG XANH THÔNG + nút nơ nhỏ bên hông trái
      t.band(0.2, 0.05, PINE, 1.07);
      t.P('spine', bowLoops(0.7, PINE), PINE, 0.19 * k.sx, 0.2, 0.13, 0, 0.6, 0);
      // ── NƠ LƯNG THẬT TO 2 lớp + 2 đuôi ruy băng
      t.P('spine', cj([bowLoops(1.65, W, W), W], [bowLoops(0.95, PINK, PINK, false).translate(0, 0.005, 0.025), PINK]), W, 0, 0.25, -t.fz(0.25) - 0.04, 0, Math.PI, 0); // ⑤ nơ lưng 2 lớp thật (quai xuyến) + đuôi
      // ── TAY: phồng đỏ có sọc ren trắng + bo ren cổ tay + nơ nhỏ cổ tay
      for (const j of ['shL', 'shR']) t.P(j, cj([new THREE.SphereGeometry(0.12, 10, 6).scale(k.arm, 0.9, k.arm), CR], [jagC(new THREE.CylinderGeometry(0.115 * k.arm, 0.11 * k.arm, 0.03, 12, 1, true), -0.015).translate(0, -0.1, 0), W]), CR, 0, -0.07, 0);
      for (const j of ['elL', 'elR']) t.P(j, cj([jagC(new THREE.CylinderGeometry(0.08, 0.088, 0.06, 12, 1, true), -0.02), W], [bowLoops(0.35, CR, CR, false).translate(0, 0.02, 0.085), CR]), W, 0, -0.06, 0, 0, 0, 0, k.arm, 1, k.arm);
      // ── CHÂN: viền ren tất dưới gối + nơ đỏ trên mũi giày búp bê
      for (const j of ['kneeL', 'kneeR']) t.P(j, cj([jagC(new THREE.CylinderGeometry(0.082, 0.085, 0.04, 12, 1, true), -0.016).translate(0, -0.14, 0), W], [bowLoops(0.45, W, GOLD, false).translate(0, -0.44, 0.1), W]), W, 0, 0, 0, 0, 0, 0, k.leg, 1, k.leg);
    } else {
      // ── NAM · butler kawaii: tạp dề ngắn viền ren + nơ lưng, đuôi áo đuôi tôm, dây đồng hồ vàng, 3 cúc vàng
      t.P('skirt', jagC(new THREE.CylinderGeometry(0.27 * k.sx, 0.29 * k.sx, 0.3, 8, 1, true, -0.8, 1.6), -0.03), W, 0, 0.02, 0, 0, 0, 0, 1, 1, k.sz / k.sx);
      t.bow1('spine', W, 0, 0.16, -t.fz(0.16) - 0.02, 1.3);
      for (const d of S) t.P('skirt', new THREE.BoxGeometry(0.12, 0.42, 0.02), K, 0.07 * d, -0.08, -0.24 * k.sz - 0.03, 0.1, 0, 0.06 * d); // đuôi tôm
      t.P('spine', cj(...[0.58, 0.48, 0.38].map((y) => [new THREE.SphereGeometry(0.02, 6, 4).translate(0, y, t.fz(y)), GOLD]), [new THREE.TorusGeometry(0.06, 0.006, 3, 10, Math.PI).rotateZ(Math.PI).translate(0.07, 0.44, t.fz(0.44) + 0.004), GOLD]), GOLD);
    }
    // ── CỔ: cổ tròn trắng + bèo ren + nơ ngực đỏ rượu + chuông vàng
    t.collarW(W);
    t.P('spine', scallop(10, 0.24), W, 0, 0.745, t.fz(0.745) + 0.012);
    t.P('spine', cj([bowLoops(0.85, CR2), CR2], [new THREE.SphereGeometry(0.03, 10, 8).translate(0, -0.06, 0.018), GOLD], [new THREE.TorusGeometry(0.012, 0.004, 3, 8).translate(0, -0.03, 0.018), GOLD]), CR2, 0, 0.7, t.fz(0.7) + 0.035);
    // ── ĐẦU (nữ): headdress ren 2 lớp + 2 đuôi ruy băng sau đầu + nơ tóc đỏ 2 bên + ô rô
    if (f) {
      const band = new THREE.TorusGeometry(0.27, 0.035, 4, 12, Math.PI); { const p = band.attributes.position; for (let i = 0; i < p.count; i++) if (i % 2) p.setY(i, p.getY(i) * 1.06); }
      const fr = new THREE.TorusGeometry(0.29, 0.022, 3, 14, Math.PI); { const p = fr.attributes.position; for (let i = 0; i < p.count; i++) if (i % 2) p.setY(i, p.getY(i) * 1.1); }
      t.P('head', cj([band, W], [fr.translate(0, 0, -0.03), PINK], [new THREE.OctahedronGeometry(0.05, 0).scale(1.4, 0.6, 0.3).rotateZ(0.5).translate(-0.2, 0.2, 0.05), PINE], [new THREE.OctahedronGeometry(0.05, 0).scale(1.4, 0.6, 0.3).rotateZ(-0.5).translate(-0.13, 0.22, 0.05), PINE], [new THREE.SphereGeometry(0.022, 6, 4).translate(-0.165, 0.215, 0.08), CR], [new THREE.SphereGeometry(0.02, 6, 4).translate(-0.145, 0.205, 0.085), CR]), W, 0, 0.21, 0.02, -0.3);
      t.P('head', cj([new THREE.BoxGeometry(0.05, 0.3, 0.012).rotateZ(0.15).translate(0.06, -0.15, 0), W], [new THREE.BoxGeometry(0.05, 0.3, 0.012).rotateZ(-0.15).translate(-0.06, -0.15, 0), W]), W, 0, 0.3, -0.27); // 2 đuôi ruy băng sau đầu
      for (const d of S) t.P('head', bowLoops(0.75, CR), CR, 0.265 * d, 0.13, 0.0, 0, (Math.PI / 2) * d, 0); // nơ tóc 2 bên
    }
    // ── mũ Noel mini nghiêng
    t.P('head', miniHat(), CR, f ? 0.12 : 0.08, f ? 0.42 : 0.44, 0.02, 0, 0, f ? -0.55 : -0.35);
    // ── ĐỒ CẦM: khay bạc + tách trà có hơi + bánh gừng (thay đồ cầm theo role)
    // ── ĐỒ CẦM: tách trà trên đĩa con bạc + bánh gừng nhỏ, cầm ngang lòng bàn tay, lệch RA NGOÀI và lên trước (không cắm vào váy / người)
    t.H(cj([new THREE.CylinderGeometry(0.075, 0.068, 0.012, 12), SILVER], [new THREE.TorusGeometry(0.072, 0.006, 3, 12).rotateX(Math.PI / 2).translate(0, 0.006, 0), SILVER],
      [new THREE.CylinderGeometry(0.034, 0.026, 0.045, 8).translate(-0.012, 0.03, 0), W], [new THREE.TorusGeometry(0.015, 0.005, 3, 8).rotateY(Math.PI / 2).translate(0.026, 0.032, 0), W], [new THREE.CylinderGeometry(0.031, 0.031, 0.004, 8).translate(-0.012, 0.05, 0), COOKIE],
      [new THREE.CylinderGeometry(0.016, 0.016, 0.008, 8).translate(0.04, 0.012, -0.03), COOKIE], [new THREE.SphereGeometry(0.012, 6, 4).translate(0.04, 0.034, -0.03), COOKIE]),
      SILVER, 0.07, -0.31, 0.06);
  } };
// 💞 4 bộ NAM "bản đôi" của 4 bộ nữ (mockup noel/11-do-doi-noel.png): cùng giá / suất với bộ nữ; cặp đồ đôi ở src/season/xm-doi.js (XM_DOI).
Object.assign(OUTFITS_XM, {
  'xm-hoangtu': { g: 'm', emoji: '🤴', name: 'Hoàng tử tuyết', tabs: ['party'], head: true, desc: 'Đi đâu cũng có tuyết rơi theo, công chúa chờ ở phía bên kia.',
    body: longS('#7dd3fc', '#0ea5e9', '#e0f2fe'),
    build: (t, k) => {
      t.P('spine', cyl(0.36 * k.sx, 0.56 * k.sx, 1.0, 4, false).rotateY(Math.PI / 4).scale(1, 1, 0.04), '#e0f2fe', 0, 0.28, -0.25 * k.sz - 0.04, 0.1); // áo choàng mỏng (như Công chúa tuyết)
      t.btns(W);
      t.P('head', jag(cyl(0.13, 0.12, 0.09, 8, true), 0.05, true), '#bae6fd', 0, 0.48, -0.02); // vương miện bông tuyết
    } },
  'xm-thiensu': { g: 'm', emoji: '😇', name: 'Thiên sứ', tabs: ['party'], head: true, desc: 'Hào quang hơi lệch vì bay vội tới văn phòng.',
    body: longS(W, W, GOLD),
    build: (t, k) => {
      t.skirt(W, -0.3, 0.3, { n: 8 }); // áo trắng dài (tà áo tới giữa đùi)
      for (const d of S) {
        const a = [0.3 * d * k.sx + 0.08 * d, 0.68, -0.25 * k.sz - 0.08, 0, 0.45 * d, -0.6 * d, 0.6, 0.95, 1]; // cánh nhỏ hơn Thiên thần một chút
        t.P('spine', new THREE.CircleGeometry(0.4, 10), '#e0f2fe', ...a);
        t.P('spine', tor(0.4, 0.014, Math.PI * 2, 20), '#fde68a', ...a);
      }
      t.P('head', tor(0.16, 0.022, Math.PI * 2, 16), GOLD, 0.03, 0.64, -0.02, Math.PI / 2, 0, 0.12); // hào quang hơi lệch
    } },
  'xm-truotnam': { g: 'm', emoji: '⛸️', name: 'Trượt băng nam', tabs: ['party'], head: true, desc: 'Lướt một vòng quanh pantry không vấp ai.',
    body: longS('#8b5cf6', '#4c1d95', '#f8fafc'),
    build: (t) => {
      t.btns('#f5f3ff');
      for (const j of ['kneeL', 'kneeR']) t.P(j, box(0.025, 0.02, 0.32), '#cbd5e1', 0, -0.545, 0.06); // lưỡi trượt
      t.muff();
    } },
  'xm-vestnhung': { g: 'm', emoji: '💚', name: 'Vest nhung xanh', tabs: ['party'], desc: 'Nhung xanh rêu, nơ đỏ, sẵn sàng cho tiệc cuối năm.',
    body: longS('#14532d', '#111827'),
    build: (t) => {
      t.P('spine', box(0.13, 0.26, 0.02), W, 0, 0.64, t.fz(0.64) + 0.002, 0.25); // cổ áo sơ mi
      t.bow('spine', RED, 0, 0.72, t.fz(0.72) + 0.03, 0.7);
      t.btns(GOLD, [0.48, 0.38, 0.28]);
    } },
});
export const XM_TABS = [['all', 'Tất cả'], ['warm', '🧶 Ấm áp'], ['fun', '🤪 Vui nhộn'], ['party', '👗 Váy tiệc']];

/** Bản hiệu lực của bộ cho giới tính (bộ Chung: nữ có bodyF). */
export function lookOf(id, female) {
  const o = OUTFITS_XM[id]; if (!o) return null;
  return female && o.bodyF ? { ...o, ...o.bodyF } : o;
}

let MAT = null;
const mat = () => (MAT ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02, flatShading: true, side: THREE.DoubleSide }));
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Các khối món kèm của bộ id cho nhân vật cỡ k (không cần nhân vật thật: check-outfit đếm khối). */
export function partsOf(id, k) {
  const v = lookOf(id, k.f); if (!v) return [];
  const t = kit(k); t.k = k;
  if (v.skirt) t.skirt(v.body.pants, ...v.skirt);
  v.build(t, k, k.f);
  return t.parts;
}

/** Gộp khối thành MỘT hình skinned trong không gian gắn xương của mesh thân sk (cùng bộ xương). */
function skinnedGeo(sk, parts, k) {
  // bindMatrix cố định lúc bind (bindMatrixInverse chế độ 'attached' được three cập nhật theo vị trí hiện tại → không dùng)
  const bindInv = sk.bindMatrix.clone().invert(), toBind = sk.skeleton.boneInverses.map((b) => new THREE.Matrix4().copy(b).invert().premultiply(bindInv));
  const m = new THREE.Matrix4(), col = new THREE.Color(), geos = [];
  for (const pt of parts) {
    const g = pt.g.index ? pt.g.toNonIndexed() : pt.g.clone();
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(a)) g.deleteAttribute(a);
    g.applyMatrix4(m.compose(pt.p, pt.q, pt.s));
    const p = g.attributes.position, n = p.count;
    if (!g.attributes.color) { col.set(pt.c); const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    if (pt.j === 'skirt') { // đỉnh trên theo thân, giữa theo đùi, gấu (dưới gối) theo cẳng chân; trái / phải theo x
      for (let i = 0; i < n; i++) {
        const y = p.getY(i) * k.s, sL = Math.min(1, Math.max(0, 0.5 + p.getX(i) / 0.24));
        const wS = 1 - sm(-0.04, -0.2, y), wK = sm(-0.42, -0.6, y), wH = Math.max(0, 1 - wS - wK);
        const ws = [[J.spine, wS], [J.hipL, wH * sL], [J.hipR, wH * (1 - sL)], [J.kneeL, wK * sL], [J.kneeR, wK * (1 - sL)]].filter((x) => x[1] > 1e-3).slice(0, 4);
        const tot = ws.reduce((a, x) => a + x[1], 0) || 1;
        ws.forEach(([b, w], c) => { si[i * 4 + c] = b; sw[i * 4 + c] = w / tot; });
      }
    } else { const b = J[pt.j]; for (let i = 0; i < n; i++) { si[i * 4] = b; sw[i * 4] = 1; } }
    g.applyMatrix4(toBind[pt.j === 'skirt' ? J.spine : J[pt.j]]);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geos.push(g);
  }
  const out = geos.length ? mergeGeometries(geos, false) : null;
  geos.forEach((g) => g.dispose());
  return out;
}

const tint = new THREE.Color();
/** Mặc bộ id cho nhân vật c (createCharacter). av: avatar đã resolve. Gọi một lần; đổi / cởi bộ thì world dựng lại nhân vật. */
export function dress(c, id, av = {}) {
  const o = OUTFITS_XM[id], w = c?.wear;
  if (!o || !w || c.xm) return false;
  const sk = c.root.children.find((x) => x.isSkinnedMesh); if (!sk) return false;
  c.xm = id;
  const f = !!c.female, v = lookOf(id, f);
  // 1) Thân: tô bản gốc
  for (const [part, val] of Object.entries(v.body)) {
    const list = w.byMat[part]; if (!list) continue;
    tint.set(val === 'skin' ? c.skinColor : val);
    for (const [s, n] of list) for (let i = s; i < s + n; i++) w.baseColor.set([tint.r, tint.g, tint.b], i * 3);
  }
  // 2) Ẩn trong bản gốc: dồn đỉnh về một điểm (mesh riêng thì tắt và bỏ khỏi danh sách để đồ tập không bật lại)
  const hide = ['extras', o.held && 'held', o.head && 'hat', o.glasses && 'glasses', o.cap && ['spiky', 'curly', 'bun'].includes(av.hairStyle) && 'hairOut'].filter(Boolean);
  for (const tg of hide) {
    const list = w.hide[tg] || [];
    for (const r of list) {
      if (!Array.isArray(r)) { r.visible = false; continue; }
      const [s, n] = r, x = w.basePos[s * 3], y = w.basePos[s * 3 + 1], z = w.basePos[s * 3 + 2];
      for (let i = s; i < s + n; i++) w.basePos.set([x, y, z], i * 3);
    }
    w.hide[tg] = list.filter(Array.isArray);
  }
  // 3) Món kèm: MỘT SkinnedMesh chung xương
  const gs = c.gs || {}, tw = c.tw || 1, b = c.build || 1;
  const k = { f, s: c.scale || 1, sx: b * (f ? 0.95 : 1) * tw, sz: b * (f ? 0.78 : 0.8) * tw, arm: gs.arm || 1, leg: (gs.leg || 1) * (gs.thigh || 1), hand: c.mugDefault ? 'elR' : 'elL' };
  const geo = skinnedGeo(sk, partsOf(id, k), k);
  if (geo) {
    const mesh = new THREE.SkinnedMesh(geo, mat());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.2);
    mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.dynamic = true;
    sk.parent.add(mesh); mesh.bind(sk.skeleton, sk.bindMatrix);
    (w.hide.extras ||= []).push(mesh);
    c.xmMesh = mesh;
  }
  // 4) Áp ngay nếu đang mặc đồ thường; đang mặc đồ tập thì để khung sau setOutfit áp lại (c.outfit khác mọi kind)
  if (c.outfit == null) {
    const col = w.geo.attributes.color, pos = w.geo.attributes.position;
    col.array.set(w.baseColor); pos.array.set(w.basePos); col.needsUpdate = true; pos.needsUpdate = true;
  } else { c.outfit = undefined; if (c.xmMesh) c.xmMesh.visible = false; }
  return true;
}
