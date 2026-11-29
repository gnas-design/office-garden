// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kỳ TOP 3 tuần ở máy khách, giờ VN = UTC+7 (không giờ mùa hè): kỳ thứ Sáu 07:00 → thứ Năm 21:00, chốt thứ Năm 21:00.
// Dùng chung cho src/top3.js (bảng tuần) và src/snake2048 (điểm Rắn theo kỳ); khớp convex/lib/top3core.js (lastClose / currentPeriod).
const H = 3600e3, D = 86400e3, VN = 7 * H;
// Mốc chốt gần nhất (last) và kế tiếp (next), ms thật.
export function chot(now) {
  const v = now + VN, dow = new Date(v).getUTCDay();
  let thu = Math.floor(v / D) * D - ((dow - 4 + 7) % 7) * D + 21 * H; // thứ Năm 21:00 (giờ VN, nhãn UTC) của tuần này
  if (thu > v) thu -= 7 * D;
  return { last: thu - VN, next: thu + 7 * D - VN };
}
// Khoá kỳ đang chạy = mốc chốt kế (khớp weekKey ở Convex scores); 0 trong khe thứ Năm 21:00 → thứ Sáu 07:00 (không tính).
export const weekKey = (now) => { const { last, next } = chot(now); return now - last < 10 * H ? 0 : next; };
// (cũ) mốc thứ Sáu sau chốt + 15 h; bỏ lưới 12:00, chỉ còn dùng làm khung gọi lại /top3 (src/top3.js CHOT_CUOI_WIN).
export const CHOT_CUOI_MS = 15 * H;
export const chotCuoi = (now) => chot(now).last + CHOT_CUOI_MS;
