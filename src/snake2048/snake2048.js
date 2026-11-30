// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// "Rắn Công Sở" (mã nội bộ snake2048): đấu trường tròn, rắn là chuỗi khối giảm dần, ăn số, cắt đầu đối thủ.
// Từ 27/10/2026 chơi ở BÀN NHIỀU GHẾ (M1): cùng một đấu trường với tối đa 6 người thật + bot (đủ 12 rắn), chủ trận chạy mô phỏng và phát qua relay
// (net.js / wire.js); một mình hoặc không có relay thì chơi với bot như bản đầu. Gọi Convex chỉ khi phá kỷ lục hoặc điểm cao nhất của mình trong kỳ top 3 tuần (scores:submit, game 'snake2048'; tối đa 1 lần mỗi ván) và đọc top 5 một lần mỗi 60 s.
// Nạp bằng import() khi vào game. Giao diện game (game / join / leave / onKey) giống các game khác trong main.js.
import { createWorld, step, leaderboard, mass } from './sim.js';
import { createRenderer, W, H } from './render.js';
import { createAudio } from './audio.js';
import { STEP, arenaLevel, sizeOf, MAX_PLAYERS } from './data.js';
import { createTable } from './net.js';
import { liveRows } from './live.js';
import * as store from './save.js';
import { SNAKE_DEV } from './maint.js';
import { poemGate } from '../gamePoem.js';
import { weekKey } from '../top3time.js';
// Dòng thông báo theo sự kiện mạng của bàn (net.js): mất / nối lại relay (A2 28/10), chuyển chơi với bot, lên làm chủ.
const NET_TOAST = {
  solo: '🔌 Chuyển sang chơi với bot để tiết kiệm mạng',
  offline: '🔌 Mất kết nối bàn · chơi tạm với bot, nối lại sẽ tự vào bàn cũ',
  rejoined: '🔌 Đã nối lại · vào lại bàn cũ',
  rejoinFull: '🔌 Đã nối lại nhưng bàn cũ đủ 6 người · chơi tiếp với bot',
  rejoinNone: '🔌 Đã nối lại nhưng không thấy bàn cũ · chơi tiếp với bot, ai vào sẽ chơi cùng bạn',
  host: '👑 Bạn là chủ bàn',
};
const SCORE_CAP = 50_000; // trần điểm Rắn Công Sở, khớp CAP.snake2048 ở convex/scores.js

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const GAME = 'snake2048';
const LB_TTL = 60000; // top 5 chung: đọc một lần rồi cache 60 s, không theo dõi liên tục
let lbCache = null;  // { at, rows } dùng chung cho mọi lần mở game trong phiên

const CSS = `
.s48-root{position:fixed;inset:0;z-index:60;background:#02080a;display:flex;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif;user-select:none}
.s48-stage{position:relative;width:min(100vw,calc(100vh*16/9));aspect-ratio:16/9;max-height:100vh}
.s48-stage canvas{width:100%;height:100%;display:block;background:#000;cursor:crosshair}
.s48-panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);min-width:min(430px,88%);max-width:92%;padding:22px 28px;border-radius:16px;background:rgba(4,14,12,.86);border:1px solid rgba(255,255,255,.14);color:#e2e8f0;text-align:center;box-shadow:0 16px 60px rgba(0,0,0,.5);backdrop-filter:blur(6px)}
.s48-panel h1{margin:0 0 2px;font-size:34px;letter-spacing:.05em;font-weight:900;color:#facc15;text-shadow:0 3px 0 #a16207}
.s48-panel .sub{color:#94a3b8;font-size:13px;margin-bottom:12px}
.s48-panel .row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px;align-items:center}
.s48-panel button{font:700 15px Inter,system-ui,sans-serif;padding:10px 18px;border-radius:10px;border:0;cursor:pointer;color:#0b1220;background:#facc15}
.s48-panel button.big{font-size:18px;padding:12px 26px}
.s48-panel button.ghost{background:rgba(255,255,255,.1);color:#cbd5e1;font-size:13px;padding:8px 14px}
.s48-panel button:hover{filter:brightness(1.12)}
.s48-lvl{font-size:14px;color:#cbd5e1;margin:2px 0 8px}.s48-lvl b{color:#fff}
.s48-top{margin:8px auto 0;max-width:260px;text-align:left;font-size:13px}.s48-top .t{color:#94a3b8;font-weight:700;font-size:11px;margin-bottom:3px}
.s48-top .r{display:flex;justify-content:space-between;padding:1px 4px;color:#e2e8f0}.s48-top .r.me{color:#fde68a;font-weight:800}
.s48-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;margin:8px 0;text-align:left;font-size:14px;color:#cbd5e1}.s48-stats b{color:#fff;font-size:18px;display:block}
.s48-rec{color:#4ade80;font-weight:800;margin:6px 0}.s48-hint{margin-top:10px;font-size:13px;color:#fca5a5}
.s48-top-hud{position:absolute;left:50%;top:10px;transform:translateX(-50%);display:flex;gap:8px;align-items:center;pointer-events:none;font-size:12px}
.s48-top-hud>*{pointer-events:auto;padding:4px 10px;border-radius:999px;background:rgba(5,15,12,.7);border:1px solid rgba(255,255,255,.14);color:#cbd5e1;font-weight:700;white-space:nowrap}
.s48-chip{border-color:#facc15!important;color:#fde68a!important;cursor:help}.s48-net{cursor:help;transition:opacity .4s}.s48-net.dir{border-color:#4ade80!important;color:#bbf7d0!important}.s48-net.slow{border-color:#facc15!important;color:#fde68a!important}
.s48-wait{position:absolute;left:50%;top:58%;transform:translateX(-50%);padding:8px 16px;border-radius:12px;background:rgba(5,15,12,.8);color:#e2e8f0;font-weight:700;font-size:15px;text-align:center}
`;

export function createSnake2048({ client = null, token = null, me = null, lockWalk = () => {}, openClassic = null, onExit = () => {}, host = null, relay = null, screen = null, onAfk = null } = {}) {
  const game = { active: false, near: false };
  const audio = createAudio(host);
  let root = null, stage = null, canvas = null, g = null, panel = null, renderer = null;
  let raf = 0, last = 0, acc = 0, mode = 'menu';
  let world = null, data = store.load(), pointer = { x: W / 2, y: H / 2, down: false }, held = new Set();
  let toast = '', toastT = 0, overT = 0, lastRank = 11, run = null, preview = null;
  const AFK_MS = 180000; let lastInput = 0; // bỏ quên 3 phút (không phím / chuột) thì tự rời bàn
  let table = null, reviving = false, reviveT = 0, camInit = false, hud = null, chip = null, info = null, wait = null, netChip = null, netState = '', netAt = -1e9;
  const fps = [];

  const level = () => arenaLevel(data.best);
  const playerName = () => me?.name || 'Bạn';

  function setPanel(html) {
    panel?.remove(); panel = null;
    if (!html) return;
    panel = document.createElement('div'); panel.className = 's48-panel'; panel.innerHTML = html; stage.appendChild(panel);
    for (const b of panel.querySelectorAll('[data-act]')) b.addEventListener('click', (e) => { e.currentTarget.blur(); act(b.dataset.act); });
  }
  function act(a) {
    audio.wake(); audio.play('click');
    if (a === 'play') (mode === 'over' ? again() : start()); else if (a === 'menu') showMenu(); else if (a === 'classic') { leave(); openClassic?.(); } else if (a === 'quit') leave(); else if (a === 'resume') resume(); else if (a === 'top3') import('../xephang.js').then((t) => t.openRank(GAME)).catch(() => {}); // lối tắt: cửa sổ 🏆 Xếp hạng chung ở mục Rắn (chunk riêng)
  }

  // Sảnh (Bảng Game, đã duyệt): khung "🏛️ KỶ LỤC MỌI THỜI" = top 5 scores:top (không reset, khỏi nhầm là bảng tuần) + 1 dòng người dẫn đầu
  // TUẦN NÀY (top3:week; bảng tuần đủ nằm ở nút 🏅 Top tuần / Bảng Game trong Game Room). Một lần client.query mỗi loại, cache 60 s; lỗi / chưa đăng nhập thì ẩn. lbCache.rows = { week, all }.
  async function loadTop() {
    if (lbCache && Date.now() - lbCache.at < LB_TTL) return lbCache.rows;
    if (!client?.query || !token) return null;
    try {
      const [wk, all] = await Promise.all([client.query('top3:week', { token, game: GAME, now: Math.floor(Date.now() / 60_000) * 60_000 }).catch(() => null), client.query('scores:top', { token, game: GAME })]);
      lbCache = { at: Date.now(), rows: { week: (wk?.rows || []).slice(0, 5), all: all || [] } }; return lbCache.rows;
    } catch { return null; }
  }
  const topHtml = (d) => (d ? `<div class="t">🏛️ KỶ LỤC MỌI THỜI</div>${d.all.length ? d.all.map((r, i) => `<div class="r ${r.name === me?.name ? 'me' : ''}"><span>${i + 1}. ${esc(r.name)}</span><b>${r.score}</b></div>`).join('') : '<div class="r"><span>Chưa ai có điểm, vào chơi đi!</span></div>'}`
    + (d.week[0] ? `<div class="t" style="margin-top:6px">🏅 Tuần này dẫn đầu: ${esc(d.week[0].name)} <b>${d.week[0].wins}</b></div>` : '') : '');
  const myWeek = () => (data.wk && data.wk === weekKey(Date.now()) ? data.wkBest || 0 : 0); // điểm cao nhất của mình trong kỳ (máy này biết)

  function showMenu() {
    mode = 'menu'; audio.suspend(); audio.stopWind();
    leaveTable();
    world = null;
    preview = createWorld({ level: level(), playerName: playerName() });
    const multi = !!relay?.has?.('snake');
    setPanel(`
      <h1>RẮN CÔNG SỞ</h1>
      <div class="sub">Ăn số, nối đuôi dài ra, cắt đầu đối thủ${multi ? ' · chơi chung bàn tới 6 người' : ''}</div>
      <div class="s48-lvl">Cấp đấu trường <b>${level()}</b> · Tuần này <b>${myWeek()}</b>${data.best ? ` · Kỷ lục <b>${data.best}</b>` : ''}</div>
      <div class="row"><button class="big" data-act="play">🐍 ${multi ? 'Vào bàn' : 'Rắn Công Sở'} (Space)</button></div>
      <div class="s48-top">${topHtml(lbCache?.rows)}</div>
      <div class="row"><button class="ghost" data-act="top3" title="Ai đang dẫn tuần này, ai đạt hạng tuần trước">🏅 Top tuần</button>${openClassic ? '<button class="ghost" data-act="classic">🕹️ Cổ điển</button>' : ''}<button class="ghost" data-act="quit">Thoát (Esc)</button></div>`);
    loadTop().then((rows) => { if (mode === 'menu' && panel && rows) { const el = panel.querySelector('.s48-top'); if (el) el.innerHTML = topHtml(rows); } });
  }

  // ---- bàn nhiều người: join / leave / HUD DOM ----
  function leaveTable() { if (table) { table.leave(); table = null; } reviving = false; hideHud(); }
  function ensureHud() {
    if (hud || !stage) return;
    hud = document.createElement('div'); hud.className = 's48-top-hud';
    info = document.createElement('span'); chip = document.createElement('span'); chip.className = 's48-chip'; chip.textContent = '🌙 Tiết kiệm'; chip.title = 'Mạng nội bộ đang đông, game chạy nhịp thấp'; chip.hidden = true;
    netChip = document.createElement('span'); netChip.className = 's48-net'; netChip.hidden = true;
    hud.append(info, netChip, chip);
    if (SNAKE_DEV) { const dev = document.createElement('span'); dev.className = 's48-chip'; dev.textContent = '🧪 Chế độ thử'; dev.title = 'Tab mở với ?snakedev=1: khi Rắn bảo trì vẫn vào được bàn thử (nối thẳng WebRTC nay bật cho mọi người)'; hud.append(dev); } // maint.js: SNAKE_DEV
    stage.appendChild(hud);
    wait = document.createElement('div'); wait.className = 's48-wait'; wait.hidden = true; stage.appendChild(wait);
  }
  function hideHud() { hud?.remove(); wait?.remove(); hud = info = chip = wait = netChip = null; netState = ''; }
  function updateHud() {
    ensureHud(); if (!hud || !table) return;
    const st = table.stats(), n = st.players;
    const txt = table.spectator ? `👁 Xem · bàn ${n}/${MAX_PLAYERS}` : n > 1 ? `🪑 ${n}/${MAX_PLAYERS} người · ${st.snakes - st.humans} bot` : st.role === 'host' || st.role === 'client' ? 'Một mình · bot lấp chỗ' : '';
    if (info.textContent !== txt) info.textContent = txt; info.hidden = !txt;
    // Chip mạng (thiết kế WebRTC): ⚡ Trực tiếp / 📶 Qua máy chủ / 🐢 Mạng chậm (RTT > 250 ms); giữ trạng thái ≥ 5 s mới đổi, không nhấp nháy.
    if (n > 1 && (st.role === 'host' || st.role === 'client')) {
      const rtt = st.role === 'client' && st.p2p ? st.p2pRtt : st.relayRtt, want = rtt != null && rtt > 250 ? 'slow' : st.p2p ? 'dir' : 'relay', t = performance.now();
      if (want !== netState && t - netAt > 5000) { netState = want; netAt = t; }
      const lb = { dir: '⚡ Trực tiếp', relay: '📶 Qua máy chủ', slow: '🐢 Mạng chậm' }[netState] || '📶 Qua máy chủ';
      if (netChip.textContent !== lb) { netChip.textContent = lb; netChip.className = `s48-net ${netState}`; }
      netChip.title = netState === 'slow' ? 'Rắn người khác có thể hơi nhảy' : st.role === 'host' ? `Máy bạn là chủ bàn · ⚡ ${st.p2p} · 📶 ${Math.max(0, n - 1 - st.p2p)}` : netState === 'dir' ? `Nối thẳng tới máy chủ bàn · ${Math.round(st.p2pRtt ?? 0)} ms · máy bạn nối thẳng tới máy đồng nghiệp cùng bàn để mượt hơn` : `Đi qua máy chủ nội bộ · ${Math.round(st.relayRtt ?? 0)} ms`;
      netChip.hidden = false;
    } else netChip.hidden = true;
    chip.hidden = !(table.saving || table.throttled); // relay ≥ 70 % hạn mức, hoặc bàn đông tự hạ nhịp vì trần 8 tin/s (thiết kế "Trước khi mở lại")
    const w = table.world, joining = !w || (!table.me && !table.spectator);
    let msg = '';
    if (joining) msg = 'Đang vào bàn…';
    else if (table.spectator) msg = table.full ? `Bàn đủ ${MAX_PLAYERS} người · có chỗ là mời bạn vào` : 'Có chỗ trống · bấm Space để vào'; // đủ người: Space không gửi gì (requestSeat tự bỏ qua), có chỗ thì tự xin vào
    else if (reviving) msg = 'Đang hồi sinh…';
    wait.hidden = !msg; if (msg && wait.textContent !== msg) wait.textContent = msg;
  }

  function start() {
    mode = 'play'; setPanel('');
    leaveTable();
    table = createTable({ relay, name: playerName(), best: data.best, RTC: globalThis.RTCPeerConnection }); // nối thẳng WebRTC cho MỌI người (qua vận hành, bảo mật 7c571a6); không nối được thì p2p.js tự về relay
    table.join(); world = null; camInit = false;
    lastRank = 11; overT = 0; acc = 0; run = { submitted: false }; reviving = false;
    audio.wake(); audio.startMusic();
    if (!data.hints.start) { toast = 'Chuột để lái · Giữ Space tăng tốc · Ăn số để đuôi dài ra'; toastT = 4; data.hints.start = true; store.save(data); }
  }
  // Chết xong bấm "Chơi lại": vẫn ở bàn, chỉ hồi sinh (khối khởi đầu mới, chỗ an toàn, khiên); không bàn thì chơi mới.
  function again() {
    if (!table?.playing || !table.me) return start();
    mode = 'play'; setPanel(''); overT = 0; reviving = true; reviveT = 0; run = { submitted: false };
    table.revive(); audio.startMusic();
  }
  // Chơi một mình (chưa ai khác ở bàn) thì Esc tạm dừng như cũ; có người khác thì Esc rời bàn về menu (thế giới chung không dừng được).
  const soloTable = () => !table || (table.role === 'host' && table.stats().players <= 1 && !table.spectatorCount);
  function pause() { if (mode !== 'play') return; if (!soloTable()) { showMenu(); return; } mode = 'pause'; audio.stopMusic(); audio.stopWind(); setPanel(`<h1 style="font-size:28px">TẠM DỪNG</h1><div class="row"><button data-act="resume">Tiếp tục (Esc)</button><button class="ghost" data-act="menu">Về menu</button><button class="ghost" data-act="quit">Thoát game</button></div>`); }
  function resume() { if (mode !== 'pause') return; mode = 'play'; setPanel(''); audio.startMusic(); }

  function gameOver() {
    mode = 'over'; audio.stopWind(); audio.stopMusic();
    // Điểm của máy khách lấy từ bản sao do chủ bàn gửi (S2: chủ bàn giả có thể bơm khối): chỉ ghi khi không vượt quá 4 lần kỷ lục cũ (tối thiểu 4.096).
    const p = table?.me || world.player, remote = !!table && table.role !== 'host', score = p.maxMass, isRecord = score > data.best && score <= SCORE_CAP && (!remote || score <= Math.max(4 * data.best, 20_000)); // SCORE_CAP: trần máy chủ (convex/scores.js CAP)
    // Top 3 tuần: điểm cao nhất của mình trong kỳ (thứ Sáu 07:00 → thứ Năm 21:00); khe nghỉ giữa hai kỳ thì không gửi.
    const wk = weekKey(Date.now());
    if (data.wk !== wk) { data.wk = wk; data.wkBest = 0; }
    const weekUp = !!wk && score > 0 && score > data.wkBest && score <= SCORE_CAP && (!remote || score <= Math.max(4 * data.best, 20_000));
    data.runs++;
    let hint = '';
    if (run.cause === 'body' && !data.hints.body) { hint = 'Đâm vào thân rắn khác là thua. Chặn trước đầu họ để họ đâm vào bạn'; data.hints.body = true; }
    if (isRecord) data.best = score;
    if (weekUp) data.wkBest = score;
    if ((isRecord || weekUp) && client?.mutation && token && !run.submitted) { run.submitted = true; client.mutation('scores:submit', { token, game: GAME, score }).then(() => { lbCache = null; }).catch(() => {}); } // chỉ ghi khi phá kỷ lục hoặc điểm tuần của mình
    store.save(data);
    setPanel(`
      <h1 style="font-size:28px">GAME OVER</h1>
      <div class="sub">Điểm cao nhất lượt này</div>
      <div style="font-size:44px;font-weight:900;color:#fde68a;line-height:1">${score}</div>
      ${isRecord ? '<div class="s48-rec">🏆 Kỷ lục mới!</div>' : ''}
      <div class="s48-stats"><div>Hạng trong ván<b>${lastRank}/${world.snakes.length}</b></div><div>Khối lớn nhất<b>${p.maxBlock}</b></div><div>Rắn đã hạ<b>${p.kills}</b></div><div>Cấp đấu trường<b>${level()}</b></div></div>
      ${hint ? `<div class="s48-hint">${esc(hint)}</div>` : ''}
      <div class="row"><button class="big" data-act="play">${table?.playing ? 'Hồi sinh' : 'Chơi lại'} (Space)</button><button class="ghost" data-act="menu">Menu (M)</button></div>`);
  }

  const near = (e) => { const p = table?.me; return !p || Math.hypot(p.x - (e.x ?? p.x), p.y - (e.y ?? p.y)) < 30; };
  function handleEvents() {
    const p = table?.me;
    for (const e of table.drain()) {
      if (e.type === 'hunt') { // mức 1: bot săn · mức 2: Thợ Săn xuất hiện · mức 3: Thợ Săn thứ 2 + vây
        const mine = e.targetId === table?.me?.id, who = mine ? 'BẠN' : e.name;
        toast = e.level >= 3 ? `☠️ Hai Thợ Săn đang vây ${who}!` : e.level === 2 ? `☠️ Thợ Săn đã xuất hiện, săn ${who}!` : mine ? '🎯 Bot đang săn BẠN! Cẩn thận đầu' : `🎯 Bot đang săn ${e.name}!`;
        toastT = 3.5; audio.play('lock'); continue;
      }
      if (e.type === 'stalkerDown') { // hạ được Thợ Săn: chữ to cho người hạ, dòng thông báo cho cả bàn
        if (p && e.by === p.id) { audio.play('win'); renderer.popFx({ type: 'text', x: e.x, y: e.y - 1.5, text: '☠️ HẠ THỢ SĂN!', big: true, color: '#f87171', life: 1.8 }); for (let k = 0; k < 5; k++) renderer.sparks(e.x + (Math.random() - 0.5) * 5, e.y + (Math.random() - 0.5) * 5, 24, ['#f87171', '#fde68a', '#fff'], 9); }
        const by = table?.world?.snakes.find((q) => q.id === e.by);
        toast = p && e.by === p.id ? '☠️ HẠ THỢ SĂN! Lượm số lớn đi' : `☠️ ${by?.name || 'Ai đó'} hạ Thợ Săn!`; toastT = 3; continue;
      }
      if (e.type === 'net') { toast = NET_TOAST[e.what] || toast; toastT = 3.5; continue; }
      if (!p) continue;
      if (e.type === 'eat' && e.id === p.id) audio.play('pop', Math.log2(e.v));
      else if (e.type === 'merge' && e.id === p.id) { audio.play('merge', Math.log2(e.v)); renderer.popFx({ type: 'ring', x: p.x, y: p.y, color: '#fde68a', life: 0.5 }); if (e.v >= 64) renderer.popFx({ type: 'text', x: p.x, y: p.y - 1.5, text: String(e.v), color: '#fde68a', life: 0.9 }); }
      else if (e.type === 'compact' && e.id === p.id) { renderer.popFx({ type: 'text', x: p.x, y: p.y - 1.5, text: 'Gộp đuôi', color: '#bae6fd', life: 1 }); audio.play('merge', 3); }
      else if (e.type === 'milestone' && e.id === p.id) { const txt = e.kind === 'head' ? `🔥 Đầu ${e.v}!` : `🐍 Đuôi ${e.v} khối!`; audio.play('win'); toast = txt; toastT = 3; renderer.popFx({ type: 'text', x: p.x, y: p.y - 2, text: txt, big: true, color: '#facc15', life: 1.6 }); for (let k = 0; k < 6; k++) renderer.sparks(p.x + (Math.random() - 0.5) * 6, p.y + (Math.random() - 0.5) * 6, 26, ['#facc15', '#f97316', '#fff', '#4ade80'], 9); }
      else if (e.type === 'die') {
        if (e.id === p.id) { audio.play('die'); run.cause = e.cause; overT = 1.3; reviving = false; renderer.sparks(e.x, e.y, 30, ['#fff', '#fca5a5', '#fde68a'], 7); }
        else if (e.by === p.id && e.cause === 'body') { audio.play('cut'); renderer.popFx({ type: 'text', x: e.x, y: e.y - 1, text: 'CẮT ĐẦU!', big: true, color: '#fca5a5', life: 1.2 }); renderer.sparks(e.x, e.y, 22, ['#fde68a', '#f87171', '#fff'], 8); }
        else if (near(e)) audio.play('lock');
      }
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    fps.push(dt); if (fps.length > 120) fps.shift();
    toastT = Math.max(0, toastT - dt);
    if (now - lastInput > AFK_MS) { leave(); onAfk?.(); return; } // leave() huỷ rAF: không vẽ tiếp
    if (mode === 'play' && table) {
      const turn = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
      const target = Math.atan2(pointer.y - H / 2, pointer.x - W / 2), boost = held.has('Space') || pointer.down;
      table.update(dt, { turn, target: turn ? null : target, boost });
      world = table.world;
      const me = table.me, ready = !!world && (me || table.spectator);
      if (table.lost) { toast = '🔌 Mất kết nối bàn'; toastT = 3; showMenu(); return; }
      if (!ready) { // đang vào bàn (chờ chủ trận ≤ ~2 s): cảnh nền bot
        if (preview) { step(preview, { target: preview.player.angle }, Math.min(dt, STEP * 2)); if (!preview.player.alive) preview = createWorld({ level: level(), playerName: playerName() }); preview.events.length = 0; renderer.draw(g, preview, dt, { hud: false }); }
        updateHud(); return;
      }
      if (me && !camInit) { renderer.cam.x = me.x; renderer.cam.y = me.y; renderer.cam.half = 16; renderer.cam.lastMass = 8; camInit = true; }
      audio.wind(!!me?.boosting);
      handleEvents();
      if (me && Math.floor(now / 100) % 3 === 0 && me.alive) lastRank = leaderboard(world).rank || lastRank;
      if (me && reviving) { reviveT += dt; if (me.alive) { reviving = false; world.over = false; renderer.cam.x = me.x; renderer.cam.y = me.y; } else if (reviveT > 1) { reviveT = 0; table.revive(); } }
      else if (me && world.over) { overT -= dt; if (overT <= 0) gameOver(); }
      renderer.draw(g, world, dt, { toast, toastT });
      updateHud();
    } else if (mode === 'pause' || mode === 'over') {
      const w = table?.world || world;
      if (w) renderer.draw(g, w, mode === 'pause' ? 0 : dt, { toast: '', toastT: 0, finalMass: (table?.me || w.player)?.maxMass || 0 });
      if (mode === 'over' && table) { table.update(dt, { turn: 0, target: null, boost: false }); handleEvents(); updateHud(); }
    } else if (preview) {
      for (let i = 0; i < 1 && dt > 0; i++) step(preview, { target: preview.player.angle }, Math.min(dt, STEP * 2)); // cảnh nền menu: bot chạy, người chơi đi thẳng (khiên giữ sống ~1 s rồi thôi)
      if (!preview.player.alive) { preview = createWorld({ level: level(), playerName: playerName() }); }
      preview.events.length = 0;
      renderer.draw(g, preview, dt, { hud: false });
    }
  }

  const onKeyUp = (e) => { held.delete(e.code); };
  const onBlur = () => { held.clear(); pointer.down = false; if (mode === 'play' && soloTable()) pause(); }; // có người khác ở bàn: mất focus không dừng được thế giới chung
  const toCanvas = (e) => { lastInput = performance.now(); const r = canvas.getBoundingClientRect(); pointer.x = ((e.clientX - r.left) / r.width) * W; pointer.y = ((e.clientY - r.top) / r.height) * H; };

  function join() {
    if (game.active) return;
    if (poemGate(join)) return; // thơ giờ làm hiện TRƯỚC khi vào, đóng thẻ mới vào
    game.active = true; lockWalk(true);
    if (!document.getElementById('s48-style')) { const st = document.createElement('style'); st.id = 's48-style'; st.textContent = CSS; document.head.appendChild(st); }
    root = document.createElement('div'); root.className = 's48-root'; stage = document.createElement('div'); stage.className = 's48-stage';
    canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; g = canvas.getContext('2d');
    stage.appendChild(canvas); root.appendChild(stage); document.body.appendChild(root);
    canvas.addEventListener('pointermove', toCanvas); canvas.addEventListener('pointerdown', (e) => { toCanvas(e); pointer.down = true; audio.wake(); }); addEventListener('pointerup', () => { pointer.down = false; });
    renderer = renderer || createRenderer();
    addEventListener('keyup', onKeyUp); addEventListener('blur', onBlur);
    data = store.load(); audio.wake(); lastInput = performance.now();
    if (screen) screen.override = (g3, w3, h3) => { if (canvas) g3.drawImage(canvas, W * 0.125, 0, W * 0.75, H, 0, 0, w3, h3); }; // bàn 3D chiếu đúng ván đang chơi (cắt giữa 4:3)
    showMenu(); last = performance.now(); acc = 0; raf = requestAnimationFrame(frame);
  }
  function leave() {
    if (!game.active) return;
    game.active = false; cancelAnimationFrame(raf); raf = 0;
    leaveTable(); if (screen) screen.override = null;
    removeEventListener('keyup', onKeyUp); removeEventListener('blur', onBlur); held.clear(); pointer.down = false;
    audio.suspend();
    root?.remove(); root = stage = canvas = g = panel = null; world = preview = null; // thả thế giới cũ để bộ nhớ không phình sau nhiều lượt
    lockWalk(false); onExit();
  }
  // Tin relay của bàn (main.js nối relay.onMessage vào đây); chưa vào bàn thì bỏ.
  const onNet = (m) => table?.onMessage(m);

  function onKey(e) {
    if (!game.active || e.metaKey || e.ctrlKey || e.altKey) return false;
    const c = e.code; audio.wake(); lastInput = performance.now();
    if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(c)) { held.add(c); return true; }
    if (c === 'Space') {
      held.add(c); if (e.repeat) return true;
      if (mode === 'menu') start(); else if (mode === 'over') again(); else if (mode === 'pause') resume();
      else if (mode === 'play' && table?.spectator) table.requestSeat();
      return true;
    }
    if (e.repeat) return true;
    if (c === 'Escape') { if (mode === 'play') pause(); else if (mode === 'pause') resume(); else if (mode === 'over') showMenu(); else leave(); }
    else if (c === 'KeyM' && (mode === 'over' || mode === 'pause')) showMenu();
    return true; // đang chơi: nuốt mọi phím để không đi lại / mở thứ khác ngoài văn phòng
  }

  return {
    game, join, leave, onKey, onNet, update() {},
    boardRows: () => (game.active && table?.playing && table.world ? liveRows(table.world) : null), // bảng treo "Trận này" trên bàn 3D (main.js)
    stats() { const a = fps.slice(-60), avg = a.reduce((s, x) => s + x, 0) / (a.length || 1); return { avgMs: avg * 1000, fps: avg ? 1 / avg : 0, mode, snakes: world?.snakes.length || 0, free: world?.free.length || 0, net: table?.stats() || null }; },
    get table() { return table; },
    get _debug() { return { world, data, audio, held, renderer, mode, pointer, table }; },
  };
}
