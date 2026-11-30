// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Điểm tuần game mới (src/week.js; vận hành: lô tô ≥ 60 s, ≤ 20 / ngày, bàn ≥ 2 người)
// trên D1 local. Convex giả bằng stub globalThis.fetch (POST /top3 trả boards kèm gym). Phần cuối kiểm gymBoard của convex/lib/top3core.js bằng ctx giả.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { TOP3, top3Settle, top3GymOnly, top3GymBackfill, top3OnceBackfill } from '../src/top3.js';
import { TITLE_CAP } from '../src/titlecap.js';
import { WEEK, WEEK_TITLES, WEEK_SOON, fnv1a, hmacU32, leafLucky, leafChance, parseWeek, weekWrite, weekPlan, weekWinners, weekTitles, LEAF_GOLD_SQL } from '../src/week.js';
const LEAF0 = { ...WEEK.leaf }; // tham số thật (kiểm thống kê); các ca thường: p = 0, không ai trúng lá vàng (ca quà lá đặt riêng)
WEEK.leaf = { ...LEAF0, p0: 0, step: 0, pMax: 0 };
import { gymBoard, gymBoardSafe } from '../../convex/lib/top3core.js';

const SECRET = 'test-secret-0123456789abcdef', KEY = 'top3-test-key', SITE = 'https://cv.test';
const Z = (s) => Date.parse(s);
const CLOSE = Z('2026-11-12T14:00:00Z'); // thứ Năm 12/11 21:00 VN: lần trao đầu
const MON = Z('2026-11-09T03:00:00Z'); // thứ Hai 09/11 10:00 VN, trong kỳ 06/11 07:00 → 12/11 21:00
let px, env, boards = {}, realFetch, convexCalls = 0;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, body, name, admin = 0) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: name || email.split('@')[0], m: 1, a: admin, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json(), text: '' };
}
const rows = async (game) => (await env.DB.prepare('SELECT email, game, day, v, name FROM week_scores WHERE game = ? ORDER BY email, day').bind(game).all()).results;
const kvExtra = async () => JSON.parse((await env.DB.prepare(`SELECT v FROM kv WHERE k = 'top3:extra'`).first())?.v || 'null');
const ledgerTop = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'top'").first()).n;
const bal = async (email) => (await env.DB.prepare('SELECT balance FROM players WHERE email = ?').bind(email).first())?.balance;
const balAll = async () => (await env.DB.prepare('SELECT SUM(balance) AS s FROM players').first()).s;
const weekLed = async (email) => (await env.DB.prepare("SELECT ref, amount FROM ledger WHERE kind = 'week' AND email = ? ORDER BY id").bind(email).all()).results;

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
  setNow(MON);
  for (const e of ['a@x.vn', 'b@x.vn', 'c@x.vn']) assert.equal((await call(e, 'GET', '/garden')).status, 200); // tạo hàng ví (để kiểm 🪷 không đổi)
});
after(async () => { globalThis.fetch = realFetch; await px?.dispose(); });
beforeEach(() => { boards = { fight: [], splendor: [], snake2048: [], photobooth: [] }; });

test('K2: game cố định, số nguyên kẹp 0..max; sai → 400, không ghi (gym không ghi qua /week)', async () => {
  assert.deepEqual(parseWeek({ game: 'leaf' }), { game: 'leaf', v: 1 });
  assert.deepEqual(parseWeek({ game: 'loto', n: 3 }), { game: 'loto', n: 3 });
  for (const b of [{ game: 'gym', v: 1 }, { game: 'arcade' }, { game: 'toString' }, { game: '__proto__' }, { game: 'leaf', v: 2 }, { game: 'bat', v: 1.5 }, { game: 'bat', v: 601 }, { game: 'que', v: 1 }, { game: 'que', v: '1' }, { game: 'loto' }, { game: 'loto', n: 2.5 }, { game: 'loto', n: 100 }, null, {}])
    assert.equal(parseWeek(b), null, JSON.stringify(b));
  setNow(MON);
  for (const b of [{ game: 'gym', v: 1 }, { game: 'leaf', v: 9 }, { game: 'nope' }, { game: 'loto', n: 'x' }]) assert.equal((await call('z@x.vn', 'POST', '/week', b)).status, 400);
  assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS n FROM week_scores WHERE email = 'z@x.vn'`).first()).n, 0);
});

test('K1 + K3: danh tính / tên chỉ từ token, ngày do Worker tính (bỏ email / name / day trong body)', async () => {
  setNow(MON);
  const r = await call('a@x.vn', 'POST', '/week', { game: 'leaf', email: 'b@x.vn', name: 'Hacker', day: '2020-01-01', at: 1 }, 'Anh A');
  assert.equal(r.status, 200); assert.equal(r.body.counted, true);
  assert.deepEqual(await rows('leaf'), [{ email: 'a@x.vn', game: 'leaf', day: '2026-11-09', v: 1, name: 'Anh A' }]);
});

test('K4: một dòng mỗi (email, game, ngày); gửi lặp không đổi số ⇒ 0 dòng ghi; v = 0 không ghi', async () => {
  setNow(MON + 60_000);
  const r = await call('a@x.vn', 'POST', '/week', { game: 'leaf' }, 'Anh A');
  assert.equal(r.status, 200); assert.equal(r.body.counted, false);
  assert.equal((await rows('leaf')).length, 1);
  assert.equal((await call('a@x.vn', 'POST', '/week', { game: 'bat', v: 0 })).body.counted, false);
  assert.equal((await rows('bat')).length, 0);
  // ngày mới (thứ Ba) thì có dòng mới
  setNow(MON + 86_400_000);
  assert.equal((await call('a@x.vn', 'POST', '/week', { game: 'leaf' }, 'Anh A')).body.counted, true);
  assert.deepEqual((await rows('leaf')).map((x) => x.day), ['2026-11-09', '2026-11-10']);
});

test('vận hành: Lô tô chỉ bàn ≥ 2 người, ≥ 60 s giữa hai lần kinh, ≤ 20 / ngày; vượt thì bỏ qua im lặng (200, counted false)', async () => {
  let t = MON + 2 * 86_400_000; setNow(t); // thứ Tư
  const k = async (n) => { const r = await call('b@x.vn', 'POST', '/week', { game: 'loto', n }); assert.equal(r.status, 200); return r.body.counted; };
  assert.equal(await k(1), false); // một mình: không ghi
  assert.equal((await rows('loto')).length, 0);
  assert.equal(await k(2), true);
  setNow(t += 59_000); assert.equal(await k(3), false); // < 60 s
  setNow(t += 1_000); assert.equal(await k(3), true); // đủ 60 s kể từ lần đếm trước
  for (let i = 0; i < 25; i++) { setNow(t += 61_000); await k(2); }
  assert.equal((await rows('loto'))[0].v, WEEK.games.loto.max); // trần 20 / ngày
});

test('overRate giữ nguyên: > 30 POST / phút / email → 429', async () => {
  setNow(MON + 3 * 86_400_000);
  let last;
  for (let i = 0; i < 31; i++) last = await call('spam@x.vn', 'POST', '/week', { game: 'bat', v: 1 });
  assert.equal(last.status, 429);
  assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS n FROM week_scores WHERE email = 'spam@x.vn'`).first()).n, 1);
});

test('W1 hmacU32: HMAC(secret, msg) cố định theo (secret, msg), đổi secret / msg thì đổi; thiếu secret dùng fnv1a', async () => {
  const a = await hmacU32('k1', 'x@y|2026-11-12|la-vang');
  assert.equal(a, await hmacU32('k1', 'x@y|2026-11-12|la-vang'));
  assert.ok(Number.isInteger(a) && a >= 0 && a < 2 ** 32);
  assert.notEqual(a, await hmacU32('k2', 'x@y|2026-11-12|la-vang'));
  assert.notEqual(a, await hmacU32('k1', 'x@y|2026-11-13|la-vang'));
  assert.equal(await hmacU32('', 'abc'), fnv1a('abc'));
  // p = 1/60 cố định: trên 6.000 lượt tỉ lệ trúng gần 1/60 (HMAC phân bố đều)
  let n = 0; for (let i = 0; i < 6000; i++) if (await leafLucky('k1', `u${i % 60}@x`, `2026-11-${10 + (i / 60 | 0) % 20}`, i, 1 / 60)) n++;
  assert.ok(n > 50 && n < 160, `số trúng ${n}`);
});

test('Lá vàng TĂNG DẦN: p_k = min(pMax, p0 + step·k) tăng theo số lá đã nhặt trong kỳ; secret cố định ⇒ tỉ lệ trúng cộng dồn khớp lý thuyết', async () => {
  const c = LEAF0;
  assert.deepEqual([c.p0, c.step, c.pMax, c.days], [0.03, 0.05, 0.75, 3]);
  const ps = [0, 1, 2, 3, 4, 5, 6, 7, 20].map((k) => leafChance(k, c));
  for (let i = 1; i < ps.length; i++) assert.ok(ps[i] >= ps[i - 1], 'không giảm');
  assert.ok(Math.abs(ps[0] - 0.03) < 1e-9 && Math.abs(ps[4] - 0.23) < 1e-9 && Math.abs(ps[6] - 0.33) < 1e-9 && ps[8] === 0.75);
  // lý thuyết: P(trúng trong n lá) = 1 − Π(1 − p_k)
  const theo = (n) => 1 - Array.from({ length: n }, (_, k) => 1 - leafChance(k, c)).reduce((a, b) => a * b, 1);
  assert.ok(Math.abs(theo(1) - 0.03) < 1e-9 && theo(3) > 0.21 && theo(3) < 0.23 && theo(5) > 0.50 && theo(5) < 0.52 && theo(7) > 0.75 && theo(7) < 0.77);
  // mô phỏng 2.000 người × 7 lá với secret cố định (đúng hàm Worker dùng): lượt trúng đầu tiên
  const N = 2000, first = []; for (let i = 0; i < N; i++) { let w = -1; for (let k = 0; k < 7 && w < 0; k++) if (await leafLucky('seed-co-dinh', `u${i}@x`, '2026-11-12', k, leafChance(k, c))) w = k; first.push(w); }
  const by = (n) => first.filter((w) => w >= 0 && w < n).length / N;
  for (const n of [1, 3, 5, 7]) assert.ok(Math.abs(by(n) - theo(n)) < 0.04, `trong ${n} lá: mô phỏng ${by(n)} / lý thuyết ${theo(n)}`);
  // cùng (secret, email, kỳ, k) luôn cùng kết quả (gửi lại không bốc lại)
  assert.equal(await leafLucky('s', 'a@x', '2026-11-12', 3), await leafLucky('s', 'a@x', '2026-11-12', 3));
});

test('weekPlan (thuần): Bát / Lô tô top 1 theo tổng tuần, đạt sớm hơn trên; không bốc lá vàng lúc chốt (lá là quà trao ngay)', () => {
  const P = { from: 0, to: 1, day: '2026-11-12' };
  const R = (email, s = 1, last = 1, game = 'leaf') => ({ game, email, name: email.split('@')[0], s, last });
  assert.equal(weekPlan([R('a@x'), R('b@x')], [], null, P).games.leaf, undefined);
  const b = weekPlan([R('a@x', 30, 50, 'bat'), R('b@x', 30, 40, 'bat'), R('c@x', 95, 99, 'bat'), R('test@example.com', 900, 1, 'bat')], [], null, P).games.bat;
  assert.deepEqual(b.map((x) => [x.name, x.s, x.award]), [['c', 95, 1], ['b', 30, 0], ['a', 30, 0]]);
  assert.equal(weekPlan([R('a@x', 1, 1, 'que')], [], null, P).games.que, undefined); // quẻ chưa làm
});

test('weekPlan Gym: điểm fit cao nhất nhận, hoà thì cùng nhận; bỏ tài khoản test / dòng sai kiểu / fit ≤ 0', () => {
  const P = { from: 0, to: 1, day: '2026-11-12' }, G = (n, fit) => ({ name: n, email: `${n}@x`, fit });
  assert.deepEqual(weekPlan([], [G('An', 6), G('Quân', 8), { name: 'Test', email: 'test@example.com', fit: 40 }, G('Chi', 'x'), { email: 1, fit: 9 }], null, P).games.gym, [{ name: 'Quân', fit: 8 }]);
  assert.deepEqual(weekPlan([], [G('c', 7), G('b', 7), G('a', 3)], null, P).games.gym.map((x) => x.name), ['b', 'c']); // hoà: cùng nhận
  assert.equal(weekPlan([], [G('a', 0)], null, P).games.gym, undefined);
  assert.equal(weekPlan([], undefined, null, P).games.gym, undefined); // Convex cũ chưa gửi gym
});

test('Chốt thứ Năm: Bát theo phút, Gym fit, Lô tô; có danh hiệu là có 150 🪷 (sổ week, trần 300 / người / kỳ, chưa có ví thì tạo ví), không đụng sổ top; K8 không email, K9 xoá dòng > 35 ngày', async () => {
  // dữ liệu: c nhặt lá thứ Hai; b nghe bát 2 ngày (thứ Hai 30 → 45 phút, gửi lại 20 không lùi; thứ Ba 25 phút), c nghe 60 phút 1 ngày; dòng cũ 40 ngày trước
  setNow(MON); await call('c@x.vn', 'POST', '/week', { game: 'leaf' }, 'Chi');
  setNow(MON); assert.equal((await call('b@x.vn', 'POST', '/week', { game: 'bat', v: 30 }, 'Quân')).body.counted, true);
  setNow(MON + 300_000); assert.equal((await call('b@x.vn', 'POST', '/week', { game: 'bat', v: 45 }, 'Quân')).body.counted, true);
  setNow(MON + 600_000); assert.equal((await call('b@x.vn', 'POST', '/week', { game: 'bat', v: 20 }, 'Quân')).body.counted, false); // UPSERT giữ số lớn hơn
  setNow(MON + 86_400_000); await call('b@x.vn', 'POST', '/week', { game: 'bat', v: 25 }, 'Quân');
  setNow(MON + 2 * 86_400_000); await call('c@x.vn', 'POST', '/week', { game: 'bat', v: 60 }, 'Chi');
  await env.DB.prepare(`INSERT INTO week_scores (email, game, day, v, name, at) VALUES ('old@x.vn', 'leaf', '2026-10-01', 1, 'Old', 1)`).run();
  boards.gym = [{ name: 'Dũng', email: 'd@x.vn', fit: 5 }, { name: 'Em', email: 'e@x.vn', fit: 2 }];
  const bal0 = await balAll(), b0 = await bal('b@x.vn'), led0 = await ledgerTop();
  const r = await top3Settle(env, CLOSE);
  assert.equal(r.weekError, null);
  // Quân (b) nhận Bát + Lô tô = 2 × 150 = 300 (đúng trần); Dũng nhận Gym dù chưa từng mở Vườn Pet ⇒ máy chủ tạo ví + 150; không ai khác đổi ví
  assert.equal(await bal('b@x.vn'), b0 + 300);
  assert.equal(await bal('d@x.vn'), 150);
  assert.equal((await env.DB.prepare(`SELECT name FROM players WHERE email = 'd@x.vn'`).first()).name, 'Dũng');
  assert.equal(await balAll(), bal0 + 450);
  assert.deepEqual((await weekLed('b@x.vn')).map((x) => [x.ref, x.amount]), [['week:bat:2026-11-12:b@x.vn', 150], ['week:loto:2026-11-12:b@x.vn', 150]]);
  assert.deepEqual((await weekLed('d@x.vn')).map((x) => [x.ref, x.amount]), [['week:gym:2026-11-12:d@x.vn', 150]]);
  assert.equal(await ledgerTop(), led0); // sổ 'top' của 4 game cũ không đổi
  const ex = await kvExtra();
  assert.equal(ex.day, '2026-11-12');
  assert.equal(ex.games.leaf, undefined);
  assert.deepEqual(ex.games.bat.map((x) => [x.name, x.s, x.award]), [['Quân', 70, 1], ['Chi', 60, 0], ['spam', 1, 0]]); // 45 + 25 phút; spam 1 phút (ca overRate)
  assert.deepEqual(ex.games.gym.map((x) => x.name), ['Dũng']);
  assert.equal(ex.games.loto[0].name, 'b'); // b kinh 20 lần (test Lô tô)
  assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS n FROM week_scores WHERE email = 'old@x.vn'`).first()).n, 0); // K9
  const r2 = await top3Settle(env, CLOSE + 3_600_000); // chạy lại cùng kỳ: cùng kết quả, KHÔNG trả đôi
  assert.deepEqual(r2.week.games.bat, ex.games.bat);
  assert.equal(await bal('b@x.vn'), b0 + 300); assert.equal(await balAll(), bal0 + 450); assert.equal((await weekLed('b@x.vn')).length, 2);
  assert.equal(await bal('d@x.vn'), 150); assert.equal((await env.DB.prepare(`SELECT COUNT(*) AS n FROM players WHERE email = 'd@x.vn'`).first()).n, 1); // ví tạo đúng một lần, không trả đôi
  // K8: GET /top3 có danh hiệu mới, không email
  setNow(CLOSE + 7_200_000);
  const g = await call('a@x.vn', 'GET', '/top3');
  const txt = JSON.stringify(g.body);
  assert.ok(!/@/.test(txt), 'GET /top3 không được có email');
  const t = g.body.titles.map((x) => [x.game, x.name, x.label]);
  assert.ok(t.some(([k, n]) => k === 'gym' && n === 'Dũng'));
  assert.ok(t.some(([k, n]) => k === 'bat' && n === 'Quân'));
  assert.ok(t.some(([k, n, l]) => k === 'gym' && l === '🏋️ Ông Hoàng Bá Khí'));
  assert.ok(!t.some(([k]) => k === 'que'));
  // hết hiệu lực sau lần chốt kế + 1 ngày
  assert.deepEqual(weekTitles(ex, CLOSE + 8 * 86_400_000 + 1), []);
  assert.equal(WEEK_SOON.arcade.label, '🕹️ Ông Hoàng Game Thùng'); assert.equal(WEEK_SOON.race.label, '🏎️ Ma Tốc Độ'); assert.equal(WEEK_SOON.que.label, '🀄 Đại Cát Chi Nhân');
});

test('K6: phần game mới lỗi (bảng mất / Convex trả gym rác) KHÔNG chặn thưởng 🪷 của 4 game cũ', async () => {
  await env.DB.prepare('ALTER TABLE week_scores RENAME TO week_scores_x').run();
  try {
    boards.fight = [{ name: 'a', email: 'a@x.vn', wins: 1200, played: 3, firstAt: 1 }, { name: 'b', email: 'b@x.vn', wins: 1100, played: 2, firstAt: 1 }];
    boards.gym = 'rác';
    const close2 = CLOSE + 7 * 86_400_000, a0 = (await env.DB.prepare(`SELECT balance FROM players WHERE email = 'a@x.vn'`).first()).balance;
    const r = await top3Settle(env, close2);
    assert.ok(r.weekError, 'phải báo lỗi phần game mới');
    assert.equal(r.paid.length, 2);
    assert.equal((await env.DB.prepare(`SELECT balance FROM players WHERE email = 'a@x.vn'`).first()).balance, a0 + 150);
  } finally { await env.DB.prepare('ALTER TABLE week_scores_x RENAME TO week_scores').run(); }
});

// ---------- convex/lib/top3core.js gymBoard với ctx giả ----------
test('gymBoard (Convex): điểm fit hiện tại của người checkin trong kỳ; bỏ tài khoản test / ngoài kỳ / fit 0; tên từ users', async () => {
  const from = Z('2026-11-06T00:00:00Z'), to = Z('2026-11-12T14:00:00Z'), dn = (s) => Math.floor((Z(`${s}T00:00:00Z`)) / 86_400_000);
  const scores = [
    { game: 'gym', email: 'an@x', name: 'An', day: dn('2026-11-10'), streak: 12, fit: 7 },
    { game: 'gym', email: 'quan@x', name: 'Quân', day: dn('2026-11-05'), streak: 30, fit: 20 }, // checkin cuối trước kỳ: bỏ
    { game: 'gym', email: 'chi@x', name: 'Chi', day: dn('2026-11-12'), streak: 3, fit: 0 }, // fit 0: bỏ
    { game: 'gym', email: 'test@example.com', name: 'T', day: dn('2026-11-10'), streak: 50, fit: 40 },
    { game: 'gym', email: 'dung@x', name: 'Dũng', day: dn('2026-11-06'), streak: 5, fit: 4 }, // không có dòng users: tên từ scores
  ];
  const users = [{ email: 'an@x', name: 'An Nguyễn' }, { email: 'quan@x', name: 'Quân' }, { email: 'chi@x', name: 'Chi' }, { email: 'test@example.com', name: 'T' }];
  const ctx = { db: { query: (t) => ({ withIndex: (idx, f) => {
    let e; f({ eq: (k, x) => { if (k === 'email') e = x; return { eq: () => ({}) }; } });
    if (t === 'scores') { assert.equal(idx, 'by_game_email'); return { take: async (n) => scores.slice(0, n) }; }
    assert.equal(t, 'users'); assert.equal(idx, 'by_email'); return { first: async () => users.find((u) => u.email === e) || null };
  } }) } };
  const want = [{ name: 'An Nguyễn', email: 'an@x', fit: 7, streak: 12 }, { name: 'Dũng', email: 'dung@x', fit: 4, streak: 5 }];
  assert.deepEqual(await gymBoard(ctx, from, to), want);
  assert.deepEqual(await gymBoardSafe(ctx, from, to), want);
  // W2: đọc Gym lỗi thì [] (không làm hỏng bảng 4 game có 🪷)
  const bad = { db: { query: () => { throw new Error('hỏng'); } } }, err = console.error; console.error = () => {};
  try { assert.deepEqual(await gymBoardSafe(bad, from, to), []); } finally { console.error = err; }
});

test('Admin POST /admin/week-settle { only: gym }: trao RIÊNG Gym kỳ vừa chốt + 150 🪷 mỗi người hoà hạng 1 (chạy lại chỉ trả một lần); không đụng sổ top / top3:last, giữ game khác của top3:extra', async () => {
  const close = CLOSE + 14 * 86_400_000, at = close + 30 * 60_000; // thứ Năm 21:30, sau khi cron 21:00 đã chốt 4 game cũ
  // Kỳ có luật tối đa 2 danh hiệu: trao riêng Gym bị từ chối (chạy lại cả kỳ bằng /admin/top3-settle); phần dưới kiểm đường cũ với luật tắt.
  setNow(at); const capped = await call('admin@x.vn', 'POST', '/admin/week-settle', { only: 'gym' }, 'Admin', 1);
  assert.equal(capped.status, 500);
  const capFrom = TITLE_CAP.from; TITLE_CAP.from = Infinity;
  try {
  setNow(close - 86_400_000); for (const e of ['an@x.vn', 'quan@x.vn', 'chi@x.vn']) assert.equal((await call(e, 'GET', '/garden')).status, 200); // ví
  boards.fight = [{ name: 'a', email: 'a@x.vn', wins: 1200, played: 3, firstAt: 1 }, { name: 'b', email: 'b@x.vn', wins: 1100, played: 2, firstAt: 1 }];
  boards.gym = []; // cron 21:00 chạy với Convex cũ: chưa có gym
  await top3Settle(env, close);
  const day = new Date(close + 7 * 3_600_000).toISOString().slice(0, 10);
  const last0 = (await env.DB.prepare(`SELECT v FROM kv WHERE k = 'top3:last'`).first()).v, extra0 = await kvExtra(), led0 = await ledgerTop();
  const bal0 = await balAll(), an0 = await bal('an@x.vn'), bi0 = await bal('quan@x.vn'), chi0 = await bal('chi@x.vn');
  assert.equal(extra0.day, day); assert.equal(extra0.games.gym, undefined);
  extra0.games.que = [{ rank: 1, name: 'Giữ', s: 1, award: 1 }]; // giả game khác đã có: phải giữ nguyên
  await env.DB.prepare(`UPDATE kv SET v = ? WHERE k = 'top3:extra'`).bind(JSON.stringify(extra0)).run();
  boards.gym = [{ name: 'An', email: 'an@x.vn', fit: 6 }, { name: 'Quân', email: 'quan@x.vn', fit: 6 }, { name: 'Chi', email: 'chi@x.vn', fit: 2 }, { name: 'T', email: 'test@example.com', fit: 9 }];
  setNow(at);
  assert.equal((await call('a@x.vn', 'POST', '/admin/week-settle', { only: 'gym' })).status, 403); // không phải admin
  assert.equal((await call('a@x.vn', 'POST', '/admin/week-settle', {}, 'a', 1)).status, 400); // thiếu only
  const r = await call('admin@x.vn', 'POST', '/admin/week-settle', { only: 'gym' }, 'Admin', 1);
  assert.equal(r.status, 200); assert.equal(r.body.day, day);
  assert.deepEqual(r.body.gym, [{ name: 'An', fit: 6 }, { name: 'Quân', fit: 6 }]);
  assert.deepEqual(r.body.paid, [{ game: 'gym', name: 'An' }, { game: 'gym', name: 'Quân' }]);
  assert.ok(!/@/.test(JSON.stringify(r.body)));
  for (let i = 0; i < 3; i++) { // chạy lại nhiều lần: chỉ trả một lần
    const r2 = await call('admin@x.vn', 'POST', '/admin/week-settle', { only: 'gym' }, 'Admin', 1);
    assert.deepEqual(r2.body.gym, r.body.gym);
  }
  assert.equal(await ledgerTop(), led0); // sổ 'top' không đổi
  assert.equal(await bal('an@x.vn'), an0 + 150); assert.equal(await bal('quan@x.vn'), bi0 + 150); assert.equal(await bal('chi@x.vn'), chi0); // hoà: mỗi người đủ 150, không chia
  assert.equal(await balAll(), bal0 + 300); // không đụng ví người khác, tester không nhận
  assert.deepEqual((await weekLed('an@x.vn')).map((x) => [x.ref, x.amount]), [[`week:gym:${day}:an@x.vn`, 150]]);
  assert.equal((await env.DB.prepare(`SELECT v FROM kv WHERE k = 'top3:last'`).first()).v, last0); // top3:last nguyên vẹn
  const ex = await kvExtra();
  assert.deepEqual(ex.games.que, extra0.games.que);
  assert.deepEqual(ex.games.gym, [{ name: 'An', fit: 6 }, { name: 'Quân', fit: 6 }]);
  const g = await call('a@x.vn', 'GET', '/top3');
  assert.deepEqual(g.body.titles.filter((t) => t.game === 'gym').map((t) => [t.name, t.label]), [['An', '🏋️ Ông Hoàng Bá Khí'], ['Quân', '🏋️ Ông Hoàng Bá Khí']]);
  assert.ok(!/@/.test(JSON.stringify(g.body)));
  // kỳ thường tuần sau: chốt đầy đủ, không mang gym cũ sang
  boards.gym = [];
  const nx = await top3Settle(env, close + 7 * 86_400_000);
  assert.equal(nx.week.games.gym, undefined);
  } finally { TITLE_CAP.from = capFrom; }
});

test('Lá vàng tăng dần ở Worker: k đếm ở D1 (client không gửi được), trúng tối đa 1 lần / người / kỳ, 150 🪷 NGAY một lần, đeo 3 ngày; tester không trúng; gửi lại không bốc lại; trần 300 / kỳ gộp với chốt', async () => {
  const base = CLOSE + 21 * 86_400_000 + 12 * 3_600_000, D = 86_400_000; // thứ Sáu 09:00 VN, kỳ chốt CLOSE + 28 ngày
  const period = new Date(CLOSE + 28 * D + 7 * 3_600_000).toISOString().slice(0, 10);
  setNow(base - 3_600_000); for (const e of ['g1@x.vn', 'g2@x.vn']) await call(e, 'GET', '/garden');
  WEEK.leaf = { ...LEAF0, p0: 0, step: 0.5, pMax: 1 }; // lá 1: p = 0, lá 2: 50 %, lá 3: 100 % ⇒ chắc trúng trong 3 ngày, không trúng ngày đầu
  try {
    const bal0 = await balAll(), g10 = await bal('g1@x.vn'), g20 = await bal('g2@x.vn'), wins = {};
    for (let d = 0; d < 4; d++) {
      for (const [e, n] of [['g1@x.vn', 'Giang'], ['test@example.com', 'T']]) { // g2 không nhặt lá (ca một-người-giữ ở test riêng)
        setNow(base + d * D + 60_000);
        const r = await call(e, 'POST', '/week', { game: 'leaf', gold: true, k: 99, v: 1 }, n); // body k / gold bị bỏ qua
        assert.equal(r.status, 200); assert.equal(r.body.counted, true);
        const again = await call(e, 'POST', '/week', { game: 'leaf' }, n); // gửi lại cùng ngày: không ghi, không bốc
        assert.equal(again.body.counted, false); assert.ok(!again.body.gold);
        if (d === 0) assert.equal(r.body.gold, false, 'lá đầu kỳ p = 0');
        if (r.body.gold) { assert.ok(!wins[e], 'trúng tối đa 1 lần / kỳ'); wins[e] = base + d * D + 60_000; assert.equal(r.body.bonus, 150); }
      }
    }
    assert.ok(wins['g1@x.vn'], 'đi đủ 3 ngày thì chắc trúng'); assert.ok(!wins['test@example.com'], 'tester không trúng');
    assert.equal(await bal('g1@x.vn'), g10 + 150); assert.equal(await bal('g2@x.vn'), g20); assert.equal(await balAll(), bal0 + 150);
    assert.deepEqual((await weekLed('g1@x.vn')).map((x) => [x.ref, x.amount]), [[`week:leaf:${period}:g1@x.vn`, 150]]);
    // đeo 3 ngày kể từ lúc trúng, rồi tự hết; không email
    const w1 = wins['g1@x.vn'];
    setNow(w1 + 2 * D); let t = (await call('a@x.vn', 'GET', '/top3')).body;
    assert.ok(!/@/.test(JSON.stringify(t)));
    const lf = t.titles.find((x) => x.game === 'leaf' && x.name === 'Giang');
    assert.ok(lf); assert.equal(lf.label, WEEK_TITLES.leaf.label); assert.equal(lf.until, w1 + 3 * D);
    setNow(w1 + 3 * D + 120_000); t = (await call('a@x.vn', 'GET', '/top3')).body;
    assert.ok(!t.titles.some((x) => x.game === 'leaf' && x.name === 'Giang'), 'quá 3 ngày thì gỡ');
    // chốt kỳ: g1 nhận thêm Gym (hoà với g2) + Bát ⇒ trần 300 / người / kỳ (leaf 150 + gym 150, bát 0); không trả lại lá
    setNow(base + 4 * D); await call('g1@x.vn', 'POST', '/week', { game: 'bat', v: 10 }, 'Giang'); await call('test@example.com', 'POST', '/week', { game: 'bat', v: 600 });
    boards.gym = [{ name: 'Giang', email: 'g1@x.vn', fit: 5 }, { name: 'Gấm', email: 'G2@x.vn', fit: 5 }];
    for (const n of [0, 1]) { const r = await top3Settle(env, CLOSE + 28 * D + n * 3_600_000); assert.equal(r.weekError, null); } // chạy 2 lần
    const sum = async (e) => (await weekLed(e)).filter((x) => x.ref.includes(`:${period}:`)).reduce((a, x) => a + x.amount, 0);
    assert.equal(await sum('g1@x.vn'), 300); assert.equal(await sum('g2@x.vn'), 150);
    assert.equal(await bal('g1@x.vn'), g10 + 300); assert.equal(await bal('g2@x.vn'), g20 + 150); assert.equal(await balAll(), bal0 + 450);
    // kỳ mới: đếm lại từ 0 (lá đầu p = 0), người đã trúng kỳ trước được bốc lại
    setNow(CLOSE + 28 * D + 12 * 3_600_000); assert.equal((await call('g1@x.vn', 'POST', '/week', { game: 'leaf' }, 'Giang')).body.gold, false);
  } finally { WEEK.leaf = { ...LEAF0, p0: 0, step: 0, pMax: 0 }; }
});

test('Lá vàng MỘT NGƯỜI GIỮ 3 ngày: chưa ai giữ thì trúng; người khác trúng trong 3 ngày bị từ chối (không 🪷, không v = 2, lượt vẫn tính); hết 3 ngày người kế trúng; race hai request cùng lúc chỉ MỘT người', async () => {
  const D = 86_400_000, base = CLOSE + 42 * D + 12 * 3_600_000; // thứ Sáu, xa các ca trước (không ai đang giữ)
  const ppl = ['k1@x.vn', 'k2@x.vn', 'k3@x.vn', 'k4@x.vn', 'k5@x.vn'];
  setNow(base - 3_600_000); for (const e of ppl) await call(e, 'GET', '/garden');
  WEEK.leaf = { ...LEAF0, p0: 1, step: 0, pMax: 1 }; // ai bốc cũng "trúng": chỉ luật một-người-giữ quyết định
  const leafRow = async (e) => (await env.DB.prepare(`SELECT v FROM week_scores WHERE email = ? AND game = 'leaf' ORDER BY day DESC LIMIT 1`).bind(e).first())?.v;
  const holders = async () => (await call('a@x.vn', 'GET', '/top3')).body.titles.filter((x) => x.game === 'leaf').map((x) => x.name);
  try {
    const bal0 = await balAll(), b = Object.fromEntries(await Promise.all(ppl.map(async (e) => [e, await bal(e)])));
    setNow(base); const r1 = await call('k1@x.vn', 'POST', '/week', { game: 'leaf' }, 'Khải');
    assert.equal(r1.body.gold, true); assert.equal(r1.body.bonus, 150);
    setNow(base + D); const r2 = await call('k2@x.vn', 'POST', '/week', { game: 'leaf' }, 'Kiên'); // trong 3 ngày của k1
    assert.equal(r2.body.counted, true); assert.equal(r2.body.gold, false); assert.ok(!r2.body.bonus);
    assert.equal(await leafRow('k2@x.vn'), 1); assert.deepEqual(await weekLed('k2@x.vn'), []); assert.equal(await bal('k2@x.vn'), b['k2@x.vn']);
    assert.deepEqual(await holders(), ['Khải']); // chỉ một người đeo
    // ghi có điều kiện NGUYÊN TỬ: giả câu đọc cũ (stale, như race: đọc xong thì người khác vừa trúng) ⇒ batch tự từ chối v = 2, không ghi sổ, không cộng ví
    const stale = { prepare: (sql) => (sql.includes('AS held') ? { bind: () => ({ first: async () => ({ k: 0 }) }) } : env.DB.prepare(sql)), batch: (x) => env.DB.batch(x) };
    const r5 = await weekWrite(stale, { email: 'k5@x.vn', name: 'K5' }, { game: 'leaf', v: 1 }, base + D + 60_000, KEY);
    assert.deepEqual(r5, { ok: true, counted: true, gold: false, bonus: 0 });
    assert.equal(await leafRow('k5@x.vn'), 1); assert.deepEqual(await weekLed('k5@x.vn'), []); assert.equal(await bal('k5@x.vn'), b['k5@x.vn']);
    setNow(base + 3 * D - 60_000); assert.equal((await call('k3@x.vn', 'POST', '/week', { game: 'leaf' }, 'Kha')).body.gold, false); // sát hạn vẫn bị từ chối
    // hết 3 ngày: mở lại, người kế trúng (k2: lượt thứ 2 của k2 trong kỳ)
    setNow(base + 3 * D + 60_000); const r4 = await call('k2@x.vn', 'POST', '/week', { game: 'leaf' }, 'Kiên');
    assert.equal(r4.body.gold, true); assert.equal(r4.body.bonus, 150);
    setNow(base + 3 * D + 3 * 60_000); assert.deepEqual(await holders(), ['Kiên']);
    // race: hết hạn của k2, hai người cùng bốc trong cùng khoảnh khắc ⇒ đúng MỘT người v = 2 + 🪷
    const tr = base + 6 * D + 2 * 60_000; setNow(tr); // thứ Năm trước 21:00: vẫn cùng kỳ, k3 / k4 chưa trúng kỳ này
    const [ra, rb] = await Promise.all([call('k3@x.vn', 'POST', '/week', { game: 'leaf' }, 'Kha'), call('k4@x.vn', 'POST', '/week', { game: 'leaf' }, 'Kim')]);
    assert.equal(ra.body.counted && rb.body.counted, true);
    assert.equal([ra.body.gold, rb.body.gold].filter(Boolean).length, 1, 'race: chỉ một người trúng');
    const n2 = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM week_scores WHERE game = 'leaf' AND v = 2 AND at > ?`).bind(tr - 3 * D).first()).n;
    assert.equal(n2, 1);
    const paidRace = (await weekLed('k3@x.vn')).length + (await weekLed('k4@x.vn')).length;
    assert.equal(paidRace, 1);
    // tổng: đúng 3 người × 150, không ai khác đổi ví
    assert.equal(await balAll(), bal0 + 450);
    assert.equal(await bal('k1@x.vn'), b['k1@x.vn'] + 150); assert.equal(await bal('k2@x.vn'), b['k2@x.vn'] + 150);
  } finally { WEEK.leaf = { ...LEAF0, p0: 0, step: 0, pMax: 0 }; }
});

test('weekWinners (thuần): top 1 Bát / Lô tô + mọi người hoà Gym; không tester; email chữ thường', () => {
  const R = (email, s, last, game) => ({ game, email, name: email.split('@')[0], s, last });
  const w = weekWinners([R('a@x', 9, 2, 'bat'), R('b@x', 9, 1, 'bat'), R('test@example.com', 99, 1, 'loto'), R('c@x', 3, 1, 'loto'), R('d@x', 1, 1, 'leaf')], [{ name: 'E', email: 'E@x', fit: 4 }, { name: 'F', email: 'f@x', fit: 4 }, { name: 'G', email: 'g@x', fit: 1 }]);
  assert.deepEqual(w.map((x) => [x.game, x.email]), [['bat', 'b@x'], ['loto', 'c@x'], ['gym', 'e@x'], ['gym', 'f@x']]);
});

test('Cron trao bù Gym kỳ 05/11 (không cần token): chỉ trong cửa sổ 05/11 21:00 → 07/11 21:00 VN; trao danh hiệu + 150 🪷 một lần; đã trao thì bỏ qua không gọi Convex; năm sau / kỳ mới bỏ qua', async () => {
  const B = TOP3.gymBackfill, H = 3_600_000;
  assert.equal(B.cron, '30 * 5-8 11 *'); assert.equal(B.day, '2026-11-05');
  const wr = readFileSync(new URL('../wrangler.example.jsonc', import.meta.url), 'utf8');
  assert.ok(!wr.includes('FRI'), 'không còn cron thứ Sáu (đã bỏ lưới 12:00)'); assert.ok(!wr.includes('"30 * 5-8 11 *"'));
  const run = async (ms) => { setNow(ms); await top3OnceBackfill(env, ms); }; // 06/11: cron '30 * 5-8 11 *' đã thay bằng '0 3 * * FRI' (chốt cuối danh hiệu); trao bù 05/11 gọi thẳng hàm
  const kv0 = (await env.DB.prepare(`SELECT v FROM kv WHERE k = 'top3:extra'`).first())?.v;
  setNow(B.close - 2 * H); for (const e of ['h1@x.vn', 'h2@x.vn']) await call(e, 'GET', '/garden');
  // trạng thái prod: cron 21:00 đã chốt Bát / Lô tô (không gym); route admin bản cũ có thể đã chạy (gymAt, KHÔNG gymPaidAt)
  const old = { day: B.day, from: B.close - 6 * 86_400_000 - 14 * H, to: B.close, games: { bat: [{ rank: 1, name: 'Giữ', s: 9, award: 1 }] }, settledAt: B.close, gymAt: B.close + H, coPaidAt: B.close + H }; // coPaidAt: phần cờ coi như đã trao (ca cờ test riêng)
  await env.DB.prepare(`UPDATE kv SET v = ? WHERE k = 'top3:extra'`).bind(JSON.stringify(old)).run();
  boards.gym = [{ name: 'Hà', email: 'h1@x.vn', fit: 7 }, { name: 'Hải', email: 'H2@x.vn', fit: 7 }, { name: 'T', email: 'test@example.com', fit: 9 }, { name: 'Lan', email: 'lan@x.vn', fit: 3 }];
  try {
    const bal0 = await balAll(), h10 = await bal('h1@x.vn'), h20 = await bal('h2@x.vn');
    let c = convexCalls; await run(B.close - 30 * 60_000); assert.equal(convexCalls, c, 'trước cửa sổ: không gọi Convex');
    assert.deepEqual(await top3GymBackfill(env, B.close - 1), { skipped: 'ngoai-gio', day: B.day });
    await run(B.close + 2 * H + 30 * 60_000); // lần cron đầu sau khi lên prod
    assert.equal(convexCalls, c + 1);
    let ex = await kvExtra();
    assert.equal(ex.day, B.day); assert.ok(ex.gymPaidAt); assert.deepEqual(ex.games.bat, old.games.bat); // giữ Bát
    assert.deepEqual(ex.games.gym, [{ name: 'Hà', fit: 7 }, { name: 'Hải', fit: 7 }]);
    assert.equal(await bal('h1@x.vn'), h10 + 150); assert.equal(await bal('h2@x.vn'), h20 + 150); assert.equal(await balAll(), bal0 + 300);
    assert.deepEqual((await weekLed('h2@x.vn')).map((x) => [x.ref, x.amount]), [['week:gym:2026-11-05:h2@x.vn', 150]]);
    // các giờ sau: đã trao ⇒ bỏ qua, không gọi Convex, không trả đôi
    c = convexCalls; for (let h = 3; h < 40; h += 6) await run(B.close + h * H + 30 * 60_000);
    assert.equal(convexCalls, c);
    assert.deepEqual(await top3GymBackfill(env, B.close + 5 * H), { skipped: 'da-trao', day: B.day });
    const f = await top3GymBackfill(env, B.close + 6 * H, true); // ép chạy lại: gọi Convex nhưng sổ UNIQUE ⇒ không trả đôi
    assert.equal(f.day, B.day); assert.equal(await balAll(), bal0 + 300);
    // GET /top3 có pill Gym, không email
    setNow(B.close + 7 * H); const g = (await call('a@x.vn', 'GET', '/top3')).body;
    assert.deepEqual(g.titles.filter((t) => t.game === 'gym').map((t) => t.name), ['Hà', 'Hải']); assert.ok(!/@/.test(JSON.stringify(g)));
    // sau cửa sổ / năm sau cron lặp 5–7/11: bỏ qua, không đọc gì
    c = convexCalls; await run(B.to + H + 30 * 60_000); await run(Date.UTC(2027, 10, 6, 3, 30));
    assert.equal(convexCalls, c);
    assert.deepEqual(await top3GymBackfill(env, Date.UTC(2027, 10, 6, 3, 30)), { skipped: 'ngoai-gio', day: B.day });
    // kv đã sang kỳ mới (giả): bỏ qua
    await env.DB.prepare(`UPDATE kv SET v = ? WHERE k = 'top3:extra'`).bind(JSON.stringify({ ...old, day: '2026-11-12', gymAt: undefined })).run();
    assert.deepEqual(await top3GymBackfill(env, B.close + 8 * H), { skipped: 'ky-moi', day: B.day });
    assert.equal(await balAll(), bal0 + 300);
  } finally { if (kv0) await env.DB.prepare(`UPDATE kv SET v = ? WHERE k = 'top3:extra'`).bind(kv0).run(); }
});

test(': câu đọc lá vàng dùng chỉ mục (không SCAN cả week_scores)', async () => {
  const plan = (await env.DB.prepare(`EXPLAIN QUERY PLAN ${LEAF_GOLD_SQL}`).bind(0, '2026-11-01').all()).results.map((r) => r.detail).join(' | ');
  assert.ok(/USING INDEX week_scores_day|USING (COVERING )?INDEX/.test(plan) && !/^SCAN week_scores$|SCAN week_scores(?! USING)/.test(plan), plan);
  const src = (await import('node:fs')).readFileSync(new URL('../src/week.js', import.meta.url), 'utf8');
  assert.ok(/email = \?1 AND game = 'leaf' AND day >= \?4 AND at >= \?3/.test(src) && /game = 'leaf' AND day >= \?4 AND v = 2/.test(src), 'leafWrite lọc theo (email, game, day): chỉ mục PK');
});
