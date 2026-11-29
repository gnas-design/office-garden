// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Thời gian của Vườn Pet. Hàm thuần, không đọc giờ máy.
// Ngày = 'YYYY-MM-DD' theo giờ Việt Nam (UTC+7, không có giờ mùa hè). Ngày làm việc = thứ Hai đến thứ Sáu, trừ ngày nghỉ.
// hol: Map<'YYYY-MM-DD', fromMs>: ngày nghỉ chỉ không tính "giờ tính" kể từ mốc from (nhập giữa ngày thì phần trước vẫn tính).
export const HOUR = 3_600_000, DAY = 86_400_000, VN = 7 * HOUR;
const NONE = new Map();
export const EPOCH_TAG = 0x4c4e2026; // nhãn kỷ nguyên lịch của Worker

export const vnDay = (ms) => new Date(ms + VN).toISOString().slice(0, 10);
export const dayStart = (day) => Date.parse(`${day}T00:00:00Z`) - VN; // ms của 00:00 giờ VN
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Chủ nhật
// Tuần ISO 'YYYY-Www' (cặp người giúp / chủ nhận thưởng ≤ 2 lần mỗi tuần).
export function isoWeek(day) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3); // thứ Năm của tuần này quyết định năm
  const y = d.getUTCFullYear(), w = 1 + Math.floor((d - Date.UTC(y, 0, 1)) / DAY / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}

// Ngày làm việc cho các bộ đếm theo ngày (bỏ bê, streak): ngày nghỉ nhập lúc nào cũng làm cả ngày đó không đếm.
export const isWorkDay = (day, hol = NONE) => { const w = weekday(day); return w >= 1 && w <= 5 && !hol.has(day); };

// Số "giờ tính" trong [t0, t1]: giờ thực rơi vào ngày làm việc, ngày nghỉ chỉ cắt từ mốc from.
export function workHours(t0, t1, hol = NONE) {
  if (!(t1 > t0)) return 0;
  let sum = 0;
  for (let day = vnDay(t0); ; day = addDays(day, 1)) {
    const s = dayStart(day), e = s + DAY;
    if (s >= t1) break;
    const w = weekday(day);
    if (w >= 1 && w <= 5) {
      let a = Math.max(t0, s), b = Math.min(t1, e);
      if (hol.has(day)) b = Math.min(b, Math.max(a, hol.get(day)));
      if (b > a) sum += b - a;
    }
  }
  return sum / HOUR;
}

// Mốc ms sau t đúng h giờ tính (lượt hàng chờ 24 giờ tính, ưu tiên chủ cũ 72 giờ tính, 30 ngày làm việc).
export function addWorkHours(t, h, hol = NONE) {
  let left = h * HOUR;
  for (let day = vnDay(t), i = 0; i < 4000; day = addDays(day, 1), i++) {
    const s = dayStart(day), e = s + DAY, w = weekday(day);
    if (w < 1 || w > 5) continue;
    const a = Math.max(t, s), b = hol.has(day) ? Math.min(e, Math.max(a, hol.get(day))) : e;
    if (b <= a) continue;
    if (b - a >= left) return a + left;
    left -= b - a;
  }
  return Infinity;
}

// Số ngày làm việc d với from < d ≤ to (đếm ngày bỏ bê, ngày lỡ của streak).
export function workDaysBetween(from, to, hol = NONE) {
  let n = 0;
  for (let d = addDays(from, 1); d <= to; d = addDays(d, 1)) if (isWorkDay(d, hol)) n++;
  return n;
}
// Ngày làm việc thứ n sau `day` (không tính chính `day`).
export function nthWorkDayAfter(day, n, hol = NONE) {
  let d = day;
  for (let k = 0, i = 0; k < n && i < 4000; i++) { d = addDays(d, 1); if (isWorkDay(d, hol)) k++; }
  return d;
}
