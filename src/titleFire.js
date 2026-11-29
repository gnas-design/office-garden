// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Huy hiệu 💩 "Chiến thần dọn phân" (chủ sản phẩm OK mockup 29/10, thay bản lửa: pill nâu viền vàng, chữ gradient vàng kem
// 💩 hai đầu nảy + 1 💩 nhỏ bay. MỘT component `.title-poop` (styles.css), đổi cỡ bằng --s: thẻ tên 12 px, tab Lao công 15 px, toast 18 px.
// Chỉ transform / opacity. Máy yếu (≤ 4 lõi hoặc ≤ 4 GB) và prefers-reduced-motion → `.static` (2 💩 đứng yên, không 💩 bay).
export const FIRE_WEAK = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
// Cờ "cúp" (thiết kế 6.7): true = thẻ tên người đeo danh hiệu nung đỏ, dính liền ngay dưới huy hiệu; false (mặc định, chờ chủ sản phẩm xem) = thẻ tên giữ nguyên
// chỗ / cỡ / màu, huy hiệu là khối riêng căn giữa ngay trên, cách 2 px. chủ sản phẩm bảo "muốn cúp" thì đổi một dòng này.
export const FIRE_NAMETAG_CHAMP = false;
export const FIRE_MAX_LIVE = 8; // thiết kế: ≤ 8 khối động trong tầm nhìn, từ cái thứ 9 tĩnh (khi sau này có nhiều danh hiệu lửa)
export const FIRE_TITLE = 'Chiến thần dọn phân'; // "Chiến thần dọn phân luôn đi", icon 💩 nhỏ khó thấy → chữ
// days: số ngày LIÊN TIẾP làm Chiến thần (Worker cleanerStreak, CS-20261115-03), không phải tổng số lần.
export function fireBadge(px = 12, days = 0, { still = FIRE_WEAK, text = FIRE_TITLE } = {}) {
  const t = String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  return `<span class="title-poop${still ? ' static' : ''}" style="--s:${px}px"><span class="p l">💩</span><span class="t"><span class="sh">${t}</span><span class="g">${t}</span></span>`
    + `${days >= 2 ? `<small title="${days} ngày liên tiếp">×${days}</small>` : ''}<span class="p r">💩</span><span class="em"></span>${still ? '' : '<span class="fly">💩</span>'}</span>`;
}
