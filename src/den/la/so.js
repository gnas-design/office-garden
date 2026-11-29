// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🍃 Sổ lá bồ đề trên máy + 6: localStorage 'den-la' = { "<whoKey>": { cuoi, chuoi, da, ten, hiem, tick } }.
// Nhỏ, nạp sẵn trong chunk đền (bong bóng trên đống lá cần biết "hôm nay đã nhặt chưa" + tên lá mà không nạp chunk chữ). Convex 0, relay 0.
// cuoi: ngày VN nhặt gần nhất · chuoi: số ngày liền (đứt chỉ về 1, không phạt) · da: tên các lá đã nhặt · ten / hiem: lá của ngày cuoi · tick: { ngày: 1 } đã làm việc nhỏ · mau: { tên lá: số thứ tự LB.MAU } màu lúc nhặt (sổ tô đúng màu thẻ / ảnh).
export const LA_KEY = 'den-la';
const mem = {}; // nhớ trong phiên (tab ẩn danh không có localStorage)
const all = () => { try { const b = JSON.parse(localStorage.getItem(LA_KEY) || '{}'); return b && typeof b === 'object' && !Array.isArray(b) ? b : {}; } catch { return mem; } };
export function readSo(key) {
  const s = all()[key] || mem[key];
  if (!s || typeof s !== 'object') return { cuoi: '', chuoi: 0, da: [], ten: '', hiem: 'thuong', tick: {}, mau: {} };
  const tick = s.tick && typeof s.tick === 'object' && !Array.isArray(s.tick) ? s.tick : {};
  const mau = s.mau && typeof s.mau === 'object' && !Array.isArray(s.mau) ? Object.fromEntries(Object.entries(s.mau).filter(([, v]) => Number.isInteger(v) && v >= 0 && v < 64)) : {};
  return { cuoi: typeof s.cuoi === 'string' ? s.cuoi : '', chuoi: Number.isInteger(s.chuoi) && s.chuoi > 0 ? s.chuoi : 0, da: Array.isArray(s.da) ? s.da.filter((x) => typeof x === 'string') : [],
    ten: typeof s.ten === 'string' ? s.ten : '', hiem: s.hiem === 'hiem' || s.hiem === 'quy' ? s.hiem : 'thuong', tick, mau };
}
export function writeSo(key, so) {
  const tick = Object.fromEntries(Object.keys(so.tick || {}).sort().slice(-90).map((d) => [d, 1])), v = { ...so, tick }; // giữ tối đa 90 ngày dấu ✓
  mem[key] = v;
  try { const b = all(); b[key] = v; localStorage.setItem(LA_KEY, JSON.stringify(b)); } catch { /* tab ẩn danh: vẫn nhặt, sổ chỉ trong phiên */ }
}
