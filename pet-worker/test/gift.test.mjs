// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎁 POST /admin/gift, POST /admin/notice, thông báo kèm GET /quest (src/gift.js) trên D1 local (getPlatformProxy, không mạng).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart } from '../src/time.js';

const SECRET = 'test-secret-0123456789abcdef';
let px, env;
async function call(email, method, path, body, { a = 0, m = 1 } = {}) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: email.split('@')[0], m, a, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const ADMIN = 'sep@x.vn', BAO = 'bao@x.vn', ROSTER = [ADMIN, BAO, 'lan@x.vn', 'hung@x.vn', 'moi@x.vn'].sort();
const NOTICE = { title: 'Gửi mọi người 🎁', body: 'Dòng một.\nDòng hai.\n— Anh', btn: 'Cảm ơn anh', days: 3 };
const q1 = (sql, ...b) => env.DB.prepare(sql).bind(...b).first();
const bal = async (e) => (await q1('SELECT balance FROM players WHERE email = ?', e))?.balance ?? null;
const giftBody = (x = {}) => ({ id: 'sang-20261117', amount: 2000, exclude: [BAO], notice: NOTICE, ...x });

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: '' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0010_zone_visit.sql', '0011_karaoke.sql', '0015_farm.sql', '0016_farm_poop.sql', '0018_farm_inbox_q.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await env.DB.prepare(s).run();
  }
  env.PET_FAKE_NOW = String(dayStart('2026-11-17') + 10 * 3_600_000);
  await env.DB.prepare(`INSERT INTO kv (k, v) VALUES ('roster', ?)`).bind(JSON.stringify({ emails: ROSTER, iat: 1 })).run();
  const now = Number(env.PET_FAKE_NOW);
  // lan đã có ví 120 🪷 và đã chạm trần chăm pet hôm nay; hung có ví 0; bao có ví 50; moi + sep chưa có ví
  for (const [e, b] of [['lan@x.vn', 120], ['hung@x.vn', 0], [BAO, 50]]) await env.DB.prepare('INSERT INTO players (email, name, balance, seen_at, created_at, day, daily) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(e, e.split('@')[0], b, now, now, '2026-11-17', JSON.stringify({ coin: 200 })).run();
});
after(async () => { await px?.dispose(); });

test('người thường 403, thiếu / sai tham số 400, gõ nhầm email loại trừ thì dừng', async () => {
  assert.equal((await call('lan@x.vn', 'POST', '/admin/gift', giftBody())).status, 403);
  assert.equal((await call('lan@x.vn', 'POST', '/admin/notice', NOTICE)).status, 403);
  assert.equal((await call(ADMIN, 'POST', '/admin/gift', giftBody({ amount: 0 }), { a: 1 })).status, 400);
  assert.equal((await call(ADMIN, 'POST', '/admin/gift', giftBody({ amount: 999999 }), { a: 1 })).status, 400);
  assert.equal((await call(ADMIN, 'POST', '/admin/gift', giftBody({ id: 'Bad id!' }), { a: 1 })).status, 400);
  const r = await call(ADMIN, 'POST', '/admin/gift', giftBody({ exclude: ['bao@x.com'], dryRun: false }), { a: 1 });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'exclude-unknown'); assert.deepEqual(r.body.unknown, ['bao@x.com']);
  assert.equal((await q1(`SELECT COUNT(*) AS n FROM ledger WHERE kind = 'gift'`)).n, 0);
});

test('dryRun (mặc định) chỉ liệt kê, không ghi gì', async () => {
  const r = await call(ADMIN, 'POST', '/admin/gift', giftBody(), { a: 1 });
  assert.equal(r.status, 200); assert.equal(r.body.dryRun, true);
  assert.deepEqual(r.body.granted.map((x) => x.email), ['hung@x.vn', 'lan@x.vn', 'moi@x.vn', ADMIN]);
  assert.deepEqual(r.body.granted.filter((x) => x.newWallet).map((x) => x.email), ['moi@x.vn', ADMIN]);
  assert.deepEqual(r.body.excluded.map((x) => x.email), [BAO]);
  assert.equal(r.body.total, 8000);
  assert.equal((await q1(`SELECT COUNT(*) AS n FROM ledger`)).n, 0);
  assert.equal((await q1(`SELECT COUNT(*) AS n FROM players`)).n, 3);
  assert.equal(await q1(`SELECT v FROM kv WHERE k = 'notice'`), null);
});

test('chạy thật: mỗi người một dòng sổ, tạo ví người chưa có, ngoài trần ngày, loại trừ đúng; chạy lại không cộng đôi', async () => {
  const r = await call(ADMIN, 'POST', '/admin/gift', giftBody({ dryRun: false }), { a: 1 });
  assert.equal(r.status, 200); assert.equal(r.body.granted.length, 4); assert.equal(r.body.ledgerCount, 4); assert.equal(r.body.ledgerSum, 8000);
  assert.equal(await bal('lan@x.vn'), 2120); // đã chạm trần chăm 200 hôm nay vẫn nhận đủ
  assert.equal(await bal('hung@x.vn'), 2000);
  assert.equal(await bal('moi@x.vn'), 2000); assert.equal(await bal(ADMIN), 2000);
  assert.equal(await bal(BAO), 50);
  assert.equal((await q1(`SELECT COUNT(*) AS n FROM ledger WHERE email = ?`, BAO)).n, 0);
  const row = await q1(`SELECT kind, amount, ref FROM ledger WHERE email = 'moi@x.vn'`);
  assert.deepEqual({ ...row }, { kind: 'gift', amount: 2000, ref: 'gift:sang-20261117:moi@x.vn' });
  const again = await call(ADMIN, 'POST', '/admin/gift', giftBody({ dryRun: false }), { a: 1 });
  assert.equal(again.status, 200); assert.equal(again.body.granted.length, 0); assert.equal(again.body.skipped.length, 4); assert.equal(again.body.total, 0);
  assert.equal(again.body.ledgerCount, 4); assert.equal(await bal('lan@x.vn'), 2120);
  // hai lần chạy cùng lúc cũng không cộng đôi
  await Promise.all([call(ADMIN, 'POST', '/admin/gift', giftBody({ dryRun: false }), { a: 1 }), call(ADMIN, 'POST', '/admin/gift', giftBody({ dryRun: false }), { a: 1 })]);
  assert.equal(await bal('lan@x.vn'), 2120);
  assert.equal((await q1(`SELECT SUM(balance) AS s FROM players`)).s, 2120 + 2000 + 2000 + 2000 + 50);
});

test('emails ngoài roster bị bỏ qua (ngoai-roster)', async () => {
  const r = await call(ADMIN, 'POST', '/admin/gift', { id: 'thu-roster', amount: 1, exclude: [], emails: ['lan@x.vn', 'la@x.vn'] }, { a: 1 });
  assert.deepEqual(r.body.granted.map((x) => x.email), ['lan@x.vn']);
  assert.deepEqual(r.body.skipped, [{ email: 'la@x.vn', why: 'ngoai-roster' }]);
});

test('thông báo kèm GET /quest: có quà mới hiện, người bị loại không thấy, nseen thì thôi', async () => {
  const lan = await call('lan@x.vn', 'GET', '/quest');
  assert.equal(lan.status, 200);
  assert.equal(lan.body.notice.title, NOTICE.title); assert.equal(lan.body.notice.body, NOTICE.body); assert.equal(lan.body.notice.btn, 'Cảm ơn anh');
  assert.equal(lan.body.notice.amount, 2000); assert.equal(lan.body.notice.balance, 2120);
  assert.equal((await call(BAO, 'GET', '/quest')).body.notice, undefined);
  assert.equal((await call('lan@x.vn', 'GET', '/quest?nseen=sang-20261117')).body.notice, undefined);
  // hết hạn
  const keep = env.PET_FAKE_NOW; env.PET_FAKE_NOW = String(Number(keep) + 4 * 86_400_000);
  const { resetNoticeCache } = await import('../src/gift.js'); resetNoticeCache();
  assert.equal((await call('lan@x.vn', 'GET', '/quest')).body.notice, undefined);
  env.PET_FAKE_NOW = keep; resetNoticeCache();
  // thông báo chung (không quà) hiện cho mọi người; gỡ được
  await call(ADMIN, 'POST', '/admin/notice', { id: 'chung-1', title: 'Chào', body: 'Nội dung', gift: null }, { a: 1 });
  assert.equal((await call(BAO, 'GET', '/quest')).body.notice.id, 'chung-1');
  await call(ADMIN, 'POST', '/admin/notice', { clear: true }, { a: 1 });
  assert.equal((await call(BAO, 'GET', '/quest')).body.notice, undefined);
});

test(': máy chủ chưa có danh sách thành viên thì từ chối, kể cả khi gửi emails riêng', async () => {
  const keep = (await q1(`SELECT v FROM kv WHERE k = 'roster'`)).v;
  await env.DB.prepare(`DELETE FROM kv WHERE k = 'roster'`).run();
  try {
    const r = await call(ADMIN, 'POST', '/admin/gift', { id: 'khong-roster', amount: 5, exclude: [], emails: ['la@x.vn'], dryRun: false }, { a: 1 });
    assert.equal(r.status, 409); assert.equal(r.body.error, 'no-roster');
    assert.equal((await q1(`SELECT COUNT(*) AS n FROM ledger WHERE ref LIKE 'gift:khong-roster:%'`)).n, 0);
  } finally { await env.DB.prepare(`INSERT INTO kv (k, v) VALUES ('roster', ?)`).bind(keep).run(); }
});
