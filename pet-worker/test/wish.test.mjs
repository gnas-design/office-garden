// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎐 Bảng Nguyện Vọng (src/wish.js): POST /wish, GET /wishes, GET /admin/wishes, POST /admin/wish-del trên D1 local (getPlatformProxy: workerd + SQLite thật).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { _test as wishTest, cleanWish, wishProblem, WISH } from '../src/wish.js';
import { sign } from '../src/token.js';
import { dayStart } from '../src/time.js';
import { TESTERS } from '../src/testers.js';

const SECRET = 'test-secret-0123456789abcdef', H = 3_600_000, M = 60_000, S = 1000;
let px, env;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
const now = () => Number(env.PET_FAKE_NOW);
const tick = (ms = 21 * S) => setNow(now() + ms);
const nameOf = (email) => email.split('@')[0];
async function call(email, method, path, body, { a = 0, m = 1 } = {}) {
  const iat = Math.floor(now() / 1000), t = await sign('v1.', { e: email, n: nameOf(email), m, a, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const wish = (email, text, o = {}) => call(email, 'POST', '/wish', { text, c: o.c, ...o.extra }, o);
const list = (email = 'doc@x.vn', q = '') => { wishTest.reset(); return call(email, 'GET', `/wishes${q}`); };
const count = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM kv WHERE k LIKE 'wish%'").first()).n;
const A = 'tu@x.vn', B = 'nhi@x.vn', ADMIN = 'sang@x.vn';

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  const sql = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
  for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await env.DB.prepare(s).run();
  setNow(dayStart('2026-11-17') + 10 * H);
});
after(async () => { await px?.dispose(); });

test('làm sạch + kiểm nội dung (hàm thuần)', () => {
  assert.equal(cleanWish('  Chúc\n\n  mọi   người\u202E bình an \u0000 '), 'Chúc mọi người bình an');
  assert.equal(wishProblem(''), 'trong');
  assert.equal(wishProblem('a'.repeat(141).replace(/a/g, (x, i) => 'ab'[i % 2])), 'dai');
  assert.equal(wishProblem('ab'.repeat(70)), null); // đúng 140 ký tự
  assert.equal(wishProblem('xem www.abc.com nha'), 'link');
  assert.equal(wishProblem('vào https://x.y'), 'link');
  assert.equal(wishProblem('ghé shop.vn nhé'), 'link');
  assert.equal(wishProblem('hahahaha cười quáaaaaaaaa'), 'lap');
  assert.equal(wishProblem('Bình an nhé cả nhà 🌿'), null);
 // ký tự vô hình bị lọc; chỉ toàn ký tự vô hình ⇒ rỗng; emoji ghép (U+200D) giữ nguyên
  const c = (...x) => String.fromCodePoint(...x);
  for (const inv of [c(0x3164, 0x3164), c(0x115f), c(0x2800, 0x2800), c(0xad, 0x61c, 0x200b), c(0x2066, 0x2069), c(0xffa0), c(0x202e, 0x200f)]) assert.equal(cleanWish(inv), '', inv.length);
  assert.equal(cleanWish(`Chúc${c(0xad, 0x3164)} vui`), 'Chúc vui');
  const fam = `👨${c(0x200d)}👩${c(0x200d)}👧`; assert.equal(cleanWish(`${fam} nhà`), `${fam} nhà`);
});

test('thẻ hợp lệ: luôn tên người viết từ token (bỏ anon / tên máy khách gửi), ≤ 2 dòng ghi, không email; màu kiểm hợp lệ', async () => {
  const r = await wish(A, '  Cảm ơn mọi người   vì những buổi trưa cười đau bụng 🌿 ', { c: 2 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.wish.n, 'tu'); assert.equal(r.body.wish.c, 2); assert.equal(r.body.wish.mine, true);
  assert.equal(r.body.wish.t, 'Cảm ơn mọi người vì những buổi trưa cười đau bụng 🌿');
  assert.match(r.body.wish.k, /^wish:\d{13}:[a-z0-9]{4}$/);
  assert.equal(await count(), 2, 'đúng 2 dòng kv: thẻ + wishby');
  const raw = (await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(r.body.wish.k).first()).v;
  assert.ok(!raw.includes('@'), 'dòng thẻ không có email');
  assert.equal((await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(`wishby:${r.body.wish.k}`).first()).v, A);
  tick(); const named = await wish(B, 'Chúc anh chị em ở bến mới bình an', { extra: { anon: true, n: 'Giả mạo', name: 'X' } });
  assert.equal(named.status, 200); assert.equal(named.body.wish.n, 'nhi', 'tên chỉ từ token, bỏ anon / tên gửi lên'); assert.equal(named.body.wish.c, 0);
  tick(); assert.equal((await wish(B, 'màu lạ', { c: 5 })).body.error, 'bad');
  assert.equal((await wish(B, 'màu lạ', { c: 1.5 })).status, 400);
});

test('GET /wishes: mới nhất trước, không email, ?after chỉ trả thẻ mới hơn', async () => {
  const r = await list();
  assert.equal(r.status, 200);
  assert.ok(!JSON.stringify(r.body).includes('@'), 'không email');
  assert.equal(r.body.list.length, 2); assert.equal(r.body.list[0].n, 'nhi');
  assert.ok(r.body.list.every((x) => Object.keys(x).sort().join() === 'at,c,k,mine,n,t'));
  assert.ok(r.body.list.every((x) => x.mine === false), 'người đọc không viết thẻ nào: mine false');
  wishTest.reset(); const mineA = await call(A, 'GET', '/wishes'); assert.deepEqual(mineA.body.list.map((x) => x.mine), [false, true]);
  const r2 = await list('doc@x.vn', `?after=${r.body.list[1].at}`);
  assert.equal(r2.body.list.length, 1);
  assert.equal((await call('khach@x.vn', 'GET', '/wishes', null, { m: 0 })).status, 403, 'không phải thành viên');
});

test('quá dài, link, trống, lặp ký tự: 400, không ghi', async () => {
  const n0 = await count(); tick();
  for (const [t, code] of [['x'.repeat(30) + 'y'.repeat(2) + 'z'.repeat(5) + 'Lời chúc '.repeat(15), 'dai'], ['ghé www.abc.com', 'link'], ['   ', 'trong'], ['vuiiiiiiiiii', 'lap']]) {
    const r = await wish(A, t); assert.equal(r.status, 400, t); assert.equal(r.body.error, code);
  }
  assert.equal((await wish(A, 123)).body.error, 'trong');
  assert.equal(await count(), n0);
});

test('tần suất: ≤ 1 thẻ / 20 s / người (429 nhanh)', async () => {
  tick(); assert.equal((await wish(A, 'Thẻ thứ hai')).status, 200);
  const r = await wish(A, 'Thẻ ngay sau'); assert.equal(r.status, 429); assert.equal(r.body.error, 'nhanh'); assert.ok(r.body.wait > 0 && r.body.wait <= 20);
  setNow(now() + 19 * S); assert.equal((await wish(A, 'Thẻ ngay sau')).body.error, 'nhanh');
});

test('trùng nội dung của cùng người trong 10 phút: 409; người khác viết giống được', async () => {
  tick(); const r = await wish(A, 'Thẻ thứ hai'); assert.equal(r.status, 409); assert.equal(r.body.error, 'trung');
  assert.equal((await wish(B, 'Thẻ thứ hai')).status, 200);
  setNow(now() + 11 * M); assert.equal((await wish(B, 'Thẻ thứ hai')).status, 200, 'sau 10 phút viết lại được');
});

test('≤ 5 thẻ / người / ngày VN; sang ngày mới viết tiếp', async () => {
  // A đã có 2 thẻ hôm nay
  for (let i = 3; i <= 5; i++) { tick(); assert.equal((await wish(A, `Lời số ${i}`)).status, 200); }
  tick(); const r = await wish(A, 'Lời số 6'); assert.equal(r.status, 429); assert.equal(r.body.error, 'ngay');
  setNow(dayStart('2026-11-18') + 1 * M); assert.equal((await wish(A, 'Lời số 6')).status, 200);
});

test('trần trong câu ghi: chèn sẵn 5 dòng hôm nay mà đọc trước bị bỏ qua thì batch vẫn lùi', async () => {
  // Giả lập hai request song song: dòng wishby thứ 5 của C vừa ghi xong sau khi C đọc (đọc ra 4). Gọi thẳng câu ghi: đặt 5 dòng rồi POST ⇒ 429, không ghi thẻ.
  const C = 'cuong@x.vn', d0 = dayStart('2026-11-18');
  for (let i = 0; i < 5; i++) await env.DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?)').bind(`wishby:wish:${String(d0 + 2 * M + i).padStart(13, '0')}:zz${i}a`, C).run();
  tick(); const n0 = await count(), r = await wish(C, 'Thêm một thẻ');
  assert.equal(r.status, 429); assert.equal(await count(), n0);
});

test('chặn tài khoản thử (403 test) và người ngoài (403 member)', async () => {
  tick(); const T = [...TESTERS][0];
  const r = await wish(T, 'thử'); assert.equal(r.status, 403); assert.equal(r.body.error, 'test');
  assert.equal((await call('ngoai@x.vn', 'POST', '/wish', { text: 'chào' }, { m: 0 })).status, 403);
});

test('admin: GET /admin/wishes có email (chỉ admin), xoá thẻ; người thường 403', async () => {
  const u = await call(A, 'GET', '/admin/wishes'); assert.equal(u.status, 403);
  const a = await call(ADMIN, 'GET', '/admin/wishes', null, { a: 1 });
  assert.equal(a.status, 200); assert.ok(a.body.list.length >= 5); assert.ok(a.body.list.every((x) => x.email && x.email.includes('@')));
  const k = a.body.list[0].k, owner = a.body.list[0].email, other = owner === A ? B : A;
  const bad = await call(other, 'POST', '/admin/wish-del', { k }); assert.equal(bad.status, 403); assert.equal(bad.body.error, 'admin');
  const bad2 = await call(other, 'POST', '/wish-del', { k }); assert.equal(bad2.status, 403); assert.equal(bad2.body.error, 'not-mine');
  assert.equal((await call(ADMIN, 'POST', '/admin/wish-del', { k: "wish:'; DROP" }, { a: 1 })).status, 400);
  const n0 = await count(), del = await call(ADMIN, 'POST', '/admin/wish-del', { k }, { a: 1 });
  assert.equal(del.status, 200); assert.equal(del.body.gone, true); assert.equal(await count(), n0 - 2);
  assert.ok(!(await list()).body.list.some((x) => x.k === k), 'thẻ đã xoá không còn trong GET /wishes');
});

test('GET /wishes trả tối đa WISH.list thẻ', async () => {
  const base = dayStart('2026-11-19');
  for (let i = 0; i < WISH.list + 5; i++) await env.DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?)').bind(`wish:${String(base + i).padStart(13, '0')}:aa${String(i).padStart(2, '0')}`.slice(0, 23).padEnd(23, 'a'), JSON.stringify({ n: null, t: `t${i}`, c: 0, at: base + i })).run();
  setNow(base + H); const r = await list();
  assert.equal(r.body.list.length, WISH.list); assert.equal(r.body.list[0].t, `t${WISH.list + 4}`);
});

test('treo-gỡ lặp không lách trần 5 thẻ / ngày và 20 giây', async () => {
  const P = 'phuc@x.vn'; setNow(dayStart('2026-11-21') + 9 * H);
  for (let i = 0; i < 5; i++) { tick(); const r = await wish(P, `Lời ${i}`); assert.equal(r.status, 200); assert.equal((await call(P, 'POST', '/wish-del', { k: r.body.wish.k })).body.gone, true); }
  tick(); const r = await wish(P, 'Lời thứ sáu'); assert.equal(r.status, 429); assert.equal(r.body.error, 'ngay');
  tick(); const q = await wish('quan@x.vn', 'Một'); await call('quan@x.vn', 'POST', '/wish-del', { k: q.body.wish.k });
  assert.equal((await wish('quan@x.vn', 'Hai')).body.error, 'nhanh', '20 giây vẫn tính thẻ đã gỡ');
});

test('chủ thẻ tự gỡ thẻ của mình qua POST /wish-del; gỡ lần hai gone false; admin gỡ thẻ bất kỳ qua /wish-del', async () => {
  setNow(dayStart('2026-11-20') + 9 * H);
  const a = await wish(A, 'Thẻ sẽ tự gỡ'); assert.equal(a.status, 200);
  const n0 = await count(), r = await call(A, 'POST', '/wish-del', { k: a.body.wish.k });
  assert.equal(r.status, 200); assert.equal(r.body.gone, true); assert.equal(await count(), n0 - 1, 'chủ gỡ: chỉ xoá dòng thẻ, giữ wishby ()');
  assert.ok(await env.DB.prepare('SELECT 1 FROM kv WHERE k = ?').bind(`wishby:${a.body.wish.k}`).first());
  assert.ok(!(await list()).body.list.some((x) => x.k === a.body.wish.k));
  tick(); assert.equal((await wish(A, 'Thẻ sẽ tự gỡ')).status, 200, 'gỡ rồi viết lại đúng chữ đó được (trùng chỉ so thẻ còn treo); trần ngày / 20 s vẫn tính thẻ đã gỡ');
  assert.equal((await call(A, 'POST', '/wish-del', { k: a.body.wish.k })).body.gone, false);
  assert.equal((await call(A, 'POST', '/wish-del', { k: 'wishby:x' })).status, 400);
  tick(); const b = await wish(B, 'Thẻ admin gỡ');
  const d = await call(ADMIN, 'POST', '/wish-del', { k: b.body.wish.k }, { a: 1 }); assert.equal(d.status, 200); assert.equal(d.body.gone, true);
});
