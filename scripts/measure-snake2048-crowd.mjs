// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo độ mượt bàn Rắn Công Sở đông người theo tiêu chí thiết kế, "Trước khi mở lại", bằng relay giả trong node.
// Mạng giả (mặc định giống đo võ đài): trễ một chiều 120 ms ± 40 ms, 2 % tin khựng thêm 300 ms; giữ thứ tự tin giữa mỗi cặp người gửi → người nhận (như WebSocket / TCP).
// Đo ở MỌI máy (chủ bàn và từng máy khách), tách "rắn mình" và "rắn khác":
//   • THÂN (đơn vị đo nhảy) = khoảng cách giữa hai đốt đầu của chính rắn đó lúc sửa: (sizeOf(khối 1) + sizeOf(khối 2)) / 2 × config.spacing (sim.js spacing();
//     rắn 1 khối: sizeOf(khối) × spacing). Rắn mới (khối 2–16) ≈ 0,8–1,0 đơn vị; tốc độ rắn 7 đơn vị/s nên 1 thân ≈ 0,13 s đường đi.
//   • MỘT LẦN SỬA VỊ TRÍ = một tin từ mạng làm rắn đó bị dời khỏi chỗ đang vẽ/dự đoán. Độ nhảy = tổng quãng rắn bị dời vì lần sửa đó:
//       – máy khách, rắn khác và rắn mình: dịch tức thì trong lúc nhận tin + phần kéo mượt MỚI do tin đó (độ đổi của pendX/pendY) — wire.js applyTick/applyKeyframe
// (28/10 A1: trước đây lấy |pendX, pendY| mới đặt và chỉ cho rắn khác; số "trước" ở đo lại theo định nghĩa mới bằng --src=<bản gốc>)
//       – chủ bàn, rắn người khác: |s.corr| đặt khi nhận tin điều khiển (kéo trong 0,2 s, net.js onCtl). Bot và rắn chủ bàn ở máy chủ không bao giờ bị sửa.
//     Sửa dưới 0,02 đơn vị không tính (tick nhắc lại đúng chỗ).
//   • DỊCH TỨC THÌ = khung mà đầu rắn dời quá bước đi tối đa (đang tăng tốc) + 1 thân: phần sửa không được kéo mượt, mắt thấy rắn "nháy" chỗ.
//   • GIẬT LÙI = một đợt liên tiếp các khung mà đầu rắn đi ngược hướng đầu đang quay (tích vô hướng dịch chuyển · hướng < −0,02 đơn vị/khung).
//   • Tin gửi lên / s cả bàn (1 tin = 1 request relay), tỉ lệ thời gian chủ bàn tự hạ nhịp (hostHz < NET.hz) và báo máy khách gửi thưa (cg > 0).
//   • CHẾT OAN (A1 28/10) = máy khách, lúc rắn mình nổ: trong 1 s trước đó trên máy mình đầu rắn mình chưa lần nào chạm (khoảng hở < 0,1 đơn vị, vị trí trong tin làm tròn 0,1)
//     rắn kẻ giết (mọi khối thân / đầu, hoặc đầu mờ đầu + 2 đốt) hay viền (chết vì viền). In thêm: tính chỉ tới lúc tin chết tới (trước đóng băng), theo nguyên nhân,
//     khoảng hở p50/p90, và độ lệch rắn mình ở máy khách so với bản ở chủ bàn cùng lúc (chủ bàn quyết va chạm theo bản của nó).
//   • Cỡ tin snk (ký tự JSON gửi lên, trần relay 16.384) p50/p99/max theo loại st / kf / ctl. Dòng đầu in tham số mạng giả.
//   • ĂN HỤT = máy khách chạm khối (ẩn khối, xin ăn) mà 3,2 s sau khối vẫn còn trên sàn ở chủ bàn (chạm mà không ăn).
//   • Chế độ tiết kiệm theo giờ (net.js, 28/10): --at=<giờ VN> --budget0=<% đầu giờ> --budget=<% sau khởi động> giả đồng hồ / hạn mức relay;
//     --eco=1 ép bàn vào tiết kiệm (giờ 9, đầu giờ 30 %, phần của giờ 6,1 % = 6.100 tin đã bị dùng hết).
//   • Chủ bàn hồi sinh người chết sau ≥ 1,5 s (như người thật bấm Space sau màn chết; trước 28/10 có thể hồi sinh ngay trong cùng tick).
// Dùng: node scripts/measure-snake2048-crowd.mjs [--tabs=6] [--secs=120] [--seeds=3] [--lag=0.12] [--jitter=0.04] [--spike=0.02] [--spikeMs=0.3] [--src=<thư mục src>]
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const SRC = path.resolve(arg('src', new URL('../src', import.meta.url).pathname));
const TABS = Number(arg('tabs', 6)), SECS = Number(arg('secs', 120)), SEEDS = Number(arg('seeds', 3));
const ECO = arg('eco', '0') === '1', AT = Number(arg('at', ECO ? 9 : 12)), B0 = arg('budget0', ECO ? '0.3' : ''), B1 = arg('budget', ECO ? '0.3' : '');
const DRIVE = arg('drive', 'bot'); // bot: nhắm khối gần nhất (như cũ) · human (28/10): tay chuột rung + đổi đích + né rắn có phản xạ trễ — gần người thật hơn
const LAG = Number(arg('lag', 0.12)), JIT = Number(arg('jitter', 0.04)), SPIKE = Number(arg('spike', 0.02)), SPIKE_S = Number(arg('spikeMs', 0.3));
const P2P = arg('p2p', ''); // '' = chỉ relay · 0..1 = tỉ lệ người nối thẳng được tới chủ bàn (WebRTC giả scripts/fake-rtc.mjs, 15 ms; còn lại ở relay)
const imp = (p) => import(pathToFileURL(path.join(SRC, p)).href);
const { createTable, NET } = await imp('snake2048/net.js');
const { createFakeRTC } = await import(pathToFileURL(path.resolve(new URL('./fake-rtc.mjs', import.meta.url).pathname)).href);
const { humans, reviveHuman } = await imp('snake2048/sim.js');
const { sizeOf, config, SPEED, BOOST_MUL, R } = await imp('snake2048/data.js');
const FREEZE = (await imp('snake2048/wire.js')).INTERP?.freezeS ?? 0; // bản trước A1 không đóng băng (nổ ngay khi tin chết tới)
console.log(`mạng giả: trễ một chiều ${LAG * 1000} ms, jitter ±${JIT * 1000} ms mỗi tin (phân bố đều), ${SPIKE * 100} % tin khựng thêm ${SPIKE_S * 1000} ms; giữ thứ tự tin mỗi cặp người gửi → người nhận (như WebSocket, không đảo; tin khựng làm các tin sau dồn cục) · bàn ${TABS} người · ${SECS} s × ${SEEDS} lượt`);
const STEP_MAX = SPEED * BOOST_MUL / 60 + 0.01; // bước đi tối đa mỗi khung 60 Hz (đang tăng tốc)
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const bodyLen = (s) => { const b = s.blocks; if (!b?.length) return sizeOf(2) * config.spacing; return b.length > 1 ? (sizeOf(b[0].v) + sizeOf(b[1].v)) / 2 * config.spacing : sizeOf(b[0].v) * config.spacing; };

function createHub(rnd) {
  const hub = { t: 0, clients: new Map(), queue: [], budget: null, lastAt: new Map(), sizes: {} };
  const delay = () => Math.max(0, LAG + (rnd() * 2 - 1) * JIT + (rnd() < SPIKE ? SPIKE_S : 0));
  hub.connect = (name) => {
    const c = { name, watching: false, connected: true, listeners: [], people: new Map(), rtt: LAG * 2000, sends: [] };
    c.has = (f) => c.connected && f === 'snake';
    c.send = (msg) => {
      const text = JSON.stringify(msg), m = JSON.parse(text); c.sends.push(hub.t); if (m.t === 'snk') (hub.sizes[m.k] ||= []).push(text.length); // cỡ tin (ký tự JSON, trần relay 16.384)
      if (m.t === 'watch') { c.watching = m.on; return true; }
      if (m.t !== 'snk') return true;
      for (const o of hub.clients.values()) if (o !== c && o.watching && (!m.to || m.to === o.name)) {
        const key = `${name}>${o.name}`, at = Math.max(hub.lastAt.get(key) ?? 0, hub.t + delay()); hub.lastAt.set(key, at); // giữ thứ tự: khựng thì dồn cục
        hub.queue.push({ at, o, msg: { t: 'snk', k: m.k, from: name, d: m.d ?? null } });
      }
      return true;
    };
    c.onMessage = (fn) => c.listeners.push(fn);
    Object.defineProperty(c, 'budget', { get: () => hub.budget, configurable: true });
    hub.clients.set(name, c);
    for (const o of hub.clients.values()) for (const p of hub.clients.values()) if (o !== p) o.people.set(p.name, {});
    return c;
  };
  hub.deliver = (onDeliver) => { hub.queue.sort((a, b) => a.at - b.at); while (hub.queue.length && hub.queue[0].at <= hub.t) { const { o, msg } = hub.queue.shift(); onDeliver(o, msg); } };
  return hub;
}

const blank = () => ({ n: 0, sumB: 0, big: 0, maxB: 0, aliveS: 0, back: 0, tele: 0, sizes: [] });
async function once(seed) {
  const rnd = mulberry(seed * 7919), hub = createHub(mulberry(seed * 104729));
  const base = new Date(2026, 9, 28, AT, 0, 5).getTime(), now = () => base + hub.t * 1000; // đồng hồ giả (giờ VN = giờ máy)
  if (B0 !== '') hub.budget = Number(B0);
  const blockedSet = new Set(); if (P2P !== '') for (let i = 1; i < TABS; i++) if (rnd() >= Number(P2P)) blockedSet.add(`Q${i}`);
  const FAKE = P2P !== '' ? createFakeRTC({ blocked: (n) => blockedSet.has(n), rnd: mulberry(seed * 977) }) : null;
  const P = Array.from({ length: TABS }, (_, i) => { const relay = hub.connect(`Q${i}`), table = createTable({ relay, name: `Q${i}`, ...(FAKE ? { RTC: FAKE.forName(`Q${i}`) } : {}), best: 800, rnd: mulberry(seed * 31 + i), now, ...(ECO ? { hourUsed: 6100 } : {}) }); relay.onMessage((m) => table.onMessage(m)); return { relay, table, i, boostT: 0 }; });
  const byRelay = new Map(P.map((p) => [p.relay, p]));
  const goals = new Map();
  // Người lái như người thật: nhắm khối ăn được gần nhất (đổi đích ≤ 4 s), thỉnh thoảng tăng tốc 1 s.
  const steer = (p) => { const tb = p.table, w = tb.world, me = tb.me; if (!me?.alive) { goals.delete(tb); return {}; } let g = goals.get(tb); if (!g || hub.t - g.t > 4 || !w.free.some((f) => f.id === g.id && !f.hide)) { let best = null, bd = 1e9; for (const f of w.free) if (!f.hide && f.v <= me.blocks[0].v * 2) { const d = Math.hypot(f.x - me.x, f.y - me.y); if (d < bd) { bd = d; best = f; } } g = { id: best ? best.id : -1, t: hub.t }; goals.set(tb, g); } if (p.boostT <= 0 && rnd() < 1 / (8 * 60)) p.boostT = 1; p.boostT -= 1 / 60; const f = w.free.find((q) => q.id === g.id); const target = Math.hypot(me.x, me.y) > 50 ? Math.atan2(-me.y, -me.x) : f ? Math.atan2(f.y - me.y, f.x - me.x) : me.angle; return { target, boost: p.boostT > 0 }; };
  // Lái "như người": đích đổi mỗi 1–2,5 s (khối gần phía trước, hay khối to), tay chuột rung (quá trình Ornstein–Uhlenbeck sd ~0,3 rad, τ 0,35 s), thỉnh thoảng bẻ lái gấp,
  // thấy rắn khác gần phía trước thì né sau phản xạ 0,25 s (nhìn ảnh cũ), tăng tốc khi gần khối hoặc khi né.
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const humanSteer = (p) => {
    const tb = p.table, w = tb.world, me = tb.me; if (!me?.alive) { p.h = null; return {}; }
    const h = (p.h ||= { goal: null, gt: -9, ou: 0, flick: 0, seen: [], dodge: 0, dodgeT: -9, boost: 0, lastAng: me.angle });
    if (hub.t - h.gt > 1 + rnd() * 1.5 || !h.goal || !w.free.some((f) => f.id === h.goal && !f.hide)) {
      let best = null, bs = 1e9; for (const f of w.free) { if (f.hide || f.v > me.blocks[0].v * 2) continue; const d = Math.hypot(f.x - me.x, f.y - me.y), da = Math.abs(Math.atan2(Math.sin(Math.atan2(f.y - me.y, f.x - me.x) - me.angle), Math.cos(Math.atan2(f.y - me.y, f.x - me.x) - me.angle))); const sc = d * (1 + da * 0.8) / Math.sqrt(f.v); if (sc < bs) { bs = sc; best = f; } }
      h.goal = best ? best.id : -1; h.gt = hub.t;
    }
    h.ou += (-h.ou / 0.35 + gauss() * 0.3 * Math.sqrt(2 / 0.35)) / 60; if (rnd() < 1 / (6 * 60)) h.flick = (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd()); h.flick *= 0.96;
    // phản xạ trễ: nhìn vị trí rắn khác 0,25 s trước (chỉ đầu + 6 khối đầu)
    h.seen.push([hub.t, w.snakes.filter((o) => o !== me && o.alive && o.blocks.length).map((o) => ({ id: o.id, b: o.blocks.slice(0, 8).map((b) => [b.x, b.y, sizeOf(b.v) / 2]) }))]); while (h.seen.length && h.seen[0][0] < hub.t - 0.25) { if (h.seen.length > 1 && h.seen[1][0] <= hub.t - 0.25) h.seen.shift(); else break; }
    let dodge = 0; const stale = h.seen[0]?.[1] || [], ahead = (a) => me.angle + a;
    for (const o of stale) for (const [bx, by, br] of o.b) { const d = Math.hypot(bx - me.x, by - me.y); if (d > 7 + br) continue; const rel = Math.atan2(by - me.y, bx - me.x) - me.angle, rr = Math.atan2(Math.sin(rel), Math.cos(rel)); if (Math.abs(rr) < 1.0) dodge = rr > 0 ? -1.2 : 1.2; }
    if (dodge) { h.dodge = dodge; h.dodgeT = hub.t; } else if (hub.t - h.dodgeT > 0.5) h.dodge = 0;
    const f = w.free.find((q) => q.id === h.goal); let base = Math.hypot(me.x, me.y) > 48 ? Math.atan2(-me.y, -me.x) : f ? Math.atan2(f.y - me.y, f.x - me.x) : me.angle;
    const target = base + h.ou + h.flick + h.dodge;
    if (p.boostT <= 0 && ((f && Math.hypot(f.x - me.x, f.y - me.y) < 8 && rnd() < 1 / 120) || (h.dodge && rnd() < 1 / 40))) p.boostT = 0.6 + rnd() * 0.6; p.boostT -= 1 / 60;
    return { target, boost: p.boostT > 0 };
  };
  let measuring = false;
  const st = { host: { mine: blank(), other: blank() }, client: { mine: blank(), other: blank() } };
  // Bắt từng lần sửa vị trí: chụp vị trí / phần kéo trước và sau khi máy nhận một tin.
  const onDeliver = (o, msg) => {
    const p = byRelay.get(o); if (!p) return;
    const w0 = p.table.world, role = p.table.role;
    const snap = w0 ? new Map(w0.snakes.filter((s) => s.alive).map((s) => [s, { x: s.x, y: s.y, px: s.pendX || 0, py: s.pendY || 0, corr: s.corr }])) : null;
    for (const fn of o.listeners) fn(msg);
    const w = p.table.world;
    if (!measuring || !snap || w !== w0 || (role !== 'host' && role !== 'client')) return;
    const side = role === 'host' ? st.host : st.client;
    for (const [s, b] of snap) {
      if (!s.alive) continue;
      let size = 0;
      if (role === 'host') { if (s.corr && s.corr !== b.corr) size = Math.hypot(s.corr.dx, s.corr.dy) * 0.2 / (s.corr.dur || 0.2); } // 28/10: kéo mượt dài hơn 0,2 s thì tính theo tốc độ kéo (quy về kéo 0,2 s) — kéo 1 s chỉ bằng 1/5 độ giật
      else {
        const inst = Math.hypot(s.x - b.x, s.y - b.y);
        size = inst + Math.hypot((s.pendX || 0) - b.px, (s.pendY || 0) - b.py); // dịch tức thì + phần kéo mượt MỚI do tin này (đổi của pendX/pendY; 28/10 A1: tính cả rắn mình)
      }
      if (size < 0.02) continue;
      const o2 = s.isPlayer ? side.mine : side.other, B = size / bodyLen(s);
      o2.n++; o2.sumB += B; o2.maxB = Math.max(o2.maxB, B); if (B > 2) o2.big++; o2.sizes.push(B);
    }
  };
  const tick = async () => {
    hub.t += 1 / 60; hub.deliver(onDeliver); if (FAKE) { FAKE.tick(hub.t); await null; await null; }
    for (const p of P) p.table.update(1 / 60, DRIVE === 'human' ? humanSteer(p) : steer(p));
    const host = P.find((p) => p.table.role === 'host');
    if (host) for (const q of humans(host.table.world)) if (!q.alive && host.table.world.t - (q.deathT ?? -9) > 1.5 && rnd() < 0.02) reviveHuman(host.table.world, q); // hồi sinh như người thật: sau màn chết (≥ 1,5 s; trước 28/10 có thể hồi sinh ngay trong cùng tick nên máy khách không thấy chết)
  };
  P[0].table.join(); for (let i = 0; i < 90; i++) await tick(); for (const p of P.slice(1)) { p.table.join(); for (let i = 0; i < 20; i++) await tick(); } for (let i = 0; i < 300; i++) await tick();
  measuring = true; if (B1 !== '') hub.budget = Number(B1);
  const t0 = hub.t, n0 = P.map((p) => p.relay.sends.length), prev = P.map(() => new Map()), backOn = P.map(() => new Map());
  let lowT = 0, cgT = 0, hzSum = 0, hostSamples = 0;
  const myDiv = [], lastTouch = P.map(() => new Map()), deaths = { n: 0, unseen: 0, unseenBeforeMsg: 0, cause: {}, gaps: [] }; // lần cuối (giờ) đầu rắn mình chạm từng rắn khác / viền trên máy mình
  for (const p of P) p.table.drain();
  for (const k of Object.keys(hub.sizes)) hub.sizes[k] = []; // cỡ tin chỉ tính trong lúc đo
  const touch = P.map(() => new Map()), eat = { n: 0, miss: 0 }; // ăn hụt: id khối máy khách đã chạm → giờ chạm
  const flick = { ghost: 0, ghostSec: 0, massDown: 0, reappear: 0 };
  const chip = { host: 0, client: 0 }, frames = { host: 0, client: 0 }; // thời gian chip 🌙 Tiết kiệm hiện (table.throttled)
  for (let f = 0; f < 60 * SECS; f++) {
    await tick();
    for (const p of P) {
      const w = p.table.world, role = p.table.role; if (!w || (role !== 'host' && role !== 'client')) continue;
      const side = role === 'host' ? st.host : st.client, pv = prev[p.i], bo = backOn[p.i];
      for (const s of w.snakes) {
        const q = pv.get(s); pv.set(s, s.alive ? { x: s.x, y: s.y, a: s.angle } : null);
        if (!s.alive || !q) { bo.delete(s); continue; }
        if (role === 'host' && !s.human) continue; // bot ở máy chủ là sự thật, không bị sửa: không tính vào "rắn khác" của chủ bàn
        const o2 = s.isPlayer ? side.mine : side.other; o2.aliveS += 1 / 60;
        const along = (s.x - q.x) * Math.cos(q.a) + (s.y - q.y) * Math.sin(q.a);
        const back = along < -0.02; if (back && !bo.get(s)) o2.back++; bo.set(s, back);
        if (Math.hypot(s.x - q.x, s.y - q.y) > STEP_MAX + bodyLen(s)) o2.tele++; // dịch tức thì trong 1 khung quá 1 thân (ngoài bước đi thường)
      }
      if (role === 'client' && w.player?.alive && !w.dying && f % 6 === 0) { const hw = P.find((h) => h.table.role === 'host')?.table.world, hs = hw?.snakes.find((q) => q.id === w.player.id); if (hs?.alive) myDiv.push(Math.hypot(hs.x - w.player.x, hs.y - w.player.y)); } // lệch rắn mình: máy khách so với bản ở chủ bàn cùng lúc
      if (role === 'client') { // 'chết oan': lúc nổ, trong 1 s trước đó trên máy mình đầu rắn mình chưa từng chạm rắn kẻ giết (thân, đầu, hay đầu mờ đầu + 2 đốt) / viền
        const me = w.player, lt = lastTouch[p.i], put = (k, g) => { const a = lt.get(k) || []; a.push([hub.t, g]); while (a.length && a[0][0] < hub.t - 1.5) a.shift(); lt.set(k, a); };
        if (me?.alive && me.blocks.length && !w.dying) {
          const ra = sizeOf(me.blocks[0].v) / 2 * 0.95;
          put('edge', R - (Math.hypot(me.x, me.y) + ra));
          for (const o of w.snakes) {
            if (o === me || !o.alive || !o.blocks.length || Math.hypot(o.x - me.x, o.y - me.y) > 40) continue;
            const gap = (bx, by, v, k) => Math.hypot(me.x - bx, me.y - by) - (ra + sizeOf(v) / 2 * k);
            let g = Math.min(...o.blocks.map((b, j) => gap(b.x, b.y, b.v, j ? 0.9 : 0.95)));
            if (o.ghost) g = Math.min(g, ...o.blocks.slice(0, 3).map((b, j) => gap(b.x + o.ghost.dx, b.y + o.ghost.dy, b.v, j ? 0.9 : 0.95)));
            put(o.id, g);
          }
        } else if (me?.alive && w.dying) { const ra = sizeOf(me.blocks[0]?.v || 2) / 2 * 0.95; for (const o of w.snakes) if (o !== me && o.alive && o.blocks.length) put(o.id, Math.min(...o.blocks.map((b, j) => Math.hypot(me.x - b.x, me.y - b.y) - (ra + sizeOf(b.v) / 2 * (j ? 0.9 : 0.95))))); put('edge', R - (Math.hypot(me.x, me.y) + ra)); } // đang đóng băng: vẫn tính (kẻ giết chạy tới chỗ va chạm)
        for (const e of p.table.drain()) if (e.type === 'die' && me && e.id === me.id && e.cause !== 'left') {
          const a = lt.get(e.by ? e.by : 'edge') || [], inW = (t0, t1) => a.filter(([t]) => t >= t0 && t <= t1 + 1e-9), seen = (t0, t1) => inW(t0, t1).some(([, g]) => g < 0.1); // 0,1: vị trí trong tin làm tròn 0,1 đơn vị
          const gmin = Math.min(9, ...inW(hub.t - 1, hub.t).map(([, g]) => g));
          deaths.n++; (deaths.cause[e.cause] ||= { n: 0, unseen: 0 }).n++;
          if (!seen(hub.t - 1, hub.t)) { deaths.unseen++; deaths.cause[e.cause].unseen++; deaths.gaps.push(gmin); }
          if (!seen(hub.t - 1, hub.t - FREEZE)) deaths.unseenBeforeMsg++;
        }
      }
      if (role === 'client') { // chớp (28/10): đầu mờ bật / tắt, điểm của mình tụt khi còn sống, khối tự do ẩn rồi hiện lại (xin ăn không được xác nhận)
        const fl = (p.fl ||= { g: new Map(), m: null, hid: new Map() });
        for (const o of w.snakes) { if (o.isPlayer || !o.alive) { fl.g.delete(o); continue; } const gh = !!o.ghost, pg = fl.g.get(o); if (pg !== undefined && pg !== gh) flick.ghost++; fl.g.set(o, gh); if (gh) flick.ghostSec += 1 / 60; }
        const me2 = w.player; if (me2?.alive && !w.dying) { const mm = me2.blocks.reduce((a, b) => a + b.v, 0); if (fl.m != null && mm < fl.m) flick.massDown++; fl.m = mm; } else fl.m = null;
        for (const f of w.free) { const pv = fl.hid.get(f.id); if (pv && !f.hide && !f.gone) flick.reappear++; fl.hid.set(f.id, !!f.hide); } if (fl.hid.size > 3000) fl.hid.clear();
      }
      if (role === 'client') { const tm = touch[p.i], hw = P.find((h) => h.table.role === 'host')?.table.world; for (const f of w.free) if (f.hide && !tm.has(f.id)) tm.set(f.id, hub.t); for (const [id, t1] of tm) if (hub.t - t1 > 3.2) { tm.delete(id); if (hw) { eat.n++; if (hw.free.some((q) => q.id === id)) eat.miss++; } } }
      if (p.table.throttled) chip[role] += 1 / 60; frames[role] += 1 / 60;
      if (role === 'host') { const x = p.table.stats(); hostSamples++; hzSum += x.hz; if (x.hz < NET.hz - 1e-6) lowT += 1 / 60; if (x.cg > 0) cgT += 1 / 60; }
    }
  }
  const dur = hub.t - t0, per = P.map((p, i) => (p.relay.sends.length - n0[i]) / dur);
  const hostI = P.findIndex((p) => p.table.role === 'host');
  const all = P.flatMap((p) => p.relay.sends.filter((t) => t > t0)).sort((a, b) => a - b); let peak = 0, peak5 = 0; // đỉnh tin cả bàn trong 1 s / TB 5 s trượt
  for (let i = 0, j = 0, k = 0; i < all.length; i++) { while (all[i] - all[j] > 1) j++; while (all[i] - all[k] > 5) k++; peak = Math.max(peak, i - j + 1); peak5 = Math.max(peak5, (i - k + 1) / 5); }
  const humansMax = Math.max(0, ...P.map((p) => (p.table.role === 'host' ? humans(p.table.world).length : 0)));
  return { p2pMsgs: FAKE?.stats.msgs ?? 0, p2pOpened: FAKE?.stats.opened ?? 0, p2pAtEnd: P[hostI]?.table.stats().p2p ?? 0, flick, ctlWhy: P.filter((p) => p.table.role === 'client').reduce((a, p) => { for (const [k, v] of Object.entries(p.table.stats().ctlWhy || {})) a[k] = (a[k] || 0) + v; return a; }, {}), claims: P[P.findIndex((p) => p.table.role === 'host')]?.table.stats().claims, eat, humansMax, eco: P[hostI]?.table.stats().eco, st, deaths, myDiv, sizes: hub.sizes, peak, peak5, total: per.reduce((a, b) => a + b, 0), hostRate: per[hostI], lowT: lowT / dur, cgT: cgT / dur, hzAvg: hzSum / Math.max(1, hostSamples), chipHost: chip.host / Math.max(1e-9, frames.host), chipClient: chip.client / Math.max(1e-9, frames.client), roles: P.map((p) => p.table.role).join(','), stats: P[hostI]?.table.stats() };
}

const runs = []; for (let i = 0; i < SEEDS; i++) runs.push(await once(i + 1));
const merge = (side, k) => runs.reduce((a, r) => { const o = r.st[side][k]; a.n += o.n; a.sumB += o.sumB; a.big += o.big; a.maxB = Math.max(a.maxB, o.maxB); a.aliveS += o.aliveS; a.back += o.back; a.tele += o.tele; a.sizes.push(...o.sizes); return a; }, blank());
const fmt = (o) => { const s = [...o.sizes].sort((a, b) => a - b), q = (p) => (s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0); return { corrections: o.n, avgBody: +(o.sumB / Math.max(1, o.n)).toFixed(2), p90Body: +q(0.9).toFixed(2), maxBody: +o.maxB.toFixed(1), bigPer10s: +(o.big / Math.max(1e-9, o.aliveS / 10)).toFixed(2), backPer10s: +(o.back / Math.max(1e-9, o.aliveS / 10)).toFixed(2), telePer10s: +(o.tele / Math.max(1e-9, o.aliveS / 10)).toFixed(2), snakeSec: Math.round(o.aliveS) }; };
const out = { tabs: TABS, secs: SECS, seeds: SEEDS, net: { lagMs: LAG * 1000, jitterMs: JIT * 1000, spike: SPIKE, spikeMs: SPIKE_S * 1000 } };
for (const side of ['host', 'client']) for (const k of ['mine', 'other']) out[`${side}.${k}`] = fmt(merge(side, k));
const avg = (f) => runs.reduce((a, r) => a + f(r), 0) / runs.length;
out.relay = { tablePerSec: +avg((r) => r.total).toFixed(2), maxSeed: +Math.max(...runs.map((r) => r.total)).toFixed(2), peak1s: Math.max(...runs.map((r) => r.peak)), peak5sAvg: +Math.max(...runs.map((r) => r.peak5)).toFixed(2), hostPerSec: +avg((r) => r.hostRate).toFixed(2), hostHzAvg: +avg((r) => r.hzAvg).toFixed(2), hostLowered: `${(avg((r) => r.lowT) * 100).toFixed(0)} %`, cgOn: `${(avg((r) => r.cgT) * 100).toFixed(0)} %`, chipHost: `${(avg((r) => r.chipHost) * 100).toFixed(0)} %`, chipClient: `${(avg((r) => r.chipClient) * 100).toFixed(0)} %` };
const D = runs.reduce((a, r) => ({ n: a.n + r.deaths.n, unseen: a.unseen + r.deaths.unseen, pre: a.pre + r.deaths.unseenBeforeMsg }), { n: 0, unseen: 0, pre: 0 });
out.deaths = { clientDeaths: D.n, wrongful: D.unseen, wrongfulPct: `${(100 * D.unseen / Math.max(1, D.n)).toFixed(1)} %`, wrongfulBeforeMsgPct: `${(100 * D.pre / Math.max(1, D.n)).toFixed(1)} %`,
  byCause: runs.reduce((a, r) => { for (const [k, v] of Object.entries(r.deaths.cause)) { a[k] ||= { n: 0, unseen: 0 }; a[k].n += v.n; a[k].unseen += v.unseen; } return a; }, {}),
  wrongGapUnits: (() => { const g = runs.flatMap((r) => r.deaths.gaps).sort((x, y) => x - y), q = (k) => (g.length ? +g[Math.min(g.length - 1, Math.floor(g.length * k))].toFixed(2) : 0); return { p50: q(0.5), p90: q(0.9) }; })(), // chết oan: khoảng hở nhỏ nhất (đơn vị) còn thấy trên máy mình
  note: 'chết oan = lúc nổ, trong 1 s trước đó trên máy mình đầu rắn mình chưa chạm rắn kẻ giết (thân / đầu / đầu mờ) hay viền; BeforeMsg: chỉ tính tới lúc tin chết tới (trước đóng băng)' };
const pct = (a, q) => { const s2 = [...a].sort((x, y) => x - y); return s2.length ? s2[Math.min(s2.length - 1, Math.floor(s2.length * q))] : 0; };
out.eatMiss = (() => { const n = runs.reduce((a, r) => a + r.eat.n, 0), m = runs.reduce((a, r) => a + r.eat.miss, 0); return { touched: n, miss: m, pct: `${(100 * m / Math.max(1, n)).toFixed(1)} %` }; })();
out.claims = runs.reduce((a, r) => { for (const [k, v] of Object.entries(r.claims || {})) a[k] = (a[k] || 0) + v; return a; }, {}); // yêu cầu xin ăn host nhận: ok / gone (khối đã mất) / big / far / path / dead
out.ctlWhy = runs.reduce((a, r) => { for (const [k, v] of Object.entries(r.ctlWhy || {})) a[k] = (a[k] || 0) + v; return a; }, {}); // lý do gửi tin điều khiển (cộng các máy khách còn là khách cuối lượt)
out.flicker = (() => { const a = runs.reduce((x, r) => ({ ghost: x.ghost + r.flick.ghost, ghostSec: x.ghostSec + r.flick.ghostSec, massDown: x.massDown + r.flick.massDown, reappear: x.reappear + r.flick.reappear }), { ghost: 0, ghostSec: 0, massDown: 0, reappear: 0 }), sec = SECS * runs.length * Math.max(1, TABS - 1) / 10; return { ghostFlipsPer10sPerClient: +(a.ghost / sec).toFixed(1), ghostOnSecPerClient: +(a.ghostSec / (sec / 10)).toFixed(1), ownMassDownPer10s: +(a.massDown / sec).toFixed(2), blockReappearPer10s: +(a.reappear / sec).toFixed(2) }; })();
out.p2p = P2P === '' ? null : { share: Number(P2P), directPeersAtEndHost: runs.map((r) => r.p2pAtEnd), channelsOpened: runs.map((r) => r.p2pOpened), directMsgsPerSec: +(runs.reduce((a, r) => a + r.p2pMsgs, 0) / (SECS * runs.length)).toFixed(1) };
out.eco = runs.map((r) => r.eco ?? null); out.humansAtEnd = runs.map((r) => r.humansMax);
out.myDivUnits = (() => { const a = runs.flatMap((r) => r.myDiv).sort((x, y) => x - y), q = (k) => +(a[Math.min(a.length - 1, Math.floor(a.length * k))] || 0).toFixed(2); return { p50: q(0.5), p90: q(0.9), p99: q(0.99) }; })(); // rắn mình ở máy khách lệch bản ở chủ bàn (cùng thời điểm; chủ bàn quyết va chạm theo bản của nó)
out.msgSize = Object.fromEntries(['st', 'kf', 'ctl'].map((k) => { const a = runs.flatMap((r) => r.sizes[k] || []); return [k, { n: a.length, p50: pct(a, 0.5), p99: pct(a, 0.99), max: a.length ? Math.max(...a) : 0 }]; }));
out.roles = runs.map((r) => r.roles);
console.log(`src = ${SRC}`);
console.log(JSON.stringify(out, null, 1));
