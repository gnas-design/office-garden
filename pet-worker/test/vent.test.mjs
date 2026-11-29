// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Van xả 48 giờ, phương án B: cục > 48 giờ thật tự tiêu.
// GET /garden chỉ lọc (0 dòng ghi D1); lần ghi kế của pet (act) lưu luôn danh sách đã xả trong batch sẵn có; không điểm / 🪷 / ledger / Lao công;
// need của đống thối tính lại trên các cục còn lại.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart, vnDay } from '../src/time.js';
import { advance, VENT_MS, needOf } from '../src/rules.js';

const SECRET = 'test-secret-0123456789abcdef', HOUR = 3_600_000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * HOUR + mm * 60_000; // 2026-11-02 là thứ Hai
let px, env, aidN = 0, W = { q: 0, write: 0, read: 0 };
const aid = () => `vt-${++aidN}-xxxxxxxx`;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
const now = () => Number(env.PET_FAKE_NOW);
async function call(email, method, path, body) {
  const iat = Math.floor(now() / 1000);
  const t = await sign('v1.', { e: email, n: email.split('@')[0], m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
// Đếm mọi câu D1 (run / all / first / batch) như scripts/measure-garden-reads.mjs.
const counted = async (fn) => { W = { q: 0, write: 0, read: 0 }; const r = await fn(); return { r, ...W }; };
const raw = () => px.env.DB;
const one = (sql, ...b) => raw().prepare(sql).bind(...b).first();
const poopsOf = async (id) => JSON.parse((await one('SELECT poops FROM pets WHERE id = ?', id)).poops);
// Đặt cục theo tuổi (giờ) cho pet, upd_at = bây giờ (advance không đẻ thêm), pet coi như đã chăm hôm nay.
const setAges = (id, ages) => {
  const ts = ages.map((h) => now() - Math.round(h * HOUR)).sort((a, b) => a - b);
  return raw().prepare("UPDATE pets SET poop = ?, poops = ?, poop_acc = 0, poop_age = 1, upd_at = ?, care_at = ?, care_day = ?, status = 'ok', ver = ver + 1 WHERE id = ?")
    .bind(ts.length, JSON.stringify(ts), now(), now(), vnDay(now()), id).run().then(() => ts);
};
let ids;

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  const r0 = px.env.DB, track = (r) => { W.q++; W.read += r?.meta?.rows_read || 0; W.write += r?.meta?.rows_written || 0; return r; };
  const wrap = (st) => new Proxy(st, { get(t, k) {
    if (k === 'bind') return (...a) => wrap(t.bind(...a));
    if (k === 'all' || k === 'run') return async (...a) => track(await t[k](...a));
    if (k === 'first') return async (...a) => { const r = await t.all(...a); track(r); return r.results?.[0] ?? null; };
    if (k === '__target') return t;
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
  } });
  const DB = new Proxy(r0, { get(t, k) {
    if (k === 'prepare') return (s) => wrap(t.prepare(s));
    if (k === 'batch') return async (list) => { const rs = await t.batch(list.map((x) => x.__target || x)); rs.forEach(track); return rs; };
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
  } });
  env = { DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await r0.prepare(s).run();
  }
  setNow(at('2026-11-02', 9));
  for (const [e, name, breed] of [['lan@x.vn', 'Mướp', 'mainecoon'], ['hung@x.vn', 'Vện', 'fold'], ['tu@x.vn', 'Bông', 'sphynx']]) {
    const r = await call(e, 'POST', '/adopt', { aid: aid(), species: 'cat', breed, name });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  const g = (await call('lan@x.vn', 'GET', '/garden')).body;
  ids = { lan: g.pets.find((x) => x.mine).id, hung: g.pets.find((x) => x.ownerName === 'hung').id, tu: g.pets.find((x) => x.ownerName === 'tu').id };
});
after(async () => { await px?.dispose(); });

test('rules: cục 47 giờ còn, 49 giờ tự tiêu; đi một lần hay nhiều chặng ra cùng số; xả hết thì poop_age = 0', () => {
  const t = at('2026-11-07', 12), p = { id: 'v1', species: 'cat', no: 80, sach: 80, vui: 80, than: 50, poop: 2, poops: [t - 49 * HOUR, t - 47 * HOUR], poop_acc: 0, poop_age: 30, upd_at: t - 1, care_at: t, care_day: vnDay(t), status: 'ok' };
  const a = advance(p, t);
  assert.deepEqual(a.poops, [t - 47 * HOUR]); assert.equal(a.poop, 1);
  const b = advance(p, t + 2 * HOUR); // 47 giờ → 49 giờ: tự tiêu; thứ Bảy 0,5 cục / giờ nên có thể có cục mới
  assert.ok(!b.poops.includes(t - 47 * HOUR)); assert.ok(b.poops.every((x) => t + 2 * HOUR - x <= VENT_MS));
  const c = advance(advance(advance(p, t + 30 * 60_000), t + HOUR + 7), t + 2 * HOUR);
  assert.deepEqual(c.poops, b.poops); assert.ok(Math.abs(c.sach - b.sach) < 1e-6 && Math.abs(c.poop_acc - b.poop_acc) < 1e-9);
  const z = advance({ ...p, poops: [t - 50 * HOUR, t - 49 * HOUR] }, t);
  assert.equal(z.poop, 0); assert.equal(z.poop_age, 0);
  // Pet bỏ ~2 tháng: vẫn ị tiếp theo nhịp (không "sạch mãi"), không cục nào > 48 giờ
  const old = advance({ ...p, poop: 0, poops: [], upd_at: at('2026-11-02', 9) }, at('2026-12-30', 12));
  assert.ok(old.poop > 0 && old.poops.every((x) => at('2026-12-30', 12) - x <= VENT_MS));
});

test('GET /garden lọc cục > 48 giờ, không ghi D1; lần ghi kế (act) xoá thật cùng batch, không điểm / ledger / Lao công', async (t) => {
  setNow(at('2026-11-05', 10));
  await call('tu@x.vn', 'GET', '/garden'); // lần đọc đầu ngày (seen_at, trao danh hiệu) tách khỏi phép đo
  const ts = await setAges(ids.lan, [49, 47, 10, 1]);
  const g = await counted(() => call('tu@x.vn', 'GET', '/garden'));
  const pet = g.r.body.pets.find((x) => x.id === ids.lan);
  assert.deepEqual(pet.poopT, ts.slice(1)); assert.equal(pet.poop, 3); // 47 giờ còn, 49 giờ không
  assert.equal(g.write, 0, 'GET /garden không ghi dòng D1 nào');
  assert.deepEqual(await poopsOf(ids.lan), ts, 'D1 vẫn còn cục 49 giờ sau khi đọc');
  t.diagnostic(`GET /garden (có cục bị lọc): ${g.q} câu, đọc ${g.read} dòng, ghi ${g.write} dòng`);

  // Đối chứng: lô act y hệt trên pet không có cục quá hạn (cùng số dòng ghi)
  await setAges(ids.hung, [47, 10, 1]);
  const ref = await counted(() => call('tu@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'clean', pet: ids.hung, dt: 0, ts: [now() - HOUR] }] }));
  assert.equal(ref.r.body.results[0].ok, true, JSON.stringify(ref.r.body));
  setNow(now() + 60_000); await setAges(ids.lan, [49, 47, 10, 1]);
  const c0 = (await one('SELECT COALESCE(SUM(n), 0) AS n FROM clean_stats WHERE email = ?', 'tu@x.vn')).n;
  const led0 = (await one('SELECT COUNT(*) AS k, COALESCE(SUM(amount), 0) AS s FROM ledger')).k;
  const fresh = (await poopsOf(ids.lan)).at(-1);
  const a = await counted(() => call('tu@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'clean', pet: ids.lan, dt: 0, ts: [fresh] }] }));
  assert.equal(a.r.body.results[0].ok, true, JSON.stringify(a.r.body)); assert.equal(a.r.body.results[0].n, 1); // chỉ cục 1 giờ được tính dọn
  const left = await poopsOf(ids.lan);
  assert.equal(left.length, 2); assert.ok(left.every((x) => now() - x <= VENT_MS), 'cục 49 giờ đã bị xoá thật trong D1');
  assert.equal((await one('SELECT poop FROM pets WHERE id = ?', ids.lan)).poop, 2);
  assert.equal((await one('SELECT COALESCE(SUM(n), 0) AS n FROM clean_stats WHERE email = ?', 'tu@x.vn')).n, c0 + 1, 'Lao công chỉ +1 (cục dọn), cục xả không tính');
  assert.equal((await one('SELECT COUNT(*) AS k FROM ledger')).k - led0, ref.r.body.results[0].cc ? 1 : 0, 'không thêm dòng ledger nào cho cục bị xả');
  assert.equal(a.q, ref.q, 'cùng số câu D1 với lô không có cục quá hạn');
  assert.ok(a.write <= ref.write, 'không thêm dòng ghi D1 so với lô không có cục quá hạn'); // ref ghi clean_stats lần đầu trong ngày (INSERT), lô sau là UPDATE
  t.diagnostic(`act clean (pet không có cục quá hạn): ${ref.q} câu, ghi ${ref.write} dòng; act clean (pet có cục 49 giờ): ${a.q} câu, ghi ${a.write} dòng`);
});

test('đống thối: cục > 48 giờ không tính vào need; trận dọn chung chia theo need còn lại; pile trỏ cục đã xả là "done"', async () => {
  setNow(at('2026-11-06', 10));
  for (const e of ['lan@x.vn', 'hung@x.vn', 'tu@x.vn']) await call(e, 'GET', '/garden');
  const ts = await setAges(ids.tu, [49, 5, 1]); // 49 giờ (👥 3 nếu còn) + 5 giờ (👥 2) + 1 giờ (lẻ)
  assert.equal(needOf(now() - ts[0]), 3); assert.equal(needOf(now() - ts[1]), 2);
  const g = (await call('lan@x.vn', 'GET', '/garden')).body, pet = g.pets.find((x) => x.id === ids.tu);
  assert.deepEqual(pet.poopT, ts.slice(1));
  const stale = await call('lan@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: ids.tu, pile: ts[0], dt: 0, taps: 10, ms: 3000 }] });
  assert.equal(stale.body.results[0].why, 'done'); // đống cũ (mốc cục đã xả) không còn
  setNow(now() + 60_000);
  const led0 = (await one("SELECT COALESCE(SUM(amount), 0) AS s FROM ledger WHERE kind = 'pile'")).s;
  const p1 = await call('lan@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: ids.tu, pile: pet.poopT[0], dt: 0, taps: 12, ms: 3000 }] });
  assert.equal(p1.body.results[0].need, 2); assert.equal(p1.body.results[0].wait, true); // 👥 2, không phải 👥 3
  const p2 = await call('hung@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: ids.tu, pile: pet.poopT[0], dt: 0, taps: 8, ms: 3000 }] });
  assert.equal(p2.body.results[0].cleared, true, JSON.stringify(p2.body.results)); assert.equal(p2.body.results[0].removed, 1); // chỉ cục 5 giờ, cục 49 giờ không tính
  assert.deepEqual(p2.body.pet.poopT, [ts[2]]); // còn cục 1 giờ
  assert.deepEqual(await poopsOf(ids.tu), [ts[2]]);
  assert.equal((await one("SELECT COALESCE(SUM(amount), 0) AS s FROM ledger WHERE kind = 'pile'")).s - led0, 2); // đám 👥 2 có 1 cục × 2 🪷 (theo số cục), không tính cục 49 giờ đã xả
});
