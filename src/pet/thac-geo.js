// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 💧 Hồ bậc thang đá trắng (kiểu Pamukkale) từ Chính Đài xuống Vườn Pet + ao to vòng 6, "Duyệt gói thác".
// Hình học thuần (không three, không DOM): main.js (gói chính) thêm ao to vào G.ponds + dựng vách đất đá / mây (thac-base.js);
// src/pet/thac.js (chunk lười của vườn) dựng bậc thang, nước, cây hoa; garden.js lấy toạ độ 20 ô qua plotLayout; scripts/check-thac.mjs kiểm bằng node.
// Gốc toạ độ = góc đông nam rào Vườn Pet (garden.x1, garden.z1), giống src/den/height.js. +x đông, +z nam; camera góc A cố định nhìn từ đông nam.
// D1 chỉ lưu SỐ ô (pets.plot / players.plot); toạ độ ô tính ở đây nên xếp lại / dời ô không đụng dữ liệu cũ, mọi máy như nhau.

export const PLOT_MIN = 3.2; // khoảng cách tâm hai chuồng cùng dãy tối thiểu khi luật dời ô phải giãn (trước đây 4,4 m)
export const PLOT_HALF = 1.1; // nửa cạnh sân chuồng 2,2 × 2,2 m
const WATER_PAD = 0.3; // lề quanh vùng nước
export const TOPS = [10.52, 9.1, 7.75, 6.45, 5.15, 3.85, 2.55, 1.25]; // độ cao mặt 8 hồ bậc (Chính Đài 10,5 → mép vườn)

/** Toạ độ thác (G = layout.garden: x0, x1, z0, z1, doorZ). */
export function thacGeo(G) {
  const ox = G.x1, oz = G.z1;
  // Trục bậc thang: mép bắc Chính Đài (−57,6; 56,6) → mép trước vườn (−37,0; z1 + 1,2)
  const S0 = { x: ox - 35.55, z: oz + 16.2 }, S1 = { x: ox - 14.95, z: oz + 1.2 };
  const DX = S1.x - S0.x, DZ = S1.z - S0.z, L = Math.hypot(DX, DZ), FX = DX / L, FZ = DZ / L, RX = -FZ, RZ = FX, ang = -Math.atan2(FZ, FX);
  const NT = TOPS.length;
  const terr = TOPS.map((top, k) => { const s = (k / (NT - 1)) * L; return { k, cx: S0.x + FX * s, cz: S0.z + FZ * s, ra: 3.3 + 0.4 * Math.sin(k * 1.7) + (k === 0 ? 0.3 : 0), rl: 2.45, top }; });
  // Ao to trong vườn (elip 8,6 × 5,8 m, mép lượn sóng chỉ ở hình): là một hồ G.ponds thật (người / pet bơi, pet tránh như hồ khác)
  const pond = { x: ox - 15.55, z: oz - 3.7, rx: 4.3, rz: 2.9, pinch: 0, catch: true };
  // Suối từ ao về hồ lớn (G.ponds[0] = x0 + 17, doorZ + 3,6, rz 3,5)
  const big = { x: G.x0 + 17, z: G.doorZ + 3.6, rz: 3.5 };
  const stream = [[pond.x - 0.6, pond.z - pond.rz + 0.4], [ox - 16.55, oz - 8.2], [ox - 16.25, big.z + 10], [big.x - 0.5, big.z + 6.5], [big.x + 0.1, big.z + big.rz - 0.4]];
  const pad = { x0: ox - 5.0, x1: ox - 0.3, z1: oz + 3.0 }; // bãi đá chân thang (= DEN.pad)
  const cliff = [[G.x0, oz], [pad.x0, oz], [pad.x0, pad.z1], [ox + 0.3, pad.z1]]; // mép vách: nam vườn → vòng quanh bãi đá chân thang
  const HW = 5.4; // nửa bề ngang sườn đá (hai bên thoải xuống mây); mép sườn cách mép thang cuốn ≥ 5 m (check-thac)
  // độ cao sườn theo u (0 = đỉnh, 1 = bậc cuối) và độ lệch ngang a (m)
  const ycT = (u) => { const f = Math.max(0, Math.min(1, u)) * (NT - 1), i = Math.min(NT - 2, Math.floor(f)), r = f - i; return TOPS[i] + (TOPS[i + 1] - TOPS[i]) * r - 0.35; };
  const sideY = (u, a) => ycT(u) - Math.max(0, Math.abs(a) / HW - 0.55) * 6;
  const at = (u, a) => { const s = u * L; return [S0.x + FX * s + RX * a, S0.z + FZ * s + RZ * a]; };
  // điểm cục bộ của bậc o (lx dọc dòng chảy theo rl, lz ngang theo ra) → thế giới
  const local = (o, lx, lz) => { const c = Math.cos(ang), s = Math.sin(ang); return [o.cx + lx * c + lz * s, o.cz - lx * s + lz * c]; };
  return { ox, oz, S0, S1, L, FX, FZ, RX, RZ, ang, terr, pond, stream, pad, cliff, HW, ycT, sideY, at, local };
}

/** Khoảng cách điểm (x, z) tới đường suối (đường gấp khúc qua điểm điều khiển). */
export function streamDist(T, x, z) {
  let d = Infinity; const s = T.stream;
  for (let i = 1; i < s.length; i++) {
    const [ax, az] = s[i - 1], [bx, bz] = s[i], dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    d = Math.min(d, Math.hypot(x - ax - dx * u, z - az - dz * u));
  }
  return d;
}

/** Khoảng cách (x, z) tới dải bậc thang (trục S0 → S1, đã trừ nửa bề ngang sườn): < 0 là trong dải. */
export function slopeDist(T, x, z) {
  const px = x - T.S0.x, pz = z - T.S0.z, s = Math.max(0, Math.min(T.L, px * T.FX + pz * T.FZ));
  return Math.hypot(px - T.FX * s, pz - T.FZ * s) - T.HW;
}

// Dãy giữa vườn cho ô 15–20 (vòng 6: dãy nam cũ ở mép z1 − 1,5 bị bậc thác / cây hoa / cổng che ở camera góc A): bờ bắc ao to, quay mặt +z (về camera); ô 20 ở bãi cỏ giữa, bắc hồ lớn
const MID = { 15: [5.75, 30.6], 16: [9.45, 31.4], 17: [18.85, 30.6], 18: [22.75, 30.0], 19: [28.15, 30.0], 20: [24.55, 15.1] }; // (x − garden.x0; z − garden.z0)

/**
 * 20 ô chuồng: { x, z, yaw, moved } (mảng 1..20). Ô 1–14: bố cục gốc (sân chữ U); ô 15–20: dãy giữa vườn (bảng MID, vòng 6).
 * Luật an toàn: ô có sân chuồng chạm vùng nước (ao + lề 0,3 m) dời sang PHẢI trên màn hình (dãy bắc 1–6: +x; dãy sau 7–14: −z)
 * sát mép phải vùng nước cách 1,1 m; các ô bên phải trong dãy giãn đều tới ô cuối (đứng yên), tâm ≥ PLOT_MIN; thiếu chỗ thì sang chỗ dự phòng;
 * vẫn thiếu thì giữ chỗ gốc + cảnh báo (không bao giờ chồng chuồng). Với ao hiện tại không ô nào trúng (check-thac kiểm).
 */
export function plotLayout(G, ponds = G.ponds || []) {
  const jit = (n, k) => ((Math.imul((n * 374761393 + k * 668265263) | 0, 1274126177) >>> 0) / 4294967296) * 2 - 1; // −1…1
  const NORTH_K = [2, 3, 1, 4, 0, 5], WING = 4.4, BACKP = Math.min(4.1, (G.z1 - G.z0 - 11.2) / 7), BACK0 = G.z0 + 5.6;
  const S = [null];
  for (let n = 1; n <= 20; n++) {
    const yw = jit(n, 3) * 0.1;
    if (n <= 6) S.push({ x: G.x0 + 5.5 + NORTH_K[n - 1] * WING, z: G.z0 + 1.5, yaw: yw }); // ô 1–2 ngay trước hồ tắm, rồi toả ra hai bên
    else if (n <= 14) S.push({ x: G.x0 + 1.8, z: BACK0 + (n - 7) * BACKP, yaw: Math.PI / 2 + yw });
    else S.push({ x: G.x0 + MID[n][0], z: G.z0 + MID[n][1], yaw: yw }); // quay mặt +z như cánh bắc
  }
  const wet = ponds.filter((p) => p.catch).map((p) => ({ x0: p.x - p.rx - WATER_PAD, x1: p.x + p.rx + WATER_PAD, z0: p.z - p.rz - WATER_PAD, z1: p.z + p.rz + WATER_PAD }));
  if (!wet.length) return S;
  const hits = (q, W) => q.x + PLOT_HALF > W.x0 && q.x - PLOT_HALF < W.x1 && q.z + PLOT_HALF > W.z0 && q.z - PLOT_HALF < W.z1;
  // Chỗ dự phòng: sát tường văn phòng phía nam cửa hông, quay mặt vào sân (−x)
  const clear = (q) => S.every((p) => !p || Math.abs(p.x - q.x) >= 2 * PLOT_HALF + 0.2 || Math.abs(p.z - q.z) >= 2 * PLOT_HALF + 0.2); // không đè chuồng nào (kể cả dãy giữa)
  const spare = [6, 9.5, 13].map((dz) => ({ x: G.x1 - 2.6, z: G.doorZ + dz, yaw: -Math.PI / 2 })).filter((q) => q.z + PLOT_HALF < G.z1 - 0.5 && clear(q));
  const ROWS = [{ ids: [1, 2, 3, 4, 5, 6], ax: 'x', dir: 1 }, { ids: [7, 8, 9, 10, 11, 12, 13, 14], ax: 'z', dir: -1 }]; // ô 15–20 đặt cố định theo bảng MID (không còn dãy nam ở mép ao)
  for (const W of wet) for (const R of ROWS) for (let pass = 0; pass < R.ids.length; pass++) { // lặp tới khi cả dãy khô (ô trúng sang chỗ dự phòng thì xét ô kế)
    const ord = [...R.ids].sort((a, b) => (S[a][R.ax] - S[b][R.ax]) * R.dir); // trái → phải trên màn hình
    const h = ord.findIndex((n) => hits(S[n], W));
    if (h < 0) break;
    const edge = R.dir > 0 ? (R.ax === 'x' ? W.x1 : W.z1) : (R.ax === 'x' ? W.x0 : W.z0);
    const first = edge + R.dir * PLOT_HALF, lastN = ord[ord.length - 1], end = S[lastN][R.ax];
    if (h === ord.length - 1 || (end - first) * R.dir < 0) { console.warn('[thac] ô cuối dãy trúng nước: cần thiết kế lại'); break; }
    let k = ord.length - 1 - h; // số ô sau ô bị trúng (gồm ô cuối)
    while (k > 0 && Math.abs(end - first) / k < PLOT_MIN - 1e-6) k--;
    const toSpare = (n) => { S[n] = { ...spare.shift(), yaw: -Math.PI / 2 + jit(n, 3) * 0.1, moved: true }; };
    if (k === 0) { if (spare.length) { toSpare(ord[h]); continue; } console.warn('[thac] thiếu chỗ dự phòng: cần thiết kế lại'); break; } // ô trúng không vừa trước ô cuối
    const keep = [ord[h], ...ord.slice(h + 1, h + 1 + k)], out = ord.slice(h + 1 + k); // không đủ chỗ: các ô cuối dãy sang chỗ dự phòng (ô giữ cuối cùng đứng ở chỗ ô cuối)
    if (out.length > spare.length) { console.warn('[thac] thiếu chỗ dự phòng: giữ chỗ gốc, cần thiết kế lại'); break; }
    keep.forEach((n, i) => { const v = first + ((end - first) * i) / k; if (v !== S[n][R.ax]) S[n] = { ...S[n], [R.ax]: v, moved: true }; });
    out.forEach(toSpare);
    break;
  }
  for (const W of wet) if (S.some((q) => q && hits(q, W))) console.warn('[thac] còn ô chạm nước: cần thiết kế lại');
  return S;
}
