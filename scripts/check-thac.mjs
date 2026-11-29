// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm hồ bậc thang đá trắng + ao to + xếp lại chuồng vòng 6: node scripts/check-thac.mjs
// 1) Ô 15–20 đúng bảng toạ độ dãy giữa vườn (quay mặt về camera), ô 1–14 giữ nguyên. 2) Không chồng chuồng ở mọi số ô: sân chuồng 2,2 × 2,2 m (+ lề) không chạm nhau,
//    không chạm hồ / ao / bùn / bục / bảng vườn / chậu / biển / góc nghỉ / cây to / lốp / khúc gỗ / suối / bậc thác, trong sân, ngoài vùng trống trước cửa hông.
// 3) Luật an toàn "trúng nước thì dời phải": trượt một ao giả dọc các dãy (bước 0,25 m) → không bao giờ chồng chuồng, ô trúng nước luôn kèm cảnh báo thiết kế lại.
// 4) Bậc thác: đỉnh ở mép bắc Chính Đài, bậc thấp dần, sườn cách thang cuốn ≥ 5 m, không chạm đảo am; ao trong vườn sát mép nam.
// A* tới mọi ô / ghế: kiểm trong trình duyệt (window.__denQA.path), ghi mục Vườn Pet.
// G = layout.garden đo trong app 05/11 (dữ liệu mẫu và prod cùng công thức main.js; đổi sàn thì cập nhật ở đây).
import { thacGeo, plotLayout, streamDist, slopeDist, PLOT_HALF } from '../src/pet/thac-geo.js';
import { denGeo } from '../src/den/height.js';

let fail = 0; const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fail++; };
const G = { x0: -54.05, x1: -22.05, z0: 0.4, z1: 40.4, doorZ: 20.4, wallZ1: 33.2 };
// hồ như main.js
G.ponds = [{ x: G.x0 + 17, z: G.doorZ + 3.6, rx: 5.5, rz: 3.5, pinch: 0.45, bridge: 0.8 }, { x: G.x0 + 16, z: G.z0 + 9.5, rx: 2.5, rz: 2, pinch: 0 }];
G.mud = { x: G.x0 + 11.5, z: G.doorZ + 9, r: 1.4 };
G.pondR = (p, a) => 1 - p.pinch * Math.sin(a) ** 4;
G.inPond = (p, x, z, pad = 0) => { const dx = (x - p.x) / (p.rx + pad), dz = (z - p.z) / (p.rz + pad); return Math.hypot(dx, dz) < G.pondR(p, Math.atan2(dz, dx)); };
const T = thacGeo(G); G.ponds.push(T.pond);
const [BIG] = G.ponds;
const OBST = [ // [x, z, r] vật cố định trong sân (garden.js / yard.js)
  [G.x1 - 7, G.doorZ, 1.0, 'bục chọn pet'], [G.x1 - 2.6, G.doorZ - 2.4, 1.6, 'bảng vườn'], [G.x1 - 1.7, G.doorZ + 3.9, 0.45, 'chậu cây'], [G.x1 - 2.6, G.doorZ + 6.2, 1.7, 'biển VƯỜN PET'],
  [G.mud.x, G.mud.z, G.mud.r, 'bãi bùn'], [G.x0 + 24, G.z0 + 7, 1.0, 'góc nghỉ bắc'], [G.x0 + 24, G.z1 - 7, 1.0, 'góc nghỉ nam'], [BIG.x - 8.2, BIG.z - 5.5, 1.55, 'cây to + bục'],
  [G.x0 + 7.5, G.z0 + 28.5, 0.5, 'lốp'], [G.x0 + 8.8, G.z0 + 28.9, 0.8, 'ống hầm'], [G.x0 + 6.5, G.z0 + 13, 0.8, 'khúc gỗ'],
];
const boxPts = (q, pad) => { const h = PLOT_HALF + pad, out = []; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const lx = -h + (2 * h * i) / 8, lz = -h + (2 * h * j) / 8, c = Math.cos(q.yaw), s = Math.sin(q.yaw); out.push([q.x + lx * c + lz * s, q.z - lx * s + lz * c]); } return out; };
const overlap = (a, b) => Math.abs(a.x - b.x) < 2 * PLOT_HALF + 0.2 && Math.abs(a.z - b.z) < 2 * PLOT_HALF + 0.2; // yaw ±6° hoặc ±90°: hộp gần trục
function audit(S, ponds, label, quiet) {
  const bad = [];
  for (let a = 1; a <= 20; a++) for (let b = a + 1; b <= 20; b++) if (overlap(S[a], S[b])) bad.push(`ô ${a}–${b} chồng`);
  for (let n = 1; n <= 20; n++) {
    const q = S[n], pts = boxPts(q, 0.1);
    if (pts.some(([x, z]) => ponds.some((p) => G.inPond(p, x, z, 0.1)))) bad.push(`ô ${n} chạm hồ`);
    if (!quiet) for (const [x, z, r, nm] of OBST) if (Math.hypot(q.x - x, q.z - z) < r + PLOT_HALF * 1.2) bad.push(`ô ${n} đè ${nm}`);
    if (q.x - PLOT_HALF < G.x0 + 0.5 || q.x + PLOT_HALF > G.x1 - 0.3 || q.z - PLOT_HALF < G.z0 || q.z + PLOT_HALF > G.z1) bad.push(`ô ${n} ra ngoài sân`);
  }
  if (!quiet || bad.length) ok(!bad.length, `${label}: ${bad.length ? bad.slice(0, 6).join(', ') : '20 ô không chồng nhau, không chạm hồ / vật cố định, trong sân'}`);
  return bad.length === 0;
}

// 1) bố cục thật
const base = plotLayout({ ...G, ponds: [] }, []), S = plotLayout(G);
const MID = { 15: [-48.3, 31.0], 16: [-44.6, 31.8], 17: [-35.2, 31.0], 18: [-31.3, 30.4], 19: [-25.9, 30.4], 20: [-29.5, 15.5] };
ok(Object.entries(MID).every(([n, [x, z]]) => Math.abs(S[n].x - x) < 0.01 && Math.abs(S[n].z - z) < 0.01 && Math.abs(S[n].yaw) <= 0.1 && !S[n].moved), `ô 15–20 đúng bảng dãy giữa vườn, quay mặt +z: ${[15, 16, 17, 18, 19, 20].map((n) => `${n} (${S[n].x.toFixed(2)}; ${S[n].z.toFixed(2)})`).join(', ')}`);
ok([...Array(14).keys()].map((i) => i + 1).every((n) => S[n].x === base[n].x && S[n].z === base[n].z && S[n].yaw === base[n].yaw), 'ô 1–14 giữ nguyên chỗ cũ');
audit(S, G.ponds, 'bố cục thật');
const near = (f, lim, label) => { const d = Math.min(...[...Array(20).keys()].map((i) => f(S[i + 1]))); ok(d >= lim, `${label}: gần nhất ${d.toFixed(2)} m ≥ ${lim}`); };
near((q) => streamDist(T, q.x, q.z) - PLOT_HALF * 1.42, 0.6, 'sân chuồng cách tim suối ao → hồ lớn');
near((q) => slopeDist(T, q.x, q.z) - PLOT_HALF * 1.42, 1.0, 'sân chuồng cách dải bậc thác');
near((q) => { const P = T.pond, dx = (q.x - P.x) / (P.rx + PLOT_HALF * 1.42), dz = (q.z - P.z) / (P.rz + PLOT_HALF * 1.42); return (Math.hypot(dx, dz) - 1) * Math.min(P.rx, P.rz); }, 0.5, 'sân chuồng cách bờ ao to (xấp xỉ)');
ok([...Array(20).keys()].every((i) => { const q = S[i + 1]; return !(q.x > G.x1 - 5 && Math.abs(q.z - G.doorZ) < 9 - PLOT_HALF); }), 'không ô nào vào vùng trống trước cửa hông');

// 3) trượt ao giả dọc các dãy
const origWarn = console.warn; let warned = 0; console.warn = () => { warned++; };
let tried = 0, good = 0, redesign = 0;
const lanes = [
  ...Array.from({ length: 105 }, (_, i) => ({ x: G.x0 + 3 + i * 0.25, z: G.z0 + 1.5 })), // dãy bắc
  ...Array.from({ length: 125 }, (_, i) => ({ x: G.x0 + 1.9, z: G.z0 + 4 + i * 0.25 })), // dãy sau
];
for (const c of lanes) {
  const fake = { ...T.pond, x: c.x, z: c.z }, ponds = [...G.ponds.slice(0, 2), fake];
  warned = 0; const L = plotLayout({ ...G, ponds }, ponds); tried++;
  let pp = 0; for (let a = 1; a <= 20; a++) for (let b = a + 1; b <= 20; b++) if (overlap(L[a], L[b])) pp++;
  const wet = [...Array(20).keys()].some((i) => boxPts(L[i + 1], 0).some(([x, z]) => G.inPond(fake, x, z, 0)));
  if (pp) { ok(false, `hồ giả (${c.x.toFixed(2)}; ${c.z.toFixed(2)}): ${pp} cặp chuồng chồng nhau`); break; }
  if (wet && !warned) { ok(false, `hồ giả (${c.x.toFixed(2)}; ${c.z.toFixed(2)}): có ô trúng nước mà không cảnh báo`); break; }
  if (warned) redesign++; else good++;
}
console.warn = origWarn;
ok(good + redesign === tried, `trượt ao giả ${tried} chỗ dọc dãy bắc + dãy sau: không lần nào chồng chuồng (${good} chỗ tự dời được, ${redesign} chỗ báo "cần thiết kế lại" và giữ chỗ gốc)`);

// 4) bậc thác so với đảo đài, thang cuốn
const D = denGeo(G), M = D.main, ell = (o, x, z, m) => ((x - o.x) / (o.rx - m)) ** 2 + ((z - o.z) / (o.rz - m)) ** 2 <= 1;
const t0 = T.terr[0], tN = T.terr.at(-1);
ok(ell(M, t0.cx, t0.cz, 0) && !ell(M, t0.cx, t0.cz, 4), `bậc 1 (${t0.cx.toFixed(1)}; ${t0.cz.toFixed(1)}) ở mép bắc Chính Đài, mặt nước ${t0.top} m`);
ok(T.terr.every((o, i) => i === 0 || o.top < T.terr[i - 1].top) && tN.top < 1.5, `8 bậc thấp dần: ${T.terr.map((o) => o.top).join(' → ')} m`);
const laneMin = Math.min(...D.lanes.flatMap((ln) => ln.pts.map(([x, z]) => slopeDist(T, x, z) - ln.hw)));
ok(laneMin >= 5, `sườn đá cách mép thang cuốn ${laneMin.toFixed(2)} m ≥ 5`);
const padMin = Math.min(...[[D.pad.x0, D.pad.z0], [D.pad.x0, D.pad.z1]].map(([x, z]) => slopeDist(T, x, z)));
ok(padMin > 1, `sườn đá không chạm bãi đá chân thang (${padMin.toFixed(2)} m)`);
ok(D.isl.slice(1).every((o) => slopeDist(T, o.x, o.z) > Math.max(o.rx, o.rz) + 1), 'sườn đá không chạm 4 đảo am');
ok(T.pond.z + T.pond.rz < G.z1 && T.pond.z + T.pond.rz > G.z1 - 1.2 && T.pond.x - T.pond.rx > G.x0 && T.pond.x + T.pond.rx < G.x1, `ao to ${2 * T.pond.rx} × ${2 * T.pond.rz} m trong vườn, sát mép nam`);
console.log(fail ? `\n${fail} lỗi` : '\nOK'); process.exit(fail ? 1 : 0);
