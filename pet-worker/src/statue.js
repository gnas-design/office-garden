// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🏆 Tượng vàng "Chiến thần dọn phân ×7" + "tạm gác xẻng"; điều kiện.
// Bảng D1 statues (mỗi email một tượng) + rests (khoá email + ngày đạt ×7), migration 0017. Không relay, không route ghi mới:
// - Chốt: titles() (index.js) gọi statueStmts() lúc trao Chiến thần ngày thứ 7 liên tiếp ⇒ các câu ghi nằm CÙNG batch với dòng sổ 'title' của ngày đó.
// - Avatar: máy chủ tự lấy từ Convex (POST /statue/avatar, khoá TOP3_SECRET, Convex lọc cleanAvatar) ở lần đọc vườn sau khi chốt; lọc lại + ≤ 1 KB rồi mới lưu.
//   Không có đường nào để máy người chơi gửi avatar tượng. Convex lỗi: để trống, thử lại sau 10 phút; máy khách vẽ dáng mặc định.
// - +200 🪷 mỗi ngày tạm gác: restPay() ở GET /garden, một dòng ledger 'rest' ref '<email>:<ngày VN>' (UNIQUE), cộng ví chỉ khi dòng vừa ghi; ≤ 7 dòng / lần; trả bù ngày chưa mở.
// - Chặn dọn: restUntil() ở POST /act bỏ act 'clean' / 'pile' của người đang tạm gác.
import { DAY, HOUR, vnDay, dayStart, addDays, weekday } from './time.js';

export const STATUE = { streak: 7, restPay: 200, restMaxDays: 7, avatarMax: 1024, avatarRetryMs: 10 * 60_000, cacheMs: 60_000 };

/** Chuỗi ngày Chiến thần liên tiếp kết thúc ở `day` (gồm `day`), từ danh sách ngày đã có badge (chưa gồm `day`). */
export function streakEnding(day, days) {
  const set = new Set(days); let n = 1;
  for (let d = addDays(day, -1); set.has(d); d = addDays(d, -1)) n++;
  return n;
}
/**
 * ×N trên huy hiệu 💩 Chiến thần (CS-20261115-03: "x4 nghĩa là 4 ngày liên tục"): số ngày LIỀN NHAU `email` làm top 1 dọn phân, kết thúc ở `prev`
 * (hôm qua giờ VN, ngày của danh hiệu đang đeo; hôm nay chưa chốt nên không tính). Đứt một ngày thì về 1. Cùng nguồn với tượng ×7 (clean_stats qua dailyTops,
 * không từ badges: badge trao lười nên ngày không ai mở vườn thiếu badge, làm đứt chuỗi sai). Một câu đọc 60 ngày; titles() cache theo ngày nên ≤ 1 lần / isolate / ngày.
 */
export async function cleanerStreak(db, email, prev, isTester) {
  const tops = await dailyTops(db, addDays(prev, -60), prev, isTester);
  if (tops.get(prev) !== email) return 1;
  return streakEnding(prev, [...tops].filter(([d, e]) => e === email && d !== prev).map(([d]) => d));
}
/** Hạn tạm gác: 21:00 giờ VN thứ Năm ĐẦU TIÊN sau khi đã đủ 7 ngày kể từ lúc chốt (≥ 7 ngày với mọi ngày chốt).
 *  Ví dụ chốt thứ Năm 12/11 09:00 ⇒ 21:00 thứ Năm 19/11; chốt thứ Sáu 13/11 ⇒ 21:00 thứ Năm 26/11. */
export function restUntilOf(atMs) {
  const min = atMs + 7 * DAY;
  let day = vnDay(min);
  while (weekday(day) !== 4) day = addDays(day, 1);
  let t = dayStart(day) + 21 * HOUR;
  if (t < min) t += 7 * DAY;
  return t;
}
/** Người dọn nhiều nhất từng ngày trong [from, to] từ clean_stats (cùng cách xếp với titles(): n giảm, at sớm hơn, rồi tên; bỏ tài khoản test). */
export async function dailyTops(db, from, to, isTester = () => false) {
  const rows = (await db.prepare('SELECT c.day, c.email, p.name, c.n, c.at FROM clean_stats c LEFT JOIN players p ON p.email = c.email WHERE c.day >= ? AND c.day <= ? AND c.n > 0').bind(from, to).all()).results
    .filter((r) => !isTester(r.email)).map((r) => ({ ...r, name: r.name || r.email.split('@')[0] }));
  const by = new Map();
  for (const r of rows) { const b = by.get(r.day); if (!b || r.n > b.n || (r.n === b.n && ((r.at ?? Infinity) < (b.at ?? Infinity) || ((r.at ?? Infinity) === (b.at ?? Infinity) && r.name.localeCompare(b.name) < 0)))) by.set(r.day, r); }
  return new Map([...by].map(([d, r]) => [d, r.email]));
}
/** Các ngày VN được +200: từ ngày chốt tới ngày hết hạn (gồm), tối đa 7 ngày. */
export function restDays(atMs, untilMs) {
  const out = [], end = vnDay(untilMs);
  for (let d = vnDay(atMs); d <= end && out.length < STATUE.restMaxDays; d = addDays(d, 1)) out.push(d);
  return out;
}
/** Lọc avatar từ Convex: chỉ khoá chữ cái ≤ 16 ký tự, giá trị chuỗi ≤ 32 ký tự, ≤ 24 món, JSON ≤ 1 KB; không đạt thì null. */
export function cleanStatueAvatar(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  const out = {};
  for (const [k, v] of Object.entries(a).slice(0, 24)) if (/^[a-zA-Z]{1,16}$/.test(k) && k !== 'gym' && typeof v === 'string' && v.length <= 32 && /^[#\w:-]*$/.test(v)) out[k] = v;
  const s = JSON.stringify(out);
  return Object.keys(out).length && s.length <= STATUE.avatarMax ? s : null;
}

/**
 * Câu ghi tượng + hạn tạm gác cho người vừa nhận Chiến thần của `prev` (gọi TRƯỚC batch trao danh hiệu, đọc badges cũ).
 * Trả [] khi chuỗi < 7, hoặc đã có hạn tạm gác trong chuỗi này (không chốt hai lần). Các câu chạy trong batch của titles() nên ledger trùng thì lùi cả.
 */
export async function statueStmts(db, w, prev, now, isTester) {
  // Chuỗi đếm từ clean_stats, không từ badges: ngày không ai mở vườn (chưa trao badge) không làm đứt chuỗi. Xét 40 ngày gần nhất.
  const tops = await dailyTops(db, addDays(prev, -40), prev, isTester);
  const days = [...tops].filter(([d, e]) => e === w.email && d !== prev).map(([d]) => d);
  const n = streakEnding(prev, days);
  if (n < STATUE.streak) return [];
  const start = addDays(prev, -(n - 1));
  if (await db.prepare('SELECT 1 FROM rests WHERE email = ? AND day >= ?').bind(w.email, start).first()) return []; // chuỗi này đã chốt ×7 (chuỗi dài hơn 7 khi tạm gác lỗi): không chốt lại
  const until = restUntilOf(now);
  return [
    db.prepare(`INSERT INTO statues (email, name, seq, at, last, from_day, days, times) VALUES (?1, ?2, (SELECT COALESCE(MAX(seq), 0) + 1 FROM statues), ?3, ?3, ?4, ?5, 1)
      ON CONFLICT(email) DO UPDATE SET name = excluded.name, last = excluded.last, from_day = excluded.from_day, days = MAX(days, excluded.days), times = times + 1`).bind(w.email, w.name, now, start, n),
    db.prepare('INSERT INTO rests (email, day, at, until) VALUES (?, ?, ?, ?)').bind(w.email, prev, now, until),
  ];
}

/** Hạn tạm gác còn hiệu lực của email (ms) hoặc 0. */
export async function restUntil(db, email, now) {
  const r = await db.prepare('SELECT until FROM rests WHERE email = ? AND until > ? ORDER BY until DESC LIMIT 1').bind(email, now).first();
  return r?.until || 0;
}

/**
 * GET /garden: trả bù +200 🪷 cho các ngày tạm gác đã tới (≤ 7 / lần, khoá email + ngày), rồi trả { ban, restPaid } cho chính người gọi.
 * Chỉ đọc 1 dòng rests khi không tạm gác. Mỗi ngày một cặp câu: INSERT OR IGNORE sổ ⇒ cộng ví chỉ khi câu vừa rồi thật sự ghi (changes() = 1, cùng batch).
 */
export async function restPay(db, email, now, hasPlayer = true) {
  const r = await db.prepare('SELECT day, at, until FROM rests WHERE email = ? AND until > ? ORDER BY until DESC LIMIT 1').bind(email, now - 8 * DAY).first();
  if (!r) return { ban: null, restPaid: null };
  const today = vnDay(now), due = restDays(r.at, r.until).filter((d) => d <= today);
  let paid = 0;
  if (due.length && hasPlayer) {
    const refs = due.map((d) => `${email}:${d}`);
    const have = new Set((await db.prepare(`SELECT ref FROM ledger WHERE kind = 'rest' AND ref IN (${refs.map(() => '?').join(',')})`).bind(...refs).all()).results.map((x) => x.ref));
    const miss = due.filter((d) => !have.has(`${email}:${d}`));
    if (miss.length) {
      const stmts = miss.flatMap((d) => [
        db.prepare("INSERT OR IGNORE INTO ledger (email, kind, amount, ref, day, at, note) VALUES (?, 'rest', ?, ?, ?, ?, 'Tượng vàng · tạm gác xẻng')").bind(email, STATUE.restPay, `${email}:${d}`, today, now),
        db.prepare("UPDATE players SET balance = balance + ?1, ver = ver + 1 WHERE email = ?2 AND changes() = 1 AND EXISTS (SELECT 1 FROM ledger WHERE kind = 'rest' AND ref = ?3 AND at = ?4)").bind(STATUE.restPay, email, `${email}:${d}`, now), // bảo mật: chỉ cộng khi dòng sổ vừa ghi (at = now)
      ]);
      const res = await db.batch(stmts);
      for (let i = 1; i < res.length; i += 2) if (res[i].meta?.changes) paid += STATUE.restPay;
    }
  }
  const active = r.until > now;
  const todayRow = due.includes(today);
  return {
    ban: active ? { until: r.until, day: Math.min(STATUE.restMaxDays, Math.max(1, Math.floor((dayStart(today) - dayStart(vnDay(r.at))) / DAY) + 1)) } : null,
    restPaid: todayRow ? { day: today, amount: paid || STATUE.restPay } : null,
    paid,
  };
}

let CACHE = { at: 0, v: null };
export const resetStatueCache = () => { CACHE = { at: 0, v: null }; };
/** Danh sách tượng cho máy khách (chỉ đọc; cache isolate 60 s). Điền bù avatar còn trống (≤ 1 lần gọi Convex / lần đọc, giãn 10 phút khi lỗi). */
export async function statuesView(env, now) {
  const db = env.DB;
  if (CACHE.v && now - CACHE.at < STATUE.cacheMs) return CACHE.v;
  let rows;
  try { rows = (await db.prepare('SELECT s.*, (SELECT MAX(until) FROM rests r WHERE r.email = s.email) AS until FROM statues s ORDER BY seq').all()).results; }
  catch (e) { console.error('[statue] đọc lỗi (chưa chạy migration 0017?)', String(e?.message || e)); return []; }
  const need = rows.find((r) => !r.avatar && !(r.avatar_try > now - STATUE.avatarRetryMs));
  if (need) {
    const av = await fetchAvatar(env, need.email).catch((e) => { console.error('[statue] lấy avatar lỗi', String(e?.message || e)); return null; });
    await db.prepare('UPDATE statues SET avatar = COALESCE(avatar, ?), avatar_try = ? WHERE email = ?').bind(av, now, need.email).run().catch(() => {});
    if (av) need.avatar = av;
  }
  const v = rows.map((r) => {
    let avatar = null; try { avatar = r.avatar ? JSON.parse(r.avatar) : null; } catch { /* hỏng: vẽ mặc định */ }
    return { name: r.name, at: r.at, last: r.last, from: dayStart(r.from_day), days: r.days, times: r.times, avatar, until: r.until || 0 };
  });
  CACHE = { at: need && !need.avatar ? now - STATUE.cacheMs + 10_000 : now, v }; // vừa thiếu avatar: cache ngắn
  return v;
}
// Convex http /statue/avatar (convex/http.js): { email } ⇒ { avatar } đã qua cleanAvatar. Khoá dùng chung TOP3_SECRET (đường chốt top 3 tuần).
async function fetchAvatar(env, email) {
  if (!env.CONVEX_SITE_URL || !env.TOP3_SECRET) return null;
  const res = await fetch(`${env.CONVEX_SITE_URL.replace(/\/+$/, '')}/statue/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${env.TOP3_SECRET}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email }), signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`convex ${res.status}`);
  return cleanStatueAvatar((await res.json())?.avatar);
}
