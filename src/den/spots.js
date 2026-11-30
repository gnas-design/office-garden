// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ☁️ Đảo Đền: toạ độ đồ trên đảo chính + khung đặt đồ 4 đảo am.
// Hàm thuần (không three, không DOM) để index.js dựng cảnh và scripts/check-den.mjs kiểm được bằng node.
// M = geo.main (tâm đảo chính), I = một đảo am của geo.isl. +x đông, +z nam; camera game nhìn từ đông nam.

// Đảo chính: cả cụm đền dời về tây 8 m so với vòng 5, giữ cỡ và vị trí tương đối.
export function mainSpots(M) {
  const MX = M.x, MZ = M.z, R = (dx, dz) => [MX + dx, MZ + dz];
  return {
    TX: MX - 10.5, // tâm nền đền (đền quay mặt về đông)
    RING: { x: MX - 3.3, z: MZ, r: 0.9 }, // vòng sáng + bồ đoàn quỳ lắc xăm
    TABLE: { x: MX - 4.5, z: MZ }, // bàn quẻ
    // Cây mai dời khỏi quạt đông nam vòng sáng để không che người quỳ (dev báo 03/11); bảng Quẻ cả nhà gỡ 04/11
    MAI: R(-0.4, -5.4), DAO: R(-0.4, -1.6), // mai vàng, đào hồng cạnh sân
    // 🍃 Cây bồ đề: đổi cây đa, dời ra khoảng trống đông bắc sân (chỗ cũ bị chuông, đào, mai che đống lá); PILE = đống lá dưới cây (điểm Space / bấm)
    // v2: cây to hơn (cao ≈ 8,6 m, bệ Ø 4,2 m), tâm R(1.5, −11.5); đống lá = tâm + (1,95; 1,95), phía camera, ngoài mép bệ
    BAN: { x: MX + 1.5, z: MZ - 11.5 }, PILE: { x: MX + 3.45, z: MZ - 9.55 },
    // 4 đèn đá sân (giữ chỗ tương đối cũ); đèn tây bắc lùi 2 m về bắc (chỗ cũ của bảng quẻ, bảng đã gỡ 04/11)
    LANTERNS: [R(-5.6, -5.3), R(-5.6, 3.3), R(-1.4, -3.3), R(-1.4, 3.3)],
    BENCHES: [[...R(5.6, -9.0), Math.PI / 4], [...R(-6.0, 5.0), Math.PI / 2], [...R(11, 8), Math.PI / 2]], // [x, z, xoay]
    PINES: [[-15.5, -4], [-16, 3], [-15.2, 6], [-7, -7.8], [-5.5, 7.6], [-12, -14], [-4, -17.5], [-14.5, 12.5], [-3, 17.5], [6, 18.5], [19, -6], [19.5, 6]].map(([x, z]) => R(x, z)),
    BLOOMS: [[...R(6, -16), '#f9a8d4'], [...R(7.5, 14), '#fde047']], // đào / mai rải quanh bãi cỏ (mai nam lùi khỏi đầu cầu Am Công Việc)
    POND: { x: MX + 13.5, z: MZ + 11, rx: 2.4, rz: 1.8 }, FALL: { x: MX + 15.2, z: MZ + 15.2 }, STREAM: R(14.9, 13.2),
    // lối đá bước 15 phiến Ø 1,1 m: đầu thang (đông bắc) → sân đền, lượn nhẹ qua bãi cỏ
    PATH: Array.from({ length: 15 }, (_, i) => { const u = i / 14; return R(15.5 - 16.7 * u, -11.5 + 11.5 * u + Math.sin(u * 3.1) * 1.6); }),
  };
}

// Luật đặt đồ sau này: trong quạt 90° hướng đông nam tính từ vòng sáng, bán kính 4 m, chỉ đặt vật thấp < 0,8 m.
export const inKneelFan = (RING, x, z) => { const dx = x - RING.x, dz = z - RING.z, d = Math.hypot(dx, dz); return d > 0.01 && d <= 4 && (dx + dz) / (d * Math.SQRT2) >= Math.SQRT1_2; };

// Khung đặt đồ một đảo am. La: hướng tâm đảo → đảo chính (đầu cầu), am quay mặt về đó.
// back: hướng "sau lưng am so với camera" (tây bắc; nếu đầu cầu ở đó thì bắc / tây / …), đồ cao chỉ đặt quanh hướng này.
// P(r, d): điểm cách tâm r m (tỉ lệ theo bán kính đảo 7,2 × 6,8), lệch (d − 2,25) × 0,7 rad khỏi back.
// tea: góc trà lệch ~105° khỏi đầu cầu, phía nhìn thấy từ camera hơn, cách tâm 3,7 m; xoay cố định −3π/4 (hai chỗ ngồi
// đối diện nằm trái / phải màn hình, chỗ thứ ba sau bàn. Bàn cờ đặt đúng chỗ này (src/den/co/, nhánh khác).
export function amLayout(I, M) {
  const La = Math.atan2(M.z - I.z, M.x - I.x), sx = I.rx / 7.2, sz = I.rz / 6.8;
  const dif = (p, q) => Math.abs(((p - q + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  const back = [-3 * Math.PI / 4, -Math.PI / 2, -Math.PI, -Math.PI / 4, Math.PI * 3 / 4].find((t) => dif(t, La) > 1.2);
  const P = (r, d) => { const t = back + (d - 2.25) * 0.7; return [I.x + Math.cos(t) * r * sx, I.z + Math.sin(t) * r * sz]; };
  const tA = [La + 1.85, La - 1.85].sort((p, q) => (Math.cos(q) + Math.sin(q)) - (Math.cos(p) + Math.sin(p)))[0];
  const tea = { x: I.x + Math.cos(tA) * 3.7 * sx, z: I.z + Math.sin(tA) * 3.7 * sz, rot: -3 * Math.PI / 4, a: tA };
  // lối đá đầu cầu → am: 7 viên r 1,9 → 5,6 m theo hướng La
  const path = Array.from({ length: 7 }, (_, k) => { const r = 1.9 + k * 0.62, t = La + Math.sin(k) * 0.08; return [I.x + Math.cos(t) * r * sx, I.z + Math.sin(t) * r * sz]; });
  return { La, back, sx, sz, P, tea, path, dif };
}

// Bàn thứ hai trên cùng đảo am ("move game cờ tướng qua chung với đảo cờ vua"): giữa đầu cầu và góc trà, lệch 0,8 rad khỏi hướng đầu cầu
// về phía góc trà, cách tâm 4,6 m (tỉ lệ đảo), xoay −3π/4 như bàn chính. Am Học Hành: bàn cờ tướng phía đông am, cách bàn cờ vua ≈ 4,2 m.
export function ben2(I, Lo) {
  const d = ((Lo.tea.a - Lo.La + 3 * Math.PI) % (2 * Math.PI)) - Math.PI, a = Lo.La + Math.sign(d || 1) * 0.8;
  return { x: I.x + Math.cos(a) * 4.6 * Lo.sx, z: I.z + Math.sin(a) * 4.6 * Lo.sz, rot: -3 * Math.PI / 4, a };
}

// Ba chỗ ngồi quanh kỷ trà / bàn chơi (khung bàn xoay rot): 2 chỗ đối diện (u = 0, v = ±) + 1 chỗ sau bàn (u −). tw / td: rộng / sâu mặt bàn.
export function teaSeats(T, tw = 0.95, td = 0.95) {
  const c = Math.cos(T.rot), s = Math.sin(T.rot), L = (u, v) => [T.x + c * u - s * v, T.z + s * u + c * v];
  return { L, seats: [[0, -td / 2 - 0.42], [0, td / 2 + 0.42], [-tw / 2 - 0.5, 0]].map(([u, v]) => L(u, v)) };
}

// Bảng lịch tháng DUY NHẤT của Thiên Cảnh Đài ("bảng cắt tóc và lịch ở 4 đền nhỏ đưa ra 1 cái ở đền lớn thôi"; trước đó mỗi am một bảng)
// đặt trên Chính Đài, nửa nam sân đền, cách tâm đảo (2,6; +6,4; dời 1,27 m sang TRÁI màn hình so với (3,5; +5,5) lúc đầu, "dời lịch qua trái xíu"; trái màn hình = (−0,707; +0,707) theo (x; z)): ngoài lối đá (≥ 5 m), cách sàn bát xướng (MX + 10; MZ + 1,5) ≥ 7,2 m, cách vòng quỳ lắc xăm ≥ 8 m
// không che cây bồ đề (đông bắc) hay người quỳ (bóng bảng cao 3,1 m dài ≈ 4 m về tây bắc), mặt quay về camera (ry = π/4). front: chỗ đứng đọc bảng trước mặt bảng 1,4 m.
// Hàm thuần: check-den kiểm không chặn lối / bát / vòng quỳ / đèn đá.
export function bangSpot(M) {
  const x = M.x + 2.6, z = M.z + 6.4, ry = Math.PI / 4, nx = Math.sin(ry), nz = Math.cos(ry);
  return { x, z, ry, nx, nz, front: [x + nx * 1.4, z + nz * 1.4] };
}

// 🎐 Bảng Nguyện Vọng (sau khi xem: "để nó ngay cổng lên thiên cảnh đài"): ngay sau cổng đỏ đầu thang cuốn (cổng ≈ tâm đảo + (17,1; −12,9))
// bên phải lối đá bước (phía tây bắc lối, cách lối ≥ 2 m, không chắn), tâm (+12,3; −12,55), giàn chạy bắc–nam, mặt quay về đông (ry = π/2): đón người vừa bước qua cổng
// và vẫn nhìn được từ camera đông nam. Cách cây bồ đề (bệ r 2,1 tại (+1,5; −11,5)) > 8 m, xa cầu am / ghế đá. front: chỗ đứng đọc trước giàn 1,6 m (phía lối đi).
export function wishSpot(M) {
  const x = M.x + 12.3, z = M.z - 12.55, ry = Math.PI / 2, nx = Math.sin(ry), nz = Math.cos(ry);
  return { x, z, ry, nx, nz, front: [x + nx * 1.6, z + nz * 1.6] };
}
