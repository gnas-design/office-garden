// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bàn Rắn Công Sở nhiều người (M1, 27/10/2026): phiên chơi chung qua relay Cloudflare (kênh `snk`), không dùng Convex.
// Vai trò trong một phiên:
//   host    — chủ trận: người vào bàn sớm nhất còn ở bàn; chạy mô phỏng đầy đủ (bot, khối số, va chạm) và phát tick delta 1,5 lần/giây (1 khi relay ≥ 70 %) cho cả bàn bằng MỘT tin,
//             keyframe mỗi 6 s. Chơi một mình (không ai khác) thì không gửi gì.
//   client  — người chơi khác (tối đa 6 người thật kể cả chủ trận): chỉ gửi điều khiển khi rắn lệch "bóng" của chủ trận (NET.ctlErr), tự vẽ rắn mình ngay (dự đoán).
//   watch   — người thứ 7 trở đi: chỉ xem, không gửi gì sau tin "xin vào" (bàn đủ 6 thì Space cũng không gửi gì).
// Người đi ngang ngoài bàn (không mở game) xem bảng "Trận này" bằng live.js: chỉ `watch`, không gửi gì khác.
// Chủ trận rời / im lặng quá 2,5 s: người vào sớm kế tiếp lên làm chủ từ bản sao đang có (mỗi người sau chậm thêm 2,5 s); tin có "kỷ" (epoch) tăng dần nên chủ cũ quay lại sẽ nhường.
// Không có relay (hoặc relay không có tính năng 'snake', hoặc relay bị ngắt vì hạn mức): tự làm chủ một mình với bot như bản chơi đơn.
import { createWorld, step, addHuman, removeHuman, reviveHuman, fillBots, addBlock, headV, moveHead, relevel, kill } from './sim.js';
import { createBroadcaster, createReplica, applyKeyframe, applyTick, stepReplica, replicaToWorld, isEmptyTick, CAUSE } from './wire.js';
import { STEP, MAX_PLAYERS, arenaLevel, SPEED, BOOST_MUL, config, sizeOf, R } from './data.js';
import { BUDGET, budgetLevel, HOUR_PLAN, snakeHourShare, crowdSlots } from '../budget.js';
import { createP2P } from './p2p.js';

export const NET = {
  hz: 3,                // chủ trận phát tick (chỉ phần thay đổi) 3 lần/giây (27/10: 1,5 → 3 cho rắn người khác bớt giật; vận hành duyệt bàn 6 người ≤ 8 tin/giây); tối thiểu 1 tin/giây dù không có gì đổi (nhịp tim)
  keyframeS: 6,         // keyframe mỗi 6 s (người mới vào / máy khách lệch thì xin ngay, không đợi)
  silenceS: 2.5,        // chủ trận im quá 2,5 s thì người kế tiếp lên thay (mỗi hạng sau chậm thêm 2,5 s)
  joinWaitS: 0.9,       // vào bàn: chờ keyframe từ chủ trận tối đa 0,9 s rồi tự làm chủ (chờ thêm nếu thấy người vào sớm hơn)
  joinExtraS: 1.8,
  ctlErr: 2.2,          // người chơi chỉ báo lại khi rắn mình lệch khỏi chỗ chủ trận sẽ ước lượng quá 2,2 đơn vị
  ctlMinGapS: 1.2,      // các tin điều khiển cách nhau ≥ 1,2 s (≤ 0,8 tin/giây)
  ctlMinGapSaveS: 2.5,  // relay ≥ 70 %: ≥ 2,5 s
  ctlIdleS: 5.0,        // không có gì đáng báo: 1 tin / 5 s (nhịp tim)
  ctlBoostGapS: 0.15,
  ctlBoostFrac: 0.7,    // tăng tốc đổi thì gửi sau ≥ 0,7 × khoảng cách tối thiểu
  dangerGapS: 0.3,      // bóng sắp chạm (shadowDanger): gửi sớm, cách tin trước ≥ 0,3 s
  dangerLeadS: 0.25,    // nhìn trước 0,25 s (≈ trễ tin tới chủ bàn + kéo)
  dangerMargin: 1,
  dangerErr: 1.5,       // chỉ khi bóng lệch rắn mình quá 1,5 đơn vị
  dangerGhostN: 3,      // rắn khác: đầu + 2 đốt xét cả ở vị trí đầu mờ (ước tính bây giờ)   // bật / tắt tăng tốc gửi sớm (cách nhau ≥ 0,15 s)
  claimsPerMsg: 16,     // số yêu cầu xin ăn tối đa trong một tin điều khiển (hàng chờ 60, wire.js)
  claimFlushS: 1.5,     // khối vừa chạm (xin ăn) chờ gửi chung với tin điều khiển, quá 0,8 s thì gửi riêng
  claimBlockR: 2.6,     // vị trí máy khách báo lúc chạm phải cách khối dưới 2,6 (đầu rắn ~1 + khối ~1 + dư)
  claimNear: 25,        // chỉ chặn tin rác: vị trí máy khách báo khi chạm phải nằm cách đường đi gần đây của rắn host dưới 25 (đo: kiểm chặt hơn — 3,5 — làm 15 % số chạm không ăn được vì rắn host lệch rắn máy khách tới 5 đơn vị khi tin thưa)
  immuneErr: 1.0,       // b2: chủ trận kéo rắn người lệch quá 1,0 đơn vị thì mở cửa sổ miễn va chạm min(RTT + 150 ms, 500 ms)
  immuneAddS: 0.15,
  immuneMaxS: 0.5,
  immuneGapS: 1.5,      // mỗi rắn tối đa 1 cửa sổ / 1,5 s
  deferDeath: 0,        // thử nghiệm cũ, tắt: hoãn chết chờ tin điều khiển. Thay bằng "chạm 2 tick liên tiếp mới chết" (sim.js HIT_HOLD_S)
  corrSnapErr: 20,      // bản sao rắn người khác ở chủ bàn lệch quá 20 đơn vị thì nhảy luôn, dưới thì kéo mượt
  corrSpeed: 4,         // kéo mượt: tối đa ~4 đơn vị/s cộng vào chuyển động (thời gian kéo = lệch / 4, kẹp 0,2 … corrMaxS)
  corrMaxS: 1.2,
  leaveGraceS: 6,       // chủ trận bỏ người không còn trong relay sau 6 s
  rejoinWaitS: 3,       // rớt relay rồi nối lại: chờ bàn cũ trả lời tối đa 3 s (A2)
  tableCap: 8,          // trần cứng cả bàn (tin gửi lên / giây, mọi người cộng lại), chủ trận tự giảm nhịp khi bàn đông (28/10)
  angleStep: (Math.PI * 2) / 45, // 8° (chỉ còn dùng để nhận tin điều khiển bản cũ)
  // Nối thẳng (WebRTC, p2p.js): tin đi thẳng không tốn hạn mức relay nên nhịp cao hơn nhiều.
  p2pHz: 10, needGatherS: 0.15,            // chủ bàn → người nối thẳng: tick 10 lần / s (kênh chắc chắn)
  p2pCtlGapS: 0.1, p2pCtlErr: 0.4, p2pIdleS: 1, p2pClaimS: 0.15, // máy khách nối thẳng: điều khiển khi lệch > 0,4 đơn vị, cách ≥ 0,1 s, nhịp tim 1 s, xin ăn gửi sau ≤ 0,15 s
  p2pDMin: 0.12,        // độ trễ vẽ tối thiểu khi nhận tick 10 Hz (relay: INTERP.dMin 0,35)
  directHoldS: 1.2,     // máy khách bỏ tick relay của chủ khi đã có tick nối thẳng trong 1,2 s gần nhất
  // Bầu chủ bàn theo máy khoẻ (thiết kế WebRTC): điểm Q 0–100 = khung hình (p95, 0–50) + mạng (RTT trung vị, 0–50), tab ẩn = 0, chủ +10.
  // Máy khách gửi Q kèm tin điều khiển (không thêm tin). Bàn mở 10 s thì bầu một lần (Q cao nhất); giữa ván chỉ đổi khi ứng viên ≥ Q chủ + 25 liên tục 15 s,
  // hoặc chủ Q = 0 liên tục 10 s; tối đa 1 lần / 60 s. Chuyển giao: keyframe mang `ho` = người nhận, người đó tiếp quản ngay (kỷ + 1), chủ cũ thành máy khách.
  qEveryS: 5, electAtS: 10, electGap: 25, electHoldS: 15, electZeroS: 10, electMinS: 60, qStaleS: 12,
};
// Phiên bản giao thức bàn (28/10): mọi tin snk mang `pv`; tin của bản cũ hơn bị bỏ (bản cũ tự chơi với bot vì không ai trả lời).
export const SNAKE_PV = 2;
const TWO_PI = Math.PI * 2;
const mod = (a) => ((a % TWO_PI) + TWO_PI) % TWO_PI;
// Thứ hạng chủ trận: kỷ cao hơn thắng; cùng kỷ thì vào bàn sớm hơn (jt nhỏ) thắng; hoà thì tên nhỏ hơn.
const outranks = (a, b) => a.e !== b.e ? a.e > b.e : a.jt !== b.jt ? a.jt < b.jt : a.name < b.name;

export function createTable({ relay = null, name, best = 0, rnd = Math.random, now = () => Date.now(), hourUsed = 0, RTC = globalThis.RTCPeerConnection } = {}) { // hourUsed: số tin bàn đã dùng trong giờ hiện tại lúc tạo (chỉ để sim / đo)
  let role = 'off';
  let world = null, bc = null;
  let time = 0, joinAt = 0, joinWait = NET.joinWaitS, lastHostAt = 0, acc = 0, tickAcc = 0, kfAcc = 0, absentT = 0;
  let epoch = 0, hostName = null, hostJt = 0;
  const myJt = () => joinTime;
  let joinTime = 0;
  let pl = [];                 // [[tên, sid, jt, best]…] theo thứ tự vào bàn (chủ trận giữ, máy khác chép; best để chủ mới tính đúng cấp đấu trường)
  const players = new Map();   // chủ trận: tên → { sid, jt, best }
  const spectators = new Map(); // chủ trận: tên → { jt }
  const pendingHi = new Map(); // đang chờ vào: tên → { jt, best } (tin xin vào nhận được trước khi mình làm chủ)
  const uiEvents = [], netEvents = [];
  let lastKf = 0, needKfAt = -9, reviveAt = -9, wasAlive = false;
  let ctl = { g: null, tr: 0, b: 0, at: -9, sh: null }, forceCtl = false, pendingCtl = null;
  const sentLog = [], recvLog = [];
  // Nối thẳng: chủ bàn giữ một luồng delta riêng (bcP) cho nhóm đang nối thẳng; máy khách `direct` khi đã nhận keyframe nối thẳng của chủ hiện tại.
  const p2p = createP2P({ name, sendRelay: (k, d, to) => send(k, d, to), onData: (from, k, d) => onDirect(from, k, d), now: () => time, RTC });
  let bcP = null, p2pKey = '', pAcc = 0, pKfAcc = 0, pLast = -9, kfDueP = false, direct = false, directAt = -9;
  const netEventsP = [];
  let frames = [], myQ = 50, qAt = -99, hostSince = 0, elected = false, lastHo = -999, candN = null, candT = 0, zeroT = 0, electAcc = 0, pendingHo = null, pendingHoAt = 0;
  const lerpQ = (v, pts) => { if (v <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) { const [a, qa] = pts[i - 1], [b, qb] = pts[i]; return qa + (qb - qa) * (v - a) / (b - a); } return 0; };
  function calcQ() { // 1 lần / 5 s
    if (typeof document !== 'undefined' && document.hidden) return 0;
    const f = frames.slice().sort((a, b) => a - b), p95 = f.length ? f[Math.floor(f.length * 0.95)] * 1000 : 16;
    const rtts = role === 'host' ? [...players.keys()].filter((n) => n !== name).map((n) => p2p.rtt(n) ?? relay?.rtt ?? 120) : [direct ? p2p.rtt(hostName) ?? 40 : relay?.rtt ?? 120];
    const r = rtts.sort((a, b) => a - b)[Math.floor(rtts.length / 2)] ?? 40;
    return Math.round(lerpQ(p95, [[17, 50], [25, 30], [33, 10], [50, 0]]) + lerpQ(r, [[40, 50], [80, 35], [150, 15], [300, 0]]));
  }
  const ctlWhy = {}; // vì sao gửi tin điều khiển (đo)
  const claimStat = { late: 0, died: 0, ok: 0, gone: 0, big: 0, far: 0, path: 0, dead: 0 }; // kết quả các yêu cầu xin ăn nhận được (QA / sim)
  let watching = false; // đã bật watch 'snake' trên relay (để rời bàn tắt đúng)
  let lost = false, migrated = 0, demoted = 0, lastMsg = '', seatAt = -9, immuneN = 0;

  // Relay ≥ 70 % hạn mức ngày (1 tin gửi lên = 1 request, hạn mức dùng chung cả văn phòng): không dùng kênh bàn nữa — bàn đang chơi tự chuyển sang chơi với bot, giữ nguyên rắn đang có,
  // vào mới thì chơi với bot luôn (goSolo / clientStep / join đều đi qua netOk). Sang ngày mới (hạn mức về 0) thì chơi chung lại.
  const netOk = () => !!relay && relay.connected && relay.has('snake') && !(relay.budget >= BUDGET.block) && !relay.saving; // từ 85 % mọi bàn chuyển NGAY sang chơi với bot (28/10, trước 70 %)
  const level = () => (relay ? budgetLevel(relay) : 0);
  const blockNew = () => !!relay && Number.isFinite(relay.budget) && relay.budget >= BUDGET.snakeBot; // ≥ 80 % hạn mức ngày: không mở / vào bàn nhiều người mới, bàn đang chạy chơi nốt ván rồi sang bot (28/10, trước 60 %)
  // Ngân sách theo giờ (budget.js HOUR_PLAN): chủ bàn đếm tin của bàn trong giờ (hb.n: tin mình gửi + tin nhận); quá phần của giờ thì bàn "tiết kiệm" tới hết giờ
  // tick 1/s, tối đa 4 người thật, máy khách gửi điều khiển thưa như relay ≥ 70 %. Số đếm đi kèm keyframe (`bh`) để chủ mới đếm tiếp; cờ `eco` trong mọi tin trạng thái.
  let hb = { key: null, b0: null, n: 0, eco: false }, hbCarry = null, ecoC = false, parked = false, firstHour = true;
  const hourKey = () => Math.floor(now() / 3_600_000);
  const eco = () => (role === 'host' ? hb.eco : ecoC);
  const seatCap = () => (eco() ? HOUR_PLAN.ecoSeats : MAX_PLAYERS);
  function hourStep() {
    const k = hourKey();
    if (hb.key !== k) { hb = { key: k, b0: Number.isFinite(relay?.budget) ? relay.budget : null, n: (hbCarry && hbCarry[0] === k ? hbCarry[1] : 0) + (firstHour ? hourUsed : 0), eco: false }; hbCarry = null; firstHour = false; }
    if (hb.b0 == null && Number.isFinite(relay?.budget)) hb.b0 = relay.budget;
    if (!hb.eco && hb.b0 != null && hb.n >= snakeHourShare(hb.b0, now())) { hb.eco = true; plDirty = true; uiEvents.push({ type: 'net', what: 'eco' }); }
  }
  const hz = () => (eco() ? HOUR_PLAN.ecoHz : level() >= 1 ? BUDGET.snakeHz : NET.hz);
  // Trần cả bàn (NET.tableCap): chủ trận thấy mọi tin của bàn (tin máy khách gửi tới mình + tin mình gửi). Nhịp tick = phần trần còn lại sau tin
  // máy khách (trung bình 5 s gần nhất), kẹp 1..hz(); tin máy khách quá nửa trần thì báo `cg` (khoảng cách tối thiểu giữa hai tin điều khiển, giây)
  // trong tick để máy khách gửi thưa lại. Không thêm tin nào.
  let ctlGap = 0; // máy khách: cg chủ trận báo
  // Lần cuối bàn đang hạ nhịp vì trần bàn: chủ trận thấy nhịp tick của mình thấp hơn bình thường quá LOW_HZ; máy khách thấy tin trạng thái của chủ trận
  // (5 s gần nhất) thưa hơn bình thường quá LOW_HZ (không thêm gì vào tin). Chip `🌙 Tiết kiệm` giữ thêm LOW_HOLD_S để không nháy.
  // Không tính `cg`: bàn 6 người cg chỉ đẩy khoảng cách tin điều khiển 1,2 → 1,25 s, người chơi không thấy khác (đo 28/10: cg bật 33 % thời gian).
  let lowAt = -99;
  const LOW_HOLD_S = 5, LOW_HZ = 0.4, hostMsgLog = [];
  const clientRate = () => rate(recvLog);
  const hostHz = () => Math.max(1, Math.min(hz(), NET.tableCap - clientRate() - 1 / NET.keyframeS - 0.3));
  const hostCg = () => { const n = Math.max(1, players.size - 1), cr = clientRate(); return cr > NET.tableCap / 2 ? Math.min(5, Math.max(NET.ctlMinGapS, (2 * n) / NET.tableCap)) : 0; };
  const log = (arr) => { arr.push(time); while (arr.length && arr[0] < time - 10) arr.shift(); };
  function send(k, d, to) {
    if (!netOk()) return false;
    const ok = relay.send({ t: 'snk', k, d: { ...d, pv: SNAKE_PV }, ...(to ? { to } : {}) });
    if (ok) { log(sentLog); if (role === 'host') hb.n++; }
    return ok;
  }
  const others = () => players.size - (players.has(name) ? 1 : 0) + spectators.size;
  let plDirty = true, lastSendT = -9, kfDue = false;
  const hostMeta = (full) => ({ ...(full && pendingHo && time - pendingHoAt < 2 ? { ho: pendingHo } : {}), e: epoch, h: name, jt: joinTime, lv: world.level, ...(hb.eco ? { eco: 1 } : {}), ...(full ? { bh: [hb.key, hb.n] } : {}), ...(hostCg() ? { cg: hostCg() } : {}), hu: [world.hunt?.level || 0, world.hunt?.targetId || 0], ns: spectators.size, ...(full || plDirty ? { pl: pl.map(([n, sid, , b]) => [n, sid, b || 0]) } : {}) }); // danh sách người chơi chỉ gửi khi đổi (và trong keyframe)

  // ---------------- vào / ra ----------------
  function join() {
    if (role !== 'off') return;
    time = 0; joinAt = 0; joinTime = now(); lost = false; parked = false; ecoC = false; lowAt = -99; hostMsgLog.length = 0; uiEvents.length = 0; netEvents.length = 0; pendingHi.clear();
    if (!netOk() || blockNew()) return startHost(); // không relay, hoặc ≥ 80 % hạn mức: chơi với bot
    role = 'joining'; joinWait = NET.joinWaitS; epoch = 0; hostName = null;
    relay.send({ t: 'watch', table: 'snake', on: true }); log(sentLog); watching = true;
    send('hi', { jt: joinTime, best });
  }
  function startHost(takeover = false) {
    role = 'host'; hostName = name; hostJt = joinTime; hostSince = time; elected = false; pendingHo = null;
    if (!takeover) {
      epoch = Math.max(epoch, 0) + 1;
      world = createWorld({ level: arenaLevel(best), playerName: name, rnd });
      world.inputs = {}; world.player.best = best; // cấp đấu trường theo kỷ lục cao nhất của người đang ở bàn (relevel)
      pl = [[name, world.player.id, joinTime, best]];
      players.clear(); spectators.clear(); players.set(name, { sid: world.player.id, jt: joinTime, best });
      bc = createBroadcaster();
      for (const [n, h] of [...pendingHi].sort((a, b) => a[1].jt - b[1].jt)) adopt(n, h); // người xin vào trong lúc mình chờ
      pendingHi.clear();
    }
    acc = 0; tickAcc = 0; kfAcc = 0; absentT = 0;
    if (others()) sendKf();
  }
  function leave() {
    if (role === 'off') return;
    if (netOk() && role !== 'joining' && (role !== 'host' || others())) send('bye', {}); // chủ trận ở một mình không cần chào
    if (watching && relay?.connected) { relay.send({ t: 'watch', table: 'snake', on: false }); log(sentLog); }
    watching = false;
    role = 'off'; world = null; bc = null; pl = []; players.clear(); spectators.clear(); pendingHi.clear(); hostName = null; rejoin = null;
    p2p.closeAll(); bcP = null; p2pKey = ''; direct = false;
  }

  // ---------------- chủ trận ----------------
  // Nhận một người xin vào: còn chỗ (< 6 người thật) thì thêm rắn, hết thì là người xem.
  function adopt(from, h) {
    if (players.has(from)) return;
    if (players.size < seatCap()) { // tiết kiệm theo giờ: tối đa 4 người thật
      const s = addHuman(world, from, { best: h.best || 0 }); s.remote = true; // máy họ tự quyết chết / ăn (sim.js remote)
      players.set(from, { sid: s.id, jt: h.jt || now(), best: h.best || 0 }); spectators.delete(from); plDirty = true;
      pl = [...players].map(([n, p]) => [n, p.sid, p.jt, p.best || 0]).sort((a, b) => a[2] - b[2] || (a[0] < b[0] ? -1 : 1));
    } else spectators.set(from, { jt: h.jt || now() });
  }
  function drop(who) {
    const p = players.get(who);
    if (p) { removeHuman(world, p.sid); players.delete(who); pl = pl.filter(([n]) => n !== who); plDirty = true; }
    spectators.delete(who);
  }
  function sendKf(to) {
    if (!bc) return;
    send('kf', bc.keyframe(world, hostMeta(true), to ? null : netEvents.splice(0)), to); lastKf = time; lastSendT = time; if (!to) plDirty = false; // keyframe cho cả bàn mang luôn sự kiện chưa gửi
  }
  function sendTick() {
    const d = bc.tick(world, hostMeta(false), netEvents.splice(0));
    if (isEmptyTick(d) && !plDirty && time - lastSendT < 1) return; // không có gì đổi: bỏ tick (nhịp tim ≥ 1 tin/giây)
    if (send('st', d)) { lastSendT = time; plDirty = false; }
  }
  function hostStep(dt, input) {
    hourStep();
    world.edgeGrace = players.size > 1; // bàn có người khác: viền 2 tick + cửa sổ miễn va chạm (sim.js); một mình thì luật cũ
    // Mỗi khung vẽ đi ĐÚNG dt (chia đều thành các bước ≤ 1/60 s). Trước 28/10 dùng bộ tích luỹ bước cố định 1/60: màn 120 / 144 Hz (và jitter khung ở 60 Hz) có khung đi 0 bước, khung đi 2 bước → rắn mình giật liên tục (đo scripts/measure-snake2048-frames.mjs).
    const nSub = Math.min(6, Math.max(1, Math.ceil(dt / STEP - 1e-6))), hSub = dt / nSub;
    for (let i = 0; i < nSub; i++) { step(world, input, hSub); collect(); }
    if (!netOk()) { if (others()) goSolo(); markLost(); return; }
    if (rejoinStep()) return;
    absentT += dt; // kiểm sự hiện diện của người chơi (relay.people) mỗi giây
    if (absentT >= 1) {
      absentT = 0;
      for (const [n] of [...players, ...spectators]) if (n !== name && !relay.people.has(n)) { const p = players.get(n) || spectators.get(n); p.gone = (p.gone || 0) + 1; if (p.gone >= NET.leaveGraceS) drop(n); } else { const p = players.get(n) || spectators.get(n); if (p) p.gone = 0; }
    }
    if (!others()) { netEvents.length = 0; return; }
    tickAcc += dt; kfAcc += dt;
    p2pStep(dt); electStep(dt);
    if (needQ.size && time - needQAt >= NET.needGatherS) { if (needQ.size === 1) sendKf([...needQ][0]); else { sendKf(); kfAcc = 0; } needQ.clear(); } // Tổ Rắn 28/10: đổi chủ / rớt nối thẳng thì cả bàn cùng xin, trả từng người = 5 keyframe trong 1 s; ≥ 2 người xin → một keyframe chung
    const h = allDirect() ? 1 : hostHz(); // cả bàn đã nối thẳng: relay chỉ còn nhịp tim cho người đi ngang / bảng 'Trận này'
    if (!allDirect() && h < hz() - LOW_HZ) lowAt = time;
    if (kfAcc >= NET.keyframeS || (kfDue && tickAcc >= 1 / h)) { kfAcc = 0; tickAcc = 0; kfDue = false; sendKf(); } // có rắn mới (Thợ Săn): đúng nhịp tick kế tiếp gửi keyframe thay tick
    else if (tickAcc >= 1 / h) { tickAcc = 0; sendTick(); }
  }
  // ---------------- bầu chủ bàn theo máy khoẻ ----------------
  function electStep(dt) {
    if (!p2p.supported) return; // chủ bàn không bật nối thẳng: không bầu, giữ hành vi relay như cũ
    electAcc += dt; if (electAcc < 1) return; electAcc = 0;
    if (pendingHo || time - hostSince < NET.electAtS) return;
    const cands = [...players].filter(([n, p]) => n !== name && Number.isFinite(p.q) && time - (p.qAt ?? -99) < NET.qStaleS).sort((a, b) => b[1].q - a[1].q || a[1].jt - b[1].jt);
    const best = cands[0]; if (!best) { candT = 0; return; }
    const [bn, bp] = best;
    if (!elected) { elected = true; if (bp.q > myQ && time - lastHo >= NET.electMinS) handOver(bn); return; } // bầu lần đầu: Q cao nhất (chủ chưa được cộng 10)
    zeroT = myQ === 0 ? zeroT + 1 : 0;
    if (bp.q >= myQ + 10 + NET.electGap) { if (candN === bn) candT++; else { candN = bn; candT = 1; } } else { candT = 0; candN = null; }
    if (time - lastHo >= NET.electMinS && (candT >= NET.electHoldS || (zeroT >= NET.electZeroS && bp.q > 0))) handOver(bn);
  }
  function handOver(to) { pendingHo = to; pendingHoAt = time; lastHo = time; candT = zeroT = 0; sendKf(); if (bcP) { kfDueP = true; } } // keyframe (relay + nối thẳng) mang ho
  // ---------------- nối thẳng (chủ bàn) ----------------
  const allDirect = () => players.size > 1 && !spectators.size && [...players.keys()].every((n) => n === name || p2p.isOpen(n));
  function sendKfP(open) { const d = { ...bcP.keyframe(world, hostMeta(true), netEventsP.splice(0)), pv: SNAKE_PV }; for (const n of open) p2p.send(n, 'kf', d, 'r'); pKfAcc = 0; pAcc = 0; }
  function p2pStep(dt) {
    p2p.keep([...players].filter(([n, p]) => n !== name && Number.isFinite(p.q)).map(([n]) => n)); // chỉ mời máy đã báo qs (bật nối thẳng); máy khác ở relay, không tốn tin bắt tay
    const open = p2p.openPeers().filter((n) => players.has(n)).sort(), key = open.join(',');
    if (!open.length) { bcP = null; p2pKey = ''; netEventsP.length = 0; return; }
    if (!bcP || key !== p2pKey) { p2pKey = key; bcP = createBroadcaster(); sendKfP(open); return; } // nhóm nối thẳng đổi: keyframe mới cho cả nhóm (luồng delta dùng chung)
    pAcc += dt; pKfAcc += dt;
    if (pKfAcc >= NET.keyframeS || (kfDueP && pAcc >= 1 / NET.p2pHz)) { kfDueP = false; sendKfP(open); }
    else if (pAcc >= 1 / NET.p2pHz) {
      pAcc = 0; const d = bcP.tick(world, hostMeta(false), netEventsP.splice(0));
      if (!isEmptyTick(d) || time - pLast >= 1) { const m = { ...d, pv: SNAKE_PV }; for (const n of open) p2p.send(n, 'st', m, 'r'); pLast = time; }
    }
  }
  // Tin tới qua kênh nối thẳng. Chủ bàn: điều khiển / xin keyframe của người đang ngồi. Máy khách: tick / keyframe của đúng chủ hiện tại.
  function onDirect(from, k, d) {
    if (role === 'off' || !((d?.pv ?? 0) >= SNAKE_PV)) return;
    if (role === 'host') { if (!players.has(from)) return; if (k === 'ctl') onCtl(from, { ...d, _dir: 1 }); else if (k === 'need') kfDueP = true; return; }
    if (from !== hostName || (k !== 'st' && k !== 'kf')) return;
    if (k === 'kf') direct = true; if (!direct) return; // chưa có keyframe nối thẳng: tick lẻ chưa áp được
    directAt = time; onState(k, from, d);
  }
  function collect() {
    // rắn mới (Thợ Săn / bot lấp chỗ): tin kế tiếp là keyframe, máy khác khỏi xin `need`
    for (const e of world.events) { if (e.type === 'spawn') kfDue = kfDueP = true; uiEvents.push(e); if (e.type === 'die' || e.type === 'milestone' || e.type === 'hunt' || e.type === 'stalkerDown') { netEvents.push(e); if (bcP) netEventsP.push(e); } }
    world.events.length = 0;
    if (uiEvents.length > 200) uiEvents.splice(0, uiEvents.length - 200);
    if (netEvents.length > 100) netEvents.splice(0, netEvents.length - 100);
    if (netEventsP.length > 100) netEventsP.splice(0, netEventsP.length - 100);
  }
  // Mất relay (hoặc relay ngắt vì hạn mức): chơi tiếp một mình, các người thật khác thành bot, giữ nguyên rắn đang có.
  function goSolo() {
    for (const [n, p] of players) if (n !== name) { const s = world.snakes.find((q) => q.id === p.sid); if (s) { s.human = false; s.remote = false; s.owner = null; s.level = Math.max(1, Math.min(10, world.level)); s.off = 0; s.name = `${s.name} (bot)`; s.ai = { next: 0.1, desired: s.angle, boost: false, wander: s.angle, boostT: 0 }; delete world.inputs[s.id]; } }
    for (const n of [...players.keys()]) if (n !== name) players.delete(n);
    spectators.clear(); pl = pl.filter(([n]) => n === name); relevel(world);
    uiEvents.push({ type: 'net', what: relay && !relay.connected ? 'offline' : 'solo' });
  }

  // ---------------- nối lại bàn (A2) ----------------
  // Rớt relay (mạng chập chờn, máy ngủ…) thì chơi tiếp một mình với bot (goSolo / clientToSolo). Relay nối lại: relay mới không nhớ `watch` cũ, nên gửi lại `watch` + `hi`
  // (jt cũ) rồi chờ tối đa NET.rejoinWaitS: chủ bàn cũ còn giữ rắn mình (rớt < NET.leaveGraceS) thì vào lại với rắn đó; đã bỏ thì cho rắn mới (như hồi sinh).
  // Bàn đủ 6 người: chơi tiếp với bot, tắt `watch`; không có bàn nào trả lời: chơi tiếp với bot, giữ `watch` để người khác vào gặp mình. Mỗi trường hợp một dòng thông báo.
  // Chỉ khi đã ở bàn nhiều người (đã `watch`) và mất vì relay ngắt (không phải vì hạn mức). Tốn 2 tin gửi lên (watch + hi) mỗi lần nối lại.
  let rejoin = null; // { phase: 'wait' | 'try', at }
  function markLost() { if (watching && relay && !relay.connected && !rejoin) { rejoin = { phase: 'wait', at: time }; watching = false; } }
  function rejoinStep() { // chủ trận một mình (sau khi rớt relay): true khi đang thử vào lại bàn cũ
    if (!rejoin) return false;
    if (rejoin.phase === 'wait') { relay.send({ t: 'watch', table: 'snake', on: true }); log(sentLog); watching = true; send('hi', { jt: joinTime, best }); rejoin = { phase: 'try', at: time }; return true; }
    if (time - rejoin.at > NET.rejoinWaitS) { rejoin = null; uiEvents.push({ type: 'net', what: 'rejoinNone' }); return false; }
    return true;
  }
  // Tin trạng thái của một bàn khi mình đang thử vào lại: có ghế thì bỏ ván một mình, thành người chơi của bàn đó. Trả true nếu đã xử lý xong (không đi tiếp).
  function rejoinState(from, d) {
    if (!Array.isArray(d.pl)) return true; // chờ tin có danh sách người chơi (keyframe chủ bàn gửi riêng cho mình sau hi)
    if (d.pl.some(([n]) => n === name)) {
      role = 'client'; world = createReplica({ interp: true }); bc = null; players.clear(); spectators.clear(); netEvents.length = 0; kfDue = false; hostName = null; epoch = 0; rejoin = null;
      uiEvents.push({ type: 'net', what: 'rejoined' });
      return false;
    }
    if (d.pl.length >= MAX_PLAYERS) { send('bye', {}, from); relay.send({ t: 'watch', table: 'snake', on: false }); log(sentLog); watching = false; rejoin = null; uiEvents.push({ type: 'net', what: 'rejoinFull' }); }
    return true; // còn chỗ: chờ chủ bàn nhận `hi` rồi gửi keyframe có tên mình
  }

  // ---------------- máy khách ----------------
  function wantAngle(input) {
    const me = world.player;
    if (!me) return null;
    return input.turn ? me.angle + input.turn * 0.8 : input.target != null ? input.target : me.angle;
  }
  // Điều khiển + vị trí (1 tin gửi lên = 1 request relay, nên rất tiết kiệm): máy khách chạy rắn mình ngay (dự đoán) và giữ một "bóng" mô phỏng chính xác việc chủ trận sẽ làm
  // với điều khiển đã báo lần cuối; chỉ khi rắn mình lệch khỏi bóng quá ctlErr (rẽ gấp, đổi chuột nhiều) mới báo lại — đi thẳng hay rẽ đều thì 1 tin / 3 s. Tin mang vị trí / hướng
  // đầu, hướng đích hoặc phím rẽ, tăng tốc, rtt, và các khối vừa chạm (xin ăn, kèm vị trí lúc chạm): chủ trận kéo rắn host về vị trí đã bù trễ và cho ăn khối hợp lệ (onCtl).
  function sendCtl(input, dt) {
    const me = world.player;
    if (!me) return;
    const b = input.boost ? 1 : 0, g = input.turn || input.target == null ? null : Math.round(input.target * 100), tr = input.turn || 0;
    const dir = direct && p2p.isOpen(hostName), saving = level() >= 1 || eco(), since = time - ctl.at; // dir: nối thẳng tới chủ (p2p.js) → nhịp cao, không tốn relay
    const minGap = dir ? NET.p2pCtlGapS : Math.max(saving ? NET.ctlMinGapSaveS : NET.ctlMinGapS, ctlGap), cErr = dir ? NET.p2pCtlErr : NET.ctlErr, cIdle = dir ? NET.p2pIdleS : NET.ctlIdleS, cClaim = dir ? NET.p2pClaimS : NET.claimFlushS;
    let due = forceCtl || !ctl.sh, why = due ? 'first' : '';
    if (ctl.sh) {
      moveHead(ctl.sh, ctl.tr ? null : ctl.g != null ? ctl.g / 100 : null, !!ctl.b, ctl.tr, dt); // bóng của chủ trận
      const oldest = world.claims?.[0];
      if (since >= minGap && Math.hypot(ctl.sh.x - me.x, ctl.sh.y - me.y) > cErr) { due = true; why = 'err'; }
      else if (b !== ctl.b && since >= Math.max(NET.ctlBoostGapS, minGap * NET.ctlBoostFrac)) { due = true; why = 'boost'; } // 28/10: bật / tắt tăng tốc cũng theo khoảng cách tối thiểu (đo: 410 / 618 tin điều khiển là tăng tốc, vượt cả trần bàn)
      else if (oldest && (world.t - oldest.t >= cClaim || world.claims.length >= 6) && since >= (dir ? NET.p2pCtlGapS : 0.3)) { due = true; why = 'claim'; }
      else if (since >= cIdle) { due = true; why = 'idle'; }
    }
    if (!due) return;
    const d = { a: Math.round(me.angle * 100), x: Math.round(me.x * 10), y: Math.round(me.y * 10), b, r: Math.round(dir ? p2p.rtt(hostName) ?? 0 : relay?.rtt || 0), ...(p2p.supported ? { qs: myQ } : {}) }; // qs = có nối thẳng (cờ ?snakedev=1): chỉ máy gửi qs mới được mời / được bầu
    if (tr) d.t = tr; else if (g != null) d.g = g;
    const nClaim = Math.min(NET.claimsPerMsg, world.claims?.length || 0); // gửi không được (trần tin của máy) thì GIỮ yêu cầu xin ăn, không bỏ
    if (nClaim) d.e = world.claims.slice(0, nClaim).map((c) => [c.id, Math.round(c.x * 10), Math.round(c.y * 10)]);
    if (dir ? p2p.send(hostName, 'ctl', { ...d, pv: SNAKE_PV }, d.e ? 'r' : 'u') : send('ctl', d, hostName)) { // nối thẳng: tin có xin ăn đi kênh chắc chắn
      if (nClaim) { const sentIds = new Set(world.claims.splice(0, nClaim).map((c) => c.id)); for (const f of world.free) if (sentIds.has(f.id)) f.sentAt = world.t; } // khối chờ xác nhận: giữ ẩn tính từ lúc gửi (wire.js CLAIM_HOLD_S)
      ctlWhy[why || 'force'] = (ctlWhy[why || 'force'] || 0) + 1; ctl = { g, tr, b, at: time, sh: { x: me.x, y: me.y, angle: me.angle, energy: me.energy, locked: me.locked, omega: 0 } }; forceCtl = false;
    }
  }
  // Chết oan (28/10): rắn mình ở chủ bàn (bóng) lệch rắn mình đang thấy; nếu bóng (đi tiếp NET.dangerLeadS) sắp ra viền hay chạm rắn khác (thân, đầu + đầu mờ)
  // thì gửi điều khiển ngay, không chờ ctlMinGapS — chủ bàn kéo rắn host về chỗ mình và mở cửa sổ miễn va chạm (b2). Hiếm (chỉ khi vừa lệch vừa sát nguy hiểm).
  function shadowDanger(me, sh) {
    const lead = SPEED * NET.dangerLeadS, px = sh.x + Math.cos(sh.angle) * lead, py = sh.y + Math.sin(sh.angle) * lead, ra = sizeOf(me.blocks[0]?.v || 2) / 2 * 0.95, m = NET.dangerMargin;
    if (Math.hypot(px, py) + ra - R > -m) return true;
    for (const o of world.snakes) {
      if (o === me || !o.alive || !o.blocks.length || Math.hypot(o.x - px, o.y - py) > 40) continue;
      for (let j = 0; j < o.blocks.length; j++) { const b = o.blocks[j], g = j < NET.dangerGhostN && o.ghost ? o.ghost : null, r = ra + sizeOf(b.v) / 2 * 0.95 + m; if (Math.hypot(b.x - px, b.y - py) < r || (g && Math.hypot(b.x + g.dx - px, b.y + g.dy - py) < r)) return true; }
    }
    return false;
  }
  // Người chơi (không phải chủ trận) tự làm chủ một mình: người thật khác thành bot, giữ nguyên rắn mình. Người xem (không có rắn) thì không làm được: trả false.
  function clientToSolo() {
    if (!world?.player) return false;
    if (netOk()) { send('bye', {}); } // báo chủ trận bỏ rắn mình khỏi bàn
    world = replicaToWorld(world, { keepHumans: false }); role = 'host'; hostName = name; epoch += 1;
    players.clear(); spectators.clear(); pl = [[name, world.player.id, joinTime, best]]; players.set(name, { sid: world.player.id, jt: joinTime, best });
    bc = createBroadcaster(); plDirty = true; uiEvents.push({ type: 'net', what: relay && !relay.connected ? 'offline' : 'solo' });
    return true;
  }
  function clientStep(dt, input) {
    stepReplica(world, dt, input);
    p2p.keepClient(hostName);
    if (direct && (!p2p.isOpen(hostName) || time - directAt > NET.directHoldS * 2)) { direct = false; world.clk && (world.clk.dMin = null); needKf(); } // mất nối thẳng: về relay, xin keyframe relay (luồng delta khác)
    if (!netOk()) { const off = relay && !relay.connected; if (!clientToSolo()) { lost = true; role = 'off'; world = null; } else if (off) markLost(); return; }
    const aliveNow = !!world.player?.alive && !world.dying; if (aliveNow && !wasAlive) forceCtl = true; wasAlive = aliveNow; // hồi sinh: rắn mới do chủ trận đặt hướng ngẫu nhiên, gửi lại điều khiển hiện tại
    if (role === 'client' && world.deathReport) { // mình vừa tự chết (wire.js killLocal): báo chủ trận NGAY (không chờ khoảng cách tin điều khiển), thử lại mỗi khung tới khi gửi được
      const z = world.deathReport, d = { a: Math.round(z.a ?? 0), x: Math.round(z.x * 10), y: Math.round(z.y * 10), b: 0, r: Math.round(relay?.rtt || 0), z: [z.by, z.cause, Math.round(z.x * 10), Math.round(z.y * 10)] };
      const nClaim = Math.min(NET.claimsPerMsg, world.claims?.length || 0);
      if (nClaim) d.e = world.claims.slice(0, nClaim).map((c) => [c.id, Math.round(c.x * 10), Math.round(c.y * 10)]);
      if (send('ctl', d, hostName)) { world.claims?.splice(0, nClaim); world.deathReport = null; }
    }
    if (role === 'client' && aliveNow) sendCtl(input, dt);
    for (const e of world.events) uiEvents.push(e);
    world.events.length = 0;
    // chủ trận im lặng: người vào sớm hạng r (không tính chủ) lên thay sau 1,5 × (r + 1) s
    const silence = time - lastHostAt;
    if (role === 'client' && silence > NET.silenceS) {
      const order = pl.filter(([n]) => n !== hostName), r = order.findIndex(([n]) => n === name);
      if (r >= 0 && silence > NET.silenceS * (r + 1)) takeOver();
    } else if (role === 'watch' && silence > 8) { lost = true; leave(); }
  }
  function takeOver(handover = false) {
    const prevHost = handover ? null : hostName; // chuyển giao: chủ cũ vẫn ngồi, giữ rắn của họ
    world = replicaToWorld(world, { keepHumans: true });
    world.inputs = {};
    epoch += 1; hostName = name; role = 'host'; migrated++;
    players.clear(); spectators.clear();
    for (const [n, sid, jt, b] of pl) { const s = world.snakes.find((q) => q.id === sid); if (s && s.human) { players.set(n, { sid, jt, best: b || 0 }); s.best = b || 0; s.remote = s !== world.player; } } // kỷ lục từng người đi kèm `pl` của keyframe
    if (world.player) world.player.best = best;
    const old = prevHost; if (old && players.has(old)) { const p = players.get(old); world.snakes.splice(world.snakes.findIndex((q) => q.id === p.sid), 1); players.delete(old); } // chủ cũ đã đi: bỏ rắn (vỡ không cần, bot lấp chỗ)
    pl = pl.filter(([n]) => players.has(n));
    relevel(world); // cấp đấu trường theo kỷ lục người còn ở bàn (chủ cũ đã bị bỏ)
    fillBotsSafe();
    bc = createBroadcaster(); acc = 0; tickAcc = 0; kfAcc = 0; absentT = 0; hostSince = time; elected = true; lastHo = time; pendingHo = null; direct = false; bcP = null; p2pKey = '';
    uiEvents.push({ type: 'net', what: 'host' });
    sendKf();
  }

  const fillBotsSafe = () => { try { fillBots(world); } catch { /* không đủ chỗ thì thôi */ } };

  // ---------------- nhận tin ----------------
  function onMessage(m) {
    if (m.t !== 'snk' || role === 'off' || m.from === name) return; // tab khác của chính mình cũng nhận tin: bỏ
    if (!((m.d?.pv ?? 0) >= SNAKE_PV)) return; // tab bản cũ (trước trần bàn 28/10, không có pv): không chơi chung, khỏi kéo cả bàn về nhịp cũ
    if (parked) return; // hết suất (bàn tiết kiệm đủ 4 người): đang chơi với bot, bỏ tin của bàn
    log(recvLog); lastMsg = m.k; if (role === 'host') hb.n++;
    const from = m.from, d = m.d || {};
    switch (m.k) {
      case 'hi': return onHi(from, d);
      case 'ctl': if (role === 'host') onCtl(from, d); return;
      case 'rev': if (role === 'host') { const p = players.get(from), s = p && world.snakes.find((q) => q.id === p.sid); if (s && !s.alive) reviveHuman(world, s); } return;
      case 'need': if (role === 'host' && kfOk(from)) { if (!needQ.size) needQAt = time; needQ.add(from); } return; // gom ≤ 0,15 s (hostStep)
      case 'bye': if (role === 'host') drop(from); else if (from === hostName && role !== 'joining') lastHostAt = Math.min(lastHostAt, time - NET.silenceS + 0.05); return; // chủ trận chào: người kế tiếp lên ngay
      case 'st': case 'kf': if (direct && from === hostName && p2p.isOpen(hostName) && time - directAt < NET.directHoldS) return; return onState(m.k, from, d); // đang nhận thẳng từ chủ: bỏ bản relay
      case 'rtc': if (role === 'host' ? players.has(from) : from === hostName) p2p.onSignal(from, d, role === 'host'); return; // bắt tay nối thẳng (offer của chủ / answer của người ngồi)
      default:
    }
  }
  // Điều khiển của một người chơi (host): hướng đích / phím rẽ / tăng tốc; có vị trí thì kéo rắn host về vị trí đó (ước lượng bù độ trễ một chiều ≈ (rtt máy khách + rtt chủ) / 4).
  // Điểm (px, py) có nằm gần đường đi gần đây của rắn s (đầu + ~400 điểm vết cuối ≈ 4 s) trong r đơn vị không.
  function nearPath(s, px, py, r) {
    if (Math.hypot(s.x - px, s.y - py) < r) return true;
    for (let k = s.trail.length - 1, c = 0; k >= 0 && c < 400; k--, c++) if (Math.hypot(s.trail[k].x - px, s.trail[k].y - py) < r) return true;
    return false;
  }
  function onCtl(from, d) {
    const p = players.get(from);
    if (!p) return;
    if ((d.g != null && !(Math.abs(d.g) <= 1e5)) || (d.t != null && !(Math.abs(d.t) <= 1)) || (d.a != null && !(Math.abs(d.a) <= 1e5)) || (d.k != null && !(Math.abs(d.k) <= 1000))) return; // góc ×100 tối đa 1000 rad, phím rẽ −1..1
    if (Number.isFinite(d.k) && d.a == null) { world.inputs[p.sid] = { target: d.k * NET.angleStep, boost: !!d.b }; return; } // bản cũ: chỉ góc làm tròn 8°
    world.inputs[p.sid] = { target: d.t ? null : Number.isFinite(d.g) ? d.g / 100 : null, turn: d.t || 0, boost: !!d.b };
    if (Number.isFinite(d.qs)) { p.q = Math.max(0, Math.min(110, d.qs)); /* bảo mật: tự khai, kẹp 0..110; chỉ người có ghế được bầu */ p.qAt = time; } // điểm máy (bầu chủ bàn)
    const s = world.snakes.find((q) => q.id === p.sid);
    if (Array.isArray(d.e)) for (const c of d.e.slice(0, NET.claimsPerMsg)) { // máy khách xin ăn khối đã chạm (trên màn họ): người chơi thấy chạm là phải được ăn (28/10, chủ sản phẩm báo "có điểm không ăn được")
      const [id, cx, cy] = c, i = world.free.findIndex((f) => f.id === id), f = world.free[i], px = cx / 10, py = cy / 10;
      if (!s?.alive) { claimStat.dead++; continue; }
      let v;
      if (f) {
        if (f.v > headV(s) * config.eatMul) { claimStat.big++; continue; }
        if (!Number.isFinite(px) || !Number.isFinite(py) || Math.hypot(px - f.x, py - f.y) > NET.claimBlockR) { claimStat.far++; continue; }
        world.free.splice(i, 1); v = f.v;
      } else { // khối vừa bị bot / người khác ăn trước (≤ 4 s, họ thấy khối chậm do trễ mạng + độ trễ vẽ): vẫn tính cho người chạm, khối nhân đôi là chuyện nhỏ
        const gi = world.gone ? world.gone.findIndex((q) => q[0] === id) : -1;
        if (gi < 0) { claimStat.gone++; continue; }
        if (world.gone[gi][1] > headV(s) * config.eatMul) { claimStat.big++; continue; }
        if (!Number.isFinite(px) || !Number.isFinite(py) || Math.hypot(px - world.gone[gi][3], py - world.gone[gi][4]) > NET.claimBlockR) { claimStat.far++; continue; } // bảo mật: cũng phải chạm đúng chỗ khối đã ở
        v = world.gone[gi][1]; world.gone.splice(gi, 1); claimStat.late++;
      }
      addBlock(world, s, v); claimStat.ok++;
    }
    // Báo chết (28/10): người chơi tự quyết cái chết của rắn mình theo cảnh họ thấy (không còn chết oan vì bản sao ở chủ bàn lệch). z = [id kẻ giết | 0, nguyên nhân, x, y] (×10).
    if (Array.isArray(d.z) && s?.alive && Number.isFinite(d.z[2]) && Number.isFinite(d.z[3])) {
      const by = d.z[0] ? world.snakes.find((q) => q.id === d.z[0] && q !== s) : null;
      s.x = Math.max(-R, Math.min(R, d.z[2] / 10)); s.y = Math.max(-R, Math.min(R, d.z[3] / 10)); s.shield = 0;
      kill(world, s, by || null, CAUSE[d.z[1]] || 'body'); claimStat.died = (claimStat.died || 0) + 1;
      return;
    }
    if (!s?.alive || !Number.isFinite(d.x) || !Number.isFinite(d.y) || !Number.isFinite(d.a)) return;
    // Rắn của người đó ở chủ bàn chỉ là bóng cho bot và để vẽ: kéo mượt về vị trí máy họ báo (bù trễ một chiều), không kéo giật (đo 28/10: kéo 0,2 s làm rắn người khác nhảy ở máy chủ bàn 6,5 lần / 10 s).
    if (!Number.isFinite(d.r)) d.r = 0; // bảo mật: d.r chuỗi / rác không làm bản sao thành NaN
    const L = Math.min(0.35, d._dir ? Math.max(0, Math.min(d.r || 0, 2000)) / 2000 : (Math.max(0, Math.min(d.r || 0, 2000)) + (relay?.rtt || 0)) / 4000), a = d.a / 100, sp = SPEED * (d.b ? BOOST_MUL : 1);
    const rx = d.x / 10 + Math.cos(a) * sp * L, ry = d.y / 10 + Math.sin(a) * sp * L, err = Math.hypot(rx - s.x, ry - s.y);
    if (err >= NET.corrSnapErr) { s.x = Math.max(-R, Math.min(R, rx)); s.y = Math.max(-R, Math.min(R, ry)); s.corr = null; }
    else { s.corr = { dx: rx - s.x, dy: ry - s.y, left: 1, dur: Math.min(NET.corrMaxS, Math.max(0.2, err / NET.corrSpeed)) }; }
    const da = a - s.angle - TWO_PI * Math.round((a - s.angle) / TWO_PI); s.angle += da * 0.7; // không vòng lặp (S1)
  }
  // Mỗi người tối đa 1 keyframe đích danh / giây (hi / need liên tục ép chủ bàn gửi tin to, chạm trần relay theo tên).
  const kfAt = new Map(), needQ = new Set(); let needQAt = 0;
  const kfOk = (n) => { if (time - (kfAt.get(n) ?? -9) < 1) return false; kfAt.set(n, time); if (kfAt.size > 50) kfAt.clear(); return true; };
  function onHi(from, d) {
    d = { ...d, best: Math.min(Math.max(+d.best || 0, 0), 50_000), jt: Math.max(Number(d.jt) || 0, now() - 3600e3) }; // S4: số tuỳ ý trong hi
    if (role === 'host') {
      if (!players.has(from) && !spectators.has(from)) adopt(from, d); else if (spectators.has(from) && players.size < seatCap()) { spectators.delete(from); adopt(from, d); }
      if (kfOk(from)) sendKf(from);
      if (others() === 1) { tickAcc = 0; kfAcc = 0; } // người đầu tiên vào: bắt đầu phát
    } else if (role === 'joining') {
      pendingHi.set(from, { jt: d.jt, best: d.best });
      if ((d.jt ?? Infinity) < joinTime || (d.jt === joinTime && from < name)) joinWait = Math.max(joinWait, NET.joinWaitS + NET.joinExtraS); // họ vào sớm hơn: chờ họ làm chủ
    }
  }
  function onState(kind, from, d) {
    if (d.e == null) return;
    if (role === 'host' && rejoin?.phase === 'try' && rejoinState(from, d)) return;
    const inc = { e: d.e, jt: d.jt ?? 0, name: from }, cur = { e: epoch, jt: hostJt, name: hostName };
    if (!Number.isInteger(d.e) || d.e < 0) return;
    if (hostName && d.e > epoch + 1) return; // S2: kỷ chỉ tăng từng bậc (chủ giả gửi kỷ cực lớn để chiếm bàn)
    if ((role === 'client' || role === 'watch') && hostName && hostName !== from && !pl.some(([n]) => n === from)) return; // S2: đang có chủ, chủ mới phải là người đang có ghế (lúc tranh chủ khi cùng vào bàn thì xét kỷ như cũ)
    if (role === 'host') { // chủ khác xếp trên mình: nhường. Người lạ (không ở bàn mình) chỉ được tranh khi bàn vừa mở < 30 s và cùng kỷ (nhiều người bấm vào cùng lúc); bàn đã chạy thì không (người lạ kỷ +1 từng hạ được chủ thật)
      if (!players.has(from) && !spectators.has(from) && !(now() - joinTime < 30_000 && d.e <= epoch)) return;
      if (!outranks(inc, { e: epoch, jt: joinTime, name })) return; demote();
    }
    else if (hostName && hostName !== from && !outranks(inc, cur)) return;
    const newHost = hostName !== from || epoch !== d.e;
    epoch = d.e; hostName = from; hostJt = d.jt ?? 0; lastHostAt = time;
    ctlGap = Number.isFinite(d.cg) ? Math.max(0, Math.min(5, d.cg)) : 0; // chủ trận báo bàn đông: gửi điều khiển thưa lại
    ecoC = d.eco === 1; if (Array.isArray(d.bh) && d.bh.length === 2 && d.bh.every(Number.isFinite)) hbCarry = [d.bh[0], Math.max(0, Math.min(d.bh[1], 1e6))]; // tiết kiệm theo giờ + số đếm cho chủ mới
    log(hostMsgLog); if (time > 5 && rate(hostMsgLog) < hz() - LOW_HZ) lowAt = time; // 5 s đầu chưa đủ mẫu
    if (newHost) { forceCtl = true; if (direct && from !== hostName) direct = false; }
    if (!world || !world.replica) world = createReplica({ interp: true }); // rắn khác vẽ bằng nội suy có độ trễ (A1, wire.js)
    const rep = world;
    const dir = direct && p2p.isOpen(from), rtt = dir ? (p2p.rtt(from) ?? 40) : (relay?.rtt || 80);
    const lat = (rtt / 2000) + 0.5 / (dir ? NET.p2pHz : hz()); rep.ow = rtt / 2000; rep.clk.dMin = dir ? NET.p2pDMin : null; // nối thẳng: tick 10 Hz, vẽ trễ ít hơn // lat: bù trễ rắn mình; ow: trễ một chiều cho đầu mờ (giờ chủ trận "bây giờ")
    try { // tin sai kiểu (thiếu sn / bl…) không làm hỏng vòng nhận: bỏ và xin keyframe
      if (kind === 'kf') { applyKeyframe(rep, d, name, lat); lastKf = time; }
      else if (applyTick(rep, d, name, lat) || !rep.snakes.length) needKf();
    } catch { needKf(); return; }
    if (d.pl) pl = d.pl.map(([n, sid, b]) => [n, sid, 0, b || 0]);
    if (d.ho === name && kind === 'kf' && pl.some(([n]) => n === name)) { takeOver(true); return; } // chủ bàn chuyển giao cho máy mình (máy khoẻ hơn): tiếp quản ngay, chủ cũ ở lại làm khách
    const seated = pl.some(([n]) => n === name);
    if (!seated && ecoC && pl.length >= seatCap()) { crowdFull(); return; } // hết suất: bảng nhỏ + chơi với bot
    role = seated ? 'client' : 'watch';
    if (!seated) { rep.player = null; if (pl.length < seatCap() && time - seatAt > 1) { seatAt = time; send('hi', { jt: joinTime, best }); } } // chưa có ghế: còn chỗ (hoặc chủ mới chưa biết mình) thì xin vào, tối đa 1 lần/giây
  }
  // Hết suất (bàn tiết kiệm theo giờ đã đủ 4 người thật): chào chủ bàn, tắt watch, chơi với bot ở bàn riêng (không xin ghế lại; muốn thử lại thì rời rồi vào lại). 2 tin.
  function crowdFull() {
    const wasPlayer = role === 'client' && world?.player;
    if (netOk()) { send('bye', {}, hostName); relay.send({ t: 'watch', table: 'snake', on: false }); log(sentLog); }
    watching = false; parked = true;
    if (wasPlayer) { world = replicaToWorld(world, { keepHumans: false }); role = 'host'; hostName = name; epoch += 1; players.clear(); spectators.clear(); pl = [[name, world.player.id, joinTime, best]]; players.set(name, { sid: world.player.id, jt: joinTime, best }); bc = createBroadcaster(); }
    else { role = 'off'; startHost(); }
    uiEvents.push({ type: 'net', what: 'crowdFull', slots: slots(), seats: HOUR_PLAN.ecoSeats });
  }
  const slots = () => (Number.isFinite(relay?.budget) ? crowdSlots(relay.budget, now()) : HOUR_PLAN.maxN);
  function needKf() { if (time - needKfAt > 1) { needKfAt = time; send('need', {}, hostName); } }
  function demote() { p2p.closeAll(); bcP = null; p2pKey = ''; direct = false; demoted++; role = 'client'; world = createReplica({ interp: true }); bc = null; players.clear(); spectators.clear(); netEvents.length = 0; kfDue = false; uiEvents.push({ type: 'net', what: 'demoted' }); }

  // ---------------- giao diện ----------------
  function update(dt, input = {}) {
    frames.push(dt); if (frames.length > 300) frames.shift(); // ~5 s khung hình gần nhất (để tính Q)
    dt = Math.min(dt, 0.25); time += dt;
    if (time - qAt >= NET.qEveryS) { qAt = time; myQ = calcQ(); }
    if (role === 'joining') { joinAt += dt; if (joinAt > joinWait) startHost(); }
    else if (role === 'host') hostStep(dt, input);
    else if ((role === 'client' || role === 'watch') && world) clientStep(dt, input);
  }
  function revive() {
    if (!world?.player || world.player.alive) return;
    if (blockNew()) { // ≥ 80 % hạn mức: hết ván này thì chuyển sang chơi với bot (hồi sinh trong bàn riêng của mình)
      if (role === 'client') { if (!clientToSolo()) return; } else if (role === 'host' && others()) goSolo();
    }
    if (role === 'client' && ecoC && pl.findIndex(([n]) => n === name) >= seatCap()) { crowdFull(); } // bàn vừa sang tiết kiệm: người thứ 5–6 chơi nốt ván rồi sang bot
    if (role === 'host') { reviveHuman(world, world.player); world.over = false; }
    else if (time - reviveAt > 0.4) { reviveAt = time; send('rev', {}, hostName); }
  }
  // Người xem (hết chỗ): có chỗ trống thì xin vào lại.
  function requestSeat() { if (role === 'watch' && pl.length < seatCap() && time - seatAt > 1) { seatAt = time; send('hi', { jt: joinTime, best }); } } // bàn đủ người: không gửi gì; có chỗ: tối đa 1 lần/giây
  const drain = () => uiEvents.splice(0);
  const rate = (arr) => arr.filter((t) => t > time - 5).length / Math.min(5, Math.max(time, 1));
  return {
    join, leave, update, onMessage, revive, requestSeat, drain,
    get role() { return role; },
    get world() { return world; },
    get me() { return world?.player || null; },
    get spectator() { return role === 'watch'; },
    get playing() { return role === 'host' || role === 'client' || role === 'watch'; },
    get saving() { return level() >= 1 || eco(); }, // relay ≥ 70 % hoặc bàn tiết kiệm theo giờ (chip 🌙)
    get eco() { return eco(); },
    get slots() { return slots(); },
    get throttled() { return (role === 'host' || role === 'client' || role === 'watch') && time - lowAt < LOW_HOLD_S; }, // bàn đang tự hạ nhịp vì trần 8 tin/s (chip 🌙 Tiết kiệm)
    get lost() { return lost; },
    get hostName() { return hostName; },
    get players() { return pl.map(([n]) => n); },
    get spectatorCount() { return role === 'host' ? spectators.size : 0; },
    get full() { return pl.length >= MAX_PLAYERS; },
    stats() { return { p2p: role === 'host' ? p2p.openPeers().length : direct ? 1 : 0, p2pRtt: role === 'host' ? null : p2p.rtt(hostName), relayRtt: relay?.rtt ?? null, role, epoch, host: hostName, rejoin: rejoin?.phase || null, players: pl.length, spectators: spectators.size, hz: role === 'host' ? hostHz() : hz(), cg: role === 'host' ? hostCg() : ctlGap, sentPerSec: rate(sentLog), recvPerSec: rate(recvLog), migrated, demoted, lastMsg, immune: immuneN, eco: eco(), hourMsgs: hb.n, hourShare: hb.b0 == null ? null : Math.round(snakeHourShare(hb.b0, now())), slots: slots(), claims: { ...claimStat }, ctlWhy: { ...ctlWhy }, snakes: world ? world.snakes.filter((s) => !s.retire).length : 0, humans: world ? world.snakes.filter((s) => s.human).length : 0 }; },
    get _debug() { return { world, players, spectators, pl, sentLog, recvLog }; },
  };
}
