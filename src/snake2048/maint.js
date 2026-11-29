// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Rắn Công Sở đang BẢO TRÌ (27/10/2026) để tối ưu lag: không mở được game, không nạp chunk `snake2048/*`, không gửi tin relay nào của rắn.
// Mở lại = đặt SNAKE_MAINTENANCE = false (một dòng). Module này nhỏ, main.js import tĩnh; mã game, bot, ván, bảng điểm `scores` game `snake2048` giữ nguyên.
export const SNAKE_MAINTENANCE = false;
export const SNAKE_MAINT_TEXT = '🚧 Đang bảo trì';
// Cờ ?snakedev=1: đợt phát hành đầu CHỈ tab có cờ bật nối thẳng WebRTC (net.js / p2p.js), mọi tab khác đi relay như cũ; bàn trộn chạy được
// (chủ bàn có cờ chỉ mời máy có cờ). Khi Rắn bảo trì, tab có cờ vẫn vào được bàn thử (tab không cờ không watch / không gửi tin rắn). HUD hiện "🧪 Chế độ thử".
export const SNAKE_DEV = (() => { try { return new URLSearchParams(globalThis.location?.search || '').get('snakedev') === '1'; } catch { return false; } })();
export const SNAKE_CLOSED = SNAKE_MAINTENANCE && !SNAKE_DEV;
