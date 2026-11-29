// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌱 Nông Trại: hình 29 loại cây × 3 trạng thái (mockup cay-3-trang-thai/45).
// Thuần (không three): mỗi cây = danh sách "khối" dựng từ 3 khối chung dùng cho cả làng (mỗi khối một InstancedMesh ở cropmesh.js):
//   m 0 = cục / lá (khối 20 mặt, dẹt thành lá), m 1 = thân / que / giàn (trụ 6 cạnh, gốc ở đáy), m 2 = trái / hoa (cầu 80 mặt).
// Khối: { m, p: [x, y, z], e: [ex, ey, ez] (Euler YXZ), s: [sx, sy, sz], r: vai, c: '#màu' }; đơn vị là px của mockup (× K ra mét), y lên trên.
// Vai (đổi màu theo trạng thái ở tintOf): l lá, s thân xanh, w gỗ / giàn (giữ màu), f trái (màu crop.col), h hoa / nụ, k phần cố định khác.
import { CROPS } from './rules.js';

export const K = 0.015; // m / px mockup: cây thường cao ~0,6–1 m, cây cao (tall) ~1,5–1,9 m (đo trong game 14/11: 0,013 trông nhỏ so với nhãn luống)
const G1 = '#7cc65a', G2 = '#3f8f3a', ST = '#5a8a2a', WOOD = '#b88a5a', TRUNK = '#8a5a2b', TAU = Math.PI * 2;

// 8 họ hình (thiết kế mục "8 họ hình") và hình trái riêng (mục "Trái riêng"; cây không có FR riêng thì là bộ phận ăn được của họ).
export const FAM = {
  raumuong: 'leafy', hanhla: 'leafy', suhao: 'head', caibap: 'head', suplo: 'head', carot: 'root', khoailang: 'root',
  otchuong: 'bush', cachua: 'bush', dautay: 'bush', dauhalan: 'bush', duahau: 'vine', bingo: 'vine', duachuot: 'vine',
  ngo: 'stalk', lua: 'stalk', cucvang: 'stalk', camsanh: 'tree', quyt: 'tree', man: 'tree', nhan: 'tree', le: 'tree', hong: 'tree', hatde: 'tree', taomeo: 'tree',
  thanhlong: 'special', dua: 'special', duaxiem: 'special', chanhday: 'special',
};
export const FRUIT = {
  camsanh: 'leafball', quyt: 'leafball', man: 'ball', taomeo: 'ball', le: 'pear', hong: 'persimmon', hatde: 'chestnut', nhan: 'longan',
  cachua: 'tomato', otchuong: 'pepper', dautay: 'strawberry', dauhalan: 'pod', duachuot: 'cucumber', duahau: 'melon', bingo: 'pumpkin',
  dua: 'pineapple', thanhlong: 'dragon', duaxiem: 'coconut', chanhday: 'passion',
  raumuong: 'leaves', hanhla: 'stalks', carot: 'carrot', khoailang: 'tuber', suhao: 'bulb', caibap: 'cabbage', suplo: 'florets', ngo: 'cob', lua: 'grain', cucvang: 'bloom',
};
const OPT = { // tán / hoa / cỡ trái theo mockup
  camsanh: { bloom: '#ffffff' }, quyt: { bloom: '#ffffff', canopy: ['#5aa848', '#3f8a35'] }, man: { bloom: '#ffffff', canopy: ['#7cc65a', '#5aa040'] },
  nhan: { canopy: ['#4f9a35', '#3a7a2a'] }, hong: { canopy: ['#8ab84a', '#6a9a3a'] }, taomeo: { bloom: '#ffffff', fs: 0.85 }, le: { bloom: '#ffffff' },
  dautay: { fs: 1.1 }, duahau: { fs: 1.25 }, bingo: { fs: 1.25 },
};

// Trạng thái hình từ F.stageOf: mầm (seed nhỏ hơn sprout) · đang lớn (0,62 → 1 theo pct; hoa / nụ từ pct ≥ 0,5) · chín + độ tươi fr (do-tuoi)
// 0 tươi (ripe) · 1 héo (wilt) · 2 dập (mush) · 3 thối = hư (dead: cây chín sụp xuống, trái rụng thối dưới đất).
export const FR_OF = { ripe: 0, wilt: 1, mush: 2, dead: 3 };
export function visOf(s) {
  const st = s?.st;
  if (st === 'seed' || st === 'sprout') return { vs: 'sprout', g: st === 'seed' ? 0.7 : 1, fl: false };
  if (st === 'grow') { const p = s.pct || 0, u = Math.min(1, Math.max(0, (p - 0.4) / 0.6)); return { vs: 'grow', g: Math.round((0.62 + 0.38 * u) * 25) / 25, fl: p >= 0.5 }; }
  return { vs: 'ripe', g: 1, fl: false, fr: FR_OF[st] || 0 };
}
// Dáng theo độ tươi: nghiêng quanh gốc (rad) và chiều cao còn lại; cropmesh.js nhân vào ma trận luống (trừ khối nằm đất gd).
export const SAG = [[0, 1], [0.087, 0.93], [0.157, 0.82], [0.279, 0.48]];

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };
// Màu theo trạng thái (do-tuoi): héo lá → #a8b860, trái nhạt 30 %; dập lá vàng nâu, trái thâm (trộn ~40 % về nâu thâm #6a3a1c; hạt dẻ vốn #7a4a2a nên lấy sẫm hơn thiết kế chút); hư xám nâu #7a6a5a.
export function tintOf(st, role, c) {
  if (st === 'dead') return role === 'k' ? c : mix(c, '#7a6a5a', role === 'w' ? 0.55 : 0.82);
  if (role === 'w' || role === 'k') return c;
  if (st === 'wilt') return role === 'f' ? mix(c, '#efe6cf', 0.3) : mix(c, '#a8b860', 0.7);
  if (st === 'mush') return role === 'f' ? mix(c, '#6a3a1c', 0.42) : mix(c, '#a08a3a', 0.72);
  if (st === 'dry') return role === 'l' || role === 's' ? mix(c, '#a8b860', 0.35) : c; // đất khô (kho-am): lá / thân nhạt ngả vàng 35 %, cây rũ ở cropmesh.js
  if (st === 'spot') return role === 'l' ? mix(c, '#b5a04a', 0.6) : c; // lá có sâu: lốm đốm (2 lá đầu)
  return c;
}

function kit(low) {
  const P = [];
  const put = (m, x, y, z, ex, ey, ez, sx, sy, sz, r, c) => P.push({ m, p: [x, y, z], e: [ex, ey, ez], s: [sx, sy, sz], r, c });
  const dir = (phi, th) => [Math.sin(th) * Math.cos(phi), Math.cos(th), -Math.sin(th) * Math.sin(phi)]; // = trục y sau Ry(phi)·Rz(−th)
  const k = {
    P, low,
    ball: (x, y, z, r, c, role = 'f', m = 2) => put(m, x, y, z, 0, 0, 0, r, r, r, role, c),
    ell: (x, y, z, sx, sy, sz, c, role = 'f', m = 2, phi = 0, th = 0) => put(m, x, y, z, 0, phi, -th, sx, sy, sz, role, c),
    // que từ gốc (x, y, z) theo hướng (phi quanh trục đứng, th nghiêng khỏi phương đứng), trả ngọn
    stem: (x, y, z, phi, th, len, r, c = ST, role = 's') => { put(1, x, y, z, 0, phi, -th, r, len, r, role, c); const d = dir(phi, th); return [x + d[0] * len, y + d[1] * len, z + d[2] * len]; },
    // lá: elip dẹt từ gốc theo hướng, dài L rộng w (mặt lá vuông góc trục x cục bộ: nghiêng nhiều thì ngửa lên trời)
    leaf: (x, y, z, phi, th, L, w, c = G1, role = 'l') => { const d = dir(phi, th); put(0, x + d[0] * L / 2, y + d[1] * L / 2, z + d[2] * L / 2, 0, phi, -th, Math.max(0.8, w * 0.22), L / 2, w / 2, role, c); },
    blob: (x, y, z, r, c, role = 'l') => put(0, x, y, z, 0, 0, 0, r, r, r, role, c),
    flower: (x, y, z, r, c = '#ffffff', mid = '#ffd23f', role = 'h') => { put(2, x, y, z, 0, 0, 0, r * 1.6, r * 0.45, r * 1.6, role, c); put(2, x, y + r * 0.35, z, 0, 0, 0, r * 0.7, r * 0.5, r * 0.7, 'h', mid); },
  };
  return k;
}

// ---------- trái riêng (tâm x, y, z; cỡ s; màu c) ----------
const FR = {
  ball: (k, x, y, z, s, c) => k.ball(x, y, z, 6 * s, c),
  leafball: (k, x, y, z, s, c) => { k.ball(x, y, z, 6 * s, c); if (!k.low) k.leaf(x, y + 5 * s, z, 0.6, 1.1, 6 * s, 3.5 * s, G1); },
  pear: (k, x, y, z, s, c) => { k.ell(x, y - 1.5 * s, z, 6 * s, 6 * s, 6 * s, c); k.ell(x, y + 4 * s, z, 3.8 * s, 5 * s, 3.8 * s, c); },
  persimmon: (k, x, y, z, s, c) => { k.ell(x, y, z, 7 * s, 5.5 * s, 7 * s, c); k.ell(x, y + 5 * s, z, 4.5 * s, 1.3 * s, 4.5 * s, G2, 'l', 0); },
  chestnut: (k, x, y, z, s, c) => { k.ell(x, y, z, 6.5 * s, 6.5 * s, 6.5 * s, '#9ab84a', 'l', 0); k.ell(x, y + 4.5 * s, z, 3.8 * s, 3.2 * s, 3.8 * s, c); },
  longan: (k, x, y, z, s, c) => { for (const [dx, dy, dz] of k.low ? [[-2.5, 0, 0], [2.5, 0, 1], [0, 3, 0]] : [[-3, 0, 0], [3, 0, 1], [0, -3.5, -1], [0, 3, 0]]) k.ball(x + dx * s, y + dy * s, z + dz * s, 3.4 * s, c); },
  tomato: (k, x, y, z, s, c) => { k.ball(x, y, z, 6 * s, c); k.ell(x, y + 5.6 * s, z, 4 * s, 1 * s, 4 * s, G2, 'l', 0); },
  pepper: (k, x, y, z, s, c) => { k.ell(x, y, z, 5.5 * s, 7 * s, 5.5 * s, c); if (!k.low) k.stem(x, y + 6 * s, z, 0, 0, 4 * s, 1, G2); },
  strawberry: (k, x, y, z, s, c) => { k.ell(x, y, z, 5 * s, 6.5 * s, 5 * s, c); k.ell(x, y + 5.8 * s, z, 4.5 * s, 1.2 * s, 4.5 * s, G2, 'l', 0); },
  pod: (k, x, y, z, s, c) => k.ell(x, y, z, 2.5 * s, 8.5 * s, 3.5 * s, c, 'f', 2, 0, 0.3),
  cucumber: (k, x, y, z, s, c) => k.ell(x, y, z, 3 * s, 9.5 * s, 3 * s, c),
  melon: (k, x, y, z, s, c) => k.ell(x, y, z, 13 * s, 9 * s, 10 * s, c),
  pumpkin: (k, x, y, z, s, c) => { for (let j = 0; j < 3; j++) k.ell(x + Math.cos(j * 2.1) * 4 * s, y, z + Math.sin(j * 2.1) * 4 * s, 6 * s, 7.5 * s, 6 * s, c); if (!k.low) k.stem(x, y + 7 * s, z, 0, 0.4, 4 * s, 1.2, '#5a7a2a'); },
  pineapple: (k, x, y, z, s, c) => { k.ell(x, y, z, 7 * s, 10 * s, 7 * s, c); for (let j = 0; j < (k.low ? 2 : 3); j++) k.leaf(x, y + 8.5 * s, z, j * 2.1, 0.35, 10 * s, 3.2 * s, '#5aa040'); },
  dragon: (k, x, y, z, s, c) => { k.ell(x, y, z, 6.5 * s, 8 * s, 6.5 * s, c); if (!k.low) for (const ph of [0, Math.PI]) k.leaf(x, y - 1 * s, z, ph, 0.6, 7 * s, 3 * s, '#9ad06a'); },
  coconut: (k, x, y, z, s, c) => k.ball(x, y, z, 6.5 * s, c),
  passion: (k, x, y, z, s, c) => k.ball(x, y, z, 5.5 * s, c),
};

// ---------- mầm: cùng cỡ cho mọi cây ----------
function sprout(k, id, fam) {
  if (fam === 'stalk' || id === 'hanhla' || id === 'dua') { k.stem(-2, 0, 0, Math.PI, 0.3, 19, 1.4, G1); k.stem(2, 0, 0, 0, 0.25, 21, 1.4, G1); return; }
  if (id === 'carot') { const t = k.stem(0, 0, 0, 0, 0, 10, 1); for (let j = 0; j < 3; j++) k.leaf(...t, j * 2.1, 0.7, 9, 3, G1); return; }
  if (id === 'thanhlong') { k.ell(0, 8, 0, 3, 8, 3, G1, 'l', 0); return; }
  const t = k.stem(0, 0, 0, 0, 0, 10, 1.2);
  k.leaf(...t, 0, 0.95, 10, 8, '#8ad06a'); k.leaf(...t, Math.PI, 0.95, 10, 8, '#8ad06a');
  if (fam === 'tree') k.ball(t[0], t[1] + 2, t[2], 2, '#a07a4a', 'k');
}

// ---------- 8 họ hình (g = mức lớn; ripe = có trái; fl = có hoa / nụ) ----------
const FAMS = {
  leafy(k, id, c, g, ripe) {
    const low = k.low;
    if (id === 'hanhla') {
      const n = low ? (ripe ? 5 : 4) : ripe ? 9 : 6, L = 34 * g * 1.3;
      for (let j = 0; j < n; j++) { const a = (j / n) * TAU; k.stem(Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5, a, 0.06 + 0.28 * ((j % 3) / 2), L * (0.85 + 0.15 * (j % 2)), (4 * g + 1) / 2, ripe ? (j % 2 ? c : '#8ad06a') : j % 2 ? '#6fbf4a' : '#8ad06a', ripe && j % 2 ? 'f' : 's'); }
      if (ripe) k.ell(0, 3, 0, 8, 5, 8, '#f4f0e0', 'k');
      return;
    }
    const n = low ? (ripe ? 5 : 4) : ripe ? 9 : 6, L = 34 * g;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU + 0.3, th = 0.35 + 0.3 * ((j * 2) % 3) / 2;
      const t = low ? [0, 0, 0] : k.stem(0, 0, 0, a, th, L * 0.55, 1.1);
      k.leaf(...t, a, th + 0.15, (low ? 28 : 18) * g, 9 * g, ripe ? (j % 2 ? c : G1) : j % 2 ? G1 : '#5fae3e', ripe && j % 2 ? 'f' : 'l');
    }
  },
  head(k, id, c, g, ripe) {
    const n = k.low ? 5 : 7;
    for (let j = 0; j < n; j++) k.leaf(0, 1, 0, (j / n) * TAU, 1.12, 30 * g, 8 * g + 2, j % 2 ? '#8ccf6a' : '#6fb84a');
    if (id === 'suhao') {
      const r = (ripe ? 12 : 7) * g; k.ball(0, r + 2, 0, r, ripe ? c : '#c8e8a0', ripe ? 'f' : 'l');
      for (let j = 0; j < (k.low ? 2 : 3); j++) { const t = k.stem(0, 2 * r + 1, 0, j * 2.1, 0.5, 14 * g, 1); k.leaf(...t, j * 2.1, 0.9, 10 * g, 5 * g); }
      return;
    }
    const r = (ripe ? 15 : 8) * g;
    if (id === 'suplo') {
      k.blob(0, r, 0, r * 1.05, G1);
      if (ripe) { k.ball(0, 2 * r - 1, 0, 6 * g, c); const m = k.low ? 3 : 5; for (let j = 0; j < m; j++) { const a = (j / m) * TAU; k.ball(Math.cos(a) * r * 0.55, r * 1.7, Math.sin(a) * r * 0.55, 5.5 * g, c); } }
      return;
    }
    k.ball(0, r * 0.95, 0, r, ripe ? c : '#a8d880', ripe ? 'f' : 'l');
    if (!k.low) for (const a of [0.4, 0.4 + Math.PI]) k.leaf(0, 1, 0, a, 0.5, r * 1.9, r * 1.3, '#8ccf6a');
  },
  root(k, id, c, g, ripe) {
    const n = k.low ? (ripe ? 4 : 3) : ripe ? (id === 'carot' ? 6 : 7) : 5, L = 34 * g;
    if (ripe) { if (id === 'carot') k.ell(0, 1.5, 0, 9, 7, 9, c); else { k.ell(-6, 2, 2, 9, 6, 7, c); k.ell(7, 2, -3, 7, 5, 6, c); } }
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU + 0.5, th = 0.25 + 0.45 * ((j % 3) / 2), t = k.stem(0, 0, 0, a, th, L, 1);
      if (id === 'carot') { for (const f of k.low ? [0.5] : [0.35, 0.7]) k.leaf(t[0] * f, t[1] * f, t[2] * f, a + (f < 0.5 ? 0.9 : -0.9), th + 0.5, 9 * g, 3.6 * g, '#6fbf4a'); k.leaf(...t, a, th, 8 * g, 3.2 * g, '#6fbf4a'); }
      else k.leaf(...t, a, th + 0.6, 11 * g, 9 * g, '#5fae3e');
    }
  },
  bush(k, id, c, g, ripe, fl) {
    const o = OPT[id] || {}, fr = FR[FRUIT[id]], low = k.low;
    if (id === 'dautay') {
      const n = low ? 4 : 6;
      for (let j = 0; j < n; j++) { const a = (j / n) * TAU, t = k.stem(0, 0, 0, a, 1.0, 16 * g, 0.9); k.ell(t[0], t[1] + 1, t[2], 7 * g, 2.4 * g, 6 * g, j % 2 ? G1 : '#5fae3e', 'l', 0, a); }
      if (fl && !low) for (const [x, z] of [[8, 4], [-6, -6]]) k.flower(x * g, 17 * g, z * g, 2.4);
      if (ripe) for (const [x, z] of low ? [[-13, 4], [12, -3]] : [[-13, 4], [12, -3], [2, 13]]) fr(k, x, 5, z, o.fs || 1, c);
      return;
    }
    const h = 52 * g;
    if (id === 'dauhalan') { for (const x of [-16, 16]) k.stem(x, 0, 0, 0, 0, h * 1.15, 1.3, WOOD, 'w'); if (!low) for (const y of [0.5, 1]) k.stem(-16, y * h, 0, 0, Math.PI / 2, 32, 1, WOOD, 'w'); }
    k.stem(0, 0, 0, 0, 0, h * 0.9, 1.6);
    const S = [[-12, 0.35, 6], [12, 0.45, -6], [-10, 0.7, -7], [11, 0.8, 7], [0, 1, 0]], r = 10 * g + 2;
    (low ? [S[0], S[1], S[4]] : S).forEach(([dx, fy, dz], j) => k.blob(dx * g, fy * h, dz * g, low ? r * 1.2 : r, j % 2 ? G1 : '#5fae3e'));
    if (fl && !low) for (const [dx, fy, dz] of [[-17, 0.62, -12], [17, 0.85, 12]]) k.flower(dx * g, fy * h, dz * g, 3.6);
    if (ripe) for (const [dx, fy, dz] of (low ? [[-20, 0.3, 9], [20, 0.5, -9], [-6, 0.62, -17]] : [[-20, 0.3, 9], [20, 0.5, -9], [-6, 0.62, -17], [9, 0.85, 17]])) fr(k, dx * g, fy * h, dz * g, (o.fs || 1) * 1.3, c);
  },
  vine(k, id, c, g, ripe, fl) {
    const o = OPT[id] || {}, low = k.low;
    if (id === 'duachuot') {
      const h = 56 * g;
      k.stem(-14, 0, 0, 0, 0.07, h, 1.2, WOOD, 'w'); k.stem(14, 0, 0, Math.PI, 0.07, h, 1.2, WOOD, 'w'); if (!low) k.stem(0, 0, 0, 0, 0, h * 1.1, 1.2, WOOD, 'w');
      const t = k.stem(0, 0, 3, Math.PI, 0.25, h * 0.55, 1.2); k.stem(...t, 0, 0.3, h * 0.5, 1.2);
      for (const [dx, fy] of low ? [[-9, 0.35], [8, 0.5], [-6, 0.8]] : [[-9, 0.35], [8, 0.5], [-6, 0.75], [7, 0.95]]) k.leaf(dx, fy * h, 4, dx < 0 ? Math.PI : 0, 0.9, 13 * g, 10 * g, '#5fae3e');
      if (fl && !low) k.flower(6, h * 0.65, 6, 2.4, '#ffe066', '#e0a000');
      if (ripe) for (const [dx, fy] of [[-10, 0.3], [9, 0.55]]) FR.cucumber(k, dx, fy * h, 6, 1, c);
      return;
    }
    k.stem(-30, 2, 0, 0, Math.PI / 2 - 0.05, 30, 1.2); k.stem(0, 2, 0, -0.35, Math.PI / 2 - 0.05, 31, 1.2);
    const n = low ? 4 : ripe ? 7 : Math.round(3 + 4 * g);
    for (let j = 0; j < n; j++) { const x = -30 + (60 * j) / (n - 1), z = j % 2 ? 9 : -7; k.ell(x, 4 + (j % 2) * 3, z, 8 * g + 2, 3, 6 * g + 2, j % 2 ? '#6fb84a' : '#5aa040', 'l', 0, j); }
    if (fl && !low) k.flower(-6, 9, 0, 2.6, '#ffe066', '#e0a000');
    if (ripe) { const s = o.fs || 1; FR[FRUIT[id]](k, -4, (id === 'duahau' ? 9 : 7.5) * s, 6, s, c); }
  },
  stalk(k, id, c, g, ripe, fl) {
    const low = k.low;
    if (id === 'lua') {
      const n = low ? 4 : 7;
      for (let j = 0; j < n; j++) {
        const a = ((j - 1) / (n - 1)) * TAU, x = j ? Math.cos(a) * 7 : 0, z = j ? Math.sin(a) * 7 : 0, h = (40 + (j % 3) * 6) * g, col = ripe ? '#c8b040' : '#6fbf4a', ph = j * 1.1;
        const t = k.stem(x, 0, z, ph, ripe ? 0.18 : 0.06, h * 0.6, 1.1, col, 's'), t2 = k.stem(...t, ph, ripe ? 0.9 : 0.15, h * 0.4, 1, col, 's');
        if (ripe) { const d = [Math.sin(1.6) * Math.cos(ph), Math.cos(1.6), -Math.sin(1.6) * Math.sin(ph)]; k.ell(t2[0] + d[0] * 6, t2[1] + d[1] * 6, t2[2] + d[2] * 6, 2.4, 7, 2.4, c, 'f', 2, ph, 1.6); }
      }
      return;
    }
    if (id === 'cucvang') {
      const n = low ? 3 : 5;
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU, x = Math.cos(a) * 7, z = Math.sin(a) * 7, h = (34 + (j % 2) * 10) * g, t = k.stem(x, 0, z, a, 0.12, h, 1.1);
        if (!low) k.leaf(x, h * 0.4, z, a + 1.5, 0.9, 9 * g, 4 * g);
        if (ripe) k.flower(t[0], t[1], t[2], 4.2, c, '#e08a00', 'f'); else if (fl) k.ball(t[0], t[1], t[2], 3, '#9ad06a', 'h');
      }
      return;
    }
    const h = 92 * g; // ngô
    k.stem(0, 0, 0, 0, 0, h, (5 * g + 1.5) / 2, '#6fa040');
    for (let j = 0; j < (low ? 3 : 5); j++) k.leaf(0, h * (0.18 + j * 0.17), 0, j * 2.4, 0.95, 28 * g, 6.8 * g + 1.2, '#6fbf4a');
    if (ripe) {
      if (!low) for (let j = 0; j < 3; j++) k.stem(0, h, 0, j * 2.1, 0.4, 12, 0.7, '#d8b860', 'w');
      k.ell(5, h * 0.55, 0, 5.5, 13, 5.5, c, 'f', 2, 0, 0.35);
      if (!low) k.leaf(3, h * 0.42, 0, 0, 0.3, 22, 7, '#9ac050');
    }
  },
  tree(k, id, c, g, ripe, fl) {
    const o = OPT[id] || {}, tall = !!CROPS[id]?.tall, low = k.low, h = (tall ? 72 : 42) * g, R = (tall ? 32 : 22) * g, cc = o.canopy || ['#6fbf4a', '#4f9a35'], cy = h + 0.4 * R;
    k.stem(0, 0, 0, 0, 0, h + R * 0.3, (8 * g + 2) / 2, TRUNK, 'w');
    const B = low ? [[0, 0.1, 0, 0.95], [-0.55, -0.1, 0.25, 0.68], [0.55, -0.1, -0.25, 0.68]]
      : [[-0.6, -0.15, 0.3, 0.7], [0.6, -0.15, -0.3, 0.7], [0, 0.35, 0, 0.8], [-0.3, -0.35, -0.5, 0.6], [0.32, -0.38, 0.5, 0.6], [0, 0.05, 0, 0.85]];
    B.forEach(([dx, dy, dz, r], j) => k.blob(dx * R, cy + dy * R, dz * R, r * R, j % 2 ? cc[0] : cc[1]));
    const surf = (j, n, el) => { const a = (j / n) * TAU + 0.4; return [Math.cos(a) * Math.cos(el) * R * 1.08, cy + Math.sin(el) * R * 0.95, Math.sin(a) * Math.cos(el) * R * 1.0]; };
    if (fl && o.bloom && !low) for (let j = 0; j < 4; j++) k.flower(...surf(j + 0.5, 4, j % 2 ? 0.45 : -0.05), 3.8, o.bloom);
    if (ripe) { const n = low ? 3 : tall ? 7 : 5, s = (o.fs || 1) * (tall ? 1.05 : 0.85) * 1.35; for (let j = 0; j < n; j++) FR[FRUIT[id]](k, ...surf(j, n, j % 2 ? 0.3 : -0.2), s, c); }
  },
  special(k, id, c, g, ripe, fl) {
    const low = k.low;
    if (id === 'thanhlong') {
      const h = 80 * g;
      for (const x of [-4, 4]) k.stem(x, 0, 0, 0, 0, h, (7 * g + 2) / 2, '#5a9a3a');
      const A = [[0.45, 24, 0.75], [0.6, 24, 0.9], [1, 16, 1.25], [1, 18, 1.2]];
      (low ? A.slice(0, 2) : A).forEach(([y0, x1, y1], j) => {
        const ph = j * (Math.PI / 2) + 0.3, t = k.stem(0, y0 * h, 0, ph, Math.PI / 2, x1 * g, (6 * g + 1.5) / 2, '#6fb84a'), t2 = k.stem(...t, ph, 0.1, (y1 - y0) * h + 4, (6 * g + 1.5) / 2, '#6fb84a');
        if (ripe && j < 3) FR.dragon(k, t2[0], t2[1] + 7, t2[2], 1.05, c); else if (!ripe && fl && j === 0 && !low) k.flower(t2[0], t2[1] + 2, t2[2], 3.5, '#fffbe8', '#ffe680');
      });
      return;
    }
    if (id === 'dua') {
      const n = low ? 7 : 11;
      for (let j = 0; j < n; j++) k.leaf(0, 1, 0, (j / n) * TAU, 0.5 + 0.5 * (((j * 5) % 3) / 2), 34 * g, 3.4 * g + 1.6, j % 2 ? '#6aa850' : '#4f8f3a');
      if (ripe) FR.pineapple(k, 0, 16, 0, 1.4, c); else if (fl) k.ell(0, 9, 0, 4, 5, 4, '#d86a8a', 'h');
      return;
    }
    if (id === 'duaxiem') {
      const h = 96 * g, t1 = k.stem(0, 0, 0, 0, 0.08, h * 0.5, (6 * g + 2) / 2, '#a07a4a', 'w'), top = k.stem(...t1, Math.PI, 0.05, h * 0.5, (5 * g + 2) / 2, '#a07a4a', 'w');
      const n = low ? 5 : 7;
      for (let j = 0; j < n; j++) { const a = (j / n) * TAU, d = [Math.sin(1.15) * Math.cos(a), Math.cos(1.15), -Math.sin(1.15) * Math.sin(a)]; k.leaf(...top, a, 1.15, 26 * g, 10 * g, '#4f9a35'); if (!low) k.leaf(top[0] + d[0] * 24 * g, top[1] + d[1] * 24 * g, top[2] + d[2] * 24 * g, a, 1.9, 18 * g, 8 * g, '#5aa848'); }
      if (ripe) for (const [dx, dy, dz] of [[-5, -4, 3], [5, -5, -2], [0, -9, 1]]) FR.coconut(k, top[0] + dx, top[1] + dy, top[2] + dz, 1, c);
      return;
    }
    // chanh dây: giàn chữ Π + dây leo + trái tím treo
    const h = 84 * g;
    for (const x of [-22, 22]) k.stem(x, 0, 0, 0, 0, h, 1.5, WOOD, 'w');
    k.stem(-26, h, 0, 0, Math.PI / 2, 52, 1.3, WOOD, 'w');
    const t = k.stem(0, 0, 3, Math.PI, 0.18, h, 1.1); k.stem(...t, 0, Math.PI / 2 - 0.05, 32, 1.1);
    for (const [dx, fy] of low ? [[-18, 0.7], [0, 1.04], [20, 0.98]] : [[-18, 0.7], [-12, 1], [0, 1.04], [12, 1], [20, 0.98]]) k.leaf(dx * g, fy * h, 3, dx < 0 ? Math.PI : 0, 1.2, 13 * g, 10 * g, '#5fae3e');
    if (ripe) for (const [dx, fy] of [[-14, 0.88], [6, 0.92], [18, 0.86]]) { const e = k.stem(dx * g, fy * h, 4, 0, Math.PI, 7, 0.5); FR.passion(k, e[0], e[1] - 5, e[2], 1.1, c); }
    else if (fl && !low) k.flower(0, h + 3, 5, 3.4, '#f4f0ff', '#8a4fa0');
  },
};

// Độ tươi (do-tuoi): dập = trái xẹp (y × 0,75) + 8–9 đốm nâu trên lá / trái (máy yếu 4); hư = thêm 3 trái thối rụng dưới đất (gd: không sụp theo cây; máy yếu 2).
const SPOT = '#5e3a1c', ROT = '#5a3a1e';
function decay(k, P, fr) {
  if (fr >= 2) for (const t of P) if (t.r === 'f') t.s = [t.s[0], t.s[1] * 0.75, t.s[2]];
  if (fr === 2) {
    const host = P.filter((t) => t.r === 'f' || t.r === 'l'), n = Math.min(host.length * 2, k.low ? 4 : 9);
    for (let j = 0; j < n; j++) {
      const t = host[(j * 7) % host.length], a = j * 2.4 + 0.6, r = Math.min(...t.s), out = (j % 2 ? 0.95 : 0.6) * r;
      k.ball(t.p[0] + Math.cos(a) * out, t.p[1] + (j % 3 - 0.6) * r * 0.35 + (t.r === 'f' ? 0 : 0.6), t.p[2] + Math.sin(a) * out, Math.max(1.4, Math.min(3, r * 0.3)), SPOT, 'k');
    }
  }
  if (fr === 3) for (let j = 0; j < (k.low ? 2 : 3); j++) { const a = j * 2.2 + 0.5, d = 13 + j * 3; P.push({ m: 2, p: [Math.cos(a) * d, 2.2, Math.sin(a) * d], e: [0, a, 0], s: [5.5, 2.4, 4.6], r: 'k', c: ROT, gd: 1 }); }
}
// Danh sách khối của một luống. id: khoá CROPS; v = visOf(stageOf); low: máy yếu (ít bộ phận, bỏ hoa / nụ). Không đổi theo giờ → máy gọi cache theo khoá.
export function partsOf(id, v, low = false) {
  const c = CROPS[id], fam = FAM[id], k = kit(low);
  if (!c || !fam) { k.blob(0, 12, 0, 18, '#4f9a35'); return k.P; } // loại lạ (dữ liệu mới hơn bản app): bụi tròn như cũ
  if (v.vs === 'sprout') { sprout(k, id, fam); return k.P; }
  FAMS[fam](k, id, c.col, v.g, v.vs === 'ripe', v.fl && !low);
  if (v.fr) decay(k, k.P, v.fr);
  return k.P;
}
// Cỡ (× K) của khối khi vẽ: mầm lớn hơn chút cho dễ thấy (mockup vẽ mầm × 2 thay vì × 1,7); seed nhỏ hơn sprout.
export const scaleOf = (v) => K * (v.vs === 'sprout' ? 1.6 * v.g : 1);
