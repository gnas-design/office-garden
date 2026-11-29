// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// TOP 3 các game theo TUẦN. Convex CHỈ ĐỌC: không bảng, không ghi.
// Kỳ: thứ Sáu 07:00 → thứ Năm 21:00 giờ VN (= thứ Sáu 00:00 UTC → thứ Năm 14:00 UTC); trận / ván trong khe thứ Năm 21:00 → thứ Sáu 07:00 không tính.
// Rắn Công Sở (snake2048): điểm cao nhất trong kỳ = trường weekBest / weekKey / weekAt của dòng `scores` (ghi trong scores:submit sẵn có).
// Thước đo (bản cuối): Võ đài = Elo đấu người hiện tại (fightStats.pvpElo), Splendor = Elo hiện tại (splendorStats.elo)
// Elo thật không reset; chỉ người chơi ≥ 1 trận / ván TRONG KỲ mới xét; Rắn = điểm cao nhất trong kỳ (về 0 mỗi thứ Sáu 07:00). Xem lib/top3core.js weekBoard.
// Worker pet (pet-worker/src/top3.js) gọi HTTP action POST /top3 lúc chốt thứ Năm 21:00 để cộng ví; client gọi query top3:week cho cột "Tuần này".
import { query, internalQuery, internalMutation } from './_generated/server';
import { v, ConvexError } from 'convex/values';
import { requireUser } from './auth.js';
import { DAY, MIN_WINS, BACKFILL, currentPeriod, weekBoard, gymBoardSafe, coBoardSafe, coBoard, activeIn, idlePlan, lastClose, periodEnding } from './lib/top3core.js';
import { START_ELO as FIGHT_BASE } from './fight.js';
import { START_ELO as GEM_BASE } from './splendor.js';

const GAMES = ['fight', 'splendor', 'snake2048', 'photobooth']; // photobooth = danh hiệu "Xí Xọn" (số ảnh chụp trong kỳ)

// Cột "Tuần này" (client gọi 1 lần khi mở bảng, không subscribe, cache 60 s ở máy). Không trả email.
// `now` (tuỳ chọn, ms làm tròn phút ở client): Convex cache kết quả query theo args + dữ liệu đã đọc, KHÔNG theo giờ, nên client gửi mốc
// phút để qua mốc thứ Sáu 07:00 không bị trả bảng kỳ cũ; lệch giờ máy chủ quá 1 ngày thì bỏ, dùng giờ máy chủ.
export const week = query({
  args: { token: v.string(), game: v.string(), now: v.optional(v.number()) },
  handler: async (ctx, { token, game, now }) => {
    await requireUser(ctx, token);
    if (!GAMES.includes(game)) throw new ConvexError('Game không hợp lệ');
    const srv = Date.now(), t = typeof now === 'number' && Number.isFinite(now) && Math.abs(now - srv) <= DAY ? now : srv;
    const { from, to } = currentPeriod(t);
    const rows = from > t ? [] : await weekBoard(ctx, game, from, to);
    return { from, to, min: MIN_WINS[game], rows: rows.slice(0, 10).map(({ name, wins, played }) => ({ name, wins, played })) };
  },
});

// Cho HTTP action POST /top3 (Worker chốt kỳ): các game, CÓ email (Worker cần email để cộng ví) + `gym` (người tập trọn tuần, chỉ danh hiệu).
export const settleBoards = internalQuery({
  args: { from: v.number(), to: v.number() },
  handler: async (ctx, { from, to }) => {
    const out = {};
    for (const g of GAMES) out[g] = (await weekBoard(ctx, g, from, to)).slice(0, 50);
    out.gym = await gymBoardSafe(ctx, from, to); // 🏋️ Ông Hoàng Bá Khí (Worker src/week.js; Worker cũ bỏ qua khoá lạ); lỗi → []
    out.co = await coBoardSafe(ctx, from, to); // ♛ / 🐘 / 🪶 danh hiệu tuần cờ (top 1 Elo bảng người, có ván trong kỳ; Worker src/week.js); lỗi → {}
    return out;
  },
});

// Kéo Elo THẬT của người không chơi trong kỳ về Elo cơ bản (xác nhận "ghi đè về cơ bản", kể cả nghỉ phép; vận hành duyệt).
// Gọi từ HTTP action POST /top3/reset (Worker, SAU khi đã trả thưởng kỳ đó). Một mutation = một giao dịch: lỗi giữa chừng thì không ghi gì.
// Võ đài: pvpElo (Elo đấu máy không đụng); Splendor: elo. Chỉ dòng Elo > cơ bản và không có trận / ván nào trong [from, to).
// Mỗi dòng bị kéo ghi eloReset { key: to, elo: Elo cũ, at } (để hoàn tác, và chạy lại cùng kỳ không kéo lần hai).
// Trả MỌI dòng đã kéo của kỳ này (mới + lần chạy trước) để Worker ghi nhật ký D1 (INSERT OR IGNORE, chạy lại vẫn đủ).
// I/O mỗi tuần: đọc trận / ván trong kỳ + dòng thống kê Elo > 1000 (≤ ~30 / game), ghi ≤ số người không chơi (≤ ~60 dòng).
async function idleRows(ctx, c, game, from, to) {
  const act = await activeIn(ctx, game, from, to);
  const docs = await ctx.db.query(c.table).withIndex(c.idx, (q) => q.gt(c.f, c.base)).take(1000);
  const keyed = (await ctx.db.query(c.table).withIndex(c.idx, (q) => q.eq(c.f, c.base)).take(1000)).filter((d) => d.eloReset?.key === to); // đã kéo ở lần chạy trước
  const rows = [...docs, ...keyed].map((d) => ({ _id: d._id, email: d.email, name: d.name, elo: d[c.f], eloReset: d.eloReset }));
  return idlePlan(rows, act, to, c.base);
}
const RESET = { fight: { table: 'fightStats', idx: 'by_pvpElo', f: 'pvpElo', base: FIGHT_BASE }, splendor: { table: 'splendorStats', idx: 'by_elo', f: 'elo', base: GEM_BASE } };
export const resetIdle = internalMutation({
  args: { from: v.number(), to: v.number() },
  handler: async (ctx, { from, to }) => {
    const p = periodEnding(lastClose(to)), bf = from === BACKFILL.from && to === BACKFILL.to; // chỉ kỳ thật (đúng mốc chốt, hoặc kỳ chốt bù) và đã kết thúc
    if (!bf && (p.to !== to || p.from !== from)) throw new ConvexError('Kỳ không hợp lệ');
    if (to > Date.now()) throw new ConvexError('Kỳ chưa kết thúc');
    const out = [], now = Date.now();
    for (const [game, c] of Object.entries(RESET)) {
      const { todo, done } = await idleRows(ctx, c, game, from, to);
      for (const r of todo) await ctx.db.patch(r._id, { [c.f]: c.base, eloReset: { key: to, elo: r.elo, at: now } });
      for (const r of todo) out.push({ game, email: r.email, name: r.name, old: Math.round(r.elo), base: c.base });
      for (const r of done) out.push({ game, email: r.email, name: r.name, old: Math.round(r.eloReset.elo), base: c.base });
    }
    return out;
  },
});

// Hoàn tác tay (vận hành: `npx convex run top3:undoReset '{"key": <to của kỳ>}'`, thêm --prod cho prod): trả Elo cũ cho dòng bị kéo ở kỳ `key`
// mà Elo vẫn đúng mức cơ bản (chưa chơi lại); dòng đã chơi lại thì bỏ qua, trả trong `skipped` để xử lý tay.
export const undoReset = internalMutation({
  args: { key: v.number() },
  handler: async (ctx, { key }) => {
    const restored = [], skipped = [];
    for (const [game, c] of Object.entries(RESET)) {
      for (const d of await ctx.db.query(c.table).withIndex(c.idx).take(2000)) {
        if (d.eloReset?.key !== key) continue;
        if (d[c.f] === c.base) { await ctx.db.patch(d._id, { [c.f]: d.eloReset.elo, eloReset: undefined }); restored.push({ game, email: d.email, elo: d.eloReset.elo }); }
        else skipped.push({ game, email: d.email, now: d[c.f], old: d.eloReset.elo });
      }
    }
    return { restored, skipped };
  },
});

// DRY-RUN (vận hành: `npx convex run --prod top3:dryRun '{}'`, không ghi gì): kỳ mặc định = kỳ chốt bù 23/10 07:00 → 30/10 07:00.
// Kỳ 05/11 (trao bù cờ): `npx convex run --prod top3:dryRun '{"from":1793318400000,"to":1793887200000}'`.
// Trả bảng 10 dòng đầu mỗi game (có email, chỉ người chạy lệnh thấy) + ai sẽ bị kéo Elo về cơ bản (Elo cũ). Luật trao (Worker rankGame):
// top 1 / 2 / 3 = 150 / 100 / 50 🪷, hạng r chỉ trao khi số người trong bảng ≥ max(2, r), trần 300 / người; người chưa có ví Vườn Pet thì không ghi.
export const dryRun = internalQuery({
  args: { from: v.optional(v.number()), to: v.optional(v.number()) },
  handler: async (ctx, a) => {
    const from = a.from ?? BACKFILL.from, to = a.to ?? BACKFILL.to, boards = {}, resets = [];
    for (const g of GAMES) boards[g] = (await weekBoard(ctx, g, from, to)).slice(0, 10).map((r, i) => ({ rank: i + 1, name: r.name, email: r.email, score: r.wins, played: r.played, lastAt: r.firstAt ? new Date(r.firstAt + 7 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ') : '' }));
    for (const [g, list] of Object.entries(await coBoard(ctx, from, to))) boards[`co_${g}`] = list; // cờ: ai đủ tư cách danh hiệu tuần (Elo, số ván / đối thủ trong kỳ)
    for (const [game, c] of Object.entries(RESET)) {
      const { todo, done } = await idleRows(ctx, c, game, from, to);
      for (const r of todo) resets.push({ game, name: r.name, email: r.email, old: Math.round(r.elo), base: c.base });
      for (const r of done) resets.push({ game, name: r.name, email: r.email, old: Math.round(r.eloReset.elo), base: c.base, already: true });
    }
    return { from: new Date(from + 7 * 3_600_000).toISOString().slice(0, 16), to: new Date(to + 7 * 3_600_000).toISOString().slice(0, 16), boards, resets };
  },
});
