// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm Lô tô Am Công Việc, vận hành duyệt: node scripts/check-loto.mjs [-v]
// Không mạng: 1) luật (rules.js): vé 9 × 3, dãy 90 số, kinh · 2) relay thật (relay/src/index.js, Durable Object giả): kênh lt, cái, trần
// 3) net.js nhiều máy qua relay thật + đồng hồ giả: chạy trọn ván, đếm tin gửi lên mỗi ván (10 người ≤ 100; 30 người báo số), kinh đồng loạt, cái rời
// 4) mã nguồn: textContent, không Convex, không chơi với máy, chunk play.js ≤ 15 KB gzip.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({ resolve(s, c, next) {
  if (s === 'cloudflare:workers') return { url: 'data:text/javascript,' + encodeURIComponent('export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }'), shortCircuit: true };
  return next(s, c);
} });
const verbose = process.argv.includes('-v');
// Gieo seed cố định cho mọi Math.random trong kiểm (net.start chọn seed ván bằng Math.random; trước đây không gieo nên ván nào cái kinh trước thì ✗ chập chờn).
// Đổi seed: LOTO_SEED=123 node scripts/check-loto.mjs. Thất bại luôn in seed để tái hiện.
const SEED = Number(process.env.LOTO_SEED) || 20261105, mulberry = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
Math.random = mulberry(SEED);
let bad = 0;
const ok = (cond, msg) => { if (!cond) bad++; if (!cond || verbose) console.log(`${cond ? '✓' : '✗'} ${msg}`); };
const R = await import(path.join(ROOT, 'src/den/loto/rules.js'));

// ---------- 1) luật ----------
{
  let good = 0;
  for (let i = 0; i < 300; i++) {
    const t = R.ticket(1000 + i, `Người ${i % 7}`, i % 3), nums = t.flat().filter(Boolean);
    const rows = t.every((row) => row.filter(Boolean).length === 5), cols = [...Array(9).keys()].every((c) => { const col = t.map((r) => r[c]).filter(Boolean), lo = c === 0 ? 1 : c * 10, hi = c === 8 ? 90 : c * 10 + 9; return col.length >= 1 && col.length <= 3 && col.every((n) => n >= lo && n <= hi) && col.every((n, k) => !k || n > col[k - 1]); });
    if (rows && cols && new Set(nums).size === 15) good++;
  }
  ok(good === 300, `vé 9 × 3: mỗi hàng 5 số, mỗi cột 1–3 số đúng chục (cột 1: 1–9, cột 9: 80–90) tăng dần, 15 số không trùng (${good}/300)`);
  ok(JSON.stringify(R.ticket(7, 'Sang', 1)) === JSON.stringify(R.ticket(7, 'Sang', 1)) && JSON.stringify(R.ticket(7, 'Sang', 1)) !== JSON.stringify(R.ticket(7, 'Kim', 1)), 'vé xác định theo seed + tên + số vé (máy khác tính ra y hệt, không gửi vé)');
  const q = R.drawSeq(42); ok(q.length === 90 && new Set(q).size === 90 && Math.min(...q) === 1 && Math.max(...q) === 90 && JSON.stringify(R.drawSeq(42)) === JSON.stringify(q), 'dãy bốc 90 số không lặp, xác định theo seed');
  const t = R.ticket(42, 'Sang', 0), row = t[1].filter(Boolean), k = Math.max(...row.map((n) => q.indexOf(n) + 1));
  ok(R.isKinh(42, 'Sang', 0, 1, k) && !R.isKinh(42, 'Sang', 0, 1, k - 1) && !R.isKinh(42, 'Sang', 3, 1, 90) && !R.isKinh(42, 'Sang', 0, 3, 90) && !R.isKinh(42, 'Sang', 0, 1, 91), 'kinh: đủ 5 số một hàng trong k số đầu thì đúng, thiếu 1 số thì sai; vé / hàng / k ngoài khoảng thì sai');
  ok(R.doc(25) === 'hai mươi lăm' && R.doc(21) === 'hai mươi mốt' && R.doc(14) === 'mười bốn' && R.doc(34) === 'ba mươi tư' && R.hoCau(88) === 'Phát phát' && R.MAU.length >= 6 && R.MAU.length <= 8, 'câu hô đọc số tiếng Việt (lăm / mốt / tư), bảng màu vé 6–8 màu');
}

// ---------- 2) relay thật: kênh lt ----------
globalThis.WebSocketPair = class { constructor() { return { 0: {}, 1: {} }; } };
globalThis.WebSocketRequestResponsePair = class {};
const realNow = Date.now; let T = realNow(); Date.now = () => T;
const { Room } = await import(path.join(ROOT, 'relay/src/index.js'));
const mkRoom = () => { const sockets = [], store = new Map(); const ctx = { getWebSockets: () => sockets, acceptWebSocket: (w) => sockets.push(w), setWebSocketAutoResponse() {}, blockConcurrencyWhile: (f) => f(), storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, v) } };
  const room = new Room(ctx, {}); room.up = 0; const orig = room.webSocketMessage.bind(room); room.kinds = {}; room.webSocketMessage = (ws, raw) => { room.up++; const m = JSON.parse(raw), k = m.t === 'lt' ? m.k : m.t + (m.on ? '+' : '-'); room.kinds[k] = (room.kinds[k] || 0) + 1; return orig(ws, raw); };
  const mk = (name) => { const w = { name, got: [], att: null, readyState: 1, send(t) { this.got.push(JSON.parse(t)); this.onRx?.(JSON.parse(t)); }, close() {}, serializeAttachment(a) { this.att = a; }, deserializeAttachment() { return this.att; } }; sockets.push(w); room.save(w, { ok: true, name, pos: null, at: 0, watch: [] }); return w; };
  return { room, sockets, mk }; };
{
  await new Promise((r) => setTimeout(r, 0));
  const { room, sockets, mk } = mkRoom(); await new Promise((r) => setTimeout(r, 0));
  const say = async (ws, m) => room.webSocketMessage(ws, JSON.stringify(m));
  const a = mk('Sang'), b = mk('Kim'), c = mk('Minh'), x = mk('Hoa');
  await say(a, { t: 'watch', table: 'lt:cv', on: true });
  ok(a.got.at(-1)?.k === 'host' && a.got.at(-1).d.h === null, 'vào bàn: relay trả riêng {k:host, d:{h:null}} khi bàn chưa có cái');
  await say(a, { t: 'lt', k: 'open', d: { v: 2, c: 1 } }); T += 1100;
  await say(b, { t: 'watch', table: 'lt:cv', on: true });
  ok(b.got.at(-1)?.k === 'host' && b.got.at(-1).d.h === 'Sang' && room.state(a).ltHost === true, 'open đầu tiên làm cái (lưu ltHost trong attachment); người vào sau được báo cái là Sang');
  await say(b, { t: 'lt', k: 'open', d: {} }); ok(b.got.at(-1)?.k === 'host' && b.got.at(-1).d.h === 'Sang' && !room.state(b).ltHost, 'open khi đã có cái: bỏ, trả riêng tên cái');
  T += 1100; await say(b, { t: 'lt', k: 'in', d: { v: 1, c: 2 } });
  ok(a.got.at(-1)?.k === 'in' && a.got.at(-1).from === 'Kim' && !b.got.some((m) => m.k === 'in'), 'tin lt chuyển cho cả bàn kèm from theo phiên, không gửi lại người gửi');
  T += 1100; await say(b, { t: 'lt', k: 'so', d: { k: 1, n: 5 } }); await say(b, { t: 'lt', k: 'go', d: { sd: 1 } });
  ok(!a.got.some((m) => m.k === 'so' || m.k === 'go'), 'chỉ cái gửi go / so / kq / sync');
  await say(x, { t: 'lt', k: 'in', d: {} }); ok(!a.got.some((m) => m.from === 'Hoa'), 'người gửi phải đang watch lt:cv');
  const n0 = a.got.length; T += 1100; await say(b, { t: 'lt', k: 'in', d: { s: 'x'.repeat(320) } }); T += 1100; await say(b, { t: 'lt', k: 'hack', d: {} }); T += 1100; await say(b, { t: 'lt', k: 'in', d: [1] }); T += 1100; await say(b, { t: 'lt', k: 'in' });
  ok(a.got.length === n0, 'bỏ: d > 300 ký tự, loại tin lạ, d là mảng, thiếu d');
  T += 1100; await say(a, { t: 'lt', k: 'go', d: { sd: 9, g: 6 } }); T += 1100; await say(a, { t: 'lt', k: 'so', d: { k: 1, n: 3 } }); T += 1500; await say(a, { t: 'lt', k: 'so', d: { k: 2, n: 4 } });
  ok(b.got.filter((m) => m.k === 'so').length === 1, 'so cách nhau < 4,5 s bị bỏ');
  T += 4600; await say(a, { t: 'lt', k: 'so', d: { k: 2, n: 4 } }); ok(b.got.filter((m) => m.k === 'so').length === 2, 'so cách ≥ 4,5 s thì chuyển');
  await say(a, { t: 'lt', k: 'so', d: { k: 3, n: 5 } }); ok(b.got.filter((m) => m.k === 'so').length === 2, 'mỗi tên ≤ 1 tin / s');
  await say(c, { t: 'watch', table: 'lt:cv', on: true }); T += 1100;
  await say(b, { t: 'lt', k: 'kinh', d: { v: 0, r: 0, k: 2 } }); await say(c, { t: 'lt', k: 'kinh', d: { v: 0, r: 0, k: 2 } }); T += 1100; await say(c, { t: 'lt', k: 'kinh', d: { v: 0, r: 1, k: 2 } });
  ok(a.got.filter((m) => m.k === 'kinh').length === 1 && a.got.find((m) => m.k === 'kinh').from === 'Kim', 'kinh đồng loạt: cả bàn chỉ nhận kinh đầu tiên trong 3 s, các kinh sau bị relay bỏ');
  T += 3100; await say(c, { t: 'lt', k: 'kinh', d: { v: 0, r: 1, k: 3 } }); ok(a.got.filter((m) => m.k === 'kinh').length === 2, 'sau 3 s nhận kinh tiếp');
  await say(c, { t: 'watch', table: 'lt:cv', on: false }); ok(!room.state(c).watch.includes('lt:cv') && a.got.at(-1)?.k === 'bye' && a.got.at(-1).from === 'Minh' && a.got.at(-1).d.h === 0, 'rời bàn (watch off): relay phát bye thay người đó');
  T += 1100; await say(a, { t: 'lt', k: 'sync', to: 'Kim', d: { ph: 'cho' } }); ok(b.got.at(-1)?.k === 'sync', 'sync đích danh 1 người');
  room.gone(a); const lb = b.got.filter((m) => m.t === 'lt').at(-1); ok(lb?.k === 'bye' && lb.from === 'Sang' && lb.d.h === 1, 'cái đóng kết nối: relay gửi bye (h = 1) cho cả bàn');
  sockets.splice(sockets.indexOf(a), 1); T += 1100; await say(b, { t: 'lt', k: 'open', d: {} }); ok(room.state(b).ltHost === true, 'cái rời: người khác open được làm cái mới');
  room.use.msgs = 86_000; T += 1100; await say(b, { t: 'lt', k: 'go', d: { sd: 1 } }); ok(b.got.at(-1)?.k === 'off', 'mức dùng ≥ 85 %: relay không nhận open / go (báo off)'); room.use.msgs = 0;
  const src = readFileSync(path.join(ROOT, 'relay/src/index.js'), 'utf8');
  ok(/const FEATURES = \[[^\]]*'lt'\]/.test(src) && /\['\{"t":"lt"', 'lt'\]/.test(src) && (room.use.by?.lt || 0) > 10 && !/LT_MAX_PEOPLE|'full'/.test(src) && !/new_classes|class \w+ extends DurableObject[\s\S]*class \w+ extends DurableObject/.test(src), `relay: FEATURES có 'lt', KIND_OF đếm by.lt (${room.use.by?.lt}), không trần số người, không thêm Durable Object`);
}

// ---------- 3) net.js nhiều máy qua relay thật, đồng hồ giả ----------
const N = await import(path.join(ROOT, 'src/den/loto/net.js'));
function world(n, opts = {}) {
  const { room, mk } = mkRoom(), timers = [];
  const setT = (fn, ms) => { const t = { at: T + ms, fn }; timers.push(t); return t; }, clrT = (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); };
  const run = (ms) => { const end = T + ms; for (;;) { timers.sort((p, q) => p.at - q.at); const t = timers[0]; if (!t || t.at > end) break; timers.shift(); T = Math.max(T, t.at); t.fn(); } T = end; };
  const P = [];
  function connect(p) { // một kết nối relay mới cho người p (vào lần đầu hoặc nối lại sau khi rớt)
    const ws = mk(p.name), lst = new Set(); p.ws = ws; p.alive = true;
    const relay = { has: () => true, send: (m) => { if (!p.alive) return false; room.webSocketMessage(ws, JSON.stringify(m)); return true; }, onMessage: (fn) => { lst.add(fn); return () => lst.delete(fn); } };
    ws.onRx = (m) => { for (const f of lst) f(m); };
    p.net = N.createLotoNet({ relay, me: p.name, level: () => opts.level || 0, active: () => p.active, now: () => T, setT, clrT, on: (e, d) => { p.ev.push([e, d]); if (e === 'so' && opts.autoKinh) tryKinh(p); }, onKq: (x) => (p.kq ||= []).push(x) });
  }
  for (let i = 0; i < n; i++) { const p = { name: `N${String(i).padStart(2, '0')}`, ev: [], active: true }; connect(p); P.push(p); }
  function tryKinh(p) { const S = p.net.S; if (S.spect) return; for (let v = 0; v < S.ve; v++) for (let r = 0; r < 3; r++) if (R.isKinh(S.seed, p.name, v, r, S.k)) { p.net.kinh(v, r); return; } }
  const drop = (p) => { p.alive = false; p.net.leave(); room.gone(p.ws); /* tab đóng hẳn: máy cũ dừng mọi hẹn giờ */ const L = room.ctx.getWebSockets(); L.splice(L.indexOf(p.ws), 1); };
  return { room, P, run, timers, connect, drop, setT };
}
{ // 10 người, nhiều seed ván (cái kinh trước, người khác kinh trước, kinh đồng loạt...); thất bại in seed ván
  const SEEDS = 16; let fails = [], hostWins = 0, upMax = 0, last = null;
  for (let g = 0; g < SEEDS; g++) {
    Math.random = mulberry(SEED + g); T += 60_000; const W = world(10, { autoKinh: true });
    for (const p of W.P) { p.net.join(2, 1); W.run(1500); }
    const host = W.P[0], boot = host.net.isHost && W.P.every((p) => p.net.S.host === 'N00') && W.P.every((p) => p.net.S.roster.size === 10);
    const up0 = W.room.up, started = host.net.start(); W.run(90 * 7000);
    const up = W.room.up - up0, kq = W.P.map((p) => JSON.stringify(p.net.S.winners)), w = host.net.S.winners, sd = host.net.S.seed;
    const so = W.P[1].ev.filter((e) => e[0] === 'so').map((e) => e[1].n), seq = R.drawSeq(sd).slice(0, host.net.S.k);
    const good = boot && started && w.length === 1 && kq.every((k) => k === kq[0]) && W.P.every((p) => p.net.S.phase === 'xong') && host.net.S.k < 90 && W.timers.length === 0 && JSON.stringify(so) === JSON.stringify(seq) && up <= 100;
    if (w[0] === 'N00') hostWins++; upMax = Math.max(upMax, up); last = { W, host, up };
    if (!good) fails.push(`LOTO_SEED=${SEED + g} (cái ${boot && started ? 'ok' : 'không mở được'}, thắng: [${w}] k=${host.net.S.k}, kq ${[...new Set(kq)].join(' | ')}, dãy số khớp ${JSON.stringify(so) === JSON.stringify(seq)}, ${up} tin)`);
  }
  ok(!fails.length, `${SEEDS} ván 10 người (seed ${SEED}..${SEED + SEEDS - 1}; cái kinh trước ${hostWins} ván): mỗi ván kết thúc ở kinh đầu tiên, 10 máy cùng kết quả + đúng dãy số, hết hẹn giờ, ≤ 100 tin${fails.length ? ' · LỖI ' + fails.join('; ') : ''}`);
  const { W, host, up } = last; const leaveUp = W.room.up; for (const p of W.P) p.net.leave();
  console.log(`· Lô tô 10 người: ≤ ${upMax} tin / ván (ván cuối ${up} tin, ${host.net.S.k} số), vào bàn 3 tin / người (watch + in + sync), ra 1 tin (${W.room.up - leaveUp} tin rời)`);
}
{ // không trần người: 30 người, tin / ván gần như không tăng vì 1 tin / số chia cho cả bàn
  T += 60_000; const W = world(30, { autoKinh: true });
  for (const p of W.P) { p.net.join(3, 0); W.run(1200); }
  const up0 = W.room.up; W.P[0].net.start(); W.run(90 * 7000); const up = W.room.up - up0;
  ok(W.P.every((p) => p.net.S.phase === 'xong') && up <= 130, `30 người một bàn (không trần): ${up} tin / ván (${W.P[0].net.S.k} số; tin không tăng theo số người, chỉ thêm kinh đồng loạt)`);
  console.log(`· Lô tô 30 người: ${up} tin / ván (${W.P[0].net.S.k} số)`);
}
{ // một mình: không bắt đầu được (không chơi với máy)
  T += 60_000; const W = world(1); W.P[0].net.join(); W.run(2000);
  ok(W.P[0].net.isHost && !W.P[0].net.canStart && !W.P[0].net.start(), 'một mình trong bàn: không bắt đầu được (chờ thêm bạn, không có chơi với máy)');
}
{ // hết 90 số không ai kinh; relay ≥ 70 % hô 8 s; ≥ 85 % không mở ván
  T += 60_000; const W = world(2, { level: 1 }); for (const p of W.P) { p.net.join(1); W.run(1500); }
  W.P[0].net.start(); W.run(7000); ok(W.P[1].net.S.k === 0, 'relay ≥ 70 %: chưa tới 8 s chưa hô số'); W.run(1500); ok(W.P[1].net.S.k === 1, 'relay ≥ 70 %: 8 s / số');
  W.run(95 * 8000); ok(W.P[0].net.S.phase === 'xong' && W.P[0].net.S.k === 90 && W.P[1].net.S.winners.length === 0 && W.timers.length === 0, 'hết 90 số không ai kinh: ván kết thúc, không tự mở ván mới');
  const W2 = world(2, { level: 2 }); for (const p of W2.P) { p.net.join(1); W2.run(1500); } ok(!W2.P[0].net.canStart, 'relay ≥ 85 %: cái không mở ván mới');
}
{ // cái rời giữa ván: ván dừng, người còn lại làm cái mới; người vào giữa ván được sync và chỉ xem
  T += 60_000; const W = world(4); for (const p of W.P.slice(0, 3)) { p.net.join(2); W.run(1500); }
  W.P[0].net.start(); W.run(20_000);
  W.P[3].net.join(2); W.run(3000); ok(W.P[3].net.S.spect && W.P[3].net.S.k === W.P[0].net.S.k && W.P[3].net.S.k > 0, `vào giữa ván: nhận sync (số thứ ${W.P[3].net.S.k}), chỉ xem, ván sau mới có vé`);
  W.drop(W.P[0]); W.run(6000);
  ok(W.P.slice(1).every((p) => p.net.S.phase !== 'choi') && W.P.slice(1).every((p) => p.net.S.host === 'N01') && W.P[1].net.isHost, 'cái đóng tab: ván dừng ở mọi máy, người đứng đầu danh sách làm cái mới');
  const kq = W.P[2].ev.find((e) => e[0] === 'dung'); ok(!!kq, 'máy còn lại nhận sự kiện "cái đã rời, ván dừng"');
  const s = W.P[2]; const wrong = s.net.kinh(0, 0); ok(!wrong, 'kinh khi không có ván / chưa đủ số: không gửi (tự kiểm trước)');
}
{ // (d): 40 người, mỗi người đóng / mở bảng 5 lần trong ván (đóng = giữ chỗ 30 s; mở lại sau 5–20 s, khoá ≥ 5 s ở máy)
  T += 60_000; const W = world(40, { autoKinh: true }); for (const p of W.P) { p.net.join(2, 0); W.run(1200); }
  const up0 = W.room.up; W.P[0].net.start();
  for (const p of W.P.slice(1)) for (let c = 0; c < 5; c++) { const at = 3000 + Math.random() * 200_000, back = 5000 + Math.random() * 15_000;
    W.setT(() => { if (p.net.S.inTable) p.net.park(); }, at); W.setT(() => { if (!p.net.unpark()) p.net.join(2, 0); }, at + back); }
  W.run(90 * 7000); const up = W.room.up - up0;
  ok(W.P[0].net.S.phase === 'xong' && up <= 300, `40 người × 5 lần đóng / mở bảng trong ván: ${up} tin / ván (≤ 300; mở lại trong 30 s giữ chỗ = 0 tin)`);
  console.log(`· Lô tô 40 người vào / ra 5 lần (mở lại 5–20 s): ${up} tin / ván`);
  // cùng kịch bản nhưng mở lại sau 35–60 s (hết giữ chỗ: rời hẳn rồi vào lại, mỗi vòng ≈ 4 tin): báo số, không chặn
  T += 60_000; const W2 = world(40, { autoKinh: true }); for (const p of W2.P) { p.net.join(2, 0); W2.run(1200); }
  const u0 = W2.room.up; W2.P[0].net.start();
  for (const p of W2.P.slice(1)) for (let c = 0; c < 5; c++) { const at = 3000 + c * 50_000 + Math.random() * 5000, back = 35_000 + Math.random() * 10_000;
    W2.setT(() => { if (p.net.S.inTable) p.net.park(); }, at); W2.setT(() => { if (!p.net.unpark()) p.net.join(2, 0); }, at + back); }
  W2.run(90 * 7000); console.log(`· Lô tô 40 người vào / ra 5 lần, mở lại sau 35–45 s (hết giữ chỗ): ${W2.room.up - u0} tin / ván (tham khảo)`);
}
{ // (d): cái rời 3 lần trong ván (đóng tab), người đứng đầu danh sách làm cái mới rồi bắt đầu lại; cái cũ nối lại sau 10 s
  T += 60_000; const W = world(12, { autoKinh: true }); for (const p of W.P) { p.net.join(2, 0); W.run(1200); }
  const up0 = W.room.up; W.P[0].net.start(); let left = 0;
  for (let round = 0; round < 3; round++) {
    W.run(25_000); const h = W.P.find((p) => p.net.isHost && p.alive); W.drop(h); left++;
    W.run(12_000); const nh = W.P.find((p) => p.alive && p.net.isHost); nh?.net.start();
    W.setT(() => { W.connect(h); h.net.join(2, 0); }, 1000); }
  W.run(90 * 7000); const up = W.room.up - up0, hosts = W.P.filter((p) => p.alive && p.net.isHost).length;
  ok(left === 3 && hosts === 1 && W.P.filter((p) => p.alive).every((p) => p.net.S.phase === 'xong') && up <= 300, `cái rời 3 lần trong ván: luôn còn đúng 1 cái, ván cuối kết thúc; ${up} tin (≤ 300)`);
  console.log(`· Lô tô cái rời 3 lần: ${up} tin`, JSON.stringify(W.room.kinds));
}
{ // (c): chỉ máy đang dùng mới tranh làm cái; người không đứng đầu chờ ngẫu nhiên 4–10 s; open bị từ chối không gửi lại in
  T += 60_000; const W = world(3); for (const p of W.P) { p.net.join(1); W.run(1500); }
  W.P[1].active = false; W.drop(W.P[0]); W.run(3000);
  ok(!W.P[1].net.isHost && !W.P[2].net.isHost && W.P[2].net.S.host === null, 'cái rời, người đứng đầu đang không dùng máy (tab ẩn 3 phút): không tranh làm cái');
  W.run(7500); ok(W.P[2].net.isHost && W.P[1].net.S.host === 'N02', 'người kế tiếp (đang dùng máy) làm cái sau 4–10 s ngẫu nhiên');
  const ins = W.P[1].ev.length; void ins;
  const src = readFileSync(path.join(ROOT, 'src/den/loto/net.js'), 'utf8'); ok(/if \(!S\.sentIn\) \{ S\.sentIn = true; send\('in'/.test(src) && /SYNC_GAP_MS = 30_000/.test(src) && /TAKEOVER_JITTER_MS = 6000/.test(src), 'net.js: in chỉ gửi 1 lần mỗi ván (open bị từ chối không gửi lại), sync mỗi tên ≤ 1 / 30 s, chờ 4 + 0–6 s');
  const sp = readFileSync(path.join(ROOT, 'src/den/loto/spot.js'), 'utf8'), pl = readFileSync(path.join(ROOT, 'src/den/loto/play.js'), 'utf8');
  ok(/REOPEN_MS = 5000/.test(sp) && /closedAt = Date\.now\(\)/.test(sp) && /Mất kết nối relay/.test(pl) && /🔄 Vào lại/.test(pl), 'đóng bảng chờ ≥ 5 s mới vào lại; mất relay hiện "Vào lại" (không tự vào lại liên tục)');
}
{ // bye giả bị bỏ; L2: 2 tab cùng tên, đóng tab phụ không phát bye, tab cái đóng thì h = 1, stay = 1
  const { room, mk } = mkRoom(); await new Promise((r) => setTimeout(r, 0)); const a = mk('A'), a2 = mk('A'), b = mk('B'), say = (ws, m) => room.webSocketMessage(ws, JSON.stringify(m));
  T += 60_000; for (const w of [a, a2, b]) await say(w, { t: 'watch', table: 'lt:cv', on: true }); T += 1100; await say(a, { t: 'lt', k: 'open', d: {} });
  T += 1100; await say(b, { t: 'lt', k: 'bye', d: { h: 1 } }); ok(!a.got.some((m) => m.k === 'bye'), ": client gửi bye giả bị relay bỏ ('bye' không nằm trong LT_KINDS, chỉ relay phát)");
  await say(a2, { t: 'watch', table: 'lt:cv', on: false }); ok(!b.got.some((m) => m.k === 'bye'), ': đóng tab phụ (tên còn tab khác ở bàn): không phát bye');
  room.gone(a); const by = b.got.filter((m) => m.k === 'bye'); ok(by.length === 1 && by[0].d.h === 1 && !by[0].d.stay, 'tab cái (tab cuối của tên) đóng: bye h = 1');
  const { room: r2, mk: mk2 } = mkRoom(); await new Promise((r) => setTimeout(r, 0)); const c = mk2('C'), c2 = mk2('C'), e = mk2('E'), s2 = (w, m) => r2.webSocketMessage(w, JSON.stringify(m));
  for (const w of [c, c2, e]) await s2(w, { t: 'watch', table: 'lt:cv', on: true }); T += 1100; await s2(c, { t: 'lt', k: 'open', d: {} }); r2.gone(c);
  const b2 = e.got.filter((m) => m.k === 'bye'); ok(b2.length === 1 && b2[0].d.h === 1 && b2[0].d.stay === 1, 'tab cái đóng nhưng tên còn tab khác ở bàn: bye h = 1, stay = 1 (giữ tên trong danh sách)');
  const N2 = N.createLotoNet({ relay: null, me: 'X', now: () => T, setT: () => 0, clrT: () => {} }); N2.join(1); N2.onMsg({ t: 'lt', k: 'host', d: { h: 'H' } }); N2.onMsg({ t: 'lt', k: 'go', from: 'H', d: { sd: 5, g: 6 } });
  N2.onMsg({ t: 'lt', k: 'kq', from: 'H', d: { w: ['Ai đó'] } }); ok(N2.S.phase === 'xong' && N2.S.winners.length === 0, ': kq có người thắng mà không kèm vé / hàng đúng: máy khác không nhận người thắng');
}
{ // relay: in mỗi tên ≤ 1 / 10 s
  const { room, mk } = mkRoom(); await new Promise((r) => setTimeout(r, 0)); const a = mk('A'), b = mk('B'), say = (ws, m) => room.webSocketMessage(ws, JSON.stringify(m));
  T += 60_000; await say(a, { t: 'watch', table: 'lt:cv', on: true }); await say(b, { t: 'watch', table: 'lt:cv', on: true });
  T += 1100; await say(b, { t: 'lt', k: 'in', d: {} }); T += 2000; await say(b, { t: 'lt', k: 'in', d: {} }); const n1 = a.got.filter((m) => m.k === 'in').length; T += 9000; await say(b, { t: 'lt', k: 'in', d: {} });
  ok(n1 === 1 && a.got.filter((m) => m.k === 'in').length === 2, 'relay: tin in mỗi tên ≤ 1 / 10 s');
}
{ // Elo lô tô (05/11): ván có người kinh ⇒ mọi máy người chơi gọi onKq đúng 1 lần, cùng seed / người kinh / vé hợp lệ, ps đủ người (play.js chỉ báo khi mình thua)
  T += 60_000; const W = world(4, { autoKinh: true }); for (const p of W.P) { p.net.join(2); W.run(1500); }
  W.P[0].net.start(); for (let i = 0; i < 100 && W.P[0].net.S.phase === 'choi'; i++) W.run(6500); W.run(5000);
  const ks = W.P.map((p) => p.kq || []), x = ks[0][0];
  ok(ks.every((l) => l.length === 1) && x && ks.every(([y]) => y.sd === x.sd && y.w === x.w && y.v === x.v && y.r === x.r && y.k === x.k && !y.spect && y.ps.length === 4) && R.isKinh(x.sd, x.w, x.v, x.r, x.k),
    `ván 4 người có người kinh (${x?.w}): cả 4 máy gọi onKq 1 lần, cùng seed / vé / hàng / số đã hô, kinh hợp lệ (máy chủ kiểm lại được), ps đủ 4 tên`);
  W.run(30_000); ok(W.P.every((p) => (p.kq || []).length === 1), 'không gọi onKq lần hai cho cùng ván');
}
Date.now = realNow;

// ---------- 4) mã nguồn + chunk ----------
{
  const files = ['play.js', 'net.js', 'rules.js', 'spot.js'].map((f) => [f, readFileSync(path.join(ROOT, 'src/den/loto', f), 'utf8')]), code = (t) => t.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  ok(files.every(([, t]) => !/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(code(t))), 'lô tô: chữ vào DOM chỉ bằng textContent');
  ok(files.every(([, t]) => !/convex|api\.|mutation|query\(/i.test(code(t))), 'lô tô: không gọi Convex trực tiếp (Elo lô tô đi qua ../co/rank.js)');
  { const p = files.find(([f]) => f === 'play.js')[1], n = files.find(([f]) => f === 'net.js')[1];
    ok(/from '\.\.\/co\/rank\.js'/.test(p) && (code(p).match(/R\.reportLoto\(/g) || []).length === 1 && /reported\.has\(x\.sd\)/.test(p) && /x\.w === me\) \{/.test(p), 'lô tô Elo: play.js báo đúng 1 chỗ (R.reportLoto), mỗi seed 1 lần, người kinh không báo');
    { const cl = code(p).split('\n').filter((l) => /function close\(hard/.test(l) || /clearInterval\(tick\)/.test(l)); ok(code(p).split('\n').some((l) => /^\s*clearInterval\(idleT\); clearInterval\(tick\); clearTimeout\(noteT\);/.test(l)) && !p.split('\n').some((l) => /\/\/[^\n]*clearInterval\(tick\)/.test(l.replace(/clearInterval\(idleT\); clearInterval\(tick\); clearTimeout\(noteT\); \/\/.*/, ''))), ': close() dừng idleT / tick / noteT bằng dòng code thật (không nằm sau //)'); void cl; }
    ok(/const was = S\.phase === 'choi'/.test(n) && /o\.onKq\?\.\(/.test(n), 'lô tô Elo: net.js gọi onKq khi ván đang chơi kết thúc có người kinh (cả lúc giữ chỗ)'); }
  ok(files.every(([, t]) => !/\bbot\b|chơi với máy'|vsBot|solo/i.test(code(t).replace(/không (có )?chơi với máy/g, ''))), 'không có chế độ chơi với máy / bot ()');
  const P = files[0][1]; ok(/has\?\.\('lt'\)/.test(P) && /Lô tô chưa mở/.test(P) && /localStorage\.setItem\(KEY/.test(P) && /const KEY = 'den-loto'/.test(P), "màn chơi: relay không có 'lt' thì 'Lô tô chưa mở'; màu / số vé lưu localStorage 'den-loto'");
  const den = readFileSync(path.join(ROOT, 'src/den/index.js'), 'utf8'); ok(/import\('\.\/play\.js'\)/.test(files[3][1]) && !/from '\.\/loto\/play\.js'/.test(den) && /mountLotoTable\(\{/.test(den), 'play.js nạp lười (chỉ khi vào bàn), bàn dựng trong cảnh đền');
  const r = await build({ entryPoints: [path.join(ROOT, 'src/den/loto/play.js')], bundle: true, minify: true, format: 'esm', write: false, external: ['../../sfx.js', '../../css/inject.js', '../../budget.js'] });
  const gz = gzipSync(r.outputFiles[0].contents, { level: 9 }).length; ok(gz <= 15 * 1024, `chunk lô tô (play + net + rules) ${(gz / 1024).toFixed(1)} KB gzip ≤ 15 KB`);
  const srv = readFileSync(path.join(ROOT, 'server/index.js'), 'utf8'); ok(/den\\\/loto\\\//.test(srv), 'server local phục vụ src/den/loto/');
}
// tam giác bàn lô tô (cần three)
try {
  const THREE = await import('three'), { mountLotoTable } = await import(path.join(ROOT, 'src/den/loto/spot.js'));
  for (const weak of [false, true]) { let tris = 0; const count = (g) => { tris += (g.index ? g.index.count : g.attributes.position.count) / 3; };
    globalThis.document = { createElement: () => ({ className: '', style: { setProperty() {} } }) }; globalThis.addEventListener = () => {};
    mountLotoTable({ THREE, put: count, lit: count, root: { add() {} }, CSS2DObject: class { constructor() { this.position = { set() {} }; } }, x: 0, y: 0, z: 0, am: { c: '#ea580c' }, weak, pos: () => null, onIsland: () => false, busy: () => false, relay: () => null, name: () => '' });
    ok(tris <= (weak ? 200 : 470), `bàn lô tô ${weak ? '(máy yếu)' : ''}: ${tris} tam giác (+0 lệnh vẽ, gộp lưới cảnh)`); }
  delete globalThis.document; delete globalThis.addEventListener;
} catch (e) { if (verbose) console.log(`· bỏ qua đếm tam giác (${e.code || e.message})`); }
console.log(bad ? `✗ ${bad} mục sai` : '✓ Lô tô: tất cả đạt');
process.exit(bad ? 1 : 0);
