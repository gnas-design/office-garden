// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🥚 Trứng mùa → 🦇 Píp (src/egg.js, POST /egg/claim, POST /egg/warm) trên D1 local như shop-hw.test.mjs. Đồng hồ giả PET_FAKE_NOW.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker, { daily } from '../src/index.js';
import { sign } from '../src/token.js';
import { dayStart } from '../src/time.js';
import { EGG, BIP, HATCH_MS, WARM_MS, PLAY_COOLDOWN_MS, PLAY_REDUCE_MS, appearAt, eggState } from '../src/egg.js';

const SECRET = 'test-secret-0123456789abcdef', HOUR = 3_600_000, MIN = 60_000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * HOUR + mm * MIN;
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
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
let n = 0;
const aid = () => `egg-${++n}-xxxxxxxx`;
const garden = async (e) => (await call(e, 'GET', '/garden')).body;
const claim = (e, extra = {}) => call(e, 'POST', '/egg/claim', { aid: aid(), x: 1.5, z: -2, ...extra });
const warm = (e) => call(e, 'POST', '/egg/warm', { aid: aid() });
async function writes(fn) { W.stmts = 0; W.rows = 0; const r = await fn(); return { r, ...W }; }
const APPEAR = appearAt(new Map());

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
  setNow(at('2026-10-29', 8)); // an, binh, dung có pet thường; chi, em chưa có
  for (const [e, name] of [['an@x.vn', 'Mướp'], ['binh@x.vn', 'Lu'], ['dung@x.vn', 'Vàng']]) {
    assert.equal((await call(e, 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'sphynx', name })).status, 200);
  }
});
after(async () => { await px?.dispose(); });

test('EGG mặc định: 30/10 trong [from, to (18:15 đúng, khung đọc 18:00–18:30), hết mùa wild / nest thành gone', () => {
  assert.equal(EGG.day, '2026-10-30');
  const hm = (s) => s.split(':').map(Number);
  if (EGG.from === EGG.to) { const [h, m, s = 0] = hm(EGG.from); assert.equal(APPEAR, at('2026-10-30', h, m) + s * 1000); } // giờ cố định tới giây
  else assert.ok(APPEAR >= at('2026-10-30', ...hm(EGG.from)) && APPEAR < at('2026-10-30', ...hm(EGG.to)));
  assert.equal(APPEAR, at('2026-10-30', 18, 15)); // đúng 18:15:00
  assert.ok(APPEAR >= at('2026-10-30', 18, 0) && APPEAR < at('2026-10-30', 18, 30)); // nằm trong khung EGG_SHOW
  assert.equal(eggState(null, at('2026-11-02', 23, 59), new Map()), 'wild');
  assert.equal(eggState(null, at('2026-11-03'), new Map()), 'gone'); // trứng chưa ai nhặt biến mất
  assert.equal(eggState({ state: 'nest' }, at('2026-11-03'), new Map()), 'gone');
  assert.equal(eggState({ state: 'hatched' }, at('2026-11-05'), new Map()), 'hatched'); // Píp đã nở ở lại
});

test('trước giờ xuất hiện: soon, claim 409 chua, không ghi', async () => {
  setNow(APPEAR - 1000);
  const g = await garden('chi@x.vn');
  assert.equal(g.egg.state, 'soon');
  // trước khi rơi KHÔNG lộ giờ thật / vị trí; chỉ khung EGG_SHOW 18:00–18:30
  assert.equal(g.egg.appearAt, undefined); assert.equal(g.egg.seed, undefined);
  assert.deepEqual(g.egg.win, [at('2026-10-30', 18, 0), at('2026-10-30', 18, 30)]);
  const { r, stmts } = await writes(() => claim('chi@x.vn'));
  assert.deepEqual([r.status, r.body.error], [409, 'chua']);
  assert.equal(stmts, 0);
});

test('wild: người đầu thắng (2 câu ghi + players), người sau 409 het kèm tên, gửi lại → dup', async () => {
  setNow(APPEAR + 5000);
  assert.equal((await garden('em@x.vn')).egg.state, 'wild');
  const tw = await writes(() => claim('Test@example.com')); // tài khoản test (testers.js): 409, không ghi, trứng vẫn wild
  assert.equal(tw.r.status, 409); assert.equal(tw.r.body.error, 'test'); assert.equal(tw.stmts, 0);
  const { r, stmts } = await writes(() => claim('chi@x.vn'));
  assert.equal(r.status, 200);
  assert.equal(r.body.egg.state, 'incubating');
  assert.equal(r.body.egg.holder, 'chi');
  assert.equal(r.body.egg.mine, true);
  assert.equal(r.body.egg.hatchAt, APPEAR + 5000 + HATCH_MS);
  assert.equal(r.body.farewell, null);
  assert.ok(stmts <= 7, `claim ghi ${stmts} câu`); // kv + ledger egg + players(+guard) + adopt_queue + bump
  const late = await claim('em@x.vn');
  assert.deepEqual([late.status, late.body.error, late.body.by], [409, 'het', 'chi']);
  assert.equal((await claim('chi@x.vn')).body.dup, true);
  const me = (await garden('chi@x.vn')).me;
  assert.ok(me.petId); // players.pet_id = id Píp cấp sẵn
  assert.equal((await call('chi@x.vn', 'POST', '/adopt', { aid: aid(), species: 'cat', breed: 'fold', name: 'Mèo' })).body.error, 'has-pet'); // không có 2 pet
});

test('sưởi trứng: 2 người −40 phút, cùng người cùng ngày 409, chủ cũng được, ngày mới được lại', async () => {
  setNow(APPEAR + 10 * MIN);
  const h0 = (await garden('an@x.vn')).egg.hatchAt;
  const { r, stmts } = await writes(() => warm('an@x.vn'));
  assert.equal(r.status, 200);
  assert.ok(stmts <= 4, `warm ghi ${stmts} câu`); // ledger + kv + guard + bump
  assert.equal((await warm('binh@x.vn')).status, 200);
  const g = await garden('an@x.vn');
  assert.equal(g.egg.hatchAt, h0 - 2 * WARM_MS);
  assert.equal(g.egg.warmedToday, true);
  assert.deepEqual(g.egg.warmers, ['an', 'binh']);
  assert.deepEqual([g.egg.warmToday, g.egg.warmTotal], [2, 2]);
  assert.ok(!JSON.stringify(g.egg).includes('@')); // không lộ email
  assert.equal((await warm('an@x.vn')).body.error, 'da-suoi');
  assert.equal((await warm('chi@x.vn')).status, 200); // chủ trứng
  setNow(at('2026-10-31', 9)); // ngày VN mới
  assert.equal((await garden('an@x.vn')).egg.warmedToday, false);
  assert.equal((await warm('an@x.vn')).status, 200);
  const g2 = (await garden('an@x.vn')).egg;
  assert.deepEqual([g2.hatchAt, g2.warmToday, g2.warmTotal], [h0 - 4 * WARM_MS, 1, 4]);
});

test('chơi với trứng: chỉ chủ, −1 giờ, cooldown 1 giờ, cộng dồn với sưởi', async () => {
  setNow(at('2026-10-31', 9, 30));
  const h0 = (await garden('chi@x.vn')).egg.hatchAt;
  assert.equal((await call('an@x.vn', 'POST', '/egg/play', { aid: aid() })).body.error, 'not-mine');
  const { r, stmts } = await writes(() => call('chi@x.vn', 'POST', '/egg/play', { aid: aid() }));
  assert.equal(r.status, 200);
  assert.equal(r.body.egg.hatchAt, h0 - PLAY_REDUCE_MS);
  assert.ok(stmts <= 2, `play ghi ${stmts} câu`); // UPDATE kv + guard
  setNow(at('2026-10-31', 10));
  const again = await call('chi@x.vn', 'POST', '/egg/play', { aid: aid() });
  assert.deepEqual([again.status, again.body.error, again.body.next], [409, 'cho', at('2026-10-31', 9, 30) + PLAY_COOLDOWN_MS]);
  const g = (await garden('chi@x.vn')).egg;
  assert.deepEqual([g.lastPlayAt, g.playNext], [at('2026-10-31', 9, 30), at('2026-10-31', 10, 30)]);
  assert.equal((await garden('an@x.vn')).egg.playNext, undefined); // chỉ chủ thấy
  assert.equal((await garden('an@x.vn')).egg.plays, 1); // số lần chơi: mọi người thấy
  assert.equal((await warm('binh@x.vn')).status, 200); // sưởi của bạn cộng dồn
  setNow(at('2026-10-31', 10, 30));
  assert.equal((await call('chi@x.vn', 'POST', '/egg/play', { aid: aid() })).status, 200);
  const g2 = (await garden('chi@x.vn')).egg;
  assert.deepEqual([g2.hatchAt, g2.plays], [h0 - 2 * PLAY_REDUCE_MS - WARM_MS, 2]);
});

test('nở đúng hatchAt: Píp ô 21, loài bat, là pet duy nhất của chủ; ngoài trần 20', async () => {
  const hatchAt = (await garden('chi@x.vn')).egg.hatchAt;
  setNow(hatchAt - 1000);
  assert.equal((await garden('chi@x.vn')).pets.some((p) => p.plot === BIP.plot), false);
  setNow(hatchAt);
  const g = await garden('chi@x.vn');
  assert.equal(g.egg.state, 'hatched');
  const bip = g.pets.find((p) => p.plot === BIP.plot);
  assert.deepEqual([bip.species, bip.breed, bip.name, bip.mine, bip.ownerName], ['bat', 'bip', 'Píp', true, 'chi']);
  assert.equal(g.me.petId, bip.id);
  assert.equal(g.pets.filter((p) => p.mine).length, 1);
  assert.equal((await warm('em@x.vn')).body.error, 'khong-ap');
  // Píp không chiếm 20 ô: 3 pet thường + 16 pet chèn = 19 → em nhận pet thứ 20 được, người kế 409 full.
  for (let i = 0; i < 16; i++) {
    await raw.prepare(`INSERT INTO pets (id, owner, owner_name, species, breed, name, name_lc, plot, no, sach, vui, than, upd_at, care_at, care_day, created_at)
      VALUES (?, ?, 'x', 'cat', 'fold', ?, ?, ?, 100, 100, 100, 0, ?, ?, '2026-10-31', ?)`).bind(`fill${i}xx`, `f${i}@x.vn`, `F${i}`, `f${i}`, 4 + i, hatchAt, hatchAt, hatchAt).run();
  }
  assert.equal((await call('em@x.vn', 'POST', '/adopt', { aid: aid(), species: 'dog', breed: 'corgi', name: 'Cún' })).status, 200);
  assert.equal((await call('gia@x.vn', 'POST', '/adopt', { aid: aid(), species: 'dog', breed: 'pug', name: 'Pug' })).body.error, 'full');
  const s = (await call('gia@x.vn', 'GET', '/garden/summary')).body;
  assert.deepEqual([s.total, s.free], [20, 0]);
});

test('bỏ bê Píp → ô 21 thành trứng nest; chủ cũ không nhặt lại; người có pet phải replace', async () => {
  // Đẩy mốc nhận Píp về trước để luật 24 giờ tính đã quá hạn.
  const old = at('2026-10-29', 8);
  await raw.prepare(`UPDATE pets SET created_at = ?, care_at = ?, care_day = '2026-10-29', upd_at = ? WHERE plot = ${BIP.plot}`).bind(old, old, old).run();
  setNow(at('2026-11-01', 9));
  const g = await garden('chi@x.vn');
  assert.equal(g.egg.state, 'nest');
  assert.equal(g.pets.some((p) => p.plot === BIP.plot), false);
  assert.equal(g.me.petId, null);
  assert.equal(g.pets.some((p) => p.board && p.species === 'bat'), false); // không lên bảng Đợi chủ
  assert.equal((await claim('chi@x.vn')).body.error, 'da-co'); // 1 Píp / mùa
  const r0 = await claim('dung@x.vn');
  assert.deepEqual([r0.status, r0.body.error, r0.body.pet], [409, 'co-pet', 'Vàng']);
});

test('nhặt khi có pet (replace): pet cũ chia tay, ô cũ trống, huy hiệu, người chờ nhận được ô', async () => {
  const before = await garden('dung@x.vn'), oldPet = before.pets.find((p) => p.mine), oldPlot = before.me.plot;
  // Vườn đầy 20: gia vào hàng chờ.
  assert.equal((await call('gia@x.vn', 'POST', '/queue', { join: true })).status, 200);
  const r = await claim('dung@x.vn', { replace: true });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.farewell, { petId: oldPet.id, name: 'Vàng', species: 'cat', breed: 'sphynx', plot: oldPlot, leaveAt: Number(env.PET_FAKE_NOW) });
  const g = await garden('an@x.vn'), lv = g.pets.find((p) => p.id === oldPet.id);
  assert.deepEqual([lv.leaving, lv.board, lv.mine], [true, false, false]);
  const dung = await garden('dung@x.vn');
  assert.equal(dung.me.plot, null);
  assert.ok(dung.me.swapAfter > Number(env.PET_FAKE_NOW)); // luật đổi pet: chờ 7 ngày
  assert.equal((await raw.prepare("SELECT COUNT(*) AS k FROM badges WHERE email = 'dung@x.vn' AND kind = 'raised'").first()).k, 1);
  // Ô cũ trống ngay: gia (đang chờ) nhận nuôi được, vào đúng ô cũ.
  const a = await call('gia@x.vn', 'POST', '/adopt', { aid: aid(), species: 'dog', breed: 'pug', name: 'Pug' });
  assert.deepEqual([a.status, a.body.plot], [200, oldPlot]);
  // Pet chia tay ẩn sau 3 phút, cron xoá hàng.
  setNow(Number(env.PET_FAKE_NOW) + 4 * MIN);
  assert.equal((await garden('an@x.vn')).pets.some((p) => p.id === oldPet.id), false);
  await daily(env);
  assert.equal(await raw.prepare('SELECT 1 FROM pets WHERE id = ?').bind(oldPet.id).first(), null);
});

test('Píp thứ hai nở, chủ chăm bằng /act như pet thường', async () => {
  const h = (await garden('dung@x.vn')).egg.hatchAt;
  setNow(h + 1000);
  const bip = (await garden('dung@x.vn')).pets.find((p) => p.plot === BIP.plot);
  assert.equal(bip.mine, true);
  assert.equal(bip.name, 'Píp');
  setNow(h + 2 * HOUR);
  const r = await call('dung@x.vn', 'POST', '/act', { aid: aid(), acts: [{ t: 'feed', pet: bip.id, dt: 0 }] });
  assert.equal(r.status, 200);
  assert.equal(r.body.results[0].ok, true);
  assert.equal(r.body.pet.mine, true);
});

test('🦇 Píp chơi cùng: play / snack (Dâu) / graze (Mật hoa) / drink / bath (Sà hồ) / stroke nhận như pet thường, snack 3 / ngày', async () => {
  const T0 = Number(env.PET_FAKE_NOW) + 5 * MIN; setNow(T0); // tiếp ngay sau test trước (Píp của dung vừa được cho ăn), không dính khoảng chờ play 50 s
  const bip = (await garden('dung@x.vn')).pets.find((p) => p.plot === BIP.plot);
  await raw.prepare(`UPDATE pets SET vui = 30, sach = 40 WHERE id = ?`).bind(bip.id).run();
  const act = (acts) => call('dung@x.vn', 'POST', '/act', { aid: aid(), acts: acts.map((a) => ({ pet: bip.id, dt: 0, ...a })) });
  const r1 = await act([{ t: 'play', taps: 10, snacks: 3 }]);
  assert.equal(r1.status, 200, JSON.stringify(r1.body)); assert.equal(r1.body.results[0].ok, true); assert.equal(r1.body.results[0].snacks, 3); // Dâu 3 lần / ngày
  setNow(T0 + 60_000);
  const r2 = await act([{ t: 'play', snacks: 1 }]);
  assert.equal(r2.body.results[0].ok, false); // lần Dâu thứ 4: không tính
  const r3 = await act([{ t: 'graze' }, { t: 'drink' }, { t: 'bath', durMs: 15_000 }]);
  assert.deepEqual(r3.body.results.map((x) => x.ok), [true, true, true]); // 🍯 Mật hoa = graze, 💧 Nước = drink, 💦 Sà hồ = bath
  setNow(T0 + 120_000);
  const r4 = await act([{ t: 'stroke', ms: 20_000, hit: 20, miss: 4 }]);
  assert.equal(r4.body.results[0].ok, true); // 🪮 Chải đạt 100
});
