// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Rắn 2048: hằng số, bảng màu khối, tên bot, tham số "bộ não" theo cấp 1–10. Không đụng DOM (chạy được bằng node: scripts/sim-snake2048.mjs).
export const R = 60;                 // bán kính đấu trường
export const STEP = 1 / 60;
export const SPEED = 7;              // đơn vị/s, mọi rắn như nhau
export const BOOST_MUL = 1.8, BOOST_MAX = 2, BOOST_REFILL = 6; // tăng tốc ×1,8 tối đa 2 s, hồi đầy sau 6 s
export const TURN = 4;               // rad/s
export const FREE_TARGET = 140;      // số khối tự do thường trực
export const FREE_SPAWN_GAP = 6;     // khối mới sinh cách mọi rắn ≥ 6
export const SHARD_TTL = 45;         // khối vỡ từ rắn chết biến mất sau 45 s nếu không ai lượm
export const FREE_MAX = 420;
export const RESPAWN = 3;            // bot hồi sinh sau 3 s
export const SHIELD = 1.2;           // vừa vào / hồi sinh: 1,2 s không chết vì va chạm

// Luật theo ý user (26/10/2026): ăn khối thì ĐUÔI DÀI RA (khối mới nối vào chuỗi), KHÔNG gộp hai khối bằng nhau làm đuôi ngắn lại.
// merge = true khôi phục luật gộp 2048 gốc của thiết kế; eatMul = đầu ăn được khối tới eatMul × giá trị đầu (để đầu vẫn lớn dần khi không gộp).
export const config = { merge: false, eatMul: 2, spacing: 0.72, maxLen: 60 }; // maxLen: đuôi dài tối đa (quá thì gộp bớt các khối bằng nhau ở cuối để đấu trường không bị một rắn choán hết); spacing: khoảng cách khối = nửa tổng kích thước × spacing (khối xếp chồng nhẹ để đuôi dài không choán hết đấu trường)
export const sizeOf = (v) => 1 + 0.12 * Math.log2(v);
export const FREE_VALUES = [[2, 0.6], [4, 0.9], [8, 0.98], [16, 1]]; // 60 % / 30 % / 8 % / 2 % (cộng dồn)
export const START_BLOCKS = [4, 2, 2];
export const BOSS_BLOCKS = [32, 16, 8, 4, 2, 2];

// Màu khối theo giá trị (bảng 2048): [nền, chữ]
const PAL = { 2: ['#eee4da', '#776e65'], 4: ['#ede0c8', '#776e65'], 8: ['#f2b179', '#fff'], 16: ['#f59563', '#fff'], 32: ['#f67c5f', '#fff'], 64: ['#f65e3b', '#fff'], 128: ['#edcf72', '#fff'], 256: ['#edcc61', '#fff'], 512: ['#edc850', '#fff'], 1024: ['#edc53f', '#fff'], 2048: ['#edc22e', '#fff'] };
export const colorOf = (v) => PAL[v] || [v > 2048 ? ['#a78bfa', '#8b5cf6', '#7c3aed', '#6d28d9', '#5b21b6'][Math.min(4, Math.log2(v) - 12)] : '#999', '#fff'];

export const BOT_NAMES = ['Rắn Mối IT', 'Trăn Kế Toán', 'Hổ Mang Sếp', 'Lươn Thực Tập', 'Rắn Nước Lễ Tân', 'Cạp Nong Bảo Vệ', 'Trăn Gấm HR', 'Rắn Lục Marketing', 'Hổ Chúa Giám Đốc', 'Rắn Ráo Shipper', 'Mãng Xà Họp Muộn', 'Rắn Ngủ Gật', 'Trăn Chốt Deadline', 'Rắn Lười Nghỉ Trưa', 'Cạp Nia Pantry', 'Hổ Mang Zoom'];

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Bộ não theo cấp 1–10 (mọi bot cùng tốc độ và luật; chỉ khác nhận thức): bảng.
export function brain(level) {
  const L = clamp(Math.round(level), 1, 10), t = (L - 1) / 9;
  return {
    level: L,
    vision: lerp(10, 28, t),                 // tầm nhìn (đơn vị)
    react: Math.max(0.12, lerp(0.45, 0.12, t)), // thời gian phản ứng (s), kẹp ≥ 0,12
    avoid: lerp(0.3, 1.0, t),                // dự đoán va chạm trước bao nhiêu s
    hunt: t,                                 // 0 = chọn mồi ngẫu nhiên, 1 = tối ưu (gần, giá trị cao, ăn được)
    merge: clamp((L - 3) / 5, 0, 1),         // gộp có chủ đích (từ cấp 4)
    cut: L >= 6 ? clamp((L - 4) / 5, 0.4, 1) : 0, // cắt đầu (từ cấp 6)
    smartBoost: clamp((L - 3) / 6, 0, 1),    // tăng tốc để cắt đầu / thoát hiểm
    wasteBoost: L <= 3 ? 0.06 : 0,           // cấp thấp: thỉnh thoảng tăng tốc phí
    scramble: lerp(0.3, 4, t),               // lao tới khối của rắn vừa chết
    slip: L >= 7 ? 0.05 : 0,                 // 5 % lần "lỡ tay" (quay chậm)
  };
}
// Cấp đấu trường theo điểm cao nhất: L = clamp(1 + floor(log2(best / 100)), 1, 10).
export const arenaLevel = (best) => clamp(1 + Math.floor(Math.log2(Math.max(1, best | 0) / 100)), 1, 10);
// Đội hình n bot (mặc định 11 = 12 rắn với một người): trùm cấp L+2, 1 cấp L+1, 2 cấp L−1, còn lại cấp L (10 bot: 6 cấp L như thiết kế gốc).
// Ít hơn 11 bot (bàn có nhiều người): lấy từ đầu danh sách, nên trùm và bot cấp cao ở lại sau cùng.
export const MIN_SNAKES = 12;   // đấu trường luôn có ít nhất 12 rắn = người thật + bot
export const HUNT_MULT = [2, 3, 4.5]; // NGƯỠNG TƯƠNG ĐỐI: mức 1 / 2 / 3 khi người thật dẫn đầu có điểm ≥ hệ số × M, M = điểm trung vị các rắn đang sống trên bàn (người + bot), tính lại mỗi HUNT_M_EVERY giây
export const HUNT_FLOOR = 400;          // sàn tuyệt đối đầu ván (M còn nhỏ thì chưa săn dưới 400 điểm)
// Sàn từng mức = HUNT_FLOOR × hệ số mức / hệ số mức 1 = 400 / 600 / 900 (M3): đầu ván M còn nhỏ thì 4,5 × M < 400, không có sàn riêng thì vừa qua 400 là nhảy thẳng mức 3
export const huntFloor = (k) => HUNT_FLOOR * HUNT_MULT[k - 1] / HUNT_MULT[0];
export const HUNT_M_EVERY = 2;
export const HUNT_MAX_LEVEL = 3;         // M3 (27/10/2026): bật cả mức 2 (Thợ Săn) và mức 3 (Thợ Săn thứ 2 + vây nhẹ)
export const HUNT_DOWN = 0.8;            // hạ mức có trễ: điểm phải tụt dưới 0,8 × ngưỡng của mức đang ở
export const HUNTERS_BY_LEVEL = [0, 2, 3, 4]; // số bot THƯỜNG chuyển sang săn theo mức 0..3
export const STALKERS_BY_LEVEL = [0, 0, 1, 2]; // số ☠️ Thợ Săn theo mức (mức 2: 3 bot + 1 Thợ Săn = 4 bot săn; mức 3: 4 + 2 = 6 = tối đa)
export const HUNT_MAX_BOTS = 6;          // tối đa 6 bot ở chế độ săn cùng lúc
export const STALKER_NAME = '☠️ Thợ Săn';
export const STALKER_LEVEL_UP = 3;       // Thợ Săn cấp L + 3 (kẹp ≤ 10)
export const STALKER_BLOCKS = [32, 16, 16, 8, 8, 4, 2, 2]; // bắt đầu với 8 khối
export const STALKER_BONUS = [64, 64, 32, 32, 32, 16, 16, 16, 16, 8, 8, 8]; // hạ được Thợ Săn: rơi thêm các khối lớn này (ngoài khối của chính nó)
export const STALKER_COOLDOWN = 25;      // một Thợ Săn bị hạ: 25 s sau mới sinh Thợ Săn mới
export const HUNT_REACT_L3 = 0.03;       // mức 3: bot săn phản xạ nhanh thêm 0,03 s (vẫn kẹp ≥ 0,12)
export const MAX_PLAYERS = 6;   // tối đa 6 người thật điều khiển rắn cùng lúc (từ người thứ 7 chỉ xem; hạ từ 8 ngày 27/10/2026 vì 1 tin gửi lên = 1 request relay)
export function roster(L, n = MIN_SNAKES - 1) {
  const c = (x) => clamp(x, 1, 10);
  const list = [{ level: c(L + 2), boss: true }, { level: c(L + 1), boss: false }, ...Array(Math.max(0, n - 4)).fill(0).map(() => ({ level: c(L), boss: false })), { level: c(L - 1), boss: false }, { level: c(L - 1), boss: false }];
  return list.slice(0, n);
}
