// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// TỐI ĐA 2 DANH HIỆU TRÊN THẺ TÊN, NGƯỜI CHƠI TỰ CHỌN, ÁP NGAY ("đưa lên liền và áp dụng liền", "chứ ko có để nay mai gì cả"; tính cả 💩 / 🍂
// vận hành 1–9, + C1–C3: src/titlecap.js (thuần) + applyNow / POST /week/keep / top3Settle trên D1 local.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { TOP3, top3Settle, applyNow, resetTop3Cache } from '../src/top3.js';
import { TITLE_CAP, capOn, planTitles, normKeep, trimGames, groupBy } from '../src/titlecap.js';
import { weekCands } from '../src/week.js';

const SECRET = 'test-secret-0123456789abcdef', KEY = 'top3-test-key', SITE = 'https://cv.test', H = 3_600_000, D = 24 * H;
const PREV = Date.UTC(2026, 10, 5, 14), NOW = Date.UTC(2026, 10, 6, 5), CLOSE = Date.UTC(2026, 10, 12, 14); // chốt 05/11, hôm nay 06/11 12:00 VN, chốt 12/11
let px, env, boards = {}, realFetch, convexCalls = 0;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, body, name, admin = 0) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: name || email.split('@')[0], m: 1, a: admin, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const ledgerAll = async () => JSON.stringify((await env.DB.prepare('SELECT email, kind, amount, ref FROM ledger ORDER BY id').all()).results);
const balances = async () => JSON.stringify((await env.DB.prepare('SELECT email, balance FROM players ORDER BY email').all()).results);
const kv = async (k) => JSON.parse((await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(k).first())?.v || 'null');
const setKv = (k, v) => env.DB.prepare(`INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v`).bind(k, JSON.stringify(v)).run();
const cron = async (ms, c = TOP3.finalCron) => { setNow(ms); const ps = []; await worker.scheduled({ cron: c, scheduledTime: ms }, env, { waitUntil: (p) => ps.push(p) }); await Promise.all(ps); };
const P = (name, email, wins) => ({ name, email, wins, played: 3, firstAt: 1 });
const C = (name, email, elo) => ({ name, email, elo, played: 2, opps: 1 });
const E = (name, rank = 1, val = 1) => ({ email: `${name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase()}@x.vn`, name, rank, val });
const gameTitles = (g, day) => g.titles.filter((x) => x.day === day && x.game !== 'leaf').map((x) => [x.game, x.name]).sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
const PEOPLE = [['phong@x.vn', 'Phong'], ['minh@x.vn', 'Minh'], ['quan@x.vn', 'Quân'], ['an@x.vn', 'An'], ['b@x.vn', 'B'], ['tuong@x.vn', 'Tường'], ['test@example.com', 'Test']];

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173', CONVEX_SITE_URL: SITE, TOP3_SECRET: KEY };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0007_elo_resets.sql', '0008_week_scores.sql', '0009_title_keep.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await px.env.DB.prepare(s).run();
  }
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) === `${SITE}/top3/reset`) return new Response(JSON.stringify({ resets: [] }), { status: 200 });
    if (String(url) !== `${SITE}/top3`) return realFetch(url, init);
    convexCalls++;
    return new Response(JSON.stringify(boards), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  setNow(PREV - 2 * D);
  for (const [e, n] of PEOPLE) assert.equal((await call(e, 'GET', '/garden', null, n)).status, 200); // ví + tên trong players
});
after(async () => { globalThis.fetch = realFetch; await px?.dispose(); });
beforeEach(() => { boards = { fight: [], splendor: [], snake2048: [], photobooth: [], gym: [], co: {} }; resetTop3Cache(); });

test('Hằng số: áp từ kỳ 05/11, thứ tự mặc định có 💩 / 🍂 sau game tuần, max 2; Worker pet giữ 3 cron', () => {
  assert.deepEqual(TITLE_CAP.order, ['fight', 'splendor', 'snake2048', 'co_tuong', 'co_vua', 'co_caro', 'gym', 'bat', 'loto', 'karaoke', 'photobooth', 'cleaner', 'leaf']);
  assert.equal(TITLE_CAP.max, 2); assert.ok(capOn(PREV) && capOn(CLOSE) && !capOn(PREV - 7 * D));
  const wr = readFileSync(new URL('../wrangler.example.jsonc', import.meta.url), 'utf8');
  for (const m of wr.matchAll(/"crons": \[([^\]]*)\]/g)) assert.equal(m[1].split(',').length, 2, 'chỉ 00:00 + 21:00 thứ Năm (bỏ cron thứ Sáu)');
});

test('planTitles (thuần): Phong Rắn + Caro + 💩 ⇒ người chọn; mặc định giữ Rắn + Caro, 💩 về người dọn kế; chọn khác ⇒ Rắn về hạng 2; 🍂 chỉ ẩn; dây chuyền; tất định', () => {
  const all = { snake2048: [[E('Phong')], [E('Minh', 2)]], co_caro: [[E('Phong')]], cleaner: [[E('Phong', 1, 30)], [E('Quân', 2, 20)], [E('An', 3, 10)]], fight: [[E('Quân')]], splendor: [[E('Quân')]] };
  const d = planTitles(all);
  assert.deepEqual(Object.keys(d.choosers), ['phong@x.vn']); assert.deepEqual(d.choosers['phong@x.vn'].games, ['snake2048', 'co_caro', 'cleaner']);
  assert.deepEqual(d.keep['phong@x.vn'], ['snake2048', 'co_caro']);
  assert.deepEqual(d.holders.cleaner.map((h) => h.name), ['An'], 'Quân đã đủ 2 (Võ đài + Splendor) ⇒ xuống An (hạng 3)');
  assert.deepEqual(d.by.cleaner, { rank: 3, names: ['Phong', 'Quân'] });
  assert.deepEqual(planTitles(all), d, 'chạy lại ra cùng kết quả');
  const c = planTitles(all, { 'phong@x.vn': ['cleaner', 'co_caro'] });
  assert.deepEqual(c.holders.snake2048.map((h) => h.name), ['Minh']); assert.deepEqual(c.by.snake2048, { rank: 2, names: ['Phong'] });
  assert.deepEqual(c.holders.cleaner.map((h) => h.name), ['Phong']); assert.equal(c.by.cleaner, undefined);
  assert.deepEqual(c.keep['phong@x.vn'], ['co_caro', 'cleaner']);
  const l = planTitles({ ...all, leaf: [[E('Phong')]] }, { 'phong@x.vn': ['snake2048', 'co_caro'] });
  assert.deepEqual(l.holders.leaf, [], '🍂 không trao ai'); assert.deepEqual(l.by.leaf, { rank: null, names: ['Phong'] });
  for (const bad of [['snake2048'], ['co_caro', 'co_caro'], ['snake2048', 'fight'], ['a', 'b', 'c'], null]) assert.equal(normKeep(d.choosers['phong@x.vn'].games, bad), null, JSON.stringify(bad));
  assert.deepEqual(planTitles({ fight: [[E('A')]], splendor: [[E('A')]], cleaner: [[E('B')]] }).choosers, {}, 'không ai > 2 ⇒ không ai chọn');
  const t = planTitles({ fight: [[E('A')]], splendor: [[E('A')]], gym: [[E('A'), E('X')], [E('Y', 3)]] });
  assert.deepEqual(t.holders.gym.map((h) => h.name), ['X'], 'hoà nhóm đầu: người hoà còn lại giữ'); assert.equal(t.by.gym, undefined);
  // Chỉ trao tiếp trong top 3: hạng 2, 3 đều đã đủ 2 ⇒ hạng 4 KHÔNG nhận, danh hiệu không trao (by.rank null ⇒ bảng ẩn)
  const t3 = planTitles({ fight: [[E('A')]], splendor: [[E('A')]], gym: [[E('A')]], photobooth: [[E('A')], [E('B', 2)], [E('C', 3)], [E('D', 4)]], snake2048: [[E('B')]], co_vua: [[E('B')]], co_tuong: [[E('C')]], co_caro: [[E('C')]] });
  assert.deepEqual(t3.holders.photobooth, []); assert.deepEqual(t3.by.photobooth, { rank: null, names: ['A', 'B', 'C'] });
  assert.equal(trimGames({ photobooth: [[E('A')], [E('B', 2)], [E('C', 3)], [E('D', 4)]] }).photobooth.length, 3, 'ảnh chụp chỉ giữ tới hạng 3');
  // Giữ chờ xác nhận (kỳ từ 12/11 trước 12:00): người chọn chưa xác nhận đeo tạm 2 mặc định, mục còn lại tạm chưa trao
  const h = planTitles(all, null, 2, { hold: true });
  assert.deepEqual(h.holders.cleaner, []); assert.deepEqual(h.held, ['cleaner']); assert.equal(h.by.cleaner, undefined);
  assert.deepEqual(planTitles(all, { 'phong@x.vn': ['snake2048', 'co_caro'] }, 2, { hold: true }).holders.cleaner.map((x) => x.name), ['An'], 'đã xác nhận ⇒ trao tiếp ngay');
  assert.deepEqual(groupBy([{ v: 3 }, { v: 3 }, { v: 1 }], (x) => x.v).map((g) => g.length), [2, 1]);
  assert.deepEqual(trimGames({ gym: weekCands([], [{ name: 'G1', email: 'g1@x.vn', fit: 5 }, { name: 'G2', email: 'g2@x.vn', fit: 5 }], {}).gym }).gym[0].map((x) => x.rank), [1, 1]);
});

// Kỳ 05/11 chốt bằng code cũ: kv không có cap / ảnh chụp. Phong đạt Rắn + 🪶 Gia Cát Lượng; hôm nay Phong là 💩 (dọn nhiều nhất hôm qua 05/11), Quân thứ nhì.
async function seed05() {
  await setKv('top3:last', { day: '2026-11-05', from: PREV - 6 * D - 14 * H, to: PREV, settledAt: PREV, min: TOP3.min, games: {
    snake2048: [{ rank: 1, name: 'Phong', wins: 9000, played: 1, award: 1, bonus: 150 }, { rank: 2, name: 'Minh', wins: 5000, played: 1, award: 2, bonus: 90 }],
    fight: [{ rank: 1, name: 'An', wins: 1300, played: 3, award: 1, bonus: 150 }, { rank: 2, name: 'B', wins: 1200, played: 3, award: 2, bonus: 90 }], splendor: [], photobooth: [] } });
  await setKv('top3:extra', { day: '2026-11-05', from: PREV - 6 * D - 14 * H, to: PREV, settledAt: PREV, coPaidAt: PREV, gymPaidAt: PREV, games: { co_caro: [{ name: 'Phong', elo: 1250 }], gym: [{ name: 'Tường', fit: 9 }] } });
  await env.DB.prepare(`INSERT OR REPLACE INTO clean_stats (day, email, n, at) VALUES ('2026-11-05', 'phong@x.vn', 30, 1), ('2026-11-05', 'quan@x.vn', 20, 2), ('2026-11-05', 'test@example.com', 99, 0)`).run();
}

test('Kỳ 05/11 ÁP NGAY: request đầu tiên dựng ảnh chụp bù + áp mặc định (Phong đeo Rắn + Gia Cát Lượng, 💩 chưa trao); Phong thấy popup; xác nhận ⇒ trao tiếp tức thì, thẻ chúc mừng nêu tên; không đụng ví; đua nhau ổn', async () => {
  await seed05();
  setNow(NOW);
  await call('x@x.vn', 'GET', '/garden', null, 'X'); // lượt trao 💩 thường ngày (ledger 'title') xảy ra trước, như hôm nay trên prod
  const led0 = await ledgerAll(), bal0 = await balances(), cv0 = convexCalls;
  resetTop3Cache();
  const rs = await Promise.all([1, 2, 3].map(() => call('b@x.vn', 'GET', '/garden', null, 'B'))); // nhiều request đua nhau
  for (const r of rs) assert.equal(r.status, 200);
  const snap = await kv('top3:pending:2026-11-05'); assert.ok(snap?.bu && snap.final, 'ảnh chụp bù + kết quả');
  assert.equal(convexCalls, cv0, 'không gọi Convex');
  resetTop3Cache();
  const g = (await call('b@x.vn', 'GET', '/garden', null, 'B')).body;
  assert.equal(g.titles.cleaner, undefined, '💩 hôm nay chưa trao (chờ Phong vào app xác nhận; mặc định Phong đeo Rắn + Gia Cát Lượng)');
  assert.deepEqual(g.titles.games.filter((x) => x.day === '2026-11-05').map((x) => [x.game, x.name]).sort(), [['co_caro', 'Phong'], ['fight', 'An'], ['gym', 'Tường'], ['snake2048', 'Phong']]);
  assert.ok(!/@/.test(JSON.stringify(g.titles)), 'không email');
  const t = (await call('phong@x.vn', 'GET', '/top3', null, 'Phong')).body;
  assert.deepEqual(t.mine.choose.games.map((x) => x.game), ['snake2048', 'co_caro', 'cleaner']); assert.equal(t.mine.choose.keep, null); assert.deepEqual(t.mine.choose.def, ['snake2048', 'co_caro']);
  assert.equal(t.mine.choose.locked, false); assert.equal(t.mine.choose.deadline, CLOSE, 'kỳ 05/11: xác nhận được tới lần chốt kế (không lưới 12:00)');
  assert.ok(!/@/.test(JSON.stringify(t)) && !JSON.stringify(t).includes('choosers'));
  assert.equal((await call('quan@x.vn', 'GET', '/top3', null, 'Quân')).body.mine, null, 'chưa xác nhận ⇒ chưa trao tiếp');
  assert.equal((await call('minh@x.vn', 'GET', '/top3', null, 'Minh')).body.mine, null);
  // Phong chọn Gia Cát Lượng + 💩 ⇒ áp NGAY: Rắn về Minh, 💩 về lại Phong
  assert.equal((await call('minh@x.vn', 'POST', '/week/keep', { period: '2026-11-05', keep: ['snake2048', 'co_caro'] }, 'Minh')).status, 403, 'không phải người chọn');
  assert.equal((await call('phong@x.vn', 'POST', '/week/keep', { period: '2026-11-12', keep: ['co_caro', 'cleaner'] }, 'Phong')).status, 400, 'kỳ sai');
  assert.equal((await call('phong@x.vn', 'POST', '/week/keep', { period: '2026-11-05', keep: ['co_caro', 'fight'] }, 'Phong')).status, 400, 'không phải danh hiệu của mình');
  const k = await call('phong@x.vn', 'POST', '/week/keep', { period: '2026-11-05', keep: ['cleaner', 'co_caro'] }, 'Phong');
  assert.equal(k.status, 200); assert.deepEqual(k.body.keep, ['co_caro', 'cleaner']); assert.equal(k.body.changed, true); assert.equal(k.body.applied, true);
  const g2 = (await call('b@x.vn', 'GET', '/garden', null, 'B')).body; // không cần chờ cache: POST đã xoá cache isolate
  assert.equal(g2.titles.cleaner.name, 'Phong');
  assert.deepEqual(g2.titles.games.filter((x) => x.game === 'snake2048').map((x) => x.name), ['Minh']);
  assert.deepEqual((await call('minh@x.vn', 'GET', '/top3', null, 'Minh')).body.mine.got, [{ game: 'snake2048', rank: 2, val: 5000, by: ['Phong'] }]);
  const tc = (await call('phong@x.vn', 'GET', '/top3', null, 'Phong')).body.mine.choose;
  assert.deepEqual(tc.keep, ['co_caro', 'cleaner']); assert.equal(tc.locked, true, 'đã xác nhận: không hiện popup nữa');
  // Xác nhận MỘT lần (đã): gọi lại ⇒ 409 da-chon kèm lựa chọn đã lưu, không đổi gì
  setNow(NOW + 60_000);
  const f = await call('phong@x.vn', 'POST', '/week/keep', { period: '2026-11-05', keep: ['snake2048', 'co_caro'] }, 'Phong');
  assert.equal(f.status, 409); assert.equal(f.body.error, 'da-chon'); assert.deepEqual(f.body.keep, ['co_caro', 'cleaner']);
  // Chạy lại / cron làm mới: cùng kết quả, không đụng ví
  const lastA = JSON.stringify((await kv('top3:last')).games);
  await applyNow(env.DB, NOW + 2000, { force: true }); await applyNow(env.DB, NOW + 3000);
  assert.equal(JSON.stringify((await kv('top3:last')).games), lastA);
  assert.equal(await ledgerAll(), led0, 'sổ không đổi'); assert.equal(await balances(), bal0, 'ví không đổi');
  // Hôm sau 💩 sang người khác (Phong không dọn): Phong còn 2 ⇒ hết là người chọn, đeo lại đủ Rắn + Gia Cát Lượng (tự tính lại khi đọc)
  await env.DB.prepare(`INSERT OR REPLACE INTO clean_stats (day, email, n, at) VALUES ('2026-11-06', 'an@x.vn', 12, 1)`).run();
  setNow(NOW + D); resetTop3Cache();
  await call('x@x.vn', 'GET', '/garden', null, 'X'); resetTop3Cache();
  const g3 = (await call('b@x.vn', 'GET', '/top3', null, 'B')).body;
  assert.deepEqual(gameTitles(g3, '2026-11-05').filter(([gm]) => gm === 'snake2048' || gm === 'co_caro'), [['co_caro', 'Phong'], ['snake2048', 'Phong']]);
  assert.equal((await call('phong@x.vn', 'GET', '/top3', null, 'Phong')).body.mine, null);
});

test('Kỳ 12/11 trở đi: 21:00 chụp ảnh + giữ người chọn chưa xác nhận (đeo tạm 2 mặc định, mục còn lại chưa trao); xác nhận ⇒ trao tiếp ngay; 🪷 theo hạng gốc; 1 lần', async () => {
  boards.fight = [P('Phong', 'phong@x.vn', 1300), P('B', 'b@x.vn', 1200)];
  boards.splendor = [P('Phong', 'phong@x.vn', 1250), P('B', 'b@x.vn', 1100)];
  boards.snake2048 = [P('T', 'test@example.com', 99999), P('Phong', 'phong@x.vn', 9000), P('Minh', 'minh@x.vn', 5000)];
  const r = await top3Settle(env, CLOSE);
  assert.equal(r.pendingError, null); assert.equal(r.pending.choosers, 1);
  assert.deepEqual(r.paid.map((p) => [p.game, p.rank, p.email, p.bonus]), [['fight', 1, 'phong@x.vn', 150], ['fight', 2, 'b@x.vn', 100], ['splendor', 1, 'phong@x.vn', 150], ['splendor', 2, 'b@x.vn', 100], ['snake2048', 2, 'minh@x.vn', 100]]);
  const led0 = await ledgerAll();
  setNow(CLOSE + H);
  const g = (await call('b@x.vn', 'GET', '/top3', null, 'B')).body;
  assert.deepEqual(gameTitles(g, '2026-11-12'), [['fight', 'Phong'], ['splendor', 'Phong']], 'Rắn tạm chưa trao (chờ Phong xác nhận)');
  assert.equal(g.last.by?.snake2048, undefined); assert.ok(g.ver > 0);
  const tc = (await call('phong@x.vn', 'GET', '/top3', null, 'Phong')).body.mine.choose;
  assert.equal(tc.deadline, CLOSE + 7 * D, 'không hạn 12:00: tới lần chốt kế'); assert.equal(tc.locked, false);
  const k = await call('phong@x.vn', 'POST', '/week/keep', { period: '2026-11-12', keep: ['snake2048', 'fight'] }, 'Phong');
  assert.equal(k.status, 200); assert.equal(k.body.applied, true);
  const g2 = (await call('b@x.vn', 'GET', '/top3', null, 'B')).body;
  assert.deepEqual(gameTitles(g2, '2026-11-12'), [['fight', 'Phong'], ['snake2048', 'Phong'], ['splendor', 'B']], 'Splendor trao NGAY cho B (hạng 2)');
  assert.deepEqual((await call('b@x.vn', 'GET', '/top3', null, 'B')).body.mine.got, [{ game: 'splendor', rank: 2, val: 1100, by: ['Phong'] }]);
  assert.equal((await call('phong@x.vn', 'POST', '/week/keep', { period: '2026-11-12', keep: ['snake2048', 'splendor'] }, 'Phong')).status, 409, 'không đổi ý');
  assert.equal(await ledgerAll(), led0, 'trao tiếp không đụng sổ');
  await top3Settle(env, CLOSE + 2 * H); // chạy lại 21:00: 🪷 không trả đôi, lựa chọn vẫn áp
  assert.equal(await ledgerAll(), led0);
  setNow(CLOSE + 3 * H); resetTop3Cache();
  assert.deepEqual(gameTitles((await call('b@x.vn', 'GET', '/top3', null, 'B')).body, '2026-11-12'), [['fight', 'Phong'], ['snake2048', 'Phong'], ['splendor', 'B']]);
});

test('Không có mốc thời gian: cả tuần chưa xác nhận ⇒ danh hiệu dư không trao, không cron thứ Sáu', async () => {
  const close = CLOSE + 7 * D, day = '2026-11-19';
  boards.fight = [P('Phong', 'phong@x.vn', 1300), P('B', 'b@x.vn', 1200)];
  boards.splendor = [P('Phong', 'phong@x.vn', 1250), P('B', 'b@x.vn', 1100)];
  boards.snake2048 = [P('Phong', 'phong@x.vn', 9000), P('Minh', 'minh@x.vn', 5000)];
  await top3Settle(env, close);
  for (const t of [close + 15 * H + 60_000, close + 3 * D, close + 7 * D - 60_000]) {
    setNow(t); resetTop3Cache();
    const g = (await call('b@x.vn', 'GET', '/top3', null, 'B')).body;
    assert.deepEqual(gameTitles(g, day), [['fight', 'Phong'], ['splendor', 'Phong']], 'Rắn vẫn chưa trao');
    assert.deepEqual(g.last.held, ['snake2048']);
  }
  const tc = (await call('phong@x.vn', 'GET', '/top3', null, 'Phong')).body.mine.choose;
  assert.equal(tc.locked, false); assert.equal(tc.deadline, close + 7 * D, 'xác nhận được tới lần chốt kế');
  const k = await call('phong@x.vn', 'POST', '/week/keep', { period: day, keep: ['fight', 'snake2048'] }, 'Phong');
  assert.equal(k.status, 200);
  assert.deepEqual(gameTitles((await call('b@x.vn', 'GET', '/top3', null, 'B')).body, day), [['fight', 'Phong'], ['snake2048', 'Phong'], ['splendor', 'B']]);
});

test('Xác nhận một lần; xoá cache không làm người chọn 403 (C3); người ngoài 403', async () => {
  const close = CLOSE + 14 * D, day = '2026-11-26';
  boards.fight = [P('Phong', 'phong@x.vn', 1300), P('B', 'b@x.vn', 1200)];
  boards.splendor = [P('Phong', 'phong@x.vn', 1250), P('B', 'b@x.vn', 1100)];
  boards.snake2048 = [P('Phong', 'phong@x.vn', 9000), P('Minh', 'minh@x.vn', 5000)];
  await top3Settle(env, close);
  setNow(close + H); resetTop3Cache();
  assert.ok((await call('phong@x.vn', 'GET', '/top3', null, 'Phong')).body.mine?.choose);
  resetTop3Cache();
  assert.equal((await call('an@x.vn', 'POST', '/week/keep', { period: day, keep: ['fight', 'splendor'] }, 'An')).status, 403);
  assert.equal((await call('phong@x.vn', 'POST', '/week/keep', { period: day, keep: ['fight', 'splendor'] }, 'Phong')).status, 200);
  assert.equal((await call('phong@x.vn', 'POST', '/week/keep', { period: day, keep: ['fight', 'snake2048'] }, 'Phong')).status, 409);
});
test('N1: ảnh chụp bù không ghép được email ⇒ người thắng vẫn ĐEO (khoá giả), không thành người chọn; tên trùng nhiều email không ai thấy popup; ghép không phân biệt hoa-thường', async () => {
  for (const [e, n] of [['trung1@x.vn', 'Trùng'], ['trung2@x.vn', 'Trùng'], ['hoa@x.vn', 'Hoa Lan']]) { setNow(NOW - D); await call(e, 'GET', '/garden', null, n); }
  const close = PREV + 7 * D, day = '2026-11-12', from = close - 6 * D - 14 * H; // kỳ 12/11 mất ảnh chụp ⇒ dựng bù từ kv
  await env.DB.prepare(`DELETE FROM kv WHERE k LIKE 'top3:pending:%'`).run();
  await setKv('top3:last', { day, from, to: close, settledAt: close, min: TOP3.min, games: {
    fight: [{ rank: 1, name: 'Ma', wins: 1300, award: 1 }, { rank: 2, name: 'B', wins: 1200, award: 2 }], // 'Ma' không có trong players
    splendor: [{ rank: 1, name: 'Trùng', wins: 1250, award: 1 }, { rank: 2, name: 'B', wins: 1100, award: 2 }], // tên trùng 2 email
    snake2048: [{ rank: 1, name: 'Trùng', wins: 9000, award: 1 }, { rank: 2, name: 'Minh', wins: 5000, award: 2 }],
    photobooth: [{ rank: 1, name: 'Trùng', wins: 30, award: 1 }, { rank: 2, name: 'Minh', wins: 20, award: 0 }] } });
  await setKv('top3:extra', { day, from, to: close, settledAt: close, games: { gym: [{ name: 'Ma', fit: 9 }], co_vua: [{ name: '  hoa LAN ', elo: 1200 }] } });
  setNow(close + 3 * H); resetTop3Cache();
  const g = (await call('b@x.vn', 'GET', '/top3', null, 'B')).body;
  assert.deepEqual(gameTitles(g, day), [['co_vua', '  hoa LAN '], ['fight', 'Ma'], ['gym', 'Ma'], ['photobooth', 'Trùng'], ['snake2048', 'Trùng'], ['splendor', 'Trùng']], 'người không ghép được vẫn đeo đủ, không ai lên thay');
  for (const e of ['trung1@x.vn', 'trung2@x.vn']) assert.equal((await call(e, 'GET', '/top3', null, 'Trùng')).body.mine, null, 'tên trùng: không ai thấy popup');
  assert.equal((await call('trung1@x.vn', 'POST', '/week/keep', { period: day, keep: ['splendor', 'snake2048'] }, 'Trùng')).status, 403);
  const snap = await kv(`top3:pending:${day}`);
  assert.equal(snap.games.co_vua[0][0].email, 'hoa@x.vn', 'ghép không phân biệt hoa-thường / khoảng trắng');
  assert.equal(snap.games.fight[0][0].email, '?ma'); assert.deepEqual(snap.final.choosers, {});
});
