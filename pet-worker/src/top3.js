// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// TOP 3 các game theo TUẦN (spec mục "Top 3 tuần"). Chốt + trao thứ Năm 21:00 giờ VN bằng cron riêng
// `0 14 * * THU` (UTC). Convex chỉ đọc (HTTP action POST /top3, khoá TOP3_SECRET); ví 🪷 chỉ ghi ở đây, MỘT db.batch mỗi lần chốt.
// Kỳ: thứ Sáu 07:00 → thứ Năm 21:00 giờ VN (= thứ Sáu 00:00 UTC → thứ Năm 14:00 UTC). Bản sao lastClose / periodEnding ở convex/top3.js: đổi cùng nhau.
import { HOUR, DAY, vnDay } from './time.js';
import { isTester } from './testers.js';
import { weekSettle, weekSettleGym, weekSettleCo, weekTitles, leafGold, leafHolder, weekCands, weekRowsRead, KV_NEWER, CO_KEYS, RANKED, fnv1a } from './week.js';
import { TITLE_CAP, capOn, trimGames, planTitles, normKeep, keepDeadline } from './titlecap.js';

export const TOP3_CRON = '0 14 * * THU';
export const TOP3 = {
  bonus: [150, 100, 50], // top 1 / 2 / 3 mỗi game mỗi tuần (đổi hạng 2 từ 90 lên 100)
  min: { fight: 1, splendor: 1, snake2048: 1, photobooth: 1 }, // bỏ ngưỡng ≥ 5 / ≥ 3: Võ đài / Splendor `wins` = Elo hiện tại, Convex chỉ gửi người chơi ≥ 1 trận / ván TRONG KỲ (played = số trận trong kỳ); Rắn: điểm cao nhất trong kỳ > 0
  cap: 300, // trần 🪷 mỗi người mỗi kỳ, GỘP thưởng top 3 (sổ 'top', mọi game) + danh hiệu tuần (sổ 'week' cùng ngày chốt, week.js) —; hốt phân / Nông Trại / nguồn khác không tính
  firstFrom: Date.UTC(2026, 9, 30, 0), // kỳ thường đầu tiên: thứ Sáu 30/10/2026 07:00 VN → thứ Năm 05/11 21:00
  // CHỐT BÙ kỳ đầu (03:4x): thứ Sáu 23/10 07:00 → thứ Sáu 30/10 07:00 VN, chạy lúc 07:00 sáng 30/10 (cron `0 * 30 10 *`: mỗi giờ 07:00 30/10 → 06:00 31/10 VN, lần đầu chạy được thì các lần sau tự bỏ qua), ngày chốt ghi '2026-10-29'.
  // Khớp BACKFILL ở convex/lib/top3core.js.
  backfill: { from: Date.UTC(2026, 9, 23, 0), to: Date.UTC(2026, 9, 30, 0), day: '2026-10-29', cron: '0 * 30 10 *' },
  games: ['fight', 'splendor', 'snake2048', 'photobooth'], // photobooth: `wins` = số ảnh chụp trong kỳ; CHỈ hạng 1 nhận thưởng + danh hiệu
  top1Only: ['photobooth'], // snake2048 = Rắn Công Sở: `wins` = điểm cao nhất trong kỳ, played = 1
  show: 5, // số dòng mỗi game lưu cho cột "Tuần trước"
  // TRAO BÙ Gym kỳ 05/11: route admin cần token phiên admin; thay bằng cron một lần, KHÔNG cần token. Chỉ chạy trong cửa sổ [from, to]
  // (05/11 21:00 → 07/11 21:00 VN); đã trao bằng code có thưởng (kv top3:extra cùng ngày có gymPaidAt) thì bỏ qua, không gọi Convex. Cron thay chỗ cron chốt bù
  // 30/10 (đã xong) trong wrangler.jsonc để không tăng số cron; năm sau cron lặp 5–7/11 thì ngoài cửa sổ ⇒ bỏ qua, 0 câu D1.
  // Cron nới thành '30 * 5-8 11 *' (06/11) để chạy chung TRAO BÙ CỜ kỳ 05/11 (coBackfill, cửa sổ tới 08/11 21:00 VN = 08/11 14:00 UTC); cửa sổ Gym giữ nguyên.
  // 06/11: cron '30 * 5-8 11 *' đã gỡ (trao bù kỳ 05/11 xong) ⇒ top3OnceBackfill không còn cron (còn gọi tay / test được).
  gymBackfill: { close: Date.UTC(2026, 10, 5, 14), to: Date.UTC(2026, 10, 7, 14), day: '2026-11-05', cron: '30 * 5-8 11 *' },
  // (06/11) Không còn cron thứ Sáu: chủ sản phẩm bỏ lưới 12:00 ("ko onl thì chọn mặc định 2 cái hiển thị cho đến khi họ vào"); chỉ chốt 21:00 thứ Năm.
  // TRAO BÙ danh hiệu tuần CỜ kỳ 05/11 (chủ sản phẩm 05–06/11 "có danh hiệu là có thưởng", sửa ngay cho người đang chơi cờ): cùng cron với gymBackfill, KHÔNG cần token.
  // Cửa sổ 05/11 21:00 → 08/11 21:00 VN; đã trao (kv top3:extra cùng ngày có coPaidAt) hoặc kv đã sang kỳ mới thì bỏ qua, không gọi Convex.
  coBackfill: { close: Date.UTC(2026, 10, 5, 14), to: Date.UTC(2026, 10, 8, 14), day: '2026-11-05' },
};
export const TITLES = { // tên / màu danh hiệu "<game> của tuần" (bản 2). Khớp GAMES ở src/top3.js
  fight: { label: '🥊 Minh Chủ Võ Lâm', color: '#ef4444' },
  splendor: { label: '💎 Phú Hộ Đá Quý', color: '#e879f9' },
  snake2048: { label: '🐍 Xà Vương Luồn Lách', color: '#4ade80' },
  photobooth: { label: '📸 Xí Xọn', color: '#f472b6' }, // chủ sản phẩm đặt tên 30/10
};

export function lastClose(t) { // mốc chốt (thứ Năm 14:00 UTC) gần nhất ≤ t
  const d = new Date(t), base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 14);
  let c = base - ((d.getUTCDay() - 4 + 7) % 7) * DAY;
  if (c > t) c -= 7 * DAY;
  return c;
}
export const periodEnding = (close) => ({ from: close - 6 * DAY - 14 * HOUR, to: close, day: vnDay(close) }); // day: ngày chốt (thứ Năm) giờ VN

// Hoà (khớp cmp ở convex/lib/top3core.js): Elo / điểm bằng nhau → người đạt mức đó SAU CÙNG đứng trên (firstAt lớn hơn) → chơi nhiều hơn → tên.
const cmp = (x, y) => y.wins - x.wins || (y.firstAt || 0) - (x.firstAt || 0) || (y.played || 0) - (x.played || 0) || String(x.name).localeCompare(String(y.name));
// Hạng có thưởng: chỉ người đạt ngưỡng; hạng r chỉ trao khi số người đạt ngưỡng ≥ max(2, r) (top 1 cần ≥ 2 người, top 3 cần ≥ 3; một mình đạt
// ngưỡng thì không ai nhận). Trả danh sách đã xếp (tối đa `show` dòng) kèm award 1 | 2 | 3 | 0.
export function rankGame(rows, min, maxRank = 3) {
  const sorted = [...(rows || [])].filter((r) => r && typeof r.email === 'string' && Number.isFinite(r.wins) && (r.played || 0) >= 1 && !isTester(r.email)).sort(cmp); // tài khoản test không vào top 3
  const q = sorted.filter((r) => r.wins >= min).length;
  return sorted.map((r, i) => ({ ...r, rank: i + 1, award: i < maxRank && r.wins >= min && q >= Math.max(2, i + 1) ? i + 1 : 0 }));
}

async function convexBoards(env, from, to) {
  const res = await fetch(`${env.CONVEX_SITE_URL.replace(/\/+$/, '')}/top3`, { method: 'POST', headers: { Authorization: `Bearer ${env.TOP3_SECRET}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to }) });
  if (!res.ok) throw new Error(`top3: Convex trả ${res.status}`);
  return res.json();
}

// Admin `POST /admin/week-settle { only: 'gym' }`: trao RIÊNG 🏋️ Ông Hoàng Bá Khí cho kỳ vừa chốt (thứ Năm 21:00 gần nhất ≤ now) + 🪷 WEEK.bonus
// ("cứ có danh hiệu là có thưởng"; sổ kind 'week' ref UNIQUE ⇒ chạy lại chỉ trả một lần). Không chạy lại top3Settle (không đụng sổ 'top' / kv top3:last / Elo).
export async function top3GymOnly(env, now, close = lastClose(now)) {
  const { from, to, day } = periodEnding(close);
  if (!env.CONVEX_SITE_URL || !env.TOP3_SECRET) throw new Error('top3: thiếu CONVEX_SITE_URL / TOP3_SECRET');
  const boards = await convexBoards(env, from, to);
  const plan = await weekSettleGym(env, now, { from, to, day }, boards?.gym);
  CACHE = { at: 0, v: null };
  return { day, from, to, gym: plan.games.gym || [], paid: plan.paid };
}
// Cron trao bù Gym (TOP3.gymBackfill): ngoài cửa sổ ⇒ 0 câu D1; 1 câu đọc kv; đã trao (gymPaidAt cùng ngày) hoặc kv đã sang kỳ mới ⇒ bỏ qua, không gọi Convex.
// Còn lại gọi top3GymOnly cho đúng kỳ day (danh hiệu + 🪷 cùng một batch, sổ 'week' UNIQUE ⇒ chạy lại không trả đôi). force (admin/test): bỏ kiểm gymPaidAt.
export async function top3GymBackfill(env, now, force = false) {
  const b = TOP3.gymBackfill;
  if (now < b.close || now > b.to) return { skipped: 'ngoai-gio', day: b.day };
  let ex = null;
  try { ex = JSON.parse((await env.DB.prepare(`SELECT v FROM kv WHERE k = 'top3:extra'`).first())?.v || 'null'); } catch { ex = null; }
  if (ex && String(ex.day) > b.day) return { skipped: 'ky-moi', day: b.day };
  if (!force && ex?.day === b.day && ex.gymPaidAt) return { skipped: 'da-trao', day: b.day };
  return top3GymOnly(env, now, b.close);
}

// Cron trao bù CỜ (TOP3.coBackfill): như top3GymBackfill. Ngoài cửa sổ ⇒ 0 câu D1; 1 câu đọc kv; đã trao (coPaidAt cùng ngày) / kỳ mới ⇒ bỏ qua, không gọi Convex.
// Còn lại: gọi Convex POST /top3 cho kỳ 05/11 (boards.co = Elo hiện tại + số ván / đối thủ TRONG KỲ đó) rồi weekSettleCo (danh hiệu + 🪷 một batch, sổ UNIQUE).
export async function top3CoBackfill(env, now, force = false) {
  const b = TOP3.coBackfill;
  if (now < b.close || now > b.to) return { skipped: 'ngoai-gio', day: b.day };
  let ex = null;
  try { ex = JSON.parse((await env.DB.prepare(`SELECT v FROM kv WHERE k = 'top3:extra'`).first())?.v || 'null'); } catch { ex = null; }
  if (ex && String(ex.day) > b.day) return { skipped: 'ky-moi', day: b.day };
  if (!force && ex?.day === b.day && ex.coPaidAt) return { skipped: 'da-trao', day: b.day };
  if (!env.CONVEX_SITE_URL || !env.TOP3_SECRET) throw new Error('top3: thiếu CONVEX_SITE_URL / TOP3_SECRET');
  const { from, to, day } = periodEnding(b.close), boards = await convexBoards(env, from, to);
  if (!boards?.co || typeof boards.co !== 'object') return { skipped: 'convex-cu', day }; // Convex chưa deploy bản có co: chưa đánh dấu, giờ sau thử lại
  const plan = await weekSettleCo(env, now, { from, to, day }, boards.co);
  CACHE = { at: 0, v: null };
  return { day, from, to, co: Object.fromEntries(Object.entries(plan.games).filter(([k]) => k.startsWith('co_'))), paid: plan.paid };
}
// Cron một lần '30 * 5-8 11 *': Gym rồi cờ, mỗi phần try/catch riêng (lỗi cờ không chặn Gym và ngược lại).
export async function top3OnceBackfill(env, now) {
  const out = { day: TOP3.gymBackfill.day };
  try { out.gym = await top3GymBackfill(env, now); } catch (e) { out.gymError = String(e?.message || e); console.error('[top3] trao bù Gym lỗi', out.gymError); }
  try { out.co = await top3CoBackfill(env, now); } catch (e) { out.coError = String(e?.message || e); console.error('[top3] trao bù cờ lỗi', out.coError); }
  out.skipped = out.gym?.skipped && out.co?.skipped ? `${out.gym.skipped}/${out.co.skipped}` : undefined;
  out.paid = [...(out.gym?.paid || []), ...(out.co?.paid || [])];
  return out;
}

// Chốt kỳ vừa kết thúc (thứ Năm 21:00 gần nhất ≤ now). Gọi lại cùng kỳ (cron lặp, chạy tay, chạy bù) không cộng đôi: ledger UNIQUE (kind, ref),
// ví chỉ cộng theo đúng dòng sổ vừa ghi (at = now), kv chỉ ghi đè khi ngày chốt ≥ ngày đang lưu.
export async function top3Settle(env, now, period = null) {
  const db = env.DB, { from, to, day } = period || periodEnding(lastClose(now));
  if (!period && from < TOP3.firstFrom) return { skipped: 'chua-mo', day };
  if (!env.CONVEX_SITE_URL || !env.TOP3_SECRET) throw new Error('top3: thiếu CONVEX_SITE_URL / TOP3_SECRET');
  const boards = await convexBoards(env, from, to);
  const ranked = Object.fromEntries(TOP3.games.map((g) => [g, rankGame(boards?.[g], TOP3.min[g], TOP3.top1Only.includes(g) ? 1 : 3)]));
  // TỐI ĐA 2 DANH HIỆU TRÊN THẺ TÊN, NGƯỜI CHƠI TỰ CHỌN, ÁP NGAY (titlecap.js, từ kỳ 05/11): tính TRƯỚC batch 🪷, chỉ đổi người ĐEO danh hiệu.
  // 🪷 KHÔNG đổi ("chỉ nhường danh hiệu, ko cần đổi công đức"): sổ 'top' theo hạng, sổ 'week' theo người đứng đầu gốc.
  // Batch chính + top3:extra ghi bản mặc định chỉ theo game tuần (tự đứng được); SAU đó, try riêng (G7): ghi ảnh chụp 'top3:pending:<day>' (có email, không trả máy khách)
  // rồi applyNow tính lại có 💩 / 🍂 + lựa chọn (title_keep) và ghi đè top3:last / top3:extra.
  let cap = null, weekRows = null, weekError = null;
  if (capOn(to)) {
    try {
      try { weekRows = await weekRowsRead(db, from, to); } catch (e) { weekError = String(e?.message || e); console.error('[top3] đọc điểm tuần game mới lỗi', weekError); } // K6: lỗi không chặn 🪷 cũ
      const cands = weekCands(weekRows || [], boards?.gym, boards?.co);
      if (!weekRows) for (const g of RANKED) delete cands[g]; // chưa có dữ liệu: weekSettle đọc lại, Bát / Lô tô / Karaoke đeo theo người đạt tự nhiên
      for (const g of TOP3.games) cands[g] = ranked[g][0]?.award === 1 ? ranked[g].filter((r) => r.wins >= TOP3.min[g]).map((r) => [{ email: r.email.toLowerCase(), name: r.name, rank: r.rank, val: r.wins }]) : []; // một mình đạt ngưỡng: game không có danh hiệu
      const games = trimGames(cands);
      cap = { games, holders: planTitles(games).holders };
    } catch (e) { cap = null; console.error('[top3] tính tối đa 2 danh hiệu lỗi', String(e?.message || e)); }
  }
  const winners = [...new Set(TOP3.games.flatMap((g) => ranked[g].filter((r) => r.award).map((r) => r.email.toLowerCase())))];
  const wallet = new Set(winners.length ? (await db.prepare(`SELECT email FROM players WHERE email IN (${winners.map(() => '?').join(',')})`).bind(...winners).all()).results.map((r) => r.email) : []);
  // Trần gộp: 🪷 sổ 'week' đã trả trong kỳ này (lá vàng trả ngay trong tuần) tính trước vào trần TOP3.cap.
  const given = new Map(winners.length ? (await db.prepare(`SELECT email, SUM(amount) AS s FROM ledger WHERE kind = 'week' AND ref LIKE ?1 AND email IN (${winners.map((_, i) => `?${i + 2}`).join(',')}) GROUP BY email`).bind(`week:%:${day}:%`, ...winners).all()).results.map((r) => [r.email, r.s]) : []);
  const stmts = [], paid = [], newWallet = [], games = {};
  for (const g of TOP3.games) {
    const hs = new Set((cap?.holders[g] || []).map((c) => c.email));
    games[g] = ranked[g].filter((r, i) => i < TOP3.show || hs.has(r.email.toLowerCase())).map((r) => {
      const email = r.email.toLowerCase(), out = { rank: r.rank, name: r.name, wins: r.wins, played: r.played, award: r.award, bonus: 0 };
      if (cap && hs.has(email)) out.title = true; // danh hiệu đeo theo `title` (kỳ có cap), không theo award
      if (!r.award) return out;
      const bonus = Math.max(0, Math.min(TOP3.bonus[r.award - 1], TOP3.cap - (given.get(email) || 0)));
      if (!bonus) return out;
      // người chưa từng mở Vườn Pet vẫn nhận thưởng top: tạo dòng ví 0 🪷 ngay trong CÙNG batch, TRƯỚC câu sổ (changes của câu cộng ví
      // vẫn là của câu sổ liền trước). Chống trùng: email là khoá chính players + INSERT OR IGNORE (chạy lại / hai game cùng người chỉ tạo một dòng), Set `wallet`.
      if (!wallet.has(email)) {
        wallet.add(email); newWallet.push({ game: g, rank: r.award, name: r.name });
        stmts.push(db.prepare('INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES (?1, ?2, ?3, ?3)').bind(email, String(r.name || email.split('@')[0]).slice(0, 40), now));
      }
      given.set(email, (given.get(email) || 0) + bonus); out.bonus = bonus;
      const ref = `top:${g}:${day}:${r.award}`;
      // Sổ trước, số đã kẹp trần bằng SQL (SUM các dòng 'top' + 'week' cùng ngày chốt của người này, trần gộp) → chạy lại / chạy bù không vượt trần; trùng ref thì bỏ qua.
      stmts.push(db.prepare(`INSERT OR IGNORE INTO ledger (email, kind, amount, ref, day, at, note) SELECT ?1, 'top', g, ?2, ?3, ?4, ?5 FROM (SELECT MIN(?6, ?7 - COALESCE((SELECT SUM(amount) FROM ledger WHERE email = ?1 AND ((kind = 'top' AND ref LIKE ?8) OR (kind = 'week' AND ref LIKE ?9))), 0)) AS g) WHERE g > 0`)
        .bind(email, ref, vnDay(now), now, `Top ${r.award} ${TITLES[g]?.label || g} tuần ${day}`, bonus, TOP3.cap, `top:%:${day}:%`, `week:%:${day}:%`));
      // Ví cộng đúng bằng dòng sổ vừa ghi: changes() = 1 nghĩa là câu INSERT liền trước thật sự thêm dòng (chạy lại cùng mili giây cũng không cộng đôi); ver + 1 để lượt ghi đang dở của người đó (updPlayer, ver = ?) đọc lại.
      stmts.push(db.prepare(`UPDATE players SET balance = balance + (SELECT amount FROM ledger WHERE kind = 'top' AND ref = ?1 AND at = ?2), ver = ver + 1 WHERE email = ?3 AND changes() = 1 AND EXISTS (SELECT 1 FROM ledger WHERE kind = 'top' AND ref = ?1 AND at = ?2)`).bind(ref, now, email));
      paid.push({ game: g, rank: r.award, email, bonus });
      return out;
    });
  }
  const last = { day, from, to, settledAt: now, min: TOP3.min, games, ...(cap ? { cap: TITLE_CAP.max } : {}) }; // không email (trả máy khách qua GET /top3)
  // C1 (bảo mật): kỳ có luật mà lần chạy này tính lỗi ⇒ xoá ảnh chụp cũ cùng kỳ (không để áp lại ảnh chụp cũ; applyNow dựng bù từ kv nếu cần).
  if (capOn(to) && !cap) stmts.push(db.prepare(`DELETE FROM kv WHERE k = ?1`).bind(`top3:pending:${day}`));
  stmts.push(db.prepare(`INSERT INTO kv (k, v) VALUES ('top3:last', ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v WHERE ${KV_NEWER}`).bind(JSON.stringify(last)));
  await db.batch(stmts);
  // Danh hiệu tuần game mới (Gym, Bát, Lô tô, 3 trò cờ; src/week.js) + 🪷 sổ 'week' riêng: SAU batch 🪷 4 game cũ, try/catch riêng ⇒ lỗi ở đây KHÔNG chặn thưởng cũ.
  let week = null;
  try { week = await weekSettle(env, now, { from, to, day }, boards?.gym, boards?.co, cap ? { rows: weekRows, holders: cap.holders } : null); } catch (e) { weekError = String(e?.message || e); console.error('[top3] điểm tuần game mới lỗi', weekError); }
  let pending = null, pendingError = null;
  if (cap) { // G7: SAU khi trả 🪷, try riêng; lỗi ⇒ giữ bản mặc định đã ghi
    try {
      await db.batch([
        db.prepare(`INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v`).bind(`top3:pending:${day}`, JSON.stringify({ day, games: cap.games, at: now })),
        db.prepare(`DELETE FROM kv WHERE k LIKE 'top3:pending:%' AND k <> ?1`).bind(`top3:pending:${day}`),
      ]);
      pending = await applyNow(db, now, { force: true, period: { day, to } });
    } catch (e) { pendingError = String(e?.message || e); console.error('[top3] áp tối đa 2 danh hiệu lỗi', pendingError); }
  }
  CACHE = { at: 0, v: null };
  // SAU khi đã trả thưởng: Convex kéo Elo người không chơi trong kỳ về cơ bản (một mutation, tự idempotent theo kỳ), Worker ghi nhật ký D1.
  // Lỗi ở bước này không làm hỏng phần thưởng đã ghi; chạy lại (POST /admin/top3-settle) thì thưởng không cộng đôi, Elo không kéo hai lần.
  let resets = [], resetError = null;
  try {
    const rr = await fetch(`${env.CONVEX_SITE_URL.replace(/\/+$/, '')}/top3/reset`, { method: 'POST', headers: { Authorization: `Bearer ${env.TOP3_SECRET}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to }) });
    if (!rr.ok) throw new Error(`top3 reset: Convex trả ${rr.status}`);
    resets = ((await rr.json())?.resets || []).filter((r) => r && typeof r.email === 'string' && TOP3.games.includes(r.game) && Number.isFinite(r.old) && Number.isFinite(r.base));
    if (resets.length) await db.batch(resets.map((r) => db.prepare(`INSERT OR IGNORE INTO elo_resets (email, game, name, old, new, day, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`).bind(r.email.toLowerCase(), r.game, r.name || null, Math.round(r.old), Math.round(r.base), day, now)));
  } catch (e) { resetError = String(e?.message || e); console.error('[top3] reset Elo lỗi', resetError); }
  return { day, from, to, paid, newWallet, games, resets, resetError, week, weekError, pending, pendingError };
}

// Chốt bù kỳ đầu (cron mỗi giờ ngày 30/10 UTC, hoặc admin): chỉ chạy trong 2 ngày sau mốc (năm sau cron lặp thì bỏ qua).
// Deploy trễ (chờ đã duyệt `npx convex deploy`) thì lần cron đầu sau khi Worker + Convex lên sẽ chốt. Đã chốt (kv top3:last của
// ngày chốt bù hoặc mới hơn) thì cron bỏ qua, KHÔNG gọi Convex (1 câu D1); admin `{ backfill: true }` chạy lại được (force: chạy bù bước kéo Elo).
export async function top3Backfill(env, now, force = false) {
  const b = TOP3.backfill;
  if (now < b.to || now > b.to + 2 * DAY) return { skipped: 'ngoai-gio-chot-bu', day: b.day };
  if (!force && (await env.DB.prepare(`SELECT 1 FROM kv WHERE k = 'top3:last' AND json_extract(v, '$.day') >= ?1`).bind(b.day).first())) return { skipped: 'da-chot-bu', day: b.day };
  return top3Settle(env, now, { from: b.from, to: b.to, day: b.day });
}

export const resetTop3Cache = () => { CACHE = { at: 0, v: null }; }; // có người trúng lá vàng: thẻ tên thấy ngay ở isolate này (đeo WEEK.leaf.days ngày)

// Đặt `title` theo người ĐEO (holders: { game: [{ name, rank, val }] }) lên kv (không email): 4 game cũ ở last.games, Bát / Lô tô ở extra.games (dòng theo hạng; người đeo
// ngoài các dòng đã lưu thì thêm dòng), Gym / cờ = danh sách người đeo (rỗng ⇒ xoá khoá). 💩 / 🍂 không nằm ở đây (xem `extras`). Trả lại đối tượng đã sửa.
export function applyTitles(last, extra, holders) {
  for (const [g, hs] of Object.entries(holders || {})) {
    const old = TOP3.games.includes(g), rows = old ? last?.games : RANKED.includes(g) ? extra?.games : null;
    if (rows) {
      const list = (rows[g] || []).map((r) => { const { title: _t, ...o } = r; return o; });
      for (const h of hs) {
        const r = list.find((x) => x.rank === h.rank);
        if (r) r.title = true; else list.push(old ? { rank: h.rank, name: h.name, wins: h.val, award: 0, bonus: 0, title: true } : { rank: h.rank, name: h.name, s: h.val, award: 0, title: true });
      }
      list.sort((a, b) => a.rank - b.rank);
      if (list.length) rows[g] = list; else delete rows[g];
    } else if (extra?.games && (g === 'gym' || CO_KEYS.includes(g))) {
      if (hs.length) extra.games[g] = hs.map((h) => (g === 'gym' ? { name: h.name, fit: h.val } : { name: h.name, elo: h.val })); else delete extra.games[g];
    }
  }
  return last || extra;
}

// 💩 / 🍂 hiện tại (index.js đăng ký nguồn 💩 vì bảng Lao công nằm ở đó): { cleaner: { day, list: [{ email, name, n }] } | null }. Không đăng ký (test thuần) ⇒ không có 💩.
let cleanerSource = null;
export const setCleanerSource = (fn) => { cleanerSource = fn; };
async function extrasNow(db, now) {
  let cl = null, leaf = null;
  try { cl = cleanerSource ? await cleanerSource(db, now) : null; } catch (e) { console.error('[top3] đọc 💩 lỗi', String(e?.message || e)); }
  try { leaf = await leafHolder(db, now); } catch { leaf = null; } // trước migration 0008: không có bảng
  const groups = {};
  if (cl?.list?.length) groups.cleaner = cl.list.slice(0, TITLE_CAP.top).map((r, i) => [{ email: r.email.toLowerCase(), name: r.name, rank: i + 1, val: r.n ?? null }]);
  if (leaf) groups.leaf = [[{ email: leaf.email.toLowerCase(), name: leaf.name, rank: 1, val: null }]];
  return { groups, cleaner: cl, leaf, sig: `${cl?.day || ''}:${(cl?.list || []).slice(0, 1 + TITLE_CAP.next).map((r) => r.email).join(',')}|${leaf ? `${leaf.email}@${leaf.at}` : ''}` };
}

// Ảnh chụp BÙ (kỳ chốt bằng code cũ, vd 05/11; hoặc ảnh chụp 21:00 mất): dựng từ kv đã chốt (top3:last / top3:extra, chỉ có TÊN) + bảng players (tên → email, tên trùng
// nhiều email thì bỏ). 4 game cũ / Bát / Lô tô: các dòng đã lưu (≤ 5, có người kế); Gym / cờ: chỉ người đạt (không có người kế). Không gọi Convex.
async function snapFromKv(db, last, extra) {
  const cands = {};
  for (const g of TOP3.games) { const rows = last?.games?.[g] || []; if (rows.some((r) => r.award === 1)) cands[g] = rows.filter((r) => r.wins >= (TOP3.min[g] || 1)).map((r) => [{ name: r.name, rank: r.rank, val: r.wins }]); }
  for (const g of RANKED) { const rows = extra?.games?.[g] || []; if (rows.some((r) => r.award === 1)) cands[g] = rows.map((r) => [{ name: r.name, rank: r.rank, val: r.s }]); }
  if (extra?.games?.gym?.length) cands.gym = [extra.games.gym.map((r) => ({ name: r.name, rank: 1, val: r.fit }))];
  for (const k of CO_KEYS) if (extra?.games?.[k]?.length) cands[k] = [extra.games[k].map((r) => ({ name: r.name, rank: 1, val: r.elo }))];
  // ghép tên đã chuẩn hoá (trim, NFC, không phân biệt hoa-thường; players ~vài chục dòng, đọc một lần). Không ghép được / tên trùng nhiều email ⇒ khoá giả
  // '?<tên chuẩn hoá>': vẫn ĐEO như cũ, không bao giờ là người chọn (planTitles bỏ khoá '?'), không ai nhận popup thay.
  const norm = (n) => String(n || '').normalize('NFC').trim().toLowerCase();
  const by = new Map(); for (const r of (await db.prepare(`SELECT email, name FROM players`).all()).results) { const k = norm(r.name); by.set(k, by.has(k) ? null : r.email.toLowerCase()); }
  for (const g of Object.keys(cands)) cands[g] = cands[g].map((gr) => gr.map((c) => ({ ...c, email: by.get(norm(c.name)) || `?${norm(c.name)}` })));
  return trimGames(cands);
}

// ÁP NGAY ("chứ ko có để nay mai gì cả"): tính kết quả kỳ đang đeo từ ảnh chụp game + 💩 / 🍂 hiện tại + MỌI lựa chọn title_keep, ghi đè top3:last / top3:extra
// (người đeo, `by`, `held`, `extras`) + ảnh chụp (`final`, có email). Gọi: chốt 21:00 (force), POST /week/keep (force), và lười trong top3Last
// (chỉ ghi khi chữ ký đầu vào `sig` đổi: 💩 sang ngày mới, 🍂 đổi người, có lựa chọn mới; KHÔNG có mốc thời gian nào tự trao). KHÔNG gọi Convex, KHÔNG đụng ledger / ví. Tất định ⇒ chạy lại / chạy đua ra
// cùng kết quả; câu ghi kèm `applied.at <= now` nên bản tính cũ hơn không đè bản mới hơn. Ảnh chụp bù tạo một lần (INSERT … DO NOTHING).
export async function applyNow(db, now, opt = {}) {
  let { last, extra, snap } = opt.kv || (await readKv(db));
  const day = vnDay(lastClose(now));
  if (!last || last.day !== day || !capOn(last.to)) return { skipped: 'ngoai-ky', day };
  const key = `top3:pending:${day}`;
  if (!snap?.games) {
    const games = await snapFromKv(db, last, extra);
    await db.prepare(`INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO NOTHING`).bind(key, JSON.stringify({ day, games, at: now, bu: true })).run();
    try { snap = JSON.parse((await db.prepare(`SELECT v FROM kv WHERE k = ?1`).bind(key).first())?.v || 'null'); } catch { snap = null; }
    if (!snap?.games) return { skipped: 'khong-du-lieu', day };
  }
  const ex = await extrasNow(db, now);
  const ks = (await db.prepare(`SELECT email, keep FROM title_keep WHERE period = ?1 ORDER BY email`).bind(day).all()).results;
  // Mọi kỳ: người chọn chưa xác nhận đeo 2 mặc định, danh hiệu dư chưa trao (không hiển thị) tới khi họ xác nhận.
  const hold = true;
  const sig = String(fnv1a(JSON.stringify([ex.sig, ks.map((r) => [r.email, r.keep]), Object.keys(snap.games), snap.at, 'hold'])));
  if (!opt.force && snap.final?.sig === sig) return { skipped: 'khong-doi', day };
  const keeps = new Map(); for (const r of ks) { try { keeps.set(r.email, JSON.parse(r.keep)); } catch { /* hỏng: mặc định */ } }
  const plan = planTitles({ ...snap.games, ...ex.groups }, keeps, TITLE_CAP.max, { hold });
  const gameHolders = Object.fromEntries(Object.entries(plan.holders).filter(([g]) => g !== 'cleaner' && g !== 'leaf'));
  const by = Object.fromEntries(Object.entries(plan.by).map(([g, b]) => [g, { rank: b.rank, by: b.names }])); // công khai: tên người xếp trên đã đủ 2 (không email, không ai chọn gì)
  const cl = ex.cleaner?.list?.length ? (plan.holders.cleaner?.[0] ? { day: ex.cleaner.day, name: plan.holders.cleaner[0].name, n: plan.holders.cleaner[0].val, moved: !!plan.by.cleaner } : { day: ex.cleaner.day, none: true }) : null;
  const extras = { cleaner: cl, leafHide: ex.leaf && !plan.holders.leaf?.length ? { name: ex.leaf.name, at: ex.leaf.at } : null };
  const applied = { at: now };
  const last2 = { ...applyTitles(structuredClone(last), null, gameHolders), cap: TITLE_CAP.max, by, held: plan.held, extras, applied }; // held: mục đang chờ người chọn (không tên) ⇒ bảng ẩn
  const stmts = [db.prepare(`UPDATE kv SET v = ?1 WHERE k = 'top3:last' AND json_extract(v, '$.day') = ?2 AND COALESCE(json_extract(v, '$.applied.at'), 0) <= ?3`).bind(JSON.stringify(last2), day, now)];
  if (extra?.day === day) stmts.push(db.prepare(`UPDATE kv SET v = ?1 WHERE k = 'top3:extra' AND json_extract(v, '$.day') = ?2 AND COALESCE(json_extract(v, '$.applied.at'), 0) <= ?3`).bind(JSON.stringify({ ...applyTitles(null, structuredClone(extra), gameHolders), cap: TITLE_CAP.max, applied }), day, now));
  const fin = { sig, at: now, hold, held: plan.held, holders: Object.fromEntries(Object.entries(plan.holders).map(([g, hs]) => [g, hs.map((h) => ({ email: h.email, rank: h.rank, val: h.val }))])), by: plan.by, keep: plan.keep, choosers: plan.choosers, chosen: ks.map((r) => r.email).filter((e) => plan.choosers[e] && normKeep(plan.choosers[e].games, keeps.get(e))) };
  stmts.push(db.prepare(`UPDATE kv SET v = ?1 WHERE k = ?2 AND COALESCE(json_extract(v, '$.final.at'), 0) <= ?3`).bind(JSON.stringify({ ...snap, final: fin }), key, now));
  const rs = await db.batch(stmts);
  CACHE = { at: 0, v: null };
  return { day, wrote: (rs[0]?.meta?.changes || 0) > 0, choosers: Object.keys(plan.choosers).length, holders: Object.fromEntries(Object.entries(plan.holders).map(([g, hs]) => [g, hs.map((h) => h.name)])), by };
}

// GET /top3 + titles.games trong /garden, /garden/summary: MỘT câu đọc kv ('top3:last', 'top3:extra', ảnh chụp 'top3:pending:*' (≤ 1 khoá: bước 21:00 xoá khoá cũ)),
// cache 60 s trong isolate. Ảnh chụp (có email) nằm RIÊNG trong SNAP (xoá cache công khai không xoá ảnh chụp), KHÔNG nằm trong v (phần công khai, G1 / G2).
let CACHE = { at: 0, v: null }, SNAP = null;
async function readKv(db) {
  const kv = new Map((await db.prepare(`SELECT k, v FROM kv WHERE k IN ('top3:last', 'top3:extra') OR k LIKE 'top3:pending:%'`).all()).results.map((r) => [r.k, r.v]));
  const P = (k) => { try { return JSON.parse(kv.get(k) || 'null'); } catch { return null; } };
  const last = P('top3:last');
  return { last, extra: P('top3:extra'), snap: last?.day ? P(`top3:pending:${last.day}`) : null };
}
export async function top3Last(db, now) {
  if (CACHE.v && now - CACHE.at < 60_000) return CACHE.v;
  let last = null, extra = null, snap = null;
  try {
    ({ last, extra, snap } = await readKv(db));
    // Áp ngay lười: kỳ đang đeo có luật ⇒ tính lại khi đầu vào đổi (ảnh chụp bù lần đầu, 💩 ngày mới, 🍂 đổi, lựa chọn mới); lỗi không chặn đọc.
    if (last && capOn(last.to) && last.day === vnDay(lastClose(now))) {
      try { const r = await applyNow(db, now, { kv: { last, extra, snap } }); if (!r.skipped) ({ last, extra, snap } = await readKv(db)); } catch (e) { console.error('[top3] áp tối đa 2 danh hiệu lỗi', String(e?.message || e)); }
    }
  } catch { last = null; }
  const until = last ? last.to + 7 * DAY : 0; // danh hiệu hiệu lực tới lần chốt kế
  const titles = last && now < until + DAY // lỡ cron: giữ thêm tối đa 1 ngày chờ chạy bù rồi ẩn
    ? TOP3.games.flatMap((g) => (last.games?.[g] || []).filter((r) => (last.cap ? r.title : r.award === 1)).map((r) => ({ game: g, name: r.name, day: last.day, until, ...TITLES[g] })))
    : [];
  let gold = [];
  try { gold = await leafGold(db, now); } catch (e) { console.error('[top3] đọc lá vàng lỗi', String(e?.message || e)); } // trước migration 0008: không có bảng
  const lh = last?.extras?.leafHide;
  if (lh) gold = gold.filter((x) => !(x.name === lh.name && x.until === lh.at + 3 * DAY)); // 🍂 người chọn không đeo: chỉ ẩn (quà ngẫu nhiên, không trao ai)
  const pub = (o) => { if (!o) return o; const { pending: _p, deadline: _d, applied: _a, ...x } = o; return x; };
  // cleaner: 💩 hôm nay sau luật (index.js allTitles thay `titles.cleaner` khi cùng ngày: người kế, hoặc ẩn). Không email.
  CACHE = { at: now, v: { last: pub(last), titles: [...titles, ...weekTitles(extra, now), ...gold], extra: pub(extra), pending: null, cleaner: last?.extras?.cleaner || null, ver: last?.applied?.at || last?.settledAt || 0 } }; // ver: máy khách gọi lại mỗi 10 phút 21:00 → 12:00 thấy đổi
  SNAP = snap?.day === last?.day ? snap : null;
  return CACHE.v;
}

// Phần "của mình" (G1): ghép SAU cache chung, theo email từ token. choose: người đạt > 2 (mục đạt, lựa chọn đã lưu hoặc null, mặc định đang áp, hạn = lần chốt kế);
// got: mục được trao vì người xếp trên đã đủ 2 (by = tên hiển thị những người đó). Không ai khác thấy. Không đọc thêm D1.
export async function top3Mine(db, email, now) {
  const snap = SNAP, f = snap?.final, e = String(email || '').toLowerCase();
  if (!f || !e) return null;
  const out = {}, c = f.choosers?.[e];
  if (c) {
    const chosen = (f.chosen || []).includes(e);
    const deadline = keepDeadline(lastClose(now));
    out.choose = { period: snap.day, deadline, games: c.games.map((g) => ({ game: g, val: c.vals?.[g] ?? null })), keep: chosen ? f.keep[e] : null, def: f.keep?.[e] || c.games.slice(0, TITLE_CAP.max), locked: chosen };
  }
  const got = Object.entries(f.holders || {}).flatMap(([g, hs]) => hs.filter((h) => h.email === e && f.by?.[g]).map((h) => ({ game: g, rank: h.rank, val: h.val ?? null, by: f.by[g].names })));
  if (got.length) out.got = got;
  return out.choose || out.got ? out : null;
}

// POST /week/keep { period, keep: [g1, g2] } (vận hành 7, G3–G6; "phải xác nhận liền"): email chỉ từ token; Worker tự tính kỳ (lastClose).
// Thứ tự kiểm: không phải người chọn (theo kết quả áp gần nhất) ⇒ 403 TRƯỚC mọi ghi; kỳ sai ⇒ 400; keep sai ⇒ 400. Không hạn (tới lần chốt kế).
// XÁC NHẬN MỘT LẦN, không đổi ý: INSERT … ON CONFLICT DO NOTHING; đã có ⇒ 409 da-chon (kèm lựa chọn đã lưu). Ghi được ⇒ trao tiếp NGAY trong cùng lần gọi (applyNow force).
export const KEEP = { max: 1 };
export async function top3Keep(db, email, body, now) {
  const e = String(email || '').toLowerCase(), close = lastClose(now), day = vnDay(close);
  await top3Last(db, now);
  let snap = SNAP;
  if (!snap?.final?.choosers?.[e] || snap.day !== day) { try { snap = (await readKv(db)).snap; } catch { snap = null; } } // C3: cache có thể cũ / vừa xoá: đọc lại kv một lần (chỉ đọc) trước khi 403
  const c = snap?.day === day ? snap?.final?.choosers?.[e] : null;
  if (!c) return { err: [403, 'not-chooser'] };
  if (body?.period !== day) return { err: [400, 'period'] };
  const keep = normKeep(c.games, body?.keep);
  if (!keep) return { err: [400, 'bad'] };
  const r = await db.prepare(`INSERT INTO title_keep (period, email, keep, at, n) VALUES (?1, ?2, ?3, ?4, 1) ON CONFLICT (period, email) DO NOTHING`).bind(day, e, JSON.stringify(keep), now).run();
  if (!((r.meta?.changes || 0) > 0)) {
    let saved = null; try { saved = JSON.parse((await db.prepare(`SELECT keep FROM title_keep WHERE period = ?1 AND email = ?2`).bind(day, e).first())?.keep || 'null'); } catch { saved = null; }
    return { err: [409, 'da-chon', { keep: saved }] };
  }
  let applied = null;
  try { applied = await applyNow(db, now, { force: true }); } catch (err) { console.error('[top3] trao tiếp lỗi', String(err?.message || err)); } // lỗi: lần đọc kế (sig đổi) tự áp lại
  return { ok: true, keep, changed: true, applied: !!applied?.wrote };
}
