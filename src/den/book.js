// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Sổ quẻ trên máy (thiết kế): localStorage 'office-garden-que-v2' = { "<email | id:tên>": { "YYYY-MM-DD": số quẻ 1–100 } }, giữ 30 ngày.
// Nhỏ, nạp sẵn (gate.js cần biết "hôm nay đã gieo chưa" để bật chấm ⛩ trên cổng mà không nạp chunk đền).
// Khoá v2 từ bộ Quan Âm 100 quẻ (03/11): sổ cũ 'office-garden-que' là số của bộ 36 quẻ tự viết (cùng số khác nghĩa), bỏ và xoá một lần.
export const QUE_KEY = 'office-garden-que-v2', INVITE_KEY = 'den-moi';
const VN = 7 * 3_600_000, DAY = 86_400_000;
// QA local: ?denday=YYYY-MM-DD giả ngày VN (chỉ localhost), để thử đổi ngày / sổ 14 ngày mà không chỉnh đồng hồ máy.
const fake = (() => { try { const d = /^(localhost|127\.)/.test(location.hostname) && new URLSearchParams(location.search).get('denday'); return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(`${d}T00:00:00Z`) / DAY : null; } catch { return null; } })();
export const nowMs = () => (fake == null ? Date.now() : Date.now() + (fake - Math.floor((Date.now() + VN) / DAY)) * DAY);
export const vnDayNum = (ms = nowMs()) => Math.floor((ms + VN) / DAY); // số ngày VN từ 01/01/1970 (giống vnDay của Convex)
export const vnDate = (ms = nowMs()) => new Date(ms + VN).toISOString().slice(0, 10);
export const dateOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
export const msToMidnight = (ms = nowMs()) => DAY - ((ms + VN) % DAY); // tới 0 giờ VN
export const whoKey = (me) => String(me?.email || `id:${me?.name || 'khach'}`).trim().toLowerCase(); // khách / bản local (không email): id nhân vật

try { localStorage.removeItem('office-garden-que'); } catch { /* bỏ qua */ }
export function readBook() { try { const b = JSON.parse(localStorage.getItem(QUE_KEY) || '{}'); return b && typeof b === 'object' ? b : {}; } catch { return {}; } }
export function writeBook(key, date, no) {
  const b = readBook(), mine = { ...(b[key] || {}), [date]: no }, keep = Object.keys(mine).sort().slice(-30); // tối đa 30 ngày mỗi người
  b[key] = Object.fromEntries(keep.map((d) => [d, mine[d]]));
  try { localStorage.setItem(QUE_KEY, JSON.stringify(b)); } catch { /* tab ẩn danh: vẫn gieo, không có sổ */ }
}
export const drawnToday = (key) => !!readBook()[key]?.[vnDate()];
