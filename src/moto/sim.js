// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Mô phỏng cuộc đua "Đua xe": xe người chơi, 7 bot, va chạm, ngã xe, xếp hạng. Không đụng DOM / âm thanh (game đọc race.events để phát tiếng),
// bước cố định STEP = 1/60 s nên cùng đầu vào luôn ra cùng kết quả (scripts/sim-moto.mjs dùng để kiểm).
import { SEG, MAX_SPEED, PHYS, STEP, TIERS, BOTS, RACERS, REWARDS, bikeMods } from './data.js';
import { newFighter, combatStep, botCombat, engage, revive } from './combat.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const segAt = (track, z) => track.segs[clamp(Math.floor(z / SEG), 0, track.segs.length - 1)];
// Tốc độ an toàn của một cua (so với tối đa): ở tốc độ này lực lái cân bằng lực cua đẩy ra ngoài, giữ được làn; nhanh hơn thì xe văng ra phía ngoài theo mức vượt.
export const safeSpeed = (curve, centrifugal = 1) => clamp(1 / (PHYS.centrifugal * centrifugal * Math.max(Math.abs(curve), 0.01)), 0.3, 1);
const KNOCK = new Set(['cone', 'barrel']); // trúng thì ngã / bị hất đi, không còn cản nữa

const BASE_MODS = { maxSpeed: 1, accel: 1, centrifugal: 1, steer: 1, wear: 1, dmg: 1 };
function makeRacer(id, name, color, slot, isPlayer, bot) {
  const row = slot >> 1, col = slot & 1;
  return {
    id, name, color, isPlayer, bot, slot, mods: BASE_MODS, look: null,
    // vạch xuất phát cách đầu đường 8 lát để camera (đứng sau xe) không lọt ra ngoài đường
    z: SEG * 3 * (3 - row) + SEG * 8, x: col ? 0.36 : -0.36, speed: 0,
    fallT: 0, fallAge: 0, fallDir: 1, invT: 0, bumpCd: 0, falls: 0, finishT: null, spill: 0, skid: 0,
    ...newFighter(), inCurve: false, ai: { xt: col ? 0.36 : -0.36, lookT: 0, ignore: new Set(), brakeT: 0, brakeIn: 8 + Math.random() * 12 },
    stats: { falls: 0, hits: 0, wear: 0 }, // wear: độ hỏng xe tích luỹ trong cuộc đua (tính tiền sửa)
  };
}

// Chọn 7 bot hợp hạng: bot có khoảng hạng [lo, hi] chứa tier; thiếu thì lấy thêm bot gần nhất.
export function pickBots(tier, rnd = Math.random) {
  const ok = BOTS.filter((b) => tier >= b.tiers[0] && tier <= b.tiers[1]);
  const rest = BOTS.filter((b) => !ok.includes(b)).sort((a, b) => Math.abs(a.tiers[0] - tier) - Math.abs(b.tiers[0] - tier));
  const pool = [...ok].sort(() => rnd() - 0.5);
  return [...pool, ...rest].slice(0, RACERS - 1);
}

// bike: chỉ số hiệu dụng của xe người chơi { speed, accel, grip, tough } (gốc + nâng cấp); look: { jacket, paint, gloves, helmet } màu đồ; armor: giảm máu mất của mũ (0..1).
export function createRace({ track, tier = 1, playerName = 'Bạn', playerColor = '#22c55e', rnd = Math.random, bike = null, look = null, armor = 0 }) {
  const bots = pickBots(tier, rnd);
  const slots = [...Array(RACERS).keys()];
  const pSlot = 4 + Math.floor(rnd() * 4); // người chơi xuất phát hàng sau để có người vượt
  const others = slots.filter((s) => s !== pSlot).sort(() => rnd() - 0.5);
  const racers = [makeRacer(0, playerName, playerColor, pSlot, true, null), ...bots.map((b, i) => makeRacer(i + 1, b.name, b.color, others[i], false, b))];
  for (const s of track.segs) for (const p of s.props) p.knocked = false; // dựng lại vật cản (đường dùng lại giữa các cuộc đua)
  if (bike) { const m = bikeMods(bike); racers[0].mods = { ...m, dmg: m.dmg * (1 - armor) }; } else if (armor) racers[0].mods = { ...BASE_MODS, dmg: 1 - armor };
  if (look) { racers[0].look = look; racers[0].color = look.jacket || playerColor; }
  const race = { track, tier, traffic: (track.traffic || []).map((t) => ({ ...t })), racers, player: racers[0], t: 0, phase: 'count', countT: 3, events: [], over: false, playerDone: false, results: null, rnd };
  for (const r of racers) { r.ai.brakeIn = 8 + rnd() * 12; r.ai2.atkT = 0.5 + rnd(); } // mọi số ngẫu nhiên của cuộc đua đi qua rnd (kiểm thử lặp lại được)
  return race;
}

export const rankOf = (race, r) => {
  let n = 1;
  for (const o of race.racers) {
    if (o === r) continue;
    const a = o.finishT != null, b = r.finishT != null;
    if (a && b ? o.finishT < r.finishT : a !== b ? a : o.z > r.z) n++;
  }
  return n;
};

function fall(race, r, dir, cause = 'prop') {
  if (r.fallT > 0) return;
  r.fallT = PHYS.fallSec; r.fallAge = 0; r.fallSpeed = r.speed / MAX_SPEED; r.fallDir = dir || (r.x >= 0 ? 1 : -1); r.stats.falls++;
  r.stats.wear += (REWARDS.wearFall + (r.pushT > 0 ? REWARDS.wearKicked : 0)) * r.mods.wear; // bị đá vào vật cản thì hỏng thêm
  (r.stats.causes ||= {})[cause] = (r.stats.causes[cause] || 0) + 1; // nguyên nhân ngã (đo độ khó): prop | traffic | rail | spill | roll
  race.events.push({ type: 'fall', id: r.id, speed: r.speed / MAX_SPEED, cause });
}

function hitProps(race, r, z0, z1) {
  if (r.invT > 0 || r.fallT > 0) return;
  const segs = race.track.segs;
  for (let i = Math.max(0, Math.floor(z0 / SEG)); i <= Math.floor(z1 / SEG) && i < segs.length; i++) {
    for (const p of segs[i].props) {
      if (!p.hit || p.knocked || Math.abs(r.x - p.off) >= (PHYS.bikeW + p.w) / 2 + 0.03) continue;
      const sp = r.speed / MAX_SPEED, dir = r.x >= p.off ? 1 : -1;
      if (KNOCK.has(p.kind)) p.knocked = true;
      if (sp > PHYS.crashPct) fall(race, r, dir, Math.abs(p.off) > segAt(race.track, r.z).wd ? 'roadside' : 'obstacle');
      else { r.speed = Math.min(r.speed, MAX_SPEED * 0.18); r.x += dir * 0.12; r.invT = 0.4; r.stats.wear += REWARDS.wearBump * r.mods.wear; race.events.push({ type: 'bump', id: r.id }); }
      return;
    }
  }
}

// Xe cộ thường (Phố đêm): xe sau tông vào đuôi xe chạy chậm thì ngã (nhanh hơn 60 % tốc độ tối đa) hoặc nảy ra.
function hitTraffic(race, r) {
  if (r.invT > 0 || r.fallT > 0 || !race.traffic.length) return;
  for (const c of race.traffic) {
    if (r.z < c.z - PHYS.bikeLen * 0.5 || r.z > c.z + c.len * 0.6 || Math.abs(r.x - c.x) >= (PHYS.bikeW + c.w) / 2 + 0.03) continue;
    const cs = c.speed * MAX_SPEED;
    if (r.speed <= cs) continue; // đang chạy chậm hơn xe cộ thì không tông
    const dir = r.x >= c.x ? 1 : -1;
    if (r.speed / MAX_SPEED > PHYS.crashPct) fall(race, r, dir, 'traffic');
    else { r.speed = Math.min(r.speed, cs * 0.8); r.x += dir * 0.15; r.invT = 0.4; r.stats.wear += REWARDS.wearBump * r.mods.wear; race.events.push({ type: 'bump', id: r.id }); }
    return;
  }
}

// Các mốc của chuỗi té (giây từ lúc ngã). Té thường: văng + lăn 0,5 · đứng dậy chạy tới xe 0,6 · dựng xe 0,4 · nhảy lên, rồ ga 0,5 = 2,0 s.
// Bị hạ vì hết máu: nằm thêm 1 s trước khi đứng dậy (tổng 3 s).
export function fallPhases(r) {
  const T1 = 0.5 + (r.ko ? 1 : 0), T2 = T1 + 0.6, T3 = T2 + 0.4;
  return { T1, T2, T3, T4: T3 + 0.5 };
}
// Người lái so với xe trong chuỗi té: dz (trước +), dx (ngang) và tư thế: roll | lie | stand | run | lift | mount; u = tiến độ trong tư thế (0..1).
export function riderOffset(r) {
  const a = r.fallAge, { T1, T2, T3, T4 } = fallPhases(r), side = r.fallDir || 1;
  const dzMax = clamp((r.fallSpeed ?? 0.5) * 3.2 * SEG, 0.7 * SEG, 3.2 * SEG), dxMax = side * 0.32;
  if (a < 0.5) { const u = a / 0.5, e = 1 - (1 - u) * (1 - u); return { dz: dzMax * e, dx: dxMax * e, pose: 'roll', u }; }
  if (a < T1) return { dz: dzMax, dx: dxMax, pose: 'lie', u: (a - 0.5) / Math.max(0.01, T1 - 0.5) };
  if (a < T2) { const u = (a - T1) / (T2 - T1), run = clamp((u - 0.25) / 0.75, 0, 1); return { dz: dzMax * (1 - run), dx: dxMax * (1 - run), pose: u < 0.25 ? 'stand' : 'run', u }; }
  if (a < T3) return { dz: 0, dx: 0, pose: 'lift', u: (a - T2) / (T3 - T2) };
  return { dz: 0, dx: 0, pose: 'mount', u: clamp((a - T3) / (T4 - T3), 0, 1) };
}

// Đèo sương có vực bên trái: rào chắn ở mép ngoài lề trái; đâm rào ở tốc độ > 30 % thì té, chậm hơn thì bị hất lại.
function hitRail(race, r) {
  if (!race.track.rail || r.invT > 0 || r.fallT > 0) return;
  const wd = segAt(race.track, r.z).wd;
  if (r.x >= -(wd + 0.22)) return;
  if (r.speed / MAX_SPEED > 0.3) fall(race, r, -1, 'rail');
  else { r.speed = Math.min(r.speed, MAX_SPEED * 0.12); r.x = -(wd + 0.2); r.invT = 0.4; r.stats.wear += REWARDS.wearBump * r.mods.wear; race.events.push({ type: 'bump', id: r.id }); }
}

function fallStep(race, r, dt) {
  const before = fallPhases(r), prev = r.fallAge;
  r.fallAge += dt; r.fallT -= dt;
  r.speed = Math.max(0, r.speed - MAX_SPEED * 1.3 * dt); // xe trượt rồi dừng
  r.z += r.speed * dt;
  const a = r.fallAge;
  if (prev < before.T1 && a >= before.T1) race.events.push({ type: 'fallphase', id: r.id, phase: 'getup' });
  if (prev < before.T2 && a >= before.T2) race.events.push({ type: 'fallphase', id: r.id, phase: 'lift' });
  if (prev < before.T3 && a >= before.T3) race.events.push({ type: 'fallphase', id: r.id, phase: 'rev' });
  if (r.fallT <= 0) { // lên xe xong: chạy tiếp từ tốc độ thấp, bất tử thêm 1 s (xe nháy sáng)
    r.fallT = 0; r.x = clamp(r.x, -0.8, 0.8); r.speed = MAX_SPEED * PHYS.restartSpeed; r.invT = PHYS.invAfterFall; revive(r);
    race.events.push({ type: 'remount', id: r.id });
  }
}

function botStep(race, r, dt) {
  const { track } = race, b = r.bot, ai = r.ai, segs = track.segs;
  const i0 = Math.floor(r.z / SEG), seg = segs[clamp(i0, 0, segs.length - 1)], sp = r.speed / MAX_SPEED;
  // ---- tốc độ mục tiêu: hạng × tính cách, kéo dây ±5 % theo khoảng cách tới người chơi, chậm khi vào cua ----
  let target = TIERS[race.tier - 1].pace * b.speed * MAX_SPEED;
  const gap = race.player.z - r.z;
  target *= 1 + clamp(gap / (60 * SEG), -1, 1) * 0.05;
  let curve = 0;
  const look = Math.round(14 + 26 * b.corner); // bot giỏi nhìn trước ~40 lát (đủ phanh trước cua tay áo), bot yếu chỉ ~15–25 lát nên dễ phanh trễ
  for (let k = 0; k < look; k++) curve = Math.max(curve, Math.abs(segs[clamp(i0 + 3 + k, 0, segs.length - 1)].curve));
  target = Math.min(target, MAX_SPEED * Math.min(1, safeSpeed(curve) * (0.78 + 0.26 * b.corner))); // bot giỏi (corner 1) vào cua đúng tốc độ an toàn, bot yếu chậm hơn
  const eng = race.playerDone ? null : engage(race, r); // bot hung hăng bám người chơi để đánh
  if (eng) target = Math.min(MAX_SPEED * 0.97, Math.max(MAX_SPEED * 0.3, eng.speed));
  if (b.brake) { ai.brakeIn -= dt; if (ai.brakeIn <= 0) { ai.brakeT = 1.1; ai.brakeIn = 9 + race.rnd() * 14; } }
  if (ai.brakeT > 0) { ai.brakeT -= dt; target = Math.min(target, MAX_SPEED * 0.3); }
  if (r.finishT != null) target = 0;
  if (target > r.speed) r.speed = Math.min(target, r.speed + PHYS.accel * 0.8 * (1 - 0.4 * sp) * dt);
  else r.speed = Math.max(target, r.speed - PHYS.brake * 0.55 * (0.7 + 0.3 * b.corner) * dt); // bot yếu phanh kém hơn
  r.speed = clamp(r.speed, 0, MAX_SPEED);
  // ---- vào cua gắt: bot hay ngã có thể quật ngã; vào cua nhanh hơn tốc độ an toàn thì văng ra rồi ngã ----
  if (Math.abs(seg.curve) >= 3.5) { if (!r.inCurve) { r.inCurve = true; if (race.rnd() < b.fall * 0.05 * (seg.curve / 5) ** 2 * (track.rollMul ?? 1) && r.finishT == null) fall(race, r, race.rnd() < 0.5 ? -1 : 1, 'roll'); } } else if (Math.abs(seg.curve) < 2) r.inCurve = false;
  if (Math.abs(seg.curve) >= 3 && r.finishT == null) {
    const over = sp / safeSpeed(seg.curve) - 1.02;
    if (over > 0) { r.spill += over * dt * 8; if (r.spill >= 1) { r.spill = 0; fall(race, r, seg.curve > 0 ? -1 : 1, 'spill'); } } else r.spill = Math.max(0, r.spill - dt * 0.5);
  } else r.spill = 0;
  // ---- né vật cản và xe chậm phía trước ----
  ai.lookT -= dt;
  if (ai.lookT <= 0) {
    ai.lookT = 0.12;
    const wn = segs[clamp(i0 + 6, 0, segs.length - 1)].wd; // đoạn hẹp phía trước: làn thu theo bề rộng đường
    const ahead = 6 + Math.round(sp * 36), hazards = [];
    for (let k = 2; k < ahead; k++) {
      const s = segs[i0 + k];
      if (!s) break;
      for (const p of s.props) {
        if (!p.hit || p.knocked || Math.abs(p.off) > seg.wd) continue;
        if (!ai.ignore.has(p) && !ai.seen?.has(p)) { (ai.seen ||= new Set()).add(p); if (race.rnd() > b.dodge) ai.ignore.add(p); } // quyết định một lần: né hay không kịp né
        if (!ai.ignore.has(p)) hazards.push(p.off);
      }
    }
    for (const o of race.racers) if (o !== r && o.fallT <= 0 && o.z > r.z && o.z - r.z < 7 * SEG && o.speed < r.speed + 800) hazards.push(o.x);
    for (const c of race.traffic) if (c.z > r.z - 2 * SEG && c.z - r.z < Math.max(8, ahead) * SEG) hazards.push(c.x); // xe cộ thường phía trước
    if (hazards.some((h) => Math.abs(h - ai.xt) < 0.34)) {
      let best = ai.xt, bestScore = -1;
      for (const lane of [-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78].map((l) => l * wn)) {
        const clear = Math.min(1, ...hazards.map((h) => Math.abs(h - lane)));
        const score = clear - Math.abs(lane - r.x) * 0.15;
        if (score > bestScore) { bestScore = score; best = lane; }
      }
      ai.xt = best;
    } else if (eng && !hazards.length) ai.xt = eng.x;
    else if (Math.abs(ai.xt) > 0.78 * wn) ai.xt = clamp(ai.xt, -0.78 * wn, 0.78 * wn);
  }
  r.x += clamp(ai.xt - r.x, -dt * 2 * Math.max(sp, 0.25) * 0.9, dt * 2 * Math.max(sp, 0.25) * 0.9);
  r.x = clamp(r.x, -0.95 * seg.wd, 0.95 * seg.wd);
}

function playerStep(race, r, input, dt) {
  const seg = segAt(race.track, r.z), sp = r.speed / MAX_SPEED;
  const dx = dt * 2 * sp;
  if (r.finishT != null) { r.speed = Math.max(0, r.speed - PHYS.brake * 0.5 * dt); return; }
  const md = r.mods, cap = MAX_SPEED * md.maxSpeed;
  r.x -= dx * sp * seg.curve * PHYS.centrifugal * md.centrifugal;
  const safe = safeSpeed(seg.curve, md.centrifugal), sp1 = r.speed / MAX_SPEED;
  const over = Math.abs(seg.curve) >= 2 ? Math.max(0, sp1 - safe) : 0;
  if (over > 0) r.x -= dx * over * seg.curve * 0.6;                          // vào cua nhanh hơn tốc độ an toàn: văng ra phía ngoài theo mức vượt
  r.skid = clamp(over / 0.2, 0, 1);                                          // (cho tiếng rít bánh / bụi)
  if (input.left) r.x -= dx * md.steer;
  if (input.right) r.x += dx * md.steer;
  if (input.throttle) r.speed += PHYS.accel * md.accel * (1 - 0.45 * sp / md.maxSpeed) * dt;
  else if (input.brake) r.speed -= PHYS.brake * dt;
  else r.speed -= PHYS.decel * dt;
  if (input.brake && input.throttle) r.speed -= PHYS.brake * 0.5 * dt;
  const ex = Math.abs(r.x) - seg.wd; // ra khỏi mặt đường (đường hẹp thì mép gần hơn): ra mép (≤ 0,15) trượt và chậm, ra lề chậm mạnh
  if (ex > 0) r.skid = Math.max(r.skid, 0.6);
  if (ex > 0 && r.speed > PHYS.offLimit) r.speed -= PHYS.offDecel * (ex < 0.15 ? 0.5 : 1) * dt;
  r.speed = clamp(r.speed, 0, cap);
  r.x = clamp(r.x, -2.2, 2.2);
}

function bumpRacers(race) {
  const rs = race.racers;
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i], b = rs[j];
    if (a.fallT > 0 || b.fallT > 0 || a.invT > 0 || b.invT > 0 || a.finishT != null || b.finishT != null) continue; // đang té / vừa dựng xe (bất tử): xe khác đi xuyên qua
    const front = a.z >= b.z ? a : b, rear = front === a ? b : a, dz = front.z - rear.z;
    if (dz >= PHYS.bikeLen || Math.abs(a.x - b.x) >= PHYS.bikeW * 1.5 || rear.bumpCd > 0) continue;
    rear.speed *= 0.7; rear.bumpCd = 0.6; rear.z = front.z - PHYS.bikeLen;
    const push = (rear.x >= front.x ? 1 : -1) * 0.07;
    rear.x += push; front.x -= push * 0.5;
    front.speed = Math.min(MAX_SPEED, front.speed + MAX_SPEED * 0.02);
    race.events.push({ type: 'bump', id: rear.id, player: rear.isPlayer || front.isPlayer });
  }
}

// Một bước mô phỏng (dt = STEP). input: { throttle, brake, left, right }.
export function step(race, input = {}, dt = STEP) {
  if (race.phase === 'count') { race.countT -= dt; if (race.countT <= 0) { race.phase = 'go'; race.events.push({ type: 'go' }); } return; }
  if (race.phase !== 'go') return;
  race.t += dt;
  const finishZ = race.track.finishZ;
  for (const r of race.racers) {
    r.invT = Math.max(0, r.invT - dt); r.bumpCd = Math.max(0, r.bumpCd - dt);
    combatStep(race, r, input, dt);
    if (!r.isPlayer && r.fallT <= 0 && r.finishT == null) botCombat(race, r, dt);
    const z0 = r.z;
    if (r.fallT > 0) fallStep(race, r, dt);
    else {
      if (r.isPlayer) playerStep(race, r, input, dt); else botStep(race, r, dt);
      r.z += r.speed * dt;
      hitProps(race, r, z0, r.z);
      hitTraffic(race, r);
      hitRail(race, r);
    }
    if (r.finishT == null && r.z >= finishZ) {
      r.finishT = race.t - (r.z - finishZ) / Math.max(1, r.speed);
      race.events.push({ type: 'finish', id: r.id });
      if (r.isPlayer) race.playerDone = true;
    }
  }
  for (const c of race.traffic) c.z += c.speed * MAX_SPEED * dt; // xe cộ thường chạy cùng chiều, chậm
  bumpRacers(race);
  if (race.playerDone && !race.results) settle(race);
}

// Người chơi đã về đích: chạy nhanh phần còn lại của bot (bước 1/30 s) tới khi hết người về hoặc quá 90 s, rồi chốt bảng kết quả.
function settle(race) {
  const copy = race.events; // sự kiện của phần chạy nhanh không phát tiếng
  race.events = [];
  const need = (r) => r.finishT == null;
  let guard = 0;
  while (race.racers.some(need) && guard++ < 90 * 30) {
    race.t += 1 / 30;
    for (const r of race.racers) {
      if (!need(r)) continue;
      r.invT = Math.max(0, r.invT - 1 / 30);
      const z0 = r.z;
      if (r.fallT > 0) fallStep(race, r, 1 / 30); else { botStep(race, r, 1 / 30); r.z += r.speed / 30; hitProps(race, r, z0, r.z); hitRail(race, r); }
      if (r.z >= race.track.finishZ) r.finishT = race.t - (r.z - race.track.finishZ) / Math.max(1, r.speed);
    }
  }
  race.events = copy;
  const order = [...race.racers].sort((a, b) => (a.finishT ?? 1e9) - (b.finishT ?? 1e9) || b.z - a.z);
  race.results = order.map((r, i) => ({ id: r.id, name: r.name, color: r.color, isPlayer: r.isPlayer, rank: i + 1, time: r.finishT, falls: r.stats.falls, wear: r.stats.wear, hits: r.combat.hits, kos: r.combat.kos }));
}

export const racePct = (race, r) => clamp(r.z / race.track.finishZ, 0, 1);
export const kmh = (r) => Math.round((r.speed / MAX_SPEED) * 180);
