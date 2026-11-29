// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Cảnh báo Boss Gym ("thêm hình ảnh con boss … thêm 1 cái warning để mọi người biết focus"). Hàm THUẦN (không DOM, không three)
// bossLook.js (hình boss khổng lồ + dải cảnh báo trong Gym) và scripts/check-gym-boss.mjs dùng chung.
// 0 Convex / 0 relay: chỉ tính từ lịch gymcore + bản bossView đã có (boss.js đọc khi ở Gym, lưu localStorage gym-boss-last).
import { bossAwake, bossKey, dayOfStr } from '../../convex/lib/gymcore.js';

const DAY = 86400e3, VN = 7 * 3600e3, FRESH = 6 * 3600e3;
// Giờ hiện tại; localhost ?gymday=YYYY-MM-DD giả ngày (giữ giờ thật), như src/gym/state.js. Dùng chung bossLook.js.
export function nowMs() {
  const t = Date.now();
  try { if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) { const d = dayOfStr(new URLSearchParams(location.search).get('gymday')); if (Number.isFinite(d)) return d * DAY - VN + ((t + VN) % DAY); } } catch { /* Node / không location */ }
  return t;
}
// Bản bossView boss.js lưu lần vào Gym trước (localStorage gym-boss-last), chỉ khi cùng khoá đợt và ≤ 6 giờ.
export function lastView(now) {
  try { const v = JSON.parse(localStorage.getItem('gym-boss-last')); return v && v.week === bossKey(now) && Date.now() - v.at < FRESH ? v : null; } catch { return null; }
}

export const BOSS_NAME = 'ĐẠI CA DEADLINE'; // đại ca xã hội đen (thiết kế thiết kế)
const fmt = (n) => Number(n).toLocaleString('vi-VN');

// Chế độ cảnh báo: 'awake' (boss thức, chưa gục) · 'win' (đợt đang thức đã bị hạ) · null (ngày ngủ: không cảnh báo).
// last = bossView cùng khoá đợt (hoặc null). off = GYM_BOSS_OFF.
export function bossWarnMode(now, last = null) {
  if (last?.off || !bossAwake(now)) return null;
  return last?.killedAt ? 'win' : 'awake';
}

// Dải cảnh báo trong Gym: [tiêu đề, dòng phụ]. fighters = số người đang đứng đấm (máy mình tự đếm), donors = số người đã góp đợt này.
export function bossBannerText(mode, v = {}, fighters = 0) {
  if (mode === 'win') return ['🏆 ĐÃ HẠ BOSS!', `Cú chốt: ${v.killer || '?'} · ${v.list?.length || 0} người góp sức`];
  const bits = [v.hp != null ? `Máu ${fmt(v.hp)} / ${fmt(v.max)}` : 'Cả team cùng đánh'];
  if (fighters > 0) bits.push(`${fighters} người đang đánh`);
  if (v.list?.length) bits.push(`${v.list.length} người đã góp`);
  return ['⚠️ BOSS ĐÃ THỨC! Cả team vào đánh', bits.join(' · ')];
}

// Dáng hình boss khổng lồ theo trạng thái + máu: sleep (ngủ / nghỉ) · awake · angry (≤ 25 % máu: nứt, đỏ rực) · dead (gục, sao xoay).
export function bossLookOf(st, hp, max) {
  if (st === 'dead') return 'dead';
  if (st !== 'awake') return 'sleep';
  return hp != null && max > 0 && hp / max <= 0.25 ? 'angry' : 'awake';
}
