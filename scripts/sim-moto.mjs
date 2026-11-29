// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm logic mô phỏng đua xe máy (src/moto/sim.js) không cần trình duyệt: node scripts/sim-moto.mjs
import { buildTrack } from '../src/moto/track.js';
import { createRace, step, rankOf, fallPhases, riderOffset, safeSpeed, segAt } from '../src/moto/sim.js';
import { STEP, MAX_SPEED, PHYS, COMBAT, CURRENCY, BIKES, GEAR, TRACKS, TIERS, UPGRADE_COST, bikeMods } from '../src/moto/data.js';
import { computeRewards, applyPodium } from '../src/moto/rewards.js';
import * as shop from '../src/moto/shop.js';
import { combatStep, startAttack, aimOf } from '../src/moto/combat.js';

let fail = 0;
const ok = (c, m) => { console.log(c ? 'OK  ' : 'FAIL', m); if (!c) fail++; };
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const track = buildTrack();

// 1. Người chơi giữ ga, tự lái giữ đường: về đích, thời gian hợp lý
function drive(tier, seed, trk = track, extra = {}) {
  const track = trk; // (che biến ngoài) đường đang chạy
  const race = createRace({ track, tier, rnd: mulberry(seed), ...extra });
  const p = race.player; let guard = 0;
  while (!race.results && guard++ < 60 * 400) {
    const i = Math.floor(p.z / 200), sp = p.speed / MAX_SPEED;
    // người lái thử: chọn làn thoáng nhất phía trước, nhả ga khi cua gắt (cua đẩy xe ra ngoài ~ tốc độ × độ cong)
    const hz = [];
    for (let k = 2; k < 3 + Math.round(sp * 34); k++) for (const pr of track.segs[i + k]?.props ?? []) if (pr.hit && !pr.knocked && Math.abs(pr.off) < 1) hz.push(pr.off);
    let want = 0;
    if (hz.some((h) => Math.abs(h - p.x) < 0.3)) { let bs = -1; for (const lane of [-0.8, -0.55, -0.3, 0, 0.3, 0.55, 0.8]) { const sc = Math.min(1, ...hz.map((h) => Math.abs(h - lane))) - Math.abs(lane - p.x) * 0.2; if (sc > bs) { bs = sc; want = lane; } } } else want = 0;
    let cmax = 0; for (let k = 0; k < 10; k++) cmax = Math.max(cmax, Math.abs(track.segs[i + k]?.curve ?? 0));
    const lim = 1.1 / (PHYS.centrifugal * Math.max(cmax, 0.5));
    step(race, { throttle: sp < lim, brake: sp > lim + 0.12, left: p.x > want + 0.04, right: p.x < want - 0.04 });
    race.events.length = 0;
  }
  return race;
}
const t0 = Date.now();
const r1 = drive(1, 1);
ok(!!r1.results, `đua xong (tier 1): về hạng ${r1.results?.find((x) => x.isPlayer).rank}/8 sau ${r1.t.toFixed(0)} s mô phỏng (${Date.now() - t0} ms thực)`);
ok(r1.t > 120 && r1.t < 260, `thời gian ${r1.t.toFixed(0)} s trong khoảng 120–260 s`);
ok(r1.results.length === 8 && new Set(r1.results.map((x) => x.rank)).size === 8, '8 hạng khác nhau');
ok(r1.results.every((x) => Number.isFinite(x.time)), 'mọi tay đua đều có thời gian về đích');

// 2. Bot không đua quá chênh: thời gian bot về đích gần nhau (kéo dây)
const times = r1.results.map((x) => x.time);
ok(Math.max(...times) - Math.min(...times) < 75, `bot cách nhau ${(Math.max(...times) - Math.min(...times)).toFixed(0)} s (< 75 s)`);

// 3. Ngã xe: đâm vật bên đường ở > 60 % tốc độ thì ngã, chuỗi té 2,0 s rồi chạy tiếp từ tốc độ thấp, bất tử thêm 1,0 s; ≤ 60 % thì chỉ nảy ra
{
  const race = createRace({ track, tier: 1, rnd: mulberry(3) });
  race.phase = 'go';
  const lamp = track.segs.flatMap((s) => s.props.map((p) => ({ s, p }))).find(({ p }) => p.kind === 'lamp');
  const z = lamp.s.index * 200 - 400;
  for (const speedPct of [0.9, 0.4]) {
    const r = createRace({ track, tier: 1, rnd: mulberry(3) }); r.phase = 'go';
    const p = r.player; p.z = z; p.x = lamp.p.off; p.speed = MAX_SPEED * speedPct;
    for (let i = 0; i < 30 && p.fallT === 0 && r.events.every((e) => e.type !== 'bump'); i++) step(r, { throttle: true });
    if (speedPct > 0.6) {
      ok(p.fallT > 0, `đâm cột đèn ở ${speedPct * 100} % tốc độ: ngã (fallT=${p.fallT.toFixed(2)})`);
      const ev = []; let steps = 0;
      while (p.fallT > 0 && steps++ < 60 * 4) { step(r, {}); ev.push(...r.events.filter((e) => e.id === 0 && (e.type === 'fallphase' || e.type === 'remount')).map((e) => e.type + (e.phase ? ':' + e.phase : ''))); r.events.length = 0; if (steps === 60 * 1.9 | 0) ok(p.fallT > 0, 'sau 1,9 s vẫn đang té'); }
      ok(Math.abs(steps / 60 - PHYS.fallSec) < 0.06, `chuỗi té kéo dài ~${PHYS.fallSec} s (đo ${(steps / 60).toFixed(2)} s)`);
      ok(ev.join() === 'fallphase:getup,fallphase:lift,fallphase:rev,remount', `các mốc té theo thứ tự: ${ev.join(' → ')}`);
      ok(p.fallT === 0 && Math.abs(p.speed - MAX_SPEED * PHYS.restartSpeed) < 1 && Math.abs(p.x) <= 0.8 && Math.abs(p.invT - PHYS.invAfterFall) < 0.05, `lên xe: chạy tiếp tốc độ thấp (${Math.round(p.speed)}), bất tử thêm ${PHYS.invAfterFall} s (invT=${p.invT.toFixed(2)})`);
      for (let k = 0; k < 60 * 0.9; k++) step(r, { throttle: true }); ok(p.invT > 0, 'còn bất tử sau 0,9 s'); for (let k = 0; k < 60 * 0.2; k++) step(r, { throttle: true }); ok(p.invT === 0, 'hết bất tử sau 1,0 s');
    } else {
      ok(p.fallT === 0 && r.events.some((e) => e.type === 'bump'), `đâm ở ${speedPct * 100} % tốc độ: không ngã, bị nảy ra`);
      ok(p.speed < MAX_SPEED * 0.2, 'tốc độ tụt sau va chạm');
    }
  }
}

// 3b. Chuỗi té: người lái văng, lăn, đứng dậy chạy tới xe, dựng xe, nhảy lên; xe khác đi xuyên qua lúc đang té / dựng xe
{
  const ph = fallPhases({ ko: false }); ok(Math.abs(ph.T1 - 0.5) < 1e-9 && Math.abs(ph.T2 - 1.1) < 1e-9 && Math.abs(ph.T3 - 1.5) < 1e-9 && Math.abs(ph.T4 - 2.0) < 1e-9, 'mốc té: văng 0–0,5 · chạy tới xe 0,5–1,1 · dựng xe 1,1–1,5 · nhảy lên 1,5–2,0');
  const r = { fallAge: 0, fallDir: 1, fallSpeed: 0.9, ko: false }; const at = (t) => { r.fallAge = t; return riderOffset(r); };
  ok(at(0.25).pose === 'roll' && at(0.25).dz > 0 && at(0.25).dz < at(0.5).dz && at(0.5).dz > 300, 'người lái văng ra phía trước theo tốc độ và lăn');
  ok(at(0.6).pose === 'stand' && at(0.6).dz === at(0.5).dz && at(0.9).pose === 'run' && at(0.9).dz < at(0.6).dz && at(1.09).dz < 50, 'đứng dậy rồi chạy tới xe (khoảng cách giảm dần về 0)');
  ok(at(1.3).pose === 'lift' && at(1.3).dz === 0 && at(1.7).pose === 'mount', 'tới xe thì dựng xe rồi nhảy lên');
  const k = { fallAge: 1.0, fallDir: -1, fallSpeed: 0.5, ko: true }; ok(riderOffset(k).pose === 'lie', 'bị hạ vì hết máu: còn nằm ở giây thứ 1,0 (nằm thêm 1 s)');
  const race = createRace({ track, tier: 1, rnd: mulberry(14) }); race.phase = 'go'; race.racers.forEach((x, i) => { x.z = 300000 + i * 90000; x.speed = 0; });
  const [a, b] = race.racers; a.z = 100000; b.z = 100000 + 100; a.x = b.x = 0; a.speed = 9000; b.speed = 3000;
  b.invT = 0.5; race.events.length = 0; const sp0 = a.speed; step(race, {}); ok(a.speed > sp0 - 60 && !race.events.some((e) => e.type === 'bump' && e.player), 'xe vừa dựng xe (bất tử) thì xe khác đi xuyên qua, không va đuôi');
  const f = race.racers[2]; f.z = 100000; f.x = 0; f.speed = 0; f.fallT = 1; f.fallAge = 1; a.invT = 0; b.invT = 0; b.z = 500000; a.z = 100050; a.speed = 9000; race.events.length = 0; step(race, {}); ok(!race.events.some((e) => e.type === 'bump' && e.id === a.id), 'xe đang té nằm giữa đường: xe khác đi xuyên qua');
}

// 4. Va đuôi: xe sau mất 30 % tốc độ
{
  const race = createRace({ track, tier: 1, rnd: mulberry(5) }); race.phase = 'go';
  race.racers.forEach((r, i) => { r.z = 100000 + i * 20000; r.speed = 0; });
  const [a, b] = race.racers; a.z = 100000; b.z = 100000 + 300; a.x = b.x = 0; a.speed = 8000; b.speed = 4000;
  step(race, {});
  ok(a.speed < 8000 * 0.75, `xe sau mất ~30 % tốc độ (8000 → ${a.speed.toFixed(0)})`);
}

// 5. Mô phỏng nhiều hạng không NaN / không kẹt, hạng cao khó hơn
const avg = {};
for (const tier of [1, 3, 5]) {
  const ranks = [];
  for (let s = 0; s < 12; s++) { const r = drive(tier, 10 + s); ranks.push(r.results.find((x) => x.isPlayer).rank); ok(r.racers.every((x) => Number.isFinite(x.z) && Number.isFinite(x.x) && Number.isFinite(x.speed)), `tier ${tier} seed ${s}: không NaN`); }
  avg[tier] = ranks.reduce((a, b) => a + b, 0) / ranks.length;
}
console.log('hạng TB của người chơi lái thô theo hạng:', avg);
ok(avg[5] >= avg[1], 'hạng càng cao càng khó (hạng TB không tốt hơn)');

// 6. save.js: dữ liệu hỏng / sai phiên bản / không có localStorage → mặc định, không ném lỗi; dữ liệu tốt được làm sạch
{
  const save = await import('../src/moto/save.js');
  const mem = {}; globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } };
  ok(save.load().tier === 1 && save.load().xu === 0, 'chưa có dữ liệu → mặc định');
  mem['moto-save'] = '{hỏng'; ok(save.load().tier === 1, 'JSON hỏng → mặc định');
  mem['moto-save'] = JSON.stringify({ v: 99, tier: 5 }); ok(save.load().tier === 1, 'sai phiên bản → mặc định');
  mem['moto-save'] = JSON.stringify({ v: 1, tier: 9, xu: -50, best: { coast: 'x', a: 65.5 }, unlocked: [1, 'x'], races: 'abc', owned: [] });
  const d = save.load(); ok(d.tier === 5 && d.xu === 0 && d.races === 0 && d.best.a === 65.5 && !('coast' in d.best) && Array.isArray(d.unlocked) && d.unlocked.includes('coast') && !Array.isArray(d.owned), 'dữ liệu lệch được kẹp / làm sạch');
  d.races = 3; d.tier = 2; save.save(d); const d2 = save.load(); ok(d2.races === 3 && d2.tier === 2, 'lưu rồi đọc lại khớp');
  globalThis.localStorage = { getItem() { throw new Error('chặn'); }, setItem() { throw new Error('chặn'); } };
  ok(save.load().tier === 1 && save.save(d) === false, 'localStorage ném lỗi → vẫn không crash');
  delete globalThis.localStorage; ok(save.load().tier === 1, 'không có localStorage → mặc định');
}

// 7. Đấm đá, bị hạ (gọi thẳng combat.js, không cho xe chạy để kết quả chắc chắn)
{
  const setup = (seed = 21) => {
    const race = createRace({ track, tier: 1, rnd: mulberry(seed) }); race.phase = 'go'; race.t = 10;
    race.racers.forEach((r, i) => { r.z = 300000 + i * 90000; r.x = 0; r.speed = 0; r.hp = COMBAT.hp; });
    const [a, v] = race.racers; a.z = 100000; v.z = 100200; a.x = -0.3; v.x = 0.1; // v bên phải a, lệch 0,4, cách 1 lát
    v.bot = { ...v.bot, aggro: 0 }; v.isPlayer = false;
    race.rnd = () => 0.99;
    return { race, a, v };
  };
  const run = (race, sec, inputs = {}) => { for (let t = 0; t < sec; t += STEP) { race.t += STEP; for (const r of race.racers) combatStep(race, r, r.isPlayer ? (inputs[Math.round(t / STEP)] || {}) : {}, STEP); } };
  const evs = (race, type) => race.events.filter((e) => e.type === type);

  { const { race, a, v } = setup(); run(race, 0.7, { 0: { jPress: true } });
    ok(v.hp === COMBAT.hp - COMBAT.punch.dmg && evs(race, 'hit').length === 1, `đấm trúng: −${COMBAT.punch.dmg} máu (${v.hp})`); }
  { const { race, a, v } = setup(); run(race, 0.7, { 0: { kPress: true } });
    ok(v.hp === COMBAT.hp - COMBAT.kick.dmg && v.x > 0.1 + 0.2, `đá: −${COMBAT.kick.dmg} máu và đẩy xe sang ngang (x 0,1 → ${v.x.toFixed(2)})`); }
  { const { race, a, v } = setup(); v.x = 0.9; run(race, 0.7, { 0: { jPress: true } });
    ok(v.hp === 100 && evs(race, 'miss').length === 1, 'đối thủ lệch ngang quá tầm: đòn trượt'); }
  { const { race, a, v } = setup(); v.z = a.z + 900; run(race, 0.7, { 0: { jPress: true } });
    ok(v.hp === 100, 'đối thủ cách trước sau quá tầm: đòn trượt'); }
  { const { race, a, v } = setup(); v.invT = 1; run(race, 0.7, { 0: { jPress: true } });
    ok(v.hp === 100 && evs(race, 'miss').length === 1, 'đối thủ đang bất tử (vừa dựng xe): đòn trượt'); }
  { const { race, a, v } = setup(); const at = (sec) => Math.round(sec / STEP); run(race, 1.4, { 0: { jPress: true }, 3: { jPress: true }, [at(0.8)]: { jPress: true }, [at(0.35)]: { kPress: true }, [at(0.9)]: { kPress: true } });
    const sw = evs(race, 'swing').map((e) => e.kind).join();
    ok(sw === 'punch,kick,punch', `hồi chiêu riêng từng đòn: đấm hồi 0,45 s, đá hồi 1,2 s (chuỗi vung: ${sw})`); }
  ok(COMBAT.punch.dmg === 8 && COMBAT.kick.dmg === 5 && COMBAT.punch.reach === 0.30 && COMBAT.kick.reach === 0.40 && COMBAT.punch.cd === 0.45 && COMBAT.kick.cd === 1.2 && COMBAT.kick.push === 0.35, 'số liệu thiết kế: đấm 8 / tầm 0,30 / hồi 0,45 s; đá 5 / tầm 0,40 / hồi 1,2 s / đẩy 0,35');
  { const { race, a, v } = setup(); v.x = a.x + 0.7; run(race, 0.7, { 0: { jPress: true } }); const hpAfterPunch = v.hp; run(race, 1.5, { 0: { kPress: true } });
    ok(hpAfterPunch === 100 && v.hp === 100 - COMBAT.kick.dmg, 'đối thủ cách 0,7 (quá tầm đấm 0,6, trong tầm đá 0,8): đấm trượt, đá trúng'); }
  { const { race, a, v } = setup(); const aim = aimOf(race, a); ok(aim.id === v.id && aim.dir === 1 && aim.punch && aim.kick, 'aimOf: đối thủ gần nhất trong tầm, phía phải, trong tầm đấm và đá');
    v.x = a.x + 0.7; const aim2 = aimOf(race, a); ok(aim2.id === v.id && !aim2.punch && aim2.kick, 'aimOf: cách 0,7 chỉ trong tầm đá');
    v.x = a.x + 1.0; const aim3 = aimOf(race, a); ok(aim3.id === -1 && aim3.soon.includes(v.id), 'aimOf: cách 1,0 chưa trong tầm nhưng ≤ 6 m nên vào danh sách sắp vào tầm');
    v.z = a.z + 4000; ok(aimOf(race, a).soon.length === 0 && aimOf(race, a).id === -1, 'aimOf: xa hơn 6 m thì không đánh dấu');
    const w2 = setup(); const [a2, v2, v3] = w2.race.racers; v3.z = a2.z + 60; v3.x = a2.x - 0.4; v2.x = a2.x + 0.2; ok(aimOf(w2.race, a2).id === v2.id, 'chỉ đánh dấu MỘT đối thủ: gần nhất (0,5 so với 0,4 ở phía trái: lấy bên gần hơn)') || true; }
  { const { race, a, v } = setup(); run(race, 0.7, { 0: { jPress: true } }); ok(Math.abs(v.x - (0.1 + COMBAT.punch.push)) < 0.02, `đấm làm đối thủ lệch lái nhẹ ${COMBAT.punch.push} (x → ${v.x.toFixed(2)})`); }
  // bot ra dấu 0,25 s trước khi đánh: đòn chạm sau tele + wind
  { const { race, a, v } = setup(); const bot = race.racers[2]; bot.isPlayer = false; bot.z = a.z + 60; bot.x = a.x - 0.4 + 0.0; bot.cd = { punch: 0, kick: 0 };
    a.isPlayer = true; v.x = 5; // v ra xa
    startAttack(race, bot, 'punch', 1, COMBAT.tele); const hit0 = a.hp; run(race, COMBAT.tele + COMBAT.punch.wind - 0.05); ok(a.hp === hit0 && bot.atk && bot.atk.tele === COMBAT.tele, `bot ra dấu ${COMBAT.tele} s: chưa trúng trước tele + wind`); run(race, 0.12); ok(a.hp === hit0 - COMBAT.punch.dmg, 'đòn của bot chạm sau khi ra dấu xong'); }

  { const { race, a, v } = setup(); v.hp = 3; v.hitT = 0; run(race, 0.7, { 0: { jPress: true } });
    ok(v.fallT > COMBAT.koT - 0.6 && v.ko && v.hp === 0 && evs(race, 'ko').length === 1, 'máu về 0: bị hạ, nằm xuống'); }
  { const { race, a, v } = setup(); a.hp = 50; a.hitT = 0; run(race, 3.9); ok(a.hp === 50, 'bị đánh chưa đủ 4 s: chưa hồi'); run(race, 3); ok(a.hp > 50 && a.hp < 60.1, `hồi ~2 máu/s sau 4 s (${a.hp.toFixed(1)} sau 6,9 s)`); }
}

// 7b. Bị hạ rồi dậy qua step() đầy đủ: chuỗi té nhưng nằm thêm 1 s (tổng 3 s), dậy với 60 máu, chạy tiếp tốc độ thấp
{
  const race = createRace({ track, tier: 1, rnd: mulberry(77) }); race.phase = 'go';
  const p = race.player; p.z = 50000; p.hp = 1; p.hitT = 0;
  const foe = race.racers[1]; foe.z = p.z; foe.x = p.x + 0.3; foe.speed = 0; foe.bot = { ...foe.bot, aggro: 0 };
  startAttack(race, foe, 'punch', -1);
  for (let i = 0; i < 20; i++) step(race, {});
  ok(p.ko && p.fallT > COMBAT.koT - 0.4, `người chơi bị hạ: nằm ${p.fallT.toFixed(2)} s`);
  for (let i = 0; i < 60 * (COMBAT.koT - 0.4); i++) step(race, {});
  ok(p.fallT > 0, 'chưa dậy trước khi hết giờ nằm');
  for (let i = 0; i < 60 * 0.7; i++) step(race, {});
  ok(p.fallT === 0 && !p.ko && Math.abs(p.hp - 60) < 8 && Math.abs(p.x) <= 0.8 && p.speed > 0 && p.invT > 0, `dậy với ~60 máu, chạy tiếp tốc độ thấp, bất tử 1 s (hp ${p.hp.toFixed(0)})`);
  ok(COMBAT.koT === PHYS.fallSec + 1 && fallPhases({ ko: true }).T1 === fallPhases({ ko: false }).T1 + 1, 'bị hạ: cùng chuỗi té, nằm thêm 1 s (tổng 3 s)');
}

// 8. Chạy cả cuộc đua có đánh nhau: bot có đánh, người chơi bị hạ dậy lại đúng giờ, không NaN
{
  const stats = {};
  for (const tier of [1, 3, 5]) {
    let swings = 0, kos = 0, hurtPlayer = 0, n = 6;
    for (let sd = 0; sd < n; sd++) {
      const race = createRace({ track, tier, rnd: mulberry(100 + sd) });
      race.phase = 'go'; const p = race.player; let guard = 0;
      while (!race.results && guard++ < 60 * 400) {
        const i = Math.floor(p.z / 200), sp = p.speed / MAX_SPEED;
        let cmax = 0; for (let k = 0; k < 10; k++) cmax = Math.max(cmax, Math.abs(track.segs[i + k]?.curve ?? 0));
        const lim = 1.1 / (PHYS.centrifugal * Math.max(cmax, 0.5));
        step(race, { throttle: sp < lim, brake: sp > lim + 0.12, left: p.x > 0.04, right: p.x < -0.04, jPress: guard % 40 === 0, kPress: guard % 97 === 0 });
        for (const e of race.events) { if (e.type === 'swing' && e.id !== 0) swings++; if (e.type === 'ko') kos++; if (e.type === 'hit' && e.id === 0) hurtPlayer++; }
        race.events.length = 0;
      }
      ok(race.racers.every((r) => Number.isFinite(r.z) && Number.isFinite(r.x) && Number.isFinite(r.speed) && Number.isFinite(r.hp)), `tier ${tier} seed ${sd}: đua có đánh nhau, không NaN`);
      ok(race.racers.every((r) => r.fallT === 0 || r.fallT <= 5), 'fallT không vượt 5 s');
    }
    stats[tier] = { botSwingsPerRace: Math.round(swings / n), kos: kos / n, playerHitsTaken: Math.round(hurtPlayer / n) };
  }
  console.log('đua có đánh nhau (người chơi bấm J/K đều):', JSON.stringify(stats));
  ok(stats[5].botSwingsPerRace >= stats[1].botSwingsPerRace, 'hạng cao: bot đánh nhiều hơn');
}

// 9. Xu thưởng và tiền sửa xe
{
  const r = (o) => computeRewards(o);
  ok(r({ rank: 1 }).total === 1000 && r({ rank: 2 }).total === 700 && r({ rank: 3 }).total === 500 && r({ rank: 4 }).total === 300 && r({ rank: 5 }).total === 300 && r({ rank: 6 }).total === 100 && r({ rank: 8 }).total === 100, 'thưởng theo hạng: 1000 / 700 / 500 / 300 / 300 / 100');
  const a = r({ rank: 2, hits: 5, kos: 1 }); ok(a.gross === 700 + 100 + 150 && a.repair === 0 && a.total === 950, `đòn trúng +20, hạ +150 (tổng ${a.total}); không còn thưởng giựt vũ khí`);
  const b = r({ rank: 1, wear: 10 }); ok(b.repair === 120 && b.total === 880, `sửa xe = hỏng × 12 Xu (hỏng 10 → −${b.repair})`);
  const c = r({ rank: 8, wear: 100 }); ok(c.repair === 30 && c.total === 70, `tiền sửa tối đa 30 % Xu thưởng (100 Xu → −${c.repair})`);
  ok(c.lines.at(-1).label === 'Sửa xe' && c.lines.at(-1).xu === -30, 'bảng ghi dòng "Sửa xe" âm');
  ok(r({ rank: 3, hits: 0, kos: 0, wear: 0 }).lines.length === 1, 'không có đòn / hạ / hỏng thì chỉ một dòng');
  // hỏng xe thật từ sim: ngã 8, nảy 2
  const race = createRace({ track, tier: 1, rnd: mulberry(9) }); race.phase = 'go';
  const lamp = track.segs.flatMap((s2) => s2.props.map((p) => ({ s: s2, p }))).find(({ p }) => p.kind === 'lamp');
  for (const sp of [0.9, 0.4]) { const rc = createRace({ track, tier: 1, rnd: mulberry(9) }); rc.phase = 'go'; const p = rc.player; p.z = lamp.s.index * 200 - 400; p.x = lamp.p.off; p.speed = MAX_SPEED * sp; for (let i = 0; i < 30; i++) step(rc, { throttle: true }); ok(p.stats.wear === (sp > 0.6 ? 8 : 2), `hỏng xe sau ${sp > 0.6 ? 'ngã' : 'nảy'}: ${p.stats.wear}`); }
}

// 10. Cửa hàng: Xe / Đồ / Nâng cấp, lọc theo hạng, mua, dùng; không còn vũ khí
{
  const d0 = { v: 1, xu: 1000, tier: 1, unlocked: ['coast'], owned: {}, equipped: {}, upgrades: {}, best: {}, races: 1 };
  ok(shop.visibleItems('bike', 1).map((i) => i.id + (i.locked ? '*' : '')).join() === 'cub,cicada,shark*', 'tab Xe hạng 1: Cub Cổ, Ve Sầu và bóng tối Cá Mập (hạng 2)');
  ok(!shop.visibleItems('bike', 1).some((i) => i.id === 'buffalo'), 'đồ xa hơn hạng kế chưa hiện');
  ok(!('weapon' in Object.fromEntries(['bike', 'gear', 'upgrade'].map((t) => [t, 1]))) && shop.items('weapon').length === 0, 'không còn tab / món vũ khí');
  ok(JSON.stringify(shop.visibleItems('upgrade', 1, d0).map((i) => i.id)) === '["cub"]', 'tab Nâng cấp chỉ hiện xe đã có');
  const html = shop.shopHtml(d0, 'bike'); ok(html.includes('CỬA HÀNG') && html.includes('🔒') && html.includes('Mở ở hạng Tay lái lụa') && html.includes('data-act="tab:upgrade"') && !html.includes('data-act="tab:weapon"') && !html.includes('Vũ khí'), 'HTML cửa hàng: 3 tab Xe / Đồ / Nâng cấp, ổ khoá hạng kế, không có vũ khí');
  ok(!html.includes('Cá Mập'), 'đồ hạng kế chỉ là bóng tối, không lộ tên');
  const d = JSON.parse(JSON.stringify(d0)); d.xu = 5000; d.tier = 2;
  const cicada = shop.visibleItems('bike', 2).find((i) => i.id === 'cicada'); ok(shop.buy(d, cicada) === null && d.xu === 2500 && shop.equippedBike(d) === 'cicada', 'mua Ve Sầu: −2500, tự dùng');
  ok(shop.buy(d, cicada) === 'Đã có', 'mua lại xe đã có bị từ chối');
  ok(JSON.stringify(shop.visibleItems('upgrade', 2, d).map((i) => i.id)) === '["cub","cicada"]', 'Nâng cấp hiện các xe đã có');
  const up = shop.shopHtml(d, 'upgrade'); ok(up.includes('data-act="up:cicada:speed"') && up.includes('data-act="up:cub:grip"'), 'tab Nâng cấp có nút nâng từng chỉ số của từng xe đã có');
  const poor = { ...JSON.parse(JSON.stringify(d0)), xu: 100 }; ok(shop.buy(poor, shop.visibleItems('bike', 1).find((i) => i.id === 'cicada')) === `Không đủ ${CURRENCY}` && poor.xu === 100, 'không đủ tiền thì không trừ');
}

// 11. Bước 4: chỉ số xe, nâng cấp, đồ mặc, 3 đường, xe cộ thường, lên hạng
{
  const st = (id, up = {}) => { const b = BIKES.find((x) => x.id === id); return Object.fromEntries(Object.entries(b.stats).map(([k, v]) => [k, v + (up[k] || 0)])); };
  const m = Object.fromEntries(BIKES.map((b) => [b.id, bikeMods(b.stats)]));
  ok(BIKES.length === 6 && BIKES.every((b) => Object.values(b.stats).every((v) => v >= 1 && v <= 5)), '6 xe, mỗi chỉ số 1–5 vạch');
  ok(m.cub.maxSpeed === 1 && m.cub.accel === 1 && m.cub.centrifugal === 1 && m.cub.wear === 1 && m.cub.dmg === 1, 'Cub Cổ là mốc chuẩn (hệ số 1)');
  ok(m.cicada.accel > m.cub.accel, 'Ve Sầu tăng tốc nhanh hơn'); ok(m.shark.maxSpeed > m.dragon.maxSpeed && m.shark.centrifugal > m.cub.centrifugal, 'Cá Mập: tốc độ cao nhất, ôm cua kém (cua đẩy mạnh hơn)');
  ok(m.buffalo.dmg < 1 && m.buffalo.wear < 1 && m.buffalo.maxSpeed < 1, 'Trâu Sắt: chịu đòn (ít mất máu, ít hỏng xe), chậm'); ok(m.swallow.centrifugal < m.cub.centrifugal && m.swallow.steer > 1, 'Én Bạc: ôm cua giỏi');
  ok(['speed', 'accel', 'grip', 'tough'].every((k) => st('dragon')[k] === 4), 'Hoả Long toàn diện (4/4/4/4)');
  ok(JSON.stringify(BIKES.map((b) => [b.tier, b.price])) === JSON.stringify([[1, 0], [1, 2500], [2, 6000], [3, 9000], [4, 14000], [5, 22000]]), 'hạng mở và giá 6 xe đúng thiết kế');
  // tốc độ tối đa thật trong sim
  const topSpeed = (stats) => { const r = createRace({ track, tier: 1, rnd: mulberry(5), bike: stats }); r.phase = 'go'; const p = r.player; p.x = 0; for (let i = 0; i < 60 * 40; i++) { p.z = 20000; step(r, { throttle: true }); } return p.speed / MAX_SPEED; };
  const tsC = topSpeed(st('cub')), tsS = topSpeed(st('shark')), tsB = topSpeed(st('buffalo'));
  ok(Math.abs(tsC - 1) < 0.01 && tsS > 1.15 && tsB < 0.95, `tốc độ tối đa: Cub ${(tsC * 180).toFixed(0)}, Cá Mập ${(tsS * 180).toFixed(0)}, Trâu Sắt ${(tsB * 180).toFixed(0)} km/h`);
  const accT = (stats) => { const r = createRace({ track, tier: 1, rnd: mulberry(5), bike: stats }); r.phase = 'go'; const p = r.player; p.x = 0; let t = 0; while (p.speed < MAX_SPEED * 0.8 && t < 30) { p.z = 20000; step(r, { throttle: true }); t += STEP; } return t; };
  ok(accT(st('cicada')) < accT(st('cub')), `Ve Sầu đạt 80 % tốc độ nhanh hơn Cub (${accT(st('cicada')).toFixed(1)} s < ${accT(st('cub')).toFixed(1)} s)`);
  // ôm cua: trôi ngang trong một cua gắt khi không lái
  const curveSeg = track.segs.find((sg, i) => i > 800 && Math.abs(sg.curve) >= 5.9 && Math.abs(track.segs[i + 12].curve) >= 5.9);
  const drift = (stats) => { const r = createRace({ track, tier: 1, rnd: mulberry(5), bike: stats }); r.phase = 'go'; const p = r.player; p.z = curveSeg.index * 200; p.x = 0; p.speed = MAX_SPEED * 0.6; for (let i = 0; i < 40; i++) { step(r, { throttle: true }); } return Math.abs(p.x); };
  ok(drift(st('swallow')) < drift(st('cub')) && drift(st('cub')) < drift(st('shark')), `trôi ngang trong cua: Én Bạc ${drift(st('swallow')).toFixed(2)} < Cub ${drift(st('cub')).toFixed(2)} < Cá Mập ${drift(st('shark')).toFixed(2)}`);
  // chịu đòn: hỏng xe và máu mất
  const wearOf = (stats) => { const r = createRace({ track, tier: 1, rnd: mulberry(9), bike: stats }); r.phase = 'go'; const lamp = track.segs.flatMap((s2) => s2.props.map((p) => ({ s: s2, p }))).find(({ p }) => p.kind === 'lamp'); const p = r.player; p.z = lamp.s.index * 200 - 400; p.x = lamp.p.off; p.speed = MAX_SPEED * 0.9; for (let i = 0; i < 30; i++) step(r, { throttle: true }); return p.stats.wear; };
  ok(wearOf(st('buffalo')) < wearOf(st('cub')), `Trâu Sắt hỏng xe ít hơn (${wearOf(st('buffalo')).toFixed(1)} < ${wearOf(st('cub')).toFixed(1)})`);
  const taken = (stats, armor = 0) => { const r = createRace({ track, tier: 1, rnd: mulberry(21), bike: stats, armor }); r.phase = 'go'; r.t = 10; r.racers.forEach((x, i) => { x.z = 300000 + i * 90000; x.speed = 0; x.x = 0; }); const [p, o] = r.racers; p.z = 100000; o.z = 100200; p.x = 0.1; o.x = -0.3; p.hp = 100; r.rnd = () => 0.99; startAttack(r, o, 'punch', 1); for (let t = 0; t < 1; t += STEP) { r.t += STEP; for (const x of r.racers) combatStep(r, x, {}, STEP); } return 100 - Math.round(p.hp); };
  ok(taken(st('cub')) === COMBAT.punch.dmg && taken(st('buffalo')) < COMBAT.punch.dmg && taken(st('cub'), 0.1) < COMBAT.punch.dmg, `đấm trúng: Cub −${taken(st('cub'))}, Trâu Sắt −${taken(st('buffalo'))}, mũ fullface −${taken(st('cub'), 0.1)}`);
  // nâng cấp
  const shopMod = shop;
  const d = { v: 1, xu: 5000, tier: 5, unlocked: ['coast'], owned: {}, equipped: {}, upgrades: {}, best: {}, top3: {}, races: 3 };
  ok(shopMod.upgrade(d, 'shark', 'speed') === 'Chưa có xe', 'chưa có xe thì không nâng cấp');
  d.xu = 20000; const sharkItem = shopMod.visibleItems('bike', 5).find((i) => i.id === 'shark'); ok(shopMod.buy(d, sharkItem) === null && d.xu === 14000 && shopMod.equippedBike(d) === 'shark', 'mua Cá Mập 6000 Xu, tự dùng');
  ok(shopMod.buy(d, sharkItem) === 'Đã có', 'mua lại xe đã có bị từ chối');
  ok(shopMod.upgrade(d, 'shark', 'grip') === null && d.xu === 14000 - UPGRADE_COST[0] && shopMod.effectiveStats(d).grip === 2, `nâng ôm cua lần 1: −${UPGRADE_COST[0]} Xu, 1 → 2`);
  ok(shopMod.upgrade(d, 'shark', 'grip') === null && d.xu === 14000 - 800 - 1600 && shopMod.effectiveStats(d).grip === 3, 'lần 2: −1600 Xu');
  ok(shopMod.upgrade(d, 'shark', 'grip') === 'Đã tối đa' && shopMod.effectiveStats(d, 'shark').speed === 5, 'tối đa +2 vạch mỗi chỉ số; chỉ số khác không đổi');
  const dCub = { ...d, upgrades: { ...d.upgrades } }; ok(shopMod.effectiveStats(dCub, 'cub').grip === 2, 'nâng cấp không lây sang xe khác');
  d.xu = 100; ok(shopMod.upgrade(d, 'shark', 'speed') === 'Không đủ Xu' && d.xu === 100, 'không đủ Xu thì không nâng');
  ok(shopMod.equip(d, 'bike', 'cub') && shopMod.equippedBike(d) === 'cub' && !shopMod.equip(d, 'bike', 'dragon'), 'đổi xe đã có; xe chưa có thì không dùng được');
  // trang phục
  const g = { v: 1, xu: 10000, tier: 2, unlocked: [], owned: {}, equipped: {}, upgrades: {}, best: {}, top3: {}, races: 2 };
  const look0 = shopMod.lookOf(g); ok(look0.jacket === '#22c55e' && look0.helmet === '#f8fafc' && look0.gloves === '#111827' && look0.paint === '#22c55e', 'mặc định: áo xanh, mũ trắng, găng đen, sơn xanh lá (miễn phí)');
  const full = shopMod.visibleItems('gear', 2).find((i) => i.id === 'helmet_full'); ok(shopMod.buy(g, full) === null && g.xu === 9400 && shopMod.armorOf(g) === 0.1 && shopMod.lookOf(g).helmet === '#111827', 'mua mũ fullface: −600 Xu, tự mặc, giáp 10 %');
  ok(!shopMod.visibleItems('gear', 2).some((i) => i.id === 'helmet_gold'), 'mũ vàng (hạng 4) chưa hiện ở hạng 2');
  ok(!shopMod.visibleItems('gear', 2).some((i) => i.tier > 3) && shopMod.visibleItems('gear', 3).some((i) => i.id === 'helmet_gold' && i.locked), 'đồ chỉ hiện hạng hiện tại + hạng kế');
  ok(shopMod.equip(g, 'gear', 'helmet_white') && shopMod.armorOf(g) === 0 && shopMod.equip(g, 'gear', 'helmet_full') && shopMod.armorOf(g) === 0.1, 'đổi mũ qua lại, giáp theo mũ đang đội'); ok(!shopMod.equip(g, 'gear', 'helmet_red'), 'đồ chưa mua thì không mặc được');
  ok(shopMod.buy(g, shopMod.visibleItems('gear', 2).find((i) => i.id === 'paint_red')) === null && shopMod.lookOf(g).paint === '#ef4444', 'mua sơn đỏ: đổi màu xe');
  const rr = createRace({ track, tier: 1, rnd: mulberry(3), bike: shopMod.effectiveStats(g), look: shopMod.lookOf(g), armor: shopMod.armorOf(g) }); ok(rr.player.look.paint === '#ef4444' && rr.player.color === rr.player.look.jacket && Math.abs(rr.player.mods.dmg - 0.9) < 1e-9, 'cuộc đua nhận màu đồ và giáp mũ');
  // 3 đường
  ok(TRACKS.map((t) => t.id).join() === 'coast,night,pass' && TRACKS.map((t) => t.tier).join() === '1,2,3', 'ba đường: Ven biển (hạng 1), Phố đêm (2), Đèo sương (3)');
  const T = { coast: track, night: buildTrack('night'), pass: buildTrack('pass') };
  for (const id of ['night', 'pass']) {
    const t = T[id]; ok(t.segs.length > 5500 && t.finishZ > 5000 * 200 && t.segs.some((sg) => sg.finish), `${id}: dựng xong, ${t.finishZ / 200} lát, có vạch đích`);
    ok(buildTrack(id).finishZ === t.finishZ && JSON.stringify(buildTrack(id).segs.slice(0, 50).map((x) => x.curve)) === JSON.stringify(t.segs.slice(0, 50).map((x) => x.curve)), `${id}: dựng lại ra đúng đường cũ (có seed)`);
    const curves = t.segs.filter((sg) => Math.abs(sg.curve) >= 4).length, rises = Math.max(...t.segs.map((sg) => sg.p1.world.y)) - Math.min(...t.segs.map((sg) => sg.p1.world.y));
    console.log(`  ${id}: ${t.segs.length - 260} lát, ${curves} lát cua ≥ 4, chênh cao ${(rises / 200).toFixed(0)} lát, ${t.traffic.length} xe cộ`);
  }
  ok(T.night.segs.filter((sg) => Math.abs(sg.curve) >= 4).length > T.coast.segs.filter((sg) => Math.abs(sg.curve) >= 4).length * 0.9, 'Phố đêm nhiều cua gắt');
  ok(Math.max(...T.pass.segs.map((x) => x.p1.world.y)) - Math.min(...T.pass.segs.map((x) => x.p1.world.y)) > (Math.max(...T.coast.segs.map((x) => x.p1.world.y)) - Math.min(...T.coast.segs.map((x) => x.p1.world.y))) * 1.5, 'Đèo sương dốc cao hơn Ven biển');
  ok(T.night.traffic.length > 30 && T.coast.traffic.length === 0 && T.pass.traffic.length === 0, 'chỉ Phố đêm có xe cộ thường');
  for (const id of ['night', 'pass']) { const r = drive(1, 31, T[id]); ok(!!r.results && r.results.every((x) => Number.isFinite(x.time)) && r.t > 110 && r.t < 320, `${id}: đua hết đường được, ${r.t.toFixed(0)} s, bot đều về đích`); }
  // xe cộ thường: tông đuôi ở > 60 % thì ngã, chậm thì nảy; xe đi nhanh hơn thì không tông
  { const nt = T.night; const car = nt.traffic[3];
    for (const sp of [0.9, car.speed + 0.12]) { const r = createRace({ track: nt, tier: 1, rnd: mulberry(5) }); r.phase = 'go'; const c = r.traffic[3]; const p = r.player; p.z = c.z - 450; p.x = c.x; p.speed = MAX_SPEED * sp; r.racers.slice(1).forEach((x, i) => { x.z = c.z + 200000 + i * 5000; x.speed = 0; });
      for (let i = 0; i < 240 && p.fallT === 0 && !r.events.some((e) => e.type === 'bump'); i++) step(r, sp > 0.6 ? { throttle: true } : {});
      ok(sp > 0.6 ? p.fallT > 0 : (p.fallT === 0 && r.events.some((e) => e.type === 'bump')), `tông xe cộ thường ở ${(sp * 100).toFixed(0)} % tốc độ: ${sp > 0.6 ? 'ngã' : 'nảy'}`); }
    const r2 = createRace({ track: nt, tier: 1, rnd: mulberry(5) }); r2.phase = 'go'; const c2 = r2.traffic[3], p2 = r2.player; p2.z = c2.z - 100; p2.x = c2.x; p2.speed = MAX_SPEED * 0.2; step(r2, {}); ok(p2.fallT === 0 && !r2.events.some((e) => e.type === 'bump'), 'đang chạy chậm hơn xe cộ thì không bị tông');
    const r3 = createRace({ track: nt, tier: 1, rnd: mulberry(5) }); const z0 = r3.traffic[3].z; r3.phase = 'go'; for (let i = 0; i < 60; i++) step(r3, {}); ok(r3.traffic[3].z > z0 + 0.25 * MAX_SPEED * 0.9 && nt.traffic[3].z === z0, 'xe cộ chạy cùng chiều và không làm đổi dữ liệu đường gốc'); }
  // lên hạng: top 3 ở mọi đường đã mở
  { const d2 = { tier: 1, top3: {} };
    let r = applyPodium(d2, 'coast', 4); ok(!r.up && d2.tier === 1 && r.need.join() === 'Ven biển', 'hạng 4 không tính top 3');
    r = applyPodium(d2, 'coast', 3); ok(r.up && d2.tier === 2 && r.opened.join() === 'Phố đêm', 'hạng 1: top 3 Ven biển → lên hạng 2, mở Phố đêm');
    r = applyPodium(d2, 'coast', 1); ok(!r.up && d2.tier === 2 && r.need.join() === 'Phố đêm', 'hạng 2: cần top 3 cả Ven biển lẫn Phố đêm (Ven biển cũ không đủ)');
    r = applyPodium(d2, 'night', 2); ok(r.up && d2.tier === 3 && r.opened.join() === 'Đèo sương', 'top 3 Phố đêm → lên hạng 3, mở Đèo sương');
    r = applyPodium(d2, 'pass', 1); ok(!r.up && d2.tier === 3 && r.need.length === 2, 'hạng 3: bục cũ ở hạng thấp hơn không tính (cần top 3 mới ở Ven biển, Phố đêm)');
    applyPodium(d2, 'coast', 1); applyPodium(d2, 'night', 1); ok(d2.tier === 4, 'đủ ba đường → hạng 4');
    for (const id of ['coast', 'night', 'pass']) applyPodium(d2, id, 1); ok(d2.tier === 5, 'hạng 5');
    for (const id of ['coast', 'night', 'pass']) r = applyPodium(d2, id, 1); ok(d2.tier === 5 && !r.up, 'hạng 5 là cao nhất');
    ok(TIERS.length === 5, '5 hạng'); }
  // lưu: các trường mới được làm sạch
  { const save = await import('../src/moto/save.js'); const mem = {}; globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } };
    mem['moto-save'] = JSON.stringify({ v: 1, owned: { bike: ['shark', 5, 'shark'], gear: 'x', weapon: { pipe: 99, chain: -3, selfie: 'a' } }, equipped: { bike: 'shark', helmet: 7, weapon: 'pipe' }, upgrades: { shark: { speed: 5, grip: -2, accel: 1 }, x: 'bad' }, top3: { coast: 3, night: 'z', pass: 9 }, track: 'night' });
    const dd = save.load(); ok(JSON.stringify(dd.owned.bike) === '["shark"]' && dd.owned.gear.length === 0 && !('weapon' in dd.owned), 'kho xe / đồ được làm sạch; kho vũ khí của bản cũ bị bỏ qua, không lỗi');
    ok(dd.equipped.bike === 'shark' && !('helmet' in dd.equipped) && !('weapon' in dd.equipped) && dd.upgrades.shark.speed === 2 && dd.upgrades.shark.grip === 0 && dd.upgrades.shark.accel === 1 && !('x' in dd.upgrades), 'đồ đang mặc và nâng cấp được kẹp 0..2; vũ khí đang mang của bản cũ bị bỏ');
    ok(dd.top3.coast === 3 && !('night' in dd.top3) && dd.top3.pass === 5 && dd.track === 'night', 'top3 / đường chọn được đọc và kẹp'); delete globalThis.localStorage; }
}

// 12. Độ dữ của bot theo hạng (người chơi giả lái đều giữa đường, không đánh)
{
  const measure = (tier, n) => { let h = 0, k = 0; for (let sd = 0; sd < n; sd++) { const r = createRace({ track, tier, rnd: mulberry(500 + sd) }), q = r.player; let g = 0; while (!r.results && g++ < 60 * 400) { const i = Math.floor(q.z / 200), sp = q.speed / MAX_SPEED; let cm = 0; for (let j = 0; j < 10; j++) cm = Math.max(cm, Math.abs(track.segs[i + j]?.curve ?? 0)); const lim = Math.min(0.62, 1.1 / (PHYS.centrifugal * Math.max(cm, 0.5))); step(r, { throttle: sp < lim, brake: sp > lim + 0.1, left: q.x > 0.05, right: q.x < -0.05 }); for (const e of r.events) { if (e.type === 'hit' && e.id === 0) h++; if (e.type === 'ko' && e.id === 0) k++; } r.events.length = 0; } } return [h / n, k / n]; };
  const m1 = measure(1, 12), m3 = measure(3, 12), m5 = measure(5, 12);
  console.log(`  người chơi giả giữa đường: hạng 1 trúng ${m1[0].toFixed(1)} đòn / hạ ${m1[1].toFixed(2)} · hạng 3 trúng ${m3[0].toFixed(1)} / hạ ${m3[1].toFixed(2)} · hạng 5 trúng ${m5[0].toFixed(1)} / hạ ${m5[1].toFixed(2)} (mỗi cuộc)`);
  ok(m1[0] >= 3 && m1[0] <= 7 && m1[1] < 0.3, 'hạng 1: trúng ~4–6 đòn mỗi cuộc, hầu như không bị hạ');
  ok(m3[0] >= 6.5 && m3[0] <= 13, 'hạng 3: trúng ~8–12 đòn');
  ok(m5[0] >= 10.5 && m5[0] <= 19 && m5[1] >= 0.3, 'hạng 5: trúng ~12–18 đòn, bị hạ nhiều hơn');
  ok(m1[0] < m3[0] && m3[0] < m5[0] * 1.05 && m1[1] <= m3[1] && m3[1] <= m5[1], 'độ dữ tăng theo hạng');
}

// 13. Đường ngoằn ngoèo (v2): kiểu đoạn mới, chevron báo cua, đoạn hẹp, vật lý vào cua, rào Đèo sương, độ khó theo đường
{
  const T3 = { coast: track, night: buildTrack('night'), pass: buildTrack('pass') };
  // chevron: mỗi cua (|cong| ≥ 3) có biển báo trước ≈ 100 lát; đỏ nếu cua gấp (≥ 5), vàng nếu vừa
  for (const [id, t] of Object.entries(T3)) {
    let starts = 0, withSign = 0, colorOk = 0;
    for (let i = 41; i < t.raceEnd - 20; i++) {
      if (Math.abs(t.segs[i].curve) < 3 || Math.abs(t.segs[i - 1].curve) >= 3) continue;
      starts++; let peak = 0, e = i; while (e < t.raceEnd && Math.abs(t.segs[e].curve) >= 2) { peak = Math.max(peak, Math.abs(t.segs[e].curve)); e++; }
      const near = []; for (const back of [104, 98]) for (const pr of t.segs[Math.max(8, i - back)].props) if (pr.kind === 'chev') near.push(pr);
      if (near.length >= 2) withSign++; if (near.length && near.some((pr) => (pr.variant >= 2) === (peak >= 5) && (pr.variant % 2 === 0) === (t.segs[i + 12].curve < 0))) colorOk++;
    }
    ok(starts > 10 && withSign >= starts - 2 && colorOk >= starts - 3, `${id}: ${withSign}/${starts} cua có chevron báo trước ~100 lát (~3 s), màu đúng mức cua (đỏ gấp / vàng vừa) ${colorOk}/${starts}`);
  }
  ok(T3.coast.narrow.length === 0 && T3.night.narrow.length === 2 && T3.pass.narrow.length === 4, 'đoạn hẹp: Ven biển 0 · Phố đêm 2 · Đèo sương 4');
  for (const id of ['night', 'pass']) { const t = T3[id]; const w = t.segs.filter((q) => q.narrow); ok(Math.min(...t.segs.map((q) => q.wd)) <= 0.701 && w.length >= 40 && t.segs.every((q) => Math.abs(q.wd - q.wd2) < 0.06), `${id}: mặt đường hẹp còn 70 % ở ${w.length} lát, thu hẹp / mở rộng dần (không nhảy cóc)`); }
  const hp = T3.pass.segs.filter((q) => Math.abs(q.curve) >= 7.5).length; ok(hp >= 60 && T3.coast.segs.every((q) => Math.abs(q.curve) < 7) && T3.night.segs.every((q) => Math.abs(q.curve) < 7), `cua tay áo (cong 8) chỉ có ở Đèo sương (${hp} lát)`);
  ok(T3.pass.rail && !T3.coast.rail && !T3.night.rail && T3.pass.segs.every((q) => q.rail), 'rào chắn vực chỉ có ở Đèo sương');
  ok(T3.pass.segs.filter((q) => q.props.length && q.props.some((pr) => pr.hit && Math.abs(pr.off) <= 0.86 && pr.kind !== 'lamp')).every((q) => q.props.every((pr) => !(pr.hit && Math.abs(pr.off) < 1 && (pr.kind === 'cone' || pr.kind === 'barrel') && Math.abs(pr.off) > 0.86 * q.wd + 1e-6))), 'vật cản trên đường không nằm ngoài mặt đường ở đoạn hẹp');
  // vật lý vào cua: tốc độ an toàn; nhanh hơn thì văng ra ngoài theo mức vượt
  ok(safeSpeed(5) > safeSpeed(6) && safeSpeed(6) > safeSpeed(8) && safeSpeed(8) < 0.5 && safeSpeed(1) === 1, `tốc độ an toàn giảm theo độ cong (cong 5 → ${safeSpeed(5).toFixed(2)}, 6 → ${safeSpeed(6).toFixed(2)}, 8 → ${safeSpeed(8).toFixed(2)})`);
  const curveAt = T3.pass.segs.find((q, i) => i > 800 && Math.abs(q.curve) >= 7.9 && Math.abs(T3.pass.segs[i + 6].curve) >= 7.9);
  const drift = (sp0, brake = false) => { const r = createRace({ track: T3.pass, tier: 1, rnd: mulberry(5) }); r.phase = 'go'; r.racers.slice(1).forEach((x, i) => { x.z = 900000 + i * 90000; x.speed = 0; }); const p = r.player; p.z = curveAt.index * 200; p.x = 0; p.speed = MAX_SPEED * sp0; for (let i = 0; i < 40; i++) step(r, { throttle: !brake, brake }); return Math.abs(p.x); };
  const safe8 = safeSpeed(8), dSafe = drift(safe8 * 0.9), dOver = drift(Math.min(1, safe8 * 1.6)), dBrake = drift(Math.min(1, safe8 * 1.6), true);
  ok(dOver > dSafe + 0.3 && dBrake < dOver, `cua tay áo: đúng tốc độ an toàn trôi ngang ${dSafe.toFixed(2)}, nhanh gấp 1,6 lần văng ${dOver.toFixed(2)}, phanh trong cua thì ít văng hơn (${dBrake.toFixed(2)})`);
  // ra mép / ra lề / đâm rào
  const edge = (x0, id = 'coast') => { const r = createRace({ track: T3[id], tier: 1, rnd: mulberry(5) }); r.phase = 'go'; r.racers.slice(1).forEach((x, i) => { x.z = 900000 + i * 90000; x.speed = 0; }); const p = r.player; p.z = 60000; p.x = x0; p.speed = MAX_SPEED * 0.8; const s0 = p.speed; for (let i = 0; i < 30; i++) step(r, { throttle: true }); return (s0 - p.speed) / s0; };
  const loseRoad = edge(0), loseEdge = edge(1.08), loseGrass = edge(1.4);
  ok(loseEdge > loseRoad + 0.03 && loseGrass > loseEdge * 1.5, `ra mép trượt và chậm (mất ${(loseEdge * 100).toFixed(0)} % tốc độ), ra lề chậm mạnh hơn (${(loseGrass * 100).toFixed(0)} %), trên đường không mất`);
  { const mk2 = (sp, x0) => { const r = createRace({ track: T3.pass, tier: 1, rnd: mulberry(5) }); r.phase = 'go'; r.racers.slice(1).forEach((x, i) => { x.z = 900000 + i * 90000; x.speed = 0; }); const p = r.player; p.z = 2000 * 200; p.x = x0; p.speed = MAX_SPEED * sp; step(r, {}); return { p, r }; };
    const a = mk2(0.7, -1.5); ok(a.p.fallT > 0 && a.r.events.some((e) => e.type === 'fall' && e.cause === 'rail'), 'đèo: lao qua lề trái đâm rào ở tốc độ cao thì té');
    const b = mk2(0.15, -1.5); ok(b.p.fallT === 0 && b.p.x > -1.5 && b.r.events.some((e) => e.type === 'bump'), 'đâm rào chậm thì chỉ bị hất lại');
    const c = (() => { const r = createRace({ track: T3.coast, tier: 1, rnd: mulberry(5) }); r.phase = 'go'; r.racers.slice(1).forEach((x, i) => { x.z = 900000 + i * 90000; x.speed = 0; }); const p = r.player; p.z = 2000 * 200; p.x = -1.5; p.speed = MAX_SPEED * 0.7; step(r, {}); return p.fallT; })(); ok(c === 0, 'Ven biển không có rào'); }
  // người lái đúng tốc độ an toàn qua được mọi cua; độ khó Ven biển < Phố đêm < Đèo sương (bot té trung bình / cuộc); bot giỏi nhất Đèo sương ≤ 1 lần
  const stat = {}; const N3 = 6;
  for (const [id, t] of Object.entries(T3)) {
    const falls = {}, cnt = {}; let off = 0, badFalls = 0, finished = 0;
    for (let sd = 0; sd < N3; sd++) {
      const race = createRace({ track: t, tier: 3, rnd: mulberry(900 + sd) }), pl = race.player; let g = 0;
      while (!race.results && g++ < 60 * 500) {
        const i = Math.floor(pl.z / 200), sp = pl.speed / MAX_SPEED; let cm = 0; for (let j = 0; j < 40; j++) cm = Math.max(cm, Math.abs(t.segs[i + j]?.curve ?? 0));
        const lim = safeSpeed(cm) * 0.95, sg = t.segs[i], hz = [];
        for (let k = 2; k < 3 + Math.round(sp * 34); k++) for (const pr of t.segs[i + k]?.props ?? []) if (pr.hit && !pr.knocked && Math.abs(pr.off) < sg.wd) hz.push(pr.off);
        for (const c of race.traffic) if (c.z > pl.z && c.z - pl.z < 3500) hz.push(c.x);
        let want = 0; if (hz.some((h) => Math.abs(h - pl.x) < 0.3)) { let bs = -1; for (const lane of [-0.8, -0.55, -0.3, 0, 0.3, 0.55, 0.8].map((l) => l * sg.wd)) { const sc = Math.min(1, ...hz.map((h) => Math.abs(h - lane))) - Math.abs(lane - pl.x) * 0.2; if (sc > bs) { bs = sc; want = lane; } } }
        step(race, { throttle: sp < lim, brake: sp > lim + 0.08, left: pl.x > want + 0.04, right: pl.x < want - 0.04 });
        if (Math.abs(pl.x) > sg.wd) off += 1 / 60; race.events.length = 0;
      }
      if (race.results) finished++;
      badFalls += (pl.stats.causes?.roadside || 0) + (pl.stats.causes?.rail || 0) + (pl.stats.causes?.spill || 0);
      for (const r of race.racers) if (!r.isPlayer) { falls[r.name] = (falls[r.name] || 0) + r.stats.falls; cnt[r.name] = (cnt[r.name] || 0) + 1; }
    }
    const per = Object.fromEntries(Object.entries(falls).map(([n, f]) => [n, f / cnt[n]])), mid = ['Long Bão', 'Đại Ca Hói', 'Ba Gai', 'Bà Tám Tốc Độ'].filter((n) => n in per).map((n) => per[n]);
    stat[id] = { off: off / N3, bad: badFalls, finished, per, avg: Object.values(per).reduce((a, b) => a + b, 0) / Object.values(per).length, best: Math.min(...Object.values(per)), mid: mid.reduce((a, b) => a + b, 0) / (mid.length || 1) };
  }
  console.log('  độ khó (bot té trung bình mỗi cuộc, hạng 3): ' + Object.entries(stat).map(([id, v]) => `${id} ${v.avg.toFixed(1)} (giỏi nhất ${v.best.toFixed(1)}, trung bình ${v.mid.toFixed(1)})`).join(' · '));
  ok(Object.values(stat).every((v) => v.finished === N3 && v.off < 2 && v.bad === 0), 'người lái giữ tốc độ an toàn qua được mọi cua của cả 3 đường: về đích, gần như không ra khỏi đường, không té vì cua / lề / rào');
  ok(stat.coast.avg < stat.night.avg && stat.night.avg < stat.pass.avg, `độ khó tăng dần: Ven biển ${stat.coast.avg.toFixed(2)} < Phố đêm ${stat.night.avg.toFixed(2)} < Đèo sương ${stat.pass.avg.toFixed(2)} lần té / bot / cuộc`);
  ok(stat.pass.best <= 1, `bot giỏi nhất chạy Đèo sương ≤ 1 lần té mỗi cuộc (${stat.pass.best.toFixed(2)})`);
  ok(stat.pass.mid >= 1 && stat.pass.mid <= 3, `bot trung bình chạy Đèo sương 1–3 lần té mỗi cuộc (${stat.pass.mid.toFixed(2)})`);
}

console.log(fail ? 'CÓ LỖI' : 'TẤT CẢ OK'); process.exit(fail ? 1 : 0);
