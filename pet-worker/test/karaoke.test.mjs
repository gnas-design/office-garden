// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎤 Karaoke (src/karaoke.js) trên D1 local, YouTube giả (stub globalThis.fetch, không có khoá thật). + điều kiện vận hành
// bind / thoát LIKE, trần lượt tìm (người 15 / ngày VN, hệ thống 90 / ngày PT) đếm TRƯỚC khi gọi YouTube và chỉ khi trượt cache D1, 403 hết hạn mức ⇒ cờ,
// khoá chỉ trong header, kho chỉ nhận dữ liệu từ YouTube, báo hỏng 1 lần / người, POST /karaoke kẹp parts + khớp kho ±10 % + 30 bài / ngày + cách 60 s, trần GET.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker, { daily } from '../src/index.js';
import { sign } from '../src/token.js';
import { KARA, normQ, fold, likeEsc, isoSec, ptDay, unent, parsePlay, resetKaraCache } from '../src/karaoke.js';
import { karaKind, karaPick, singerOf, rankLib } from '../src/karaText.js';

const SECRET = 'test-secret-0123456789abcdef', KEY = 'FAKE-yt-key-not-real';
const T0 = Date.parse('2026-11-12T03:00:00Z'); // 12/11 10:00 VN (11/11 PT)
let px, env, now = T0, ytCalls = [], ytMode = 'ok', ip = 0;
const realFetch = globalThis.fetch;
const vid = (i) => `vid${String(i).padStart(8, '0')}`.slice(0, 11);
// YouTube giả: search trả 8 vid theo câu tìm; videos.list trả chi tiết (vid kết thúc bằng 'X' không nhúng được, 'L' dài 20 phút).
function fakeYt(url, init) {
  const u = new URL(url);
  ytCalls.push({ url: String(url), key: init?.headers?.['X-Goog-Api-Key'] });
  if (ytMode === 'quota') return new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'quotaExceeded' }] } }), { status: 403 });
  if (ytMode === 'err') return new Response(JSON.stringify({ error: { message: `bad key ${KEY}` } }), { status: 400 });
  // câu có 'mvgoc' ⇒ mọi video là MV gốc (không chữ karaoke); câu có 'tron' ⇒ 2 bản karaoke + 1 beat + 3 MV xen kẽ; còn lại tất cả là bản karaoke.
  if (u.pathname.endsWith('/search')) { const q = u.searchParams.get('q'), base = (q.length * 7) % 900, pre = q.includes('mvgoc') ? 'mv' : q.includes('tron') ? 'mx' : 'vi'; return Response.json({ items: Array.from({ length: 8 }, (_, i) => ({ id: { videoId: i === 6 ? 'badX0000000' : i === 7 ? 'longL000000' : `${pre}${vid(base + i).slice(2)}` } })) }); }
  if (u.pathname.endsWith('/videos')) return Response.json({ items: u.searchParams.get('id').split(',').map((id, i) => ({ id, status: { embeddable: !id.endsWith('X') && !id.startsWith('bad'), privacyStatus: 'public' }, contentDetails: { duration: id.startsWith('long') ? 'PT20M' : 'PT3M30S' }, snippet: { title: id.startsWith('mv') || (id.startsWith('mx') && i % 2) ? `Bài ${id} - Ca Sĩ A | Official MV` : id.startsWith('mx') && i === 4 ? `Bài ${id} - Ca Sĩ A | Beat Tone Nam` : `Karaoke Bài &#39;${id}&#39; &amp; <b> - Ca Sĩ A`, channelTitle: 'Kênh K' } })) });
  return new Response('?', { status: 404 });
}
const tok = async (email, { m = 1, a = 0 } = {}) => { const iat = Math.floor(now / 1000); return sign('v1.', { e: email, n: email.split('@')[0], m, a, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET); };
async function req(email, method, path, body, o) {
  env.PET_FAKE_NOW = String(now);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${await tok(email, o)}`, 'Content-Type': 'application/json', 'CF-Connecting-IP': String(ip) }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const get = (email, path, o) => req(email, 'GET', path, null, o);
const post = (email, path, body, o) => req(email, 'POST', path, body, o);
const q1 = async (sql, ...b) => env.DB.prepare(sql).bind(...b).first();

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173', YT_KEY: KEY };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0007_elo_resets.sql', '0008_week_scores.sql', '0009_title_keep.sql', '0010_zone_visit.sql', '0011_karaoke.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await px.env.DB.prepare(s).run();
  }
  globalThis.fetch = async (url, init) => (String(url).startsWith('https://www.googleapis.com/') ? fakeYt(url, init) : realFetch(url, init));
});
after(async () => { globalThis.fetch = realFetch; await px?.dispose(); });
let mailN = 0;
const fresh = () => `u${++mailN}@x.vn`; // mỗi test một người (trần GET theo email trong isolate)
beforeEach(() => { ytCalls = []; ytMode = 'ok'; resetKaraCache(); });

test('hàm thuần: chuẩn hoá câu, bỏ dấu, thoát LIKE, thời lượng ISO, ngày PT, giải mã thực thể', () => {
  assert.equal(normQ('  Nơi   NÀY\tcó  ANH  '), 'nơi này có anh');
  assert.equal(normQ('a b c d e f g h'), 'a b c d e');
  assert.equal(normQ('x'.repeat(200)).length, 80);
  assert.equal(normQ(''), ''); assert.equal(normQ(42), ''); assert.equal(normQ('   '), '');
  assert.equal(fold('Nơi Này Có Anh – Sơn Tùng M-TP Đức'), 'noi nay co anh son tung m tp duc');
  assert.equal(likeEsc('50%_a\\b'), '50\\%\\_a\\\\b');
  assert.equal(isoSec('PT3M30S'), 210); assert.equal(isoSec('PT1H2M3S'), 3723); assert.equal(isoSec('P1D'), 0); assert.equal(isoSec(null), 0);
  assert.equal(ptDay(Date.parse('2026-11-12T07:59:00Z')), '2026-11-11'); assert.equal(ptDay(Date.parse('2026-11-12T08:00:00Z')), '2026-11-12'); // 15:00 VN
  assert.equal(unent('Tom &amp; Jerry &#39;x&#39; &lt;b&gt;'), "Tom & Jerry 'x' <b>");
});

test('mọi route karaoke cần token; GET có trần riêng 30 / phút / email', async () => {
  env.PET_FAKE_NOW = String(now);
  for (const p of ['/karaoke/hot', '/karaoke/recent', '/karaoke/top?range=week', '/karaoke/lib?q=a', '/karaoke/search?q=a']) assert.equal((await worker.fetch(new Request(`https://pet.test${p}`), env)).status, 401);
  assert.equal((await worker.fetch(new Request('https://pet.test/karaoke', { method: 'POST', body: '{}' }), env)).status, 401);
  const e = fresh();
  for (let i = 0; i < KARA.getPerMin; i++) assert.equal((await get(e, '/karaoke/hot')).status, 200);
  assert.deepEqual(await get(e, '/karaoke/hot'), { status: 429, body: { error: 'rate' } });
  assert.equal((await get(fresh(), '/karaoke/hot')).status, 200); // người khác không bị ảnh hưởng
});

test('tìm YouTube: khoá chỉ trong header, lọc không nhúng / quá dài, tên giải mã; câu lặp (khác hoa thường / dấu cách) trúng cache D1, không đếm, không gọi YouTube', async () => {
  const e = fresh();
  const r = await get(e, '/karaoke/search?q=' + encodeURIComponent('Nơi Này Có Anh'));
  assert.equal(r.status, 200);
  assert.equal(ytCalls.length, 2); // search.list + videos.list
  for (const c of ytCalls) { assert.equal(c.key, KEY); assert.ok(!c.url.includes(KEY) && !/[?&]key=/.test(c.url), 'khoá không nằm trong URL'); }
  assert.ok(ytCalls[0].url.includes('videoEmbeddable=true') && ytCalls[0].url.includes(encodeURIComponent('nơi này có anh karaoke')));
  assert.equal(r.body.items.length, 6); // bỏ vid không nhúng được + vid 20 phút
  assert.equal(r.body.items[0].title, `Karaoke Bài '${r.body.items[0].vid}' & <b> - Ca Sĩ A`); // chữ thô, máy khách in bằng textContent
  assert.ok(r.body.items.every((x) => x.kara === true && x.singer === 'Ca Sĩ A')); assert.equal(r.body.nokara, false);
  assert.ok(ytCalls[0].url.includes(`maxResults=${KARA.ytMax}`));
  assert.equal(r.body.left, KARA.search.user - 1);
  assert.equal((await q1('SELECT n FROM karaoke_q WHERE k = ?', `st:${ptDay(now)}`)).n, 1);
  ytCalls = [];
  const r2 = await get(e, '/karaoke/search?q=' + encodeURIComponent('  nơi NÀY có   anh '));
  assert.equal(r2.body.cached, true); assert.equal(ytCalls.length, 0); assert.deepEqual(r2.body.items, r.body.items);
  assert.equal((await get(fresh(), '/karaoke/search?q=' + encodeURIComponent('NƠI này có anh'))).body.cached, true); // người khác cũng trúng cache
  assert.equal((await q1('SELECT n FROM karaoke_q WHERE k = ?', `st:${ptDay(now)}`)).n, 1);
  now += 8 * 86_400_000; // cache quá 7 ngày: tìm lại thật
  const r3 = await get(e, '/karaoke/search?q=' + encodeURIComponent('nơi này có anh'));
  assert.equal(r3.body.cached, false); assert.equal(ytCalls.length, 2);
  now = T0;
});

test('tìm: q rỗng 400, không phải thành viên 403, thiếu khoá → yt; lỗi Google chỉ trả { error: yt } (không lộ khoá)', async () => {
  assert.equal((await get(fresh(), '/karaoke/search?q=')).status, 400);
  assert.equal((await get(fresh(), '/karaoke/search?q=%20%20')).status, 400);
  assert.equal((await get(fresh(), '/karaoke/search')).status, 400);
  assert.equal((await get(fresh(), '/karaoke/search?q=abc', { m: 0 })).status, 403);
  delete env.YT_KEY;
  assert.deepEqual((await get(fresh(), '/karaoke/search?q=khong-khoa')).body, { error: 'yt' });
  env.YT_KEY = KEY;
  ytMode = 'err';
  const r = await get(fresh(), '/karaoke/search?q=loi-google');
  assert.deepEqual(r.body, { error: 'yt' }); assert.ok(!JSON.stringify(r).includes(KEY));
});

test('trần người 15 / ngày VN: lượt 16 trả quota TRƯỚC khi gọi YouTube; hôm sau mở lại', async () => {
  const e = fresh();
  for (let i = 0; i < KARA.search.user; i++) assert.equal((await get(e, `/karaoke/search?q=nguoi${i}`)).status, 200, `lượt ${i + 1}`);
  ytCalls = [];
  assert.deepEqual(await get(e, '/karaoke/search?q=nguoi-qua-tran'), { status: 429, body: { error: 'quota' } });
  assert.equal(ytCalls.length, 0);
  assert.equal((await get(e, '/karaoke/search?q=nguoi3')).status, 200); // câu đã cache vẫn tìm được
  now = T0 + 86_400_000;
  assert.equal((await get(e, '/karaoke/search?q=ngay-moi')).status, 200);
  now = T0;
});

test('trần hệ thống 90 / ngày PT: đầy thì quota, không trừ lượt của người; sang ngày PT (15h VN) mở lại', async () => {
  const pt = ptDay(now);
  await env.DB.prepare('INSERT INTO karaoke_q (k, n, at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET n = excluded.n').bind(`st:${pt}`, KARA.search.team, now).run();
  const e = fresh();
  ytCalls = [];
  assert.deepEqual((await get(e, '/karaoke/search?q=he-thong-day')).body, { error: 'quota' });
  assert.equal(ytCalls.length, 0);
  assert.equal((await q1('SELECT n FROM karaoke_q WHERE k = ?', `sv:2026-11-12:${e}`))?.n ?? 0, 0);
  now = Date.parse('2026-11-12T08:00:00Z'); // 15:00 VN = 0h PT (giờ chuẩn)
  assert.equal((await get(e, '/karaoke/search?q=he-thong-day')).status, 200);
  now = T0;
  await env.DB.prepare('DELETE FROM karaoke_q WHERE k = ?').bind(`st:${pt}`).run();
});

test('Google 403 hết hạn mức: đặt cờ ngày PT, trả quota, lần sau không gọi YouTube nữa (kể cả tra 1 đơn vị)', async () => {
  const later = Date.parse('2026-11-13T03:00:00Z'); now = later;
  ytMode = 'quota';
  assert.deepEqual((await get(fresh(), '/karaoke/search?q=het-quota')).body, { error: 'quota' });
  assert.ok(await q1('SELECT 1 FROM karaoke_q WHERE k = ?', `qf:${ptDay(now)}`));
  ytMode = 'ok'; ytCalls = [];
  assert.deepEqual((await get(fresh(), '/karaoke/search?q=sau-quota')).body, { error: 'quota' });
  assert.deepEqual((await post(fresh(), '/karaoke/song', { vid: 'Zz_-0123456' })).body, { error: 'quota' });
  assert.equal(ytCalls.length, 0);
  now = T0;
});

test('POST /karaoke/song: chỉ { vid } đúng dạng; vid từ kết quả tìm (≤ 7 ngày) vào kho không tốn lượt; vid lạ gọi videos.list; tên từ YouTube, không từ máy khách', async () => {
  const e = fresh();
  for (const b of [{}, { vid: 'short' }, { vid: '<script>abc' }, { vid: 'a'.repeat(12) }, { vid: vid(1), broken: 'yes' }, { vid: vid(1), hide: 1 }]) assert.equal((await post(e, '/karaoke/song', b)).status, 400, JSON.stringify(b));
  const s = await get(e, '/karaoke/search?q=kho-bai');
  const v0 = s.body.items[0].vid; ytCalls = [];
  const r = await post(e, '/karaoke/song', { vid: v0, title: 'TÊN GIẢ', channel: 'x', sec: 5 });
  assert.equal(r.status, 200); assert.equal(ytCalls.length, 0); assert.equal(r.body.song.title, s.body.items[0].title); assert.equal(r.body.song.sec, 210);
  const row = await q1('SELECT title, sec, norm, added_by FROM karaoke_songs WHERE vid = ?', v0);
  assert.equal(row.title, s.body.items[0].title); assert.equal(row.added_by, e); assert.match(row.norm, /^karaoke bai /);
  const fresh1 = 'Ab-_9876543';
  const r2 = await post(e, '/karaoke/song', { vid: fresh1 });
  assert.equal(r2.status, 200); assert.equal(ytCalls.length, 1); assert.ok(ytCalls[0].url.includes('/videos?') && ytCalls[0].url.includes(fresh1));
  assert.equal((await q1('SELECT n FROM karaoke_q WHERE k = ?', `uv:2026-11-12:${e}`)).n, 1);
  ytCalls = [];
  assert.equal((await post(e, '/karaoke/song', { vid: fresh1 })).body.song.vid, fresh1); assert.equal(ytCalls.length, 0); // đã có trong kho
  assert.deepEqual((await post(e, '/karaoke/song', { vid: 'badX1234567' })), { status: 422, body: { error: 'embed' } });
  assert.deepEqual((await post(e, '/karaoke/song', { vid: 'longL123456' })), { status: 422, body: { error: 'embed' } });
  assert.equal((await post(e, '/karaoke/song', { vid: 'Cd-_1234567' }, { m: 0 })).status, 403);
});

test('tra 1 đơn vị: trần 30 / người / ngày, 500 hệ thống / ngày PT', async () => {
  const e = fresh();
  await env.DB.prepare('INSERT INTO karaoke_q (k, n, at) VALUES (?, ?, ?)').bind(`uv:2026-11-12:${e}`, KARA.lookup.user, now).run();
  ytCalls = [];
  assert.deepEqual((await post(e, '/karaoke/song', { vid: 'Qq-_1234567' })).body, { error: 'quota' }); assert.equal(ytCalls.length, 0);
  await env.DB.prepare('INSERT INTO karaoke_q (k, n, at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET n = excluded.n').bind(`ut:${ptDay(now)}`, KARA.lookup.team, now).run();
  assert.deepEqual((await post(fresh(), '/karaoke/song', { vid: 'Qq-_1234567' })).body, { error: 'quota' }); assert.equal(ytCalls.length, 0);
  await env.DB.prepare('DELETE FROM karaoke_q WHERE k = ?').bind(`ut:${ptDay(now)}`).run();
});

test('báo hỏng: mỗi người 1 lần; 2 người thì ẩn khỏi kho / tìm; admin ẩn / hiện', async () => {
  const v = 'Br-_1234567', a = fresh(), b = fresh();
  await post(a, '/karaoke/song', { vid: v });
  await post(a, '/karaoke/song', { vid: v, broken: true }); await post(a, '/karaoke/song', { vid: v, broken: true });
  assert.equal((await q1('SELECT broken_by FROM karaoke_songs WHERE vid = ?', v)).broken_by, JSON.stringify([a]));
  assert.equal((await get(a, '/karaoke/lib?q=br-')).body.items.length, 1);
  await post(b, '/karaoke/song', { vid: v, broken: true }); resetKaraCache();
  assert.equal((await get(a, '/karaoke/lib?q=br-')).body.items.length, 0);
  assert.equal((await post(a, '/karaoke/song', { vid: 'Ne-_9999999', broken: true })).status, 200); // bài chưa có trong kho: bỏ qua
  assert.equal(await q1('SELECT 1 FROM karaoke_songs WHERE vid = ?', 'Ne-_9999999'), null);
  const h = 'Hd-_1234567'; await post(a, '/karaoke/song', { vid: h });
  assert.equal((await post(a, '/karaoke/song', { vid: h, hide: true })).status, 403);
  assert.equal((await post('boss@x.vn', '/karaoke/song', { vid: h, hide: true }, { a: 1 })).body.changed, true);
  assert.equal((await post(a, '/karaoke/song', { vid: h })).status, 404);
  assert.equal((await post('boss@x.vn', '/karaoke/song', { vid: h, hide: false }, { a: 1 })).body.changed, true);
});

test('/karaoke/lib: LIKE thoát % _ \\, SQL bind (câu độc không lỗi, không lộ bài), ≤ 5 từ, rỗng 400', async () => {
  const e = fresh();
  await env.DB.prepare("INSERT INTO karaoke_songs (vid, title, channel, sec, norm, plays, added_at) VALUES ('Lk-_0000001', 'Hơn Cả Yêu', 'Đức Phúc', 240, 'hon ca yeu duc phuc', 5, 0), ('Lk-_0000002', '100% Love', 'x', 200, '100 love x', 1, 0)").run();
  assert.equal((await get(e, '/karaoke/lib?q=')).status, 400);
  assert.equal((await get(e, '/karaoke/lib?q=%25%25%25')).status, 400); // chỉ còn ký tự đặc biệt
  const r = await get(e, '/karaoke/lib?q=' + encodeURIComponent('HƠN cả yêu'));
  assert.equal(r.status, 200); assert.equal(r.body.items[0].vid, 'Lk-_0000001');
  for (const q of ["' OR 1=1 --", '_', '%', '\\', 'a_b', "x'); DROP TABLE karaoke_songs; --"]) assert.equal((await get(e, '/karaoke/lib?q=' + encodeURIComponent(q))).status === 500, false, q);
  assert.ok(await q1('SELECT COUNT(*) n FROM karaoke_songs'));
});

const parts = (s) => { const p = [Math.min(40, s), 0, 0, 0]; let r = s - p[0]; for (const [i, m] of [[1, 30], [2, 15], [3, 15]]) { p[i] = Math.min(m, r); r -= p[i]; } return p; };
const play = (song, score, o = {}) => ({ song, sec_song: 210, sec_sung: 200, score, parts: parts(score), ...o });

test('parsePlay: số nguyên, parts kẹp 40 / 30 / 15 / 15 cộng bằng score, sec_sung ≤ sec_song ≤ 900, hát ≥ 80 %', () => {
  assert.ok(parsePlay(play('Pl-_0000001', 87)));
  for (const b of [play('bad', 50), play('Pl-_0000001', 101, { parts: [40, 30, 15, 16] }), play('Pl-_0000001', 50.5), play('Pl-_0000001', 50, { parts: [50, 0, 0, 0] }), play('Pl-_0000001', 50, { parts: [40, 10] }),
    play('Pl-_0000001', 50, { parts: [40, 9, 0, 0] }), play('Pl-_0000001', 50, { parts: [-1, 30, 15, 6] }), play('Pl-_0000001', 50, { sec_song: 901, sec_sung: 900 }), play('Pl-_0000001', 50, { sec_sung: 211 }),
    play('Pl-_0000001', 50, { sec_sung: 100 }), play('Pl-_0000001', 50, { sec_song: 30, sec_sung: 30 }), null, {}]) assert.equal(parsePlay(b), null, JSON.stringify(b));
});

test('POST /karaoke: bài phải trong kho + khớp ±10 %, tên từ kho, ≤ 2 ghi; cách 60 s; 30 bài / ngày; điểm tuần = tổng 5 bài cao nhất', async () => {
  const e = fresh(), songs = Array.from({ length: 8 }, (_, i) => `Pk-_${String(i).padStart(7, '0')}`);
  assert.equal((await post(e, '/karaoke', play(songs[0], 80))).body.saved, false); // chưa có trong kho
  for (const v of songs) await post(e, '/karaoke/song', { vid: v });
  assert.equal((await post(e, '/karaoke', play(songs[0], 80, { sec_song: 300, sec_sung: 290 }))).body.saved, false); // lệch kho 210 s quá 10 %
  assert.equal((await post(e, '/karaoke', { ...play(songs[0], 80), title: 'GIẢ' })).status, 200);
  const row = await q1('SELECT title, name, day, period, parts FROM karaoke_plays WHERE email = ? ORDER BY id DESC', e);
  assert.notEqual(row.title, 'GIẢ'); assert.equal(row.name, e.split('@')[0]); assert.equal(row.day, '2026-11-12'); assert.equal(row.period, '2026-11-12'); assert.equal(row.parts, JSON.stringify(parts(80)));
  assert.equal((await q1('SELECT plays FROM karaoke_songs WHERE vid = ?', songs[0])).plays, 1);
  now += 30_000; assert.equal((await post(e, '/karaoke', play(songs[1], 90))).body.saved, false); // < 60 s
  assert.equal((await q1('SELECT plays FROM karaoke_songs WHERE vid = ?', songs[1])).plays, 0);
  const scores = [90, 70, 95, 60, 85, 99, 50]; let last;
  for (let i = 1; i < 8; i++) { now += 61_000; last = await post(e, '/karaoke', play(songs[i], scores[i - 1])); assert.equal(last.body.saved, true); }
  now += 61_000; await post(e, '/karaoke', play(songs[0], 100)); // hát lại bài 0 điểm cao hơn: bài chỉ tính lần cao nhất
  const top = await get(e, '/karaoke/top?range=week');
  assert.equal(top.body.me.pts, 100 + 99 + 95 + 90 + 85); assert.equal(top.body.me.n, 8); assert.equal(top.body.me.rank, 1);
  assert.ok(!JSON.stringify(top.body).includes('@')); // không trả email
  const sg = await get(e, `/karaoke/top?range=song&song=${songs[0]}`);
  assert.equal(sg.body.top[0].score, 100); assert.equal(sg.body.me.rank, 1);
  const busy = await get(e, '/karaoke/top?range=busy'); assert.equal(busy.body.me.n, 9);
  assert.equal((await get(e, '/karaoke/top?range=song&song=bad')).status, 400); assert.equal((await get(e, '/karaoke/top?range=x')).status, 400);
  const hot = await get(fresh(), '/karaoke/hot'); assert.equal(hot.body.items[0].vid, songs[0]); assert.equal(hot.body.items[0].rec.score, 100);
  now = T0;
});

test('GET /karaoke/recent: 20 lượt lưu điểm gần nhất cả team (mọi điểm), mới trước, chỉ tên (không email), bỏ bài ẩn, lượt không lưu không vào; cache 30 s, lưu mới thì xoá cache', async () => {
  const songs = Array.from({ length: 3 }, (_, i) => `Rc-_${String(i).padStart(7, '0')}`), us = Array.from({ length: 12 }, () => fresh());
  for (const v of songs) await post(us[0], '/karaoke/song', { vid: v });
  now += 3_600_000; // tách khỏi các test trước
  for (let i = 0; i < 12; i++) { now += 61_000; assert.equal((await post(us[i], '/karaoke', play(songs[i % 3], 10 + i))).body.saved, true); }
  for (let i = 0; i < 12; i++) { now += 61_000; assert.equal((await post(us[i], '/karaoke', play(songs[(i + 1) % 3], 40 + i))).body.saved, true); }
  const r = await get(fresh(), '/karaoke/recent');
  assert.equal(r.status, 200); assert.equal(r.body.items.length, KARA.recent);
  assert.equal(r.body.items[0].score, 51); assert.equal(r.body.items[0].name, us[11].split('@')[0]); assert.equal(r.body.items[0].vid, songs[0]); assert.ok(r.body.items[0].title);
  assert.ok(r.body.items.every((x, i, a) => i === 0 || a[i - 1].at >= x.at)); assert.ok(!JSON.stringify(r.body).includes('@'));
  now += 61_000; assert.equal((await post(us[0], '/karaoke', play(songs[1], 99, { sec_sung: 100 }))).status, 400); // < 80 % bài: không lưu, không vào
  now += 1_000; assert.equal((await post(us[0], '/karaoke', play(songs[1], 99))).body.saved, true);
  assert.equal((await get(fresh(), '/karaoke/recent')).body.items[0].score, 99); // lưu được thì cache isolate xoá ngay
  await env.DB.prepare('UPDATE karaoke_songs SET hidden = 1 WHERE vid = ?').bind(songs[1]).run(); resetKaraCache();
  assert.ok((await get(fresh(), '/karaoke/recent')).body.items.every((x) => x.vid !== songs[1])); // bài admin ẩn không hiện
  await env.DB.prepare('UPDATE karaoke_songs SET hidden = 0 WHERE vid = ?').bind(songs[1]).run();
  now = T0;
});

test('POST /karaoke: tối đa 30 bài / người / ngày VN (đếm ở D1)', async () => {
  const e = fresh(), v = 'Mx-_0000001';
  await post(e, '/karaoke/song', { vid: v });
  const day = Date.parse('2026-11-14T01:00:00Z'); // 14/11 08:00 VN
  for (let i = 0; i < KARA.perDay; i++) { now = day + i * 61_000; assert.equal((await post(e, '/karaoke', play(v, 50))).body.saved, true, `bài ${i + 1}`); }
  now = day + KARA.perDay * 61_000; assert.equal((await post(e, '/karaoke', play(v, 50))).body.saved, false);
  now = day + 86_400_000; assert.equal((await post(e, '/karaoke', play(v, 50))).body.saved, true);
  now = T0;
});

test('cron 00:00 dọn karaoke_q cũ hơn 8 ngày, giữ dòng mới', async () => {
  await env.DB.prepare("INSERT INTO karaoke_q (k, n, at) VALUES ('st:2026-10-01', 3, ?), ('st:moi', 1, ?)").bind(T0 - 20 * 86_400_000, T0).run();
  const t = Date.parse('2026-11-12T17:00:00Z');
  await daily({ ...env, PET_FAKE_NOW: String(t) }, t);
  assert.equal(await q1("SELECT 1 FROM karaoke_q WHERE k = 'st:2026-10-01'"), null);
  assert.ok(await q1("SELECT 1 FROM karaoke_q WHERE k = 'st:moi'"));
});

// ---------- Tìm theo ca sĩ + mặc định bản karaoke ----------
test('karaText: nhận bản karaoke / beat, đoán ca sĩ từ tiêu đề (thà trống còn hơn sai)', () => {
  assert.equal(karaKind('Lạc Trôi | Official MV', 'Sơn Tùng M-TP Official'), 0);
  assert.equal(karaKind('[Karaoke] Lạc Trôi - Sơn Tùng M-TP [Beat]', 'iTV Music 2'), 2);
  assert.equal(karaKind('Lạc Trôi', 'Ty Karaoke Online'), 2); // kênh karaoke
  assert.equal(karaKind('Lạc Trôi (Beat Tone Nam)', 'x'), 1);
  assert.equal(karaKind('Lạc Trôi - Instrumental', 'x'), 1);
  assert.equal(karaKind('Beatbox battle', 'x'), 0); // chỉ nhận nguyên từ
  const cases = [
    ['KARAOKE Chuyến Tàu Hoàng Hôn - ĐAN NGUYÊN | Beat Chuẩn Tone Nam', 'Đan Nguyên Bolero', 'ĐAN NGUYÊN'],
    ['[Karaoke] Lạc Trôi - Sơn Tùng M-TP [Beat] | NewTitan Karaoke', 'iTV Music 2', 'Sơn Tùng M-TP'],
    ['Nắng Ấm Xa Dần Karaoke ( Có Bè ) Sơn Tùng M-TP', 'Huy Cùi Music', 'Sơn Tùng M-TP'],
    ['Đức Phúc - Hơn Cả Yêu (Official Karaoke)', 'ĐỨC PHÚC OFFICIAL', 'Đức Phúc'],
    ['AMEE x B RAY - Anh Nhà Ở Đâu Thế Karaoke [Beat Chuẩn]', 'Best MusicMix', 'AMEE x B RAY'],
    ['Karaoke | Anh Thề Đấy - Thanh Hưng | Beat Nam Không Bè', 'Thanh Hưng Official', 'Thanh Hưng'],
    ['Karaoke Ngày Chưa Giông Bão Tone Nam | Nam Trân', 'Nam Trân Entertainment (Music Entertaiment)', ''], // tên kênh làm beat
    ['Karaoke Về Đâu Mái Tóc Người Thương Tone Nam Nhạc Sống | Trọng Hiếu', 'Hiếu Organ', ''], // người đánh organ, không phải ca sĩ
    ['Đừng Như Thói Quen Karaoke Tone Nam ( Am ) Beat Mới | Karaoke Đăng Khôi', 'Karaoke Đăng Khôi', ''],
    ['KARAOKE - Kẻ Say Tình - Quốc Thiên | Sáng tác: Lê Cương | Live Concert SKYNote 2025', 'Quốc Thiên Official', 'Quốc Thiên'],
    ['ĐÒ CHIỀU - KARAOKE - Tone NAM ( Cm/Đô Thứ )', 'KIM QUY KARAOKE', ''],
    ['Khúc Hát Mừng Sinh Nhật karaoke', 'Goc Karaoke', ''],
    ['[KARAOKE] SECRET (Beat Chuẩn) - Quang Hùng MasterD, Cody Nam Võ, CONGB, Wren Evans |THSH', 'Ty Karaoke Online', 'Quang Hùng MasterD, Cody Nam Võ, CONGB, Wren Evans'],
    ['', '', ''], [null, undefined, ''],
  ];
  for (const [t, c, want] of cases) assert.equal(singerOf(t, c), want, String(t));
  assert.ok(singerOf('[KARAOKE] ' + 'Tên Bài - ' + 'Ca Sĩ Rất Dài '.repeat(10), 'x').length <= 60);
  // Toàn bộ 291 bài nạp sẵn: không lỗi, ≥ 45 % đoán được ca sĩ, không trả chuỗi nhiễu
  const seed = [...JSON.parse(readFileSync(new URL('../../data/karaoke-seed.json', import.meta.url))), ...JSON.parse(readFileSync(new URL('../../data/karaoke-seed-hit.json', import.meta.url)))];
  const got = seed.map((s) => singerOf(s.title, s.channel));
  assert.ok(got.filter(Boolean).length >= seed.length * 0.45, `đoán được ${got.filter(Boolean).length} / ${seed.length}`);
  for (const g of got) assert.ok(!/^(karaoke|beat|tone|organ|nhac)\b/i.test(fold(g)), g);
  assert.ok(seed.every((s) => karaKind(s.title, s.channel) > 0)); // kho nạp sẵn đều là bản karaoke / beat
});

test('karaPick: giữ bản karaoke trước, beat sau (giữ thứ tự YouTube); < 3 bản thì bù bản thường gắn kara: false; tối đa 10', () => {
  const v = (t, c = 'x') => ({ vid: t, title: t, channel: c });
  const r = karaPick([v('a MV'), v('b Karaoke'), v('c Beat'), v('d karaoke'), v('e live'), v('f', 'K Karaoke')]);
  assert.deepEqual(r.map((x) => [x.vid, x.kara]), [['b Karaoke', true], ['d karaoke', true], ['f', true], ['c Beat', true]]);
  assert.deepEqual(karaPick([v('a MV'), v('b Karaoke'), v('c live'), v('d live')]).map((x) => [x.vid, x.kara]), [['b Karaoke', true], ['a MV', false], ['c live', false]]);
  assert.deepEqual(karaPick([]), []);
  assert.equal(karaPick(Array.from({ length: 20 }, (_, i) => v(`${i} karaoke`))).length, 10);
});

test('tìm YouTube lọc bản karaoke: MV gốc bị bỏ; không có bản karaoke thì trả vài bản gần nhất + nokara; cache cũ cũng được lọc; không thêm lượt gọi', async () => {
  const e = fresh();
  const r = await get(e, '/karaoke/search?q=' + encodeURIComponent('bai tron'));
  assert.equal(ytCalls.length, 2); // vẫn đúng 1 search.list + 1 videos.list
  assert.deepEqual(r.body.items.map((x) => x.kara), [true, true, true]); // 2 karaoke + 1 beat (beat xếp sau), bỏ 3 MV gốc
  assert.ok(/Karaoke/.test(r.body.items[0].title) && /Karaoke/.test(r.body.items[1].title) && /Beat/.test(r.body.items[2].title)); assert.equal(r.body.nokara, false);
  const cachedV = JSON.parse((await q1('SELECT v FROM karaoke_q WHERE k = ?', 's:bai tron')).v);
  assert.equal(cachedV.length, 6); // cache giữ nguyên danh sách (để POST /karaoke/song dùng lại), lọc lúc trả
  const m = await get(e, '/karaoke/search?q=mvgoc');
  assert.equal(m.body.items.length, KARA.few); assert.ok(m.body.items.every((x) => x.kara === false)); assert.equal(m.body.nokara, true);
  // dòng cache cũ (trước bản lọc) vẫn được lọc khi trúng cache
  await env.DB.prepare('INSERT INTO karaoke_q (k, n, v, at) VALUES (?, 0, ?, ?)').bind('s:cu', JSON.stringify([{ vid: 'Cu-_0000001', title: 'Bài cũ MV', channel: 'c', sec: 200 }, { vid: 'Cu-_0000002', title: 'Bài cũ Karaoke - Ca Sĩ B', channel: 'c', sec: 200 }]), now).run();
  ytCalls = [];
  const c = await get(e, '/karaoke/search?q=cu');
  assert.equal(c.body.cached, true); assert.equal(ytCalls.length, 0);
  assert.deepEqual(c.body.items.map((x) => [x.vid, x.kara, x.singer]), [['Cu-_0000002', true, 'Ca Sĩ B'], ['Cu-_0000001', false, '']]);
  // câu đã có chữ karaoke thì không gắn thêm
  ytCalls = []; await get(fresh(), '/karaoke/search?q=' + encodeURIComponent('Lạc Trôi karaoke'));
  assert.ok(ytCalls[0].url.includes(`&q=${encodeURIComponent('lạc trôi karaoke')}`) && !ytCalls[0].url.includes('karaoke%20karaoke'));
});

test('/karaoke/lib: tìm theo ca sĩ (bỏ dấu, nhiều từ), có trường singer; cụm liền khớp và bản karaoke lên trước', async () => {
  const e = fresh(), ins = (vid, title, channel, plays) => env.DB.prepare('INSERT INTO karaoke_songs (vid, title, channel, sec, norm, plays, added_at) VALUES (?, ?, ?, 240, ?, ?, 0)').bind(vid, title, channel, fold(`${title} ${channel}`).slice(0, 200), plays).run();
  await ins('Sg-_0000001', '[Karaoke] Lạc Trôi - Sơn Tùng M-TP [Beat]', 'iTV Music 2', 1);
  await ins('Sg-_0000002', 'Nơi Này Có Anh | Official MV', 'Sơn Tùng M-TP Official', 9); // không phải bản karaoke, hát nhiều hơn
  await ins('Sg-_0000003', 'Karaoke Tùng Sơn Ca - Bé Ba', 'x', 5); // có "tung" và "son" nhưng không liền cụm
  resetKaraCache();
  const r = await get(e, '/karaoke/lib?q=' + encodeURIComponent('son tung'));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.items.map((x) => x.vid), ['Sg-_0000001', 'Sg-_0000002', 'Sg-_0000003']);
  assert.equal(r.body.items[0].singer, 'Sơn Tùng M-TP');
  assert.equal((await get(e, '/karaoke/lib?q=' + encodeURIComponent('SƠN TÙNG'))).body.items[0].vid, 'Sg-_0000001');
  const words = ['son', 'tung'], list = [{ title: 'Tùng Sơn karaoke', channel: '', plays: 50 }, { title: 'Bài X - Sơn Tùng', channel: '', plays: 0 }];
  assert.equal(rankLib(list, words)[0].title, 'Bài X - Sơn Tùng');
});

test('chống ReDoS: tiêu đề / kênh độc 100–5 000 ký tự chạy < 5 ms mỗi lần; cắt đầu / cuối đúng', () => {
  singerOf('khởi động JIT - Ca Sĩ', 'k'); karaKind('x', 'y');
  const bad = [['ab ' + '& '.repeat(14) + 'q', 'k'], ['ab ' + '& '.repeat(45) + 'q', 'k'], ['& , - x '.repeat(13).slice(0, 100), 'k']];
  for (const a of ['& ', ', ', '- ', 'x ', ' ', '(', '[(', ' | ', '"', "'.", '–', '_', '/', ':', 'karaoke ', '&amp;']) for (const n of [100, 1000, 5000]) bad.push([a.repeat(Math.ceil(n / a.length)).slice(0, n) + 'q', a.repeat(200)]);
  for (const [t, c] of bad) {
    const t0 = performance.now(); singerOf(t, c); karaKind(t, c); rankLib([{ title: t, channel: c }], ['a']); karaPick([{ vid: 'v', title: t, channel: c }]);
    assert.ok(performance.now() - t0 < 5, `${JSON.stringify(t.slice(0, 30))}… ${(performance.now() - t0).toFixed(1)} ms`);
  }
  assert.equal(singerOf('[Karaoke] Bài X - & Ca Si A x', 'k'), 'Ca Si A');
  assert.equal(singerOf('AMEE x B RAY - Anh Nhà Ở Đâu Thế Karaoke [Beat Chuẩn]', 'Best MusicMix'), 'AMEE x B RAY');
  assert.equal(singerOf('[KARAOKE] Tìm Em - Hngle, Bảo Anh', 'StarLab Karaoke'), 'Hngle, Bảo Anh');
});
