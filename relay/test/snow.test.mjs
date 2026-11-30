// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ⛄ Kênh relay `sn` (relay/src/snow.js): kiểm tin + trần vận hành (300 / tên / ngày, 12.000 / kênh, van 60 / 70 %) +.
// Chạy: cd relay && npm test (node --test, không cần wrangler / mạng).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SnowDesk, snowNear } from '../src/snow.js';
import { SN, hitTally } from '../../src/season/snow-rules.js';

const DAY = '2026-11-16';
const ctx = (o = {}) => ({ day: DAY, chan: 0, pct: 0, now: 1_000_000, watching: true, ...o });
const th = (to = 'abcdefgh', h = 1) => ({ t: 'sn', k: 'th', d: { to, h } });

test('chỉ nhận th / brk hợp lệ từ người đang watch; d ≤ 100 ký tự; chuyển kèm from', () => {
  const s = new SnowDesk(); let t = 1_000_000;
  const go = (m, o) => s.onMsg('Tú', m, ctx({ now: (t += 1500), ...o }));
  const r = go(th());
  assert.deepEqual(JSON.parse(r.fwd), { t: 'sn', k: 'th', from: 'Tú', d: { to: 'abcdefgh', h: 1 } });
  assert.equal(go(th(), { watching: false }), null); // không watch
  assert.equal(go({ k: 'fz', d: {} }), null); // k lạ (fz chỉ relay gửi xuống)
  assert.equal(go({ k: 'xx', d: {} }), null);
  assert.equal(go({ k: 'th', d: { to: 'abcdefgh', h: 1, pad: 'x'.repeat(100) } }), null); // d > 100 ký tự
  assert.equal(go({ k: 'th', d: [1] }), null);
  assert.equal(go({ k: 'th', d: { to: 'ABC', h: 1 } }), null); // to không phải h8
  assert.equal(go({ k: 'th', d: { to: 'abcdefgh', h: 2 } }), null);
  assert.deepEqual(JSON.parse(go({ k: 'brk', d: { x: 1 } }).fwd).d, {}); // brk: d luôn rỗng khi chuyển
  // trường lạ trong th bị bỏ
  assert.deepEqual(JSON.parse(go({ k: 'th', d: { to: 'abcdefgh', h: 0, x: 1 } }).fwd).d, { to: 'abcdefgh', h: 0 });
});

test('mỗi tên ≤ 1 tin / s; relay ≥ 60 % giãn 2 s; ≥ 70 % bỏ và báo off budget', () => {
  const s = new SnowDesk();
  assert.ok(s.onMsg('A', th(), ctx({ now: 10_000 })));
  assert.equal(s.onMsg('A', th(), ctx({ now: 10_900 })), null);
  assert.ok(s.onMsg('B', th(), ctx({ now: 10_900 })), 'tên khác không chung nhịp');
  assert.ok(s.onMsg('A', th(), ctx({ now: 11_000 })));
  assert.equal(s.onMsg('A', th(), ctx({ now: 12_500, pct: 0.6 })), null, '60 %: 1,5 s chưa đủ 2 s');
  assert.ok(s.onMsg('A', th(), ctx({ now: 13_100, pct: 0.6 })));
  assert.deepEqual(s.onMsg('A', th(), ctx({ now: 20_000, pct: 0.7 })), { off: 'budget' });
  assert.equal(s.onWatch('A', true, ctx({ pct: 0.72 })), 'budget');
});

test('300 tin / tên / ngày (đếm cả watch, cả tin bị bỏ); sang ngày UTC mới thì về 0; kênh > 12.000 thì đóng', () => {
  const s = new SnowDesk(); let now = 0;
  assert.equal(s.onWatch('A', true, ctx()), null);
  for (let i = 0; i < SN.PERSON_DAY - 1; i++) assert.ok(!s.onMsg('A', th(), ctx({ now: (now += 1000) }))?.off);
  assert.equal(s.per.A, SN.PERSON_DAY);
  assert.deepEqual(s.onMsg('A', th(), ctx({ now: (now += 1000) })), { off: 'day' });
  assert.equal(s.onWatch('A', true, ctx()), 'day');
  assert.equal(s.onWatch('A', false, ctx()), null, 'tắt thì không trả off');
  assert.ok(s.onMsg('B', th(), ctx({ now }))?.fwd, 'người khác vẫn chơi');
  assert.ok(s.onMsg('A', th(), ctx({ day: '2026-11-17', now: (now += 1000) }))?.fwd, 'ngày mới');
  assert.equal(s.per.A, 1);
  assert.deepEqual(s.onMsg('C', th(), ctx({ day: '2026-11-17', chan: SN.CHAN_DAY + 1 })), { off: 'chan' });
  // lưu / nạp lại (Object ngủ dậy)
  const s2 = new SnowDesk(); s2.load(s.dump()); assert.equal(s2.per.A, 1); assert.equal(s2.day, '2026-11-17');
});

test('bộ đếm trúng dùng chung: 3 cú trong 60 s ⇒ đóng băng; 26 s sau đó bỏ qua; quá 60 s về 0', () => {
  const t = hitTally();
  assert.equal(t.hit('Tú', 0), 1); assert.equal(t.hit('Tú', 30_000), 2);
  assert.equal(t.hit('Tú', 61_000), 2, 'cú 0 s đã quá 60 s');
  assert.equal(t.hit('Tú', 62_000), 'freeze');
  assert.equal(t.hit('Tú', 62_000 + SN.IMMUNE_MS - 1), 'skip');
  assert.equal(t.count('Tú', 62_000 + 10), 0);
  assert.equal(t.hit('Tú', 62_000 + SN.IMMUNE_MS), 1);
});

test('bước 2: relay đếm cú trúng khi cả hai đang watch; cú thứ 3 trong 60 s ⇒ fz cho người ném; vé ký / kiểm bằng secret giả', async () => {
  const { h8 } = await import('../../src/follow.js');
  const { signSnow, verifySnow, snowNonce } = await import('../../pet-worker/src/snowTicket.js');
  const s = new SnowDesk(), watching = new Set(['Tú', 'Yến', 'Tí']);
  const who = (h) => [...watching].find((n) => h8(n) === h) || null;
  let now = 100_000;
  const P = { 'Tú': { x: 0, z: 0, at: 0 }, Yến: { x: 8, z: 0, at: 0 }, Tí: { x: 0, z: 5, at: 0 } };
  const hit = (from, to, h = 1) => s.onMsg(from, { k: 'th', d: { to: h8(to), h } }, ctx({ now: (now += 1500), who: (x) => (who(x) === from ? null : who(x)), pos: (n) => P[n] || null }));
  assert.equal(hit('Tú', 'Yến').fz, undefined);
  assert.equal(hit('Tí', 'Yến', 0).fz, undefined, 'trật không tính');
  assert.equal(hit('Tí', 'Yến').fz, undefined);
  assert.deepEqual(hit('Tú', 'Yến').fz, { by: 'Tú', to: 'Yến' }, 'cú thứ 3 (cộng dồn mọi người ném) ⇒ người ném cú đó');
  assert.equal(hit('Tí', 'Yến').fz, undefined, 'trong 26 s sau đóng băng: bỏ qua');
  watching.delete('Yến'); now += 30_000;
  for (let i = 0; i < 3; i++) assert.equal(hit('Tú', 'Yến').fz, undefined, 'người bị không watch: không đếm');
  assert.equal(hit('Tú', 'Tú').fz, undefined, 'tự ném mình: không đếm');
  // xa quá 12 m (3 m dung sai) hoặc thiếu vị trí ⇒ cú trúng không được đếm (tin vẫn chuyển)
  watching.add('Yến'); now += 30_000; P.Yến = { x: 40, z: 0, at: now };
  for (let i = 0; i < 3; i++) { const r = hit('Tú', 'Yến'); assert.ok(r.fwd); assert.equal(r.fz, undefined, 'xa 40 m'); }
  delete P.Yến; now += 70_000;
  for (let i = 0; i < 3; i++) assert.equal(hit('Tú', 'Yến').fz, undefined, 'thiếu pos');
  P.Yến = { x: 14, z: 0, at: now };
  hit('Tú', 'Yến'); hit('Tí', 'Yến'); assert.deepEqual(hit('Tú', 'Yến').fz, { by: 'Tú', to: 'Yến' }, '14 m: trong dung sai');
  assert.equal(snowNear({ x: 0, z: 0, at: 0 }, { x: 10, z: 0, v: [2, 0], at: 0 }, 4000), false, 'ngoại suy v: 10 + 2 × 4 = 18 m');
  assert.equal(snowNear({ x: 0, z: 0, at: 0 }, { x: 10, z: 0, v: [2, 0], at: 0 }, 60_000), false, 'ngoại suy tối đa 5 s');
  assert.equal(snowNear({ x: 0, z: 0, at: 0 }, { x: 10, z: 0, v: [-2, 0], at: 0 }, 60_000), true);
  const tk = await signSnow({ by: 'Tú', to: 'Yến', at: 1_000_000, nonce: snowNonce() }, 'secret-gia-cho-test');
  assert.equal((await verifySnow(tk, 'secret-gia-cho-test', 1_000_000 + 60_000)).to, 'Yến');
  assert.equal(await verifySnow(tk, 'secret-khac', 1_000_000), null);
  assert.equal(await verifySnow(tk, '', 1_000_000), null, 'chưa đặt secret ⇒ không nhận vé');
  assert.equal(await verifySnow(tk, 'secret-gia-cho-test', 1_000_000 + 121_000), null, 'quá 2 phút');
});
