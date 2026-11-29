// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 💧🐛 Tưới giùm / bắt sâu giùm +1 🪷 mỗi lần.
// Worker trên D1 local (getPlatformProxy: workerd + SQLite thật). Kiểm: chỉ khi khô / có sâu thật, nhiều người cùng ngày, sổ farm_aid ref UNIQUE theo mốc khô / sâu,
// Cây Công Đức bắt sâu được nhưng không tưới, van FARM_AID_DAY_MAX, ghi chen, nhiệm vụ #23, kẹp ≤ 6 luống / lần hái.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { _test as farmTest } from '../src/farm.js';
import { wFrom } from '../src/quest.js';
import { sign } from '../src/token.js';
import { dayStart, vnDay } from '../src/time.js';
import * as F from '../../src/farm/rules.js';

const SECRET = 'test-secret-0123456789abcdef', H = 3_600_000, M = 60_000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * H + mm * M;
let px, env, aidN = 0;
const aid = () => `aid-${++aidN}-xxxxxxxx`;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
const now = () => Number(env.PET_FAKE_NOW);
const tick = (ms = M) => setNow(now() + ms);
async function call(email, method, path, body, { a = 0, m = 1 } = {}) {
  const iat = Math.floor(now() / 1000), t = await sign('v1.', { e: email, n: email.split('@')[0], m, a, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const post = (email, path, body, o) => call(email, 'POST', path, { aid: aid(), ...body }, o);
const q1 = (sql, ...b) => env.DB.prepare(sql).bind(...b).first();
const qa = async (sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results;
const bal = async (email) => (await q1('SELECT balance FROM players WHERE email = ?', email))?.balance ?? null;
const bedsOf = async (email) => JSON.parse((await q1('SELECT beds FROM farm_plots WHERE email = ?', email)).beds);
const setBeds = async (email, map) => { const beds = await bedsOf(email); for (const [i, b] of Object.entries(map)) beds[i] = b; await env.DB.prepare('UPDATE farm_plots SET beds = ?, ver = ver + 1 WHERE email = ?').bind(JSON.stringify(beds), email).run(); };
const aidRows = () => qa("SELECT email, amount, ref FROM ledger WHERE kind = 'farm_aid' ORDER BY id");
// Luống đang lớn, đất khô (w trong quá khứ), không sâu (sd tìm sẵn để hôm nay không có sâu tự nhiên).
const quietSd = (c, p) => { const D = F.dayStartVN(p); for (let sd = 0; sd < 5000; sd++) { const b = { sd, p, c }; if (F.pestOnset(b, D) == null && F.pestOnset(b, D + 24 * H) == null) return sd; } return 0; };
const growing = (c, extra = {}) => { const p = now() - 2 * H; return { ...F.plantBed({ ...F.emptyBed(1), sd: quietSd(c, p) }, c, p), ...extra }; };

const A = 'chu@x.vn', B = 'ban@x.vn', C = 'ba@x.vn', D = 'khongruong@x.vn';
before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0015_farm.sql', '0016_farm_poop.sql', '0018_farm_inbox_q.sql', '0019_farm_lvg.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await env.DB.prepare(s).run();
  }
  setNow(at('2026-11-11', 9));
  farmTest.reset();
  for (const [e, n] of [[A, 1], [B, 2], [C, 3]]) { assert.equal((await post(e, '/farm/claim', { plot: n })).status, 200); tick(); }
});
after(async () => { await px?.dispose(); });

test('tưới giùm: +1 🪷 / lần khi có luống khô thật; Cây Công Đức không tính khô; nhiều người cùng ngày được, mỗi lần khô chỉ thưởng một lần', async () => {
  tick();
  await setBeds(A, { 0: growing('caibap'), 1: growing('caibap'), 2: growing('cd5') });
  const b0 = await bal(B);
  const r = await post(B, '/farm/visit', { plot: 1, do: 'water' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.watered, 2); assert.equal(r.body.lotus, 1);
  assert.equal(await bal(B), b0 + 1);
  const rows = await aidRows(); assert.equal(rows.length, 1);
  assert.equal(rows[0].email, B); assert.equal(rows[0].amount, 1); assert.match(rows[0].ref, /^1:0:\d+:0:water$/); assert.ok(!rows[0].ref.includes('@'));
  const beds = await bedsOf(A); assert.ok(beds[0].w > now() && beds[1].w > now()); assert.ok(!(beds[2].w > now())); // cây công đức không bị tưới
  // ngay sau: không còn luống khô ⇒ không ai tưới được, không 🪷
  tick(); assert.equal((await post(C, '/farm/visit', { plot: 1, do: 'water' })).body.error, 'khong-kho');
  assert.equal((await post(B, '/farm/visit', { plot: 1, do: 'water' })).body.error, 'khong-kho');
  // luống khô lại (mốc w mới trong quá khứ): người khác tưới cùng ngày vẫn được (bỏ khoá 1 người / ruộng / ngày), ref khác
  tick(); const w1 = now() - M; await setBeds(A, { 0: { ...(await bedsOf(A))[0], w: w1 } });
  const c0 = await bal(C), r2 = await post(C, '/farm/visit', { plot: 1, do: 'water' });
  assert.equal(r2.status, 200, JSON.stringify(r2.body)); assert.equal(r2.body.watered, 1); assert.equal(await bal(C), c0 + 1);
  const rows2 = await aidRows(); assert.equal(rows2.length, 2); assert.equal(rows2[1].ref.endsWith(`:${w1}:water`), true);
  // B tưới lại cùng ruộng lần khô sau: vẫn +1 (không trần), nhưng #23 đếm ruộng không trùng
  tick(); await setBeds(A, { 1: { ...(await bedsOf(A))[1], w: now() - M } });
  assert.equal((await post(B, '/farm/visit', { plot: 1, do: 'water' })).body.lotus, 1);
  const fu = await q1('SELECT helps FROM farm_users WHERE email = ?', B), h = JSON.parse(fu.helps);
  assert.deepEqual(h.water, [1]); assert.equal(h.waterN, 2); assert.equal(h.aidLotus, 2);
  assert.equal(wFrom({ fu }, vnDay(now())).have[23], 1); // nhiệm vụ #23 "Tưới hộ 1 ruộng" vẫn đúng
  const me = await call(B, 'GET', '/farm/me'); assert.equal(me.body.me.today.water, 1); assert.equal(me.body.me.today.waterN, 2); assert.equal(me.body.me.today.aidMax, 0);
  const ib = await call(A, 'GET', '/farm/me'); assert.equal(ib.body.inbox[0].kind, 'water'); assert.equal(ib.body.inbox[0].n, 1);
});

test('tưới giùm: ruộng chỉ có Cây Công Đức ⇒ khong-kho (không tưới được, 0 🪷)', async () => {
  tick(); await setBeds(C, { 0: growing('cd5') });
  const b0 = await bal(B);
  assert.equal((await post(B, '/farm/visit', { plot: 3, do: 'water' })).body.error, 'khong-kho');
  assert.equal(await bal(B), b0);
});

test('bắt sâu giùm: mọi luống có sâu (cả Cây Công Đức) một lần bấm, +1 🪷; hết sâu ⇒ khong-sau; hộp tin chủ kind bug, crop cd', async () => {
  tick(); const t = now();
  await setBeds(A, { 0: growing('caibap', { gb: t - H, w: t + 10 * H }), 1: growing('caibap', { w: t + 10 * H }), 2: growing('cd5', { gb: t - H }) });
  const n0 = (await aidRows()).length, b0 = await bal(C);
  const r = await post(C, '/farm/visit', { plot: 1, do: 'bug' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.bugs, 2); assert.equal(r.body.merit, true); assert.equal(r.body.lotus, 1);
  assert.equal(await bal(C), b0 + 1);
  const rows = await aidRows(); assert.equal(rows.length, n0 + 1); assert.equal(rows.at(-1).ref, `1:0:${(await bedsOf(A))[0].p}:${t - H}:bug`);
  const beds = await bedsOf(A); assert.ok(!beds[0].gb && !beds[2].gb); assert.equal(beds[0].gc, t); assert.equal(beds[2].gc, t);
  const ib = await call(A, 'GET', '/farm/me'); assert.equal(ib.body.inbox[0].kind, 'bug'); assert.equal(ib.body.inbox[0].n, 2); assert.equal(ib.body.inbox[0].crop, 'cd');
  tick(); assert.equal((await post(B, '/farm/visit', { plot: 1, do: 'bug' })).body.error, 'khong-sau');
  // chỉ Cây Công Đức có sâu: bắt được, crop cd
  tick(); await setBeds(A, { 2: { ...(await bedsOf(A))[2], gb: now() - M } });
  const r2 = await post(B, '/farm/visit', { plot: 1, do: 'bug' }); assert.equal(r2.body.bugs, 1); assert.equal(r2.body.merit, true); assert.equal(r2.body.lotus, 1);
  const h = JSON.parse((await q1('SELECT helps FROM farm_users WHERE email = ?', B)).helps); assert.equal(h.bugs, 1);
});

test('bắt sâu giùm: chặn ruộng mình, người không có ruộng, ngoài team, tài khoản thử, ruộng trống; do sai 400', async () => {
  tick(); await setBeds(A, { 0: growing('caibap', { gb: now() - H }) });
  assert.equal((await post(A, '/farm/visit', { plot: 1, do: 'bug' })).body.error, 'ruong-minh');
  assert.equal((await post(D, '/farm/visit', { plot: 1, do: 'bug' })).body.error, 'chua-co-ruong');
  assert.equal((await post('ngoai@x.vn', '/farm/visit', { plot: 1, do: 'bug' }, { m: 0 })).status, 403);
  assert.equal((await post('test@example.com', '/farm/visit', { plot: 1, do: 'bug' })).body.error, 'test');
  assert.equal((await post(B, '/farm/visit', { plot: 9, do: 'bug' })).status, 404);
  assert.equal((await post(B, '/farm/visit', { plot: 1, do: 'nhot' })).status, 400);
});

test('chống trả hai lần: ref đã có trong sổ ⇒ cả batch lùi (không bắt sâu, không cộng ví); hai người bấm cùng lúc chỉ một người +1', async () => {
  tick(); const beds = await bedsOf(A), ref = `1:0:${beds[0].p}:${beds[0].gb}:bug`;
  await env.DB.prepare("INSERT INTO ledger (email, kind, amount, ref, day, at) VALUES (?, 'farm_aid', 1, ?, ?, ?)").bind(C, ref, vnDay(now()), now()).run();
  const b0 = await bal(B), r = await post(B, '/farm/visit', { plot: 1, do: 'bug' });
  assert.equal(r.status, 409); assert.equal(await bal(B), b0); assert.ok((await bedsOf(A))[0].gb, 'sâu còn nguyên');
  await env.DB.prepare("DELETE FROM ledger WHERE ref = ? AND kind = 'farm_aid'").bind(ref).run();
  // hai người cùng lúc
  tick(); await setBeds(A, { 0: growing('caibap', { gb: now() - H }) });
  const n0 = (await aidRows()).length, sb = await bal(B), sc = await bal(C);
  const [x, y] = await Promise.all([post(B, '/farm/visit', { plot: 1, do: 'bug' }), post(C, '/farm/visit', { plot: 1, do: 'bug' })]);
  assert.equal([x, y].filter((q) => q.status === 200).length, 1, JSON.stringify([x.body, y.body]));
  assert.ok(['vua-co-nguoi-giup', 'khong-sau', 'busy'].includes([x, y].find((q) => q.status !== 200).body.error));
  assert.equal((await aidRows()).length, n0 + 1); assert.equal((await bal(B)) + (await bal(C)), sb + sc + 1);
});

test('van FARM_AID_DAY_MAX: vượt thì vẫn giúp được nhưng 0 🪷 (không ghi sổ); 0 / sai ⇒ không giới hạn', async () => {
  tick(); await setBeds(A, { 0: growing('caibap', { gb: now() - H }) });
  env.FARM_AID_DAY_MAX = '1'; // B đã có ≥ 1 🪷 giúp hôm nay
  const n0 = (await aidRows()).length, b0 = await bal(B);
  const r = await post(B, '/farm/visit', { plot: 1, do: 'bug' });
  assert.equal(r.status, 200); assert.equal(r.body.bugs, 1); assert.equal(r.body.lotus, 0);
  assert.equal(await bal(B), b0); assert.equal((await aidRows()).length, n0); assert.ok(!(await bedsOf(A))[0].gb);
  env.FARM_AID_DAY_MAX = 'xyz'; tick(); await setBeds(A, { 0: growing('caibap', { gb: now() - H }) });
  assert.equal((await post(B, '/farm/visit', { plot: 1, do: 'bug' })).body.lotus, 1);
  delete env.FARM_AID_DAY_MAX;
});

test(': hái giùm tối đa 6 luống / lần (7 ⇒ 400)', async () => {
  tick();
  assert.equal((await post(B, '/farm/visit', { plot: 1, do: 'pick', beds: [0, 1, 2, 3, 4, 5, 6] })).status, 400);
});

test('Win thuê: 15 phút đầu bạn bè bắt sâu / tưới giùm +1 🪷 và Win không bắt lại; qua 15 phút Win đã làm ⇒ bạn bè 409', async () => {
  tick(); const setRob = (from, until, calc) => env.DB.prepare('UPDATE farm_users SET robot_from = ?, robot_until = ?, robot_calc_at = ? WHERE email = ?').bind(from, until, calc, A).run();
  const robotLogs = async () => (await qa(`SELECT other FROM farm_log WHERE email = ? AND "do" = 'robot' ORDER BY id`, A)).map((r) => JSON.parse(r.other));
  await setRob(now() - H, now() + 11 * H, now() - M);
  // 🐛 sâu nở 5 phút trước: bạn bè bắt được, +1 🪷; Win không bắt lại
  await setBeds(A, { 0: growing('caibap', { gb: now() - 5 * M, w: now() + 10 * H }), 1: F.emptyBed(1), 2: F.emptyBed(1) });
  const b0 = await bal(B), r = await post(B, '/farm/visit', { plot: 1, do: 'bug' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.lotus, 1); assert.equal(await bal(B), b0 + 1);
  const gc = (await bedsOf(A))[0].gc; assert.ok(gc > 0);
  tick(30 * M); assert.equal((await post(C, '/farm/visit', { plot: 1, do: 'bug' })).status, 409);
  assert.equal((await bedsOf(A))[0].gc, gc); // Win không bắt lại
  assert.ok(!(await robotLogs()).some((o) => o.bug > 0));
  // 🐛 sâu nở 20 phút trước: Win đã bắt (mốc sâu + 15 phút) ⇒ bạn bè 409, phần Win vẫn ghi
  tick(); await setRob(now() - H, now() + 11 * H, now() - M);
  await setBeds(A, { 0: growing('caibap', { gb: now() - 20 * M, w: now() + 10 * H }) });
  const b1 = await bal(C), r2 = await post(C, '/farm/visit', { plot: 1, do: 'bug' });
  assert.equal(r2.status, 409); assert.equal(await bal(C), b1); assert.ok(!(await bedsOf(A))[0].gb);
  assert.ok((await robotLogs()).some((o) => o.bug === 1));
  // 💧 đất khô 5 phút: tưới giùm được +1 🪷 dù đang thuê Win; khô 20 phút: Win đã tưới ⇒ khong-kho
  tick(); await setRob(now() - H, now() + 11 * H, now() - M);
  await setBeds(A, { 0: growing('caibap', { w: now() - 5 * M }) });
  const b2 = await bal(B), r3 = await post(B, '/farm/visit', { plot: 1, do: 'water' });
  assert.equal(r3.status, 200, JSON.stringify(r3.body)); assert.equal(r3.body.lotus, 1); assert.equal(await bal(B), b2 + 1);
  tick(); await setRob(now() - H, now() + 11 * H, now() - M);
  await setBeds(A, { 0: growing('caibap', { w: now() - 20 * M }) });
  const r4 = await post(C, '/farm/visit', { plot: 1, do: 'water' });
  assert.equal(r4.status, 409); assert.equal(r4.body.error, 'khong-kho'); assert.ok((await bedsOf(A))[0].w > now());
  await setRob(0, 0, 0);
});
