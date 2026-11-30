// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Mô phỏng Rắn 2048: rắn là chuỗi khối giảm dần từ đầu, chỉ ăn được khối ≤ đầu, gộp dây chuyền, cắt đầu (đầu chạm thân rắn khác thì chết),
// rắn chết vỡ thành khối tự do. Không DOM / âm thanh (đọc world.events). Bước cố định 1/60 s; mọi số ngẫu nhiên qua world.rnd.
import { config, R, STEP, SPEED, BOOST_MUL, BOOST_MAX, BOOST_REFILL, TURN, FREE_TARGET, FREE_SPAWN_GAP, SHARD_TTL, FREE_MAX, RESPAWN, SHIELD, sizeOf, FREE_VALUES, START_BLOCKS, BOSS_BLOCKS, BOT_NAMES, MIN_SNAKES, roster, arenaLevel, HUNT_MULT, huntFloor, HUNT_M_EVERY, HUNT_MAX_LEVEL, HUNT_DOWN, HUNTERS_BY_LEVEL, STALKERS_BY_LEVEL, HUNT_MAX_BOTS, STALKER_NAME, STALKER_LEVEL_UP, STALKER_BLOCKS, STALKER_BONUS, STALKER_COOLDOWN } from './data.js';
import { think } from './bots.js';
import { hueOfName } from './hue.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => (Number.isFinite(a) ? a - 2 * Math.PI * Math.round(a / (2 * Math.PI)) : 0); // không vòng lặp: góc cực lớn (1e300 − 2π === 1e300) từng treo tab
export const mass = (s) => s.blocks.reduce((m, b) => m + b.v, 0);
export const headV = (s) => s.blocks[0].v;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

function spacing(blocks, i) { return (sizeOf(blocks[i].v) + sizeOf(blocks[i + 1].v)) / 2 * config.spacing; }
const targetD = (s) => { const out = [0]; for (let i = 0; i < s.blocks.length - 1; i++) out.push(out[i] + spacing(s.blocks, i)); return out; };

function makeSnake(world, { name, isPlayer = false, boss = false, level = 1, slot = -1 }) {
  const rnd = world.rnd;
  const s = {
    id: world.nextId++, name, isPlayer, human: isPlayer, owner: isPlayer ? name : null, boss, level, slot, hue: isPlayer ? hueOfName(name) : Math.floor(rnd() * 360), // human: do người thật lái (isPlayer: rắn của máy này, chỉ một)
    blocks: [], x: 0, y: 0, angle: 0, trail: [], pathS: 0, energy: BOOST_MAX, locked: false, boosting: false,
    alive: true, respawnT: 0, shield: SHIELD, kills: 0, maxMass: 0, maxBlock: 0, born: world.t, ai: { next: rnd() * 0.3, desired: 0, boost: false, wander: rnd() * 6.28, boostT: 0 },
    off: isPlayer ? 0 : level - world.level, // bot: lệch cấp so với cấp đấu trường lúc tạo (hồi sinh lấy lại theo cấp đấu trường hiện tại, relevel)
  };
  return s;
}

function place(world, s) { // đặt rắn ở chỗ an toàn (cách rắn khác và viền), quay vào giữa đấu trường
  const rnd = world.rnd; let best = null, bestScore = -1;
  for (let k = 0; k < 40; k++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (R - 14), x = Math.cos(a) * r, y = Math.sin(a) * r;
    let nearest = 99;
    for (const o of world.snakes) if (o !== s && o.alive) { nearest = Math.min(nearest, dist(x, y, o.x, o.y)); for (const b of o.blocks) nearest = Math.min(nearest, dist(x, y, b.x, b.y)); }
    if (nearest >= 14) { best = { x, y }; break; }
    if (nearest > bestScore) { bestScore = nearest; best = { x, y }; }
  }
  putAt(s, best.x, best.y, Math.atan2(-best.y, -best.x) + (rnd() - 0.5) * 0.8);
}
function putAt(s, x, y, angle) { // đặt đầu ở (x, y) quay hướng `angle`, trải sẵn vết thẳng phía sau
  s.x = x; s.y = y; s.angle = angle;
  s.trail = []; s.pathS = 0;
  const dx = -Math.cos(s.angle), dy = -Math.sin(s.angle); // trải sẵn vết phía sau để các khối có chỗ đứng
  for (let d = 40; d >= 0; d -= 0.12) s.trail.push({ x: s.x + dx * d, y: s.y + dy * d, s: -d });
  layout(s, 1);
  for (const b of s.blocks) { b.d = b.td; }
}

export function layout(s, dt) { // đặt từng khối theo đường đầu đã đi: khối i cách khối trước nửa tổng kích thước hai khối
  const tds = targetD(s), k = Math.min(1, dt * 9), tr = s.trail;
  let seg = tr.length - 1, cx = s.x, cy = s.y, cum = 0; // đi lùi dọc vết, bắt đầu từ đầu
  for (let i = 0; i < s.blocks.length; i++) {
    const b = s.blocks[i]; b.td = tds[i];
    b.d = b.d === undefined ? b.td : b.d + (b.td - b.d) * k; // trượt mượt khi chèn / gộp
    const want = b.d;
    let placed = false;
    while (seg >= 0) {
      const p = tr[seg], len = dist(cx, cy, p.x, p.y);
      if (cum + len >= want) { const t = len > 1e-9 ? (want - cum) / len : 0; b.x = cx + (p.x - cx) * t; b.y = cy + (p.y - cy) * t; placed = true; break; }
      cum += len; cx = p.x; cy = p.y; seg--;
    }
    if (!placed) { b.x = cx; b.y = cy; }
    b.pop = Math.max(0, (b.pop || 0) - STEP * 3); b.glow = Math.max(0, (b.glow || 0) - STEP * 2);
  }
  const maxD = tds[tds.length - 1] + 4; // cắt bớt vết thừa
  let acc = 0, qx = s.x, qy = s.y, drop = 0;
  for (let j = tr.length - 1; j >= 0; j--) { acc += dist(qx, qy, tr[j].x, tr[j].y); qx = tr[j].x; qy = tr[j].y; if (acc > maxD) { drop = j; break; } }
  if (drop > 80) tr.splice(0, drop - 40);
}

export const newBlock = (v) => ({ v, d: undefined, td: 0, x: 0, y: 0, pop: 0, glow: 0 });
// Thêm khối v (đã kiểm v ≤ đầu): chèn đúng chỗ (giảm dần), rồi gộp dây chuyền từ khối trái nhất có hai khối bằng nhau.
export function addBlock(world, s, v) {
  const idx = s.blocks.findIndex((b) => b.v < v);
  const nb = newBlock(v); nb.pop = 1;
  s.blocks.splice(idx < 0 ? s.blocks.length : idx, 0, nb);
  // vị trí hiển thị bắt đầu từ khối kề trước (mới ăn không nhảy ra khỏi đầu)
  const k = s.blocks.indexOf(nb); nb.d = s.blocks[Math.max(0, k - 1)].d ?? 0;
  world.events.push({ type: 'eat', id: s.id, v });
  let merged = 0;
  while (config.merge) {
    const i = s.blocks.findIndex((b, j) => j < s.blocks.length - 1 && b.v === s.blocks[j + 1].v);
    if (i < 0) break;
    const keep = s.blocks[i]; keep.v *= 2; keep.pop = 1; keep.glow = 1;
    s.blocks.splice(i + 1, 1); merged++;
    world.events.push({ type: 'merge', id: s.id, v: keep.v, head: i === 0 });
  }
  milestones(world, s); // mốc mừng: đầu 256 / 512 / 1024, đuôi 30 / 60 khối (mỗi mốc một lần mỗi lượt), xét trước khi gộp bớt đuôi
  if (!config.merge && s.blocks.length > config.maxLen) compact(world, s);
  const m = mass(s); s.maxMass = Math.max(s.maxMass, m); s.maxBlock = Math.max(s.maxBlock, s.blocks[0].v);
  return merged;
}

const HEAD_MARKS = [256, 512, 1024], TAIL_MARKS = [30, 60];
function milestones(world, s) {
  const got = s.marks || (s.marks = new Set());
  for (const v of HEAD_MARKS) if (s.blocks[0].v >= v && !got.has('h' + v)) { got.add('h' + v); world.events.push({ type: 'milestone', id: s.id, kind: 'head', v }); }
  for (const n of TAIL_MARKS) if (s.blocks.length >= n && !got.has('t' + n)) { got.add('t' + n); world.events.push({ type: 'milestone', id: s.id, kind: 'tail', v: n }); }
}

// Đuôi quá dài (> maxLen): gộp bớt từ cuối, mỗi lần gộp cả dãy khối bằng nhau ở cuối (vẫn luỹ thừa của 2, giảm dần, bảo toàn khối lượng).
function compact(world, s) {
  const b = s.blocks;
  while (b.length > config.maxLen - 8) {
    let i = b.length - 2;
    while (i >= 0 && b[i].v !== b[i + 1].v) i--;
    if (i < 0) break; // không còn hai khối bằng nhau (chỉ xảy ra với chuỗi rất ngắn)
    while (i > 0 && b[i - 1].v === b[i].v) i--; // lấy khối trái nhất của dãy bằng nhau: tổng ≤ khối kề trước
    b[i].v *= 2; b[i].pop = 1; b.splice(i + 1, 1);
  }
  world.events.push({ type: 'compact', id: s.id });
}

function randomFree(world) {
  const rnd = world.rnd; let u = rnd(), v = 2;
  for (const [val, c] of FREE_VALUES) if (u <= c) { v = val; break; }
  // cách mọi rắn ≥ 6; đuôi rắn dài làm đấu trường chật thì nới dần (3 rồi 1,5) để vẫn có khối mới
  for (const gap of [FREE_SPAWN_GAP, FREE_SPAWN_GAP / 2, FREE_SPAWN_GAP / 4]) for (let k = 0; k < 14; k++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (R - 3), x = Math.cos(a) * r, y = Math.sin(a) * r;
    let ok = true;
    for (const s of world.snakes) if (s.alive) { if (dist(x, y, s.x, s.y) < gap) { ok = false; break; } for (const b of s.blocks) if (dist(x, y, b.x, b.y) < gap) { ok = false; break; } if (!ok) break; }
    if (ok) return { id: world.nextId++, x, y, v, vx: 0, vy: 0, ttl: Infinity, shard: false, t: rnd() * 6 };
  }
  return null;
}

const usedNames = (world) => new Set(world.snakes.map((s) => s.name));
const pickName = (world, boss) => {
  const used = usedNames(world), pool = BOT_NAMES.filter((n) => !used.has(n));
  if (boss && !used.has('Hổ Chúa Giám Đốc')) return 'Hổ Chúa Giám Đốc';
  return pool.length ? pool[Math.floor(world.rnd() * pool.length)] : `${BOT_NAMES[Math.floor(world.rnd() * BOT_NAMES.length)]} ${world.snakes.length}`;
};
function spawnBlocks(s) { s.blocks = (s.boss ? BOSS_BLOCKS : START_BLOCKS).map((v) => newBlock(v)); s.maxMass = mass(s); s.maxBlock = s.blocks[0].v; }

export function createWorld({ level = 1, playerName = 'Bạn', rnd = Math.random, minSnakes = MIN_SNAKES }) {
  const world = { t: 0, snakes: [], free: [], rnd, events: [], nextId: 1, level, over: false, player: null, minSnakes, inputs: {}, hunt: { level: 0, targetId: 0, t: 0 } };
  const p = makeSnake(world, { name: playerName, isPlayer: true }); spawnBlocks(p); world.snakes.push(p); world.player = p; place(world, p);
  roster(level, Math.max(0, minSnakes - 1)).forEach((r, i) => {
    const s = makeSnake(world, { name: pickName(world, r.boss), boss: r.boss, level: r.level, slot: i });
    spawnBlocks(s); world.snakes.push(s); place(world, s);
  });
  for (let i = 0; i < FREE_TARGET; i++) { const f = randomFree(world); if (f) world.free.push(f); }
  return world;
}

// ---- Bàn nhiều người (chủ trận chạy): thêm / bớt người thật, bot lấp cho đủ minSnakes rắn ----
export const humans = (world) => world.snakes.filter((s) => s.human);
// Thêm một bot mới (cấp quanh L của đấu trường) cho đủ chỗ.
function addBot(world) {
  const L = world.level, rnd = world.rnd, c = (x) => Math.max(1, Math.min(10, x));
  const level = c(L + (rnd() < 0.2 ? 1 : rnd() < 0.3 ? -1 : 0));
  const s = makeSnake(world, { name: pickName(world, false), level, slot: world.snakes.length });
  spawnBlocks(s); world.snakes.push(s); place(world, s);
  world.events.push({ type: 'spawn', id: s.id }); // như Thợ Săn: keyframe thay tick kế tiếp (trước M3 mọi máy khách phải xin `need`)
  return s;
}
// Bớt bot khi có người vào: bot bị đánh dấu `retire` rời đi đúng lúc nó chết (không xoá bot đang sống); đã chết thì đi luôn.
function retireOne(world) {
  const bots = world.snakes.filter((s) => !s.human && !s.retire && !s.stalker);
  if (!bots.length) return;
  const dead = bots.find((s) => !s.alive);
  if (dead) { world.snakes.splice(world.snakes.indexOf(dead), 1); return; }
  const pick = bots.filter((s) => !s.boss).sort((a, b) => a.level - b.level)[0] || bots[0]; // bỏ bot yếu nhất trước, trùm ở lại sau cùng
  pick.retire = true;
}
// Đủ minSnakes: thiếu thì thêm bot, thừa (đang chờ bot cũ chết) thì bớt dần. Gọi sau mỗi lần có người vào / ra.
export function fillBots(world) {
  const live = () => world.snakes.filter((s) => !s.retire && !s.stalker).length; // Thợ Săn (bot săn mức 2–3) đến thêm, không tính vào đủ minSnakes
  while (live() < world.minSnakes) { const r = world.snakes.find((s) => s.retire && !s.stalker); if (r) { r.retire = false; continue; } addBot(world); }
  while (live() > world.minSnakes && world.snakes.some((s) => !s.human && !s.retire && !s.stalker)) retireOne(world);
}
// Người thật mới vào bàn: rắn ở chỗ an toàn, khiên 1,2 s. `best` (kỷ lục của người đó) có thể nâng cấp đấu trường (cấp theo người kỷ lục cao nhất ngồi bàn).
export function addHuman(world, name, { best = 0 } = {}) {
  const s = makeSnake(world, { name, isPlayer: false });
  s.human = true; s.owner = name; s.off = 0; s.hue = hueOfName(name); spawnBlocks(s); world.snakes.push(s); place(world, s);
  s.best = best || 0; relevel(world);
  fillBots(world);
  return s;
}
// Cấp đấu trường L theo KỶ LỤC CAO NHẤT của những người thật đang ở bàn (M3): người kỷ lục cao rời thì L hạ theo. Bot đang sống giữ cấp của mình;
// bot hồi sinh / bot mới lấy cấp theo L mới (giữ độ lệch so với L lúc nó được tạo: trùm L+2, L+1, L−1…). Không ai có kỷ lục thì giữ cấp lúc tạo bàn.
export function relevel(world) {
  const bests = humans(world).map((s) => s.best || 0);
  if (world.baseLevel === undefined) world.baseLevel = world.level;
  const top = Math.max(0, ...bests);
  world.level = top > 0 ? arenaLevel(top) : world.baseLevel;
  return world.level;
}
// Người rời bàn: rắn vỡ thành khối (như chết), rồi bỏ khỏi đấu trường; bot lấp chỗ.
export function removeHuman(world, id) {
  const s = world.snakes.find((q) => q.id === id);
  if (!s) return;
  if (s.alive) kill(world, s, null, 'left');
  world.snakes.splice(world.snakes.indexOf(s), 1);
  delete world.inputs[id];
  relevel(world);
  fillBots(world);
}
// Hồi sinh người thật sau khi chết (bấm Space): khối khởi đầu mới, chỗ an toàn, khiên.
export function reviveHuman(world, s) {
  const rnd = world.rnd;
  s.alive = true; s.shield = SHIELD; s.energy = BOOST_MAX; s.locked = false; s.boosting = false; s.kills = 0; s.born = world.t; s.marks = new Set(); s.maxMass = 0; s.maxBlock = 0;
  spawnBlocks(s); place(world, s);
  if (s.isPlayer) world.over = false;
}

export function kill(world, s, by, cause) {
  if (!s.alive) return;
  s.alive = false; s.deathT = world.t; s.respawnT = RESPAWN; s.corr = null; s.edgeT = 0; s.hitT = 0; s.immuneUntil = 0; s.pendDeath = null;
  world.events.push({ type: 'die', id: s.id, by: by ? by.id : null, cause, mass: mass(s), headV: headV(s), x: s.x, y: s.y, t: world.t, ...(by && by !== s ? { kx: by.x, ky: by.y, ka: by.angle } : {}) }); // t + vị trí kẻ giết lúc va chạm: máy khách cho kẻ giết chạy tới đúng chỗ rồi mới nổ (wire.js, A1 28/10)
  if (by && by !== s) by.kills++;
  const rnd = world.rnd;
  for (const b of s.blocks) { // vỡ: mọi khối thành khối tự do giữ nguyên số, văng nhẹ ra ngoài
    const a = rnd() * Math.PI * 2, sp = 2 + rnd() * 3;
    world.free.push({ id: world.nextId++, x: b.x, y: b.y, v: b.v, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: SHARD_TTL, shard: true, t: rnd() * 6, born: world.t });
  }
  if (s.stalker) { // ☠️ Thợ Săn chết: Thợ Săn mới chờ STALKER_COOLDOWN giây; bị một rắn hạ (không phải tự đâm viền) thì thưởng — vỡ thêm nhiều khối lớn
    if (by && by !== s) for (const v of STALKER_BONUS) { const a = rnd() * Math.PI * 2, r = rnd() * 3, sp = 2 + rnd() * 4; world.free.push({ id: world.nextId++, x: clamp(s.x + Math.cos(a) * r, -R + 2, R - 2), y: clamp(s.y + Math.sin(a) * r, -R + 2, R - 2), v, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: SHARD_TTL, shard: true, t: rnd() * 6, born: world.t }); }
    if (world.hunt) world.hunt.stalkerAt = world.t + STALKER_COOLDOWN;
    if (by && by !== s) world.events.push({ type: 'stalkerDown', id: s.id, by: by.id, x: s.x, y: s.y });
  }
  if (world.free.length > FREE_MAX) { world.free.sort((p, q) => (q.shard ? 1 : 0) - (p.shard ? 1 : 0) || p.ttl - q.ttl); world.free.length = FREE_MAX; }
  if (s.isPlayer) world.over = true;
}

function respawn(world, s) {
  const rnd = world.rnd;
  s.name = pickName(world, s.boss); s.alive = true; s.shield = SHIELD; s.energy = BOOST_MAX; s.locked = false; s.boosting = false; s.kills = 0; s.born = world.t; s.marks = new Set(); s.hue = Math.floor(rnd() * 360);
  s.ai = { next: rnd() * 0.3, desired: 0, boost: false, wander: rnd() * 6.28, boostT: 0 };
  if (Number.isFinite(s.off)) s.level = clamp(world.level + s.off, 1, 10); // cấp theo người kỷ lục cao nhất đang ở bàn
  spawnBlocks(s); place(world, s);
}

// Di chuyển ĐẦU một rắn trong dt: lái (turn ±1 hoặc quay dần về góc want), tăng tốc (thanh 2 s, hồi đầy sau 6 s), đi tới; cập nhật `omega` (tốc độ quay, làm mượt).
// Chạy được trên đối tượng chỉ có { x, y, angle, energy, locked } (máy khách dùng làm "bóng" của chủ trận để biết khi nào cần báo lại, net.js).
export function moveHead(s, want, boost, turn, dt) {
  const a0 = s.angle;
  if (turn) s.angle = wrap(s.angle + turn * TURN * dt);
  else if (want != null) { const d = wrap(want - s.angle); s.angle = wrap(s.angle + clamp(d, -TURN * dt, TURN * dt)); }
  s.omega = (s.omega || 0) * 0.6 + (wrap(s.angle - a0) / dt) * 0.4;
  // tăng tốc: thanh 2 s, hồi đầy sau 6 s; cạn thì chờ tới khi có 0,4 s
  if (s.locked && s.energy >= 0.4) s.locked = false;
  s.boosting = boost && !s.locked && s.energy > 0;
  if (s.boosting) { s.energy = Math.max(0, s.energy - dt); if (s.energy <= 0) s.locked = true; } else s.energy = Math.min(BOOST_MAX, s.energy + dt * (BOOST_MAX / BOOST_REFILL));
  const mv = SPEED * (s.boosting ? BOOST_MUL : 1) * dt;
  s.x += Math.cos(s.angle) * mv; s.y += Math.sin(s.angle) * mv;
  if (s.corr) { // kéo mượt về vị trí máy khách báo; không bao giờ kéo ngược hướng đầu quá 70 % bước đi (bản sao đi nhanh hơn thật thì chậm lại, không giật lùi)
    const c = s.corr; let k = Math.min(c.left, dt / (c.dur || 0.2));
    const proj = (c.dx * Math.cos(s.angle) + c.dy * Math.sin(s.angle)) * k;
    if (proj < -0.7 * mv) k *= (-0.7 * mv) / proj;
    s.x += c.dx * k; s.y += c.dy * k; c.left -= k; if (c.left <= 1e-6) s.corr = null;
  } // kéo về vị trí máy khách báo (net.js onCtl), trong 0,2 s
}
// Di chuyển cả rắn: đầu (moveHead), nối vết, xếp khối. Dùng chung cho mô phỏng chủ trận và cho rắn của mình ở máy khách (dự đoán, wire.js).
export function moveSnake(s, want, boost, turn, dt) {
  moveHead(s, want, boost, turn, dt);
  const last = s.trail[s.trail.length - 1];
  if (dist(s.x, s.y, last.x, last.y) >= 0.12) { s.pathS += dist(s.x, s.y, last.x, last.y); s.trail.push({ x: s.x, y: s.y, s: s.pathS }); }
  layout(s, dt);
}

// Sinh ☠️ Thợ Săn ở mép đấu trường phía XA mục tiêu (không sinh sát người), quay vào giữa đấu trường.
function spawnStalker(world, target) {
  const rnd = world.rnd, n = world.snakes.filter((s) => s.stalker).length;
  const s = makeSnake(world, { name: n && world.snakes.some((q) => q.name === STALKER_NAME) ? `${STALKER_NAME} 2` : STALKER_NAME, boss: true, level: clamp(world.level + STALKER_LEVEL_UP, 1, 10), slot: world.snakes.length });
  s.stalker = true; s.off = STALKER_LEVEL_UP; s.hue = 0;
  s.blocks = STALKER_BLOCKS.map((v) => newBlock(v)); s.maxMass = mass(s); s.maxBlock = s.blocks[0].v;
  const away = Math.atan2(-target.y, -target.x); let best = null, bestD = -1;
  for (let k = 0; k < 9; k++) { // quanh hướng đối diện mục tiêu, chọn chỗ xa rắn khác nhất
    const a = away + (k - 4) * 0.25, x = Math.cos(a) * (R - 9), y = Math.sin(a) * (R - 9);
    let d = 99; for (const o of world.snakes) if (o.alive) d = Math.min(d, Math.hypot(o.x - x, o.y - y));
    if (d > bestD) { bestD = d; best = { x, y }; }
  }
  world.snakes.push(s); putAt(s, best.x, best.y, Math.atan2(-best.y, -best.x));
  world.events.push({ type: 'spawn', id: s.id }); // net.js: tin kế tiếp của chủ trận là keyframe (máy khác chưa biết rắn này) — thay cho một tick, không thêm tin
  return s;
}

// ---- Bot săn người dẫn đầu (/10/2026): mục tiêu là NGƯỜI THẬT có điểm (khối lượng) cao nhất; mức săn theo điểm đó (HUNT_AT), hạ mức có trễ ×0,8
// bot đang dẫn đầu không bị săn. Mức 1: 2 bot cấp cao nhất chuyển sang săn (bots.js: chạy cắt ngang trước đầu mục tiêu khi thấy trong tầm nhìn). Không đổi tốc độ / chỉ số bot.
// Chủ trận chạy; máy khác chỉ nhận cờ s.hunting (1 bit mỗi rắn trong tick) và world.hunt = { level, targetId }. Kiểm tra mỗi 0,5 s.
export function updateHunt(world, dt) {
  const h = world.hunt || (world.hunt = { level: 0, targetId: 0, t: 0 });
  h.t += dt; if (h.t < 0.5) return; h.t = 0;
  let tgt = null;
  for (const s of world.snakes) if (s.human && s.alive && !s.retire) { const m = mass(s); if (!tgt || m > tgt.m) tgt = { s, m }; }
  // M = điểm trung vị các rắn đang sống (người + bot), tính lại mỗi HUNT_M_EVERY giây; ngưỡng mức k = max(sàn, HUNT_MULT[k−1] × M)
  if (h.M === undefined || world.t - (h.mT ?? -99) >= HUNT_M_EVERY) { const ms = world.snakes.filter((s) => s.alive && !s.retire).map(mass).sort((a, b) => a - b); h.M = ms.length ? (ms.length % 2 ? ms[(ms.length - 1) / 2] : (ms[ms.length / 2 - 1] + ms[ms.length / 2]) / 2) : 0; h.mT = world.t; }
  const thr = (k) => Math.max(huntFloor(k), HUNT_MULT[k - 1] * h.M); // sàn 400 / 600 / 900 theo mức
  let level = tgt ? h.level : 0;
  if (tgt) { while (level < 3 && tgt.m >= thr(level + 1)) level++; while (level > 0 && tgt.m < thr(level) * HUNT_DOWN) level--; }
  level = Math.min(level, HUNT_MAX_LEVEL);
  const targetId = level > 0 ? tgt.s.id : 0, up = level > h.level || (level > 0 && targetId !== h.targetId && h.level > 0);
  h.level = level; h.targetId = targetId;
  // bot thường chuyển sang săn (2 / 3 / 4 bot cấp cao nhất theo mức); Thợ Săn không tính ở đây
  const want = HUNTERS_BY_LEVEL[level] || 0, bots = world.snakes.filter((s) => !s.human && !s.retire && !s.stalker);
  let cur = bots.filter((s) => s.hunting);
  for (const s of cur.slice(want)) s.hunting = false; // thừa (mức hạ): thôi săn, đi lượm số
  cur = cur.slice(0, want);
  if (cur.length < want) for (const s of bots.filter((b) => !b.hunting && b.alive).sort((a, b) => b.level - a.level || mass(b) - mass(a)).slice(0, want - cur.length)) s.hunting = true;
  if (level === 0) for (const s of bots) s.hunting = false;
  // ☠️ Thợ Săn (mức 2: 1 con, mức 3: 2 con): bot trùm cấp L+3 sinh ở mép đấu trường phía xa mục tiêu; hạ mức thì nó thôi săn và đi lượm số như bot thường,
  // chết thì rời bàn (không hồi sinh). Một con bị hạ: STALKER_COOLDOWN giây sau mới có con mới. Mỗi lần kiểm sinh tối đa một con.
  const wantSt = STALKERS_BY_LEVEL[level] || 0, stalkers = world.snakes.filter((s) => s.stalker && s.alive);
  stalkers.forEach((s, i) => { s.hunting = i < wantSt; });
  if (stalkers.length < wantSt && tgt && world.t >= (h.stalkerAt || 0)) { const s = spawnStalker(world, tgt.s); s.hunting = true; }
  // tối đa HUNT_MAX_BOTS bot săn cùng lúc
  const hunters = world.snakes.filter((s) => s.hunting && s.alive);
  for (const s of hunters.slice(HUNT_MAX_BOTS)) s.hunting = false;
  // mức 3 · vây nhẹ: đúng 2 bot săn gần mục tiêu nhất phối hợp — một chặn trước đầu ('cut'), một chạy song song chặn MỘT bên ('flank', bên nó đang đứng);
  // bên kia và phía sau luôn để trống (luôn chừa lối thoát). Các bot săn khác vẫn chặn trước đầu như mức 1.
  for (const s of world.snakes) if (!s.hunting || level < 3) { s.huntRole = null; s.huntSide = 0; }
  if (level >= 3 && tgt) {
    const t = tgt.s, near = hunters.filter((s) => s.hunting).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y));
    for (const s of near) if (s.huntRole) s.huntRole = null;
    if (near[0]) near[0].huntRole = 'cut';
    if (near[1]) { const f = near[1], side = Math.sign(Math.cos(t.angle) * (f.y - t.y) - Math.sin(t.angle) * (f.x - t.x)) || 1; f.huntRole = 'flank'; f.huntSide = f.huntSide || side; }
  }
  if (up && tgt) world.events.push({ type: 'hunt', level, targetId, name: tgt.s.name });
}

// Viền ở bàn nhiều người: đầu ra ngoài viền > EDGE_OUT đơn vị liên tục EDGE_HOLD_S (2 tick mạng 3 Hz liên tiếp) mới chết; máy khách vẽ dải mờ 1 đơn vị (render.js).
export const EDGE_OUT = 1, EDGE_HOLD_S = 1 / 3;
// Va chạm với rắn NGƯỜI ở bàn nhiều người: rắn người chỉ chết khi đầu chạm (đầu / thân rắn khác, người hay bot) liên tục HIT_HOLD_S
// (2 tick mạng liên tiếp, như viền). Bot bị cắt vẫn chết ngay (1 tick). Một người: không áp dụng.
export const HIT_HOLD_S = 1 / 3;
export const immune = (world, s) => s.human && s.immuneUntil > world.t; // cửa sổ miễn va chạm (b2): không chết, không cắt, không ăn

// input của người chơi: { target: góc đích (rad) | null, turn: −1 | 0 | 1, boost }
export function step(world, input = {}, dt = STEP) {
  world.t += dt; updateHunt(world, dt); // người chơi chết thì thế giới vẫn chạy (bot) để cảnh không đứng hình
  const alive = world.snakes.filter((s) => s.alive);
  for (const s of world.snakes.slice()) {
    if (!s.alive) { if (!s.human) { s.respawnT -= dt; if (s.respawnT <= 0) { if (s.retire || s.stalker) { world.snakes.splice(world.snakes.indexOf(s), 1); } else respawn(world, s); } } continue; } // Thợ Săn chết thì đi luôn
    s.shield = Math.max(0, s.shield - dt);
    let want = null, boost = false, turn = 0;
    if (s.human) { const inp = s === world.player ? input : world.inputs[s.id] || {}; if (inp.turn) turn = inp.turn; else if (inp.target != null) want = inp.target; boost = !!inp.boost; }
    else { const c = think(world, s, dt); want = c.angle; boost = c.boost; }
    moveSnake(s, want, boost, turn, dt);
  }
  // ---- va chạm: gom người chết rồi áp dụng cùng lúc (đầu bằng đầu thì cả hai chết) ----
  // Bàn nhiều người (world.edgeGrace, net.js): rắn người vừa bị chủ bàn kéo lệch (s.immuneUntil, net.js onCtl) được miễn va chạm một lúc — trong lúc đó
  // nó cũng không cắt được ai và không ăn số (b2). Viền: chết khi đầu ra ngoài viền > EDGE_OUT liên tục EDGE_HOLD_S (2 tick mạng liên tiếp).
  const dying = new Map(), grace = !!world.edgeGrace;
  for (const s of alive) if (s.pendDeath && world.t >= s.pendDeath.until - 1e-9) { // hết giờ hoãn mà không có tin sửa: chết như chủ bàn đã thấy
    const p = s.pendDeath; s.pendDeath = null; s.immuneUntil = 0; kill(world, s, p.by && world.snakes.includes(p.by) ? p.by : null, p.cause);
    const e = world.events[world.events.length - 1]; if (e?.type === 'die' && e.id === s.id) { e.x = p.x; e.y = p.y; if (p.kx != null) { e.kx = p.kx; e.ky = p.ky; e.ka = p.ka; } }
  }
  const mark = (s, by, cause) => { if (!dying.has(s) && s.shield <= 0) dying.set(s, { by, cause }); };
  for (const a of alive) {
    if (!a.alive) continue;
    if (a.remote) { a.hitT = 0; a.edgeT = 0; continue; } // 28/10: rắn của người chơi khác (máy họ chạy thật) KHÔNG chết theo bản sao ở chủ bàn: máy họ tự quyết và báo (net.js onCtl `z`); bản sao chỉ là mục tiêu cho bot
    const ra = sizeOf(headV(a)) / 2 * 0.95, out = Math.hypot(a.x, a.y) + ra - R;
    if (grace) { if (out > EDGE_OUT) { a.edgeT = (a.edgeT ?? 0) + dt; } else a.edgeT = 0; }
    if (immune(world, a)) { a.hitT = 0; continue; }
    if (grace ? a.edgeT >= EDGE_HOLD_S - 1e-9 : out >= 0) { mark(a, null, 'edge'); continue; }
    const hold = grace && a.human; let hit = null; // hit: { by, cause } lần chạm đầu tiên tick này
    for (const b of alive) {
      if (a === b || !b.alive || immune(world, b)) continue;
      const rb = sizeOf(headV(b)) / 2 * 0.95;
      if (dist(a.x, a.y, b.x, b.y) < ra + rb) { // đầu chạm đầu
        const va = headV(a), vb = headV(b);
        if (va <= vb) { hit = { by: b, cause: 'head' }; break; }
        continue;
      }
      for (let j = 1; j < b.blocks.length; j++) { const bl = b.blocks[j]; if (dist(a.x, a.y, bl.x, bl.y) < ra + sizeOf(bl.v) / 2 * 0.9) { hit = { by: b, cause: 'body' }; break; } }
      if (hit) break;
    }
    if (!hit || a.shield > 0) { a.hitT = 0; continue; }
    if (hold) { a.hitT = (a.hitT ?? 0) + dt; if (a.hitT < HIT_HOLD_S - 1e-9) continue; }
    mark(a, hit.by, hit.cause);
  }
  for (const [s, { by, cause }] of dying) {
    if (grace && s.deferS > 0) { // hoãn chết (thử nghiệm, NET.deferDeath): chờ tin điều khiển của người đó tối đa deferS; trong lúc chờ như cửa sổ miễn va chạm
      s.pendDeath = { until: world.t + s.deferS, by, cause, x: s.x, y: s.y, ...(by && by !== s ? { kx: by.x, ky: by.y, ka: by.angle } : {}) };
      s.immuneUntil = Math.max(s.immuneUntil || 0, s.pendDeath.until); continue;
    }
    kill(world, s, by, cause);
  }
  // ---- ăn khối tự do (chỉ khối ≤ đầu) ----
  for (const s of world.snakes) {
    if (!s.alive || immune(world, s) || s.remote) continue; // người chơi khác ăn qua tin xin ăn (net.js onCtl), không theo bản sao
    const hv = headV(s), r = sizeOf(hv) / 2 * 0.95;
    for (let i = world.free.length - 1; i >= 0; i--) {
      const f = world.free[i];
      if (f.v > hv * config.eatMul || dist(s.x, s.y, f.x, f.y) >= r + sizeOf(f.v) / 2) continue;
      world.free.splice(i, 1); (world.gone ||= []).push([f.id, f.v, world.t, f.x, f.y]); addBlock(world, s, f.v);
      if (s.blocks[0].v > hv) break; // đầu vừa lớn lên: dừng để vòng sau tính lại bán kính / giá trị
    }
  }
  if (world.gone?.length) { while (world.gone.length && world.gone[0][2] < world.t - 4) world.gone.shift(); } // khối vừa bị ăn ở chủ bàn (4 s): người đến muộn do trễ mạng vẫn được tính (net.js onCtl)
  // ---- khối tự do: trôi / hết hạn / sinh bù ----
  let normal = 0;
  for (let i = world.free.length - 1; i >= 0; i--) {
    const f = world.free[i];
    if (f.vx || f.vy) { f.x += f.vx * dt; f.y += f.vy * dt; const k = Math.exp(-4 * dt); f.vx *= k; f.vy *= k; if (Math.abs(f.vx) + Math.abs(f.vy) < 0.05) f.vx = f.vy = 0; const d = Math.hypot(f.x, f.y); if (d > R - 1) { f.x *= (R - 1) / d; f.y *= (R - 1) / d; } }
    if (f.shard) { f.ttl -= dt; if (f.ttl <= 0) { world.free.splice(i, 1); continue; } } else normal++;
  }
  for (let k = 0; normal < FREE_TARGET && k < 4; k++) { const f = randomFree(world); if (!f) break; world.free.push(f); normal++; }
  for (const s of world.snakes) if (s.alive) s.maxMass = Math.max(s.maxMass, mass(s));
}

export function leaderboard(world, n = 5) {
  const rows = world.snakes.filter((s) => s.alive && !s.retire).map((s) => ({ id: s.id, name: s.name, mass: mass(s), me: s.isPlayer, boss: s.boss, human: !!s.human, hunted: !!world.hunt?.level && world.hunt.targetId === s.id })).sort((a, b) => b.mass - a.mass);
  const top = rows.slice(0, n);
  const me = rows.findIndex((r) => r.me);
  if (me >= n) top.push({ ...rows[me], rank: me + 1 });
  return { top, rank: me < 0 ? null : me + 1, total: rows.length };
}
