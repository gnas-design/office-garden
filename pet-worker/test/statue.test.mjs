// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🏆 Tượng vàng ×7 + tạm gác xẻng (migration 0017): chốt cùng batch với Chiến thần ngày thứ 7, avatar máy chủ tự lấy (Convex giả)
// +200 🪷 / ngày khoá email + ngày (trả bù, ≤ 7), chặn dọn / dọn chung khi đang tạm gác. D1 local qua getPlatformProxy như api.test.mjs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart, addDays } from '../src/time.js';
import { streakEnding, cleanerStreak, restUntilOf, restDays, cleanStatueAvatar } from '../src/statue.js';

const SECRET = 'test-secret-0123456789abcdef', HOUR = 3_600_000;
const at = (day, hh = 0) => dayStart(day) + hh * HOUR;
let px, env, aidN = 0;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, body) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: email.split('@')[0], m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const bal = async (e) => (await env.DB.prepare('SELECT balance FROM players WHERE email = ?').bind(e).first()).balance;
const restRows = async (e) => (await env.DB.prepare("SELECT COUNT(*) AS k FROM ledger WHERE kind = 'rest' AND email = ?").bind(e).first()).k;
const realFetch = globalThis.fetch;
let convexCalls = 0, convexFail = true;

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173', CONVEX_SITE_URL: 'https://convex.test', TOP3_SECRET: 'k' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0017_statue.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await env.DB.prepare(s).run();
  }
  globalThis.fetch = async (url, o) => { // Convex /statue/avatar giả
    if (!String(url).startsWith('https://convex.test/statue/avatar')) return realFetch(url, o);
    convexCalls++;
    if (convexFail) return new Response('err', { status: 500 });
    assert.equal(o.headers.Authorization, 'Bearer k');
    return new Response(JSON.stringify({ avatar: { hairStyle: 'bun', hat: 'cap', gym: 'm1000', evil: '<img src=x>', x: 'a'.repeat(40) } }), { status: 200 });
  };
});
after(async () => { globalThis.fetch = realFetch; await px?.dispose(); });

test('hàm thuần: chuỗi ngày, hạn 21:00 thứ Năm tuần sau, ≤ 7 ngày trả, lọc avatar', () => {
  assert.equal(streakEnding('2026-11-11', ['2026-11-10', '2026-11-09', '2026-11-07']), 3);
  assert.equal(restUntilOf(at('2026-11-12', 9)), at('2026-11-19', 21)); // chốt thứ Năm 12/11 ⇒ 21:00 thứ Năm 19/11
  assert.equal(restUntilOf(at('2026-11-12', 22)), at('2026-11-26', 21)); // thứ Năm sau 21:00: 19/11 21:00 chưa đủ 7 ngày
  assert.equal(restUntilOf(at('2026-11-13', 9)), at('2026-11-26', 21)); // thứ Sáu (bảo mật: không còn ~6 ngày 21 giờ)
  assert.equal(restUntilOf(at('2026-11-15', 9)), at('2026-11-26', 21)); // Chủ nhật (bảo mật: không còn ~4 ngày 21 giờ)
  assert.equal(restUntilOf(at('2026-11-16', 9)), at('2026-11-26', 21)); // thứ Hai
  for (let d = 0; d < 14; d++) for (const h of [0, 9, 20, 21, 23]) { const t = at(addDays('2026-11-09', d), h), u = restUntilOf(t); assert.ok(u - t >= 7 * 86_400_000 && u - t < 14 * 86_400_000); }
  assert.deepEqual(restDays(at('2026-11-12', 0) + 60_000, at('2026-11-19', 21)), ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18']);
  assert.equal(cleanStatueAvatar({ hairStyle: 'bun', evil: '<b>', gym: 'x' }), '{"hairStyle":"bun"}');
  assert.equal(cleanStatueAvatar('x'), null);
});

test('×7 liên tiếp: tượng + hạn tạm gác cùng batch trao danh hiệu; +200 / ngày khoá theo ngày; chặn dọn; avatar điền bù', async () => {
  setNow(at('2026-11-05', 9));
  await call('hoa@x.vn', 'GET', '/garden'); await call('mai@x.vn', 'GET', '/garden');
  // hoa dọn nhiều nhất 7 ngày liền 05 → 11/11 nhưng KHÔNG ai mở vườn 06 → 11/11 (chưa trao badge ngày nào): chuỗi đếm từ clean_stats (bảo mật), không đứt
  for (let i = 0; i < 7; i++) { const d = addDays('2026-11-05', i); await env.DB.prepare("INSERT INTO clean_stats (day, email, n, at) VALUES (?, 'hoa@x.vn', 9, 1), (?, 'mai@x.vn', 3, 2)").bind(d, d).run(); }
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS k FROM badges WHERE email = 'hoa@x.vn'").first()).k, 0);
  setNow(at('2026-11-12', 9));
  const b0 = await bal('hoa@x.vn');
  const s = await call('mai@x.vn', 'GET', '/garden/summary'); assert.equal(s.body.titles.cleaner.name, 'hoa');
  const st = await env.DB.prepare('SELECT * FROM statues').all(); assert.equal(st.results.length, 1); assert.equal(st.results[0].days, 7); assert.equal(st.results[0].from_day, '2026-11-05');
  const rs = await env.DB.prepare('SELECT * FROM rests').first(); assert.equal(rs.day, '2026-11-11'); assert.equal(rs.until, at('2026-11-19', 21));
  // Convex lỗi: tượng vẫn có, avatar trống, không thử lại trong 10 phút
  const g1 = await call('hoa@x.vn', 'GET', '/garden');
  assert.equal(g1.body.statues.length, 1); assert.equal(g1.body.statues[0].avatar, null); assert.equal(g1.body.statues[0].until, at('2026-11-19', 21));
  assert.equal(g1.body.ban.until, at('2026-11-19', 21)); assert.equal(g1.body.ban.day, 1); assert.deepEqual(g1.body.restPaid, { day: '2026-11-12', amount: 200 });
  assert.equal(await bal('hoa@x.vn'), b0 + 50 + 200); // 50 Chiến thần ngày + 200 tạm gác
  assert.equal(g1.body.me.balance, b0 + 250);
  const g1b = await call('hoa@x.vn', 'GET', '/garden'); assert.equal(await bal('hoa@x.vn'), b0 + 250); assert.equal(await restRows('hoa@x.vn'), 1); // không trả hai lần
  assert.equal(g1b.body.restPaid.day, '2026-11-12');
  const gm = await call('mai@x.vn', 'GET', '/garden'); assert.equal(gm.body.ban, null); assert.equal(gm.body.statues[0].name, 'hoa'); // người khác thấy tượng, không bị gác
  // chặn dọn + dọn chung (Worker), các act khác vẫn đi tiếp
  assert.equal((await call('hoa@x.vn', 'POST', '/act', { aid: `aid-${++aidN}-xxxxxxxx`, acts: [{ pet: 'p1', t: 'clean', dt: 0, ts: [1] }] })).status, 403);
  assert.equal((await call('hoa@x.vn', 'POST', '/act', { aid: `aid-${++aidN}-xxxxxxxx`, acts: [{ pet: 'p1', t: 'pile', dt: 0 }] })).status, 403);
  assert.notEqual((await call('hoa@x.vn', 'POST', '/act', { aid: `aid-${++aidN}-xxxxxxxx`, acts: [{ pet: 'p1', t: 'clean', dt: 0 }, { pet: 'p1', t: 'feed', dt: 1 }] })).status, 403); // feed vẫn xét (pet không có ⇒ 404)
  // Convex chạy lại sau 10 phút: avatar điền bù, đã lọc (bỏ gym, món lạ, giá trị dài / có ký tự lạ)
  convexFail = false; setNow(at('2026-11-12', 9) + 11 * 60_000);
  const n0 = convexCalls, g2 = await call('hoa@x.vn', 'GET', '/garden'); assert.equal(convexCalls, n0 + 1);
  assert.deepEqual(g2.body.statues[0].avatar, { hairStyle: 'bun', hat: 'cap' });
  setNow(at('2026-11-12', 10)); await call('hoa@x.vn', 'GET', '/garden'); assert.equal(convexCalls, n0 + 1); // đã có avatar: không gọi nữa
  // không mở app 13 → 15/11: trả bù 3 ngày khi mở lại
  setNow(at('2026-11-15', 9)); const g3 = await call('hoa@x.vn', 'GET', '/garden');
  assert.equal(await bal('hoa@x.vn'), b0 + 50 + 4 * 200); assert.equal(g3.body.restPaid.amount, 600); assert.equal(g3.body.ban.day, 4);
  // hết hạn: ban null, tổng tối đa 7 dòng, dọn được lại
  setNow(at('2026-11-19', 22)); const g4 = await call('hoa@x.vn', 'GET', '/garden');
  assert.equal(g4.body.ban, null); assert.equal(await restRows('hoa@x.vn'), 7); assert.equal(g4.body.statues[0].name, 'hoa');
  setNow(at('2026-11-25', 9)); await call('hoa@x.vn', 'GET', '/garden'); assert.equal(await restRows('hoa@x.vn'), 7);
  assert.notEqual((await call('hoa@x.vn', 'POST', '/act', { aid: `aid-${++aidN}-xxxxxxxx`, acts: [{ pet: 'p1', t: 'clean', dt: 0 }] })).status, 403);
});

test('đạt ×7 lần nữa: không thêm tượng, times + 1; chưa đủ 7 không chốt', async () => {
  for (let i = 0; i < 7; i++) { const d = addDays('2026-11-26', i); await env.DB.prepare("INSERT INTO clean_stats (day, email, n, at) VALUES (?, 'hoa@x.vn', 9, 1)").bind(d).run(); }
  await env.DB.prepare("INSERT INTO clean_stats (day, email, n, at) VALUES ('2026-11-25', 'mai@x.vn', 9, 1)").run();
  setNow(at('2026-11-26', 9)); await call('mai@x.vn', 'GET', '/garden/summary'); // mai: Chiến thần 1 ngày, không tượng
  setNow(at('2026-12-03', 9)); await call('mai@x.vn', 'GET', '/garden/summary');
  const st = (await env.DB.prepare('SELECT * FROM statues ORDER BY seq').all()).results;
  assert.equal(st.length, 1); assert.equal(st[0].times, 2); assert.equal(st[0].last, at('2026-12-03', 9)); assert.equal(st[0].from_day, '2026-11-26');
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS k FROM rests WHERE email = 'hoa@x.vn'").first()).k, 2);
});

// CS-20261115-03: ×N trên huy hiệu 💩 = số ngày LIỀN NHAU làm top 1, kết thúc ở hôm qua (giờ VN); đứt ngày về 1; không phải tổng số lần.
test('×N Chiến thần = chuỗi ngày liền nhau: 1 ngày, 3 ngày liền, đứt ngày về 1, hôm nay chưa chốt, múi giờ VN', async () => {
  const top = (d, e, n = 9) => env.DB.prepare('INSERT INTO clean_stats (day, email, n, at) VALUES (?, ?, ?, 1)').bind(d, e, n).run();
  await call('thien@x.vn', 'GET', '/garden'); await call('vu@x.vn', 'GET', '/garden');
  // 1 ngày
  await top('2027-01-01', 'thien@x.vn');
  assert.equal(await cleanerStreak(env.DB, 'thien@x.vn', '2027-01-01'), 1);
  // 3 ngày liền (02, 03 thêm) — người khác dọn ít hơn không làm đứt
  await top('2027-01-02', 'thien@x.vn'); await top('2027-01-02', 'vu@x.vn', 3); await top('2027-01-03', 'thien@x.vn');
  assert.equal(await cleanerStreak(env.DB, 'thien@x.vn', '2027-01-03'), 3);
  // ngày 04 vu top ⇒ chuỗi thien đứt; 05 thien top lại ⇒ về 1 (tổng số lần là 4 nhưng ×1)
  await top('2027-01-04', 'vu@x.vn'); await top('2027-01-04', 'thien@x.vn', 2); await top('2027-01-05', 'thien@x.vn');
  assert.equal(await cleanerStreak(env.DB, 'vu@x.vn', '2027-01-04'), 1);
  assert.equal(await cleanerStreak(env.DB, 'thien@x.vn', '2027-01-05'), 1);
  await top('2027-01-06', 'thien@x.vn');
  // 23:30 giờ VN 06/01 (= 16:30 UTC 06/01): vẫn ngày 06 VN ⇒ danh hiệu của 05/01, ×1 (04 vu top)
  setNow(at('2027-01-06', 23) + 30 * 60_000);
  const s0 = await call('vu@x.vn', 'GET', '/garden/summary');
  assert.equal(s0.body.titles.cleaner.day, '2027-01-05'); assert.equal(s0.body.titles.cleaner.name, 'thien'); assert.equal(s0.body.titles.cleaner.days, 1);
  // 00:30 giờ VN 07/01 (= 17:30 UTC 06/01): danh hiệu của 06/01, chuỗi 05 → 06 = ×2; hôm nay (07) chưa chốt nên vu đang dọn nhiều hơn cũng không đổi ×2
  await top('2027-01-07', 'vu@x.vn', 50);
  setNow(at('2027-01-07', 0) + 30 * 60_000);
  const s1 = await call('vu@x.vn', 'GET', '/garden/summary');
  assert.equal(s1.body.titles.cleaner.name, 'thien'); assert.equal(s1.body.titles.cleaner.day, '2027-01-06'); assert.equal(s1.body.titles.cleaner.days, 2); // đã top 5 ngày tổng (01-03, 05, 06) nhưng ×2
});
