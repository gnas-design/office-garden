// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// TOP 3 các game theo tuần trên D1 local: kỳ thứ Sáu 07:00 → thứ Năm 21:00 giờ VN, Elo hiện tại / điểm Rắn, hoà, hạng trống, trần 300 / người / kỳ
// chạy lại không cộng đôi, người chưa có ví, GET /top3 + titles.games, cron cũ vẫn chạy daily. Convex giả bằng stub globalThis.fetch.
// Phần cuối kiểm weekBoard của convex/top3.js bằng ctx giả (Elo hiện tại Võ đài / Splendor, người đã chơi ≥ 1; Rắn weekBest đúng kỳ).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { TOP3, TOP3_CRON, TITLES, lastClose, periodEnding, rankGame, top3Settle, top3Backfill } from '../src/top3.js';
import { isTester } from '../src/testers.js';
import { weekBoard, currentPeriod, lastClose as cvLastClose, activeIn, idlePlan, BACKFILL, PB_BACKFILL_TO } from '../../convex/lib/top3core.js';

const SECRET = 'test-secret-0123456789abcdef', KEY = 'top3-test-key', SITE = 'https://cv.test';
const Z = (s) => Date.parse(s); // giờ UTC; giờ VN = UTC + 7
const CLOSE1 = Z('2026-11-05T14:00:00Z'); // thứ Năm 05/11 21:00 VN: lần chốt đầu
let px, env, boards = { fight: [], splendor: [] }, calls = [], realFetch, convexStatus = 200, resetResp = [], resetStatus = 200, resetCalls = [];
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, body, admin = 0) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: email.split('@')[0], m: 1, a: admin, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const one = (sql, ...b) => env.DB.prepare(sql).bind(...b).first();
const bal = async (e) => (await one('SELECT balance FROM players WHERE email = ?', e))?.balance;
const topRows = async () => (await env.DB.prepare("SELECT email, amount, ref FROM ledger WHERE kind = 'top' ORDER BY id").all()).results;
const R = (email, wins, played, firstAt = 1) => ({ name: email.split('@')[0], email, wins, played, firstAt });

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173', CONVEX_SITE_URL: SITE, TOP3_SECRET: KEY };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0007_elo_resets.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await px.env.DB.prepare(s).run();
  }
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { // Convex giả: chỉ chặn đúng HTTP action /top3 và /top3/reset
    if (String(url) === `${SITE}/top3/reset`) {
      resetCalls.push({ auth: init?.headers?.Authorization, body: JSON.parse(init.body) });
      if (resetStatus !== 200) return new Response('err', { status: resetStatus });
      return new Response(JSON.stringify({ resets: resetResp }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (String(url) !== `${SITE}/top3`) return realFetch(url, init);
    calls.push({ auth: init?.headers?.Authorization, body: JSON.parse(init.body) });
    if (init?.headers?.Authorization !== `Bearer ${KEY}`) return new Response('unauthorized', { status: 401 });
    if (convexStatus !== 200) return new Response('err', { status: convexStatus });
    return new Response(JSON.stringify(boards), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  setNow(Z('2026-11-02T03:00:00Z'));
  for (const e of ['a@x.vn', 'b@x.vn', 'c@x.vn', 'd@x.vn', 'e@x.vn', 'f@x.vn', 's1@x.vn', 's2@x.vn', 's3@x.vn']) assert.equal((await call(e, 'GET', '/garden')).status, 200); // tạo hàng ví
});
after(async () => { globalThis.fetch = realFetch; await px?.dispose(); });
beforeEach(() => { calls = []; convexStatus = 200; resetResp = []; resetStatus = 200; resetCalls = []; });

test('kỳ đúng giờ VN: biên thứ Năm 21:00 / thứ Sáu 07:00', () => {
  assert.equal(lastClose(CLOSE1), CLOSE1); // đúng 21:00 thứ Năm: chốt kỳ vừa xong
  assert.equal(lastClose(CLOSE1 - 1), CLOSE1 - 7 * 864e5); // 20:59:59 còn thuộc kỳ trước
  assert.equal(lastClose(Z('2026-11-05T23:59:00Z')), CLOSE1); // thứ Sáu 06:59 VN
  assert.equal(lastClose(Z('2026-11-11T10:00:00Z')), CLOSE1); // thứ Tư tuần sau
  const p = periodEnding(CLOSE1);
  assert.equal(p.from, Z('2026-10-30T00:00:00Z')); // thứ Sáu 30/10 07:00 VN
  assert.equal(p.to, CLOSE1);
  assert.equal(p.day, '2026-11-05');
  // Convex: kỳ đang chạy; trong khe 21:00 → 07:00 thì from ở tương lai (chưa tính trận nào). Bản Convex khớp bản Worker.
  for (const t of [CLOSE1 - 1, CLOSE1, Z('2026-11-06T00:00:00Z'), Z('2026-11-09T05:00:00Z')]) assert.equal(cvLastClose(t), lastClose(t));
  assert.deepEqual(currentPeriod(Z('2026-11-02T03:00:00Z')), { from: p.from, to: p.to });
  const gap = currentPeriod(CLOSE1 + 3_600_000);
  assert.equal(gap.from, Z('2026-11-06T00:00:00Z')); assert.ok(gap.from > CLOSE1 + 3_600_000);
});

test('xếp hạng (Elo hiện tại, bỏ ngưỡng): hoà Elo → người đạt mức đó SAU CÙNG đứng trên; không chơi trong kỳ thì loại; hạng trống', () => {
  // a và b cùng 1200: b đạt 1200 lúc 90 (sau a lúc 50) → b trên; cùng lúc (c, d cùng 1100 lúc 70) → chơi nhiều hơn → tên
  const r = rankGame([R('a@x.vn', 1200, 9, 50), R('b@x.vn', 1200, 2, 90), R('c@x.vn', 1100, 3, 70), R('d@x.vn', 1100, 5, 70)], TOP3.min.fight);
  assert.deepEqual(r.map((x) => [x.email, x.award]), [['b@x.vn', 1], ['a@x.vn', 2], ['d@x.vn', 3], ['c@x.vn', 0]]);
  // Không chơi trong kỳ (played 0, dù Elo cao nhất) → loại, người kế được thay lên
  assert.deepEqual(rankGame([R('a@x.vn', 1500, 0), R('b@x.vn', 1010, 1), R('c@x.vn', 990, 2)], 1).map((x) => [x.email, x.award]), [['b@x.vn', 1], ['c@x.vn', 2]]);
  // 1 người chơi trong kỳ: không ai nhận (top 1 cần ≥ 2 người); kỳ không ai chơi: không ai nhận
  assert.deepEqual(rankGame([R('a@x.vn', 1100, 3), R('b@x.vn', 1300, 0)], 1).map((x) => x.award), [0]);
  assert.deepEqual(rankGame([R('a@x.vn', 1300, 0), R('b@x.vn', 1200, 0)], 1), []);
  assert.deepEqual(rankGame([], 1), []);
  assert.deepEqual(TOP3.min, { fight: 1, splendor: 1, snake2048: 1, photobooth: 1 });
});

test('tên danh hiệu chốt: ≤ 20 ký tự kể cả emoji, đủ 3 game', () => {
  assert.deepEqual(TITLES.fight.label, '🥊 Minh Chủ Võ Lâm');
  assert.deepEqual(TITLES.splendor.label, '💎 Phú Hộ Đá Quý');
  assert.deepEqual(TITLES.snake2048.label, '🐍 Xà Vương Luồn Lách');
  for (const g of TOP3.games) assert.ok([...TITLES[g].label].length <= 20, g);
  assert.deepEqual(TOP3.games, ['fight', 'splendor', 'snake2048', 'photobooth']);
  assert.equal(TITLES.photobooth.label, '📸 Xí Xọn');
  assert.equal(TOP3.min.snake2048, 1);
});

test('Rắn Công Sở: điểm cao nhất, hoà điểm thì ai đạt SAU đứng trên; tài khoản test bị loại (hạng dồn lên)', () => {
  const r = rankGame([R('a@x.vn', 1200, 1, 300), R('b@x.vn', 1200, 1, 100), R('c@x.vn', 800, 1, 50), R('d@x.vn', 0, 1)], TOP3.min.snake2048);
  assert.deepEqual(r.map((x) => [x.email, x.award]), [['a@x.vn', 1], ['b@x.vn', 2], ['c@x.vn', 3], ['d@x.vn', 0]]);
  const t = rankGame([R('TEST@example.com', 99, 9), R('a@x.vn', 7, 9), R('b@x.vn', 6, 9), R('c@x.vn', 5, 9)], 5);
  assert.deepEqual(t.map((x) => [x.email, x.rank, x.award]), [['a@x.vn', 1, 1], ['b@x.vn', 2, 2], ['c@x.vn', 3, 3]]);
  assert.equal(isTester('Test@example.com'), true);
  assert.equal(isTester('a@x.vn'), false);
});

test('trước kỳ đầu: không chốt, không gọi Convex', async () => {
  const r = await top3Settle(env, CLOSE1 - 60_000); // 20:59 thứ Năm 05/11 → kỳ 23/10–29/10, trước khi mở
  assert.equal(r.skipped, 'chua-mo');
  assert.equal(calls.length, 0);
});

test('Convex sai khoá / lỗi: ném lỗi, không ghi gì', async () => {
  convexStatus = 500;
  await assert.rejects(top3Settle(env, CLOSE1), /500/);
  await assert.rejects(top3Settle({ ...env, TOP3_SECRET: 'sai' }, CLOSE1), /401/);
  assert.equal((await topRows()).length, 0);
  assert.equal(await one("SELECT v FROM kv WHERE k = 'top3:last'"), null);
  assert.equal(resetCalls.length, 0); // chưa trả thưởng được thì không kéo Elo
});

test('chốt kỳ đầu: cộng ví 150 / 100 / 50, ledger top:<game>:<ngày>:<hạng>, chạy lại không cộng đôi, kv không email', async () => {
  boards = {
    fight: [R('a@x.vn', 1250, 9), R('b@x.vn', 1300, 8), R('c@x.vn', 1200, 8), R('d@x.vn', 1100, 4)], // Elo hiện tại
    splendor: [R('s1@x.vn', 1220, 6), R('s2@x.vn', 1180, 5), R('s3@x.vn', 1500, 0)], // s3: Elo chưa chơi ván nào → không tính: chỉ hạng 1, 2
    snake2048: [R('test@example.com', 9000, 1, 1), R('d@x.vn', 2048, 1, 30), R('c@x.vn', 1024, 1, 20)], // Rắn: điểm; tài khoản test bị loại
  };
  const b0 = Object.fromEntries(await Promise.all(['a', 'b', 'c', 'd', 's1', 's2', 's3'].map(async (n) => [n, await bal(`${n}@x.vn`)])));
  const r = await top3Settle(env, CLOSE1);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body, { from: Z('2026-10-30T00:00:00Z'), to: CLOSE1 });
  assert.equal(r.day, '2026-11-05');
  const gain = async (n) => (await bal(`${n}@x.vn`)) - b0[n];
  assert.deepEqual([await gain('b'), await gain('a'), await gain('c'), await gain('d')], [150, 100, 50 + 100, 150]); // c: top 3 Võ đài + top 2 Rắn; d: top 1 Rắn
  assert.deepEqual([await gain('s1'), await gain('s2'), await gain('s3')], [150, 100, 0]);
  const led = await topRows();
  assert.deepEqual(led.map((x) => x.ref).sort(), ['top:fight:2026-11-05:1', 'top:fight:2026-11-05:2', 'top:fight:2026-11-05:3', 'top:snake2048:2026-11-05:1', 'top:snake2048:2026-11-05:2', 'top:splendor:2026-11-05:1', 'top:splendor:2026-11-05:2']);
  const kv = JSON.parse((await one("SELECT v FROM kv WHERE k = 'top3:last'")).v);
  assert.equal(kv.day, '2026-11-05');
  assert.ok(!JSON.stringify(kv).includes('@'), 'kv không chứa email');
  assert.deepEqual(kv.games.snake2048.map((x) => [x.rank, x.name, x.wins, x.bonus]), [[1, 'd', 2048, 150], [2, 'c', 1024, 100]]);
  assert.deepEqual(kv.games.fight.map((x) => [x.rank, x.name, x.award, x.bonus]), [[1, 'b', 1, 150], [2, 'a', 2, 100], [3, 'c', 3, 50], [4, 'd', 0, 0]]);
  // Chạy lại (cron lặp, chạy tay, chạy bù sau vài giờ): không cộng đôi, kv vẫn đúng
  await top3Settle(env, CLOSE1);
  await top3Settle(env, CLOSE1 + 5 * 3_600_000);
  assert.deepEqual([await gain('b'), await gain('a'), await gain('c'), await gain('d'), await gain('s1'), await gain('s2')], [150, 100, 150, 150, 150, 100]);
  assert.equal((await topRows()).length, 7);
  assert.equal(JSON.parse((await one("SELECT v FROM kv WHERE k = 'top3:last'")).v).games.fight[0].name, 'b');
});

test('GET /top3 và titles.games trong /garden, /garden/summary (không email)', async () => {
  setNow(CLOSE1 + 3_600_000);
  const g = await call('a@x.vn', 'GET', '/top3');
  assert.equal(g.status, 200);
  assert.equal(g.body.last.day, '2026-11-05');
  assert.deepEqual(g.body.titles.map((t) => [t.game, t.name, t.label]), [['fight', 'b', '🥊 Minh Chủ Võ Lâm'], ['splendor', 's1', '💎 Phú Hộ Đá Quý'], ['snake2048', 'd', '🐍 Xà Vương Luồn Lách']]);
  assert.equal(g.body.titles[0].until, CLOSE1 + 7 * 864e5);
  assert.ok(!JSON.stringify(g.body).includes('@x.vn'));
  const gd = await call('a@x.vn', 'GET', '/garden');
  assert.equal(gd.body.titles.games.length, 3);
  const sm = await call('a@x.vn', 'GET', '/garden/summary');
  assert.equal(sm.body.titles.games[1].name, 's1');
  // Hết hiệu lực (sau lần chốt kế + 1 ngày chờ chạy bù): không còn danh hiệu
  setNow(CLOSE1 + 9 * 864e5);
  assert.deepEqual((await call('c@x.vn', 'GET', '/top3')).body.titles, []);
});

test('trần 300 🪷 / người / kỳ (gộp game) và người chưa có ví vẫn nhận', async () => {
  const cap0 = TOP3.cap; TOP3.cap = 200; // 2 game tối đa đúng 300 nên hạ trần để thấy kẹp
  try {
    const CLOSE2 = CLOSE1 + 7 * 864e5;
    boards = { fight: [R('e@x.vn', 9, 9), R('f@x.vn', 8, 9), R('ghost@x.vn', 7, 9)], splendor: [R('e@x.vn', 5, 5), R('f@x.vn', 4, 6)] };
    const e0 = await bal('e@x.vn'), f0 = await bal('f@x.vn');
    const r = await top3Settle(env, CLOSE2);
    assert.equal((await bal('e@x.vn')) - e0, 200); // 150 (Võ đài) + 50 (Splendor bị kẹp từ 150)
    assert.equal((await bal('f@x.vn')) - f0, 200); // 100 + 100 (vừa chạm trần 200)
    assert.deepEqual(r.newWallet, [{ game: 'fight', rank: 3, name: 'ghost' }]); // chưa từng mở Vườn Pet: máy chủ tạo ví trong cùng batch
    assert.equal(await bal('ghost@x.vn'), 50);
    assert.equal((await one("SELECT name FROM players WHERE email = 'ghost@x.vn'")).name, 'ghost');
    assert.equal((await one("SELECT COUNT(*) AS n FROM ledger WHERE email = 'ghost@x.vn' AND kind = 'top'")).n, 1);
    const r2 = await top3Settle(env, CLOSE2 + 60_000);
    assert.equal((await bal('e@x.vn')) - e0, 200);
    assert.deepEqual(r2.newWallet, []); assert.equal(await bal('ghost@x.vn'), 50); // chạy lại: không tạo ví lần hai, không trả đôi
    assert.equal((await one("SELECT COUNT(*) AS n FROM players WHERE email = 'ghost@x.vn'")).n, 1);
    const kv = JSON.parse((await one("SELECT v FROM kv WHERE k = 'top3:last'")).v);
    assert.equal(kv.day, '2026-11-12');
    assert.equal(kv.games.fight[2].noWallet, undefined); assert.equal(kv.games.fight[2].bonus, 50);
    // Chạy bù kỳ CŨ hơn (lỡ tay) không đè kv của kỳ mới
    await top3Settle(env, CLOSE1 + 60_000);
    assert.equal(JSON.parse((await one("SELECT v FROM kv WHERE k = 'top3:last'")).v).day, '2026-11-12');
  } finally { TOP3.cap = cap0; }
});

test('POST /admin/top3-settle: chỉ admin', async () => {
  setNow(CLOSE1 + 7 * 864e5 + 3_600_000);
  assert.equal((await call('a@x.vn', 'POST', '/admin/top3-settle', {})).status, 403);
  const r = await call('a@x.vn', 'POST', '/admin/top3-settle', {}, 1);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.day, '2026-11-12');
});

test('scheduled: cron cũ chạy daily, cron thứ Năm chốt top 3', async () => {
  const run = async (cron, ms) => { setNow(ms); const ps = []; await worker.scheduled({ cron, scheduledTime: ms }, env, { waitUntil: (p) => ps.push(p) }); await Promise.all(ps); };
  const v0 = JSON.parse((await one("SELECT v FROM kv WHERE k = 'ver'")).v).garden;
  await run('0 17 * * *', Z('2026-11-13T17:00:00Z'));
  assert.equal(calls.length, 0); // cron cũ không gọi Convex
  assert.equal(JSON.parse((await one("SELECT v FROM kv WHERE k = 'ver'")).v).garden, v0 + 1); // daily() có chạy (bump)
  boards = { fight: [], splendor: [] };
  await run(TOP3_CRON, Z('2026-11-19T14:00:00Z'));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body, { from: Z('2026-11-13T00:00:00Z'), to: Z('2026-11-19T14:00:00Z') });
  assert.equal(JSON.parse((await one("SELECT v FROM kv WHERE k = 'top3:last'")).v).day, '2026-11-19');
});

test('kéo Elo người không chơi (sau khi trả thưởng): gọi /top3/reset đúng kỳ, ghi nhật ký D1, chạy lại không ghi đôi; reset lỗi không hỏng thưởng', async () => {
  const CLOSE3 = CLOSE1 + 14 * 864e5, day = '2026-11-19';
  boards = { fight: [R('a@x.vn', 1300, 2, 5), R('b@x.vn', 1200, 1, 6)], splendor: [] };
  resetResp = [{ game: 'fight', email: 'Old@x.vn', name: 'old', old: 1420, base: 1000 }, { game: 'splendor', email: 'nghi@x.vn', name: 'nghi', old: 1180, base: 1000 }];
  const r = await top3Settle(env, CLOSE3);
  assert.equal(resetCalls.length, 1);
  assert.equal(resetCalls[0].auth, `Bearer ${KEY}`);
  assert.deepEqual(resetCalls[0].body, { from: CLOSE3 - 6 * 864e5 - 14 * 3_600_000, to: CLOSE3 });
  assert.equal(r.resetError, null);
  const log = async () => (await env.DB.prepare('SELECT email, game, old, new, day FROM elo_resets ORDER BY id').all()).results;
  assert.deepEqual(await log(), [{ email: 'old@x.vn', game: 'fight', old: 1420, new: 1000, day }, { email: 'nghi@x.vn', game: 'splendor', old: 1180, new: 1000, day }]);
  await top3Settle(env, CLOSE3 + 60_000); // chạy lại: Convex trả lại đúng các dòng đã kéo → INSERT OR IGNORE
  assert.equal((await log()).length, 2);
  // Reset lỗi: phần thưởng vẫn ghi, trả resetError, không thêm nhật ký
  const CLOSE4 = CLOSE3 + 7 * 864e5, a0 = await bal('a@x.vn');
  resetStatus = 500; resetResp = [{ game: 'fight', email: 'x@x.vn', old: 1300, base: 1000 }];
  const r4 = await top3Settle(env, CLOSE4);
  assert.match(r4.resetError, /500/);
  assert.equal((await bal('a@x.vn')) - a0, 150);
  assert.equal((await log()).length, 2);
});

test('CHỐT BÙ kỳ đầu 23/10 07:00 → 30/10 07:00: chỉ chạy trong 2 ngày sau mốc, ngày chốt 2026-10-29, cron một lần, chạy lại không cộng đôi', async () => {
  const B = TOP3.backfill;
  assert.deepEqual({ from: B.from, to: B.to }, BACKFILL); // khớp Convex
  assert.equal(B.from, Z('2026-10-23T00:00:00Z')); assert.equal(B.to, Z('2026-10-30T00:00:00Z'));
  assert.equal((await top3Backfill(env, B.to - 60_000)).skipped, 'ngoai-gio-chot-bu');
  assert.equal((await top3Backfill(env, B.to + 3 * 864e5)).skipped, 'ngoai-gio-chot-bu');
  assert.equal(calls.length, 0);
  boards = { fight: [R('a@x.vn', 1280, 3, 9), R('b@x.vn', 1250, 1, 8)], splendor: [R('s1@x.vn', 1100, 2, 5), R('s2@x.vn', 1100, 1, 7)], snake2048: [] };
  resetResp = [{ game: 'fight', email: 'nghi@x.vn', name: 'nghi', old: 1333, base: 1000 }];
  const a0 = await bal('a@x.vn'), s20 = await bal('s2@x.vn');
  const run = async (ms) => { setNow(ms); const ps = []; await worker.scheduled({ cron: B.cron, scheduledTime: ms }, env, { waitUntil: (p) => ps.push(p) }); await Promise.all(ps); };
  assert.equal(B.cron, '0 * 30 10 *');
  await env.DB.prepare("DELETE FROM kv WHERE k = 'top3:last'").run(); // như prod: chưa chốt kỳ nào (các test trước đã ghi kỳ mới hơn)
  await run(B.to); // 07:00 sáng 30/10
  assert.deepEqual(calls[0].body, { from: B.from, to: B.to });
  assert.deepEqual(resetCalls[0].body, { from: B.from, to: B.to });
  assert.equal((await bal('a@x.vn')) - a0, 150);
  assert.equal((await bal('s2@x.vn')) - s20, 150); // hoà Elo 1100: s2 đạt sau (7 > 5) đứng trên
  assert.ok(await one("SELECT 1 FROM ledger WHERE ref = 'top:fight:2026-10-29:1'"));
  assert.ok(await one("SELECT 1 FROM elo_resets WHERE email = 'nghi@x.vn' AND day = '2026-10-29'"));
  const n0 = calls.length;
  await run(B.to + 3_600_000); // cron giờ kế: đã chốt → bỏ qua, không gọi Convex
  assert.equal(calls.length, n0);
  const ad = await top3Backfill(env, B.to + 2 * 3_600_000, true); // admin chạy lại (force): gọi Convex nhưng không cộng đôi
  assert.equal(ad.day, '2026-10-29'); assert.equal(calls.length, n0 + 1);
  assert.equal((await bal('a@x.vn')) - a0, 150);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) n FROM ledger WHERE ref LIKE 'top:%:2026-10-29:%'").first()).n, 4);
});

test('Photobooth "Xí Xọn": chỉ hạng 1 nhận 150 + danh hiệu, cần ≥ 2 người chụp, hoà số ảnh thì chụp sau cùng trên', async () => {
  assert.deepEqual(rankGame([R('a@x.vn', 12, 12, 50), R('b@x.vn', 12, 12, 90), R('c@x.vn', 3, 3)], 1, 1).map((x) => [x.email, x.award]), [['b@x.vn', 1], ['a@x.vn', 0], ['c@x.vn', 0]]);
  assert.deepEqual(rankGame([R('a@x.vn', 9, 9)], 1, 1).map((x) => x.award), [0]); // một mình chụp: không trao
  const CLOSE5 = CLOSE1 + 35 * 864e5;
  boards = { fight: [], splendor: [], photobooth: [R('a@x.vn', 7, 7, 10), R('b@x.vn', 5, 5, 20), R('c@x.vn', 4, 4, 30)] };
  const a0 = await bal('a@x.vn'), b0 = await bal('b@x.vn');
  const r = await top3Settle(env, CLOSE5);
  assert.equal((await bal('a@x.vn')) - a0, 150);
  assert.equal((await bal('b@x.vn')) - b0, 0);
  assert.deepEqual(r.games.photobooth.map((x) => [x.name, x.award, x.bonus]), [['a', 1, 150], ['b', 0, 0], ['c', 0, 0]]);
  setNow(CLOSE5 + 3_600_000);
  assert.ok((await call('a@x.vn', 'GET', '/top3')).body.titles.some((t) => t.game === 'photobooth' && t.name === 'a' && t.label === '📸 Xí Xọn'));
});

// ---------- convex/top3.js: weekBoard với ctx giả ----------
// by_at: trận / ván trong [gte, lt) tăng dần; by_email: dòng thống kê (Elo hiện tại) của một người.
function fakeCtx(tables) {
  return { db: { query: (t) => ({ withIndex: (idx, f) => {
    if (idx === 'by_email') { let e; f({ eq: (k, x) => { e = x; return {}; } }); return { first: async () => (tables[t] || []).find((r) => r.email === e) || null }; }
    assert.equal(idx, 'by_at');
    const c = {}; const q = { gte: (k, x) => { c.gte = x; return q; }, lt: (k, x) => { c.lt = x; return q; } }; f(q);
    const rows = (tables[t] || []).filter((r) => r.at >= c.gte && r.at < c.lt).sort((a, b) => a.at - b.at);
    return { take: async (n) => rows.slice(0, n) };
  } }) } };
}
const F = (email, pvpElo) => ({ email, name: email[0].toUpperCase(), pvpElo, pvpGames: 20, botElo: 2000, botGames: 50 });
test('weekBoard Võ đài: Elo đấu người hiện tại, chỉ người đấu trận khớp với ≥ 3 đối thủ khác nhau trong kỳ (05/11); hoà Elo thì người đạt sau cùng trên; loại tài khoản test', async () => {
  const M = (at, a, b, winner, x = {}) => ({ at, a, b, winner, ...x });
  const ctx = fakeCtx({
    fightStats: [F('an@x', 1210.4), F('binh@x', 1209.6), F('chi@x', 1500), F('dung@x', 1150), F('em@x', 1600), F('test@example.com', 1400)],
    fightMatches: [
      M(10, 'an@x', 'binh@x', 'an@x'), M(20, 'binh@x', 'dung@x', 'binh@x'), M(30, 'an@x', 'dung@x', 'an@x'), // an chạm 1210 lúc 30, binh lúc 20
      M(11, 'an@x', 'giang@x', 'an@x'), M(12, 'binh@x', 'giang@x', 'binh@x'), M(13, 'dung@x', 'giang@x', 'dung@x'), // đối thủ thứ 3 (giang chỉ có 3 đối thủ nhưng không có dòng thống kê)
      M(40, 'test@example.com', 'dung@x', 'dung@x'),
      M(50, 'chi@x', '', '', { pending: true }), M(60, 'chi@x', 'an@x', '', { disputed: true }), M(70, 'chi@x', 'an@x', 'chi@x', { capped: true }), // chi: không trận nào tính
      M(5, 'em@x', 'an@x', 'em@x'), M(100, 'em@x', 'an@x', 'em@x'), // em chỉ chơi ngoài kỳ [10, 100): Elo cao nhất nhưng bị loại
    ],
  });
  const r = await weekBoard(ctx, 'fight', 10, 100);
  assert.deepEqual(r.map((x) => [x.email, x.wins, x.played, x.firstAt]), [['an@x', 1210, 3, 30], ['binh@x', 1210, 3, 20], ['dung@x', 1150, 4, 40]]); // dung: tài khoản test không tính là đối thủ
  assert.equal(r[0].name, 'A');
  // binh tụt rồi lên lại đúng 1210 lúc 80 (trận mới nhất) → đè lại an
  const ctx2 = fakeCtx({ fightStats: [F('an@x', 1210), F('binh@x', 1210)], fightMatches: [M(11, 'an@x', 'giang@x', 'an@x'), M(12, 'binh@x', 'giang@x', 'binh@x'), M(30, 'an@x', 'dung@x', 'an@x'), M(60, 'binh@x', 'an@x', 'an@x'), M(80, 'binh@x', 'dung@x', 'binh@x')] });
  const r2 = (await weekBoard(ctx2, 'fight', 10, 100)).filter((x) => x.email !== 'dung@x');
  assert.deepEqual(r2.map((x) => [x.email, x.firstAt]), [['binh@x', 80], ['an@x', 60]]);
  // kỳ không ai chơi → bảng rỗng
  assert.deepEqual(await weekBoard(fakeCtx({ fightStats: [F('an@x', 1300)], fightMatches: [] }), 'fight', 10, 100), []);
});
test('weekBoard Võ đài: hai người thông đồng 90 trận không vào Top 3; người đấu ≥ 3 đối thủ khác nhau vẫn vào; người thông đồng vẫn tính là có chơi (không bị kéo Elo); dữ liệu cũ capped vẫn bỏ', async () => {
  const M = (at, a, b, winner, x = {}) => ({ at, a, b, winner, ...x });
  const bom = []; for (let i = 0; i < 90; i++) bom.push(M(20 + i * 0.5, i % 2 ? 'x@x' : 'y@x', i % 2 ? 'y@x' : 'x@x', 'x@x'));
  const ctx = fakeCtx({
    fightStats: [F('x@x', 2400), F('y@x', 1100), F('z@x', 1080), F('a@x', 1000), F('b@x', 990), F('c@x', 980)],
    fightMatches: [...bom, M(70, 'z@x', 'a@x', 'z@x'), M(71, 'z@x', 'b@x', 'z@x'), M(72, 'c@x', 'z@x', 'z@x'), M(73, 'x@x', 'a@x', 'x@x', { capped: true }), M(74, 'x@x', 'b@x', '', { disputed: true })],
  });
  const r = await weekBoard(ctx, 'fight', 10, 100);
  assert.deepEqual(r.map((x) => [x.email, x.played]), [['z@x', 3]]); // x (Elo 2400, 90 trận) và y chỉ đấu nhau; capped / disputed không tính đối thủ
  const act = await activeIn(ctx, 'fight', 10, 100);
  assert.equal(act.get('x@x').played, 90); assert.equal(act.get('x@x').opps.size, 1);
  const plan = idlePlan([{ email: 'x@x', elo: 2400 }, { email: 'b@x', elo: 1200 }, { email: 'q@x', elo: 1300 }], act, 100, 1000);
  assert.deepEqual(plan.todo.map((d) => d.email), ['q@x']); // x / b có chơi trong kỳ: không kéo Elo; q không chơi: kéo về 1000
  const ctx3 = fakeCtx({ fightStats: [F('x@x', 2400)], fightMatches: [...bom, M(80, 'x@x', 'a@x', 'x@x'), M(81, 'x@x', 'test@example.com', 'x@x')] });
  assert.deepEqual(await weekBoard(ctx3, 'fight', 10, 100), []); // y + a + tài khoản test = 2 đối thủ thật: chưa đủ
  const ctx4 = fakeCtx({ fightStats: [F('x@x', 2400)], fightMatches: [...bom, M(80, 'x@x', 'a@x', 'x@x'), M(81, 'x@x', 'b@x', 'x@x')] });
  assert.deepEqual((await weekBoard(ctx4, 'fight', 10, 100)).map((x) => [x.email, x.played]), [['x@x', 92]]); // đủ 3 đối thủ khác nhau: vào
});
test('weekBoard Splendor: Elo hiện tại, chỉ người chơi ≥ 1 ván (≥ 2 người thật) trong kỳ', async () => {
  const S = (email, elo) => ({ email, name: email.split('@')[0], elo, games: 9, wins: 0 });
  const P = (email, place) => ({ email, name: email.split('@')[0], place, points: 0, cards: 0, eloBefore: 1000, eloAfter: 1000 });
  const ctx = fakeCtx({
    splendorStats: [S('a@x', 1100.2), S('b@x', 1250), S('c@x', 1400), S('d@x', 1300)],
    splendorGames: [{ at: 10, winner: 'a', players: [P('a@x', 1), P('b@x', 2)] }, { at: 20, winner: 'c', players: [P('c@x', 1), P('bot:Ruby', 2)] }, { at: 2000, players: [P('d@x', 1), P('a@x', 2)] }],
  });
  assert.deepEqual((await weekBoard(ctx, 'splendor', 0, 1000)).map((x) => [x.email, x.wins, x.played]), [['b@x', 1250, 1], ['a@x', 1100, 1]]); // c: ván có bot; d: ngoài kỳ
});
test('weekBoard Rắn Công Sở: weekBest đúng kỳ (weekKey = to), > 0, hoà điểm ai đạt sau trên, loại tài khoản test', async () => {
  const S = (email, weekKey, weekBest, weekAt) => ({ game: 'snake2048', email, name: email.split('@')[0], score: 99999, weekKey, weekBest, weekAt });
  const rows = [S('a@x', 500, 1200, 30), S('b@x', 500, 1200, 20), S('c@x', 400, 5000, 10), S('d@x', 500, 0, 5), { game: 'snake2048', email: 'e@x', name: 'e', score: 70 }, S('test@example.com', 500, 9000, 1)];
  const ctx = { db: { query: (t) => ({ withIndex: (idx, f) => {
    assert.equal(t, 'scores'); assert.equal(idx, 'by_game_email');
    let g; f({ eq: (k, x) => { g = x; return {}; } }); assert.equal(g, 'snake2048');
    return { take: async () => rows };
  } }) } };
  const r = await weekBoard(ctx, 'snake2048', 100, 500);
  assert.deepEqual(r.map((x) => [x.email, x.wins, x.played, x.firstAt]), [['a@x', 1200, 1, 30], ['b@x', 1200, 1, 20]]);
});

test('idlePlan + activeIn: người chơi trong kỳ giữ Elo, không chơi về cơ bản, người mới giữa kỳ giữ, chạy lại không kéo lần hai, ≤ cơ bản / test không đụng', async () => {
  const M = (at, a, b, winner) => ({ at, a, b, winner });
  const ctx = fakeCtx({ fightMatches: [M(15, 'choi@x', 'moi@x', 'choi@x'), M(5, 'nghi@x', 'choi@x', 'nghi@x'), M(120, 'khe@x', 'choi@x', 'khe@x')] }); // moi@x: người mới vào giữa kỳ
  const act = await activeIn(ctx, 'fight', 10, 100);
  assert.deepEqual([...act.keys()].sort(), ['choi@x', 'moi@x']);
  const rows = [
    { _id: 1, email: 'choi@x', elo: 1300 }, { _id: 2, email: 'moi@x', elo: 1016 }, { _id: 3, email: 'nghi@x', elo: 1450 }, // nghi: chỉ chơi trước kỳ
    { _id: 4, email: 'khe@x', elo: 1100 }, // chỉ chơi sau mốc chốt (khe đêm thứ Năm): không tính cho kỳ này
    { _id: 5, email: 'thap@x', elo: 980 }, { _id: 6, email: 'test@example.com', elo: 1600 },
    { _id: 7, email: 'cu@x', elo: 1000, eloReset: { key: 100, elo: 1250, at: 1 } }, // đã kéo ở lần chạy trước cùng kỳ
    { _id: 8, email: 'lai@x', elo: 1040, eloReset: { key: 100, elo: 1300, at: 1 } }, // đã kéo rồi chơi lại trong khe: chạy bù không kéo lần hai
    { _id: 9, email: 'tuantruoc@x', elo: 1200, eloReset: { key: 50, elo: 1400, at: 1 } }, // kéo kỳ trước, kỳ này lại không chơi: kéo tiếp
  ];
  const { todo, done } = idlePlan(rows, act, 100, 1000);
  assert.deepEqual(todo.map((r) => r.email), ['nghi@x', 'khe@x', 'tuantruoc@x']);
  assert.deepEqual(done.map((r) => r.email), ['cu@x', 'lai@x']);
  // Kỳ không ai chơi: ai > cơ bản cũng về cơ bản
  assert.deepEqual(idlePlan([{ email: 'a@x', elo: 1200 }, { email: 'b@x', elo: 1000 }], new Map(), 100, 1000).todo.map((r) => r.email), ['a@x']);
});

test('weekBoard Rắn chốt bù: kỷ lục mọi thời đạt trong kỳ (updatedAt), đạt sau trên khi hoà', async () => {
  const S = (email, score, updatedAt) => ({ game: 'snake2048', email, name: email.split('@')[0], score, updatedAt });
  const rows = [S('a@x', 900, BACKFILL.from + 10), S('b@x', 900, BACKFILL.from + 20), S('c@x', 5000, BACKFILL.from - 1), S('d@x', 300, BACKFILL.to)];
  const ctx = { db: { query: () => ({ withIndex: () => ({ take: async () => rows }) }) } };
  assert.deepEqual((await weekBoard(ctx, 'snake2048', BACKFILL.from, BACKFILL.to)).map((x) => [x.email, x.wins]), [['b@x', 900], ['a@x', 900]]);
});

test('weekBoard Photobooth: đếm ảnh theo at trong kỳ (chốt bù tới 29/10 21:00), loại tài khoản test', async () => {
  const P = (email, at) => ({ email, name: email.split('@')[0], at });
  const photos = [P('a@x', BACKFILL.from + 1), P('a@x', BACKFILL.from + 5), P('b@x', BACKFILL.from + 3), P('b@x', BACKFILL.from + 9), P('c@x', PB_BACKFILL_TO), P('test@example.com', BACKFILL.from + 2)];
  const ctx = fakeCtx({ photos });
  assert.deepEqual((await weekBoard(ctx, 'photobooth', BACKFILL.from, BACKFILL.to)).map((x) => [x.email, x.wins, x.firstAt]), [['b@x', 2, BACKFILL.from + 9], ['a@x', 2, BACKFILL.from + 5]]); // c: sau 29/10 21:00
});

test('trần GỘP 300 / người / kỳ: sổ top + sổ week cùng ngày chốt; trao theo thứ tự ghi, phần vượt bỏ, không chuyển người khác', async () => {
  const { weekPay } = await import('../src/week.js');
  const CLOSE3 = CLOSE1 + 70 * 864e5, day = '2027-01-14'; // kỳ chưa test nào chốt
  setNow(CLOSE3);
  // a đã nhận Lá vàng 150 trong tuần (sổ week, trả ngay) ⇒ còn 150 cho top
  await env.DB.prepare(`INSERT INTO ledger (email, kind, amount, ref, day, at, note) VALUES ('a@x.vn', 'week', 150, ?1, ?2, ?3, 'lá vàng')`).bind(`week:leaf:${day}:a@x.vn`, day, CLOSE3 - 864e5).run();
  boards = { fight: [R('a@x.vn', 1300, 3), R('b@x.vn', 1200, 3)], splendor: [R('a@x.vn', 1250, 3), R('c@x.vn', 1100, 3)] };
  const a0 = await bal('a@x.vn'), b0 = await bal('b@x.vn'), c0 = await bal('c@x.vn');
  const r = await top3Settle(env, CLOSE3);
  assert.equal(r.day, day);
  assert.equal((await bal('a@x.vn')) - a0, 150); // Võ đài 150; Splendor bị kẹp về 0 (150 lá + 150 = 300)
  assert.equal((await bal('c@x.vn')) - c0, 100); // phần vượt của a không chuyển cho c
  assert.deepEqual(r.paid.filter((p) => p.email === 'a@x.vn').map((p) => [p.game, p.bonus]), [['fight', 150]]);
  // Danh hiệu tuần (sổ week) ghi SAU top: a đã đủ 300 ⇒ 0; b có 100 từ top ⇒ danh hiệu 150, danh hiệu thứ hai kẹp còn 50
  const now = CLOSE3 + 1000;
  await env.DB.batch([...weekPay(env.DB, 'a@x.vn', 'bat', day, now, 'Bát'), ...weekPay(env.DB, 'b@x.vn', 'bat', day, now, 'Bát'), ...weekPay(env.DB, 'b@x.vn', 'gym', day, now, 'Gym')]);
  assert.equal((await bal('a@x.vn')) - a0, 150);
  assert.equal((await bal('b@x.vn')) - b0, 100 + 150 + 50);
  const sum = async (e) => (await one(`SELECT SUM(amount) AS s FROM ledger WHERE email = ?1 AND ((kind = 'top' AND ref LIKE ?2) OR (kind = 'week' AND ref LIKE ?3))`, e, `top:%:${day}:%`, `week:%:${day}:%`)).s;
  assert.equal(await sum('a@x.vn'), 300); assert.equal(await sum('b@x.vn'), 300);
  // Chạy lại: không cộng đôi
  await top3Settle(env, CLOSE3 + 60_000);
  assert.equal((await bal('a@x.vn')) - a0, 150); assert.equal((await bal('c@x.vn')) - c0, 100);
});
