// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo tin gửi lên relay mỗi giây của bàn Rắn Công Sở (1 tin = 1 request relay) bằng relay giả, có seed cố định để so trước / sau một thay đổi.
// Dùng: node scripts/measure-snake2048-relay.mjs [--src=<thư mục src khác>] [--tabs=3] [--secs=120] [--seeds=3] [--walker]
//   --src     đo một bản src khác (vd. bản trước thay đổi: git archive <commit> src | tar -x -C /tmp/old → --src=/tmp/old/src)
//   --rich    người thứ nhất luôn dẫn đầu xa (≈ 2.000 điểm, đặt lại mỗi 10 s) để bot săn lên mức 2–3 (Thợ Săn, vây) — đo phần bot săn
//   --walker  thêm 1 tab "đi ngang" đi qua lại quanh bàn 60 s (bảng "Trận này", src/snake2048/live.js; chỉ có từ M3)
// Không dùng relay thật. Mọi người đều đang lái (chọn khối làm đích như người thật), chết thì hồi sinh sau ~1 s.
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const SRC = path.resolve(arg('src', new URL('../src', import.meta.url).pathname));
const TABS = Number(arg('tabs', 3)), SECS = Number(arg('secs', 120)), SEEDS = Number(arg('seeds', 3)), WALKER = process.argv.includes('--walker'), RICH = process.argv.includes('--rich');
const imp = (p) => import(pathToFileURL(path.join(SRC, p)).href);
const { createTable } = await imp('snake2048/net.js');
const { humans, reviveHuman } = await imp('snake2048/sim.js');
const live = WALKER ? await imp('snake2048/live.js') : null;

const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// relay giả (như scripts/sim-snake2048-net.mjs): watch, tin đích danh, trễ một chiều `lat`, đếm mọi tin gửi lên (kể cả watch)
function createHub(lat = 0.1) {
  const hub = { t: 0, lat, clients: new Map(), queue: [], budget: null };
  hub.connect = (name) => {
    const c = { name, watching: false, connected: true, listeners: [], people: new Map(), rtt: lat * 2000, sends: [] };
    c.has = (f) => c.connected && f === 'snake';
    c.send = (msg) => {
      if (!c.connected) return false;
      const m = JSON.parse(JSON.stringify(msg)); c.sends.push({ t: hub.t, k: m.t === 'snk' ? m.k : m.t });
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
  hub.deliver = () => { hub.queue.sort((a, b) => a.at - b.at); while (hub.queue.length && hub.queue[0].at <= hub.t) { const { o, msg } = hub.queue.shift(); if (o.connected) for (const fn of o.listeners) fn(msg); } };
  return hub;
}

function once(seed) {
  const hub = createHub(), rnd = mulberry(seed * 977);
  const P = Array.from({ length: TABS }, (_, i) => { const relay = hub.connect(`Q${i}`), table = createTable({ relay, name: `Q${i}`, best: 0, rnd: mulberry(seed * 31 + i) }); relay.onMessage((m) => table.onMessage(m)); return { relay, table }; });
  let W = null;
  if (live) { const relay = hub.connect('Walker'); W = { relay, lv: live.createSnakeLive({ relay, name: 'Walker', now: () => hub.t * 1000 }) }; relay.onMessage((m) => W.lv.onMessage(m)); }
  const goals = new Map();
  const steer = (tb) => { const w = tb.world, me = tb.me; if (!me?.alive) { goals.delete(tb); return {}; } let g = goals.get(tb); if (!g || hub.t - g.t > 4 || !w.free.some((f) => f.id === g.id && !f.hide)) { let best = null, bd = 1e9; for (const f of w.free) if (!f.hide && f.v <= me.blocks[0].v * 2) { const d = Math.hypot(f.x - me.x, f.y - me.y); if (d < bd) { bd = d; best = f; } } g = { id: best ? best.id : -1, t: hub.t }; goals.set(tb, g); } const f = w.free.find((q) => q.id === g.id); return f ? { target: Math.atan2(f.y - me.y, f.x - me.x) } : { target: Math.atan2(-me.y, -me.x) }; };
  const tick = () => { hub.t += 1 / 60; hub.deliver(); const host = P.find((p) => p.table.role === 'host'); for (const p of P) p.table.update(1 / 60, steer(p.table)); if (host) for (const q of humans(host.table.world)) if (!q.alive && rnd() < 0.02) reviveHuman(host.table.world, q); };
  P[0].table.join(); for (let i = 0; i < 90; i++) tick(); for (const p of P.slice(1)) p.table.join(); for (let i = 0; i < 180; i++) tick();
  const t0 = hub.t, n0 = P.map((p) => p.relay.sends.length); let richAt = -99, lvT = [0, 0, 0, 0], stalkers = 0;
  let wStats = null;
  for (let i = 0; i < 60 * SECS; i++) {
    tick();
    const hw = P.find((p) => p.table.role === 'host')?.table.world;
    if (RICH && hw && hub.t - richAt > 10) { const q = humans(hw).find((x) => x.name === 'Q0' && x.alive); if (q) { richAt = hub.t; q.blocks = [1024, 512, 256, 128, 64, 32].map((v) => ({ v, d: undefined, td: 0, x: q.x, y: q.y, pop: 0, glow: 0 })); } }
    if (hw) { lvT[hw.hunt?.level || 0] += 1 / 60; stalkers = Math.max(stalkers, hw.snakes.filter((x) => x.stalker).length); }
    if (W) { // đi qua lại quanh bàn trong 60 s đầu: khoảng cách tới tâm bàn 1,5 → 14 m, chu kỳ 15 s (mỗi chu kỳ vào trong 6 m rồi ra xa)
      const tw = hub.t - t0;
      if (tw <= 60) { const d = 7.75 - 6.25 * Math.cos((tw / 15) * Math.PI * 2); W.lv.update(1 / 60, d); }
      else if (!wStats) { wStats = { sends: W.relay.sends.filter((s) => s.t >= t0).map((s) => +(s.t - t0).toFixed(1)), rowsSeen: W.lv.seen, rows: W.lv.rows }; W.lv.update(1 / 60, 99); }
      else W.lv.update(1 / 60, 99);
    }
  }
  const per = P.map((p, i) => (p.relay.sends.length - n0[i]) / (hub.t - t0));
  return { total: per.reduce((a, b) => a + b, 0), host: per[P.findIndex((p) => p.table.role === 'host')] ?? 0, per, walker: wStats, lv: lvT.map((x) => x / SECS), stalkers };
}
const runs = Array.from({ length: SEEDS }, (_, i) => once(i + 1));
const avg = (f) => runs.reduce((a, r) => a + f(r), 0) / runs.length;
console.log(`src = ${SRC}`);
console.log(`thời gian ở mức săn 0/1/2/3: ${[0, 1, 2, 3].map((k) => (avg((r) => r.lv[k]) * 100).toFixed(0) + ' %').join(' / ')} · Thợ Săn cùng lúc tối đa ${Math.max(...runs.map((r) => r.stalkers))}`);
console.log(`${TABS} tab · ${SECS} s · ${SEEDS} seed · tin gửi lên TB ${avg((r) => r.total).toFixed(2)}/giây (từng seed: ${runs.map((r) => r.total.toFixed(2)).join(', ')}) · chủ trận ${avg((r) => r.host).toFixed(2)} · mỗi người chơi ${(avg((r) => r.total - r.host) / Math.max(1, TABS - 1)).toFixed(2)}`);
if (WALKER) for (const [i, r] of runs.entries()) console.log(`  seed ${i + 1} · tab đi ngang 60 s: gửi ${r.walker.sends.length} tin (lúc ${r.walker.sends.join(', ')} s) · nhận được bảng: ${r.walker.rowsSeen ? 'có' : 'không'} · top: ${(r.walker.rows || []).map((x) => `${x.human ? '👤' : '🤖'}${x.name} ${x.mass}`).join(' | ')}`);
console.log(JSON.stringify({ avg: +avg((r) => r.total).toFixed(3), seeds: runs.map((r) => +r.total.toFixed(3)), walker: WALKER ? runs.map((r) => r.walker.sends.length) : null }));
