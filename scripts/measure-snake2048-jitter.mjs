// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo độ "nhảy cục" của rắn ở máy khách (bàn nhiều người, relay giả trễ một chiều 100 ms): mỗi khung 60 Hz, đầu mỗi rắn đang sống trong bản sao dịch chuyển bao xa;
// dịch chuyển vượt tốc độ tối đa (7 × 1,8 đơn vị/s) + 0,25 đơn vị là một lần "giật". Báo số lần giật / phút / rắn, cho rắn của mình và rắn khác.
// Dùng: node scripts/measure-snake2048-jitter.mjs [--src=<thư mục src>] [--tabs=6] [--secs=60] [--seeds=2]
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const SRC = path.resolve(arg('src', new URL('../src', import.meta.url).pathname));
const TABS = Number(arg('tabs', 6)), SECS = Number(arg('secs', 60)), SEEDS = Number(arg('seeds', 2));
const imp = (p) => import(pathToFileURL(path.join(SRC, p)).href);
const { createTable } = await imp('snake2048/net.js');
const { humans, reviveHuman } = await imp('snake2048/sim.js');
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function createHub(lat = 0.1) {
  const hub = { t: 0, lat, clients: new Map(), queue: [], budget: null };
  hub.connect = (name) => {
    const c = { name, watching: false, connected: true, listeners: [], people: new Map(), rtt: lat * 2000 };
    c.has = (f) => c.connected && f === 'snake';
    c.send = (msg) => { const m = JSON.parse(JSON.stringify(msg)); if (m.t === 'watch') { c.watching = m.on; return true; } if (m.t !== 'snk') return true; for (const o of hub.clients.values()) if (o !== c && o.watching && (!m.to || m.to === o.name)) hub.queue.push({ at: hub.t + hub.lat * (0.7 + Math.random() * 0.6), o, msg: { t: 'snk', k: m.k, from: name, d: m.d ?? null } }); return true; };
    c.onMessage = (fn) => c.listeners.push(fn);
    Object.defineProperty(c, 'budget', { get: () => hub.budget, configurable: true });
    hub.clients.set(name, c);
    for (const o of hub.clients.values()) for (const p of hub.clients.values()) if (o !== p) o.people.set(p.name, {});
    return c;
  };
  hub.deliver = () => { hub.queue.sort((a, b) => a.at - b.at); while (hub.queue.length && hub.queue[0].at <= hub.t) { const { o, msg } = hub.queue.shift(); for (const fn of o.listeners) fn(msg); } };
  return hub;
}
function once(seed) {
  const hub = createHub(), rnd = mulberry(seed);
  let lastKind = '';
  const P = Array.from({ length: TABS }, (_, i) => { const relay = hub.connect(`Q${i}`), table = createTable({ relay, name: `Q${i}`, best: 0, rnd: mulberry(seed * 31 + i) }); relay.onMessage((m) => { if (i === 1 && m.t === 'snk') lastKind = m.k; table.onMessage(m); }); return { table, a: rnd() * 6 }; });
  const steer = (p) => { const me = p.table.me; if (!me?.alive) return {}; p.a += (rnd() - 0.5) * 0.3; return { target: Math.hypot(me.x, me.y) > 45 ? Math.atan2(-me.y, -me.x) : p.a }; };
  const tick = () => { hub.t += 1 / 60; hub.deliver(); for (const p of P) p.table.update(1 / 60, steer(p)); const host = P.find((p) => p.table.role === 'host'); if (host) for (const q of humans(host.table.world)) if (!q.alive && rnd() < 0.02) reviveHuman(host.table.world, q); };
  P[0].table.join(); for (let i = 0; i < 90; i++) tick(); for (const p of P.slice(1)) p.table.join(); for (let i = 0; i < 300; i++) tick();
  const cl = P[1].table, prev = new Map(); const st = { mine: { jumps: 0, frames: 0, big: 0 }, other: { jumps: 0, frames: 0, big: 0 }, cause: {} };
  for (let i = 0; i < 60 * SECS; i++) {
    lastKind = ''; tick();
    const w = cl.world; if (!w) continue;
    for (const s of w.snakes) {
      const k = s.id, p = prev.get(k); prev.set(k, s.alive ? { x: s.x, y: s.y } : null);
      if (!s.alive || !p) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y), lim = 7 * 1.8 / 60 + 0.25, o = s.isPlayer ? st.mine : st.other;
      o.frames++; if (d > lim) o.jumps++; if (d > 2) { o.big++; const c = `${s.isPlayer ? 'mình' : 'khác'}:${lastKind || 'không tin'}`; st.cause[c] = (st.cause[c] || 0) + 1; }
    }
  }
  return st;
}
const runs = Array.from({ length: SEEDS }, (_, i) => once(i + 1));
const sum = (k, f) => runs.reduce((a, r) => a + r[k][f], 0);
const perMin = (k, f) => (sum(k, f) / (sum(k, 'frames') / 3600)).toFixed(1);
console.log(`src = ${SRC}`);
console.log('nhảy > 2 theo tin nhận trong khung đó:', JSON.stringify(runs.reduce((a, r) => { for (const [k, v] of Object.entries(r.cause)) a[k] = (a[k] || 0) + v; return a; }, {})));
console.log(`${TABS} tab · ${SECS} s × ${SEEDS} seed · máy khách: rắn của mình giật ${perMin('mine', 'jumps')} lần/phút (nhảy > 2 đơn vị: ${perMin('mine', 'big')}) · mỗi rắn khác giật ${perMin('other', 'jumps')} lần/phút (nhảy > 2 đơn vị: ${perMin('other', 'big')})`);
