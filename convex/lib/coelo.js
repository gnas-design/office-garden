// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Elo cờ đảo am (cờ vua / cờ tướng / caro 5; đề xuất vận hành, "tính elo luôn"): hàm thuần
// dùng chung cho convex/co.js (máy chủ tính) và src/den/co/ (client chỉ đọc hằng số để hiện chữ). Không đọc / ghi gì.
// Elo riêng từng trò × loại (người 'p' / máy 'm'), lưu ở bảng scores với game `co:<trò>:<p|m>`.
export const CO_GAMES = ['vua', 'tuong', 'caro'];
// Danh hiệu top 1 bảng NGƯỜI (chốt tên). NGUỒN MỘT CHỖ: hộp 🏆 (src/den/co/rank.js TITLE), pill thẻ tên (src/top3.js) và Worker pet trao
// danh hiệu tuần + 🪷 (pet-worker/src/week.js WEEK_TITLES.co_*) đều đọc từ đây. Lô tô chỉ hiện trên bảng (danh hiệu tuần lô tô vẫn theo số lần kinh, week_scores).
export const CO_TITLE = { vua: '♛ Napoleon', tuong: '🐘 Tôn Tử', caro: '🪶 Gia Cát Lượng', loto: '🎱 Thần Kinh Lô Tô' };
export const START = 1000; // điểm khởi đầu mọi Elo (khớp Võ đài / Splendor)
export const K_NEW = 32, K_OLD = 20, K_GAMES = 10; // K = 32 trong 10 ván tính Elo đầu, sau đó 20
export const BOT_ELO = { de: 800, vua: 1100, kho: 1400 }; // điểm tham chiếu cố định của máy
export const MIN_EACH = { vua: 10, tuong: 10, caro: 6 }; // ván dưới chừng này nước MỖI BÊN không tính Elo
// "elo phải + full cho các game khi chơi, ko limit": bỏ trần cặp 3 ván / 24 giờ, trần 20 ván máy / ngày, trần ±150 Elo / ngày.
// Giữ: báo dồn (PVP_GAP_MS / BOT_GAP_MS), ván ngắn, ván có đi lại / gợi ý, hai bên phải khớp, mỗi người ghi 1 lần / ván, CO_ELO_OFF.
export const PVP_GAP_MS = 15_000, BOT_GAP_MS = 20_000; // báo dồn: cách lần báo trước ít nhất chừng này
export const CLAIM_MS = 10 * 60_000, CLAIM_DAY_MAX = 3; // xin xử thắng khi đối thủ không báo: sau 10 phút; tối đa 3 lần / 24 giờ / người
export const MAX_PLY = 1000, MIN_MS_PER_PLY = 200, MAX_MS = 4 * 3600e3; // trần số nước / thời lượng ván máy chủ nhận
export const WHY = ['mate', 'draw', 'res', 'time', 'leave']; // lý do kết thúc client báo
export const CLAIM_WHY = ['res', 'time', 'leave']; // chỉ ván thắng vì đối thủ chịu thua / hết giờ / rời bàn mới xin xử thắng được
export const RES = { w: 1, d: 0.5, l: 0 };

export const gameKey = (game, kind) => `co:${game}:${kind}`;
export const expect = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));
export const short = (game, n) => !(n >= 2 * (MIN_EACH[game] || 10)); // n = tổng số nước (ply) cả hai bên
export const eloOf = (row) => (row && Number.isFinite(row.score) ? row.score : START);
export const pairOk = (a, b) => (a === 'w' && b === 'l') || (a === 'l' && b === 'w') || (a === 'd' && b === 'd');

// Kiểm tham số chung của một lần báo: trả chữ lỗi hoặc null.
export function badArgs({ game, res, n, ms }) {
  if (!CO_GAMES.includes(game)) return 'Trò không hợp lệ';
  if (!(res in RES)) return 'Kết quả không hợp lệ';
  if (!Number.isInteger(n) || n < 0 || n > MAX_PLY) return 'Số nước không hợp lệ';
  if (!Number.isFinite(ms) || ms < n * MIN_MS_PER_PLY || ms > MAX_MS) return 'Thời lượng ván không hợp lệ';
  return null;
}

// Một bước Elo cho dòng `cur` (dòng scores hoặc null) gặp đối thủ Elo `opp`, điểm s (1 / 0,5 / 0), ngày VN `day` (số ngày từ 1970).
// Trả các trường mới (score, g, w, dr, dd, day) + delta. dd = Elo đổi trong ngày VN (chỉ để hiện "Elo hôm nay", KHÔNG kẹp từ 05/11).
export function eloStep(cur, opp, s, day) {
  const elo = eloOf(cur), g = cur?.g || 0, dd0 = cur && cur.day === day ? cur.dd || 0 : 0;
  const delta = (g < K_GAMES ? K_NEW : K_OLD) * (s - expect(elo, opp));
  return { score: elo + delta, g: g + 1, w: (cur?.w || 0) + (s === 1 ? 1 : 0), dr: (cur?.dr || 0) + (s === 0.5 ? 1 : 0), dd: dd0 + delta, day, delta };
}

// ---------- 🎱 Lô tô ("mọi game đối kháng đều có Elo"): người kinh thắng, mọi người còn lại trong ván thua ----------
// Elo nhiều người theo cặp (như Splendor): ván n người = n − 1 cặp (người thắng, người thua), mỗi cặp nặng 1 / (n − 1).
// Người thua tự báo phần mình (co:lotoResult, 1 lần / ván); mỗi lần báo chốt đúng cặp đó: người thua −x, người kinh +x (tổng bằng 0),
// x = K · E(thua, thắng) / (n − 1). Người kinh không gọi gì: Elo cộng dần theo từng người thua xác nhận (không ai bịa được người thua khác).
export const LOTO = 'loto', LOTO_K = 32, LOTO_MAX_PS = 40, LOTO_MIN_K = 5, LOTO_GAP_MS = 25_000; // ván kinh sớm nhất sau 5 số × ≥ 4,7 s
export const lotoX = (eloL, eloW, n) => (LOTO_K * expect(eloL, eloW)) / Math.max(1, n - 1);
