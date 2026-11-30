// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌾 Nông Trại đợt 1 trên D1 local (getPlatformProxy: workerd + SQLite thật). Kiểm điều kiện bảo mật (9.5, lần 1–3) và vận hành (C1–C3, D1–D2):
// ref UNIQUE, GUARD / ver (2 tab), giá máy chủ tính, trần 2.000 POST / ngày, cache /farm/map 60 s, van chợ, tưới hộ chỉ khi khô thật, hái giùm 8 giờ, rô-bốt không chạy hai lần.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/index.js';
import { _test as farmTest } from '../src/farm.js';
import { dungStmts, dungOn } from '../src/farmDung.js';
import { sign } from '../src/token.js';
import { dayStart } from '../src/time.js';
import * as F from '../../src/farm/rules.js';

const SECRET = 'test-secret-0123456789abcdef', H = 3_600_000, M = 60_000;
const at = (day, hh = 0, mm = 0) => dayStart(day) + hh * H + mm * M;
let px, env, aidN = 0;
const aid = () => `farm-${++aidN}-xxxxxxxx`;
const setNow = (ms) => { env.PET_FAKE_NOW = String(ms); };
const now = () => Number(env.PET_FAKE_NOW);
const tick = (ms = M) => setNow(now() + ms); // bước qua trần 30 POST / phút của index.js
async function call(email, method, path, body, { a = 0, m = 1 } = {}) {
  const iat = Math.floor(now() / 1000), t = await sign('v1.', { e: email, n: email.split('@')[0], m, a, aud: 'pet-dev', iat, exp: iat + 43200 }, SECRET);
  const res = await worker.fetch(new Request(`https://pet.test${path}`, { method, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, body: await res.json() };
}
const post = (email, path, body, o) => call(email, 'POST', path, { aid: aid(), ...body }, o);
const q1 = (sql, ...b) => env.DB.prepare(sql).bind(...b).first();
const give = (email, n) => env.DB.prepare('UPDATE players SET balance = balance + ? WHERE email = ?').bind(n, email).run();

before(async () => {
  px = await getPlatformProxy({ configPath: new URL('./wrangler.test.jsonc', import.meta.url).pathname, persist: false });
  env = { DB: px.env.DB, PET_HMAC: SECRET, PET_AUD: 'pet-dev', ALLOWED_ORIGINS: 'http://localhost:5173' };
  for (const f of ['0001_init.sql', '0002_species.sql', '0004_clean_stats.sql', '0005_clean_at.sql', '0015_farm.sql', '0016_farm_poop.sql', '0018_farm_inbox_q.sql']) {
    const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
    for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await env.DB.prepare(s).run();
  }
  setNow(at('2026-11-11', 9)); // thứ Tư, mùa Đông
  farmTest.reset();
});
after(async () => { await px?.dispose(); });

test('farm_users không có cột tiền (bỏ coins, không ví thứ hai)', async () => {
  const cols = (await env.DB.prepare("SELECT name FROM pragma_table_info('farm_users')").all()).results.map((r) => r.name);
  assert.ok(!cols.includes('coins')); assert.ok(cols.includes('robot_until') && cols.includes('robot_calc_at'));
  assert.ok(!(await q1("SELECT 1 FROM sqlite_master WHERE name = 'farm_trade'"))); // đợt 1 không tạo farm_trade
});

test('nhận ruộng: 2 người cùng bấm một ô chỉ 1 thành công; quà khởi nghiệp; tài khoản thử bị chặn; tạo ví khi chưa có', async () => {
  const [a, b] = await Promise.all([post('an@x.vn', '/farm/claim', { plot: 1 }), post('binh@x.vn', '/farm/claim', { plot: 1 })]);
  const ok = [a, b].filter((r) => r.status === 200);
  assert.equal(ok.length, 1); assert.equal([a, b].find((r) => r.status !== 200).body.error, 'co-chu');
  const winner = a.status === 200 ? 'an@x.vn' : 'binh@x.vn', loser = winner === 'an@x.vn' ? 'binh@x.vn' : 'an@x.vn';
  assert.equal(ok[0].body.inv['s:raumuong'], 4); assert.equal(ok[0].body.inv.fert, 3); assert.equal(ok[0].body.balance, 0); // quà là đồ, không 🪷
  assert.ok(await q1('SELECT 1 FROM players WHERE email = ?', winner));
  assert.equal((await post(winner, '/farm/claim', { plot: 2 })).body.error, 'da-co-ruong');
  assert.equal((await post(loser, '/farm/claim', { plot: 2 })).status, 200);
  assert.equal((await post('test@example.com', '/farm/claim', { plot: 3 })).body.error, 'test');
  assert.equal((await post('x@x.vn', '/farm/claim', { plot: 13 })).status, 400); // đợt 1 chỉ 12 ruộng (2 làng × 6)
});

test('gieo, tưới, thu: điểm / ★ máy chủ tính; gửi lại cùng aid và 2 tab thu cùng luống chỉ cộng 1 lần', async () => {
  tick();
  const id = aid();
  const g = await call('an@x.vn', 'POST', '/farm/act', { aid: id, acts: [{ do: 'plant', i: 0, c: 'raumuong' }, { do: 'plant', i: 1, c: 'raumuong' }, { do: 'water', i: 0 }, { do: 'water', i: 1 }, { do: 'fert', i: 1 }] });
  assert.equal(g.status, 200); assert.ok(g.body.results.every((r) => r.ok));
  assert.equal(g.body.plot.hold, null); // gieo hạt đầu tiên: hết giữ chỗ
  assert.equal((await call('an@x.vn', 'POST', '/farm/act', { aid: id, acts: [{ do: 'plant', i: 2, c: 'raumuong' }] })).body.dup, true);
  assert.equal((await post('an@x.vn', '/farm/act', { acts: [{ do: 'plant', i: 4, c: 'dauhalan' }] })).body.results[0].why, 'trai-mua');
  assert.equal((await post('an@x.vn', '/farm/act', { acts: [{ do: 'harvest', i: 0 }] })).body.results[0].why, 'chua-chin');
  tick(2 * H);
  const [x, y] = await Promise.all([post('an@x.vn', '/farm/act', { acts: [{ do: 'harvest', i: 0 }] }), post('an@x.vn', '/farm/act', { acts: [{ do: 'harvest', i: 0 }] })]);
  const hv = [x, y].flatMap((r) => r.body.harvests || []);
  assert.equal(hv.length, 1, 'hai tab cùng thu một luống: chỉ một lần có điểm');
  assert.equal(hv[0].stars.n, 2); assert.equal(hv[0].pts, Math.round(12 * 1.2)); // tưới đều + đúng lúc, chưa bón
  const r1 = await post('an@x.vn', '/farm/act', { acts: [{ do: 'harvest', i: 1 }] });
  assert.equal(r1.body.harvests[0].stars.n, 3); assert.equal(r1.body.harvests[0].pts, 18); // bón ×1,25 nên chín sớm hơn, đủ 3 ★
  const s = await q1('SELECT pts, harvests FROM farm_score WHERE email = ? AND period = ?', 'an@x.vn', 'w2026-11-12');
  assert.deepEqual({ ...s }, { pts: 14 + 18, harvests: 2 });
  assert.equal((await q1("SELECT n FROM farm_inv WHERE email = 'an@x.vn' AND item = 'c:raumuong'")).n, 20); // 20 trái = 2 phần (trước gọi 2 kg / lạng)
  assert.ok((await q1("SELECT xp FROM farm_users WHERE email = 'an@x.vn'")).xp >= 32);
});

test('làm từng luống (bỏ nút làm hàng loạt): mỗi POST một việc một luống, trừ đúng 1 hạt / 1 phân; hết hạt / phân không tự mua (không trừ 🪷)', async () => {
  tick();
  assert.equal((await post('dung@x.vn', '/farm/claim', { plot: 12 })).status, 200);
  const inv = async (item) => (await q1('SELECT n FROM farm_inv WHERE email = ? AND item = ?', 'dung@x.vn', item))?.n ?? 0;
  const bal = async () => (await q1("SELECT balance FROM players WHERE email = 'dung@x.vn'")).balance;
  await give('dung@x.vn', 50); const b0 = await bal();
  for (const i of [0, 1, 2, 4]) { tick(); const r = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'plant', i, c: 'raumuong' }] }); assert.ok(r.body.results[0].ok); assert.equal(await inv('s:raumuong'), [0, 1, 2, 4].indexOf(i) === 3 ? 0 : 3 - [0, 1, 2, 4].indexOf(i)); }
  tick(); const r5 = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'plant', i: 5, c: 'raumuong' }] });
  assert.equal(r5.body.results[0].why, 'het-hat'); assert.equal(await bal(), b0); // không có buy: không tự mua hạt
  tick(); assert.ok((await post('dung@x.vn', '/farm/act', { acts: [{ do: 'water', i: 0 }] })).body.results[0].ok);
  tick(); assert.ok((await post('dung@x.vn', '/farm/act', { acts: [{ do: 'fert', i: 0 }] })).body.results[0].ok); assert.equal(await inv('fert'), 0); // bón = 3 phân pet (quà 3)
  tick(); assert.equal((await post('dung@x.vn', '/farm/act', { acts: [{ do: 'fert', i: 4 }] })).body.results[0].why, 'het-phan'); assert.equal(await bal(), b0); // không tự mua
  await env.DB.prepare("INSERT INTO farm_inv (email, item, n) VALUES ('dung@x.vn', 'fert', 1), ('dung@x.vn', 'poop', 4) ON CONFLICT(email, item) DO UPDATE SET n = excluded.n").run();
  tick(); assert.ok((await post('dung@x.vn', '/farm/act', { acts: [{ do: 'fert', i: 1 }] })).body.results[0].ok); assert.equal(await inv('fert'), 0); assert.equal(await inv('poop'), 2); // lấy 'fert' trước rồi 'poop'
  tick(); assert.equal((await post('dung@x.vn', '/farm/act', { acts: [{ do: 'fert', i: 2 }] })).body.results[0].why, 'het-phan'); // còn 2 < 3
  await env.DB.prepare("DELETE FROM farm_inv WHERE email = 'dung@x.vn' AND item = 'poop'").run();
  tick(2 * H); const h = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'harvest', i: 0 }] });
  assert.equal(h.body.harvests.length, 1); assert.equal(h.body.harvests[0].i, 0); // thu đúng một luống được bấm
});

test('tưới / bón tăng tốc trên Worker: −10 phút / lần, 1 lần / giờ / luống mỗi việc; bón đang chờ thì không trừ phân; tưới đang chờ vẫn giữ ẩm', async () => {
  tick(); const t = now();
  const plot = (await q1("SELECT plot FROM farm_plots WHERE email = 'dung@x.vn'")).plot;
  const e0 = { o: 1, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0 };
  await env.DB.prepare('UPDATE farm_plots SET beds = ? WHERE plot = ?').bind(JSON.stringify(Array.from({ length: 16 }, (_, i) => (i === 0 ? { ...e0, c: 'caibap', p: t, t, w: 0 } : { ...e0, o: i < 7 ? 1 : 0 }))), plot).run();
  await env.DB.prepare("INSERT INTO farm_inv (email, item, n) VALUES ('dung@x.vn', 'fert', 15) ON CONFLICT(email, item) DO UPDATE SET n = 15").run();
  const bed0 = async () => JSON.parse((await q1('SELECT beds FROM farm_plots WHERE plot = ?', plot)).beds)[0];
  const fert = async () => (await q1("SELECT n FROM farm_inv WHERE email = 'dung@x.vn' AND item = 'fert'")).n;
  let r = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'water', i: 0 }] }); assert.equal(r.body.results[0].boost, 10);
  tick(); r = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'fert', i: 0 }] }); assert.equal(r.body.results[0].boost, 10); assert.equal(await fert(), 12);
  tick(); r = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'fert', i: 0 }] }); assert.equal(r.body.results[0].why, 'cho-bon'); assert.ok(r.body.results[0].wait > 0); assert.equal(await fert(), 12); // đang chờ: không trừ phân
  tick(); r = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'water', i: 0 }] }); assert.equal(r.body.results[0].ok, true); assert.equal(r.body.results[0].boost, undefined); assert.ok(r.body.results[0].wait > 0); // vẫn tưới ẩm, không trừ phút
  const b1 = await bed0(); assert.equal(b1.bm, 20); assert.ok(b1.w > now() + 17 * H);
  tick(H); r = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'water', i: 0 }, { do: 'fert', i: 0 }] }); assert.equal(r.body.results[0].boost, 10); assert.equal(r.body.results[1].boost, 10);
  assert.equal((await bed0()).bm, 40);
  // cải bắp 8 giờ, ẩm liên tục, đã −40 phút ⇒ chín ở mốc gieo + 7 giờ 20 phút
  const b2 = (await call('dung@x.vn', 'GET', '/farm/me')).body.plot.beds[0], R2 = await import('../../src/farm/rules.js');
  assert.equal(R2.settle(b2, t + 10 * H).r, t + 8 * H - 40 * M);
  setNow(t + 70 * M + 5 * M); // trả đồng hồ cho các test sau
  await env.DB.prepare("DELETE FROM farm_inv WHERE email = 'dung@x.vn' AND item = 'fert'").run(); // test hốt phân sau tính từ 0
});

test('mới gieo trên đất còn ẩm: Worker cho tưới luôn và −10 phút', async () => {
  tick(); const t = now(), plot = (await q1("SELECT plot FROM farm_plots WHERE email = 'dung@x.vn'")).plot;
  const e0 = { o: 1, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0 };
  await env.DB.prepare('UPDATE farm_plots SET beds = ? WHERE plot = ?').bind(JSON.stringify(Array.from({ length: 16 }, (_, i) => ({ ...e0, o: i < 7 ? 1 : 0, w: i === 3 ? t + 10 * H : 0 }))), plot).run();
  await env.DB.prepare("INSERT INTO farm_inv (email, item, n) VALUES ('dung@x.vn', 's:raumuong', 2) ON CONFLICT(email, item) DO UPDATE SET n = 2").run();
  assert.ok((await post('dung@x.vn', '/farm/act', { acts: [{ do: 'plant', i: 3, c: 'raumuong' }] })).body.results[0].ok);
  tick(); const r = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'water', i: 3 }] });
  assert.equal(r.body.results[0].ok, true); assert.equal(r.body.results[0].boost, 10);
  assert.equal(r.body.plot.beds[3].bm, 10);
});

test('sâu khi lớn trên Worker: bắt sâu miễn phí, về tốc độ thường; pet Vui ≥ 40 không còn tự bắt: pc luôn 0', async () => {
  tick(); const t = now();
  const plot = (await q1("SELECT plot FROM farm_plots WHERE email = 'dung@x.vn'")).plot;
  const e0 = { o: 1, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0 };
  await env.DB.prepare('UPDATE farm_plots SET beds = ? WHERE plot = ?').bind(JSON.stringify(Array.from({ length: 16 }, (_, i) => (i === 0 ? { ...e0, c: 'caibap', p: t - 6 * H, g: 6, t, w: t + 10 * H, gb: t } : { ...e0, o: i < 7 ? 1 : 0 }))), plot).run();
  const bal0 = (await q1("SELECT balance FROM players WHERE email = 'dung@x.vn'")).balance;
  let me1 = (await call('dung@x.vn', 'GET', '/farm/me')).body; assert.equal(me1.plot.beds[0].gb, t); assert.equal(me1.plot.beds[0].pc, 0);
  const r = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'bug', i: 0 }] });
  assert.equal(r.body.results[0].ok, true); assert.equal(r.body.results[0].pest, true);
  assert.equal(r.body.plot.beds[0].gb, 0); assert.equal((await q1("SELECT balance FROM players WHERE email = 'dung@x.vn'")).balance, bal0); // miễn phí
  tick(); assert.equal((await post('dung@x.vn', '/farm/act', { acts: [{ do: 'bug', i: 0 }] })).body.results[0].why, 'khong-sau');
  await env.DB.prepare(`INSERT INTO pets (id, owner, owner_name, species, breed, name, name_lc, plot, no, sach, vui, than, upd_at, care_at, care_day, created_at)
    VALUES ('farm-pet-1', 'dung@x.vn', 'dung', 'dog', 'corgi', 'Mực', 'mực-farm', 9, 80, 80, 55, 50, ?, ?, '2026-11-11', ?)`).bind(t, t, t).run();
  me1 = (await call('dung@x.vn', 'GET', '/farm/me')).body; assert.equal(me1.plot.beds[0].pc, 0); assert.equal(me1.plot.beds[1].sd, (plot - 1) * 16 + 1); // pet Vui 55: vẫn 0
  await env.DB.prepare("DELETE FROM pets WHERE id = 'farm-pet-1'").run();
});

test('độ tươi sau chín trên Worker: từ 12 giờ hư (thu ⇒ chet), dọn ⇒ đất chai, cuốc lại đất nghỉ 2 giờ; bỏ sâu sau chín', async () => {
  tick(); const t = now();
  const plot = (await q1("SELECT plot FROM farm_plots WHERE email = 'dung@x.vn'")).plot;
  const e0 = { o: 1, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0 };
  const ripe = (h) => ({ ...e0, c: 'caibap', p: t - (h + 8) * H, g: 8, t: t - h * H, w: t + 5 * H, r: t - h * H });
  await env.DB.prepare('UPDATE farm_plots SET beds = ? WHERE plot = ?').bind(JSON.stringify(Array.from({ length: 16 }, (_, i) => (i === 0 ? ripe(12) : i === 1 ? ripe(9) : i === 2 ? ripe(11.9) : { ...e0, o: i < 7 ? 1 : 0 }))), plot).run();
  await env.DB.prepare("UPDATE players SET balance = 10 WHERE email = 'dung@x.vn'").run();
  const act = (acts) => { tick(); return post('dung@x.vn', '/farm/act', { acts }); };
  assert.equal((await act([{ do: 'harvest', i: 0 }])).body.results[0].why, 'chet'); // đúng 12 giờ: hư, không thu
  assert.equal((await act([{ do: 'bug', i: 1 }])).body.results[0].why, 'khong-sau'); // 9 giờ (dập): không còn sâu sau chín
  const h2 = (await act([{ do: 'harvest', i: 2 }])).body; assert.equal(h2.results[0].ok, true); assert.equal(h2.harvests[0].q, 3); // 11,9 giờ: dập còn 30 %
  const c = (await act([{ do: 'clear', i: 0 }])).body; assert.equal(c.results[0].dead, true); assert.equal(c.plot.beds[0].s, 2); // hư ⇒ đất chai
  const p = (await act([{ do: 'plow', i: 0 }])).body; assert.equal(p.results[0].ok, true);
  assert.equal(p.plot.beds[0].s, 3); assert.equal(p.plot.beds[0].ru - now(), 2 * H); // cuốc lại đất: nghỉ 2 giờ
  assert.equal((await act([{ do: 'plant', i: 0, c: 'raumuong' }])).body.results[0].why, 'dat-nghi');
});

test('mua ô đất: ref <email>:cell<n> + một batch; bấm 2 lần không trừ 2 lần; giá máy chủ tính, env kẹp', async () => {
  tick();
  assert.equal((await post('an@x.vn', '/farm/expand', { cell: 3 })).body.error, 'money');
  await give('an@x.vn', 1000);
  env.FARM_CELL_BASE = '5'; // ngoài khoảng 50–1.000 ⇒ dùng 100
  const [a, b] = await Promise.all([post('an@x.vn', '/farm/expand', { cell: 3 }), post('an@x.vn', '/farm/expand', { cell: 3 })]);
  assert.ok([a, b].every((r) => r.status === 200), JSON.stringify([a.body.error, b.body.error]));
  const rows = (await env.DB.prepare("SELECT amount, ref FROM ledger WHERE kind = 'farm_expand' AND email = 'an@x.vn'").all()).results;
  assert.deepEqual(rows, [{ amount: -100, ref: 'an@x.vn:cell7' }]);
  assert.equal((await q1("SELECT balance FROM players WHERE email = 'an@x.vn'")).balance, 900);
  const c8 = await post('an@x.vn', '/farm/expand', { cell: 7 });
  assert.equal(c8.body.price, 180); assert.equal(c8.body.balance, 720);
  assert.equal(c8.body.plot.beds[7].o, 1);
  delete env.FARM_CELL_BASE;
});

test('chợ làng: bán theo danh sách trắng, trừ kho n >= ? + GUARD, một dòng sổ / giỏ, van FARM_SELL_DAY_MAX, FARM_SHOP_OFF', async () => {
  tick();
  assert.equal((await post('an@x.vn', '/farm/shop', { op: 'sell', items: [{ item: 's:raumuong', n: 1 }] })).status, 400); // hạt không bán lại (C5)
  assert.equal((await post('an@x.vn', '/farm/shop', { op: 'sell', items: [{ item: 'fert', n: 1 }] })).status, 400);
  assert.equal((await post('an@x.vn', '/farm/shop', { op: 'sell', items: [{ item: 'c:raumuong', n: 99 }] })).body.error, 'het-hang');
  const bal0 = (await q1("SELECT balance FROM players WHERE email = 'an@x.vn'")).balance;
  const [a, b] = await Promise.all([post('an@x.vn', '/farm/shop', { op: 'sell', items: [{ item: 'c:raumuong', n: 20 }] }), post('an@x.vn', '/farm/shop', { op: 'sell', items: [{ item: 'c:raumuong', n: 20 }] })]);
  assert.equal([a, b].filter((r) => r.status === 200 && r.body.ok).length, 1, 'bán cùng hàng từ 2 tab: chỉ một lần');
  assert.equal((await q1("SELECT balance FROM players WHERE email = 'an@x.vn'")).balance, bal0 + 8); // 2 phần (20 trái) × 4 🪷 (lãi ×3)
  assert.equal((await q1("SELECT COUNT(*) AS c FROM ledger WHERE kind = 'farm_sell' AND email = 'an@x.vn'")).c, 1);
  // mua hạt: một dòng farm_buy (phân không còn bán sẵn: kho chung 0 ⇒ het-hang-cho)
  assert.equal((await post('an@x.vn', '/farm/shop', { op: 'buy', items: [{ item: 'fert', n: 3 }] })).body.error, 'het-hang-cho');
  const buy = await post('an@x.vn', '/farm/shop', { op: 'buy', items: [{ item: 's:carot', n: 3 }] });
  assert.equal(buy.body.amount, 3); assert.equal(buy.body.inv['s:carot'], 3);
  assert.equal((await post('an@x.vn', '/farm/shop', { op: 'buy', items: [{ item: 's:dauhalan', n: 1 }] })).body.error, 'trai-mua');
  // van ngày
  await env.DB.prepare("INSERT INTO farm_inv (email, item, n) VALUES ('an@x.vn', 'c:dautay', 100)").run();
  env.FARM_SELL_DAY_MAX = '10';
  const v = await post('an@x.vn', '/farm/shop', { op: 'sell', items: [{ item: 'c:dautay', n: 20 }] });
  assert.equal(v.body.error, 'cho-het-tien'); assert.equal(v.body.left, 2); // 10 − 8 đã bán
  env.FARM_SHOP_OFF = '1';
  assert.equal((await post('an@x.vn', '/farm/shop', { op: 'sell', items: [{ item: 'c:dautay', n: 1 }] })).status, 503);
  delete env.FARM_SELL_DAY_MAX; delete env.FARM_SHOP_OFF;
});

test('giỏ mua chợ làng: nhiều món một request, một dòng farm_buy, máy chủ tính giá, ≤ 99 / món, thiếu 🪷 thì không đổi gì', async () => {
  tick(); await env.DB.prepare("INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES ('cuong@x.vn', 'cuong', ?, ?)").bind(now(), now()).run();
  await env.DB.prepare("UPDATE players SET balance = 40 WHERE email = 'cuong@x.vn'").run();
  const inv = async (item) => (await q1('SELECT n FROM farm_inv WHERE email = ? AND item = ?', 'cuong@x.vn', item))?.n ?? 0;
  const s0 = await inv('s:raumuong'), f0 = await inv('fert'), price = 15 * 1 + 2 * 2; // rau muống 1 🪷, cải bắp 2 🪷
  const r = await post('cuong@x.vn', '/farm/shop', { op: 'buy', items: [{ item: 's:raumuong', n: 10 }, { item: 's:raumuong', n: 5 }, { item: 's:caibap', n: 2 }] });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.amount, price);
  assert.equal(await inv('s:raumuong'), s0 + 15); assert.equal(await inv('fert'), f0); assert.equal(await inv('s:caibap') >= 2, true);
  assert.equal((await q1("SELECT COUNT(*) AS c FROM ledger WHERE email = 'cuong@x.vn' AND kind = 'farm_buy' AND ref = ?", `cuong@x.vn:${'farm-' + aidN + '-xxxxxxxx'}`)).c, 1);
  assert.equal((await q1("SELECT balance FROM players WHERE email = 'cuong@x.vn'")).balance, 40 - price);
  tick(); assert.equal((await post('cuong@x.vn', '/farm/shop', { op: 'buy', items: [{ item: 's:raumuong', n: 60 }, { item: 's:raumuong', n: 40 }] })).status, 400); // 100 sau khi gộp
  tick(); assert.equal((await post('cuong@x.vn', '/farm/shop', { op: 'buy', items: [{ item: 's:raumuong', n: 100 }] })).status, 400);
  tick(); const s1 = await inv('s:raumuong'), poor = await post('cuong@x.vn', '/farm/shop', { op: 'buy', items: [{ item: 's:caibap', n: 99 }] });
  assert.equal(poor.body.error, 'money'); assert.equal(poor.body.need, 198); assert.equal(await inv('s:raumuong'), s1); // thiếu tiền: không đổi gì
});

test('trần 2.000 POST / ngày / email cho /farm/* (429; bỏ trần 400, giữ 2.000 chống spam ghi D1)', async () => {
  tick();
  await env.DB.prepare("UPDATE farm_users SET helps = json_set(helps, '$.posts', 400) WHERE email = 'binh@x.vn'").run();
  assert.equal((await post('binh@x.vn', '/farm/act', { acts: [{ do: 'harvest', i: 0 }] })).status, 200); // 400 không còn chặn (thu luống trống: không đổi gì)
  tick(); await env.DB.prepare("UPDATE farm_users SET helps = json_set(helps, '$.posts', 2000) WHERE email = 'binh@x.vn'").run();
  const r = await post('binh@x.vn', '/farm/act', { acts: [{ do: 'water', i: 0 }] });
  assert.equal(r.status, 429); assert.equal(r.body.error, 'het-luot-ngay');
  await env.DB.prepare("UPDATE farm_users SET helps = json_set(helps, '$.posts', 0) WHERE email = 'binh@x.vn'").run();
});

test('/farm/map: 1 dòng tóm tắt / ruộng, không email, cache MAP_CACHE_MS (3 s, thử)', async () => {
  tick();
  const m1 = await call('cuong@x.vn', 'GET', '/farm/map');
  assert.equal(m1.body.plots.length, 12);
  assert.ok(!JSON.stringify(m1.body).includes('@x.vn'));
  const plotA = (await q1("SELECT plot FROM farm_plots WHERE email = 'an@x.vn'")).plot, pick = (r) => r.body.plots.find((p) => p.plot === plotA);
  assert.equal(pick(m1).n, 'an'); assert.equal(pick(m1).beds.length, 16);
  await env.DB.prepare("UPDATE farm_plots SET summary = '{\"n\":\"doi\"}' WHERE plot = ?").bind(plotA).run();
  tick(1_000);
  assert.equal(pick(await call('cuong@x.vn', 'GET', '/farm/map')).n, 'an'); // trong 3 s: bản cache
  tick(2_500);
  assert.equal(pick(await call('cuong@x.vn', 'GET', '/farm/map')).n, 'doi');
  await post('an@x.vn', '/farm/act', { acts: [{ do: 'water', i: 2 }] }); // ghi lại tóm tắt thật
});

test('tưới giùm: +1 🪷 chỉ khi có luống khô thật, sổ farm_aid ref theo mốc khô; hết khô thì không tưới lại (bỏ khoá 1 người / ruộng / ngày)', async () => {
  tick();
  const plotB = (await q1("SELECT plot FROM farm_plots WHERE email = 'binh@x.vn'")).plot;
  assert.equal((await post('khach@x.vn', '/farm/visit', { plot: plotB, do: 'water' }, { m: 0 })).status, 403); // người ngoài team bị từ chối
  assert.equal((await post('test@example.com', '/farm/visit', { plot: plotB, do: 'water' })).body.error, 'test'); // tài khoản thử bị từ chối
  assert.equal((await post('cuong@x.vn', '/farm/visit', { plot: plotB, do: 'water' })).body.error, 'khong-kho'); // ruộng trống, không có luống khô
  await post('binh@x.vn', '/farm/act', { acts: [{ do: 'plant', i: 0, c: 'caibap' }] }); // gieo, không tưới
  const w = await post('cuong@x.vn', '/farm/visit', { plot: plotB, do: 'water' });
  assert.equal(w.status, 200); assert.equal(w.body.watered, 1);
  const led = await q1("SELECT email, amount, ref FROM ledger WHERE kind = 'farm_aid'");
  assert.equal(led.email, 'cuong@x.vn'); assert.equal(led.amount, 1); assert.match(led.ref, new RegExp(`^${plotB}:0:\\d+:\\d+:water$`)); assert.ok(!led.ref.includes('@'));
  tick();
  assert.equal((await post('cuong@x.vn', '/farm/visit', { plot: plotB, do: 'water' })).body.error, 'khong-kho'); // vừa tưới: ẩm 18 giờ
  assert.equal((await post('an@x.vn', '/farm/visit', { plot: plotB, do: 'water' })).body.error, 'khong-kho');
  const inbox = await call('binh@x.vn', 'GET', '/farm/me');
  assert.equal(inbox.body.inbox[0].kind, 'water'); assert.equal(inbox.body.inbox[0].from_name, 'cuong');
});

test('hái giùm: thu được NGAY khi vừa chín, chia chủ 80 % / người hái 20 % cả điểm lẫn nông sản; chủ chỉ nhận thông báo (không trả lời)', async () => {
  tick();
  const plotB = (await q1("SELECT plot FROM farm_plots WHERE email = 'binh@x.vn'")).plot;
  assert.equal((await post('cuong@x.vn', '/farm/visit', { plot: plotB, do: 'pick', beds: [0] })).body.error, 'chua-co-ruong'); // bảo mật: người thu hộ phải có ruộng
  tick(); assert.equal((await post('cuong@x.vn', '/farm/claim', { plot: 3 })).status, 200);
  tick(8 * H + M); // cải bắp chín đúng 8 giờ sau khi tưới hộ: vừa chín ~1 phút
  const r = await post('cuong@x.vn', '/farm/visit', { plot: plotB, do: 'pick', beds: [0], line: 2 });
  assert.equal(r.status, 200, JSON.stringify(r.body)); // không còn de-chu-thu (bỏ luật chín ≥ 8 giờ)
  tick(8 * H); // giữ nhịp đồng hồ như trước cho các test sau
  const p = r.body.picked[0];
  assert.equal(p.me + p.owner, p.pts); assert.equal(p.me, Math.round(p.pts * 0.2));
  assert.equal(p.q, 10); assert.equal(p.mine, 2); // hái trộm nông sản thật, 2 trái về người hái
  assert.equal((await q1("SELECT n FROM farm_inv WHERE email = 'binh@x.vn' AND item = 'c:caibap'")).n, 8);
  assert.equal((await q1("SELECT n FROM farm_inv WHERE email = 'cuong@x.vn' AND item = 'c:caibap'")).n, 2);
  const msg = (await call('binh@x.vn', 'GET', '/farm/me')).body.inbox.find((x) => x.kind === 'pick');
  assert.equal(msg.line, 2); assert.equal(msg.n, 2); assert.equal(msg.q, 10); assert.equal(msg.beds, 1); assert.equal(msg.from_email, undefined); // chỉ tên người hái
  // chỉ thông báo, không trả lời: không còn /farm/reply, /farm/me không trả replies, hộp tin không có cột reply
  assert.equal((await post('binh@x.vn', '/farm/reply', { id: msg.id, r: 1 })).status, 404);
  assert.equal((await call('cuong@x.vn', 'GET', '/farm/me')).body.replies, undefined);
  assert.ok(!(await env.DB.prepare("SELECT name FROM pragma_table_info('farm_inbox')").all()).results.some((x) => x.name === 'reply'));
  // Bỏ công tắc Nhận giúp (bảo mật): /farm/help trả 410; không có cột help_on
  assert.equal((await post('binh@x.vn', '/farm/help', { on: false })).status, 410);
  const cols = (await env.DB.prepare("SELECT name FROM pragma_table_info('farm_users')").all()).results.map((x) => x.name); assert.ok(!cols.includes('help_on'));
});

test('thu hoạch hộ: không còn trần luống (bỏ trần 20 / người / ngày; bỏ trần theo ruộng); luống thứ 21+ vẫn được, sang ngày mới đếm lại', async () => {
  tick(); const t0 = now();
  assert.equal((await post('em@x.vn', '/farm/claim', { plot: 11 })).status, 200);
  const ripe = async (plot) => { const t = now(), b = { o: 1, s: 0, ru: 0, c: 'caibap', p: t - 18 * H, g: 8, t: t - 10 * H, w: t + 10 * H, f: 0, fed: 0, d: 0, r: t - 10 * H, k: 0, b: 0, x: 0 };
    await env.DB.prepare('UPDATE farm_plots SET beds = ?, hold_until = NULL, meta = ? WHERE plot = ?').bind(JSON.stringify(Array.from({ length: 16 }, () => ({ ...b }))), '{}', plot).run(); };
  const pick = async (plot, beds) => { tick(); return post('gia@x.vn', '/farm/visit', { plot, do: 'pick', beds }); };
  tick(); assert.equal((await post('gia@x.vn', '/farm/claim', { plot: 4 })).status, 200); // người thu hộ phải có ruộng (bảo mật)
  await ripe(11); await ripe(12); // ruộng của em@ và dung@ (test trước), mỗi ruộng 16 luống chín 10 giờ
  for (const i of [0, 1, 2, 3, 4]) assert.equal((await pick(11, [i])).status, 200); // 5 luống một ruộng: không còn trần 3 / ruộng, 2 / người / ruộng
  assert.equal((await pick(11, [5, 6, 7, 8, 9, 10])).status, 200); assert.equal((await pick(11, [11])).status, 200); // 12 luống ở ruộng 11 (≤ 6 luống / lần)
  assert.equal((await pick(12, [0, 1, 2, 3, 4, 5])).status, 200);
  const r20 = await pick(12, [6, 7]); assert.equal(r20.status, 200, JSON.stringify(r20.body)); // + 8 ở ruộng 12 = 20
  assert.equal((await call('gia@x.vn', 'GET', '/farm/me')).body.me.today.picks, 20);
  const r21 = await pick(12, [8]); assert.equal(r21.status, 200, JSON.stringify(r21.body)); // luống thứ 21: trước 14/11 bị 'het-luot'
  const r26 = await pick(11, [12, 13, 14, 15]); assert.equal(r26.status, 200, JSON.stringify(r26.body)); // + 4 = 25 luống, vẫn được
  assert.equal((await call('gia@x.vn', 'GET', '/farm/me')).body.me.today.picks, 25);
  assert.equal((await pick(11, Array.from({ length: 7 }, (_, i) => i))).status, 400); // một lần gửi tối đa 6 luống, không trùng
  assert.equal((await pick(11, [12, 12])).status, 400);
  tick(24 * H); await ripe(12);
  const r1 = await pick(12, [8]); assert.equal(r1.status, 200, JSON.stringify(r1.body)); // ngày mới: tính lại
  assert.equal((await call('gia@x.vn', 'GET', '/farm/me')).body.me.today.picks, 1);
  setNow(t0 + 5 * M); // trả đồng hồ cho các test sau (rô-bốt, bảng tuần tính theo giờ)
});

test('thu hoạch hộ: tươi 0–4 giờ 20 / 80; héo 4–8 giờ 10 / 90 còn 50 %; dập 8–12 giờ 10 / 90 còn 30 %; từ 12 giờ hư: 409 chet', async () => {
  tick(); const t = now(), bed = (age) => ({ o: 1, s: 0, ru: 0, c: 'caibap', p: t - (age + 8) * H, g: 8, t: t - age * H, w: t + 10 * H, f: 0, fed: 0, d: 0, r: t - age * H, k: 0, b: 0, x: 0 });
  await env.DB.prepare('UPDATE farm_plots SET beds = ?, meta = ? WHERE plot = 11').bind(JSON.stringify([bed(3.9), bed(6), bed(10), bed(4.2), bed(8.2), bed(12.2), ...Array.from({ length: 10 }, () => ({ o: 0, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0 }))]), '{}').run();
  assert.equal((await post('hoa@x.vn', '/farm/claim', { plot: 5 })).status, 200); tick();
  const dead = await post('hoa@x.vn', '/farm/visit', { plot: 11, do: 'pick', beds: [5] }); // 12,2 giờ: hư, không hái được
  assert.equal(dead.status, 409); assert.equal(dead.body.error, 'chet');
  const r = await post('hoa@x.vn', '/farm/visit', { plot: 11, do: 'pick', beds: [0, 1, 2, 3, 4] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const [a, b2, c, d4, d8] = r.body.picked;
  assert.equal(a.me, Math.round(a.pts * 0.2)); assert.equal(a.owner, a.pts - a.me); assert.equal(a.q, 10); // 3,9 giờ: còn tươi, 20 / 80
  assert.equal(d4.me, Math.round(d4.pts * 0.1)); assert.equal(d4.q, 5); // vừa quá 4 giờ: héo, 10 / 90, còn 50 %
  assert.equal(d8.q, 3); assert.equal(d8.me, Math.round(d8.pts * 0.1)); // vừa quá 8 giờ: dập, còn 30 %
  assert.equal(b2.me, Math.round(b2.pts * 0.1)); assert.equal(b2.owner, b2.pts - b2.me); // héo 6 giờ: 10 / 90
  assert.equal(c.me, Math.round(c.pts * 0.1)); assert.equal(c.owner, c.pts - c.me); // dập 10 giờ: 10 / 90
  assert.equal(b2.q, 5); assert.equal(c.q, 3); // còn 50 % / 30 % sản lượng (trái), về kho chủ
  assert.ok(b2.pts < a.pts && c.pts < b2.pts);
});

test('hái trộm nông sản thật: bảng q × tỉ lệ, tổng hai kho = q; hai người cùng luống; quả hiếm về chủ; hộp tin gộp mỗi cây một dòng; van FARM_PICK_DAY_MAX; bán 7 lạng', async () => {
  // Bảng H1 (hàm thuần): q chỉ 10 / 5 / 3 / 2
  for (const [q, age, mine] of [[10, 1 * H, 2], [5, 1 * H, 1], [3, 1 * H, 1], [2, 1 * H, 0], [10, 9 * H, 1], [5, 13 * H, 1], [3, 19 * H, 0], [2, 19 * H, 0]]) {
    const sp = F.pickSplit(q, age); assert.equal(sp.mine, mine, `q=${q} age=${age / H}`); assert.equal(sp.mine + sp.own, q);
  }
  tick(); const t = now(), bed = (age, c = 'caibap', k = 0) => ({ o: 1, s: 0, ru: 0, c, p: t - (age + 8) * H, g: 8, t: t - age * H, w: t + 10 * H, f: 0, fed: 0, d: 0, r: t - age * H, k, b: 0, x: 0 });
  const e0 = { o: 1, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0 };
  await env.DB.prepare('UPDATE farm_plots SET beds = ?, meta = ? WHERE plot = 11').bind(JSON.stringify([bed(1), bed(1), bed(1, 'dautay', 1), bed(6), bed(10), bed(10), bed(2), bed(2), bed(2), ...Array.from({ length: 7 }, () => ({ ...e0 }))]), '{}').run();
  const inv = async (e, item) => (await q1('SELECT n FROM farm_inv WHERE email = ? AND item = ?', e, item))?.n ?? 0;
  const O = 'em@x.vn', A = 'hoa@x.vn', B = 'gia@x.vn';
  // Hai người cùng hái một luống: một người được, người sau 409 chua-chin; tổng hai kho tăng đúng q = 10
  const o0 = await inv(O, 'c:caibap'), a0 = await inv(A, 'c:caibap'), b0 = await inv(B, 'c:caibap');
  const [x, y] = await Promise.all([post(A, '/farm/visit', { plot: 11, do: 'pick', beds: [0] }), post(B, '/farm/visit', { plot: 11, do: 'pick', beds: [0] })]);
  assert.deepEqual([x.status, y.status].sort(), [200, 409]); assert.equal([x, y].find((r) => r.status === 409).body.error, 'chua-chin');
  const win = x.status === 200 ? A : B;
  assert.equal((await inv(O, 'c:caibap')) - o0, 8); assert.equal((await inv(A, 'c:caibap')) - a0 + (await inv(B, 'c:caibap')) - b0, 2);
  assert.equal((await inv(win, 'c:caibap')) - (win === A ? a0 : b0), 2);
  // Nhiều luống, nhiều cây, một lần: quả hiếm (ép rareRoll) về chủ 100 %
  tick(); const o1 = await inv(O, 'c:caibap'), a1 = await inv(A, 'c:caibap'), od = await inv(O, 'c:dautay'), ad = await inv(A, 'c:dautay'), ov = await inv(O, 'c:cavang'), av = await inv(A, 'c:cavang');
  const grv = crypto.getRandomValues; crypto.getRandomValues = (a) => { a.fill(0); return a; };
  let r; try { r = await post(A, '/farm/visit', { plot: 11, do: 'pick', beds: [1, 2, 3, 4, 5], line: 1 }); } finally { crypto.getRandomValues = grv; }
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.picked.map((p) => [p.q, p.mine]), [[10, 2], [5, 1], [5, 1], [3, 0], [3, 0]]); // tươi 10→2, dâu lứa sau 5→1, héo 6 giờ 5→1, dập 10 giờ 3→0
  assert.ok(r.body.picked.every((p) => p.rare && p.me + p.owner <= p.pts)); // điểm vẫn chia như cũ
  assert.equal((await inv(A, 'c:caibap')) - a1, 3); assert.equal((await inv(O, 'c:caibap')) - o1, 18); // 21 lạng: 3 + 18
  assert.equal((await inv(A, 'c:dautay')) - ad, 1); assert.equal((await inv(O, 'c:dautay')) - od, 4);
  assert.equal((await inv(O, 'c:cavang')) - ov, 50); assert.equal((await inv(A, 'c:cavang')) - av, 0); // quả hiếm 5 × 10 lạng về chủ
  const ib = (await call(O, 'GET', '/farm/me')).body.inbox.filter((m) => m.kind === 'pick' && m.from_name === 'hoa');
  const rows = ib.filter((m) => m.line === 1); // gộp mỗi loại cây MỘT dòng
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((m) => [m.crop, m.n, m.q, m.beds]).sort(), [['caibap', 3, 21, 4], ['dautay', 1, 5, 1]]);
  assert.ok(rows.every((m) => m.from_email === undefined));
  // Dòng cũ (trước migration): q / beds NULL vẫn đọc được để máy khách in kiểu cũ
  await env.DB.prepare("INSERT INTO farm_inbox (to_email, at, kind, from_email, from_name, crop, n, pts, line) VALUES (?, ?, 'pick', ?, 'cu', 'caibap', 10, 5, 0)").bind(O, now(), A).run();
  const old = (await call(O, 'GET', '/farm/me')).body.inbox.find((m) => m.from_name === 'cu');
  assert.equal(old.q, null); assert.equal(old.beds, null); assert.equal(old.n, 10);
  // Van FARM_PICK_DAY_MAX: vượt số luống / ngày thì 409 het-luot, không ghi
  tick(); const picks = (await call(A, 'GET', '/farm/me')).body.me.today.picks; env.FARM_PICK_DAY_MAX = String(picks + 1);
  try {
    tick(); const a2 = await inv(A, 'c:caibap'), over = await post(A, '/farm/visit', { plot: 11, do: 'pick', beds: [6, 7] });
    assert.equal(over.status, 409); assert.equal(over.body.error, 'het-luot'); assert.equal(await inv(A, 'c:caibap'), a2);
    tick(); assert.equal((await post(A, '/farm/visit', { plot: 11, do: 'pick', beds: [6] })).status, 200);
    tick(); assert.equal((await post(A, '/farm/visit', { plot: 11, do: 'pick', beds: [7] })).body.error, 'het-luot');
  } finally { delete env.FARM_PICK_DAY_MAX; }
  tick(); assert.equal((await post(A, '/farm/visit', { plot: 11, do: 'pick', beds: [7] })).status, 200); // van tắt (mặc định 0): không giới hạn
  // Bán 7 lạng (phần lẻ): kho trừ đúng 7, không sinh / mất lạng; tiền làm tròn xuống cả giỏ
  tick(); const a3 = await inv(A, 'c:caibap'), w3 = (await q1('SELECT balance FROM players WHERE email = ?', A)).balance;
  const sell = await post(A, '/farm/shop', { op: 'sell', items: [{ item: 'c:caibap', n: 7 }] });
  assert.equal(sell.status, 200, JSON.stringify(sell.body));
  assert.equal(await inv(A, 'c:caibap'), a3 - 7);
  assert.equal((await q1('SELECT balance FROM players WHERE email = ?', A)).balance - w3, Math.floor(F.itemSellPrice('caibap') * 7 / 10));
});

test('dọn dẹp giùm: chỉ luống chết thật; người dọn +1 🪷, chủ −1 🪷 khi còn tiền; mỗi luống trả 1 lần; chặn ruộng mình / chưa có ruộng / tài khoản thử; van tắt + trần ngày', async () => {
  tick(); const t = now(), dead = (h) => ({ o: 1, s: 0, ru: 0, c: 'carot', p: t - (h + 4) * H, g: 4, t: t - h * H, w: t + 5 * H, f: 0, fed: 0, d: 0, r: t - h * H, k: 0, b: 0, x: 0 });
  const e0 = { o: 1, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0 };
  await env.DB.prepare('UPDATE farm_plots SET beds = ?, meta = ? WHERE plot = 11').bind(JSON.stringify([dead(30), dead(10), dead(30), dead(30), dead(26), ...Array.from({ length: 11 }, () => ({ ...e0 }))]), '{}').run();
  await env.DB.prepare("UPDATE players SET balance = 5 WHERE email = 'em@x.vn'").run();
  const bal = async (e) => (await q1('SELECT balance FROM players WHERE email = ?', e))?.balance ?? 0, g0 = await bal('gia@x.vn');
  const clean = (who, bed) => { tick(); return post(who, '/farm/visit', { plot: 11, do: 'clean', bed }); };
  assert.equal((await clean('gia@x.vn', 1)).body.error, 'chua-hu'); // chín 10 giờ: chưa chết
  const v0 = (await q1("SELECT ver FROM players WHERE email = 'em@x.vn'")).ver;
  const r = await clean('gia@x.vn', 0); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await q1("SELECT ver FROM players WHERE email = 'em@x.vn'")).ver, v0 + 1); // bảo mật: trừ ví chủ tăng ver (ghi chen từ Vườn Pet sẽ lùi, không lệch sổ)
  assert.equal(await bal('gia@x.vn'), g0 + 1); assert.equal(await bal('em@x.vn'), 4);
  assert.equal((await q1("SELECT COUNT(*) AS c FROM ledger WHERE kind = 'farm_clean' AND ref LIKE '11:0:%'")).c, 1);
  assert.equal((await q1("SELECT COUNT(*) AS c FROM ledger WHERE kind = 'farm_clean_fee' AND ref LIKE '11:0:%' AND amount = -1 AND email = 'em@x.vn'")).c, 1);
  const beds = JSON.parse((await q1('SELECT beds FROM farm_plots WHERE plot = 11')).beds); assert.equal(beds[0].s, 2); assert.ok(!beds[0].c); // đất chai, chủ phải cày bừa
  assert.equal((await q1("SELECT n FROM farm_inbox WHERE to_email = 'em@x.vn' AND kind = 'clean' ORDER BY id DESC")).n, 1);
  assert.equal((await clean('gia@x.vn', 0)).body.error, 'vua-co-nguoi-don'); // luống đã dọn
  // hai người cùng dọn một luống: chỉ một người được
  tick(); const [a, b2] = await Promise.all([post('gia@x.vn', '/farm/visit', { plot: 11, do: 'clean', bed: 2 }), post('hoa@x.vn', '/farm/visit', { plot: 11, do: 'clean', bed: 2 })]);
  assert.equal([a, b2].filter((x) => x.status === 200).length, 1, JSON.stringify([a.body, b2.body]));
  assert.equal((await q1("SELECT COUNT(*) AS c FROM ledger WHERE kind = 'farm_clean' AND ref LIKE '11:2:%'")).c, 1);
  // chủ hết tiền: không trừ, không ghi dòng phí, người dọn vẫn +1
  await env.DB.prepare("UPDATE players SET balance = 0 WHERE email = 'em@x.vn'").run(); const g1 = await bal('gia@x.vn');
  assert.equal((await clean('gia@x.vn', 3)).status, 200); assert.equal(await bal('em@x.vn'), 0); assert.equal(await bal('gia@x.vn'), g1 + 1);
  assert.equal((await q1("SELECT COUNT(*) AS c FROM ledger WHERE kind = 'farm_clean_fee' AND ref LIKE '11:3:%'")).c, 0);
  assert.equal((await q1("SELECT n FROM farm_inbox WHERE to_email = 'em@x.vn' AND kind = 'clean' ORDER BY id DESC")).n, 0);
  // chặn: ruộng mình, chưa có ruộng, tài khoản thử
  assert.equal((await clean('em@x.vn', 4)).body.error, 'ruong-minh');
  assert.equal((await clean('khong-ruong@x.vn', 4)).body.error, 'chua-co-ruong');
  assert.equal((await clean('test@example.com', 4)).body.error, 'test');
  // van: tắt hẳn / trần ngày (mặc định 0 = không giới hạn)
  env.FARM_CLEAN_OFF = '1'; assert.equal((await clean('hoa@x.vn', 4)).body.error, 'tat-don'); delete env.FARM_CLEAN_OFF;
  env.FARM_CLEAN_DAY_MAX = '1'; assert.equal((await clean('gia@x.vn', 4)).body.error, 'het-luot'); delete env.FARM_CLEAN_DAY_MAX;
  assert.equal((await clean('hoa@x.vn', 4)).status, 200);
});

test('tưới hộ −10 phút: luống đang lớn hết giờ chờ thì trừ; vừa tưới trong 1 giờ chỉ giữ ẩm; luống chín không đụng; vẫn đúng +1 🪷', async () => {
  tick(); const t = now();
  const plot = (await q1("SELECT plot FROM farm_plots WHERE email = 'dung@x.vn'")).plot;
  const e0 = { o: 1, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0 };
  const beds = Array.from({ length: 16 }, (_, i) => ({ ...e0, o: i < 7 ? 1 : 0 }));
  beds[0] = { ...e0, c: 'caibap', p: t - 2 * H, g: 2, t, w: t - M }; // đang lớn, khô, chưa tưới tăng tốc
  beds[1] = { ...e0, c: 'caibap', p: t - 2 * H, g: 2, t, w: t - M, wa: t - 30 * M }; // khô nhưng đồng hồ chờ tưới còn 30 phút
  beds[2] = { ...e0, c: 'caibap', p: t - 9 * H, g: 8, t, w: t - M, r: t - H }; // đã chín
  await env.DB.prepare("UPDATE farm_plots SET beds = ?, meta = '{}' WHERE plot = ?").bind(JSON.stringify(beds), plot).run();
  const bal0 = (await q1("SELECT balance FROM players WHERE email = 'cuong@x.vn'")).balance;
  const r = await post('cuong@x.vn', '/farm/visit', { plot, do: 'water' });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.watered, 2); assert.equal(r.body.boosted, 1); assert.equal(r.body.boost, 10); assert.equal(r.body.lotus, 1);
  const b = JSON.parse((await q1('SELECT beds FROM farm_plots WHERE plot = ?', plot)).beds);
  assert.ok(Math.abs(b[0].g - (2 + 10 / 60)) < 1e-6); assert.equal(b[0].wa, t); assert.equal(b[0].bm, 10); assert.ok(b[0].w > t); // −10 phút, dùng chung đồng hồ wa
  assert.ok(Math.abs(b[1].g - 2) < 1e-6); assert.equal(b[1].wa, t - 30 * M); assert.ok(!b[1].bm); assert.ok(b[1].w > t); // trong giờ chờ: chỉ giữ ẩm
  assert.equal(b[2].g, 8); assert.equal(b[2].r, t - H); assert.ok(!b[2].wa); // chín: không đụng
  assert.equal((await q1("SELECT balance FROM players WHERE email = 'cuong@x.vn'")).balance, bal0 + 1); // tiền không đổi luật: +1 🪷
  tick(); const r2 = await post('dung@x.vn', '/farm/act', { acts: [{ do: 'water', i: 0 }] }); // chủ tưới ngay sau: chung đồng hồ, không trừ thêm
  assert.equal(r2.body.results[0].boost, undefined); assert.ok(r2.body.results[0].wait > 0);
});

test('rô-bốt: tưới + thu khi chủ vắng, KHÔNG gieo lại, điểm 100 %, robot_calc_at chặn chạy hai lần, trần 3 ngày', async () => {
  tick();
  await give('an@x.vn', 500);
  // luống 2 và 3 trồng rau muống, kho còn hạt nhưng Win không gieo lại; hết phân nên Win không bón
  await post('an@x.vn', '/farm/shop', { op: 'buy', items: [{ item: 's:raumuong', n: 10 }] });
  await post('an@x.vn', '/farm/act', { acts: [{ do: 'plant', i: 2, c: 'raumuong' }, { do: 'plant', i: 4, c: 'raumuong' }] });
  await env.DB.prepare("UPDATE farm_inv SET n = 0 WHERE email = 'an@x.vn' AND item IN ('fert', 'poop')").run();
  const seeds0 = (await q1("SELECT n FROM farm_inv WHERE email = 'an@x.vn' AND item = 's:raumuong'")).n;
  const bal0 = (await q1("SELECT balance FROM players WHERE email = 'an@x.vn'")).balance;
  for (const days of [1, 2, 3]) { const x = await post('an@x.vn', '/farm/robot', { days }); assert.equal(x.status, 400); assert.equal(x.body.error, 'bad'); } // bỏ thuê 1–3 ngày
  for (const hours of [1, 24, '12']) assert.equal((await post('an@x.vn', '/farm/robot', { hours })).status, 400);
  assert.equal((await q1("SELECT balance FROM players WHERE email = 'an@x.vn'")).balance, bal0); // bị từ chối: không trừ tiền
  assert.ok(!(await q1("SELECT 1 FROM ledger WHERE kind = 'farm_robot'")));
  const r = await post('an@x.vn', '/farm/robot', { hours: 12 });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.price, 120); assert.equal(r.body.balance, bal0 - 120);
  const ur = await q1("SELECT robot_from, robot_until FROM farm_users WHERE email = 'an@x.vn'");
  assert.equal(ur.robot_until - ur.robot_from, 12 * H); assert.equal(ur.robot_until, now() + 12 * H); // đúng 12 giờ
  const s0 = (await q1("SELECT pts FROM farm_score WHERE email = 'an@x.vn' AND period = 'w2026-11-12'")).pts;
  tick(5 * H); // 2 lứa rau muống (2 giờ) mỗi luống
  const me1 = await call('an@x.vn', 'GET', '/farm/me'); // lần tính cũ > 30 phút: GET ghi một lần
  const u1 = await q1("SELECT robot_calc_at FROM farm_users WHERE email = 'an@x.vn'");
  assert.equal(u1.robot_calc_at, now());
  const s1 = (await q1("SELECT pts, harvests FROM farm_score WHERE email = 'an@x.vn' AND period = 'w2026-11-12'"));
  assert.equal(s1.pts - s0, 2 * 12); // 2 luống × 1 lứa (không gieo lại); ★: tưới đều, chưa bón, rô-bốt không có ★ đúng lúc ⇒ × 1,0; 100 %
  assert.ok(me1.body.inv['c:raumuong'] >= 20);
  assert.equal((await q1("SELECT n FROM farm_inv WHERE email = 'an@x.vn' AND item = 's:raumuong'")).n, seeds0); // không trừ hạt
  assert.ok(me1.body.plot.beds.every((b) => !b.c)); // luống trống sau khi thu
  await call('an@x.vn', 'GET', '/farm/me'); // gọi lại ngay: không chạy hai lần
  assert.equal((await q1("SELECT pts FROM farm_score WHERE email = 'an@x.vn' AND period = 'w2026-11-12'")).pts, s1.pts);
  assert.equal((await q1("SELECT amount FROM ledger WHERE kind = 'farm_robot'")).amount, -120);
});

test('rô-bốt thuê nối tiếp: mỗi lần +12 giờ / −120 🪷, trần 3 ngày còn lại, vượt trần không trừ tiền', async () => {
  tick(); await give('an@x.vn', 2000);
  let until = (await q1("SELECT robot_until FROM farm_users WHERE email = 'an@x.vn'")).robot_until, n = 0;
  assert.ok(until > now()); // còn đang thuê từ bài trên
  while (until - now() + 12 * H <= F.R.robotMaxMs) {
    tick(); const b0 = (await q1("SELECT balance FROM players WHERE email = 'an@x.vn'")).balance;
    const r = await post('an@x.vn', '/farm/robot', { hours: 12 });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.balance, b0 - 120);
    const u2 = (await q1("SELECT robot_until FROM farm_users WHERE email = 'an@x.vn'")).robot_until;
    assert.equal(u2, until + 12 * H); until = u2; n++; // nối tiếp: cộng đúng 12 giờ vào hạn cũ
  }
  assert.ok(n >= 4);
  tick(); const b1 = (await q1("SELECT balance FROM players WHERE email = 'an@x.vn'")).balance;
  const r = await post('an@x.vn', '/farm/robot', { hours: 12 });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'tran-3-ngay');
  assert.equal((await q1("SELECT balance FROM players WHERE email = 'an@x.vn'")).balance, b1);
  assert.equal((await q1("SELECT robot_until FROM farm_users WHERE email = 'an@x.vn'")).robot_until, until);
  assert.equal(F.R.robotMaxMs, 72 * H);
});

test('thu hộ ruộng có Win: bản đồ còn "Đã chín" nhưng Win đã thu lười ⇒ trả bin-da-thu VÀ ghi phần Win, bản đồ hết hiện chín, bấm lại không lặp', async () => {
  tick(2 * H); const t = now();
  const plot = (await q1("SELECT plot FROM farm_plots WHERE email = 'an@x.vn'")).plot;
  const calc0 = (await q1("SELECT robot_calc_at FROM farm_users WHERE email = 'an@x.vn'")).robot_calc_at;
  assert.ok(calc0 < t - 30 * M); // Win đang thuê, lần tính cuối đã cũ
  const e0 = { o: 1, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0 };
  const ripeBed = { ...e0, c: 'caibap', p: t - 9 * H, g: 8, t: t - H, w: t + 10 * H, r: t - 30 * M };
  const beds = Array.from({ length: 16 }, (_, i) => (i === 0 ? ripeBed : { ...e0, o: i < 4 ? 1 : 0 }));
  // giả lập bản đồ cũ: beds và summary đều ghi luống 0 chín (như lúc chủ vừa rời đi)
  const sum = JSON.parse((await q1('SELECT summary FROM farm_plots WHERE plot = ?', plot)).summary);
  await env.DB.prepare("UPDATE farm_plots SET beds = ?, summary = ?, meta = '{}' WHERE plot = ?").bind(JSON.stringify(beds), JSON.stringify({ ...sum, beds: beds.map(F.compactBed) }), plot).run();
  const before = await call('gia@x.vn', 'GET', '/farm/map'); assert.equal(before.body.plots.find((x) => x.plot === plot).beds[0][2], 'caibap'); // luống gọn: [s, ru, c, …]
  const r = await post('gia@x.vn', '/farm/visit', { plot, do: 'pick', beds: [0] });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'bin-da-thu');
  assert.equal((await q1("SELECT robot_calc_at FROM farm_users WHERE email = 'an@x.vn'")).robot_calc_at, t); // phần Win đã ghi
  const b = JSON.parse((await q1('SELECT beds FROM farm_plots WHERE plot = ?', plot)).beds); assert.equal(b[0].c, null);
  const after = await call('gia@x.vn', 'GET', '/farm/map'); assert.ok(!after.body.plots.find((x) => x.plot === plot).beds[0][2]); // bản đồ hết hiện chín
  tick(); const r2 = await post('gia@x.vn', '/farm/visit', { plot, do: 'pick', beds: [0] }); assert.equal(r2.body.error, 'chua-chin'); // không còn Win thu: lỗi thường
});

test('Win chỉ thu sau 15 phút kể từ mốc chín: chín 5 phút thì bạn bè thu hộ được, Win không cướp', async () => {
  tick(10 * M); const t = now();
  assert.equal(F.BIN_HARVEST_DELAY, 15 * M);
  const plot = (await q1("SELECT plot FROM farm_plots WHERE email = 'an@x.vn'")).plot;
  const e0 = { o: 1, s: 0, ru: 0, c: null, p: 0, g: 0, t: 0, w: 0, f: 0, fed: 0, d: 0, r: null, k: 0, b: 0, x: 0 };
  const ripeBed = { ...e0, c: 'caibap', p: t - 9 * H, g: 8, t: t - H, w: t + 10 * H, r: t - 5 * M };
  const beds = Array.from({ length: 16 }, (_, i) => (i === 0 ? ripeBed : { ...e0, o: i < 4 ? 1 : 0 }));
  const sum = JSON.parse((await q1('SELECT summary FROM farm_plots WHERE plot = ?', plot)).summary);
  await env.DB.prepare("UPDATE farm_plots SET beds = ?, summary = ?, meta = '{}' WHERE plot = ?").bind(JSON.stringify(beds), JSON.stringify({ ...sum, beds: beds.map(F.compactBed) }), plot).run();
  const r = await post('gia@x.vn', '/farm/visit', { plot, do: 'pick', beds: [0] });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.picked.length, 1);
});

test('event admin: chỉ admin, kẹp hệ số, bắt buộc giờ hết ≤ 7 ngày', async () => {
  tick();
  assert.equal((await post('an@x.vn', '/admin/farm-event', { hours: 5, xp: 2 })).status, 403);
  assert.equal((await post('boss@x.vn', '/admin/farm-event', { xp: 2 }, { a: 1 })).status, 400);
  assert.equal((await post('boss@x.vn', '/admin/farm-event', { hours: 999 }, { a: 1 })).status, 400);
  const e = await post('boss@x.vn', '/admin/farm-event', { hours: 24, xp: 10, cell: 0.9, sell: 5, name: 'Lễ hội' }, { a: 1 });
  assert.deepEqual([e.body.event.xp, e.body.event.cell, e.body.event.sell], [3, 0.5, 2]);
  assert.equal(e.body.event.until, now() + 24 * H);
  assert.equal((await call('an@x.vn', 'GET', '/farm/me')).body.event.cell, 0.5);
  await post('boss@x.vn', '/admin/farm-event', { off: true }, { a: 1 });
});

test('dọn phân pet: mỗi cục = +1 phân pet món poop (bán được), tối đa 10 cục / ngày (câu trong batch /act)', async () => {
  const day = '2026-11-11', p = async () => (await q1("SELECT n FROM farm_inv WHERE email = 'dung@x.vn' AND item = 'poop'"))?.n || 0, f = async () => (await q1("SELECT n FROM farm_inv WHERE email = 'dung@x.vn' AND item = 'fert'"))?.n || 0;
  const p0 = await p(), f0 = await f();
  await env.DB.batch(dungStmts(env.DB, 'dung@x.vn', 3, day)); assert.equal(await p() - p0, 3);
  await env.DB.batch(dungStmts(env.DB, 'dung@x.vn', 5, day)); assert.equal(await p() - p0, 8);
  await env.DB.batch(dungStmts(env.DB, 'dung@x.vn', 100, day)); assert.equal(await p() - p0, 10); // trần 10 cục / ngày
  await env.DB.batch(dungStmts(env.DB, 'dung@x.vn', 4, '2026-11-12')); assert.equal(await p() - p0, 14); // ngày mới đếm lại
  assert.equal(await f(), f0); // không còn phân chuồng
});

test('bán / mua phân pet: 4 phân = 1 🪷 (dư giữ lại), cộng kho chung; mua lại 1 🪷 / phân từ kho chung, hết thì het-hang-cho; chỉ poop bán được; van 100 / ngày; gửi lại không trả 2 lần', async () => {
  tick(); const E1 = 'dung@x.vn', E2 = 'cuong@x.vn';
  const inv = async (e, item) => (await q1('SELECT n FROM farm_inv WHERE email = ? AND item = ?', e, item))?.n ?? 0;
  const bal = async (e) => (await q1('SELECT balance FROM players WHERE email = ?', e)).balance, stock = async () => (await q1("SELECT n FROM farm_stock WHERE item = 'poop'")).n;
  await env.DB.prepare("INSERT INTO farm_inv (email, item, n) VALUES (?, 'poop', 20) ON CONFLICT(email, item) DO UPDATE SET n = 20").bind(E1).run();
  await env.DB.prepare("INSERT INTO farm_inv (email, item, n) VALUES (?, 'fert', 9) ON CONFLICT(email, item) DO UPDATE SET n = 9").bind(E1).run();
  const st0 = await stock(), b1 = await bal(E1);
  assert.equal((await post(E1, '/farm/shop', { op: 'sell', items: [{ item: 'fert', n: 3 }] })).status, 400); // P3: phân quà / mua / chuồng cũ không bán được
  tick(); assert.equal((await post(E1, '/farm/shop', { op: 'sell', items: [{ item: 'poop', n: 2 }] })).body.error, 'it-phan');
  tick(); const id = aid(), s1 = await call(E1, 'POST', '/farm/shop', { aid: id, op: 'sell', items: [{ item: 'poop', n: 7 }] });
  assert.equal(s1.status, 200, JSON.stringify(s1.body)); assert.equal(s1.body.amount, 1); assert.equal(s1.body.poop, 4); // 7 ⇒ bán 4 = 1 🪷, dư 3 (4 phân = 1 🪷)
  assert.equal(await inv(E1, 'poop'), 16); assert.equal(await bal(E1), b1 + 1); assert.equal(await stock(), st0 + 4);
  tick(); assert.equal((await call(E1, 'POST', '/farm/shop', { aid: id, op: 'sell', items: [{ item: 'poop', n: 7 }] })).body.dup, true); // gửi lại cùng aid
  assert.equal(await bal(E1), b1 + 1); assert.equal(await stock(), st0 + 4);
  assert.equal((await q1("SELECT ref FROM ledger WHERE kind = 'farm_poop_sell' AND email = ?", E1)).ref, `${E1}:${id}`);
  // hai tab bán cùng 16 phân: chỉ một lần
  tick(); const [x, y] = await Promise.all([post(E1, '/farm/shop', { op: 'sell', items: [{ item: 'poop', n: 12 }] }), post(E1, '/farm/shop', { op: 'sell', items: [{ item: 'poop', n: 12 }] })]);
  assert.equal([x, y].filter((r) => r.status === 200 && r.body.ok).length, 1); assert.equal(await inv(E1, 'poop'), 4); assert.equal(await stock(), st0 + 16);
  // mua từ kho chung: 1 🪷 / phân (3 phân = 3 🪷, chủ sản phẩm chốt), vào 'fert' (không bán lại được)
  await env.DB.prepare('UPDATE players SET balance = 30 WHERE email = ?').bind(E2).run();
  tick(); const f2 = await inv(E2, 'fert'), m = await post(E2, '/farm/shop', { op: 'buy', items: [{ item: 'fert', n: 6 }] });
  assert.equal(m.status, 200, JSON.stringify(m.body)); assert.equal(m.body.amount, 6); assert.equal(await bal(E2), 24); assert.equal(await inv(E2, 'fert'), f2 + 6); assert.equal(await stock(), st0 + 10);
  assert.equal((await q1("SELECT amount FROM ledger WHERE kind = 'farm_poop_buy' AND email = ?", E2)).amount, -6);
  assert.equal(m.body.stock.poop, st0 + 10);
  tick(); const big = await post(E2, '/farm/shop', { op: 'buy', items: [{ item: 'fert', n: 99 }] }); assert.equal(big.body.error, 'het-hang-cho'); assert.equal(big.body.left, st0 + 10);
  await env.DB.prepare('UPDATE players SET balance = 4 WHERE email = ?').bind(E2).run();
  tick(); const mm = await post(E2, '/farm/shop', { op: 'buy', items: [{ item: 'fert', n: 5 }] }); assert.equal(mm.body.error, 'money'); assert.equal(mm.body.need, 5); // 5 > 4
  // hai người mua cùng lúc phần cuối kho: không âm
  await env.DB.prepare("UPDATE farm_stock SET n = 3 WHERE item = 'poop'").run(); await env.DB.prepare('UPDATE players SET balance = 30 WHERE email IN (?, ?)').bind(E1, E2).run();
  tick(); const [u1, u2] = await Promise.all([post(E1, '/farm/shop', { op: 'buy', items: [{ item: 'fert', n: 3 }] }), post(E2, '/farm/shop', { op: 'buy', items: [{ item: 'fert', n: 3 }] })]);
  assert.equal([u1, u2].filter((r) => r.status === 200 && r.body.ok).length, 1); assert.equal(await stock(), 0);
  // van phân bán / người / ngày (env; mặc định 100)
  env.FARM_POOP_SELL_DAY_MAX = '20'; await env.DB.prepare("UPDATE farm_inv SET n = 30 WHERE email = ? AND item = 'poop'").bind(E1).run();
  tick(); const v = await post(E1, '/farm/shop', { op: 'sell', items: [{ item: 'poop', n: 9 }] }); assert.equal(v.body.error, 'het-luot-ban-phan'); assert.equal(v.body.left, 4); // đã bán 16, 9 ⇒ 8 > 4
  delete env.FARM_POOP_SELL_DAY_MAX;
  tick(); assert.equal((await post(E1, '/farm/shop', { op: 'sell', items: [{ item: 'poop', n: 9 }] })).body.amount, 2);
});

test('bảng xếp hạng tuần: không email, dòng của mình + khoảng cách', async () => {
  tick(6 * M);
  const r = await call('binh@x.vn', 'GET', '/farm/rank?k=week');
  assert.equal(r.status, 200); assert.ok(r.body.top.length >= 2);
  assert.ok(!JSON.stringify(r.body).includes('@'));
  await env.DB.prepare("UPDATE farm_users SET name = '' WHERE email = 'an@x.vn'").run(); farmTest.reset(); // thiếu tên ⇒ phần trước @
  const r2 = await call('binh@x.vn', 'GET', '/farm/rank?k=week');
  assert.ok(!JSON.stringify(r2.body).includes('@')); assert.ok(r2.body.top.some((x) => x.name === 'an'));
  assert.ok(r.body.me.rank >= 1);
  assert.equal((await call('binh@x.vn', 'GET', '/farm/rank?k=x')).status, 400);
});

test('cổng giờ mở: trước FARM_OPEN_AT chỉ SangLN / admin vào được; người khác 409 chua-mo (trừ GET /farm/map); tới giờ thì mở cho mọi người', async () => {
  tick(); const OPEN = now() + H; env.FARM_OPEN_AT = String(OPEN);
  try {
    let r = await post('binh@x.vn', '/farm/act', { acts: [{ do: 'water', i: 0 }] }); assert.equal(r.status, 409); assert.equal(r.body.error, 'chua-mo'); assert.equal(r.body.at, OPEN);
    for (const path of ['/farm/claim', '/farm/leave', '/farm/queue', '/farm/act', '/farm/expand', '/farm/shop', '/farm/robot', '/farm/help', '/farm/visit']) { tick(); assert.equal((await post('binh@x.vn', path, {})).body.error, 'chua-mo', path); } // mọi POST /farm/*
    assert.deepEqual({ ...(await call('binh@x.vn', 'GET', '/farm/open')).body, now: 0 }, { now: 0, open: OPEN, early: false }); // app đọc để ẩn 🌾
    assert.equal((await call('SangLN@x.vn', 'GET', '/farm/open')).body.early, true);
    assert.equal((await call('binh@x.vn', 'GET', '/farm/me')).body.error, 'chua-mo');
    const free = (await q1('SELECT plot FROM farm_plots WHERE email IS NULL ORDER BY plot')).plot;
    assert.equal((await post('moi@x.vn', '/farm/claim', { plot: free })).body.error, 'chua-mo'); // người mới không nhận được ruộng
    assert.equal((await call('binh@x.vn', 'GET', '/farm/map')).status, 200); // bản đồ vẫn đọc được (vẽ ruộng)
    assert.equal((await call('SangLN@x.vn', 'GET', '/farm/me')).status, 200); // SangLN thử prod
    tick(); r = await post('SangLN@x.vn', '/farm/claim', { plot: free }); assert.equal(r.status, 200, JSON.stringify(r.body));
    tick(); r = await post('SangLN@x.vn', '/farm/act', { acts: [{ do: 'plant', i: 0, c: 'raumuong' }] }); assert.equal(r.status, 200, JSON.stringify(r.body)); // SangLN làm ruộng bình thường
    assert.equal(JSON.parse((await q1('SELECT beds FROM farm_plots WHERE plot = ?', free)).beds)[0].c, 'raumuong');
    const adm = await call('quantri@x.vn', 'POST', '/farm/act', { aid: aid(), acts: [] }, { a: 1 }); assert.notEqual(adm.body.error, 'chua-mo'); // admin qua cổng
    assert.equal((await call('quantri@x.vn', 'GET', '/farm/me', null, { a: 1 })).status, 200); // admin cũng vào được
    setNow(OPEN); assert.equal((await call('binh@x.vn', 'GET', '/farm/me')).status, 200); // tới giờ mở: mọi người
    tick(); assert.notEqual((await post('binh@x.vn', '/farm/act', { acts: [{ do: 'water', i: 0 }] })).body.error, 'chua-mo');
    assert.equal((await call('SangLN@x.vn', 'GET', '/farm/me')).body.plot.plot, free); // ruộng nhận trước giờ mở vẫn giữ
  } finally { delete env.FARM_OPEN_AT; }
});

test(': FARM_OPEN_AT sai định dạng ⇒ đóng (admin vẫn qua); FARM_EARLY khớp email đầy đủ hoặc tên chính xác', async () => {
  const { openAt, earlyOk } = await import('../src/farm.js');
  assert.equal(openAt({}), 0); assert.equal(openAt({ FARM_OPEN_AT: ' ' }), 0); // trống: mở ngay
  assert.equal(openAt({ FARM_OPEN_AT: '1794470400000' }), 1794470400000);
  assert.equal(openAt({ FARM_OPEN_AT: '2026-11-13T12:00:00+07:00' }), Date.parse('2026-11-13T12:00:00+07:00'));
  for (const bad of ['mai 12h', '2026-11-13', '13/11/2026 12:00', '2026-11-13 12:00', 'NaN', '-5', '1e12', '2026-13-45T99:00:00Z']) assert.equal(openAt({ FARM_OPEN_AT: bad }), 8.64e15, bad);
  tick(); env.FARM_OPEN_AT = 'mai 12h';
  try {
    assert.equal((await post('binh@x.vn', '/farm/act', { acts: [] })).body.error, 'chua-mo');
    assert.notEqual((await call('quantri@x.vn', 'POST', '/farm/act', { aid: aid(), acts: [] }, { a: 1 })).body.error, 'chua-mo'); // admin vẫn qua
    assert.equal(typeof (await call('binh@x.vn', 'GET', '/farm/open')).body.open, 'number'); // JSON vẫn là số (app coi là chưa mở)
  } finally { delete env.FARM_OPEN_AT; }
  const u = (email, name, admin = false) => ({ email, name, admin });
  assert.equal(earlyOk({}, u('a@x.vn', 'SangLN')), true);
  assert.equal(earlyOk({}, u('a@x.vn', 'sangln')), false); // tên phải chính xác
  assert.equal(earlyOk({}, u('a@x.vn', 'SangLN2')), false); assert.equal(earlyOk({}, u('a@x.vn', 'Sang')), false); // không khớp một phần
  assert.equal(earlyOk({ FARM_EARLY: 'boss@x.vn, QA' }, u('BOSS@x.vn', 'khac')), true); // email đầy đủ, không phân biệt hoa thường
  assert.equal(earlyOk({ FARM_EARLY: 'boss@x.vn' }, u('boss@x.vn.evil', 'khac')), false);
  assert.equal(earlyOk({ FARM_EARLY: 'boss@x.vn, QA' }, u('n@x.vn', 'QA')), true);
  assert.equal(earlyOk({ FARM_EARLY: 'boss@x.vn, QA' }, u('n@x.vn', 'SangLN')), false); // FARM_EARLY đặt thì thay mặc định
  assert.equal(earlyOk({ FARM_EARLY: '' }, u('n@x.vn', 'x', true)), true); // admin luôn qua
});

test('hốt phân ⇒ phân chuồng chỉ bật khi đã tới giờ mở: trước 12:00 không ghi, sau 12:00 có; FARM_DUNG tắt / giờ sai định dạng ⇒ tắt', () => {
  const open = Date.parse('2026-11-13T12:00:00+07:00'), env1 = { FARM_DUNG: '1', FARM_OPEN_AT: '2026-11-13T12:00:00+07:00' };
  assert.equal(dungOn(env1, open - 1), false); // 11:59:59 chưa hốt được
  assert.equal(dungOn(env1, open), true); assert.equal(dungOn(env1, open + H), true); // từ 12:00
  assert.equal(dungOn({ FARM_DUNG: '1' }, open - 1), true); // không đặt giờ mở = mở ngay
  assert.equal(dungOn({ FARM_DUNG: '0', FARM_OPEN_AT: '1' }, open), false);
  assert.equal(dungOn({ FARM_DUNG: '1', FARM_OPEN_AT: 'mai 12h' }, open + 99 * H), false); // sai định dạng: đóng
});


test('giỏ chung Chợ phiên: bán / mua cả giỏ nhiều món trong MỘT request, kiểm đủ cả giỏ rồi mới ghi một batch; một món thiếu (kho / tiền / kho chợ) thì từ chối cả giỏ, không đổi gì', async () => {
  tick(); const E = 'gio@x.vn';
  await env.DB.prepare("INSERT OR IGNORE INTO players (email, name, seen_at, created_at) VALUES (?, 'gio', ?, ?)").bind(E, now(), now()).run();
  const inv = async (item) => (await q1('SELECT n FROM farm_inv WHERE email = ? AND item = ?', E, item))?.n ?? 0;
  const bal = async () => (await q1('SELECT balance FROM players WHERE email = ?', E)).balance, stock = async () => (await q1("SELECT n FROM farm_stock WHERE item = 'poop'"))?.n ?? 0;
  const setInv = (item, n) => env.DB.prepare('INSERT INTO farm_inv (email, item, n) VALUES (?, ?, ?) ON CONFLICT(email, item) DO UPDATE SET n = excluded.n').bind(E, item, n).run();
  await setInv('c:raumuong', 30); await setInv('c:carot', 10); await setInv('poop', 8); // 8 phân = 2 🪷 (4 phân = 1 🪷)
  await env.DB.prepare('UPDATE players SET balance = 0 WHERE email = ?').bind(E).run();
  // bán cả giỏ: 2 nông sản + phân, một request
  const st0 = await stock(), sold = await post(E, '/farm/shop', { op: 'sell', items: [{ item: 'c:raumuong', n: 20 }, { item: 'c:carot', n: 10 }, { item: 'poop', n: 8 }] });
  assert.equal(sold.status, 200, JSON.stringify(sold.body)); assert.equal(sold.body.poop, 8);
  assert.equal(await inv('c:raumuong'), 10); assert.equal(await inv('c:carot'), 0); assert.equal(await inv('poop'), 0); assert.equal(await stock(), st0 + 8);
  assert.equal((await q1("SELECT amount FROM ledger WHERE email = ? AND kind = 'farm_poop_sell' ORDER BY id DESC LIMIT 1", E)).amount, 2); // 8 ÷ 4
  assert.equal(await bal(), sold.body.amount); assert.ok(sold.body.amount > 3);
  const ref = `${E}:farm-${aidN}-xxxxxxxx`;
  assert.equal((await q1("SELECT COUNT(*) AS c FROM ledger WHERE ref = ? AND kind IN ('farm_sell', 'farm_poop_sell')", ref)).c, 2); // cùng một ref: một giỏ
  // bán giỏ có một món thiếu kho: từ chối cả giỏ
  tick(); const b1 = await bal(), bad = await post(E, '/farm/shop', { op: 'sell', items: [{ item: 'c:raumuong', n: 5 }, { item: 'c:carot', n: 1 }] });
  assert.equal(bad.body.error, 'het-hang'); assert.equal(await inv('c:raumuong'), 10); assert.equal(await bal(), b1);
  // mua cả giỏ: phân pet (kho chung) + 2 loại hạt, một request
  await env.DB.prepare("INSERT INTO farm_stock (item, n) VALUES ('poop', 6) ON CONFLICT(item) DO UPDATE SET n = 6").run();
  await env.DB.prepare('UPDATE players SET balance = 50 WHERE email = ?').bind(E).run();
  tick(); const s0 = await inv('s:raumuong'), c0 = await inv('s:caibap'), f0 = await inv('fert');
  const got = await post(E, '/farm/shop', { op: 'buy', items: [{ item: 'fert', n: 3 }, { item: 's:raumuong', n: 5 }, { item: 's:caibap', n: 2 }] });
  assert.equal(got.status, 200, JSON.stringify(got.body)); assert.equal(got.body.amount, 3 + 5 * 1 + 2 * 2);
  assert.equal(await bal(), 50 - 12); assert.equal(await inv('fert'), f0 + 3); assert.equal(await inv('s:raumuong'), s0 + 5); assert.equal(await inv('s:caibap'), c0 + 2); assert.equal(await stock(), 3);
  // giỏ thiếu tiền: không đổi gì (kể cả kho chợ)
  await env.DB.prepare('UPDATE players SET balance = 4 WHERE email = ?').bind(E).run();
  tick(); const poor = await post(E, '/farm/shop', { op: 'buy', items: [{ item: 's:raumuong', n: 2 }, { item: 'fert', n: 3 }] });
  assert.equal(poor.body.error, 'money'); assert.equal(poor.body.need, 5);
  assert.equal(await bal(), 4); assert.equal(await inv('s:raumuong'), s0 + 5); assert.equal(await inv('fert'), f0 + 3); assert.equal(await stock(), 3);
  // giỏ có phân vượt kho chợ: từ chối cả giỏ, hạt không vào kho
  await env.DB.prepare('UPDATE players SET balance = 50 WHERE email = ?').bind(E).run();
  tick(); const out = await post(E, '/farm/shop', { op: 'buy', items: [{ item: 's:raumuong', n: 1 }, { item: 'fert', n: 6 }] });
  assert.equal(out.body.error, 'het-hang-cho'); assert.equal(await bal(), 50); assert.equal(await inv('s:raumuong'), s0 + 5); assert.equal(await stock(), 3);
});
