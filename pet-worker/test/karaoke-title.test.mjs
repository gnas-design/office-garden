// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🚿🎤 Ca Sĩ Phòng Tắm: danh hiệu tuần Karaoke + 150 🪷 theo ĐÚNG cơ chế danh hiệu tuần
// game mới (src/week.js: kv top3:extra, sổ ledger kind 'week' ref UNIQUE, trần 300 / người / kỳ; src/titlecap.js: tối đa 2 danh hiệu, người chọn, trao tiếp top 3).
// D1 local, Convex giả (stub fetch POST /top3 trả bảng rỗng). Điểm tuần = tổng 5 bài cao nhất trong kỳ, cần ≥ 3 bài khác nhau hát hết.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { top3Settle, resetTop3Cache } from '../src/top3.js';
import { TITLE_CAP } from '../src/titlecap.js';
import { WEEK, WEEK_TITLES, RANKED, karaRows, karaRowsRead, weekWinners, weekCands, KARA_WEEK_SQL } from '../src/week.js';
import { periodOf } from '../src/karaoke.js';

const SECRET = 'test-secret-0123456789abcdef', KEY = 'top3-test-key', SITE = 'https://cv.test', H = 3_600_000, D = 24 * H;
const CLOSE = Date.UTC(2026, 10, 12, 14), MON = Date.UTC(2026, 10, 9, 3); // chốt thứ Năm 12/11 21:00 VN; thứ Hai 09/11 10:00 VN (trong kỳ)
const DAY = '2026-11-12';
let px, env, realFetch;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, body, name) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: name || email.split('@')[0], m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const bal = async (email) => (await env.DB.prepare('SELECT balance FROM players WHERE email = ?').bind(email).first())?.balance;
const weekLed = async (email) => (await env.DB.prepare("SELECT ref, amount FROM ledger WHERE kind = 'week' AND email = ? ORDER BY id").bind(email).all()).results.map((r) => [r.ref, r.amount]);
const kvExtra = async () => JSON.parse((await env.DB.prepare(`SELECT v FROM kv WHERE k = 'top3:extra'`).first())?.v || 'null');
// Một lượt hát hết (đi thẳng vào bảng như POST /karaoke đã ghi; luật ghi được test ở karaoke.test.mjs). period do Worker tính từ `at` (periodOf).
const play = (email, name, song, score, at) => env.DB.prepare(`INSERT INTO karaoke_plays (email, name, day, period, song, title, channel, sec_song, sec_sung, score, parts, at)
  VALUES (?1, ?2, '2026-11-09', ?3, ?4, 't', 'c', 200, 190, ?5, '[0,0,0,0]', ?6)`).bind(email, name, periodOf(at), song, score, at).run();
const PEOPLE = [['an@x.vn', 'An'], ['quan@x.vn', 'Quân'], ['chi@x.vn', 'Chi'], ['test@example.com', 'Test']];

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173', CONVEX_SITE_URL: SITE, TOP3_SECRET: KEY };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0007_elo_resets.sql', '0008_week_scores.sql', '0009_title_keep.sql', '0010_zone_visit.sql', '0011_karaoke.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await px.env.DB.prepare(s).run();
  }
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) === `${SITE}/top3/reset`) return new Response(JSON.stringify({ resets: [] }), { status: 200 });
    if (String(url) === `${SITE}/top3`) return new Response(JSON.stringify({ fight: [], splendor: [], snake2048: [], photobooth: [], gym: [], co: {} }), { status: 200 });
    return realFetch(url, init);
  };
  setNow(MON - D);
  for (const [e, n] of PEOPLE) assert.equal((await call(e, 'GET', '/garden', null, n)).status, 200); // ví (players)
});
after(async () => { globalThis.fetch = realFetch; await px?.dispose(); });
beforeEach(async () => {
  resetTop3Cache();
  for (const t of ['karaoke_plays', 'week_scores', 'title_keep']) await env.DB.prepare(`DELETE FROM ${t}`).run();
  await env.DB.prepare(`DELETE FROM kv WHERE k LIKE 'top3:%'`).run();
  await env.DB.prepare(`DELETE FROM ledger WHERE kind = 'week'`).run();
});

test('Hằng số: tên 🚿🎤 Ca Sĩ Phòng Tắm, 150 🪷, ≥ 3 bài, tổng 5 bài; karaoke trong thứ tự luật tối đa 2 (sau Lô tô) và trong RANKED', () => {
  assert.equal(WEEK_TITLES.karaoke.label, '🚿🎤 Ca Sĩ Phòng Tắm');
  assert.equal(WEEK.bonus, 150); assert.deepEqual(WEEK.karaoke, { min: 3, top: 5 });
  assert.ok(TITLE_CAP.order.indexOf('karaoke') === TITLE_CAP.order.indexOf('loto') + 1);
  assert.deepEqual(RANKED, ['bat', 'loto', 'karaoke']);
  assert.ok(!JSON.stringify(WEEK_TITLES).includes('Văn Phòng'));
});

test('karaRows (thuần): bỏ người < 3 bài, dòng sai kiểu; weekWinners trao top 1 (hoà điểm: đạt sớm hơn), bỏ tài khoản test', () => {
  const rows = karaRows([{ email: 'a@x', name: 'A', s: 300, last: 5, n: 3 }, { email: 'b@x', name: 'B', s: 400, last: 1, n: 2 }, { email: 'c@x', name: 'C', s: 300, last: 2, n: 7 },
    { email: 'test@example.com', name: 'T', s: 999, last: 1, n: 9 }, null, { email: 'x@x', s: 'x', n: 5 }]);
  assert.deepEqual(rows.map((r) => r.email), ['a@x', 'c@x', 'test@example.com']);
  assert.deepEqual(weekWinners(rows, [], {}).map((w) => [w.game, w.email]), [['karaoke', 'c@x']]); // hoà 300: C đạt sớm hơn
  assert.deepEqual(weekCands(rows, [], {}).karaoke.map((g) => g[0].email), ['c@x', 'a@x']);
  assert.deepEqual(weekWinners(karaRows([]), [], {}), []);
});

test('Câu đọc điểm tuần: mỗi bài lấy lần cao nhất, cộng 5 bài cao nhất, n = số bài khác nhau, chỉ kỳ này; dùng chỉ mục (period, email)', async () => {
  for (const [i, sc] of [[1, 90], [2, 80], [3, 70], [4, 60], [5, 50], [6, 40]].entries()) await play('an@x.vn', 'An', `song0000${sc[0]}0`, sc[1], MON + i * 120_000);
  await play('an@x.vn', 'An', 'song000010', 95, MON + H); // bài 1 hát lại cao hơn ⇒ tính 95, không cộng 2 lần
  await play('an@x.vn', 'An', 'song000010', 10, MON + 2 * H);
  await play('an@x.vn', 'An', 'song0000700', 99, CLOSE + H); // kỳ sau: không tính
  const r = (await karaRowsRead(env.DB, DAY))[0];
  assert.equal(r.s, 95 + 80 + 70 + 60 + 50); assert.equal(r.n, 6); assert.equal(r.last, MON + H);
  const plan = (await env.DB.prepare(`EXPLAIN QUERY PLAN ${KARA_WEEK_SQL}`).bind(DAY, 5).all()).results.map((x) => x.detail).join(' | ');
  assert.ok(/karaoke_plays_pe/.test(plan) && !/SCAN karaoke_plays\b(?! USING)/.test(plan), plan);
});

test('Chốt thứ Năm: hạng 1 (≥ 3 bài) nhận 🚿🎤 + 150 🪷 sổ week; người 2 bài điểm cao hơn và tester không nhận; chạy lại KHÔNG trả đôi; GET /top3 không email', async () => {
  for (let i = 0; i < 4; i++) await play('an@x.vn', 'An', `anSong0000${i}`, 80, MON + i * 120_000); // 320, 4 bài
  for (let i = 0; i < 3; i++) await play('chi@x.vn', 'Chi', `chSong0000${i}`, 70, MON + i * 120_000); // 210, 3 bài
  for (let i = 0; i < 2; i++) await play('quan@x.vn', 'Quân', `bnSong0000${i}`, 100, MON + i * 120_000); // 200 nhưng 2 bài
  for (let i = 0; i < 5; i++) await play('test@example.com', 'Test', `tsSong0000${i}`, 100, MON + i * 120_000); // tester 500
  const a0 = await bal('an@x.vn'), c0 = await bal('chi@x.vn');
  const r = await top3Settle(env, CLOSE);
  assert.equal(r.weekError, null);
  assert.deepEqual(r.week.paid, [{ game: 'karaoke', name: 'An' }]);
  assert.equal(await bal('an@x.vn'), a0 + 150); assert.equal(await bal('chi@x.vn'), c0);
  assert.deepEqual(await weekLed('an@x.vn'), [[`week:karaoke:${DAY}:an@x.vn`, 150]]);
  assert.deepEqual(await weekLed('test@example.com'), []);
  const ex = await kvExtra();
  assert.deepEqual(ex.games.karaoke.map((x) => [x.rank, x.name, x.s, x.award, !!x.title]), [[1, 'An', 320, 1, true], [2, 'Chi', 210, 0, false]]);
  for (const n of [1, 2]) await top3Settle(env, CLOSE + n * H); // cron / admin chạy lại
  assert.equal(await bal('an@x.vn'), a0 + 150); assert.equal((await weekLed('an@x.vn')).length, 1);
  setNow(CLOSE + 3 * H); resetTop3Cache();
  const g = await call('chi@x.vn', 'GET', '/top3');
  assert.ok(!JSON.stringify(g.body).includes('@'));
  assert.deepEqual(g.body.titles.filter((t) => t.game === 'karaoke').map((t) => [t.name, t.label]), [['An', '🚿🎤 Ca Sĩ Phòng Tắm']]);
});

test('Bảng rỗng / không ai đủ 3 bài: không trao, không 🪷, không khoá karaoke trong kv', async () => {
  let r = await top3Settle(env, CLOSE);
  assert.equal(r.weekError, null); assert.equal((await kvExtra()).games.karaoke, undefined);
  for (let i = 0; i < 2; i++) await play('an@x.vn', 'An', `anSong0000${i}`, 100, MON + i * 120_000);
  await env.DB.prepare(`DELETE FROM kv WHERE k LIKE 'top3:%'`).run();
  r = await top3Settle(env, CLOSE);
  assert.equal((await kvExtra()).games.karaoke, undefined); assert.deepEqual(await weekLed('an@x.vn'), []);
});

test('Bảng karaoke_plays lỗi / chưa có: Bát / Lô tô vẫn chốt bình thường (Karaoke bỏ qua, log)', async () => {
  setNow(MON); assert.equal((await call('quan@x.vn', 'POST', '/week', { game: 'bat', v: 30 }, 'Quân')).body.counted, true);
  await env.DB.prepare('ALTER TABLE karaoke_plays RENAME TO karaoke_plays_x').run();
  try {
    const r = await top3Settle(env, CLOSE);
    assert.equal(r.weekError, null); assert.equal((await kvExtra()).games.bat[0].name, 'Quân');
  } finally { await env.DB.prepare('ALTER TABLE karaoke_plays_x RENAME TO karaoke_plays').run(); }
});

test('Tối đa 2 danh hiệu: An đạt Bát + Lô tô + Karaoke ⇒ người chọn; chưa chọn: Karaoke chờ (held); chọn Bát + Lô tô ⇒ Karaoke trao tiếp Chi (hạng 2). 🪷 theo người đứng đầu gốc, trần 300 / kỳ', async () => {
  setNow(MON); await call('an@x.vn', 'POST', '/week', { game: 'bat', v: 40 }, 'An');
  for (let k = 0; k < 2; k++) { setNow(MON + k * 120_000); await call('an@x.vn', 'POST', '/week', { game: 'loto', n: 3 }, 'An'); }
  for (let i = 0; i < 3; i++) await play('an@x.vn', 'An', `anSong0000${i}`, 90, MON + i * 120_000);
  for (let i = 0; i < 3; i++) await play('chi@x.vn', 'Chi', `chSong0000${i}`, 60, MON + i * 120_000);
  const a0 = await bal('an@x.vn'), c0 = await bal('chi@x.vn');
  await top3Settle(env, CLOSE);
  assert.equal(await bal('an@x.vn'), a0 + 300); // Bát 150 + Lô tô 150; Karaoke kẹp về 0 vì trần WEEK.cap 300 / người / kỳ (luật sẵn có)
  assert.deepEqual((await weekLed('an@x.vn')).map((x) => x[0]), [`week:bat:${DAY}:an@x.vn`, `week:loto:${DAY}:an@x.vn`]);
  setNow(CLOSE + H); resetTop3Cache();
  let g = await call('an@x.vn', 'GET', '/top3');
  assert.deepEqual(g.body.mine.choose.games.map((x) => x.game), ['bat', 'loto', 'karaoke']);
  assert.ok(g.body.last.held.includes('karaoke'));
  assert.ok(!g.body.titles.some((t) => t.game === 'karaoke'));
  assert.equal((await call('an@x.vn', 'POST', '/week/keep', { period: DAY, keep: ['bat', 'loto'] })).status, 200);
  resetTop3Cache();
  g = await call('chi@x.vn', 'GET', '/top3');
  assert.deepEqual(g.body.titles.filter((t) => t.game === 'karaoke').map((t) => t.name), ['Chi']);
  assert.deepEqual(g.body.mine.got.map((x) => [x.game, x.rank]), [['karaoke', 2]]);
  assert.equal(await bal('chi@x.vn'), c0); // người nhận tiếp không có 🪷 ("chỉ nhường danh hiệu")
  const ex = await kvExtra();
  assert.deepEqual(ex.games.karaoke.map((x) => [x.name, !!x.title]), [['An', false], ['Chi', true]]);
});
