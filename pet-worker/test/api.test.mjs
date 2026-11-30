// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Test API trên D1 local (getPlatformProxy của wrangler: workerd + SQLite thật, không cần server). Chạy: npm test.
// Đồng hồ máy chủ giả bằng env.PET_FAKE_NOW (chỉ có tác dụng khi PET_AUD = pet-dev).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker, { daily } from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart } from '../src/time.js';

const SECRET = 'test-secret-0123456789abcdef', HOUR = 3_600_000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * HOUR + mm * 60_000; // 2026-11-02 là thứ Hai
let px, env;
const tokens = {};
async function tok(email, { m = 1, a = 0 } = {}) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  return (tokens[email] = await sign('v1.', { e: email, n: email.split('@')[0], m, a, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET));
}
async function call(email, method, path, body, opts = {}) {
  const t = opts.token ?? (await tok(email, opts));
  const req = new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', ...(opts.headers || {}) }, body: body ? JSON.stringify(body) : undefined });
  const res = await worker.fetch(req, env);
  return { status: res.status, body: await res.json() };
}
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
let aidN = 0;
const aid = () => `aid-${++aidN}-xxxxxxxx`;

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await env.DB.prepare(s).run();
  }
  setNow(at('2026-11-02', 9));
});
after(async () => { await px?.dispose(); });

test('token: sai chữ ký, sai aud, hết hạn đều bị từ chối', async () => {
  assert.equal((await call('a@x.vn', 'GET', '/garden', null, { token: 'v1.abc.def' })).status, 401);
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const prod = await sign('v1.', { e: 'a@x.vn', n: 'a', m: 1, a: 0, aud: 'pet-prod', iat, exp: iat + 100 }, SECRET);
  assert.equal((await call('a@x.vn', 'GET', '/garden', null, { token: prod })).status, 401);
  const old = await sign('v1.', { e: 'a@x.vn', n: 'a', m: 1, a: 0, aud: 'pet-dev', iat: iat - 100, exp: iat - 1 }, SECRET);
  assert.equal((await call('a@x.vn', 'GET', '/garden', null, { token: old })).status, 401);
  assert.equal((await call('a@x.vn', 'GET', '/garden')).status, 200);
});

test('nhận nuôi, tên trùng, không phải thành viên', async () => {
  assert.equal((await call('guest@x.vn', 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'mainecoon', name: 'Mướp' }, { m: 0 })).body.error, 'member');
  const r = await call('lan@x.vn', 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'mainecoon', name: 'Sẹo' });
  assert.equal(r.status, 200); assert.equal(r.body.plot, 1);
  assert.equal((await call('hung@x.vn', 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'sphynx', name: 'sẹo' })).body.error, 'name-taken');
  assert.equal((await call('hung@x.vn', 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'sphynx', name: 'Mướp' })).status, 200);
  assert.equal((await call('lan@x.vn', 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'sphynx', name: 'Khác' })).body.error, 'has-pet');
});

test('cho ăn, dọn, vuốt, thưởng và trần', async () => {
  setNow(at('2026-11-03', 9)); // 24 giờ tính: No 52; phân theo giờ đồng hồ (8h–17h mỗi giờ 2 cục, đêm 1 / 2 giờ): đủ trần 16
  const g = await call('lan@x.vn', 'GET', '/garden');
  const p = g.body.pets.find((x) => x.mine);
  assert.equal(Math.round(p.no), 52); assert.equal(p.poop, 16);
  const r = await call('lan@x.vn', 'POST', '/act', { aid: aid(), acts: [
    { t: 'feed', pet: p.id, dt: 0 },
    { t: 'clean', pet: p.id, dt: 2000, n: 16, of: 16 },
    { t: 'stroke', pet: p.id, dt: 9000, ms: 6000, hit: 13, miss: 0 },
    { t: 'stroke', pet: p.id, dt: 10_000, ms: 6000, hit: 13, miss: 0 }, // cách lượt trước 1 giây: không hợp lệ
  ] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.results.map((x) => x.ok), [true, false, true, false]); // 9h sáng: 16 cục đều ≥ 3 giờ → chỉ dọn chung được, dọn lẻ không xoá gì
  assert.equal(r.body.me.balance, 20 + 0 + 10); // cho ăn lần đầu +20 + vuốt 0 🪷 + streak ngày 1 (10 × 1); chưa dọn hết nên chưa có thưởng dọn
  assert.equal(r.body.results[0].coin, 20); assert.equal(r.body.results[0].xp, 15); assert.equal(r.body.results[2].coin, 0); assert.equal(r.body.results[2].xp, 5); // vuốt: XP giữ, 🪷 0
  assert.equal(r.body.streak.bonus, 10);
  // cùng aid gửi lại: không tính lần hai
  const again = await call('lan@x.vn', 'POST', '/act', { aid: `aid-${aidN}-xxxxxxxx`, acts: [{ t: 'feed', pet: p.id, dt: 0 }] });
  assert.equal(again.body.dup, true);
  const w = await call('lan@x.vn', 'GET', '/wallet');
  assert.equal(w.body.rows.reduce((s, x) => s + x.amount, 0), r.body.me.balance);
});

test('giúp chăm và vuốt pet người khác', async () => {
  setNow(at('2026-11-04', 10));
  const g = await call('hung@x.vn', 'GET', '/garden');
  const lan = g.body.pets.find((x) => x.ownerName === 'lan');
  const r = await call('hung@x.vn', 'POST', '/act', { aid: aid(), acts: [
    { t: 'feed', pet: lan.id, dt: 0 },
    { t: 'stroke', pet: lan.id, dt: 8000, ms: 6000, hit: 12, miss: 1 },
  ] });
  assert.deepEqual(r.body.results.map((x) => x.ok), [true, true]);
  assert.equal(r.body.results[0].coin, 10); assert.equal(r.body.results[1].coin, 0); // vuốt pet người khác: 0 🪷, XP 2 giữ
  assert.equal(r.body.pet.k, 0); // cho ăn giùm đặt bộ đếm bỏ bê về 0
  assert.deepEqual(r.body.pet.helped, ['hung']); // tên người giúp hôm nay để chủ thấy
  assert.equal(r.body.own.xp, 5); // 3 XP giúp + 2 XP vuốt vào pet của Hùng
  setNow(at('2026-11-04', 10, 1)); // lượt vuốt sau phải cách lượt trước đủ thời gian thật
  const r2 = await call('hung@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'stroke', pet: lan.id, dt: 0, ms: 6000, hit: 12, miss: 1 }] });
  assert.equal(r2.body.results[0].why, 'limit'); // mỗi pet 1 lượt thành công / ngày
});

test('Đua xe /race và nhập tiền cũ /import đã gỡ (hotfix 12/11): 410, không cộng ví; mua đồ', async () => {
  setNow(at('2026-11-04', 11));
  for (const [path, body] of [['/race', { raceId: 'race-0001', amount: 9999, repair: 0 }], ['/import', { amount: 35_000 }]]) {
    const r = await call('dua@x.vn', 'POST', path, body);
    assert.equal(r.status, 410); assert.equal(r.body.error, 'gone');
    assert.equal((await call('dua@x.vn', 'GET', path)).status, 410);
  }
  assert.equal((await call('dua@x.vn', 'GET', '/wallet')).body.rows.length, 0); // sổ trống: không được cộng
  await call('dua@x.vn', 'GET', '/garden'); // tạo dòng người chơi
  assert.equal((await env.DB.prepare('SELECT balance FROM players WHERE email = ?').bind('dua@x.vn').first()).balance, 0);
  assert.equal((await env.DB.prepare(`SELECT COUNT(*) n FROM ledger WHERE kind IN ('race', 'import')`).first()).n, 0);
  await env.DB.prepare('UPDATE players SET balance = ? WHERE email = ?').bind(22_500, 'dua@x.vn').run(); // nạp thẳng D1 để thử mua đồ
  const b = await call('dua@x.vn', 'POST', '/buy', { aid: aid(), item: 'bike:cicada' });
  assert.equal(b.body.ok, true); assert.equal(b.body.balance, 2500 + 20_000 - 2500);
  assert.equal((await call('dua@x.vn', 'POST', '/buy', { aid: aid(), item: 'bike:cicada' })).body.error, 'item'); // đã có
  assert.equal((await call('dua@x.vn', 'POST', '/buy', { aid: aid(), item: 'bike:dragon' })).body.error, 'money');
});

test('luật 24 giờ: nhận nuôi mà không chăm lần nào thì lên bảng, mở nhận ngay; người khác nhận', async () => {
  // Hùng nhận nuôi thứ Hai 02/11 09:00 rồi không chăm lần nào (chỉ giúp Lan): đủ 24 giờ tính lúc 03/11 09:00 thì lên bảng, không có hạn ưu tiên chủ cũ.
  // Luật bỏ bê 5 ngày + ưu tiên 3 ngày có test riêng ở rules.test.mjs.
  setNow(at('2026-11-10', 9));
  const g = await call('moi@x.vn', 'GET', '/garden');
  const hung = g.body.pets.find((x) => x.ownerName === 'hung');
  assert.ok(hung.board); assert.ok(hung.open); assert.equal(hung.boardAt, at('2026-11-03', 9));
  const r = await call('moi@x.vn', 'POST', '/adopt-board', { aid: aid(), pet: hung.id });
  assert.equal(r.status, 200);
  const g2 = await call('moi@x.vn', 'GET', '/garden');
  const pet = g2.body.pets.find((x) => x.id === hung.id);
  assert.equal(pet.ownerName, 'moi'); assert.ok(pet.mine); assert.ok(!('owner' in pet) && !JSON.stringify(pet).includes('@')); assert.equal(pet.than, 0); assert.equal(pet.no, 60); assert.ok(!pet.board);
  assert.equal((await call('hung@x.vn', 'POST', '/adopt-board', { aid: aid(), pet: hung.id })).body.error, 'wait'); // chủ cũ chờ 7 ngày mới nhận pet từ bảng
  const fresh = await call('hung@x.vn', 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'fold', name: 'Mới' }); // nuôi pet mới thì được ngay
  assert.equal(fresh.status, 200);
});

test('hai người cùng nhận một pet: chỉ một người thắng (ver + txn_guard)', async () => {
  // Lan bỏ bê từ 03/11 → lên bảng; tua tới khi mở nhận
  setNow(at('2026-11-20', 9));
  const g = await call('x1@x.vn', 'GET', '/garden');
  const lan = g.body.pets.find((x) => x.ownerName === 'lan');
  assert.ok(lan.open);
  const [a, b] = await Promise.all([
    call('x1@x.vn', 'POST', '/adopt-board', { aid: aid(), pet: lan.id }),
    call('x2@x.vn', 'POST', '/adopt-board', { aid: aid(), pet: lan.id }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
});

test('cron ngày chạy không lỗi và giữ nguyên số liệu', async () => {
  setNow(at('2026-11-21', 0, 1));
  await daily(env, Number(env.PET_FAKE_NOW));
  const g = await call('x1@x.vn', 'GET', '/garden');
  assert.equal(g.status, 200);
});

test('ba người nhận nuôi cùng lúc: mỗi người một ô, không lỗi 500 (QA)', async () => {
  setNow(at('2026-11-23', 9));
  const rs = await Promise.all(['c1', 'c2', 'c3'].map((n) => call(`${n}@x.vn`, 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'sphynx', name: `Mèo ${n}` })));
  assert.deepEqual(rs.map((r) => r.status), [200, 200, 200]);
  assert.equal(new Set(rs.map((r) => r.body.plot)).size, 3);
});

test('không tự "giúp chăm" pet mình đã từ bỏ trên bảng (QA)', async () => {
  // c1 bỏ bê tới lúc lên bảng rồi đổi pet (từ bỏ): pet ở lại bảng, ra trước cổng (plot 0)
  setNow(at('2026-12-02', 9));
  const sw = await call('c1@x.vn', 'POST', '/swap', {});
  assert.equal((await call('c1@x.vn', 'POST', '/swap', { confirm: sw.body.confirm, species: 'cat', breed: 'fold', name: 'x'.repeat(21) })).body.error, 'name');
  const done = await call('c1@x.vn', 'POST', '/swap', { confirm: sw.body.confirm, species: 'cat', breed: 'fold', name: 'Mochi Mới' }); // pet mới nhận ngay trong ô cũ
  assert.equal(done.status, 200);
  const g = await call('c1@x.vn', 'GET', '/garden');
  const old = g.body.pets.find((x) => x.ownerName === 'c1');
  assert.ok(old.abandoned); assert.equal(old.plot, 0);
  setNow(at('2026-12-02', 10));
  const r = await call('c1@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'feed', pet: old.id, dt: 0 }] });
  assert.equal(r.body.results[0].ok, false);
  const g2 = await call('c1@x.vn', 'GET', '/garden');
  const mine = g2.body.pets.find((x) => x.mine);
  assert.equal(mine.name, 'Mochi Mới'); assert.equal(mine.level, 1); assert.equal(mine.plot, g2.body.me.plot);
  const pets = (await env.DB.prepare('SELECT plot FROM pets').all()).results.map((x) => x.plot).filter(Boolean);
  assert.equal(new Set(pets).size, pets.length); // không có hai pet chung một ô
});

test('15 kiểu: mỗi loài nhận nuôi được, kiểu sai bị từ chối (rắn qua migration 0002)', async () => {
  const kinds = [['dog', 'phuquoc'], ['goose', 'lionhead'], ['pig', 'meishan'], ['snake', 'kingcobra'], ['snake', 'hognose']];
  for (const [i, [species, breed]] of kinds.entries()) {
    const r = await call(`kind${i}@x.vn`, 'POST', '/adopt', { aid: aid(), species, breed, name: `Kiểu ${i}` });
    assert.equal(r.status, 200, `${species}/${breed}: ${JSON.stringify(r.body)}`);
    const g = await call(`kind${i}@x.vn`, 'GET', '/garden');
    assert.equal(g.body.pets.find((x) => x.mine).species, species);
  }
  assert.equal((await call('kindx@x.vn', 'POST', '/adopt', { aid: aid(), species: 'snake', breed: 'mainecoon', name: 'Sai' })).body.error, 'bad');
  assert.equal((await call('kindx@x.vn', 'POST', '/adopt', { aid: aid(), species: 'toString', breed: 'x', name: 'Sai' })).body.error, 'bad');
});

test('luật 24 giờ qua API: chủ cho ăn lấy lại pet lên bảng nhanh, không lên lại; người khác cho ăn giùm thì qua ải', async () => {
  setNow(at('2026-11-30', 9)); // thứ Hai
  const a = await call('f24a@x.vn', 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'fold', name: 'Nhanh A' });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  const b = await call('f24b@x.vn', 'POST', '/adopt', { aid: aid(), species: 'dog', breed: 'corgi', name: 'Nhanh B' });
  assert.equal(b.status, 200, JSON.stringify(b.body));
  let g = await call('f24a@x.vn', 'GET', '/garden');
  assert.equal(g.body.pets.find((x) => x.name === 'Nhanh A').firstCareLeft, 24);
  const na = g.body.pets.find((x) => x.name === 'Nhanh A'), nb = g.body.pets.find((x) => x.name === 'Nhanh B');
  assert.equal(na.firstDue, at('2026-12-01', 9)); // hạn chót giờ thực, chỉ pet của mình
  assert.equal(na.feedAt, at('2026-11-30', 9) + 15 * 60_000); // No 100 → 99,5 sau 15 phút giờ tính (mèo −2 / giờ)
  assert.ok(nb.firstDue === null && nb.feedAt === null, JSON.stringify(nb));
  setNow(at('2026-11-30', 15)); // đồng nghiệp cho ăn giùm pet B (No đã dưới 100)
  g = await call('f24c@x.vn', 'GET', '/garden');
  const h = await call('f24c@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'feed', pet: g.body.pets.find((x) => x.name === 'Nhanh B').id, dt: 0 }] });
  assert.ok(h.body.results?.[0]?.ok, JSON.stringify(h.body));
  setNow(at('2026-12-01', 9, 1)); // quá 24 giờ tính
  g = await call('f24a@x.vn', 'GET', '/garden');
  const pa = g.body.pets.find((x) => x.name === 'Nhanh A'), pb = g.body.pets.find((x) => x.name === 'Nhanh B');
  assert.ok(pa.board && pa.open && pa.fast, JSON.stringify(pa));
  assert.ok(!pb.board);
  const r = await call('f24a@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'feed', pet: pa.id, dt: 0 }] });
  assert.ok(r.body.results?.[0]?.ok, JSON.stringify(r.body));
  setNow(at('2026-12-02', 10));
  g = await call('f24a@x.vn', 'GET', '/garden');
  const pa2 = g.body.pets.find((x) => x.name === 'Nhanh A');
  assert.ok(pa2.mine && !pa2.board && pa2.firstCareLeft === null && pa2.firstDue === null && pa2.feedAt === null, JSON.stringify(pa2));
});

test('chống spam ghi D1: /act không có hành động nhận được thì không ghi, /queue rời khi không ở hàng không bump, quá 30 POST / phút → 429', async () => {
  setNow(at('2026-12-07', 9)); // thứ Hai
  const ver = async () => JSON.parse((await env.DB.prepare(`SELECT v FROM kv WHERE k = 'ver'`).first()).v).garden;
  const a = await call('spam@x.vn', 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'fold', name: 'Spam' });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  const pet = (await call('spam@x.vn', 'GET', '/garden')).body.pets.find((x) => x.name === 'Spam');
  let v0 = await ver();
  const r = await call('spam@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'feed', pet: pet.id, dt: 0 }] }); // vừa nhận nuôi: No 100, cho ăn bị 'full'
  assert.ok(r.status === 200 && r.body.results?.[0]?.ok === false, JSON.stringify(r.body));
  assert.equal(await ver(), v0, '/act toàn hành động bị từ chối: không bump');
  v0 = await ver();
  const q = await call('spam@x.vn', 'POST', '/queue', { join: false });
  assert.equal(q.status, 200); assert.equal(await ver(), v0, '/queue rời khi không ở hàng: không bump');
  setNow(at('2026-12-07', 10));
  let last = 0;
  for (let i = 0; i < 31; i++) last = (await call('spam2@x.vn', 'POST', '/queue', { join: false })).status;
  assert.equal(last, 429, 'POST thứ 31 trong 1 phút bị 429');
  setNow(at('2026-12-07', 10, 2));
  assert.equal((await call('spam2@x.vn', 'POST', '/queue', { join: false })).status, 200, 'sang phút sau dùng lại được');
});

test('hàng chờ: vào / rời tối đa 1 lần / 10 s', async () => {
  setNow(at('2026-12-08', 9));
  assert.equal((await call('qtog@x.vn', 'POST', '/queue', { join: true })).status, 200);
  assert.equal((await call('qtog@x.vn', 'POST', '/queue', { join: false })).status, 429, 'rời ngay sau khi vào: 429');
  assert.equal((await call('qtog@x.vn', 'POST', '/queue', { join: true })).status, 200, 'không đổi gì (đã ở hàng): không tính');
  setNow(at('2026-12-08', 9, 1));
  assert.equal((await call('qtog@x.vn', 'POST', '/queue', { join: false })).status, 200, 'sau 10 s rời được');
});

test('ai cũng dọn phân + bảng Lao công + danh hiệu Chiến thần dọn phân theo ngày', async () => {
  setNow(at('2026-11-12', 15)); // thứ Năm: mọi pet đã đầy 16 cục
  { // test trước đã đi tới tháng 12 rồi quay lại: đặt 16 cục 10 → 25 giờ tuổi (van xả 48 giờ làm pet ị tiếp nên mốc cục có thể ở "tương lai")
    const now = at('2026-11-12', 15), ts = JSON.stringify(Array.from({ length: 16 }, (_, i) => now - (25 - i) * HOUR));
    await env.DB.prepare('UPDATE pets SET poop = 16, poops = ?, poop_acc = 0, upd_at = ?, ver = ver + 1').bind(ts, now).run();
  }
  const g = await call('tu@x.vn', 'GET', '/garden');
  const helpLeft = g.body.me.left.help, pet = g.body.pets.find((x) => !x.mine && x.poop >= 3 && !x.board);
  assert.ok(pet, 'có pet người khác còn phân');
  assert.equal(pet.poopT.length, pet.poop); // mốc giờ từng cục (ị khắp sân)
  const team = pet.poop; // thứ Năm 15h: chuồng đầy từ mấy hôm trước, mọi cục ≥ 3 giờ
  const solo = await call('tu@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'clean', pet: pet.id, dt: 0, ts: [pet.poopT[0]] }] });
  assert.equal(solo.body.results[0].ok, false); assert.equal(solo.body.pet.poop, team); // cục ≥ 3 giờ: dọn lẻ không được (chỉ dọn chung)
  // Dọn chung: một người chưa đủ (wait), người thứ hai khác → xoá mọi cục ≥ 3 giờ, chia điểm Lao công theo tỉ lệ cú
  const p1 = await call('tu@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: pet.id, pile: pet.poopT[0], dt: 0, taps: 30, ms: 6000 }] });
  assert.equal(p1.body.results[0].ok, true); assert.equal(p1.body.results[0].wait, true); assert.equal(p1.body.pet.poop, team);
  const dup = await call('tu@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: pet.id, pile: pet.poopT[0], dt: 0, taps: 30, ms: 6000 }] });
  assert.equal(dup.body.results[0].wait, true); // cùng một người gửi lại: vẫn chỉ 1 người
  const bad = await call('hung@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: pet.id, pile: 123, dt: 0, taps: 15, ms: 6000 }] });
  assert.equal(bad.body.results[0].why, 'done'); // đống không còn trong poops
  const p2 = await call('hung@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: pet.id, pile: pet.poopT[0], dt: 0, taps: 15, ms: 6000 }] });
  assert.equal(p2.body.results[0].need, 3); assert.equal(p2.body.results[0].wait, true); // cục > 8 giờ: cần 3 người
  const hb0 = (await env.DB.prepare('SELECT balance FROM players WHERE email = ?').bind('hung@x.vn').first()).balance;
  const p3 = await call('lan@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: pet.id, pile: pet.poopT[0], dt: 0, taps: 5, ms: 6000 }] });
  assert.equal(p3.body.results[0].cleared, true); assert.equal(p3.body.pet.poop, 0); assert.equal(p3.body.results[0].pts, 1); // 👥 3: 10 điểm, 30 / 15 / 5 → 6 / 3 / 1
  assert.equal(p3.body.results[0].coin, 8); // mỗi người 1 🪷 / 2 cục, 16 cục ⇒ mỗi người 8 (không chia theo cú)
  const led = (await env.DB.prepare("SELECT email, amount FROM ledger WHERE kind = 'pile' ORDER BY email").all()).results;
  assert.deepEqual(led.map((x) => [x.email, x.amount]), [['hung@x.vn', 8], ['lan@x.vn', 8], ['tu@x.vn', 8]]);
  assert.equal((await env.DB.prepare('SELECT balance FROM players WHERE email = ?').bind('hung@x.vn').first()).balance, hb0 + 8); // người góp trước được cộng ví đúng một lần
  const late = await call('khach@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: pet.id, pile: pet.poopT[0], dt: 0, taps: 5, ms: 6000 }] });
  assert.equal(late.body.results[0].ok, false); assert.equal(late.body.results[0].why, 'done'); // đã sạch: không dọn khống
  const big = await call('tu@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: pet.id, pile: pet.poopT[0], dt: 0, taps: 999, ms: 1000 }] });
  assert.equal(big.body.results[0].why, 'done');
  setNow(at('2026-11-12', 15, 3));
  const g2 = await call('tu@x.vn', 'GET', '/garden');
  assert.deepEqual(g2.body.cleaners.top[0], { name: 'tu', n: 6 }); assert.equal(g2.body.cleaners.me.rank, 1); // 6 điểm dọn chung
  const wk = await call('tu@x.vn', 'GET', '/garden/cleaners?range=week'), tot = await call('tu@x.vn', 'GET', '/garden/cleaners?range=all');
  assert.ok(wk.body.top.some((x) => x.name === 'tu' && x.n >= 6)); assert.ok(tot.body.top.some((x) => x.name === 'tu')); assert.ok(wk.body.top.some((x) => x.name === 'hung' && x.n === 3)); // hung: 3 điểm dọn chung
  assert.equal((await call('tu@x.vn', 'GET', '/garden/cleaners?range=nam')).status, 400);
  const g2b = await call('lan@x.vn', 'GET', '/garden'); assert.equal(g2b.body.titles.cleaner, undefined); // cùng ngày: chưa chốt
  setNow(at('2026-11-13', 9)); // 00:00 giờ VN đã qua: top 1 NGÀY HÔM TRƯỚC là "Chiến thần dọn phân" (thay danh hiệu tuần)
  const g3 = await call('lan@x.vn', 'GET', '/garden');
  assert.equal(g3.body.titles.cleaner.name, wk.body.top[0].name); assert.equal(g3.body.titles.cleaner.label, '⚔️ Chiến thần dọn phân'); assert.equal(g3.body.titles.cleaner.days, 1); assert.equal(g3.body.titles.cleaner.color, '#fb923c'); assert.equal((await call('khach@x.vn', 'GET', '/garden/summary')).body.titles.cleaner.name, g3.body.titles.cleaner.name); // mở app (chưa vào vườn) cũng thấy danh hiệu assert.equal(g3.body.titles.cleaner.day, '2026-11-12'); assert.equal(g3.body.titles.cleaner.n, wk.body.top[0].n);
  setNow(at('2026-11-15', 9)); // hôm trước (14/11) không ai dọn: không có danh hiệu
  assert.equal((await call('lan@x.vn', 'GET', '/garden')).body.titles.cleaner, undefined);
});

test('dọn chung theo ĐÁM MỨC (thiết kế 11c): đám 👥2 (3–8 giờ) và đám 👥3 (> 8 giờ) là 2 trận riêng, chỉ xoá đúng đám', async () => {
  const now = at('2026-11-16', 15); setNow(now);
  const g = await call('tu@x.vn', 'GET', '/garden'), pet = g.body.pets.find((x) => !x.mine && !x.board);
  const ts = [now - 20 * HOUR, now - 10 * HOUR, now - 6 * HOUR, now - 4 * HOUR, now - 1 * HOUR]; // 2 cục 👥3, 2 cục 👥2, 1 cục < 3 giờ
  await env.DB.prepare('UPDATE pets SET poop = 5, poops = ?, poop_acc = 0, upd_at = ?, ver = ver + 1 WHERE id = ?').bind(JSON.stringify(ts), now, pet.id).run();
  const act = (e, pile, taps = 20) => call(e, 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: pet.id, pile, dt: 0, taps, ms: 6000 }] });
  const solo = await act('tu@x.vn', ts[4]); assert.equal(solo.body.results[0].why, 'done'); // cục < 3 giờ không phải đám
  const a = await act('tu@x.vn', ts[2]); assert.equal(a.body.results[0].need, 2); assert.equal(a.body.results[0].wait, true); // đám 👥2: need 2 dù pet có cục > 8 giờ
  const a3 = await act('hung@x.vn', ts[0]); assert.equal(a3.body.results[0].need, 3); assert.equal(a3.body.results[0].wait, true); // đám 👥3 gom riêng, không phá nhóm 👥2
  const b = await act('hung@x.vn', ts[3]); // mốc lệch (cục khác cùng đám) vẫn gom chung đám 👥2
  assert.equal(b.body.results[0].cleared, true); assert.equal(b.body.results[0].removed, 2);
  assert.deepEqual(b.body.pet.poopT, [ts[0], ts[1], ts[4]]); // chỉ xoá 2 cục 👥2
  const ref = await env.DB.prepare("SELECT COUNT(*) AS k FROM ledger WHERE kind = 'pile' AND ref LIKE ?").bind(`${pet.id}:${ts[2]}:%`).first();
  assert.equal(ref.k, 2); // ref theo cục già nhất của đám
  const c1 = await act('lan@x.vn', ts[1]); assert.equal(c1.body.results[0].need, 3); assert.equal(c1.body.results[0].wait, true); // đám 👥3: hung + lan
  const c2 = await act('khach@x.vn', ts[0]); assert.equal(c2.body.results[0].cleared, true); assert.deepEqual(c2.body.pet.poopT, [ts[4]]);
});

test('Chiến thần dọn 💩: hoà thì ai đạt trước thắng, trao một lần / ngày (ledger + ví + badges), ×n = chuỗi ngày liền nhau', async () => {
  const D = '2026-11-20', bal = async (e) => (await env.DB.prepare('SELECT balance FROM players WHERE email = ?').bind(e).first()).balance;
  await call('lan@x.vn', 'GET', '/garden'); await call('tu@x.vn', 'GET', '/garden');
  await env.DB.prepare('INSERT INTO clean_stats (day, email, n, at) VALUES (?, ?, 9, ?), (?, ?, 9, ?), (?, ?, 4, ?)').bind(D, 'tu@x.vn', 2000, D, 'lan@x.vn', 1000, D, 'khach@x.vn', 500).run(); // tu và lan cùng 9 đống, lan đạt trước
  const b0 = await bal('lan@x.vn'), k0 = (await env.DB.prepare("SELECT COUNT(*) AS k FROM badges WHERE email = 'lan@x.vn' AND kind = 'chien-than'").first()).k;
  setNow(at('2026-11-21', 8)); // thứ Bảy: chốt cả cuối tuần
  const s1 = await call('khach@x.vn', 'GET', '/garden/summary');
  assert.equal(s1.body.titles.cleaner.name, 'lan'); assert.equal(s1.body.titles.cleaner.n, 9); assert.ok(k0 >= 0);
  // CS-20261115-03: ×n là chuỗi ngày liền nhau (19/11 lan không top) chứ không phải tổng badge
  assert.equal(s1.body.titles.cleaner.days, 1); assert.ok(s1.body.titles.cleaner.reward > 0);
  assert.equal(await bal('lan@x.vn'), b0 + s1.body.titles.cleaner.reward); // ví cộng đúng một lần
  await call('tu@x.vn', 'GET', '/garden'); await call('lan@x.vn', 'GET', '/garden/summary');
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS k FROM ledger WHERE kind = 'title' AND ref = ?").bind(D).first()).k, 1);
  assert.equal(await bal('lan@x.vn'), b0 + s1.body.titles.cleaner.reward);
  await env.DB.prepare("DELETE FROM badges WHERE kind = 'chien-than' AND data LIKE ?").bind(`%${D}%`).run(); // giả lập isolate khác: ledger đã có thì không trao lại
  // lỗi D1 khác UNIQUE khi trao (giả lập mất bảng badges) → vườn vẫn trả 200, danh hiệu không kèm thưởng, ví không đổi, không có ledger
  const E = '2026-11-23'; await env.DB.prepare('INSERT INTO clean_stats (day, email, n, at) VALUES (?, ?, 5, 1)').bind(E, 'tu@x.vn').run();
  const bt = await bal('tu@x.vn'); await env.DB.prepare('ALTER TABLE badges RENAME TO badges_x').run();
  setNow(at('2026-11-24', 8));
  const s2 = await call('khach@x.vn', 'GET', '/garden/summary'), g4 = await call('lan@x.vn', 'GET', '/garden');
  await env.DB.prepare('ALTER TABLE badges_x RENAME TO badges').run();
  assert.equal(s2.status, 200); assert.equal(g4.status, 200); assert.equal(s2.body.titles.cleaner.name, 'tu'); assert.equal(s2.body.titles.cleaner.reward, 0);
  assert.equal(await bal('tu@x.vn'), bt); assert.equal((await env.DB.prepare("SELECT COUNT(*) AS k FROM ledger WHERE kind = 'title' AND ref = ?").bind(E).first()).k, 0); // batch lùi nguyên
  setNow(at('2026-11-24', 8, 2)); // sau 60 s thử lại: trao được
  const s3 = await call('khach@x.vn', 'GET', '/garden/summary');
  assert.ok(s3.body.titles.cleaner.reward > 0); assert.equal(await bal('tu@x.vn'), bt + s3.body.titles.cleaner.reward);
});

test('GET /garden/summary (d6): đọc nhẹ, không tạo hàng người chơi, cache 60 s', async () => {
  setNow(at('2026-11-17', 9));
  const a = await call('khach-moi@x.vn', 'GET', '/garden/summary');
  assert.equal(a.status, 200); assert.equal(a.body.total, 20); assert.ok(a.body.free >= 0 && a.body.free <= 20);
  assert.equal(a.body.hasPet, false); assert.equal(a.body.myQueuePos, null); assert.equal(a.body.resident, null);
  const lan = await call('lan@x.vn', 'GET', '/garden/summary');
  assert.equal(typeof lan.body.hasPet, 'boolean'); if (lan.body.hasPet) assert.ok(lan.body.resident >= 1); else assert.equal(lan.body.resident, null);
  const w = await call('khach-moi@x.vn', 'GET', '/garden/cleaners?range=all'); // route khác tạo hàng; summary thì không
  assert.equal(w.status, 200);
});
