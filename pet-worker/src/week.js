// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Danh hiệu tuần các GAME MỚI
//. "cứ có danh hiệu là có thưởng" (thay K7): mỗi danh hiệu kèm WEEK.bonus 🪷, sổ ledger
// kind 'week' (sổ riêng; TRẦN GỘP với kind 'top' cùng ngày chốt từ 12/11, xem WEEK.cap), ref 'week:<game>:<ngày chốt kỳ>:<email>' UNIQUE ⇒ trả một lần; trần WEEK.cap / người / kỳ.
// Ghi: POST /week { game, v? | n? } → tối đa MỘT câu D1 (UPSERT bảng week_scores, K4). Danh tính chỉ từ token (K1), ngày do Worker tính (K3).
// Chốt: thứ Năm 21:00 cùng top3Settle, SAU batch trả 🪷 và trong try/catch riêng (K6): 1 câu đọc GROUP BY + 1 câu đọc kv cũ + 1 batch
// (ghi kv 'top3:extra' + xoá dòng > 35 ngày, K9). Gym: Convex gửi kèm POST /top3 (boards.gym), 0 ghi D1 ngoài kv.
// Bát = tổng PHÚT nghe trong tuần; Lá vàng = QUÀ ngẫu nhiên trao NGAY lúc nhặt lá (không bốc lúc chốt); Quẻ chưa làm (bỏ khỏi danh sách).
import { DAY, vnDay } from './time.js';
import { isTester } from './testers.js';
import { lastClose } from './top3.js'; // vòng import top3 ↔ week: chỉ dùng lúc gọi hàm (function declaration), an toàn
import { CO_GAMES, CO_TITLE } from '../../convex/lib/coelo.js';
import { TITLE_CAP, capOn, groupBy } from './titlecap.js'; // tối đa 2 danh hiệu game tuần / người, người chơi tự chọn

export const WEEK = {
  // max: trần v mỗi người mỗi ngày (K2). loto: mỗi request +1 kinh, cách lần trước ≥ gapMs, chỉ bàn ≥ minPlayers người; vượt thì bỏ qua im lặng.
  // bat: v = tổng phút nghe bát TRONG NGÀY (máy khách cộng dồn, gửi ≤ 1 lần / 5 phút + lúc rời buổi), UPSERT giữ số lớn hơn, trần 600.
  games: { leaf: { max: 1 }, bat: { max: 600 }, loto: { max: 20, gapMs: 60_000, minPlayers: 2 } },
  // Lá vàng TĂNG DẦN ("ai đi càng nhiều thì càng cộng … 1 tuần 1 lần"): mỗi lá mới (Lá của ngày, tối đa 1 lượt / người / ngày ở Worker) là một
  // lượt bốc; lượt thứ k (k = số lá đã nhặt TRƯỚC đó trong kỳ, đếm ở D1) trúng với p = min(pMax, p0 + step·k). Trúng ⇒ danh hiệu NGAY + bonus 🪷; tối đa 1 lần / người / kỳ;
  // p = 3, 8, 13, 18, 23, 28, 33 %…: 3 ngày ≈ 22 % trúng, 5 ngày ≈ 51 %, 7 ngày ≈ 76 %, 1 ngày 3 %. days: đeo danh hiệu 3 ngày từ lúc trúng.
  // MỘT NGƯỜI GIỮ ("người đầu tiên trong 3 ngày thôi, rồi tiếp tục như thế"): trong `days` ngày kể từ lúc có người trúng, không ai khác trúng (lượt
  // vẫn tính, k vẫn tăng); hết hạn thì mở lại, cuốn chiếu, không theo kỳ ⇒ tối đa ≈ 7/3 ≈ 2–3 người / tuần.
  leaf: { p0: 0.03, step: 0.05, pMax: 0.75, days: 3 }, // "mỗi lần nhặt 5% thôi, đi nhiều"
  bonus: 150, // 🪷 mỗi danh hiệu game mới (hoà hạng 1 Gym: mỗi người đủ 150, không chia; lá vàng: trả ngay lúc trúng)
  cap: 300, // trần 🪷 / người / kỳ GỘP sổ 'week' + sổ 'top' cùng ngày chốt (tổng thưởng top 3 + danh hiệu tuần ≤ 300; khớp TOP3.cap)
  keepDays: 35, // xoá dòng cũ hơn 5 tuần trong batch chốt (K9)
  show: 5, // số dòng mỗi game lưu trong kv để xem lại (không email)
  // Cờ ("có danh hiệu là có thưởng"): top 1 Elo bảng NGƯỜI mỗi trò (Convex boards.co, lib/top3core.js coBoard), hoà Elo (làm tròn) thì cùng nhận.
  // min: ngưỡng nhẹ, Worker kiểm lại (khớp CO_MIN ở convex/lib/top3core.js): ≥ 1 ván với người đã tính Elo trong kỳ, ≥ 1 đối thủ khác.
  co: { min: { played: 1, opps: 1 } },
  // 🎤 Karaoke: điểm tuần = tổng `top` bài điểm cao nhất trong kỳ (mỗi bài lấy lần cao nhất
  // khớp weekBoard ở src/karaoke.js); chỉ xét người có ≥ `min` BÀI KHÁC NHAU hát hết trong kỳ (mỗi dòng karaoke_plays đã là một lượt hát ≥ 80 % bài). Đọc thẳng
  // karaoke_plays (cột period = ngày chốt kỳ), KHÔNG ghi week_scores, không bảng / cột mới. Hoà điểm: người đạt tổng đó sớm hơn đứng trên (như Bát / Lô tô).
  karaoke: { min: 3, top: 5 },
};
// Khoá game cờ trong kv / sổ: 'co_vua' | 'co_tuong' | 'co_caro' (ref 'week:co_tuong:<ngày chốt>:<email>').
export const CO_KEYS = CO_GAMES.map((g) => `co_${g}`);
// Tên / màu danh hiệu (chốt). Khớp GAMES ở src/top3.js.
export const WEEK_TITLES = {
  leaf: { label: '🍂 Kim Diệp Hữu Duyên', color: '#e8b923' }, // lá vàng: quà ngẫu nhiên lúc nhặt lá (trao ngay, hiện tới hết kỳ sau)
  gym: { label: '🏋️ Ông Hoàng Bá Khí', color: '#38bdf8' }, // điểm Gym (fit) cao nhất trong kỳ, hoà thì cùng nhận
  bat: { label: '🥣 Tâm Tịnh Như Bát', color: '#a78bfa' },
  loto: { label: '🎱 Thần Kinh Lô Tô', color: '#f87171' },
  co_vua: { label: CO_TITLE.vua, color: '#818cf8' }, // ♛ Napoleon: top 1 Elo cờ vua (người)
  co_tuong: { label: CO_TITLE.tuong, color: '#ef4444' }, // 🐘 Tôn Tử: top 1 Elo cờ tướng (người)
  co_caro: { label: CO_TITLE.caro, color: '#2dd4bf' }, // 🪶 Gia Cát Lượng: top 1 Elo caro 5 (người)
  karaoke: { label: '🚿🎤 Ca Sĩ Phòng Tắm', color: '#e879f9' }, // (thay tên nháp "Ca Sĩ Văn Phòng"): top 1 điểm tuần Karaoke, ≥ 3 bài hát hết
};
// Game xếp theo tổng tuần (một người một nhóm, hoà đã tách bằng mốc đạt sớm hơn; kv top3:extra lưu dòng { rank, name, s, award, title? }).
export const RANKED = ['bat', 'loto', 'karaoke'];
// Đã đặt tên, CHƯA trao (chưa có điểm): khoá chữ sẵn để client / Worker dùng chung khi game mở.
export const WEEK_SOON = { arcade: { label: '🕹️ Ông Hoàng Game Thùng', color: '#facc15' }, race: { label: '🏎️ Ma Tốc Độ', color: '#fb923c' }, que: { label: '🀄 Đại Cát Chi Nhân', color: '#f59e0b' } }; // que: "quẻ chưa cần"

// FNV-1a 32 bit (dự phòng khi thiếu secret; test).
export function fnv1a(s) { let h = 0x811c9dc5; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193); } return h >>> 0; }
// Số ngẫu nhiên cố định (K5): HMAC-SHA256(TOP3_SECRET, msg), lấy 4 byte đầu (uint32). Không đoán trước được nếu không có secret Worker; msg chỉ gồm
// dữ liệu Worker tự có (email từ token, ngày do Worker tính), không lấy gì từ body. Thiếu secret thì dùng fnv1a (chỉ dev / test).
export async function hmacU32(secret, msg) {
  if (!secret) return fnv1a(msg);
  const enc = new TextEncoder(), k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new DataView(await crypto.subtle.sign('HMAC', k, enc.encode(msg))).getUint32(0);
}
// Xác suất lượt thứ k (0, 1, 2…) trong kỳ.
export const leafChance = (k, c = WEEK.leaf) => Math.max(0, Math.min(c.pMax, c.p0 + c.step * k));
// Lá vàng: trúng khi hmacU32(secret, '<email>|<ngày chốt kỳ>|<k>|la-vang') / 2^32 < leafChance(k). k do Worker đếm (client không gửi); cùng (email, kỳ, k) luôn ra cùng
// kết quả ⇒ gửi lại / hai request đua nhau không bốc lại.
export const leafLucky = async (secret, email, period, k, p = leafChance(k)) => (await hmacU32(secret, `${email}|${period}|${k}|la-vang`)) / 2 ** 32 < p;

// Trả bonus 🪷 cho một danh hiệu (2 câu, đặt vào db.batch của nơi gọi). Mẫu y hệt sổ 'top' của top3Settle: sổ trước với số đã kẹp trần bằng SQL (SUM kind 'week'
// + kind 'top' cùng ngày chốt của người này, trần gộp; ví cộng đúng dòng sổ vừa ghi (changes = 1 + at = now). Trùng ref (chạy lại) ⇒ không ghi, không cộng.
// người chưa có ví (chưa từng mở Vườn Pet) vẫn nhận: câu ĐẦU tạo dòng players 0 🪷 (INSERT OR IGNORE, email là khoá chính ⇒ chạy lại / nhiều danh hiệu
// chỉ tạo một dòng), đặt TRƯỚC câu sổ để changes() của câu cộng ví vẫn là của câu sổ. name: tên hiện khi tạo ví (thiếu thì phần trước @).
// leafDay (chỉ lá vàng): thêm điều kiện dòng lá của mình hôm nay (at = now) là v = 2 ⇒ lần ghi lá bị từ chối (đã có người giữ) thì không tạo ví, không ghi sổ, không cộng ví.
export function weekPay(db, email, game, day, now, note, leafDay = null, name = null) {
  const ref = `week:${game}:${day}:${email}`, guard = leafDay ? ` AND EXISTS (SELECT 1 FROM week_scores WHERE email = ?1 AND game = 'leaf' AND day = ?9 AND v = 2 AND at = ?4)` : '';
  const nm = String(name || email.split('@')[0]).slice(0, 40);
  const mk = leafDay
    ? db.prepare(`INSERT OR IGNORE INTO players (email, name, seen_at, created_at) SELECT ?1, ?2, ?3, ?3 WHERE EXISTS (SELECT 1 FROM week_scores WHERE email = ?1 AND game = 'leaf' AND day = ?4 AND v = 2 AND at = ?3)`).bind(email, nm, now, leafDay)
    : db.prepare('INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES (?1, ?2, ?3, ?3)').bind(email, nm, now);
  const ins = db.prepare(`INSERT OR IGNORE INTO ledger (email, kind, amount, ref, day, at, note) SELECT ?1, 'week', g, ?2, ?3, ?4, ?5 FROM (SELECT MIN(?6, ?7 - COALESCE((SELECT SUM(amount) FROM ledger WHERE email = ?1 AND ((kind = 'week' AND ref LIKE ?8) OR (kind = 'top' AND ref LIKE ?10))), 0)) AS g) WHERE g > 0 AND EXISTS (SELECT 1 FROM players WHERE email = ?1)${guard}`);
  const b = [email, ref, vnDay(now), now, String(note).slice(0, 80), WEEK.bonus, WEEK.cap, `week:%:${day}:%`, leafDay, `top:%:${day}:%`]; // ?9 chỉ dùng khi leafDay
  return [
    mk,
    ins.bind(...b),
    db.prepare(`UPDATE players SET balance = balance + (SELECT amount FROM ledger WHERE kind = 'week' AND ref = ?1 AND at = ?2), ver = ver + 1 WHERE email = ?3 AND changes() = 1 AND EXISTS (SELECT 1 FROM ledger WHERE kind = 'week' AND ref = ?1 AND at = ?2)`).bind(ref, now, email),
  ];
}

// Kiểm body (K2): trả { game, v } hợp lệ hoặc null (route trả 400, không ghi). Không đọc email / name / ngày trong body.
export function parseWeek(body) {
  const game = body?.game, c = Object.hasOwn(WEEK.games, game) ? WEEK.games[game] : null;
  if (!c) return null;
  if (game === 'loto') { const n = body.n; return Number.isInteger(n) && n >= 0 && n <= 99 ? { game, n } : null; }
  const v = body.v ?? 1;
  return Number.isInteger(v) && v >= 0 && v <= c.max ? { game, v } : null;
}

// Ghi một lần (K4): một câu UPSERT. Gửi lặp cùng ngày ⇒ 0 dòng đổi. Trả { ok, counted } (+ gold cho lá).
export async function weekWrite(db, user, p, now, secret) {
  const day = vnDay(now), name = String(user.name || '').slice(0, 40), c = WEEK.games[p.game];
  if (p.game === 'loto') {
    if (p.n < c.minPlayers) return { ok: true, counted: false }; // bàn < 2 người: bỏ qua im lặng
    const r = await db.prepare(`INSERT INTO week_scores (email, game, day, v, name, at) VALUES (?1, 'loto', ?2, 1, ?3, ?4)
      ON CONFLICT (email, game, day) DO UPDATE SET v = week_scores.v + 1, name = excluded.name, at = excluded.at
      WHERE week_scores.v < ?5 AND excluded.at - week_scores.at >= ?6`).bind(user.email, day, name, now, c.max, c.gapMs).run();
    return { ok: true, counted: (r.meta?.changes || 0) > 0 };
  }
  if (!p.v) return { ok: true, counted: false };
  if (p.game === 'leaf') return leafWrite(db, user, day, name, now, secret);
  const r = await db.prepare(`INSERT INTO week_scores (email, game, day, v, name, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT (email, game, day) DO UPDATE SET v = excluded.v, name = excluded.name, at = excluded.at WHERE excluded.v > week_scores.v`).bind(user.email, p.game, day, p.v, name, now).run();
  return { ok: true, counted: (r.meta?.changes || 0) > 0 };
}

// Lá: 1 câu đọc (đã nhặt hôm nay? k = số lá đã nhặt trước đó trong kỳ? mình đã trúng kỳ này?) + 1 lần ghi: câu INSERT lá (không trúng), hoặc một db.batch
// [INSERT lá v = 2, sổ 'week', cộng ví] khi trúng. Dòng lá v = 1 (nhặt) hoặc 2 (trúng lá vàng). Mỗi người tối đa 1 dòng / ngày (PK) ⇒ tối đa 1 lượt bốc / ngày.
// "Kỳ này" = từ lần chốt thứ Năm 21:00 gần nhất (at ≥ lastClose(now)); khoá kỳ = ngày chốt kế tiếp (khớp ngày chốt top3Settle của kỳ đó, trần WEEK.cap gộp đúng kỳ).
async function leafWrite(db, user, day, name, now, secret) {
  const since = lastClose(now), period = vnDay(since + 7 * DAY);
  const q = await db.prepare(`SELECT (SELECT 1 FROM week_scores WHERE email = ?1 AND game = 'leaf' AND day = ?2) AS today,
    (SELECT COUNT(*) FROM week_scores WHERE email = ?1 AND game = 'leaf' AND day >= ?4 AND at >= ?3) AS k,
    (SELECT 1 FROM week_scores WHERE email = ?1 AND game = 'leaf' AND day >= ?4 AND v = 2 AND at >= ?3) AS mine,
    (SELECT 1 FROM week_scores WHERE day >= ?6 AND game = 'leaf' AND v = 2 AND at > ?5) AS held`).bind(user.email, day, since, vnDay(since), now - WEEK.leaf.days * DAY, vnDay(now - WEEK.leaf.days * DAY)).first(); // (email, game, day ≥ …): chỉ mục PK; held: chỉ mục day
  if (q?.today) return { ok: true, counted: false };
  const k = q?.k || 0, gold = !q?.held && !q?.mine && !isTester(user.email) && (await leafLucky(secret, user.email, period, k));
  if (!gold) { // không trúng, hoặc đang có người giữ (lượt vẫn tính: dòng v = 1 ⇒ k của mình vẫn tăng, lần sau dễ trúng hơn)
    const r = await db.prepare(`INSERT INTO week_scores (email, game, day, v, name, at) VALUES (?1, 'leaf', ?2, 1, ?3, ?4) ON CONFLICT (email, game, day) DO NOTHING`).bind(user.email, day, name, now).run();
    return { ok: true, counted: (r.meta?.changes || 0) > 0, gold: false };
  }
  // Trúng: GHI CÓ ĐIỀU KIỆN NGUYÊN TỬ (một batch = một transaction D1, tuần tự). v = 2 chỉ khi lúc ghi chưa có dòng v = 2 nào trong cửa sổ giữ; người khác vừa
  // giành trước (race) ⇒ dòng ghi v = 1 (lượt vẫn tính). Sổ 🪷 chỉ ghi khi đúng dòng của mình (email, ngày, at = now) là v = 2 ⇒ bị từ chối thì không trả 🪷.
  const holdFrom = now - WEEK.leaf.days * DAY;
  const rs = await db.batch([
    db.prepare(`INSERT INTO week_scores (email, game, day, v, name, at) SELECT ?1, 'leaf', ?2, CASE WHEN EXISTS (SELECT 1 FROM week_scores WHERE day >= ?6 AND game = 'leaf' AND v = 2 AND at > ?5) THEN 1 ELSE 2 END, ?3, ?4 WHERE 1
      ON CONFLICT (email, game, day) DO NOTHING RETURNING v`).bind(user.email, day, name, now, holdFrom, vnDay(holdFrom)),
    ...weekPay(db, user.email, 'leaf', period, now, `${WEEK_TITLES.leaf.label} (lá vàng ${day})`, day, name),
  ]);
  const counted = (rs[0]?.meta?.changes || 0) > 0, won = counted && rs[0]?.results?.[0]?.v === 2;
  return { ok: true, counted, gold: won, bonus: won && (rs[rs.length - 1]?.meta?.changes || 0) > 0 ? WEEK.bonus : 0 }; // câu cuối = cộng ví
}
// có `day >= ?2` để SQLite dùng chỉ mục week_scores_day (chỉ đọc ~3–4 ngày dòng), không quét cả bảng mỗi lần cache top3Last hết hạn.
export const LEAF_GOLD_SQL = `SELECT name, at, day FROM week_scores WHERE day >= ?2 AND game = 'leaf' AND v = 2 AND at > ?1 ORDER BY at DESC LIMIT 1`;
// Người đang giữ lá vàng KÈM email (chỉ dùng trong Worker: luật tối đa 2 danh hiệu, titlecap.js); không trả máy khách.
export async function leafHolder(db, now) {
  const from = now - WEEK.leaf.days * DAY;
  return (await db.prepare(`SELECT email, name, at FROM week_scores WHERE day >= ?2 AND game = 'leaf' AND v = 2 AND at > ?1 ORDER BY at DESC LIMIT 1`).bind(from, vnDay(from)).first()) || null;
}
// Lá vàng đang đeo ("người đầu tiên trong 3 ngày thôi, rồi tiếp tục như thế"): MỘT người giữ, trúng trong WEEK.leaf.days ngày gần nhất, đeo tới
// at + days. Không email.
export async function leafGold(db, now) {
  const from = now - WEEK.leaf.days * DAY;
  const { results } = await db.prepare(LEAF_GOLD_SQL).bind(from, vnDay(from)).all();
  return results.map((r) => ({ game: 'leaf', name: r.name, day: r.day, until: r.at + WEEK.leaf.days * DAY, ...WEEK_TITLES.leaf }));
}

// Xếp một game theo tổng tuần: nhiều hơn → đạt mức đó SỚM hơn (last nhỏ) → tên. Bỏ tài khoản test.
export const rank = (rows) => rows.filter((r) => !isTester(r.email) && r.s > 0).sort((a, b) => b.s - a.s || a.last - b.last || String(a.name).localeCompare(String(b.name)));

// Gym ("set điểm hiện tại, ai cao hơn thì lấy"): điểm = `fit` (Convex gymBoard, chỉ người checkin trong kỳ); người fit cao nhất nhận, hoà thì
// cùng nhận; bỏ tài khoản test / dòng sai kiểu / fit ≤ 0. Trả [{ name, fit }] (không email).
// gymTop: kèm email (chỉ dùng trả 🪷 trong Worker); gymWinners: bản không email để lưu kv / trả máy khách.
export function gymTop(gym) {
  const gs = (Array.isArray(gym) ? gym : []).filter((r) => r && typeof r.email === 'string' && typeof r.name === 'string' && Number.isFinite(r.fit) && r.fit > 0 && !isTester(r.email));
  if (!gs.length) return [];
  const top = Math.max(...gs.map((r) => r.fit));
  return gs.filter((r) => r.fit === top).map((r) => ({ email: r.email.toLowerCase(), name: r.name.slice(0, 40), fit: r.fit })).sort((a, b) => a.name.localeCompare(b.name));
}
export const gymWinners = (gym) => gymTop(gym).map(({ name, fit }) => ({ name, fit }));
// Cờ: boards.co = { vua: [{ name, email, elo, played, opps }], tuong, caro } (Convex coBoard). Mỗi trò: người Elo (làm tròn) cao nhất trong số đủ tư cách
// (WEEK.co.min, không tester, dòng đúng kiểu), hoà thì cùng nhận. Trả [{ game: 'co_<trò>', email, name, elo }] (email chỉ dùng trả 🪷 trong Worker).
const coOk = (co, g, m = WEEK.co.min) => (co && typeof co === 'object' && Array.isArray(co[g]) ? co[g] : [])
  .filter((r) => r && typeof r.email === 'string' && typeof r.name === 'string' && Number.isFinite(r.elo) && (r.played || 0) >= m.played && (r.opps || 0) >= m.opps && !isTester(r.email));
export function coTop(co) {
  const out = [];
  for (const g of CO_GAMES) {
    const ok = coOk(co, g);
    if (!ok.length) continue;
    const top = Math.max(...ok.map((r) => Math.round(r.elo)));
    for (const r of ok.filter((x) => Math.round(x.elo) === top).sort((a, b) => a.name.localeCompare(b.name))) out.push({ game: `co_${g}`, email: r.email.toLowerCase(), name: r.name.slice(0, 40), elo: top });
  }
  return out;
}
// Bản không email cho kv: { co_vua: [{ name, elo }], … } (chỉ trò có người nhận).
export function coGames(co) {
  const out = {};
  for (const w of coTop(co)) (out[w.game] ||= []).push({ name: w.name, elo: w.elo });
  return out;
}
// Người nhận thưởng 🪷 lúc chốt (thuần, test được): top 1 Bát / Lô tô / Karaoke (hoà đã tách bằng mốc đạt sớm hơn) + mọi người hoà điểm Gym cao nhất
// + mọi người hoà Elo cao nhất mỗi trò cờ (co = boards.co). Không tester.
export function weekWinners(rows, gym, co) {
  const by = (g) => (rows || []).filter((r) => r && r.game === g && typeof r.email === 'string');
  const out = [];
  for (const g of RANKED) { const w = rank(by(g))[0]; if (w) out.push({ game: g, email: w.email.toLowerCase(), name: w.name || w.email.split('@')[0] }); }
  for (const r of gymTop(gym)) out.push({ game: 'gym', email: r.email, name: r.name });
  for (const r of coTop(co)) out.push({ game: r.game, email: r.email, name: r.name });
  return out;
}
// Khoá danh hiệu game mới đi qua luật tối đa 2 (KHÔNG có 'leaf': lá vàng là quà ngẫu nhiên, ngoài luật).
// Upsert kv 'top3:last' / 'top3:extra': chỉ đè khi ngày chốt mới hơn, hoặc cùng ngày mà bản đang lưu CHƯA chốt cuối (finalAt, titlecap.js) ⇒ chạy lại chốt 21:00 sau 10:00 không xoá kết quả chốt cuối.
export const KV_NEWER = `json_extract(kv.v, '$.day') < json_extract(excluded.v, '$.day') OR (json_extract(kv.v, '$.day') = json_extract(excluded.v, '$.day') AND json_extract(kv.v, '$.finalAt') IS NULL)`;
export const WEEK_KEYS = [...RANKED, 'gym', ...CO_KEYS];
// Ứng viên danh hiệu game mới cho titlecap.js (thuần): nhóm theo hạng, hoà ⇒ cùng nhóm. Bát / Lô tô: mỗi người một nhóm (hoà đã tách bằng mốc đạt sớm hơn);
// Gym: hoà fit; cờ: hoà Elo làm tròn. Mỗi người { email (chữ thường), name, rank (hạng trong bảng; hoà cùng hạng), val (s / fit / elo) }. Không tester.
export function weekCands(rows, gym, co) {
  const by = (g) => (rows || []).filter((r) => r && r.game === g && typeof r.email === 'string'), out = {};
  const ranked = (gs) => gs.map((gr, i) => gr.map((c) => ({ ...c, rank: 1 + gs.slice(0, i).reduce((n, x) => n + x.length, 0) }))); // hạng có tính người hoà phía trên
  for (const g of RANKED) out[g] = rank(by(g)).map((r, i) => [{ email: r.email.toLowerCase(), name: r.name || r.email.split('@')[0], rank: i + 1, val: r.s }]);
  const gs = (Array.isArray(gym) ? gym : []).filter((r) => r && typeof r.email === 'string' && typeof r.name === 'string' && Number.isFinite(r.fit) && r.fit > 0 && !isTester(r.email))
    .map((r) => ({ email: r.email.toLowerCase(), name: r.name.slice(0, 40), val: r.fit })).sort((a, b) => b.val - a.val || a.name.localeCompare(b.name));
  out.gym = ranked(groupBy(gs, (r) => r.val));
  for (const g of CO_GAMES) {
    const ok = coOk(co, g).map((r) => ({ email: r.email.toLowerCase(), name: r.name.slice(0, 40), val: Math.round(r.elo) })).sort((a, b) => b.val - a.val || a.name.localeCompare(b.name));
    out[`co_${g}`] = ranked(groupBy(ok, (r) => r.val));
  }
  return out;
}
// Dòng GROUP BY week_scores (Bát / Lô tô / lá) + dòng 🎤 Karaoke (karaRowsRead) cho kỳ [from, to). Karaoke đọc lỗi (bảng chưa có / D1 lỗi) thì bỏ phần đó,
// không chặn Bát / Lô tô (log `[top3] đọc karaoke lỗi`); chạy lại POST /admin/top3-settle trao bù được (sổ UNIQUE).
export async function weekRowsRead(db, from, to) {
  const rows = (await db.prepare(`SELECT game, email, MAX(name) AS name, SUM(v) AS s, MAX(at) AS last FROM week_scores WHERE day >= ?1 AND day <= ?2 GROUP BY game, email`)
    .bind(vnDay(from), vnDay(to - 1)).all()).results;
  let kara = [];
  try { kara = await karaRowsRead(db, vnDay(to)); } catch (e) { console.error('[top3] đọc karaoke lỗi', String(e?.message || e)); }
  return [...rows, ...kara];
}
// 🎤 Karaoke: MỘT câu đọc theo chỉ mục (period, email) của karaoke_plays (khoá kỳ = ngày chốt thứ Năm, src/karaoke.js periodOf). Mỗi (người, bài) lấy lần
// điểm cao nhất (hoà điểm: lần sớm hơn), cộng `top` bài cao nhất; `last` = lúc đạt bài muộn nhất trong số đó (mốc đạt tổng); `n` = số bài khác nhau.
export const KARA_WEEK_SQL = `WITH p AS (SELECT email, name, song, score, at, ROW_NUMBER() OVER (PARTITION BY email, song ORDER BY score DESC, at) k FROM karaoke_plays WHERE period = ?1),
  b AS (SELECT email, name, song, score s, at FROM p WHERE k = 1),
  r AS (SELECT email, name, s, at, ROW_NUMBER() OVER (PARTITION BY email ORDER BY s DESC, at) rn FROM b)
  SELECT email, MAX(name) AS name, SUM(s) AS s, MAX(at) AS last, (SELECT COUNT(*) FROM b WHERE b.email = r.email) AS n FROM r WHERE rn <= ?2 GROUP BY email`;
export const karaRowsRead = async (db, period) => karaRows((await db.prepare(KARA_WEEK_SQL).bind(period, WEEK.karaoke.top).all()).results);
// Thuần: chỉ người đủ ≥ WEEK.karaoke.min bài khác nhau; dạng dòng như week_scores GROUP BY (game 'karaoke'). Tester lọc ở rank().
export const karaRows = (rows) => (rows || []).filter((r) => r && typeof r.email === 'string' && Number.isFinite(r.s) && (r.n || 0) >= WEEK.karaoke.min)
  .map((r) => ({ game: 'karaoke', email: r.email, name: r.name, s: r.s, last: r.last, n: r.n }));
const payAll = (db, winners, day, now) => winners.flatMap((w) => weekPay(db, w.email, w.game, day, now, `${WEEK_TITLES[w.game].label} tuần ${day}`, null, w.name));
// Phần thuần của chốt (test được): rows = kết quả GROUP BY, gym = boards.gym từ Convex, prev = kv 'top3:extra' cũ (hoặc null).
// Lá vàng KHÔNG bốc ở đây (quà trao ngay lúc nhặt, leafWrite); dòng leaf chỉ để có dữ liệu. prev: kv cũ, giữ chữ ký cho tương thích.
// holders (kỳ có luật tối đa 2, titlecap.js; { game: [{ email, name, rank, val }] }): Bát / Lô tô thêm `title: true` ở dòng người ĐEO (award giữ theo hạng);
// Gym / cờ chỉ lưu người đeo. Không holders = luật cũ (kỳ trước 12/11).
export function weekPlan(rows, gym, prev, period, co, holders = null) {
  const { from, to, day } = period, by = (g) => (rows || []).filter((r) => r && r.game === g && typeof r.email === 'string');
  const out = { day, from, to, games: {}, ...(holders ? { cap: TITLE_CAP.max } : {}) };
  for (const g of RANKED) {
    const hs = new Set((holders?.[g] || []).map((c) => c.email));
    const list = rank(by(g)).map((r, i) => {
      const o = { rank: i + 1, name: r.name || r.email.split('@')[0], s: r.s, award: i === 0 ? 1 : 0 };
      if (holders && hs.has(r.email.toLowerCase())) o.title = true;
      return o;
    }).filter((o, i) => i < WEEK.show || o.title);
    if (list.length) out.games[g] = list;
  }
  if (holders) {
    if (holders.gym?.length) out.games.gym = holders.gym.map(({ name, val }) => ({ name, fit: val }));
    for (const k of CO_KEYS) if (holders[k]?.length) out.games[k] = holders[k].map(({ name, val }) => ({ name, elo: val }));
    return out;
  }
  const gymTop = gymWinners(gym);
  if (gymTop.length) out.games.gym = gymTop;
  Object.assign(out.games, coGames(co));
  return out;
}

// Chốt điểm tuần game mới (gọi trong top3Settle, sau batch 🪷, bọc try/catch ở nơi gọi). co = boards.co (Convex cũ không gửi ⇒ không có cờ).
// pre (top3Settle, kỳ áp luật tối đa 2): { rows: dòng GROUP BY đã đọc trước (null nếu đọc lỗi), holders } (titlecap.js, chung với 4 game cũ).
// Đọc lỗi lúc đó (Bát / Lô tô không vào lượt chung) thì đọc lại ở đây, Bát / Lô tô đeo theo người đạt tự nhiên (đường lỗi hiếm).
export async function weekSettle(env, now, period, gym, co, pre = null) {
  const db = env.DB, { from, to, day } = period;
  const rows = pre?.rows || (await weekRowsRead(db, from, to));
  let holders = pre?.holders || null;
  if (holders) {
    const cands = weekCands(rows, gym, co), miss = WEEK_KEYS.filter((k) => !Object.hasOwn(holders, k) && cands[k]?.length);
    if (miss.length) holders = { ...holders, ...Object.fromEntries(miss.map((k) => [k, cands[k][0]])) };
  }
  let prev = null;
  try { prev = JSON.parse((await db.prepare(`SELECT v FROM kv WHERE k = 'top3:extra'`).first())?.v || 'null'); } catch { prev = null; }
  const plan = { ...weekPlan(rows, gym, prev, period, co, holders), settledAt: now, ...(co ? { coPaidAt: now } : {}) }, win = weekWinners(rows, gym, co); // 🪷 theo người đứng đầu GỐC ("chỉ nhường danh hiệu, ko cần đổi công đức"): luật nhường chỉ đổi người đeo
  await db.batch([
    db.prepare(`INSERT INTO kv (k, v) VALUES ('top3:extra', ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v WHERE ${KV_NEWER}`).bind(JSON.stringify(plan)),
    db.prepare(`DELETE FROM week_scores WHERE day < ?1`).bind(vnDay(now - WEEK.keepDays * DAY)),
    ...payAll(db, win, day, now), // 🪷 danh hiệu Bát / Lô tô / Gym / cờ: cùng batch với kv (chạy lại: trùng ref ⇒ không trả đôi)
  ]);
  return { ...plan, paid: win.map((w) => ({ game: w.game, name: w.name })) };
}

// Trao RIÊNG một phần game mới cho kỳ đã chốt (không đụng kv 'top3:last' / sổ 'top' / 4 game cũ, không đọc week_scores): đọc kv 'top3:extra' cũ rồi ghi lại
// với games của phần đó (giữ nguyên các game khác nếu cùng ngày chốt) + trả 🪷 (sổ 'week', ref UNIQUE ⇒ chạy lại bao nhiêu lần cũng chỉ trả một lần), một db.batch.
// keys: khoá games thay thế; games: giá trị mới (thiếu khoá ⇒ xoá); flags: dấu đã trao (cron trao bù đọc để bỏ qua).
async function weekMerge(env, now, period, keys, games0, win, flags) {
  const db = env.DB, { from, to, day } = period;
  // Kỳ từ 12/11 (có ảnh chụp 21:00): trao riêng một phần không cho, chạy lại cả kỳ bằng POST /admin/top3-settle (idempotent). Kỳ 05/11 (trao bù Gym / cờ cũ): cho, và xoá
  // ảnh chụp bù của kỳ để lần đọc kế dựng lại từ kv mới (titlecap.js áp ngay).
  if (capOn(to) && to > TITLE_CAP.from) throw new Error('top3: kỳ có luật tối đa 2 danh hiệu, chạy lại cả kỳ bằng POST /admin/top3-settle');
  let prev = null;
  try { prev = JSON.parse((await db.prepare(`SELECT v FROM kv WHERE k = 'top3:extra'`).first())?.v || 'null'); } catch { prev = null; }
  const base = prev && prev.day === day ? prev : { day, from, to, games: {} }, games = { ...(base.games || {}) };
  for (const k of keys) { if (games0[k]?.length) games[k] = games0[k]; else delete games[k]; }
  const plan = { ...base, day, from, to, games, ...flags, settledAt: base.settledAt ?? now };
  await db.batch([
    db.prepare(`INSERT INTO kv (k, v) VALUES ('top3:extra', ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v WHERE ${KV_NEWER}`).bind(JSON.stringify(plan)),
    ...payAll(db, win, day, now),
    ...(capOn(to) ? [db.prepare(`DELETE FROM kv WHERE k = ?1`).bind(`top3:pending:${day}`)] : []),
  ]);
  return { ...plan, paid: win.map((w) => ({ game: w.game, name: w.name })) };
}
// Gym (kỳ 21:00 05/11 đã chốt 4 game cũ trước khi có code này). gymPaidAt: bản có thưởng đã chạy (cron trao bù bỏ qua).
export const weekSettleGym = (env, now, period, gym) => weekMerge(env, now, period, ['gym'], { gym: gymWinners(gym) }, weekWinners([], gym), { gymAt: now, gymPaidAt: now });
// Cờ ("có danh hiệu là có thưởng", trao bù kỳ 05/11): 3 trò cờ + 🪷; coPaidAt: đã trao (cron trao bù bỏ qua).
export const weekSettleCo = (env, now, period, co) => weekMerge(env, now, period, CO_KEYS, coGames(co), weekWinners([], [], co), { coPaidAt: now });

// Danh hiệu trên thẻ tên từ kv 'top3:extra' (không email). Hiệu lực tới lần chốt kế (+ tối đa 1 ngày chờ chạy bù), như top3Last.
export function weekTitles(extra, now, hideGames = null) {
  if (!extra || typeof extra !== 'object' || !Number.isFinite(extra.to)) return [];
  const until = extra.to + 7 * DAY;
  if (now >= until + DAY) return [];
  const t = (game, name) => ({ game, name, day: extra.day, until, ...WEEK_TITLES[game] }), g = extra.games || {}, out = [];
  const hide = new Set(hideGames || []); // G2: game đang chờ chốt cuối thì không lên thẻ tên
  for (const k of RANKED) if (!hide.has(k)) for (const r of g[k] || []) if (extra.cap ? r.title : r.award === 1) out.push(t(k, r.name)); // cap: kỳ áp tối đa 2 danh hiệu (titlecap.js)
  if (!hide.has('gym')) for (const r of g.gym || []) out.push(t('gym', r.name));
  for (const k of CO_KEYS) if (!hide.has(k)) for (const r of g[k] || []) out.push(t(k, r.name));
  return out;
}
