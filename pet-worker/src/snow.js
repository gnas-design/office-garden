// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ⛄ Ném Tuyết Văn Phòng bước 2: vé đóng băng do relay ký + POST /snow/freeze (+🪷), GET /snow/me, POST /admin/snow-cfg.
// Thiết kế; 8e.
// - N1: máy người chơi KHÔNG khai người bị ném: body chỉ có `tk` = vé relay ký bằng SNOW_SECRET (chung relay + Worker; chủ sản phẩm tự đặt, không có trong code)
//   trên {by, to, at, nonce, exp}; relay chỉ ký khi đếm đủ 3 cú trúng trong 60 s mà cả hai đang bật ⛄. Chưa đặt SNOW_SECRET ⇒ 409 'tat' (tắt thưởng an toàn).
// - N2: trần ngày = ref `snow_freeze` '<băm người ném>:<ngày VN>:<1..cfg.day>' UNIQUE + cộng ví có `ver` + GUARD cùng một batch; ≤ 1 lần / 10 s đọc từ D1.
// - N3: ref / note chỉ có băm + tên, không email. N4: tên trùng ⇒ 'ten-mo-ho'. N5: thành viên + không phải tài khoản thử cả hai phía. N8: cfg kẹp (snowCfg).
// - Chống dùng lại vé: dòng `snow_tk` ref = nonce (UNIQUE), 0 🪷 (GET /wallet không trả loại này).
import { verifySnow } from './snowTicket.js';
import { vnDay } from './time.js';
import { xmOpen } from './shop.js';
import { isTester } from './testers.js';
import { SN, snowCfg, inSlots } from '../../src/season/snow-rules.js';

export class SnowErr extends Error { constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; this.snow = true; } }
const fail = (status, code, extra) => { throw new SnowErr(status, code, extra); };
const GUARD = 'INSERT INTO txn_guard(ok) SELECT 0 WHERE changes() = 0';
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
const isConflict = (e) => /CHECK constraint failed: ok = 1/.test(String(e?.message || e));
const isUnique = (e) => /UNIQUE constraint failed: ledger/.test(String(e?.message || e));
const TRIES = 2, backoff = () => new Promise((r) => setTimeout(r, 15 + Math.random() * 60));

const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`sn:${s}`)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);

// ---------- Cài đặt admin (kv 'snow-cfg', cache 60 s trong isolate như 'farm-event') ----------
let CFG = { at: -1e15, v: null };
async function cfgOf(db, now) {
  if (now - CFG.at > 60_000) CFG = { at: now, v: snowCfg(J((await db.prepare("SELECT v FROM kv WHERE k = 'snow-cfg'").first())?.v, null)) };
  return CFG.v;
}
let TOP = { at: -1e15, day: '', v: null };
async function topOf(db, now) { // ⛄ Tuyết thủ hôm nay: chỉ tên + số lần (bảo mật), cache 60 s
  const day = vnDay(now);
  if (TOP.day !== day || now - TOP.at > 60_000) {
    const r = await db.prepare("SELECT l.email, p.name, COUNT(*) AS n, MIN(l.at) AS a FROM ledger l LEFT JOIN players p ON p.email = l.email WHERE l.day = ? AND l.kind = 'snow_freeze' GROUP BY l.email ORDER BY n DESC, a ASC LIMIT 3").bind(day).all();
    const row = r.results.find((x) => x.name && !isTester(x.email));
    TOP = { at: now, day, v: row ? { name: row.name, n: row.n } : null };
  }
  return TOP.v;
}
export const _test = { reset() { CFG = { at: -1e15, v: null }; TOP = { at: -1e15, day: '', v: null }; meAt.clear(); } };

// ---------- GET /snow/me: cài đặt + trạng thái thưởng của mình (client gọi khi nạp cổng ⛄, ≤ 1 lần / 15 phút) ----------
// ≤ 1 lần / 10 s / email trong isolate (như karaRate), vượt ⇒ 429 trước khi đọc / ghi D1.
const meAt = new Map();
export function snowMeRate(email, now) {
  const t = meAt.get(email);
  if (t != null && now >= t && now - t < SN.RATE_MS) return true;
  if (meAt.size > 2000) meAt.clear();
  meAt.set(email, now); return false;
}
async function me(env, user, now) {
  if (snowMeRate(user.email, now)) fail(429, 'rate');
  const db = env.DB, cfg = await cfgOf(db, now), season = xmOpen(now);
  // Trong mùa: tạo dòng ví nếu chưa có (INSERT OR IGNORE), để người chưa từng vào Vườn Pet vẫn tra được tên khi bị đóng băng (POST /snow/freeze tìm email theo tên).
  if (season && user.member) await db.prepare('INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES (?, ?, ?, ?)').bind(user.email, user.name, now, now).run();
  const n = (await db.prepare("SELECT COUNT(*) AS n FROM ledger WHERE day = ? AND kind = 'snow_freeze' AND email = ?").bind(vnDay(now), user.email).first())?.n || 0;
  return { now, cfg, season, open: !!cfg.on && season && inSlots(now, cfg), reward: !!env.SNOW_SECRET && cfg.lotus > 0 && cfg.day > 0, n, top: season ? await topOf(db, now) : null };
}

// ---------- POST /snow/freeze { tk } ----------
async function freeze(env, user, now, b) {
  const db = env.DB;
  if (typeof b?.tk !== 'string' || b.tk.length > 600) fail(400, 'bad');
  if (!env.SNOW_SECRET) fail(409, 'tat'); // chủ sản phẩm chưa đặt secret: không thưởng, không crash
  const p = await verifySnow(b.tk, env.SNOW_SECRET, now);
  if (!p) fail(400, 've-sai');
  if (p.by !== user.name) fail(403, 've-nguoi-khac');
  if (p.to === p.by) fail(400, 'bad');
  if (!user.member) fail(403, 'member');
  if (isTester(user.email)) fail(409, 'test');
  const cfg = await cfgOf(db, now);
  if (!cfg.on || !xmOpen(now) || !inSlots(p.at, cfg)) fail(409, 'ngoai-gio'); // khung giờ theo lúc relay ký vé
  // N4: tên → email; tên trùng (players.name không UNIQUE) thì từ chối, không đoán.
  const rows = (await db.prepare('SELECT email, name FROM players WHERE name IN (?, ?)').bind(p.by, p.to).all()).results;
  const byRows = rows.filter((r) => r.name === p.by), toRows = rows.filter((r) => r.name === p.to);
  if (toRows.length > 1 || byRows.length > 1 || (byRows.length === 1 && byRows[0].email !== user.email)) fail(409, 'ten-mo-ho');
  if (!toRows.length) fail(409, 'khong-ro');
  const toEmail = toRows[0].email;
  if (toEmail === user.email) fail(400, 'bad');
  if (isTester(toEmail)) fail(409, 'test'); // N5: người bị là tài khoản thử ⇒ 0 🪷
  const ros = J((await db.prepare("SELECT v FROM kv WHERE k = 'roster'").first())?.v, null);
  if (Array.isArray(ros?.emails) && !ros.emails.includes(toEmail)) fail(403, 'member'); // N5: người bị phải trong team (roster Convex ký); chưa có roster thì bỏ qua
  if (!cfg.lotus || !cfg.day) fail(409, 'het-ngay', { cap: true, n: 0, day: cfg.day }); // admin tắt thưởng (0 🪷 hoặc trần 0)
  const today = vnDay(now), hb = await hash(user.email), pair = `${hb}:${await hash(toEmail)}`;
  if (!byRows.length) await db.prepare('INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES (?, ?, ?, ?)').bind(user.email, user.name, now, now).run();
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (attempt) await backoff();
    if (await db.prepare("SELECT 1 AS x FROM ledger WHERE kind = 'snow_tk' AND ref = ?").bind(p.nonce).first()) fail(409, 'da-tinh');
    const w = await db.prepare('SELECT ver FROM players WHERE email = ?').bind(user.email).first();
    const led = (await db.prepare("SELECT at, note FROM ledger WHERE day = ? AND kind = 'snow_freeze' AND email = ?").bind(today, user.email).all()).results;
    const n = led.length;
    if (n >= cfg.day) fail(409, 'het-ngay', { cap: true, n, day: cfg.day });
    if (led.some((r) => now - r.at < SN.RATE_MS)) fail(429, 'cham'); // ≤ 1 lần / 10 s, đọc D1 (không tin bộ nhớ isolate)
    if (led.filter((r) => J(r.note, {})?.pair === pair).length >= cfg.pair) fail(409, 'het-cap', { to: p.to });
    const stmts = [
      db.prepare("INSERT INTO ledger (email, kind, amount, ref, day, at, note) VALUES (?, 'snow_freeze', ?, ?, ?, ?, ?)").bind(user.email, cfg.lotus, `${hb}:${today}:${n + 1}`, today, now, JSON.stringify({ pair, to: p.to })),
      db.prepare("INSERT INTO ledger (email, kind, amount, ref, day, at, note) VALUES (?, 'snow_tk', 0, ?, ?, ?, NULL)").bind(user.email, p.nonce, today, now),
      db.prepare('UPDATE players SET balance = balance + ?, ver = ver + 1 WHERE email = ? AND ver = ?').bind(cfg.lotus, user.email, w.ver), db.prepare(GUARD),
    ];
    try {
      await db.batch(stmts);
      TOP.at = -1e15;
      return { now, ok: true, lotus: cfg.lotus, n: n + 1, day: cfg.day, cap: n + 1 >= cfg.day, to: p.to };
    } catch (e) {
      if (!(isConflict(e) || isUnique(e))) throw e; // ghi chen (ví đổi / hai request cùng lấy một n): đọc lại, tính lại; vé đã dùng thì lần sau trả 'da-tinh'
      if (attempt === TRIES - 1) fail(409, 'busy');
    }
  }
  return fail(409, 'busy');
}

// ---------- POST /admin/snow-cfg { cfg } (chỉ admin; Worker kẹp) ----------
async function adminCfg(env, user, now, b) {
  if (!user.admin) fail(403, 'admin');
  const cfg = snowCfg(b?.cfg);
  await env.DB.prepare("INSERT INTO kv (k, v) VALUES ('snow-cfg', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(cfg)).run();
  CFG = { at: now, v: cfg };
  return { now, cfg };
}

export const SNOW_ROUTES = {
  'GET /snow/me': (req, env, u, now) => me(env, u, now),
  'POST /snow/freeze': (req, env, u, now, b) => freeze(env, u, now, b),
  'POST /admin/snow-cfg': (req, env, u, now, b) => adminCfg(env, u, now, b),
};
