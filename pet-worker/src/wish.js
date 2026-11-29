// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎐 Bảng Nguyện Vọng ở Thiên Cảnh Đài (việc gấp; spec mục "Bảng Nguyện Vọng").
// KHÔNG migration mới: dùng bảng `kv` (k, v) sẵn có.
// - Thẻ: k = 'wish:<ms 13 chữ số>:<4 ký tự>', v = JSON { n: tên hiển thị người viết (từ token: không ẩn danh), t: nội dung đã làm sạch, c: màu giấy 0–4, at }. KHÔNG có email.
// - Người viết: k = 'wishby:<k thẻ>', v = email (chỉ Worker so khớp để trả cờ `mine` / cho chủ thẻ tự gỡ; email chỉ admin thấy qua GET /admin/wishes).
// Ghi: MỘT batch 2 dòng (wishby có điều kiện trần ngày / 20 s + GUARD, rồi thẻ) ⇒ ≤ 2 dòng ghi D1 / thẻ. Đọc: 1 câu kiểm trước khi ghi.
// GET /wishes: ≤ 60 thẻ mới nhất, cache trong isolate WISH.cacheMs (mỗi lần mở bảng ≤ 1 đọc D1, các isolate khác nhau có thể lệch vài giây).
import { vnDay, dayStart } from './time.js';
import { isTester } from './testers.js';

export const WISH = { max: 140, perDay: 5, gapMs: 20_000, dupMs: 10 * 60_000, list: 60, adminList: 200, colors: 5, cacheMs: 5_000, nameMax: 40 };
export class WishErr extends Error { constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; this.wish = true; } }
const fail = (status, code, extra) => { throw new WishErr(status, code, extra); };
const GUARD = 'INSERT INTO txn_guard(ok) SELECT 0 WHERE changes() = 0';
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
const isConflict = (e) => /CHECK constraint failed: ok = 1/.test(String(e?.message || e));
const KEY_RE = /^wish:\d{13}:[a-z0-9]{4}$/;
const pad = (ms) => String(Math.max(0, Math.floor(ms))).padStart(13, '0');
const rid4 = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

// Làm sạch: NFC, bỏ ký tự điều khiển (Cc), mọi ký tự định dạng vô hình Cf (đảo chiều chữ, rộng 0, gạch nối mềm U+00AD, U+061C…; GIỮ U+200D ghép emoji)
// và chữ "trống" giả chữ (U+115F, U+1160, U+3164, U+FFA0 Hangul filler, U+2800 chữ nổi trống), gộp khoảng trắng, trim.
// Sau khi lọc không còn chữ / số / dấu / ký hiệu nhìn thấy được ⇒ coi như rỗng.
export function cleanWish(s) {
  if (typeof s !== 'string' || s.length > 2000) return '';
  const t = s.normalize('NFC').replace(/(?!\u200D)[\p{Cc}\p{Cf}\u115F\u1160\u3164\uFFA0\u2800]/gu, ' ').replace(/\s+/gu, ' ').trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(t) ? t : '';
}
// Lỗi nội dung (null = hợp lệ): rỗng, quá dài (đếm theo ký tự thật), có link, chuỗi lặp một ký tự ≥ 8 lần.
export function wishProblem(t) {
  if (!t) return 'trong';
  if ([...t].length > WISH.max) return 'dai';
  if (/https?:|:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|vn|io|ly|me|co|xyz|info|link|gg)\b/iu.test(t)) return 'link';
  if (/(.)\1{7,}/u.test(t)) return 'lap';
  return null;
}
const view = (k, v) => ({ k, n: v.n ?? null, t: String(v.t ?? ''), c: Number.isInteger(v.c) && v.c >= 0 && v.c < WISH.colors ? v.c : 0, at: Number(v.at) || 0 });

let CACHE = { at: -1e15, rows: null };
export const _test = { reset() { CACHE = { at: -1e15, rows: null }; } };
// Cache giữ email người viết (e) chỉ trong bộ nhớ isolate để tính `mine`; KHÔNG bao giờ trả e cho máy khách.
async function latest(db, now) {
  if (CACHE.rows && now - CACHE.at >= 0 && now - CACHE.at < WISH.cacheMs) return CACHE.rows;
  const { results } = await db.prepare("SELECT w.k AS k, w.v AS v, b.v AS e FROM kv w LEFT JOIN kv b ON b.k = 'wishby:' || w.k WHERE w.k >= 'wish:' AND w.k < 'wish;' ORDER BY w.k DESC LIMIT ?").bind(WISH.list).all();
  CACHE = { at: now, rows: results.map((r) => ({ ...view(r.k, J(r.v, {})), e: r.e || null })) };
  return CACHE.rows;
}
const pub = (r, email) => ({ k: r.k, n: r.n, t: r.t, c: r.c, at: r.at, mine: !!email && r.e === email });

// GET /wishes?after=<ms>: thành viên đăng nhập. Không email. after: chỉ trả thẻ mới hơn mốc đó (client đã có phần cũ).
export async function wishList(env, user, url, now) {
  if (!user.member) fail(403, 'member');
  const rows = await latest(env.DB, now), after = Number(url.searchParams.get('after')) || 0, email = String(user.email).toLowerCase();
  return { now, list: (after > 0 ? rows.filter((r) => r.at > after) : rows).map((r) => pub(r, email)), max: WISH.max };
}

// POST /wish { text, c }: thành viên, không phải tài khoản thử. Tên LUÔN lấy từ token (không nhận tên / anon từ máy khách).
export async function wishPost(env, user, body, now) {
  if (!user.member) fail(403, 'member');
  if (isTester(user.email)) fail(403, 'test');
  const t = cleanWish(body?.text), bad = wishProblem(t);
  if (bad) fail(400, bad);
  const c = body?.c === undefined ? 0 : body.c;
  if (!Number.isInteger(c) || c < 0 || c >= WISH.colors) fail(400, 'bad');
  const db = env.DB, email = String(user.email).toLowerCase(), d0 = dayStart(vnDay(now));
  // 1 câu đọc: thẻ của mình từ đầu ngày VN (hoặc 10 phút trước, lấy mốc sớm hơn), kèm nội dung để chặn trùng.
  const from = Math.min(d0, now - WISH.dupMs);
  const { results } = await db.prepare("SELECT b.k AS k, w.v AS v FROM kv b LEFT JOIN kv w ON w.k = substr(b.k, 8) WHERE b.k >= ? AND b.k < 'wishby;' AND b.v = ?")
    .bind(`wishby:wish:${pad(from)}`, email).all();
  const mine = results.map((r) => ({ at: Number(r.k.slice(12, 25)), t: J(r.v, null)?.t ?? null }));
  if (mine.some((m) => m.at > now - WISH.gapMs)) fail(429, 'nhanh', { wait: Math.ceil((Math.max(...mine.map((m) => m.at)) + WISH.gapMs - now) / 1000) });
  if (mine.filter((m) => m.at >= d0).length >= WISH.perDay) fail(429, 'ngay', { perDay: WISH.perDay });
  if (mine.some((m) => m.at > now - WISH.dupMs && m.t === t)) fail(409, 'trung');
  const k = `wish:${pad(now)}:${rid4()}`, n = String(user.name || '').slice(0, WISH.nameMax) || String(user.email).split('@')[0], v = { n, t, c, at: now };
  // Trần ngày / 20 s kiểm lại TRONG câu ghi (hai request song song không vượt trần): không đạt ⇒ changes() = 0 ⇒ GUARD lùi cả batch.
  const ins = db.prepare(`INSERT INTO kv (k, v) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM kv WHERE k >= ?3 AND k < 'wishby;' AND v = ?2) < ?4 AND NOT EXISTS (SELECT 1 FROM kv WHERE k >= ?5 AND k < 'wishby;' AND v = ?2)`)
    .bind(`wishby:${k}`, email, `wishby:wish:${pad(d0)}`, WISH.perDay, `wishby:wish:${pad(now - WISH.gapMs + 1)}`);
  try { await db.batch([ins, db.prepare(GUARD), db.prepare('INSERT INTO kv (k, v) VALUES (?, ?)').bind(k, JSON.stringify(v))]); } catch (e) {
    if (isConflict(e)) fail(429, 'nhanh', { wait: Math.ceil(WISH.gapMs / 1000) });
    throw e;
  }
  if (CACHE.rows) CACHE = { at: CACHE.at, rows: [{ ...view(k, v), e: email }, ...CACHE.rows].slice(0, WISH.list) }; // isolate này thấy ngay
  return { now, ok: true, wish: { ...view(k, v), mine: true }, left: WISH.perDay - 1 - mine.filter((m) => m.at >= d0).length };
}

// GET /admin/wishes: chỉ admin; ≤ 200 thẻ mới nhất kèm email người viết (xử lý lạm dụng).
export async function wishAdminList(env, user) {
  if (!user.admin) fail(403, 'admin');
  const { results } = await env.DB.prepare("SELECT w.k AS k, w.v AS v, b.v AS e FROM kv w LEFT JOIN kv b ON b.k = 'wishby:' || w.k WHERE w.k >= 'wish:' AND w.k < 'wish;' ORDER BY w.k DESC LIMIT ?").bind(WISH.adminList).all();
  return { list: results.map((r) => ({ ...view(r.k, J(r.v, {})), email: r.e || null })) };
}
// POST /wish-del { k }: chủ thẻ (email khớp wishby:<k>) hoặc admin; người khác 403. POST /admin/wish-del { k }: chỉ admin.
// Admin xoá thẻ + dòng người viết (1 batch 2 câu); chủ tự gỡ chỉ xoá dòng thẻ. Thẻ không còn ⇒ 200 gone: false (bấm hai lần không lỗi).
export async function wishDel(env, user, body) {
  const k = body?.k;
  if (typeof k !== 'string' || !KEY_RE.test(k)) fail(400, 'bad');
  if (!user.admin) {
    if (!user.member) fail(403, 'member');
    const by = (await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(`wishby:${k}`).first())?.v;
    if (!by) return { ok: true, gone: false };
    if (by !== String(user.email).toLowerCase()) fail(403, 'not-mine');
 // chủ tự gỡ chỉ xoá dòng thẻ, GIỮ dòng wishby (trần 5 thẻ / ngày và 20 giây vẫn tính thẻ đã gỡ: treo-gỡ lặp không lách trần).
    const r = await env.DB.prepare('DELETE FROM kv WHERE k = ?').bind(k).run();
    CACHE = { at: -1e15, rows: null };
    return { ok: true, gone: (r.meta?.changes || 0) > 0 };
  }
  return delKey(env, k);
}
export async function wishAdminDel(env, user, body) {
  if (!user.admin) fail(403, 'admin');
  const k = body?.k;
  if (typeof k !== 'string' || !KEY_RE.test(k)) fail(400, 'bad');
  return delKey(env, k);
}
async function delKey(env, k) {
  const [r] = await env.DB.batch([env.DB.prepare('DELETE FROM kv WHERE k = ?').bind(k), env.DB.prepare('DELETE FROM kv WHERE k = ?').bind(`wishby:${k}`)]);
  CACHE = { at: -1e15, rows: null };
  return { ok: true, gone: (r.meta?.changes || 0) > 0 };
}
