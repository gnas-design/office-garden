// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎁 Quà lên cấp + 🌟 Cây Công Đức.
// Phần 1: luật thuần (src/farm/rules.js). Phần 2: Worker trên D1 local (getPlatformProxy: workerd + SQLite thật), RNG hạt thêm tiêm qua _test.setMeritRoll.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { _test as farmTest } from '../src/farm.js';
import { sign } from '../src/token.js';
import { dayStart } from '../src/time.js';
import * as F from '../../src/farm/rules.js';

const SECRET = 'test-secret-0123456789abcdef', H = 3_600_000, M = 60_000, DAYMS = 24 * H, R = F.R;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * H + mm * M;

// ---------- Phần 1: luật thuần ----------
const T0 = at('2026-11-11', 9);
// Tìm khoá sâu sd mà ngày VN của T0 và ngày kế tiếp KHÔNG có sâu (cây chín đúng 12 giờ).
const D0 = F.dayStartVN(T0);
const noPestSd = (() => { for (let sd = 0; sd < 5000; sd++) { const b = { sd, p: T0, c: 'cd5' }; if (F.pestOnset(b, D0) == null && F.pestOnset(b, D0 + DAYMS) == null) return sd; } return -1; })();
const mbed = (c = 'cd5', extra = {}) => ({ ...F.plantBed({ ...F.emptyBed(1), sd: noPestSd }, c, T0), ...extra });

test('MERIT: 10 mốc cd5…cd50, pay = N × 100, ngoài CROPS / SELLABLE / quà khởi nghiệp; plantOf trả thông tin vẽ', () => {
  assert.deepEqual(F.LV_GIFTS, [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
  assert.deepEqual(Object.keys(F.MERIT), F.LV_GIFTS.map((n) => `cd${n}`));
  assert.equal(F.MERIT.cd5.pay, 500); assert.equal(F.MERIT.cd50.pay, 5000);
  for (const id of Object.keys(F.MERIT)) {
    assert.ok(!Object.hasOwn(F.CROPS, id)); assert.ok(!F.SELLABLE.has(id)); assert.equal(F.itemSellPrice(id), 0);
    assert.ok(!Object.keys(R.gift).some((k) => k.includes(id))); assert.equal(F.cropInSeason(id, T0), false);
  }
  assert.equal(F.plantOf('cd15').name, 'Cây Công Đức'); assert.equal(F.plantOf('raumuong').name, 'Rau muống'); assert.equal(F.plantOf('xx'), null);
  assert.equal(F.meritPick(500), 100); assert.equal(F.meritPick(5000), 1000); assert.equal(F.meritPick(1500), 300);
});

test('mốc quà: XP tích luỹ theo xpStep (Cấp 5 = 2.400 … Cấp 50 = 80.400), bit, số hạt, mốc chờ nhận; levelOf kẹp 50', () => {
  assert.deepEqual(F.LV_GIFTS.map(F.lvXp), [2400, 8400, 14900, 21400, 29400, 37400, 46900, 56400, 68400, 80400]); // khớp bảng thiết kế 2.1
  for (const N of F.LV_GIFTS) assert.equal(F.levelOf(F.lvXp(N)).lv, N);
  assert.equal(F.lvBit(5), 1); assert.equal(F.lvBit(50), 512); assert.equal(F.lvGiftN(50), 2); assert.equal(F.lvGiftN(45), 1);
  assert.deepEqual(F.lvGiftsReady(2399, 0), []); assert.deepEqual(F.lvGiftsReady(9000, 0), [5, 10]); assert.deepEqual(F.lvGiftsReady(9000, 1), [10]);
  assert.deepEqual(F.lvGiftsReady(1e6, 1023), []);
  const L = F.levelOf(1e6); assert.equal(L.lv, 50); assert.equal(L.max, true); assert.equal(L.into, L.need);
});

test('meritStage: không sâu thì chín đúng 12 giờ, không cần nước (w = 0), không theo mùa', () => {
  assert.ok(noPestSd >= 0);
  const b = mbed(); assert.equal(b.w, 0);
  assert.equal(F.settle(b, T0 + 11 * H).r, null);
  assert.equal(F.settle(b, T0 + 13 * H).r, T0 + 12 * H); // settle rẽ sang meritStage
  assert.equal(F.meritStage(b, T0 + 13 * H).r, T0 + 12 * H);
  const s = F.stageOf(b, T0 + 6 * H); assert.equal(s.wet, true); assert.equal(s.merit, 500); assert.equal(s.eta, T0 + 12 * H); assert.ok(['sprout', 'grow'].includes(s.st));
});

test('meritStage: sâu từ đầu bỏ mặc thì chín đúng 24 giờ; bắt sâu giữa chừng thì chín giữa 12 và 24 giờ', () => {
  const b = mbed('cd5', { gb: T0 }); // sâu ngay lúc gieo, pet không bắt (pc = 0)
  assert.equal(F.settle(b, T0 + 30 * H).r, T0 + 24 * H);
  const s = F.stageOf(b, T0 + 6 * H); assert.equal(s.pest, true); assert.equal(s.eta, T0 + 24 * H); // giờ chín theo tốc độ chậm
  const cp = F.catchPest(b, T0 + 6 * H); // 6 giờ × 0,5 = 3 giờ đã lớn, còn 9 giờ tốc độ thường
  assert.ok(cp); assert.equal(cp.gb, 0); assert.equal(cp.gc, T0 + 6 * H);
  const r = F.settle(cp, T0 + 30 * H).r; assert.equal(r, T0 + 15 * H); assert.ok(r > T0 + 12 * H && r < T0 + 24 * H);
});

test('meritStage: sâu 50 % / ngày (cây thường 15 %); không còn pet tự bắt lúc 12:00', () => {
  let m = 0, c = 0; for (let sd = 0; sd < 2000; sd++) { if (F.pestOnset({ sd, p: T0, c: 'cd5' }, D0) != null) m++; if (F.pestOnset({ sd, p: T0, c: 'raumuong' }, D0) != null) c++; }
  assert.ok(m > 850 && m < 1150, `cd ${m}`); assert.ok(c > 200 && c < 400, `thường ${c}`);
  const b = mbed('cd5', { gb: T0, pc: 1 }), x = F.settle(b, D0 + 12 * H + 1); // cờ pc cũ: không ai bắt lúc 12:00
  assert.equal(x.gb, T0); assert.ok(!x.gc);
  const y = F.catchPest(b, D0 + 12 * H + 1); assert.equal(y.gb, 0); // chủ / bạn bè vẫn bắt được
});

test('Cây Công Đức không bao giờ héo / chết: 30 ngày sau chín vẫn "ripe", giữ 100 %; không tưới / bón tăng tốc; harvestOf không sập', () => {
  const b = mbed(), s = F.stageOf(b, T0 + 30 * DAYMS);
  assert.equal(s.st, 'ripe'); assert.equal(s.keep, 1); assert.equal(s.merit, 500);
  assert.equal(F.waterShown(b, F.stageOf(b, T0 + H)), false);
  assert.equal(F.boostOf(b, T0 + H, 'water').boosted, false); assert.equal(F.boostOf(b, T0 + H, 'fert').boosted, false);
  assert.equal(F.harvestOf(F.settle(b, T0 + 13 * H), T0 + 13 * H).pts, 0);
  assert.equal(F.needH(b), 12);
  assert.match(F.bedTip(s, T0 + 30 * DAYMS, true), /🪷 500 · thu ngay/); assert.match(F.bedTip(s, T0 + 30 * DAYMS, false), /Hái giùm 20% \(\+100 🪷\)/);
  assert.match(F.bedTip(F.stageOf(b, T0 + H), T0 + H, true), /500 🪷 · chín sau 11:00/);
  assert.deepEqual(F.expandBed(F.compactBed(b)).c, 'cd5'); // bản đồ (summary) giữ đúng cây
  assert.equal(F.afterHarvest(F.settle(b, T0 + 13 * H), T0 + 13 * H).c, null);
});

test('Win (robotRun) bỏ qua Cây Công Đức: không thu, không bắt sâu', () => {
  const o = { email: 'an@x.vn', xp: 0, lv: 1, helps: { pts: 0 }, robot_from: T0, robot_until: T0 + 48 * H, robot_calc_at: T0 };
  const P = { beds: [mbed('cd5', { gb: T0 }), mbed('cd10'), ...Array.from({ length: R.cells - 2 }, () => F.emptyBed(0))] };
  const before = JSON.stringify(P.beds.slice(0, 2)), T = farmTest.newTx(), rep = farmTest.robotRun(T, P, o, new Map(), T0 + 40 * H, null);
  assert.equal(rep.harvest, 0); assert.equal(rep.bug, 0); assert.equal(JSON.stringify(P.beds.slice(0, 2)), before); assert.equal(T.inv.size, 0);
});

// ---------- Phần 2: Worker + D1 ----------
let px, env, aidN = 0;
const aid = () => `merit-${++aidN}-xxxxxxxx`;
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
const give = (email, n) => env.DB.prepare('UPDATE players SET balance = balance + ? WHERE email = ?').bind(n, email).run();
const setInv = (email, item, n) => env.DB.prepare('INSERT INTO farm_inv (email, item, n) VALUES (?, ?, ?) ON CONFLICT(email, item) DO UPDATE SET n = excluded.n').bind(email, item, n).run();
const inv = async (email, item) => (await q1('SELECT n FROM farm_inv WHERE email = ? AND item = ?', email, item))?.n || 0;
const bal = async (email) => (await q1('SELECT balance FROM players WHERE email = ?', email))?.balance ?? null;
const user = async (email) => q1('SELECT xp, lvg, ver FROM farm_users WHERE email = ?', email);
const bedsOf = async (email) => JSON.parse((await q1('SELECT beds FROM farm_plots WHERE email = ?', email)).beds);
// Đặt luống trực tiếp (bỏ qua chờ): sửa beds + summary-less ver bump.
const setBed = async (email, i, b) => { const beds = await bedsOf(email); beds[i] = b; await env.DB.prepare('UPDATE farm_plots SET beds = ?, ver = ver + 1 WHERE email = ?').bind(JSON.stringify(beds), email).run(); };
const plotN = async (email) => (await q1('SELECT plot FROM farm_plots WHERE email = ?', email)).plot;
const ripeMerit = (c, p) => ({ ...F.plantBed(F.emptyBed(1), c, p), sd: 0 }); // gieo lúc p (đã đủ lâu để chín dù có sâu ≤ 24 giờ)

const A = 'chu@x.vn', B = 'ban@x.vn', C = 'ba@x.vn';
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
after(async () => { farmTest.setMeritRoll(() => false); await px?.dispose(); });

test('migration 0019: farm_users.lvg mặc định 0; me trả lvg + max', async () => {
  const u = await user(A); assert.equal(u.lvg, 0);
  const r = await call(A, 'GET', '/farm/me'); assert.equal(r.body.me.lvg, 0); assert.equal(r.body.me.max, false);
});

test('POST /farm/lvgift: chưa đủ cấp 409, đủ thì +1 hạt s:cd5 + bật bit, nhận lại 409 da-nhan; mốc 50 cho 2 hạt; lv sai 400', async () => {
  tick(); assert.equal((await post(A, '/farm/lvgift', { lv: 5 })).body.error, 'chua-du-cap');
  await env.DB.prepare('UPDATE farm_users SET xp = ? WHERE email = ?').bind(F.lvXp(5), A).run();
  tick(); const r = await post(A, '/farm/lvgift', { lv: 5 });
  assert.equal(r.status, 200); assert.equal(r.body.seeds, 1); assert.equal(r.body.inv['s:cd5'], 1); assert.equal(r.body.me.lvg, 1);
  assert.equal(await inv(A, 's:cd5'), 1); assert.equal((await user(A)).lvg, 1);
  assert.ok(await q1("SELECT 1 FROM farm_log WHERE email = ? AND \"do\" = 'lvgift' AND crop = 'cd5'", A));
  tick(); assert.equal((await post(A, '/farm/lvgift', { lv: 5 })).body.error, 'da-nhan');
  tick(); assert.equal((await post(A, '/farm/lvgift', { lv: 10 })).body.error, 'chua-du-cap');
  for (const lv of [0, 7, 55, '5', 5.5, null]) { tick(); assert.equal((await post(A, '/farm/lvgift', { lv })).status, 400); }
  assert.equal(await inv(A, 's:cd5'), 1); // không cộng thêm
  // Người đã vượt nhiều mốc nhận bù được hết (không hết hạn); mốc 50: 2 hạt
  await env.DB.prepare('UPDATE farm_users SET xp = ? WHERE email = ?').bind(F.lvXp(50) + 5000, C).run();
  for (const lv of F.LV_GIFTS) { tick(); assert.equal((await post(C, '/farm/lvgift', { lv })).status, 200, `mốc ${lv}`); }
  assert.equal((await user(C)).lvg, 1023); assert.equal(await inv(C, 's:cd50'), 2); assert.equal(await inv(C, 's:cd45'), 1);
});

test('lvgift: tài khoản thử, người ngoài team, chưa có dòng farm_users bị chặn', async () => {
  tick(); assert.equal((await post('test@example.com', '/farm/lvgift', { lv: 5 })).body.error, 'test');
  tick(); assert.equal((await post(A, '/farm/lvgift', { lv: 5 }, { m: 0 })).status, 403);
  tick(); assert.equal((await post('moi@x.vn', '/farm/lvgift', { lv: 5 })).body.error, 'chua-co-ruong');
  assert.equal(await q1('SELECT 1 FROM farm_users WHERE email = ?', 'moi@x.vn'), null); // không tạo dòng
});

test('lvgift race: hai tab cùng bấm một mốc ⇒ đúng 1 lần cộng hạt (bit + GUARD cùng batch)', async () => {
  await env.DB.prepare('UPDATE farm_users SET xp = ? WHERE email = ?').bind(F.lvXp(10), A).run();
  tick(); const rs = await Promise.all([post(A, '/farm/lvgift', { lv: 10 }), post(A, '/farm/lvgift', { lv: 10 }), post(A, '/farm/lvgift', { lv: 10 })]);
  assert.equal(rs.filter((r) => r.status === 200).length, 1); assert.ok(rs.filter((r) => r.status !== 200).every((r) => ['da-nhan', 'busy'].includes(r.body.error)));
  assert.equal(await inv(A, 's:cd10'), 1); assert.equal((await user(A)).lvg, 3);
});

test('lvg không bị act / visit ghi đè (không nằm trong U_COLS): act + lvgift song song đều giữ bit', async () => {
  await env.DB.prepare('UPDATE farm_users SET xp = ? WHERE email = ?').bind(F.lvXp(15), A).run();
  await setInv(A, 's:raumuong', 5);
  tick(); const [g, a] = await Promise.all([post(A, '/farm/lvgift', { lv: 15 }), post(A, '/farm/act', { acts: [{ do: 'plant', i: 5, c: 'raumuong' }] })]);
  assert.equal(g.status, 200); assert.equal(a.status, 200);
  assert.equal((await user(A)).lvg, 7);
  tick(); await post(A, '/farm/act', { acts: [{ do: 'water', i: 5 }] }); tick(); await post(B, '/farm/visit', { plot: 1, do: 'water' });
  assert.equal((await user(A)).lvg, 7); assert.equal(await inv(A, 's:cd15'), 1);
  await setBed(A, 5, F.emptyBed(1));
});

test('gieo hạt công đức chỉ từ kho: hết hạt + buy:true ⇒ het-hat, không trừ ví; chợ không mua / bán cd*', async () => {
  await setInv(A, 's:cd5', 1); await give(A, 1000); const b0 = await bal(A);
  tick(); let r = await post(A, '/farm/act', { acts: [{ do: 'plant', i: 0, c: 'cd5' }] });
  assert.equal(r.body.results[0].ok, true); assert.equal(await inv(A, 's:cd5'), 0); assert.equal((await bedsOf(A))[0].c, 'cd5');
  tick(); r = await post(A, '/farm/act', { acts: [{ do: 'plant', i: 1, c: 'cd5' }], buy: true });
  assert.equal(r.body.results[0].why, 'het-hat'); assert.equal(await bal(A), b0); assert.equal((await bedsOf(A))[1].c, null);
  assert.equal(await q1("SELECT 1 FROM ledger WHERE email = ? AND kind = 'farm_buy'", A), null);
  tick(); assert.equal((await post(A, '/farm/shop', { op: 'buy', items: [{ item: 's:cd5', n: 1 }] })).status, 400);
  tick(); assert.equal((await post(A, '/farm/shop', { op: 'sell', items: [{ item: 's:cd5', n: 1 }] })).status, 400);
  tick(); assert.equal((await post(A, '/farm/shop', { op: 'sell', items: [{ item: 'c:cd5', n: 10 }] })).status, 400);
  tick(); assert.equal((await post(A, '/farm/act', { acts: [{ do: 'plant', i: 1, c: 'cd7' }] })).status, 400);
});

test('Cây Công Đức từ chối tưới / bón / nhổ (cay-cong-duc); bắt sâu khi không có sâu ⇒ khong-sau; /farm/me và /farm/map không sập', async () => {
  await setInv(A, 'fert', 10);
  tick(); const r = await post(A, '/farm/act', { acts: [{ do: 'water', i: 0 }, { do: 'fert', i: 0 }, { do: 'clear', i: 0 }] });
  assert.deepEqual(r.body.results.map((x) => x.why), ['cay-cong-duc', 'cay-cong-duc', 'cay-cong-duc']);
  assert.equal(await inv(A, 'fert'), 10); assert.equal((await bedsOf(A))[0].c, 'cd5');
  assert.equal((await call(A, 'GET', '/farm/me')).status, 200); assert.equal((await call(B, 'GET', '/farm/map')).status, 200);
  const sum = JSON.parse((await q1('SELECT summary FROM farm_plots WHERE email = ?', A)).summary); assert.equal(F.expandBed(sum.beds[0]).c, 'cd5');
});

test('bạn bè: không tưới giùm Cây Công Đức (khong-kho), không dọn giùm (chua-hu) kể cả 30 ngày sau chín', async () => {
  tick(); assert.equal((await post(B, '/farm/visit', { plot: 1, do: 'water' })).body.error, 'khong-kho');
  const t = now(); setNow(t + 30 * DAYMS);
  assert.equal((await post(B, '/farm/visit', { plot: 1, do: 'clean', bed: 0 })).body.error, 'chua-hu');
  setNow(t);
});

test('chủ thu: 100 % 🪷 vào ví (farm_merit, ref theo luống), 0 XP, 0 nông sản; hạt thêm (RNG tiêm) về kho chủ', async () => {
  const p = now() - 25 * H; await setBed(A, 0, ripeMerit('cd5', p));
  const b0 = await bal(A), xp0 = (await user(A)).xp; farmTest.setMeritRoll(() => true);
  tick(); const r = await post(A, '/farm/act', { acts: [{ do: 'harvest', i: 0 }] });
  farmTest.setMeritRoll(() => false);
  assert.equal(r.status, 200); assert.equal(r.body.merit, 500); assert.equal(r.body.harvests[0].merit, 500); assert.equal(r.body.harvests[0].extra, true);
  assert.equal(await bal(A), b0 + 500); assert.equal((await user(A)).xp, xp0);
  assert.equal(await inv(A, 'c:cd5'), 0); assert.equal(await inv(A, 's:cd5'), 1);
  const L = await qa("SELECT amount, ref FROM ledger WHERE email = ? AND kind = 'farm_merit'", A);
  assert.equal(L.length, 1); assert.equal(L[0].amount, 500); assert.equal(L[0].ref, `1:0:${p}`); assert.ok(!L[0].ref.includes('@')); // ref không lộ email chủ
  assert.equal((await bedsOf(A))[0].c, null);
  tick(); assert.equal((await post(A, '/farm/act', { acts: [{ do: 'harvest', i: 0 }] })).body.results[0].why, 'chua-chin'); // luống trống: không thu lại
  assert.equal(await bal(A), b0 + 500);
});

test('chủ thu Cây Công Đức + mua hạt trong cùng request ⇒ một pay: ví = trước + 1.000 − giá hạt', async () => {
  const p = now() - 25 * H; await setBed(A, 0, ripeMerit('cd10', p)); await setInv(A, 's:hanhla', 0);
  const b0 = await bal(A), price = F.CROPS.hanhla.seed;
  tick(); const r = await post(A, '/farm/act', { acts: [{ do: 'harvest', i: 0 }, { do: 'plant', i: 1, c: 'hanhla' }], buy: true });
  assert.equal(r.status, 200); assert.equal(r.body.cost, price); assert.equal(r.body.merit, 1000);
  assert.equal(await bal(A), b0 + 1000 - price);
  assert.ok(await q1("SELECT 1 FROM ledger WHERE email = ? AND kind = 'farm_buy' AND amount = ?", A, -price));
  assert.ok(await q1("SELECT 1 FROM ledger WHERE email = ? AND kind = 'farm_merit' AND amount = 1000", A));
  await setBed(A, 1, F.emptyBed(1));
});

test('bạn hái giùm Cây Công Đức: người hái N×20, chủ N×80 vào ví, tổng không đổi; 0 điểm; Lịch sử chủ kind merit; hạt thêm về chủ', async () => {
  const p = now() - 25 * H; await setBed(A, 2, ripeMerit('cd15', p));
  const a0 = await bal(A), b0 = await bal(B), xa = (await user(A)).xp, xb = (await user(B)).xp, s0 = await inv(A, 's:cd15'); farmTest.setMeritRoll(() => true);
  tick(); const r = await post(B, '/farm/visit', { plot: 1, do: 'pick', beds: [2], line: 1 });
  farmTest.setMeritRoll(() => false);
  assert.equal(r.status, 200); assert.equal(r.body.lotus, 300); assert.equal(r.body.picked[0].mine, 300); assert.equal(r.body.picked[0].theirs, 1200); assert.equal(r.body.picked[0].extra, true);
  assert.equal(await bal(B), b0 + 300); assert.equal(await bal(A), a0 + 1200); // 300 + 1.200 = 1.500
  assert.equal((await user(A)).xp, xa); assert.equal((await user(B)).xp, xb);
  assert.equal(await inv(A, 's:cd15'), s0 + 1); assert.equal(await inv(B, 's:cd15'), 0); assert.equal(await inv(B, 'c:cd15'), 0); assert.equal(await inv(A, 'c:cd15'), 0);
  const ref = `1:2:${p}`;
  assert.equal((await q1("SELECT amount FROM ledger WHERE kind = 'farm_merit' AND ref = ?", ref)).amount, 1200);
  assert.equal((await q1("SELECT amount, email FROM ledger WHERE kind = 'farm_merit_help' AND ref = ?", ref)).email, B);
  const ib = (await call(A, 'GET', '/farm/me')).body.inbox.find((m) => m.kind === 'merit');
  assert.equal(ib.crop, 'cd15'); assert.equal(ib.n, 1200); assert.equal(ib.from_name, 'ban');
});

test('hái 2 Cây Công Đức + 1 luống thường một lần: 🪷 người hái gộp một lần cộng ví, nông sản thường không đổi luật', async () => {
  const t = now(), p = t - 25 * H; await setBed(A, 2, ripeMerit('cd5', p)); await setBed(A, 4, ripeMerit('cd10', p));
  await setBed(A, 5, { ...F.plantBed({ ...F.emptyBed(1), w: t + 10 * H }, 'raumuong', t - 3 * H) });
  const a0 = await bal(A), b0 = await bal(B), c0 = await inv(A, 'c:raumuong');
  tick(); const r = await post(B, '/farm/visit', { plot: 1, do: 'pick', beds: [2, 4, 5] });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.lotus, 100 + 200);
  assert.equal(await bal(B), b0 + 300); assert.equal(await bal(A), a0 + 400 + 800);
  const reg = r.body.picked.find((x) => x.c === 'raumuong'); // luống thường: hái trộm nông sản thật (T3): người hái round(q × 20 %) trái, chủ phần còn lại
  assert.ok(reg.q > 0); assert.equal(reg.mine, Math.round(reg.q * 0.2)); assert.equal((await inv(A, 'c:raumuong')) - c0, reg.q - reg.mine);
  assert.equal(await inv(B, 'c:cd5') + await inv(B, 'c:cd10') + await inv(A, 'c:cd5') + await inv(A, 'c:cd10'), 0);
});

test('race chủ thu vs bạn hái cùng một cây: chỉ trả một lần (ver + ledger UNIQUE cùng kind / ref)', async () => {
  const p = now() - 25 * H; await setBed(A, 6, ripeMerit('cd20', p));
  const a0 = await bal(A), b0 = await bal(B);
  tick(); await Promise.all([post(A, '/farm/act', { acts: [{ do: 'harvest', i: 6 }] }), post(B, '/farm/visit', { plot: 1, do: 'pick', beds: [6] })]);
  const ref = `1:6:${p}`, rows = await qa("SELECT kind, amount FROM ledger WHERE ref = ? AND kind IN ('farm_merit', 'farm_merit_help')", ref);
  const owner = rows.filter((x) => x.kind === 'farm_merit');
  assert.equal(owner.length, 1);
  const da = (await bal(A)) - a0, db = (await bal(B)) - b0;
  assert.equal(da + db, 2000); assert.ok((da === 2000 && db === 0) || (da === 1600 && db === 400), `${da} / ${db}`);
  assert.equal((await bedsOf(A))[6].c, null);
});

test('bắt sâu Cây Công Đức (chủ, /farm/act bug): chỉ qua catchPest khi đang lớn; cây chín có sâu cũ không được bắt (B3)', async () => {
  const t = now(); await setBed(A, 6, { ...F.plantBed(F.emptyBed(1), 'cd5', t - 2 * H), gb: t - 2 * H });
  tick(); let r = await post(A, '/farm/act', { acts: [{ do: 'bug', i: 6 }] });
  assert.equal(r.body.results[0].ok, true); assert.equal(r.body.results[0].pest, true); assert.equal((await bedsOf(A))[6].gb, 0);
  await setBed(A, 6, ripeMerit('cd5', now() - 30 * H));
  tick(); r = await post(A, '/farm/act', { acts: [{ do: 'bug', i: 6 }] });
  assert.equal(r.body.results[0].why, 'khong-sau'); assert.equal((await bedsOf(A))[6].b, 0);
  await setBed(A, 6, F.emptyBed(1));
});

test(': chủ ruộng chưa có dòng ví players ⇒ hái giùm Cây Công Đức tạo ví chủ rồi cộng 80 %, không busy', async () => {
  const p = now() - 25 * H; await setBed(A, 2, ripeMerit('cd5', p));
  const a0 = await bal(A); await env.DB.prepare('DELETE FROM players WHERE email = ?').bind(A).run();
  const b0 = await bal(B);
  tick(); const r = await post(B, '/farm/visit', { plot: 1, do: 'pick', beds: [2] });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(await bal(A), 400); assert.equal(await bal(B), b0 + 100);
  await env.DB.prepare('UPDATE players SET balance = ? WHERE email = ?').bind(a0 + 400, A).run();
});

test(': tối đa 4 Cây Công Đức mỗi lần hái giùm: 5 cây ⇒ 409 nhieu-cay-cong-duc, không ghi gì; 4 cây ⇒ được', async () => {
  const p = now() - 25 * H; for (const i of [0, 1, 2, 4, 5]) await setBed(A, i, ripeMerit('cd5', p));
  const a0 = await bal(A), b0 = await bal(B);
  tick(); const r = await post(B, '/farm/visit', { plot: 1, do: 'pick', beds: [0, 1, 2, 4, 5] });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'nhieu-cay-cong-duc'); assert.equal(r.body.max, 4);
  assert.equal(await bal(A), a0); assert.equal(await bal(B), b0); assert.equal((await bedsOf(A))[5].c, 'cd5');
  tick(); const r2 = await post(B, '/farm/visit', { plot: 1, do: 'pick', beds: [0, 1, 2, 4] });
  assert.equal(r2.status, 200); assert.equal(await bal(B), b0 + 400); assert.equal(await bal(A), a0 + 1600);
  await setBed(A, 5, F.emptyBed(1));
});

// ---------- Giao thoa T3 (hái giùm lấy 20 % nông sản, trái) × T4 (Cây Công Đức) — bản gộp claude/t4-sau-t3 ----------
const ripeCrop = (c, t) => F.plantBed({ ...F.emptyBed(1), w: t + 10 * H }, c, t - 3 * H); // rau muống 2 giờ: chín 1 giờ trước, còn tươi (≤ 8 giờ)
const cdInv = async () => (await q1("SELECT COUNT(*) AS n FROM farm_inv WHERE item LIKE 'c:cd%' AND n != 0")).n;

test('giao thoa: một lần hái có 2 luống rau muống + 2 Cây Công Đức ⇒ nông sản 20 / 80 (trái), 🪷 20 / 80, kho không có c:cd*, hộp tin 1 dòng pick + 2 dòng merit', async () => {
  const t = now(), p = t - 25 * H;
  await setBed(A, 0, ripeMerit('cd5', p)); await setBed(A, 1, ripeCrop('raumuong', t)); await setBed(A, 2, ripeCrop('raumuong', t)); await setBed(A, 4, ripeMerit('cd10', p));
  const a0 = await bal(A), b0 = await bal(B), ca = await inv(A, 'c:raumuong'), cb = await inv(B, 'c:raumuong');
  tick(); const r = await post(B, '/farm/visit', { plot: 1, do: 'pick', beds: [0, 1, 2, 4] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const regs = r.body.picked.filter((x) => !x.merit), mers = r.body.picked.filter((x) => x.merit);
  assert.equal(regs.length, 2); assert.equal(mers.length, 2);
  const q = regs.reduce((a, x) => a + x.q, 0), mine = regs.reduce((a, x) => a + x.mine, 0);
  for (const x of regs) { assert.ok(x.q > 0); assert.equal(x.mine, Math.round(x.q * 0.2)); }
  assert.equal((await inv(B, 'c:raumuong')) - cb, mine); assert.equal((await inv(A, 'c:raumuong')) - ca, q - mine); // tổng = q, không sinh trái
  assert.equal(r.body.lotus, 100 + 200); assert.equal(await bal(B), b0 + 300); assert.equal(await bal(A), a0 + 400 + 800);
  for (const x of mers) { assert.equal(x.q, 0); assert.equal(x.mine + x.theirs, x.merit); }
  assert.equal(await cdInv(), 0); // nhánh Cây Công Đức đi trước nông sản
  const ib = await qa('SELECT kind, crop, n, q, beds, pts FROM farm_inbox WHERE to_email = ? AND at = ? ORDER BY kind, crop', A, now());
  assert.deepEqual(ib.map((x) => [x.kind, x.crop]), [['merit', 'cd10'], ['merit', 'cd5'], ['pick', 'raumuong']]);
  assert.deepEqual([ib[0].n, ib[0].q, ib[0].beds], [800, null, null]); assert.deepEqual([ib[1].n, ib[1].q, ib[1].beds], [400, null, null]);
  assert.deepEqual([ib[2].n, ib[2].q, ib[2].beds], [mine, q, 2]); // T3: gộp một dòng mỗi loại cây
  const led = await qa("SELECT kind, amount FROM ledger WHERE ref IN (?, ?) ORDER BY kind, amount", `1:0:${p}`, `1:4:${p}`);
  assert.deepEqual(led.map((x) => [x.kind, x.amount]), [['farm_merit', 400], ['farm_merit', 800], ['farm_merit_help', 100], ['farm_merit_help', 200]]);
  const me = await call(A, 'GET', '/farm/me'); const m1 = me.body.inbox.filter((x) => x.at === now());
  assert.equal(m1.length, 3); assert.ok(m1.every((x) => 'q' in x && 'beds' in x));
});

test('giao thoa: hai người hái cùng lúc cùng 1 luống thường + 1 Cây Công Đức ⇒ đúng một người được, không trả hai lần, kho không có c:cd*', async () => {
  const t = now(), p = t - 25 * H; await setBed(A, 0, ripeMerit('cd5', p)); await setBed(A, 1, ripeCrop('raumuong', t));
  const a0 = await bal(A), b0 = await bal(B), c0 = await bal(C), inv0 = [await inv(A, 'c:raumuong'), await inv(B, 'c:raumuong'), await inv(C, 'c:raumuong')];
  tick(); const rs = await Promise.all([post(B, '/farm/visit', { plot: 1, do: 'pick', beds: [0, 1] }), post(C, '/farm/visit', { plot: 1, do: 'pick', beds: [0, 1] })]);
  const ok = rs.filter((x) => x.status === 200); assert.equal(ok.length, 1, JSON.stringify(rs.map((x) => [x.status, x.body.error])));
  assert.equal(rs.find((x) => x.status !== 200).status, 409);
  const reg = ok[0].body.picked.find((x) => !x.merit);
  const d = [await inv(A, 'c:raumuong'), await inv(B, 'c:raumuong'), await inv(C, 'c:raumuong')].map((n, k) => n - inv0[k]);
  assert.equal(d[0] + d[1] + d[2], reg.q); assert.equal(d[0], reg.q - reg.mine);
  assert.equal(await bal(A), a0 + 400); assert.equal((await bal(B)) - b0 + (await bal(C)) - c0, 100);
  assert.equal((await qa("SELECT id FROM ledger WHERE ref = ? AND kind = 'farm_merit'", `1:0:${p}`)).length, 1);
  assert.equal(await cdInv(), 0);
});

test('giao thoa: hai người hái cùng lúc hai luống khác nhau (B Cây Công Đức, C luống thường) ⇒ cả hai được, mỗi người đúng phần của mình', async () => {
  const t = now(), p = t - 25 * H; await setBed(A, 0, ripeMerit('cd10', p)); await setBed(A, 1, ripeCrop('raumuong', t));
  const a0 = await bal(A), b0 = await bal(B), c0 = await bal(C), ca = await inv(A, 'c:raumuong'), cc = await inv(C, 'c:raumuong'), cb = await inv(B, 'c:raumuong');
  tick(); const [rb, rc] = await Promise.all([post(B, '/farm/visit', { plot: 1, do: 'pick', beds: [0] }), post(C, '/farm/visit', { plot: 1, do: 'pick', beds: [1] })]);
  assert.equal(rb.status, 200, JSON.stringify(rb.body)); assert.equal(rc.status, 200, JSON.stringify(rc.body));
  const reg = rc.body.picked[0];
  assert.equal(await bal(B), b0 + 200); assert.equal(await bal(A), a0 + 800); assert.equal(await bal(C), c0); // luống thường: 0 🪷
  assert.equal((await inv(C, 'c:raumuong')) - cc, reg.mine); assert.equal((await inv(A, 'c:raumuong')) - ca, reg.q - reg.mine); assert.equal(await inv(B, 'c:raumuong'), cb);
  const beds = await bedsOf(A); assert.equal(beds[0].c, null); assert.equal(beds[1].c, null);
  assert.equal(await cdInv(), 0);
});
