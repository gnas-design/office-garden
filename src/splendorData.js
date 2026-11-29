// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ bài Splendor: 90 thẻ phát triển (3 cấp) + 10 quý tộc. Dùng chung cho Convex (luật) và giao diện.
// Màu: w = kim cương (trắng), b = sapphire (xanh dương), g = ngọc lục bảo (xanh lá), r = ruby (đỏ), k = onyx (đen).
export const COLORS = ['w', 'b', 'g', 'r', 'k'];
export const COLOR_INFO = {
  w: { label: 'Kim cương', hex: '#f1f5f9', text: '#0b1020' },
  b: { label: 'Sapphire', hex: '#3b82f6', text: '#fff' },
  g: { label: 'Ngọc lục bảo', hex: '#22c55e', text: '#052e16' },
  r: { label: 'Ruby', hex: '#ef4444', text: '#fff' },
  k: { label: 'Onyx', hex: '#1f2330', text: '#fff' },
  gold: { label: 'Vàng (thay mọi màu)', hex: '#facc15', text: '#422006' },
};
export const WIN_POINTS = 15;
export const MAX_TOKENS = 10;
export const MAX_RESERVED = 3;
// Ván đang chơi mà không ai đi nước nào trong bấy nhiêu ms thì coi như bỏ dở (người chơi rớt mạng / đóng tab):
// người mới tới được mở bàn mới thay vì kẹt "Ván đang diễn ra" mãi.
export const ABANDON_MS = 10 * 60_000;
// Mỗi lượt của người thật có TURN_MS; hết giờ thì máy đi hộ (như bot). Hết giờ AFK_TURNS lượt liền thì coi như vắng, cho rời bàn
// (không để máy đi hộ mãi cho bàn không còn ai, tốn lượt ghi Convex).
export const TURN_MS = 30_000;
export const AFK_TURNS = 3;
// Ở sảnh / lúc xem kết quả: im lặng quá lâu thì coi như đã rời bàn. Nhịp tim 15 s, nhưng Chrome giãn timer của tab ẩn lâu
// (> 5 phút) xuống ~1 lần/phút (lúc chuyển chế độ có nhịp cách tới ~75 s), nên ngưỡng phải rộng để người đang ở tab khác
// không bị loại oan. Server chỉ ghi nhịp tim khi lần ghi trước đã cách ≥ HEARTBEAT_WRITE_MS: bỏ một nhịp (< 30 s) rồi chờ 75 s
// vẫn còn < 120 s.
// Hết ván: mỗi người thật được hỏi "Chơi ván tiếp không?"; không trả lời trong ASK_MS thì tính là Không.
export const ASK_MS = 30_000;
export const STALE_MS = 120_000, HEARTBEAT_WRITE_MS = 30_000;

// [bonus, điểm, chi phí w,b,g,r,k]
const L1 = [
  ['k', 0, 1, 1, 1, 1, 0], ['k', 0, 1, 2, 1, 1, 0], ['k', 0, 2, 2, 0, 1, 0], ['k', 0, 0, 0, 1, 3, 1], ['k', 0, 0, 0, 2, 1, 0], ['k', 0, 2, 0, 2, 0, 0], ['k', 0, 0, 0, 3, 0, 0], ['k', 1, 0, 4, 0, 0, 0],
  ['b', 0, 1, 0, 1, 1, 1], ['b', 0, 1, 0, 1, 2, 1], ['b', 0, 1, 0, 2, 2, 0], ['b', 0, 0, 1, 3, 1, 0], ['b', 0, 1, 0, 0, 0, 2], ['b', 0, 0, 0, 2, 0, 2], ['b', 0, 0, 0, 0, 0, 3], ['b', 1, 0, 0, 0, 4, 0],
  ['w', 0, 0, 1, 1, 1, 1], ['w', 0, 0, 1, 2, 1, 1], ['w', 0, 0, 2, 2, 0, 1], ['w', 0, 3, 1, 0, 0, 1], ['w', 0, 0, 0, 0, 2, 1], ['w', 0, 0, 2, 0, 0, 2], ['w', 0, 0, 3, 0, 0, 0], ['w', 1, 0, 0, 4, 0, 0],
  ['g', 0, 1, 1, 0, 1, 1], ['g', 0, 1, 1, 0, 1, 2], ['g', 0, 0, 1, 0, 2, 2], ['g', 0, 1, 3, 1, 0, 0], ['g', 0, 2, 1, 0, 0, 0], ['g', 0, 0, 2, 0, 2, 0], ['g', 0, 0, 0, 0, 3, 0], ['g', 1, 0, 0, 0, 0, 4],
  ['r', 0, 1, 1, 1, 0, 1], ['r', 0, 2, 1, 1, 0, 1], ['r', 0, 2, 0, 1, 0, 2], ['r', 0, 1, 0, 0, 1, 3], ['r', 0, 0, 2, 1, 0, 0], ['r', 0, 2, 0, 0, 2, 0], ['r', 0, 3, 0, 0, 0, 0], ['r', 1, 4, 0, 0, 0, 0],
];
const L2 = [
  ['k', 1, 3, 2, 2, 0, 0], ['k', 1, 3, 0, 3, 0, 2], ['k', 2, 0, 1, 4, 2, 0], ['k', 2, 0, 0, 5, 3, 0], ['k', 2, 5, 0, 0, 0, 0], ['k', 3, 0, 0, 0, 0, 6],
  ['b', 1, 0, 2, 2, 3, 0], ['b', 1, 0, 2, 3, 0, 3], ['b', 2, 5, 3, 0, 0, 0], ['b', 2, 2, 0, 0, 1, 4], ['b', 2, 0, 5, 0, 0, 0], ['b', 3, 0, 6, 0, 0, 0],
  ['w', 1, 0, 0, 3, 2, 2], ['w', 1, 2, 3, 0, 3, 0], ['w', 2, 0, 0, 1, 4, 2], ['w', 2, 0, 0, 0, 5, 3], ['w', 2, 0, 0, 0, 5, 0], ['w', 3, 6, 0, 0, 0, 0],
  ['g', 1, 3, 0, 2, 3, 0], ['g', 1, 2, 3, 0, 0, 2], ['g', 2, 4, 2, 0, 0, 1], ['g', 2, 0, 5, 3, 0, 0], ['g', 2, 0, 0, 5, 0, 0], ['g', 3, 0, 0, 6, 0, 0],
  ['r', 1, 2, 0, 0, 2, 3], ['r', 1, 0, 3, 0, 2, 3], ['r', 2, 1, 4, 2, 0, 0], ['r', 2, 3, 0, 0, 0, 5], ['r', 2, 0, 0, 0, 0, 5], ['r', 3, 0, 0, 0, 6, 0],
];
const L3 = [
  ['k', 3, 3, 3, 5, 3, 0], ['k', 4, 0, 0, 0, 7, 0], ['k', 4, 0, 0, 3, 6, 3], ['k', 5, 0, 0, 0, 7, 3],
  ['b', 3, 3, 0, 3, 3, 5], ['b', 4, 7, 0, 0, 0, 0], ['b', 4, 6, 3, 0, 0, 3], ['b', 5, 7, 3, 0, 0, 0],
  ['w', 3, 0, 3, 3, 5, 3], ['w', 4, 0, 0, 0, 0, 7], ['w', 4, 3, 0, 0, 3, 6], ['w', 5, 3, 0, 0, 0, 7],
  ['g', 3, 5, 3, 0, 3, 3], ['g', 4, 0, 7, 0, 0, 0], ['g', 4, 3, 6, 3, 0, 0], ['g', 5, 0, 7, 3, 0, 0],
  ['r', 3, 3, 5, 3, 0, 3], ['r', 4, 0, 0, 7, 0, 0], ['r', 4, 0, 3, 6, 3, 0], ['r', 5, 0, 0, 7, 3, 0],
];

function build(list, tier, offset) {
  return list.map(([bonus, points, w, b, g, r, k], i) => ({ id: offset + i, tier, bonus, points, cost: { w, b, g, r, k } }));
}
export const CARDS = [...build(L1, 1, 0), ...build(L2, 2, 100), ...build(L3, 3, 200)];
export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// Quý tộc: yêu cầu số thẻ bonus từng màu, mỗi quý tộc 3 điểm.
const NOBLE_REQ = [
  [3, 3, 3, 0, 0], [0, 0, 3, 3, 3], [3, 0, 0, 3, 3], [0, 3, 3, 3, 0], [3, 3, 0, 0, 3],
  [4, 4, 0, 0, 0], [0, 4, 4, 0, 0], [0, 0, 4, 4, 0], [0, 0, 0, 4, 4], [4, 0, 0, 0, 4],
];
export const NOBLES = NOBLE_REQ.map(([w, b, g, r, k], i) => ({ id: 300 + i, points: 3, req: { w, b, g, r, k } }));
export const NOBLE_BY_ID = Object.fromEntries(NOBLES.map((n) => [n.id, n]));

// Số token mỗi màu theo số người chơi (vàng luôn 5).
export const TOKENS_FOR = { 2: 4, 3: 5, 4: 7 };
