// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🥣 Bát xướng (sound bath) Đảo Đền: dữ liệu 7 bát, mô hình âm (hài âm + phách + tắt dần), trình "Cô Thanh Âm chơi" chuỗi nốt, bố trí góc bát.
// Thiết kế (chép từ mockups/den/lich/bat.js). Hàm thuần (không three, không DOM): zone.js / buoi.js / scripts/check-bat.mjs dùng chung.
// Âm thanh chỉ phát khi người chơi VÀO buổi bát xướng; ra là tắt hẳn. Không tải file âm thanh.
// Mô hình: bát kim loại = vòng rung chế độ (n,0), tần số tỉ lệ n(n²−1)/√(n²+1) (Terwagne & Bush 2011, mô hình vòng lệch ~1 % theo Vienna Talk 2015):
//   n = 2, 3, 4, 5 → 1 : 2,83 : 5,42 : 8,77. Bát không tròn tuyệt đối nên mỗi chế độ tách đôi, lệch vài Hz → tiếng "ngân phách".
// Bát pha lê: gần như chỉ có âm gốc, ngân rất lâu, hài cao rất nhỏ.
const ring = (n) => (n * (n * n - 1)) / Math.sqrt(n * n + 1);
export const METAL = [2, 3, 4, 5].map((n) => ring(n) / ring(2)); // [1, 2.83, 5.42, 8.77]
// 7 bát theo thang luân xa phổ biến (C D E F G A B, A4 = 440 Hz; quy ước thương mại, Hz chỉ để biết). Bát Gốc (C3) và bát Tim (F3) là bát đồng trầm, còn lại pha lê.
export const hzOf = (semi, a4 = 440) => +(a4 * 2 ** (semi / 12)).toFixed(1);
const SEMI = [-21, -7, -5, -16, -2, 0, 2]; // so với A4: C3, D4, E4, F3, G4, A4, B4
export const BAT = [
  { k: 0, ten: 'Bát Gốc', not: 'C', oct: 3, loai: 'kim', lx: 'Luân xa Gốc', mau: '#ef4444', r: 0.27 },
  { k: 1, ten: 'Bát Xương cùng', not: 'D', oct: 4, loai: 'pha', lx: 'Luân xa Xương cùng', mau: '#f97316', r: 0.2 },
  { k: 2, ten: 'Bát Rốn', not: 'E', oct: 4, loai: 'pha', lx: 'Luân xa Rốn', mau: '#eab308', r: 0.19 },
  { k: 3, ten: 'Bát Tim', not: 'F', oct: 3, loai: 'kim', lx: 'Luân xa Tim', mau: '#22c55e', r: 0.23 },
  { k: 4, ten: 'Bát Cổ họng', not: 'G', oct: 4, loai: 'pha', lx: 'Luân xa Cổ họng', mau: '#38bdf8', r: 0.175 },
  { k: 5, ten: 'Bát Trán', not: 'A', oct: 4, loai: 'pha', lx: 'Luân xa Trán', mau: '#6366f1', r: 0.165 },
  { k: 6, ten: 'Bát Đỉnh đầu', not: 'B', oct: 4, loai: 'pha', lx: 'Luân xa Đỉnh đầu', mau: '#a855f7', r: 0.155 },
].map((b, i) => ({ ...b, semi: SEMI[i], hz: hzOf(SEMI[i]) }));
// Tần số theo chuẩn A4 (440 mặc định; 432 là tuỳ chọn ẩn chỉ để nghe thử)
export const hzAt = (b, a4 = 440) => (a4 === 440 ? b.hz : hzOf(b.semi, a4));
export const PENTA = [0, 1, 2, 4, 5]; // thang ngũ cung C D E G A
export const NGAN = { kim: 30, pha: 22 }; // giây ngân của âm gốc (hiện trên HUD)

// Một tiếng bát → danh sách "giọng" sine: { f, g (biên độ), a (giây lên), t (giây tắt về −60 dB), beat (Hz lệch cặp phách) }.
// weak (máy yếu): mỗi tiếng tối đa 4 oscillator (bỏ cặp phách hài 3–4) → chỉ giữ 2 giọng đầu.
export function voices(b, cach = 'go', vel = 1, a4 = 440, weak = false) {
  const f0 = hzAt(b, a4); let out;
  if (b.loai === 'pha') out = [ // pha lê: gốc rất trội, hài 2 / 3 nhỏ
    { f: f0, g: 0.55 * vel, a: cach === 'xoa' ? 1.6 : 0.006, t: 22, beat: 0.35 },
    { f: f0 * 2.01, g: 0.06 * vel, a: 0.01, t: 7, beat: 0.9 }, { f: f0 * 3.03, g: 0.025 * vel, a: 0.01, t: 3.5, beat: 1.4 }];
  else { const amp = cach === 'xoa' ? [0.5, 0.22, 0.05, 0.015] : [0.42, 0.3, 0.16, 0.08], dec = [30, 14, 7, 3.5]; // gõ: hài sáng hơn; xoa vành: gốc + hài 2 dâng chậm
    out = METAL.map((r, i) => ({ f: f0 * r, g: amp[i] * vel, a: cach === 'xoa' ? 2.2 + i * 0.4 : 0.004, t: dec[i], beat: [1.6, 2.4, 3.1, 4.0][i] })); }
  return weak ? out.slice(0, 2) : out;
}
// Biên độ một giọng tại t (giây kể từ lúc gõ): lên tuyến tính trong v.a, giữ tới v.a + keo (xoa vành), rồi tắt mũ về −60 dB sau v.t
export const env = (v, t, keo = 0) => (t < 0 ? 0 : t < v.a ? t / v.a : t < v.a + keo ? 1 : Math.exp((-6.9 * (t - v.a - keo)) / v.t));
// Thời điểm một tiếng tắt hẳn (giọng dài nhất về −60 dB): dùng để stop() oscillator
export const tail = (vs, keo = 0) => Math.max(...vs.map((v) => v.a + keo + v.t));

// Cô "chơi" một bản: chuỗi có cấu trúc (không lặp máy móc). opt (một bản trong BAN): not = thang nốt, gap = [min, max] giây giữa 2 tiếng gõ, xoa = cứ mấy câu thì xoa vành.
// - mở bản: xoa vành một bát đồng 14 s (bản bắt đầu bằng F thì bát Tim, còn lại bát Gốc)
// - mỗi "câu" 3–5 tiếng gõ trên thang của bản (không có opt: ngũ cung C D E G A + F / B 15 %), 40 s đầu thưa hơn 1 s; không gõ một bát hai lần liền
// - giữa các câu nghỉ 6–10 s; cứ `xoa`–`xoa + 1` câu thì xoa vành một bát đồng 12–16 s; lực gõ 0,6–1
// - khép bản: 1 tiếng bát Gốc 8 s trước khi hết bản
export function plan(seed, phut = 5, opt = {}) {
  let s = seed >>> 0 || 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296), pick = (a) => a[Math.floor(rnd() * a.length)];
  const out = [], end = phut * 60, NOT = opt.not || PENTA, G = opt.gap || [3.5, 7]; let t, last = -1, cau = 0;
  out.push({ t: 0.2, k: NOT[0] === 3 ? 3 : 0, cach: 'xoa', vel: 0.8, keo: 14 }); t = 0.2 + 14 + 2;
  while (t < end - 10) {
    const n = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < n && t < end - 10; i++) { let k; do k = !opt.not && rnd() < 0.15 ? pick([3, 6]) : pick(NOT); while (k === last && NOT.length > 1); last = k;
      out.push({ t, k, cach: 'go', vel: 0.6 + rnd() * 0.4 }); t += G[0] + rnd() * (G[1] - G[0]) + (t < 40 ? 1 : 0); }
    cau++; t += 6 + rnd() * 4;
    if (cau % ((opt.xoa || 3) + Math.floor(rnd() * 2)) === 0 && t < end - 18) { const k = (opt.not || [0, 3]).includes(3) && rnd() < 0.5 ? 3 : 0, keo = 12 + rnd() * 4; if (t + keo + 2 <= end - 8) { out.push({ t, k, cach: 'xoa', vel: 0.75, keo }); last = k; t += keo + 2; } } // sau xoa nghỉ 2 s: không có tiếng gõ chen lúc xoa
  }
  out.push({ t: end - 8, k: 0, cach: 'go', vel: 0.9, khep: true });
  return out;
}
// 10 bản dựng sẵn ("cứ tạo sẵn 10 bản, sau đó random phát và loop, khi nào user dừng thì dừng"): hạt giống cố định nên mỗi bản luôn phát y hệt
export const BAN = [
  { ten: 'Bình minh trên mây', ic: '🌅', seed: 11, not: [0, 1, 2, 4, 5], gap: [4, 7], xoa: 4, phut: 3.5 },
  { ten: 'Mưa nhẹ mái đền', ic: '🌧️', seed: 23, not: [1, 2, 4, 5, 6], gap: [2.6, 4.5], xoa: 6, phut: 3 },
  { ten: 'Hơi thở đại dương', ic: '🌊', seed: 37, not: [0, 3, 1, 4], gap: [5, 8], xoa: 2, phut: 4 },
  { ten: 'Rừng trúc gió', ic: '🎋', seed: 41, not: [4, 5, 6, 1, 2], gap: [3.5, 6], xoa: 4, phut: 3.5 },
  { ten: 'Trăng rằm', ic: '🌕', seed: 53, not: [5, 0, 1, 2, 4], gap: [6, 9], xoa: 3, phut: 4 },
  { ten: 'Suối nguồn', ic: '💧', seed: 67, not: [2, 4, 5, 6, 1], gap: [2.8, 4.8], xoa: 5, phut: 3 },
  { ten: 'Sen nở', ic: '🪷', seed: 71, not: [3, 4, 5, 0, 1], gap: [4, 6.5], xoa: 3, phut: 3.5 },
  { ten: 'Núi tĩnh', ic: '⛰️', seed: 83, not: [0, 3, 5], gap: [6, 10], xoa: 2, phut: 4 },
  { ten: 'Sao đêm', ic: '✨', seed: 97, not: [6, 5, 2, 4], gap: [5, 8], xoa: 4, phut: 3.5 },
  { ten: 'Về nhà', ic: '🏡', seed: 101, not: [0, 1, 2, 3, 4, 5, 6], gap: [3.5, 6.5], xoa: 3, phut: 4 },
];
export const banPlan = (i) => { const b = BAN[i]; return plan(b.seed, b.phut, b); };
export const NGHI = 4; // giây nghỉ giữa hai bản
// Thứ tự phát: trộn Fisher–Yates theo hạt giống; bản đầu vòng mới khác bản cuối vòng trước (không lặp liền kề)
export function shuffle(seed, prevLast = -1) { let s = seed >>> 0 || 3; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296), a = BAN.map((_, i) => i);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } if (a[0] === prevLast) [a[0], a[1]] = [a[1], a[0]]; return a; }
// Hàng phát lặp mãi: next() trả chỉ số bản kế tiếp, hết vòng thì trộn lại (hạt giống vòng sau = hạt + số vòng)
export function queue(seed) { let round = 0, order = shuffle(seed), i = -1;
  return { next() { if (++i >= order.length) { const last = order[order.length - 1]; round++; order = shuffle(seed + round * 7919, last); i = 0; } return order[i]; }, get pos() { return i + 1; }, get round() { return round; }, get order() { return order; } }; }
// Hơi thở gợi ý: hít 4 s · thở ra 6 s (10 s một nhịp)
export const THO = { hit: 4, tha: 6 };
export const breathAt = (t) => { const c = ((t % 10) + 10) % 10; return c < THO.hit ? { hit: true, k: c / THO.hit, left: Math.ceil(THO.hit - c) } : { hit: false, k: 1 - (c - THO.hit) / THO.tha, left: Math.ceil(10 - c) }; };

// "Gõ cùng": bát hoà nhất với nốt cô vừa chơi, trong thang ngũ cung, khác bát đó. Ưu tiên quãng 5 / quãng 4 (7 / 5 nửa cung), rồi quãng 3 / 6.
const RANK = { 7: 0, 5: 0, 4: 1, 3: 1, 9: 1, 8: 1, 2: 2, 10: 2 };
export function hoaNhat(last) {
  if (!(last >= 0 && last < 7)) return 0; // chưa có nốt nào: bát Gốc
  const pc = (k) => ((BAT[k].semi % 12) + 12) % 12;
  let best = -1, br = 9;
  for (const k of PENTA) { if (k === last) continue; const d = (pc(k) - pc(last) + 12) % 12, r = RANK[d] ?? 3; if (r < br) { br = r; best = k; } }
  return best;
}

// Bố trí góc bát (3b): tâm sàn (ZX, ZZ) = (MX + 10, MZ + 1,5). Cô ngồi phía tây bắc tâm, quay mặt về đông nam; 7 bát vòng cung trước mặt
// (bát Gốc giữa, bát Tim cạnh phải, pha lê nhỏ dần ra hai bên), 6 bồ đoàn hai cánh (đông bắc / tây nam), chừa đông nam cho camera; hết bồ đoàn thì 6 chỗ ngồi sàn vòng ngoài.
export const ORDER = [0, -1, 2, 1, -2, 3, -3]; // vị trí vòng cung của bát k (0 giữa, + phải cô, − trái cô)
export const ZONE = { dx: 10, dz: 1.5, R: 3.5, near: 3.6 }; // near: đứng trên sàn gỗ (bán kính 3,5 m) hoặc sát mép thì hiện nhãn + Space tham gia
export function layout(MX, MZ) {
  const ZX = MX + ZONE.dx, ZZ = MZ + ZONE.dz, NX = ZX - 1.25, NZ = ZZ - 1.25, toSE = Math.atan2(ZZ - NZ, ZX - NX), face = Math.atan2(ZX - NX, ZZ - NZ);
  // góc vòng cung cộng dồn theo bán kính hai bát kề nhau + khe 6 cm (mockup chia đều 0,4 rad làm bát Gốc / bát Tim chồng vành 4 cm)
  const RR = 1.15, byPos = {}; BAT.forEach((b, i) => { byPos[ORDER[i]] = b; }); const ang = { 0: 0 };
  for (const s of [1, -1]) for (let p = s; Math.abs(p) <= 3; p += s) ang[p] = ang[p - s] + s * (byPos[p - s].r + byPos[p].r + 0.06) / RR;
  const bowls = BAT.map((b, i) => { const t = toSE + ang[ORDER[i]]; return { k: i, x: NX + Math.cos(t) * RR, z: NZ + Math.sin(t) * RR, r: b.r, t }; });
  const at = (t, r) => [ZX + Math.cos(t) * r, ZZ + Math.sin(t) * r];
  const pads = Array.from({ length: 6 }, (_, i) => { const t = toSE + (i < 3 ? 1.15 + i * 0.32 : -1.15 - (i - 3) * 0.32), [x, z] = at(t, 2.35); return { x, z, rot: Math.atan2(NX - x, NZ - z) }; });
  const floor = Array.from({ length: 6 }, (_, i) => { const t = toSE + (i < 3 ? 1.0 + i * 0.3 : -1.0 - (i - 3) * 0.3), [x, z] = at(t, 3.05); return { x, z, rot: Math.atan2(NX - x, NZ - z) }; }); // ngồi sàn vòng ngoài (hết bồ đoàn)
  return { ZX, ZZ, NX, NZ, toSE, face, bowls, pads, floor, screen: { x: NX - 0.75, z: NZ - 0.75 }, lanterns: [toSE + 1.9, toSE - 1.9].map((t) => at(t, 3.0)),
    cam: { x: ZX - 0.6, z: ZZ - 0.4, y: 0.6, half: 2.6 } };
}
export const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
