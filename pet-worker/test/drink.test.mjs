// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Test 🥛 Nước / 🌿 Cỏ `act:'drink'` / `act:'graze'` ("làm nước"): mốc ở pets.daily, chặn khi thanh ≥ 60, không là chăm, D1 trong bộ nhớ.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart, vnDay } from '../src/time.js';
import { R, fillOf } from '../src/rules.js';

const SECRET = 'test-secret-0123456789abcdef', HOUR = 3_600_000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * HOUR + mm * 60_000; // 2026-11-02 là thứ Hai
let px, env, aidN = 0, rows = 0, batches = 0;
const aid = () => `drink-${++aidN}-xxxxxxxx`;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, body) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: email.split('@')[0], m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const act = (email, pet, acts) => call(email, 'POST', '/act', { aid: aid(), acts: acts.map((a, i) => ({ pet, dt: i, ...a })) });
const petDb = async (id) => { const r = await env.DB.prepare('SELECT * FROM pets WHERE id = ?').bind(id).first(); return { ...r, daily: JSON.parse(r.daily || '{}') }; };
const gardenVer = async () => JSON.parse((await env.DB.prepare(`SELECT v FROM kv WHERE k = 'ver'`).first()).v).garden;
const setVui = (id, v) => env.DB.prepare('UPDATE pets SET vui = ?, upd_at = ?, ver = ver + 1 WHERE id = ?').bind(v, Number(env.PET_FAKE_NOW), id).run();
const cared = (id) => env.DB.prepare('UPDATE pets SET care_at = ?, care_day = ?, ver = ver + 1 WHERE id = ?').bind(Number(env.PET_FAKE_NOW), vnDay(Number(env.PET_FAKE_NOW)), id).run();

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  const raw = px.env.DB;
  const DB = new Proxy(raw, { get(t, k) {
    if (k === 'batch') return async (list) => { batches++; const rs = await t.batch(list); for (const r of rs) rows += r?.meta?.rows_written || 0; return rs; };
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
  } });
  env = { DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await raw.prepare(s).run();
  }
  setNow(at('2026-11-02', 9));
  for (const [e, name, breed] of [['lan@x.vn', 'Mướp', 'mainecoon'], ['hung@x.vn', 'Vện', 'fold']]) assert.equal((await call(e, 'POST', '/adopt', { aid: aid(), species: 'cat', breed, name })).status, 200);
});
after(async () => { await px?.dispose(); });
const ids = async () => {
  const g = (await call('lan@x.vn', 'GET', '/garden')).body, r = { lan: g.pets.find((x) => x.mine).id, hung: g.pets.find((x) => !x.mine).id };
  await cared(r.lan); await cared(r.hung); return r;
};

test('fillOf: 100 − dropH × giờ, kẹp 0..100, chưa từng = 0', () => {
  assert.equal(fillOf(0, 5 * HOUR, 10), 0);
  assert.equal(fillOf(HOUR, HOUR, 10), 100);
  assert.equal(fillOf(HOUR, 5 * HOUR, 10), 60);
  assert.equal(fillOf(HOUR, 30 * HOUR, 10), 0);
  assert.equal(R.drink.again, 60); assert.equal(R.graze.again, 60);
});

test('drink: lần đầu ghi mốc đúng 1 batch, payload có mốc; uống lại khi thanh còn ≥ 60 thì full, không ghi', async () => {
  const { lan } = await ids();
  setNow(at('2026-11-02', 10));
  const before = await petDb(lan), v0 = await gardenVer(), b0 = batches; rows = 0;
  const r = await act('lan@x.vn', lan, [{ t: 'drink' }]);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.results[0].ok, true);
  assert.equal(batches - b0, 1, 'đúng một db.batch');
  console.log(`# drink: ${rows} dòng D1 / lần ghi`);
  const p = await petDb(lan), now = at('2026-11-02', 10);
  assert.equal(p.daily.drinkAt, now);
  assert.equal(r.body.pet.drink, now);
  assert.equal(p.care_at, before.care_at, 'không là chăm');
  assert.equal(p.care_day, before.care_day);
  assert.equal(await gardenVer(), v0 + 1);
  const g = (await call('lan@x.vn', 'GET', '/garden')).body;
  assert.equal(g.pets.find((x) => x.id === lan).drink, now, '/garden trả mốc');
  // 3 giờ sau: thanh 70 ≥ 60 → full, không ghi
  setNow(at('2026-11-02', 13));
  const b1 = batches, v1 = await gardenVer();
  const r2 = await act('lan@x.vn', lan, [{ t: 'drink' }]);
  assert.equal(r2.body.results[0].ok, false); assert.equal(r2.body.results[0].why, 'full');
  assert.equal(batches, b1, 'không ghi'); assert.equal(await gardenVer(), v1);
  // 4 giờ 1 phút sau: thanh < 60 → ok
  setNow(at('2026-11-02', 14, 1));
  const r3 = await act('lan@x.vn', lan, [{ t: 'drink' }]);
  assert.equal(r3.body.results[0].ok, true);
  assert.equal((await petDb(lan)).daily.drinkAt, at('2026-11-02', 14, 1));
});

test('drink pet người khác được, ai cho cũng tính; graze chỉ pet của mình; lô drink + play chỉ một batch', async () => {
  const { lan, hung } = await ids();
  setNow(at('2026-11-02', 15));
  const r = await act('lan@x.vn', hung, [{ t: 'drink' }, { t: 'graze' }]);
  assert.equal(r.body.results[0].ok, true);
  assert.equal(r.body.results[1].why, 'graze');
  const r2 = await act('hung@x.vn', hung, [{ t: 'drink' }]);
  assert.equal(r2.body.results[0].why, 'full', 'chủ không cho uống lại khi người khác vừa cho');
  setNow(at('2026-11-02', 15, 2));
  await setVui(lan, 50);
  const b0 = batches;
  const r3 = await act('lan@x.vn', lan, [{ t: 'graze' }, { t: 'play', taps: 10, snacks: 0 }]);
  assert.equal(r3.body.results[0].ok, true); assert.equal(r3.body.results[1].ok, true, JSON.stringify(r3.body.results));
  assert.equal(batches - b0, 1);
  assert.equal(r3.body.pet.graze, at('2026-11-02', 15, 2) - 1); // mốc = now − (dt cuối − dt)
  const r4 = await act('lan@x.vn', lan, [{ t: 'graze' }]);
  assert.equal(r4.body.results[0].why, 'full');
});

test('mốc drink / graze giữ qua ngày (bộ đếm ngày khác về 0)', async () => {
  const { lan } = await ids();
  const d0 = (await petDb(lan)).daily;
  assert.ok(d0.drinkAt && d0.grazeAt);
  setNow(at('2026-11-03', 9));
  await cared(lan);
  assert.equal(d0.tap, 10, 'hôm trước đã chạm 10');
  const r = await act('lan@x.vn', lan, [{ t: 'graze' }]); // ghi lại hàng pet ở ngày mới (cỏ: 18 giờ → thanh 0, nhận)
  assert.equal(r.status, 200);
  const d1 = (await petDb(lan)).daily;
  assert.equal(d1.drinkAt, d0.drinkAt); assert.equal(d1.grazeAt, at('2026-11-03', 9));
  assert.equal(d1.tap, 0, 'bộ đếm ngày mới về 0');
  assert.equal(r.body.pet.drink, d0.drinkAt);
});
