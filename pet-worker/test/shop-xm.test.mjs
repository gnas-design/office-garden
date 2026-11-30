// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Cửa hàng Noel: 20 bộ trang phục 'xm-…' (POST /shop, src/shop.js; brief) trên D1 local như api.test.mjs. Đồng hồ giả bằng PET_FAKE_NOW (PET_AUD = pet-dev).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart } from '../src/time.js';
import { XM_ITEMS, XM_AVATAR, XM_SEASON, xmOpen, hwOpen, itemOpen, SHOP, OUTFIT_IDS } from '../src/shop.js';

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
const aid = () => `xmas-${++n}-xxxxxxxx`;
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


test('dữ liệu: 25 bộ, id duy nhất, giá theo bảng thiết kế, slot avatar, không trùng mùa khác', () => {
  assert.equal(Object.keys(XM_ITEMS).length, 25);
  assert.equal(OUTFIT_IDS.length, 25);
  const want = { aolen: 0, khansoc: 100, pyjama: 100, aophao: 100, hopxuong: 100, yeutinh: 160, banhgung: 160, hopqua: 160, caythong: 240, tuanloc: 240, onggia: 360, bagia: 360, vaynoel: 240, damnhung: 240, congchua: 360, thienthan: 240, mangto: 160, truotbang: 160, vestdo: 160, daxam: 160, haugai: 1500, hoangtu: 360, thiensu: 240, truotnam: 160, vestnhung: 240 };
  assert.deepEqual(Object.fromEntries(Object.entries(XM_ITEMS).map(([k, x]) => [k, x.price])), want);
  for (const [k, x] of Object.entries(XM_AVATAR)) { assert.match(k, /^xm-[a-z]+$/); assert.equal(x.slot, 'avatar'); assert.equal(SHOP[k], x); }
  assert.equal(Object.values(want).reduce((a, b) => a + b, 0), 6300); // 21 bộ 5.300 + 4 bộ nam bản đôi 1.000
  assert.deepEqual(XM_SEASON, { from: '11-14', to: '12-31' });
  // suất: 12 / 8 / 6 / 4 / 1, bộ miễn phí không giới hạn, tổng 147 + 24 (4 bộ nam bản đôi) = 171
  const capOf = { 0: null, 100: 12, 160: 8, 240: 6, 360: 4 };
  for (const [k, x] of Object.entries(XM_ITEMS)) assert.equal(x.cap, k === 'haugai' ? 1 : capOf[x.price], k);
  assert.equal(XM_ITEMS.aolen.cap, null);
  assert.equal(Object.values(XM_ITEMS).reduce((a, x) => a + (x.cap || 0), 0), 171);
  assert.equal(Object.values(XM_ITEMS).reduce((a, x) => a + (x.cap || 0) * x.price, 0), 32380); // 26.780 (thiết kế 8c) + 5.600 của 4 bộ nam
});

test('mùa Noel: 14/11 00:00 → 31/12 23:59 giờ VN; kiểm theo tiền tố id', () => {
  assert.equal(xmOpen(at('2026-11-13', 23, 59)), false);
  assert.equal(xmOpen(at('2026-11-14', 0)), true);
  assert.equal(xmOpen(at('2026-12-31', 23, 59)), true);
  assert.equal(xmOpen(at('2027-01-01', 0)), false);
  assert.equal(itemOpen('xm-onggia', at('2026-12-01', 9)), true);
  assert.equal(itemOpen('hw-pumpkin', at('2026-12-01', 9)), false); // hết Halloween vẫn chặn hw
  assert.equal(itemOpen('hw:pumpkin', at('2026-10-31', 9)), true);
  assert.equal(itemOpen('xm-onggia', at('2026-10-31', 9)), false);
  assert.equal(itemOpen('la-gi', at('2026-12-01', 9)), false);
  assert.equal(hwOpen(at('2026-12-01', 9)), false);
});

test('trước mùa: xm-* bị chặn het-mua, xmShop false', async () => {
  setNow(at('2026-11-10', 9));
  assert.equal((await shop('an@x.vn', { op: 'buy', item: 'xm-aolen', aid: aid() })).body.error, 'het-mua');
  assert.equal((await shop('an@x.vn', { op: 'buy', item: 'xm-onggia', aid: aid() })).body.error, 'het-mua');
  const me = (await call('an@x.vn', 'GET', '/garden')).body.me;
  assert.equal(me.xmShop, false); assert.equal(me.hwShop, false);
});

test('body sai → 400: id lạ, wear món người cho pet', async () => {
  setNow(at('2026-11-20', 9));
  const pet = await myPet('an@x.vn');
  for (const b of [
    { op: 'buy', item: 'xm-khong-co', aid: aid() },
    { op: 'buy', item: 'xm-', aid: aid() },
    { op: 'buy', item: '__proto__', aid: aid() },
    { op: 'buy', item: 'xm:onggia', aid: aid() }, // không có bản pet
    { op: 'wear', item: 'xm-onggia', pet: pet.id, aid: aid() },
  ]) assert.equal((await shop('an@x.vn', b)).status, 400, JSON.stringify(b));
});

test('trong mùa: mua đủ 4 mức giá + bộ 0 🪷; trùng → da-co; thiếu tiền → money; dup aid; ghi D1', async () => {
  setNow(at('2026-11-20', 9));
  assert.equal((await call('an@x.vn', 'GET', '/garden')).body.me.xmShop, true);
  // bộ 1 giá 0: 1 câu ghi kho, không đụng ví / sổ
  const f = await writes(() => shop('an@x.vn', { op: 'buy', item: 'xm-aolen', aid: aid() }));
  assert.equal(f.r.body.ok, true); assert.equal(f.r.body.balance, 1000); assert.equal(f.stmts, 1);
  assert.equal((await shop('an@x.vn', { op: 'buy', item: 'xm-aolen', aid: aid() })).body.error, 'da-co');
  let bal = 1000;
  for (const id of ['xm-khansoc', 'xm-hopqua', 'xm-caythong', 'xm-onggia']) {
    const a = aid();
    const w = await writes(() => shop('an@x.vn', { op: 'buy', item: id, aid: a }));
    bal -= XM_AVATAR[id].price;
    assert.equal(w.r.body.ok, true, id); assert.equal(w.r.body.balance, bal, id); assert.equal(w.stmts, 6, id); // ví + sổ + kho + kv xm-ban + chốt đếm + chốt ví (bộ giới hạn)
    assert.deepEqual(w.r.body.items.find((x) => x.item === id), { item: id, qty: 1, slot: 'avatar' });
    assert.equal((await shop('an@x.vn', { op: 'buy', item: id, aid: a })).body.dup, true); // gửi lại: trừ một lần
    assert.equal((await shop('an@x.vn', { op: 'buy', item: id, aid: aid() })).body.error, 'da-co');
  }
  assert.equal(bal, 1000 - 100 - 160 - 240 - 360);
  const me = (await call('an@x.vn', 'GET', '/garden')).body.me;
  assert.equal(me.balance, bal);
  assert.equal(me.items.filter((x) => x.item.startsWith('xm-')).length, 5);
  // ví 0: bộ có giá bị chặn, bộ 0 🪷 vẫn lấy được
  assert.equal((await shop('ngheo@x.vn', { op: 'buy', item: 'xm-pyjama', aid: aid() })).body.error, 'money');
  assert.equal((await shop('ngheo@x.vn', { op: 'buy', item: 'xm-aolen', aid: aid() })).body.ok, true);
  assert.equal((await call('ngheo@x.vn', 'GET', '/garden')).body.me.balance, 0);
  const led = await raw.prepare("SELECT SUM(amount) AS s, COUNT(*) AS n FROM ledger WHERE email = 'an@x.vn' AND kind = 'shop'").first();
  assert.deepEqual({ ...led }, { s: -860, n: 4 });
});

test('bộ 21 Hầu gái Noel 1.500 🪷: đủ tiền mua được (6 câu ghi), trùng da-co, thiếu tiền money', async () => {
  setNow(at('2026-11-20', 9, 30));
  assert.equal(XM_AVATAR['xm-haugai'].price, 1500);
  await raw.prepare("UPDATE players SET balance = 2000 WHERE email = 'binh@x.vn'").run(); // nạp sẵn ≥ 1500
  const w = await writes(() => shop('binh@x.vn', { op: 'buy', item: 'xm-haugai', aid: aid() }));
  assert.equal(w.r.body.ok, true); assert.equal(w.r.body.balance, 500); assert.equal(w.stmts, 6);
  assert.equal((await shop('binh@x.vn', { op: 'buy', item: 'xm-haugai', aid: aid() })).body.error, 'da-co');
  assert.equal((await shop('an@x.vn', { op: 'buy', item: 'xm-haugai', aid: aid() })).body.error, 'het-hang'); // độc bản đã bán cho binh (het-hang xét trước ví)
  assert.equal((await call('an@x.vn', 'GET', '/garden')).body.me.balance, 140);
  await raw.prepare("UPDATE players SET balance = 1000 WHERE email = 'binh@x.vn'").run(); // trả ví cho các ca sau
});

test('💞 4 bộ nam bản đôi: cùng giá / suất với bộ nữ đôi, mua được (6 câu ghi, bản số #1), trùng da-co, trước mùa het-mua', async () => {
  const PAIR = { hoangtu: 'congchua', thiensu: 'thienthan', truotnam: 'truotbang', vestnhung: 'damnhung' };
  for (const [m, f] of Object.entries(PAIR)) { assert.deepEqual(XM_ITEMS[m], XM_ITEMS[f], m); assert.equal(XM_AVATAR[`xm-${m}`].cap, XM_ITEMS[f].cap, m); assert.ok(OUTFIT_IDS.includes(`xm-${m}`), m); }
  setNow(at('2026-11-13', 23, 59));
  assert.equal((await shop('dd1@x.vn', { op: 'buy', item: 'xm-hoangtu', aid: aid() })).body.error, 'het-mua');
  setNow(at('2026-11-20', 9, 45));
  await call('dd1@x.vn', 'GET', '/garden'); await raw.prepare("UPDATE players SET balance = 1000 WHERE email = 'dd1@x.vn'").run(); // 360 + 240 + 160 + 240 = 1.000
  let bal = 1000;
  for (const m of Object.keys(PAIR)) {
    const id = `xm-${m}`, w = await writes(() => shop('dd1@x.vn', { op: 'buy', item: id, aid: aid() }));
    bal -= XM_AVATAR[id].price;
    assert.equal(w.r.body.ok, true, id); assert.equal(w.r.body.balance, bal, id); assert.equal(w.stmts, 6, id);
    assert.equal(w.r.body.ban, 1, id); assert.deepEqual(w.r.body.stock, { [id]: XM_AVATAR[id].cap - 1 }, id);
    assert.equal((await shop('dd1@x.vn', { op: 'buy', item: id, aid: aid() })).body.error, 'da-co', id);
  }
  assert.equal(bal, 0);
  const g = (await call('dd1@x.vn', 'GET', '/garden')).body.me;
  for (const m of Object.keys(PAIR)) { assert.equal(g.stock[`xm-${m}`], XM_AVATAR[`xm-${m}`].cap - 1, m); assert.equal(g.ban[`xm-${m}`], 1, m); }
  assert.equal((await shop('dd1@x.vn', { op: 'buy', item: 'xm-khansoc', aid: aid() })).body.error, 'money');
});

test('trong mùa Noel: Halloween vẫn chặn (hw-* / hw:* / candy)', async () => {
  setNow(at('2026-11-20', 10));
  const pet = await myPet('binh@x.vn');
  assert.equal((await shop('binh@x.vn', { op: 'buy', item: 'hw-pumpkin', aid: aid() })).body.error, 'het-mua');
  assert.equal((await shop('binh@x.vn', { op: 'buy', item: 'hw:pumpkin', aid: aid() })).body.error, 'het-mua');
  assert.equal((await shop('binh@x.vn', { op: 'candy', pet: pet.id, aid: aid() })).body.error, 'het-mua');
});

test('mùa Halloween: xm-* bị chặn, hw-* mua được', async () => {
  setNow(at('2027-10-31', 10));
  assert.equal((await shop('binh@x.vn', { op: 'buy', item: 'xm-vestdo', aid: aid() })).body.error, 'het-mua');
  assert.equal((await shop('binh@x.vn', { op: 'buy', item: 'hw-pumpkin', aid: aid() })).body.ok, true);
});

// ---- Giới hạn số lượng: suất, bản số, đua suất cuối, rollback, bộ miễn phí ----
const fund = async (email, bal = 1000) => { await call(email, 'GET', '/garden'); await raw.prepare('UPDATE players SET balance = ? WHERE email = ?').bind(bal, email).run(); };
const kvBan = async (item) => (await raw.prepare("SELECT k, v FROM kv WHERE k LIKE ? ORDER BY k").bind(`xm-ban:${item}:%`).all()).results;
const walletOf = async (e) => (await raw.prepare('SELECT balance FROM players WHERE email = ?').bind(e).first()).balance;

test('giới hạn: bộ 4 suất bán lần lượt, bản số 1..4 liên tục + duy nhất, người thứ 5 het-hang không mất tiền, /garden stock + ban', async () => {
  setNow(at('2026-11-21', 9));
  const us = ['c1', 'c2', 'c3', 'c4', 'c5'].map((x) => `${x}@x.vn`);
  for (const u of us) await fund(u);
  const costs = [];
  for (const [i, u] of us.slice(0, 4).entries()) {
    const w = await writes(() => shop(u, { op: 'buy', item: 'xm-congchua', aid: aid() }));
    assert.equal(w.r.body.ok, true, u); assert.equal(w.r.body.ban, i + 1); assert.deepEqual(w.r.body.stock, { 'xm-congchua': 3 - i });
    assert.equal(w.r.body.balance, 640); costs.push(w.rows);
  }
  console.log(`  [D1] mua bộ giới hạn: 6 câu ghi (mỗi lần ${costs.join('/')} dòng ghi gồm chỉ mục), +1 câu đọc COUNT`);
  const ban = await kvBan('xm-congchua');
  assert.deepEqual(ban.map((r) => r.k), [1, 2, 3, 4].map((n) => `xm-ban:xm-congchua:${n}`)); assert.deepEqual(ban.map((r) => r.v), us.slice(0, 4));
  const led0 = (await raw.prepare("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'shop'").first()).n;
  const r5 = await shop(us[4], { op: 'buy', item: 'xm-congchua', aid: aid() });
  assert.equal(r5.status, 409); assert.equal(r5.body.error, 'het-hang');
  assert.equal(await walletOf(us[4]), 1000);
  assert.equal((await raw.prepare("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'shop'").first()).n, led0);
  assert.equal((await raw.prepare("SELECT COUNT(*) AS n FROM items WHERE email = ? AND item = 'xm-congchua'").bind(us[4]).first()).n, 0);
  const g = (await call(us[1], 'GET', '/garden')).body.me;
  assert.equal(g.stock['xm-congchua'], 0); assert.equal(g.stock['xm-onggia'] < 4, true); assert.equal('xm-aolen' in g.stock, false);
  assert.equal(g.ban['xm-congchua'], 2);
  assert.deepEqual((await call(us[4], 'GET', '/garden')).body.me.ban, {});
  const st = await writes(() => call(us[4], 'GET', '/garden')); // cache 30 s: /garden thứ hai cùng giờ không thêm câu GROUP BY (chỉ đếm câu ghi: 0 ghi)
  assert.equal(st.stmts, 0);
});

test('giới hạn: hai người đua suất cuối cùng một lúc → đúng 1 thành công, người kia het-hang và còn nguyên ví', async () => {
  setNow(at('2026-11-21', 10));
  const us = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'].map((x) => `${x}@x.vn`);
  for (const u of us) await fund(u);
  for (const u of us.slice(0, 5)) assert.equal((await shop(u, { op: 'buy', item: 'xm-vaynoel', aid: aid() })).body.ok, true); // 5 / 6 suất
  const [a, b] = await Promise.all([shop(us[5], { op: 'buy', item: 'xm-vaynoel', aid: aid() }), shop(us[6], { op: 'buy', item: 'xm-vaynoel', aid: aid() })]);
  const oks = [a, b].filter((x) => x.body.ok), no = [a, b].filter((x) => !x.body.ok);
  assert.equal(oks.length, 1); assert.equal(no.length, 1); assert.equal(no[0].body.error, 'het-hang');
  assert.equal(oks[0].body.ban, 6);
  const loser = no[0] === a ? us[5] : us[6]; assert.equal(await walletOf(loser), 1000);
  assert.equal((await raw.prepare("SELECT COUNT(*) AS n FROM items WHERE item = 'xm-vaynoel'").first()).n, 6);
  assert.deepEqual((await kvBan('xm-vaynoel')).map((r) => r.k), [1, 2, 3, 4, 5, 6].map((n) => `xm-ban:xm-vaynoel:${n}`));
});

test('giới hạn: đua nhiều người cùng lúc không bao giờ bán quá suất, bản số không trùng', async () => {
  setNow(at('2026-11-21', 11));
  const us = Array.from({ length: 6 }, (_, i) => `e${i}@x.vn`);
  for (const u of us) await fund(u);
  const rs = await Promise.all(us.map((u) => shop(u, { op: 'buy', item: 'xm-onggia', aid: aid() })));
  const sold = (await raw.prepare("SELECT COUNT(*) AS n FROM items WHERE item = 'xm-onggia'").first()).n;
  assert.ok(sold <= 4, `đã bán ${sold} / 4`);
  const bans = (await kvBan('xm-onggia')).map((r) => r.k);
  assert.equal(new Set(bans).size, bans.length); assert.equal(bans.length, sold);
  for (const [i, r] of rs.entries()) assert.ok(r.body.ok || ['het-hang', 'busy'].includes(r.body.error), r.body.error); // busy chỉ khi tranh chấp, vẫn không mất tiền
  for (const [i, r] of rs.entries()) assert.equal(await walletOf(us[i]), r.body.ok ? 640 : 1000);
});

test('giới hạn: ghi kv xm-ban lỗi (trùng khoá) → cả batch quay lui: không trừ ví, không có món, không sổ', async () => {
  setNow(at('2026-11-21', 12));
  const u = 'f1@x.vn'; await fund(u);
  await raw.prepare("INSERT INTO kv (k, v) VALUES ('xm-ban:xm-thienthan:1', 'ma@x.vn')").run(); // bản #1 bị chiếm ngầm (giả lập tranh số)
  const led0 = (await raw.prepare("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'shop'").first()).n;
  const r = await shop(u, { op: 'buy', item: 'xm-thienthan', aid: aid() });
  assert.equal(r.status, 409); assert.ok(['busy', 'het-hang'].includes(r.body.error), r.body.error);
  assert.equal(await walletOf(u), 1000);
  assert.equal((await raw.prepare("SELECT COUNT(*) AS n FROM items WHERE email = ? AND item = 'xm-thienthan'").bind(u).first()).n, 0);
  assert.equal((await raw.prepare("SELECT COUNT(*) AS n FROM ledger WHERE kind = 'shop'").first()).n, led0);
  await raw.prepare("DELETE FROM kv WHERE k = 'xm-ban:xm-thienthan:1'").run();
  assert.equal((await shop(u, { op: 'buy', item: 'xm-thienthan', aid: aid() })).body.ban, 1); // gỡ rồi mua được, bản #1
});

test('giới hạn: bộ miễn phí không cap (không kv xm-ban), trùng vẫn da-co; Halloween không ghi xm-ban', async () => {
  setNow(at('2026-11-21', 13));
  for (const u of ['g1@x.vn', 'g2@x.vn', 'g3@x.vn', 'g4@x.vn', 'g5@x.vn', 'g6@x.vn', 'g7@x.vn', 'g8@x.vn', 'g9@x.vn', 'g10@x.vn', 'g11@x.vn', 'g12@x.vn', 'g13@x.vn']) { await fund(u, 0); const r = await shop(u, { op: 'buy', item: 'xm-aolen', aid: aid() }); assert.equal(r.body.ok, true, u); assert.equal(r.body.ban, undefined); assert.equal(r.body.stock, undefined); }
  assert.equal((await kvBan('xm-aolen')).length, 0);
  assert.equal((await shop('g1@x.vn', { op: 'buy', item: 'xm-aolen', aid: aid() })).body.error, 'da-co');
  assert.equal((await raw.prepare("SELECT COUNT(*) AS n FROM kv WHERE k LIKE 'xm-ban:hw%'").first()).n, 0);
});

test('giới hạn: ban chỉ ở /garden đầy đủ (không ở nhánh same), truy vấn theo khoá chính, khoá kv tiền tố lạ không lẫn', async () => {
  setNow(at('2026-11-21', 14));
  const u = 'h1@x.vn'; await fund(u);
  const mine = (await shop(u, { op: 'buy', item: 'xm-khansoc', aid: aid() })).body.ban; assert.ok(mine >= 1);
  for (const [k, v] of [['XM-BAN:xm-pyjama:1', u], ['xm-ban', u], ['xm-bao:xm-pyjama:2', u], ['xm-ban;x', u]]) await raw.prepare('INSERT INTO kv (k, v) VALUES (?, ?)').bind(k, v).run(); // cạnh biên của khoảng khoá
  const full = (await call(u, 'GET', '/garden')).body;
  assert.deepEqual(full.me.ban, { 'xm-khansoc': mine });
  const same = (await call(u, 'GET', `/garden?v=${full.v}`)).body;
  assert.equal(same.same, true); assert.equal('ban' in same.me, false); assert.ok(same.me.stock);
  const plan = (await raw.prepare("EXPLAIN QUERY PLAN SELECT k FROM kv WHERE k >= 'xm-ban:' AND k < 'xm-ban;' AND v = ?").bind(u).all()).results.map((r) => r.detail).join(' ');
  assert.match(plan, /SEARCH/); assert.doesNotMatch(plan, /SCAN/);
});

test('hết mùa (01/01): xm-* bị chặn, xmShop false, kho vẫn còn', async () => {
  setNow(at('2027-01-01', 9));
  assert.equal((await shop('an@x.vn', { op: 'buy', item: 'xm-daxam', aid: aid() })).body.error, 'het-mua');
  const me = (await call('an@x.vn', 'GET', '/garden')).body.me;
  assert.equal(me.xmShop, false);
  assert.ok(me.items.some((x) => x.item === 'xm-onggia'));
});

