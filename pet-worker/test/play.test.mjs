// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Test chơi tự do `act:'play'` (trên D1 local.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart, vnDay } from '../src/time.js';
import { favFood } from '../src/rules.js';

const SECRET = 'test-secret-0123456789abcdef', HOUR = 3_600_000;
const at = (day, hh = 0, mm = 0, ss = 0) => dayStart(day) + hh * HOUR + mm * 60_000 + ss * 1000; // 2026-11-02 là thứ Hai
let px, env, aidN = 0;
const aid = () => `play-${++aidN}-xxxxxxxx`;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, body) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: email.split('@')[0], m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const play = async (email, pet, extra = {}, more = []) => { const r = await call(email, 'POST', '/act', { aid: aid(), acts: [{ t: 'play', pet, dt: 0, ...extra }, ...more] }); if (process.env.DBG) console.log(email, JSON.stringify(extra), r.status, JSON.stringify(r.body.results)); return r; };
const petDb = async (id) => { const r = await env.DB.prepare('SELECT * FROM pets WHERE id = ?').bind(id).first(); return { ...r, daily: JSON.parse(r.daily || '{}') }; };
const playerDb = (email) => env.DB.prepare('SELECT * FROM players WHERE email = ?').bind(email).first();
const gardenVer = async () => JSON.parse((await env.DB.prepare(`SELECT v FROM kv WHERE k = 'ver'`).first()).v).garden;
const setVui = (id, v) => env.DB.prepare('UPDATE pets SET vui = ?, upd_at = ?, ver = ver + 1 WHERE id = ?').bind(v, Number(env.PET_FAKE_NOW), id).run(); // upd_at = bây giờ: Vui chưa kịp giảm

// Đếm câu ghi + số dòng ghi của mỗi request (để báo số dòng D1 / lô).
let rows = 0;
before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  const raw = px.env.DB;
  const DB = new Proxy(raw, { get(t, k) {
    if (k === 'batch') return async (list) => { const rs = await t.batch(list); for (const r of rs) rows += r?.meta?.rows_written || 0; return rs; };
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
  } });
  env = { DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await raw.prepare(s).run();
  }
  setNow(at('2026-11-02', 9));
  for (const [e, name, breed] of [['lan@x.vn', 'Mướp', 'mainecoon'], ['hung@x.vn', 'Vện', 'fold']]) {
    const r = await call(e, 'POST', '/adopt', { aid: aid(), species: 'cat', breed, name });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
});
after(async () => { await px?.dispose(); });
// Coi như được chăm hôm nay (chơi tự do không phải chăm nên pet sẽ lên bảng theo luật 24 giờ / 5 ngày nếu không làm vậy).
const cared = (id) => env.DB.prepare('UPDATE pets SET care_at = ?, care_day = ?, ver = ver + 1 WHERE id = ?').bind(Number(env.PET_FAKE_NOW), vnDay(Number(env.PET_FAKE_NOW)), id).run();
const ids = async () => {
  const g = (await call('lan@x.vn', 'GET', '/garden')).body, r = { lan: g.pets.find((x) => x.mine).id, hung: g.pets.find((x) => !x.mine && x.ownerName === 'hung').id };
  await cared(r.lan); await cared(r.hung);
  return r;
};

test('play hợp lệ: Vui tính từ taps (+0,3 / chạm, làm tròn xuống), bỏ qua comfortGain, không đổi care_at / streak / Thân / trạng thái (F1, F3)', async () => {
  const { lan } = await ids();
  setNow(at('2026-11-02', 10));
  await setVui(lan, 50);
  const p0 = await petDb(lan), me0 = await playerDb('lan@x.vn');
  const r = await play('lan@x.vn', lan, { taps: 12, comfortGain: 9999, brushOk: 99 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.results[0].ok, true);
  assert.equal(r.body.results[0].vui, 3); // 12 × 0,3 = 3,6 → 3 (phần lẻ cộng dồn theo tổng chạm trong ngày)
  const p1 = await petDb(lan);
  assert.equal(p1.vui, 53);
  assert.equal(p1.daily.tap, 12);
  for (const k of ['care_at', 'care_day', 'than', 'status', 'sulk_until', 'last_stroke']) assert.equal(p1[k], p0[k], k);
  assert.equal(p1.daily.fed, p0.daily.fed ?? 0); assert.equal(p1.daily.other, p0.daily.other ?? 0);
  const me1 = await playerDb('lan@x.vn');
  for (const k of ['streak', 'streak_day', 'balance']) assert.equal(me1[k], me0[k], k);
  assert.equal(r.body.pet.play.vui, 3);
  for (const k of ['offerHolder', 'offerUntil', 'sulkUntil', 'look', 'firstDue', 'helped']) assert.ok(k in r.body.pet, `view pet thiếu ${k}`);
});

test('≥ 50 s giữa hai lần ghi play của một người; kiểu sai → bad (F4b)', async () => {
  const { lan } = await ids();
  setNow(at('2026-11-02', 10, 0, 20)); // 20 s sau lần trước
  const v0 = await gardenVer(), pv = (await petDb(lan)).ver;
  const w = await play('lan@x.vn', lan, { taps: 5 });
  assert.equal(w.body.results[0].why, 'wait');
  assert.equal(await gardenVer(), v0, 'sớm hơn 50 s: không ghi, không bump');
  assert.equal((await petDb(lan)).ver, pv);
  for (const bad of [{ taps: -1 }, { taps: 1.5 }, { taps: '3' }, { snacks: 99 }, { snacks: -1 }, { taps: 0, snacks: 0 }]) {
    setNow(at('2026-11-02', 10, 2));
    assert.equal((await play('lan@x.vn', lan, bad)).body.results[0].why, 'bad', JSON.stringify(bad));
  }
  setNow(at('2026-11-02', 10, 1, 0)); // không kẹp nhịp theo thời gian: taps lớn chỉ bị trần +20 Vui / ngày (67 chạm) chặn
  const r = await play('lan@x.vn', lan, { taps: 12 });
  assert.equal(r.body.results[0].ok, true);
  assert.equal(r.body.results[0].taps, 12);
  assert.equal((await petDb(lan)).daily.tap, 24);
});

test('trần +20 Vui / pet / ngày chung mọi người; chạm trần thì không ghi gì (F1, F4a)', async () => {
  const { lan } = await ids();
  let t = at('2026-11-02', 11), got = 0;
  for (let i = 0; i < 6; i++) { // 24 + 6 lô × 24 chạm (cách 120 s) vượt 67 chạm
    setNow((t += 120_000));
    const who = i % 2 ? 'hung@x.vn' : 'lan@x.vn'; // người khác chơi cũng tính vào trần chung của pet
    const r = await play(who, lan, { taps: 24 });
    if (!r.body.results[0].ok) { assert.equal(r.body.results[0].why, 'cap'); break; }
    got += r.body.results[0].vui;
  }
  const p = await petDb(lan);
  assert.equal(p.daily.tap, 67);
  assert.equal(got, 20 - 7, 'Vui chơi tự do cộng đúng +20 trong ngày (7 đã cộng ở 2 test trước)');
  setNow((t += 120_000));
  const v0 = await gardenVer(), pv = p.ver, rw = rows;
  const r = await play('lan@x.vn', lan, { taps: 12 });
  assert.equal(r.body.results[0].why, 'cap');
  assert.equal(await gardenVer(), v0); assert.equal((await petDb(lan)).ver, pv); assert.equal(rows, rw, 'chạm trần: 0 dòng ghi');
  setNow(at('2026-11-03', 9)); // sang ngày: trần mới
  await setVui(lan, 50); await cared(lan);
  assert.equal((await play('lan@x.vn', lan, { taps: 12 })).body.results[0].ok, true);
});

test('snack: chỉ pet của mình, tối đa 3 / pet / ngày, Vui +3 ngoài trần (ưa thích ×2); pet người khác: snack bị từ chối (F2)', async () => {
  const { lan, hung } = await ids();
  const day = '2026-11-04';
  setNow(at(day, 9));
  await setVui(lan, 40);
  const k = favFood(lan, vnDay(at(day, 9))) === 'snack' ? 2 : 1;
  const r1 = await play('lan@x.vn', lan, { snacks: 2 });
  assert.equal(r1.body.results[0].ok, true); assert.equal(r1.body.results[0].vui, 6 * k);
  setNow(at(day, 9, 1));
  const r2 = await play('lan@x.vn', lan, { snacks: 3 });
  assert.equal(r2.body.results[0].snacks, 1, 'chỉ còn 1 snack trong ngày');
  setNow(at(day, 9, 2));
  const v0 = await gardenVer();
  assert.equal((await play('lan@x.vn', lan, { snacks: 1 })).body.results[0].why, 'cap', 'snack thứ 4: không Vui, không ghi');
  assert.equal(await gardenVer(), v0);
  assert.equal(Math.round((await petDb(lan)).vui), 40 + 9 * k); // Vui giảm theo giờ một chút giữa các lô
  // Hùng cho pet của Lan ăn snack: bị từ chối dù gửi tay; chơi thì được (không thưởng gì cho Hùng)
  setNow(at(day, 9, 3));
  const hb = (await playerDb('hung@x.vn')).balance;
  assert.equal((await play('hung@x.vn', lan, { snacks: 1 })).body.results[0].why, 'snack');
  assert.equal((await play('hung@x.vn', lan, { taps: 10, snacks: 1 })).body.results[0].why, 'snack');
  const lanVer = (await playerDb('lan@x.vn')).ver, hungPetVer = (await petDb(hung)).ver;
  const ok = await play('hung@x.vn', lan, { taps: 10 });
  assert.equal(ok.body.results[0].ok, true);
  assert.equal((await playerDb('hung@x.vn')).balance, hb, 'người chơi pet người khác không nhận gì');
  assert.equal((await playerDb('lan@x.vn')).ver, lanVer, 'không ghi hàng chủ pet');
  assert.equal((await petDb(hung)).ver, hungPetVer, 'không ghi pet của người chơi');
});

test('pet trên bảng / bị từ bỏ: play không ghi (F3)', async () => {
  const { hung } = await ids();
  setNow(at('2026-11-04', 10));
  await env.DB.prepare(`UPDATE pets SET status = 'board', board_at = ?, prio_until = ?, prev_owner = owner, ver = ver + 1 WHERE id = ?`).bind(at('2026-11-04', 0), at('2026-11-09', 0), hung).run();
  const v0 = await gardenVer();
  assert.equal((await play('lan@x.vn', hung, { taps: 10 })).body.results[0].why, 'board');
  assert.equal((await play('hung@x.vn', hung, { taps: 10 })).body.results[0].why, 'board');
  assert.equal(await gardenVer(), v0);
  await env.DB.prepare(`UPDATE pets SET status = 'ok', board_at = NULL, prio_until = NULL, prev_owner = NULL, ver = ver + 1 WHERE id = ?`).bind(hung).run();
});

test('play + stroke chung một lần ghi: kiểm thời gian của stroke không hỏng, chỉ stroke tính là chăm (F3)', async () => {
  const { lan } = await ids();
  setNow(at('2026-11-05', 10));
  await setVui(lan, 30);
  const rw = rows;
  const r = await call('lan@x.vn', 'POST', '/act', { aid: aid(), acts: [
    { t: 'play', pet: lan, dt: 0, taps: 8 },
    { t: 'stroke', pet: lan, dt: 9000, ms: 6000, hit: 12, miss: 1 },
    { t: 'play', pet: lan, dt: 9500, taps: 3 }, // play thứ hai trong cùng lô: 'wait' (≥ 50 s)
  ] });
  assert.deepEqual(r.body.results.map((x) => x.ok), [true, true, false]);
  assert.equal(r.body.results[2].why, 'wait');
  const p = await petDb(lan);
  assert.equal(p.care_day, '2026-11-05', 'chải thành công của chủ là chăm');
  assert.equal(p.vui, 30 + 2 + 10);
  console.log(`  [đo] lô play + stroke pet của mình: ${rows - rw} dòng ghi D1`);
  // stroke rồi play: thứ tự ngược vẫn hợp lệ
  setNow(at('2026-11-05', 10, 2));
  const r2 = await call('lan@x.vn', 'POST', '/act', { aid: aid(), acts: [
    { t: 'stroke', pet: lan, dt: 0, ms: 6000, hit: 12, miss: 0 },
    { t: 'play', pet: lan, dt: 7000, taps: 12 },
  ] });
  assert.deepEqual(r2.body.results.map((x) => x.ok), [true, true]);
});

test('lượt chải thành công thứ 4 trong ngày chỉ Vui +3 (sửa 28/10)', async () => {
  const { lan } = await ids();
  setNow(at('2026-11-05', 10, 5));
  await setVui(lan, 20);
  const r = await call('lan@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'stroke', pet: lan, dt: 0, ms: 6000, hit: 12, miss: 0 }] });
  assert.equal(r.body.results[0].ok, true); assert.equal(r.body.results[0].coin, 0); assert.equal(r.body.results[0].xp, 5); // chải: 0 🪷, XP giữ
  setNow(at('2026-11-05', 10, 6));
  const r4 = await call('lan@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'stroke', pet: lan, dt: 0, ms: 6000, hit: 12, miss: 0 }] });
  assert.equal(r4.body.results[0].ok, true); assert.equal(r4.body.results[0].coin, undefined);
  assert.equal(Math.round((await petDb(lan)).vui), 20 + 10 + 3);
});

test('trò riêng của loài (chó ném bóng, rắn lột da...): 0 🪷, XP / Vui giữ như cũ', async () => {
  const { lan } = await ids();
  setNow(at('2026-11-05', 11));
  await setVui(lan, 20);
  const b0 = (await playerDb('lan@x.vn')).balance;
  const r = await call('lan@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'game', pet: lan, dt: 0, g: 1, score: 1 }] });
  assert.equal(r.body.results[0].ok, true);
  assert.equal(r.body.results[0].coin, undefined); assert.equal(r.body.results[0].xp, 15);
  assert.equal(Math.round((await petDb(lan)).vui), 20 + 25);
  const p = await playerDb('lan@x.vn');
  assert.equal(p.balance, b0); assert.equal(JSON.parse(p.daily).gCoin, 0);
});

test('chống spam: 50 lô play / phút với aid khác nhau chỉ ghi 1 lần; quá 30 POST / phút → 429 (F4)', async () => {
  const { lan } = await ids();
  setNow(at('2026-11-06', 10));
  await setVui(lan, 10);
  const rw = rows, v0 = await gardenVer();
  let ok = 0, s429 = 0;
  for (let i = 0; i < 50; i++) {
    setNow(at('2026-11-06', 10, 0, i)); // cùng một phút
    const r = await play('lan@x.vn', lan, { taps: 12 });
    if (r.status === 429) s429++; else if (r.body.results[0].ok) ok++;
  }
  assert.equal(ok, 1); assert.ok(s429 >= 19, `429: ${s429}`);
  assert.equal(await gardenVer(), v0 + 1);
  console.log(`  [đo] 1 lô play hợp lệ pet của mình (kèm 49 lô bị chặn): ${rows - rw} dòng ghi D1`);
});

test('chơi pet mới nhận trong 24 giờ đầu không qua ải: pet vẫn lên bảng nhanh (F3)', async () => {
  setNow(at('2026-11-09', 9));
  const r = await call('moi@x.vn', 'POST', '/adopt', { aid: aid(), species: 'dog', breed: 'corgi', name: 'Bánh Mì' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  setNow(at('2026-11-09', 9, 30));
  await setVui(r.body.petId, 60);
  const p = await play('moi@x.vn', r.body.petId, { taps: 12, snacks: 1 });
  assert.equal(p.body.results[0].ok, true);
  assert.ok(p.body.pet.firstDue, 'vẫn còn hạn chăm lần đầu');
  setNow(at('2026-11-13', 9)); // quá 24 giờ tính
  const g = (await call('moi@x.vn', 'GET', '/garden')).body;
  assert.equal(g.pets.find((x) => x.id === r.body.petId).board, true);
});

test('đo dòng ghi D1: lô play pet người khác', async () => {
  const { lan } = await ids();
  setNow(at('2026-11-10', 10));
  await setVui(lan, 10); await cared(lan);
  const rw = rows;
  const r = await play('hung@x.vn', lan, { taps: 12 });
  assert.equal(r.body.results[0].ok, true);
  console.log(`  [đo] 1 lô play pet người khác: ${rows - rw} dòng ghi D1`);
});

// 🛁 Tắm: chỉ chủ, ≥ 10 s, 2 lần có thưởng / pet / ngày, Sạch +20 kẹp 100, Vui +3 trong trần chung, không là chăm.
let bathT = 0; // mỗi lần gửi cách 2 phút (giới hạn nhịp /act)
const bath = async (email, pet, durMs) => { bathT += 120_000; setNow(at('2026-11-14', 10) + bathT); return (await call(email, 'POST', '/act', { aid: aid(), acts: [{ t: 'bath', pet, dt: 0, durMs }] })).body; };
test('tắm: Sạch +20 / Vui +3, tối đa 2 lần / ngày, < 10 s bị bỏ, người khác bị từ chối, không đổi care_at', async () => {
  setNow(at('2026-11-14', 10));
  const { lan } = await ids();
  await env.DB.prepare('UPDATE pets SET sach = 50, vui = 40, upd_at = ?, ver = ver + 1 WHERE id = ?').bind(Number(env.PET_FAKE_NOW), lan).run();
  const care0 = (await petDb(lan)).care_at;
  const short = await bath('lan@x.vn', lan, 2000); assert.equal(short.results?.[0]?.why, 'short', JSON.stringify(short));
  const other = await bath('hung@x.vn', lan, 15000); assert.equal(other.results?.[0]?.why, 'bath');
  let p = await petDb(lan); assert.ok(Math.abs(p.sach - 50) < 1, `sach ${p.sach}`);
  const b1 = await bath('lan@x.vn', lan, 12000); assert.equal(b1.results[0].ok, true, JSON.stringify(b1)); assert.equal(b1.results[0].vui, 3);
  p = await petDb(lan); assert.ok(Math.abs(p.sach - 70) < 1, `sach ${p.sach}`); assert.ok(Math.abs(p.vui - 43) < 1, `vui ${p.vui}`); assert.equal(p.care_at, care0); assert.equal(p.daily.bath, 1);
  const b2 = await bath('lan@x.vn', lan, 30000); assert.equal(b2.results[0].ok, true);
  const b3 = await bath('lan@x.vn', lan, 30000); assert.equal(b3.results[0].why, 'cap');
  p = await petDb(lan); assert.ok(p.sach >= 89 && p.sach <= 90.5, `sach ${p.sach}`); assert.equal(p.daily.bath, 2);
});
