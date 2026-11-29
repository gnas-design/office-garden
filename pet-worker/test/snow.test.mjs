// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ⛄ Ném Tuyết bước 2: vé relay ký + POST /snow/freeze (🪷), GET /snow/me, POST /admin/snow-cfg (backend 8e; nghiệm thu 9.9).
// Worker trên D1 local (getPlatformProxy: workerd + SQLite thật). SNOW_SECRET ở đây là secret GIẢ chỉ dùng cho test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { _test as snowTest } from '../src/snow.js';
import { signSnow, verifySnow, snowNonce } from '../src/snowTicket.js';
import { sign } from '../src/token.js';
import { dayStart } from '../src/time.js';
import { TESTERS } from '../src/testers.js';

const SECRET = 'test-secret-0123456789abcdef', SNOW = 'snow-test-secret-khong-phai-that', H = 3_600_000, M = 60_000, S = 1000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * H + mm * M;
let px, env;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
const now = () => Number(env.PET_FAKE_NOW);
const tick = (ms = 11 * S) => setNow(now() + ms);
const nameOf = (email) => email.split('@')[0];
async function call(email, method, path, body, { a = 0, m = 1 } = {}) {
  const iat = Math.floor(now() / 1000), t = await sign('v1.', { e: email, n: nameOf(email), m, a, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const tk = (by, to, o = {}) => signSnow({ by: nameOf(by), to: nameOf(to), at: o.at ?? now(), nonce: o.nonce ?? snowNonce() }, o.secret ?? SNOW);
const freeze = async (by, to, o = {}) => call(by, 'POST', '/snow/freeze', { tk: await tk(by, to, o) }, o);
const q1 = (sql, ...b) => env.DB.prepare(sql).bind(...b).first();
const qa = async (sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results;
const bal = async (email) => (await q1('SELECT balance FROM players WHERE email = ?', email))?.balance ?? null;
const rows = (email) => qa("SELECT kind, amount, ref, note FROM ledger WHERE email = ? AND kind LIKE 'snow%' ORDER BY id", email);

const A = 'tu@x.vn', B = 'nhi@x.vn', C = 'bin@x.vn', D = 'an@x.vn', E = 'binh@x.vn', F = 'cuong@x.vn', G = 'dung@x.vn', OUT = 'ngoai@x.vn', T = [...TESTERS][0];
const TEAM = [A, B, C, D, E, F, G, T, 'p1@x.vn', 'p2@x.vn', 'p3@x.vn', 'p4@x.vn', 'p5@x.vn', 'p6@x.vn', 'p7@x.vn', 'p8@x.vn', 'p9@x.vn', 'p10@x.vn', 'p11@x.vn', 'tr1@x.vn', 'tr2@x.vn'];
before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  for (const f of ['0001_init.sql', '0002_species.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await env.DB.prepare(s).run();
  }
  setNow(at('2026-11-16', 12, 5)); // thứ Hai, trong khung 12:00–13:30
  snowTest.reset();
  for (const e of [...TEAM, OUT]) await env.DB.prepare('INSERT INTO players (email, name, seen_at, created_at) VALUES (?, ?, ?, ?)').bind(e, nameOf(e), now(), now()).run();
  await env.DB.prepare("UPDATE players SET name = 'trung' WHERE email IN ('tr1@x.vn', 'tr2@x.vn')").run(); // hai người cùng tên (N4)
  await env.DB.prepare("INSERT INTO kv (k, v) VALUES ('roster', ?)").bind(JSON.stringify({ emails: TEAM, iat: 1 })).run();
});
after(async () => { await px?.dispose(); });

test('chưa đặt SNOW_SECRET: tắt thưởng an toàn (409 tat, không ghi), /snow/me reward false', async () => {
  const r = await freeze(A, B);
  assert.equal(r.status, 409); assert.equal(r.body.error, 'tat');
  assert.equal((await rows(A)).length, 0);
  const me = await call(A, 'GET', '/snow/me');
  assert.equal(me.status, 200); assert.equal(me.body.reward, false); assert.equal(me.body.open, true); assert.equal(me.body.season, true);
  assert.deepEqual(me.body.cfg, { on: 1, lotus: 3, day: 10, pair: 2, slots: [[720, 810], [1050, 1170]] });
  env.SNOW_SECRET = SNOW;
  const rl = await call(A, 'GET', '/snow/me'); assert.equal(rl.status, 429); assert.equal(rl.body.error, 'rate'); // ≤ 1 lần / 10 s / email
  tick(10 * S); assert.equal((await call(A, 'GET', '/snow/me')).body.reward, true);
  assert.equal((await call('moi@x.vn', 'GET', '/snow/me')).status, 200); // người chưa có ví: tạo dòng players để tra tên được
  assert.equal((await q1("SELECT name FROM players WHERE email = 'moi@x.vn'")).name, 'moi');
});

test('vé đúng: +3 🪷 đúng một lần; ref <băm>:<ngày>:1 + nonce, không email; /wallet không có email người khác, không có dòng snow_tk', async () => {
  tick(); const b0 = await bal(A), nonce = snowNonce();
  const r = await freeze(A, B, { nonce });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual({ ok: r.body.ok, lotus: r.body.lotus, n: r.body.n, day: r.body.day, cap: r.body.cap, to: r.body.to }, { ok: true, lotus: 3, n: 1, day: 10, cap: false, to: 'nhi' });
  assert.equal(await bal(A), b0 + 3);
  const rs = await rows(A);
  assert.equal(rs.length, 2);
  assert.match(rs[0].ref, /^[0-9a-f]{12}:2026-11-16:1$/); assert.equal(rs[0].amount, 3); assert.equal(rs[0].kind, 'snow_freeze');
  assert.equal(rs[1].kind, 'snow_tk'); assert.equal(rs[1].ref, nonce); assert.equal(rs[1].amount, 0);
  for (const x of rs) { assert.ok(!String(x.ref).includes('@')); assert.ok(!String(x.note ?? '').includes('@')); }
  const w = await call(A, 'GET', '/wallet');
  assert.ok(!JSON.stringify(w.body).includes('@'), 'không email trong /wallet');
  assert.ok(w.body.rows.every((x) => x.kind !== 'snow_tk'));
  // vé dùng lại ⇒ da-tinh, không cộng
  tick(); const again = await call(A, 'POST', '/snow/freeze', { tk: await tk(A, B, { nonce, at: now() - 11 * S }) });
  assert.equal(again.body.error, 'da-tinh'); assert.equal(await bal(A), b0 + 3);
  const me = await call(A, 'GET', '/snow/me'); assert.equal(me.body.n, 1); assert.deepEqual(me.body.top, { name: 'tu', n: 1 });
});

test('bảo mật: không vé / vé sai chữ ký / vé quá 2 phút / vé của người khác / vé sửa đều bị từ chối, không ghi', async () => {
  tick(); const n0 = (await rows(C)).length;
  assert.equal((await call(C, 'POST', '/snow/freeze', {})).body.error, 'bad');
  assert.equal((await call(C, 'POST', '/snow/freeze', { target: 'nhi' })).body.error, 'bad'); // không nhận target từ máy người chơi
  assert.equal((await freeze(C, B, { secret: 'secret-sai' })).body.error, 've-sai');
  assert.equal((await freeze(C, B, { at: now() - 2 * M - S })).body.error, 've-sai');
  assert.equal((await call(C, 'POST', '/snow/freeze', { tk: await tk(A, B) })).body.error, 've-nguoi-khac'); // vé của tu, bin gửi
  const good = await tk(C, B), parts = good.split('.'); // sửa phần thân (đổi người bị) mà giữ chữ ký
  const body = JSON.parse(Buffer.from(parts[1], 'base64url').toString()); body.to = 'an';
  assert.equal((await call(C, 'POST', '/snow/freeze', { tk: `sn1.${Buffer.from(JSON.stringify(body)).toString('base64url')}.${parts[2]}` })).body.error, 've-sai');
  assert.equal((await freeze(C, C)).body.error, 'bad');
  assert.ok(await verifySnow(good, SNOW, now())); assert.equal(await verifySnow(good, SNOW, now() + 3 * M), null);
  assert.equal((await rows(C)).length, n0);
});

test('trần cặp 2 lần / ngày, ≤ 1 lần / 10 s, trần ngày 10 (lần 11: het-ngay cap)', async () => {
  tick(); const b0 = await bal(C);
  assert.equal((await freeze(C, D)).status, 200);
  tick(5 * S); assert.equal((await freeze(C, E)).body.error, 'cham'); // < 10 s
  tick(); assert.equal((await freeze(C, D)).status, 200);
  tick(); const r3 = await freeze(C, D); assert.equal(r3.body.error, 'het-cap'); assert.equal(r3.body.to, 'an'); // lần 3 cùng người: 0 🪷
  for (const to of [E, E, F, F, G, G, B, B]) { tick(); const r = await freeze(C, to); assert.equal(r.status, 200, JSON.stringify(r.body)); }
  const last = await call(C, 'GET', '/snow/me'); assert.equal(last.body.n, 10);
  tick(); const r11 = await freeze(C, 'p1@x.vn'); assert.equal(r11.body.error, 'het-ngay'); assert.equal(r11.body.cap, true);
  assert.equal(await bal(C), b0 + 30);
  const refs = (await rows(C)).filter((x) => x.kind === 'snow_freeze').map((x) => Number(x.ref.split(':')[2]));
  assert.deepEqual(refs, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  // sang ngày VN mới: tính lại từ 1
  setNow(at('2026-11-17', 12, 10)); assert.equal((await freeze(C, D)).body.n, 1);
  setNow(at('2026-11-16', 12, 30));
});

test('đã 9 lần trong ngày, 2 request song song (vé khác nhau, người bị khác nhau): đúng 1 thành công', async () => {
  const X = 'p2@x.vn', targets = ['p3@x.vn', 'p3@x.vn', 'p4@x.vn', 'p4@x.vn', 'p5@x.vn', 'p5@x.vn', 'p6@x.vn', 'p6@x.vn', 'p7@x.vn'];
  for (const to of targets) { tick(); assert.equal((await freeze(X, to)).status, 200); }
  tick(); const b0 = await bal(X);
  const [r1, r2] = await Promise.all([freeze(X, 'p8@x.vn'), freeze(X, 'p9@x.vn')]);
  const ok = [r1, r2].filter((r) => r.status === 200);
  assert.equal(ok.length, 1, JSON.stringify([r1.body, r2.body]));
  assert.ok(['het-ngay', 'cham', 'busy'].includes([r1, r2].find((r) => r.status !== 200).body.error));
  assert.equal(await bal(X), b0 + 3);
  assert.equal((await rows(X)).filter((x) => x.kind === 'snow_freeze').length, 10);
});

test('N4 / N5: tên trùng ⇒ ten-mo-ho; không rõ ⇒ khong-ro; người bị / người ném là tài khoản thử ⇒ 0 🪷; ngoài team ⇒ member', async () => {
  const X = 'p10@x.vn'; tick(); const b0 = await bal(X);
  assert.equal((await call(X, 'POST', '/snow/freeze', { tk: await signSnow({ by: 'p10', to: 'trung', at: now(), nonce: snowNonce() }, SNOW) })).body.error, 'ten-mo-ho');
  assert.equal((await call(X, 'POST', '/snow/freeze', { tk: await signSnow({ by: 'p10', to: 'khongai', at: now(), nonce: snowNonce() }, SNOW) })).body.error, 'khong-ro');
  assert.equal((await freeze(X, T)).body.error, 'test');
  assert.equal((await freeze(T, X)).body.error, 'test');
  assert.equal((await freeze(X, OUT)).body.error, 'member');
  assert.equal((await freeze(X, B, { m: 0 })).body.error, 'member'); // người ném không phải thành viên
  assert.equal(await bal(X), b0); assert.equal((await rows(X)).length, 0);
});

test('ngoài khung giờ / ngoài mùa / admin tắt ⇒ ngoai-gio; cài đặt admin kẹp (N8), chỉ admin', async () => {
  const X = 'p11@x.vn';
  setNow(at('2026-11-16', 10, 0)); assert.equal((await freeze(X, B)).body.error, 'ngoai-gio');
  assert.equal((await call(X, 'GET', '/snow/me')).body.open, false);
  setNow(at('2027-01-05', 12, 10)); assert.equal((await freeze(X, B)).body.error, 'ngoai-gio');
  assert.equal((await call(X, 'GET', '/snow/me')).body.season, false);
  setNow(at('2026-11-16', 12, 40));
  assert.equal((await call(X, 'POST', '/admin/snow-cfg', { cfg: { lotus: 5 } })).status, 403);
  let r = await call(X, 'POST', '/admin/snow-cfg', { cfg: { on: 1, lotus: 99, day: 50, pair: 9, slots: [[600, 660], [-5, 2000], 'x'] } }, { a: 1 });
  assert.deepEqual(r.body.cfg, { on: 1, lotus: 3, day: 10, pair: 2, slots: [[600, 660]] }); // số ngoài 0–10 / 0–20 / 0–3 về mặc định, khung sai bị bỏ
  assert.equal((await freeze(X, B)).body.error, 'ngoai-gio'); // 12:40 ngoài khung 10:00–11:00 mới
  r = await call(X, 'POST', '/admin/snow-cfg', { cfg: { on: 1, lotus: 5, day: 1, pair: 1, slots: [[720, 810]] } }, { a: 1 });
  const b0 = await bal(X), ok = await freeze(X, B); assert.equal(ok.body.lotus, 5); assert.equal(ok.body.cap, true); assert.equal(await bal(X), b0 + 5);
  await call(X, 'POST', '/admin/snow-cfg', { cfg: { on: 0 } }, { a: 1 });
  tick(); assert.equal((await freeze(X, D)).body.error, 'ngoai-gio');
  await call(X, 'POST', '/admin/snow-cfg', { cfg: {} }, { a: 1 }); // về mặc định
  assert.deepEqual((await call(X, 'GET', '/snow/me')).body.cfg.slots, [[720, 810], [1050, 1170]]);
});
