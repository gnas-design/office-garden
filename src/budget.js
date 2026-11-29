// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Hạn mức relay Cloudflare (Durable Object gói Free, 100.000 request / ngày UTC = 7:00 sáng giờ VN). Relay tự đếm và báo mức dùng
// (tin 'ready' và 'budget', 0..1). MỌI mốc và hành vi tiết kiệm nằm ở đây; relay bản cũ không báo thì coi như 0.
// Relay chỉ báo khi qua mỗi bậc 5 % (BUDGET_STEP ở relay/src/index.js), nên các mốc dưới đây phải là bội của 0,05.
export const BUDGET = {
  // Ưu tiên 4 tính năng "aha" của user (Rắn Công Sở, Võ đài, Vườn Pet, Photobooth; 28/10): game khác chặn trận mới sớm hơn.
  slow: 0.7, // từ 70 %: các game giảm nhịp gửi, hiện "⚡ tiết kiệm"
  snakeBot: 0.8, // từ 80 %: không mở bàn Rắn nhiều người mới; bàn đang chạy chơi nốt ván (tới khi chết) rồi sang chơi với bot (trước 28/10: 60 %; nay đã có trần 8 tin/s mỗi bàn)
  block: 0.85, // từ 85 %: Võ đài không mở trận đấu người mới (trận đang chạy chơi tiếp); bàn Rắn chuyển NGAY sang bot (trước 28/10: 70 %)
  save: 0.95, // từ 95 %: ngắt relay tới ngày UTC mới, app chạy như khi mất relay (đấu người khoá; vị trí qua Convex thưa)
  // Nhịp khi giảm (mức slow trở lên)
  fightSendS: 1 / 10, // võ đài: host gửi bản trạng thái (bình thường 1/15 s)
  fightGuestUMs: 150, // võ đài: khách báo vị trí (bình thường 100 ms)
  fightPosMs: 1000, // võ đài: vị trí trên đài cho người đi ngang (bình thường 500 ms)
  posEveryMs: 500, // vị trí nhân vật khi đi lại, relay cũ không 'posv' (bình thường 250 ms; relay có 'posv' thì nhịp tin chuyển động gấp đôi, main.js)
  snakeHz: 2, // bàn rắn nhiều người: tick chủ trận (bình thường 3 / giây; 1 tin gửi lên = 1 request relay; 28/10: 1 → 2 vì Rắn là tính năng aha, 1 Hz giật rõ)
  saveJitterMs: 5 * 60_000, // ngày mới: mỗi tab nối lại lệch ngẫu nhiên tới 5 phút
  resetAt: '7:00', // giờ VN relay đặt lại số đếm (0:00 UTC)
  blockMsg: '⚡ Relay gần hết hạn mức hôm nay: tạm không mở trận mới, đấu máy nhé',
};

// 0 bình thường · 1 giảm nhịp · 2 không mở trận mới · 3 đã ngắt relay (tiết kiệm)
export function budgetLevel(relay) {
  const p = relay?.budget;
  if (relay?.saving) return 3;
  return !Number.isFinite(p) ? 0 : p >= BUDGET.save ? 3 : p >= BUDGET.block ? 2 : p >= BUDGET.slow ? 1 : 0;
}

// Mốc 0:00 UTC sau ngày đếm của relay (`day` 'YYYY-MM-DD' relay gửi kèm, để đồng hồ máy lệch không làm tắt thêm một ngày; không có thì theo giờ máy),
// cộng lệch ngẫu nhiên để cả văn phòng không nối lại cùng lúc. Mốc đã qua (máy chạy chậm) thì thử lại sau 10 phút.
export function nextUtcDay(day) {
  const base = typeof day === 'string' && Number.isFinite(Date.parse(`${day}T00:00:00Z`)) ? Date.parse(`${day}T00:00:00Z`) + 86_400_000 : (() => { const d = new Date(); d.setUTCHours(24, 0, 0, 0); return d.getTime(); })();
  return Math.max(base, Date.now() + 10 * 60_000 * (base <= Date.now() ? 1 : 0)) + Math.random() * BUDGET.saveJitterMs;
}

// Chữ ngắn ở thanh trên cùng (số % nằm trong title khi rê chuột).
export function budgetText(level) {
  return level >= 3 ? `⚡ Hết hạn mức relay tới ${BUDGET.resetAt}` : level === 2 ? '⚡ Tiết kiệm · không mở trận mới' : level === 1 ? '⚡ Tiết kiệm relay' : '';
}

// ---- Rắn Công Sở: chia ngân sách relay theo giờ tới 18h (chỉ client, dùng relay.budget sẵn có) ----
// Phần của giờ cho bàn Rắn (số tin gửi lên) = (1 − mức đã dùng lúc đầu giờ − 15 % giữ cho đi lại / võ đài) × 100.000 / số giờ còn tới 18h (tối thiểu 1).
// Chủ bàn đếm mọi tin của bàn trong giờ (tin mình gửi + tin nhận); quá phần của giờ thì bàn chuyển "chế độ tiết kiệm" tới hết giờ đó:
// tick 1 lần/giây, tối đa 4 người thật (người tới sau chơi với bot), chip 🌙 Tiết kiệm. Mốc cứng 80 / 85 % (snakeBot / block) giữ nguyên.
// Suất bàn đông, vận hành chốt: còn lại = 85.000 − đã dùng − 1.500 × giờ còn lại
// N = clamp(floor(còn lại / 24.000 (chi phí một bàn Rắn-giờ) / giờ còn lại), 1, 6). Văn phòng chỉ có MỘT bàn Rắn nên bàn Rắn luôn có suất;
// với Rắn "hết suất" = bàn đang tiết kiệm và đủ 4 người thật.
export const HOUR_PLAN = { endH: 18, reserve: 0.15, day: 100_000, cap: 0.85, keepPerH: 1500, tableHour: 24_000, maxN: 6, ecoHz: 1, ecoSeats: 4 };
export const hoursLeft = (ms) => { const d = new Date(ms); return Math.max(1, HOUR_PLAN.endH - (d.getHours() + d.getMinutes() / 60)); };
export const snakeHourShare = (used, ms) => Math.max(0, (1 - used - HOUR_PLAN.reserve) * HOUR_PLAN.day) / hoursLeft(ms);
export function crowdSlots(used, ms) {
  const H = hoursLeft(ms), rem = (HOUR_PLAN.cap - used) * HOUR_PLAN.day - HOUR_PLAN.keepPerH * H;
  return Math.max(1, Math.min(HOUR_PLAN.maxN, Math.floor(rem / HOUR_PLAN.tableHour / H)));
}
