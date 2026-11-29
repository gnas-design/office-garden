// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo bàn Rắn đông khi NỐI THẲNG (WebRTC, src/snake2048/p2p.js) so với chỉ relay: WebRTC giả trong node (kênh dữ liệu trễ một chiều `p2pLat`,
// kênh 'u' mất `loss` tin), relay giả trễ `lat` ± `jit`. Mỗi máy khách lái rắn mình theo đường cong (đổi hướng liên tục như chuột).
// Đo ở máy khách: lệch giữa rắn mình (đang vẽ) và bản ở chủ bàn cùng lúc (p50 / p90 / p99, đơn vị), số lần rắn mình bị DỊCH TỨC THÌ (đầu dời
// quá bước tối đa + 1 đơn vị trong 1 khung) / 10 s, rắn khác nhảy (> bước tối đa + 0,5) / 10 s; tin relay cả bàn / s, tin nối thẳng / s.
// node scripts/sim-snake2048-p2p.mjs [--tabs=6] [--secs=60] [--p2p=1|0] [--loss=0.02] [--cut=<giây>: từ giây đó nối thẳng câm, phải tự về relay] [--slowHost=1: chủ bàn đầu 30 khung / s → bầu sang máy khoẻ] [--rtc=110100: bàn trộn, tab thứ i có cờ ?snakedev=1 (bật nối thẳng) khi ký tự i là 1]
import { createTable } from '../src/snake2048/net.js';
import { reviveHuman } from '../src/snake2048/sim.js';
import { SPEED, BOOST_MUL } from '../src/snake2048/data.js';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const MIX = arg('rtc', ''), SLOW = arg('slowHost', '0') === '1', CUT = +arg('cut', 0), TABS = +arg('tabs', 6), SECS = +arg('secs', 60), P2P_ON = arg('p2p', '1') === '1', LOSS = +arg('loss', 0.02), LAT = 0.12, JIT = 0.04, P2P_LAT = 0.015;
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = mulberry(20261028);
const R = mulberry(9);
const hub = { t: 0, q: [], clients: new Map(), relayMsgs: 0, p2pMsgs: 0 };
const later = (dt, fn) => hub.q.push({ at: hub.t + dt, fn });
// ---- relay giả ----
function connect(name) {
  const c = { name, watching: false, connected: true, listeners: [], people: new Map(), rtt: LAT * 2000, lastAt: new Map() };
  c.has = (f) => f === 'snake';
  c.send = (msg) => { const m = JSON.parse(JSON.stringify(msg)); if (m.t === 'watch') { c.watching = m.on; return true; } if (m.t !== 'snk') return true; hub.relayMsgs++;
    for (const o of hub.clients.values()) if (o !== c && o.watching && (!m.to || m.to === o.name)) { const at = Math.max(hub.t + LAT + R() * JIT, o.lastAt.get(name) || 0); o.lastAt.set(name, at); hub.q.push({ at, fn: () => o.listeners.forEach((f) => f({ t: 'snk', k: m.k, from: name, d: m.d ?? null })) }); }
    return true; };
  c.onMessage = (fn) => c.listeners.push(fn);
  hub.clients.set(name, c); for (const o of hub.clients.values()) for (const p of hub.clients.values()) if (o !== p) o.people.set(p.name, {});
  return c;
}
// ---- WebRTC giả: SDP mang mã kết nối; answer nối hai đầu, kênh mở sau 1 lượt trễ ----
const pending = new Map(); let nid = 0;
class FakeChannel { constructor(label, opts) { this.label = label; this.unrel = opts?.maxRetransmits === 0; this.readyState = 'connecting'; this.peer = null; } send(data) { if (this.readyState !== 'open') throw new Error('closed'); hub.p2pMsgs++; if ((this.unrel && R() < LOSS) || (CUT && hub.t > CUT)) return; /* --cut: từ giây CUT mọi kênh nối thẳng câm (rút cáp) */ const p = this.peer; later(P2P_LAT + R() * 0.004, () => p.readyState === 'open' && p.onmessage?.({ data })); } }
class FakePC {
  constructor() { this.iceGatheringState = 'complete'; this.chans = []; this.connectionState = 'new'; this.remoteDescription = null; }
  addEventListener() {}
  createDataChannel(label, opts) { const c = new FakeChannel(label, opts); this.chans.push(c); return c; }
  async createOffer() { this.id = ++nid; pending.set(this.id, this); return { type: 'offer', sdp: `fake:${this.id}` }; }
  async createAnswer() { return { type: 'answer', sdp: `fake:${this.offerId}` }; }
  async setLocalDescription(d) { this.localDescription = d; }
  async setRemoteDescription(d) {
    this.remoteDescription = d; const id = +d.sdp.split(':')[1];
    if (d.type === 'offer') { this.offerId = id; return; }
    const a = pending.get(id); if (!a) return; // a = bên trả lời? không: this là bên mời, tìm bên trả lời đã đăng ký
  }
  close() { for (const c of this.chans) c.readyState = 'closed'; this.connectionState = 'closed'; }
}
// bên trả lời đăng ký khi tạo answer: sửa createAnswer để nối
FakePC.prototype.createAnswer = async function () { const off = pending.get(this.offerId); this.mate = off; off.mate = this; return { type: 'answer', sdp: `fake:${this.offerId}` }; };
const origSRD = FakePC.prototype.setRemoteDescription;
FakePC.prototype.setRemoteDescription = async function (d) { await origSRD.call(this, d); if (d.type === 'answer' && this.mate) { const B = this.mate; later(P2P_LAT * 2, () => { for (const c of this.chans) { const o = new FakeChannel(c.label, c.unrel ? { maxRetransmits: 0 } : {}); o.peer = c; c.peer = o; B.chans.push(o); B.ondatachannel?.({ channel: o }); } later(0.001, () => { for (const c of [...this.chans, ...B.chans]) { c.readyState = 'open'; c.onopen?.(); } this.connectionState = B.connectionState = 'connected'; }); }); } };
const RTC = P2P_ON ? FakePC : undefined;

const P = [];
for (let i = 0; i < TABS; i++) { const relay = connect(`P${i}`), table = createTable({ relay, name: `P${i}`, rnd: mulberry(200 + i), now: () => hub.t * 1000, RTC: MIX && MIX[i] !== '1' ? undefined : RTC }); relay.onMessage((m) => table.onMessage(m)); P.push({ relay, table, seed: i, lastHead: null }); }
const steer = (i, t) => ({ target: Math.sin(t * 0.9 + i) * 2.6 + Math.sin(t * 2.3 + i * 2) * 0.8, boost: Math.floor(t / 3 + i) % 5 === 0 });
const div = [], STEP = SPEED * BOOST_MUL / 60; let tele = 0, other = 0, snakeSec = 0, otherSec = 0;
const lastOther = new Map();
const t0Relay = { n: 0, t: 0 };
for (let k = 0; k < SECS * 60; k++) {
  hub.t += 1 / 60;
  hub.q.sort((a, b) => a.at - b.at); while (hub.q.length && hub.q[0].at <= hub.t) hub.q.shift().fn();
  for (const p of P) { if (k === p.seed * 20) p.table.join(); if (p.table.role === 'off') continue; if (SLOW && p.seed === 0) { if (k % 2) p.table.update(2 / 60, steer(p.seed, hub.t)); continue; } /* --slowHost: máy P0 (chủ bàn đầu) chỉ 30 khung / s */ p.table.update(1 / 60, steer(p.seed, hub.t)); }
  const hNow = P.find((p) => p.table.role === 'host'); if (hNow && hNow !== P.lastHost) { if (P.lastHost) console.log(`  giây ${hub.t.toFixed(1)}: chủ bàn ${P.lastHost.relay.name} → ${hNow.relay.name}`); P.lastHost = hNow; }
  await null; await null; // cho promise của p2p.js chạy (bắt tay)
  const host = P.find((p) => p.table.role === 'host'); if (!host) continue;
  for (const s of host.table.world.snakes) if (s.human && !s.alive && R() < 0.02) reviveHuman(host.table.world, s);
  if (hub.t < 12) { t0Relay.n = hub.relayMsgs; t0Relay.p = hub.p2pMsgs; continue; }
  for (const p of P) {
    if (p.table.role !== 'client') continue;
    const me = p.table.me; if (!me?.alive) { p.lastHead = null; continue; }
    const hs = host.table.world.snakes.find((s) => s.id === me.id); if (hs?.alive) div.push(Math.hypot(hs.x - me.x, hs.y - me.y));
    if (p.lastHead && Math.hypot(me.x - p.lastHead.x, me.y - p.lastHead.y) > STEP + 1) tele++;
    p.lastHead = { x: me.x, y: me.y }; snakeSec += 1 / 60;
    for (const s of p.table.world.snakes) { if (s === me || !s.alive || !s.human) continue; const key = `${p.seed}:${s.id}`, l = lastOther.get(key); if (l && Math.hypot(s.x - l.x, s.y - l.y) > STEP + 0.5) other++; lastOther.set(key, { x: s.x, y: s.y }); otherSec += 1 / 60; }
  }
}
if (process.env.DBG) for (const p of P) console.log('  ', p.relay.name, p.table.role, JSON.stringify({ p2p: p.table.stats().p2p, host: p.table.stats().host }));
div.sort((a, b) => a - b); const q = (f) => (div[Math.floor(f * (div.length - 1))] || 0).toFixed(2);
const host = P.find((p) => p.table.role === 'host'), dur = SECS - 12;
console.log(`${P2P_ON ? 'NỐI THẲNG' : 'CHỈ RELAY'} · ${TABS} người · relay ${LAT * 1000}±${JIT * 1000} ms${P2P_ON ? ` · nối thẳng ${P2P_LAT * 1000} ms, mất ${LOSS * 100} % tin nhanh` : ''}`);
console.log(`  lệch rắn mình vs chủ bàn: p50 ${q(0.5)} · p90 ${q(0.9)} · p99 ${q(0.99)} đơn vị`);
console.log(`  rắn mình dịch tức thì: ${(tele / snakeSec * 10).toFixed(2)} / 10 s · rắn người khác nhảy: ${(other / otherSec * 10).toFixed(2)} / 10 s`);
if (MIX) console.log(`  bàn trộn ${MIX}: ` + P.map((p) => `${p.relay.name}${MIX[p.seed] === '1' ? '*' : ''} ${p.table.role}${p.table.role === 'host' ? ` (nối thẳng ${p.table.stats().p2p})` : ''}`).join(' · '));
console.log(`  tin relay cả bàn: ${((hub.relayMsgs - t0Relay.n) / dur).toFixed(2)} / s · tin nối thẳng: ${((hub.p2pMsgs - (t0Relay.p || 0)) / dur).toFixed(1)} / s · người nối thẳng ở chủ bàn: ${host?.table.stats().p2p ?? '-'}`);
