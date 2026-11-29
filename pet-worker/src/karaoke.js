// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎤 Karaoke VIP
//. Bảng D1 migrations/0011_karaoke.sql.
// - Email / tên CHỈ từ token (index.js verifyUser), ngày VN / kỳ (ngày chốt thứ Năm) do Worker tính; mọi SQL bind(); LIKE thoát % _ \.
// - Cache tìm + bộ đếm lượt nằm ở D1 (karaoke_q), KHÔNG dùng Cache API (workers.dev không lưu, mỗi colo một bản). Đếm TRƯỚC khi gọi YouTube,
//   chỉ khi trượt cache. Trần YouTube tính theo ngày Thái Bình Dương (Google reset 0h PT ≈ 15h VN): lấy cố định UTC−8 nên mùa hè ta reset
//   SAU Google 1 giờ (an toàn, không bao giờ vượt). Toàn hệ thống 90 lượt tìm (≈ 101 đơn vị) + 500 lượt tra 1 đơn vị ⇒ ≤ 9 590 / 10 000.
// - YT_KEY (Worker secret) gửi bằng header X-Goog-Api-Key, không đặt vào URL, không log URL / header / thân lỗi của Google; máy khách chỉ nhận { error: 'yt' }.
// - Google 403 hết hạn mức ⇒ đặt cờ 'qf:<ngày PT>', trả { error: 'quota' }, không thử lại tới ngày PT sau.
import { DAY, HOUR, vnDay, addDays } from './time.js';
import { lastClose } from './top3.js';
import { isTester } from './testers.js';
import { karaPick, rankLib, singerOf } from './karaText.js';

export const KARA = {
  search: { team: 90, user: 15 }, // lượt tìm YouTube (search.list + videos.list ≈ 101 đơn vị): toàn hệ thống / ngày PT, mỗi người / ngày VN
  lookup: { team: 500, user: 30 }, // lượt tra 1 đơn vị (videos.list khi dán link / vid lạ)
  cacheMs: 7 * DAY, keepDays: 8, // cache câu tìm 7 ngày; dòng karaoke_q cũ hơn 8 ngày xoá trong cron 00:00
  qMax: 80, words: 5, libMax: 12, libScan: 2000, libPool: 40, // q ≤ 80 ký tự sau chuẩn hoá, ≤ 5 từ; /lib quét tối đa 2 000 dòng kho, lấy ≤ 40 bài khớp rồi xếp lại, trả 12
  ytMax: 20, show: 10, few: 3, // search.list maxResults 20 (vẫn 100 đơn vị bất kể maxResults; videos.list 1 đơn vị ≤ 50 id); trả ≤ 10 bản karaoke, < 3 thì bù bản thường cho đủ 3
  sec: { min: 60, max: 900, tol: 0.1, done: 0.8 }, // bài 60–900 s; sec_song khớp kho ±10 %; hát ≥ 80 % bài mới lưu
  perDay: 30, gapMs: 60_000, // ≤ 30 bài / người / ngày VN, cách lần ghi trước ≥ 60 s
  parts: [40, 30, 15, 15], // phủ giọng, cao độ ổn, to đều, hát hết bài
  brokenHide: 2, // ≥ 2 người báo bài hỏng thì ẩn khỏi kho / Team đang hát
  getPerMin: 30, // trần GET /karaoke/* mỗi email mỗi phút
  recent: 20, recentMs: 30_000, // 🕘 Vừa hát: 20 lượt lưu điểm gần nhất cả team, cache 30 s trong isolate
};
const VID_RE = /^[A-Za-z0-9_-]{11}$/;
export const okVid = (v) => typeof v === 'string' && VID_RE.test(v);
export const ptDay = (ms) => new Date(ms - 8 * HOUR).toISOString().slice(0, 10); // ngày Thái Bình Dương (UTC−8 cố định, xem đầu file)
export const periodOf = (now) => vnDay(lastClose(now) + 7 * DAY); // khoá kỳ = ngày chốt thứ Năm kế tiếp (khớp week.js)

// Chuẩn hoá câu tìm: bỏ ký tự điều khiển, chữ thường, gộp khoảng trắng, ≤ 5 từ, ≤ 80 ký tự. Rỗng ⇒ ''.
export function normQ(q) {
  if (typeof q !== 'string') return '';
  const w = q.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).slice(0, KARA.words);
  return w.join(' ').slice(0, KARA.qMax).trim();
}
// Bỏ dấu tiếng Việt cho cột norm / tìm kho: chỉ còn a–z 0–9 và dấu cách.
export const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const likeEsc = (w) => w.replace(/[\\%_]/g, (c) => `\\${c}`);
// Tên video từ YouTube có thể còn thực thể HTML: giải mã thành chữ thô (máy khách in bằng textContent, không bao giờ innerHTML).
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
export const unent = (s) => String(s || '').replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, k) => ENT[k]).replace(/[\u0000-\u001f\u007f]/g, ' ');
export function isoSec(d) { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(d || '')); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; }

class KErr extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const kfail = (status, code) => { throw new KErr(status, code); };
export const isKErr = (e) => e instanceof KErr;

// ---------- YouTube Data API v3 (khoá chỉ trong header) ----------
const YT = 'https://www.googleapis.com/youtube/v3/';
async function yt(env, db, path, now) {
  if (!env.YT_KEY) kfail(503, 'yt');
  let res;
  try { res = await fetch(YT + path, { headers: { 'X-Goog-Api-Key': env.YT_KEY, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) }); }
  catch { kfail(502, 'yt'); } // không log lỗi mạng (có thể kèm URL)
  if (res.status === 403) {
    const body = await res.json().catch(() => null), reason = body?.error?.errors?.[0]?.reason || '';
    if (/quota|dailyLimit|rateLimit/i.test(reason)) {
      await db.prepare('INSERT INTO karaoke_q (k, n, at) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = 1, at = excluded.at').bind(`qf:${ptDay(now)}`, now).run();
      kfail(429, 'quota');
    }
    kfail(502, 'yt');
  }
  if (!res.ok) kfail(502, 'yt');
  return res.json().catch(() => kfail(502, 'yt'));
}
// videos.list (1 đơn vị) cho tối đa 50 vid: chỉ giữ video nhúng được, công khai, dài 60–900 s. Tên / kênh / thời lượng CHỈ lấy từ đây.
async function videos(env, db, ids, now) {
  const r = await yt(env, db, `videos?part=snippet,contentDetails,status&maxResults=50&id=${ids.map(encodeURIComponent).join(',')}`, now);
  const out = [];
  for (const it of Array.isArray(r?.items) ? r.items : []) {
    if (!okVid(it?.id) || it.status?.embeddable !== true || (it.status?.privacyStatus && it.status.privacyStatus !== 'public')) continue;
    const sec = isoSec(it.contentDetails?.duration);
    if (sec < KARA.sec.min || sec > KARA.sec.max) continue;
    out.push({ vid: it.id, title: unent(it.snippet?.title).slice(0, 100).trim() || it.id, channel: unent(it.snippet?.channelTitle).slice(0, 60).trim(), sec });
  }
  return out;
}

// Tăng bộ đếm k nếu còn dưới trần (UPSERT … WHERE n < cap, một câu, nguyên tử). Trả true nếu đã tăng.
const bump = async (db, k, cap, now) => ((await db.prepare('INSERT INTO karaoke_q (k, n, at) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = n + 1, at = ?2 WHERE n < ?3').bind(k, now, cap).run()).meta?.changes || 0) > 0;
const unbump = (db, k) => db.prepare('UPDATE karaoke_q SET n = n - 1 WHERE k = ? AND n > 0').bind(k).run();
// Đếm một lượt (người trước, rồi toàn hệ thống; hệ thống đầy thì trả lại lượt của người). Hết ⇒ 'quota'.
async function take(db, kind, email, now) {
  const c = KARA[kind], p = kind === 'search' ? 's' : 'u', ku = `${p}v:${vnDay(now)}:${email}`, kt = `${p}t:${ptDay(now)}`;
  if (!(await bump(db, ku, c.user, now))) kfail(429, 'quota');
  if (!(await bump(db, kt, c.team, now))) { await unbump(db, ku); kfail(429, 'quota'); }
}

// ---------- GET /karaoke/search?q= ----------
export async function karaSearch(env, user, q0, now) {
  const db = env.DB, q = normQ(q0);
  if (!q) kfail(400, 'bad');
  if (!user.member) kfail(403, 'member');
  const pt = ptDay(now), rows = (await db.prepare('SELECT k, n, v, at FROM karaoke_q WHERE k IN (?, ?, ?)').bind(`s:${q}`, `qf:${pt}`, `sv:${vnDay(now)}:${user.email}`).all()).results;
  const get = (k) => rows.find((r) => r.k === k), hit = get(`s:${q}`), used = get(`sv:${vnDay(now)}:${user.email}`)?.n || 0;
  if (hit && now - hit.at < KARA.cacheMs) return { ...pickOut(await visible(db, J(hit.v))), cached: true, left: Math.max(0, KARA.search.user - used) }; // trúng cache: không đếm
  if (get(`qf:${pt}`)) kfail(429, 'quota');
  await take(db, 'search', user.email, now);
  const s = await yt(env, db, `search?part=snippet&type=video&videoEmbeddable=true&maxResults=${KARA.ytMax}&regionCode=VN&q=${encodeURIComponent(/karaoke/.test(fold(q)) ? q : `${q} karaoke`)}`, now);
  const ids = [...new Set((Array.isArray(s?.items) ? s.items : []).map((it) => it?.id?.videoId).filter(okVid))];
  const items = ids.length ? await videos(env, db, ids, now) : [];
  await db.prepare('INSERT INTO karaoke_q (k, n, v, at) VALUES (?1, 0, ?2, ?3) ON CONFLICT(k) DO UPDATE SET v = ?2, at = ?3').bind(`s:${q}`, JSON.stringify(items), now).run();
  return { ...pickOut(await visible(db, items)), cached: false, left: Math.max(0, KARA.search.user - used - 1) };
}
// Cache lưu nguyên danh sách đã qua videos.list (cả bản không ghi karaoke, để POST /karaoke/song không phải tra lại); lọc karaoke lúc trả.
// nokara = không bản nào có chữ karaoke / beat (máy khách báo "không có bản karaoke", vẫn hiện vài bản gần nhất).
function pickOut(list) { const items = karaPick(list, KARA.show, KARA.few).map((x) => ({ ...x, singer: singerOf(x.title, x.channel) })); return { items, nokara: items.length > 0 && !items.some((x) => x.kara) }; }
// Bỏ bài admin đã ẩn / bị báo hỏng khỏi kết quả (một câu đọc theo khoá chính).
async function visible(db, items) {
  if (!items.length) return items;
  const bad = new Set((await db.prepare(`SELECT vid FROM karaoke_songs WHERE vid IN (${items.map(() => '?').join(',')}) AND (hidden = 1 OR json_array_length(broken_by) >= ?)`).bind(...items.map((x) => x.vid), KARA.brokenHide).all()).results.map((r) => r.vid));
  return items.filter((x) => !bad.has(x.vid));
}

// ---------- POST /karaoke/song { vid, broken? } | admin { vid, hide } ----------
const songCols = 'vid, title, channel, sec, plays, hidden, broken_by';
const pub = (s) => ({ vid: s.vid, title: s.title, channel: s.channel || '', singer: singerOf(s.title, s.channel), sec: s.sec });
export async function karaSong(env, user, b, now) {
  const db = env.DB, vid = b?.vid;
  if (!okVid(vid) || (b.broken !== undefined && typeof b.broken !== 'boolean') || (b.hide !== undefined && typeof b.hide !== 'boolean')) kfail(400, 'bad');
  if (typeof b.hide === 'boolean') { // admin ẩn / hiện bài không phù hợp (trang cài đặt sau này gọi route này)
    if (!user.admin) kfail(403, 'admin');
    const r = await db.prepare('UPDATE karaoke_songs SET hidden = ? WHERE vid = ?').bind(b.hide ? 1 : 0, vid).run();
    return { ok: true, changed: (r.meta?.changes || 0) > 0 };
  }
  if (!user.member) kfail(403, 'member');
  const have = await db.prepare(`SELECT ${songCols} FROM karaoke_songs WHERE vid = ?`).bind(vid).first();
  if (b.broken) { // mỗi người chỉ đếm 1 lần mỗi bài; bài chưa có trong kho thì bỏ qua
    if (have) await db.prepare("UPDATE karaoke_songs SET broken_by = json_insert(broken_by, '$[#]', ?1) WHERE vid = ?2 AND json_array_length(broken_by) < 20 AND NOT EXISTS (SELECT 1 FROM json_each(karaoke_songs.broken_by) WHERE value = ?1)").bind(user.email, vid).run();
    return { ok: true };
  }
  if (have) { if (have.hidden) kfail(404, 'hidden'); return { ok: true, song: pub(have) }; }
  // Vid lạ: dữ liệu phải từ YouTube. Có trong kết quả tìm ≤ 7 ngày (karaoke_q 's:', đã qua videos.list lúc tìm) thì dùng luôn; không thì gọi videos.list (1 đơn vị, có trần).
  let song = null;
  const c = await db.prepare("SELECT v FROM karaoke_q WHERE k LIKE 's:%' AND at > ? AND instr(v, ?) > 0 LIMIT 1").bind(now - KARA.cacheMs, `"vid":"${vid}"`).first();
  if (c) song = J(c.v).find((x) => x?.vid === vid) || null;
  if (!song) {
    if ((await db.prepare('SELECT 1 FROM karaoke_q WHERE k = ?').bind(`qf:${ptDay(now)}`).first())) kfail(429, 'quota');
    await take(db, 'lookup', user.email, now);
    song = (await videos(env, db, [vid], now))[0] || null;
    if (!song) kfail(422, 'embed'); // không nhúng được / riêng tư / ngắn hơn 60 s / dài hơn 15 phút / không tồn tại
  }
  await db.prepare('INSERT OR IGNORE INTO karaoke_songs (vid, title, channel, sec, norm, added_by, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(song.vid, song.title, song.channel, song.sec, fold(`${song.title} ${song.channel}`).slice(0, 200), user.email, now).run();
  return { ok: true, song: pub(song), added: true };
}
const J = (s) => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch { return []; } };

// ---------- POST /karaoke { song, sec_song, sec_sung, score, parts } ----------
// Kiểm thân: số nguyên, parts 4 số kẹp thang 40 / 30 / 15 / 15 và cộng bằng score, sec_sung ≤ sec_song ≤ 900, hát ≥ 80 % bài. Sai ⇒ null (400).
export function parsePlay(b) {
  const { song, sec_song: ss, sec_sung: su, score, parts } = b || {};
  const int = (v, a, z) => Number.isInteger(v) && v >= a && v <= z;
  if (!okVid(song) || !int(score, 0, 100) || !int(ss, KARA.sec.min, KARA.sec.max) || !int(su, 0, ss) || su < Math.floor(ss * KARA.sec.done)) return null;
  if (!Array.isArray(parts) || parts.length !== 4 || !parts.every((v, i) => int(v, 0, KARA.parts[i])) || parts.reduce((s, v) => s + v, 0) !== score) return null;
  return { song, ss, su, score, parts };
}
// MỘT batch: INSERT…SELECT (bài phải có trong kho, không ẩn, sec_song khớp kho ±10 %, < 30 bài hôm nay, cách lần trước ≥ 60 s; tên / kênh chép từ kho)
// + UPDATE plays của kho khi câu trên ghi được (changes() = 1) ⇒ ≤ 2 ghi / bài. Sau đó 1–2 câu đọc để trả hạng cho màn kết quả.
export async function karaPlay(env, user, b, now) {
  const p = parsePlay(b);
  if (!p) kfail(400, 'bad');
  if (!user.member) kfail(403, 'member');
  const db = env.DB, day = vnDay(now), period = periodOf(now), t = KARA.sec.tol;
  const prev = await db.prepare('SELECT MAX(score) s FROM karaoke_plays WHERE song = ? AND email = ?').bind(p.song, user.email).first(), rec0 = await songRecord(db, p.song);
  const [ins] = await db.batch([
    db.prepare(`INSERT INTO karaoke_plays (email, name, day, period, song, title, channel, sec_song, sec_sung, score, parts, at)
      SELECT ?1, ?2, ?3, ?4, s.vid, s.title, s.channel, ?5, ?6, ?7, ?8, ?9 FROM karaoke_songs s
      WHERE s.vid = ?10 AND s.hidden = 0 AND ?5 >= s.sec * (1 - ?11) AND ?5 <= s.sec * (1 + ?11)
        AND (SELECT COUNT(*) FROM karaoke_plays WHERE period = ?4 AND email = ?1 AND day = ?3) < ?12
        AND NOT EXISTS (SELECT 1 FROM karaoke_plays WHERE period = ?4 AND email = ?1 AND at > ?9 - ?13)
        AND NOT EXISTS (SELECT 1 FROM karaoke_plays WHERE period = ?14 AND email = ?1 AND at > ?9 - ?13)`)
      .bind(user.email, user.name, day, period, p.ss, p.su, p.score, JSON.stringify(p.parts), now, p.song, t, KARA.perDay, KARA.gapMs, periodOf(now - KARA.gapMs)),
    db.prepare('UPDATE karaoke_songs SET plays = plays + 1, last_at = ?1 WHERE vid = ?2 AND changes() = 1').bind(now, p.song),
  ]);
  if (!((ins.meta?.changes || 0) > 0)) return { ok: true, saved: false };
  cache.delete('recent'); // 🕘 Vừa hát: lượt mới hiện ngay trên isolate này (isolate khác chờ hết 30 s)
  const wk = await weekBoard(db, period, now, true), mi = wk.findIndex((r) => r.email === user.email), rank = await songRank(db, p.song, user.email);
  return { ok: true, saved: true, best: Math.max(p.score, prev?.s ?? 0), pb: !(prev?.s >= p.score), record: !rec0 || p.score > rec0.score, songRank: rank, week: mi >= 0 ? { pts: wk[mi].pts, rank: mi + 1 } : null };
}
const songRecord = (db, song) => db.prepare('SELECT name, MAX(score) score FROM karaoke_plays WHERE song = ?').bind(song).first().then((r) => (r?.score == null ? null : r));
// Hạng của mình trên bảng bài (mỗi người lấy điểm cao nhất).
async function songRank(db, song, email) {
  const r = await db.prepare('SELECT (SELECT COUNT(*) FROM (SELECT email, MAX(score) s FROM karaoke_plays WHERE song = ?1 GROUP BY email) WHERE s > m.s) + 1 AS rk FROM (SELECT MAX(score) s FROM karaoke_plays WHERE song = ?1 AND email = ?2) m').bind(song, email).first();
  return r?.rk ?? null;
}

// ---------- Bảng (cache trong isolate cho phần chung; email không bao giờ trả máy khách) ----------
const cache = new Map();
const cached = async (key, ttl, now, fn, fresh = false) => { const c = cache.get(key); if (!fresh && c && now - c.at < ttl) return c.v; const v = await fn(); if (cache.size > 200) cache.clear(); cache.set(key, { at: now, v }); return v; };
export const resetKaraCache = () => cache.clear();
// Điểm tuần = tổng 5 bài điểm cao nhất trong kỳ (mỗi bài lấy lần cao nhất). n = số bài khác nhau, done = số lượt hát hết (cho luật ≥ 3 bài của bước 3).
const weekBoard = (db, period, now, fresh) => cached(`w:${period}`, 60_000, now, async () => (await db.prepare(`WITH b AS (SELECT email, MAX(name) name, song, MAX(score) s FROM karaoke_plays WHERE period = ?1 GROUP BY email, song),
  r AS (SELECT email, name, s, ROW_NUMBER() OVER (PARTITION BY email ORDER BY s DESC) rn FROM b)
  SELECT email, MAX(name) name, SUM(s) pts, (SELECT COUNT(*) FROM b WHERE b.email = r.email) n FROM r WHERE rn <= 5 GROUP BY email ORDER BY pts DESC, name LIMIT 200`).bind(period).all()).results.filter((r) => !isTester(r.email)), fresh);
const busyBoard = (db, period, now) => cached(`b:${period}`, 60_000, now, async () => (await db.prepare('SELECT email, MAX(name) name, COUNT(*) n, SUM(sec_sung) sec FROM karaoke_plays WHERE period = ? GROUP BY email ORDER BY sec DESC, n DESC LIMIT 200').bind(period).all()).results.filter((r) => !isTester(r.email)));
const songBoard = (db, song, now) => cached(`s:${song}`, 60_000, now, async () => (await db.prepare('SELECT email, MAX(name) name, MAX(score) s, MAX(at) at FROM karaoke_plays WHERE song = ? GROUP BY email ORDER BY s DESC, at LIMIT 100').bind(song).all()).results.filter((r) => !isTester(r.email)));
const meOf = (list, email, f) => { const i = list.findIndex((r) => r.email === email); return i < 0 ? null : { rank: i + 1, ...f(list[i]) }; };

// GET /karaoke/top?range=week|busy|song[&song=vid][&period=prev]
export async function karaTop(env, user, sp, now) {
  const db = env.DB, range = sp.get('range'), prev = sp.get('period') === 'prev', period = periodOf(prev ? now - 7 * DAY : now);
  if (range === 'week') { const l = await weekBoard(db, period, now); return { period, top: l.slice(0, 20).map((r) => ({ name: r.name, pts: r.pts, n: r.n })), me: meOf(l, user.email, (r) => ({ pts: r.pts, n: r.n })) }; }
  if (range === 'busy') { const l = await busyBoard(db, period, now); return { period, top: l.slice(0, 20).map((r) => ({ name: r.name, n: r.n, min: Math.round(r.sec / 60) })), me: meOf(l, user.email, (r) => ({ n: r.n, min: Math.round(r.sec / 60) })) }; }
  if (range === 'song') {
    const song = sp.get('song');
    if (!okVid(song)) kfail(400, 'bad');
    const [l, s] = await Promise.all([songBoard(db, song, now), db.prepare('SELECT vid, title, channel, sec FROM karaoke_songs WHERE vid = ? AND hidden = 0').bind(song).first()]);
    if (!s) return { song: null, top: [], me: null };
    return { song: pub(s), top: l.slice(0, 10).map((r) => ({ name: r.name, score: r.s })), me: meOf(l, user.email, (r) => ({ score: r.s })) };
  }
  kfail(400, 'bad');
}

// Kỷ lục + điểm cao nhất của mình cho một danh sách bài (một câu đọc theo index (song, score)).
async function records(db, vids, email) {
  if (!vids.length) return new Map();
  const rows = (await db.prepare(`SELECT song, email, MAX(name) name, MAX(score) s FROM karaoke_plays WHERE song IN (${vids.map(() => '?').join(',')}) GROUP BY song, email`).bind(...vids).all()).results.filter((r) => !isTester(r.email));
  const m = new Map();
  for (const r of rows) { const e = m.get(r.song) || { rec: null, mine: null }; if (!e.rec || r.s > e.rec.score) e.rec = { name: r.name, score: r.s }; if (r.email === email) e.mine = r.s; m.set(r.song, e); }
  return m;
}
const withRec = (list, m) => list.map((s) => ({ ...pub(s), plays: s.n ?? s.plays ?? 0, rec: m.get(s.vid)?.rec || null, mine: m.get(s.vid)?.mine ?? null }));

// GET /karaoke/hot: 10 bài hát nhiều nhất 7 ngày (phần chung cache 10 phút), kèm kỷ lục + điểm của mình.
export async function karaHot(env, user, now) {
  const db = env.DB, since = addDays(vnDay(now), -6);
  const v = await cached(`hot:${since}`, 10 * 60_000, now, async () => {
    const list = (await db.prepare('SELECT s.vid, s.title, s.channel, s.sec, COUNT(*) n FROM karaoke_plays p JOIN karaoke_songs s ON s.vid = p.song WHERE p.day >= ? AND s.hidden = 0 AND json_array_length(s.broken_by) < ? GROUP BY s.vid ORDER BY n DESC, MAX(p.at) DESC LIMIT 10').bind(since, KARA.brokenHide).all()).results;
    return { list, rows: list.length ? (await db.prepare(`SELECT song, email, MAX(name) name, MAX(score) s FROM karaoke_plays WHERE song IN (${list.map(() => '?').join(',')}) GROUP BY song, email`).bind(...list.map((s) => s.vid)).all()).results.filter((r) => !isTester(r.email)) : [] };
  });
  const m = new Map();
  for (const r of v.rows) { const e = m.get(r.song) || { rec: null, mine: null }; if (!e.rec || r.s > e.rec.score) e.rec = { name: r.name, score: r.s }; if (r.email === user.email) e.mine = r.s; m.set(r.song, e); }
  return { items: withRec(v.list, m) };
}

// GET /karaoke/lib?q=: tìm trong kho (không tốn lượt YouTube) theo tên bài HOẶC ca sĩ (norm = bỏ dấu(tên + kênh), tiêu đề karaoke gần như luôn có tên ca sĩ).
// Mỗi từ (bỏ dấu, ≤ 5 từ) một điều kiện norm LIKE … ESCAPE '\'; quét ≤ 2 000 bài hát nhiều nhất (index plays), lấy ≤ 40 bài khớp rồi xếp lại
// (cụm liền khớp > khớp tên ca sĩ đoán > bản karaoke > hát nhiều, karaText.rankLib), trả 12. Kết quả theo câu đã chuẩn hoá cache 10 phút trong isolate.
export async function karaLib(env, user, q0, now) {
  const db = env.DB, words = fold(normQ(q0)).split(' ').filter(Boolean).slice(0, KARA.words);
  if (!words.length) kfail(400, 'bad');
  const key = words.join(' ');
  const list = await cached(`lib:${key}`, 10 * 60_000, now, async () => rankLib((await db.prepare(`SELECT vid, title, channel, sec, plays FROM (SELECT vid, title, channel, sec, plays, norm FROM karaoke_songs WHERE hidden = 0 AND json_array_length(broken_by) < ? ORDER BY plays DESC LIMIT ?) WHERE ${words.map(() => "norm LIKE ? ESCAPE '\\'").join(' AND ')} ORDER BY plays DESC LIMIT ?`)
    .bind(KARA.brokenHide, KARA.libScan, ...words.map((w) => `%${likeEsc(w)}%`), KARA.libPool).all()).results, words).slice(0, KARA.libMax));
  return { items: withRec(list, await records(db, list.map((s) => s.vid), user.email)) };
}

// GET /karaoke/recent: 🕘 Vừa hát = 20 lượt LƯU ĐIỂM gần nhất của cả team (mọi điểm, không ngưỡng). Đọc thẳng karaoke_plays (mỗi lượt lưu đã là một dòng
// có `at`, không cần bảng / cột / index mới): ORDER BY id DESC (rowid) LIMIT 40, JOIN kho theo khoá chính bỏ bài ẩn / hỏng, lọc tài khoản thử, cắt 20.
// Chỉ trả tên hiển thị (không email). Cache 30 s trong isolate (POST /karaoke lưu được thì xoá cache isolate đó).
export async function karaRecent(env, user, now) {
  const items = await cached('recent', KARA.recentMs, now, async () => (await env.DB.prepare(`SELECT p.email, p.name, p.song, p.title, p.channel, p.score, p.at FROM karaoke_plays p
    JOIN karaoke_songs s ON s.vid = p.song WHERE s.hidden = 0 AND json_array_length(s.broken_by) < ? ORDER BY p.id DESC LIMIT ?`).bind(KARA.brokenHide, KARA.recent * 2).all()).results
    .filter((r) => !isTester(r.email)).slice(0, KARA.recent).map((r) => ({ name: r.name || 'Ai đó', vid: r.song, title: r.title || r.song, channel: r.channel || '', singer: singerOf(r.title, r.channel), score: r.score, at: r.at })));
  return { items, now };
}

// Trần GET karaoke mỗi email, trong isolate như overRate của POST: spam vượt cache thì 429 trước khi đọc D1.
const getAt = new Map();
export function karaRate(email, now) {
  let r = getAt.get(email);
  if (!r || now - r.t >= 60_000) getAt.set(email, (r = { t: now, n: 0 }));
  if (getAt.size > 2000) getAt.clear();
  return ++r.n > KARA.getPerMin;
}
// Dọn cho cron 00:00 VN: cache / bộ đếm cũ hơn 8 ngày.
export const karaPurge = (db, now) => db.prepare('DELETE FROM karaoke_q WHERE at < ?').bind(now - KARA.keepDays * DAY);
