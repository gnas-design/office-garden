// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đường đi đầy đủ "dọn phân ở Vườn Pet ⇒ 💩 phân pet Nông Trại": POST /act { t: 'clean' } ⇒ farmDung (cùng batch) ⇒ GET /farm/me (inv.poop, today.dung).
// báo "nhặt phân sau 12:00 vẫn 💩 0": test này khoá đường đi trên D1 local và ghi lại hành vi cổng giờ mở với tài khoản vào sớm (FARM_EARLY / admin).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart, vnDay } from '../src/time.js';

const SECRET = 'test-secret-0123456789abcdef', HOUR = 3_600_000;
const OPEN = dayStart('2026-11-13') + 12 * HOUR; // 12:00 giờ VN
let px, env, aidN = 0;
const aid = () => `fd-${++aidN}-xxxxxxxx`;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, body) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000), name = email.split('@')[0];
  const t = await sign('v1.', { e: email, n: name, m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const one = (sql, ...b) => env.DB.prepare(sql).bind(...b).first();
const poopInv = async (e) => (await one("SELECT n FROM farm_inv WHERE email = ? AND item = 'poop'", e.toLowerCase()))?.n || 0;
const setPoop = (id, n) => {
  const now = Number(env.PET_FAKE_NOW), poops = Array.from({ length: n }, (_, i) => now - (n - i) * 60_000); // cục mới < 3 giờ: dọn lẻ được
  return env.DB.prepare("UPDATE pets SET poop = ?, poops = ?, poop_acc = 0, upd_at = ?, care_at = ?, care_day = ?, status = 'ok', ver = ver + 1 WHERE id = ?").bind(n, JSON.stringify(poops), now, now, vnDay(now), id).run();
};
const ids = {};
async function clean(email, n, t) {
  setNow(t); await setPoop(ids[email], n);
  const r = await call(email, 'POST', '/act', { aid: aid(), acts: [{ t: 'clean', pet: ids[email], dt: 0, n }] });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.results[0].ok, true, JSON.stringify(r.body.results));
  return r;
}

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173', FARM_DUNG: '1', FARM_OPEN_AT: '2026-11-13T12:00:00+07:00' };
  for (const f of readdirSync(new URL('../migrations/', import.meta.url)).filter((x) => x.endsWith('.sql')).sort()) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await px.env.DB.prepare(s).run();
  }
  setNow(OPEN - 3 * HOUR);
  for (const [e, name] of [['an@x.vn', 'Mướp'], ['SangLN@x.vn', 'Vện']]) {
    const r = await call(e, 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'mainecoon', name });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    ids[e] = (await call(e, 'GET', '/garden')).body.pets.find((x) => x.mine).id;
  }
});
after(async () => { await px?.dispose(); });

test('sau 12:00: dọn 3 cục ở Vườn Pet ⇒ +3 phân pet trong kho, GET /farm/me thấy inv.poop = 3 và today.dung = 3', async () => {
  await clean('an@x.vn', 3, OPEN + HOUR);
  assert.equal(await poopInv('an@x.vn'), 3);
  const m = (await call('an@x.vn', 'GET', '/farm/me')).body;
  assert.equal(m.inv.poop, 3); assert.equal(m.me.today.dung, 3);
});

test('sau 12:00 cộng dồn, trần 10 cục / ngày VN', async () => {
  const e = 'an@x.vn', p0 = await poopInv(e);
  await clean(e, 5, OPEN + 2 * HOUR); assert.equal(await poopInv(e) - p0, 5); // 3 + 5 = 8 cục hôm nay
  await clean(e, 5, OPEN + 3 * HOUR); assert.equal(await poopInv(e) - p0, 7); // kẹp 10 / ngày
});

test('tài khoản vào sớm (FARM_EARLY, mặc định SangLN): trước giờ mở vào được Nông Trại nhưng dọn phân KHÔNG cộng (dungOn không miễn cho người vào sớm)', async () => {
  const e = 'SangLN@x.vn';
  await clean(e, 2, OPEN - HOUR);
  assert.equal(await poopInv(e), 0);
  assert.equal((await call(e, 'GET', '/farm/me')).status, 200); // vẫn mở Nông Trại được
  await clean(e, 2, OPEN + HOUR);
  assert.equal(await poopInv(e), 2); // tới giờ mở thì cộng bình thường
});
