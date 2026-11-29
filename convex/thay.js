// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🙏 Cảm ơn Thầy xem + sổ lời cảm ơn (Am Bình An, Thiên Cảnh Đài). Thiết kế, bản vận hành duyệt
// điều kiện bảo mật (14 điều).
// Bảng `thayThanks`: MỖI NGƯỜI MỘT DÒNG (cảm ơn ngày mới thì sửa đè + đưa lên đầu sổ); số người / số lượt / đếm emoji tính từ các dòng lúc đọc (không bảng đếm).
// Thứ tự mỗi hàm: công tắc → requireUser → kiểm tham số → (hide: isAdmin) → đọc dòng → trần tần suất → ghi.
// Tên / email / ngày luôn lấy từ phiên + máy chủ (vnDay), không tin client. KHÔNG bao giờ trả email (kể cả admin). Không đưa lá số vào sổ.
// TẮT NHANH không cần deploy: `npx convex env set THAY_THANKS_OFF 1 --prod` → 4 hàm trả { off: true } ngay dòng đầu, không đọc / ghi.
// Mở lại: `npx convex env remove THAY_THANKS_OFF --prod`. Ước I/O ≈ 3 MB / ngày (30 người), xem bản vận hành
import { query, mutation } from './_generated/server';
import { v, ConvexError } from 'convex/values';
import { requireUser } from './auth.js';
import { isAdmin } from './lib/team.js';
import { vnDay } from './lib/gymcore.js';
import { THAY_EMO, EDIT_MAX, EDIT_GAP_MS, WALL_TAKE, WALL_LIST, cleanText } from './lib/thaytext.js';

export const thayOff = () => { const x = String(process.env.THAY_THANKS_OFF ?? '').trim().toLowerCase(); return !!x && x !== '0' && x !== 'false' && x !== 'off'; };
const rowOf = (ctx, email) => ctx.db.query('thayThanks').withIndex('by_email', (q) => q.eq('email', email)).unique();
const allRows = (ctx) => ctx.db.query('thayThanks').take(WALL_TAKE);
const checkEdit = (row, now) => {
  if ((row.ed || 0) >= EDIT_MAX) throw new ConvexError('Hôm nay con sửa lời cảm ơn đủ 3 lần rồi');
  if (now - row.at < EDIT_GAP_MS) throw new ConvexError('Con đợi vài giây rồi sửa lại nhé');
};

// Cảm ơn thầy. Chưa cảm ơn hôm nay: ghi đè dòng (n + 1, ed 0) hoặc tạo mới, trả { people, times } để thầy nói "con là người thứ N…".
// Đã cảm ơn hôm nay: coi là SỬA (emo / text, không cộng n), ≤ 3 lần / ngày, cách ≥ 10 s. Không đụng cờ `hidden` (ẩn dính).
export async function thankHandler(ctx, { token, emo, text }) {
  if (thayOff()) return { off: true };
  const user = await requireUser(ctx, token);
  if (typeof emo !== 'string' || !THAY_EMO.includes(emo)) throw new ConvexError('Biểu tượng không hợp lệ');
  const t = cleanText(text ?? '');
  if (t === null) throw new ConvexError('Lời nhắn không hợp lệ (tối đa 120 ký tự)');
  const now = Date.now(), day = vnDay(now), row = await rowOf(ctx, user.email);
  if (row && row.day === day) {
    checkEdit(row, now);
    const ed = (row.ed || 0) + 1;
    await ctx.db.patch(row._id, { emo, text: t, at: now, ed, name: user.name });
    return { ok: true, edit: true, n: row.n, ed, left: EDIT_MAX - ed, text: t };
  }
  const rows = await allRows(ctx), people = rows.length + (row ? 0 : 1), times = rows.reduce((a, r) => a + (r.n || 0), 0) + 1;
  const n = (row?.n || 0) + 1;
  if (row) await ctx.db.patch(row._id, { emo, text: t, day, at: now, n, ed: 0, name: user.name });
  else await ctx.db.insert('thayThanks', { email: user.email, name: user.name, emo, text: t, day, at: now, n, ed: 0 });
  return { ok: true, edit: false, first: !row, n, people, times, text: t }; // text: lời đã làm sạch (client vá cache bằng bản này)
}

// Xoá lời nhắn của mình (text = '', giữ số đếm). Trong ngày đã cảm ơn: tính như một lần sửa (≤ 3, cách ≥ 10 s).
export async function clearHandler(ctx, { token }) {
  if (thayOff()) return { off: true };
  const user = await requireUser(ctx, token);
  const now = Date.now(), day = vnDay(now), row = await rowOf(ctx, user.email);
  if (!row || !row.text) return { ok: true, same: true };
  if (row.day === day) { checkEdit(row, now); await ctx.db.patch(row._id, { text: '', at: now, ed: (row.ed || 0) + 1 }); }
  else await ctx.db.patch(row._id, { text: '' });
  return { ok: true };
}

// Admin ẩn / hiện một lời. isAdmin kiểm ở máy chủ TRƯỚC khi đọc dòng; chỉ patch `hidden`.
export async function hideHandler(ctx, { token, id, hidden }) {
  if (thayOff()) return { off: true };
  const user = await requireUser(ctx, token);
  if (typeof hidden !== 'boolean') throw new ConvexError('Tham số không hợp lệ');
  if (!isAdmin(user.email)) throw new ConvexError('Chỉ admin mới ẩn được lời cảm ơn');
  const row = await ctx.db.get(id);
  if (!row) throw new ConvexError('Không tìm thấy lời cảm ơn');
  await ctx.db.patch(row._id, { hidden });
  return { ok: true, hidden };
}

// Sổ: { people, times, today, emo: {🙏: k…}, list: ≤ 20 dòng mới nhất { id, name, emo, text, at, mine, hidden? }, mine }.
// Lọc ẩn ở máy chủ: người thường không nhận dòng `hidden` của người khác; chủ dòng thấy lời mình + hidden: true; admin thấy hết.
// `day` = ngày VN của máy gửi, lệch ≤ 1 (đổi theo ngày nên cache không trả kết quả hôm qua). Client gọi client.query 1 lần khi Space ở bàn thầy, cache 5 phút, KHÔNG onUpdate.
export async function wallHandler(ctx, { token, day }) {
  if (thayOff()) return { off: true };
  const user = await requireUser(ctx, token);
  if (!Number.isInteger(day) || Math.abs(day - vnDay(Date.now())) > 1) throw new ConvexError('Ngày không hợp lệ');
  const admin = isAdmin(user.email), rows = await allRows(ctx), emo = {};
  for (const e of THAY_EMO) emo[e] = 0;
  let times = 0, today = 0, mine = null;
  for (const r of rows) { times += r.n || 0; if (r.day === day) today++; if (emo[r.emo] != null) emo[r.emo]++; if (r.email === user.email) mine = r; }
  const list = rows.filter((r) => !r.hidden || admin || r.email === user.email).sort((a, b) => b.at - a.at).slice(0, WALL_LIST)
    .map((r) => ({ id: r._id, name: r.name, emo: r.emo, text: r.text, at: r.at, mine: r.email === user.email, ...(r.hidden ? { hidden: true } : {}) }));
  return { people: rows.length, times, today, emo, list, admin,
    mine: mine ? { day: mine.day, emo: mine.emo, text: mine.text, n: mine.n, ed: mine.day === day ? mine.ed || 0 : 0, at: mine.at, today: mine.day === day, ...(mine.hidden ? { hidden: true } : {}) } : null };
}

export const thank = mutation({ args: { token: v.string(), emo: v.string(), text: v.optional(v.string()) }, handler: thankHandler });
export const clear = mutation({ args: { token: v.string() }, handler: clearHandler });
export const hide = mutation({ args: { token: v.string(), id: v.id('thayThanks'), hidden: v.boolean() }, handler: hideHandler });
export const wall = query({ args: { token: v.string(), day: v.number() }, handler: wallHandler });
