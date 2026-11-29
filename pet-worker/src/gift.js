// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎁 Quà 🪷 của admin cho cả đội + 📣 thông báo một lần (spec mục "Quà admin và thông báo").
// KHÔNG migration: sổ `ledger` có sẵn (kind 'gift' mới, cột kind không có CHECK), thông báo nằm ở `kv` khoá 'notice'.
// - POST /admin/gift { id, amount, exclude: [email], dryRun, emails?, names?, notice? } (chỉ admin):
//   người nhận = roster Worker đang giữ (kv 'roster', Convex ký từ team.config.json: rule có name, role ≠ ignore, có email; gồm người đang khoá
// đăng nhập, gồm admin trừ `exclude`. `emails` (tuỳ chọn, script sinh từ team.config.json) phải nằm trong roster.
//   Mỗi người đúng MỘT dòng sổ kind 'gift', ref 'gift:<id>:<email>' (UNIQUE (kind, ref)) ⇒ chạy lại không cộng đôi. Không câu nào đọc trần
//   ngày / tuần (trần pet ở players.daily, trần hốt phân / top / week cộng theo kind riêng) ⇒ quà nằm ngoài mọi trần.
//   Ghi: MỘT db.batch 3–4 câu cho cả đội (json_each), không phụ thuộc số người (D1 Free ≤ 50 câu / lần gọi).
// - POST /admin/notice { id, title, body, btn?, days?, gift?, clear? }: đặt / gỡ thông báo (dùng lại được cho lần sau).
// - Thông báo tới máy khách đi kèm GET /quest (đã gọi lúc mở app + mỗi 10 phút): KHÔNG thêm nhịp hỏi mới. Máy khách nhớ đã xem bằng
//   localStorage và gửi ?nseen=<id> để Worker khỏi đọc thêm. Thông báo có `gift` chỉ hiện cho người có dòng sổ quà đó.
import { vnDay } from './time.js';

export const GIFT = { maxAmount: 5000, maxPeople: 300, idRe: /^[a-z0-9-]{3,40}$/, noticeCacheMs: 60_000, maxDays: 14 };
export class GiftErr extends Error { constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; this.gift = true; } }
const fail = (status, code, extra) => { throw new GiftErr(status, code, extra); };
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
const DAY = 86_400_000;
const norm = (e) => (typeof e === 'string' ? e.trim().toLowerCase() : '');
const okEmail = (e) => /^[^\s@]{1,64}@[^\s@]{1,100}$/.test(e);
const txt = (s, max) => (typeof s === 'string' ? s.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === '\n' ? c : '')).trim().slice(0, max) : '');
const rid = () => [...crypto.getRandomValues(new Uint8Array(9))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

// Đặt thông báo: câu ghi kv (để ghép chung batch quà). Trả null nếu không có gì để ghi.
export function noticeValue(n, now, giftId = null) {
  if (!n || typeof n !== 'object') return null;
  const id = String(n.id || giftId || '');
  if (!GIFT.idRe.test(id)) fail(400, 'notice-id');
  const title = txt(n.title, 80), body = txt(n.body, 600), btn = txt(n.btn, 30) || 'Đóng';
  if (!title || !body) fail(400, 'notice-text');
  const days = Number.isFinite(n.days) ? Math.min(GIFT.maxDays, Math.max(0.01, n.days)) : 3;
  const gift = n.gift === null || n.gift === false ? null : String(n.gift || giftId || '') || null;
  if (gift && !GIFT.idRe.test(gift)) fail(400, 'notice-gift');
  return { id, title, body, btn, at: now, until: now + Math.round(days * DAY), gift };
}
const putNotice = (db, v) => db.prepare(`INSERT INTO kv (k, v) VALUES ('notice', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`).bind(JSON.stringify(v));

// POST /admin/gift
export async function adminGift(env, user, now, b) {
  if (!user.admin) fail(403, 'admin');
  const db = env.DB, id = String(b?.id || ''), amount = b?.amount, dryRun = b?.dryRun !== false; // mặc định dryRun: phải ghi rõ dryRun:false mới ghi
  if (!GIFT.idRe.test(id) || !Number.isInteger(amount) || amount < 1 || amount > GIFT.maxAmount) fail(400, 'bad');
  if (!Array.isArray(b.exclude) || b.exclude.length > 50 || (b.emails != null && (!Array.isArray(b.emails) || b.emails.length > GIFT.maxPeople))) fail(400, 'bad');
  const exclude = [...new Set(b.exclude.map(norm))];
  if (exclude.some((e) => !okEmail(e))) fail(400, 'exclude');
  const ros = J((await db.prepare(`SELECT v FROM kv WHERE k = 'roster'`).first())?.v, null);
  const rosSet = new Set(Array.isArray(ros?.emails) ? ros.emails : []);
  if (!rosSet.size) fail(409, 'no-roster'); // chưa có danh sách thành viên thì không nhận danh sách email riêng (email lạ không lọt)
  let base = b.emails != null ? [...new Set(b.emails.map(norm))] : [...rosSet];
  if (base.some((e) => !okEmail(e))) fail(400, 'emails');
  // Gõ nhầm email loại trừ thì dừng hẳn (không để người cần loại vẫn nhận quà).
  const unknown = exclude.filter((e) => !base.includes(e));
  if (unknown.length) fail(400, 'exclude-unknown', { unknown });
  const notInRoster = base.filter((e) => !rosSet.has(e));
  const exSet = new Set(exclude), bad = new Set(notInRoster);
  const list = base.filter((e) => !exSet.has(e) && !bad.has(e)).sort();
  if (list.length > GIFT.maxPeople) fail(400, 'too-many');
  const names = b.names && typeof b.names === 'object' ? b.names : {};
  const people = JSON.stringify(list);
  const prefix = `gift:${id}:`;
  const [pl, done] = await Promise.all([
    db.prepare('SELECT email, name, balance FROM players WHERE email IN (SELECT value FROM json_each(?1))').bind(people).all(),
    db.prepare(`SELECT email FROM ledger WHERE kind = 'gift' AND ref IN (SELECT ?2 || value FROM json_each(?1))`).bind(people, prefix).all(),
  ]);
  const wal = new Map(pl.results.map((r) => [r.email, r])), got = new Set(done.results.map((r) => r.email));
  const nameOf = (e) => txt(names[e], 40) || wal.get(e)?.name || e.split('@')[0];
  const todo = list.filter((e) => !got.has(e));
  const notice = b.notice ? noticeValue(b.notice, now, id) : null;
  const out = {
    now, dryRun, id, amount, rosterSize: rosSet.size, rosterIat: ros?.iat ?? null,
    granted: todo.map((e) => ({ email: e, name: nameOf(e), newWallet: !wal.has(e), balance: (wal.get(e)?.balance ?? 0) + amount })),
    skipped: [...list.filter((e) => got.has(e)).map((e) => ({ email: e, name: nameOf(e), why: 'da-nhan' })), ...notInRoster.map((e) => ({ email: e, why: 'ngoai-roster' }))],
    excluded: exclude.map((e) => ({ email: e, name: nameOf(e) })),
    total: todo.length * amount, notice,
  };
  if (dryRun) return out;
  if (todo.length) {
    const run = rid(), note = JSON.stringify({ by: user.email, run }), arr = JSON.stringify(todo.map((e) => ({ e, n: nameOf(e) })));
    const stmts = [
      // ví cho người chưa từng mở Vườn Pet (0 🪷, như thưởng top tự tạo ví)
      db.prepare(`INSERT OR IGNORE INTO players (email, name, seen_at, created_at) SELECT json_extract(value, '$.e'), json_extract(value, '$.n'), ?2, ?2 FROM json_each(?1)`).bind(arr, now),
      // một dòng sổ / người; trùng ref (đã nhận) thì bỏ qua
      db.prepare(`INSERT OR IGNORE INTO ledger (email, kind, amount, ref, day, at, note) SELECT json_extract(value, '$.e'), 'gift', ?2, ?3 || json_extract(value, '$.e'), ?4, ?5, ?6 FROM json_each(?1)`).bind(arr, amount, prefix, vnDay(now), now, note),
      // chỉ cộng ví cho đúng các dòng sổ lần chạy này vừa ghi (note chứa mã chạy ngẫu nhiên): hai lần chạy chồng nhau không cộng đôi
      db.prepare(`UPDATE players SET balance = balance + ?2, ver = ver + 1 WHERE email IN (SELECT email FROM ledger WHERE kind = 'gift' AND ref IN (SELECT ?3 || json_extract(value, '$.e') FROM json_each(?1)) AND note = ?4)`).bind(arr, amount, prefix, note),
    ];
    if (notice) stmts.push(putNotice(db, notice));
    await db.batch(stmts);
  } else if (notice) await putNotice(db, notice).run();
  if (notice) NC = null;
  const chk = await db.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS s FROM ledger WHERE kind = 'gift' AND ref IN (SELECT ?2 || value FROM json_each(?1))`).bind(people, prefix).first();
  return { ...out, ledgerCount: chk.n, ledgerSum: chk.s };
}

// POST /admin/notice: đặt / gỡ thông báo chung (không cộng 🪷).
export async function adminNotice(env, user, now, b) {
  if (!user.admin) fail(403, 'admin');
  const db = env.DB;
  if (b?.clear) { await db.prepare(`DELETE FROM kv WHERE k = 'notice'`).run(); NC = null; return { now, ok: true, notice: null }; }
  const v = noticeValue(b, now, null);
  await putNotice(db, v).run(); NC = null;
  return { now, ok: true, notice: v };
}

// Thông báo cho một người (gắn vào GET /quest). Cache kv 'notice' trong isolate 60 s; chỉ đọc thêm 1 câu khi thông báo có quà và máy khách chưa xem.
let NC = null;
export async function noticeFor(env, user, now, seen) {
  if (!NC || now - NC.at > GIFT.noticeCacheMs) NC = { at: now, v: J((await env.DB.prepare(`SELECT v FROM kv WHERE k = 'notice'`).first())?.v, null) };
  const n = NC.v;
  if (!n || now >= n.until || now < n.at - 60_000 || seen === n.id) return null;
  const view = { id: n.id, title: n.title, body: n.body, btn: n.btn, until: n.until };
  if (!n.gift) return view;
  const r = await env.DB.prepare(`SELECT l.amount, p.balance FROM ledger l LEFT JOIN players p ON p.email = l.email WHERE l.kind = 'gift' AND l.ref = ?`).bind(`gift:${n.gift}:${user.email}`).first();
  return r ? { ...view, amount: r.amount, balance: r.balance ?? null } : null; // không có dòng quà (người bị loại / chưa chạy): không hiện
}
export const resetNoticeCache = () => { NC = null; };
