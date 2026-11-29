// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm Gym có giáo án phía máy chủ (convex/gym.js + convex/lib/gymcore.js) bằng DB giả, không cần Convex thật: node scripts/check-gym.mjs
// Gồm kịch bản gian lận cơ bản cho bảo mật: gọi checkin hai lần, ngày giả từ máy khách, không đăng nhập, phiên hết hạn, đổi hướng quá 3 lần,
// Phòng thay đồ cố ghi avatar.gym, card không lộ email.
import { register } from 'node:module';
// Convex bundler cho phép import không đuôi ('./_generated/server') và JSON không 'with { type }': móc resolve / load cho node.
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, next) { if (s === '../api.js' && c.parentURL?.includes('/src/gym/')) return { url: 'data:text/javascript,export const getSession = () => globalThis.__gymSession;', shortCircuit: true }; try { return await next(s, c); } catch (e) { if (/^\\.{1,2}\\//.test(s) && !/\\.[a-z]+$/.test(s)) return next(s + '.js', c); throw e; } }
export async function load(u, c, next) { if (u.endsWith('.json')) return next(u, { ...c, importAttributes: { type: 'json' } }); return next(u, c); }`));
const core = await import('../convex/lib/gymcore.js');
const gym = await import('../convex/gym.js');
const people = await import('../convex/people.js');

let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) passes++; else { fails++; console.log('FAIL', msg); } };
const eqv = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);

// ---- DB giả: đủ cho query().withIndex().unique()/first()/collect(), insert, patch; đếm số lần ghi ----
function makeDb(tables) {
  let id = 0, writes = 0;
  for (const rows of Object.values(tables)) for (const r of rows) r._id ??= `id${++id}`;
  const db = {
    get writes() { return writes; },
    query(t) {
      const rows = (tables[t] ||= []);
      let f = () => true;
      const api = {
        withIndex(_name, fn) { const eqs = []; const q = { eq(k, v) { eqs.push([k, v]); return q; }, gt(k, v) { eqs.push([k, v, 'gt']); return q; } }; fn?.(q); f = (r) => eqs.every(([k, v, op]) => (op === 'gt' ? r[k] > v : r[k] === v)); return api; },
        async unique() { const m = rows.filter(f); if (m.length > 1) throw new Error('unique: nhiều dòng'); return m[0] ?? null; },
        async first() { return rows.filter(f)[0] ?? null; },
        async collect() { return rows.filter(f); },
      };
      return api;
    },
    async insert(t, doc) { writes++; const r = { _id: `id${++id}`, ...doc }; (tables[t] ||= []).push(r); return r._id; },
    async patch(_id, part) { writes++; for (const rows of Object.values(tables)) { const r = rows.find((x) => x._id === _id); if (r) { Object.assign(r, part); return; } } throw new Error('patch: không thấy ' + _id); },
    async replace(_id, doc) { writes++; for (const rows of Object.values(tables)) { const i = rows.findIndex((x) => x._id === _id); if (i >= 0) { rows[i] = { _id, ...doc }; return; } } },
  };
  return db;
}
const call = (fn, ctx, args) => fn._handler(ctx, args);
const realNow = Date.now;
const at = (iso) => { const ms = Date.parse(iso); Date.now = () => ms; return ms; };

// ---- 1. Phần thuần ----
const d0 = core.dayOfStr('2026-11-02'); // thứ Hai
eqv(core.dow(d0), 1, '02/11/2026 là thứ Hai');
eqv(core.vnDay(Date.parse('2026-11-02T16:59:00Z')), d0, '23:59 VN vẫn là ngày 02/11');
eqv(core.vnDay(Date.parse('2026-11-02T17:00:00Z')), d0 + 1, '00:00 VN sang ngày 03/11');
for (let d = d0 - 200; d < d0 + 200; d++) {
  const p = core.planOf(d), types = p.stations.map((s) => s.type);
  ok(types.length === 5 && new Set(types).size === 5, `giáo án ${core.dayStr(d)} đủ 5 loại khác nhau`);
  ok(types.includes('box') && core.GROUPS.cardio.some((t) => types.includes(t)) && core.GROUPS.strength.some((t) => types.includes(t)), `giáo án ${core.dayStr(d)}: có box + ≥ 1 cardio + ≥ 1 sức mạnh`);
  ok(!types.includes('yoga'), `giáo án ${core.dayStr(d)} không có yoga`);
  ok(p.stations.every((s) => s.variant >= 0 && s.variant <= 2), 'dạng 0..2');
  eqv(core.planOf(d), p, 'cùng ngày cùng giáo án');
  if (core.isLegDay(d)) ok(p.legDay && types.join() === 'legs,run,bike,swim,box' && p.stations[1].variant === 1 && p.stations[2].variant === 1 && p.stations[3].variant === 1, `Leg Day ${core.dayStr(d)}: chân · chạy địa hình · leo đèo · bơi ếch · boxing`);
  else ok(!p.legDay, 'ngày thường không phải Leg Day');
}
ok(core.isLegDay(d0 + 1) && core.isLegDay(d0 + 4) && !core.isLegDay(d0), 'Leg Day = T3 + T6');
eqv(core.TYPES.length, 7, '7 loại trạm');
{ const seen = new Set(); for (let d = d0; d < d0 + 60; d++) for (const s2 of core.planOf(d).stations) seen.add(core.planOf(d).legDay ? '' : s2.type); ok(['run', 'bike', 'row', 'lift', 'legs', 'swim', 'box'].every((t) => seen.has(t)), 'ngày thường mọi loại đều có lúc được bốc'); }
eqv([0, 4, 5, 11, 12, 21, 22, 34, 35, 40].map(core.tierOf), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4], 'ngưỡng nấc 5/12/22/35');
eqv([4, 5, 9, 10, 19, 20, 39, 40].map(core.streakTierOf), [0, 1, 1, 2, 2, 3, 3, 4], 'bậc streak 5/10/20/40');
eqv(core.gymStr({ track: 'm', tier: 3, streakTier: 2, weekFull: false, legDay: true }), 'm3201', 'chuỗi avatar.gym');
eqv(core.parseGym('x3201'), null, 'chuỗi sai bị bỏ');

// Luật streak / ❄️ / điểm.
let r = core.applyCheckin(null, d0); eqv([r.streak, r.fit, r.freeze], [1, 1, 1], 'lần đầu: streak 1, điểm 1, tặng 1 ❄️');
let row = { day: d0, streak: 1, fit: 1, freeze: 1, score: 1 };
eqv(core.applyCheckin(row, d0), { already: true }, 'checkin lần 2 cùng ngày: bỏ qua');
r = core.applyCheckin(row, d0 + 2); eqv([r.streak, r.freeze, r.frozen], [2, 0, [d0 + 1]], 'bỏ T3 dùng ❄️, streak giữ');
r = core.applyCheckin({ ...row, freeze: 0 }, d0 + 2); eqv([r.streak, r.fit, r.broke], [1, 1, true], 'bỏ T3 hết ❄️: streak về 0 rồi +1, điểm −1 +1');
r = core.applyCheckin({ ...row, day: d0 + 4, freeze: 0 }, d0 + 7); eqv([r.streak, r.freeze], [2, 1], 'bỏ T7 CN không sao; T2 mới +1 ❄️');
r = core.applyCheckin({ ...row, day: d0 + 4 }, d0 + 5); eqv([r.streak, r.freeze], [2, 2], 'tập T7: +1 streak, +1 ❄️');
r = core.applyCheckin({ ...row, day: d0 + 4, freeze: 2 }, d0 + 5); eqv(r.freeze, 2, '❄️ tối đa 2 (tập T7)');
r = core.applyCheckin({ ...row, fit: 40 }, d0 + 1, { prevFull: true }); eqv(r.fit, 40, 'điểm trần 40');
r = core.applyCheckin({ ...row, fit: 10 }, d0 + 1, { prevFull: true }); eqv(r.fit, 12, 'prevFull +1 cho ngày trước, hôm nay +1');
r = core.applyCheckin({ ...row, fit: 3, freeze: 0 }, d0 + 1000); eqv([r.fit, r.streak], [1, 1], 'vắng rất lâu: điểm về 0 rồi +1');
r = core.applyCheckin({ ...row, day: d0 + 9 }, d0); eqv(r, { already: true }, 'dòng có ngày tương lai (hỏng): không ghi');
eqv(core.viewStreak({ ...row, freeze: 0 }, d0 + 2).streak, 0, 'thẻ: bỏ ngày làm việc hết ❄️ thì thấy streak 0');

// ---- 2. Hàm Convex với DB giả ----
const team = await import('../convex/lib/team.js');
const T = 'tok-a';
function world() {
  const tables = {
    sessions: [{ token: T, email: 'a@x.vn', name: 'An', expiresAt: Date.parse('2027-01-01') }, { token: 'old', email: 'b@x.vn', name: 'Bê', expiresAt: realNow() - 1 }, { token: 'tok-b', email: 'c@x.vn', name: 'Cường', expiresAt: Date.parse('2027-01-01') }],
    users: [{ email: 'a@x.vn', name: 'An', nameKey: 'an', selfAt: 1, avatar: { build: 'xbroad', top: 'tshirt' } }],
    scores: [{ game: 'snake2048', email: 'a@x.vn', name: 'An', score: 900, updatedAt: 1, weekKey: 5, weekBest: 7, weekAt: 3 }],
    authLimits: [],
    settings: [], settingsText: [], // trang cài đặt admin: chưa có bản ghi = luật từ team.config.json
  };
  return { tables, ctx: { db: makeDb(tables) } };
}
const blocked = (email) => team.blockedAt(email, Date.now());

{ // Không đăng nhập / phiên hết hạn / token rỗng
  const { ctx } = world();
  at('2026-11-02T13:00:00Z'); // 20:00 VN thứ Hai (ngoài giờ khoá)
  for (const token of ['', 'khong-co', 'old']) {
    let err = null; try { await call(gym.checkin, ctx, { token }); } catch (e) { err = e; }
    ok(err && /Chưa đăng nhập/.test(err.data ?? err.message), `checkin token "${token}" bị chặn`);
    err = null; try { await call(gym.setTrack, ctx, { token, track: 'm', keepShape: false }); } catch (e) { err = e; }
    ok(!!err, `setTrack token "${token}" bị chặn`);
    err = null; try { await call(gym.card, ctx, { token, name: 'An' }); } catch (e) { err = e; }
    ok(!!err, `card token "${token}" bị chặn`);
  }
  eqv(ctx.db.writes, 0, 'không đăng nhập: 0 ghi');
}
{ // Checkin 2 lần cùng ngày, ngày giả từ máy khách, sang ngày mới
  const { ctx, tables } = world();
  ok(!blocked('a@x.vn'), 'a@x.vn không bị khoá giờ trong kịch bản');
  at('2026-11-02T13:00:00Z');
  const r1 = await call(gym.checkin, ctx, { token: T, weekFull: false, legDay: false });
  ok(!r1.already && r1.streak === 1, 'checkin lần 1 ghi');
  const w1 = ctx.db.writes;
  eqv(w1, 2, 'lần 1: 1 insert scores + 1 patch avatar (chuỗi mới)');
  const r2 = await call(gym.checkin, ctx, { token: T, weekFull: true, legDay: true, day: 99999, prevFull: true });
  ok(r2.already, 'checkin lần 2 cùng ngày: already');
  eqv(ctx.db.writes, w1, 'checkin lần 2 cùng ngày: 0 ghi (kể cả gửi cờ / prevFull / day giả)');
  for (let i = 0; i < 20; i++) await call(gym.checkin, ctx, { token: T, prevFull: true });
  eqv(ctx.db.writes, w1, 'spam 20 lần: 0 ghi');
  const g = tables.scores.find((x) => x.game === 'gym');
  eqv([g.day, g.streak, g.fit, g.freeze, g.score, g.name], [core.dayOfStr('2026-11-02'), 1, 1, 1, 1, 'An'], 'dòng gym đúng, ngày do máy chủ tính');
  ok(!('email' in r1) && !('day' in r2 && r2.day === 99999), 'không nhận ngày từ máy khách');
  eqv(tables.users[0].avatar, { build: 'xbroad', top: 'tshirt', gym: 'b0000' }, 'avatar giữ đồ cũ, thêm gym');
  const snake = tables.scores.find((x) => x.game === 'snake2048');
  eqv([snake.score, snake.weekKey, snake.weekBest, snake.weekAt], [900, 5, 7, 3], 'dòng game khác không đổi');
  // 23:59 VN vẫn cùng ngày
  at('2026-11-02T16:59:59Z'); await call(gym.checkin, ctx, { token: T }); eqv(ctx.db.writes, w1, '23:59 VN: vẫn cùng ngày, 0 ghi');
  // Sang ngày mới (máy chủ): ghi đúng 1 patch scores (chuỗi avatar không đổi)
  at('2026-11-03T02:00:00Z');
  const r3 = await call(gym.checkin, ctx, { token: T, prevFull: true });
  ok(!r3.already && r3.streak === 2 && r3.fit === 3, 'hôm sau: streak 2, điểm 1 + 1 (prevFull) + 1');
  eqv(ctx.db.writes, w1 + 1, 'hôm sau: 1 ghi scores, avatar không đổi thì không ghi');
  // Lên nấc 1 (điểm ≥ 5): avatar đổi
  g.fit = 4; at('2026-11-04T02:00:00Z'); await call(gym.checkin, ctx, { token: T });
  eqv(tables.users[0].avatar.gym, 'b1000', 'điểm 5 → nấc 1, avatar ghi');
  // Card: không lộ email, tên lạ → null
  const c = await call(gym.card, ctx, { token: T, name: 'An' });
  ok(c && c.streak === 3 && c.tier === 1 && !JSON.stringify(c).includes('@'), 'card của mình đúng, không có email');
  eqv(await call(gym.card, ctx, { token: T, name: 'Không Có Ai' }), null, 'card tên lạ → null');
  eqv(await call(gym.card, ctx, { token: T, name: 'x'.repeat(80) }), null, 'card tên quá dài → null');
  // Đổi áo ở Phòng thay đồ: giữ gym, máy khách không tự ghi được gym
  await call(people.saveAvatar, ctx, { token: T, avatar: { build: 'slim', top: 'hoodie', gym: 'm4411' } });
  eqv(tables.users[0].avatar, { build: 'slim', top: 'hoodie', gym: 'b1000' }, 'saveAvatar giữ gym cũ, bỏ gym máy khách gửi');
  await call(people.saveAvatar, ctx, { token: T, avatar: { build: 'slim', top: 'hoodie' } });
  eqv(tables.users[0].avatar.gym, 'b1000', 'saveAvatar không gửi gym vẫn giữ gym');
  // setTrack: hướng sai, giữ dáng, quá 3 lần / ngày
  let err = null; try { await call(gym.setTrack, ctx, { token: T, track: 'x', keepShape: false }); } catch (e) { err = e; } ok(!!err, 'setTrack hướng lạ bị chặn');
  const s1 = await call(gym.setTrack, ctx, { token: T, track: 'b', keepShape: false }); ok(!s1.changed, 'setTrack không đổi: không ghi');
  const s2 = await call(gym.setTrack, ctx, { token: T, track: 'm', keepShape: false }); ok(s2.changed && tables.users[0].avatar.gym === 'm1000', 'đổi sang Đô con');
  const s3 = await call(gym.setTrack, ctx, { token: T, track: 'm', keepShape: true }); ok(s3.changed && tables.users[0].avatar.gym === 'm0000', 'Giữ dáng: người khác thấy nấc 0');
  // G1 / G3 (bảo mật): người khác xem thẻ An đang "Giữ dáng" → nấc 0, không fit, không lastDay; chính chủ vẫn thấy nấc thật
  const other = await call(gym.card, ctx, { token: 'tok-b', name: 'An' });
  ok(other && other.tier === 0 && !('fit' in other) && !('lastDay' in other) && other.own === false && !JSON.stringify(other).includes('@'), 'G1: người khác thấy nấc 0, không fit / lastDay / email');
  const own = await call(gym.card, ctx, { token: T, name: 'An' });
  ok(own.tier === 1 && own.fit === 5 && own.own === true && 'lastDay' in own, 'G1: chính chủ thấy nấc thật + fit');
  tables.users[0].avatar.gym = 'm1000'; // như đã tắt Giữ dáng (không tốn lượt setTrack của kịch bản)
  eqv((await call(gym.card, ctx, { token: 'tok-b', name: 'An' })).tier, 1, 'G1: tắt Giữ dáng thì người khác thấy nấc 1');
  tables.users[0].avatar.gym = 'm0000';
  // Giữ dáng nhớ qua checkin không gửi keepShape (máy khác)
  at('2026-11-05T02:00:00Z'); await call(gym.checkin, ctx, { token: T });
  eqv(tables.users[0].avatar.gym[1], '0', 'checkin máy khác (không gửi keepShape): vẫn giữ dáng');
  at('2026-11-05T03:00:00Z');
  await call(gym.setTrack, ctx, { token: T, track: 'd', keepShape: true });
  await call(gym.setTrack, ctx, { token: T, track: 'b', keepShape: true });
  await call(gym.setTrack, ctx, { token: T, track: 'm', keepShape: true });
  err = null; try { await call(gym.setTrack, ctx, { token: T, track: 'd', keepShape: true }); } catch (e) { err = e; } ok(!!err, 'setTrack lần 4 trong ngày bị chặn');
  at('2026-11-06T02:00:00Z');
  const s5 = await call(gym.setTrack, ctx, { token: T, track: 'd', keepShape: false }); ok(s5.changed, 'sang ngày mới đổi lại được');
}

{ // Boss chung tuần (thay Boss riêng 13.7 ý 5): gym:boss cũ từ chối, bossHit / bossGet / card với DB giả (bảo mật: token, email, giờ máy chủ)
  const { ctx, tables } = world();
  at('2026-11-13T12:00:00Z'); // thứ Sáu 19:00 VN
  const old = await call(gym.boss, ctx, { token: T }); ok(!old.ok && old.reason === 'replaced' && ctx.db.writes === 0, 'gym:boss cũ: từ chối, 0 ghi (không để máy khách tự khai 🥊)');
  for (const token of ['', 'khong-co', 'old']) { let err = null; try { await call(gym.bossHit, ctx, { token, n: 5, runId: 'run00001' }); } catch (e) { err = e; } ok(!!err, `bossHit token "${token}": chặn`); }
  for (const token of ['', 'old']) { let err = null; try { await call(gym.bossGet, ctx, { token }); } catch (e) { err = e; } ok(!!err, `bossGet token "${token}": chặn`); }
  eqv(ctx.db.writes, 0, 'boss: không đăng nhập 0 ghi');
  at('2026-11-12T13:00:00Z'); // thứ Năm 20:00 VN
  const z = await call(gym.bossHit, ctx, { token: T, n: 20, runId: 'run00001' }); ok(!z.ok && z.reason === 'asleep' && ctx.db.writes === 0, 'bossHit thứ Năm: asleep, 0 ghi');
  at('2026-11-14T00:30:00Z'); // thứ Bảy 07:30 VN (06/11: chỉ T3 + T6)
  ok((await call(gym.bossHit, ctx, { token: T, n: 20, runId: 'run00001' })).reason === 'asleep' && ctx.db.writes === 0, 'bossHit thứ Bảy: asleep, 0 ghi');
  at('2026-11-12T17:10:00Z'); // thứ Sáu 00:10 VN (cả ngày, không chờ 8:00)
  const h1 = await call(gym.bossHit, ctx, { token: T, n: 100, runId: 'run00001' });
  ok(h1.ok && h1.got === 100 && h1.hp === 3900 && h1.max === 4000 && ctx.db.writes === 1 && tables.gymBoss.length === 1, 'bossHit 00:10 thứ Sáu: tạo dòng đợt (1 ghi), máu 4000 → 3900');
  ok(!JSON.stringify(h1).includes('@') && h1.list[0].name === 'An' && h1.my.n === 100, 'bossHit trả bảng không email');
  ok(tables.gymBoss[0].week === core.bossKey(Date.now()) && tables.gymBoss[0].dmg[0].email === 'a@x.vn', 'dòng: khoá đợt máy chủ tính, khoá email từ phiên');
  const h2 = await call(gym.bossHit, ctx, { token: T, n: 20, runId: 'run00001' }); ok(h2.ok && h2.dup && h2.hp === 3900 && ctx.db.writes === 1, 'gửi lại cùng runId: không trừ lần hai, 0 ghi');
  const h3 = await call(gym.bossHit, ctx, { token: T, n: 20, runId: 'run00002' }); ok(!h3.ok && h3.reason === 'wait' && ctx.db.writes === 1, 'lượt mới < 20 s: từ chối, 0 ghi');
  for (const n of [0, 101, 2.5, -3]) { const b = await call(gym.bossHit, ctx, { token: 'tok-b', n, runId: 'runB0001' }); ok(!b.ok && b.reason === 'badN', `n ${n}: từ chối`); }
  eqv(ctx.db.writes, 1, 'n sai: 0 ghi');
  const g1 = await call(gym.bossGet, ctx, { token: 'tok-b' }), gj = JSON.stringify(g1);
  ok(g1.hp === 3900 && g1.max === 4000 && g1.awake && g1.list.length === 1 && g1.my.rank === 0 && !gj.includes('@') && !gj.includes('_id') && !gj.includes('run0'), 'bossGet: máu chung, không email / _id / runId');
  ok(ctx.db.writes === 1, 'bossGet chỉ đọc');
  tables.gymBoss[0].hp = 30; // gần gục
  at('2026-11-12T17:10:30Z');
  const k = await call(gym.bossHit, ctx, { token: 'tok-b', n: 97, runId: 'runB0001' });
  ok(k.ok && k.killed && k.got === 30 && k.hp === 0 && k.killer === 'Cường' && tables.gymBoss[0].killedAt === Date.now() && ctx.db.writes === 2, 'cú chốt: cộng 30 / 97, killedAt + killer cùng lần ghi');
  const k2 = await call(gym.bossHit, ctx, { token: T, n: 10, runId: 'run00003' }); ok(!k2.ok && k2.reason === 'dead' && ctx.db.writes === 2, 'Boss gục: từ chối, 0 ghi');
  const cA = await call(gym.card, ctx, { token: 'tok-b', name: 'An' }); eqv(cA.bossT, ['crown', 'ko'], 'card An (100 cú, nhiều nhất): 👑 + 🥊');
  const cC = await call(gym.card, ctx, { token: T, name: 'An' }); ok(cC.boss === true && !('email' in cC), 'card: cờ boss, không email');
  process.env.GYM_BOSS_OFF = '1';
  ok((await call(gym.bossGet, ctx, { token: T })).off === true && (await call(gym.bossHit, ctx, { token: T, n: 5, runId: 'run00004' })).reason === 'off', 'GYM_BOSS_OFF=1: bossGet off, bossHit từ chối');
  delete process.env.GYM_BOSS_OFF;
  at('2026-11-16T03:00:00Z'); // thứ Hai 10:00 VN: vẫn thuộc đợt thứ Sáu
  const cM = await call(gym.card, ctx, { token: T, name: 'An' }); ok(cM.boss === true && cM.bossT.includes('ko'), 'thứ Hai: còn giữ danh hiệu đợt thứ Sáu');
  const gM = await call(gym.bossGet, ctx, { token: T }); ok(gM.hp === 0 && !gM.awake && gM.killedAt !== null, 'thứ Hai: Boss vẫn gục, đang ngủ');
  ok((await call(gym.bossHit, ctx, { token: T, n: 5, runId: 'run00009' })).reason === 'asleep' && ctx.db.writes === 2, 'thứ Hai: bossHit asleep, 0 ghi');
  at('2026-11-17T03:00:00Z'); // thứ Ba 10:00 VN: đợt mới
  const cN = await call(gym.card, ctx, { token: T, name: 'An' }); ok(cN.boss === false && cN.bossT.length === 0, 'thứ Ba: đợt mới, hết danh hiệu');
  const gN = await call(gym.bossGet, ctx, { token: T }); ok(gN.hp === 4000 && gN.awake && gN.killedAt === null, 'thứ Ba: Boss mới đủ 4000 máu, đang thức');
  process.env.GYM_BOSS_MAX = '300'; process.env.GYM_BOSS_MAX2 = '200'; // env cũ 300 (prod) không đè luật mới; luật mới đọc GYM_BOSS_MAX2
  at('2026-11-20T02:00:00Z'); const n2 = await call(gym.bossHit, ctx, { token: T, n: 5, runId: 'run00005' }); ok(n2.ok && n2.max === 200 && n2.hp === 195 && tables.gymBoss.length === 2, 'thứ Sáu tuần sau: dòng đợt mới, max từ env GYM_BOSS_MAX');
  delete process.env.GYM_BOSS_MAX2;
  // Trước mốc 10/11 (luật cũ): thứ Sáu 06/11 dùng dòng tuần cũ, máu theo GYM_BOSS_MAX (300), không đặt lại Boss hôm nay
  at('2026-11-06T02:00:00Z'); const o1 = await call(gym.bossHit, ctx, { token: T, n: 40, runId: 'runO0001' });
  ok(o1.ok && o1.max === 300 && o1.hp === 260 && tables.gymBoss.at(-1).week === core.weekOf(core.vnDay(Date.now())), '06/11 (trước mốc): Boss tuần cũ 300 máu, khoá tuần');
  delete process.env.GYM_BOSS_MAX;
  at('2026-11-20T02:00:30Z');
  const ad = await call(gym.bossAdmin, ctx, { set: { hp: 0, killedAt: null } }); ok(ad.ok && tables.gymBoss[1].hp === 0 && tables.gymBoss[1].killedAt === undefined, 'bossAdmin (internal) sửa dòng đợt này');
  ok(gym.bossAdmin.isInternal === true && !gym.bossAdmin.isPublic && gym.bossHit.isPublic && gym.bossGet.isPublic, 'bossAdmin internal (không public), bossHit / bossGet public');
}
// Ngày chủ đề (src/gym/theme.js): thứ, trạm ×2 sao tuần, hệ số máu boss thứ Sáu
{
  const th = await import('../src/gym/theme.js');
  const D = (s) => core.dayOfStr(s);
  eqv([th.themeOf(D('2026-11-02')).key, th.themeOf(D('2026-11-03')).key, th.themeOf(D('2026-11-04')).key, th.themeOf(D('2026-11-05')).key, th.themeOf(D('2026-11-06')).key, th.themeOf(D('2026-11-07')).key, th.themeOf(D('2026-11-08')).key],
    ['boxmon', 'leg', 'swimwed', 'cardio', 'leg', 'free', 'free'], 'theme: T2 Boxing · T3 / T6 Leg Day · T4 Bơi · T5 Cardio · cuối tuần tự do');
  ok(th.starMul(D('2026-11-02'), 'box') === 2 && th.starMul(D('2026-11-02'), 'run') === 1 && th.starMul(D('2026-11-05'), 'row') === 2, 'theme: ×2 sao đúng trạm');
  ok(!('bossHpMul' in th), 'theme: bỏ máu boss ×1,5 thứ Sáu (mục 28 thay 13.7 ý 5)');
  ok(Object.keys(th.THEMES).every((k) => th.THEMES[k].types.every((t) => core.TYPES.includes(t))), 'theme: loại trạm hợp lệ');
}

// ---- 3. Máy khách src/gym/state.js (hợp đồng cho khối B) với client giả đếm số lần gọi ----
{
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  globalThis.location = { search: '', hostname: 'example.com' };
  const { ctx, tables } = world();
  const calls = [];
  const client = { async mutation(name, args) { calls.push([name, args]); const fn = { 'gym:checkin': gym.checkin, 'gym:setTrack': gym.setTrack }[name]; return call(fn, ctx, args); }, async query(name, args) { calls.push([name, args]); return call(gym.card, ctx, args); } };
  globalThis.__gymSession = { client, token: T, me: { name: 'An', avatar: tables.users[0].avatar } };
  at('2026-11-03T03:00:00Z'); // thứ Ba 10:00 VN = Leg Day
  const st = await import('../src/gym/state.js');
  const plan = st.todayPlan();
  ok(plan.legDay && plan.stations[0].type === 'legs' && plan.day === '2026-11-03', 'state: hôm nay Leg Day');
  const [a, b, c, d, e] = plan.stations.map((x) => x.type);
  ok(st.canTry('notatype').reason === 'notToday', 'state: trạm ngoài giáo án');
  let ev = []; st.onChange((x) => ev.push(x.kind));
  st.report(a, { ok: false }); ok(st.canTry(a).reason === 'rest', 'state: fail xong phải nghỉ 20 s');
  at('2026-11-03T03:00:21Z'); st.report(a, { ok: false });
  at('2026-11-03T03:00:42Z'); st.report(a, { ok: true, stars: 2 });
  ok(st.canTry(a).reason === 'done' && st.progress().done[a] === 2, 'state: lượt 3 đạt ★★');
  st.report(b, { ok: false }); at('2026-11-03T03:01:05Z'); st.report(b, { ok: false }); at('2026-11-03T03:01:30Z'); st.report(b, { ok: false });
  ok(st.canTry(b).reason === 'out' && st.report(b, { ok: true }).ok === false, 'state: lượt thứ 4 bị khoá');
  st.report(c, { ok: true, stars: 3 }); st.report(d, { ok: true });
  eqv(st.progress().pct, 60, 'state: 3/5 trạm = 60 %');
  await new Promise((r) => setTimeout(r, 10));
  eqv(calls.filter(([n]) => n === 'gym:checkin').length, 1, 'state: chạm 60 % gửi đúng 1 checkin');
  st.report(e, { ok: true }); await new Promise((r) => setTimeout(r, 10));
  eqv(st.progress().pct, 80, 'state: 80 %');
  eqv(calls.filter(([n]) => n === 'gym:checkin').length, 1, 'state: làm tiếp không gửi thêm');
  ok(ev.includes('checkin') && ev.includes('progress'), 'state: onChange báo progress + checkin');
  // Ngày mai (thứ Tư) đạt 100 % → thứ Năm checkin có prevFull
  at('2026-11-04T03:00:00Z');
  for (const s2 of st.todayPlan().stations) st.report(s2.type, { ok: true, stars: 3 });
  await new Promise((r) => setTimeout(r, 10));
  eqv(st.progress().pct, 100, 'state: thứ Tư 100 %');
  const ck = calls.filter(([n]) => n === 'gym:checkin');
  ok(ck.length === 2 && !ck[1][1].prevFull, 'state: checkin thứ Tư không có prevFull (100 % đến sau 60 %)');
  at('2026-11-05T03:00:00Z');
  for (const s2 of st.todayPlan().stations.slice(0, 3)) st.report(s2.type, { ok: true });
  await new Promise((r) => setTimeout(r, 10));
  const ck3 = calls.filter(([n]) => n === 'gym:checkin');
  ok(ck3.length === 3 && ck3[2][1].prevFull === true, 'state: hôm sau checkin gửi prevFull');
  eqv(tables.scores.find((x) => x.game === 'gym').fit, 4, 'state: điểm thể lực 1 + 1 + (1 prevFull + 1) = 4');
  ok(st.weekStats().fullDays === 1, 'state: tuần này 1 ngày 100 %');
  const t = st.tier({ gym: 'm3211' });
  ok(t.track === 'm' && t.tier === 3 && t.titles.length === 3 && t.title === 'Vận động viên', 'state: tier() đọc chuỗi gym');
  const cd = await st.card('An'); const n0 = calls.length; await st.card('An');
  ok(cd && cd.streak === 3 && calls.length === n0, 'state: card cache 5 phút');
  // Circuit liên hoàn (bonus): +1 vạch, ≤ 1 / ngày, không gọi Convex thêm khi đã checkin hôm nay
  { const n1 = calls.length, p0 = st.progress().pct; ok(st.bonus() === true && st.progress().pct === Math.min(100, p0 + 20), 'state: Circuit +1 vạch');
    ok(st.bonus() === false && st.progress().pct === Math.min(100, p0 + 20), 'state: Circuit lần 2 trong ngày không cộng');
    await new Promise((r) => setTimeout(r, 10)); eqv(calls.length, n1, 'state: Circuit sau checkin: 0 lời gọi Convex'); }
  ok(!('bossWin' in st) && !calls.some(([n]) => n === 'gym:boss'), 'state: không còn gọi gym:boss (Boss riêng thứ Sáu đã bỏ, mục 28)');
}
Date.now = realNow;
console.log(`${passes} đạt, ${fails} lỗi`);
process.exit(fails ? 1 : 0);
