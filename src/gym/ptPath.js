// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chỗ đứng + đường đi của PT Bảo (coach.js), hàm thuần trên {x, z} để scripts/check-gym-pt.mjs kiểm không cần three / DOM.
// Sửa 03/11 (chủ sản phẩm xem prod): (1) PT đè lên nhân vật lúc vừa vào trạm (goTo dẫn đường đặt đích ĐÚNG chỗ ngồi, chủ tới ngồi trùng PT tới 10 s)
// → mọi đích cách chủ ≥ GAP, đường đi vòng quanh chủ (không xuyên thân); (2) PT đi trên mặt nước khi chủ bơi → đích trên bờ trên (phía ghế cứu hộ),
// mọi đích / bước đi ở ngoài mặt nước (hồ nở thêm WATER_M), đường cắt hồ thì đi vòng qua góc hồ.
// Chỗ PT đứng cạnh từng loại máy (toạ độ cục bộ của ghế: x sang trái, z ra trước): máy chạy / đạp / chèo đứng chéo sau, bao cát đứng ngang.
// boxing v5: PT bên phải-trước nhân vật 1,7 m (bao ở z +0,9 → cách bao ~1,9 m), camera ¾ sau vai trái (st/box.js) nên PT không che.
export const SPOT = { run: [1.15, -0.9], cycle: [1.1, -0.8], row: [1.1, -0.6], box: [-1.7, 0.1], legpress: [1.05, 0.2], legext: [1.05, 0.2], squat: [1.2, -0.3], cable: [1.1, 0.3], lift: [0, -1.05], dive: [1.1, -1.2], board: [1.1, -1.2] };
export const SPOT_DEF = [1.05, 0.3];
export const GAP = 1.0, BODY = 0.8, WATER_M = 0.35, DECK = 0.75; // tâm-tâm PT ↔ chủ ≥ 1 m; vòng quanh thân bán kính 0,8; PT (vai ~0,3) không bước vào hồ + 0,35; đứng bờ cách mép 0,75
export const local = (p, rot, x, z, o = { x: 0, z: 0 }) => { o.x = p.x + Math.cos(rot) * x + Math.sin(rot) * z; o.z = p.z - Math.sin(rot) * x + Math.cos(rot) * z; return o; };
export const spotOf = (s, o) => { const [x, z] = SPOT[s.pose] || SPOT_DEF; return local(s, s.rot || 0, x, z, o); };
const inR = (p, R, m) => p.x > R.x0 - m && p.x < R.x1 + m && p.z > R.z0 - m && p.z < R.z1 + m;
export const inWater = (p, R, m = 0) => !!R && inR(p, R, m);
// Đẩy điểm ra mép gần nhất của hồ nở m (điểm ngoài thì giữ nguyên).
export function outRect(p, R, m = WATER_M) {
  if (!R || !inR(p, R, m)) return p;
  const d = [p.x - (R.x0 - m), R.x1 + m - p.x, p.z - (R.z0 - m), R.z1 + m - p.z], i = d.indexOf(Math.min(...d)), e = 1e-3;
  if (i === 0) p.x = R.x0 - m - e; else if (i === 1) p.x = R.x1 + m + e; else if (i === 2) p.z = R.z0 - m - e; else p.z = R.z1 + m + e;
  return p;
}
// Đoạn a→b có cắt hồ nở m không (Liang–Barsky).
export function segHits(a, b, R, m = WATER_M) {
  if (!R) return false;
  let t0 = 0, t1 = 1; const dx = b.x - a.x, dz = b.z - a.z;
  for (const [p, q] of [[-dx, a.x - (R.x0 - m)], [dx, R.x1 + m - a.x], [-dz, a.z - (R.z0 - m)], [dz, R.z1 + m - a.z]]) {
    if (Math.abs(p) < 1e-9) { if (q <= 0) return false; continue; }
    const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 1e-6;
}
// Chủ ở trên mặt hồ (bơi, lặn, đang bay từ cầu / bục xuống): PT đứng bờ trên (phía ghế cứu hộ, lối vào hồ), ngang theo chủ dọc làn bơi.
export const deckOf = (p, R, o = { x: 0, z: 0 }) => { o.x = Math.min(R.x1 - 0.6, Math.max(R.x0 + 0.6, p.x)); o.z = R.z0 - DECK; return o; };
// Đích cuối: cách chủ ≥ GAP (đẩy ra theo hướng PT đang đứng nếu trùng), rồi ra khỏi mặt nước.
export function settle(t, owner, pos, R) {
  if (owner) {
    let dx = t.x - owner.x, dz = t.z - owner.z, d = Math.hypot(dx, dz);
    if (d < GAP) {
      if (d < 1e-3) { dx = pos.x - owner.x; dz = pos.z - owner.z; d = Math.hypot(dx, dz); if (d < 1e-3) { dx = 1; dz = 0; d = 1; } }
      t.x = owner.x + (dx / d) * GAP; t.z = owner.z + (dz / d) * GAP;
    }
  }
  return outRect(t, R);
}
// Điểm đi tạm: đường thẳng tới đích cắt hồ → góc hồ (nở thêm 0,15) ngắn nhất nhìn thấy được; đi xuyên thân chủ → điểm tiếp tuyến bên hông chủ.
export function waypoint(pos, goal, owner, R, o = { x: 0, z: 0 }) {
  if (R && segHits(pos, goal, R)) {
    const m = WATER_M + 0.15; let best = null, bc = Infinity;
    for (const [x, z] of [[R.x0 - m, R.z0 - m], [R.x1 + m, R.z0 - m], [R.x0 - m, R.z1 + m], [R.x1 + m, R.z1 + m]]) {
      const c = { x, z }; if (segHits(pos, c, R)) continue;
      const cost = Math.hypot(x - pos.x, z - pos.z) + Math.hypot(goal.x - x, goal.z - z) + (segHits(c, goal, R) ? 50 : 0);
      if (cost < bc) { bc = cost; best = c; }
    }
    if (best) { o.x = best.x; o.z = best.z; return o; }
  }
  if (owner) {
    const dx = goal.x - pos.x, dz = goal.z - pos.z, L2 = dx * dx + dz * dz;
    if (L2 > 1e-6) {
      const u = Math.max(0, Math.min(1, ((owner.x - pos.x) * dx + (owner.z - pos.z) * dz) / L2)), cx = pos.x + dx * u - owner.x, cz = pos.z + dz * u - owner.z;
      if (u > 0 && u < 1 && Math.hypot(cx, cz) < BODY && Math.hypot(pos.x - owner.x, pos.z - owner.z) > 0.05) {
        const L = Math.sqrt(L2), c = Math.hypot(cx, cz), nx = c > 1e-3 ? cx / c : -dz / L, nz = c > 1e-3 ? cz / c : dx / L; // vòng qua phía đường đi đang lệch
        o.x = owner.x + nx * (BODY + 0.2); o.z = owner.z + nz * (BODY + 0.2);
        if (!R || !inWater(o, R, WATER_M)) return o;
      }
    }
  }
  o.x = goal.x; o.z = goal.z; return o;
}
// Một bước đi (coach.js gọi mỗi khung): tới điểm đi tạm với vận tốc v, rồi chốt ngoài mặt nước. Trả quãng còn lại tới đích cuối.
export function walk(pos, goal, owner, R, v, dt, w = { x: 0, z: 0 }) {
  waypoint(pos, goal, owner, R, w);
  const dx = w.x - pos.x, dz = w.z - pos.z, d = Math.hypot(dx, dz);
  if (d > 1e-6) { const s = Math.min(d, v * dt) / d; pos.x += dx * s; pos.z += dz * s; }
  outRect(pos, R);
  return { wx: w.x, wz: w.z };
}
