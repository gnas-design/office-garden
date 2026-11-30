// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Elo cờ đảo am (cờ vua / cờ tướng / caro 5): đề xuất vận hành, "tính elo luôn".
// Ván chạy trên máy người chơi (chơi với máy) hoặc hai máy cùng chạy luật qua relay kiểu tin `co` (chơi với người); máy chủ chỉ nhận kết quả.
// - Elo riêng từng trò × loại: bảng `scores`, game `co:<vua|tuong|caro>:<p|m>` (người / máy), score = Elo, thêm trường optional g / w / dr / dd / md.
// - Chơi với người: CẢ HAI bên cùng báo (mẫu fight:pvpResult), khớp mới tính; một bên không báo thì người thắng xin xử thắng sau 10 phút (pvpClaim).
// - Luật thuần + hằng số: convex/lib/coelo.js (K 32 → 20 sau 10 ván, ván ngắn không tính). "elo + full, ko limit": KHÔNG còn trần số ván
//   (cặp 3 ván / 24 giờ, máy 20 ván / ngày) và trần ±150 Elo / ngày; giữ chặn báo dồn, hai bên phải khớp, 1 lần ghi / ván / người.
// - 🎱 Lô tô (05/11): lotoResult, Elo `co:loto:p` cùng bảng scores / coMatches (không thêm bảng); vé + dãy bốc kiểm lại bằng src/den/loto/rules.js.
// Tên / email luôn lấy từ phiên (requireUser), không tin client. Mỗi người ghi tối đa 1 lần mỗi ván.
// TẮT NHANH không cần deploy: `npx convex env set CO_ELO_OFF 1 --prod` → 4 hàm trả { off: true } ngay dòng đầu (trước requireUser), không đọc / ghi;
// client vẫn chơi được, chỉ không tính Elo. Mở lại: `npx convex env remove CO_ELO_OFF --prod`.
import { query, mutation } from './_generated/server';
import { v, ConvexError } from 'convex/values';
import { requireUser } from './auth.js';
import { vnDay } from './lib/gymcore.js';
import { rollDay } from './lib/questcore.js';
import { CO_GAMES, BOT_ELO, PVP_GAP_MS, BOT_GAP_MS, CLAIM_MS, CLAIM_DAY_MAX, WHY, CLAIM_WHY, RES, gameKey, short, eloOf, eloStep, pairOk, badArgs, LOTO, LOTO_K, LOTO_MAX_PS, LOTO_MIN_K, LOTO_GAP_MS, lotoX } from './lib/coelo.js';
import { isKinh, N as LOTO_N } from '../src/den/loto/rules.js';

export const eloOff = () => { const x = String(process.env.CO_ELO_OFF ?? '').trim().toLowerCase(); return !!x && x !== '0' && x !== 'false' && x !== 'off'; };
// Như foldName của lib/team.js (users.nameKey); chép một dòng để file này không kéo team.config.json (test node nạp thẳng được).
const foldName = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]/g, '');
const MID_RE = /^[a-z0-9]{6,24}$/, TOP_N = 10, DAY_MS = 24 * 3600e3;
const rowOf = (ctx, key, email) => ctx.db.query('scores').withIndex('by_game_email', (q) => q.eq('game', key).eq('email', email)).unique();
async function save(ctx, row, key, email, name, step, now, extra = {}) {
  const doc = { name, score: step.score, g: step.g, w: step.w, dr: step.dr, dd: step.dd, day: step.day, updatedAt: now, ...extra };
  if (step.w > (row?.w ?? 0)) Object.assign(doc, rollDay(row, 'wDay', 'wPrev', step.day)); // giữ ngày thắng trước đó (wPrev). 📋 nhiệm vụ hằng ngày #6 (convex/quest.js): ngày VN của ván thắng gần nhất, cùng lần ghi
  if (row) await ctx.db.patch(row._id, doc); else await ctx.db.insert('scores', { game: key, email, ...doc });
}
const round = (x) => Math.round(x);
// Tính + ghi Elo cho ván người đã khớp (a = người báo trước, kết quả theo phía a). Trả delta / Elo mới của cả hai.
async function settle(ctx, game, a, aName, b, bName, aRes, now) {
  const key = gameKey(game, 'p'), day = vnDay(now), rowA = await rowOf(ctx, key, a), rowB = await rowOf(ctx, key, b);
  const sA = RES[aRes], stA = eloStep(rowA, eloOf(rowB), sA, day), stB = eloStep(rowB, eloOf(rowA), 1 - sA, day);
  await save(ctx, rowA, key, a, aName, stA, now);
  await save(ctx, rowB, key, b, bName, stB, now);
  return { da: round(stA.delta), db: round(stB.delta), ea: round(stA.score), eb: round(stB.score) };
}
const mineOut = (r, email) => (r.pending ? { pending: true } : r.disputed ? { disputed: true } : r.capped ? { capped: true, delta: 0 }
  : r.a === email ? { delta: r.da ?? 0, elo: r.ea } : { delta: r.db ?? 0, elo: r.eb });

// Ván với máy: client gọi MỘT lần khi ván kết thúc, chỉ khi ván "sạch" (không đi lại / gợi ý) và đủ số nước (client tự bỏ ván không tính, máy chủ kiểm lại).
export async function botResultHandler(ctx, { token, game, lv, res, n, ms, clean }) {
  if (eloOff()) return { off: true };
  const user = await requireUser(ctx, token);
  const bad = badArgs({ game, res, n, ms }); if (bad) throw new ConvexError(bad);
  if (!(lv in BOT_ELO)) throw new ConvexError('Mức máy không hợp lệ');
  if (clean !== true) return { unrated: 'undo' };
  if (short(game, n)) return { unrated: 'short' };
  const key = gameKey(game, 'm'), row = await rowOf(ctx, key, user.email), now = Date.now(), day = vnDay(now);
  if (row && now - row.updatedAt < BOT_GAP_MS) throw new ConvexError('Báo kết quả quá dồn');
  const md0 = row && row.day === day ? row.md || 0 : 0; // md = số ván máy hôm nay (chỉ để hiện, không còn trần 20 ván từ 05/11)
  const st = eloStep(row, BOT_ELO[lv], RES[res], day);
  await save(ctx, row, key, user.email, user.name, st, now, { md: md0 + 1 });
  return { delta: round(st.delta), elo: round(st.score), g: st.g };
}

// Ván với người: CẢ HAI bên báo (mid = mã ván do người mời tạo, opp = tên đối thủ, res theo phía người gọi). Người báo trước: ghi dòng chờ.
// Người báo sau (đúng tên đối thủ đã khai, khai lại đúng tên người báo trước, cùng trò): khớp kết quả (thắng / thua, hoặc cả hai hoà) và số nước lệch ≤ 1
// thì tính Elo cả hai; lệch thì bỏ ván (disputed). Gọi lại cùng mid: trả kết quả đã có, không ghi.
export async function pvpResultHandler(ctx, { token, mid, game, opp, res, n, why, ms }) {
  if (eloOff()) return { off: true };
  const user = await requireUser(ctx, token);
  const bad = badArgs({ game, res, n, ms }); if (bad) throw new ConvexError(bad);
  if (typeof mid !== 'string' || !MID_RE.test(mid) || typeof opp !== 'string' || !opp || opp.length > 80 || opp === user.name || !WHY.includes(why)) throw new ConvexError('Ván không hợp lệ');
  if (short(game, n)) return { unrated: 'short' };
  const rows = await ctx.db.query('coMatches').withIndex('by_mid', (q) => q.eq('mid', mid)).take(8);
  const mine = rows.find((r) => r.a === user.email || r.b === user.email);
  if (mine) return mineOut(mine, user.email);
  const now = Date.now(), first = rows.find((r) => r.pending && r.game === game && r.bName === user.name && r.aName === opp);
  if (!first) {
    const last = await ctx.db.query('coMatches').withIndex('by_a', (q) => q.eq('a', user.email)).order('desc').first();
    if (last && now - last.at < PVP_GAP_MS) throw new ConvexError('Báo kết quả quá dồn');
    await ctx.db.insert('coMatches', { mid, game, a: user.email, aName: user.name, bName: opp, aRes: res, n, why, at: now, pending: true });
    return { pending: true };
  }
  if (!pairOk(first.aRes, res) || Math.abs(first.n - n) > 1) { await ctx.db.patch(first._id, { b: user.email, pending: false, disputed: true }); return { disputed: true }; }
  const s = await settle(ctx, game, first.a, first.aName, user.email, user.name, first.aRes, now);
  await ctx.db.patch(first._id, { b: user.email, pending: false, res: first.aRes, da: s.da, db: s.db, ea: s.ea, eb: s.eb });
  return { delta: s.db, elo: s.eb };
}

// Đối thủ không báo (thua rồi tắt máy / rớt mạng): người thắng xin xử thắng sau CLAIM_MS kể từ lần báo của mình. Chỉ nhận ván mình báo THẮNG vì đối thủ
// chịu thua / hết giờ / rời bàn, chưa ai báo ngược; đối thủ phải là tài khoản có thật (tra users theo tên); tối đa CLAIM_DAY_MAX lần / 24 giờ / người.
// Chỉ cộng Elo người xin; Elo / số ván của đối thủ KHÔNG đổi.
export async function pvpClaimHandler(ctx, { token, mid }) {
  if (eloOff()) return { off: true };
  const user = await requireUser(ctx, token);
  if (typeof mid !== 'string' || !MID_RE.test(mid)) throw new ConvexError('Ván không hợp lệ');
  const rows = await ctx.db.query('coMatches').withIndex('by_mid', (q) => q.eq('mid', mid)).take(8);
  const mine = rows.find((r) => r.a === user.email);
  if (!mine) throw new ConvexError('Không có ván chờ');
  if (!mine.pending) return mineOut(mine, user.email);
  if (rows.length > 1 || mine.aRes !== 'w' || !CLAIM_WHY.includes(mine.why)) throw new ConvexError('Ván này không xin xử thắng được');
  const now = Date.now();
  if (now - mine.at < CLAIM_MS) return { wait: CLAIM_MS - (now - mine.at) };
  const recent = await ctx.db.query('coMatches').withIndex('by_a', (q) => q.eq('a', user.email).gt('at', now - DAY_MS)).take(200);
  if (recent.filter((r) => r.claimed).length >= CLAIM_DAY_MAX) throw new ConvexError('Hôm nay đã xin xử thắng đủ lần');
  const opp = (await ctx.db.query('users').withIndex('by_nameKey', (q) => q.eq('nameKey', foldName(mine.bName))).take(5)).find((u) => u.name === mine.bName);
  if (!opp || opp.email === user.email) { await ctx.db.patch(mine._id, { pending: false, disputed: true }); return { disputed: true }; }
  // CHỈ ghi phía người xin (đối thủ vắng không bị trừ Elo), để không ai bịa ván làm tụt Elo đồng nghiệp.
  const key = gameKey(mine.game, 'p'), rowA = await rowOf(ctx, key, user.email), rowB = await rowOf(ctx, key, opp.email), st = eloStep(rowA, eloOf(rowB), 1, vnDay(now));
  await save(ctx, rowA, key, user.email, user.name, st, now);
  await ctx.db.patch(mine._id, { b: opp.email, pending: false, claimed: true, res: 'w', da: round(st.delta), db: 0, ea: round(st.score) });
  return { delta: round(st.delta), elo: round(st.score), claimed: true };
}

// Bảng xếp hạng: MỘT truy vấn trả 7 bảng top 10 (3 trò × người / máy + lô tô người; chỉ người có ≥ 1 ván tính Elo) + Elo của chính mình.
// Client gọi client.query (không onUpdate) ≤ 1 lần / 10 phút, có cache. Không trả email.
export async function topHandler(ctx, { token }) {
  if (eloOff()) return { off: true };
  const user = await requireUser(ctx, token);
  const lists = {}, me = {};
  for (const [game, kind] of [...CO_GAMES.flatMap((g) => [[g, 'p'], [g, 'm']]), [LOTO, 'p']]) { // + 🎱 lô tô (chỉ bảng người)
    const key = gameKey(game, kind), rows = await ctx.db.query('scores').withIndex('by_game_score', (q) => q.eq('game', key)).order('desc').take(TOP_N + 4);
    lists[`${game}:${kind}`] = rows.filter((r) => r.g > 0).slice(0, TOP_N).map((r) => ({ name: r.name, elo: round(r.score), g: r.g, w: r.w || 0, dr: r.dr || 0 }));
    const mine = await rowOf(ctx, key, user.email);
    if (mine?.g > 0) me[`${game}:${kind}`] = { elo: round(mine.score), g: mine.g, w: mine.w || 0, dr: mine.dr || 0, dd: mine.day === vnDay(Date.now()) ? round(mine.dd || 0) : 0, md: mine.day === vnDay(Date.now()) ? mine.md || 0 : 0 };
  }
  return { lists, me };
}

// 🎱 Lô tô: NGƯỜI THUA tự báo phần mình MỘT lần mỗi ván (người kinh không gọi). sd = seed ván, w = tên người kinh, v / r = vé / hàng kinh,
// k = số đã hô lúc kinh, ps = tên người chơi ván đó (≥ 2, gồm mình và người kinh). Máy chủ kiểm lại kinh bằng rules.js (vé + dãy bốc sinh từ seed),
// tra email người kinh theo tên (users), rồi chốt cặp (mình, người kinh): mình −x, người kinh +x (coelo lotoX). Mình không bịa được người thua khác,
// nên không ai hạ Elo đồng nghiệp được; người kinh chỉ được cộng khi có người thua thật xác nhận. Mã ván 'lt' + seed (base 36).
export async function lotoResultHandler(ctx, { token, sd, w, v: ve, r, k, ps }) {
  if (eloOff()) return { off: true };
  const user = await requireUser(ctx, token);
  if (!Number.isInteger(sd) || sd < 0 || sd > 2 ** 32 || !Number.isInteger(k) || k < LOTO_MIN_K || k > LOTO_N) throw new ConvexError('Ván không hợp lệ');
  if (!Array.isArray(ps) || ps.length < 2 || ps.length > LOTO_MAX_PS || ps.some((x) => typeof x !== 'string' || !x || x.length > 80) || new Set(ps).size !== ps.length) throw new ConvexError('Danh sách người chơi không hợp lệ');
  if (typeof w !== 'string' || w === user.name || !ps.includes(w) || !ps.includes(user.name)) throw new ConvexError('Người chơi không hợp lệ');
  if (!isKinh(sd, w, ve, r, k)) return { unrated: 'kinh' }; // vé / hàng không kinh thật: không ghi
  const mid = `lt${sd.toString(36)}`, rows = await ctx.db.query('coMatches').withIndex('by_mid', (q) => q.eq('mid', mid)).take(LOTO_MAX_PS + 8);
  const mine = rows.find((x) => x.a === user.email); if (mine) return mineOut(mine, user.email);
  const now = Date.now(), last = await ctx.db.query('coMatches').withIndex('by_a', (q) => q.eq('a', user.email)).order('desc').first();
  if (last && now - last.at < LOTO_GAP_MS) throw new ConvexError('Báo kết quả quá dồn');
  const win = (await ctx.db.query('users').withIndex('by_nameKey', (q) => q.eq('nameKey', foldName(w))).take(5)).find((u) => u.name === w);
  if (!win || win.email === user.email) return { unrated: 'who' };
  const key = gameKey(LOTO, 'p'), day = vnDay(now), rowL = await rowOf(ctx, key, user.email), rowW = await rowOf(ctx, key, win.email);
  const eL = eloOf(rowL), eW = eloOf(rowW), x = lotoX(eL, eW, ps.length), firstW = !rows.some((m) => m.b === win.email); // người thua đầu tiên báo: người kinh +1 ván / +1 thắng
  const dd = (row) => (row && row.day === day ? row.dd || 0 : 0);
  const stL = { score: eL - x, g: (rowL?.g || 0) + 1, w: rowL?.w || 0, dr: 0, dd: dd(rowL) - x, day };
  const stW = { score: eW + x, g: (rowW?.g || 0) + (firstW ? 1 : 0), w: (rowW?.w || 0) + (firstW ? 1 : 0), dr: 0, dd: dd(rowW) + x, day };
  await save(ctx, rowL, key, user.email, user.name, stL, now);
  await save(ctx, rowW, key, win.email, win.name, stW, now);
  await ctx.db.insert('coMatches', { mid, game: LOTO, a: user.email, aName: user.name, bName: w, b: win.email, aRes: 'l', res: 'l', n: k, why: 'kinh', at: now, pending: false, da: round(-x), db: round(x), ea: round(stL.score), eb: round(stW.score) });
  return { delta: round(-x), elo: round(stL.score), w, dw: round(x), k: LOTO_K };
}

const RES_V = v.union(v.literal('w'), v.literal('d'), v.literal('l'));
export const botResult = mutation({ args: { token: v.string(), game: v.string(), lv: v.string(), res: RES_V, n: v.number(), ms: v.number(), clean: v.boolean() }, handler: botResultHandler });
export const pvpResult = mutation({ args: { token: v.string(), mid: v.string(), game: v.string(), opp: v.string(), res: RES_V, n: v.number(), why: v.string(), ms: v.number() }, handler: pvpResultHandler });
export const pvpClaim = mutation({ args: { token: v.string(), mid: v.string() }, handler: pvpClaimHandler });
export const lotoResult = mutation({ args: { token: v.string(), sd: v.number(), w: v.string(), v: v.number(), r: v.number(), k: v.number(), ps: v.array(v.string()) }, handler: lotoResultHandler });
export const top = query({ args: { token: v.string() }, handler: topHandler });
