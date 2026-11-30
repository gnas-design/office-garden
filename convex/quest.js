// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📋 Nhiệm vụ hằng ngày, phần việc C.
// Chỉ ĐỌC bảng sẵn có, không bảng mới, không ghi. Đếm cho MỘT email trong MỘT ngày VN, trả danh sách id việc C đã xong (không trả dữ liệu người khác):
//   #2 / #3 Võ đài (fightStats.playDay / winDay) · #4 / #5 Splendor (splendorGames by_at) · #6 cờ vua / tướng / caro thắng (scores co:*.wDay)
//   #7 Gym (scores 'gym'.day) · #10 Photobooth (photos by_at) · #25 chat chữ / cảm xúc, #26 ôm (chat by_creation_time) · #30 cảm ơn Thầy (thayThanks.day).
// - quest:mine (máy khách, chỉ khi mở bảng nhiệm vụ, không subscribe; máy cache 60 s): người gọi lấy từ phiên.
// - HTTP POST /quest/check (convex/http.js, Worker pet gọi khi nhận thưởng, khoá TOP3_SECRET): internal checkFor.
import { query, internalQuery } from './_generated/server';
import { v } from 'convex/values';
import { requireUser } from './auth.js';
import { vnDay, dayStr, dayOfStr } from './lib/gymcore.js';
import { doneFor } from './lib/questcore.js';

// Máy khách: việc C hôm nay của chính mình. Ngày luôn do máy chủ tính (bỏ qua ngày máy gửi).
export const mine = query({
  args: { token: v.string(), prev: v.optional(v.boolean()) },
  handler: async (ctx, { token, prev }) => {
    const now = Date.now(), user = await requireUser(ctx, token), d = vnDay(now);
    const out = { day: dayStr(d), done: await doneFor(ctx, user.email, user.name, d) };
    // prev: thêm hôm qua khi còn trước 12:00 VN (nhận bù). Máy chỉ xin khi Worker báo hôm qua đã đủ việc W và chưa nhận.
    if (prev && new Date(now + 7 * 3_600_000).getUTCHours() < 12) out.prev = { day: dayStr(d - 1), done: await doneFor(ctx, user.email, user.name, d - 1) };
    return out;
  },
});

// Worker pet (HTTP /quest/check): email + ngày 'YYYY-MM-DD' (chỉ hôm nay hoặc hôm qua giờ VN, để nhận sát 00:00 không lệch). Tên lấy từ phiên / tài khoản.
export const checkFor = internalQuery({
  args: { email: v.string(), day: v.string() },
  handler: async (ctx, { email, day }) => {
    const d = dayOfStr(day), today = vnDay(Date.now());
    if (!Number.isFinite(d) || d > today || d < today - 1) return null;
    const s = await ctx.db.query('sessions').withIndex('by_email', (q) => q.eq('email', email)).first();
    const name = s?.name || (await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', email)).unique())?.name || '';
    return { day, done: await doneFor(ctx, email, name, d) };
  },
});
