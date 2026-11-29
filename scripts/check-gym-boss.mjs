// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm Boss chung ở góc Yoga (thiết kế gym; 06/11: thứ Ba + thứ Sáu, máu 9000; 13/11: 4000): luật thuần convex/lib/gymcore.js (bossAwake / bossApply / bossTitlesOf / bossView) mà
// convex/gym.js bossHit / bossGet gọi, + bộ máy boxing v5 đếm cú (engines/box4.js q.shared) không vượt trần BOSS_N_MAX, + lượt nhảy Audition (engines/danceBoss.js). Không DOM, không Convex.
// Chạy: node scripts/check-gym-boss.mjs [-v]
import { bossAwake, bossApply, bossTitlesOf, bossView, bossMaxOf, bossMaxFor, isBossV2, BOSS_V2_AT, BOSS_V2_DAY, bossKey, bossNextDay, isBossDay, newBossRow, BOSS_MAX, BOSS_N_MAX, BOSS_GAP, BOSS_KO_N, BOSS_DAYS, dayOfStr, planOf } from '../convex/lib/gymcore.js';
import { make } from '../src/gym/engines/box4.js';
import { QUESTS, questOf } from '../src/gym/quests.js';

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('✗', msg); } };
const log = (...a) => { if (process.argv.includes('-v')) console.log(...a); };
const H = 3600e3, DAY = 86400e3;
// ms của "YYYY-MM-DD hh:mm" giờ VN.
const at = (d, hm = '12:00') => { const [h, m] = hm.split(':').map(Number); return dayOfStr(d) * DAY - 7 * H + h * H + m * 60e3; };

const A = { email: 'a@x.vn', name: 'Lan' }, B = { email: 'b@x.vn', name: 'Hùng' }, C = { email: 'c@x.vn', name: 'Minh' };
// ---- Luật mới (từ mốc BOSS_V2_AT = thứ Ba 10/11/2026 00:00 VN): thứ Ba + thứ Sáu cả ngày; tuần 09–15/11: T3 = 10/11, T6 = 13/11 ----
ok(!bossAwake(at('2026-11-09', '23:59')), 'thứ Hai 23:59: ngủ');
ok(bossAwake(at('2026-11-10', '00:00')) && bossAwake(at('2026-11-10', '23:59')), 'thứ Ba 00:00 – 23:59: thức cả ngày');
ok(!bossAwake(at('2026-11-11', '00:00')) && !bossAwake(at('2026-11-12', '23:59')), 'thứ Tư / thứ Năm: ngủ');
ok(bossAwake(at('2026-11-13', '00:00')) && bossAwake(at('2026-11-13', '07:59')) && bossAwake(at('2026-11-13', '23:59')), 'thứ Sáu 00:00 – 23:59: thức cả ngày (không còn chờ 8:00)');
ok(!bossAwake(at('2026-11-14', '03:00')) && !bossAwake(at('2026-11-15', '12:00')) && !bossAwake(at('2026-11-16', '00:00')), 'thứ Bảy / Chủ nhật / thứ Hai: ngủ');
const K3 = dayOfStr('2026-11-10'), K6 = dayOfStr('2026-11-13');
ok(bossKey(at('2026-11-10')) === K3 && bossKey(at('2026-11-11')) === K3 && bossKey(at('2026-11-12', '23:59')) === K3, 'khoá đợt: T3–T5 thuộc đợt thứ Ba');
ok(bossKey(at('2026-11-13', '00:00')) === K6 && bossKey(at('2026-11-15')) === K6 && bossKey(at('2026-11-16', '23:59')) === K6 && bossKey(at('2026-11-17')) === K6 + 4, 'khoá đợt: T6–T2 thuộc đợt thứ Sáu, thứ Ba sau sang đợt mới');
ok(bossNextDay(K3) === K6 && bossNextDay(dayOfStr('2026-11-11')) === K6 && bossNextDay(K6) === K6 + 4 && bossNextDay(dayOfStr('2026-11-16')) === K6 + 4, 'lần tới: sau T3 là T6, sau T6 là T3');
ok(BOSS_DAYS.join() === '2,5' && isBossDay(K3) && isBossDay(K6) && !isBossDay(K3 + 1), 'BOSS_DAYS = thứ Ba, thứ Sáu');
ok(bossKey(at('2026-11-13')) > 10000, 'khoá đợt (ngày ~20 000) không trùng khoá tuần cũ (~2 900)');
ok(BOSS_MAX === 4000 && BOSS_KO_N === 100, 'máu đợt mới 4000 (13/11, trước 9000), 🥊 Hạ Boss ≥ 100 cú');
{ const row9 = { ...newBossRow(bossKey(at('2026-11-13')), 9000), hp: 8000 }, r9 = bossApply(row9, { email: 'q@x.vn', name: 'Q' }, { n: 100, runId: 'runK0001', now: at('2026-11-13', '15:00') });
  ok(r9.ok && r9.row.max === 9000 && r9.row.hp === 7900 && bossView(row9, 'q@x.vn', at('2026-11-13', '15:00')).max === 9000, 'đợt đang dở tạo lúc máu 9000: giữ max / hp đã lưu, máu mới 4000 chỉ áp từ đợt sau');
  ok(newBossRow(bossKey(at('2026-11-17'))).max === 4000 && bossView(null, 'q@x.vn', at('2026-11-17')).hp === 4000, 'thứ Ba 17/11 đợt mới: 4000 máu'); }
ok(bossMaxOf(undefined, true) === 4000 && bossMaxOf('200', true) === 200 && bossMaxOf('9000', true) === 9000 && bossMaxOf('50000', true) === 50000 && bossMaxOf('abc', true) === 4000 && bossMaxOf('10', true) === 4000 && bossMaxOf('2.5', true) === 4000 && bossMaxOf('60000', true) === 4000, 'GYM_BOSS_MAX2 (luật mới): số nguyên 50–50 000 đè hằng, sai / không đặt thì 4000');
ok(bossMaxOf(undefined) === 300 && bossMaxOf('200') === 200 && bossMaxOf('9000') === 300 && bossMaxOf('abc') === 300, 'GYM_BOSS_MAX (luật cũ): 50–5 000, sai thì 300');
ok(bossMaxFor(at('2026-11-06'), '300', undefined) === 300 && bossMaxFor(at('2026-11-10', '00:00'), '300', undefined) === 4000 && bossMaxFor(at('2026-11-13'), '300', '12000') === 12000, 'env cũ GYM_BOSS_MAX=300 không đè 4 000 của luật mới (luật mới đọc GYM_BOSS_MAX2)');

// ---- Mốc: trước thứ Ba 10/11 00:00 VN giữ NGUYÊN luật cũ (Boss tuần, 300 máu, thứ Sáu 8:00 → hết CN, 🥊 10 cú) ----
ok(BOSS_V2_AT === at('2026-11-10', '00:00') && BOSS_V2_DAY === dayOfStr('2026-11-10'), 'mốc = thứ Ba 10/11/2026 00:00 giờ VN');
ok(!isBossV2(at('2026-11-09', '23:59')) && isBossV2(at('2026-11-10', '00:00')), 'trước / từ mốc');
ok(!bossAwake(at('2026-11-06', '07:59')) && bossAwake(at('2026-11-06', '08:00')) && bossAwake(at('2026-11-07')) && bossAwake(at('2026-11-08', '23:59')), '06/11–08/11: lịch cũ (thứ Sáu 8:00 → hết Chủ nhật)');
ok(!bossAwake(at('2026-11-03', '12:00')), 'thứ Ba 03/11 (trước mốc): không có Boss thứ Ba');
ok(!bossAwake(at('2026-11-09', '12:00')) && bossAwake(at('2026-11-10', '00:00')) && bossAwake(at('2026-11-13', '00:30')), '09/11 ngủ; 10/11 00:00 Boss mới thức; 13/11 thứ Sáu thức từ 00:00');
const W = bossKey(at('2026-11-06', '09:00'));
ok(W < 10000 && W === bossKey(at('2026-11-08', '23:59')) && bossKey(at('2026-11-09', '12:00')) !== W && bossKey(at('2026-11-10')) === dayOfStr('2026-11-10'), 'khoá: 06–08/11 cùng tuần cũ (~2 966); 09/11 sang tuần; 10/11 khoá đợt mới');
{
  const t6 = at('2026-11-06', '09:00');
  let o = bossApply(null, A, { n: 40, runId: 'runO0001', now: t6 });
  ok(o.ok && o.row.max === 300 && o.row.hp === 260 && o.row.week === W, '06/11 sáng: dòng tuần cũ, máu 300 (không đặt lại Boss hôm nay)');
  const rowOld = { week: W, max: 300, hp: 200, dmg: [{ email: 'a@x.vn', name: 'Lan', n: 100, at: t6, run: 'runO0001', g: 100 }] };
  o = bossApply(rowOld, B, { n: 50, runId: 'runO0002', now: at('2026-11-08', '23:59') });
  ok(o.ok && o.row.hp === 150 && o.row.dmg.length === 2, '08/11 23:59: dòng tuần hiện tại vẫn dùng tiếp (cú sáng nay còn)');
  const v = bossView(rowOld, 'a@x.vn', at('2026-11-07'));
  ok(v.hp === 200 && v.max === 300 && v.list[0].n === 100, 'bossView 07/11: thấy dòng tuần cũ 200 / 300');
  const deadOld = { ...rowOld, hp: 0, killedAt: t6 + 1, killer: 'Hùng', dmg: [...rowOld.dmg, { email: 'h', name: 'Hùng', n: 12, at: t6 + 1, run: 'runO0003', g: 12 }, { email: 'z', name: 'Z', n: 10, at: t6 - 5, run: 'runO0004', g: 10 }] };
  ok(bossTitlesOf(deadOld, 'h').join() === 'last,ko' && bossTitlesOf(deadOld, 'z').join() === 'ko', 'Boss cũ: 🥊 từ 10 cú (luật của khoá tuần)');
  ok(bossView(deadOld, 'h', at('2026-11-08', '23:00')).killedAt === t6 + 1 && bossView(deadOld, 'h', at('2026-11-09', '09:00')).killedAt === null, 'Boss cũ gục: giữ tới hết Chủ nhật 08/11, thứ Hai hết');
  ok(bossApply(null, A, { n: 5, runId: 'runO0005', now: at('2026-11-09', '12:00') }).reason === 'asleep', '09/11: ngủ, không ghi');
  const n10 = bossApply(deadOld, A, { n: 5, runId: 'runO0006', now: at('2026-11-10', '00:00') });
  ok(n10.ok && n10.row.max === 4000 && n10.row.hp === 3995 && n10.row.week === dayOfStr('2026-11-10'), '10/11 00:00: dòng đợt mới BOSS_MAX máu, dòng tuần cũ không dùng');
  ok(bossNextDay(dayOfStr('2026-11-06')) === BOSS_V2_DAY && bossNextDay(dayOfStr('2026-11-09')) === BOSS_V2_DAY, 'lần tới từ 06/11 / 09/11: thứ Ba 10/11');
}

// ---- bossApply ----
const t0 = at('2026-11-13', '09:00');
const hit = (row, who, n, runId, now, max) => bossApply(row, who, { n, runId, now, max });
for (const bad of [0, -1, 101, 1.5, NaN, Infinity, '5', null, undefined]) ok(hit(null, A, bad, 'run0001', t0).reason === 'badN', `n = ${String(bad)}: từ chối`);
ok(hit(null, A, BOSS_N_MAX, 'run0001', t0).ok, `n = ${BOSS_N_MAX} (trần): nhận`);
for (const bad of ['', 'abc', 'x'.repeat(41), 'có dấu!', 12345678, null]) ok(hit(null, A, 5, bad, t0).reason === 'badRun', `runId ${JSON.stringify(bad)}: từ chối`);
ok(hit(null, { name: 'x' }, 5, 'run0001', t0).reason === 'noUser', 'không có email: từ chối');
ok(hit(null, A, 5, 'run0001', at('2026-11-12', '20:00')).reason === 'asleep' && hit(null, A, 5, 'run0001', at('2026-11-14', '09:00')).reason === 'asleep', 'thứ Năm / thứ Bảy: từ chối (asleep), không ghi');
ok(hit(null, A, 5, 'run0001', at('2026-11-13', '00:05')).ok, 'thứ Sáu 00:05: nhận (cả ngày)');
let r = hit(null, A, 23, 'runA0001', t0);
ok(r.ok && r.got === 23 && r.row.hp === BOSS_MAX - 23 && r.row.max === BOSS_MAX && r.row.dmg.length === 1 && r.row.week === bossKey(t0), 'cú đầu đợt: tạo dòng lười, trừ 23');
ok(!('killedAt' in r.row), 'chưa gục: không có killedAt');
let row = r.row;
r = hit(row, A, 10, 'runA0002', t0 + BOSS_GAP - 1);
ok(!r.ok && r.reason === 'wait' && r.row === null && r.waitMs === 1, 'cùng người < 20 s: từ chối (wait), không ghi');
r = hit(row, A, 23, 'runA0001', t0 + 5000);
ok(r.ok && r.dup && r.got === 23 && r.row === null, 'runId trùng lượt cuối: trả kết quả cũ, không trừ máu lần hai');
r = hit(row, B, 40, 'runB0001', t0 + 1000);
ok(r.ok && r.row.hp === BOSS_MAX - 63 && r.row.dmg.length === 2, 'người khác đánh ngay: nhận (khoá theo email, không theo nhau)');
row = r.row;
r = hit(row, A, 30, 'runA0002', t0 + BOSS_GAP);
ok(r.ok && r.row.dmg.find((d) => d.email === A.email).n === 53 && r.row.dmg.length === 2, 'lượt 2 của Lan sau 20 s: cộng dồn vào đúng dòng (mảng, không trùng)');
row = r.row;
// Tên hiển thị trùng / đổi tên: khoá vẫn là email.
r = hit(row, { email: 'z@x.vn', name: 'Lan' }, 5, 'runZ0001', t0 + BOSS_GAP + 1);
ok(r.ok && r.row.dmg.length === 3, 'hai người trùng tên hiển thị: hai dòng riêng theo email');
row = r.row;
// Hạ Boss: cú dư bỏ, killedAt + killer trong chính lần ghi đó.
row = { ...row, hp: 7 };
const tk = t0 + 3 * BOSS_GAP;
r = hit(row, C, 25, 'runC0001', tk);
ok(r.ok && r.got === 7 && r.killed && r.row.hp === 0 && r.row.killedAt === tk && r.row.killer === 'Minh', 'cú chốt: chỉ cộng phần máu còn (7 / 25), ghi killedAt + killer ngay');
ok(r.row.dmg.find((d) => d.email === C.email).n === 7, 'cú dư không tính vào đóng góp');
const dead = r.row;
r = hit(dead, B, 5, 'runB0002', tk + BOSS_GAP * 2);
ok(!r.ok && r.reason === 'dead' && r.row === null, 'Boss đã gục: từ chối, không ghi');
r = hit(dead, C, 25, 'runC0001', tk + 1000);
ok(r.ok && r.dup && r.got === 7 && r.row === null, 'máy gửi lại lượt cú chốt (lỗi mạng): trả kết quả cũ, không lỗi "dead"');
// Đợt mới: dòng đợt cũ không dùng (máu không dồn).
r = hit(dead, A, 9, 'runA0003', at('2026-11-17', '09:00'));
ok(r.ok && r.row.hp === BOSS_MAX - 9 && r.row.dmg.length === 1 && r.row.week === bossKey(at('2026-11-17')), 'thứ Ba sau: đợt mới, dòng mới đủ máu');
r = hit({ ...newBossRow(bossKey(t0)), hp: 4000 }, A, 9, 'runA0004', at('2026-11-17', '09:00'));
ok(r.ok && r.row.hp === BOSS_MAX - 9, 'đợt trước chưa hạ (còn 4000): đợt sau vẫn đủ BOSS_MAX');
ok(hit(null, A, 5, 'runA0009', t0, 200).row.max === 200, 'max đọc từ máy chủ (GYM_BOSS_MAX) lúc tạo dòng');
r = hit({ ...newBossRow(bossKey(t0), 200), hp: 150 }, A, 5, 'runA0010', t0, 300);
ok(r.row.max === 200 && r.row.hp === 145, 'dòng đã có: giữ max cũ dù env đổi');

// ---- Danh hiệu ----
ok(bossTitlesOf(row, A.email).length === 0, 'chưa gục: không ai có danh hiệu');
const tl = (e) => bossTitlesOf(dead, e).join(',');
log('titles', tl(A.email), tl(B.email), tl(C.email), tl('z@x.vn'));
ok(tl(A.email) === 'crown', `Lan góp nhiều nhất (53 < 100): chỉ 👑 (${tl(A.email)})`);
ok(tl(B.email) === '', `Hùng 40 cú (< 100): chưa 🥊 (${tl(B.email)})`);
ok(tl(C.email) === 'last', `Minh cú chốt 7 cú (< 10): chỉ ⚡ (${tl(C.email)})`);
ok(tl('z@x.vn') === '' && tl('nobody@x.vn') === '', 'góp ít / không góp: không danh hiệu');
const big = { week: dayOfStr('2026-11-13'), max: 9000, hp: 0, killedAt: 90, killer: 'K', dmg: [{ email: 'p', name: 'P', n: 4000, at: 10 }, { email: 'q', name: 'Q', n: 100, at: 20 }, { email: 'r', name: 'R', n: 99, at: 30 }, { email: 'k', name: 'K', n: 3, at: 90 }] };
ok(bossTitlesOf(big, 'p').join() === 'crown,ko' && bossTitlesOf(big, 'q').join() === 'ko' && bossTitlesOf(big, 'r').join() === '' && bossTitlesOf(big, 'k').join() === 'last', `🥊 Hạ Boss từ ${BOSS_KO_N} cú (100 có, 99 không); ⚡ cú chốt dù ít cú`);
const tie = { week: 1, max: 20, hp: 0, killedAt: 50, killer: 'B', dmg: [{ email: 'a', name: 'A', n: 10, at: 40 }, { email: 'b', name: 'B', n: 10, at: 50 }] };
ok(bossTitlesOf(tie, 'a').includes('crown') && !bossTitlesOf(tie, 'b').includes('crown') && bossTitlesOf(tie, 'b').includes('last'), 'bằng cú: ai đạt trước là 👑');

// ---- Bản trả máy khách ----
const view = bossView(dead, B.email, tk + 1000), js = JSON.stringify(view);
log(view);
ok(!/@/.test(js) && !/"email"|"run"|"_id"/.test(js), 'bossView không có email / runId / _id');
ok(view.list.map((d) => d.n).join(',') === '53,40,7,5' && view.list[0].name === 'Lan', 'list xếp theo số cú giảm dần');
ok(view.my.n === 40 && view.my.rank === 2 && view.killer === 'Minh' && view.killedAt === tk && view.hp === 0, 'my: số cú + hạng của người xem; killer / killedAt');
ok(view.list[0].t.join(',') === 'crown' && view.list[2].t.join(',') === 'last', 'list kèm khoá danh hiệu do máy chủ tính');
const v0 = bossView(null, A.email, t0);
ok(v0.hp === BOSS_MAX && v0.max === BOSS_MAX && v0.list.length === 0 && v0.awake && v0.my.rank === 0, 'chưa ai đánh: đủ máu, list rỗng');
ok(bossView(dead, A.email, at('2026-11-17')).hp === BOSS_MAX && bossView(dead, A.email, at('2026-11-17')).killedAt === null && bossView(dead, A.email, at('2026-11-17')).list.length === 0, 'dòng đợt trước không hiện sang đợt sau (hết danh hiệu)');
const vSat = bossView(dead, A.email, at('2026-11-14')), vMon = bossView(dead, A.email, at('2026-11-16', '23:00'));
ok(!vSat.awake && vSat.killedAt === tk && vSat.list[0].t.includes('crown') && vMon.killedAt === tk, 'hạ thứ Sáu: thứ Bảy → hết thứ Hai vẫn gục + giữ danh hiệu');
ok(!bossView(null, A.email, at('2026-11-11')).awake, 'thứ Tư: awake false');

// ---- Bộ máy boxing v5 đếm cú (q.shared) ----
const SHARED = { name: 'Boss chung', sec: 75, eng: 'n', seat: ['box'], mode: 'shared', shared: 1 };
function play(q, { react = 0.25, wrongEvery = 0, seed = 1, o: extra = {} } = {}) {
  const o = { hard: 1, seed, sfx: () => {}, say: () => {}, fx: () => {}, ...extra };
  const e = make(q, o);
  let holdK = null, holdUntil = 0, n = 0;
  while (!e.res && e.t < 300 && !(e.phase === 'over')) {
    e.step(1 / 60);
    const c = e.cue(); if (c.phase !== 'play' || !c.cur) continue;
    if (holdK) { if (e.t >= holdUntil) { e.up(holdK); holdK = null; } continue; }
    const x = c.cur; if (e.t - x.t0 < react || e.t - x.err < 0.25) continue;
    if (wrongEvery && ++n % wrongEvery === 0) { const w = x.k === 'h' ? 'j' : 'h'; e.down(w); e.up(w); continue; }
    e.down(x.k); if (x.hold) { holdK = x.k; holdUntil = e.t + x.hold + 0.05; } else e.up(x.k);
  }
  return e;
}
let maxD = 0;
for (let s = 1; s <= 300; s++) { const e = play(SHARED, { seed: s }); maxD = Math.max(maxD, e.dmg); if (e.dmg > BOSS_N_MAX) ok(false, `seed ${s}: ${e.dmg} cú > trần`); }
log('max cú / lượt qua 300 hạt giống:', maxD);
ok(maxD <= 97 && maxD >= 85, `lượt hoàn hảo nhiều nhất ${maxD} cú (lý thuyết 97) ≤ trần ${BOSS_N_MAX}`);
const eW = play(SHARED, { wrongEvery: 3 }), eP = play(SHARED, { seed: 1 });
ok(eW.dmg > 0 && eW.dmg <= eP.dmg, `gõ sai không thêm cú (sai ${eW.stats().wrongs} lần: ${eW.dmg} ≤ ${eP.dmg})`);
ok(play(SHARED, { o: { onb: true } }).dmg === 0 && play(SHARED, { o: { teach: true } }).dmg === 0, 'tập thử / onboarding: 0 cú');
ok(play(QUESTS.box[0]).dmg === 0, 'boxing thường (không shared): không đếm cú');

// ---- Nhảy Audition bộ của bơi: engines/danceBoss.js bọc engines/seq.js; HOÀN HẢO 8, TỐT 5, MISS 0, FINISH 16 / 8, combo ≥ 5 +1 (tăng ×~1,6) ----
{
  globalThis.addEventListener ||= () => {}; globalThis.removeEventListener ||= () => {}; // swimMusic.js → sfx.js gắn sự kiện lúc nạp (node không có DOM)
  const D = await import('../src/gym/engines/danceBoss.js'), { make: seqMake } = await import('../src/gym/engines/seq.js'), { SWIM_TRACKS } = await import('../src/gym/swimMusic.js');
  const { BOSS_DANCE_Q: Q, bossHitN, BOSS_HIT_CAP } = await import('../src/gym/bossDanceQ.js');
  const rng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // Bot chơi: gõ đúng dãy (bấm theo ô đỏ là bấm ngược), Space lệch `late(i)` phách sau vạch ở nhịp thứ i (0 = hoàn hảo, 0,35 = tốt, 0,7 = MISS); stopAt = Esc sau stopAt nhịp có kết quả.
  function dance({ bpm = 124, late = () => 0, seed = 1, stopAt = Infinity, wrongFirst = false, q = Q, mk = D.make } = {}) {
    const kinds = [], cells = new Set();
    const e = mk(q, { track: { bpm }, judge: (k) => kinds.push(k) }, rng(seed));
    const typo = new WeakSet();
    while (!e.res && e.t < 400 && kinds.length < stopAt) {
      e.step(1 / 60); const c = e.cell; if (!c) continue; cells.add(c);
      const want = e.cue().want, B = 60 / bpm;
      if (c.pos < c.seq.length) { if (wrongFirst && !typo.has(c)) { typo.add(c); e.down(want[c.pos] === 'up' ? 'down' : 'up'); continue; } e.down(want[c.pos]); continue; }
      if ((e.t - c.target) / B >= late(kinds.length)) e.down('space'); // nhịp thứ i = số nhịp đã chấm (MISS do quá vạch cũng tính)
    }
    return { e, kinds, cells: [...cells] };
  }
  const P = dance(), pe = P.e;
  log('nhảy hoàn hảo:', pe.dmg, 'cú,', pe.t.toFixed(1), 's,', P.kinds.join(' '));
  ok(pe.perfect === 16 && pe.fin === 'perfect' && pe.dmg === 16 * 8 + 12 + 16, `lượt hoàn hảo 16 nhịp + FINISH = ${pe.dmg} cú (16 × 8 + combo 12 + FINISH 16 = 156)`);
  ok(bossHitN(pe.dmg) === BOSS_HIT_CAP && BOSS_HIT_CAP === BOSS_N_MAX && bossApply(null, A, { n: bossHitN(pe.dmg), runId: 'runD0001', now: at('2026-11-13') }).ok, 'lượt hoàn hảo bị cắt 100 trước khi gửi, máy chủ nhận');
  ok(bossApply(null, A, { n: pe.dmg, runId: 'runD0002', now: at('2026-11-13') }).reason === 'badN', 'gửi 156 thẳng thì máy chủ từ chối (vì vậy máy cắt 100)');
  ok(P.cells.every((c) => c.kind === 'swim' || c.kind === 'finish') && !pe.turnsSeen && P.cells.filter((c) => c.kind === 'finish').length === 1, 'không có ô quay đầu (không làn), đúng một ô FINISH');
  const fin = P.cells.find((c) => c.kind === 'finish');
  ok(fin.bar === 6 && fin.seq.length === 2 && fin.reds.join() === '1', 'FINISH: ô 6 phách, 2 phím, phím 2 đỏ');
  ok(P.cells.some((c) => c.reds.length) && P.cells.filter((c) => c.kind === 'swim').every((c) => c.seq.length >= 6 && c.seq.length <= 9), 'kho phím bơi: dãy 6–9 phím, có ô đỏ');
  ok(pe.drive === null && pe.useDown === true, 'đứng tại chỗ (e.drive null), ↓ dùng trong dãy');
  const M = dance({ late: () => 0.75 });
  ok(M.e.dmg === 0 && M.kinds.filter((k) => k === 'miss').length === 17 && M.e.res?.ok && M.e.done === 16, `MISS = 0 cú; MISS cả 16 nhịp + FINISH vẫn chạy hết lượt, không thua giữa chừng (${M.e.dmg} cú)`);
  const G = dance({ late: () => 0.35 });
  ok(G.e.good === 16 && G.e.fin === 'good' && G.e.dmg === 16 * 5 + 8, `toàn TỐT: 16 × 5 + FINISH 8 = ${G.e.dmg}`);
  const avg = dance({ late: (i) => (i < 8 ? 0 : i < 13 ? 0.35 : i < 16 ? 0.75 : 0.35) });
  log('lượt trung bình:', avg.e.dmg, avg.kinds.join(' '));
  ok(avg.e.dmg === 8 * 8 + 4 + 5 * 5 + 8 && bossHitN(avg.e.dmg) === 100 && avg.e.perfect === 8 && avg.e.good === 5 && avg.e.misses === 3 && avg.e.fin === 'good', `lượt trung bình 8 HOÀN HẢO / 5 TỐT / 3 MISS / FINISH TỐT = 101 cú (${avg.e.dmg}), gửi 100; 9 000 máu ≈ ${Math.ceil(9000 / bossHitN(avg.e.dmg))} lượt`);
  ok(D.danceDmgOf('perfect', 4) === 8 && D.danceDmgOf('perfect', 5) === 9 && D.danceDmgOf('good', 9) === 5 && D.danceDmgOf('miss', 9) === 0 && D.danceDmgOf('finp', 9) === 16 && D.danceDmgOf('fing') === 8, 'bảng cú: combo ≥ 5 HOÀN HẢO +1, TỐT / MISS / FINISH không cộng combo');
  const W = dance({ wrongFirst: true });
  ok(W.e.dmg === pe.dmg && W.e.misses === 0, 'bấm sai được gõ lại, không tính miss');
  const esc = dance({ stopAt: 5 });
  ok(esc.e.dmg === 5 * 8 + 1 && !esc.e.res && bossHitN(esc.e.dmg) === 41, `Esc sau 5 nhịp: gửi số cú đã có (${esc.e.dmg})`);
  ok(dance({ mk: (q, o, r) => D.make(q, { ...o, onb: true }, r) }).e.dmg === 0, 'tập thử (o.onb): 0 cú');
  for (const bpm of [120, 136]) { const r = dance({ bpm }); log(`${bpm} BPM: ${r.e.t.toFixed(1)} s`); ok(r.e.t >= 70 && r.e.t <= 100, `${bpm} BPM: một lượt ${r.e.t.toFixed(0)} s (thiết kế ~75–85 s, dãy 8–9 phím / ≥ 2 ô đỏ thêm 1 phách như bơi)`); }
  let maxD = 0; for (let sd = 1; sd <= 60; sd++) maxD = Math.max(maxD, dance({ seed: sd }).e.dmg);
  ok(maxD === 156 && bossHitN(maxD) <= BOSS_N_MAX, `60 hạt giống: nhiều nhất ${maxD} cú, gửi ≤ ${BOSS_N_MAX}`);
  // Chọn điệu theo phách (st/bossDance.js): phách âm lúc nhạc vừa bắt đầu / NaN không ném lỗi, chỉ số điệu luôn 0..5 (QA FAIL 13/11).
  {
    const { DANCES, danceFrame } = await import('../src/karaoke/dance.js');
    const j = () => ({ rotation: { x: 0, y: 0, z: 0, set(a, b, c) { this.x = a; this.y = b; this.z = c; } }, position: { x: 0, y: 0, z: 0, set(a, b, c) { this.x = a; this.y = b; this.z = c; } } });
    const ch = { H: 0.9, armL: { sh: j(), el: j() }, armR: { sh: j(), el: j() }, legL: { hip: j(), knee: j() }, legR: { hip: j(), knee: j() }, spine: j(), head: j(), pelvis: j() };
    let bad = 0;
    for (let off = 0; off < 6; off++) for (const b of [-40, -32.5, -1, -0.3, -1e-9, 0, 0.5, 31.99, 32, 63, 200, 1e6, NaN, -Infinity]) {
      const s = D.danceSlot(b, off, DANCES.length);
      try { if (!(s.d >= 0 && s.d < DANCES.length && s.u >= 0 && s.u < 1)) bad++; danceFrame(ch, s.d, s.u, 0.5); if (!Number.isFinite(ch.armL.sh.rotation.x)) bad++; } catch { bad++; }
    }
    ok(bad === 0, `điệu theo phách: phách âm / NaN, off 0..5 không ném lỗi, chỉ số 0..5 (${bad} lỗi)`);
    ok(D.danceSlot(-5, 0).d === 0 && D.danceSlot(32, 5).d === 0 && D.danceSlot(40, 2).d === 3 && Math.abs(D.danceSlot(40, 2).u - 0.25) < 1e-9, 'điệu đổi mỗi 32 phách, vòng 6 điệu');
  }
  // Tiếng PERFECT (29.8): lõi 4 lớp leo cao độ ×1 → ×4, từ ×5 cùng lõi ở +5 + boom / dàn đồng / đuôi vang / chuông, nhạc nền nhỏ 0,35 s; ×10 thêm 2 chuông.
  {
    const S = await import('../src/sfx.js'), got = {}; const add0 = S.sfx.add; S.sfx.add = (o) => { Object.assign(got, o); add0.call(S.sfx, o); };
    await import('../src/gym/st/bossDance.js'); S.sfx.add = add0;
    const calls = []; const n0 = S.kit.note, h0 = S.kit.hiss, d0 = S.music.duck; let duck = null;
    S.kit.note = (f, o = {}) => calls.push(['n', f, o]); S.kit.hiss = (o = {}) => calls.push(['h', o.f, o]); S.music.duck = (dp, sec) => { duck = [dp, sec]; };
    const run = (name, a) => { calls.length = 0; duck = null; got[name](a); return calls.slice(); };
    const stab = (c) => c.filter(([k, , o]) => k === 'n' && o.type === 'sawtooth' && o.dur === 0.22).map(([, f]) => Math.round(f));
    const p = [1, 2, 3, 4].map((cb) => stab(run('danceP', { combo: cb }))[0]);
    ok(p.join() === [880, 988, 1109, 1175].join() && run('danceP', { combo: 1 }).length === 7 && !duck, `PERFECT ×1 → ×4 leo +0 / +2 / +4 / +5 nửa cung (${p.join(', ')} Hz), 7 nốt, không nhỏ nhạc`);
    const c5 = run('danceP5', { combo: 5 }), d5 = duck, c10 = run('danceP5', { combo: 10 });
    ok(stab(c5)[0] === 1175 && c5.some(([k, f, o]) => k === 'n' && f === 48 && o.to === 30) && c5.filter(([k, , o]) => k === 'n' && o.vol === 0.045).length === 15 && c5.some(([k, f, o]) => k === 'h' && o.type === 'lowpass' && o.dur === 1.3) && d5?.join() === '0.7,0.35', 'PERFECT ×5: cùng lõi +5 + boom + dàn đồng 15 saw + đuôi vang + nhỏ nhạc 0,35 s');
    ok(c10.length === c5.length + 2 && c5.length <= 32, `×10 thêm 2 chuông (${c5.length} → ${c10.length} nốt)`);
    ok(run('danceGood').length === 1, 'TỐT: một tiếng hit nhỏ');
    S.kit.note = n0; S.kit.hiss = h0; S.music.duck = d0;
  }
  // Nhạc: 5 bài ngày của bơi, không bao giờ bài đêm.
  const day = D.dayTracks(SWIM_TRACKS), seen = new Set(); const r0 = rng(7);
  for (let k = 0; k < 400; k++) seen.add(D.pickTrack(SWIM_TRACKS, r0).id);
  ok(day.length === 5 && !seen.has('swimMoon') && seen.size === 5 && D.pickTrack(SWIM_TRACKS, () => 0.9999).id !== 'swimMoon', `nhạc: bốc trong 5 bài ngày, không "Trăng Đáy Hồ" (${[...seen].join(', ')})`);
  // Nhạc Boss 13/11 chiều (gym 29.7): 10 bài Kevin MacLeod, file sounds/boss/<file>.mp3 ~1 MB, không trùng bài vừa nghe, có ghi công CC BY.
  {
    const { existsSync, statSync } = await import('node:fs');
    const BT = D.BOSS_TRACKS, sz = BT.map((t) => { const f = new URL(`../sounds/boss/${t.file}.mp3`, import.meta.url); return existsSync(f) ? statSync(f).size : 0; });
    ok(BT.length === 10 && new Set(BT.map((t) => t.id)).size === 10 && BT.every((t) => (t.bpm === 120 || t.bpm === 126) && t.len > 89 && t.len <= 90 && Math.abs((t.len * t.bpm / 60) % 4) < 1e-9), 'nhạc Boss: 10 bài, 120 / 126 BPM, đoạn ~90 s đúng số ô nhịp nguyên');
    ok(sz.every((n) => n > 600e3 && n < 1.5e6), `nhạc Boss: đủ 10 file sounds/boss/*.mp3, mỗi file 0,6–1,5 MB (${sz.map((n) => (n / 1e6).toFixed(2)).join(' / ')} MB)`);
    const r1 = rng(11), seen2 = new Set(); let prev = null, rep = 0;
    for (let k = 0; k < 500; k++) { const t = D.pickBossTrack(prev, r1); if (t.id === prev) rep++; seen2.add(t.id); prev = t.id; }
    ok(!rep && seen2.size === 10 && D.pickBossTrack(BT[9].id, () => 0.9999).id !== BT[9].id, `nhạc Boss: bốc ngẫu nhiên đủ 10 bài, không lặp bài vừa nghe (${seen2.size} bài, ${rep} lần trùng)`);
    ok(D.bossCredit(BT[0]) === '"Dance Monster" Kevin MacLeod (incompetech.com) · Licensed under Creative Commons: By Attribution 4.0 · creativecommons.org/licenses/by/4.0/', 'nhạc Boss: dòng ghi công CC BY 4.0');
  }
  ok(Q.shared && Q.free && Q.mode === 'dance' && Q.type === 'box' && Q.n === 16 && Q.n === D.DANCE_N, 'quest Boss chung: shared + free, mode dance, 16 nhịp');
  // Bơi không đổi: không noFail thì vẫn thua ở 4 MISS, vẫn có ô quay đầu.
  const sw = dance({ q: { name: 'Tự do', n: 16, style: 'free', bpm: 124 }, mk: (q, o, r) => seqMake(q, { ...o, lane: { x0: 0.9, x1: 23.1, x: 0.9 } }, r), late: () => 0.75 });
  ok(sw.e.res && !sw.e.res.ok && sw.e.misses === 4, 'bơi thường: vẫn thua ở 4 MISS (chế độ Boss không ảnh hưởng bơi)');
  ok(dance({ q: { name: 'Tự do', n: 16, style: 'free', bpm: 124 }, mk: (q, o, r) => seqMake(q, { ...o, lane: { x0: 0.9, x1: 23.1, x: 0.9 } }, r) }).cells.some((c) => c.kind === 'turn'), 'bơi thường: vẫn có ô quay đầu');
}

// ---- Boss riêng thứ Sáu đã bỏ: giáo án boxing thứ Sáu xoay như ngày khác (6 dạng mod 6) ----
const fri = dayOfStr('2026-11-06'), plan = (d) => ({ dayNo: d, legDay: planOf(d).legDay });
const qf = questOf({ type: 'box' }, plan(fri));
ok(qf.v === fri % QUESTS.box.length, `thứ Sáu boxing theo xoay vòng (dạng ${qf.v} · ${qf.name}), không ép Boss`);
ok(Array.from({ length: 6 }, (_, i) => questOf({ type: 'box' }, plan(fri + i)).v).sort().join('') === '012345', '6 ngày liền đủ 6 dạng boxing');

// ---- Cảnh báo + hình Boss (10/11, src/gym/bossWarn.js; chỉ hiển thị, 0 Convex): lịch bật / tắt đúng thứ Ba / thứ Sáu, ngủ / thức / sắp gục / gục ----
{
  const { bossWarnMode, bossBannerText, bossLookOf, BOSS_NAME } = await import('../src/gym/bossWarn.js');
  const M = (d, hm, last) => bossWarnMode(at(d, hm), last);
  ok(M('2026-11-10', '00:00') === 'awake' && M('2026-11-10', '23:59') === 'awake' && M('2026-11-13', '08:00') === 'awake', 'cảnh báo bật cả ngày thứ Ba / thứ Sáu');
  ok([['2026-11-09', '23:59'], ['2026-11-11', '00:00'], ['2026-11-12', '12:00'], ['2026-11-14', '09:00'], ['2026-11-15', '12:00'], ['2026-11-16', '08:00']].every(([d, h]) => M(d, h) === null), 'thứ Hai / Tư / Năm / Bảy / CN: không cảnh báo');
  ok(BOSS_NAME === 'ĐẠI CA DEADLINE', 'tên Boss');
  const K = bossKey(at('2026-11-13'));
  ok(M('2026-11-13', '15:00', { week: K, hp: 0, max: 9000, killedAt: 1, killer: 'Lan' }) === 'win', 'đợt đang thức đã gục: đổi sang thông báo thắng');
  ok(M('2026-11-14', '09:00', { week: K, hp: 0, max: 9000, killedAt: 1, killer: 'Lan' }) === null, 'gục rồi sang ngày ngủ: thôi báo');
  ok(M('2026-11-13', '15:00', { off: true }) === null, 'GYM_BOSS_OFF: không cảnh báo');
  const [t1, s1] = bossBannerText('awake', { hp: 8900, max: 9000, list: [{}, {}, {}] }, 2);
  ok(t1 === '⚠️ BOSS ĐÃ THỨC! Cả team vào đánh' && s1 === 'Máu 8.900 / 9.000 · 2 người đang đánh · 3 người đã góp', `dải trong Gym (${s1})`);
  ok(bossBannerText('awake', {}, 0)[1] === 'Cả team cùng đánh', 'dải trong Gym chưa có dữ liệu');
  ok(bossBannerText('win', { killer: 'Hùng', list: [{}, {}] })[0] === '🏆 ĐÃ HẠ BOSS!' && /Hùng · 2 người/.test(bossBannerText('win', { killer: 'Hùng', list: [{}, {}] })[1]), 'dải thắng');
  ok(bossLookOf('sleep', null, 9000) === 'sleep' && bossLookOf('off', 1, 9000) === 'sleep', 'hình: ngủ / nghỉ');
  ok(bossLookOf('awake', 9000, 9000) === 'awake' && bossLookOf('awake', null, 9000) === 'awake' && bossLookOf('awake', 2251, 9000) === 'awake', 'hình: thức');
  ok(bossLookOf('awake', 2250, 9000) === 'angry' && bossLookOf('awake', 1, 9000) === 'angry', 'hình: ≤ 25 % máu thì nứt / tức giận');
  ok(bossLookOf('dead', 0, 9000) === 'dead', 'hình: gục');
}

console.log(`${fail ? '✗' : '✓'} check-gym-boss: ${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
