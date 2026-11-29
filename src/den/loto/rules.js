// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎱 Lô tô: luật thuần (không DOM, không mạng; scripts/check-loto.mjs kiểm bằng node). Thiết kế
// 90 số, vé 9 × 3: cột c giữ số 10c..10c+9 (cột 0: 1–9, cột 8: 80–90), mỗi hàng 5 số + 4 ô trống, mỗi cột 1–3 số tăng dần từ trên xuống.
// Vé và dãy bốc đều sinh từ seed ⇒ không gửi vé qua mạng; máy nào cũng kiểm lại được kinh của người khác.
export const N = 90, ROWS = 3, COLS = 9, PER_ROW = 5, MAX_VE = 3;
// Bảng màu vé (người chơi tự chọn, lưu localStorage): [tên, màu chính, màu nhạt]
export const MAU = [['Đỏ son', '#c2410c', '#fde2d0'], ['Xanh biển', '#1d4ed8', '#dbe7ff'], ['Lá mạ', '#15803d', '#dcf5e2'], ['Tím mộng', '#7e22ce', '#efe0fb'], ['Hồng phấn', '#db2777', '#fde0ee'], ['Cam đất', '#b45309', '#fdecc8'], ['Xanh ngọc', '#0f766e', '#d5f5f0'], ['Than chì', '#334155', '#e5e9f0']];

export function hashStr(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shuffle = (arr, r) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

// Dãy bốc 90 số không lặp của một ván (cái và mọi máy tính ra giống nhau)
export function drawSeq(seed) { return shuffle(Array.from({ length: N }, (_, i) => i + 1), rng(hashStr(`so|${seed}`))); }
const colNums = (c) => { const a = c * 10, b = c === 8 ? 90 : c * 10 + 9; return Array.from({ length: b - Math.max(1, a) + 1 }, (_, i) => Math.max(1, a) + i); };

// Vé thứ v (0..2) của người `name` trong ván `seed`: mảng 3 hàng × 9 ô, ô trống = 0.
export function ticket(seed, name, v) {
  const r = rng(hashStr(`ve|${seed}|${name}|${v}`));
  for (;;) { // chọn ô có số: mỗi hàng 5 cột, mỗi cột ≥ 1 ô (thử lại tới khi đạt, thường 1–3 lần)
    const mask = Array.from({ length: ROWS }, () => shuffle([...Array(COLS).keys()], r).slice(0, PER_ROW));
    const cnt = Array(COLS).fill(0); for (const row of mask) for (const c of row) cnt[c]++;
    if (cnt.some((k) => k === 0)) continue;
    const g = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    for (let c = 0; c < COLS; c++) {
      const nums = shuffle(colNums(c), r).slice(0, cnt[c]).sort((a, b) => a - b); let k = 0;
      for (let row = 0; row < ROWS; row++) if (mask[row].includes(c)) g[row][c] = nums[k++];
    }
    return g;
  }
}
// Hàng đã đủ / còn thiếu: trả [{ r, miss: [số còn thiếu] }]
export function rowState(t, has) { return t.map((row, r) => ({ r, miss: row.filter((n) => n && !has.has(n)) })); }
// Kiểm kinh: hàng r của vé v (người name, ván seed) có đủ 5 số trong k số đầu của dãy bốc không
export function isKinh(seed, name, v, r, k) {
  if (!Number.isInteger(v) || v < 0 || v >= MAX_VE || !Number.isInteger(r) || r < 0 || r >= ROWS || !Number.isInteger(k) || k < PER_ROW || k > N) return false;
  const has = new Set(drawSeq(seed).slice(0, k));
  return ticket(seed, name, v)[r].filter(Boolean).every((n) => has.has(n));
}
// Câu hô cho vui (ngắn, sinh từ số; vài số có câu riêng)
const RIENG = { 1: 'Một mình một ngựa', 7: 'Bảy chú lùn', 9: 'Chín bỏ làm mười', 10: 'Mười phân vẹn mười', 12: 'Mười hai con giáp', 13: 'Mười ba không sợ', 18: 'Tuổi mười tám đôi mươi', 20: 'Hai mươi tuổi xuân', 24: 'Hai tư giờ chưa ngủ', 30: 'Ba mươi chưa phải là Tết', 36: 'Ba sáu phố phường', 45: 'Bốn lăm tuổi hồi xuân', 49: 'Bốn chín chưa qua', 53: 'Năm ba ăn chè', 66: 'Sáu sáu lộc lộc', 68: 'Sáu tám lộc phát', 69: 'Sáu chín lộn ngược', 77: 'Bảy bảy bốn chín', 79: 'Thần tài bảy chín', 86: 'Tám sáu phát lộc', 88: 'Phát phát', 89: 'Tám chín lên đỉnh', 90: 'Chín mươi bà cụ' };
const SO = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
export function doc(n) { if (n < 10) return SO[n]; const c = Math.floor(n / 10), d = n % 10; return `${c === 1 ? 'mười' : `${SO[c]} mươi`}${d ? ` ${d === 5 && c > 0 ? 'lăm' : d === 1 && c > 1 ? 'mốt' : d === 4 && c > 1 ? 'tư' : SO[d]}` : ''}`; }
export function hoCau(n) { return RIENG[n] || `Số ${doc(n)} nè!`; }
