// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đồng hồ mùa Noel phía máy khách (chỉ để ẩn / hiện tab + đổi biển cửa; mua bán do Worker kiểm theo giờ máy chủ, cờ me.xmShop).
// QA local: ?xmnow=YYYY-MM-DD (chỉ localhost / 127.0.0.1) giả ngày để thấy trước mùa / trong mùa / hết mùa.
import { xmOpen, XM_SEASON, XM_AVATAR } from '../../pet-worker/src/shop.js';

const local = () => ['localhost', '127.0.0.1'].includes(location.hostname);
export function xmNow() {
  const q = local() ? new URLSearchParams(location.search).get('xmnow') : null;
  const t = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? Date.parse(`${q}T09:00:00+07:00`) : NaN;
  return Number.isFinite(t) ? t : Date.now();
}
export const xmFake = () => local() && new URLSearchParams(location.search).has('xmnow');
export const xmSeason = () => xmOpen(xmNow());
/** Pha theo ngày VN: 'teaser' (01/11 tới trước XM_SEASON.from: tab hiện khoá "sắp mở"), 'open' (trong mùa), 'closed' (còn lại: tab ẩn). */
export const xmPhase = (now = xmNow()) => {
  if (xmOpen(now)) return 'open';
  const md = new Date(now + 7 * 3600e3).toISOString().slice(5, 10);
  return md >= '11-01' && md < XM_SEASON.from ? 'teaser' : 'closed';
};
/** Mốc mở bán (ms): XM_SEASON.from 00:00 giờ VN của năm đang xét (theo xmNow, nên ?xmnow giả cũng đúng). */
export const xmOpenAt = (now = xmNow()) => Date.parse(`${new Date(now + 7 * 3600e3).getUTCFullYear()}-${XM_SEASON.from}T00:00:00+07:00`);
/** 💖 "Muốn mua" (teaser Noel v2): localStorage 'xm-thich' = mảng id bộ; chỉ máy này, 0 I/O. Đọc an toàn: hỏng / không có thì [], bỏ id lạ + trùng. */
export function xmLiked() {
  try { const a = JSON.parse(localStorage.getItem('xm-thich') || '[]'); return Array.isArray(a) ? [...new Set(a.filter((x) => typeof x === 'string' && XM_AVATAR[x]))] : []; } catch { return []; }
}
export function xmSetLiked(arr) { try { if (arr.length) localStorage.setItem('xm-thich', JSON.stringify(arr)); else localStorage.removeItem('xm-thich'); } catch { /* chế độ riêng tư */ } }
