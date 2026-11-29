// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Ngày chủ đề gym (thiết kế 13.7 ý 4): chỉ là luật nhỏ chạy ở máy, 0 relay, 0 Convex. Boss tuần riêng ×1,5 (ý 5) đã thay bằng Boss chung góc Yoga (src/gym/boss.js).
// dow: 0 = Chủ nhật … 6 = thứ Bảy (ngày VN của giáo án, kể cả ?gymday ở localhost).
// types: trạm được ×2 sao vào tổng sao tuần (state.js weekStats); sao từng lượt vẫn tối đa ★★★.
import { BOSS_V2_DAY } from '../../convex/lib/gymcore.js';
export const THEMES = {
  1: { key: 'boxmon', icon: '🥊', label: 'Boxing Monday', types: ['box'] },
  2: { key: 'leg', icon: '🦵', label: 'Leg Day', types: ['legs'] },
  3: { key: 'swimwed', icon: '🏊', label: 'Bơi Wednesday', types: ['swim'] },
  4: { key: 'cardio', icon: '🏃', label: 'Cardio Thursday', types: ['run', 'bike', 'row'] },
  5: { key: 'leg', icon: '🦵', label: 'Leg Day · Boss tuần thức dậy', types: ['legs'] },
  6: { key: 'free', icon: '🎯', label: 'Thử thách tự do', types: [] },
  0: { key: 'free', icon: '🎯', label: 'Thử thách tự do', types: [] },
};
export const dowOf = (dayNo) => (dayNo + 4) % 7;
// Boss chung luật mới (từ mốc gymcore.BOSS_V2_DAY, thứ Ba 10/11): T3 + T6 ghi "Boss tuần xuất hiện"; trước mốc giữ nhãn cũ (T6 "thức dậy").
const BOSS_LABEL = { ...THEMES[2], label: 'Leg Day · Boss tuần xuất hiện' };
export const themeOf = (dayNo) => { const w = dowOf(dayNo); return dayNo >= BOSS_V2_DAY && (w === 2 || w === 5) ? BOSS_LABEL : THEMES[w]; };
export const starMul = (dayNo, type) => (themeOf(dayNo).types.includes(type) ? 2 : 1);
