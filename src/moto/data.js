// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Dữ liệu tĩnh của game đua xe máy "Đua xe" (hạng, tay đua bot, hằng số vật lý). Không đụng DOM nên chạy được bằng node (scripts/sim-moto.mjs).
export const SEG = 200;            // độ dài một lát đường (đơn vị thế giới)
export const ROAD_W = 2000;        // nửa bề rộng đường: x = ±1 là mép đường
export const RUMBLE = 3;           // số lát mỗi vạch sọc mép đường
export const MAX_SPEED = 11000;    // đơn vị/giây khi 180 km/h
export const KMH_MAX = 180;
export const STEP = 1 / 60;        // bước mô phỏng cố định

export const PHYS = {
  accel: MAX_SPEED / 6,            // tăng tốc khi giữ ga (giảm dần khi gần tối đa, xem sim.js)
  brake: MAX_SPEED * 0.9,
  decel: MAX_SPEED / 6,            // nhả ga: chậm dần
  offDecel: MAX_SPEED / 2.2,       // chạy ra lề
  offLimit: MAX_SPEED / 4,         // ra lề chỉ chậm dần tới mức này
  centrifugal: 0.3,                // cua đẩy xe ra ngoài
  crashPct: 0.6,                   // đâm vật bên đường nhanh hơn mức này (so với tối đa) thì ngã
  fallSec: 2,                      // ngã: ~2,0 s (văng 0,5 · đứng dậy chạy tới xe 0,6 · dựng xe 0,4 · nhảy lên rồ ga 0,5) rồi chạy tiếp
  invAfterFall: 1,                 // bất tử thêm 1,0 s sau khi lên xe (xe nháy sáng)
  restartSpeed: 0.12,              // chạy tiếp từ tốc độ thấp (× tốc độ tối đa)
  bikeW: 0.16,                     // bề rộng xe (đơn vị đường)
  bikeLen: 2.2 * SEG,              // chiều dài xe (va đuôi)
};

export const TIERS = [
  { id: 1, name: 'Tân binh', pace: 0.74 },
  { id: 2, name: 'Tay lái lụa', pace: 0.80 },
  { id: 3, name: 'Quái xế', pace: 0.85 },
  { id: 4, name: 'Thần gió', pace: 0.90 },
  { id: 5, name: 'Bá chủ xa lộ', pace: 0.95 },
];

// speed: tốc độ mục tiêu (so với tối đa) · corner: giữ tốc độ khi vào cua (0..1) · dodge: xác suất kịp né vật cản · aggro: hung hăng (dùng ở bước 2)
// fall: xác suất mỗi km quật ngã vì vào cua ẩu · brake: hay phanh gấp bất ngờ · tiers: [hạng thấp nhất, hạng cao nhất] bot xuất hiện
export const BOTS = [
  { name: 'Tý Lửa', trait: 'lao nhanh, hay ngã', speed: 1.07, corner: 0.35, dodge: 0.55, aggro: 0.5, fall: 0.5, brake: 0, tiers: [1, 5], color: '#ef4444' },
  { name: 'Bà Tám Tốc Độ', trait: 'ôm cua cực giỏi', speed: 0.98, corner: 1, dodge: 0.8, aggro: 0.3, fall: 0, brake: 0, tiers: [1, 5], color: '#ec4899' },
  { name: 'Ba Gai', trait: 'hung hăng, thích đánh', speed: 1, corner: 0.6, dodge: 0.7, aggro: 1, fall: 0.1, brake: 0, tiers: [1, 5], color: '#84cc16' },
  { name: 'Long Bão', trait: 'nhanh đều', speed: 1.04, corner: 0.75, dodge: 0.85, aggro: 0.5, fall: 0, brake: 0, tiers: [2, 5], color: '#3b82f6' },
  { name: 'Kiều Nữ Đêm', trait: 'né giỏi', speed: 0.97, corner: 0.7, dodge: 1, aggro: 0.3, fall: 0, brake: 0, tiers: [1, 5], color: '#a855f7' },
  { name: 'Đại Ca Hói', trait: 'chậm nhưng lì đòn', speed: 0.88, corner: 0.6, dodge: 0.7, aggro: 0.6, fall: 0, brake: 0, tiers: [1, 5], color: '#f59e0b' },
  { name: 'Thằng Ốc', trait: 'yếu, để người mới có người vượt', speed: 0.8, corner: 0.4, dodge: 0.5, aggro: 0.1, fall: 0.2, brake: 0, tiers: [1, 3], color: '#14b8a6' },
  { name: 'Cô Ba Phanh Gấp', trait: 'phanh bất ngờ', speed: 1, corner: 0.7, dodge: 0.8, aggro: 0.4, fall: 0, brake: 1, tiers: [2, 5], color: '#f97316' },
  { name: 'Sói Đường Đèo', trait: 'trùm, chỉ có ở hạng cao', speed: 1.1, corner: 0.95, dodge: 0.95, aggro: 0.9, fall: 0, brake: 0, tiers: [4, 5], color: '#e5e7eb' },
];

// tier: hạng người chơi cần có để mở đường. Về đích top 3 ở MỌI đường đã mở (ở hạng hiện tại) thì lên hạng.
export const TRACKS = [{ id: 'coast', name: 'Ven biển', tier: 1, icon: '🌊' }, { id: 'night', name: 'Phố đêm', tier: 2, icon: '🌃' }, { id: 'pass', name: 'Đèo sương', tier: 3, icon: '⛰️' }];
export const RACERS = 8;           // người chơi + 7 bot

// ---- Bước 2: đấm đá ----
export const COMBAT = {
  hp: 100,
  // reach: tầm ngang theo bề rộng đường (đường rộng 2 đơn vị → đấm 0,6, đá 0,8); cd: hồi chiêu tính từ lúc bấm, riêng từng đòn; push: đẩy xe đối thủ sang ngang (đơn vị đường)
  punch: { dmg: 8, reach: 0.30, wind: 0.12, total: 0.3, cd: 0.45, push: 0.1 },  // đấm: loạng choạng, lệch lái nhẹ
  kick: { dmg: 5, reach: 0.40, wind: 0.18, total: 0.4, cd: 1.2, push: 0.35 },   // đá: tầm xa hơn, đẩy văng 0,35
  reachLong: 3.3 * SEG,                // cách trước sau tối đa ≈ 3 m (1 m ≈ 1,1 lát)
  soonLong: 6.6 * SEG, soonLat: 1.2,   // "sắp vào tầm" (≤ 6 m): vòng mờ báo trước
  tele: 0.25,                          // bot ra dấu 0,25 s trước khi đánh
  koT: 3, koHp: 60,                    // bị hạ vì hết máu: cùng chuỗi té nhưng nằm dài thêm 1 s (tổng 3 s), dậy với 60 máu
  regen: 2, regenDelay: 4,           // hồi 2 máu/s khi không bị đánh 4 s
};

// ---- Bước 3: Xu và cửa hàng ----
export const REWARDS = {
  rank: [1000, 700, 500, 300, 300, 100, 100, 100], // Xu thưởng theo hạng về đích (hạng 1..8)
  hit: 20, ko: 150,                                // mỗi đòn trúng / mỗi lần hạ đối thủ
  wearFall: 8, wearBump: 2, wearKicked: 4,         // độ hỏng xe: ngã, va vật cản (nảy), ngã sau khi bị đá
  repairPerWear: 12, repairCap: 0.3,               // tiền sửa = hỏng × 12 Xu, tối đa 30 % Xu thưởng của cuộc đua
};
export const CURRENCY = 'Xu'; // tên tiền hiển thị: đổi một chỗ này khi làm ví chung (🪷 Công Đức)
export const SHOP_TABS = [{ id: 'bike', label: 'Xe', icon: '🏍️' }, { id: 'gear', label: 'Đồ', icon: '🧢' }, { id: 'upgrade', label: 'Nâng cấp', icon: '🔧' }];
// stats: 1–5 vạch (Tốc độ, Tăng tốc, Ôm cua, Chịu đòn); tier = hạng mở; price = giá mua (Xu).
export const BIKES = [
  { id: 'cub', name: 'Cub Cổ', icon: '🛵', tier: 1, price: 0, stats: { speed: 2, accel: 2, grip: 2, tough: 2 }, note: 'cân bằng thấp' },
  { id: 'cicada', name: 'Ve Sầu', icon: '🦗', tier: 1, price: 2500, stats: { speed: 2, accel: 4, grip: 3, tough: 2 }, note: 'tăng tốc nhanh' },
  { id: 'shark', name: 'Cá Mập', icon: '🦈', tier: 2, price: 6000, stats: { speed: 5, accel: 3, grip: 1, tough: 2 }, note: 'tốc độ cao, ôm cua kém' },
  { id: 'buffalo', name: 'Trâu Sắt', icon: '🐃', tier: 3, price: 9000, stats: { speed: 1, accel: 2, grip: 2, tough: 5 }, note: 'chịu đòn, chậm' },
  { id: 'swallow', name: 'Én Bạc', icon: '🕊️', tier: 4, price: 14000, stats: { speed: 3, accel: 3, grip: 5, tough: 3 }, note: 'ôm cua giỏi' },
  { id: 'dragon', name: 'Hoả Long', icon: '🐉', tier: 5, price: 22000, stats: { speed: 4, accel: 4, grip: 4, tough: 4 }, note: 'toàn diện' },
];
export const STAT_KEYS = ['speed', 'accel', 'grip', 'tough'];
export const STAT_LABEL = { speed: 'Tốc độ', accel: 'Tăng tốc', grip: 'Ôm cua', tough: 'Chịu đòn' };
export const UPGRADE_COST = [800, 1600]; // nâng mỗi chỉ số tối đa +2 vạch: lần 1 = 800, lần 2 = 1600 Xu
export const UPGRADE_MAX = 2;
// Đồ mặc: mũ, áo, găng, màu sơn xe. Phần lớn chỉ để đẹp; mũ fullface (armor) giảm 10 % máu mất.
export const GEAR_SLOTS = [{ id: 'helmet', label: 'Mũ', icon: '⛑️' }, { id: 'jacket', label: 'Áo', icon: '🧥' }, { id: 'gloves', label: 'Găng', icon: '🧤' }, { id: 'paint', label: 'Sơn xe', icon: '🎨' }];
export const GEAR = [
  { id: 'helmet_white', slot: 'helmet', name: 'Mũ trắng', icon: '⛑️', tier: 1, price: 0, color: '#f8fafc' },
  { id: 'helmet_red', slot: 'helmet', name: 'Mũ đỏ', icon: '⛑️', tier: 1, price: 150, color: '#ef4444' },
  { id: 'helmet_full', slot: 'helmet', name: 'Mũ fullface', icon: '🪖', tier: 2, price: 600, color: '#111827', armor: 0.1, note: 'giảm 10 % máu mất' },
  { id: 'helmet_gold', slot: 'helmet', name: 'Mũ vàng', icon: '👑', tier: 4, price: 1500, color: '#fbbf24' },
  { id: 'jacket_green', slot: 'jacket', name: 'Áo xanh lá', icon: '🧥', tier: 1, price: 0, color: '#22c55e' },
  { id: 'jacket_red', slot: 'jacket', name: 'Áo đỏ', icon: '🧥', tier: 1, price: 200, color: '#ef4444' },
  { id: 'jacket_black', slot: 'jacket', name: 'Áo da đen', icon: '🧥', tier: 2, price: 700, color: '#374151' },
  { id: 'jacket_flame', slot: 'jacket', name: 'Áo lửa', icon: '🔥', tier: 3, price: 1200, color: '#f97316' },
  { id: 'jacket_neon', slot: 'jacket', name: 'Áo neon', icon: '💠', tier: 4, price: 2000, color: '#38bdf8' },
  { id: 'jacket_gold', slot: 'jacket', name: 'Áo vàng kim', icon: '✨', tier: 5, price: 3500, color: '#fde68a' },
  { id: 'gloves_black', slot: 'gloves', name: 'Găng đen', icon: '🧤', tier: 1, price: 0, color: '#111827' },
  { id: 'gloves_white', slot: 'gloves', name: 'Găng trắng', icon: '🧤', tier: 1, price: 100, color: '#f8fafc' },
  { id: 'gloves_red', slot: 'gloves', name: 'Găng đỏ', icon: '🧤', tier: 2, price: 250, color: '#dc2626' },
  { id: 'gloves_gold', slot: 'gloves', name: 'Găng vàng', icon: '🧤', tier: 4, price: 1800, color: '#facc15' },
  { id: 'paint_green', slot: 'paint', name: 'Sơn xanh lá', icon: '🎨', tier: 1, price: 0, color: '#22c55e' },
  { id: 'paint_red', slot: 'paint', name: 'Sơn đỏ', icon: '🎨', tier: 1, price: 300, color: '#ef4444' },
  { id: 'paint_blue', slot: 'paint', name: 'Sơn xanh dương', icon: '🎨', tier: 1, price: 300, color: '#3b82f6' },
  { id: 'paint_black', slot: 'paint', name: 'Sơn đen nhám', icon: '🎨', tier: 2, price: 900, color: '#475569' },
  { id: 'paint_purple', slot: 'paint', name: 'Sơn tím', icon: '🎨', tier: 3, price: 900, color: '#a855f7' },
  { id: 'paint_gold', slot: 'paint', name: 'Sơn vàng', icon: '🎨', tier: 5, price: 2500, color: '#fbbf24' },
];
export const DEFAULT_LOOK = { helmet: 'helmet_white', jacket: 'jacket_green', gloves: 'gloves_black', paint: 'paint_green' };

// Hệ số của xe lên mô phỏng từ 4 chỉ số hiệu dụng (gốc + nâng cấp). Chỉ số 2 = mốc chuẩn (hệ số 1); mỗi vạch ±.
export function bikeMods(st = { speed: 2, accel: 2, grip: 2, tough: 2 }) {
  return {
    maxSpeed: 1 + 0.06 * (st.speed - 2),       // Cá Mập (5) chạy tới ≈ 212 km/h
    accel: 1 + 0.14 * (st.accel - 2),
    centrifugal: Math.max(0.35, 1 - 0.11 * (st.grip - 2)), // ôm cua tốt thì cua đẩy xe ít hơn
    steer: 1 + 0.07 * (st.grip - 2),
    wear: Math.max(0.4, 1 - 0.12 * (st.tough - 2)),         // tiền sửa xe
    dmg: Math.max(0.6, 1 - 0.05 * (st.tough - 2)),          // máu mất khi bị đánh
  };
}
 // bước 4: mũ, áo, găng, màu xe
