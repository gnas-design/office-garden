// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🙏 Cảm ơn thầy + 📜 sổ lời cảm ơn (thiết kế thay-xem 9.3; bản vận hành; bảo mật.
// Convex convex/thay.js: thay:wall (query) đọc MỘT lần khi Space ở bàn thầy, cache 5 phút trong bộ nhớ, KHÔNG onUpdate; thay:thank / thay:clear vá cache tại chỗ;
// thay:hide chỉ admin (nút 🙈 chỉ hiện khi máy chủ báo admin). Chưa đăng nhập / hàm chưa có trên prod / lỗi / off: ẩn sổ + biển, nút 🙏 vẫn chạy (thầy cúi chào, không số).
// File này: chỉ API + cache (nhỏ, trong chunk Thầy xem). Hộp cảm ơn + sổ (DOM, CSS) ở cam-on-ui.js, nạp lười khi bấm 🙏.
// AN TOÀN: tên, emoji, lời nhắn đặt bằng textContent (không innerHTML, không biến link thành <a>). Ô lời nhắn trống mặc định; không bao giờ điền lá số / ngày sinh / nơi sinh.
// Máy chủ mới là nơi làm sạch + giới hạn (1 lần / ngày, sửa ≤ 3, cách ≥ 10 s, ≤ 120 ký tự); client chỉ chặn trước cho đỡ gọi thừa.
import { vnDayNum } from '../book.js';

export const EMO = ['🙏', '💗', '✨', '🍵', '🌙', '😂'];
export const TTL = 5 * 60 * 1000, MAX = 120;
let cache = null, cacheAt = 0, cacheDay = -1, loading = null;
const ok = (s) => !!(s?.client && s.token);
export const peek = () => (cache && Date.now() - cacheAt < TTL && cacheDay === vnDayNum() ? cache : null);
export const resetCache = () => { cache = null; cacheAt = 0; loading = null; };

// Đọc sổ (có cache 5 phút). Trả dữ liệu hoặc null (không đăng nhập / off / lỗi).
export function loadWall(session) {
  const c = peek(); if (c) return Promise.resolve(c);
  if (!ok(session)) return Promise.resolve(null);
  const day = vnDayNum();
  return (loading ||= session.client.query('thay:wall', { token: session.token, day })
    .then((r) => { loading = null; if (!r || r.off) { cache = null; return null; } cache = r; cacheAt = Date.now(); cacheDay = day; return r; })
    .catch(() => { loading = null; return null; }));
}
// Vá cache sau thank / clear / hide (không query lại)
function patchMine(me, { emo, text, n, today = true, hidden }) {
  if (!cache) return;
  const list = cache.list.filter((r) => !r.mine), row = { id: cache.list.find((r) => r.mine)?.id || 'mine', name: me || 'Con', emo, text, at: Date.now(), mine: true, ...(hidden ? { hidden: true } : {}) };
  cache.list = [row, ...list].slice(0, 20);
  cache.mine = { ...(cache.mine || {}), emo, text, n: n ?? cache.mine?.n ?? 1, today, at: Date.now() };
}
const errOf = (e) => String(e?.data || e?.message || e || 'Lỗi').replace(/^.*ConvexError:\s*/, '').slice(0, 120);

export async function thank(session, emo, text, myName) {
  if (!ok(session)) return { local: true };
  try {
    const r = await session.client.mutation('thay:thank', { token: session.token, emo, text });
    if (!r || r.off) return { local: true };
    if (cache) {
      const wasToday = !!cache.mine?.today, hid = !!cache.mine?.hidden;
      if (!r.edit) { cache.people = r.people ?? cache.people; cache.times = r.times ?? cache.times + 1; if (!wasToday) cache.today = (cache.today || 0) + 1; if (cache.mine?.emo && cache.emo[cache.mine.emo] > 0) cache.emo[cache.mine.emo]--; cache.emo[emo] = (cache.emo[emo] || 0) + 1; }
      else if (cache.mine?.emo !== emo) { if (cache.emo[cache.mine?.emo] > 0) cache.emo[cache.mine.emo]--; cache.emo[emo] = (cache.emo[emo] || 0) + 1; }
      patchMine(myName, { emo, text: r.text ?? text, n: r.n, hidden: hid });
      if (cache.mine) cache.mine.ed = r.edit ? r.ed : 0;
    }
    return r;
  } catch (e) { return { err: errOf(e) }; }
}
export async function clearMine(session) {
  if (!ok(session)) return { local: true };
  try { const r = await session.client.mutation('thay:clear', { token: session.token }); if (cache?.mine) { cache.mine.text = ''; const m = cache.list.find((x) => x.mine); if (m) m.text = ''; } return r || {}; } catch (e) { return { err: errOf(e) }; }
}
export async function hideRow(session, id, hidden) {
  if (!ok(session)) return { local: true };
  try { const r = await session.client.mutation('thay:hide', { token: session.token, id, hidden }); const m = cache?.list.find((x) => x.id === id); if (m) { if (hidden) m.hidden = true; else delete m.hidden; } return r || {}; } catch (e) { return { err: errOf(e) }; }
}

// "5 phút trước" (máy chủ trả `at`, client tự tính)
export const ago = (at, now = Date.now()) => { const s = Math.max(0, (now - at) / 1000); if (s < 60) return 'vừa xong'; if (s < 3600) return `${Math.floor(s / 60)} phút trước`; if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`; const d = Math.floor(s / 86400); return d === 1 ? 'hôm qua' : `${d} ngày trước`; };

