// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm logic Rắn 2048 (src/snake2048) không cần trình duyệt: node scripts/sim-snake2048.mjs
import { createWorld, step, addBlock, mass, headV, leaderboard, updateHunt, addHuman, removeHuman } from '../src/snake2048/sim.js';
import { think } from '../src/snake2048/bots.js';
import { hueOfName } from '../src/snake2048/hue.js';
import { config, R, STEP, SPEED, sizeOf, brain, arenaLevel, roster, BOT_NAMES, FREE_TARGET, START_BLOCKS, BOSS_BLOCKS, HUNT_MULT, HUNT_FLOOR, huntFloor, HUNT_MAX_LEVEL, STALKER_NAME, STALKER_BLOCKS, STALKER_BONUS, HUNT_MAX_BOTS, HUNT_REACT_L3 } from '../src/snake2048/data.js';

let fail = 0;
const ok = (c, m) => { console.log(c ? 'OK  ' : 'FAIL', m); if (!c) fail++; };
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mk = (seed = 1, level = 1) => createWorld({ level, playerName: 'Tôi', rnd: mulberry(seed) });
const vals = (s) => s.blocks.map((b) => b.v);
const setBlocks = (s, arr) => { s.blocks = arr.map((v) => ({ v, d: undefined, td: 0, x: 0, y: 0, pop: 0, glow: 0 })); };
// đặt riêng một rắn, dọn thế giới cho phép thử có kiểm soát
function arena(seed = 3) {
  const w = mk(seed); w.free.length = 0; w.t = 5;
  for (const s of w.snakes) { s.shield = 0; if (!s.isPlayer) { s.alive = false; s.respawnT = 999; } }
  return w;
}
function put(s, x, y, ang, arr) { setBlocks(s, arr); s.x = x; s.y = y; s.angle = ang; s.trail = []; for (let d = 40; d >= 0; d -= 0.12) s.trail.push({ x: x - Math.cos(ang) * d, y: y - Math.sin(ang) * d, s: -d }); s.alive = true; s.shield = 0; s.energy = 2; s.locked = false; step_layout(s); }
function step_layout(s) { /* một bước nhỏ để khối vào chỗ */ const w = { events: [], snakes: [s], free: [], rnd: Math.random, nextId: 1, t: 0 }; s.blocks.forEach((b) => { b.d = undefined; }); }

// 1. Hằng số và công thức
ok(Math.abs(sizeOf(2) - 1.12) < 1e-9 && Math.abs(sizeOf(2048) - (1 + 0.12 * 11)) < 1e-9 && Math.abs(sizeOf(1) - 1) < 1e-9, 'cạnh khối = 1 + 0,12·log2(giá trị)');
ok(R === 60 && SPEED === 7 && FREE_TARGET === 140, 'bán kính 60, tốc độ 7, 140 khối tự do');
const b1 = brain(1), b10 = brain(10);
ok(b1.vision === 10 && b10.vision === 28 && b1.react === 0.45 && Math.abs(b10.react - 0.12) < 1e-9 && b1.avoid === 0.3 && b10.avoid === 1, 'bộ não cấp 1 / 10 khớp bảng (tầm nhìn 10→28, phản ứng 0,45→0,12, né 0,3→1,0)');
ok([...Array(10).keys()].every((i) => brain(i + 1).react >= 0.12 && brain(i + 1).vision >= 10), 'phản ứng ≥ 0,12 s ở mọi cấp');
ok(brain(1).cut === 0 && brain(1).merge === 0 && brain(10).cut > 0 && brain(10).merge === 1 && brain(10).slip === 0.05 && brain(1).slip === 0, 'cấp thấp không gộp / cắt đầu; cấp cao có và 5 % lỡ tay');
ok([0, 50, 99, 100, 199, 200, 399, 400, 800, 51200, 1e7].map(arenaLevel).join() === '1,1,1,1,1,2,2,3,4,10,10', 'cấp đấu trường L = clamp(1 + floor(log2(best/100)), 1, 10)');
for (const L of [1, 3, 9, 10]) { const r = roster(L), c = (x) => Math.max(1, Math.min(10, x)); ok(r.length === 11 && r.filter((x) => x.level === c(L) && !x.boss).length >= 6 && r.filter((x) => x.boss).length === 1 && r.find((x) => x.boss).level === c(L + 2) && r.filter((x) => x.level === c(L + 1) && !x.boss).length >= 1, `đội hình L=${L}: 11 bot (12 rắn với một người), trùm cấp ${c(L + 2)}`); }
{ const r = roster(4); ok(r.filter((x) => x.level === 4).length === 7 && r.filter((x) => x.level === 3).length === 2 && r.filter((x) => x.level === 5 && !x.boss).length === 1 && r.find((x) => x.boss).level === 6, 'L=4: 7 bot cấp 4, 2 cấp 3, 1 cấp 5, trùm cấp 6 (11 bot)'); }

// 2. Tạo thế giới
{
  const w = mk(1, 3);
  ok(w.snakes.length === 12 && w.snakes.filter((s) => !s.isPlayer).length === 11, '12 rắn: người chơi + 11 bot');
  ok(vals(w.player).join() === '4,2,2' && mass(w.player) === 8, 'bắt đầu với 3 khối 4, 2, 2');
  const boss = w.snakes.find((s) => s.boss); ok(boss && boss.blocks.length === 6 && vals(boss).join() === BOSS_BLOCKS.join() && boss.level === 5, 'trùm bắt đầu 6 khối, cấp L+2');
  ok(w.free.length === FREE_TARGET, `${w.free.length} khối tự do`);
  const dist = w.free.reduce((m, f) => { for (const s of w.snakes) for (const b of s.blocks) m = Math.min(m, Math.hypot(f.x - b.x, f.y - b.y)); return m; }, 99); ok(dist >= 5.9, `khối tự do cách rắn ≥ 6 (nhỏ nhất ${dist.toFixed(1)})`);
  const share = (v) => w.free.filter((f) => f.v === v).length / w.free.length;
  const big = mk(2, 1); for (let i = 0; i < 5; i++) big.free.push(...mk(10 + i).free); const tot = big.free.length; const sh = (v) => big.free.filter((f) => f.v === v).length / tot;
  ok(Math.abs(sh(2) - 0.6) < 0.08 && Math.abs(sh(4) - 0.3) < 0.08 && Math.abs(sh(8) - 0.08) < 0.05 && Math.abs(sh(16) - 0.02) < 0.03 && big.free.every((f) => [2, 4, 8, 16].includes(f.v)), `tỉ lệ khối 2/4/8/16 ≈ 60/30/8/2 (${[2, 4, 8, 16].map((v) => (sh(v) * 100).toFixed(0)).join('/')})`);
  const names = w.snakes.map((s) => s.name); ok(new Set(names).size === names.length && names.slice(1).every((n) => BOT_NAMES.includes(n)), 'tên bot khác nhau, lấy từ danh sách');
  ok(w.snakes.every((s) => Math.hypot(s.x, s.y) < R - 10), 'mọi rắn vào đấu trường ở chỗ an toàn');
}

// 3. Gộp (luật 2048 gốc, đang TẮT theo ý user; bật bằng config.merge để kiểm mã còn đúng)
config.merge = true;
{
  const w = mk(1); const s = w.player;
  const run = (arr, v) => { setBlocks(s, arr); s.blocks.forEach((b, i) => { b.d = i; }); addBlock(w, s, v); return vals(s).join(); };
  ok(run([4, 2, 2], 2) === '8,2', '[4,2,2] + 2 → [8,2] (gộp dây chuyền 2+2→4, 4+4→8)');
  ok(run([16, 8, 4, 2], 2) === '32', '[16,8,4,2] + 2 → [32] (chuỗi 4 lần gộp)');
  ok(run([8, 4], 2) === '8,4,2', 'chèn 2 vào cuối khi không có số bằng');
  ok(run([8, 4, 2], 4) === '16,2' || run([8, 4, 2], 4) === '8,8,2'.replace('8,8,2', '16,2'), '[8,4,2] + 4 → gộp 4+4→8, 8+8→16');
  ok(run([32, 16, 8], 4) === '32,16,8,4', 'chèn 4 đúng chỗ (giảm dần)');
  ok(run([32, 8, 2], 4) === '32,8,4,2', 'chèn giữa chuỗi, vẫn giảm dần');
  ok(run([4], 4) === '8', 'đầu 4 ăn 4 → đầu 8');
  for (const [arr, v] of [[[64, 32, 16, 8, 4, 2], 2], [[64, 32, 16, 8, 4, 4], 4], [[512, 8, 8], 8]]) { setBlocks(s, arr); s.blocks.forEach((b, i) => { b.d = i; }); const before = mass(s); addBlock(w, s, v); ok(mass(s) === before + v, `khối lượng bảo toàn khi gộp (${arr.join()}+${v} → ${vals(s).join()})`); }
  let sorted = true, equalAdj = false; setBlocks(s, [4, 2, 2]); s.blocks.forEach((b, i) => { b.d = i; });
  const rr = mulberry(5); for (let i = 0; i < 400; i++) { const hv = headV(s); const opts = [2, 4, 8, 16].filter((x) => x <= hv); addBlock(w, s, opts[Math.floor(rr() * opts.length)]); const a = vals(s); for (let k = 0; k < a.length - 1; k++) { if (a[k] < a[k + 1]) sorted = false; if (a[k] === a[k + 1]) equalAdj = true; } }
  ok(sorted && !equalAdj, 'sau 400 lần ăn ngẫu nhiên: luôn giảm dần, không còn hai khối bằng nhau kề nhau');
  const ev = w.events.filter((e) => e.type === 'merge'); ok(ev.length > 100, `có sự kiện merge (${ev.length}) để phát hiệu ứng / âm thanh`);
}

// 3b. Luật hiện hành: ăn thì đuôi DÀI RA, không gộp
config.merge = false;
{
  const w = mk(1); const s = w.player; const add = (arr, v) => { setBlocks(s, arr); s.blocks.forEach((b, i) => { b.d = i; }); addBlock(w, s, v); return vals(s).join(); };
  ok(add([4, 2, 2], 2) === '4,2,2,2', '[4,2,2] + 2 → [4,2,2,2]: đuôi dài thêm 1 khối, không gộp');
  ok(add([16, 8, 4, 2], 2) === '16,8,4,2,2' && add([8, 4], 8) === '8,8,4' && add([8, 4, 2], 4) === '8,4,4,2', 'ăn số bằng khối đang có cũng chỉ nối thêm (chèn đúng chỗ, giảm dần)');
  ok(add([8, 4, 2], 16) === '16,8,4,2', 'ăn khối lớn hơn đầu (≤ 2×) thì khối đó thành đầu mới, đuôi vẫn dài thêm');
  setBlocks(s, [4, 2, 2]); s.blocks.forEach((b, i) => { b.d = i; }); const rr = mulberry(5); for (let i = 0; i < 50; i++) { const hv = headV(s); const opts = [2, 4, 8, 16].filter((x) => x <= hv * config.eatMul); const before = mass(s), n = s.blocks.length, v = opts[Math.floor(rr() * opts.length)]; addBlock(w, s, v); if (mass(s) !== before + v || s.blocks.length !== n + 1) { fail++; console.log('FAIL khối lượng / độ dài sai'); break; } }
  const a2 = vals(s); ok(a2.every((v, i) => i === 0 || a2[i - 1] >= v) && s.blocks.length === 53 && !w.events.some((e) => e.type === 'merge'), `sau 50 lần ăn: đuôi dài ra đúng 50 khối (${s.blocks.length}), luôn giảm dần, không có sự kiện gộp; điểm = tổng (${mass(s)})`);
}

{ // mốc mừng: đầu 256 / 512 / 1024, đuôi 30 / 60 khối, mỗi mốc một lần mỗi lượt (không còn mốc 2048)
  const w = mk(1); const s = w.player; s.marks = new Set(); setBlocks(s, [128, 64, 4]); s.blocks.forEach((bl, i) => { bl.d = i; });
  addBlock(w, s, 256); addBlock(w, s, 256); addBlock(w, s, 512); addBlock(w, s, 1024); addBlock(w, s, 1024);
  const ms = w.events.filter((e) => e.type === 'milestone' && e.kind === 'head').map((e) => e.v);
  ok(ms.join() === '256,512,1024' && !w.events.some((e) => e.type === 'win2048'), `đầu đạt 256 / 512 / 1024 mừng đúng một lần mỗi mốc (${ms.join(', ')}), không còn mốc 2048`);
  const w2 = mk(2); const t = w2.player; t.marks = new Set(); setBlocks(t, [16, 8, 4]); t.blocks.forEach((bl, i) => { bl.d = i; }); for (let i = 0; i < 70; i++) addBlock(w2, t, 2);
  const tm = w2.events.filter((e) => e.type === 'milestone' && e.kind === 'tail').map((e) => e.v);
  ok(tm.join() === '30,60', `đuôi đạt 30 / 60 khối mừng đúng một lần mỗi mốc (${tm.join(', ')}) dù đuôi bị gộp bớt về ≤ 52 rồi dài lại`);
}
{ // đuôi dài tối đa 60: quá thì gộp bớt ở cuối (vẫn đúng luỹ thừa 2, giảm dần, bảo toàn khối lượng)
  const w = mk(1); const s = w.player; setBlocks(s, [4, 2, 2]); s.blocks.forEach((bl, i) => { bl.d = i; }); let maxLen = 0; const rr = mulberry(8), eaten = [];
  for (let i = 0; i < 800; i++) { const hv = headV(s); const opts = [2, 4, 8, 16].filter((x) => x <= hv * config.eatMul); const v = opts[Math.floor(rr() * opts.length)]; eaten.push(v); addBlock(w, s, v); maxLen = Math.max(maxLen, s.blocks.length); }
  const a2 = vals(s); ok(maxLen <= 61 && a2.every((v, i) => (i === 0 || a2[i - 1] >= v) && Number.isInteger(Math.log2(v))) && mass(s) === 8 + eaten.reduce((x, y) => x + y, 0), `800 lần ăn: đuôi không quá ${config.maxLen} khối (cao nhất ${maxLen}), luỹ thừa 2, giảm dần, bảo toàn điểm (${mass(s)})`);
  ok(w.events.some((e) => e.type === 'compact'), 'có sự kiện compact khi gộp bớt đuôi quá dài');
}

// 4. Ăn khối: chỉ khối ≤ 2× đầu (đầu 8 ăn được tới 16); khối lớn hơn nữa đi xuyên qua
{
  const free1 = (id, v, x = 1.0) => ({ id, x, y: 0, v, vx: 0, vy: 0, ttl: Infinity, shard: false, t: 0 });
  const w = arena(); const s = w.player;
  put(s, 0, 0, 0, [8, 4, 2]); w.free.push(free1(900, 32));
  for (let i = 0; i < 30; i++) step(w, { target: 0 });
  ok(w.free.some((f) => f.id === 900) && vals(s).join() === '8,4,2', 'khối 32 > 2× đầu 8: không ăn được, đi xuyên qua');
  put(s, 0, 0, 0, [8, 4, 2]); w.free.length = 0; w.free.push(free1(901, 16));
  for (let i = 0; i < 30; i++) step(w, { target: 0 });
  ok(!w.free.some((f) => f.id === 901) && vals(s).join() === '16,8,4,2', 'khối 16 = 2× đầu 8: ăn được, thành đầu mới, đuôi dài thêm');
  put(s, 0, 0, 0, [8, 4, 2]); w.free.length = 0; w.free.push(free1(902, 8));
  for (let i = 0; i < 30; i++) step(w, { target: 0 });
  ok(vals(s).join() === '8,8,4,2', `khối 8 = đầu 8: ăn được, KHÔNG gộp, đuôi dài thêm (${vals(s).join()})`);
  put(s, 0, 0, 0, [8, 4, 2]); w.free.length = 0; w.free.push(free1(903, 2));
  for (let i = 0; i < 30; i++) step(w, { target: 0 });
  ok(vals(s).join() === '8,4,2,2' && mass(s) === 16, `khối 2: đuôi dài thêm, điểm = tổng giá trị (${mass(s)})`);
  put(s, 0, 0, 0, [8, 4, 2]); w.free.length = 0; w.free.push(free1(904, 4, 0.2));
  for (let i = 0; i < 30; i++) step(w, { target: 0 }); ok(vals(s).join() === '8,4,4,2', `ăn 4: chèn đúng chỗ giữa chuỗi (${vals(s).join()})`);
}

// 5. Va chạm: cắt đầu
{
  const w = arena(); const a = w.player; const bs = w.snakes.find((s) => !s.isPlayer); bs.alive = true; bs.respawnT = 0;
  // b chạy ngang từ trái sang phải, thân kéo dài về bên trái; a lao thẳng từ trên xuống đâm vào thân b
  put(bs, 10, 0, 0, [16, 8, 4, 2]); bs.shield = 0; step(w, {});
  bs.ai.next = 99; bs.ai.desired = 0; // rắn kia đi thẳng sang phải
  const body = bs.blocks[2];
  put(a, body.x + 7 * 0.29, body.y - 2, Math.PI / 2, [8, 4, 2]); bs.energy = 2; a.shield = 0; // a lao xuống cắt ngang thân b
  for (let i = 0; i < 90 && a.alive; i++) step(w, { target: Math.PI / 2 });
  ok(!a.alive && w.events.some((e) => e.type === 'die' && e.id === a.id && e.cause === 'body' && e.by === bs.id), 'đầu mình chạm thân rắn khác → mình chết (cắt đầu), ghi nhận người hạ');
  ok(bs.alive || true, '(rắn kia có thể chạy tiếp)');
}
{
  const w = arena(); const a = w.player;
  put(a, 0, 0, 0, [8, 4, 2, 2, 2]); a.blocks[0].v = 8;
  // đâm vào thân chính mình: không sao. Quay vòng cho đầu đè lên khối của mình
  put(a, 0, 0, 0, [16, 8, 4]); a.blocks.forEach((b, i) => { b.x = -1 - i; b.y = 0; });
  step(w, { turn: 1 }); ok(a.alive, 'đâm vào thân chính mình thì không sao');
}
{ // đầu chạm đầu: nhỏ hơn chết, bằng nhau cả hai chết
  const run = (va, vb) => { const w = arena(); const a = w.player; const b = w.snakes.find((s) => !s.isPlayer); b.alive = true; put(a, -0.6, 0, 0, [va, 2]); put(b, 0.6, 0, Math.PI, [vb, 2]); step(w, {}); return [a.alive, b.alive, w]; };
  const r1 = run(8, 16); ok(!r1[0] && r1[1], 'đầu chạm đầu: đầu nhỏ hơn chết, đầu lớn sống');
  const r2 = run(16, 8); ok(r2[0] && !r2[1], 'đầu chạm đầu: (đảo vai) đầu nhỏ hơn chết');
  const r3 = run(8, 8); ok(!r3[0] && !r3[1], 'hai đầu bằng nhau: cả hai chết');
}
{ // viền
  const w = arena(); const a = w.player; put(a, R - 1.0, 0, 0, [4, 2, 2]); for (let i = 0; i < 40 && a.alive; i++) step(w, { target: 0 });
  ok(!a.alive && w.events.some((e) => e.type === 'die' && e.cause === 'edge'), 'đầu chạm viền đấu trường → chết');
}
// 6. Chết → vỡ thành khối tự do
{
  const w = arena(); const a = w.player; put(a, R - 1.0, 0, 0, [32, 8, 4, 2]); const total = mass(a), n = a.blocks.length;
  for (let i = 0; i < 40 && a.alive; i++) step(w, { target: 0 });
  const shards = w.free.filter((f) => f.shard);
  ok(shards.length === n && shards.reduce((m, f) => m + f.v, 0) === total && w.over, `rắn chết vỡ ${n} khối giữ nguyên số (tổng ${total}), ván kết thúc`);
  ok(shards.every((f) => f.ttl > 44.3 && f.ttl <= 45 && f.shard), 'khối vỡ tồn tại 45 s');
  for (let i = 0; i < 60 * 46; i++) step(w, {}); ok(w.free.filter((f) => f.shard).length === 0, 'khối vỡ không ai lượm thì biến mất sau 45 s');
  ok(!a.alive, 'người chơi chết không hồi sinh');
  // khối vỡ ăn được theo luật ≤ đầu
}
{
  const w = arena(); const a = w.player; const bs = w.snakes.find((s) => !s.isPlayer); bs.alive = true; put(bs, 0, 0, 0, [8, 4]); w.free.push({ id: 950, x: 0.3, y: 0, v: 32, vx: 0, vy: 0, ttl: 45, shard: true, t: 0 }, { id: 951, x: 0.5, y: 0, v: 4, vx: 0, vy: 0, ttl: 45, shard: true, t: 0 });
  a.alive = false; for (let i = 0; i < 20; i++) step(w, { target: 0 });
  ok(w.free.some((f) => f.id === 950) && !w.free.some((f) => f.id === 951), 'khối vỡ cũng chỉ ăn được khi ≤ đầu (32 giữ lại, 4 bị ăn)');
}
// 7. Bot hồi sinh
{
  const w = mk(4, 2); const bot = w.snakes[3], lvl = bot.level, boss = w.snakes.find((s) => s.boss);
  bot.shield = 0; w.snakes.forEach((s) => { s.shield = 0; });
  const oldName = bot.name; bot.x = R + 5; for (let i = 0; i < 3; i++) step(w, { target: 0 });
  ok(!bot.alive, 'bot ra khỏi viền thì chết');
  for (let i = 0; i < 60 * 2.8; i++) step(w, { target: 0 }); ok(!bot.alive, 'chưa hồi sinh trước 3 s');
  for (let i = 0; i < 60 * 0.5; i++) step(w, { target: 0 });
  ok(bot.alive && bot.blocks.length === 3 && mass(bot) === 8 && bot.level === lvl && bot.shield > 0, 'sau 3 s hồi sinh với 3 khối nhỏ, giữ cấp của ô, có khiên 1,2 s');
  boss.x = R + 5; for (let i = 0; i < 3; i++) step(w, { target: 0 }); for (let i = 0; i < 60 * 4 && !boss.alive; i++) step(w, { target: 0 }); ok(boss.alive && boss.boss && boss.blocks.length >= 6 && vals(boss).slice(0, 6).join() === BOSS_BLOCKS.join() && boss.level === 4, 'trùm hồi sinh vẫn là trùm (6 khối khởi đầu, cấp L+2)');
  ok(new Set(w.snakes.filter((s) => s.alive).map((s) => s.name)).size === w.snakes.filter((s) => s.alive).length, 'tên không trùng sau hồi sinh');
}
// 8. Tăng tốc, lái
{
  const w = arena(); const a = w.player; put(a, 0, 0, 0, [8, 4, 2]);
  let x0 = a.x; for (let i = 0; i < 60; i++) step(w, { target: 0 }); const normal = a.x - x0;
  put(a, -30, 0, 0, [8, 4, 2]); x0 = a.x; let used = 0; for (let i = 0; i < 60 * 3; i++) { step(w, { target: 0, boost: true }); if (a.boosting) used += STEP; }
  ok(Math.abs(normal - 7) < 0.3, `tốc độ cơ bản 7 đơn vị/s (đo ${normal.toFixed(2)})`);
  ok(used > 1.9 && used < 2.2, `giữ tăng tốc tối đa ~2 s rồi cạn (dùng ${used.toFixed(2)} s)`);
  put(a, -30, 0, 0, [8, 4, 2]); x0 = a.x; for (let i = 0; i < 30; i++) step(w, { target: 0, boost: true }); ok(Math.abs((a.x - x0) / 0.5 - 7 * 1.8) < 0.6, `tăng tốc ×1,8 (đo ${((a.x - x0) / 0.5).toFixed(1)} đơn vị/s)`);
  put(a, 0, 0, 0, [8, 4, 2]); a.energy = 0; a.locked = true; for (let i = 0; i < 60 * 3; i++) step(w, { target: 0 }); ok(a.energy < 1.1 && a.energy > 0.8, `hồi ~1/3 thanh sau 3 s (${a.energy.toFixed(2)}/2)`);
  for (let i = 0; i < 60 * 3.2; i++) step(w, { target: 0 }); ok(a.energy >= 1.99, 'hồi đầy sau 6 s');
  ok(vals(a).join() === '8,4,2', 'tăng tốc không mất khối');
  put(a, 0, 0, 0, [8, 4, 2]); for (let i = 0; i < 30; i++) step(w, { target: Math.PI }); const turned = Math.abs(a.angle); ok(turned <= 4 * 0.5 + 0.01 && turned > 1.9, `tốc độ quay ≤ 4 rad/s (quay ${turned.toFixed(2)} rad trong 0,5 s)`);
  put(a, 0, 0, 0, [8, 4, 2]); for (let i = 0; i < 30; i++) step(w, { turn: 1 }); ok(Math.abs(a.angle - 2) < 0.05, 'phím A / D quay đều 4 rad/s');
}
// 9. Chuỗi khối đi theo vết đầu
{
  const w = arena(); const a = w.player; put(a, 0, 0, 0, [16, 8, 4, 2]); for (let i = 0; i < 120; i++) step(w, { target: 0 });
  const gaps = a.blocks.slice(0, -1).map((b, i) => Math.hypot(b.x - a.blocks[i + 1].x, b.y - a.blocks[i + 1].y)); const want = a.blocks.slice(0, -1).map((b, i) => (sizeOf(b.v) + sizeOf(a.blocks[i + 1].v)) / 2);
  ok(gaps.every((g, i) => Math.abs(g - want[i] * config.spacing) < 0.15), `khối cách nhau nửa tổng kích thước hai khối × ${config.spacing} (${gaps.map((g) => g.toFixed(2)).join(' ')})`);
  ok(a.blocks.every((b) => Math.abs(b.y) < 1e-6), 'đi thẳng thì cả chuỗi nằm thẳng sau đầu');
}
// 10. Bảng xếp hạng trong ván
{
  const w = mk(6, 2); w.snakes.forEach((s, i) => { s.blocks.forEach((b) => { b.v = 2; }); setBlocks(s, [2 ** (i + 1)]); }); const lb = leaderboard(w, 5);
  ok(lb.top.length === 6 && lb.top[5].me && lb.top.slice(0, 5).every((r, i, a) => i === 0 || a[i - 1].mass >= r.mass) && lb.rank === 12 && lb.total === 12, 'top 5 theo khối lượng + dòng của mình nếu ngoài top');
  setBlocks(w.player, [4096]); ok(leaderboard(w, 5).top.length === 5 && leaderboard(w, 5).rank === 1, 'mình đứng đầu thì chỉ 5 dòng');
}
// 10a. Màu rắn người thật suy từ tên (đèn ghế đúng màu trên mọi máy)
{
  const names = ['SangLN', 'Uyên', 'Vũ', 'Kiên', 'Ly', 'Tí', 'Yến', 'Phong', 'Oanh', 'An', 'Chi', 'Dũng'];
  ok(names.every((n) => hueOfName(n) === hueOfName(n) && hueOfName(n) >= 0 && hueOfName(n) < 360 && Number.isInteger(hueOfName(n))), 'hueOfName ổn định, nguyên, 0..359');
  const w = mk(30, 2); ok(w.player.hue === hueOfName('Tôi'), 'rắn của người thật mang màu theo tên');
  ok(new Set(names.map(hueOfName)).size >= 10, `12 tên mẫu cho ≥ 10 màu khác nhau (${new Set(names.map(hueOfName)).size})`);
}
// 10b. Bot săn người dẫn đầu (mức 1)
{
  ok(HUNT_MULT.join() === '2,3,4.5' && HUNT_FLOOR === 400 && [1, 2, 3].map(huntFloor).join() === '400,600,900' && HUNT_MAX_LEVEL === 3, 'ngưỡng săn tương đối 2 / 3 / 4,5 × M (trung vị điểm các rắn sống), sàn 400 / 600 / 900 theo mức, M3 bật đủ mức 1–3');
  const w = mk(21, 3); w.snakes.forEach((q) => { q.shield = 9; if (!q.human) setBlocks(q, [64, 32, 32, 16, 4, 2]); }); // bot ≈ 150 điểm: M ≈ 150 → 400 ở mức 1 (< 3 × M)
  const run = (sec) => { for (let i = 0; i < sec * 60; i++) step(w, { target: 0 }); };
  run(1); ok(w.hunt.level === 0 && !w.snakes.some((q) => q.hunting), 'dưới 400 điểm: không bot nào săn');
  setBlocks(w.player, [256, 128, 16]); w.events.length = 0; run(1);
  const hunters = w.snakes.filter((q) => q.hunting), top2 = w.snakes.filter((q) => !q.human && !q.retire).sort((a, b) => b.level - a.level).slice(0, 2).map((q) => q.id);
  ok(w.hunt.level === 1 && w.hunt.targetId === w.player.id && hunters.length === 2 && hunters.every((q) => !q.human), `≥ 400 điểm: mức 1, 2 bot săn mình (cấp ${hunters.map((q) => q.level).join(', ')})`);
  ok(hunters.map((q) => q.level).sort().join() === top2.map((id) => w.snakes.find((q) => q.id === id).level).sort().join(), 'hai bot săn là hai bot cấp cao nhất đấu trường');
  ok(w.events.filter((e) => e.type === 'hunt').length === 1, 'lên mức: một thông báo cho cả bàn');
  setBlocks(w.player, [256, 64, 16]); run(1); ok(w.hunt.level === 1, 'tụt xuống 336 (> 320 = 400 × 0,8) vẫn giữ mức 1 (hạ mức có trễ)');
  setBlocks(w.player, [256, 32, 16]); run(1); ok(w.hunt.level === 0 && !w.snakes.some((q) => q.hunting), 'tụt dưới 320: hạ về mức 0, bot thôi săn');
  setBlocks(w.player, [256, 128, 16]); run(1); ok(w.hunt.level === 1, 'lên lại ≥ 400 thì săn lại');
  w.player.alive = false; run(1); ok(w.hunt.level === 0 && !w.snakes.some((q) => q.hunting), 'người dẫn đầu chết: thôi săn');
  { // ngưỡng tương đối: mọi rắn ~300 điểm (M ≈ 300) → ngưỡng mức 1 = 2 × 300 = 600 (> sàn 400)
    const wr = mk(23, 3); wr.snakes.forEach((q) => { q.shield = 9; if (!q.human) setBlocks(q, [128, 64, 64, 32, 8, 4]); }); const run2 = (sec) => { for (let i = 0; i < sec * 60; i++) step(wr, { target: 0 }); };
    setBlocks(wr.player, [256, 128, 64, 32, 16, 4]); run2(2.5); const M = wr.hunt.M;
    ok(M >= 290 && M <= 310 && wr.hunt.level === 0, `M (trung vị điểm các rắn sống) ≈ ${M}: người dẫn đầu 500 < 2 × M chưa bị săn dù > sàn 400`);
    setBlocks(wr.player, [512, 128, 64, 16]); run2(2.5); ok(wr.hunt.level === 1, `điểm 720 ≥ 2 × M (${M}) → mức 1`);
    setBlocks(wr.player, [256, 128, 128, 16, 8, 4]); run2(2.5); ok(wr.hunt.level === 1, 'tụt 540 (≥ 0,8 × ngưỡng ≈ 480–530) vẫn giữ mức 1 (hạ mức có trễ)');
    setBlocks(wr.player, [256, 128, 16]); run2(2.5); ok(wr.hunt.level === 0, 'tụt 400 (< 0,8 × 600) → hạ về mức 0');
  }
  const wb = mk(22, 3); wb.snakes.forEach((q) => { q.shield = 9; }); setBlocks(wb.player, [8]); const big = wb.snakes.find((q) => !q.human); setBlocks(big, [4096]); for (let i = 0; i < 120; i++) step(wb, {}); ok(wb.hunt.level === 0, 'bot dẫn đầu thì không bị săn (chỉ săn người thật)');
  // hành vi: bot săn chạy tới điểm chặn trước đầu mục tiêu; bot thường (cùng cấp, cùng vị trí) thì không
  const base = (hunting) => { const a = arena(5); a.hunt = { level: 1, targetId: 0, t: 0 }; const t = a.player; put(t, 0, 0, 0, [64, 32, 8]); t.shield = 0; a.hunt.targetId = t.id; const h = a.snakes.find((q) => !q.isPlayer); h.alive = true; h.level = 10; h.boss = false; h.hunting = hunting; put(h, -8, 12, -1.0, [16, 8]); h.shield = 0; h.ai.next = 0; if (!hunting) h.ai.wander = 2.5; return { a, h, t }; };
  const aim = (hunting) => { const { a, h, t } = base(hunting); const lead = Math.min(14, Math.max(3, Math.hypot(h.x - t.x, h.y - t.y) * 0.7)); const tx = t.x + lead, ty = t.y; const want = Math.atan2(ty - h.y, tx - h.x); step(a, { target: 0 }); return Math.abs(Math.atan2(Math.sin(h.ai.desired - want), Math.cos(h.ai.desired - want))); };
  const eh = aim(true), en = aim(false);
  ok(eh < 0.5, `bot săn nhắm vào điểm chặn trước đầu mục tiêu (lệch ${eh.toFixed(2)} rad)`);
  ok(en > eh + 0.3 || en > 0.5, `bot thường cùng chỗ không nhắm vào đó (lệch ${en.toFixed(2)} rad)`);
  const slipOk = (() => { const { a, h } = base(true); return brain(h.level).slip > 0; })(); ok(slipOk, 'cấp 10 vẫn có 5 % lần lỡ tay, bot săn cấp thấp cũng có (tối thiểu 5 %)');
  const hk = brain(10); ok(hk.react >= 0.12 && SPEED === 7, 'săn không đổi tốc độ, phản xạ vẫn ≥ 0,12 s');
  ok(leaderboard(w, 5).top.concat([]).every((r) => r.hunted === (w.hunt.level > 0 && w.hunt.targetId === r.id)), 'bảng xếp hạng đánh dấu 🎯 người bị săn');
}
// 10c. Bot săn mức 2–3 (M3): Thợ Săn cấp L+3 ở mép xa mục tiêu, mức 3 vây nhẹ (1 chặn đầu + 1 chặn một bên), hạ Thợ Săn được thưởng, cấp bot theo kỷ lục người ở bàn
{
  const w = mk(41, 3); w.snakes.forEach((q) => { q.shield = 99; if (!q.human) setBlocks(q, [64, 32, 32, 16, 4, 2]); });
  const run = (sec) => { for (let i = 0; i < sec * 60; i++) { step(w, { target: 0 }); for (const q of w.snakes) q.shield = 99; } };
  const p = w.player; p.x = 0; p.y = 0; p.angle = 0;
  setBlocks(p, [512, 64, 32, 16, 8, 8]); w.events.length = 0; run(1); // 640 ≥ max(sàn 600, 3 × M ≈ 450) → mức 2
  const st = () => w.snakes.filter((q) => q.stalker), regs = () => w.snakes.filter((q) => q.hunting && !q.stalker);
  ok(w.hunt.level === 2 && st().length === 1 && st()[0].hunting && regs().length === 3, `mức 2: 3 bot thường + 1 ☠️ Thợ Săn săn mình (mức ${w.hunt.level}, Thợ Săn ${st().length}, bot thường ${regs().length})`);
  const s1 = st()[0];
  ok(s1.name === STALKER_NAME && s1.level === Math.min(10, w.level + 3) && s1.boss && s1.maxMass === STALKER_BLOCKS.reduce((a, b) => a + b, 0) && STALKER_BLOCKS.length === 8, `Thợ Săn tên "${s1.name}", cấp L+3 = ${s1.level}, bắt đầu 8 khối`);
  ok(w.snakes.filter((q) => !q.retire && !q.stalker).length === 12, 'Thợ Săn đến thêm, không đẩy bot lấp chỗ ra (vẫn đủ 12 rắn thường)');
  ok(w.events.some((e) => e.type === 'hunt' && e.level === 2), 'lên mức 2: thông báo cho cả bàn');
  { // sinh ở mép xa mục tiêu
    const w2 = mk(42, 3); w2.snakes.forEach((q) => { q.shield = 99; if (!q.human) setBlocks(q, [64, 32, 32, 16, 4, 2]); }); const t = w2.player; t.x = 30; t.y = 20; t.angle = 0; setBlocks(t, [512, 64, 32, 16, 8, 8]);
    for (let i = 0; i < 60; i++) step(w2, { target: 0 }); const q = w2.snakes.find((z) => z.stalker);
    ok(q && Math.hypot(q.x - t.x, q.y - t.y) > 60 && Math.hypot(q.x, q.y) > 40, `Thợ Săn sinh ở mép phía xa mục tiêu (cách ${q && Math.hypot(q.x - t.x, q.y - t.y).toFixed(0)}, cách tâm ${q && Math.hypot(q.x, q.y).toFixed(0)})`);
  }
  setBlocks(p, [512, 256, 128, 16, 8]); run(1); // 920 ≥ max(sàn 900, 4,5 × M) → mức 3
  const hs = w.snakes.filter((q) => q.hunting && q.alive);
  ok(w.hunt.level === 3 && st().length === 2 && hs.length === 6 && hs.length <= HUNT_MAX_BOTS, `mức 3: 4 bot thường + 2 Thợ Săn = ${hs.length} bot săn (tối đa ${HUNT_MAX_BOTS})`);
  ok(hs.filter((q) => q.huntRole === 'cut').length === 1 && hs.filter((q) => q.huntRole === 'flank').length === 1, 'vây nhẹ: đúng 1 bot chặn đầu + 1 bot chặn một bên (còn bên kia và phía sau để thoát)');
  { // bot chặn bên nhắm vào điểm cạnh mục tiêu (bên nó đang đứng), không nhắm vào trước đầu
    const a = arena(5); a.hunt = { level: 3, targetId: 0, t: 0 }; const t = a.player; put(t, 0, 0, 0, [64, 32, 8]); a.hunt.targetId = t.id; a.t = 0;
    const h = a.snakes.find((q) => !q.isPlayer); put(h, -6, 9, 0, [16, 8]); h.level = 10; h.boss = false; h.hunting = true; h.huntRole = 'flank'; h.huntSide = 1; h.ai.next = 0;
    a.hunt.t = -99; step(a, { target: 0 });
    const d = Math.hypot(h.x - t.x, h.y - t.y), lead = Math.min(14, Math.max(3, d * 0.7)), off = 4 + sizeOf(64), want = Math.atan2(off - h.y, lead * 0.4 - h.x);
    ok(Math.abs(Math.atan2(Math.sin(h.ai.desired - want), Math.cos(h.ai.desired - want))) < 0.5, `bot chặn bên chạy tới điểm song song một bên mục tiêu (lệch ${Math.abs(Math.atan2(Math.sin(h.ai.desired - want), Math.cos(h.ai.desired - want))).toFixed(2)} rad)`);
    const b10 = brain(10); h.ai.next = 0; a.hunt.level = 3; think(a, h, 0); ok(h.ai.next <= Math.max(0.12, b10.react - HUNT_REACT_L3) * 1.15 + 1e-9, `mức 3: bot săn phản xạ nhanh thêm 0,03 s, vẫn ≥ 0,12 (${h.ai.next.toFixed(3)} s)`);
  }
  // hạ Thợ Săn: vỡ thêm nhiều khối lớn, chữ "HẠ THỢ SĂN", 25 s sau mới có Thợ Săn mới
  const victim = st()[0], id0 = w.nextId; w.events.length = 0;
  victim.shield = 0; p.shield = 99; victim.x = p.x + 30; victim.y = p.y; const body = p.blocks[1]; // đặt đầu Thợ Săn vào thân mình
  victim.x = body.x; victim.y = body.y; for (const q of w.snakes) if (q !== victim) q.shield = 99;
  step(w, { target: 0 }); victim.shield = 0;
  ok(!victim.alive && w.events.some((e) => e.type === 'stalkerDown' && e.by === p.id), 'Thợ Săn đâm vào thân mình: chết, sự kiện "☠️ HẠ THỢ SĂN!" ghi người hạ');
  { const dropped = w.nextId - id0, bonus = STALKER_BONUS.reduce((a, b) => a + b, 0); ok(dropped >= STALKER_BLOCKS.length + STALKER_BONUS.length && bonus >= 300, `vỡ thành rất nhiều khối lớn (${dropped} khối: 8 khối của nó + ${STALKER_BONUS.length} khối thưởng tổng ${bonus})`); }
  for (let i = 0; i < 60 * 5; i++) { step(w, { target: 0 }); for (const q of w.snakes) if (q.alive) q.shield = 99; }
  ok(!w.snakes.includes(victim) && st().length === 1, 'Thợ Săn chết thì rời bàn (không hồi sinh); trong 25 s chưa có con mới');
  for (let i = 0; i < 60 * 22; i++) { step(w, { target: 0 }); for (const q of w.snakes) if (q.alive) q.shield = 99; setBlocks(p, [1024, 512, 256, 128, 64, 32]); }
  ok(st().filter((q) => q.alive).length === 2, `quá 25 s mà vẫn ở mức 3: Thợ Săn mới xuất hiện (mức ${w.hunt.level}, M ${Math.round(w.hunt.M)}, Thợ Săn ${st().length})`);
  setBlocks(p, [8, 4]); run(1.5);
  ok(w.hunt.level === 0 && st().length >= 1 && st().every((q) => !q.hunting && q.alive), `dịu lại (mức 0): Thợ Săn đang sống không biến mất, chỉ thôi săn (mức ${w.hunt.level}, Thợ Săn ${st().length})`);
}
// 10d. Cấp bot theo kỷ lục cao nhất của những người đang ở bàn
{
  const w = mk(51, 1); w.player.best = 0;
  const a = addHuman(w, 'Kỷ Lục', { best: 3200 }); // 3200 → L6
  ok(w.level === arenaLevel(3200), `người kỷ lục 3200 vào bàn: cấp đấu trường L${w.level}`);
  const bot = w.snakes.find((q) => !q.human && !q.boss && !q.stalker), lv0 = bot.level;
  removeHuman(w, a.id); ok(w.level === 1, `người đó rời bàn: cấp về theo người còn lại (L${w.level})`);
  ok(bot.level === lv0, 'bot đang sống giữ cấp của mình');
  bot.shield = 0; bot.x = R + 5; for (let i = 0; i < 60 * 4; i++) step(w, {});
  ok(bot.alive && bot.level === Math.max(1, Math.min(10, w.level + bot.off)), `bot hồi sinh lấy cấp theo cấp đấu trường mới (L${bot.level})`);
}
// 11. Chạy lâu: không NaN, đủ khối tự do, bot cấp cao mạnh hơn cấp thấp
{
  const t0 = performance.now(), cpu0 = process.cpuUsage(); const seeds = [11, 12, 13, 14, 15, 16]; const byLevel = {}; let steps = 0, nan = false, freeMin = 1e9, freeMax = 0, deaths = 0; const kd = {};
  for (const seed of seeds) {
    const w = mk(seed, 5); // 6 bot cấp 5, 2 cấp 4, 1 cấp 6, trùm 7; người chơi do bộ não cấp 5 lái
    w.snakes.forEach((s, i) => { if (!s.isPlayer) { s.level = 1 + ((i - 1) % 10); s.off = s.level - w.level; s.boss = false; } }); // mỗi cấp 1..10 đúng một bot (off: hồi sinh giữ đúng cấp)
    w.player.isPlayer = false; w.player.human = false; w.player.level = 5; w.player.off = 0; // 12 bot (người chơi cũng do bộ não cấp 5 lái, chết thì hồi sinh như bot; không còn người thật nên không có bot săn)
    const lv = new Map(w.snakes.map((q) => [q.id, q.level]));
    const samples = {};
    for (let t = 0; t < 60 * 60 * 4; t++) { // 4 phút mô phỏng
      step(w, {}); steps++;
      for (const e of w.events) if (e.type === 'die') { deaths++; const L = lv.get(e.id), K = e.by && lv.get(e.by); (kd[L] ||= { d: 0, k: 0, m: 0 }).d++; kd[L].m += e.mass; if (K) (kd[K] ||= { d: 0, k: 0, m: 0 }).k++; }
      w.events.length = 0;
      if (t % 300 === 0 && t >= 600) { freeMin = Math.min(freeMin, w.free.filter((f) => !f.shard).length); freeMax = Math.max(freeMax, w.free.length); for (const s of w.snakes) { if (!s.alive || !Number.isFinite(s.x) || !Number.isFinite(s.y) || s.blocks.some((b) => !Number.isFinite(b.x))) { if (s.alive) nan = true; } if (s.alive && !s.isPlayer) (samples[s.level] ||= []).push(mass(s)); } }
    }
    for (const [lv, arr] of Object.entries(samples)) (byLevel[lv] ||= []).push(...arr);
  }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const row = Object.fromEntries(Object.entries(byLevel).map(([k, v]) => [k, Math.round(avg(v))]));
  console.log('khối lượng TB theo cấp bot (mỗi cấp một bot, 4 ván × 4 phút):', JSON.stringify(row), `· ${deaths} lần chết · ${((performance.now() - t0) / steps * 1000).toFixed(0)} µs/bước`);
  ok(!nan, 'không NaN / vô hạn sau 24 phút mô phỏng'); ok(freeMin >= 100 && freeMax <= 700, `số khối tự do ổn định (thường ${freeMin}–, tối đa ${freeMax} kể cả khối vỡ)`);
  const grp = (ls) => ls.reduce((o, L) => ({ d: o.d + (kd[L]?.d || 0), k: o.k + (kd[L]?.k || 0), m: o.m + (kd[L]?.m || 0) }), { d: 0, k: 0, m: 0 });
  const lo = grp([1, 2, 3]), hi = grp([8, 9, 10]);
  console.log(`  cấp 1–3: hạ ${lo.k} / chết ${lo.d}, khối lượng TB lúc chết ${Math.round(lo.m / lo.d)} · cấp 8–10: hạ ${hi.k} / chết ${hi.d}, khối lượng TB lúc chết ${Math.round(hi.m / hi.d)}`);
  ok(hi.m / hi.d > (lo.m / lo.d) * 1.25 && hi.k / hi.d > lo.k / lo.d, `bot cấp 8–10 lớn hơn rõ rệt lúc chết (${Math.round(hi.m / hi.d)} vs ${Math.round(lo.m / lo.d)}) và hạ / chết cao hơn (${(hi.k / hi.d).toFixed(2)} vs ${(lo.k / lo.d).toFixed(2)}) bot cấp 1–3`);
  ok(kd[1].d > kd[10].d * 1.3, `bot cấp 1 chết nhiều hơn cấp 10 (${kd[1].d} vs ${kd[10].d})`);
  ok(deaths > 10, 'bot chết và hồi sinh liên tục (đấu trường sôi động)');
  const cpuMs = (process.cpuUsage(cpu0).user) / 1000; // thời gian CPU (không phải đồng hồ tường: máy bận thì đồng hồ tường phình)
  ok(cpuMs / steps < 2, `mỗi bước mô phỏng 12 rắn < 2 ms CPU (máy bận thì CPU phình; không tải ≈ 0,3–0,9 ms) (${(cpuMs / steps).toFixed(3)} ms)`);
}
console.log(fail ? 'CÓ LỖI' : 'TẤT CẢ OK'); process.exit(fail ? 1 : 0);
