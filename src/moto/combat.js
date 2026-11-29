// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đấm đá, máu người lái, bị hạ. Không đụng DOM / âm thanh: ghi sự kiện vào race.events.
// sim.js gọi combatStep(race, r, input, dt) cho từng tay đua mỗi bước; bot quyết định đánh trong botCombat.
import { COMBAT, SEG } from './data.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ev = (race, e) => race.events.push(e);
const ENGAGE_SEGS = 28, ENGAGE_MIN = 0.48, ENGAGE_STEP = 0.06; // bot hung hăng áp sát người chơi trong ~28 lát (≈ 30 m) phía trước và sau; ngưỡng aggro hạ dần theo hạng

export function newFighter() {
  return { hp: COMBAT.hp, atk: null, cd: { punch: 0, kick: 0 }, hitT: 99, pushV: 0, pushT: 0, ko: false, ai2: { atkT: 0.5 + Math.random(), threat: new Set() }, combat: { hits: 0, kos: 0, taken: 0 } };
}

// Mọi tay đua trong tầm đánh của a về phía dir (−1 trái, +1 phải), gần nhất trước. reach = tầm ngang theo bề rộng đường (0,30 đấm, 0,40 đá).
function targetsFor(race, a, dir, reach = COMBAT.kick.reach) {
  const out = [], lat = reach * 2;
  for (const o of race.racers) {
    if (o === a || o.fallT > 0) continue;
    const dz = Math.abs(o.z - a.z), dx = (o.x - a.x) * dir;
    if (dz <= COMBAT.reachLong && dx >= -0.08 && dx <= lat) out.push({ o, d: Math.abs(dx) + dz / (SEG * 8) });
  }
  return out.sort((p, q) => p.d - q.d).map((p) => p.o);
}
export function bestSide(race, a, reach = COMBAT.kick.reach) {
  const l = targetsFor(race, a, -1, reach)[0], r = targetsFor(race, a, 1, reach)[0];
  if (l && r) return Math.abs(a.x - l.x) < Math.abs(r.x - a.x) ? -1 : 1;
  return l ? -1 : r ? 1 : 0;
}
// Mục tiêu đang được nhắm của a: đối thủ gần nhất trong tầm đá (đánh luôn về phía đó), đánh dấu có trong tầm đấm / đá không; kèm các đối thủ sắp vào tầm (≤ 6 m).
export function aimOf(race, a) {
  const dir = bestSide(race, a), t = dir ? targetsFor(race, a, dir)[0] : null;
  const out = { id: -1, dir: 0, punch: false, kick: false, soon: [] };
  if (t) { const dx = Math.abs(t.x - a.x); out.id = t.id; out.dir = dir; out.kick = true; out.punch = dx <= COMBAT.punch.reach * 2; }
  for (const o of race.racers) {
    if (o === a || o.fallT > 0 || o.id === out.id) continue;
    if (Math.abs(o.z - a.z) <= COMBAT.soonLong && Math.abs(o.x - a.x) <= COMBAT.soonLat) out.soon.push(o.id);
  }
  return out;
}

// tele > 0: ra dấu trước khi đánh (bot) — đòn chạm sau tele + wind giây.
export function startAttack(race, a, type, dir = 0, tele = 0) {
  if (a.atk || a.cd[type] > 0 || a.fallT > 0 || race.phase !== 'go') return false;
  const spec = COMBAT[type];
  if (!dir) dir = bestSide(race, a, spec.reach) || (a.x > 0 ? -1 : 1);
  a.atk = { type, dir, t: 0, tele, wind: spec.wind + tele, total: spec.total + tele, done: false };
  a.cd[type] = spec.cd + tele;
  ev(race, { type: 'swing', id: a.id, kind: type, tele });
  return true;
}

function ko(race, v, by) {
  v.fallT = COMBAT.koT; v.fallAge = 0; v.fallSpeed = v.speed / 11000; v.ko = true; v.fallDir = v.x >= 0 ? 1 : -1; v.atk = null; v.hp = 0;
  by.combat.kos++;
  ev(race, { type: 'ko', id: v.id, by: by.id });
}

function resolveHit(race, a) {
  const atk = a.atk; atk.done = true;
  const v = targetsFor(race, a, atk.dir, COMBAT[atk.type].reach)[0];
  if (!v || v.invT > 0) { ev(race, { type: 'miss', id: a.id, kind: atk.type }); return; }
  const dmg = Math.max(1, Math.round(COMBAT[atk.type].dmg * (v.mods?.dmg ?? 1))); // xe chịu đòn tốt / mũ fullface giảm máu mất
  v.hp -= dmg; v.hitT = 0; v.combat.taken += dmg; a.combat.hits++;
  v.atk = v.atk && v.atk.t < v.atk.wind * 0.5 ? null : v.atk; // bị đánh trúng lúc mới vung thì mất đòn
  v.pushV = atk.dir * COMBAT[atk.type].push * 4; v.pushT = 0.25; // đấm: lệch lái nhẹ; đá: đẩy văng
  ev(race, { type: 'hit', id: v.id, by: a.id, dmg, kind: atk.type });
  if (v.hp <= 0) ko(race, v, a);
}

// Mỗi bước, mỗi tay đua: hồi máu, đếm giờ, cú đang vung. Người chơi: input.jPress / kPress (cạnh bấm).
export function combatStep(race, r, input, dt) {
  r.cd.punch = Math.max(0, r.cd.punch - dt); r.cd.kick = Math.max(0, r.cd.kick - dt); r.hitT += dt;
  if (r.fallT <= 0 && r.hp < COMBAT.hp && r.hitT > COMBAT.regenDelay) r.hp = Math.min(COMBAT.hp, r.hp + COMBAT.regen * dt);
  if (r.pushT > 0) { r.pushT -= dt; r.x += r.pushV * dt; }
  if (r.fallT > 0) return;
  if (r.isPlayer && race.phase === 'go' && !race.playerDone) {
    if (input.jPress) startAttack(race, r, 'punch');
    if (input.kPress) startAttack(race, r, 'kick');
  }
  if (r.atk) {
    r.atk.t += dt;
    if (!r.atk.done && r.atk.t >= r.atk.wind) resolveHit(race, r);
    if (r.atk && r.atk.t >= r.atk.total) r.atk = null;
  }
}

// Hồi sinh sau khi bị hạ (gọi khi hết giờ nằm): máu 60.
export function revive(r) { if (r.ko) { r.ko = false; r.hp = COMBAT.koHp; r.hitT = 0; } }

// Bot: nhìn quanh, quyết định đánh; chỉ gọi khi đang chạy bình thường.
export function botCombat(race, r, dt) {
  const b = r.bot, tier = race.tier, ai = r.ai2;
  const aggr = clamp(b.aggro * (0.55 + 0.1 * tier), 0, 1);
  ai.atkT -= dt;
  if (ai.atkT > 0 || r.atk) return;
  ai.atkT = (0.25 + race.rnd() * 0.45) * (1.3 - 0.12 * tier); // hạng cao: ra đòn dồn dập hơn (không tăng sát thương)
  const type = race.rnd() < 0.3 ? 'kick' : 'punch';
  if (r.cd[type] > 0) return;
  const side = bestSide(race, r, COMBAT[type].reach);
  if (!side) return;
  const t = targetsFor(race, r, side, COMBAT[type].reach)[0];
  const p = t.isPlayer ? 1 : 0.22;
  if (race.rnd() < aggr * p * 1.25) startAttack(race, r, type, side, COMBAT.tele); // ra dấu 0,25 s để người chơi kịp phanh / lái tránh
}

// Bot hung hăng bám sát người chơi (lái sang làn bên cạnh, chạy cùng tốc độ) để có cơ hội đánh.
export function engage(race, r) {
  const b = r.bot, p = race.player;
  if (b.aggro < ENGAGE_MIN - ENGAGE_STEP * (race.tier - 1) || p.fallT > 0 || r.finishT != null) return null; // hạng cao: nhiều bot hung hăng hơn
  const dz = p.z - r.z;
  if (Math.abs(dz) > ENGAGE_SEGS * SEG) return null;
  return { x: clamp(p.x + (r.x >= p.x ? 0.42 : -0.42), -0.8, 0.8), speed: p.speed * (1 + clamp(dz / (ENGAGE_SEGS * SEG), -1, 1) * 0.14) };
}
