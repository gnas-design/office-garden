// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎤 Dáng người đang hát ở mic, ảnh mockups/karaoke/13-dang-hat-nhun.png. Hàm thuần, không three
// room.js (chunk lười) gọi mỗi khung cho người có act 'sing' đứng ở mic; kiểm bằng scripts/check-karaoke-sing.mjs. 0 tin relay / Convex: suy từ cờ 'sing' sẵn có.
// 4 phong cách cố định theo tên (styleOf): 0 Ballad · 1 Pop · 2 vận hành · 3 Rap / Vina. Nhịp 120 BPM cố định (BEAT 0,5 s), pha lệch theo c.phase (room.js).
// Quy ước góc như dance.js: vai x âm = giơ ra trước / lên, vai z tay trái dương = dang ra; khuỷu x âm = gập; háng x âm = đùi ra trước, háng z chân trái
// dương = dạng ra; gối dương = gập; thân x dương = cúi, z dương = nghiêng phải; đầu x dương = cúi, y dương = quay trái. py / px (m): hạ hông / lệch hông sang trái.
// Gối luôn tính từ độ hạ hông (legs) nên bàn chân không xuyên sàn khi nhún.
export const BEAT = 0.5, MOMENT_BEATS = 2, BOW_S = 1.5, STYLES = ['Ballad', 'Pop', 'Rock', 'Rap'];
const LEG = 0.97, TAU = Math.PI * 2; // háng → đế giày (đùi 0,45 + gối → đế 0,52), src/world.js leg()
const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (x) => { x = cl(x); return x * x * (3 - 2 * x); };

// FNV-1a trên tên: cùng tên luôn cùng phong cách ở mọi máy.
export function styleOf(name) { let h = 2166136261; const s = String(name ?? ''); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % 4; }

export const newPose = () => ({ Ls0: 0, Ls1: 0, Le: 0, Rs0: 0, Rs1: 0, Re: 0, Lh0: 0, Lh1: 0, Lk: 0, Rh0: 0, Rh1: 0, Rk: 0, sp0: 0, sp1: 0, sp2: 0, hd0: 0, hd1: 0, hd2: 0, py: 0, px: 0, ry: 0 });
const KEYS = Object.keys(newPose());
// Đứng thả lỏng (giống 'walker' đứng yên) và cúi chào: đích nội suy của cúi chào.
const REST = { ...newPose(), Ls1: -0.08, Le: -0.15, Rs1: 0.08, Re: -0.15 };
const BOW = { ...newPose(), Ls0: -0.55, Ls1: -0.35, Le: -1.5, Rs0: -0.25, Rs1: 0.05, Re: -0.45, sp0: 0.8, hd0: 0.2 };

// Đặt 2 chân: hạ hông drop (m, ≥ 0), dạng háng hz (rad; chân trái +, chân phải −), cộng thêm lệch hông px (giữ bàn chân tại chỗ).
function legs(o, drop, hz, lift = 0, side = 0) {
  const tilt = Math.asin(Math.max(-0.3, Math.min(0.3, o.px / LEG)));
  for (let s = 0; s < 2; s++) {
    const z = s === 0 ? hz - tilt : -hz - tilt, cz = Math.cos(z), need = (LEG - drop) / (LEG * cz);
    let k = need >= 1 ? 0 : 2 * Math.acos(need);
    if ((s === 0 ? side > 0 : side < 0)) k += lift; // chân nhấc (chạm mũi chân): gập thêm, bàn chân rời sàn
    if (s === 0) { o.Lh0 = -k / 2; o.Lh1 = z; o.Lk = k; } else { o.Rh0 = -k / 2; o.Rh1 = z; o.Rk = k; }
  }
}

// Dáng nền của phong cách tại phách b (số thực, đã cộng pha). Tay phải cầm mic sát miệng (trừ khoảnh khắc Rap).
function base(o, style, b) {
  o.Rs0 = -1.25; o.Rs1 = 0.42; o.Re = -1.95; o.sp1 = 0; o.ry = 0; o.hd2 = 0;
  const k1 = 0.5 - 0.5 * Math.cos(TAU * b); // 0 → 1 → 0 mỗi phách (đáy ở giữa phách)
  if (style === 0) { // 🎵 Ballad: dồn trọng tâm trái ↔ phải, mỗi bên 2 phách
    const w = Math.sin((Math.PI / 2) * b), up = Math.sin((Math.PI / 4) * b);
    o.px = 0.04 * w; o.py = 0; o.sp0 = 0.03; o.sp2 = -0.08 * w;
    o.Ls0 = -0.95 - 0.25 * up; o.Ls1 = 0.55 + 0.1 * up; o.Le = -0.35;
    o.hd0 = -0.12; o.hd1 = 0.1 * w; o.hd2 = 0.06 * w;
    legs(o, 0, 0, 0.18 * Math.abs(w), w > 0 ? -1 : 1); // chân không đỡ người chùng gối
  } else if (style === 1) { // 💃 Pop: nhún gối mỗi phách, chạm chân trái / phải mỗi 2 phách, hông lắc, gật đầu
    const sw = Math.sin((Math.PI / 2) * b);
    o.px = 0.025 * Math.sin(Math.PI * b); o.py = -0.05 * k1; o.ry = 0.1 * Math.sin(Math.PI * b);
    o.sp0 = 0.05 + 0.04 * k1; o.sp2 = 0.04 * Math.sin(Math.PI * b);
    o.Ls0 = -0.55 - 0.2 * k1; o.Ls1 = 0.3; o.Le = -1.2 + 0.15 * k1;
    o.hd0 = -0.05 + 0.12 * k1; o.hd1 = 0.08 * sw;
    legs(o, 0.05 * k1, 0, 0.3 * sm(Math.abs(sw) * 1.4 - 0.4), sw > 0 ? 1 : -1);
  } else if (style === 2) { // 🤘 vận hành: chân dạng rộng, khom, gật mạnh mỗi phách, tay trái nắm đấm đập theo
    const p = k1 * k1;
    o.px = 0; o.py = -0.05 - 0.02 * p; o.ry = 0.06 * Math.sin((Math.PI / 2) * b);
    o.sp0 = 0.2 + 0.08 * p; o.sp2 = 0;
    o.Ls0 = -1.6 + 0.45 * p; o.Ls1 = 0.35; o.Le = -1.4 + 0.3 * p;
    o.hd0 = -0.1 + 0.3 * p; o.hd1 = 0;
    legs(o, 0.05 + 0.02 * p, 0.25);
  } else { // 🔥 Rap / Vina: nhún nhanh mỗi nửa phách, vai nảy, tay trái chỉ xuống khán giả lên xuống theo nhịp
    const k2 = 0.5 - 0.5 * Math.cos(2 * TAU * b);
    o.px = 0; o.py = -0.03 * k2; o.ry = 0.15 * Math.sin((Math.PI / 2) * b);
    o.sp0 = 0.06 + 0.05 * k2; o.sp2 = 0.05 * Math.sin(Math.PI * b);
    o.Ls0 = -0.9 - 0.35 * Math.sin(TAU * b); o.Ls1 = 0.15; o.Le = -0.25;
    o.hd0 = -0.04 + 0.1 * k2; o.hd1 = -0.08 * Math.sin((Math.PI / 2) * b);
    legs(o, 0.03 * k2, 0.08);
  }
}

// Khoảnh khắc (2 phách), u = 0..1: đè lên dáng nền với hệ số vào / ra mượt.
const MOM = [
  { Ls0: -2.7, Ls1: 0.5, Le: -0.1, sp0: -0.22, sp2: 0, hd0: -0.25 }, // Ballad: ngả ra sau, tay trái giơ cao
  { Ls0: -1.55, Ls1: 0.05, Le: 0, sp0: 0.05, hd0: -0.05 }, // Pop: xoay một vòng rồi chỉ tay ra khán giả
  { Ls0: -2.85, Ls1: 0.25, Le: -0.3, sp0: -0.3, hd0: -0.3 }, // vận hành: ngửa người, giơ nắm đấm
  { Ls0: -2.7, Ls1: 0.35, Le: -0.2, Rs0: -2.6, Rs1: -0.3, Re: -0.3, sp0: -0.05, hd0: -0.15 }, // Rap: hai tay "hey!"
];
function moment(o, style, u) {
  const e = sm(u / 0.3) * sm((1 - u) / 0.3), M = MOM[style];
  for (const key in M) o[key] += (M[key] - o[key]) * e;
  if (style === 1) o.ry += TAU * sm(u / 0.55); // xoay quanh hông tại chỗ: không lệch chỗ đứng; hết vòng = 2π ≡ 0
  if (style === 3) o.py += 0.04 * Math.sin(Math.PI * u); // bật nhẹ 4 cm: giữ gối của nhịp nhún nên chân chỉ rời sàn, không lún
  else if (style === 2) { o.py -= 0.01 * e; legs(o, -o.py, 0.25); }
}

// Ghi dáng vào o (newPose()). style 0..3; b = phách (thực); mu = tiến độ khoảnh khắc 0..1 (< 0: không có); bow = tiến độ cúi chào 0..1 (< 0: không).
// Cúi chào 1,5 s: 0,55 s cúi (từ dáng hát) → giữ 0,4 s → 0,55 s đứng lên (về dáng thả lỏng).
export function singPose(o, style, b, mu = -1, bow = -1) {
  base(o, style, b);
  if (mu >= 0 && mu <= 1) moment(o, style, mu);
  if (bow >= 0) {
    const r = 0.55 / BOW_S, hold = 0.95 / BOW_S, down = bow < hold, e = down ? sm(bow / r) : sm((1 - bow) / r), F = down ? o : REST;
    for (let i = 0; i < KEYS.length; i++) { const key = KEYS[i]; o[key] = F[key] + (BOW[key] - F[key]) * e; } // chân: nội suy về đứng thẳng, hông về 0
  }
  return o;
}
