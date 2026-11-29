// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📜 Bảng "Quẻ cả nhà hôm nay" ở Đảo Đền An Lành điều kiện vận hành ở 11.8.
// Gieo quẻ chạy trên máy người chơi; máy chủ chỉ ghi "ai đã gieo, số quẻ mấy" để cả nhà xem chung. Không chống gian lận (máy chủ không tính lại quẻ).
// Dữ liệu: dùng lại bảng `scores`, game 'que', mỗi người MỘT dòng (score = số quẻ 1–DEN_MAX (100), day = ngày VN do máy chủ tính, name, updatedAt).
// KHÔNG đổi schema (day / score / name / updatedAt đã có). Ước ≈ 30 ghi + ≈ 100 đọc / ngày (11.5).
// Tắt nhanh không cần deploy: `npx convex env set DEN_BOARD off --prod` (mở lại: `npx convex env remove DEN_BOARD --prod`).
// Khi tắt: den:draw trả { ok: false, off: true } và den:today trả { off: true }, KHÔNG đọc / ghi gì (kiểm ở dòng đầu, trước requireUser).
import { query, mutation } from './_generated/server';
import { v, ConvexError } from 'convex/values';
import { requireUser } from './auth.js';
import { vnDay } from './lib/gymcore.js';

// DEN_MAX: trần số quẻ máy chủ nhận. Client hiện dùng 36 quẻ; để 100 để lần thay bộ quẻ chuẩn (Quan Âm 100 quẻ, thiết kế soạn) chỉ cần vá client,
// không phải deploy Convex lần hai (đền phát hành trước Noel).
export const DEN_MAX = 100, BOARD_TAKE = 200;
const boardOff = () => String(process.env.DEN_BOARD ?? '').trim().toLowerCase() === 'off';

// Ghi quẻ hôm nay của mình. Client gọi một lần sau lần gieo đầu tiên trong ngày; gọi lặp cùng ngày: chỉ đọc phiên + 1 dòng, không ghi.
export async function drawHandler(ctx, { token, no }) {
  if (boardOff()) return { ok: false, off: true };
  const who = await requireUser(ctx, token);
  if (!Number.isInteger(no) || no < 1 || no > DEN_MAX) throw new ConvexError('Số quẻ không hợp lệ');
  const now = Date.now(), day = vnDay(now);
  const row = await ctx.db.query('scores').withIndex('by_game_email', (q) => q.eq('game', 'que').eq('email', who.email)).unique();
  if (row && row.day === day) return { ok: true, same: true }; // gieo lại trong ngày / máy khác: không patch
  const doc = { score: no, day, name: who.name, updatedAt: now };
  if (row) await ctx.db.patch(row._id, doc);
  else await ctx.db.insert('scores', { game: 'que', email: who.email, ...doc });
  return { ok: true, same: false };
}

// Danh sách đã gieo trong ngày `day` (ngày VN của máy gửi, số ngày từ 1970): máy chủ chỉ nhận lệch ≤ 1 ngày so với ngày máy chủ
// (tham số đổi theo ngày nên cache truy vấn không trả kết quả hôm qua sau 0 giờ). Đọc theo index by_game_email eq('game', 'que') + take(200),
// không quét cả bảng. Trả [{ name, no }], KHÔNG trả email. Client gọi client.query một lần (không onUpdate), ≤ 1 lần / 10 phút khi đang ở trong đền.
export async function todayHandler(ctx, { token, day }) {
  if (boardOff()) return { off: true };
  await requireUser(ctx, token);
  if (!Number.isInteger(day) || Math.abs(day - vnDay(Date.now())) > 1) throw new ConvexError('Ngày không hợp lệ');
  const rows = await ctx.db.query('scores').withIndex('by_game_email', (q) => q.eq('game', 'que')).take(BOARD_TAKE);
  return rows.filter((r) => r.day === day && Number.isInteger(r.score) && r.score >= 1 && r.score <= DEN_MAX).map((r) => ({ name: r.name, no: r.score }));
}

export const draw = mutation({ args: { token: v.string(), no: v.number() }, handler: drawHandler });
export const today = query({ args: { token: v.string(), day: v.number() }, handler: todayHandler });
