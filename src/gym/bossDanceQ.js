// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Quest lượt Boss chung nhảy Audition (thiết kế gym). Chỉ boss.js import (gộp vào chunk boss.js, không kéo bộ máy); scripts/check-gym-boss.mjs đọc để kiểm.
// type 'box' giữ chỗ đứng / icon / tên máy của trạm Boss; shared + mode 'dance' → index.js nạp chunk st/bossDance.js.
export const DANCE_N = 16;
export const BOSS_DANCE_Q = { name: 'Boss chung', type: 'box', seat: ['box'], mode: 'dance', v: 0, shared: 1, free: 1, n: DANCE_N, go: '💃 Nhảy đánh Boss', foot: 'Boss chung · cú gửi một lần khi hết lượt' }; // engines/danceBoss.js tự đặt noLane / noFail / FINISH / kiểu Tự do
// Số cú gửi gym:bossHit khi hết lượt (kể cả Esc giữa chừng): cắt trần 100 / lượt ở máy (máy chủ cũng từ chối n > 100, convex/lib/gymcore.js BOSS_N_MAX).
export const BOSS_HIT_CAP = 100;
export const bossHitN = (dmg) => Math.max(0, Math.min(BOSS_HIT_CAP, dmg | 0));
