// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ✨ Aura pet thường (POST /shop, src/shop.js AU_ITEMS) trên D1 local như shop-xm.test.mjs.
// Kiểm: bán quanh năm, ① Mầm 'au:mam' nhận miễn phí (không trừ ví, không sổ), mua lần lượt (thu-tu), người mua au:lap trước 05/11 vẫn giữ, trùng da-co, thiếu tiền money, dup aid, ghi D1; đeo / đổi màu / tháo (slot aura + auraC); 🦇 Píp ô 21 mua / đeo theo bậc như pet thường, không nhận màu.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart } from '../src/time.js';
import { AU_ITEMS, AU_COLORS, SHOP, SLOTS, itemOpen } from '../src/shop.js';

const SECRET = 'test-secret-0123456789abcdef', HOUR = 3_600_000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * HOUR + mm * 60_000;
let px, env, raw;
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
const aid = () => `aura-${++n}-xxxxxxxx`;
const myPet = async (email) => (await call(email, 'GET', '/garden')).body.pets.find((p) => p.mine);
const bal = async (email) => (await call(email, 'GET', '/garden')).body.me.balance;

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  raw = px.env.DB;
  const DB = new Proxy(raw, { get(t, k) {
    if (k === 'prepare') return (s) => wrap(t.prepare(s));
    if (k === 'batch') return async (list) => { const rs = await t.batch(list.map((x) => x.__raw || x)); W.stmts += list.length; for (const r of rs) W.rows += r?.meta?.rows_written || 0; return rs; };
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
  } });
  env = { DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0006_bat.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await raw.prepare(s).run();
  }
  setNow(at('2026-11-04', 8));
  for (const [e, name] of [['an@x.vn', 'Bông'], ['binh@x.vn', 'Mực']]) {
    assert.equal((await call(e, 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'sphynx', name })).status, 200);
  }
  await call('nopet@x.vn', 'GET', '/garden'); // người chưa nuôi pet (có hàng players)
  await call('pip@x.vn', 'GET', '/garden');
  // 🦇 Píp ô 21 (species bat) của pip@: chèn thẳng như lúc nở (egg.js newPet), players.pet_id trỏ tới
  const t = at('2026-11-04', 8);
  await raw.prepare(`INSERT INTO pets (id, owner, owner_name, species, breed, name, name_lc, plot, no, sach, vui, than, upd_at, care_at, care_day, look, created_at)
    VALUES ('pip1', 'pip@x.vn', 'pip', 'bat', 'bip', 'Píp', 'píp', 21, 100, 100, 100, 0, ?, ?, '2026-11-04', '{"wear":{}}', ?)`).bind(t, t, t).run();
  await raw.prepare("UPDATE players SET pet_id = 'pip1' WHERE email = 'pip@x.vn'").run();
  await raw.prepare("UPDATE players SET balance = CASE email WHEN 'an@x.vn' THEN 2000 WHEN 'binh@x.vn' THEN 449 WHEN 'nopet@x.vn' THEN 200 ELSE 500 END").run();
});
after(async () => { await px?.dispose(); });

test('dữ liệu: 5 món au:, giá 0 / 150 / 300 / 550 / 1.000 (cả bộ 2.000), mỗi món cần món bậc ngay dưới, slot aura', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(AU_ITEMS).map(([k, x]) => [k, [x.price, x.tier, x.need ?? null, x.slot]])), {
    'au:mam': [0, 1, null, 'aura'], 'au:lap': [150, 2, 'au:mam', 'aura'], 'au:ruc': [300, 3, 'au:lap', 'aura'], 'au:huyen': [550, 4, 'au:ruc', 'aura'], 'au:than': [1000, 5, 'au:huyen', 'aura'],
  });
  assert.equal(Object.values(AU_ITEMS).reduce((a, x) => a + x.price, 0), 2000);
  for (const k of Object.keys(AU_ITEMS)) assert.equal(SHOP[k], AU_ITEMS[k]);
  assert.ok(SLOTS.includes('aura') && SLOTS.includes('head'));
  assert.equal(AU_COLORS, 6);
});

test('bán quanh năm: au: luôn mở (ngoài mùa Halloween / Noel)', () => {
  for (const d of ['2026-01-15', '2026-07-01', '2026-11-04', '2026-12-31', '2027-03-03']) assert.equal(itemOpen('au:than', at(d, 9)), true, d);
  assert.equal(itemOpen('au:khongco', at('2026-11-04', 9)), true); // tiền tố mở, nhưng id lạ bị chặn 400 ở /shop (không có trong SHOP)
});

test('body sai → 400: id lạ, au: trống, slot lạ', async () => {
  setNow(at('2026-11-04', 9));
  const pet = await myPet('an@x.vn');
  for (const b of [
    { op: 'buy', item: 'au:khongco', aid: aid() },
    { op: 'buy', item: 'au:', aid: aid() },
    { op: 'buy', item: '__proto__', aid: aid() },
    { op: 'unwear', pet: pet.id, slot: 'hao-quang', aid: aid() },
  ]) assert.equal((await shop('an@x.vn', b)).status, 400, JSON.stringify(b));
});

test('mua nhảy bậc bị chặn thu-tu (ví không đổi); nhận ① Mầm miễn phí; mua lần lượt 2 → 3 → 4 → 5 trừ đúng ví; trùng da-co; dup aid trừ một lần', async () => {
  setNow(at('2026-11-04', 10));
  for (const id of ['au:lap', 'au:ruc', 'au:huyen', 'au:than']) {
    const r = await shop('an@x.vn', { op: 'buy', item: id, aid: aid() });
    assert.equal(r.status, 409, id); assert.equal(r.body.error, 'thu-tu', id);
  }
  assert.equal(await bal('an@x.vn'), 2000);
  { // ① Mầm: giá 0, chỉ ghi kho (1 lệnh, không ví / sổ), lấy lại → da-co
    const w = await writes(() => shop('an@x.vn', { op: 'buy', item: 'au:mam', aid: aid() }));
    assert.equal(w.r.body.ok, true); assert.equal(w.r.body.balance, 2000); assert.equal(w.stmts, 1);
    assert.equal((await shop('an@x.vn', { op: 'buy', item: 'au:mam', aid: aid() })).body.error, 'da-co');
    assert.equal((await shop('an@x.vn', { op: 'buy', item: 'au:ruc', aid: aid() })).body.error, 'thu-tu');
  }
  let b = 2000;
  for (const [id, next] of [['au:lap', 'au:huyen'], ['au:ruc', 'au:than'], ['au:huyen', null], ['au:than', null]]) {
    const a = aid(), w = await writes(() => shop('an@x.vn', { op: 'buy', item: id, aid: a }));
    b -= AU_ITEMS[id].price;
    assert.equal(w.r.body.ok, true, id); assert.equal(w.r.body.balance, b, id);
    assert.equal(w.stmts, 4, id); // ví + chốt ví + sổ + kho (không bảng mới)
    assert.deepEqual(w.r.body.items.find((x) => x.item === id), { item: id, qty: 1, slot: 'aura' });
    assert.equal((await shop('an@x.vn', { op: 'buy', item: id, aid: a })).body.dup, true, id); // gửi lại cùng aid
    assert.equal((await shop('an@x.vn', { op: 'buy', item: id, aid: aid() })).body.error, 'da-co', id);
    if (next) assert.equal((await shop('an@x.vn', { op: 'buy', item: next, aid: aid() })).body.error, 'thu-tu', `${next} sau ${id}`); // vẫn chưa nhảy 2 bậc được
  }
  assert.equal(b, 0);
  assert.equal(await bal('an@x.vn'), 0);
  const led = await raw.prepare("SELECT SUM(amount) AS s, COUNT(*) AS n FROM ledger WHERE email = 'an@x.vn' AND kind = 'shop'").first();
  assert.deepEqual({ ...led }, { s: -2000, n: 4 });
  const me = (await call('an@x.vn', 'GET', '/garden')).body.me;
  assert.deepEqual(me.items.filter((x) => x.slot === 'aura').map((x) => x.item).sort(), ['au:huyen', 'au:lap', 'au:mam', 'au:ruc', 'au:than']);
});

test('① Mầm nhận được cả khi ví 0 🪷; đeo Mầm (màu) / người khác thấy; pet chưa nhận thì look.wear trống (không aura)', async () => {
  setNow(at('2026-11-04', 10, 30));
  await raw.prepare("UPDATE players SET balance = 0 WHERE email = 'nopet@x.vn'").run();
  assert.equal((await shop('nopet@x.vn', { op: 'buy', item: 'au:mam', aid: aid() })).body.ok, true);
  assert.equal(await bal('nopet@x.vn'), 0);
  await raw.prepare("UPDATE players SET balance = 200 WHERE email = 'nopet@x.vn'").run();
  assert.deepEqual((await myPet('binh@x.vn')).look.wear ?? {}, {}); // chưa nhận: không aura
  const pet = await myPet('an@x.vn');
  assert.deepEqual((await shop('an@x.vn', { op: 'wear', item: 'au:mam', pet: pet.id, color: 3, aid: aid() })).body.look.wear, { aura: 'au:mam', auraC: 3 });
  const g = (await call('binh@x.vn', 'GET', '/garden')).body;
  assert.deepEqual(g.pets.find((p) => p.id === pet.id).look.wear, { aura: 'au:mam', auraC: 3 });
  await shop('an@x.vn', { op: 'unwear', pet: pet.id, slot: 'aura', aid: aid() });
});

test('người đã mua au:lap trước 05/11 (kho chưa có au:mam): vẫn giữ au:lap (đeo không kiểm need), mua tiếp au:ruc, nhận au:mam riêng', async () => {
  setNow(at('2026-11-04', 10, 45));
  await call('cu@x.vn', 'GET', '/garden');
  await raw.prepare("UPDATE players SET balance = 300 WHERE email = 'cu@x.vn'").run();
  await raw.prepare("INSERT INTO items (email, item, qty, slot) VALUES ('cu@x.vn', 'au:lap', 1, 'aura')").run();
  assert.equal((await shop('cu@x.vn', { op: 'buy', item: 'au:ruc', aid: aid() })).body.ok, true);
  assert.equal(await bal('cu@x.vn'), 0);
  assert.equal((await shop('cu@x.vn', { op: 'buy', item: 'au:mam', aid: aid() })).body.ok, true);
  const me = (await call('cu@x.vn', 'GET', '/garden')).body.me;
  assert.deepEqual(me.items.filter((x) => x.slot === 'aura').map((x) => x.item).sort(), ['au:lap', 'au:mam', 'au:ruc']);
});

test('thiếu tiền → money (ví không đổi); thu-tu được báo trước money', async () => {
  setNow(at('2026-11-04', 11));
  assert.equal((await shop('binh@x.vn', { op: 'buy', item: 'au:than', aid: aid() })).body.error, 'thu-tu');
  assert.equal((await shop('binh@x.vn', { op: 'buy', item: 'au:mam', aid: aid() })).body.ok, true); // miễn phí
  assert.equal((await shop('binh@x.vn', { op: 'buy', item: 'au:lap', aid: aid() })).body.ok, true); // 449 → 299
  const r = await shop('binh@x.vn', { op: 'buy', item: 'au:ruc', aid: aid() }); // 300 > 299
  assert.equal(r.status, 409); assert.equal(r.body.error, 'money');
  assert.equal(await bal('binh@x.vn'), 299);
});

test('chưa nuôi pet vẫn mua được (đeo khi có pet)', async () => {
  setNow(at('2026-11-04', 11, 30));
  const r = await shop('nopet@x.vn', { op: 'buy', item: 'au:lap', aid: aid() }); // đã nhận Mầm ở test trên
  assert.equal(r.body.ok, true); assert.equal(r.body.balance, 50);
});

test('đeo / đổi màu / tháo: slot aura + auraC 0–5; cùng món cùng màu không ghi; màu lạ bỏ; chưa có chua-co; người khác thấy', async () => {
  setNow(at('2026-11-04', 12));
  const pet = await myPet('an@x.vn'), other = await myPet('binh@x.vn');
  assert.equal((await shop('binh@x.vn', { op: 'wear', item: 'au:than', pet: other.id, aid: aid() })).body.error, 'chua-co');
  assert.equal((await shop('binh@x.vn', { op: 'wear', item: 'au:lap', pet: pet.id, aid: aid() })).body.error, 'not-mine');
  const v0 = (await call('binh@x.vn', 'GET', '/garden')).body.v;
  const w = await writes(() => shop('an@x.vn', { op: 'wear', item: 'au:huyen', pet: pet.id, color: 4, aid: aid() }));
  assert.equal(w.r.body.ok, true); assert.deepEqual(w.r.body.look.wear, { aura: 'au:huyen', auraC: 4 });
  assert.equal(w.stmts, 3); // UPDATE pets.look + guard + bump (như mũ)
  const same = await writes(() => shop('an@x.vn', { op: 'wear', item: 'au:huyen', pet: pet.id, color: 4, aid: aid() }));
  assert.equal(same.r.body.unchanged, true); assert.equal(same.stmts, 0);
  // đổi màu = wear lại cùng món
  assert.deepEqual((await shop('an@x.vn', { op: 'wear', item: 'au:huyen', pet: pet.id, color: 0, aid: aid() })).body.look.wear, { aura: 'au:huyen', auraC: 0 });
  // màu ngoài khoảng / sai kiểu: bỏ auraC (màu theo kiểu pet)
  for (const c of [6, -1, 2.5, '3', null]) {
    await shop('an@x.vn', { op: 'wear', item: 'au:huyen', pet: pet.id, color: 1, aid: aid() });
    assert.deepEqual((await shop('an@x.vn', { op: 'wear', item: 'au:huyen', pet: pet.id, color: c, aid: aid() })).body.look.wear, { aura: 'au:huyen' }, String(c));
  }
  // đổi bậc (giữ mũ nếu có): đeo bậc 5 màu 2
  await shop('an@x.vn', { op: 'wear', item: 'au:than', pet: pet.id, color: 2, aid: aid() });
  const g = (await call('binh@x.vn', 'GET', `/garden?v=${v0}`)).body;
  assert.notEqual(g.same, true);
  assert.deepEqual(g.pets.find((p) => p.id === pet.id).look.wear, { aura: 'au:than', auraC: 2 }); // người khác thấy ở /garden kế
  // tháo: bỏ cả màu; tháo lại không ghi; mũ (head) không bị đụng
  const u = await shop('an@x.vn', { op: 'unwear', pet: pet.id, slot: 'aura', aid: aid() });
  assert.deepEqual(u.body.look.wear, {});
  const u2 = await writes(() => shop('an@x.vn', { op: 'unwear', pet: pet.id, slot: 'aura', aid: aid() }));
  assert.equal(u2.r.body.unchanged, true); assert.equal(u2.stmts, 0);
  assert.equal(await bal('an@x.vn'), 0); // đeo / đổi màu / tháo không tốn 🪷
});

test('unwear không slot vẫn là mũ (head): aura giữ nguyên', async () => {
  setNow(at('2026-11-04', 13));
  const pet = await myPet('an@x.vn');
  await shop('an@x.vn', { op: 'wear', item: 'au:lap', pet: pet.id, aid: aid() });
  const r = await shop('an@x.vn', { op: 'unwear', pet: pet.id, aid: aid() });
  assert.equal(r.body.unchanged, true);
  assert.deepEqual((await myPet('an@x.vn')).look.wear, { aura: 'au:lap' });
});

test('🦇 Píp ô 21 (species bat) mua / đeo aura theo bậc như pet thường: chưa có thì chua-co, thứ tự, giá, không nhận màu', async () => {
  setNow(at('2026-11-04', 14));
  const look = async () => (await call('binh@x.vn', 'GET', '/garden')).body.pets.find((p) => p.id === 'pip1')?.look?.wear;
  assert.deepEqual(await look(), {}); // Píp hiện có: không món aura nào = chưa đeo (client vẽ quầng nhỏ)
  // chưa có món: không đeo được
  let r = await shop('pip@x.vn', { op: 'wear', item: 'au:mam', pet: 'pip1', aid: aid() });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'chua-co');
  // mua nhảy bậc: thu-tu, ví giữ nguyên
  for (const id of ['au:lap', 'au:ruc', 'au:huyen', 'au:than']) assert.equal((await shop('pip@x.vn', { op: 'buy', item: id, aid: aid() })).body.error, 'thu-tu', id);
  assert.equal(await bal('pip@x.vn'), 500);
  // ① Mầm miễn phí → đeo cho Píp; màu gửi kèm bị bỏ (tím riêng)
  assert.equal((await shop('pip@x.vn', { op: 'buy', item: 'au:mam', aid: aid() })).body.ok, true);
  r = await shop('pip@x.vn', { op: 'wear', item: 'au:mam', pet: 'pip1', color: 3, aid: aid() });
  assert.equal(r.body.ok, true); assert.deepEqual(r.body.look.wear, { aura: 'au:mam' });
  assert.equal((await writes(() => shop('pip@x.vn', { op: 'wear', item: 'au:mam', pet: 'pip1', color: 4, aid: aid() }))).r.body.unchanged, true); // cùng món, màu bị bỏ → không ghi
  // ② đeo trước khi mua: chua-co; mua 150 rồi đeo
  assert.equal((await shop('pip@x.vn', { op: 'wear', item: 'au:lap', pet: 'pip1', aid: aid() })).body.error, 'chua-co');
  assert.equal((await shop('pip@x.vn', { op: 'buy', item: 'au:lap', aid: aid() })).body.balance, 350);
  assert.deepEqual((await shop('pip@x.vn', { op: 'wear', item: 'au:lap', pet: 'pip1', aid: aid() })).body.look.wear, { aura: 'au:lap' });
  assert.equal((await shop('pip@x.vn', { op: 'buy', item: 'au:huyen', aid: aid() })).body.error, 'thu-tu');
  assert.equal((await shop('pip@x.vn', { op: 'buy', item: 'au:ruc', aid: aid() })).body.balance, 50);
  assert.equal((await shop('pip@x.vn', { op: 'buy', item: 'au:huyen', aid: aid() })).body.error, 'money'); // 550 > 50
  assert.equal(await bal('pip@x.vn'), 50);
  assert.deepEqual((await shop('pip@x.vn', { op: 'wear', item: 'au:ruc', pet: 'pip1', aid: aid() })).body.look.wear, { aura: 'au:ruc' });
  assert.deepEqual(await look(), { aura: 'au:ruc' }); // người khác thấy bậc Píp ở /garden kế
  // tháo: về chưa đeo
  assert.deepEqual((await shop('pip@x.vn', { op: 'unwear', pet: 'pip1', slot: 'aura', aid: aid() })).body.look.wear, {});
  // người khác không đeo được cho Píp
  await shop('an@x.vn', { op: 'buy', item: 'au:mam', aid: aid() }).catch(() => {});
  assert.equal((await shop('an@x.vn', { op: 'wear', item: 'au:mam', pet: 'pip1', aid: aid() })).status, 403);
});
