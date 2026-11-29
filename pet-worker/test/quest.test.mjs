// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📋 Nhiệm vụ hằng ngày: luật bốc (src/quest/pick.js, dùng chung client + Worker) và GET /quest, POST /quest/claim trên D1 local.
// Convex POST /quest/check được giả bằng globalThis.fetch (chỉ chặn URL CONVEX_SITE_URL); không gọi mạng thật.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker, { daily } from '../src/index.js';
import { sign } from '../src/token.js';
import { pickDay, questsOf, personal, addDays, weekday, mondayOf, denDayOf, isBossDay, QUESTS, BY_ID, READY, ORIGIN, COUNT, NO_FARM_SUB } from '../../src/quest/pick.js';

// ---------- Luật bốc ----------
const ALL = QUESTS.map((q) => q.id);
const cat = (id) => BY_ID.get(id).cat;
function checkDay(day, ids, ready) {
  assert.equal(ids.length, COUNT, day);
  assert.equal(new Set(ids).size, COUNT, `${day}: trùng việc`);
  for (const id of ids) assert.ok(ready.includes(id), `${day}: #${id} chưa sẵn sàng`);
  const gym = ids.filter((id) => [7, 8, 9].includes(id));
  assert.equal(gym.length, 1, `${day}: đúng 1 việc Gym`);
  if (ready.includes(9)) assert.equal(gym[0] === 9, isBossDay(day), `${day}: Boss chỉ thứ Ba / thứ Sáu`);
  else assert.equal(gym[0], 7, `${day}: đợt 1 ô Gym luôn #7`);
  const den = ids.filter((id) => cat(id) === 'den');
  assert.equal(den.length, denDayOf(day) === day ? 1 : 0, `${day}: Đền đúng 1 ngày / tuần`);
  for (const p of [[2, 3], [4, 5], [15, 16], [11, 12]]) assert.ok(ids.filter((id) => p.includes(id)).length <= 1, `${day}: ghép cặp ${p}`);
  assert.ok(ids.filter((id) => BY_ID.get(id).home).length <= 2, `${day}: tối đa 2 việc 🏡`);
  assert.ok(ids.filter((id) => BY_ID.get(id).d === 3).length <= 1, `${day}: tối đa 1 việc khó 3`);
}

for (const [name, ready] of [['đợt 1 (21 việc W + C)', READY], ['đủ 30 việc (đợt sau)', ALL]]) {
  test(`bốc 365 ngày, ${name}: 7 việc, không trùng, đúng ô Gym / Boss / Đền / cặp, tất định`, () => {
    let day = ORIGIN, lv = [0, 0, 0, 0, 0, 0], prev = [];
    const weeks = new Map();
    for (let i = 0; i < 365; i++, day = addDays(day, 1)) {
      const r = pickDay(day, ready), ids = r.ids;
      checkDay(day, ids, ready);
      lv[r.level]++;
      if (r.level === 0) { // đủ luật: cân bằng, độ khó, không lặp 2 ngày trước (trừ ô Gym)
        const n = (c) => ids.filter((id) => cat(id) === c).length, s = ids.reduce((a, id) => a + BY_ID.get(id).d, 0);
        assert.ok(n('game') >= 3 && n('pet') >= 1 && n('farm') >= 1, `${day}: cân bằng`);
        assert.ok(s >= 9 && s <= 12, `${day}: tổng khó ${s}`);
        for (const id of ids) if (![7, 8, 9].includes(id) && cat(id) !== 'den') assert.ok(!prev.flat().includes(id), `${day}: #${id} lặp 2 ngày trước`); // ô Gym, ô Đền cố định: không áp luật không lặp
      }
      prev = [ids, prev[0] || []];
      const wk = mondayOf(day); weeks.set(wk, (weeks.get(wk) || 0) + ids.filter((id) => cat(id) === 'den').length);
    }
    for (const [wk, n] of weeks) if (addDays(wk, 6) < day && wk >= ORIGIN) assert.equal(n, 1, `tuần ${wk}: Đền đúng 1 lần`);
    assert.ok(lv[0] >= 330, `đa số ngày đủ luật (bậc 0): ${lv}`);
    assert.deepEqual(questsOf('2026-12-24', ready), pickDay('2026-12-24', ready).ids); // cache = tính lại
  });
}

test('tất định: cùng ngày cùng bộ, tính lẻ một ngày xa (không cache) ra đúng như tính tuần tự', async () => {
  const fresh = await import(`../../src/quest/pick.js?x=${Date.now()}`); // bản module mới, cache rỗng
  for (const d of ['2027-06-01', '2026-11-18', '2026-11-17', '2026-11-10']) assert.deepEqual(fresh.questsOf(d), questsOf(d), d);
  assert.equal(weekday('2026-11-17'), 2); assert.equal(isBossDay('2026-11-17'), true); assert.equal(isBossDay('2026-11-20'), true); assert.equal(isBossDay('2026-11-18'), false);
  assert.throws(() => pickDay('2026-13-40'));
});

test('người chưa có ruộng: việc 🏡 thay lần lượt Tưới hộ → Chăm pet hàng xóm → Vuốt ve → Chào đồng nghiệp, không trùng', () => {
  const p = personal([7, 21, 24, 23, 13, 2, 25], false);
  assert.deepEqual(p.map((x) => x.id), [7, 18, 14, 23, 13, 2, 25]);
  assert.deepEqual(p.map((x) => x.sub), [null, 21, 24, null, null, null, null]);
  assert.deepEqual(personal([7, 21, 24], true).map((x) => x.id), [7, 21, 24]);
  assert.deepEqual(NO_FARM_SUB, [23, 18, 14, 25]);
});

// ---------- Worker /quest ----------
const SECRET = 'test-secret-0123456789abcdef', CONVEX = 'https://convex.test', KEY = 'top3-key-test';
let px, env, convexDone = [], convexCalls = 0, convexMode = 'ok';
const realFetch = globalThis.fetch;
const DAY = '2026-11-18', NOW = Date.parse(`${DAY}T10:00:00+07:00`);
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, { m = 1, body = {} } = {}) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: email.split('@')[0], m, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const bal = async (email) => (await env.DB.prepare('SELECT balance FROM players WHERE email = ?').bind(email).first())?.balance ?? null;
const qrows = async (email) => (await env.DB.prepare("SELECT amount, ref, day FROM ledger WHERE kind = 'quest' AND email = ? ORDER BY id").bind(email).all()).results;

// Làm "xong" mọi việc W của email trong ngày `day` bằng cách ghi thẳng bộ đếm D1 (đúng chỗ Worker đọc).
async function finishW(email, day, { farm = true, pet = true } = {}) {
  await env.DB.prepare('INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES (?, ?, 0, 0)').bind(email, email.split('@')[0]).run();
  await env.DB.prepare('UPDATE players SET day = ?, daily = ?, pet_id = ? WHERE email = ?').bind(day, JSON.stringify({ feedR: 1, strokeR: 3, cHelp: [0, 1], help: ['b@x.vn'] }), pet ? 'pet-1' : null, email).run();
  await env.DB.prepare('INSERT OR REPLACE INTO farm_users (email, name, helps, created_at) VALUES (?, ?, ?, 0)').bind(email, 'x', JSON.stringify({ day, sell: 5, water: [3], picks: 2 })).run();
  await env.DB.prepare('INSERT OR REPLACE INTO farm_inv (email, item, n) VALUES (?, ?, 10)').bind(email, `pd:${day}`).run();
  await env.DB.prepare("INSERT INTO karaoke_plays (email, name, day, period, song, sec_song, sec_sung, score, parts, at) VALUES (?, 'x', ?, 'p', 'abcdefghijk', 200, 200, 93, '[]', 0)").bind(email, day).run();
  if (farm) await env.DB.prepare('UPDATE farm_plots SET email = ?, beds = ? WHERE plot = 1').bind(email, JSON.stringify([{ c: 'raumuong' }, { c: 'hanhla' }, { c: 'carot' }, { c: null }])).run();
}

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173', CONVEX_SITE_URL: CONVEX, TOP3_SECRET: KEY };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0010_zone_visit.sql', '0011_karaoke.sql', '0015_farm.sql', '0016_farm_poop.sql', '0018_farm_inbox_q.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await px.env.DB.prepare(s).run();
  }
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith(CONVEX)) return realFetch(url, init);
    convexCalls++;
    assert.equal(String(url), `${CONVEX}/quest/check`);
    assert.equal(init.headers.Authorization, `Bearer ${KEY}`);
    const b = JSON.parse(init.body);
    if (convexMode === 'down') return new Response('err', { status: 500 });
    if (convexMode === 'wrongday') return new Response(JSON.stringify({ day: '2020-01-01', done: convexDone }), { status: 200 });
    return new Response(JSON.stringify({ day: b.day, done: convexDone }), { status: 200 });
  };
  setNow(NOW);
});
after(async () => { globalThis.fetch = realFetch; await px?.dispose(); });

test('GET /quest: 7 dòng đúng bộ hôm nay, việc W có tiến độ, việc C để máy khách hỏi Convex; chưa có pet / ruộng thì eligible = false', async () => {
  const r = await call('a@x.vn', 'GET', '/quest');
  assert.equal(r.status, 200);
  assert.equal(r.body.day, DAY); assert.equal(r.body.reward, 200); assert.equal(r.body.claimed, false); assert.equal(r.body.eligible, false);
  assert.equal(r.body.list.length, 7);
  assert.deepEqual(r.body.list.map((x) => x.id), personal(questsOf(DAY), false).map((x) => x.id));
  for (const x of r.body.list) if (x.src === 'C') assert.equal(x.done, null); else assert.equal(x.done, false);
  assert.equal((await call('g@x.vn', 'GET', '/quest', { m: 0 })).status, 403);
  assert.equal(convexCalls, 0, 'GET không gọi Convex');
});

test('nhận khi chưa đủ 7/7 → 409 chua-du, không ghi sổ, không cộng ví', async () => {
  await finishW('a@x.vn', DAY);
  convexDone = []; // việc C chưa xong
  const ids = personal(questsOf(DAY), true).map((x) => x.id), hasC = ids.some((id) => BY_ID.get(id).src === 'C');
  assert.ok(hasC, 'bộ ngày thử có việc C');
  const b0 = await bal('a@x.vn');
  const r = await call('a@x.vn', 'POST', '/quest/claim');
  assert.equal(r.status, 409); assert.equal(r.body.error, 'chua-du');
  assert.deepEqual(r.body.left.sort(), ids.filter((id) => BY_ID.get(id).src === 'C').sort());
  assert.equal(await bal('a@x.vn'), b0); assert.deepEqual(await qrows('a@x.vn'), []);
  const g = await call('a@x.vn', 'GET', '/quest');
  assert.equal(g.body.eligible, true); assert.equal(g.body.hasFarm, true);
  for (const x of g.body.list) if (x.src === 'W') assert.equal(x.done, true, `#${x.id}`);
});

test('Convex lỗi / trả sai ngày → 503, không ghi', async () => {
  convexDone = QUESTS.filter((q) => q.src === 'C').map((q) => q.id);
  for (const mode of ['down', 'wrongday']) {
    convexMode = mode;
    const r = await call('a@x.vn', 'POST', '/quest/claim');
    assert.equal(r.status, 503, mode); assert.equal(r.body.error, 'convex');
  }
  convexMode = 'ok';
  assert.deepEqual(await qrows('a@x.vn'), []);
});

test('đủ 7/7 → +200 🪷 đúng một lần; bấm lại / hai request cùng lúc → 409 da-nhan, ví không đổi', async () => {
  const b0 = await bal('a@x.vn');
  const r = await call('a@x.vn', 'POST', '/quest/claim');
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.amount, 200); assert.equal(r.body.balance, b0 + 200);
  assert.deepEqual(await qrows('a@x.vn'), [{ amount: 200, ref: `dq:${DAY}:a@x.vn`, day: DAY }]);
  const again = await call('a@x.vn', 'POST', '/quest/claim');
  assert.equal(again.status, 409); assert.equal(again.body.error, 'da-nhan');
  assert.equal((await call('a@x.vn', 'GET', '/quest')).body.claimed, true);
  // hai request song song của người khác: chỉ một lần cộng
  await finishW('c@x.vn', DAY, { farm: false });
  const c0 = await bal('c@x.vn');
  const rs = await Promise.all([call('c@x.vn', 'POST', '/quest/claim'), call('c@x.vn', 'POST', '/quest/claim')]);
  assert.deepEqual(rs.map((x) => x.status).sort(), [200, 409]);
  assert.equal(await bal('c@x.vn'), c0 + 200);
  assert.equal(await bal('a@x.vn'), b0 + 200);
});

test('trần 200 / người / ngày: dòng sổ lạ cùng ngày làm batch quay lui; hôm sau nhận lại được (bộ mới)', async () => {
  // Giả một dòng quest ref khác cùng ngày (không có đường nào ghi được; chỉ để chứng minh câu chặn trần)
  await finishW('d@x.vn', DAY);
  await env.DB.prepare("INSERT INTO ledger (email, kind, amount, ref, day, at) VALUES ('d@x.vn', 'quest', 200, 'tay:1', ?, 0)").bind(DAY).run();
  const d0 = await bal('d@x.vn');
  const r = await call('d@x.vn', 'POST', '/quest/claim');
  assert.equal(r.status, 409); assert.equal(await bal('d@x.vn'), d0);
  // Hôm sau: bộ đếm cũ hết hạn ⇒ chưa đủ; làm lại thì nhận được
  const D2 = addDays(DAY, 1);
  setNow(Date.parse(`${D2}T09:00:00+07:00`));
  assert.equal((await call('a@x.vn', 'POST', '/quest/claim')).body.error, 'chua-du');
  await finishW('a@x.vn', D2);
  const ok = await call('a@x.vn', 'POST', '/quest/claim');
  assert.equal(ok.status, 200);
  assert.deepEqual((await qrows('a@x.vn')).map((x) => x.day), [DAY, D2]);
  setNow(NOW);
});

test('người chưa có ruộng: bộ đã thay việc 🏡, nhận vẫn được khi xong bộ đã thay', async () => {
  const D3 = addDays(DAY, 3); // tìm một ngày có việc 🏡 trong 10 ngày tới
  let day = D3;
  for (let i = 0; i < 10 && !questsOf(day).some((id) => BY_ID.get(id).home); i++) day = addDays(day, 1);
  setNow(Date.parse(`${day}T09:00:00+07:00`));
  const g = await call('e@x.vn', 'GET', '/quest');
  assert.ok(g.body.list.some((x) => x.sub), 'có dòng thay');
  assert.ok(!g.body.list.some((x) => BY_ID.get(x.id).home), 'không còn việc 🏡');
  await finishW('e@x.vn', day, { farm: false });
  const r = await call('e@x.vn', 'POST', '/quest/claim');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  setNow(NOW);
});

test(': còn việc W chưa xong → 409 chua-du ngay, KHÔNG gọi Convex', async () => {
  setNow(NOW);
  const ids = personal(questsOf(DAY), false).map((x) => x.id);
  assert.ok(ids.some((id) => BY_ID.get(id).src === 'W'), 'bộ ngày thử có việc W');
  await env.DB.prepare("INSERT INTO players (email, name, seen_at, created_at, pet_id) VALUES ('f@x.vn', 'f', 0, 0, 'pet-f')").run(); // có pet, chưa làm gì
  const n0 = convexCalls;
  const r = await call('f@x.vn', 'POST', '/quest/claim');
  assert.equal(r.status, 409); assert.equal(r.body.error, 'chua-du');
  assert.ok(r.body.left.every((id) => BY_ID.get(id).src === 'W'));
  assert.equal(convexCalls, n0, 'không gọi Convex khi W chưa đủ');
  // đủ W thì mới gọi Convex đúng 1 lần
  await finishW('f@x.vn', DAY, { farm: false });
  convexDone = QUESTS.filter((q) => q.src === 'C').map((q) => q.id);
  assert.equal((await call('f@x.vn', 'POST', '/quest/claim')).status, 200);
  assert.equal(convexCalls, n0 + 1);
});

test(': chưa có pet lẫn ruộng → 409 chua-mo, không gọi Convex, không cộng ví', async () => {
  setNow(NOW);
  await finishW('h@x.vn', DAY, { farm: false, pet: false });
  const n0 = convexCalls, b0 = await bal('h@x.vn');
  const r = await call('h@x.vn', 'POST', '/quest/claim');
  assert.equal(r.status, 409); assert.equal(r.body.error, 'chua-mo');
  assert.equal(convexCalls, n0); assert.equal(await bal('h@x.vn'), b0); assert.deepEqual(await qrows('h@x.vn'), []);
  assert.equal((await call('h@x.vn', 'GET', '/quest')).body.eligible, false);
});

test('nhận bù hôm qua tới 12:00: làm 23:50, cron 00:00 chụp số W, bộ đếm về 0 vẫn nhận được lúc 00:10; 12:05 hết hạn; nhận đúng một lần', async () => {
  const D = '2026-11-25', D1 = addDays(D, 1), at = (day, hm) => Date.parse(`${day}T${hm}:00+07:00`);
  convexMode = 'ok'; convexDone = QUESTS.filter((q) => q.src === 'C').map((q) => q.id);
  setNow(at(D, '23:50'));
  await finishW('n@x.vn', D, { farm: false });
  await finishW('o@x.vn', D, { farm: false });
  await daily({ ...env, PET_FAKE_NOW: String(at(D1, '00:00')) }, at(D1, '00:00')); // cron 00:00: chụp W hôm qua TRƯỚC khi xoá pd
  assert.equal(await env.DB.prepare('SELECT n FROM farm_inv WHERE item = ?').bind(`pd:${D}`).first(), null, 'cron đã xoá pd hôm qua');
  assert.ok(await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(`qw:${D}`).first(), 'có bản chụp qw:<hôm qua>');
  // lần ghi đầu ngày mới làm bộ đếm hôm qua về 0 (như /act, /farm)
  await env.DB.prepare("UPDATE players SET day = ?, daily = '{}' WHERE email IN ('n@x.vn', 'o@x.vn')").bind(D1).run();
  await env.DB.prepare("UPDATE farm_users SET helps = '{}' WHERE email IN ('n@x.vn', 'o@x.vn')").run();
  setNow(at(D1, '00:10'));
  const g = await call('n@x.vn', 'GET', '/quest');
  assert.equal(g.body.day, D1); assert.equal(g.body.prev.day, D); assert.equal(g.body.prev.claimed, false);
  for (const x of g.body.prev.list) if (x.src === 'W') assert.equal(x.done, true, `hôm qua #${x.id}`);
  assert.equal((await call('n@x.vn', 'POST', '/quest/claim')).body.error, 'chua-du', 'hôm nay chưa làm gì');
  const b0 = await bal('n@x.vn');
  const r = await call('n@x.vn', 'POST', '/quest/claim', { body: { day: D } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.day, D); assert.equal(await bal('n@x.vn'), b0 + 200);
  assert.equal((await call('n@x.vn', 'POST', '/quest/claim', { body: { day: D } })).body.error, 'da-nhan');
  assert.equal((await call('n@x.vn', 'GET', '/quest')).body.prev.claimed, true);
  assert.deepEqual((await qrows('n@x.vn')).map((x) => [x.day, x.ref]), [[D, `dq:${D}:n@x.vn`]]);
  // 12:05: hôm qua hết hạn
  setNow(at(D1, '12:05'));
  const o0 = await bal('o@x.vn');
  const late = await call('o@x.vn', 'POST', '/quest/claim', { body: { day: D } });
  assert.equal(late.status, 409); assert.equal(late.body.error, 'het-han'); assert.equal(await bal('o@x.vn'), o0);
  assert.equal((await call('o@x.vn', 'GET', '/quest')).body.prev, null);
  // ngày khác hôm nay / hôm qua → 400
  assert.equal((await call('o@x.vn', 'POST', '/quest/claim', { body: { day: addDays(D, -1) } })).status, 400);
  assert.equal((await call('o@x.vn', 'POST', '/quest/claim', { body: { day: 5 } })).status, 400);
  setNow(NOW);
});

test('#18 Chăm pet hàng xóm (CS-20261114-08): GET /quest tính vuốt / chơi pet người khác; cron qw:<hôm qua> ra cùng số với GET hôm đó', async () => {
  const D = '2026-11-28', D1 = addDays(D, 1), at = (day, hm) => Date.parse(`${day}T${hm}:00+07:00`);
  const pl = (email, daily) => env.DB.prepare("INSERT OR REPLACE INTO players (email, name, seen_at, created_at, pet_id, day, daily) VALUES (?, 'x', 0, 0, 'pet-q', ?, ?)").bind(email, D, JSON.stringify(daily)).run();
  await pl('q1@x.vn', { strokeO: ['pet-a'] }); // chỉ vuốt (lượt làm trước bản sửa: chưa có careO)
  await pl('q2@x.vn', { careO: ['pet-b'] }); // chơi / cho ăn / dọn sau bản sửa
  await pl('q3@x.vn', { help: [], strokeO: [], careO: [] }); // không làm gì
  setNow(at(D, '22:00'));
  const { wCounts } = await import('../src/quest.js');
  const have = {};
  for (const e of ['q1@x.vn', 'q2@x.vn', 'q3@x.vn']) have[e] = (await wCounts(env.DB, e, D)).have[18];
  assert.deepEqual(have, { 'q1@x.vn': 1, 'q2@x.vn': 1, 'q3@x.vn': 0 });
  const g = await call('q1@x.vn', 'GET', '/quest'), row = g.body.list.find((x) => x.id === 18);
  if (row) assert.equal(row.done, true); // bộ ngày D có #18 thì phải xong
  await daily({ ...env, PET_FAKE_NOW: String(at(D1, '00:00')) }, at(D1, '00:00'));
  const snap = JSON.parse((await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(`qw:${D}`).first()).v);
  for (const e of Object.keys(have)) assert.equal(snap[e]?.h?.[18] ?? 0, have[e], `qw ${e}`);
  setNow(NOW);
});
