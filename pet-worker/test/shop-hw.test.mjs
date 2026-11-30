// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Cửa hàng Halloween (POST /shop, src/shop.js) trên D1 local như api.test.mjs. Đồng hồ giả bằng PET_FAKE_NOW (PET_AUD = pet-dev).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart } from '../src/time.js';
import { HW_PET, HW_AVATAR, hwOpen } from '../src/shop.js';

const SECRET = 'test-secret-0123456789abcdef', HOUR = 3_600_000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * HOUR + mm * 60_000;
let px, env, raw;
// Đếm câu ghi: mỗi câu trong db.batch + mỗi .run(); rows = rows_written của D1 (gồm chỉ mục).
const W = { stmts: 0, rows: 0 };
const wrap = (st) => new Proxy(st, { get(t, k) {
  if (k === 'bind') return (...a) => wrap(t.bind(...a));
  if (k === 'run') return async (...a) => { const r = await t.run(...a); W.stmts++; W.rows += r?.meta?.rows_written || 0; return r; };
  if (k === '__raw') return t;
  const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
} });
async function tok(email) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  return sign('v1.', { e: email, n: email.split('@')[0], m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
}
async function call(email, method, path, body) {
  const req = new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${await tok(email)}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const res = await worker.fetch(req, env);
  return { status: res.status, body: await res.json() };
}
const shop = (email, b) => call(email, 'POST', '/shop', b);
async function writes(fn) { W.stmts = 0; W.rows = 0; const r = await fn(); return { r, ...W }; }
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
let n = 0;
const aid = () => `shop-${++n}-xxxxxxxx`;
const myPet = async (email) => (await call(email, 'GET', '/garden')).body.pets.find((p) => p.mine);

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  raw = px.env.DB;
  const DB = new Proxy(raw, { get(t, k) {
    if (k === 'prepare') return (s) => wrap(t.prepare(s));
    if (k === 'batch') return async (list) => { const rs = await t.batch(list.map((x) => x.__raw || x)); W.stmts += list.length; for (const r of rs) W.rows += r?.meta?.rows_written || 0; return rs; };
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
  } });
  env = { DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await raw.prepare(s).run();
  }
  // Ba người có pet (kiểu không có đồ mặc định), hai người có ví 1000 🪷, 'ngheo' ví 0.
  setNow(at('2026-10-29', 8));
  for (const [e, name] of [['an@x.vn', 'Bí'], ['binh@x.vn', 'Ma'], ['ngheo@x.vn', 'Nghèo']]) {
    assert.equal((await call(e, 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'sphynx', name })).status, 200);
  }
  setNow(at('2026-10-29', 12)); // cho ăn một lần để qua luật 24 giờ (không lên bảng)
  for (const e of ['an@x.vn', 'binh@x.vn', 'ngheo@x.vn']) {
    const p = (await call(e, 'GET', '/garden')).body.pets.find((x) => x.mine);
    assert.equal((await call(e, 'POST', '/act', { aid: aid(), acts: [{ t: 'feed', pet: p.id, dt: 0 }] })).body.results[0].ok, true);
  }
  await raw.prepare("UPDATE players SET balance = CASE WHEN email = 'ngheo@x.vn' THEN 0 ELSE 1000 END").run();
});
after(async () => { await px?.dispose(); });

test('mùa: 30/10 00:00 → 02/11 23:59:59 giờ VN', () => {
  assert.equal(hwOpen(at('2026-10-29', 23, 59)), false);
  assert.equal(hwOpen(at('2026-10-30', 0)), true);
  assert.equal(hwOpen(at('2026-11-02', 23, 59)), true);
  assert.equal(hwOpen(at('2026-11-03', 0)), false);
  assert.equal(hwOpen(at('2027-10-31', 12)), true); // năm theo now
});

test('ngoài mùa: buy / candy bị chặn, viewMe.hwShop false', async () => {
  setNow(at('2026-10-29', 9));
  const pet = await myPet('an@x.vn');
  assert.deepEqual((await shop('an@x.vn', { op: 'buy', item: 'hw:pumpkin', aid: aid() })).body, { error: 'het-mua' });
  assert.equal((await shop('an@x.vn', { op: 'buy', item: 'hw-pumpkin', aid: aid() })).body.error, 'het-mua');
  assert.equal((await shop('an@x.vn', { op: 'candy', pet: pet.id, aid: aid() })).body.error, 'het-mua');
  assert.equal((await call('an@x.vn', 'GET', '/garden')).body.me.hwShop, false);
});

test('body sai → 400, không 500', async () => {
  setNow(at('2026-10-30', 9));
  const pet = await myPet('an@x.vn');
  for (const b of [
    { op: 'buy', item: 'hw:pumpkin' }, // thiếu aid
    { op: 'xoa', item: 'hw:pumpkin', aid: aid() },
    { op: 'buy', item: 123, aid: aid() },
    { op: 'buy', item: 'hw:khong-co', aid: aid() },
    { op: 'buy', item: 'hw:candy', aid: aid() }, // kẹo không vào kho
    { op: 'wear', item: 'hw:pumpkin', aid: aid() }, // thiếu pet
    { op: 'wear', item: 'hw:candy', pet: pet.id, aid: aid() },
    { op: 'wear', item: 'hw-pumpkin', pet: pet.id, aid: aid() }, // món người không đội cho pet
    { op: 'unwear', pet: pet.id, slot: 'neck', aid: aid() }, // bản này chỉ head
    { op: 'candy', pet: 7, aid: aid() },
  ]) assert.equal((await shop('an@x.vn', b)).status, 400, JSON.stringify(b));
  const r = await worker.fetch(new Request('https://pet.test/shop', { method: 'POST', headers: { Authorization: `Bearer ${await tok('an@x.vn')}` }, body: 'không phải json' }), env);
  assert.equal(r.status, 400);
});

test('mua món pet: trừ ví đúng, vào kho slot head, không tự đội; lần 2 bị chặn; dup aid; ghi D1 ≤ mua đồ cũ', async () => {
  setNow(at('2026-10-30', 9));
  // nón phù thủy giá 0 (đính chính): chưa lấy thì không đội được; Lấy = 1 câu ghi kho, không đụng ví / sổ; lấy lại → da-co
  const p0 = await myPet('an@x.vn');
  assert.equal((await shop('an@x.vn', { op: 'wear', item: 'hw:witch', pet: p0.id, aid: aid() })).body.error, 'chua-co');
  const fw = await writes(() => shop('an@x.vn', { op: 'buy', item: 'hw:witch', aid: aid() }));
  assert.equal(fw.r.body.ok, true); assert.equal(fw.r.body.balance, 1000); assert.equal(fw.stmts, 1);
  assert.equal((await shop('an@x.vn', { op: 'buy', item: 'hw:witch', aid: aid() })).body.error, 'da-co');
  assert.equal((await shop('an@x.vn', { op: 'buy', item: 'hw-witch', aid: aid() })).body.ok, true); // món người là vật phẩm riêng
  assert.deepEqual((await shop('an@x.vn', { op: 'wear', item: 'hw:witch', pet: p0.id, aid: aid() })).body.look.wear, { head: 'hw:witch' });
  assert.deepEqual((await shop('an@x.vn', { op: 'unwear', pet: p0.id, aid: aid() })).body.look.wear, {});
  assert.equal((await raw.prepare("SELECT COUNT(*) AS n FROM ledger WHERE email = 'an@x.vn' AND kind = 'shop'").first()).n, 0);
  const a = aid();
  const w = await writes(() => shop('an@x.vn', { op: 'buy', item: 'hw:pumpkin', aid: a }));
  assert.equal(w.r.body.ok, true); assert.equal(w.r.body.balance, 1000 - HW_PET['hw:pumpkin'].price);
  assert.deepEqual(w.r.body.items.find((x) => x.item === 'hw:pumpkin'), { item: 'hw:pumpkin', qty: 1, slot: 'head' });
  console.log(`# ghi D1 mua món hw: ${w.stmts} câu, ${w.rows} rows_written`);
  assert.equal(w.stmts, 4); // updPlayer (2 câu: UPDATE + guard) + ledger + items: bằng mua đồ cũ (/buy)
  // gửi lại cùng aid: dup, ví trừ một lần
  assert.deepEqual((await shop('an@x.vn', { op: 'buy', item: 'hw:pumpkin', aid: a })).body.dup, true);
  assert.equal((await shop('an@x.vn', { op: 'buy', item: 'hw:pumpkin', aid: aid() })).body.error, 'da-co');
  const g = (await call('an@x.vn', 'GET', '/garden')).body;
  assert.equal(g.me.balance, 940);
  assert.deepEqual(g.pets.find((p) => p.mine).look.wear, {}); // mua không tự đội
  assert.equal(g.me.hwShop, true);
  const led = await raw.prepare("SELECT amount, ref FROM ledger WHERE email = 'an@x.vn' AND kind = 'shop'").all();
  assert.deepEqual(led.results, [{ amount: -60, ref: `an@x.vn:${a}` }]);
});

test('mua món người (slot avatar): OK, lần 2 bị chặn, thiếu tiền bị chặn, có trong viewMe.items', async () => {
  setNow(at('2026-10-30', 10));
  const r = await shop('binh@x.vn', { op: 'buy', item: 'hw-buffalo', aid: aid() });
  assert.equal(r.body.ok, true); assert.equal(r.body.balance, 1000 - HW_AVATAR['hw-buffalo'].price);
  assert.equal((await shop('binh@x.vn', { op: 'buy', item: 'hw-buffalo', aid: aid() })).body.error, 'da-co');
  assert.equal((await shop('ngheo@x.vn', { op: 'buy', item: 'hw-pumpkin', aid: aid() })).body.error, 'money');
  const me = (await call('binh@x.vn', 'GET', '/garden')).body.me;
  assert.deepEqual(me.items.find((x) => x.item === 'hw-buffalo'), { item: 'hw-buffalo', qty: 1, slot: 'avatar' });
  assert.equal(me.balance, 1000 - HW_AVATAR['hw-buffalo'].price);
});

test('ví không đủ bị từ chối, ví không đổi', async () => {
  setNow(at('2026-10-30', 10));
  assert.equal((await shop('ngheo@x.vn', { op: 'buy', item: 'hw:buffalo', aid: aid() })).body.error, 'money');
  assert.equal((await call('ngheo@x.vn', 'GET', '/garden')).body.me.balance, 0);
});

test('wear / unwear: món đã có OK (3 câu ghi), lặp lại không ghi; chưa có / pet người khác bị chặn; người khác thấy look.wear', async () => {
  setNow(at('2026-10-30', 11));
  const pet = await myPet('an@x.vn'), other = await myPet('binh@x.vn');
  assert.equal((await shop('an@x.vn', { op: 'wear', item: 'hw:mouse', pet: pet.id, aid: aid() })).body.error, 'chua-co');
  assert.equal((await shop('binh@x.vn', { op: 'wear', item: 'hw:pumpkin', pet: pet.id, aid: aid() })).body.error, 'not-mine');
  assert.equal((await shop('an@x.vn', { op: 'wear', item: 'hw:pumpkin', pet: other.id, aid: aid() })).body.error, 'not-mine');
  const v0 = (await call('binh@x.vn', 'GET', '/garden')).body.v;
  const w = await writes(() => shop('an@x.vn', { op: 'wear', item: 'hw:pumpkin', pet: pet.id, aid: aid() }));
  assert.equal(w.r.body.ok, true); assert.deepEqual(w.r.body.look.wear, { head: 'hw:pumpkin' });
  console.log(`# ghi D1 wear: ${w.stmts} câu, ${w.rows} rows_written`);
  assert.equal(w.stmts, 3); // UPDATE pets.look + guard + bump ver.garden
  const again = await writes(() => shop('an@x.vn', { op: 'wear', item: 'hw:pumpkin', pet: pet.id, aid: aid() }));
  assert.equal(again.r.body.unchanged, true); assert.equal(again.stmts, 0);
  // người khác: /garden?v= cũ không còn same, thấy mũ
  const g = (await call('binh@x.vn', 'GET', `/garden?v=${v0}`)).body;
  assert.notEqual(g.same, true);
  assert.deepEqual(g.pets.find((p) => p.id === pet.id).look.wear, { head: 'hw:pumpkin' });
  // tháo
  const u = await shop('an@x.vn', { op: 'unwear', pet: pet.id, aid: aid() });
  assert.deepEqual(u.body.look.wear, {});
  const u2 = await writes(() => shop('an@x.vn', { op: 'unwear', pet: pet.id, aid: aid() }));
  assert.equal(u2.r.body.unchanged, true); assert.equal(u2.stmts, 0);
  assert.equal((await call('an@x.vn', 'GET', '/garden')).body.me.balance, 940); // đội / tháo không tốn 🪷
});

test('kẹo: Vui +6, 2 lần / pet / ngày, lần 3 bị chặn, Vui kẹp 100, ngày mới reset, không là chăm; dup aid trừ một lần', async () => {
  setNow(at('2026-10-30', 17));
  const p0 = await myPet('binh@x.vn');
  const a = aid();
  const c1 = await writes(() => shop('binh@x.vn', { op: 'candy', pet: p0.id, aid: a }));
  assert.equal(c1.r.body.ok, true); const b0 = 1000 - HW_AVATAR['hw-buffalo'].price;
  assert.equal(c1.r.body.balance, b0 - 40); assert.equal(c1.r.body.left, 1);
  assert.equal(c1.r.body.vui, Math.min(100, Math.round((p0.vui + 6) * 10) / 10));
  console.log(`# ghi D1 kẹo: ${c1.stmts} câu, ${c1.rows} rows_written`);
  assert.equal((await shop('binh@x.vn', { op: 'candy', pet: p0.id, aid: a })).body.dup, true);
  const c2 = await shop('binh@x.vn', { op: 'candy', pet: p0.id, aid: aid() });
  assert.equal(c2.body.left, 0); assert.equal(c2.body.balance, b0 - 80);
  assert.equal((await shop('binh@x.vn', { op: 'candy', pet: p0.id, aid: aid() })).body.error, 'cap');
  assert.equal((await shop('binh@x.vn', { op: 'candy', pet: p0.id, aid: a })).body.dup, true); // gửi lại sau khi chạm trần: vẫn dup
  assert.equal((await shop('an@x.vn', { op: 'candy', pet: p0.id, aid: aid() })).body.error, 'not-mine');
  const p1 = await myPet('binh@x.vn');
  assert.equal(p1.play.candy, 2); assert.equal(p1.play.snack, 0); // không ăn hạn 3 snack
  const row = await raw.prepare('SELECT care_at FROM pets WHERE id = ?').bind(p0.id).first();
  assert.ok(row.care_at < at('2026-10-30', 17)); // không gọi care()
  // ngày mới: reset; Vui kẹp 100 (thứ Bảy không giảm Vui, ép Vui 98)
  setNow(at('2026-10-31', 9));
  await raw.prepare('UPDATE pets SET vui = 98, upd_at = ? WHERE id = ?').bind(at('2026-10-31', 9), p0.id).run();
  const c3 = await shop('binh@x.vn', { op: 'candy', pet: p0.id, aid: aid() });
  assert.equal(c3.body.ok, true); assert.equal(c3.body.vui, 100); assert.equal(c3.body.left, 1);
});

test('sau mùa: buy / candy bị chặn, wear / unwear món đã mua vẫn được', async () => {
  setNow(at('2026-11-03', 9));
  const pet = await myPet('an@x.vn');
  assert.equal((await shop('an@x.vn', { op: 'buy', item: 'hw:mouse', aid: aid() })).body.error, 'het-mua');
  assert.equal((await shop('an@x.vn', { op: 'candy', pet: pet.id, aid: aid() })).body.error, 'het-mua');
  const w = await shop('an@x.vn', { op: 'wear', item: 'hw:pumpkin', pet: pet.id, aid: aid() });
  assert.equal(w.body.ok, true); assert.deepEqual(w.body.look.wear, { head: 'hw:pumpkin' });
  assert.deepEqual((await shop('an@x.vn', { op: 'unwear', pet: pet.id, aid: aid() })).body.look.wear, {});
  assert.equal((await call('an@x.vn', 'GET', '/garden')).body.me.hwShop, false);
});
