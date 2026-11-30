// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Danh hiệu tuần CỜ (♛ Napoleon / 🐘 Tôn Tử / 🪶 Gia Cát Lượng; chủ sản phẩm 05–06/11 "có danh hiệu là có thưởng"): src/week.js coTop / weekSettle / weekSettleCo
// src/top3.js top3CoBackfill / top3OnceBackfill (cron '30 * 5-8 11 *') trên D1 local; Convex giả bằng stub globalThis.fetch (POST /top3 trả boards kèm co).
// Phần cuối kiểm coBoard của convex/lib/top3core.js bằng ctx giả.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { TOP3, top3Settle, top3CoBackfill, top3OnceBackfill } from '../src/top3.js';
import { WEEK, WEEK_TITLES, CO_KEYS, coTop, coGames, weekWinners, weekTitles } from '../src/week.js';
import { CO_TITLE } from '../../convex/lib/coelo.js';
import { coBoard, coBoardSafe, CO_MIN } from '../../convex/lib/top3core.js';

const SECRET = 'test-secret-0123456789abcdef', KEY = 'top3-test-key', SITE = 'https://cv.test', H = 3_600_000, D = 24 * H;
const CLOSE = Date.UTC(2026, 10, 12, 14); // thứ Năm 12/11 21:00 VN
let px, env, boards = {}, realFetch, convexCalls = 0, convexFail = false;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, body, name) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: name || email.split('@')[0], m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const kvExtra = async () => JSON.parse((await env.DB.prepare(`SELECT v FROM kv WHERE k = 'top3:extra'`).first())?.v || 'null');
const setExtra = (v) => env.DB.prepare(`INSERT INTO kv (k, v) VALUES ('top3:extra', ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v`).bind(JSON.stringify(v)).run();
const bal = async (email) => (await env.DB.prepare('SELECT balance FROM players WHERE email = ?').bind(email).first())?.balance;
const balAll = async () => (await env.DB.prepare('SELECT SUM(balance) AS s FROM players').first()).s;
const weekLed = async (email) => (await env.DB.prepare("SELECT ref, amount FROM ledger WHERE kind = 'week' AND email = ? ORDER BY id").bind(email).all()).results.map((x) => [x.ref, x.amount]);
const C = (name, email, elo, played = 2, opps = 1) => ({ name, email, elo, played, opps });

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
    if (convexFail) return new Response('boom', { status: 500 });
    return new Response(JSON.stringify(boards), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  setNow(TOP3.coBackfill.close - 2 * D);
  for (const e of ['vua@x.vn', 'tuong@x.vn', 'hoa1@x.vn', 'hoa2@x.vn', 'nhieu@x.vn', 'a@x.vn', 'b@x.vn', 'test@example.com']) assert.equal((await call(e, 'GET', '/garden')).status, 200); // ví
});
after(async () => { globalThis.fetch = realFetch; await px?.dispose(); });
beforeEach(() => { boards = { fight: [], splendor: [], snake2048: [], photobooth: [], gym: [] }; convexFail = false; });

test('Chữ danh hiệu cờ: một nguồn (convex/lib/coelo.js CO_TITLE) cho Worker + hộp 🏆; ngưỡng Worker khớp Convex', () => {
  assert.deepEqual(CO_KEYS, ['co_vua', 'co_tuong', 'co_caro']);
  assert.equal(WEEK_TITLES.co_vua.label, '♛ Napoleon'); assert.equal(WEEK_TITLES.co_tuong.label, '🐘 Tôn Tử'); assert.equal(WEEK_TITLES.co_caro.label, '🪶 Gia Cát Lượng');
  for (const g of ['vua', 'tuong', 'caro']) assert.equal(WEEK_TITLES[`co_${g}`].label, CO_TITLE[g]);
  assert.deepEqual(WEEK.co.min, CO_MIN);
  const rank = readFileSync(new URL('../../src/den/co/rank.js', import.meta.url), 'utf8');
  assert.ok(/export const TITLE = CO_TITLE;/.test(rank), 'rank.js TITLE phải lấy từ CO_TITLE (không chép chữ)');
});

test('coTop (thuần): top 1 Elo mỗi trò, hoà (làm tròn) cùng nhận; bỏ tester / chưa đủ ngưỡng / dòng rác; email chữ thường', () => {
  const co = {
    vua: [C('Test', 'test@example.com', 1500), C('Vũ', 'VUA@x.vn', 1100.4), C('Bé', 'be@x.vn', 1050)],
    tuong: [C('Hoà 1', 'hoa1@x.vn', 1080.2), C('Hoà 2', 'hoa2@x.vn', 1079.6), C('Thấp', 't@x.vn', 1000), C('Không ván', 'kv@x.vn', 1300, 0, 0)],
    caro: 'rác',
    loto: [C('Lô', 'lo@x.vn', 1200)], // lô tô KHÔNG thuộc danh hiệu cờ tuần (giữ danh hiệu lô tô theo số lần kinh)
  };
  assert.deepEqual(coTop(co).map((r) => [r.game, r.email, r.elo]), [['co_vua', 'vua@x.vn', 1100], ['co_tuong', 'hoa1@x.vn', 1080], ['co_tuong', 'hoa2@x.vn', 1080]]);
  assert.deepEqual(coGames(co), { co_vua: [{ name: 'Vũ', elo: 1100 }], co_tuong: [{ name: 'Hoà 1', elo: 1080 }, { name: 'Hoà 2', elo: 1080 }] });
  for (const bad of [undefined, null, 'x', 5, [], { vua: [null, 5, { email: 1 }, { email: 'a@x', name: 'A', elo: 'x', played: 1, opps: 1 }] }]) assert.deepEqual(coTop(bad), [], JSON.stringify(bad));
  assert.deepEqual(coTop({ vua: [C('Một mình', 'm@x.vn', 1200, 1, 0)] }), [], 'không có đối thủ khác: không đủ tư cách');
  assert.deepEqual(weekWinners([], [], co).map((w) => w.game), ['co_vua', 'co_tuong', 'co_tuong']);
});

test('Chốt thứ Năm: top 1 mỗi trò cờ nhận danh hiệu + 150 🪷 (hoà cùng nhận, tester không, trần 300 / người / kỳ gộp Gym); chạy lại không trả đôi; thẻ tên có pill, không email', async () => {
  boards.gym = [{ name: 'Nhiều', email: 'nhieu@x.vn', fit: 9 }];
  boards.co = {
    vua: [C('Test', 'test@example.com', 1600), C('Nhiều', 'nhieu@x.vn', 1200), C('Vũ', 'vua@x.vn', 1150)],
    tuong: [C('Nhiều', 'nhieu@x.vn', 1190), C('Tường', 'tuong@x.vn', 1100)],
    caro: [C('Hoà 1', 'hoa1@x.vn', 1040), C('Hoà 2', 'hoa2@x.vn', 1040), C('Ba', 'b@x.vn', 1000)],
  };
  const all0 = await balAll(), n0 = await bal('nhieu@x.vn'), h10 = await bal('hoa1@x.vn'), h20 = await bal('hoa2@x.vn'), t0 = await bal('test@example.com'), v0 = await bal('vua@x.vn');
  const r = await top3Settle(env, CLOSE);
  assert.equal(r.weekError, null);
  // Kỳ 12/11 áp TỐI ĐA 2 DANH HIỆU (titlecap.js): Nhiều đứng đầu cờ tướng, cờ vua, Gym ⇒ ĐEO cờ tướng + cờ vua (ưu tiên trước Gym), Gym nhường (không còn ai
  // khác ⇒ không ai đeo. 🪷 KHÔNG đổi theo luật nhường: Nhiều Gym 150 + cờ vua 150 = 300 (trần) ⇒ cờ tướng 0; Hoà 1 / Hoà 2 mỗi người 150; tester / Vũ không nhận
  assert.deepEqual(await weekLed('nhieu@x.vn'), [['week:gym:2026-11-12:nhieu@x.vn', 150], ['week:co_vua:2026-11-12:nhieu@x.vn', 150]]);
  assert.deepEqual((await kvExtra()).games.gym, undefined); assert.equal((await kvExtra()).cap, 2);
  assert.equal(await bal('nhieu@x.vn'), n0 + 300);
  assert.deepEqual(await weekLed('hoa1@x.vn'), [['week:co_caro:2026-11-12:hoa1@x.vn', 150]]);
  assert.equal(await bal('hoa1@x.vn'), h10 + 150); assert.equal(await bal('hoa2@x.vn'), h20 + 150);
  assert.equal(await bal('test@example.com'), t0); assert.equal(await bal('vua@x.vn'), v0);
  assert.equal(await balAll(), all0 + 600);
  const ex = await kvExtra();
  assert.deepEqual(ex.games.co_vua, [{ name: 'Nhiều', elo: 1200 }]); assert.deepEqual(ex.games.co_tuong, [{ name: 'Nhiều', elo: 1190 }]);
  assert.deepEqual(ex.games.co_caro.map((x) => x.name), ['Hoà 1', 'Hoà 2']); assert.ok(ex.coPaidAt);
  for (let i = 1; i <= 3; i++) await top3Settle(env, CLOSE + i * H); // chạy lại cùng kỳ
  assert.equal(await balAll(), all0 + 600); assert.equal((await weekLed('nhieu@x.vn')).length, 2);
  setNow(CLOSE + 4 * H);
  const g = (await call('a@x.vn', 'GET', '/top3')).body;
  assert.ok(!/@/.test(JSON.stringify(g)), 'GET /top3 không được có email');
  const t = g.titles.filter((x) => x.game.startsWith('co_')).map((x) => [x.game, x.name, x.label]);
  // Nhiều đạt 3 (cờ tướng, cờ vua, Gym) ⇒ ÁP NGAY mặc định: đeo cờ tướng + cờ vua, Gym không còn ai ⇒ trống; không chờ
  assert.deepEqual(t, [['co_vua', 'Nhiều', '♛ Napoleon'], ['co_tuong', 'Nhiều', '🐘 Tôn Tử'], ['co_caro', 'Hoà 1', '🪶 Gia Cát Lượng'], ['co_caro', 'Hoà 2', '🪶 Gia Cát Lượng']]);
  assert.equal(g.pending, null); assert.equal(await balAll(), all0 + 600, 'áp danh hiệu không đụng ví');
  assert.equal(weekTitles(ex, CLOSE + 8 * D + 1).length, 0, 'đeo tới lần chốt kế (+1 ngày chờ chạy bù)');
  // Convex cũ (không gửi co): không có cờ, không đánh dấu coPaidAt
  boards.co = undefined;
  const r2 = await top3Settle(env, CLOSE + 7 * D);
  assert.equal(r2.weekError, null); assert.equal(Object.keys(r2.week.games).filter((k) => k.startsWith('co_')).length, 0); assert.equal(r2.week.coPaidAt, undefined);
});

test('Lỗi phần cờ không chặn thưởng cũ: boards.co rác ⇒ 4 game cũ vẫn trả 🪷, phần game mới vẫn chạy (không lỗi)', async () => {
  const close = CLOSE + 14 * D, a0 = await bal('a@x.vn');
  boards.fight = [{ name: 'a', email: 'a@x.vn', wins: 1200, played: 3, firstAt: 1 }, { name: 'b', email: 'b@x.vn', wins: 1100, played: 2, firstAt: 1 }];
  boards.co = { vua: 'rác', tuong: [null, 1, { email: {} }], caro: [{ name: 'x', email: 'x@x.vn', elo: NaN, played: 9, opps: 9 }] };
  const r = await top3Settle(env, close);
  assert.equal(r.paid.length, 2); assert.equal(await bal('a@x.vn'), a0 + 150);
  assert.equal(r.weekError, null); assert.deepEqual(Object.keys(r.week.games).filter((k) => k.startsWith('co_')), []);
});

test('Cron trao bù CỜ kỳ 05/11 (không token): cửa sổ 05/11 21:00 → 08/11 21:00 VN; trao + 150 🪷 một lần, giữ Gym / Bát trong kv; đã trao / kỳ mới / ngoài giờ bỏ qua không gọi Convex; Convex cũ thì thử lại giờ sau', async () => {
  const B = TOP3.coBackfill, G = TOP3.gymBackfill;
  assert.equal(B.day, '2026-11-05'); assert.equal(B.close, G.close); assert.equal(B.to, Date.UTC(2026, 10, 8, 14));
  assert.equal(G.cron, '30 * 5-8 11 *');
  const wr = readFileSync(new URL('../wrangler.example.jsonc', import.meta.url), 'utf8');
  assert.ok(!wr.includes('FRI'), 'không còn cron thứ Sáu (đã bỏ lưới 12:00)'); assert.ok(!wr.includes('"30 * 5-8 11 *"') && !wr.includes('"30 * 5-7 11 *"'), 'không để cron thừa (Free 5 cron)');
  const run = async (ms) => { setNow(ms); await top3OnceBackfill(env, ms); }; // 06/11: cron '30 * 5-8 11 *' đã thay bằng '0 3 * * FRI' (chốt cuối danh hiệu); trao bù 05/11 gọi thẳng hàm
  const kv0 = (await env.DB.prepare(`SELECT v FROM kv WHERE k = 'top3:extra'`).first())?.v;
  // trạng thái prod 06/11: cron 21:00 đã chốt Bát, cron trao bù Gym đã trao (gymPaidAt), chưa có cờ
  const old = { day: B.day, from: B.close - 6 * D - 14 * H, to: B.close, games: { bat: [{ rank: 1, name: 'Giữ', s: 9, award: 1 }], gym: [{ name: 'SangLN', fit: 7 }] }, settledAt: B.close, gymAt: B.close + H, gymPaidAt: B.close + H };
  await setExtra(old);
  try {
    const all0 = await balAll(), v0 = await bal('vua@x.vn'), h10 = await bal('hoa1@x.vn'), h20 = await bal('hoa2@x.vn');
    let c = convexCalls; await run(B.close - 30 * 60_000); assert.equal(convexCalls, c, 'trước cửa sổ: không gọi Convex');
    assert.deepEqual(await top3CoBackfill(env, B.close - 1), { skipped: 'ngoai-gio', day: B.day });
    // Convex chưa deploy bản có co: bỏ qua, KHÔNG đánh dấu (giờ sau thử lại)
    boards.co = undefined;
    await run(Date.UTC(2026, 10, 6, 9, 30)); assert.equal(convexCalls, c + 1);
    assert.equal((await kvExtra()).coPaidAt, undefined);
    // lần cron sau khi Convex lên
    boards.co = { vua: [C('Test', 'test@example.com', 1500), C('Vũ', 'vua@x.vn', 1120)], tuong: [], caro: [C('Hoà 1', 'hoa1@x.vn', 1032), C('Hoà 2', 'hoa2@x.vn', 1032)] };
    c = convexCalls; await run(Date.UTC(2026, 10, 6, 10, 30)); assert.equal(convexCalls, c + 1, 'Gym đã trao: chỉ phần cờ gọi Convex');
    let ex = await kvExtra();
    assert.ok(ex.coPaidAt); assert.equal(ex.day, B.day); assert.deepEqual(ex.games.bat, old.games.bat); assert.deepEqual(ex.games.gym, old.games.gym); assert.equal(ex.gymPaidAt, old.gymPaidAt);
    assert.deepEqual(ex.games.co_vua, [{ name: 'Vũ', elo: 1120 }]); assert.equal(ex.games.co_tuong, undefined); assert.deepEqual(ex.games.co_caro.map((x) => x.name), ['Hoà 1', 'Hoà 2']);
    assert.deepEqual(await weekLed('vua@x.vn'), [['week:co_vua:2026-11-05:vua@x.vn', 150]]);
    assert.equal(await bal('vua@x.vn'), v0 + 150); assert.equal(await bal('hoa1@x.vn'), h10 + 150); assert.equal(await bal('hoa2@x.vn'), h20 + 150);
    assert.equal(await balAll(), all0 + 450, 'tester không nhận, không ai khác đổi ví');
    // các giờ sau: đã trao ⇒ không gọi Convex, không trả đôi
    c = convexCalls; for (let h = 11; h < 60; h += 7) await run(Date.UTC(2026, 10, 6, 0, 30) + h * H);
    assert.equal(convexCalls, c);
    assert.deepEqual(await top3CoBackfill(env, B.close + 30 * H), { skipped: 'da-trao', day: B.day });
    const f = await top3CoBackfill(env, B.close + 31 * H, true); // ép chạy lại: sổ UNIQUE ⇒ không trả đôi
    assert.equal(f.day, B.day); assert.equal(await balAll(), all0 + 450);
    // pill trên thẻ tên (kỳ 05/11 đeo tới 12/11 21:00)
    setNow(Date.UTC(2026, 10, 6, 12)); const g = (await call('a@x.vn', 'GET', '/top3')).body;
    assert.deepEqual(g.titles.filter((t) => t.game.startsWith('co_')).map((t) => [t.name, t.label]), [['Vũ', '♛ Napoleon'], ['Hoà 1', '🪶 Gia Cát Lượng'], ['Hoà 2', '🪶 Gia Cát Lượng']]);
    assert.ok(g.titles.some((t) => t.game === 'gym' && t.name === 'SangLN'), 'giữ danh hiệu Gym');
    assert.ok(!/@/.test(JSON.stringify(g)));
    // sau cửa sổ / năm sau: bỏ qua, không đọc gì
    c = convexCalls; await run(B.to + 30 * 60_000); await run(Date.UTC(2027, 10, 6, 3, 30));
    assert.equal(convexCalls, c);
    assert.deepEqual(await top3CoBackfill(env, B.to + 1), { skipped: 'ngoai-gio', day: B.day });
    // kv đã sang kỳ mới: bỏ qua
    await setExtra({ ...old, day: '2026-11-12' });
    assert.deepEqual(await top3CoBackfill(env, B.close + 40 * H), { skipped: 'ky-moi', day: B.day });
    assert.equal(await balAll(), all0 + 450);
  } finally { if (kv0) await env.DB.prepare(`UPDATE kv SET v = ? WHERE k = 'top3:extra'`).bind(kv0).run(); }
});

test('top3OnceBackfill: lỗi phần cờ (Convex 500) không chặn phần Gym và ngược lại; mỗi phần try/catch riêng', async () => {
  const B = TOP3.coBackfill, kv0 = (await env.DB.prepare(`SELECT v FROM kv WHERE k = 'top3:extra'`).first())?.v, err = console.error;
  console.error = () => {};
  try {
    await setExtra({ day: B.day, from: B.close - 6 * D - 14 * H, to: B.close, games: {}, settledAt: B.close }); // chưa trao Gym, chưa trao cờ
    convexFail = true;
    const r = await top3OnceBackfill(env, B.close + 2 * H);
    assert.ok(r.gymError && r.coError, 'cả hai báo lỗi riêng, không ném ra ngoài');
    convexFail = false;
    boards.gym = [{ name: 'A', email: 'a@x.vn', fit: 3 }]; boards.co = { vua: [C('B', 'b@x.vn', 1100)] };
    const a0 = await bal('a@x.vn'), b0 = await bal('b@x.vn');
    const r2 = await top3OnceBackfill(env, B.close + 3 * H);
    assert.equal(r2.gymError, undefined); assert.equal(r2.coError, undefined);
    assert.equal(await bal('a@x.vn'), a0 + 150); assert.equal(await bal('b@x.vn'), b0 + 150);
    const ex = await kvExtra(); assert.ok(ex.gymPaidAt && ex.coPaidAt); assert.deepEqual(ex.games.co_vua, [{ name: 'B', elo: 1100 }]); assert.deepEqual(ex.games.gym, [{ name: 'A', fit: 3 }]);
    // Gym ngoài cửa sổ (sau 07/11 21:00) nhưng cờ vẫn trong cửa sổ: phần cờ vẫn chạy
    await setExtra({ ...ex, coPaidAt: undefined });
    const r3 = await top3OnceBackfill(env, TOP3.gymBackfill.to + 2 * H);
    assert.equal(r3.gym.skipped, 'ngoai-gio'); assert.ok(r3.co.paid); assert.equal(await bal('b@x.vn'), b0 + 150, 'không trả đôi');
  } finally { console.error = err; convexFail = false; if (kv0) await env.DB.prepare(`UPDATE kv SET v = ? WHERE k = 'top3:extra'`).bind(kv0).run(); }
});

// ---------- convex/lib/top3core.js coBoard với ctx giả ----------
test('coBoard (Convex, chỉ đọc): Elo hiện tại bảng người, chỉ người có ván đã tính Elo trong kỳ với ≥ 1 đối thủ khác; xử thắng chỉ tính người xin; bỏ tester; tên từ users', async () => {
  const from = Date.UTC(2026, 9, 30, 0), to = Date.UTC(2026, 10, 5, 14), m = (game, a, b, at, x = {}) => ({ mid: 'm', game, a, b, at, res: 'w', pending: false, _creationTime: at, ...x });
  const matches = [
    m('vua', 'an@x', 'quan@x', from + D),
    m('vua', 'chi@x', 'test@example.com', from + D), // đối thủ duy nhất là tester: không tính đối thủ
    m('vua', 'dung@x', 'em@x', from - 2 * H), // trước kỳ
    m('vua', 'dung@x', 'em@x', to + H), // sau kỳ
    m('tuong', 'giang@x', 'ha@x', from + 2 * D, { claimed: true }), // xử thắng: chỉ giang
    m('tuong', 'ha@x', undefined, from + 2 * D, { pending: true, res: undefined }), // đang chờ
    m('caro', 'thai@x', 'lan@x', from + 3 * D, { disputed: true, res: undefined }),
    m('caro', 'thai@x', 'lan@x', from + 3 * D, { capped: true }),
    m('loto', 'lo@x', 'to@x', from + 3 * D), // lô tô: không thuộc danh hiệu cờ
  ];
  const scores = {
    'co:vua:p': [{ email: 'test@example.com', name: 'T', score: 1400, g: 9 }, { email: 'dung@x', name: 'Dũng', score: 1300, g: 5 }, { email: 'quan@x', name: 'Quân', score: 1110.6, g: 3 }, { email: 'an@x', name: 'An', score: 1090, g: 3 }, { email: 'chi@x', name: 'Chi', score: 1050, g: 1 }],
    'co:tuong:p': [{ email: 'ha@x', name: 'Hà', score: 1200, g: 4 }, { email: 'giang@x', name: 'Giang', score: 1016, g: 1 }],
    'co:caro:p': [{ email: 'thai@x', name: 'Thái', score: 1100, g: 2 }],
  };
  const users = [{ email: 'quan@x', name: 'Quân Nguyễn' }];
  let creationFrom = null;
  const ctx = { db: { query: (t) => ({ withIndex: (idx, f) => {
    let eq = {};
    f({ eq: (k, x) => { eq[k] = x; return { eq: (k2, x2) => { eq[k2] = x2; return {}; } }; }, gte: (k, x) => { eq[k] = x; return {}; } });
    if (t === 'coMatches') { assert.equal(idx, 'by_creation_time'); creationFrom = eq._creationTime; return { order: (o) => { assert.equal(o, 'desc'); return { take: async (n) => matches.filter((d) => d._creationTime >= eq._creationTime).slice(0, n) }; } }; }
    if (t === 'scores') { assert.equal(idx, 'by_game_score'); return { order: () => ({ take: async (n) => (scores[eq.game] || []).slice(0, n) }) }; }
    assert.equal(t, 'users'); assert.equal(idx, 'by_email'); return { first: async () => users.find((u) => u.email === eq.email) || null };
  } }) } };
  const out = await coBoard(ctx, from, to);
  assert.ok(creationFrom <= from, 'đọc từ chỉ mục _creationTime, không quét cả bảng');
  assert.deepEqual(out, {
    vua: [{ name: 'Quân Nguyễn', email: 'quan@x', elo: 1111, played: 1, opps: 1 }, { name: 'An', email: 'an@x', elo: 1090, played: 1, opps: 1 }],
    tuong: [{ name: 'Giang', email: 'giang@x', elo: 1016, played: 1, opps: 1 }],
    caro: [],
  });
  assert.deepEqual(coTop(out).map((r) => [r.game, r.name]), [['co_vua', 'Quân Nguyễn'], ['co_tuong', 'Giang']]);
  const bad = { db: { query: () => { throw new Error('hỏng'); } } }, err = console.error; console.error = () => {};
  try { assert.deepEqual(await coBoardSafe(bad, from, to), {}); } finally { console.error = err; }
});
