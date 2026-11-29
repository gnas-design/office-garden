// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌟 Cây Công Đức 3D: 10 dáng theo mốc, đã duyệt ảnh
// nguồn tham số, hàm d<Tên> dịch sang 3D.
// Ngân sách: cả khu dùng chung 7 lưới (thân/cành, khối lá, nón, trái 🪷, quầng sprite, vòng hào quang, hạt sáng Points) ⇒ ≤ 7 draw call
// dù bao nhiêu cây; không đèn thật; hạt sáng ≤ 40 / cây, chỉ cho ≤ 16 cây gần tâm màn hình; máy yếu: 1/2 trái, 1/3 hạt, tắt lấp lánh.
// Ngẫu nhiên tất định theo luống (sd, p): mọi máy thấy cùng một cây. Không đổi luật Worker.
import * as THREE from 'three';

const U = 0.0119; // 1 đơn vị SVG thiết kế ≈ 1,19 cm (25 %, chín ≈ 3,5 lần cam sành; H 250–365 ⇒ 3,0–4,3 m) — cũ 0,95 cm: 3–4,3 lần
export const STYLES = [
  { n: 5, name: 'Bồ Đề Non', H: 250, fruits: 20, leaf: ['#fff0a0', '#f5b400'], halo: '#ffd63c', petal: ['#ffc4da', '#ff94bd'], tip: '#fff3b0', fx: 0 },
  { n: 10, name: 'Liễu Vàng', H: 262, fruits: 22, leaf: ['#fff3b8', '#e8b820'], halo: '#ffe278', petal: ['#ffd0e2', '#ff9cc4'], tip: '#fff8d0', fx: 1 },
  { n: 15, name: 'Tùng Năm Tầng', H: 275, fruits: 24, leaf: ['#fff0a0', '#f0a800'], halo: '#ffb22a', petal: ['#ffbcd4', '#ff86b0'], tip: '#ffe9a0', fx: 0 },
  { n: 20, name: 'Đa Cổ Thụ', H: 285, fruits: 26, leaf: ['#fff0a0', '#f0b000'], halo: '#ffc02e', petal: ['#ffc0d6', '#ff8ab4'], tip: '#fff0b0', fx: 0 },
  { n: 25, name: 'Trúc Vàng Bảy Ngọn', H: 300, fruits: 28, leaf: ['#f4f7a0', '#c8c020'], halo: '#e2e85a', petal: ['#ffcce0', '#ff96c0'], tip: '#e8ff90', fx: 2 },
  { n: 30, name: 'San Hô Vàng', H: 312, fruits: 30, leaf: ['#ffd9c0', '#ff9a7a'], halo: '#ff9a6a', petal: ['#ffd6e4', '#ff7fae'], tip: '#ffe4d8', fx: 0 },
  { n: 35, name: 'Rồng Cuộn', H: 325, fruits: 32, leaf: ['#ffb070', '#e8501e'], halo: '#ff8a38', petal: ['#ffc0b0', '#ff6a5a'], tip: '#ff8a3a', fx: 0 },
  { n: 40, name: 'Tháp Chùa Đèn Lồng', H: 338, fruits: 34, leaf: ['#ffcf6a', '#e07a10'], halo: '#ffa62a', petal: ['#ffcab8', '#ff7a6a'], tip: '#ffe0a0', fx: 0 },
  { n: 45, name: 'Sen Ngàn Cánh', H: 350, fruits: 37, leaf: ['#fff0b0', '#f0b030'], halo: '#ffa8c8', petal: ['#ffd6ea', '#ff70a8'], tip: '#ffc6e0', fx: 3 },
  { n: 50, name: 'Bồ Đề Hoàng Kim', H: 365, fruits: 40, leaf: ['#fff3a8', '#ffc21c'], halo: '#ffd84a', petal: ['#ffe4ef', '#ffb0cf'], tip: '#fffbe0', fx: 0 },
];
export const styleOf = (N) => STYLES.findIndex((s) => s.n === N);
// phát hành theo đợt. Đợt 1 = dáng mốc 5 (Bồ Đề Non) + 10 (Liễu Vàng); đợt 2 (14/11) bật 8 dáng còn lại 15…50.
// Bỏ mốc khỏi WAVE thì mốc đó quay về dáng dự phòng = Bồ Đề Non theo chiều cao / màu / số trái / quầng của chính mốc (cách lùi nhanh).
export const WAVE = new Set([5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
// Mức lớn theo tiến độ chín (thiết kế 3.2b): mầm (< 1 giờ) → 2 giờ 36 % → 6 giờ 66 % → chín 100 %, nội suy giữa các mốc.
export function growOf(pct, ripe) {
  if (ripe) return 1;
  const h = pct * 12;
  if (h < 1) return 0; // mầm riêng từng dáng
  if (h < 2) return 0.26 + 0.1 * (h - 1);
  if (h < 6) return 0.36 + (0.3 * (h - 2)) / 4;
  return Math.min(0.99, 0.66 + (0.34 * (h - 6)) / 6);
}

const rng = (s) => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const rad = (d) => (d * Math.PI) / 180;
const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color();
const COL = new Map(); const col = (h) => { let c = COL.get(h); if (!c) COL.set(h, (c = new THREE.Color(h))); return c; };
const mix = (a, b, t) => `#${_c.copy(col(a)).lerp(col(b), t).getHexString()}`;

// ---------- Hàm dùng chung cho mọi dáng (đợt 2 dùng lại) ----------
// Màu tán theo vị trí: tâm / đỉnh sáng leaf[0] → mép / đáy leaf[1]. d = khoảng cách chuẩn hoá tới tâm tán (0…1), up = độ cao tương đối (−1…1).
export const crownColor = (leaf, d, up = 0) => mix(leaf[0], leaf[1], Math.min(1, Math.max(0, 0.15 + 0.75 * d - 0.25 * up)));
// Trái bám tán: chỉ khối lá ở nửa trước (hướng camera đông nam / trước), đặt trên mặt khối theo hướng từ tâm tán ra, lún ~30 % cỡ trái.
export function fruitsOnBlobs(blobs, center, n, r) {
  const out = [], F = [Math.SQRT1_2, 0, Math.SQRT1_2];
  const front = blobs.filter((b) => (b[0] - center[0]) * F[0] + (b[2] - center[2]) * F[2] > -0.15 * b[3] || b[1] > center[1] + b[3] * 0.6);
  const list = front.length ? front : blobs;
  for (let k = 0; k < n; k++) {
    const b = list[k % list.length], j = Math.floor(k / list.length), d = [b[0] - center[0] + F[0] * b[3] * 0.8, b[1] - center[1] + (r() - 0.3) * b[3] * 0.8 + j * 0.2 * b[3], b[2] - center[2] + F[2] * b[3] * 0.8], L = Math.hypot(...d) || 1;
    const R = b[3] * 0.93; out.push([b[0] + (d[0] / L) * R + (r() - 0.5) * b[3] * 0.4, b[1] + (d[1] / L) * R, b[2] + (d[2] / L) * R + (r() - 0.5) * b[3] * 0.4, 1]);
  }
  return out;
}
// ---------- Dựng một cây: trả danh sách phần tử ở toạ độ gốc cây (m) ----------
// seg: đoạn thân thon [ax, ay, az, bx, by, bz, r, col] · blob: khối elip [x, y, z, sx, sy, sz, qx, qy, qz, qw, col] · cone: nón [x, y, z, r, h, col]
// fruit: [x, y, z, k] (điểm trái) · halo: [y, rx, ry] · orbit (Hoàng Kim): { y, R } · fx: kiểu hạt bay
function build(i, g, r, sprout) {
  const T = STYLES[i], H = T.H * U * g, shape = WAVE.has(T.n) ? T.n : 5, o = { seg: [], blob: [], cone: [], fruit: [], halo: null, orbit: null, rings: null };
  const GOLD = '#ffcc22', GOLD2 = '#e8a810';
  const seg = (a, b, w, c = GOLD) => o.seg.push([a[0], a[1], a[2], b[0], b[1], b[2], (w / 2) * U, c]);
  const blob = (x, y, z, sx, sy = sx, sz = sx, c = T.leaf[1], q = null) => o.blob.push([x, y, z, sx, sy, sz, q ? q.x : 0, q ? q.y : 0, q ? q.z : 0, q ? q.w : 1, c]);
  const along = (x, y, z, dir, len, wid, thick, c) => { _q.setFromUnitVectors(UP, _v.set(...dir).normalize()); blob(x, y, z, wid, len, thick, c, _q.clone()); };
  const leafC = () => mix(T.leaf[0], T.leaf[1], 0.5 + r() * 0.5);
  const az = (k, n, off = 0) => (k / n) * Math.PI * 2 + off;
  const rot = r() * Math.PI * 2; // xoay cả cây theo luống
  const P = (rx, y, a) => [Math.cos(a + rot) * rx, y, Math.sin(a + rot) * rx];
  if (sprout) { // mầm riêng từng dáng: hạt vàng + chồi nhỏ (cao ≈ 0,35 m)
    const s = 0.012;
    blob(0, 0.04, 0, 0.08, 0.055, 0.08, '#ffd23f');
    const lf = (x, y, z, a) => { _q.setFromEuler(new THREE.Euler(0, rot + a, rad(60))); blob(x, y, z, 0.035, 0.09, 0.02, T.leaf[0], _q.clone()); };
    const n = shape;
    if (n === 15) { seg([0, 0, 0], [0, 0.28, 0], 3); o.cone.push([0, 0.17, 0, 0.09, 0.16, T.leaf[0]]); }
    else if (n === 25) o.cone.push([0, 0.02, 0, 0.04, 0.36, GOLD]);
    else if (n === 30) { seg([0, 0, 0], [0, 0.18, 0], 3.2, '#ffcf80'); for (const sx of [-1, 1]) { const tp = P(0.07, 0.28, sx > 0 ? 0 : Math.PI); seg([0, 0.18, 0], tp, 2.6, '#ffb08a'); blob(tp[0], tp[1], tp[2], 0.026, 0.026, 0.026, T.leaf[1]); } }
    else if (n === 35) { const pts = [[0, 0, 0], P(0.05, 0.1, 0), P(0.05, 0.2, Math.PI), [0, 0.3, 0]]; for (let k = 0; k < 3; k++) seg(pts[k], pts[k + 1], 3.4, '#e0a000'); along(0, 0.33, 0, [0, 1, 0], 0.07, 0.025, 0.025, T.leaf[1]); }
    else if (n === 40) { seg([0, 0, 0], [0, 0.3, 0], 3); o.cone.push([0, 0.24, 0, 0.11, 0.06, T.leaf[0]]); }
    else if (n === 45) { seg([0, 0, 0], [0, 0.24, 0], 2.6, '#9ac050'); along(0, 0.28, 0, [0, 1, 0], 0.07, 0.035, 0.035, T.petal[1]); }
    else if (n === 50) { seg([0, 0, 0], [0, 0.28, 0], 3); lf(-0.06, 0.29, 0, 0); lf(0.06, 0.29, 0, Math.PI); o.rings = [{ y: 0.3, R: 0.1 }]; }
    else if (n === 10) { const pts = [[0, 0, 0], P(-0.02, 0.18, 0), P(0.06, 0.28, 0), P(0.1, 0.25, 0)]; for (let k = 0; k < 3; k++) seg(pts[k], pts[k + 1], 3, '#d9a400'); lf(0.1, 0.22, 0, 0); lf(-0.03, 0.17, 0, Math.PI); }
    else if (n === 20) { seg([0, 0, 0], [0, 0.24, 0], 4); lf(-0.07, 0.26, 0, 0); lf(0.07, 0.26, 0, Math.PI); lf(0, 0.3, 0, Math.PI / 2); }
    else { seg([0, 0, 0], [0, 0.26, 0], 3); lf(-0.07, 0.27, 0, 0); lf(0.07, 0.27, 0, Math.PI); }
    o.halo = [0.15, 0.2, 0.2]; void s;
    return o;
  }
  const ell = (cy, rx, ry, rz = rx) => { const a = Math.PI / 2 + (r() - 0.5) * Math.PI * 1.3, /* trái nghiêng về phía camera (đông nam / trước), khỏi khuất sau tán */ b = Math.acos(2 * r() - 1), d = 1.02 + 0.16 * r(); return [Math.sin(b) * Math.cos(a) * rx * d, cy + Math.cos(b) * ry * d, Math.sin(b) * Math.sin(a) * rz * d]; };
  // Đợt 2 (8 dáng mốc 15…50): FR / RT / FW = hướng trước / phải / sâu theo camera mặc định (nhìn từ đông nam, góc 45°), không xoay theo luống
  // để dáng "quạt" (San Hô) và tia hào quang luôn quay mặt về người xem. Trái bám tán / màu tán sáng: dùng chung fruitsOnBlobs / crownColor (đợt 1).
  const FR = Math.PI / 4, RT = [Math.SQRT1_2, 0, -Math.SQRT1_2], FW = [Math.SQRT1_2, 0, Math.SQRT1_2];
  switch (shape) {
    case 5: { // Bồ Đề Non: thân thẳng, 5 cành, tán tròn 14 khối
      seg([0, 0, 0], [0, H * 0.6, 0], 22 * g + 4);
      for (let k = 0; k < 5; k++) { const a = az(k, 5), t = rad(-60 + 30 * k); seg([0, H * 0.48, 0], P(Math.abs(Math.sin(t)) * H * 0.26 + H * 0.06, H * 0.5 + Math.cos(t) * H * 0.2, a), 7 * g + 1.5); }
      const cy = H * 0.74, rx = H * 0.33, ry = H * 0.24, cr = []; // tán tròn rộng: ngang ≈ 0,66 H, cao ≈ 0,48 H, chiếm nửa trên cây
      for (let k = 0; k < 14; k++) { const y = 1 - (2 * (k + 0.5)) / 14, rr = Math.sqrt(1 - y * y), a = k * 2.39996, R = H * 0.13 * (0.9 + r() * 0.25), x = Math.cos(a + rot) * rr * (rx - R * 0.55), z = Math.sin(a + rot) * rr * (rx - R * 0.55), yy = cy + y * (ry - R * 0.35);
        cr.push([x, yy, z, R]); blob(x, yy, z, R, R * 0.92, R, crownColor(T.leaf, rr, y)); }
      for (let k = 0; k < 3; k++) { const p = P(rx * 0.22, cy + ry * 0.1, az(k, 3)); cr.push([p[0], p[1], p[2], H * 0.15]); blob(p[0], p[1], p[2], H * 0.15, H * 0.14, H * 0.15, crownColor(T.leaf, 0.1, 0.3)); }
      o.fruit.push(...fruitsOnBlobs(cr.slice(0, 14), [0, cy, 0], 40, r));
      o.halo = [cy, rx * 1.25, ry * 1.4]; break;
    }
    case 10: { // Liễu Vàng: thân cong, ngọn nhỏ, 16 sợi rủ dài
      const cy = H * 0.8, c1 = P(H * 0.08, H * 0.4, 0);
      seg([0, 0, 0], c1, 18 * g + 4); seg(c1, [0, cy, 0], 12 * g + 3); seg(c1, P(H * 0.16, H * 0.72, Math.PI), 6 * g + 1);
      for (let k = 0; k < 7; k++) { const p = P(H * 0.16, cy + (r() - 0.5) * H * 0.04, az(k, 7)); blob(p[0], p[1], p[2], H * 0.075, H * 0.06, H * 0.075, crownColor(T.leaf, 0.75, 0)); }
      blob(0, cy + H * 0.04, 0, H * 0.1, H * 0.07, H * 0.1, crownColor(T.leaf, 0.1, 0.5));
      for (let k = 0; k < 16; k++) {
        const a = az(k, 16, r() * 0.2), sr = H * (0.18 + r() * 0.12), L = H * (0.4 + 0.05 * r()), out = sr * 0.3; // buông tới ≈ 35 % chiều cao tính từ đất, cong nhẹ ra ngoài
        let prev = P(sr, cy, a);
        for (let j = 1; j <= 4; j++) { const t = j / 4, p = P(sr + out * t * t, cy - L * t, a); seg(prev, p, 1.3 * g + 0.5, '#e8b820'); along((prev[0] + p[0]) / 2, (prev[1] + p[1]) / 2, (prev[2] + p[2]) / 2, [Math.cos(a + rot), 0.6, Math.sin(a + rot)], H * 0.03, H * 0.014, H * 0.01, '#fff8d8'); prev = p; }
        o.fruit.push([prev[0], prev[1] - 0.01, prev[2], 1]); const m = P(sr + out * 0.3, cy - L * 0.55, a); o.fruit.push([m[0], m[1], m[2], 0.85]); // trái ở cuối và giữa sợi
      }
      o.halo = [H * 0.6, H * 0.42, H * 0.45]; break;
    }
    case 15: { // Tùng Năm Tầng: 5 tầng nón nhỏ dần, trái treo dây dưới mép, 1 trái đỉnh
      seg([0, 0, 0], [0, H * 0.98, 0], 16 * g + 3);
      o.fruit.push([0, H * 1.02, 0, 1.2]);
      for (let k = 0; k < 5; k++) {
        const yb = H * (0.22 + k * 0.15), W = H * (0.38 - 0.065 * k);
        o.cone.push([0, yb, 0, W, H * 0.22, mix(T.leaf[0], T.leaf[1], 0.45 + k * 0.1)]);
        const n = 6 - Math.floor(k / 2) + 3;
        for (let j = 0; j < n; j++) { const a = az(j, n, k * 0.4), L = H * (0.03 + 0.03 * r()), p = P(W * 0.86, yb, a), q = [p[0], yb - L, p[2]]; seg(p, q, g + 0.3, '#c48a00'); o.fruit.push([q[0], q[1] - 0.03, q[2], 0.9]); }
      }
      o.halo = [H * 0.55, H * 0.45, H * 0.55]; break;
    }
    case 20: { // Đa Cổ Thụ: gốc to rễ nổi, 3 nhánh lớn, tán xoè rộng 16 khối, 10 rễ phụ buông
      const cy = H * 0.72, rx = H * 0.58, ry = H * 0.17;
      for (let k = 0; k < 5; k++) seg(P(H * 0.1, 0, az(k, 5)), [0, H * 0.1, 0], 12 * g + 2);
      seg([0, 0, 0], [0, H * 0.5, 0], 40 * g + 6);
      for (let k = 0; k < 3; k++) seg([0, H * 0.46, 0], P(H * 0.34, H * 0.68, az(k, 3)), 14 * g + 2);
      const ringB = [];
      for (let k = 0; k < 16; k++) { const ring = k < 10, p = P(ring ? rx * 0.78 : rx * 0.35, cy + (r() - 0.5) * ry * 0.5, az(k, ring ? 10 : 6, ring ? 0 : 0.5)); blob(p[0], p[1], p[2], H * (0.12 + r() * 0.035), H * 0.09, H * (0.12 + r() * 0.035), crownColor(T.leaf, ring ? 0.8 : 0.2, (p[1] - cy) / ry)); if (ring) ringB.push(o.blob[o.blob.length - 1]); }
      for (let k = 0; k < 10; k++) { const p = P(rx * (0.35 + r() * 0.5), cy - ry * 0.4, r() * Math.PI * 2); seg(p, [p[0], cy * (0.15 + r() * 0.55), p[2]], 1.8 * g + 0.5, '#d9a400'); }
      ringB.sort((a, b) => (b[0] + b[2]) - (a[0] + a[2])); // khối phía trước trước: trái nằm dưới vành tán mặt trước
      o.fruit.push(...fruitsOnBlobs(ringB, [0, cy + H * 0.12, 0], 40, r)); // tâm lấy cao hơn tán ⇒ trái nằm mặt trước, dưới vành tán
      o.halo = [cy, rx * 1.25, ry * 3]; break;
    }
    case 25: { // Trúc Vàng Bảy Ngọn: 7 thân có đốt xoè quạt, 5 lá dài ở ngọn
      for (let k = 0; k < 7; k++) {
        const a = az(k, 7, 0.3), tilt = rad(6 + 16 * Math.abs(Math.sin(k * 1.7)) + (k === 3 ? -6 : 0)), L = H * (0.72 + 0.28 * (1 - Math.abs(k - 3) / 3)) * (0.92 + r() * 0.08);
        const b = P(0.03, 0, a), e = [b[0] + Math.cos(a + rot) * Math.sin(tilt) * L, Math.cos(tilt) * L, b[2] + Math.sin(a + rot) * Math.sin(tilt) * L];
        seg(b, e, 9 * g + 2);
        const segs = Math.max(2, Math.round(L / (H * 0.11)));
        for (let j = 1; j < segs; j++) { const t = j / segs, x = b[0] + (e[0] - b[0]) * t, y = e[1] * t, z = b[2] + (e[2] - b[2]) * t; blob(x, y, z, (5.5 * g + 1.5) * U, 1.6 * g * U + 0.004, (5.5 * g + 1.5) * U, '#ffe680'); if (t > 0.4) o.fruit.push([x + Math.cos(a + rot + 1.2) * 0.07, y, z + Math.sin(a + rot + 1.2) * 0.07, 0.9]); }
        for (let j = 0; j < 5; j++) { const la = a + rot + (j - 2) * 0.55; along(e[0] + Math.cos(la) * H * 0.05, e[1] + H * 0.03, e[2] + Math.sin(la) * H * 0.05, [Math.cos(la), 0.5, Math.sin(la)], H * 0.085, H * 0.022, H * 0.008, leafC()); }
        o.fruit.push([e[0], e[1] + 0.02, e[2], 1.1]);
      }
      o.fruit.sort(() => r() - 0.5); o.halo = [H * 0.62, H * 0.42, H * 0.48]; break;
    }
    case 30: { // San Hô Vàng: không lá, cành rẽ đôi 5 tầng xoè quạt (mặt quạt quay về camera, có chiều sâu), vàng → hồng san hô, mỗi đầu cành một trái
      const tips = [], C = ['#ffcc22', '#ffc040', '#ffb08a', '#f59a80', '#e8806e', '#e0786a'];
      const br = (p, a, dz, len, w, d) => {
        a = Math.max(-1.35, Math.min(1.35, a)); const sa = Math.sin(a), ca = Math.cos(a) * Math.cos(dz), sz = Math.sin(dz);
        const e = [p[0] + (RT[0] * sa + FW[0] * sz) * len, p[1] + ca * len, p[2] + (RT[2] * sa + FW[2] * sz) * len]; seg(p, e, w, C[Math.min(5, d)]);
        if (d < 5) { const sp = rad(22 + r() * 14), j = () => dz * 0.6 + (r() - 0.5) * 0.9; br(e, a - sp, j(), len * 0.76, w * 0.66, d + 1); br(e, a + sp, j(), len * 0.76, w * 0.66, d + 1); if (d === 1) br(e, a + (r() - 0.5) * 0.2, r() > 0.5 ? 0.7 : -0.7, len * 0.72, w * 0.6, d + 2); }
        else { tips.push(e); blob(e[0], e[1], e[2], (2.6 * g + 0.8) * U * 1.5, undefined, undefined, T.leaf[1]); }
      };
      br([0, 0, 0], 0, 0, H * 0.3, 22 * g + 4, 0);
      for (const t of tips.sort(() => r() - 0.5)) o.fruit.push([t[0], t[1] + 0.03, t[2], 1]);
      o.halo = [H * 0.62, H * 0.48, H * 0.45]; break;
    }
    case 35: { // Rồng Cuộn: thân uốn lượn 26 đốt có vảy, bờm lửa 9 lá, trái xoắn ốc
      const N = 26, X = (t) => [Math.sin(t * Math.PI * 3.2) * H * 0.11 * (1 - 0.4 * t), H * 0.86 * t, Math.cos(t * Math.PI * 3.2) * H * 0.05 * (1 - 0.4 * t)], W = (t) => (34 * g + 6) * (1 - 0.7 * t);
      for (let k = 0; k < N; k++) { const a = X(k / N), b = X((k + 1) / N); seg([a[0], a[1], a[2]], [b[0], b[1], b[2]], W(k / N), k % 2 ? GOLD : '#ffd84a'); if (k % 2 === 0 && k > 1 && k < N - 2) blob(a[0], a[1], a[2], W(k / N) * U * 0.62, 0.012, W(k / N) * U * 0.62, '#d99000'); }
      const tp = X(1);
      for (let k = 0; k < 9; k++) { const a = az(k, 9), L = H * 0.15; along(tp[0] + Math.cos(a) * L * 0.4, tp[1] + L * 0.4, tp[2] + Math.sin(a) * L * 0.4, [Math.cos(a), 1.2, Math.sin(a)], L * 0.6, H * 0.03, H * 0.012, mix(T.leaf[0], T.leaf[1], k / 8)); }
      o.fruit.push([tp[0], tp[1] + H * 0.12, tp[2], 1.3]);
      let pv = null; // trái xoắn ốc sát thân, nối bằng dây leo vàng mảnh (khỏi lơ lửng)
      for (let k = 0; k < 40; k++) { const t = 0.16 + (0.7 * k) / 39, a = k * 0.85, c = X(t), R = W(t) * U * 0.5 + H * 0.07 * (1 - 0.35 * t), q = [c[0] + Math.cos(a) * R, c[1] + Math.sin(a * 0.5) * 0.02, c[2] + Math.sin(a) * R];
        o.fruit.push([q[0], q[1], q[2], 0.8 + 0.35 * Math.sin(a)]); if (pv) seg(pv, q, 1.3 * g + 0.4, '#ffd060'); pv = q; }
      o.halo = [H * 0.55, H * 0.36, H * 0.6]; break;
    }
    case 40: { // Tháp Chùa Đèn Lồng: thân thẳng, 4 mái cong vút + chóp 4 đĩa, trái treo như đèn lồng
      seg([0, 0, 0], [0, H * 0.92, 0], 18 * g + 4);
      for (let k = 0; k < 4; k++) {
        const y = H * (0.3 + 0.17 * k), W = H * (0.37 - 0.065 * k);
        o.cone.push([0, y - H * 0.012, 0, W, H * 0.12, mix(T.leaf[0], T.leaf[1], 0.25 + k * 0.15)]);
        for (let j = 0; j < 8; j++) { const p = P(W * 1.04, y + H * 0.01, az(j, 8)); blob(p[0], p[1], p[2], 0.022 * g + 0.006, undefined, undefined, '#fff3b0'); }
        const n = 9 - k;
        for (let j = 0; j < n; j++) { const a = az(j, n, 0.3 + k * 0.2), L = H * (0.035 + 0.04 * r()), p = P(W * 0.86, y - H * 0.005, a); seg(p, [p[0], p[1] - L, p[2]], 0.8 * g + 0.3, '#8a4a00'); o.fruit.push([p[0], p[1] - L - 0.03, p[2], 0.95]); }
      }
      for (let k = 0; k < 4; k++) blob(0, H * (0.93 + k * 0.025), 0, ((7 - k * 1.4) * g + 1) * U, (2.5 * g + 0.6) * U, ((7 - k * 1.4) * g + 1) * U, '#ffd23f');
      o.fruit.unshift([0, H * 1.05, 0, 1.3]);
      o.halo = [H * 0.6, H * 0.45, H * 0.52]; break;
    }
    case 45: { // Sen Ngàn Cánh: tán là đoá sen 3 lớp (11 + 9 + 7) xoè rộng, 1 lá sen bên thân, trái ở mũi cánh + một ụ trái chất trên đoá (không lơ lửng)
      const cy = H * 0.6;
      seg([0, 0, 0], [0, cy, 0], 20 * g + 4); const lp = P(H * 0.12, H * 0.42, 1); seg([0, H * 0.3, 0], lp, 6 * g + 1, GOLD2); blob(lp[0], lp[1], lp[2], H * 0.07, H * 0.012, H * 0.07, '#bfe08a');
      const layers = [[11, H * 0.42, 1.22, 'lf'], [9, H * 0.31, 0.92, '#ffd2b0'], [7, H * 0.2, 0.55, T.petal[0]]];
      layers.forEach(([n, L, tilt, c], li) => { for (let k = 0; k < n; k++) { const a = az(k, n, li * 0.3) + rot, d = [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)];
        along(d[0] * L * 0.5, cy + d[1] * L * 0.5, d[2] * L * 0.5, d, L * 0.55, H * 0.08 * (1 - li * 0.15), H * 0.022, c === 'lf' ? leafC() : c);
        if (li < 2) o.fruit.push([d[0] * L, cy + d[1] * L + 0.02, d[2] * L, 1]); } });
      blob(0, cy + H * 0.03, 0, H * 0.07, H * 0.035, H * 0.07, '#ffd23f');
      const tipF = o.fruit.splice(0); // mũi cánh xen ụ trái để bản máy yếu (1/2 trái) vẫn có cả hai
      const mound = []; for (let k = 0; k < 17; k++) { const a = FR + (r() - 0.5) * Math.PI * 1.6, d = Math.sqrt(r()) * H * 0.2; mound.push([Math.cos(a) * d, cy + H * (0.07 + 0.11 * (1 - d / (H * 0.2))), Math.sin(a) * d, 0.95]); }
      for (let k = 0; k < 20; k++) { o.fruit.push(tipF[k]); if (mound[k]) o.fruit.push(mound[k]); }
      o.halo = [cy + H * 0.15, H * 0.5, H * 0.4]; break;
    }
    default: { // 50 Bồ Đề Hoàng Kim: gốc rễ toả, 6 cành, tán 30 lá hình tim (mỗi lá 3 khối: 2 thuỳ + mũi), 28 tia + vòng hào quang đôi sau tán, trái quay quanh vòng
      const ccy = H * 0.68, R = H * 0.42, dcy = H * 0.72, drx = H * 0.36, dry = H * 0.27;
      for (let k = 0; k < 6; k++) seg(P(H * 0.13, 0, az(k, 6)), [0, H * 0.06, 0], 10 * g + 2);
      seg([0, 0, 0], [0, H * 0.55, 0], 40 * g + 6);
      for (let k = 0; k < 6; k++) { const t = rad(-62 + 25 * k); seg([0, H * 0.5, 0], P(Math.abs(Math.sin(t)) * H * 0.3 + 0.04, H * 0.55 + Math.cos(t) * H * 0.2, az(k, 6)), 9 * g + 1.5); }
      for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2, L = k % 2 ? 1.3 : 1.12, b = -0.12, // tia mảnh trong mặt phẳng quay về camera, lùi sau tán
        p = (m) => [RT[0] * Math.cos(a) * R * m + FW[0] * b, ccy + Math.sin(a) * R * m, RT[2] * Math.cos(a) * R * m + FW[2] * b]; seg(p(0.62), p(L), 2.2 * g + 0.5, '#fff4be'); }
      for (let k = 0; k < 2; k++) { const p = P(drx * 0.2, dcy + dry * (0.1 - 0.3 * k), az(k, 2)); blob(p[0], p[1], p[2], H * 0.085, H * 0.075, H * 0.085, T.leaf[1]); } // lõi tán nhỏ, sau lớp lá
      const leaves = [], qq = new THREE.Quaternion(), M3 = new THREE.Matrix4(), nv = new THREE.Vector3(), tv = new THREE.Vector3(), bv = new THREE.Vector3();
      for (let k = 0; k < 30; k++) { // lá tim: 2 thuỳ elip nghiêng chữ V (tim), mỏng theo pháp tuyến tán (nghiêng về camera), 60 % lá ở nửa trước
        const a = (k < 18 ? FR + (r() - 0.5) * Math.PI * 1.2 : r() * Math.PI * 2), e = Math.max(-0.9, Math.min(0.9, (r() - 0.4) * 1.6)), c = Math.sqrt(1 - e * e), d = 0.8 + r() * 0.25;
        const p = [Math.cos(a) * c * drx * d, dcy + e * dry * d, Math.sin(a) * c * drx * d], sz = H * (0.12 + r() * 0.04), cl = crownColor(T.leaf, Math.min(1, c * d), e);
        nv.set(p[0] / drx + FW[0] * 0.9, (p[1] - dcy) / dry, p[2] / drx + FW[2] * 0.9).normalize(); tv.set(-nv.z, 0, nv.x); if (tv.lengthSq() < 1e-4) tv.set(1, 0, 0); tv.normalize(); bv.crossVectors(nv, tv).normalize();
        for (const sx of [-1, 1]) { M3.makeBasis(tv, bv, nv); qq.setFromRotationMatrix(M3).multiply(_q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), sx * 0.55));
          blob(p[0] + tv.x * sx * sz * 0.22 + bv.x * sz * 0.08, p[1] + tv.y * sx * sz * 0.22 + bv.y * sz * 0.08, p[2] + tv.z * sx * sz * 0.22 + bv.z * sz * 0.08, sz * 0.3, sz * 0.48, sz * 0.12, cl, qq.clone()); }
        leaves.push([p[0] + nv.x * 0.04, p[1] + nv.y * 0.04, p[2] + nv.z * 0.04]); }
      for (let k = 0; k < 26; k++) o.fruit.push([...leaves[k], 1]); // trái đậu trên mặt lá phía trước
      o.orbit = { y: ccy, R, n: 14 }; o.rings = [{ y: ccy, R }, { y: ccy, R: R * 0.9 }];
      o.halo = [ccy, R * 1.35, R * 1.4];
    }
  }
  return o;
}

// ---------- Hình dùng chung ----------
function trunkGeo() { // trụ thon có vân (dải màu theo chiều cao + bóng theo hướng)
  const g = new THREE.CylinderGeometry(0.65, 1, 1, 8, 6).translate(0, 0.5, 0), p = g.attributes.position, c = new Float32Array(p.count * 3), a = col('#ffe680'), b = col('#cf9200');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i), band = Math.floor(y * 6) % 2 ? 0.88 : 1, k = 0.5 + 0.5 * x; _c.copy(b).lerp(a, k).multiplyScalar(band * 1.05); c.set([_c.r, _c.g, _c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
function blobGeo() { // khối cầu: sáng ở đỉnh / phía trước (giả gradient lá), màu thật nhân instanceColor
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = 0.88 + 0.16 * (0.6 * p.getY(i) + 0.4 * (p.getX(i) + p.getZ(i)) * 0.7); c.set([k, k, k], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
function coneGeo() { const g = new THREE.ConeGeometry(1, 1, 10, 1, true).translate(0, 0.5, 0); const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = 0.75 + 0.3 * p.getY(i); c.set([k, k, k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
// Trái 🪷: 5 cánh elip tròn đầu (dài: rộng ≈ 2: 1), xoè 116°, cánh xen #ffc4da / #ff94bd (vertex: 1 = màu cánh chính
// 0,8 = cánh xen, viền tối hơn), màu cánh nhân instanceColor; đế vàng #ffd23f phẳng là lưới riêng (lotusBaseGeo) để không bị nhuộm hồng.
function lotusGeo() {
  const parts = [];
  for (let k = 0; k < 5; k++) { const e = new THREE.SphereGeometry(1, 8, 6).scale(0.036, 0.07, 0.016).translate(0, 0.062, 0).rotateX(-0.25).rotateZ(rad(-58 + 29 * k)); parts.push([e, k % 2 ? 0.8 : 1]); }
  const geos = parts.map(([e, k]) => { e = e.toNonIndexed(); const p = e.attributes.position, n = p.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const rim = Math.min(1, Math.abs(p.getZ(i)) < 0.004 ? 1 : 0), v = k * (1 - 0.22 * rim); c.set([v, v * (1 - 0.12 * rim), v * (1 - 0.06 * rim)], i * 3); } e.setAttribute('color', new THREE.BufferAttribute(c, 3)); e.deleteAttribute('uv'); return e; });
  let pos = [], cl = [], nr = []; for (const e of geos) { pos.push(...e.attributes.position.array); cl.push(...e.attributes.color.array); e.computeVertexNormals(); nr.push(...e.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); return g;
}
const lotusBaseGeo = () => new THREE.CylinderGeometry(0.078, 0.066, 0.02, 16).translate(0, 0.006, 0); // đế vàng phẳng nhìn rõ dưới cánh
const HALO_VS = `varying vec2 vUv; varying vec3 vC; varying float vO;
void main(){ vUv = uv * 2.0 - 1.0; vC = instanceColor; vec3 c = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz; float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
  vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 bk = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); vO = length(instanceMatrix[2].xyz); // lùi ra sau tán (phía xa camera); scale.z = độ đậm
  gl_Position = projectionMatrix * viewMatrix * vec4(c - bk * max(sx, sy) * .8 + rt * position.x * sx + up * position.y * sy, 1.); }`;
// Quầng ấm: tâm .85 → giữa .35 → mép 0, trộn thường (không cộng sáng nên không trắng xoá trên nền sáng).
const HALO_FS = `uniform float uO; varying vec2 vUv; varying vec3 vC; varying float vO; void main(){ float d = length(vUv); float a = (d < .5 ? mix(.85, .35, d / .5) : mix(.35, 0., (d - .5) / .5)) * uO * vO; if (a <= .003) discard; gl_FragColor = vec4(vC, a); }`;
const SP_VS = `uniform float uT, uPpu; attribute vec4 aC; attribute vec4 aS; attribute vec3 aCol; varying vec3 vC; varying float vA; varying float vStar;
void main(){ float r = aC.w, a = aS.x, ph = aS.y, sp = aS.z, md = aS.w; float life = fract(uT * sp + ph); vec3 p; float sz = 0.1; vA = sin(life * 3.14159); vStar = 0.;
  if (md < .5) { p = vec3(cos(a) * r * (.3 + .7 * fract(a * 3.7)), -r * .5 + life * r * 2.6, sin(a) * r * (.3 + .7 * fract(a * 5.3))); }
  else if (md < 1.5) { p = vec3(cos(a) * r * (.3 + .8 * fract(a * 3.7)), r * .3 - life * r * 2.4, sin(a) * r * (.3 + .8 * fract(a * 5.3))); }
  else if (md < 2.5) { float t = uT * sp * 6.2832; p = vec3(cos(a + t * .3) * r * .95, sin(t * .7 + ph * 6.2832) * r * .7, sin(a + t * .3) * r * .95); vA = .55 + .45 * sin(t * 2. + ph * 9.); sz = .11; }
  else if (md < 3.5) { p = vec3(cos(a) * r * (.4 + .9 * fract(a * 3.7)) + sin(life * 6.28) * r * .2, -r * .3 + life * r * 2., sin(a) * r * (.4 + .9 * fract(a * 5.3))); sz = .13; }
  else { float b = acos(2. * fract(ph * 7.31) - 1.); p = vec3(sin(b) * cos(a), cos(b) * .9, sin(b) * sin(a)) * r * .95; float f = max(0., sin(uT * sp * 6.2832 + ph * 6.2832)); vA = pow(f, 6.); vStar = 1.; sz = .3; }
  vC = aCol; gl_PointSize = sz * uPpu * (vStar > .5 ? .5 + vA : .8 + .4 * fract(ph * 13.));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(aC.xyz + p, 1.); }`;
const SP_FS = `varying vec3 vC; varying float vA; varying float vStar; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float d = length(q);
  float a = vStar > .5 ? max(pow(max(0., 1. - abs(q.x) * 6.) * max(0., 1. - abs(q.y)), 1.2), pow(max(0., 1. - abs(q.y) * 6.) * max(0., 1. - abs(q.x)), 1.2)) + max(0., 1. - d * 2.5) : max(0., 1. - d) * max(0., 1. - d);
  gl_FragColor = vec4(vC * a * vA, 1.); }`;

// ---------- Lưới chung cho cả khu ----------
export function makeMeritView({ root, camera, viewH = () => innerHeight, weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 }) {
  const inst = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, 16); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); return m; };
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, ...o });
  const M = {
    seg: inst(trunkGeo(), std({ metalness: 0.1, roughness: 0.5, emissive: '#3a2600', emissiveIntensity: 0.4 })),
    blob: inst(blobGeo(), std({ roughness: 0.6, emissive: '#f5b400', emissiveIntensity: 0.12 })),
    cone: inst(coneGeo(), std({ emissive: '#2a1c00', emissiveIntensity: 0.5, side: THREE.DoubleSide, flatShading: true })),
    fruit: inst(lotusGeo(), std({ roughness: 0.4, emissive: '#ff4f9a', emissiveIntensity: 0.22 })),
    ring: inst(new THREE.TorusGeometry(1, 0.035, 6, 48), new THREE.MeshBasicMaterial({ color: '#fff0b0', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })),
  };
  const haloMat = new THREE.ShaderMaterial({ uniforms: { uO: { value: 0.9 } }, vertexShader: HALO_VS, fragmentShader: HALO_FS, transparent: true, depthWrite: false });
  M.halo = inst(new THREE.PlaneGeometry(2, 2), haloMat); M.halo.renderOrder = 1;
  M.fbase = inst(lotusBaseGeo(), new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.45, emissive: '#7a5200', emissiveIntensity: 0.4 }));
  const SPMAX = 16, SPPER = 40, spGeo = new THREE.BufferGeometry(), N0 = SPMAX * SPPER;
  spGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N0 * 3), 3));
  for (const [k, n] of [['aC', 4], ['aS', 4], ['aCol', 3]]) spGeo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N0 * n), n));
  spGeo.setDrawRange(0, 0);
  const spMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uPpu: { value: 100 } }, vertexShader: SP_VS, fragmentShader: SP_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparks = new THREE.Points(spGeo, spMat); sparks.frustumCulled = false; sparks.renderOrder = 3; root.add(sparks);
  for (const m of Object.values(M)) m.renderOrder ||= 0;

  let trees = [], sig = '', fruits = [], rings = [], orbits = [], any = false;
  const ensure = (m, n) => { if (m.instanceMatrix.count >= n) return m; const cap = Math.max(n, m.instanceMatrix.count * 2); const nm = new THREE.InstancedMesh(m.geometry, m.material, cap); nm.count = 0; nm.frustumCulled = false; nm.renderOrder = m.renderOrder; nm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.remove(m); root.add(nm); m.dispose?.(); return nm; };
  const cache = new Map();
  const treeOf = (t) => {
    const g = t.g, key = `${t.i}|${t.sd}|${t.p}|${Math.round(g * 40)}|${t.pest ? 1 : 0}`;
    let o = cache.get(key); if (o) return o;
    o = build(t.i, g || 1, rng((t.sd + 1) * 7919 + (t.p % 100000) * 31 + t.i * 97), g === 0);
    if (cache.size > 400) cache.clear(); cache.set(key, o); return o;
  };
  // ---- mỗi lần vẽ (≈ 4 lần / s): danh sách cây hiện có; dựng lại buffer khi đổi ----
  const api = {
    begin() { trees = []; },
    add(t) { trees.push(t); }, // t: { k, x, y, z, i (dáng), sd, p, g (0 = mầm), ripe, pest, mine, scr (khoảng cách tới tâm màn hình) }
    end() {
      const s = trees.map((t) => `${t.k}:${t.i}:${t.p}:${Math.round(t.g * 40)}:${t.ripe ? 1 : 0}:${t.pest ? 1 : 0}`).join(',');
      any = trees.length > 0; for (const m of [...Object.values(M), sparks]) m.visible = any;
      if (s === sig) return; sig = s;
      const L = { seg: [], blob: [], cone: [], halo: [] }; fruits = []; rings = []; orbits = [];
      const sp = []; const spOrder = [...trees].filter((t) => t.ripe || t.g >= 0.6).sort((a, b) => (a.scr ?? 0) - (b.scr ?? 0)).slice(0, SPMAX);
      for (const t of trees) {
        const T = STYLES[t.i], o = treeOf(t), X = t.x, Y = t.y, Z = t.z, dull = t.pest ? 0.62 : 1;
        for (const e of o.seg) L.seg.push(['seg', X, Y, Z, e]);
        for (const e of o.blob) L.blob.push(['blob', X, Y, Z, e, dull]);
        for (const e of o.cone) L.cone.push(['cone', X, Y, Z, e, dull]);
        if (o.halo && !t.pest) L.halo.push([X, Y + o.halo[0], Z, o.halo[1] * (t.ripe ? 1.25 + t.i * 0.03 : 1.1), o.halo[2] * (t.ripe ? 1.3 + t.i * 0.03 : 1.15), T.halo, t.ripe ? 1 : t.g >= 0.6 ? 0.5 : t.g === 0 ? 0.55 : 0.25]);
        const fr = (rr) => { const n = (fr.n = Math.round((weak ? 0.5 : 1) * T.fruits)); return o.fruit.slice(0, n).map(([x, y, z, k], j) => ({ x: X + x, y: Y + y, z: Z + z, s: (0.8 + rr() * 0.7) * k * (0.95 + t.i * 0.012) * (1.55 + t.i * 0.02), ph: rr() * 6.28, c: T.petal[j % 3 === 1 ? 1 : 0], tw: j % 4 === 0 })); };
        const rr = rng(77 + t.i * 13 + t.sd);
        if (t.ripe) { const f0 = fruits.length; fruits.push(...fr(rr)); if (o.orbit) { const n = weak ? 7 : o.orbit.n; for (let j = 0; j < n; j++) orbits.push({ x: X, y: Y + o.orbit.y, z: Z, R: o.orbit.R, a: (j / n) * 6.28, s: 0.9, c: T.petal[j % 2] }); }
          for (const f of fruits.slice(f0, f0 + fr.n)) // quầng mờ sau mỗi trái (thiết kế: rgba(255,236,150,.55), ≈ 1,1× trái)
            L.halo.push([f.x, f.y + 0.05 * f.s, f.z, 0.085 * f.s * 1.1, 0.085 * f.s * 1.1, '#ffec96', 0.55 / 0.9]);
        } else if (t.g >= 0.6 && !t.pest) o.fruit.slice(0, T.fruits).forEach(([x, y, z], j) => { if (j % 3 === 0) L.blob.push(['blob', X, Y, Z, [x, y, z, 0.022, 0.022, 0.022, 0, 0, 0, 1, '#ffd23f'], 1]); }); // nụ vàng ở 1/3 vị trí trái
        if (o.rings) for (const q of o.rings) rings.push({ x: X, y: Y + q.y, z: Z, R: q.R * (t.ripe || t.g === 0 ? 1 : 0.7) });
        if (t.pest) { // 3–5 con sâu nâu bò trên tán + vài đốm lá khuyết
          const pts = o.fruit.filter((_, j) => j % 7 === 1).slice(0, 5);
          pts.forEach(([x, y, z], j) => { L.blob.push(['blob', X, Y, Z, [x, y, z, 0.08, 0.045, 0.055, 0, Math.sin(j), 0, Math.cos(j), '#7a4a1e'], 1]); L.blob.push(['blob', X, Y, Z, [x + 0.07 * Math.cos(j * 2), y + 0.01, z + 0.07 * Math.sin(j * 2), 0.036, 0.036, 0.036, 0, 0, 0, 1, '#2e1806'], 1]); });
          o.fruit.filter((_, j) => j % 5 === 3).slice(0, 4).forEach(([x, y, z]) => L.blob.push(['blob', X, Y, Z, [x - 0.04, y + 0.02, z, 0.026, 0.026, 0.026, 0, 0, 0, 1, '#cfe6b0'], 1]));
        }
        const si = spOrder.indexOf(t);
        if (si >= 0) { const cy = Y + (o.halo ? o.halo[0] : 1), R = o.halo ? Math.max(o.halo[1], o.halo[2]) * 0.75 : 0.4, rr2 = rng(991 + t.k), md = WAVE.has(STYLES[t.i].n) ? [0, 1, 0, 0, 2, 0, 0, 0, 3, 0][t.i] : 0;
          const nP = Math.round((8 + 3 * t.i) * (weak ? 1 / 3 : 1) * (t.ripe ? 1 : 0.35)), nS = weak || !t.ripe ? 0 : Math.min(SPPER - nP, 5 + 2 * t.i);
          for (let j = 0; j < nP + nS; j++) sp.push([X, cy, Z, R, rr2() * 6.28, rr2(), (j < nP ? 0.12 + rr2() * 0.12 : 0.15 + rr2() * 0.25) * (md === 2 ? 0.5 : 1), j < nP ? md : 4, j < nP ? STYLES[t.i].tip : '#ffffff']); }
      }
      for (const k of ['seg', 'blob', 'cone']) { M[k] = ensure(M[k], L[k].length); const m = M[k]; m.count = L[k].length;
        L[k].forEach((it, j) => {
          const [kind, X, Y, Z, e, dull = 1] = it;
          if (kind === 'seg') { const a = _v.set(e[0], e[1], e[2]), b = new THREE.Vector3(e[3], e[4], e[5]), d = b.clone().sub(a), len = d.length() || 1e-4; _q.setFromUnitVectors(UP, d.normalize()); _m.compose(_s.set(X + a.x, Y + a.y, Z + a.z), _q, new THREE.Vector3(e[6], len, e[6])); m.setMatrixAt(j, _m); m.setColorAt(j, _c.copy(col(e[7])).multiplyScalar(1.15)); }
          else if (kind === 'blob') { _q.set(e[6], e[7], e[8], e[9]).normalize(); _m.compose(_s.set(X + e[0], Y + e[1], Z + e[2]), _q, new THREE.Vector3(e[3], e[4], e[5])); m.setMatrixAt(j, _m); m.setColorAt(j, _c.copy(col(e[10])).multiplyScalar(dull)); }
          else { _m.compose(_s.set(X + e[0], Y + e[1], Z + e[2]), _q.identity(), new THREE.Vector3(e[3], e[4], e[3])); m.setMatrixAt(j, _m); m.setColorAt(j, _c.copy(col(e[5])).multiplyScalar(1.12 * dull)); }
        });
        m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      M.halo = ensure(M.halo, L.halo.length); M.halo.count = L.halo.length;
      L.halo.forEach(([x, y, z, rx, ry, c, o], j) => { _m.compose(_s.set(x, y, z), _q.identity(), new THREE.Vector3(rx, ry, o)); M.halo.setMatrixAt(j, _m); M.halo.setColorAt(j, col(c)); });
      M.halo.instanceMatrix.needsUpdate = true; if (M.halo.instanceColor) M.halo.instanceColor.needsUpdate = true;
      M.fruit = ensure(M.fruit, fruits.length + orbits.length); M.fbase = ensure(M.fbase, fruits.length + orbits.length); M.ring = ensure(M.ring, rings.length);
      const A = spGeo.attributes; sp.forEach((e, j) => { A.aC.setXYZW(j, e[0], e[1], e[2], e[3]); A.aS.setXYZW(j, e[4], e[5], e[6], e[7]); const c = col(e[8]); A.aCol.setXYZ(j, c.r, c.g, c.b); });
      for (const k of ['aC', 'aS', 'aCol']) A[k].needsUpdate = true; spGeo.setDrawRange(0, sp.length);
      for (const m of [...Object.values(M), sparks]) m.visible = any;
    },
    // ---- mỗi khung hình: trái nhấp nháy, trái rơi nảy, vòng quay, quầng phập phồng, hạt bay. Trả true nếu cần vẽ lại.
    tick(ms) {
      if (!any) return false;
      const t = ms / 1000, m = M.fruit, mb = M.fbase; let j = 0; const cz = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2), yaw = Math.atan2(cz.x, cz.z); // trái quay mặt về camera
      for (const f of fruits) { const k = f.tw && !weak ? 1 + 0.18 * Math.sin(t * 3 + f.ph) : 1 + 0.06 * Math.sin(t * 2 + f.ph), y = f.fall ? f.y + 0.05 * Math.abs(Math.sin(t * 2.2 + f.ph)) : f.y + 0.012 * Math.sin(t * 1.5 + f.ph);
        _m.compose(_s.set(f.x, y, f.z), _q.setFromAxisAngle(UP, yaw + Math.sin(f.ph) * 0.35), _v.setScalar(f.s * k)); m.setMatrixAt(j, _m); mb.setMatrixAt(j, _m); m.setColorAt(j++, _c.copy(col(f.c)).multiplyScalar(f.tw && !weak ? 1 + 0.35 * Math.max(0, Math.sin(t * 3 + f.ph)) : 1)); }
      const rt = _v.setFromMatrixColumn(camera.matrixWorld, 0).clone(), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      for (const o of orbits) { const a = o.a + t * 0.25, x = o.x + (rt.x * Math.cos(a) + up.x * Math.sin(a)) * o.R, y = o.y + (rt.y * Math.cos(a) + up.y * Math.sin(a)) * o.R, z = o.z + (rt.z * Math.cos(a) + up.z * Math.sin(a)) * o.R;
        _m.compose(_s.set(x, y, z), _q.identity(), new THREE.Vector3(o.s, o.s, o.s)); m.setMatrixAt(j, _m); mb.setMatrixAt(j, _m); m.setColorAt(j++, col(o.c)); }
      m.count = j; mb.count = j; mb.instanceMatrix.needsUpdate = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      rings.forEach((r, i) => { const q = camera.quaternion.clone().multiply(_q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), t * 0.2 * (i % 2 ? -1 : 1))); _m.compose(_s.set(r.x, r.y, r.z), q, new THREE.Vector3(r.R, r.R, r.R)); M.ring.setMatrixAt(i, _m); });
      M.ring.count = rings.length; M.ring.instanceMatrix.needsUpdate = true;
      haloMat.uniforms.uO.value = 0.88 + 0.12 * Math.sin(t * 1.6);
      spMat.uniforms.uT.value = t % 1000; spMat.uniforms.uPpu.value = (viewH() * camera.zoom) / Math.max(1e-3, camera.top - camera.bottom);
      return true;
    },
    meshes: () => [...Object.values(M), sparks],
  };
  return api;
}
// "ting" nhẹ lúc cây vừa chín (theo công tắc âm thanh của app).
export function meritTing() {
  try { if (localStorage.getItem('office-garden-sfx') === 'off') return; } catch { /* */ }
  try { const A = meritTing.ctx ||= new AudioContext(); for (const [f, d] of [[1568, 0], [2093, 0.12], [2637, 0.24]]) { const o = A.createOscillator(), g = A.createGain(), t = A.currentTime + d; o.frequency.value = f; g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(g).connect(A.destination); o.start(t); o.stop(t + 0.27); } } catch { /* */ }
}
