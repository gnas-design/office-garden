// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm số trên bàn Rắn không CHỚP và chạm là ĂN (sau khi mở lại): bàn 6 người thật (bàn đông, keyframe dễ bị cắt), relay giả có trễ + rung
// mỗi máy khách tự lái về khối ăn được gần nhất. Đo ở từng máy khách, theo id khối:
//   chớp     — khối đang thấy biến mất rồi hiện lại (cùng id) trong 6 s, hoặc khối đã ẩn vì mình chạm lại hiện ra rồi mới mất (xác nhận tới muộn)
//   ảo       — khối mình chạm hiện lại dù lúc đó chủ trận đã không còn khối (đã có người ăn) và vẫn nằm trên sàn của mình sau 3 s (không ăn được, số ảo)
//   từ chối  — chủ trận không cho ăn (claimStat: gone / big / far / path / dead)
// node scripts/sim-snake2048-food.mjs  ·  thoát mã 1 nếu có chớp / ảo vượt ngưỡng.
import { createTable } from '../src/snake2048/net.js';
import { reviveHuman } from '../src/snake2048/sim.js';

const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = mulberry(20261028);
function createHub({ lat, jit }) {
  const r = mulberry(7), hub = { t: 0, clients: new Map(), queue: [] };
  hub.connect = (name) => {
    const c = { name, watching: false, connected: true, listeners: [], people: new Map(), rtt: lat * 2000, budget: null, saving: false, sends: [] };
    c.has = (f) => c.connected && f === 'snake';
    c.send = (msg) => {
      const m = JSON.parse(JSON.stringify(msg)); c.sends.push({ t: hub.t, k: m.k });
      if (m.t === 'watch') { c.watching = m.on; return true; }
      if (m.t !== 'snk') return true;
      for (const o of hub.clients.values()) if (o !== c && o.watching && (!m.to || m.to === o.name)) { const at = hub.t + lat + r() * jit; hub.queue.push({ at: Math.max(at, o.lastAt || 0), o, msg: { t: 'snk', k: m.k, from: name, d: m.d ?? null } }); o.lastAt = Math.max(at, o.lastAt || 0); } // giữ thứ tự tin (WebSocket)
      return true;
    };
    c.onMessage = (fn) => c.listeners.push(fn);
    hub.clients.set(name, c); for (const o of hub.clients.values()) { o.people.set(name, {}); c.people.set(o.name, {}); }
    return c;
  };
  hub.deliver = () => { hub.queue.sort((a, b) => a.at - b.at); while (hub.queue.length && hub.queue[0].at <= hub.t) { const { o, msg } = hub.queue.shift(); for (const fn of o.listeners) fn(msg); } };
  return hub;
}
function runTable(N, lat, jit, seconds) {
  const h = createHub({ lat, jit }), P = [];
  for (let i = 0; i < N; i++) { const relay = h.connect(`P${i}`), table = createTable({ relay, name: `P${i}`, rnd: mulberry(100 + i) }); relay.onMessage((m) => table.onMessage(m)); P.push({ relay, table }); }
  const steer = (tb) => { const w = tb.world, me = tb.me; if (!me?.alive) return {}; let best = null, bd = 1e9; for (const f of w.free) if (!f.hide && !f.gone && f.v <= me.blocks[0].v * 2) { const d = Math.hypot(f.x - me.x, f.y - me.y); if (d < bd) { bd = d; best = f; } } return best ? { target: Math.atan2(best.y - me.y, best.x - me.x) } : {}; };
  const st = P.map(() => ({ seen: new Map(), lostAt: new Map(), hideAt: new Map(), unhide: new Map() }));
  let blink = 0, late = 0, ghost = 0, touched = 0;
  for (let k = 0; k < Math.round(seconds * 60); k++) {
    h.t += 1 / 60; h.deliver();
    for (const p of P) { if (k === Math.round(p.relay.name.slice(1) * 18)) p.table.join(); if (p.table.role !== 'off') p.table.update(1 / 60, steer(p.table)); }
    const host = P.find((p) => p.table.role === 'host'); if (!host) continue;
    for (const s of host.table.world.snakes) if (s.human && !s.alive && Math.random() < 0.01) reviveHuman(host.table.world, s);
    if (h.t < 12) continue; // bỏ lúc vào bàn
    const hostIds = new Set(host.table.world.free.map((f) => f.id));
    P.forEach((p, i) => {
      if (p.table.role !== 'client' || !p.table.world) return;
      const s = st[i], now = new Set();
      if (process.env.TRACE) { const id = +process.env.TRACE, f = p.table.world.free.find((x) => x.id === id), key = f ? `có gone=${f.gone || 0} hide=${f.hide ? 1 : 0}` : 'không có', hk = hostIds.has(id); if (key + hk !== s.tr) { s.tr = key + hk; console.log(h.t.toFixed(3), 'máy', i, key, 'host', hk); } }
      for (const f of p.table.world.free) {
        now.add(f.id); // khối chủ trận đã báo mất (f.gone) vẫn được vẽ tới đúng giờ vẽ: tính là đang thấy (render.js chỉ bỏ f.hide)
        const vis = !f.hide;
        if (f.hide && !s.hideAt.has(f.id)) { s.hideAt.set(f.id, h.t); (s.hid0 ||= new Map()).set(f.id, h.t); touched++; }
        if (!f.hide && s.hideAt.has(f.id)) { s.hideAt.delete(f.id); s.unhide.set(f.id, h.t); (s.hostAtUnhide ||= new Map()).set(f.id, hostIds.has(f.id)); }
        if (vis && s.lostAt.has(f.id) && h.t - s.lostAt.get(f.id) < 6) { blink++; if (process.env.DBG && blink < 6) console.log('blink', f.id, 'mất', s.lostAt.get(f.id).toFixed(2), 'lại', h.t.toFixed(2), 'host có', hostIds.has(f.id), 'host có lúc mất', s.hostAtLoss?.get(f.id), 'shard', f.shard, 'ẩn từng', s.wasHidden?.has(f.id)); s.lostAt.delete(f.id); }
        if (f.hide) (s.wasHidden ||= new Set()).add(f.id);
      }
      for (const id of s.seen.keys()) if (!now.has(id)) { s.lostAt.set(id, h.t); (s.hostAtLoss ||= new Map()).set(id, hostIds.has(id)); if (s.unhide.has(id) && h.t - s.unhide.get(id) < 2) late++; s.unhide.delete(id); }
      for (const [id, t0] of s.unhide) if (h.t - t0 > 3) { if (!hostIds.has(id) && s.hostAtUnhide?.get(id) === false) { ghost++; if (process.env.DBG) console.log('ảo', id, 'hiện lại lúc', t0.toFixed(2), 'ẩn từ', s.hid0?.get(id)?.toFixed(2), 'role', p.table.role); } s.unhide.delete(id); }
      s.seen = new Map([...now].map((id) => [id, 1]));
    });
  }
  const host = P.find((p) => p.table.role === 'host');
  return { blink, late, ghost, touched, claims: host?.table.stats?.().claims, ctl: P.reduce((a, p) => a + p.relay.sends.filter((x) => x.k === 'ctl').length, 0) / (seconds - 12) / (N - 1) };
}
let bad = 0;
for (const [N, lat, jit] of [[2, 0.06, 0.02], [6, 0.08, 0.04], [6, 0.15, 0.08]]) {
  const r = runTable(N, lat, jit, 120);
  const okk = r.blink <= 2 && r.late <= 2 && r.ghost === 0; if (!okk) bad++;
  console.log(`${okk ? 'OK  ' : 'FAIL'} ${N} người, trễ ${lat * 1000}±${jit * 1000} ms: chạm ${r.touched}, chớp ${r.blink}, hiện lại rồi mới mất ${r.late}, ảo ${r.ghost}; xin ăn ${JSON.stringify(r.claims)}; tin điều khiển ${r.ctl.toFixed(2)}/s/người`);
}
process.exit(bad ? 1 : 0);
