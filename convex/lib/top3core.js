// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Phần thuần của TOP 3 tuần: kỳ theo giờ VN + bảng một game từ trận / ván. Chỉ import lib thuần coelo.js (test của pet-worker gọi thẳng file này).
// Bản sao lastClose / periodEnding ở pet-worker/src/top3.js: đổi cùng nhau.
import { CO_GAMES, gameKey } from './coelo.js';
export const HOUR = 3_600_000, DAY = 24 * HOUR;
export const MIN_WINS = { fight: 1, splendor: 1, snake2048: 1, photobooth: 1 }; // bỏ ngưỡng ≥ 5 / ≥ 3: chỉ cần chơi ≥ 1 trận / ván trong kỳ (Rắn: có điểm > 0); Worker giữ bản sao cùng số
// Tài khoản test (bảo mật duyệt có điều kiện): không vào top 3. GIỮ KHỚP pet-worker/src/testers.js; gỡ khi QA kiểm xong.
export const TESTERS = new Set(['test@example.com']);
export const isTester = (email) => TESTERS.has(String(email || '').toLowerCase());
// Võ đài (05/11): bỏ trần 3 trận / cặp / ngày (chủ sản phẩm "elo ... ko limit") thì hai người thông đồng bơm được Elo đấu người để ăn thưởng
// Top 3. Elo VẪN tính đủ; chỉ phần XÉT THƯỞNG Top 3 Võ đài cần đấu với ≥ MIN_OPPS_FIGHT đối thủ KHÁC NHAU trong kỳ (trận khớp có tính Elo).
export const MIN_OPPS_FIGHT = 3;
const ROW_LIMIT = 3000; // trần số trận / ván đọc mỗi kỳ (team ~30 người; vượt thì cắt, ghi log)

// Mốc chốt (thứ Năm 14:00 UTC = 21:00 giờ VN) gần nhất ≤ t, và kỳ kết thúc ở mốc đó.
export function lastClose(t) {
  const d = new Date(t), base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 14);
  let c = base - ((d.getUTCDay() - 4 + 7) % 7) * DAY;
  if (c > t) c -= 7 * DAY;
  return c;
}
// CHỐT BÙ kỳ đầu (03:4x): kỳ thứ Sáu 23/10 07:00 → thứ Sáu 30/10 07:00 giờ VN, chốt lúc 07:00 sáng 30/10 bằng dữ liệu hiện tại.
// Rắn kỳ này chưa có weekBest (cột ghi từ bản top3-week) nên dùng kỷ lục mọi thời `score` đạt trong kỳ (`updatedAt` = lúc kỷ lục tăng).
// Bản sao TOP3.backfill ở pet-worker/src/top3.js: đổi cùng nhau.
export const BACKFILL = { from: Date.UTC(2026, 9, 23, 0), to: Date.UTC(2026, 9, 30, 0) };
export const PB_BACKFILL_TO = Date.UTC(2026, 9, 29, 14); // Photobooth kỳ chốt bù: ảnh tới thứ Năm 29/10 21:00 VN
export const periodEnding = (close) => ({ from: close - 6 * DAY - 14 * HOUR, to: close }); // thứ Sáu 07:00 VN → thứ Năm 21:00 VN
// Kỳ "đang chạy" lúc t: kỳ kết thúc ở mốc chốt kế tiếp (trong khe 21:00 → 07:00 thì from > t: chưa có trận nào tính).
export const currentPeriod = (t) => periodEnding(lastClose(t) + 7 * DAY);

// Bảng một game: [{ name, email, wins, played, firstAt }] đã xếp theo cmp (bản cuối)
// - Võ đài / Splendor: `wins` = ELO HIỆN TẠI (Võ đài: Elo đấu người pvpElo; Splendor: elo, làm tròn), Elo thật không reset theo tuần.
//   PHẢI CHƠI ≥ 1 trận / ván TRONG KỲ [from, to) mới vào bảng ("không duy trì = loại": Elo cao mà không chơi trong kỳ thì không xét thưởng,
//   người kế có chơi được thay lên). played = số trận / ván có tính Elo trong kỳ, firstAt = lúc trận / ván cuối trong kỳ = lần cuối Elo đổi.
//   Trận Võ đài tính: đã khớp (winner, b khác rỗng), không pending / disputed / capped. Ván Splendor: ≥ 2 người thật.
// - Rắn Công Sở (snake2048): `wins` = ĐIỂM CAO NHẤT TRONG KỲ (weekBest của dòng `scores`, ghi ở scores:submit, khớp kỳ bằng weekKey = `to`;
//   kỳ mới từ thứ Sáu 07:00 thì weekBest cũ không còn khớp = bảng tự về 0, kỷ lục mọi thời `score` giữ nguyên), played = 1, firstAt = weekAt.
// Tài khoản test bị loại ở mọi game.
export async function weekBoard(ctx, game, from, to) {
  if (game === 'snake2048') {
    const docs = await ctx.db.query('scores').withIndex('by_game_email', (q) => q.eq('game', game)).take(ROW_LIMIT); // mỗi người 1 dòng
    if (to === BACKFILL.to && from === BACKFILL.from) return docs.filter((d) => d.score > 0 && d.updatedAt >= from && d.updatedAt < to && !isTester(d.email)) // chốt bù: kỷ lục đạt trong kỳ
      .map((d) => ({ name: d.name || d.email.split('@')[0], email: d.email, wins: d.score, played: 1, firstAt: d.updatedAt })).sort(cmp);
    return docs.filter((d) => d.weekKey === to && d.weekBest > 0 && !isTester(d.email))
      .map((d) => ({ name: d.name || d.email.split('@')[0], email: d.email, wins: d.weekBest, played: 1, firstAt: d.weekAt || 0 })).sort(cmp);
  }
  if (game === 'photobooth') { // "Xí Xọn": số ảnh Photobooth chụp (đã lưu, bảng photos theo `at`) trong kỳ; chốt bù chỉ tính tới 29/10 21:00
    const end = to === BACKFILL.to && from === BACKFILL.from ? Math.min(to, PB_BACKFILL_TO) : to;
    const docs = await ctx.db.query('photos').withIndex('by_at', (q) => q.gte('at', from).lt('at', end)).take(ROW_LIMIT);
    if (docs.length >= ROW_LIMIT) console.warn(`[top3] photobooth: chạm trần ${ROW_LIMIT} ảnh trong kỳ ${from}-${end}`);
    const by = new Map();
    for (const d of docs) { const r = by.get(d.email) || { name: d.name || d.email.split('@')[0], email: d.email, wins: 0, played: 0, firstAt: 0 }; r.wins++; r.played++; r.firstAt = d.at; r.name = d.name || r.name; by.set(d.email, r); } // docs theo at tăng: firstAt = ảnh cuối = lúc đạt số đó
    return [...by.values()].filter((r) => !isTester(r.email)).sort(cmp);
  }
  const fight = game === 'fight', act = await activeIn(ctx, game, from, to);
  const rows = [];
  for (const [email, a] of act) {
    if (isTester(email) || (fight && a.opps.size < MIN_OPPS_FIGHT)) continue; // Võ đài: < 3 đối thủ khác nhau trong kỳ thì không xét thưởng
    const st = await ctx.db.query(fight ? 'fightStats' : 'splendorStats').withIndex('by_email', (q) => q.eq('email', email)).first(); // ~1 dòng / người chơi trong kỳ
    if (!st) continue;
    rows.push({ name: st.name || email.split('@')[0], email, wins: Math.round(fight ? st.pvpElo : st.elo), played: a.played, firstAt: a.lastAt });
  }
  return rows.sort(cmp);
}
// Gym cả khu (danh hiệu 🏋️ Ông Hoàng Bá Khí; "set điểm hiện tại, ai cao hơn thì lấy"; Worker pet src/week.js trao, KHÔNG 🪷).
// Convex không có nhật ký từng ngày tập; "điểm Gym" = `fit` (điểm thể lực 0–40 của dòng `scores` game 'gym': +1 mỗi ngày tập ≥ 60 %, +1 ngày trước 100 %,
// −1 mỗi ngày làm việc bỏ tập khi hết ❄️; nấc thân hình đọc từ đây). Chỉ xét người có checkin TRONG KỲ (day = ngày VN lần checkin gần nhất
// ∈ [ngày VN của from, ngày VN của to − 1]) để điểm của người đã bỏ tập không đứng mãi; bỏ tài khoản test. Trả [{ name (users.name), email, fit, streak }];
// Worker chọn người fit cao nhất, hoà thì cùng nhận. Đọc: ≤ ~60 dòng scores + 1 users / người, 1 lần / tuần.
export async function gymBoard(ctx, from, to) {
  const d0 = Math.floor((from + 7 * HOUR) / DAY), d1 = Math.floor((to - 1 + 7 * HOUR) / DAY), out = [];
  const docs = await ctx.db.query('scores').withIndex('by_game_email', (q) => q.eq('game', 'gym')).take(ROW_LIMIT);
  for (const d of docs) {
    if (!Number.isFinite(d.day) || d.day < d0 || d.day > d1 || isTester(d.email) || !(d.fit > 0)) continue;
    const u = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', d.email)).first(); // tên khớp thẻ tên
    out.push({ name: u?.name || d.name || d.email.split('@')[0], email: d.email, fit: Math.round(d.fit), streak: d.streak ?? 0 });
  }
  return out;
}
// (05/11): lỗi đọc Gym (dòng hỏng, chỉ mục…) không được làm hỏng bảng 4 game có 🪷 trong cùng POST /top3: lỗi thì [] + log.
export async function gymBoardSafe(ctx, from, to) {
  try { return (await gymBoard(ctx, from, to)).slice(0, 100); } catch (e) { console.error('[top3] gymBoard lỗi', String(e?.message || e)); return []; }
}
// Cờ đảo am (cờ vua / cờ tướng / caro 5; "có danh hiệu là có thưởng"): danh hiệu tuần = top 1 Elo bảng NGƯỜI (dòng scores `co:<trò>:p`, Elo
// hiện tại, không reset, Worker pet src/week.js trao + 150 🪷. Ngưỡng NHẸ (chủ sản phẩm: Elo "không giới hạn số trận"): trong kỳ [from, to có ≥ CO_MIN.played ván
// với người ĐÃ TÍNH Elo (coMatches khớp hoặc xin xử thắng; bỏ chờ / lệch / capped) với ≥ CO_MIN.opps đối thủ khác nhau. Ván xin xử thắng chỉ tính cho người
// xin (Elo đối thủ vắng không đổi). Đọc: coMatches theo chỉ mục _creationTime (at = lúc tạo dòng) ≤ ROW_LIMIT dòng + ≤ 3 × 30 dòng scores + 1 users / người đủ
// tư cách, 1 lần / tuần. Không ghi. Trả { vua: [{ name, email, elo, played, opps }], tuong, caro } (đã xếp Elo giảm dần, ≤ 10 dòng / trò).
export const CO_MIN = { played: 1, opps: 1 }; // đổi ngưỡng ở đây (Worker kiểm lại bằng WEEK.co.min, giữ khớp)
export async function coBoard(ctx, from, to) {
  const docs = await ctx.db.query('coMatches').withIndex('by_creation_time', (q) => q.gte('_creationTime', from - HOUR)).order('desc').take(ROW_LIMIT);
  if (docs.length >= ROW_LIMIT) console.warn(`[top3] co: chạm trần ${ROW_LIMIT} ván trong kỳ ${from}-${to}`);
  const act = new Map(), hit = (g, email, opp) => { const k = `${g}|${email}`, r = act.get(k) || { played: 0, opps: new Set() }; r.played++; if (opp && opp !== email && !isTester(opp)) r.opps.add(opp); act.set(k, r); };
  for (const d of docs) {
    if (!CO_GAMES.includes(d.game) || !(d.at >= from && d.at < to) || d.pending || d.disputed || d.capped || !d.res || !d.b || d.b === d.a) continue;
    hit(d.game, d.a, d.b);
    if (!d.claimed) hit(d.game, d.b, d.a);
  }
  const out = {};
  for (const g of CO_GAMES) {
    const rows = await ctx.db.query('scores').withIndex('by_game_score', (q) => q.eq('game', gameKey(g, 'p'))).order('desc').take(60), list = [];
    for (const r of rows) {
      const a = act.get(`${g}|${r.email}`);
      if (!a || a.played < CO_MIN.played || a.opps.size < CO_MIN.opps || isTester(r.email) || !(r.g > 0) || !Number.isFinite(r.score)) continue;
      const u = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', r.email)).first(); // tên khớp thẻ tên
      list.push({ name: u?.name || r.name || r.email.split('@')[0], email: r.email, elo: Math.round(r.score), played: a.played, opps: a.opps.size });
      if (list.length >= 10) break;
    }
    out[g] = list;
  }
  return out;
}
// Lỗi đọc cờ không được làm hỏng bảng 4 game có 🪷 trong cùng POST /top3 (như gymBoardSafe): lỗi thì {} + log.
export async function coBoardSafe(ctx, from, to) {
  try { return await coBoard(ctx, from, to); } catch (e) { console.error('[top3] coBoard lỗi', String(e?.message || e)); return {}; }
}
// Người chơi trong kỳ [from, to) của Võ đài / Splendor: Map email → { played, lastAt, opps } (lastAt = trận / ván cuối = lần cuối Elo đổi;
// opps = tập email đối thủ khác nhau, chỉ Võ đài dùng để xét thưởng; resetIdle chỉ cần "có chơi" nên người thông đồng vẫn giữ Elo).
// Võ đài: trận đã khớp có tính Elo (winner, b khác rỗng, không pending / disputed / capped). Splendor: ván ≥ 2 người thật.
// Dùng chung cho bảng (weekBoard) và kéo Elo người không chơi (top3:resetIdle).
export async function activeIn(ctx, game, from, to) {
  const fight = game === 'fight';
  const docs = await ctx.db.query(fight ? 'fightMatches' : 'splendorGames').withIndex('by_at', (q) => q.gte('at', from).lt('at', to)).take(ROW_LIMIT);
  if (docs.length >= ROW_LIMIT) console.warn(`[top3] ${game}: chạm trần ${ROW_LIMIT} dòng trong kỳ ${from}-${to}`);
  const act = new Map();
  const hit = (email, at, opp) => { const r = act.get(email) || { played: 0, lastAt: 0, opps: new Set() }; r.played++; r.lastAt = Math.max(r.lastAt, at); if (opp && opp !== email && !isTester(opp)) r.opps.add(opp); act.set(email, r); };
  for (const d of docs) {
    if (fight) { if (d.winner && d.b && !d.pending && !d.disputed && !d.capped) { hit(d.a, d.at, d.b); hit(d.b, d.at, d.a); } }
    else { const ps = (d.players || []).filter((p) => p.email && !p.email.startsWith('bot:')); if (ps.length >= 2) for (const p of ps) hit(p.email, d.at); }
  }
  return act;
}
// Kéo Elo người KHÔNG chơi trong kỳ về Elo cơ bản ("không duy trì = loại", kể cả nghỉ phép). Thuần, test được
// rows = dòng thống kê có Elo > base ({ _id, email, name, elo, eloReset? }), act = activeIn, key = `to` của kỳ vừa chốt.
// Trả { todo: dòng cần ghi, done: dòng đã kéo ở lần chạy trước cùng kỳ (eloReset.key === key; chạy lại không kéo lần hai) }.
// Chỉ kéo XUỐNG (Elo > base); Elo ≤ base giữ nguyên. Tài khoản test không đụng.
export function idlePlan(rows, act, key, base) {
  const todo = [], done = [];
  for (const r of rows) {
    if (isTester(r.email) || act.has(r.email)) continue;
    if (r.eloReset?.key === key) { done.push(r); continue; }
    if (r.elo > base) todo.push(r);
  }
  return { todo, done };
}
// Hoà: Elo / điểm bằng nhau → người ĐẠT mức đó SAU CÙNG đứng trên (firstAt lớn hơn: lần cuối Elo đổi trong kỳ / lúc đạt điểm Rắn
// tụt rồi lên lại đúng mức đó thì tính lần mới nhất) → chơi nhiều hơn → tên.
export const cmp = (x, y) => y.wins - x.wins || y.firstAt - x.firstAt || y.played - x.played || x.name.localeCompare(y.name);

