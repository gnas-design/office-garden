// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎤 Phòng Karaoke VIP: toạ độ dùng chung, ảnh mockups/karaoke/01-so-do-phong.png.
// Gói tải ngay chỉ giữ file nhỏ này: main.js dùng để chặn đường (trước nav.finalize), đặt ghế (trước seatHits) và độ cao sân khấu / khoang VIP.
// Đồ trang trí, mic, hiệu ứng nằm ở chunk lười src/karaoke/room.js (boot.soon); màn hát src/karaoke/ui.js; điệu nhảy src/karaoke/dance.js.
// Mọi số tính từ góc trên trái của nửa phải Game Room (GE = layout.gameExt, x 36,2 → 50,2 · z 18,8 → 38,4) nên văn phòng nở ra thì phòng đi theo.
export function karaGeo(GE) {
  const X = (d) => GE.x0 + d, Z = (d) => GE.z0 + d, R = (x0, x1, z0, z1) => ({ x0: X(x0), x1: X(x1), z0: Z(z0), z1: Z(z1) });
  const g = {
    room: { x0: GE.x0, x1: GE.x1, z0: GE.z0, z1: GE.z1 },
    arch: { z0: Z(14.4), z1: Z(16.6) }, // cổng vòm vàng trên vách ngăn x = GE.x0 (z 33,2 → 35,4)
    stage: R(2.8, 11.2, 0.4, 3.8), cat: R(6.2, 8.2, 3.8, 7.6), H: 0.45, // sân khấu + catwalk cao 0,45 m
    vip: [R(0.2, 2.8, 4.2, 7.8), R(11.2, 13.8, 4.2, 7.8)], VH: 0.3, // 2 khoang VIP nâng 0,3 m
    floor: R(2.45, 12.35, 8.2, 12.7), cell: 0.9, cols: 11, rows: 5, // sàn nhảy LED 11 × 5 ô 0,9 m
    // 4 mic: chỗ người hát đứng (mic đặt trước mặt 0,4 m), quay mặt +z
    mics: [[4.6, 3.0], [7.0, 3.0], [9.4, 3.0], [7.2, 7.0]].map(([x, z], i) => ({ x: X(x), z: Z(z), i, name: i < 3 ? `Mic sân khấu ${i + 1}` : 'Mic catwalk' })),
    // Sofa: [tâm x, tâm z, hướng mặt (rad, 0 = +z)]; lounge 3 bộ chữ U quanh bàn thấp, mỗi khoang VIP chữ L
    sofas: [],
    tables: [],
    bar: R(12.0, 13.8, 17.8, 18.4), // quầy bar góc đông nam (tháp ly sâm panh)
    back: R(1.0, 13.0, 0, 0.75), // màn LED + loa + cột LED sau sân khấu
  };
  for (const cx of [3.6, 7.4, 11.2]) { // lounge z 32,4 → 35,2
    g.sofas.push([X(cx), Z(16.1), Math.PI], [X(cx - 1.25), Z(14.7), Math.PI / 2], [X(cx + 1.25), Z(14.7), -Math.PI / 2]);
    g.tables.push([X(cx), Z(14.7)]);
  }
  for (const [p, s] of [[g.vip[0], 1], [g.vip[1], -1]]) { // chữ L: một sofa dựa vách ngoài, một sofa dọc mép trên
    const wx = s > 0 ? p.x0 + 0.45 : p.x1 - 0.45;
    g.sofas.push([wx, p.z0 + 2.05, s * Math.PI / 2], [s > 0 ? p.x0 + 1.25 : p.x1 - 1.25, p.z0 + 0.55, 0]);
  }
  const inR = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
  g.inRoom = (x, z) => inR(g.room, x, z);
  g.y = (x, z) => (x < g.room.x0 || x > g.room.x1 || z < g.room.z0 || z > g.room.z1 ? 0 : inR(g.stage, x, z) || inR(g.cat, x, z) ? g.H : g.vip.some((r) => inR(r, x, z)) ? g.VH : 0);
  // Vật cản (x0, x1, z0, z1): vách ngăn chừa cổng vòm, sofa / bàn / quầy, hàng màn LED; lan can khoang VIP (chừa lối vào góc dưới phía trong).
  const W = GE.x0, sofaBox = ([x, z, r]) => { const a = Math.abs(Math.sin(r)) > 0.5; return a ? [x - 0.45, x + 0.45, z - 1.1, z + 1.1] : [x - 1.1, x + 1.1, z - 0.45, z + 0.45]; };
  g.blocks = [[W - 0.12, W + 0.12, GE.z0, g.arch.z0], [W - 0.12, W + 0.12, g.arch.z1, GE.z1], [g.back.x0, g.back.x1, g.back.z0, g.back.z1], [g.bar.x0, g.bar.x1, g.bar.z0, g.bar.z1],
    ...g.sofas.map(sofaBox), ...g.tables.map(([x, z]) => [x - 0.45, x + 0.45, z - 0.3, z + 0.3]),
    ...g.vip.flatMap((p, i) => { const ix = i ? p.x0 : p.x1; return [[ix - 0.05, ix + 0.05, p.z0, p.z1 - 1.3], [p.x0, p.x1, p.z1 - 0.05, p.z1 + 0.05]]; })];
  // Chỗ ngồi: 2 chỗ mỗi sofa (toạ độ thế giới), quay mặt theo sofa.
  g.seats = g.sofas.flatMap(([x, z, r]) => [-0.5, 0.5].map((d) => ({ x: x + Math.cos(r) * d + Math.sin(r) * 0.1, z: z - Math.sin(r) * d + Math.cos(r) * 0.1, rot: r, h: 0.6, name: 'sofa karaoke', kara: 1 })));
  return g;
}
