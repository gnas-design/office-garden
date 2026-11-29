// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Lượt ghé khu mới: POST /visit (src/visit.js) trên D1 local. bảo mật: zone cố định, via cố định, danh tính từ token, ngày Worker tính,
// một câu INSERT OR IGNORE (ghi trùng vẫn 1 dòng), ngoài cửa sổ đo 0 ghi, cron 00:00 dọn dòng > 90 ngày; danh sách khớp src/khuMoi.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker, { daily } from '../src/index.js';
import { sign } from '../src/token.js';
import { ZONES, VIA, KEEP_DAYS, parseVisit, measuring } from '../src/visit.js';
import { KHU_MOI } from '../../src/khuMoi.js';

const SECRET = 'test-secret-0123456789abcdef';
const Z = (s) => Date.parse(s);
const IN = Z('2026-11-12T03:00:00Z'); // 12/11 10:00 VN: trong cửa sổ đo thien-canh
let px, env;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, body, { m = 1, raw } = {}) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: email.split('@')[0], m, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request('https://pet.test/visit', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: raw ?? JSON.stringify(body) }), env);
  return { status: res.status, body: await res.json() };
}
const rows = async () => (await env.DB.prepare('SELECT day, zone, email, via FROM zone_visit ORDER BY day, email').all()).results;

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0007_elo_resets.sql', '0008_week_scores.sql', '0009_title_keep.sql', '0010_zone_visit.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await px.env.DB.prepare(s).run();
  }
});
after(async () => { await px?.dispose(); });

test('danh sách khu Worker khớp src/khuMoi.js (key, from, measureDays)', () => {
  assert.deepEqual(Object.keys(ZONES).sort(), KHU_MOI.map((k) => k.key).sort());
  for (const k of KHU_MOI) { assert.equal(ZONES[k.key].from, k.from); assert.equal(ZONES[k.key].measureDays, k.measureDays); assert.ok(k.measureDays >= k.days); }
  assert.deepEqual(VIA, ['card', 'chip', 'self']);
});

test('zone lạ / via lạ → 400, không ghi', async () => {
  setNow(IN);
  for (const b of [{ zone: 'xyz', via: 'card' }, { zone: 'toString', via: 'self' }, { zone: '__proto__', via: 'self' }, { zone: 'thien-canh', via: 'admin' }, { zone: 'thien-canh' }, { via: 'self' }, { zone: ['thien-canh'], via: 'self' }, {}, null])
    assert.equal(parseVisit(b), null, JSON.stringify(b));
  for (const b of [{ zone: 'xyz', via: 'card' }, { zone: 'thien-canh', via: 'x' }, { zone: 'THIEN-CANH', via: 'self' }]) assert.equal((await call('a@x.vn', b)).status, 400);
  assert.equal((await call('a@x.vn', null, { raw: 'khong-phai-json' })).status, 400);
  assert.deepEqual(await rows(), []);
});

test('ghi trùng (hai máy / hai tab) vẫn 1 dòng; danh tính từ token, body email / ngày bị bỏ qua', async () => {
  setNow(IN);
  const r1 = await call('a@x.vn', { zone: 'thien-canh', via: 'card', email: 'b@x.vn', day: '2020-01-01' });
  assert.equal(r1.status, 200); assert.deepEqual(r1.body, { ok: true, counted: true });
  const r2 = await call('a@x.vn', { zone: 'thien-canh', via: 'self' });
  assert.equal(r2.status, 200); assert.equal(r2.body.counted, false);
  assert.deepEqual(await rows(), [{ day: '2026-11-12', zone: 'thien-canh', email: 'a@x.vn', via: 'card' }]);
  setNow(IN + 86_400_000); // hôm sau: dòng mới
  assert.equal((await call('a@x.vn', { zone: 'thien-canh', via: 'chip' })).body.counted, true);
  assert.equal((await rows()).length, 2);
});

test('ngoài cửa sổ đo: 200, 0 ghi; không phải thành viên 403; tài khoản test 0 ghi', async () => {
  const n0 = (await rows()).length;
  const z = ZONES['thien-canh'];
  assert.equal(measuring('thien-canh', '2026-11-09'), false);
  setNow(Z(`${z.from}T00:00:00+07:00`) - 60_000); // trước from
  assert.deepEqual((await call('c@x.vn', { zone: 'thien-canh', via: 'self' })).body, { ok: true, counted: false });
  setNow(Z(`${z.from}T00:00:00+07:00`) + z.measureDays * 86_400_000 + 60_000); // quá from + 30 ngày
  assert.deepEqual((await call('c@x.vn', { zone: 'thien-canh', via: 'self' })).body, { ok: true, counted: false });
  setNow(IN);
  assert.equal((await call('d@x.vn', { zone: 'thien-canh', via: 'self' }, { m: 0 })).status, 403);
  assert.equal((await call('test@example.com', { zone: 'thien-canh', via: 'self' })).body.counted, false);
  assert.equal((await rows()).length, n0);
});

test('cron 00:00 dọn dòng cũ hơn 90 ngày, giữ dòng mới', async () => {
  await env.DB.prepare("INSERT INTO zone_visit (day, zone, email, via) VALUES ('2026-08-01', 'thien-canh', 'old@x.vn', 'self')").run();
  const now = Z('2026-11-15T17:00:00Z');
  await daily({ ...env, PET_FAKE_NOW: String(now) }, now);
  const left = await rows();
  assert.ok(!left.some((r) => r.email === 'old@x.vn'));
  assert.ok(left.some((r) => r.email === 'a@x.vn'));
  assert.equal(KEEP_DAYS, 90);
});
