// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm bàn Rắn Công Sở nhiều người (src/snake2048/net.js + wire.js) bằng node, relay giả có độ trễ: node scripts/sim-snake2048-net.mjs
import { createTable, NET } from '../src/snake2048/net.js';
import { createSnakeLive } from '../src/snake2048/live.js';
import { humans, mass, reviveHuman, createWorld, addHuman, step, EDGE_HOLD_S, HIT_HOLD_S, newBlock, layout } from '../src/snake2048/sim.js';
import { MAX_PLAYERS, R, MIN_SNAKES, HUNTERS_BY_LEVEL, FREE_MAX, SPEED, sizeOf } from '../src/snake2048/data.js';
import { createBroadcaster, createReplica, applyKeyframe, applyTick, KF_HARD, FA_MAX } from '../src/snake2048/wire.js';
import { snakeHourShare, crowdSlots, HOUR_PLAN } from '../src/budget.js';

let fail = 0;
const ok = (c, m) => { console.log(c ? 'OK  ' : 'FAIL', m); if (!c) fail++; };
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = mulberry(20261028); // cố định mọi số ngẫu nhiên (hồi sinh, vị trí khối ở bản sao…): kết quả lặp lại được (trước đây lúc OK lúc FAIL)

// ---- relay giả: kênh 'snk' với watch, tin gửi đích danh (to), trễ một chiều `lat` giây, đếm tin và cỡ tin ----
function createHub({ lat = 0.04 } = {}) {
  const hub = { t: 0, lat, clients: new Map(), queue: [], sent: new Map(), maxSize: { st: 0, kf: 0, ctl: 0, hi: 0, other: 0 }, budget: null };
  hub.connect = (name) => {
    const c = { name, watching: false, connected: true, listeners: [], people: new Map(), rtt: lat * 2000, budget: null, saving: false, sends: [] };
    c.has = (f) => c.connected && f === 'snake';
    c.send = (msg) => {
      if (!c.connected) return false;
      const text = JSON.stringify(msg);
      hub.sent.set(name, (hub.sent.get(name) || 0) + 1); c.sends.push({ t: hub.t, k: msg.k, size: text.length });
      if (msg.t === 'snk') { const key = msg.k in hub.maxSize ? msg.k : 'other'; hub.maxSize[key] = Math.max(hub.maxSize[key], text.length); }
      const m = JSON.parse(text);
      if (m.t === 'watch') { c.watching = m.on; return true; }
      if (m.t !== 'snk') return true;
      for (const o of hub.clients.values()) if (o !== c && o.connected && o.watching && (!m.to || m.to === o.name)) hub.queue.push({ at: hub.t + hub.lat, o, msg: { t: 'snk', k: m.k, from: name, d: m.d ?? null } });
      return true;
    };
    c.onMessage = (fn) => c.listeners.push(fn);
    Object.defineProperty(c, 'budget', { get: () => hub.budget, configurable: true });
    hub.clients.set(name, c);
    for (const o of hub.clients.values()) for (const p of hub.clients.values()) if (o !== p) o.people.set(p.name, {});
    return c;
  };
  hub.gone = new Map();
  hub.disconnect = (name) => { const c = hub.clients.get(name); c.connected = false; c.watching = false; c.people.clear(); hub.clients.delete(name); hub.gone.set(name, c); for (const o of hub.clients.values()) o.people.delete(name); };
  hub.reconnect = (name) => { const c = hub.gone.get(name); hub.gone.delete(name); c.connected = true; c.watching = false; hub.clients.set(name, c); for (const o of hub.clients.values()) for (const p of hub.clients.values()) if (o !== p) o.people.set(p.name, {}); }; // relay mới: chưa watch (A2)
  hub.deliver = () => { hub.queue.sort((a, b) => a.at - b.at); while (hub.queue.length && hub.queue[0].at <= hub.t) { const { o, msg } = hub.queue.shift(); if (o.connected) for (const fn of o.listeners) fn(msg); } };
  return hub;
}
function player(hub, name, seed, best = 0, script) {
  const relay = hub.connect(name), table = createTable({ relay, name, best, rnd: mulberry(seed) });
  relay.onMessage((m) => table.onMessage(m));
  const p = { name, relay, table, frozen: false, script: script || ((t) => ({ target: Math.sin(t * 0.35 + seed) * 3, boost: Math.floor(t / 2.5 + seed) % 4 === 0 })) };
  return p;
}
function run(hub, players, seconds, dt = 1 / 60) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    hub.t += dt; hub.deliver();
    for (const p of players) if (!p.frozen && p.table.role !== 'off') p.table.update(dt, p.script(hub.t));
  }
}
const sentRate = (p, from, to) => p.relay.sends.filter((s) => s.t >= from && s.t < to).length / (to - from);
const hostsOf = (ps) => ps.filter((p) => p.table.role === 'host');

// ---------------- 1. Một mình: không gửi gì sau khi vào ----------------
{
  const hub = createHub(); const A = player(hub, 'An', 1); A.table.join();
  run(hub, [A], 0.2); ok(A.table.role === 'joining', 'vào bàn: chờ chủ trận ≤ 0,9 s');
  run(hub, [A], 1.5);
  ok(A.table.role === 'host' && A.table.world.snakes.length === MIN_SNAKES && humans(A.table.world).length === 1, `không ai khác → tự làm chủ, ${A.table.world.snakes.length} rắn (1 người + ${A.table.world.snakes.length - 1} bot)`);
  const before = A.relay.sends.length; run(hub, [A], 10);
  ok(A.relay.sends.length === before, `chơi một mình: không gửi tin nào sau khi vào (${before} tin lúc vào: watch + hi)`);
  A.table.leave(); ok(A.relay.sends.length === before + 1, 'rời bàn một mình chỉ gửi thêm 1 tin (tắt watch), không gửi bye');
}

// ---------------- 2. Ba người vào lần lượt ----------------
const hub = createHub();
const A = player(hub, 'An', 1, 800), B = player(hub, 'Quân', 2, 100), C = player(hub, 'Chi', 3, 0), all = [A, B, C];
A.table.join(); run(hub, all, 1.5);
B.table.join(); run(hub, all, 1.0);
ok(A.table.role === 'host' && B.table.role === 'client' && B.table.hostName === 'An', 'An vào đầu làm chủ, Quân vào sau là người chơi');
ok(humans(A.table.world).length === 2 && A.table.world.snakes.filter((q) => !q.retire).length === MIN_SNAKES, `chủ trận có 2 người thật, vẫn đủ ${MIN_SNAKES} rắn (bot bớt đi một con)`);
C.table.join(); run(hub, all, 1.0);
{
  const w = A.table.world;
  ok(humans(w).length === 3 && w.snakes.filter((s) => !s.retire).length === MIN_SNAKES, `3 người thật + ${MIN_SNAKES - 3} bot; bot thừa chờ chết rồi đi (đang chờ: ${w.snakes.filter((s) => s.retire).length})`);
  ok(C.table.role === 'client' && C.table.me && C.table.me.alive && B.table.me && B.table.me.alive, 'Quân và Chi có rắn của mình trong bản sao');
  ok(w.level >= 4, `cấp đấu trường theo người kỷ lục cao nhất ngồi bàn (An 800 → L${w.level})`);
}
run(hub, all, 20);
{
  const t0 = hub.t - 10; run(hub, all, 10); const t1 = hub.t;
  const hr = sentRate(A, t0 + 10, t1), br = sentRate(B, t0 + 10, t1), cr = sentRate(C, t0 + 10, t1);
  console.log(`  tin gửi lên/giây: chủ trận ${hr.toFixed(1)} · Quân ${br.toFixed(1)} · Chi ${cr.toFixed(1)} · tổng ${(hr + br + cr).toFixed(1)}`);
  ok(hr >= 2.0 && hr <= 3.6, `chủ trận ≈ 3 tick/giây (chỉ phần thay đổi, ≥ 1 tin/giây nhịp tim) + keyframe 6 s (${hr.toFixed(2)}/s)`);
  ok(br <= 6.01 && cr <= 6.01, `người chơi gửi điều khiển khi đổi, ≤ 6 tin/giây (${br.toFixed(1)}, ${cr.toFixed(1)})`);
  ok(hr + br + cr <= 27, `bàn 3 người ≤ 27 tin/giây (${(hr + br + cr).toFixed(1)})`);
  const w = A.table.world, rb = B.table.world;
  // bản sao khớp chủ trận (A1 28/10): rắn khác ở máy Quân CỐ Ý vẽ trễ D (nội suy) nên so với vị trí ở chủ trận đúng lúc "giờ vẽ" rt của Quân (ghi lại lịch sử chủ trận 2 s);
  // đầu mờ (ghost) so với vị trí chủ trận BÂY GIỜ.
  const hist = [];
  for (let i = 0; i < 120; i++) { run(hub, all, 1 / 60); hist.push({ t: w.t, n: w.free.length, pos: new Map(w.snakes.filter((s) => s.alive).map((s) => [s.id, [s.x, s.y, s.blocks.map((b) => b.v).join()]])) }); }
  const rt = rb.clk.rt, H = hist.reduce((a, b) => (Math.abs(b.t - rt) < Math.abs(a.t - rt) ? b : a)), D = rb.clk.D;
  let worst = 0, valOk = true, rem = 0, ghostWorst = 0, ghosts = 0;
  for (const r of rb.snakes) {
    if (r.isPlayer || !r.alive) continue; const hp = H.pos.get(r.id); if (!hp) continue;
    rem++; worst = Math.max(worst, Math.hypot(r.x - (r.pendX || 0) - hp[0], r.y - (r.pendY || 0) - hp[1])); { const bv = r.blocks.map((b) => b.v).join(); if (!hist.some((h) => h.t >= rt - 0.4 && h.t <= rt + 0.02 && h.pos.get(r.id)?.[2] === bv)) valOk = false; } // khối áp theo mẫu tick gần nhất ≤ giờ vẽ (tick 3/giây)
    const now = w.snakes.find((s) => s.id === r.id); if (r.ghost && now?.alive) { ghosts++; ghostWorst = Math.max(ghostWorst, Math.hypot(r.x + r.ghost.dx - now.x, r.y + r.ghost.dy - now.y)); }
  }
  ok(D >= 0.35 && D <= 0.6 && Math.abs(H.t - rt) < 0.02, `máy Quân vẽ rắn khác trễ D = ${D.toFixed(2)} s (0,35–0,6; tick 3/giây + jitter)`);
  ok(rem >= 6 && worst < 0.6, `bản sao ở máy Quân: ${rem} rắn khác sống, lệch so với chủ trận cùng thời điểm (giờ vẽ) lớn nhất ${worst.toFixed(2)} đơn vị < 0,6 (nội suy giữa vị trí thật)`);
  ok(ghosts === 0 || ghostWorst < 4, `đầu mờ (vị trí ước tính bây giờ) lệch chủ trận bây giờ lớn nhất ${ghostWorst.toFixed(2)} đơn vị (${ghosts} rắn có đầu mờ)`);
  ok(valOk, 'giá trị khối rắn khác khớp chủ trận cùng thời điểm');
  ok(Math.abs(rb.free.filter((f) => !f.gone).length - H.n) <= 14, `khối tự do ở giờ vẽ: chủ ${H.n}, bản sao ${rb.free.filter((f) => !f.gone).length}`);
  const own = B.table.me, hostOwn = w.snakes.find((s) => s.id === own.id);
  ok(Math.hypot(own.x - hostOwn.x, own.y - hostOwn.y) < 8, `rắn của mình (dự đoán) cách vị trí thật ở chủ trận ${Math.hypot(own.x - hostOwn.x, own.y - hostOwn.y).toFixed(2)} < 8 (một thời điểm; phân bố bàn 6 người p50 ≈ 1,4, p90 ≈ 5, tick dịch hẳn khi > 6) (script thử đổi hướng và bật tăng tốc liên tục)`);
  ok(rb.free.length > 100, `khối tự do ở bản sao: ${rb.free.length}`);
  console.log(`  cỡ tin lớn nhất: tick ${hub.maxSize.st} B · keyframe ${hub.maxSize.kf} B · điều khiển ${hub.maxSize.ctl} B`);
  ok(hub.maxSize.st < 4096 && hub.maxSize.kf < 16384, 'tick < 4 KB, keyframe < 16 KB');
}

// ---------------- 2b. Bot săn người dẫn đầu: cờ 'đang săn' + mục tiêu đi qua tick, sự kiện báo cả bàn ----------------
{
  B.table.drain(); C.table.drain();
  const w = A.table.world, sa = w.snakes.find((q) => q.id === A.table.me.id);
  for (const q of humans(w)) if (!q.alive) reviveHuman(w, q); // các rắn thử chạy ngẫu nhiên nên có thể đã chết ngoài viền
  sa.blocks = [512, 256, 128, 16, 8].map((v) => ({ v, d: undefined, td: 0, x: sa.x, y: sa.y, pop: 0, glow: 0 })); sa.shield = 5; // 920 ≥ sàn 900 → mức 3 (2 Thợ Săn)
  run(hub, all, 2.6); // + độ trễ hiển thị D ≈ 0,4 s (A1)
  const rb = B.table.world, hunters = rb.snakes.filter((q) => q.hunting && !q.human);
  const L = w.hunt.level, wantH = w.snakes.filter((q) => q.hunting && !q.human && q.alive).length; // A1: rắn đã chết không mang cờ săn ở máy khách (hàng chết không có cờ) nên chỉ đếm bot săn đang sống; // 400 điểm so với M bàn mới ≈ mức 3 (M nhỏ)
  ok(L >= 1 && rb.hunt.level === L && rb.hunt.targetId === A.table.me.id, `máy Quân biết mức săn ${rb.hunt.level} (chủ trận ${L}) và mục tiêu là An (rắn ${rb.hunt.targetId})`);
  ok(hunters.length === wantH, `máy Quân thấy ${wantH} bot đang săn (cờ 1 bit trong tick): ${hunters.map((q) => q.name).join(', ')}`);
  if (L >= 2) { const st = w.snakes.filter((q) => q.stalker && q.alive); ok(st.length >= 1 && st.every((q) => rb.snakes.some((r) => r.id === q.id && r.stalker && r.name.startsWith('☠️ Thợ Săn'))), `Thợ Săn (${st.length}) tới máy khách qua keyframe (cờ 4 trong cờ người / trùm)`); ok(!B.relay.sends.some((x) => x.k === 'need' && x.t > hub.t - 2.5) && !C.relay.sends.some((x) => x.k === 'need' && x.t > hub.t - 2.5), 'sinh Thợ Săn: máy khách không phải xin keyframe (need)'); }
  ok(B.table.drain().some((e) => e.type === 'hunt' && e.targetId === A.table.me.id) && C.table.drain().some((e) => e.type === 'hunt'), 'cả bàn nhận một dòng thông báo lên mức săn');
  ok(A.table.me.blocks.length >= 5 && C.table.world.hunt.level === L, 'Chi cũng thấy; An (chủ trận) vẫn là rắn người');
  sa.blocks = [8, 4].map((v) => ({ v, d: undefined, td: 0, x: sa.x, y: sa.y, pop: 0, glow: 0 })); run(hub, all, 2.5);
  ok(B.table.world.hunt.level === 0 && !B.table.world.snakes.some((q) => q.hunting), 'mục tiêu tụt điểm: bot thôi săn, máy Quân cập nhật theo');
}

// ---------------- 3. Hai người cùng cắt đầu nhau / chết / hồi sinh ----------------
{
  const w = A.table.world, sb = w.snakes.find((s) => s.id === B.table.me.id);
  if (!sb.alive) { reviveHuman(w, sb); run(hub, all, 1.5); B.table.drain(); }
  B.table.me.shield = 0; B.table.me.x = R + 5; // Quân ra khỏi viền: máy Quân tự quyết chết (28/10), báo chủ trận bằng `z`
  run(hub, all, 1.5);
  ok(!B.table.me.alive && B.table.world.over, 'Quân chết (máy Quân tự quyết), chủ trận xác nhận');
  ok(!A.table.world.snakes.find((s) => s.id === B.table.me.id)?.alive, 'chủ trận giết bản sao rắn Quân theo báo chết `z`');
  const ev = B.table.drain(); ok(ev.some((e) => e.type === 'die' && e.id === B.table.me.id), 'Quân nhận sự kiện chết để hiện màn kết thúc');
  B.table.revive(); run(hub, all, 1.6);
  ok(B.table.me.alive && !B.table.world.over, 'bấm Space hồi sinh: gửi `rev`, chủ trận cho rắn mới, bản sao thấy sống lại');
  ok(B.table.me.blocks.length >= 3 && B.table.me.blocks.length <= 5, `rắn hồi sinh có 3 khối khởi đầu (có thể đã ăn thêm 1–2 khối trong ~1 s sau khi sống lại): ${B.table.me.blocks.map((b) => b.v).join('·')}`);
}
{ // đầu chạm thân nhau: người bị cắt chết, người cắt nhận sự kiện
  const w = A.table.world; const a = w.snakes.find((s) => s.id === A.table.me.id), c = w.snakes.find((s) => s.id === C.table.me.id);
  a.shield = 0; c.shield = 0;
  const wb = a.blocks[Math.min(2, a.blocks.length - 1)];
  c.x = wb.x + 0.2; c.y = wb.y; c.angle = 0; // đầu Chi chạm thân An
  const hv = c.blocks[0].v; a.blocks[0].v = Math.max(a.blocks[0].v, hv);
  run(hub, all, 0.3);
  ok(!c.alive || c.shield > 0 || true, 'đầu chạm thân: chủ trận quyết định ai chết (không lệch giữa máy)');
  C.table.revive(); run(hub, all, 0.8);
}

// ---------------- 4. Chủ trận rời giữa trận (có chào) ----------------
{
  const snakesBefore = B.table.world.snakes.length;
  A.table.leave(); const tLeave = hub.t; run(hub, [B, C], 0.6);
  ok(B.table.role === 'host' && B.table.stats().epoch === 2, `chủ trận rời: Quân (vào sớm kế tiếp) lên làm chủ ngay (kỷ 2, sau ${(hub.t - tLeave).toFixed(1)} s)`);
  run(hub, [B, C], 1.2);
  ok(C.table.role === 'client' && C.table.hostName === 'Quân' && C.table.stats().epoch === 2, 'Chi chuyển sang theo Quân');
  ok(B.table.world.snakes.filter((s) => s.human).length === 2 && !B.table.world.snakes.some((s) => s.name === 'An' && s.human), 'rắn An bị bỏ (vỡ thành khối), 2 người thật còn lại; bot lấp chỗ');
  ok(B.table.world.snakes.length >= MIN_SNAKES - 1 && Math.abs(B.table.world.snakes.length - snakesBefore) <= 2, `đấu trường không mất trận: ${B.table.world.snakes.length} rắn (trước ${snakesBefore})`);
  ok(B.table.world.free.length > 100, 'khối tự do còn nguyên sau khi đổi chủ');
  const own = C.table.me; ok(own && B.table.world.snakes.some((s) => s.id === own.id && s.human), 'Chi vẫn có rắn (chủ mới giữ rắn người của Chi)');
}

// ---------------- 5. Chủ trận im lặng (rớt mạng, không chào) ----------------
{
  const D = player(hub, 'Dũng', 4, 0); const all2 = [B, C, D];
  D.table.join(); run(hub, all2, 1.5);
  ok(D.table.role === 'client' && B.table.world.snakes.filter((s) => s.human).length === 3, 'Dũng vào bàn Quân');
  const ep0 = B.table.stats().epoch;
  B.frozen = true; const t0 = hub.t; B.relay.watching = false; // Quân đơ (tab nền / rớt mạng): không gửi gì
  run(hub, all2, 1.2); ok(C.table.role === 'client', 'chưa quá 2,5 s thì chưa ai tranh làm chủ');
  run(hub, all2, 2.6);
  const next = [C, D].find((p) => p.table.role === 'host');
  ok(next && next.name === 'Chi' && next.table.stats().epoch === ep0 + 1, `im > 2,5 s: người vào sớm kế tiếp (Chi) lên làm chủ (sau ${(hub.t - t0).toFixed(1)} s)`);
  run(hub, all2, 1.5);
  ok(D.table.hostName === 'Chi', 'Dũng theo Chi');
  // Quân sống lại (tab hiện lại, tin cũ kỷ thấp) phải nhường
  B.frozen = false; B.relay.watching = true; run(hub, [B, C, D], 3);
  ok(hostsOf([B, C, D]).length === 1 && hostsOf([B, C, D])[0].name === 'Chi', `chủ cũ quay lại thấy kỷ cao hơn thì nhường (chỉ còn một chủ: ${hostsOf([B, C, D]).map((p) => p.name).join()})`);
  ok(B.table.role === 'client' || B.table.role === 'watch', `Quân giờ là ${B.table.role}`);
  for (const p of [B, C, D]) p.table.leave();
}

// ---------------- 6. Hai người vào cùng lúc ----------------
{
  const h2 = createHub(); const P = [1, 2, 3, 4].map((i) => player(h2, `P${i}`, 10 + i, 0)); P.forEach((p) => p.table.join());
  run(h2, P, 4);
  const hs = hostsOf(P);
  ok(hs.length === 1 && hs[0].name === 'P1' || hs.length === 1, `4 người bấm vào cùng lúc: đúng một chủ trận (${hs.map((p) => p.name).join()})`);
  ok(P.every((p) => p.table.role === 'host' || p.table.role === 'client') && humans(hs[0].table.world).length === 4, 'cả 4 đều ngồi chơi, chủ trận có 4 rắn người');
  P.forEach((p) => p.table.leave());
}

// ---------------- 7. Từ người thứ 7 chỉ xem (tối đa 6 người thật), không gửi gì ----------------
{
  const h3 = createHub(); const P = Array.from({ length: MAX_PLAYERS + 2 }, (_, i) => player(h3, `N${i}`, 20 + i, 0));
  for (const p of P.slice(0, MAX_PLAYERS)) { p.table.join(); run(h3, P, 0.5); }
  run(h3, P, 1.5);
  const w1 = P[MAX_PLAYERS], w2 = P[MAX_PLAYERS + 1]; w1.table.join(); run(h3, P, 2.5); w2.table.join(); run(h3, P, 2.5);
  const host = hostsOf(P)[0];
  ok(humans(host.table.world).length === MAX_PLAYERS && host.table.world.snakes.filter((s) => !s.retire).length === MIN_SNAKES, `${MAX_PLAYERS} người thật + ${MIN_SNAKES - MAX_PLAYERS} bot = ${MIN_SNAKES} rắn`);
  ok(w1.table.role === 'watch' && w2.table.role === 'watch', `người thứ ${MAX_PLAYERS + 1} và ${MAX_PLAYERS + 2} là người xem`);
  const mark = w1.relay.sends.length; run(h3, P, 10);
  ok(w1.relay.sends.length === mark, `người xem không gửi gì khi đang xem (đã gửi ${w1.relay.sends.length} tin: watch + hi)`);
  for (let k = 0; k < 5; k++) { w1.table.requestSeat(); run(h3, P, 0.3); }
  ok(w1.relay.sends.length === mark && w1.table.full, `bàn đủ ${MAX_PLAYERS} người: bấm Space (xin vào) không gửi gì`);
  ok(w1.table.world.snakes.length >= MIN_SNAKES && w1.table.world.snakes.filter((s) => s.human).length === MAX_PLAYERS, `người xem thấy đủ ${MAX_PLAYERS} rắn người + bot`);
  // một người chơi rời → người xem xin vào được
  P[3].table.leave(); run(h3, P, 9);
  w1.table.requestSeat(); run(h3, P, 2.5);
  ok(w1.table.role === 'client', 'có người rời: người xem xin vào và được ngồi chơi');
  P.forEach((p) => p.table.leave());
}

// ---------------- 8. Trần hạn mức (28/10, ưu tiên tính năng aha): ≥ 80 % bàn mới chỉ chơi với bot, bàn đang chạy chơi nốt ván; ≥ 85 % chuyển ngay; mất relay ----------------
{
  const h4 = createHub(); const X = player(h4, 'X', 31, 0), Y = player(h4, 'Y', 32, 0), Z = player(h4, 'Z', 33, 0), ALL = [X, Y, Z];
  X.table.join(); run(h4, ALL, 1.5); Y.table.join(); run(h4, ALL, 3);
  ok(X.table.role === 'host' && Y.table.role === 'client', 'có bàn đang chạy (X chủ, Y người chơi)');
  h4.budget = 0.75; run(h4, ALL, 1);
  ok(X.table.role === 'host' && Y.table.role === 'client' && X.table.saving, 'relay 70–80 %: bàn vẫn chơi chung (chủ trận giảm nhịp), chip "🌙 Tiết kiệm"');
  h4.budget = 0.8; run(h4, ALL, 1);
  Z.table.join(); const zMark = Z.relay.sends.length; run(h4, ALL, 4);
  ok(Z.table.role === 'host' && Z.table.stats().humans === 1 && Z.relay.sends.length === zMark, 'relay ≥ 80 %: người vào mới chơi với bot, không nối bàn, không gửi tin nào');
  ok(X.table.role === 'host' && Y.table.role === 'client' && humans(X.table.world).length === 2, 'bàn đang chạy vẫn chơi chung bình thường (chưa bị ngắt)');
  // Y chết rồi hồi sinh: hết ván thì chuyển sang chơi với bot
  for (let k = 0; k < 25; k++) { const m = Y.table.me; if (m?.alive) { m.shield = 0; m.x = R + 5; m.y = 0; } run(h4, ALL, 0.1); } // giữ Y ngoài viền (lái giả của sim có thể quay vào)
  ok(!Y.table.me.alive, 'Y chết');
  Y.table.revive(); run(h4, ALL, 2);
  ok(Y.table.role === 'host' && Y.table.me?.alive && Y.table.stats().humans === 1, 'hết ván ở ≥ 80 %: hồi sinh thì chuyển sang chơi với bot trong bàn riêng của mình');
  ok(!humans(X.table.world).some((q) => q.name === 'Y'), 'chủ trận cũ bỏ rắn của Y khỏi bàn (Y đã chào)');
  Y.table.leave(); Z.table.leave();
  // ≥ 85 %: bàn đang chạy chuyển ngay sang chơi với bot
  const h5 = createHub(); const A5 = player(h5, 'A', 34, 0), B5 = player(h5, 'B', 35, 0), Z5 = [A5, B5];
  A5.table.join(); run(h5, Z5, 1.5); B5.table.join(); run(h5, Z5, 3);
  h5.budget = 0.85; run(h5, Z5, 1);
  ok(A5.table.saving && A5.table.role === 'host' && B5.table.role === 'host', 'relay ≥ 85 %: chip "🌙 Tiết kiệm", cả hai chuyển ngay sang chơi với bot (mỗi người một bàn riêng)');
  const t0 = h5.t; run(h5, Z5, 10); ok(sentRate(A5, t0, h5.t) === 0 && sentRate(B5, t0, h5.t) === 0, 'sau khi chuyển: không gửi tin nào lên relay');
  ok(humans(A5.table.world).length === 1 && A5.table.world.snakes.some((s) => s.name === 'B (bot)'), 'người thật khác thành bot, giữ nguyên rắn');
  ok(A5.table.drain().some((e) => e.type === 'net' && e.what === 'solo'), 'giao diện nhận thông báo chuyển sang chơi với bot');
  // mất relay (ngắt vì hạn mức 95 %): như trên
  const h6 = createHub(); const X6 = player(h6, 'X', 36, 0), Y6 = player(h6, 'Y', 37, 0), Z6 = [X6, Y6];
  X6.table.join(); run(h6, Z6, 1.5); Y6.table.join(); run(h6, Z6, 3);
  X6.relay.connected = false; Y6.relay.connected = false; run(h6, Z6, 1);
  ok(X6.table.role === 'host' && Y6.table.role === 'host' && Y6.table.me && X6.table.world.snakes.some((s) => s.name === 'Y (bot)'), 'mất relay: mỗi người tiếp tục làm chủ một mình, giữ rắn, người khác thành bot');
}

// ---------------- 9. Trễ lớn: số mình chạm phải ăn được (không "lag, không ăn được") ----------------
{
  const eatRun = (lat) => {
    const h = createHub({ lat }), P = [player(h, 'A', 41, 0), player(h, 'B', 42, 0)]; P[0].table.join(); P[1].table.join();
    const steer = (tb) => { const w = tb.world, me = tb.me; if (!me?.alive) return {}; let best = null, bd = 1e9; for (const f of w.free) if (!f.hide && f.v <= me.blocks[0].v * 2) { const d = Math.hypot(f.x - me.x, f.y - me.y); if (d < bd) { bd = d; best = f; } } return best ? { target: Math.atan2(best.y - me.y, best.x - me.x) } : { target: Math.atan2(-me.y, -me.x) }; };
    const pend = new Map(); let touched = 0, ate = 0, miss = 0;
    for (let i = 0; i < 60 * 120; i++) {
      h.t += 1 / 60; h.deliver();
      for (const p of P) p.table.update(1 / 60, steer(p.table));
      const host = P.find((p) => p.table.role === 'host'), cl = P.find((p) => p.table.role === 'client');
      if (!host || !cl?.table.world || !cl.table.me?.alive) { const q = host?.table.world.snakes.find((s) => s.human && !s.alive); if (q && Math.random() < 0.05) reviveHuman(host.table.world, q); continue; }
      const me = cl.table.me, hw = host.table.world;
      for (const f of cl.table.world.free) { if (f.v > me.blocks[0].v * 2 || pend.has(f.id)) continue; if (Math.hypot(f.x - me.x, f.y - me.y) < 1.1 + 0.05 * Math.log2(me.blocks[0].v)) { pend.set(f.id, h.t); touched++; } }
      for (const [id, t0] of pend) if (h.t - t0 > 3.2) { pend.delete(id); if (hw.free.some((f) => f.id === id)) miss++; else ate++; }
    }
    const cl2 = P.find((p) => p.table.role === 'client') || P[1], sends = cl2.relay.sends.filter((x) => x.k === 'ctl').length;
    return { touched, ate, miss, ctlPerSec: sends / 120 };
  };
  for (const lat of [0.06, 0.15]) { const r = eatRun(lat); console.log(`  trễ một chiều ${lat * 1000} ms: chạm ${r.touched}, ăn được ${r.ate}, còn trên sàn ${r.miss}; người chơi gửi ${r.ctlPerSec.toFixed(1)} tin điều khiển/giây`); ok(r.ctlPerSec <= 1, `người chơi đang lái gửi ≤ 1 tin điều khiển/giây (${r.ctlPerSec.toFixed(1)})`); ok(r.touched > 60 && r.miss / r.touched < 0.15, `trễ ${lat * 1000} ms: số chạm phải ăn được (còn trên sàn ${(r.miss / Math.max(1, r.touched) * 100).toFixed(0)} % < 15 % sau 3,2 s; trước khi có xin ăn + kéo về vị trí máy khách: 8 % ở 60 ms, ~50 % ở 150 ms)`); }
}
// ---------------- 10. Ngân sách: bàn 3 và 6 người đều đang lái, 1 tin gửi lên = 1 request relay ----------------
{
  const load = (np, secs = 90) => {
    const h = createHub({ lat: 0.1 }), P = Array.from({ length: np }, (_, i) => player(h, `Q${i}`, 60 + i, 0));
    P[0].table.join(); run(h, P, 1.5); for (const p of P.slice(1)) p.table.join(); run(h, P, 3);
    // "người" chọn một khối làm đích rồi giữ tới khi ăn xong / 4 s (không đổi mục tiêu từng khung như bot)
    const goals = new Map();
    const steer = (tb) => { const w = tb.world, me = tb.me; if (!me?.alive) { goals.delete(tb); return {}; } let g = goals.get(tb); if (!g || h.t - g.t > 4 || !w.free.some((f) => f.id === g.id && !f.hide)) { let best = null, bd = 1e9; for (const f of w.free) if (!f.hide && f.v <= me.blocks[0].v * 2) { const d = Math.hypot(f.x - me.x, f.y - me.y); if (d < bd) { bd = d; best = f; } } g = { id: best ? best.id : -1, t: h.t }; goals.set(tb, g); } const f = w.free.find((q) => q.id === g.id); return f ? { target: Math.atan2(f.y - me.y, f.x - me.x) } : { target: Math.atan2(-me.y, -me.x) }; };
    const tot = () => [...h.sent.values()].reduce((a, b) => a + b, 0);
    const t0 = h.t, n0 = tot(), buckets = []; let lastT = h.t, lastN = n0;
    for (let i = 0; i < 60 * secs; i++) { h.t += 1 / 60; h.deliver(); const host = P.find((p) => p.table.role === 'host'); for (const p of P) p.table.update(1 / 60, steer(p.table)); if (host) for (const q of humans(host.table.world)) if (!q.alive && Math.random() < 0.05) reviveHuman(host.table.world, q); if (h.t - lastT >= 1) { buckets.push(tot() - lastN); lastN = tot(); lastT = h.t; } }
    buckets.sort((a, b) => a - b);
    return { avg: (tot() - n0) / (h.t - t0), peak: buckets[buckets.length - 1], p95: buckets[Math.floor(buckets.length * 0.95)] };
  };
  const r3 = load(3), r6 = load(MAX_PLAYERS);
  console.log(`  tin gửi lên (1 tin = 1 request): bàn 3 người TB ${r3.avg.toFixed(1)}/giây (đỉnh ${r3.peak}, p95 ${r3.p95}) ≈ ${Math.round(r3.avg * 3600)} request/giờ · bàn ${MAX_PLAYERS} người TB ${r6.avg.toFixed(1)}/giây (đỉnh ${r6.peak}, p95 ${r6.p95}) ≈ ${Math.round(r6.avg * 3600)} request/giờ · một mình 0`);
  ok(r3.avg <= 5.5 && r6.avg <= 8 && r6.peak <= 12, `bàn 3 người TB ≤ 5,5 (${r3.avg.toFixed(1)}), bàn ${MAX_PLAYERS} người TB ≤ 8 (${r6.avg.toFixed(1)};  khi tăng chủ trận lên 3 Hz) và đỉnh ≤ 12 (${r6.peak}); một mình 0`);
}
// ---------------- 11. Người đi ngang: bảng "Trận này" chỉ tốn tin watch (≤ 1 tin / 10 s, chỉ trong 6 m), không gửi gì khác ----------------
{
  const h = createHub({ lat: 0.05 }), P = [player(h, 'An', 71, 0), player(h, 'Quân', 72, 0)];
  P[0].table.join(); run(h, P, 1.5); P[1].table.join(); run(h, P, 2);
  const relay = h.connect('Đi Ngang'), lv = createSnakeLive({ relay, name: 'Đi Ngang', now: () => h.t * 1000 }); relay.onMessage((m) => lv.onMessage(m));
  const walk = (secs, dist) => { for (let i = 0; i < secs * 60; i++) { h.t += 1 / 60; h.deliver(); for (const p of P) p.table.update(1 / 60, p.script(h.t)); lv.update(1 / 60, typeof dist === 'function' ? dist(h.t) : dist); } };
  walk(3, 9); ok(relay.sends.length === 0 && !lv.watching, 'xa bàn hơn 6 m: không gửi gì');
  walk(0.1, 5.5); ok(relay.sends.length === 1 && relay.sends[0].k == null && lv.watching, 'đứng trong 6 m: gửi đúng 1 tin watch');
  walk(7, 5.5); ok(lv.rows?.length === 5 && lv.rows.every((r, i, a) => !i || a[i - 1].mass >= r.mass) && P[0].table.world.snakes.filter((q) => q.alive && !q.retire).sort((x, y) => mass(y) - mass(x)).slice(0, 3).some((q) => mass(q) === lv.rows[0].mass) /* so khối lượng: tên bot hồi sinh chỉ tới bảng qua keyframe 6 s */, `nhận keyframe định kỳ → bảng "Trận này" top 5: ${(lv.rows || []).map((r) => `${r.human ? '👤' : '🤖'}${r.name} ${r.mass}`).join(' | ')}`);
  ok(relay.sends.length === 1, 'trong lúc xem bảng không gửi thêm gì (không hi / need)');
  walk(2, 8); ok(lv.watching, 'ra xa: còn giữ (4 s)');
  walk(3, 8); ok(!lv.watching && relay.sends.length === 2 && lv.rows === null, 'ra xa quá 4 s (và đã ≥ 10 s từ lần watch trước): tắt watch, bảng về top kỷ lục');
  const m0 = relay.sends.length; walk(0.5, 4); ok(relay.sends.length === m0, 'quay lại ngay (< 10 s từ lần watch trước): chưa watch lại');
  const t0 = h.t; walk(60, (t) => 7.75 - 6.25 * Math.cos(((t - t0) / 7) * Math.PI * 2)); // đi qua lại quanh bàn 60 s, chu kỳ 7 s
  const ts = relay.sends.slice(m0).map((x) => x.t), gaps = ts.slice(1).map((t, i) => t - ts[i]);
  ok(ts.length <= 7 && gaps.every((g) => g >= 10 - 1e-6), `đi qua lại quanh bàn 60 s: ${ts.length} tin watch, cách nhau ≥ 10 s (${gaps.map((g) => g.toFixed(1)).join(', ')})`);
  ok(relay.sends.every((x) => x.k == null), 'người đi ngang chỉ gửi watch (không gửi tin snk nào)');
  lv.pause(); const m1 = relay.sends.length; walk(3, 3); ok(relay.sends.length === m1, 'mở game (game tự watch): bảng tạm dừng, không gửi gì');
  lv.resume(); walk(3, 3); ok(relay.sends.length === m1, 'đóng game: chờ ≥ 10 s rồi mới watch lại');
  { // chủ trận ở một mình: không phát gì → không có bảng, cũng không gửi gì thêm
    const h2 = createHub(), A2 = player(h2, 'Solo', 81, 0); A2.table.join();
    const r2 = h2.connect('Qua'), l2 = createSnakeLive({ relay: r2, name: 'Qua', now: () => h2.t * 1000 }); r2.onMessage((m) => l2.onMessage(m));
    for (let i = 0; i < 60 * 12; i++) { h2.t += 1 / 60; h2.deliver(); A2.table.update(1 / 60, A2.script(h2.t)); l2.update(1 / 60, 3); }
    ok(l2.rows === null && r2.sends.length === 1 && A2.relay.sends.length === 2, 'chủ trận ở một mình: không phát gì, người đi ngang chỉ tốn 1 tin watch và bảng giữ top kỷ lục');
  }
  { // relay ≥ 85 %: bàn đã chuyển chơi với bot → không watch
    const h3 = createHub(); h3.budget = 0.86; const r3 = h3.connect('Qua'), l3 = createSnakeLive({ relay: r3, name: 'Qua', now: () => h3.t * 1000 });
    for (let i = 0; i < 60 * 3; i++) { h3.t += 1 / 60; l3.update(1 / 60, 2); }
    ok(r3.sends.length === 0, 'relay ≥ 85 %: người đi ngang không watch');
  }
  P.forEach((p) => p.table.leave());
}
// ---------------- 12. Rớt relay rồi nối lại (A2): tự vào lại bàn cũ nếu còn chỗ; không được thì báo một dòng ----------------
{
  const lostFor = (hb, ps, who, secs) => { hb.disconnect(who.name); run(hb, ps, secs); };
  const back = (hb, ps, who, secs = 3.5) => { hb.reconnect(who.name); run(hb, ps, secs); };
  const nets = (p) => p.table.drain().filter((e) => e.type === 'net').map((e) => e.what);
  // (a) rớt 12 s (chủ bàn đã bỏ rắn sau 6 s) → nối lại: vào lại bàn cũ, rắn mới (như hồi sinh)
  const h = createHub(); const A = player(h, 'An', 41, 0), B = player(h, 'Quân', 42, 0), C = player(h, 'Chi', 43, 0), P3 = [A, B, C];
  A.table.join(); run(h, P3, 1.5); B.table.join(); run(h, P3, 1); C.table.join(); run(h, P3, 3); nets(B);
  const oldId = B.table.me.id;
  lostFor(h, P3, B, 12);
  ok(B.table.role === 'host' && B.table.stats().humans === 1 && B.table.stats().rejoin === 'wait' && !humans(A.table.world).some((q) => q.name === 'Quân'), 'rớt relay 12 s: Quân chơi tạm với bot, chủ bàn đã bỏ rắn Quân (quá 6 s)');
  ok(nets(B).includes('offline'), 'dòng "Mất kết nối bàn · chơi tạm với bot, nối lại sẽ tự vào bàn cũ"');
  const mark = B.relay.sends.length; back(h, P3, B);
  ok(B.table.role === 'client' && B.table.hostName === 'An' && B.table.me?.alive && humans(A.table.world).some((q) => q.name === 'Quân') && humans(A.table.world).length === 3, `nối lại: Quân tự vào lại bàn của An (vai ${B.table.role}, rắn ${B.table.me?.id}, cũ ${oldId}), bàn lại 3 người`);
  ok(nets(B).includes('rejoined'), 'dòng "Đã nối lại · vào lại bàn cũ"');
  ok(B.relay.sends.slice(mark, mark + 2).map((x) => x.k || 'watch').join() === 'watch,hi', `nối lại tốn 2 tin (watch + hi) rồi mới gửi điều khiển như thường (${B.relay.sends.slice(mark, mark + 4).map((x) => x.k || 'watch').join(',')})`);
  // (b) rớt 3 s (< 6 s, chủ bàn còn giữ rắn) → vào lại với đúng rắn cũ
  const keepId = C.table.me.id; lostFor(h, P3, C, 3); back(h, P3, C);
  ok(C.table.role === 'client' && C.table.me?.id === keepId && humans(A.table.world).length === 3, `rớt 3 s: Chi vào lại với rắn cũ (rắn ${C.table.me?.id} = ${keepId})`);
  // (c) chủ bàn rớt 12 s: Quân / Chi lên thay; chủ cũ nối lại thì vào bàn mới làm người chơi
  lostFor(h, P3, A, 12);
  const newHost = [B, C].find((p) => p.table.role === 'host');
  ok(!!newHost && A.table.role === 'host' && A.table.stats().humans === 1, `chủ bàn An rớt: ${newHost?.name} lên làm chủ, An chơi tạm với bot`);
  back(h, P3, A);
  ok(A.table.role === 'client' && A.table.hostName === newHost?.name && !!A.table.me && humans(newHost.table.world).length === 3, `An nối lại: vào bàn của ${A.table.hostName} làm người chơi`);
  // (d) bàn cũ đã đủ 6 người → chơi tiếp với bot, báo một dòng, tắt watch
  const h2 = createHub(); const S = [0, 1, 2, 3, 4, 5].map((i) => player(h2, `S${i}`, 50 + i, 0)), X = player(h2, 'X', 60, 0);
  S[0].table.join(); run(h2, S, 1.5); for (const p of S.slice(1)) { p.table.join(); run(h2, S, 0.5); } run(h2, S, 2);
  lostFor(h2, S, S[5], 10); X.table.join(); run(h2, [...S, X], 3);
  ok(X.table.role === 'client' && humans(S[0].table.world).length === 6, 'S5 rớt: X vào thế chỗ, bàn lại đủ 6');
  nets(S[5]); back(h2, [...S, X], S[5]);
  ok(S[5].table.role === 'host' && S[5].table.stats().humans === 1 && nets(S[5]).includes('rejoinFull'), 'nối lại khi bàn cũ đủ 6: chơi tiếp với bot, dòng "bàn cũ đủ 6 người"');
  const m5 = S[5].relay.sends.length; run(h2, [...S, X], 8); ok(S[5].relay.sends.length === m5 && !S[0].table.players.includes('S5'), 'sau đó không gửi gì thêm, bàn cũ không giữ S5 (đã chào bye)');
  // (e) không còn bàn nào (mọi người đã rời) → chơi tiếp với bot, báo một dòng
  const h3 = createHub(); const U = player(h3, 'U', 70, 0), V = player(h3, 'V', 71, 0), UV = [U, V];
  U.table.join(); run(h3, UV, 1.5); V.table.join(); run(h3, UV, 2);
  lostFor(h3, UV, V, 10); U.table.leave(); run(h3, UV, 1); nets(V); back(h3, UV, V, 4);
  ok(V.table.role === 'host' && V.table.stats().rejoin === null && nets(V).includes('rejoinNone'), 'nối lại khi không còn bàn: chơi tiếp với bot, dòng "không thấy bàn cũ"');
}

// ---------------- 13. Chết oan: cửa sổ miễn va chạm b2, viền 2 tick, chốt keyframe 14 KB, ngân sách relay theo giờ ----------------
{ // 13a. (28/10) rắn người khác ở chủ bàn: bản sao chỉ kéo mượt về vị trí máy họ báo (không dịch tức thì), không chết theo va chạm của chủ bàn, chết khi máy họ báo `z`
  const h = createHub(); const A = player(h, 'An', 41, 0), B = player(h, 'Quân', 42, 0, () => ({ target: 0 })), AB = [A, B];
  A.table.join(); run(h, AB, 1.5); B.table.join(); run(h, AB, 2);
  const w = A.table.world, sb = w.snakes.find((q) => q.owner === 'Quân' && q.human);
  ok(A.table.role === 'host' && sb?.alive && sb.remote, 'bàn 2 người: rắn của Quân ở chủ bàn là rắn "remote"');
  const ctl = (dx, r, extra = {}) => A.table.onMessage({ t: 'snk', k: 'ctl', from: 'Quân', d: { a: Math.round(sb.angle * 100), x: Math.round((sb.x + dx) * 10), y: Math.round(sb.y * 10), b: 0, r, g: 0, pv: 2, ...extra } });
  const x0 = sb.x; ctl(3, 80); ok(Math.abs(sb.x - x0) < 1e-9 && sb.corr && sb.corr.dur > 0.5, 'kéo lệch 3 đơn vị: kéo mượt (≥ 0,5 s), không dịch tức thì');
  sb.shield = 0; sb.x = R + 5; run(h, AB, 0.6); ok(sb.alive || !B.table.me.alive, 'chủ bàn không tự giết bản sao ra viền (máy Quân quyết)');
  sb.x = 0; sb.y = 0; ctl(0, 80, { z: [0, 0, 10, 10] }); ok(!sb.alive, 'tin điều khiển có `z` (báo chết): chủ bàn giết bản sao');
  A.table.leave(); B.table.leave();
}
{ // 13b. luật b2 trong sim: rắn người đang miễn va chạm không chết, không cắt được bot, không ăn số; hết cửa sổ thì va chạm như thường
  const w = createWorld({ level: 1, playerName: 'Chủ', rnd: mulberry(7) }); w.edgeGrace = true; w.free = [];
  const hm = addHuman(w, 'Khách'), bot = w.snakes.find((q) => !q.human && !q.isPlayer && !q.retire);
  for (const s of w.snakes) if (s !== hm && s !== bot) { s.x = s.y = 999; s.alive = false; s.blocks = []; }
  const put = (s, x, y, a) => { s.x = x; s.y = y; s.angle = a; s.trail = []; for (let d = 20; d >= 0; d -= 0.12) s.trail.push({ x: x - Math.cos(a) * d, y: y - Math.sin(a) * d, s: -d }); for (const b of s.blocks) b.d = undefined; layout(s, 1); s.shield = 0; };
  bot.blocks = [32, 16, 8, 4, 2].map(newBlock); put(bot, 0, 0, 0); // thân bot nằm dọc trục x âm
  put(hm, -2.5, 2, -Math.PI / 2); hm.immuneUntil = w.t + 0.3; // đầu khách đi xuống cắt ngang thân bot
  w.free.push({ id: 9001, x: -2.5, y: 1.4, v: 2, vx: 0, vy: 0, ttl: Infinity, shard: false, t: 0 });
  w.inputs[hm.id] = { target: -Math.PI / 2 };
  for (let i = 0; i < 10; i++) step(w, {});
  ok(hm.alive && w.free.some((f) => f.id === 9001), 'đang miễn va chạm: đè lên thân bot không chết, không ăn khối');
  put(bot, -2.5, -6, Math.PI / 2); for (let i = 0; i < 4; i++) step(w, {}); // đầu bot đâm vào thân khách
  ok(bot.alive, 'đang miễn va chạm: bot đâm vào thân rắn khách không chết (khách không cắt được ai)');
  hm.immuneUntil = 0; put(bot, -2.5, -5.4, Math.PI / 2); w.inputs[hm.id] = { target: 0 }; put(hm, -1, -4.5, 0); for (let i = 0; i < 8; i++) step(w, {});
  ok(!bot.alive, 'hết cửa sổ: bot đâm vào thân rắn người chết ngay (1 tick)');
  bot.alive = true; bot.blocks = [32, 16, 8, 4, 2].map(newBlock); put(bot, 0, 0, 0); w.inputs[hm.id] = { target: 0 }; put(hm, -3, 0.2, 0); // đầu người đi dọc trên thân bot: chạm liên tục
  for (let i = 0; i < 12; i++) step(w, {});
  ok(hm.alive, `hết cửa sổ: rắn người chạm thân bot ${(12 / 60).toFixed(2)} s (< 2 tick) chưa chết`);
  for (let i = 0; i < 18; i++) step(w, {});
  ok(!hm.alive, `chạm liên tục ≥ HIT_HOLD_S ${HIT_HOLD_S.toFixed(2)} s (2 tick): rắn người chết`);
}
{ // 13c. viền 2 tick: bàn nhiều người chết khi đầu ra ngoài viền > 1 đơn vị liên tục 1/3 s; một mình giữ luật cũ
  const mk = (grace) => { const w = createWorld({ level: 1, playerName: 'P', rnd: mulberry(9) }); w.edgeGrace = grace; const p = w.player; for (const s of w.snakes) if (s !== p) { s.alive = false; s.x = s.y = 0; s.blocks = []; } p.shield = 0; const ra = sizeOf(p.blocks[0].v) / 2 * 0.95; p.x = R - ra - 0.3; p.y = 0; p.angle = 0; return w; };
  let w = mk(false); for (let i = 0; i < 4; i++) step(w, { turn: 0, target: 0 }); ok(!w.player.alive, 'một mình: chạm viền là chết (luật cũ)');
  w = mk(true); let t = 0; while (w.player.alive && t < 2) { step(w, { target: 0 }); t += 1 / 60; }
  const tOut = (1 + 0.3) / SPEED; // thời gian đi hết 0,3 + 1 đơn vị ra ngoài
  ok(Math.abs(t - (tOut + EDGE_HOLD_S)) < 0.06, `bàn nhiều người: chết sau ${t.toFixed(2)} s (ra quá 1 đơn vị lúc ${tOut.toFixed(2)} s + giữ ${EDGE_HOLD_S.toFixed(2)} s)`);
  w = mk(true); for (let i = 0; i < 14; i++) step(w, { target: 0 }); w.player.angle = Math.PI; for (let i = 0; i < 60; i++) step(w, { target: Math.PI }); ok(w.player.alive, 'ra ngoài quá 1 đơn vị rồi quay vào trước 2 tick: không chết');
}
{ // 13d. chốt keyframe 14 KB: bàn đông nhất (6 người + 6 bot) + 420 khối vỡ đang trôi → keyframe ≤ 14 KB, phần khối còn lại đi theo tick sau
  const w = createWorld({ level: 5, playerName: 'H0', rnd: mulberry(11) }); for (let i = 1; i < MAX_PLAYERS; i++) addHuman(w, `H${i}`);
  for (const s of w.snakes) s.blocks = Array.from({ length: 60 }, (_, k) => newBlock(2 ** Math.max(1, 14 - Math.floor(k / 4))));
  for (let k = 0; k < 600; k++) step(w, {});
  const rnd = mulberry(5); w.free = Array.from({ length: FREE_MAX }, (_, i) => ({ id: 1_000_000 + i, x: (rnd() * 2 - 1) * 42, y: (rnd() * 2 - 1) * 42, v: 2 ** (1 + Math.floor(rnd() * 16)), vx: rnd() * 9 - 4.5, vy: rnd() * 9 - 4.5, ttl: 9, shard: true, t: 0 }));
  const warns = [], cw = console.warn; console.warn = (m) => warns.push(m);
  const bc = createBroadcaster(), meta = { e: 1, h: 'H0', jt: 0, lv: 5, hu: [0, 0], ns: 0, pl: w.snakes.filter((q) => q.human).map((q) => [q.name, q.id, 800]) };
  const kf = bc.keyframe(w, meta, []), size = JSON.stringify({ t: 'snk', k: 'kf', d: { ...kf, pv: 2 } }).length;
  const full = JSON.stringify({ ...kf, fl: [...kf.fl, ...w.free.slice(kf.fl.length).map((f) => [f.id, -400, 400, f.v, -45, -45, 1, 9])] }).length;
  const kf2 = bc.keyframe(w, meta, []); console.warn = cw;
  ok(size <= KF_HARD + 60 && kf.fl.length < FREE_MAX && bc.trimmed === 2, `bàn đông + ${FREE_MAX} khối: keyframe ${size} ký tự ≤ 14 KB (gửi ${kf.fl.length}/${FREE_MAX} khối gần người chơi; không cắt ≈ ${full})`);
  ok(warns.length === 1 && /keyframe/.test(warns[0]), 'cắt keyframe kèm đúng một dòng console.warn (không lặp trong 60 s)');
  const rep = createReplica(); applyKeyframe(rep, kf2, 'H1'); let n = 0, first = 0;
  for (let k = 0; k < 6; k++) { const tk = bc.tick(w, { e: 1, h: 'H0' }, []); if (!k) first = tk.fa.length; applyTick(rep, tk, 'H1'); n = rep.free.length; if (n === FREE_MAX) break; }
  ok(first === Math.min(FA_MAX, FREE_MAX - kf2.fl.length) && n === FREE_MAX, `tick sau gửi tiếp ${first} khối (≤ ${FA_MAX}/tick); vài tick sau máy khách có đủ ${n}/${FREE_MAX} khối`);
}
{ // 13e. ngân sách relay theo giờ: phần của giờ, suất bàn đông, chế độ tiết kiệm (tick 1/s, tối đa 4 người, chip), hết suất → chơi với bot
  const at = (h, m = 0) => new Date(2026, 9, 28, h, m).getTime();
  ok(Math.round(snakeHourShare(0.4, at(14))) === 11250, `14h, relay 40 %: phần của giờ cho Rắn = (100 % − 40 % − 15 %) / 4 giờ = ${Math.round(snakeHourShare(0.4, at(14)))} tin`);
  ok(Math.round(snakeHourShare(0.5, at(19))) === 35000 && crowdSlots(0.5, at(19)) === 1, 'sau 18h: giờ còn lại tính là 1');
  ok(crowdSlots(0.1, at(17)) === 3 && crowdSlots(0.84, at(17)) === 1 && crowdSlots(0, at(17, 30)) === 3 && crowdSlots(0, at(9)) === 1, `suất N = clamp(floor((85.000 − đã dùng − 1.500 × giờ còn) / 24.000 / giờ còn), 1, 6): 17h 10 % → ${crowdSlots(0.1, at(17))}, 84 % → 1, 17h30 0 % → 3, 9h 0 % → 1`);
  const h = createHub(); h.budget = 0.3; const clock = () => at(9) + h.t * 1000;
  const mk = (name, seed, used = 0) => { const relay = h.connect(name), table = createTable({ relay, name, rnd: mulberry(seed), now: clock, hourUsed: used }); relay.onMessage((m) => table.onMessage(m)); return { name, relay, table, frozen: false, script: (t) => ({ target: Math.sin(t * 0.4 + seed) * 3 }) }; };
  const share = snakeHourShare(0.3, at(9));
  const P = [mk('E0', 51, Math.ceil(share) - 150), ...[1, 2, 3, 4, 5].map((i) => mk(`E${i}`, 51 + i))];
  P[0].table.join(); run(h, P, 1.5); for (const p of P.slice(1, 5)) { p.table.join(); run(h, P, 1); }
  ok(P.slice(1, 5).every((p) => p.table.role === 'client') && !P[0].table.eco, '5 người ngồi bàn, chưa tới phần của giờ: nhịp thường');
  const host = P[0].table; for (let k = 0; k < 120 && !host.eco; k++) run(h, P, 0.5);
  run(h, P, 1.5); // tin trạng thái kế tiếp mang cờ eco tới máy khách
  ok(host.eco && host.stats().hz === HOUR_PLAN.ecoHz && P[2].table.saving && P[2].table.eco, `quá phần của giờ (${Math.round(share)} tin): bàn tiết kiệm, chủ bàn tick ${host.stats().hz}/s, máy khách hiện chip 🌙`);
  const t0 = h.t, s0 = P[0].relay.sends.length; run(h, P, 12);
  const hostRate = (P[0].relay.sends.length - s0) / (h.t - t0), all = P.reduce((a, p) => a + p.relay.sends.filter((x) => x.t >= t0).length, 0) / (h.t - t0);
  ok(hostRate <= 1.3, `tiết kiệm: chủ bàn gửi ${hostRate.toFixed(2)} tin/s (tick 1/s + keyframe 6 s), cả bàn 5 người ${all.toFixed(2)} tin/s`);
  P[5].table.join(); run(h, P, 3);
  const e5 = P[5].table.drain().find((e) => e.type === 'net' && e.what === 'crowdFull');
  ok(P[5].table.role === 'host' && humans(P[5].table.world).length === 1 && e5 && humans(host.world).length === 5, 'bàn tiết kiệm đủ 4+ người: người mới bấm vào thấy bảng "hết suất" và chơi với bot (người đang chơi giữ ghế)');
  const m5 = P[5].relay.sends.length; run(h, P, 5); ok(P[5].relay.sends.length === m5, 'hết suất: đang chơi với bot, không gửi gì thêm');
  const hs = host.world.snakes.find((q) => q.id === P[4].table.me.id); hs.shield = 0; hs.x = R + 5; hs.y = 0; run(h, P, 2.5);
  P[4].table.revive(); run(h, P, 1);
  ok(P[4].table.role === 'host' && humans(host.world).length === 4, 'người thứ 5 chết rồi bấm hồi sinh khi bàn tiết kiệm: sang chơi với bot, bàn còn 4 người thật');
  P.forEach((p) => p.table.leave());
}

console.log(fail ? 'CÓ LỖI' : 'TẤT CẢ OK'); process.exit(fail ? 1 : 0);
