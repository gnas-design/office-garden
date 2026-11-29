// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Dựng đường đua giả 3D từ các lát nối tiếp (kỹ thuật "pseudo-3D segments", tự viết lại). Chạy một chiều từ vạch xuất phát tới đích.
// Không đụng DOM; mọi số ngẫu nhiên dùng PRNG có seed nên đường luôn giống nhau.
import { SEG, RUMBLE } from './data.js';

export const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const easeIn = (a, b, p) => a + (b - a) * p * p;
const easeOut = (a, b, p) => a + (b - a) * (1 - (1 - p) * (1 - p));
const easeInOut = (a, b, p) => a + (b - a) * (-Math.cos(p * Math.PI) / 2 + 0.5);

// Vật bên đường / trên đường: w = bề rộng va chạm (đơn vị đường, mép = ±1), hit = có va chạm.
export const PROPS = {
  palm: { w: 0.12, hit: true }, lamp: { w: 0.05, hit: true }, sign: { w: 0.3, hit: true }, rock: { w: 0.2, hit: true },
  house: { w: 0, hit: false }, hut: { w: 0, hit: false }, bush: { w: 0, hit: false },
  cone: { w: 0.14, hit: true }, barrel: { w: 0.18, hit: true },
  chev: { w: 0, hit: false }, // biển mũi tên báo trước cua (vàng: cua vừa, đỏ: cua gấp)
  pine: { w: 0.13, hit: true }, signpost: { w: 0.06, hit: true }, building: { w: 0, hit: false }, neon: { w: 0, hit: false }, cliff: { w: 0, hit: false },
};

// Các đoạn đường của "Ven biển": [kiểu, số lát...]. Mỗi đoạn tự có độ cong / dốc, tạo cua gắt dần.
// Mỗi dòng: [vào, giữ, ra, cong, dốc]. Dốc tính theo lát (nhân SEG).
const COAST = [
  [30, 40, 30, 0, 0],            // vạch xuất phát thẳng
  [25, 45, 25, 2, 0],            // cua phải nhẹ
  [30, 40, 30, 0, 20],           // dốc lên
  [30, 30, 30, -3, 0],           // cua trái
  [20, 40, 20, 0, -20],          // dốc xuống
  [25, 25, 25, 4, 0],            // phải
  [25, 25, 25, -4, 0],           // trái (chữ S)
  [40, 60, 40, 0, 30],           // đồi cao
  [30, 40, 30, 3, -30],          // cua phải xuống đồi
  [40, 30, 40, 0, 0],
  [25, 35, 25, -5, 0],           // cua trái gắt
  [20, 20, 20, 5, 10],           // cua phải gắt, dốc nhẹ
  [20, 20, 20, -6, 0],           // gắt hơn
  [40, 50, 40, 0, -25],          // xuống dốc
  [30, 40, 30, 2, 30],           // lên
  [25, 30, 25, -3, 0],
  [25, 30, 25, 4, -20],
  [30, 40, 30, 0, 15],
  [25, 25, 25, -4, 0],
  [25, 25, 25, 5, 0],
  [20, 20, 20, -5, -10],
  [30, 60, 30, 0, 0],            // đua nước rút
  [35, 40, 35, 3, 25],
  [35, 40, 35, -3, -25],
  [40, 50, 40, 0, 0],
  [60, 120, 60, 0, 0],           // đoạn thẳng về đích
];

// Đường dựng tự động (v2 27/10/2026: ngoằn ngoèo hơn). Mỗi đoạn là [vào, giữ, ra, cong, dốc]; các kiểu đoạn:
//   chữ S (hai cua ngược chiều nối liền), cua liên tiếp 3–4 khúc, cua vuông góc kiểu phố (Phố đêm),
//   cua tay áo (chỉ Đèo sương, cong 8), dốc kèm cua, đoạn thẳng ngắn.
const PROC = {
  night: { target: 5600, kinds: [['S', 3], ['chain', 2], ['rect', 3], ['str', 2], ['hill', 1]], S: [4.5, 16], chain: [4, 4.5, 12], rect: 6.5, str: [10, 24], hill: [8, 4], hairpins: 0 },
  pass: { target: 5900, kinds: [['S', 3], ['hill', 3], ['chain', 2], ['str', 1]], S: [3.5, 22], chain: [3, 4, 18], rect: 5, str: [8, 18], hill: [30, 4.5], hairpins: 3 },
};
function procSections(id, rnd) {
  const c = PROC[id], out = [[30, 40, 30, 0, 0]]; // vạch xuất phát thẳng
  const pick = (a, b) => a + Math.round(rnd() * (b - a)), sign = () => (rnd() < 0.5 ? -1 : 1);
  let total = 100, up = 1;
  const push = (...r) => { out.push(r); total += r[0] + r[1] + r[2]; };
  const kinds = {
    S: () => { const [m, L] = c.S, sg = sign(); push(L >> 1, L, L >> 1, sg * m, 0); push(L >> 1, L, L >> 1, -sg * m, 0); },
    chain: () => { const [n, m, L] = c.chain; let sg = sign(); for (let k = 0; k < n + (rnd() < 0.5 ? 1 : 0); k++) { push(L >> 1, L, L >> 1, sg * (m + rnd() * 0.8), 0); sg = -sg; } },
    rect: () => push(8, 10, 8, sign() * c.rect, 0),
    str: () => { const L = pick(...c.str); push(L >> 1, L, L >> 1, 0, 0); },
    hill: () => { const [y, m] = c.hill; push(22, 34, 22, sign() * m, y * up); if (rnd() < 0.4) up = -up; if (total > c.target * 0.65) up = -1; }, // dốc kèm cua: leo dần rồi xuống dần về cuối đường
  };
  const pool = c.kinds.flatMap(([k, w]) => Array(w).fill(k));
  const hairAt = Array.from({ length: c.hairpins }, (_, k) => Math.round(c.target * (0.22 + (0.58 * k) / Math.max(1, c.hairpins - 1))));
  let hp = 0;
  while (total < c.target) {
    if (hp < hairAt.length && total >= hairAt[hp]) { push(22, 30, 22, sign() * 8, 0); push(14, 14, 14, 0, 0); hp++; continue; } // cua tay áo, rồi một đoạn ngắn để thở
    kinds[pool[Math.floor(rnd() * pool.length)]]();
  }
  out.push([60, 120, 60, 0, 0]); // đoạn thẳng về đích
  return out;
}

export function buildTrack(id = 'coast', seed = 7) {
  const rnd = mulberry(seed + (id === 'night' ? 100 : id === 'pass' ? 200 : 0));
  const segs = [];
  const lastY = () => (segs.length ? segs[segs.length - 1].p2.world.y : 0);
  const add = (curve, y) => {
    const n = segs.length;
    segs.push({ index: n, curve, sea: id === 'coast', cliff: id === 'pass', rail: id === 'pass', wd: 1, wd2: 1, props: [], dark: Math.floor(n / RUMBLE) % 2 === 1, p1: { world: { y: lastY(), z: n * SEG }, camera: {}, screen: {} }, p2: { world: { y, z: (n + 1) * SEG }, camera: {}, screen: {} } });
  };
  const secs = []; // các đoạn đã dựng { start, len, curve }
  const road = (enter, hold, leave, curve, y) => {
    secs.push({ start: segs.length, len: enter + hold + leave, curve });
    const startY = lastY(), endY = startY + Math.floor(y) * SEG, total = enter + hold + leave;
    for (let n = 0; n < enter; n++) add(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) add(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) add(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  };
  // Ba chặng: nguyên bản, bản lật (cua trái ↔ phải, dốc lên ↔ xuống), rồi nửa đầu đảo thứ tự; cuối cùng là đoạn thẳng về đích.
  if (id === 'coast') {
    const body = COAST.slice(0, -1);
    for (const r of body) road(...r);
    for (const [a, b, c, cv, y] of body) road(a, b, c, -cv, -y);
    for (const r of body.slice(0, 13).reverse()) road(...r);
    road(...COAST[COAST.length - 1]);
  } else for (const r of procSections(id, rnd)) road(...r);
  const raceEnd = segs.length;                 // đích ở cuối đoạn thẳng
  for (let i = 0; i < 260; i++) add(0, lastY()); // đoạn đệm sau đích để cảnh vẽ không bị cụt
  const finishIndex = raceEnd - 4;
  for (const s of segs) if (s.index >= finishIndex && s.index < finishIndex + 2) s.finish = true;

  // ---- Đoạn hẹp: mặt đường còn 70 % bề rộng ở các chỗ khó (Phố đêm 2 đoạn, Đèo sương 4 đoạn), thu hẹp / mở rộng dần trong 8 lát ----
  const NARROW = { night: 2, pass: 4 }[id] || 0, narrow = [];
  if (NARROW) {
    const hard = secs.filter((q) => Math.abs(q.curve) >= 3.5 && q.start > 300 && q.start + q.len < raceEnd - 200).sort(() => rnd() - 0.5);
    for (const q of hard) {
      const mid = q.start + (q.len >> 1), a = mid - 28, b = mid + 28;
      if (narrow.length < NARROW && narrow.every((z) => Math.abs(z.mid - mid) > 400)) narrow.push({ a, b, mid });
    }
    narrow.sort((p, q) => p.a - q.a);
    const wAt = (n) => { let w = 1; for (const z of narrow) { const k = Math.min(1, Math.max(0, Math.min(n - z.a, z.b - n) / 8 + 0.5)); w = Math.min(w, 1 - 0.3 * k); } return w; };
    for (const s of segs) { s.wd = wAt(s.index); s.wd2 = wAt(s.index + 1); s.narrow = s.wd < 0.999; }
  }

  // ---- Bài trí ----
  const put = (n, kind, off, extra) => { if (segs[n]) segs[n].props.push({ kind, off, ...PROPS[kind], ...extra }); };
  // Biển chevron báo trước mỗi cua ≈ 3 s (≈ 100 lát ở tốc độ ~60 %): vàng cua vừa (|cong| 3–5), đỏ cua gấp (≥ 5); đặt ở phía ngoài cua, thêm vài biển ngay trong cua.
  const chevrons = () => {
    let i = 40;
    while (i < raceEnd - 20) {
      if (Math.abs(segs[i].curve) < 3 || Math.abs(segs[i - 1].curve) >= 3) { i++; continue; }
      let peak = 0, end = i; while (end < raceEnd && Math.abs(segs[end].curve) >= 2) { peak = Math.max(peak, Math.abs(segs[end].curve)); end++; }
      const dir = Math.sign(segs[Math.min(raceEnd - 1, i + 12)].curve) || 1, red = peak >= 5, variant = (dir < 0 ? 0 : 1) + (red ? 2 : 0), outer = dir > 0 ? -1 : 1; // cong > 0 = rẽ phải, phía ngoài là bên trái
      for (const back of [104, 98]) put(Math.max(8, i - back), 'chev', outer * 1.32, { variant });
      for (let k = i + 8; k < end - 4; k += 9) put(k, 'chev', outer * 1.3, { variant });
      i = end + 1;
    }
  };
  if (id === 'coast') for (let n = 8; n < raceEnd; n += 4) {
    const r = rnd();
    const right = n % 8 === 0;
    if (r < 0.34) put(n, 'palm', (right ? 1 : -1) * (1.35 + rnd() * 0.5));
    else if (r < 0.46) put(n, 'bush', (right ? 1 : -1) * (1.25 + rnd() * 0.8));
    if (n % 24 === 0) put(n, 'lamp', (n % 48 === 0 ? 1 : -1) * 1.12);
    if (n % 90 === 0) put(n, 'sign', (rnd() < 0.5 ? 1 : -1) * 1.3, { variant: (n / 90) % 3 | 0 });
    if (n % 60 === 30) put(n, rnd() < 0.5 ? 'house' : 'hut', (rnd() < 0.5 ? 1 : -1) * (3 + rnd() * 3));
    if (n % 140 === 70) put(n, 'rock', (rnd() < 0.5 ? 1 : -1) * (1.3 + rnd() * 0.3));
  }
  else if (id === 'night') for (let n = 6; n < raceEnd; n += 3) { // phố đêm: nhà cao hai bên, cột đèn sáng, biển neon, ít cây
    const side = n % 6 === 0 ? 1 : -1;
    if (n % 6 === 0 || rnd() < 0.5) put(n, 'building', side * (2.2 + rnd() * 1.6), { variant: (rnd() * 3) | 0 });
    if (n % 18 === 0) put(n, 'lamp', (n % 36 === 0 ? 1 : -1) * 1.12);
    if (n % 45 === 0) put(n, 'neon', (rnd() < 0.5 ? 1 : -1) * (1.5 + rnd() * 0.5), { variant: (rnd() * 3) | 0 });
    if (n % 75 === 30) put(n, 'bush', (rnd() < 0.5 ? 1 : -1) * 1.3);
    if (n % 110 === 50) put(n, 'signpost', (rnd() < 0.5 ? 1 : -1) * 1.2);
  }
  else for (let n = 6; n < raceEnd; n += 3) { // đèo sương: thông, đá, cột biển; vách núi bên trái
    const side = n % 6 === 0 ? 1 : -1;
    if (rnd() < 0.55) put(n, 'pine', side * (1.3 + rnd() * 0.9), { variant: (rnd() * 2) | 0 });
    if (n % 30 === 0) put(n, 'rock', (rnd() < 0.5 ? 1 : -1) * (1.2 + rnd() * 0.3));
    if (n % 72 === 0) put(n, 'signpost', (rnd() < 0.5 ? 1 : -1) * 1.2);
    if (n % 40 === 10) put(n, 'cliff', -(2.6 + rnd() * 1.5), { variant: (rnd() * 2) | 0 });
    if (n % 55 === 25) put(n, 'bush', (rnd() < 0.5 ? 1 : -1) * (1.4 + rnd() * 0.7));
  }
  // Vật cản trên đường: cụm nón / thùng; Đèo sương dày hơn (khoảng cách ×0,7).
  const gapMul = id === 'pass' ? 0.7 : 1;
  for (let n = 220; n < raceEnd - 100; n += Math.round((55 + ((rnd() * 70) | 0)) * gapMul)) {
    const x = (rnd() * 1.4 - 0.7), many = 1 + ((rnd() * 3) | 0);
    for (let k = 0; k < many; k++) { const wd = segs[n + k * 2]?.wd ?? 1, lim = 0.85 * wd; put(n + k * 2, rnd() < 0.6 ? 'cone' : 'barrel', Math.max(-lim, Math.min(lim, x * wd + (k - 1) * 0.12))); }
  }
  // Xe cộ thường (chỉ Phố đêm): chạy chậm cùng chiều trong hai làn, là vật cản di động (z, x, speed theo MAX_SPEED).
  const traffic = [];
  if (id === 'night') for (let z = 90 * SEG; z < (raceEnd - 120) * SEG; z += (45 + ((rnd() * 70) | 0)) * SEG) traffic.push({ z, x: rnd() < 0.5 ? -0.5 : 0.5, speed: 0.28 + rnd() * 0.17, color: ['#e11d48', '#0ea5e9', '#facc15', '#e5e7eb', '#a3e635'][(rnd() * 5) | 0], w: 0.3, len: 3.2 * SEG });
  chevrons();
  return { id, segs, length: segs.length * SEG, finishZ: finishIndex * SEG, raceEnd, traffic, rail: id === 'pass', rollMul: { coast: 1, night: 0.5, pass: 2.5 }[id] ?? 1, narrow: narrow.map((z) => ({ a: z.a, b: z.b })) };
}
