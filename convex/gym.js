// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Gym có giáo án: streak / điểm thể lực / ❄️ đóng băng lưu ở `scores` dòng game 'gym'
// (score = kỷ lục streak, thêm 4 trường tuỳ chọn day / streak / fit / freeze); hướng tập + nấc + danh hiệu ở users.avatar.gym (chuỗi 5 ký tự,
// chỉ ghi khi chuỗi đổi, vì mỗi lần đổi avatar làm people:profiles chạy lại ở mọi tab). Giáo án, lượt thử, sao, % thanh ở localStorage máy khách.
// Ngân sách: checkin ≤ 1 ghi / người / ngày (ngày VN do máy chủ tính, không nhận ngày từ máy khách); setTrack ≤ 3 lần / người / ngày;
// card là query đọc 2 dòng, máy khách gọi một lần rồi cache 5 phút. Không có gì thời gian thực, 0 tin relay.
import { query, mutation, internalMutation } from './_generated/server';
import { v, ConvexError } from 'convex/values';
import { requireUser, requireFullUser } from './auth.js';
import { teamMemberByName, normEmail, foldName } from './lib/team.js';
import { vnDay, applyCheckin, viewStreak, tierOf, streakTierOf, gymStr, parseGym, TRACKS, bossKey, bossApply, bossView, bossTitlesOf, bossMaxFor } from './lib/gymcore.js';

export const TRACK_MAX_PER_DAY = 3;
const gymRow = (ctx, email) => ctx.db.query('scores').withIndex('by_game_email', (q) => q.eq('game', 'gym').eq('email', email)).unique();

// Chuỗi avatar.gym mới. keep (Giữ dáng như cũ) thì người khác thấy nấc 0. Cờ không gửi (undefined) thì giữ như chuỗi cũ.
function nextGym(cur, { fit, streak, weekFull, legDay, keep, track }) {
  const old = parseGym(cur);
  return gymStr({ track: track ?? old?.track ?? 'b', tier: keep ? 0 : tierOf(fit), streakTier: streakTierOf(streak), weekFull: weekFull ?? old?.weekFull, legDay: legDay ?? old?.legDay });
}
// Nhớ "Giữ dáng" qua nhiều máy mà không thêm trường: chuỗi đang ghi nấc 0 trong khi điểm thể lực đã ≥ nấc 1 nghĩa là đang bật.
// Lúc điểm còn ở nấc 0 thì chỉ máy khách nhớ (localStorage) và gửi kèm keepShape.
const keepFrom = (cur, fit) => { const old = parseGym(cur); return !!old && old.tier === 0 && tierOf(fit) > 0; };

// Gọi đúng một lần mỗi ngày khi thanh ⚡ chạm 60 % (src/gym/state.js). Gọi lại trong ngày: chỉ đọc phiên + 1 dòng, không ghi.
// prevFull: ngày checkin trước đạt 100 % (1 điểm thể lực cho ngày đó). weekFull / legDay: cờ danh hiệu máy khách tự tính (game vui).
// keepShape: máy khách đang bật "Giữ dáng như cũ" (không gửi = suy từ chuỗi cũ).
export const checkin = mutation({
  args: { token: v.string(), prevFull: v.optional(v.boolean()), weekFull: v.optional(v.boolean()), legDay: v.optional(v.boolean()), keepShape: v.optional(v.boolean()) },
  handler: async (ctx, { token, prevFull, weekFull, legDay, keepShape }) => {
    const who = await requireUser(ctx, token);
    const now = Date.now(), today = vnDay(now);
    const row = await gymRow(ctx, who.email);
    const r = applyCheckin(row, today, { prevFull: !!prevFull }), prevFit = row?.fit ?? 0; // nhớ trước khi patch
    if (r.already) return { already: true, day: today, streak: row?.streak ?? 0, best: row?.score ?? 0, fit: row?.fit ?? 0, freeze: row?.freeze ?? 0, tier: tierOf(row?.fit ?? 0), frozen: [] };
    const doc = { day: r.day, streak: r.streak, fit: r.fit, freeze: r.freeze, score: r.best, updatedAt: now, name: who.name };
    if (row) await ctx.db.patch(row._id, doc);
    else await ctx.db.insert('scores', { game: 'gym', email: who.email, ...doc });
    // avatar chỉ ghi khi chuỗi đổi (~2–4 lần / người / tháng).
    const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', who.email)).unique();
    if (!user) return { already: false, day: r.day, streak: r.streak, best: r.best, fit: r.fit, freeze: r.freeze, tier: tierOf(r.fit), frozen: r.frozen, broke: r.broke };
    const cur = user.avatar?.gym;
    const keep = keepShape ?? keepFrom(cur, prevFit);
    const gym = nextGym(cur, { fit: r.fit, streak: r.streak, weekFull, legDay, keep });
    if (gym !== cur) await ctx.db.patch(user._id, { avatar: { ...(user.avatar ?? {}), gym } });
    return { already: false, day: r.day, streak: r.streak, best: r.best, fit: r.fit, freeze: r.freeze, tier: tierOf(r.fit), frozen: r.frozen, broke: r.broke, gym };
  },
});

// Đổi hướng tập / bật tắt "Giữ dáng như cũ". Chuỗi không đổi thì không ghi, không tính lượt. Tối đa TRACK_MAX_PER_DAY lần đổi / ngày VN
// (đếm ở authLimits khoá 'gym:track:<email>', cùng kiểu bộ đếm với đăng nhập; không thêm bảng).
export const setTrack = mutation({
  args: { token: v.string(), track: v.string(), keepShape: v.boolean() },
  handler: async (ctx, { token, track, keepShape }) => {
    if (!TRACKS.includes(track)) throw new ConvexError('Hướng tập không hợp lệ');
    const user = await requireFullUser(ctx, token);
    const now = Date.now(), today = vnDay(now);
    const row = await gymRow(ctx, user.email);
    const { fit, streak } = viewStreak(row, today);
    const cur = user.avatar?.gym;
    const gym = nextGym(cur, { fit, streak, keep: keepShape, track });
    if (gym === cur) return { gym, changed: false };
    const key = `gym:track:${user.email}`, dayStart = today * 86400e3 - 7 * 3600e3;
    const lim = await ctx.db.query('authLimits').withIndex('by_key', (q) => q.eq('key', key)).unique();
    const n = lim && lim.since === dayStart ? lim.n : 0;
    if (n >= TRACK_MAX_PER_DAY) throw new ConvexError('Hôm nay đổi hướng tập đủ 3 lần rồi, mai đổi tiếp nhé');
    if (lim) await ctx.db.patch(lim._id, { n: n + 1, since: dayStart }); else await ctx.db.insert('authLimits', { key, n: 1, since: dayStart });
    await ctx.db.patch(user._id, { avatar: { ...(user.avatar ?? {}), gym } });
    return { gym, changed: true, left: TRACK_MAX_PER_DAY - n - 1 };
  },
});

// Boss tuần riêng (13.7 ý 5, 02/11 sáng) ĐÃ THAY bằng Boss chung (bossHit / bossGet dưới): không ghi gì nữa, máy khách cũ gọi thì nhận từ chối êm.
// Giữ tên hàm để bản app cũ còn mở tab không văng lỗi; 🥊 Hạ Boss giờ do máy chủ tính từ dòng gymBoss (bossTitlesOf), không để máy khách tự khai.
export const boss = mutation({ args: { token: v.string() }, handler: async () => ({ ok: false, reason: 'replaced' }) });

// ---- Boss chung ở góc Yoga (thiết kế gym; lịch T3 + T6 và máu 9000 từ 06/11, 4000 từ 13/11 (gymcore.BOSS_MAX; đợt đã tạo giữ máu đã lưu); luật thuần convex/lib/gymcore.js bossApply / bossView, kiểm scripts/check-gym-boss.mjs) ----
// MỘT dòng gymBoss mỗi đợt (khoá = ngày VN của thứ Ba / thứ Sáu gần nhất, lưu ở trường `week`), cả văn phòng chung một thanh máu. Đợt / giờ do máy chủ tính, máy khách chỉ gửi { token, n, runId }.
// Ngân sách (06/11 vẫn 1 ghi / lượt, máu ×30 chỉ làm nhiều lượt hơn, ~150 ghi / ngày Boss): ghi ≤ 1 lần / lượt / người (cách ≥ 20 s), chỉ cả ngày thứ Ba + thứ Sáu
// đọc: máy khách query một lần khi vào gym ngày Boss (cache 5 phút, không subscribe), ngày khác một lần / lần tải trang để biết Boss đã gục chưa.
// GYM_BOSS_OFF=1 (env): tắt hẳn (bossGet trả { off: true }, bossHit từ chối). GYM_BOSS_MAX: máu Boss luật CŨ (trước mốc BOSS_V2_AT 10/11, 50–5 000, mặc định 300); GYM_BOSS_MAX2: máu luật MỚI (50–50 000, mặc định gymcore.BOSS_MAX = 4000 từ 13/11; có đặt env thì env thắng).
const bossOff = () => process.env.GYM_BOSS_OFF === '1';
const bossRow = (ctx, week) => ctx.db.query('gymBoss').withIndex('by_week', (q) => q.eq('week', week)).unique();
export const bossHit = mutation({
  args: { token: v.string(), n: v.number(), runId: v.string() },
  handler: async (ctx, { token, n, runId }) => {
    if (bossOff()) return { ok: false, reason: 'off', off: true };
    const who = await requireUser(ctx, token); // phiên hết hạn / người bị khoá: từ chối như gym:checkin
    const now = Date.now(), week = bossKey(now), max = bossMaxFor(now, process.env.GYM_BOSS_MAX, process.env.GYM_BOSS_MAX2);
    const row = await bossRow(ctx, week);
    const r = bossApply(row, { email: who.email, name: who.name }, { n, runId, now, max, week });
    let after = row;
    if (r.row) {
      const doc = { week, max: r.row.max, hp: r.row.hp, dmg: r.row.dmg, updatedAt: now, ...(r.row.killedAt ? { killedAt: r.row.killedAt, killer: r.row.killer } : {}) };
      if (row) await ctx.db.patch(row._id, doc); else await ctx.db.insert('gymBoss', doc);
      after = doc;
    }
    return { ok: r.ok, reason: r.reason ?? null, dup: !!r.dup, got: r.got, killed: !!r.killed, ...bossView(after, who.email, now, max) };
  },
});
// Bảng máu + góp sức tuần này. Có token (bảo mật): chỉ người trong team đang đăng nhập đọc được. Không trả email / _id / runId.
export const bossGet = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    if (bossOff()) return { off: true };
    const who = await requireUser(ctx, token);
    const now = Date.now(), week = bossKey(now);
    return bossView(await bossRow(ctx, week), who.email, now, bossMaxFor(now, process.env.GYM_BOSS_MAX, process.env.GYM_BOSS_MAX2));
  },
});
// Chỉ vận hành (npx convex run gym:bossAdmin '{...}'), không public: sửa dòng đợt khi cần (đổi máu / max, gỡ trạng thái gục, xoá dòng).
// week (khoá đợt = ngày VN của T3 / T6) bỏ trống = đợt này. set: chỉ các trường hp / max / killedAt / killer (killedAt null = gỡ gục). remove: xoá dòng đợt đó.
export const bossAdmin = internalMutation({
  args: { week: v.optional(v.number()), set: v.optional(v.object({ hp: v.optional(v.number()), max: v.optional(v.number()), killedAt: v.optional(v.union(v.number(), v.null())), killer: v.optional(v.union(v.string(), v.null())) })), remove: v.optional(v.boolean()) },
  handler: async (ctx, { week, set, remove }) => {
    const wk = week ?? bossKey(Date.now()), row = await bossRow(ctx, wk);
    if (!row) return { ok: false, reason: 'noRow', week: wk };
    if (remove) { await ctx.db.delete(row._id); return { ok: true, removed: true, week: wk }; }
    const p = { updatedAt: Date.now() };
    if (set?.max != null) p.max = Math.max(1, Math.round(set.max));
    if (set?.hp != null) p.hp = Math.max(0, Math.round(set.hp));
    if (set?.killedAt !== undefined) p.killedAt = set.killedAt ?? undefined;
    if (set?.killer !== undefined) p.killer = set.killer ?? undefined;
    await ctx.db.patch(row._id, p);
    return { ok: true, week: wk, hp: p.hp ?? row.hp, max: p.max ?? row.max };
  },
});

// Thẻ gym của một người (theo tên nhân vật): 1 dòng gym (+ users nếu xem người khác). Không trả email. Máy khách query một lần, cache 5 phút, không onUpdate.
// streak / freeze / fit là số "nhìn thấy" hôm nay (đã trừ ngày làm việc bỏ quá ❄️), không ghi.
export const card = query({
  args: { token: v.string(), name: v.string(), day: v.optional(v.number()) },
  handler: async (ctx, { token, name, day }) => {
    const me = await requireUser(ctx, token);
    if (name.length > 64) return null;
    let email = name === me.name ? me.email : null;
    if (!email) { const m = teamMemberByName(name); if (m) email = normEmail(m.match); }
    if (!email) { const u = await ctx.db.query('users').withIndex('by_nameKey', (q) => q.eq('nameKey', foldName(name))).first(); if (u && u.name === name && !u.pendingAt) email = u.email; }
    if (!email) return null;
    const row = await gymRow(ctx, email);
    // day: ngày VN máy khách gửi để cache query theo ngày (Convex không tự chạy lại query khi sang ngày); lệch quá 1 ngày với máy chủ thì bỏ. Chỉ đọc.
    const srv = vnDay(Date.now()), today = Number.isInteger(day) && Math.abs(day - srv) <= 1 ? day : srv, s = viewStreak(row, today);
    // Danh hiệu Boss chung đợt này (giữ tới khi đợt sau xuất hiện) do máy chủ tính từ dòng gymBoss (đọc thêm 1 dòng), chỉ trả khoá crown / last / ko.
    const bossT = bossTitlesOf(await ctx.db.query('gymBoss').withIndex('by_week', (q) => q.eq('week', bossKey(Date.now()))).unique(), email);
    const base = { name, streak: s.streak, freeze: s.freeze, best: row?.score ?? 0, today, boss: bossT.length > 0, bossT };
    if (email === me.email) return { ...base, fit: s.fit, tier: tierOf(s.fit), lastDay: row?.day ?? null, own: true };
    // Người khác: chỉ nấc đang hiển thị trong avatar.gym ("Giữ dáng" → 0), không fit, không lastDay.
    const u = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', email)).unique();
    return { ...base, tier: parseGym(u?.avatar?.gym)?.tier ?? 0, own: false };
  },
});
