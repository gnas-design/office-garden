// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 💧 Hồ bậc thang đá trắng (kiểu Pamukkale) + ao to vòng 6: chunk lười garden.js nạp sau khi dựng ô (như yard.js / lamps.js).
// 8 hồ nước xanh ngọc xếp bậc chéo từ mép bắc Chính Đài (10,5 m) xuống mép trước vườn, nước tràn từng bậc thành rèm trắng rồi đổ xuống ao to 8,6 × 5,8 m trong vườn
// (bọt, gợn, sương, sen, lau, cây hoa bờ), suối về hồ lớn. Hai bên bậc: anh đào, thông nhỏ, cây tán tròn, bụi, cỏ hoa nhiều màu.
// Lệnh vẽ: +1 khối đặc (thân bậc, sườn, mặt hồ, ao, đá, cây, hoa, sen, lau: MỘT MeshStandardMaterial màu đỉnh, chi tiết 0) +1 nước (rèm, suối, gợn, sương, bọt:
// MỘT MeshBasicMaterial, độ trong theo màu đỉnh RGBA, cột trắng của texture cho gợn / sương / bọt). Mây + vách đất ở gói chính (thac-base.js, +1). Mỗi khung chỉ cuộn map.offset.
// KHÔNG có tiếng nước (bỏ tiếng nước nền khu đền: "nghe như gió thổi, khó chịu"). Máy yếu: rèm đứng yên, bỏ rèm phụ phía camera + sương. 0 Convex / relay / D1.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOPS } from './thac-geo.js';

const hn = (i, k = 0) => (Math.imul((i * 374761393 + k * 668265263) | 0, 1274126177) >>> 0) / 4294967296;
const U_WHITE = 0.94; // cột trắng đặc của texture (gợn, sương, bọt); rèm / suối dùng U 0…0,85

/** opts: { T: thacGeo(G), G, root, nav, weak } → { update(t), tris, draws, dispose() } */
export function createThac({ T, G, root, nav, weak = false }) {
  const NT = T.terr.length, terr = T.terr, PL = T.pond, col = new THREE.Color(), c2 = new THREE.Color();
  // ---------- khối đặc: gom hình đã tô màu đỉnh, gộp 1 mesh ----------
  const S = [];
  const solid = (g, hex, flat = true) => { // hex: màu đặc, hoặc g đã có 'color'
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (hex) { const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(hex); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    if (!flat) g.computeVertexNormals();
    const f = g.index ? g.toNonIndexed() : g; if (flat) f.computeVertexNormals(); S.push(f); return f;
  };
  const shade = (g, base, k0 = 0.8, k1 = 0.35, sd = 0) => { // tối dưới sáng trên + lốm đốm (0 tam giác)
    const p = g.attributes.position, n = p.count, a = new Float32Array(n * 3), b = new THREE.Color(base); g.computeBoundingBox(); const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y;
    for (let i = 0; i < n; i++) { const t = (p.getY(i) - y0) / Math.max(1e-3, y1 - y0); col.copy(b).multiplyScalar(k0 + k1 * t + 0.12 * (hn(i * 7 + sd, 77) - 0.5)); col.toArray(a, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  };
  // ---------- nước: pos, uv, màu RGBA ----------
  const W = { P: [], U: [], C: [], I: [] };
  const pushW = (P, U, C, I) => { const b = W.P.length / 3; W.P.push(...P); W.U.push(...U); W.C.push(...C); for (const k of I) W.I.push(k + b); };
  const whiteGeo = (g, a, hex = '#ffffff') => { const p = g.attributes.position.array, n = p.length / 3, U = [], C = []; col.set(hex); for (let i = 0; i < n; i++) { U.push(U_WHITE, 0.5); C.push(col.r, col.g, col.b, a); } pushW(Array.from(p), U, C, g.index ? Array.from(g.index.array) : [...Array(n).keys()]); };

  // ===== 1. Thân 8 bậc: trụ elip 24 cạnh × 2 tầng, mép lượn sóng ±7 %, kem trắng trên → ngả nâu kem dưới, vệt nhũ đá chảy dọc =====
  const C1 = new THREE.Color('#f6f1e7'), C2 = new THREE.Color('#e4d7c2'), C3 = new THREE.Color('#cdbb9f');
  const lobe = (a, k) => 1 + 0.07 * Math.sin(a * 5 + k * 1.3) + 0.04 * Math.sin(a * 11 + k);
  for (const o of terr) {
    const k = o.k, H = (k < NT - 1 ? o.top - TOPS[k + 1] : o.top) + 0.9, g = new THREE.CylinderGeometry(1, 1.06, H, 24, 2), p = g.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const an = Math.atan2(p.getZ(i), p.getX(i)), l = lobe(an, k), yy = p.getY(i) / H + 0.5, drip = 0.5 + 0.5 * Math.sin(an * 23 + k * 3) * Math.sin(an * 7 + k);
      p.setX(i, p.getX(i) * l); p.setZ(i, p.getZ(i) * l); col.copy(C1).lerp(C2, (1 - yy) * 0.9).lerp(C3, Math.max(0, 0.55 - yy) * 0.8 * drip); if (yy > 0.99) col.copy(C1); col.toArray(a, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.scale(o.rl, 1, o.ra); g.rotateY(T.ang); g.translate(o.cx, o.top - H / 2, o.cz); solid(g, null, false);
  }
  // ===== 2. Sườn đá kem liền dưới các bậc: 80 × 12 đoạn, hai bên thoải xuống mây (phần lọt vào vườn chìm dưới tấm cỏ) =====
  { const NS = 80, NA = 12, P = [], C = [], I = []; const HW = T.HW;
    for (let i = 0; i <= NS; i++) { const u = -0.06 + (1.12 * i) / NS, uu = Math.max(0, Math.min(1, u)), y0 = T.ycT(uu) - (u < 0 || u > 1 ? 0.6 : 0);
      for (let j = 0; j <= NA; j++) { const a = -HW + (2 * HW * j) / NA, e = Math.abs(a) / HW, [x, z] = T.at(u, a); let y = y0 - Math.max(0, e - 0.55) * 6 - 0.2 * hn(i * 7 + j, 3); if (z < T.oz) y = Math.min(y, -0.35);
        P.push(x, y, z); col.copy(C1).lerp(C2, 0.4 + 0.5 * e).lerp(C3, Math.max(0, e - 0.6) * 1.2 * hn(j * 3 + (i >> 2), 5)); C.push(col.r, col.g, col.b); }
      if (i < NS) for (let j = 0; j < NA; j++) { const a0 = i * (NA + 1) + j, b0 = a0 + NA + 1; I.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); } } // mặt quay lên
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); solid(g, null, false); }
  // ===== 3. Mặt hồ mỗi bậc (đứng yên): tâm xanh ngọc đậm → mép nhạt =====
  const fan = (cx, y, cz, pt, n, deep, edge) => { const P = [cx, y, cz], C = [], I = []; col.set(deep).toArray(C, 0); c2.set(edge); for (let i = 0; i < n; i++) { const [x, z] = pt((i / n) * Math.PI * 2, i); P.push(x, y, z); c2.toArray(C, C.length); I.push(0, 1 + ((i + 1) % n), 1 + i); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); solid(g, null); };
  for (const o of terr) fan(o.cx, o.top + 0.02, o.cz, (a) => { const l = lobe(a, o.k) * 0.9; return T.local(o, Math.cos(a) * o.rl * l, Math.sin(a) * o.ra * l); }, 24, '#2fa9bf', '#a6e8ee');

  // ===== 4. Ao to: mặt nước, viền đá kem phía nam (liền màu bậc thang) / xám phía còn lại, sen, lau =====
  const pondPt = (a, s = 1) => { const l = 1 + 0.07 * Math.sin(a * 5) * s; return [PL.x + Math.cos(a) * PL.rx * l, PL.z + Math.sin(a) * PL.rz * l]; };
  fan(PL.x, 0.04, PL.z, (a) => pondPt(a), 32, '#2a8fb8', '#8fd8ef');
  { const g = new THREE.RingGeometry(1, 1.12, 32, 1); g.rotateX(-Math.PI / 2); g.scale(PL.rx, 1, PL.rz); g.translate(PL.x, 0.025, PL.z); solid(g, '#e9dfcd'); }
  const rock = (x, y, z, sx, sy, sz, sd, hex) => { const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.4 * hn(i + sd * 13, 3); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    g.scale(sx, sy, sz); g.rotateY(hn(sd, 9) * 6.28); g.translate(x, y, z); shade(g, hex, 0.75, 0.4, sd); solid(g, null); };
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; if (Math.sin(a) > 0.7 && Math.abs(Math.cos(a)) < 0.55) continue; // chừa chỗ thác đổ vào (phía nam)
    const s = 0.3 + 0.28 * hn(k, 402), l = 1 + 0.07 * Math.sin(a * 5); rock(PL.x + Math.cos(a) * (PL.rx * l + 0.28), 0.07, PL.z + Math.sin(a) * (PL.rz * l + 0.24), s * 1.3, s * 0.55, s, 410 + k, Math.sin(a) > 0 ? '#efe6d6' : '#a8a29e'); }
  for (let k = 0; k < 12; k++) { const a = hn(k, 420) * 6.28, r = 0.35 + 0.55 * hn(k, 421), x = PL.x + Math.cos(a) * r * PL.rx * 0.85, z = PL.z + Math.sin(a) * r * PL.rz * 0.85;
    if (Math.hypot((x - PL.x) / PL.rx, (z - PL.z - PL.rz * 0.6) / PL.rz) < 0.45) continue; // không đặt sen ngay chân thác
    solid(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 8).translate(x, 0.06, z), k % 3 ? '#4d8f45' : '#5a9e4c');
    if (k % 2 === 0) for (let q = 0; q < 4; q++) { const f = new THREE.ConeGeometry(0.06, 0.16, 4); f.rotateZ(0.5); f.rotateY(q * 1.57 + k); f.translate(x, 0.14, z); solid(f, q % 2 ? '#f9a8d4' : '#f472b6'); } }
  for (const [dx, dz] of [[-4.0, -1.4], [3.8, -1.6], [-2.8, -2.4]]) for (let k = 0; k < 7; k++) { const h = 0.7 + 0.6 * hn(k, 430 + dx * 10), g = new THREE.CylinderGeometry(0.015, 0.022, h, 3); g.translate(PL.x + dx + (hn(k, 431 + dz * 10) - 0.5) * 0.7, h / 2, PL.z + dz + (hn(k, 432) - 0.5) * 0.6); solid(g, k % 2 ? '#6b8f3a' : '#7d9a45'); } // 3 khóm lau

  // ===== 5. Cây hoa / thông / bụi / cỏ hoa (chi tiết 0) =====
  const FLC = ['#f9a8d4', '#fde047', '#ffffff', '#c4b5fd', '#fb923c', '#f472b6'];
  const bloom = (x, y, z, s, c) => { solid(new THREE.CylinderGeometry(0.08 * s, 0.13 * s, 1.0 * s, 5).translate(x, y + 0.5 * s, z), '#6b4423');
    for (let q = 0; q < 3; q++) { const g = new THREE.IcosahedronGeometry((0.62 - 0.1 * q) * s, 0); g.translate(x + (q - 1) * 0.35 * s, y + (1.25 + 0.22 * q) * s, z + (q % 2 ? 0.25 : -0.2) * s); shade(g, c, 0.82, 0.3, q + 7); solid(g, null); } };
  const pine = (x, y, z, s) => { solid(new THREE.CylinderGeometry(0.06 * s, 0.09 * s, 0.6 * s, 5).translate(x, y + 0.3 * s, z), '#6b4423');
    for (let q = 0; q < 3; q++) { const g = new THREE.ConeGeometry((0.55 - 0.13 * q) * s, (0.75 - 0.1 * q) * s, 6); g.translate(x, y + (0.75 + 0.38 * q) * s, z); shade(g, '#2f7a3a', 0.8, 0.35, q + 3); solid(g, null); } };
  const bush = (x, y, z, s, c) => { const g = new THREE.IcosahedronGeometry(0.42 * s, 0); g.scale(1, 0.75, 1); g.translate(x, y + 0.28 * s, z); shade(g, c, 0.8, 0.35, 3); solid(g, null); };
  const flowers = (x, y, z, n, r, sd) => { for (let q = 0; q < n; q++) { const a = hn(q, sd) * 6.28, rr = r * Math.sqrt(hn(q, sd + 1)); solid(new THREE.OctahedronGeometry(0.07, 0).translate(x + Math.cos(a) * rr, y + 0.12 + 0.08 * hn(q, sd + 3), z + Math.sin(a) * rr), FLC[Math.floor(hn(q, sd + 2) * FLC.length)]); } };
  const tuft = (x, y, z, s, sd) => { for (let q = 0; q < 4; q++) { const g = new THREE.ConeGeometry(0.035 * s, 0.4 * s, 3); g.translate(0, 0.2 * s, 0); g.rotateZ(0.35 + 0.25 * hn(q, sd)); g.rotateY(q * 1.57 + sd); g.translate(x, y, z); solid(g, q % 2 ? '#7fbf4f' : '#5fa83f'); } };
  const TREEC = ['#f9a8d4', '#fbcfe8', '#86c96a', '#f9a8d4'];
  const onSlope = (x, z) => z > T.oz + 0.3; // trang trí sườn chỉ ở phía khu đài (phía vườn là bờ ao)
  for (let k = 0; k < NT; k++) { const u = k / (NT - 1), o = terr[k];
    for (const sd of [-1, 1]) {
      const lat = sd * (o.ra + 0.9 + 0.5 * hn(k, 601 + sd)), [x, z] = T.at(u, lat), y = T.sideY(u, lat), kind = (k * 2 + (sd > 0)) % 4;
      if (onSlope(x, z)) { if (kind === 0) bloom(x, y, z, 1.0 + 0.25 * hn(k, 602), TREEC[k % 4]); else if (kind === 1) pine(x, y, z, 0.85 + 0.2 * hn(k, 603)); else if (kind === 2) bloom(x, y, z, 0.85, '#86c96a'); else { bush(x, y, z, 1.3, '#5aa04a'); bush(x + 0.6, y, z + 0.4, 0.9, '#f9a8d4'); } }
      const lat2 = sd * (o.ra + 0.2), [x2, z2] = T.at(u + 0.04, lat2); if (onSlope(x2, z2)) { flowers(x2, T.sideY(u + 0.04, lat2), z2, 6, 0.6, k * 13 + sd); tuft(x2 + 0.3, T.sideY(u + 0.04, lat2), z2 - 0.3, 1.1, k + sd); }
      const lat3 = sd * (o.ra + 2.3), [x3, z3] = T.at(u - 0.03, lat3); if (onSlope(x3, z3)) { bush(x3, T.sideY(u - 0.03, lat3), z3, 1.0, hn(k, 610 + sd) > 0.5 ? '#6bb35a' : '#fde68a'); flowers(x3 + 0.5, T.sideY(u - 0.03, lat3), z3 + 0.5, 4, 0.5, k * 17 + sd); }
    }
    for (const a of [1.6, -1.6]) { const [x, z] = T.local(o, Math.cos(a) * o.rl * 0.97, Math.sin(a) * o.ra * 0.97); tuft(x, o.top, z, 0.8, k * 4 + a); flowers(x, o.top, z, 3, 0.25, k * 7 + (a * 10 | 0)); } // mép hồ (hai bên, không ở mép tràn)
  }
  // bờ ao: 2 cây anh đào, 3 bụi, hoa, cỏ
  for (const [dx, dz, kind] of [[-5.6, -0.6, 0], [5.5, -0.9, 1], [-4.8, -3.2, 2], [3.6, -3.4, 3], [0.8, -3.9, 4]]) { const x = PL.x + dx, z = PL.z + dz;
    if (kind === 0) bloom(x, 0, z, 1.25, '#f9a8d4'); else if (kind === 1) bloom(x, 0, z, 1.05, '#fbcfe8'); else bush(x, 0, z, 1.2, kind === 4 ? '#fde68a' : '#5aa04a');
    flowers(x + 0.6, 0, z + 0.5, 7, 0.7, dx * 10 | 0); tuft(x - 0.5, 0, z + 0.6, 1.2, kind); }

  // ===== 6. Suối ao → hồ lớn (nước) + đá cuội ven suối + 2 phiến đá bước =====
  const sp = new THREE.CatmullRomCurve3(T.stream.map(([x, z]) => new THREE.Vector3(x, 0.035, z))), NS = 36;
  { const P = [], U = [], C = [], I = []; col.set('#4aa9d6');
    for (let i = 0; i <= NS; i++) { const u = i / NS, p = sp.getPoint(u), t = sp.getTangent(u), w = 0.6 + 0.2 * Math.sin(u * 7); P.push(p.x - t.z * w, 0.035, p.z + t.x * w, p.x + t.z * w, 0.035, p.z - t.x * w); U.push(0, u * 6, 0.85, u * 6); C.push(col.r, col.g, col.b, 0.9, col.r, col.g, col.b, 0.9); if (i < NS) { const k = i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    pushW(P, U, C, I); }
  for (let i = 2; i <= NS - 2; i += 2) { const u = i / NS, p = sp.getPoint(u), t = sp.getTangent(u); for (const sx of [-1, 1]) if (hn(i, 440 + sx) > 0.3) { const w = 0.85 + 0.15 * hn(i, 441); rock(p.x - t.z * w * sx, 0.06, p.z + t.x * w * sx, 0.2 + 0.12 * hn(i, 442), 0.12, 0.18, 460 + i * 2 + (sx > 0), '#9aa0a6'); } }
  for (const u of [0.45, 0.5]) { const p = sp.getPoint(u); solid(new THREE.CylinderGeometry(0.34, 0.38, 0.1, 7).translate(p.x, 0.06, p.z), '#c8c0b2'); }

  // ===== 7. Rèm nước tràn qua mép từng bậc (sọc trắng mịn, trên ngả xanh nhạt, dưới trắng) + rèm ngắn phía camera =====
  const top = new THREE.Color('#c9f1f5'), bot = new THREE.Color('#ffffff');
  const curtain = (o, yb, span, ac = 0) => { const NA = 18, NV = 4, P = [], U = [], C = [], I = [];
    for (let i = 0; i <= NA; i++) { const a = ac - span + (2 * span * i) / NA, ox = Math.cos(a) * o.rl, oz = Math.sin(a) * o.ra, on = Math.hypot(ox, oz);
      for (let j = 0; j <= NV; j++) { const v = j / NV, out = 0.06 + 0.22 * Math.sin(v * Math.PI * 0.9) + 0.12 * v, y = o.top + 0.03 - (o.top - yb) * v ** 1.25, [x, z] = T.local(o, ox * 1.005 + (ox / on) * out, oz * 1.005 + (oz / on) * out);
        P.push(x, y, z); col.copy(top).lerp(bot, Math.min(1, v * 1.3)); C.push(col.r, col.g, col.b, 0.93); U.push((i / NA) * 0.85, v * (o.top - yb) * 0.5); }
      if (i < NA) for (let j = 0; j < NV; j++) { const a0 = i * (NV + 1) + j, b0 = a0 + NV + 1; I.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); } }
    pushW(P, U, C, I); };
  for (let k = 0; k < NT; k++) curtain(terr[k], k < NT - 1 ? terr[k + 1].top + 0.02 : 0.04, k === NT - 1 ? 0.75 : 1.05);
  if (!weak) { const c = Math.cos(T.ang), s = Math.sin(T.ang), aC = Math.atan2(s + c, c - s); for (let k = 1; k < NT; k++) curtain(terr[k], terr[k].top - 1.0, 0.55 + 0.2 * hn(k, 77), aC + (hn(k, 78) - 0.5) * 0.5); }
  // ===== 8. Gợn trắng mờ (2 vòng) + sương ở chân mỗi rèm, bọt ở chân thác vào ao =====
  for (let k = 1; k <= NT; k++) { const o = k < NT ? terr[k] : { cx: PL.x, cz: PL.z, top: 0.02, rl: PL.rz }, fx = o.cx - T.FX * (o.rl * 0.55), fz = o.cz - T.FZ * (o.rl * 0.55);
    for (let q = 0; q < 2; q++) { const g = new THREE.RingGeometry(0.85 + 0.45 * q, 1.0 + 0.45 * q, 20, 1); g.rotateX(-Math.PI / 2); g.scale(0.45, 1, 1.25); g.rotateY(T.ang); g.translate(fx, o.top + 0.04, fz); whiteGeo(g, 0.45 - 0.17 * q); }
    if (!weak) for (let i = 0; i < 6; i++) { const g = new THREE.OctahedronGeometry(0.12 + 0.1 * hn(i, k * 7 + 3), 0); g.translate(fx + (hn(i, k * 7) - 0.5) * 1.4, o.top + 0.25 + 0.6 * hn(i, k * 7 + 1), fz + (hn(i, k * 7 + 2) - 0.5) * 2.2); whiteGeo(g, 0.35); } }
  { const fx = PL.x + 0.3, fz = PL.z + PL.rz * 0.55; for (let i = 0; i < 9; i++) { const g = new THREE.IcosahedronGeometry(1, 0); g.scale(0.18 + 0.1 * hn(i, 506), 0.06, 0.15 + 0.08 * hn(i, 507)); g.translate(fx + (hn(i, 508) - 0.5) * 2.2, 0.07, fz + (hn(i, 509) - 0.5) * 1.2); whiteGeo(g, 0.9, '#f4fbff'); } }

  // ---------- texture rèm / suối: sọc trắng mịn 128 × 256, cột 112–127 trắng đặc ----------
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const x2 = cv.getContext('2d'), im = x2.createImageData(128, 256);
  for (let yy = 0; yy < 256; yy++) for (let xx = 0; xx < 128; xx++) { const i = (yy * 128 + xx) * 4; if (xx >= 112) { im.data[i] = im.data[i + 1] = im.data[i + 2] = im.data[i + 3] = 255; continue; }
    const st = 0.5 + 0.5 * Math.sin(xx * 0.55 + Math.sin(xx * 0.21) * 3), n = hn(xx * 3 + Math.floor(yy / 18), 4), w = 0.72 + 0.28 * (st * 0.6 + n * 0.4); im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 * w; im.data[i + 3] = 255 * (0.78 + 0.22 * st); }
  x2.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;

  // ---------- 2 mesh ----------
  const sg = mergeGeometries(S); sg.computeBoundingSphere();
  const sMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const solidM = new THREE.Mesh(sg, sMat); solidM.receiveShadow = true; root.add(solidM);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(W.P, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(W.U, 2)); wg.setAttribute('color', new THREE.Float32BufferAttribute(W.C, 4)); wg.setIndex(W.I); wg.computeBoundingSphere();
  const wMat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true }); // một lượt vẽ (trong suốt hai mặt mặc định vẽ 2 lượt)
  const water = new THREE.Mesh(wg, wMat); water.renderOrder = 1; root.add(water);
  // ---------- nav: bậc thang chỉ để ngắm (phần trong vườn: bậc cuối; phía đài đã là vùng chặn của khu đài) ----------
  { const o = terr[NT - 1], pts = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push(T.local(o, Math.cos(a) * o.rl * 1.1, Math.sin(a) * o.ra * 1.1)); }
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); if (Math.min(...zs) < G.z1) nav.block(Math.min(...xs), Math.max(...xs), Math.min(...zs), G.z1 + 0.3); }
  const tris = Math.round(sg.attributes.position.count / 3 + W.I.length / 3);

  return {
    tris, draws: 2,
    update(t) { if (!weak) tex.offset.y = -((t * 0.5) % 1); }, // nước chạy xuống / về hồ lớn (máy yếu đứng yên)
    dispose() { root.remove(solidM, water); sg.dispose(); wg.dispose(); sMat.dispose(); wMat.dispose(); tex.dispose(); },
  };
}
