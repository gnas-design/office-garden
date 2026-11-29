// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Công Đức dọn lẻ + top 2 / 3 Chiến thần trên D1 local
// pet mình +1 🪷 / 4 cục, pet người khác +1 🪷 / 3 cục, phần dư cộng dồn trong ngày VN, sang ngày về 0;
// KHÔNG trần ngày (bỏ 8 / 12) và không tính / không kẹp trong trần 300 / ngày; nguồn khác vẫn kẹp 300
// top 2 / 3 hôm qua 15 / 10 🪷 trao lười cùng batch top 1 (ledger 'title', một lần). Ledger 'clean_own' / 'clean_help' ghi cùng batch /act.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart, vnDay } from '../src/time.js';

const SECRET = 'test-secret-0123456789abcdef', HOUR = 3_600_000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * HOUR + mm * 60_000; // 2026-11-02 là thứ Hai
let px, env, aidN = 0, rows = 0, T = 0;
const aid = () => `cc-${++aidN}-xxxxxxxx`;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
async function call(email, method, path, body) {
  const iat = Math.floor(Number(env.PET_FAKE_NOW) / 1000);
  const t = await sign('v1.', { e: email, n: email.split('@')[0], m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const one = (sql, ...b) => env.DB.prepare(sql).bind(...b).first();
const bal = async (e) => (await one('SELECT balance FROM players WHERE email = ?', e)).balance;
const sumLed = async (e, kind, day) => (await one('SELECT COALESCE(SUM(amount), 0) AS s, COUNT(*) AS k FROM ledger WHERE email = ? AND kind = ? AND day = ?', e, kind, day));
// n cục mới (< 3 giờ, dọn lẻ được), pet coi như đã được chăm hôm nay; upd_at = bây giờ nên advance() không đẻ thêm cục.
const setPoop = (id, n) => {
  const now = Number(env.PET_FAKE_NOW), poops = Array.from({ length: n }, (_, i) => now - (n - i) * 60_000);
  return env.DB.prepare("UPDATE pets SET poop = ?, poops = ?, poop_acc = 0, upd_at = ?, care_at = ?, care_day = ?, status = 'ok', ver = ver + 1 WHERE id = ?").bind(n, JSON.stringify(poops), now, now, vnDay(now), id).run();
};
// Mỗi lô cách nhau 1 phút (giới hạn 20 hành động / phút, 30 POST / phút).
const clean = async (email, pet, n, day) => {
  setNow(at(day, 10) + (T += 60_000));
  const r = await call(email, 'POST', '/act', { aid: aid(), acts: [{ t: 'clean', pet, dt: 0, n }] });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.results[0].ok, true, JSON.stringify(r.body.results));
  return r.body.results[0];
};
let ids;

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
  for (const [e, name, breed] of [['lan@x.vn', 'Mướp', 'mainecoon'], ['hung@x.vn', 'Vện', 'fold'], ['tu@x.vn', 'Bông', 'sphynx'], ['nhan@x.vn', 'Na', 'mainecoon']]) {
    const r = await call(e, 'POST', '/adopt', { aid: aid(), species: 'cat', breed, name });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  const g = (await call('lan@x.vn', 'GET', '/garden')).body;
  ids = { lan: g.pets.find((x) => x.mine).id, hung: g.pets.find((x) => x.ownerName === 'hung').id };
});
after(async () => { await px?.dispose(); });

test('pet mình: 4 cục +1 🪷, 8 cục +2, phần dư cộng dồn, KHÔNG trần ngày; ledger clean_own', async () => {
  const D = '2026-11-03'; T = 0;
  setNow(at(D, 10)); await setPoop(ids.lan, 16);
  const b0 = await bal('lan@x.vn');
  assert.equal((await clean('lan@x.vn', ids.lan, 4, D)).cc, 1); // 4 cục: +1
  assert.equal((await clean('lan@x.vn', ids.lan, 3, D)).cc, undefined); // 3 cục: chưa đủ, dư 3
  assert.equal((await clean('lan@x.vn', ids.lan, 1, D)).cc, 1); // dư 3 + 1 = 4: +1 → 8 cục = +2
  assert.equal(await bal('lan@x.vn'), b0 + 2);
  await setPoop(ids.lan, 16); assert.equal((await clean('lan@x.vn', ids.lan, 15, D)).cc, 3); // 15 cục: +3, dư 3 (đã 5)
  await setPoop(ids.lan, 16); assert.equal((await clean('lan@x.vn', ids.lan, 15, D)).cc, 4); // 18 cục: +4 (trần 8 cũ đã bỏ) → 9, dư 2
  await setPoop(ids.lan, 16); assert.equal((await clean('lan@x.vn', ids.lan, 15, D)).cc, 4); // 17 cục: +4 → 13, dư 1
  await setPoop(ids.lan, 16); assert.equal((await clean('lan@x.vn', ids.lan, 15, D)).cc, 4); // 16 cục: +4 → 17
  const l = await sumLed('lan@x.vn', 'clean_own', D);
  assert.equal(l.s, 17); assert.equal(l.k, 6); // 6 lô có thưởng = 6 dòng sổ, lô không thưởng không ghi sổ
  assert.equal(await bal('lan@x.vn'), b0 + 17);
  assert.equal((await sumLed('lan@x.vn', 'pet', D)).s, 0); // không lẫn vào ledger 'pet'
});

test('pet người khác: 4 cục +1 🪷 như pet mình (trước 3 cục), dọn hết không còn +3 cũ; ledger clean_help', async () => {
  const D = '2026-11-04'; T = 0;
  setNow(at(D, 10)); await setPoop(ids.lan, 4);
  const b0 = await bal('hung@x.vn');
  const r1 = await clean('hung@x.vn', ids.lan, 4, D); // dọn hết 4 cục pet Lan: chỉ +1 (luật cũ "dọn hết +3, ≤ 3 pet" đã bỏ)
  assert.equal(r1.coin, 1); assert.equal(r1.cc, 1);
  await setPoop(ids.lan, 16);
  assert.equal((await clean('hung@x.vn', ids.lan, 3, D)).cc, undefined); // 3 cục chưa đủ (luật cũ 3 cục = +1 đã bỏ), dư 3
  assert.equal((await clean('hung@x.vn', ids.lan, 1, D)).cc, 1); // 3 + 1 = 4: +1
  await setPoop(ids.lan, 16); assert.equal((await clean('hung@x.vn', ids.lan, 15, D)).cc, 3); // 15: +3, dư 3 → 5
  await setPoop(ids.lan, 16); assert.equal((await clean('hung@x.vn', ids.lan, 15, D)).cc, 4); // 18: +4, dư 2 → 9
  await setPoop(ids.lan, 16); assert.equal((await clean('hung@x.vn', ids.lan, 15, D)).cc, 4); // 17: +4, dư 1 → 13
  assert.equal((await sumLed('hung@x.vn', 'clean_help', D)).s, 13);
  assert.equal(await bal('hung@x.vn'), b0 + 13);
  // không ăn trần 20 giúp chăm: hôm nay Hùng vẫn cho ăn giùm được thưởng 10
  await env.DB.prepare('UPDATE pets SET no = 10, ver = ver + 1 WHERE id = ?').bind(ids.lan).run();
  setNow(at(D, 10) + (T += 60_000));
  const f = await call('hung@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'feed', pet: ids.lan, dt: 0 }] });
  assert.equal(f.body.results[0].coin, 10);
});

test('trần chăm 200 (hạ từ 300): đã chạm 200 vẫn nhận 🪷 dọn lẻ; dọn lẻ không ăn vào 200 của nguồn khác; nguồn khác vẫn bị kẹp', async () => {
  const D = '2026-11-10'; T = 0;
  setNow(at(D, 10));
  const setDailyCoin = async (e, c) => { // giả lập đã nhận c 🪷 từ nguồn có trần hôm nay
    const row = await one('SELECT daily, day FROM players WHERE email = ?', e), d = row.day === D ? JSON.parse(row.daily) : { aids: [] };
    d.coin = c; await env.DB.prepare('UPDATE players SET daily = ?, day = ?, ver = ver + 1 WHERE email = ?').bind(JSON.stringify(d), D, e).run();
  };
  const dailyCoin = async (e) => JSON.parse((await one('SELECT daily FROM players WHERE email = ?', e)).daily).coin;
  await setDailyCoin('lan@x.vn', 200); await setPoop(ids.lan, 16);
  const b0 = await bal('lan@x.vn');
  assert.equal((await clean('lan@x.vn', ids.lan, 8, D)).cc, 2); // đã đủ 200 vẫn +2 🪷 dọn lẻ
  assert.equal(await bal('lan@x.vn'), b0 + 2);
  assert.equal(await dailyCoin('lan@x.vn'), 200); // không cộng vào bộ đếm trần chăm
  // Hùng: 190 / 200, dọn giúp 8 cục (+2 🪷 dọn lẻ) rồi cho ăn giùm (+10, nguồn có trần) → vẫn còn 10 chỗ trong 200, nhận đủ 10
  await setDailyCoin('hung@x.vn', 190); await setPoop(ids.lan, 16);
  assert.equal((await clean('hung@x.vn', ids.lan, 8, D)).cc, 2);
  assert.equal(await dailyCoin('hung@x.vn'), 190);
  await env.DB.prepare('UPDATE pets SET no = 10, ver = ver + 1 WHERE id = ?').bind(ids.lan).run();
  setNow(at(D, 10) + (T += 60_000));
  const f = await call('hung@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'feed', pet: ids.lan, dt: 0 }] });
  assert.equal(f.body.results[0].coin, 10); assert.equal(await dailyCoin('hung@x.vn'), 200);
  // Tú: 195 / 200, cho ăn giùm +10 → bị kẹp còn 5 (nguồn khác vẫn kẹp đúng như cũ)
  await setDailyCoin('tu@x.vn', 195);
  await env.DB.prepare('UPDATE pets SET no = 10, ver = ver + 1 WHERE id = ?').bind(ids.lan).run();
  setNow(at(D, 10) + (T += 60_000));
  const f2 = await call('tu@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'feed', pet: ids.lan, dt: 0 }] });
  assert.equal(f2.body.results[0].coin, 5); assert.equal(await dailyCoin('tu@x.vn'), 200);
});

test('trần hốt phân 150 🪷 / người / ngày: dọn lẻ + dọn chung cộng chung, phần vượt bỏ', async () => {
  const D = '2026-11-17'; T = 0; setNow(at(D, 10));
  await env.DB.prepare("INSERT INTO ledger (email, kind, amount, ref, day, at, note) VALUES ('lan@x.vn', 'pile', 100, 'cap:1:lan', ?1, ?2, 'Dọn chung'), ('lan@x.vn', 'clean_help', 48, 'cap:2:lan', ?1, ?2, 'Dọn phân giúp')").bind(D, at(D, 9)).run(); // đã 148 hôm nay
  await setPoop(ids.lan, 16);
  const r = await clean('lan@x.vn', ids.lan, 16, D); // 16 cục = 4 🪷, còn chỗ 2
  assert.equal(r.cc, 2); assert.equal((await sumLed('lan@x.vn', 'clean_own', D)).s, 2); // (ví có thể nhận streak riêng, nên kiểm theo sổ)
  await setPoop(ids.lan, 16);
  const b1 = await bal('lan@x.vn');
  assert.equal((await clean('lan@x.vn', ids.lan, 8, D)).cc, undefined); // đã đủ 150: không thêm, không dòng sổ
  assert.equal(await bal('lan@x.vn'), b1); assert.equal((await sumLed('lan@x.vn', 'clean_own', D)).k, 1);
  assert.equal((await one("SELECT SUM(amount) AS s FROM ledger WHERE email = 'lan@x.vn' AND day = ? AND kind IN ('clean_own', 'clean_help', 'pile')", D)).s, 150);
});

test('dọn chung (pile): mỗi người 1 🪷 / 2 cục, trần hốt phân 150 / người / ngày kiểm trên máy chủ, không vào trần chăm 200, mỗi đám chỉ ghi sổ một lần', async () => {
  const D = '2026-11-11'; T = 0;
  const now = at(D, 15); setNow(now);
  // 3 cục 4 giờ tuổi (đám 👥2) trên pet của Lan; Tú và Nhàn dọn chung
  const ts = [now - 4 * HOUR, now - 4 * HOUR + 60_000, now - 4 * HOUR + 120_000];
  await env.DB.prepare("UPDATE pets SET poop = 3, poops = ?, poop_acc = 0, upd_at = ?, care_at = ?, care_day = ?, status = 'ok', ver = ver + 1 WHERE id = ?").bind(JSON.stringify(ts), now, now, D, ids.lan).run();
  await env.DB.prepare("INSERT INTO ledger (email, kind, amount, ref, day, at, note) VALUES ('tu@x.vn', 'pile', 150, 'old:1:tu@x.vn', ?, ?, 'Dọn chung')").bind(D, now - HOUR).run(); // Tú đã đủ trần hốt phân 150 hôm nay
  const b0 = await bal('tu@x.vn');
  const act = (e, taps) => call(e, 'POST', '/act', { aid: aid(), acts: [{ t: 'pile', pet: ids.lan, pile: ts[0], dt: 0, taps, ms: 6000 }] });
  assert.equal((await act('tu@x.vn', 20)).body.results[0].wait, true);
  setNow(now + 2000);
  const r = await act('nhan@x.vn', 10); assert.equal(r.body.results[0].cleared, true); assert.equal(r.body.results[0].coin, 1); // 👥2: 3 cục / 2 = 1 🪷 mỗi người (không chia theo cú)
  assert.equal(await bal('tu@x.vn'), b0); // Tú đã đủ 150: không dòng sổ, không cộng ví
  assert.equal((await sumLed('tu@x.vn', 'pile', D)).s, 150);
  assert.equal((await sumLed('nhan@x.vn', 'pile', D)).s, 1);
  assert.equal((await one("SELECT COUNT(*) AS k FROM ledger WHERE kind = 'pile' AND ref = ?", `${ids.lan}:${ts[0]}:nhan@x.vn`)).k, 1); // ref = <pet>:<cục già nhất của đám>:<email> (UNIQUE)
  const dc = JSON.parse((await one('SELECT daily FROM players WHERE email = ?', 'tu@x.vn')).daily).coin || 0;
  assert.equal(dc, 0); // không cộng vào bộ đếm trần 300
  setNow(now + 4000);
  assert.equal((await act('tu@x.vn', 20)).body.results[0].why, 'done'); // đám đã sạch: không ghi lần hai
  assert.equal(await bal('tu@x.vn'), b0); assert.equal((await sumLed('nhan@x.vn', 'pile', D)).s, 1);
});

test('phần dư không qua ngày mới', async () => {
  T = 0; setNow(at('2026-11-05', 10)); await setPoop(ids.lan, 16);
  assert.equal((await clean('lan@x.vn', ids.lan, 3, '2026-11-05')).cc, undefined); // dư 3 hôm nay
  assert.equal((await clean('hung@x.vn', ids.lan, 3, '2026-11-05')).cc, undefined); // dư 3 hôm nay
  T = 0; setNow(at('2026-11-06', 10)); await setPoop(ids.lan, 16);
  assert.equal((await clean('lan@x.vn', ids.lan, 1, '2026-11-06')).cc, undefined); // dư hôm qua đã về 0: 1 cục chưa đủ
  assert.equal((await clean('hung@x.vn', ids.lan, 1, '2026-11-06')).cc, undefined);
  assert.equal((await clean('lan@x.vn', ids.lan, 3, '2026-11-06')).cc, 1); // 1 + 3 = 4
  assert.equal((await clean('hung@x.vn', ids.lan, 3, '2026-11-06')).cc, 1); // 1 + 3 = 4 (4 cục như pet mình)
});

test('đo dòng ghi D1: lô clean có thưởng chỉ thêm 1 dòng ledger (4 rows_written gồm chỉ mục); lô không thưởng không thêm', async () => {
  const D = '2026-11-09'; T = 0; setNow(at(D, 10)); await setPoop(ids.lan, 16);
  let r0 = rows; await clean('lan@x.vn', ids.lan, 3, D); const own0 = rows - r0; // không thưởng (dư 3)
  r0 = rows; assert.equal((await clean('lan@x.vn', ids.lan, 1, D)).cc, 1); const own1 = rows - r0; // +1
  r0 = rows; await clean('hung@x.vn', ids.lan, 3, D); const help0 = rows - r0;
  r0 = rows; assert.equal((await clean('hung@x.vn', ids.lan, 1, D)).cc, 1); const help1 = rows - r0;
  console.log(`  [đo] lô clean pet mình: ${own0} dòng (không 🪷) / ${own1} dòng (+1 🪷); pet người khác: ${help0} / ${help1}`);
  // Chênh đúng 1 dòng sổ: D1 tính rows_written cả chỉ mục, một INSERT ledger = 4 (bảng + ledger_email_id + ledger_day_kind + UNIQUE(kind, ref)).
  assert.equal(own1 - own0, 4); assert.equal(help1 - help0, 4);
  assert.equal((await sumLed('lan@x.vn', 'clean_own', D)).k, 1); assert.equal((await sumLed('hung@x.vn', 'clean_help', D)).k, 1);
});

test('top 2 / 3 Chiến thần hôm qua: 30 / 20 🪷 (top 1: 50), trao một lần cùng top 1, hạng 4 không có', async () => {
  const D = '2026-11-12';
  await env.DB.prepare('INSERT INTO clean_stats (day, email, n, at) VALUES (?, ?, 9, 1), (?, ?, 7, 1), (?, ?, 5, 1), (?, ?, 3, 1), (?, ?, 2, 1)')
    .bind(D, 'lan@x.vn', D, 'hung@x.vn', D, 'tu@x.vn', D, 'nhan@x.vn', D, 'khach@x.vn').run();
  const b = { lan: await bal('lan@x.vn'), hung: await bal('hung@x.vn'), tu: await bal('tu@x.vn'), mai: await bal('nhan@x.vn') };
  setNow(at('2026-11-13', 8));
  const s = await call('khach@x.vn', 'GET', '/garden/summary');
  assert.equal(s.body.titles.cleaner.name, 'lan'); assert.equal(s.body.titles.cleaner.reward, 50);
  await call('hung@x.vn', 'GET', '/garden'); setNow(at('2026-11-13', 8, 5)); await call('tu@x.vn', 'GET', '/garden/summary'); // đọc lại: không trao lần hai
  assert.equal(await bal('lan@x.vn'), b.lan + 50); assert.equal(await bal('hung@x.vn'), b.hung + 30); assert.equal(await bal('tu@x.vn'), b.tu + 20); assert.equal(await bal('nhan@x.vn'), b.mai);
  const led = (await env.DB.prepare("SELECT email, amount, ref FROM ledger WHERE kind = 'title' AND ref LIKE ? ORDER BY ref").bind(`${D}%`).all()).results;
  assert.deepEqual(led.map((x) => [x.ref, x.email, x.amount]), [[D, 'lan@x.vn', 50], [`${D}:2`, 'hung@x.vn', 30], [`${D}:3`, 'tu@x.vn', 20]]);
  assert.equal((await one("SELECT COUNT(*) AS k FROM badges WHERE kind = 'chien-than' AND data LIKE ?", `%${D}%`)).k, 1); // huy hiệu chỉ top 1
});

test('top 2 / 3 chưa có hàng người chơi: không ghi sổ, không lỗi', async () => {
  const D = '2026-11-16';
  await env.DB.prepare('INSERT INTO clean_stats (day, email, n, at) VALUES (?, ?, 9, 1), (?, ?, 7, 1)').bind(D, 'lan@x.vn', D, 'ma@x.vn').run();
  const b = await bal('lan@x.vn');
  setNow(at('2026-11-17', 8));
  assert.equal((await call('khach@x.vn', 'GET', '/garden/summary')).body.titles.cleaner.reward, 50);
  assert.equal(await bal('lan@x.vn'), b + 50);
  assert.equal((await one("SELECT COUNT(*) AS k FROM ledger WHERE kind = 'title' AND ref = ?", `${D}:2`)).k, 0);
});
