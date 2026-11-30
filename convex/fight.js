// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Võ đài: Elo đấu máy (thang 6 bot, mỗi bot một môn võ, Elo bot tăng dần) và Elo đấu người. K = 32, bắt đầu 1000 (như Splendor).
// Kết quả do client gửi (game chạy ở client): bot — người chơi tự báo (giới hạn nhịp báo); đấu
// người — hai bên cùng báo, khớp mới tính, mỗi trận (`mid`) một lần. Đây là game vui trong văn phòng nên chấp nhận tin client.
import { query, mutation } from './_generated/server';
import { v, ConvexError } from 'convex/values';
import { requireUser } from './auth.js';
import { vnDay } from './lib/gymcore.js';
import { rollDay } from './lib/questcore.js';

const K = 32, BOT_START_ELO = 900; // người mới: Elo đấu máy bắt đầu 900 (đấu người vẫn 1000), không đổi Elo đã lưu
export const START_ELO = 1000; // Elo cơ bản đấu người (top3 resetIdle kéo về mức này)
// Elo bot = Elo khớp đo được từ sức thật (27/10): người trung bình (bot lv 0,5, môn ngẫu nhiên) = 1000; lv mỗi bot chỉnh
// để Elo khớp (Bradley–Terry, simMatch với người lv 0,5 / 0,75 / 1 / 1,25 / 1,5) nằm trong ±20 của thang 800 → 1830, làm tròn 10. Khớp BOT_LADDER.
export const BOT_ELO = [800, 860, 930, 980, 1040, 1110, 1170, 1230, 1280, 1350, 1410, 1460, 1510, 1600, 1630, 1700, 1770, 1830];
const expect = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));
// Bot theo Elo đấu máy (khớp pickStage trong src/fight.js): trận đầu (chưa có trận nào) gặp Rocky; sau đó bot có Elo gần nhất,
// cách đều thì bot cao hơn.
function pickStage(elo, games) {
  if (!games) return 0;
  let best = 0;
  for (let i = 1; i < BOT_ELO.length; i++) if (Math.abs(BOT_ELO[i] - elo) <= Math.abs(BOT_ELO[best] - elo)) best = i;
  return best;
}
const blank = (user) => ({ email: user.email, name: user.name, botElo: BOT_START_ELO, botStage: 0, botGames: 0, botWins: 0, pvpElo: START_ELO, pvpGames: 0, pvpWins: 0 });
async function statsOf(ctx, user) {
  return (await ctx.db.query('fightStats').withIndex('by_email', (q) => q.eq('email', user.email)).unique()) || null;
}
async function save(ctx, row, next) {
  const doc = { ...next, updatedAt: Date.now() };
  // 📋 Nhiệm vụ hằng ngày #2 / #3 (convex/quest.js): số trận / trận thắng tăng ⇒ ghi ngày VN vào cùng lần ghi này (không thêm lần ghi).
  const g0 = row ? row.botGames + row.pvpGames : 0, w0 = row ? row.botWins + row.pvpWins : 0;
  // giữ cả ngày trước đó (playPrev / winPrev) để kiểm hôm qua sát 00:00 không mất khi hôm nay đã chơi tiếp.
  const d = vnDay(doc.updatedAt);
  if (doc.botGames + doc.pvpGames > g0) Object.assign(doc, rollDay(row, 'playDay', 'playPrev', d));
  if (doc.botWins + doc.pvpWins > w0) Object.assign(doc, rollDay(row, 'winDay', 'winPrev', d));
  if (row) await ctx.db.patch(row._id, doc); else await ctx.db.insert('fightStats', doc);
  return doc;
}
const pub = (r) => ({ botElo: Math.round(r.botElo), botStage: r.botStage, botGames: r.botGames, botWins: r.botWins, pvpElo: Math.round(r.pvpElo), pvpGames: r.pvpGames, pvpWins: r.pvpWins });

export const me = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const row = await statsOf(ctx, user);
    return pub(row || blank(user));
  },
});

// Bảng xếp hạng: kind 'bot' (Elo đấu máy) hoặc 'pvp' (Elo đấu người), 5 người cao nhất.
export const top = query({
  args: { token: v.string(), kind: v.string() },
  handler: async (ctx, { token, kind }) => {
    await requireUser(ctx, token);
    const idx = kind === 'pvp' ? 'by_pvpElo' : 'by_botElo';
    const rows = await ctx.db.query('fightStats').withIndex(idx).order('desc').take(40);
    return rows.filter((r) => (kind === 'pvp' ? r.pvpGames : r.botGames) > 0).slice(0, 5).map((r) => ({ name: r.name, elo: Math.round(kind === 'pvp' ? r.pvpElo : r.botElo), stage: r.botStage }));
  },
});

// Một trận thật (2 hiệp, mỗi hiệp có 2,1 s mở màn + 2,8 s K.O.) không thể xong dưới các mốc này: báo dồn hơn thì từ chối
// (kết quả do client báo, chặn kiểu gọi lặp từ console để bơm Elo / mở thang).
const BOT_MIN_MS = 20_000, PVP_MIN_MS = 15_000;

// Trận thử thách (gài thua): thắng ≥ CH_STREAK trận liền, đã chơi ≥ CH_MIN_GAMES trận, trận trước không phải thử thách → trận kế
// CH_P là thử thách: bot cao hơn bậc hiện tại +5..+7 (kẹp ở bot cuối; cao hơn < 3 bậc thì không gài). Thua: −CH_LOSS cố định;
// thắng: công thức chuẩn + CH_BONUS. Sau trận thử thách chuỗi thắng về 0, trận kế luôn là bot ngang Elo.
const CH_STREAK = 3, CH_MIN_GAMES = 5, CH_P = 0.6, CH_LOSS = 15, CH_BONUS = 10, NEIGHBOR_P = 0.25;
const clean = (x) => { const y = { ...x }; delete y._id; delete y._creationTime; return y; };
// Elo + đếm trận sau một kết quả đấu máy với bậc `st` (thử thách hay không). Trận đấu máy đầu tiên (botGames = 0, luôn gặp Rocky) là
// "trận làm quen": không tính Elo (Δ = 0), vẫn đếm trận / thắng / bậc.
function applyBot(cur, st, challenge, won, now) {
  const intro = !cur.botGames && !challenge;
  const delta = intro ? 0 : challenge ? (won ? K * (1 - expect(cur.botElo, BOT_ELO[st])) + CH_BONUS : -CH_LOSS) : K * ((won ? 1 : 0) - expect(cur.botElo, BOT_ELO[st]));
  const next = { ...clean(cur), botAt: now, botElo: cur.botElo + delta, botGames: cur.botGames + 1, botWins: cur.botWins + (won ? 1 : 0),
    botStage: won ? Math.max(cur.botStage, Math.min(BOT_ELO.length, st + 1)) : cur.botStage,
    botStreak: challenge ? 0 : won ? (cur.botStreak ?? 0) + 1 : 0, lastChallenge: challenge, pending: undefined };
  return { next, delta, intro };
}

// Server chọn bot cho trận đấu máy kế tiếp (client gọi khi bấm vào trận; client không tự chọn để chống bơm Elo). Trận thử thách đang
// chờ mà chưa có kết quả (bỏ dở) thì tính thua thử thách trước rồi mới chọn trận mới; trận thường bỏ dở thì bỏ qua.
export const botNext = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const user = await requireUser(ctx, token);
    const row = await statsOf(ctx, user);
    let cur = { ...(row || blank(user)), name: user.name };
    const now = Date.now();
    if (cur.pending && now - cur.pending.at < BOT_NEXT_REUSE_MS) return { stage: cur.pending.stage, challenge: cur.pending.challenge, elo: BOT_ELO[cur.pending.stage] }; // V4: gọi dồn thì trả trận chờ, không ghi
    if (cur.pending?.challenge) cur = applyBot(cur, cur.pending.stage, true, false, now).next;
    const base = pickStage(Math.round(cur.botElo), cur.botGames), top = BOT_ELO.length - 1;
    let stage = base, challenge = false;
    if (cur.botGames >= CH_MIN_GAMES && (cur.botStreak ?? 0) >= CH_STREAK && !cur.lastChallenge && Math.random() < CH_P) {
      const st = Math.min(top, base + 5 + Math.floor(Math.random() * 3));
      if (st - base >= 3) { stage = st; challenge = true; }
    }
    if (!challenge && cur.botGames > 0 && !cur.lastChallenge && Math.random() < NEIGHBOR_P) { // đổi gió: bot liền kề ±1 (mép thang thì vào trong)
      const d = Math.random() < 0.5 ? -1 : 1;
      stage = base + d >= 0 && base + d <= top ? base + d : base - d;
    }
    const next = { ...clean(cur), pending: { stage, challenge, at: now } };
    await save(ctx, row, next);
    return { stage, challenge, elo: BOT_ELO[stage] };
  },
});

// Kết quả trận đấu máy: chỉ cho trận server đã chọn (`pending` của botNext, quá PENDING_MAX_MS thì hết hạn); `stage` client gửi phải
// đúng bậc của pending (hai tab không gán kết quả trận này cho trận kia). Báo thắng phải cách lúc chọn bot / lần báo trước ≥ BOT_MIN_MS;
// báo thua (kể cả rời giữa trận) thì không chặn mốc thời gian vì không bơm được Elo. Không còn khoá bậc: botStage giữ trong schema
// (bậc cao nhất từng thắng + 1), không dùng để chặn.
const PENDING_MAX_MS = 2 * 60 * 60 * 1000;
// Bảo mật lần 2 (28/10): V4 gọi botNext lại trong BOT_NEXT_REUSE_MS thì trả trận chờ cũ, không ghi. V1 (trần 30 trận thắng bot tính Elo / ngày)
// và V2 (mỗi cặp tối đa 3 trận đấu người tính Elo / 24 giờ) BỎ từ 05/11 (chủ sản phẩm: "elo phải + full cho các game khi chơi, ko limit"); giữ chặn báo dồn
// (BOT_MIN_MS / PVP_MIN_MS), trận phải do server chọn (pending), đấu người hai bên phải khớp. `capped` luôn false (client cũ vẫn đọc trường này).
const BOT_NEXT_REUSE_MS = 5000;
export const botResult = mutation({
  args: { token: v.string(), won: v.boolean(), stage: v.number() },
  handler: async (ctx, { token, won, stage }) => {
    const user = await requireUser(ctx, token);
    const row = await statsOf(ctx, user), cur = { ...(row || blank(user)), name: user.name };
    const now = Date.now(), pd = cur.pending;
    if (!pd || now - pd.at > PENDING_MAX_MS) throw new ConvexError('Chưa có trận đấu máy');
    if (Math.floor(stage) !== pd.stage) throw new ConvexError('Bot không hợp lệ');
    if (won && (now - pd.at < BOT_MIN_MS || (cur.botAt && now - cur.botAt < BOT_MIN_MS))) throw new ConvexError('Báo kết quả quá dồn');
    const { next, delta, intro } = applyBot(cur, pd.stage, pd.challenge, won, now);
    const doc = await save(ctx, row, next);
    return { ...pub(doc), delta: Math.round(delta), challenge: pd.challenge, intro, capped: false };
  },
});

// Kết quả trận đấu người: CẢ HAI bên cùng báo (`opp` = tên nhân vật đối thủ, `won` = người gọi thắng; bỏ trận giữa chừng thì người
// rời báo thua, người ở lại báo thắng). Báo đầu tạo dòng chờ; người kia (đúng tên đối thủ đã khai, và khai lại đúng tên người báo
// đầu) báo khớp người thắng thì mới cộng / trừ Elo hai bên; không khớp thì bỏ trận đó (`disputed`). Không cần tra bảng `users`
// (email người kia lấy từ chính lời báo của họ), và không ai tự hạ Elo người khác được nếu người đó không xác nhận.
export const pvpResult = mutation({
  args: { token: v.string(), mid: v.string(), opp: v.string(), won: v.boolean() },
  handler: async (ctx, { token, mid, opp, won }) => {
    const user = await requireUser(ctx, token);
    if (!mid || mid.length > 40 || !opp || opp.length > 80 || opp === user.name) throw new ConvexError('Trận không hợp lệ');
    const rows = await ctx.db.query('fightMatches').withIndex('by_mid', (q) => q.eq('mid', mid)).take(64); // V3: dòng chờ chen vào không đẩy dòng thật ra ngoài
    if (rows.some((r) => r.a === user.email || r.b === user.email)) return null; // đã báo trận này
    const now = Date.now(), clean = (x) => { const y = { ...x }; delete y._id; delete y._creationTime; return y; };
    const first = rows.find((r) => r.pending && r.bName === user.name && r.aName === opp);
    if (!first) { // báo trước: chờ người kia xác nhận. Chặn báo dồn bằng chính lần báo trước của mình (không ghi fightStats → fight:top không chạy lại)
      const last = await ctx.db.query('fightMatches').withIndex('by_a', (q) => q.eq('a', user.email)).order('desc').first();
      if (last && now - last.at < PVP_MIN_MS) throw new ConvexError('Báo kết quả quá dồn');
      await ctx.db.insert('fightMatches', { mid, a: user.email, b: '', winner: '', at: now, aName: user.name, bName: opp, aWon: won, pending: true });
      return { pending: true };
    }
    if (first.aWon === won) { // hai bên đều nhận thắng (hoặc đều nhận thua): bỏ trận
      await ctx.db.patch(first._id, { b: user.email, pending: false, disputed: true });
      return null;
    }
    const row = await statsOf(ctx, user);
    const rowA = await ctx.db.query('fightStats').withIndex('by_email', (q) => q.eq('email', first.a)).unique();
    const a = rowA || { ...blank({ email: first.a, name: first.aName }) }, b = row || blank(user);
    const d = K * ((first.aWon ? 1 : 0) - expect(a.pvpElo, b.pvpElo)); // theo phía người báo trước
    await save(ctx, rowA, { ...clean(a), pvpElo: a.pvpElo + d, pvpGames: a.pvpGames + 1, pvpWins: a.pvpWins + (first.aWon ? 1 : 0) });
    await save(ctx, row, { ...clean(b), name: user.name, pvpElo: b.pvpElo - d, pvpGames: b.pvpGames + 1, pvpWins: b.pvpWins + (first.aWon ? 0 : 1) });
    await ctx.db.patch(first._id, { b: user.email, winner: first.aWon ? first.a : user.email, pending: false });
    return { delta: Math.round(-d) };
  },
});
