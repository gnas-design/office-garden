// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ☁️ Đảo Đền An Lành: hình học đi lại, brief dev. Nạp sẵn trong main.js
// (gói chính) để đi lại được ngay cả khi chunk src/den/index.js chưa nạp. Hàm thuần: độ cao mặt đi denY, vùng đứng denOn, mặt nạ nav
// (mép đảo / cầu / thang là vật cản), thang cuốn (chở theo làn, đường A* qua làn đúng chiều), bấm chọn điểm trên đảo. 0 tin mạng.
// Gốc toạ độ thiết kế = góc đông nam rào Vườn Pet (garden.x1, garden.z1), +x đông, +z nam, giống mockup dao.html.
import * as THREE from 'three';

export const DEN_SPEED = 1.7; // m/s phiến thang cuốn (lần 2: 0,95 vẫn chậm, ≈ 25 s → ≈ 14,6 s một lượt lên đảo chính; trước 0,95 / 0,75 / 1,2)
export const DEN_SLABS = 46; // phiến mỗi làn
const LIP = 0.5; // mép cỏ trang trí quanh đảo (không đi)

export function denGeo(G) {
  const ox = G.x1, oz = G.z1;
  // Khu to ra ("cái đền ko cần phải to, cái zone to là được rồi"): nới sang tây 43 m (phía tây Vườn Pet đang trống), xuống nam 33 m
  const box = { x0: G.x1 - 75, x1: G.x1, z0: G.z1 + 0.3, z1: G.z1 + 73.3 };
  const I = (k, x, z, rx, rz, y, name) => ({ k, x: ox + x, z: oz + z, rx, rz, y, name });
  const main = I('main', -30, 35, 22, 21, 10.5, 'Chính Đài'); // 44 × 42 m (≈ 4,7 lần đảo cũ), đền giữ cỡ cũ, phía đông là bãi cỏ chạy nhảy
  // 4 đảo am Ø ≈ 14 m (gấp 4 diện tích, am giữ cỡ cũ): Bình An tây, Học Hành tây nam, Công Việc nam, Tình Duyên (tên cũ Vui Vẻ, khoá 'vv') tây bắc (thấp nhất)
  const isl = [main, I('ba', -64, 40, 7.2, 6.8, 12.2, 'Am Bình An'), I('hh', -52, 62, 7.2, 6.8, 8.8, 'Am Học Hành'),
    I('cv', -13, 63, 7.2, 6.8, 9.4, 'Am Công Việc'), I('vv', -63, 14, 7.2, 6.8, 7.4, 'Am Tình Duyên')];
  const ell = (o, x, z, m) => { const a = o.rx - m, b = o.rz - m; return a > 0 && b > 0 && ((x - o.x) / a) ** 2 + ((z - o.z) / b) ** 2 <= 1; };
  const edge = (o, tx, tz, m = 0) => { const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d, t = 1 / Math.hypot(ux / (o.rx - m), uz / (o.rz - m)); return [o.x + ux * t, o.z + uz * t]; };
  // Cầu treo: mép đảo chính → mép đảo am, võng 0,45 m (sin), đoạn đi được thò vào mỗi đảo 1,2 m
  const bridges = isl.slice(1).map((o) => {
    const a = edge(main, o.x, o.z, LIP), b = edge(o, main.x, main.z, LIP), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { o, ax: a[0], az: a[1], ay: main.y, bx: b[0], bz: b[1], by: o.y, len, ux: (b[0] - a[0]) / len, uz: (b[1] - a[1]) / len, hw: 0.85 };
  });
  const onBridge = (br, x, z, r) => {
    const px = x - br.ax, pz = z - br.az, s = px * br.ux + pz * br.uz, d = Math.abs(-px * br.uz + pz * br.ux);
    return s > -1.2 && s < br.len + 1.2 && d <= br.hw - r ? s / br.len : null;
  };
  const bridgeY = (br, u) => { const c = Math.min(1, Math.max(0, u)); return br.ay + (br.by - br.ay) * c - Math.sin(c * Math.PI) * 0.45; };
  // Bãi đá chân thang (y = 0) ngay sau khe cổng rào vườn (khe x = garden.x1 − 1,7 ± 1,2)
  const pad = { x0: ox - 5.0, x1: ox - 0.3, z0: oz - 1.5, z1: oz + 3.0 };
  const onPad = (x, z, r) => x >= pad.x0 + r && x <= pad.x1 - r && z >= pad.z0 + r && z <= pad.z1 - r;
  const gate = { x: ox - 1.7, z: oz + 0.15, hw: 1.2 };
  // Thang cuốn đá bay: đường cong bậc 2 A → C → B (mép đông bắc đảo chính), kéo dài 1,4 m vào đảo; 2 làn cách tâm ±1,1 m, rộng 2,0 m
  const A = [ox - 2.4, oz + 2.0], C = [ox - 1.8, oz + 14], B = edge(main, ox - 1, oz + 13, 0.2);
  const bez = (u) => [(1 - u) ** 2 * A[0] + 2 * u * (1 - u) * C[0] + u * u * B[0], (1 - u) ** 2 * A[1] + 2 * u * (1 - u) * C[1] + u * u * B[1]];
  const N = 40, mid = [];
  for (let i = 0; i <= N; i++) mid.push(bez(i / N));
  { const p = mid[N], q = mid[N - 1], d = Math.hypot(p[0] - q[0], p[1] - q[1]); mid.push([p[0] + ((p[0] - q[0]) / d) * 1.4, p[1] + ((p[1] - q[1]) / d) * 1.4]); }
  const laneOf = (k, dir, name) => {
    const pts = mid.map((p, i) => { const a = mid[Math.max(0, i - 1)], b = mid[Math.min(mid.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz); return [p[0] - (dz / d) * k, p[1] + (dx / d) * k]; });
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { name, dir, pts, cum, L: cum.at(-1), sB: cum[N], hw: 1.0 };
  };
  const up = laneOf(-1.1, 1, 'up'), dn = laneOf(1.1, -1, 'dn'); // làn lên phía đông (thẳng khe cổng), làn xuống phía tây
  const lanes = [up, dn];
  up.v = DEN_SPEED; dn.v = (DEN_SPEED * dn.sB) / up.sB; // làn xuống (phía trong đường cong) ngắn hơn: chạy chậm hơn chút cho một lượt cùng ≈ 25 s
  // Chiếu điểm lên làn: { s, d (lệch ngang có dấu), tx, tz (tiếp tuyến) } hoặc null nếu ngoài đoạn [0, L]
  const proj = (ln, x, z) => {
    let best = null;
    for (let i = 1; i < ln.pts.length; i++) {
      const [ax, az] = ln.pts[i - 1], [bx, bz] = ln.pts[i], sx = bx - ax, sz = bz - az, l2 = sx * sx + sz * sz, t = Math.max(0, Math.min(1, ((x - ax) * sx + (z - az) * sz) / l2));
      const qx = ax + sx * t, qz = az + sz * t, d2 = (x - qx) ** 2 + (z - qz) ** 2;
      if (!best || d2 < best.d2) { const l = Math.sqrt(l2); best = { d2, s: ln.cum[i - 1] + t * l, tx: sx / l, tz: sz / l, d: ((x - ax) * -sz + (z - az) * sx) / l, end: (i === 1 && t === 0) || (i === ln.pts.length - 1 && t === 1) }; }
    }
    return best;
  };
  const laneAt = (x, z, r) => { for (const ln of lanes) { const p = proj(ln, x, z); if (p && !p.end && Math.abs(p.d) <= ln.hw - r) return { ln, p }; } return null; };
  const laneY = (ln, s) => 0.08 + (main.y - 0.08) * Math.min(1, Math.max(0, s / ln.sB));
  const at = (pt, ln, s) => { let i = 1; while (i < ln.cum.length - 1 && ln.cum[i] < s) i++; const t = (s - ln.cum[i - 1]) / (ln.cum[i] - ln.cum[i - 1]); return [ln.pts[i - 1][0] + (ln.pts[i][0] - ln.pts[i - 1][0]) * t, ln.pts[i - 1][1] + (ln.pts[i][1] - ln.pts[i - 1][1]) * t]; };
  const inBox = (x, z) => x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1;
  const near = (x, z) => x >= box.x0 - 1 && x <= box.x1 + 1 && z >= G.z1 - 2 && z <= box.z1 + 1;

  // Đứng ở đâu: { k: 'up'|'dn'|'isl'|'br'|'pad', y, ... } hoặc null (ngoài khu / biển mây). Ưu tiên làn > đảo > cầu > bãi chân thang.
  function denOn(x, z) {
    if (!near(x, z)) return null;
    const l = laneAt(x, z, 0);
    if (l) return { k: l.ln.name, ln: l.ln, s: l.p.s, y: laneY(l.ln, l.p.s), tx: l.p.tx, tz: l.p.tz };
    for (const o of isl) if (ell(o, x, z, LIP)) return { k: 'isl', o, y: o.y };
    for (const br of bridges) { const u = onBridge(br, x, z, 0); if (u != null) return { k: 'br', br, y: bridgeY(br, u) }; }
    if (onPad(x, z, 0)) return { k: 'pad', y: 0 };
    return null;
  }
  const denY = (x, z) => denOn(x, z)?.y ?? 0; // độ cao mặt đi (thang: mặt phiến tại chỗ đứng; phiến nối liền nhau nên không phụ thuộc giờ)

  // Mặt nạ nav (createNav addMask): trong khu đền chỉ mặt đảo, cầu, bãi chân thang (và thang khi đi phím) là đi được.
  // grid = true (lưới A*): thang bị chặn, đường A* qua thang do route() ghép theo làn đúng chiều.
  function blocked(x, z, r, grid) {
    if (!inBox(x, z)) return false;
    if (onPad(x, z, r)) return false;
    for (const o of isl) if (ell(o, x, z, LIP + r)) return false;
    for (const br of bridges) if (onBridge(br, x, z, r) != null) return false;
    return grid || !laneAt(x, z, r);
  }
  // Nav ngoài khu: dải rào giữa vườn và khu (z garden.z1 → box.z0) chặn trừ khe cổng; khu nới sang tây vườn nên dải rào chạy tới hết khu
  const fenceBlocks = () => [[Math.min(G.x0, box.x0) - 2, gate.x - gate.hw, G.z1, box.z0], [gate.x + gate.hw, G.x1 + 0.3, G.z1, box.z0]];

  // Thang cuốn = phiến chạy, người đứng yên trên phiến ("thang di chuyển, người đứng yên, thang đưa người đi").
  // slabS: quãng s (dọc làn) của phiến i lúc T giây (Date.now()/1000, đồng hồ chung, không quấn giờ) — index.js vẽ phiến bằng đúng hàm này.
  const slabU = (ln, i, T) => (((i * ln.sB) / DEN_SLABS + ln.v * T) % ln.sB + ln.sB) % ln.sB; // quãng đã chạy từ đầu làn (theo chiều chạy)
  const slabS = (ln, i, T) => { const u = slabU(ln, i, T); return ln.dir > 0 ? u : ln.sB - u; };
  // Vùng neo (lên phiến): làn lên s ∈ [0,45; sB − 0,45), làn xuống s ∈ (0,5; sB − 0,5] (ngoài vùng: phiến đang chìm / nổi ở 2 đầu, hoặc đoạn thò vào đảo).
  const RIDE_IN = 0.45, RIDE_OUT_UP = 0.45, RIDE_OUT_DN = 0.5;
  const inRide = (ln, s) => (ln.dir > 0 ? s >= RIDE_IN && s < ln.sB - RIDE_OUT_UP : s > RIDE_OUT_DN && s <= ln.sB - RIDE_OUT_DN);
  // board(x, z, T) → neo { ln, s0, T0, d } (d: lệch ngang cố định, kẹp ±0,6 m giữa phiến) hoặc null. Neo xong vị trí chỉ còn là hàm của giờ.
  function board(x, z, T) {
    const l = laneAt(x, z, 0);
    if (!l || !inRide(l.ln, l.p.s)) return null;
    return { ln: l.ln, s0: l.p.s, T0: T, d: Math.max(-0.6, Math.min(0.6, l.p.d)) };
  }
  // Tiếp tuyến làn tại s (đoạn chứa s)
  const tanAt = (ln, s) => { let i = 1; while (i < ln.cum.length - 1 && ln.cum[i] < s) i++; const [ax, az] = ln.pts[i - 1], [bx, bz] = ln.pts[i], l = Math.hypot(bx - ax, bz - az); return [(bx - ax) / l, (bz - az) / l]; };
  // ridePos(neo, T) → { x, z, s, done }: chỗ đứng lúc T = phiến dưới chân (s chạy đúng ln.v như phiến) + lệch ngang d. done: tới chỗ bước xuống.
  function ridePos(a, T) {
    const ln = a.ln, s = a.s0 + ln.dir * ln.v * (T - a.T0), done = ln.dir > 0 ? s >= ln.sB - RIDE_OUT_UP : s <= RIDE_OUT_DN;
    const sc = ln.dir > 0 ? Math.min(s, ln.sB - RIDE_OUT_UP) : Math.max(s, RIDE_OUT_DN);
    const [x, z] = at(null, ln, sc), [tx, tz] = tanAt(ln, sc);
    return { x: x - tz * a.d, z: z + tx * a.d, s: sc, done };
  }
  // Bước xuống ở đích: hướng đi tiếp (theo chiều làn) khi còn đứng trên làn; null = đã ra khỏi làn (lên đảo / xuống bãi chân thang).
  function offDir(x, z) { const on = denOn(x, z); return on && (on.k === 'up' || on.k === 'dn') ? [on.tx * on.ln.dir, on.tz * on.ln.dir] : null; }
  // Vùng cho tìm đường: 'lo' (vườn / bãi chân thang / ngoài), 'hi' (đảo, cầu), 'up' / 'dn' (đang trên làn)
  const region = (x, z) => { const on = denOn(x, z); return !on || on.k === 'pad' ? 'lo' : on.k === 'isl' || on.k === 'br' ? 'hi' : on.k; };
  const V = (p) => new THREE.Vector3(p[0], 0, p[1]);
  const laneRun = (ln, s0) => { const out = []; for (let s = s0; ln.dir > 0 ? s < ln.L - 0.3 : s > 0.3; s += ln.dir) out.push(V(at(null, ln, s))); out.push(V(at(null, ln, ln.dir > 0 ? ln.L - 0.3 : 0.3))); return out; };
  const start = (ln) => V(at(null, ln, ln.dir > 0 ? 0.35 : ln.L - 0.35));
  const endOf = (ln) => V(at(null, ln, ln.dir > 0 ? ln.L - 0.3 : 0.3));
  // Đường đi qua khu: nối A* (path) với đoạn đi theo làn đúng chiều. null = không cần (cùng tầng, ngoài thang) → A* thường.
  function route(from, to, path) {
    const fr = region(from.x, from.z); let tr = region(to.x, to.z);
    if (fr === tr && fr !== 'up' && fr !== 'dn') return null;
    const P = (a, b) => path(a, b) || [b.clone()];
    const out = []; let cur = from, side = fr;
    if (fr === 'up' || fr === 'dn') { const ln = fr === 'up' ? up : dn; out.push(...laneRun(ln, proj(ln, from.x, from.z).s + ln.dir)); cur = endOf(ln); side = fr === 'up' ? 'hi' : 'lo'; }
    let goal = to;
    if (tr === 'up') { goal = endOf(up); tr = 'hi'; } else if (tr === 'dn') { goal = endOf(dn); tr = 'lo'; }
    if (side !== tr) { const ln = side === 'lo' ? up : dn; out.push(...P(cur, start(ln)), ...laneRun(ln, ln.dir > 0 ? 0.6 : ln.L - 0.6)); cur = endOf(ln); }
    out.push(...P(cur, goal));
    return out;
  }
  // Bấm chuột: dò tia từ trên xuống, điểm đầu tiên chạm mặt đi của khu (đảo, cầu, thang). null = không trúng (dùng mặt sàn y = 0 như cũ).
  function pick(ray) {
    const o = ray.origin, d = ray.direction;
    if (d.y >= 0) return null;
    for (let y = 12.6; y >= 0.05; y -= 0.12) {
      const t = (y - o.y) / d.y, x = o.x + d.x * t, z = o.z + d.z * t;
      if (!inBox(x, z) && !onPad(x, z, 0)) continue;
      const on = denOn(x, z);
      if (on && Math.abs(on.y - y) < 0.12) return new THREE.Vector3(x, on.y, z);
    }
    return null;
  }
  // Pet bay (Píp) / Aha trợ lý theo ĐỘ CAO chủ ("pet và aha trợ lý bị lỗi khi di chuyển vào đảo"). Hàm thuần, thêm cuối file, không đổi toạ độ đảo
  // baseY = mặt đi dưới chân chủ (0 ngoài khu; đảo / cầu / phiến thang trong khu); Píp (src/season/bip.js) và Aha (src/aha/index.js) cộng offset riêng lên baseY và tự lerp. 0 tin mạng.
  const baseY = (x, z) => (near(x, z) ? denY(x, z) : 0);
  return { box, isl, main, bridges, bridgeY, pad, gate, lanes, up, dn, laneY, at: (ln, s) => at(null, ln, s), proj, denOn, denY, blocked, fenceBlocks, slabS, inRide, board, ridePos, offDir, route, region, pick, inBox, near, baseY };
}
