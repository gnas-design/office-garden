// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📋 Nhiệm vụ hằng ngày: phần thuần đếm việc C cho MỘT email trong MỘT ngày VN (số ngày, lib/gymcore.js vnDay). Không import _generated
// để node chạy thẳng được (scripts/check-quest.mjs). Dùng ở convex/quest.js (quest:mine + checkFor).

const DAY_MS = 86_400_000, VN_MS = 7 * 3_600_000;
const CO = ['vua', 'tuong', 'caro'];
const SCAN = 400; // trần dòng đọc mỗi bảng theo ngày (splendor / ảnh / chat): một ngày văn phòng ít hơn nhiều

// ghi ngày d vào trường `key`, giữ ngày cũ khác d ở `prev` (hôm nay + lần trước đó), để kiểm hôm qua sát 00:00 vẫn đúng
// khi hôm nay đã chơi tiếp. Trả phần cần ghi thêm vào doc (không có giá trị undefined).
export function rollDay(row, key, prev, d) {
  if (row?.[key] === d) return {};
  return Number.isFinite(row?.[key]) ? { [key]: d, [prev]: row[key] } : { [key]: d };
}

export async function doneFor(ctx, email, name, d) {
  const t0 = d * DAY_MS - VN_MS, t1 = t0 + DAY_MS, done = [];
  const [fs, sp, gym, ph, th, chat, ...co] = await Promise.all([
    ctx.db.query('fightStats').withIndex('by_email', (q) => q.eq('email', email)).unique(),
    ctx.db.query('splendorGames').withIndex('by_at', (q) => q.gte('at', t0).lt('at', t1)).take(SCAN),
    ctx.db.query('scores').withIndex('by_game_email', (q) => q.eq('game', 'gym').eq('email', email)).unique(),
    ctx.db.query('photos').withIndex('by_at', (q) => q.gte('at', t0).lt('at', t1)).take(SCAN),
    ctx.db.query('thayThanks').withIndex('by_email', (q) => q.eq('email', email)).first(),
    ctx.db.query('chat').withIndex('by_creation_time', (q) => q.gte('_creationTime', t0).lt('_creationTime', t1)).take(SCAN),
    ...CO.flatMap((g) => ['p', 'm'].map((k) => ctx.db.query('scores').withIndex('by_game_email', (q) => q.eq('game', `co:${g}:${k}`).eq('email', email)).unique())),
  ]);
  if (fs?.playDay === d || fs?.playPrev === d) done.push(2); // *Prev: ngày trước đó, hôm qua vẫn kiểm được khi hôm nay đã chơi tiếp
  if (fs?.winDay === d || fs?.winPrev === d) done.push(3);
  const mine = sp.map((g) => g.players.find((p) => p.email === email)).filter(Boolean);
  if (mine.length) done.push(4);
  if (mine.some((p) => p.place === 1)) done.push(5);
  if (co.some((r) => r?.wDay === d || r?.wPrev === d)) done.push(6);
  if (gym?.day === d) done.push(7);
  if (ph.some((p) => p.email === email)) done.push(10);
  if (chat.some((c) => c.email === email && (!c.kind || c.kind === 'text' || c.kind === 'emoji'))) done.push(25);
  if (chat.some((c) => c.kind === 'hug' && (c.email === email || (name && c.text === name)))) done.push(26); // hug: người được mời đồng ý (email = người đó, text = người mời)
  if (th?.day === d) done.push(30);
  return done;
}

