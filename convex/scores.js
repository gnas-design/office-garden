// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kỷ lục game một người (rắn, đua xe, võ đài; bắn ong gỡ 05/11/2026): mỗi người chỉ giữ điểm cao nhất, bảng top 5 cho mọi người xem.
import { query, mutation, internalMutation } from './_generated/server';
import { internal } from './_generated/api';
import { v, ConvexError } from 'convex/values';
import { requireUser } from './auth.js';
import { currentPeriod } from './lib/top3core.js';

export const GAMES = ['snake', 'racer', 'fight', 'snake2048']; // snake2048: Rắn 2048 (src/snake2048). 'gym' KHÔNG ở đây: chỉ convex/gym.js ghi. Bắn ong gỡ 05/11/2026 (chủ sản phẩm): không nhận nữa
// scores:top chỉ trả bảng của game client còn đọc (GAMES + 'gym' của thẻ Gym src/gym/card.js); game khác (vd. game đã gỡ) trả [] thay vì lỗi.
export const TOP_GAMES = [...GAMES, 'gym'];
// Trần tuyệt đối theo game: vượt thì bỏ, không ghi, không báo lỗi. Rắn Công Sở: điểm của máy khách lấy từ
// bản sao do chủ bàn gửi, chủ bàn giả có thể bơm khối cho người khác.
export const CAP = { snake2048: 50_000 }; // ~10 lần kỷ lục thật; kỷ lục chạm 25.000 thì nâng lên gấp đôi kỷ lục mới

export const top = query({
  args: { token: v.string(), game: v.string() },
  handler: async (ctx, { token, game }) => {
    await requireUser(ctx, token);
    if (!TOP_GAMES.includes(game)) return [];
    const rows = await ctx.db.query('scores').withIndex('by_game_score', (q) => q.eq('game', game)).order('desc').take(5);
    return rows.map((r) => ({ name: r.name, score: r.score }));
  },
});

export const submit = mutation({
  args: { token: v.string(), game: v.string(), score: v.number() },
  handler: async (ctx, { token, game, score }) => {
    const user = await requireUser(ctx, token);
    if (!GAMES.includes(game)) throw new ConvexError('Game không hợp lệ');
    if (CAP[game] && score > CAP[game]) return; // quá trần: bỏ lặng lẽ
    const s = Math.max(0, Math.min(999999, score | 0));
    const now = Date.now();
    // Rắn Công Sở: điểm cao nhất TRONG KỲ top 3 tuần (kỳ thứ Sáu 07:00 → thứ Năm 21:00 giờ VN, weekKey = mốc chốt `to`). Ván trong khe
    // thứ Năm 21:00 → thứ Sáu 07:00 không tính. Vẫn chung một lần patch với kỷ lục: không thêm bảng, không thêm lần ghi khi điểm không tăng.
    let week = null;
    if (game === 'snake2048' && s > 0) {
      const { from, to } = currentPeriod(now);
      if (from <= now) week = { weekKey: to, weekBest: s, weekAt: now };
    }
    const existing = await ctx.db.query('scores').withIndex('by_game_email', (q) => q.eq('game', game).eq('email', user.email)).unique();
    if (existing) {
      const wk = week && (existing.weekKey !== week.weekKey || !(existing.weekBest >= s)) ? week : null; // điểm tuần chỉ tăng; kỳ mới thì ghi lại
      if (s > existing.score || wk) await ctx.db.patch(existing._id, { ...(s > existing.score ? { score: s, updatedAt: now } : {}), ...(wk || {}), name: user.name });
      return;
    }
    await ctx.db.insert('scores', { game, email: user.email, name: user.name, score: s, updatedAt: now, ...(week || {}) });
  },
});

// Dọn dữ liệu Bắn ong cũ ("dữ liệu cũ xóa đi, ko còn match nữa tránh sau này xây 1 cái tương tự lại dính"). CHỈ nội bộ
// chạy từ dashboard / `npx convex run scores:purgeBee '{...}'`, client không gọi được. Cách chạy an toàn.
// - Mặc định dryRun = true: chỉ đếm (đọc tối đa 5.000 dòng) + 3 mẫu ẩn danh (chữ đầu tên, điểm, ngày), không ghi gì.
// - dryRun: false: xoá tối đa `batch` (mặc định 100, trần 500) dòng `scores` có game === 'bee' qua index by_game_score; loop: true thì còn dòng
//   là tự hẹn lượt sau (scheduler, 0 ms) tới khi hết. Chạy lại khi đã hết: xoá 0 dòng (idempotent). Không đụng dòng game khác (lọc index + kiểm lại game).
const PURGE_GAME = 'bee';
export const purgeBee = internalMutation({
  args: { dryRun: v.optional(v.boolean()), batch: v.optional(v.number()), loop: v.optional(v.boolean()) },
  handler: async (ctx, { dryRun = true, batch = 100, loop = false }) => {
    const rowsOf = (n) => ctx.db.query('scores').withIndex('by_game_score', (q) => q.eq('game', PURGE_GAME)).take(n);
    if (dryRun) {
      const rows = await rowsOf(5000);
      const samples = rows.slice(0, 3).map((r) => ({ name: `${String(r.name || '?').slice(0, 1)}***`, score: r.score, day: new Date(r.updatedAt || 0).toISOString().slice(0, 10) }));
      return { dryRun: true, game: PURGE_GAME, count: rows.length, capped: rows.length >= 5000, samples };
    }
    const n = Math.max(1, Math.min(500, batch | 0));
    const rows = await rowsOf(n);
    let deleted = 0;
    for (const r of rows) { if (r.game !== PURGE_GAME) continue; await ctx.db.delete(r._id); deleted++; }
    const more = (await rowsOf(1)).length > 0; // còn dòng chưa xoá (Convex đọc thấy luôn các lệnh xoá trong cùng mutation)
    if (more && loop) await ctx.scheduler.runAfter(0, internal.scores.purgeBee, { dryRun: false, batch: n, loop: true });
    return { dryRun: false, game: PURGE_GAME, deleted, more, scheduled: more && loop };
  },
});
