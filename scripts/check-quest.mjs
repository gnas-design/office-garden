// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm phần Convex của 📋 nhiệm vụ hằng ngày (convex/quest.js doneFor) bằng db giả trong bộ nhớ: đúng việc C, không lấy dữ liệu người khác, đúng ngày VN.
// Chạy: node scripts/check-quest.mjs (không cần Convex, không mạng).
import assert from 'node:assert/strict';
import { doneFor, rollDay } from '../convex/lib/questcore.js';
import { vnDay } from '../convex/lib/gymcore.js';

function fakeDb(tables) {
  return {
    query(name) {
      const rows = (tables[name] || []).map((r, i) => ({ _creationTime: r.at ?? i, ...r }));
      const conds = [];
      const q = { eq: (f, v) => (conds.push((r) => r[f] === v), q), gte: (f, v) => (conds.push((r) => r[f] >= v), q), gt: (f, v) => (conds.push((r) => r[f] > v), q), lt: (f, v) => (conds.push((r) => r[f] < v), q) };
      const sel = () => rows.filter((r) => conds.every((c) => c(r)));
      const api = { withIndex: (_, fn) => { fn?.(q); return api; }, unique: async () => { const s = sel(); assert.ok(s.length <= 1, `${name}: unique > 1`); return s[0] ?? null; }, first: async () => sel()[0] ?? null, take: async (n) => sel().slice(0, n) };
      return api;
    },
  };
}
const T = Date.parse('2026-11-18T10:00:00+07:00'), d = vnDay(T), Y = T - 86_400_000;
const me = 'lan@x.vn', other = 'hung@x.vn';
const ctx = { db: fakeDb({
  fightStats: [{ email: me, playDay: d, winDay: d - 1 }, { email: other, playDay: d, winDay: d }],
  splendorGames: [{ at: T, players: [{ email: other, place: 1 }, { email: me, place: 2 }] }, { at: Y, players: [{ email: me, place: 1 }] }],
  scores: [{ game: 'gym', email: me, day: d }, { game: 'co:caro:m', email: me, wDay: d }, { game: 'co:vua:p', email: other, wDay: d }],
  photos: [{ at: Y, email: me }, { at: T, email: other }],
  thayThanks: [{ email: me, day: d - 1 }],
  chat: [{ at: T, email: me, kind: 'gesture', text: 'Hùng' }, { at: T, email: other, kind: 'hug', text: 'Lan' }, { at: Y, email: me, kind: 'text', text: 'chào' }],
}) };
assert.deepEqual(await doneFor(ctx, me, 'Lan', d), [2, 4, 6, 7, 26]);
assert.deepEqual(await doneFor(ctx, other, 'Hùng', d), [2, 3, 4, 5, 6, 10, 26]);
assert.deepEqual(await doneFor(ctx, me, 'Lan', d - 1), [3, 4, 5, 10, 25, 30]);
assert.deepEqual(await doneFor(ctx, 'ai@x.vn', 'Ai', d), []);
// thắng 23:58 hôm qua rồi 00:01 hôm nay chơi tiếp ⇒ kiểm hôm qua vẫn đúng (trường *Prev).
assert.deepEqual(rollDay(null, 'winDay', 'winPrev', d), { winDay: d });
assert.deepEqual(rollDay({ winDay: d - 1 }, 'winDay', 'winPrev', d), { winDay: d, winPrev: d - 1 });
assert.deepEqual(rollDay({ winDay: d, winPrev: d - 3 }, 'winDay', 'winPrev', d), {});
const rolled = { email: me, ...rollDay({ playDay: d - 1 }, 'playDay', 'playPrev', d), ...rollDay({ winDay: d - 1 }, 'winDay', 'winPrev', d) };
const co2 = { game: 'co:vua:p', email: me, ...rollDay({ wDay: d - 1 }, 'wDay', 'wPrev', d) };
const ctx2 = { db: fakeDb({ fightStats: [rolled], scores: [co2] }) };
assert.deepEqual(await doneFor(ctx2, me, 'Lan', d - 1), [2, 3, 6]);
assert.deepEqual(await doneFor(ctx2, me, 'Lan', d), [2, 3, 6]);
assert.deepEqual(await doneFor(ctx2, me, 'Lan', d - 2), []);
console.log('check-quest: OK (doneFor đúng việc C theo email + ngày VN)');
