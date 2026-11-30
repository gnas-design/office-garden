// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Splendor 2–4 người: giao diện bàn chơi. Luật nằm trên Convex (convex/splendor.js); ở đây chỉ gửi hành động và vẽ.
// Chơi một mình: chủ bàn thêm bot trong sảnh. Bàn đang chơi với bot thì người tới gần có thể xin vào; chủ bàn được hỏi
// có mở ván mới cùng người đó không (đồng ý thì cả bàn về sảnh, mọi người sẵn sàng lại, chủ bàn bấm Bắt đầu).
// Hết ván: hỏi từng người "Chơi ván tiếp không?" (Có -> về sảnh đã sẵn sàng; Không / quá giờ -> rời bàn).
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { CARD_BY_ID, NOBLE_BY_ID, COLORS, COLOR_INFO, MAX_RESERVED, WIN_POINTS, ABANDON_MS, TURN_MS, STALE_MS } from './splendorData.js';
import { cardArt, nobleArt } from './splendorArt.js';
import { sfx, music } from './sfx.js';
import { detectReserves, detectBuys, detectTakes } from './splendorDiff.js';

const JOIN_RANGE = 3.2;
// splendor:get (cả bàn) đổi mỗi nước đi nên chỉ theo dõi khi đứng trong WATCH_RANGE, đang chơi / xem, đang xin vào hoặc đang có
// ghế; rời ra GET_LINGER_MS mới bỏ. Ở xa thì nhãn trên bàn dùng splendor:label (tóm tắt nhỏ, chỉ đổi khi người / điểm đổi).
const WATCH_RANGE = 10, GET_LINGER_MS = 4000;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Mỗi màu đá có HÌNH + VÂN riêng (kim cương tam giác đỉnh lên, onyx tam giác đỉnh xuống, sapphire / lục bảo / ruby tròn khác vân, vàng ngôi sao)
// hình nằm trong CSS (.gem.w/.b/... đặt --shape), chip nào cũng vẽ hình đó + viền tương phản, nên không phải chỉ dựa vào màu
// để đọc (trắng và đen trước đây hay bị lẫn trên bàn). .gsh là viên đá, .gn là số — dùng <span> có lớp riêng để không dính
// các quy tắc CSS theo thẻ trần quanh đó (.noble b là huy chương 3 điểm, .bank i là huy hiệu "×2").
// Số từ 2 chữ số (bonus nhiều thẻ cùng màu) thì chữ nhỏ lại cho vừa lòng thoi / tam giác.
const gem = (c, n, extra = '') => `<span class="gem ${c} ${extra} ${String(n ?? '').length > 1 ? 'two' : ''}" style="--g:${COLOR_INFO[c].hex};--t:${COLOR_INFO[c].text}" title="${COLOR_INFO[c].label}"><span class="gsh"></span><span class="gn">${n ?? ''}</span></span>`;
const TIER_NAME = { 1: 'I', 2: 'II', 3: 'III' };

const errText = (err) => String(err?.data ?? err?.message ?? err).replace(/^.*ConvexError:\s*/, '');

// page: null = bảng phủ trong văn phòng (như cũ); 'play' / 'watch' = trang Splendor riêng (route #splendor / #splendor-xem, src/splendorPage.js,
// không dựng cảnh 3D). Văn phòng tự chuyển cả tab sang trang riêng khi ván của mình bắt đầu hoặc khi chọn xem (công tắc nhớ, mặc định bật).
export function createSplendor({ client, token, me, table, lockWalk, teleport, page = null }) {
  // watching: đang mở bàn ở chế độ chỉ xem (bàn đầy). Khi đó active cũng true để main.js khoá đi lại / chặn vuốt má như đang chơi.
  const game = { active: false, near: false, doc: null, watching: false };
  // ---- Trang Splendor riêng (route) ----
  const ROUTE_KEY = 'spl-route-auto', BACK_KEY = 'spl-back';
  let routeAuto = (() => { try { return localStorage.getItem(ROUTE_KEY) !== 'off'; } catch { return true; } })();
  // Vừa bấm "Về văn phòng" từ trang riêng: lần nạp này không tự mở bảng / không tự chuyển lại (Space ở bàn thì mở như thường).
  let cameBack = !page && (() => { try { const v = sessionStorage.getItem(BACK_KEY) === '1'; sessionStorage.removeItem(BACK_KEY); return v; } catch { return false; } })();
  let routing = false;
  // Dải một dòng ở văn phòng trước khi chuyển (không chồng toast: chỉ một dải, thay chữ nếu đã có).
  function showStrip(text) {
    let el = document.querySelector('.spl-strip');
    if (!el) { el = document.createElement('div'); el.className = 'spl-strip'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = text;
  }
  // Chuyển cả tab sang trang Splendor riêng (tải lại trang ở hash mới: nhánh sớm trong main.js không dựng văn phòng).
  function goRoute(mode = 'play') {
    if (routing || page) return;
    routing = true;
    showStrip(mode === 'watch' ? '👀 Mở bàn Splendor để xem…' : '💎 Vào ván…');
    setTimeout(() => {
      try { history.replaceState(null, '', `${location.pathname}${location.search}#${mode === 'watch' ? 'splendor-xem' : 'splendor'}`); } catch { /* bỏ qua */ }
      location.reload();
    }, 350);
  }
  function goOffice() {
    try { sessionStorage.setItem(BACK_KEY, '1'); } catch { /* riêng tư */ }
    location.href = `${location.pathname}${location.search}`; // bỏ hash = điều hướng thật: dựng lại văn phòng
  }
  // ---- Âm thanh: nhạc nền / hành động, bật tắt + âm lượng riêng (nhớ trên máy; mặc định 100 % = to như trước) ----
  const VOL_KEY = { music: 'spl-vol-music', act: 'spl-vol-act' };
  const readVol = (k) => { try { const v = Number(localStorage.getItem(VOL_KEY[k])); return localStorage.getItem(VOL_KEY[k]) == null || !Number.isFinite(v) ? 100 : Math.max(0, Math.min(100, v)); } catch { return 100; } };
  const vol = { music: readVol('music'), act: readVol('act') };
  const sfxA = (name, ...a) => sfx.playVol(vol.act / 100, name, ...a); // tiếng hành động của Splendor đi qua âm lượng riêng
  music.setVolume('epic', vol.music / 100);
  let epicWanted = false; // đang muốn phát nhạc nền (xem vòng cập nhật)
  // Danh sách nhạc nền (src/splendorMusic.js, chunk riêng nạp lần đầu ván có nhạc): xáo bài, tự sang bài khác, nút ⏭. Nạp lỗi thì phát bài gốc 'epic'.
  let spm = null, spmLoad = null;
  function startMusic() {
    (spmLoad ||= import('./splendorMusic.js').then((m) => (spm = m), () => null)).then((m) => { if (!epicWanted) return; if (m) m.play(); else music.start('epic'); if (overlay) render(); });
  }
  function stopMusic() { if (spm) spm.stop(); else music.stop('epic'); } // chỉ dừng bài của Splendor (không tắt nhạc võ đài / máy hát)
  const trackName = () => (spm && music.enabled && game.doc?.status === 'playing' ? spm.current() : null);
  let lastCardClick = { id: null, t: 0 };
  let overlay = null, sel = { gems: [], card: null, deckTier: null }, discard = null, toast = '', lb = { top: [], recent: [] };
  // Bố cục điện thoại / bảng dọc của trang riêng (7.16): splendorPage.js đặt lớp trên <html> (spl-pp / spl-tp / spl-pl / spl-tl).
  // lay.b = khối người chơi gọn + đồng hồ cạnh kho đá (pp, tp, pl); lay.m = thẻ gọn không tranh (pp, pl). Bảng phủ văn phòng và ≥ 1280: không lớp nào.
  const lay = { b: false, m: false };
  const readLay = () => { const c = page ? document.documentElement.classList : null; lay.m = !!c && (c.contains('spl-pp') || c.contains('spl-pl')); lay.b = lay.m || (!!c && c.contains('spl-tp')); };
  let moreOpen = false, pressT = 0, pressAt = null, noClickUntil = 0; // menu ⋯ (bố cục gọn); chạm-giữ xem thẻ to
  // pin: id thẻ giữ CỦA MÌNH đang ghim bản to giữa màn (bố cục gọn: lá giữ chỉ ~21 px nên chạm một lần là xem to, chạm lá / bản to lần nữa để đóng).
  let pin = null, ntTimer = 0;
  // Thẻ giữ úp của người khác: server chỉ trả null, nhưng nước giữ ai cũng thấy (thẻ rời hàng mở / chồng cấp nào giảm) nên máy mình nhớ cấp
  // từng lá để vẽ I / II / III trên lưng (như chồng bài úp). email -> [cấp | null] theo thứ tự reserved; tải lại trang giữa ván thì lá cũ là null.
  const backTier = new Map();
  function trackBacks(prev, doc) {
    if (!doc || doc.status === 'lobby') { backTier.clear(); return; }
    if (prev?.status === 'playing') {
      for (const ev of detectBuys(prev, doc)) if (ev.fromReserved) { const a = backTier.get(ev.email); if (a?.length) { let i = a.indexOf(ev.tier); if (i < 0) i = a.indexOf(null); a.splice(Math.max(0, i), 1); } }
      for (const ev of detectReserves(prev, doc)) if (ev.ownId == null && ev.tier) { if (!backTier.has(ev.email)) backTier.set(ev.email, []); backTier.get(ev.email).push(ev.tier); }
    }
    for (const p of doc.players) {
      if (p.email === me.email) continue;
      const a = backTier.get(p.email) || [], n = p.reserved?.length ?? 0;
      while (a.length > n) a.shift();
      while (a.length < n) a.unshift(null);
      backTier.set(p.email, a);
    }
  }
  let getSub = null, getUntil = 0, labelDoc = null; // đăng ký splendor:get (xem syncGet) + tóm tắt nhãn
  client.onUpdate('splendor:leaderboard', { token }, (data) => { lb = data || lb; if (overlay) render(); }); // bảng Elo trong sảnh (nhãn trên bàn không còn hiện Elo từ 30/10)
  const eloOf = (name) => lb.top.find((r) => r.name === name)?.elo;
  // Ván không ai đi nước nào quá ABANDON_MS (người chơi rớt mạng): người mới được mở bàn mới, người ở bàn được huỷ ván.
  const isAsked = (doc) => !!doc?.asking?.some((a) => a.email === me.email);
  const isAbandoned = (doc) => doc?.status === 'playing' && Date.now() - doc.updatedAt > ABANDON_MS;
  let wasGone = false, turnStart = 0, shownSec = null, tickSec = null; // shownSec: số giây đang ghi trên DOM; tickSec: giây đã kêu tích-tắc
  const turnSec = () => Math.max(0, Math.ceil((TURN_MS - (performance.now() - turnStart)) / 1000));
  // Vòng của đồng hồ: đang hiện số N thì thời gian thật đi từ N xuống N−1 trong giây tới, nên đặt đích là (N−1)/tổng rồi để
  // transition 1 s trôi tới đó — vòng khớp đúng thời gian thật thay vì chậm một giây.
  const timerP = (sec) => Math.max(0, sec - 1) / (TURN_MS / 1000);
  // Nhịp tim ở sảnh / lúc xem kết quả bằng setInterval (vẫn chạy khi tab ẩn, khác requestAnimationFrame), để chuyển sang
  // app khác rủ đồng nghiệp vào bàn không bị loại khỏi sảnh (STALE_MS). Server chỉ ghi khi lần trước đã cách ≥ HEARTBEAT_WRITE_MS.
  const heartTimer = setInterval(() => {
    const you = game.doc?.players[game.doc.youIndex];
    if (game.active && !game.watching && you && !you.left && (game.doc.status === 'lobby' || game.doc.status === 'over')) client.mutation('splendor:heartbeat', { token }).catch(() => {});
  }, 15000);

  // ---- Nhãn trên bàn ----
  const prompt = document.createElement('button');
  prompt.className = 'pong-prompt';
  const PROMPT = { join: '💎 Chơi Splendor <kbd>Space</kbd>', ask: '🙋 Xin vào chơi <kbd>Space</kbd>', wait: '⏳ Đã xin vào, chờ chủ bàn… <kbd>Esc</kbd> huỷ', watch: '👀 Bàn đầy · Xem <kbd>Space</kbd>' };
  let promptMode = 'join', promptMsgUntil = 0;
  const setPrompt = (mode) => { if (promptMode !== mode && performance.now() > promptMsgUntil) { promptMode = mode; prompt.innerHTML = PROMPT[mode]; } };
  const flashPrompt = (text) => { prompt.textContent = text; promptMode = ''; promptMsgUntil = performance.now() + 3000; };
  prompt.innerHTML = PROMPT.join;
  prompt.addEventListener('click', () => join());
  // Bọc thêm 1 lớp: CSS2DRenderer đặt vị trí bằng transform, còn hiệu ứng nhấp nháy của nút cũng dùng transform.
  const promptWrap = document.createElement('div');
  promptWrap.appendChild(prompt);
  const promptObj = new CSS2DObject(promptWrap);
  promptObj.position.set(0, 2.2, 0);
  promptObj.visible = false;
  table.add(promptObj);
  // Nhãn trên bàn CHỈ khi bàn có hoạt động (Bảng Game vòng 1): "💎 Chờ người chơi n/4" (sảnh có người) hoặc điểm ván đang chơi.
  // Bàn trống / ván xong: không nhãn. Không hiện Elo ở trạng thái nào (người đứng đầu tuần nằm ở Góc Vinh Danh, src/vinhdanh.js).
  // Dữ liệu từ đăng ký sẵn có: splendor:get (đứng gần / đang chơi) hoặc tóm tắt splendor:label; không thêm đọc Convex.
  const board = document.createElement('div');
  board.className = 'pong-board';
  const boardObj = new CSS2DObject(board);
  boardObj.position.set(0, 1.75, 0);
  boardObj.visible = false;
  table.add(boardObj);
  let boardHtml = '';
  function renderBoardLabel() {
    const d = game.doc || labelDoc, ps = (d?.players || []).filter((p) => !p.left);
    let html = '';
    if (d?.status === 'lobby' && ps.length) html = `💎 Chờ người chơi ${ps.length}/4: ${ps.map((p) => esc(p.name)).join(', ')}`;
    else if (d?.status === 'playing') html = game.doc ? `💎 Splendor · lượt <b>${esc(d.players[d.turn]?.name)}</b> · ${ps.map((p) => `${esc(p.name)} ${p.points}`).join(' · ')}` : `💎 Splendor · ${ps.map((p) => `${esc(p.name)} ${p.points}`).join(' · ')}`;
    if (html === boardHtml) return;
    boardHtml = html; boardObj.visible = !!html;
    if (html) board.innerHTML = html;
    board.classList.toggle('live', d?.status === 'playing');
  }

  // Người ngoài bàn tới gần: 'join' (vào ghế), 'ask' (xin vào ván đang chơi với bot), 'watch' (bàn đầy, chỉ xem).
  function seatMode() {
    const doc = game.doc;
    // Chưa có bàn, ván bỏ dở, hoặc mình vẫn có ghế (đã bấm rời giữa ván): vào (lại) được.
    if (!doc || isAbandoned(doc) || doc.youIndex >= 0) return 'join';
    if (doc.status === 'playing') return doc.players.some((p) => p.bot) ? 'ask' : 'watch';
    // Sảnh / ván xong: chỉ người thật còn ở bàn (lastSeen < STALE_MS như server lọc) chiếm ghế, bot thì nhường ghế.
    const seated = doc.players.filter((p) => !p.bot && !p.left && Date.now() - p.lastSeen < STALE_MS).length;
    return seated < 4 ? 'join' : 'watch';
  }
  // Chỉ xem: mở bảng từ query splendor:get sẵn có (mọi tab đều đang theo dõi), không gọi gì lên server, không ngồi ghế.
  function watch() {
    if (!page && routeAuto) return goRoute('watch'); // chọn xem: sang trang riêng ở chế độ xem
    game.watchStopped = false;
    game.active = game.watching = true;
    lockWalk(true);
    openOverlay();
  }
  // Trang riêng chế độ xem: đã bấm "Thôi xem" thì không tự mở lại bảng ở lần splendor:get kế tiếp; bấm "👀 Xem bàn" mới mở.
  function stopWatching() {
    if (page === 'watch') game.watchStopped = true;
    game.active = game.watching = false;
    lockWalk(false);
    closeOverlay();
  }
  async function join() {
    if (game.active || !me || game.requested) return;
    if (seatMode() === 'watch') return watch();
    let res;
    try { res = await client.mutation('splendor:join', { token }); } catch (err) {
      flashPrompt(errText(err));
      return;
    }
    // Bàn đang chơi với bot: mới chỉ xin vào, chờ chủ bàn trả lời (xem onUpdate).
    if (res === 'requested') { game.requested = true; setPrompt('wait'); return; }
    cameBack = false;
    if (!page && routeAuto && game.doc?.status === 'playing' && game.doc.youIndex >= 0) return goRoute('play'); // ngồi lại ván đang chơi: sang trang riêng
    game.active = true;
    lockWalk(true);
    openOverlay();
    seatMe();
  }
  // Rời bàn giữa ván (Esc, nút Rời bàn, "Về chỗ") phải xác nhận lần hai: bấm nhầm / chạm trackpad ngoài bảng không làm mất ván.
  // Trả false khi mới hỏi xác nhận (main.js dựa vào đó để không đi tiếp). force: rời luôn (đăng xuất, bấm "Rời bàn" ở thanh hỏi).
  let confirmLeave = false, confirmTimer = 0, confirmAt = 0;
  function askLeave(on) {
    clearTimeout(confirmTimer);
    confirmLeave = on;
    if (on) { confirmAt = performance.now(); confirmTimer = setTimeout(() => askLeave(false), 6000); }
    render();
  }
  async function leave({ force = false } = {}) {
    if (!game.active) return;
    if (game.watching) return stopWatching();
    if (!force && game.doc?.status === 'playing' && game.doc.youIndex >= 0) {
      if (!confirmLeave) { askLeave(true); return false; }
      if (performance.now() - confirmAt < 500) return false; // bấm đúp: lần hai ngay sau lần hỏi không tính là xác nhận
    }
    clearTimeout(confirmTimer);
    confirmLeave = false;
    game.active = false;
    lockWalk(false);
    closeOverlay();
    await client.mutation('splendor:leave', { token }).catch(() => {});
  }
  // Đứng vào ghế của mình quanh bàn.
  function seatMe() {
    const i = game.doc?.youIndex ?? 0;
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const w = table.localToWorld(new THREE.Vector3(Math.sin(a) * 2.1, 0, Math.cos(a) * 2.1));
    const c = table.getWorldPosition(new THREE.Vector3());
    teleport(w.x, w.z, Math.atan2(c.x - w.x, c.z - w.z));
  }

  function onDoc(doc) {
    const wasIn = game.doc?.youIndex >= 0;
    const prev = game.doc;
    game.doc = doc;
    // Có ghế và chưa bấm rời (rời giữa ván chỉ đánh dấu left: không tự mở lại bảng nữa, Space để vào lại).
    // Hết ván, người đầu tiên chọn Có đã đưa bàn về sảnh: mình chưa trả lời thì vẫn ở lại xem kết quả + câu hỏi.
    const inGame = !!doc && ((doc.youIndex >= 0 && !doc.players[doc.youIndex]?.left) || isAsked(doc));
    // Người xem: bàn bị xoá thì thôi xem (dòng dưới đóng bảng); nếu chính mình đã có ghế thì thành người chơi.
    if (game.watching && (!doc || inGame)) game.watching = false;
    if (game.active && !inGame && !game.watching) { game.active = false; lockWalk(false); closeOverlay(); }
    // Ván của mình đang chơi (vừa bắt đầu, hoặc tải lại văn phòng giữa ván): chuyển cả tab sang trang Splendor riêng (công tắc bật).
    // Vừa bấm "Về văn phòng" thì thôi (cameBack), Space ở bàn để mở lại. Bàn về sảnh / ván mới / không còn bàn thì xoá cờ: ván kế tiếp lại tự chuyển.
    if (cameBack && (!doc || doc.status === 'lobby')) cameBack = false;
    if (!page && routeAuto && !cameBack && inGame && doc.status === 'playing' && !game.watching) { goRoute('play'); return; }
    // Tải lại trang giữa ván: tự ngồi lại bàn thay vì bị kẹt ngoài.
    if (!game.active && inGame && !cameBack && !routing) { game.active = true; lockWalk(true); openOverlay(); }
    // Trang riêng chế độ xem: có bàn là mở bảng xem (không ngồi ghế).
    if (page === 'watch' && doc && !game.active && !inGame && !game.watchStopped) { game.active = game.watching = true; openOverlay(); }
    // Chỉ dời nhân vật về ghế khi mới vào hoặc ghế đổi (đầu ván xáo chỗ), không phải mỗi lần bot đi một nước.
    if (game.active && inGame && doc.youIndex >= 0 && (!wasIn || prev?.youIndex !== doc.youIndex || prev?.status !== doc.status)) seatMe();
    if (game.requested) {
      if (inGame) game.requested = false;
      else if (!doc) game.requested = false;
      else if (!doc?.requests?.some((r) => r.email === me.email)) { game.requested = false; flashPrompt('Chủ bàn chưa nhận, thử lại sau nhé'); }
    }
    if (doc && doc.pending?.type === 'discard' && doc.youIndex === doc.turn && !discard) discard = { w: 0, b: 0, g: 0, r: 0, k: 0, gold: 0 };
    if (!doc?.pending) discard = null;
    sel = { gems: [], card: null, deckTier: null };
    if (doc?.turn !== prev?.turn || doc?.status !== 'playing') pin = null; // sang lượt mới: bỏ bản to đang ghim (khỏi che bàn khi tới lượt mình)
    trackBacks(prev, doc);
    // Nước giữ / mua thẻ (so doc cũ / mới): lấy vị trí ô nguồn trên bàn CŨ trước khi vẽ lại, vẽ xong mới bay tới khung người đi.
    const moves = detectMoves(prev, doc);
    const moveFrom = moves ? prepMoves(prev, doc, moves) : null;
    render();
    renderBoardLabel();
    if (moveFrom) playMoves(prev, doc, moves, moveFrom);
    // Đá bay theo nhịp của nước đi: lấy đá từng viên 0,1 s + 0,22 s / viên; giữ / mua trong khung 0,3–1,2 s; trả đá thừa giữ kiểu cũ.
    const tokTiming = (email) => { const ev = moves?.find((m) => m.email === email); return !ev ? null : ev.type === 'take' ? { at: FX.takeIn, step: FX.takeStep, each: FX.takeFly } : { at: FX.tokIn, dur: FX.tokOut - FX.tokIn }; };
    if (prev && doc && prev.status === 'playing' && doc.status !== 'lobby') animateTokens(prev, doc, tokTiming);
    playSounds(prev, doc, moves && !calmMotion());
    if (doc?.status !== 'playing' && confirmLeave) { clearTimeout(confirmTimer); confirmLeave = false; } // ván xong / về sảnh: thôi hỏi rời
    // Hết ván / về sảnh / bị cho rời lúc tab ẩn (update() theo rAF không chạy): dừng nhạc ngay tại đây.
    if (doc?.status !== 'playing') stopMusic();
    // Đồng hồ lượt: turnAt (giờ server) đổi = lượt mới bắt đầu ngay lúc này; mới tải trang thì trừ phần đã trôi theo giờ máy.
    if (doc?.status === 'playing' && doc.turnAt != null && doc.turnAt !== prev?.turnAt) {
      turnStart = performance.now() - (prev ? 0 : Math.min(TURN_MS, Math.max(0, Date.now() - doc.turnAt)));
      shownSec = null;
    }
  }

  // ---- Âm thanh: suy ra hành động từ chênh lệch giữa hai bản doc (người chơi và người xem đều nghe) ----
  const isMyTurn = (d) => d?.status === 'playing' && d.youIndex >= 0 && d.turn === d.youIndex && !d.players[d.youIndex]?.left;
  const tokenCount = (t) => Object.values(t).reduce((a, n) => a + n, 0);
  // animated: nước giữ / mua / lấy đá đang có animation -> tiếng hành động do playMoves đặt theo mốc (nhấc, chạm ô, từng viên đá);
  // tab ẩn / giảm chuyển động thì phát ngay như cũ (tiếng báo cho người đang ở tab khác).
  function playSounds(prev, doc, animated = false) {
    if (!isMyTurn(doc)) turnAlert(false);
    if (!game.active || !prev || !doc) return;
    if (doc.status === 'lobby') { if (prev.status === 'lobby' && doc.players.length > prev.players.length) sfxA('join'); return; }
    if (prev.status === 'lobby' && doc.status === 'playing') sfxA('start');
    else if (prev.status === 'playing') {
      const before = prev.players[prev.turn], after = doc.players.find((p) => p.email === before?.email);
      if (before && after && !animated) {
        if (after.cards.length > before.cards.length) sfxA('buy');
        else if (after.reserved.length > before.reserved.length) sfxA('reserve');
        else if (tokenCount(after.tokens) > tokenCount(before.tokens)) sfxA('gems', tokenCount(after.tokens) - tokenCount(before.tokens));
        if (after.nobles.length > before.nobles.length) sfxA('noble');
      }
      if (doc.status === 'over') setTimeout(() => sfxA(doc.winner === me.name ? 'win' : 'end'), animated ? FX.fly + 200 : 400);
    }
    // Tới lượt mình (kể cả nước đầu ván): "ding-dong" sau tiếng hành động của người trước; tab đang ẩn thì đổi tiêu đề tab.
    if (isMyTurn(doc) && !isMyTurn(prev)) { setTimeout(() => sfxA('turn'), animated ? FX.fly + 300 : 450); turnAlert(true); }
  }
  // Tab ẩn mà tới lượt: tiêu đề tab đổi thành "🔔 Tới lượt bạn", nhắc tiếng lần nữa sau 30 s nếu vẫn chưa quay lại.
  let titleBase = null, remindTimer = null;
  function turnAlert(on) {
    clearTimeout(remindTimer);
    if (on && document.hidden) {
      if (titleBase == null) titleBase = document.title;
      document.title = '🔔 Tới lượt bạn · Splendor';
      remindTimer = setTimeout(() => { if (document.hidden && isMyTurn(game.doc)) sfxA('turn'); }, 30_000);
    } else if (titleBase != null) { document.title = titleBase; titleBase = null; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) turnAlert(false); });

  // ---- Nước giữ / mua thẻ / lấy đá: thẻ, đá bay tới khung người đi + khung nháy viền (src/splendorDiff.js suy ra nước đi từ 2 doc) ----
  // KHÔNG có dòng báo / toast / chữ "+n" (rối, chưa ẩn kịp); quý tộc ghé giữ như cũ (tiếng + nhật ký).
  // Lấy đá: từng viên bay từ ngân hàng sang túi (0,1 s + 0,22 s / viên, bay 0,8 s), số ngân hàng giảm khi viên rời, ô đá nảy khi tới,
  // khung nháy 1,3–2,3 s. Trả đá thừa (> 10) giữ kiểu token bay cũ.
  // Nhịp chung ANIM_MS = 3 s, mọi mốc tính theo tỉ lệ nên đổi một chỗ: nhấc thẻ 0–0,3 s; bay 0,3–0,9 s; lật / vào ô
  // 0,9–1,25 s; đá bay 0,3–1,2 s; khung nháy 1,2–2,3 s; thẻ mới vào hàng mở 1,25–1,7 s; hết hiệu ứng ở 3,0 s.
  // Giữ: thẻ hàng mở hiện MẶT khi bay rồi lật úp lúc đáp vào ô Giữ (của mình thì giữ mặt); từ chồng: lá úp. Luật ẩn thẻ giữ không đổi.
  // Mua: thẻ bay MẶT NGỬA vào ô thưởng (bonus) đúng màu của người mua rồi tan vào đó; mua thẻ đang giữ: lá úp lật mặt ở ô Giữ rồi bay.
  // Đá trả về ngân hàng đã có animateTokens.
  // Lớp bay gắn vào body, pointer-events: none, chỉ transform / opacity; xong là gỡ. Nước mới tới khi nước cũ đang bay: bỏ nước cũ.
  // Tab ẩn hoặc prefers-reduced-motion: không bay, chỉ khung nháy.
  const ANIM_MS = 3000;
  const at = (sec) => Math.round((ANIM_MS * sec) / 3); // mốc theo thang 3 s của storyboard
  const FX = { lift: at(0.3), arrive: at(0.9), fly: at(1.25), tokIn: at(0.3), tokOut: at(1.2), flashIn: at(1.2), flashOut: at(2.3), freshIn: at(1.25), freshOut: at(1.7), end: ANIM_MS,
    takeIn: at(0.1), takeStep: at(0.22), takeFly: at(0.8), takeFlashIn: at(1.3) }; // lấy đá: viên đầu rời ngân hàng ở 0,1 s, mỗi viên sau cách 0,22 s, bay 0,8 s
  const FLY_MS = FX.fly;
  const incoming = new Map(); // email -> hạn: lá giữ mới nhất trong khung người đó ẩn tới khi thẻ bay tới nơi
  const flashWin = new Map(); // email -> [bắt đầu, hết] khung nháy theo loại nước (lấy đá 1,3–2,3 s, giữ / mua 1,2–2,3 s)
  const resFlash = new Map(); // email -> mốc bắt đầu nước đi (khung nháy; vẽ lại giữa chừng thì animation-delay âm nối tiếp, không phát lại)
  const freshCard = new Map(); // id thẻ vừa bổ sung vào hàng mở -> mốc bắt đầu nước đi (hiện nhẹ ở 1,25–1,7 s)
  // Biến CSS cho hiệu ứng theo mốc (đã trôi bao lâu kể từ đầu nước đi): --fx-at = trễ còn lại (âm nếu đang giữa chừng), --fx-d = thời lượng.
  const fxVars = (t0, from, to) => `--fx-at:${Math.round(from - (performance.now() - t0))}ms;--fx-d:${to - from}ms`;
  const fxLive = (m, key) => { const t0 = m.get(key); return t0 != null && performance.now() - t0 < FX.end ? t0 : null; };
  let flights = [], fxTimers = [];
  const calmMotion = () => document.hidden || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function detectMoves(prev, doc) {
    if (!overlay) return null;
    const moves = [...detectReserves(prev, doc).map((ev) => ({ ...ev, type: 'reserve' })), ...detectBuys(prev, doc), ...detectTakes(prev, doc)];
    return moves.length ? moves : null;
  }
  // Trước khi vẽ lại: lấy vị trí ô nguồn trên bàn CŨ, đặt hạn ẩn / nháy / thẻ mới để render() vẽ đúng.
  function prepMoves(prev, doc, moves) {
    for (const f of [...flights]) endFlight(f, false); // nước cũ còn đang bay: bỏ, không chồng chéo
    fxTimers.forEach(clearTimeout); fxTimers = [];
    const now = performance.now(), calm = calmMotion();
    const base = overlay.querySelector('.spl-board .tier .card')?.getBoundingClientRect(); // cỡ thẻ trên bàn: clone bay luôn dựng cỡ này
    const panels = overlay.querySelectorAll('.spl-player');
    return moves.map((ev) => {
      resFlash.set(ev.email, now);
      flashWin.set(ev.email, ev.type === 'take' ? [FX.takeFlashIn, FX.flashOut] : [FX.flashIn, FX.flashOut]);
      if (calm || ev.type === 'take') return null; // lấy đá: không có thẻ bay, đá bay do animateTokens
      const fromMarket = ev.type === 'buy' ? !ev.fromReserved : !ev.fromDeck;
      if (ev.tier && fromMarket) for (const id of doc.market[ev.tier] || []) if (!(prev.market[ev.tier] || []).includes(id)) freshCard.set(id, now);
      let el;
      if (ev.type === 'reserve') {
        incoming.set(ev.email, now + FLY_MS + 600);
        el = overlay.querySelector(ev.fromDeck ? `.spl-board [data-deck="${ev.tier}"]` : `.spl-board .tier .card[data-card="${ev.cardId}"]`);
      } else if (fromMarket) el = overlay.querySelector(`.spl-board .tier .card[data-card="${ev.cardId}"]`);
      else {
        const pi = prev.players.findIndex((p) => p.email === ev.email);
        el = panels[pi]?.querySelectorAll('.spl-res-cards .card')[ev.resSlot];
      }
      const r = el?.getBoundingClientRect();
      return r && r.width ? { r, base: base && base.width ? base : r } : null;
    });
  }
  function playMoves(prev, doc, moves, from) {
    if (!overlay) return;
    const panels = overlay.querySelectorAll('.spl-player');
    moves.forEach((ev, k) => {
      const isMe = ev.index === doc.youIndex;
      if (ev.type === 'take') { if (!calmMotion()) { takeFx(prev, doc, ev); takeSounds(ev); } return; }
      if (!calmMotion()) moveSounds(ev, k * 250);
      const panel = panels[ev.index];
      const src = from[k];
      if (!src || !panel) { incoming.delete(ev.email); revealIncoming(ev.email); return; }
      const delay = k * 250;
      if (ev.type === 'reserve') {
        const dst = (panel.querySelector('.spl-res-cards .card:last-child') || panel).getBoundingClientRect();
        flyCard(ev, src, dst, { faceId: ev.fromDeck ? null : ev.cardId, endBack: !ev.fromDeck && !isMe, delay });
      } else {
        // Ô thưởng đúng màu trong dòng Bonus (thẻ đã mua cộng vào đây); không có thì cả khung.
        const gemEl = panel.querySelector(`.gem.bonus.${ev.bonus}`);
        const dst = (gemEl || panel).getBoundingClientRect();
        flyCard(ev, src, dst, { faceId: ev.cardId, startBack: ev.fromReserved && !isMe, fade: true, delay, onLand: () => popBonus(ev) });
      }
    });
  }
  // Clone thẻ dựng ở cỡ thẻ trên bàn (base), đặt tâm trùng ô nguồn; scale theo tỉ lệ ô nguồn / ô đích (lá Giữ nhỏ, ô thưởng nhỏ hơn nữa).
  function flyCard(ev, src, to, { faceId = null, endBack = false, startBack = false, fade = false, delay = 0, onLand = null }) {
    const { r: from, base } = src;
    const W = base.width, H = base.height;
    const cx = from.left + from.width / 2, cy = from.top + from.height / 2;
    const el = document.createElement('div');
    el.className = 'spl-flycard';
    el.style.cssText = `left:${cx - W / 2}px;top:${cy - H / 2}px;width:${W}px;height:${H}px`;
    const face = faceId != null ? cardHTML(faceId) : '<div class="card back"></div>';
    const twoSided = faceId != null && (endBack || startBack);
    el.innerHTML = `<div class="spl-fc">${face}</div>${twoSided ? '<div class="spl-fc spl-fc-back"><div class="card back"></div></div>' : ''}`;
    el.querySelector('.card')?.classList.remove('on', 'sel', 'can', 'spl-fresh');
    document.body.appendChild(el);
    const dx = to.left + to.width / 2 - cx, dy = to.top + to.height / 2 - cy;
    const s0 = from.width / W, s1 = Math.max(0.12, Math.min(1, to.width / W));
    const P = 'perspective(900px) ';
    const ry0 = startBack ? 180 : 0, ry1 = endBack ? 180 : 0;
    const lift = Math.max(s0 * 1.18, startBack ? 0.75 : 0); // lá Giữ nhỏ: nhấc lên to hơn để kịp đọc mặt thẻ
    // Nhấc (0 → lift: lá úp lật mặt ngay lúc nhấc) → bay tới ô đích (→ arrive) → lật úp / tan vào ô (→ fly).
    const anim = el.animate([
      { transform: `${P}translate(0,0) scale(${s0}) rotateY(${ry0}deg)`, opacity: 1, easing: 'ease-out' },
      { transform: `${P}translate(0,-18px) scale(${lift}) rotateY(0deg)`, opacity: 1, offset: FX.lift / FLY_MS, easing: 'ease-in-out' },
      { transform: `${P}translate(${dx}px,${dy}px) scale(${s1 * 1.15}) rotateY(0deg)`, opacity: 1, offset: FX.arrive / FLY_MS, easing: 'ease-out' },
      { transform: `${P}translate(${dx}px,${dy}px) scale(${s1}) rotateY(${ry1}deg)`, opacity: fade ? 0 : 1 },
    ], { duration: FLY_MS, delay, fill: 'forwards' });
    // Đổi mặt bằng opacity đúng lúc thẻ quay ngang 90° (không dùng backface-visibility / preserve-3d: lớp có filter làm phẳng 3D).
    if (twoSided) {
      const mid = startBack ? FX.lift / 2 / FLY_MS : (FX.arrive + (FLY_MS - FX.arrive) / 2) / FLY_MS;
      const swap = (a0, a1) => [{ opacity: a0, offset: 0 }, { opacity: a0, offset: mid }, { opacity: a1, offset: Math.min(1, mid + 0.005) }, { opacity: a1, offset: 1 }];
      const [faceEl, backEl] = el.querySelectorAll('.spl-fc');
      const t = { duration: FLY_MS, delay, fill: 'both' };
      faceEl.animate(swap(startBack ? 0 : 1, startBack ? 1 : 0), t);
      backEl.animate(swap(startBack ? 1 : 0, startBack ? 0 : 1), t);
    }
    const f = { el, anim, email: ev.email, onLand };
    flights.push(f);
    anim.onfinish = () => endFlight(f, true);
  }
  function endFlight(f, landed) {
    f.anim.onfinish = null;
    f.anim.cancel();
    f.el.remove();
    flights = flights.filter((x) => x !== f);
    if (landed) f.onLand?.();
    if (!flights.some((x) => x.email === f.email)) { incoming.delete(f.email); revealIncoming(f.email, landed); }
  }
  const panelOf = (email) => { const i = game.doc?.players.findIndex((p) => p.email === email) ?? -1; return i >= 0 ? overlay?.querySelectorAll('.spl-player')[i] : null; };
  // Hiện lại lá giữ mới nhất đang ẩn chờ thẻ bay tới (DOM hiện tại; bảng vẽ lại sau đó không còn ẩn vì đã xoá hạn).
  function revealIncoming(email, landed = false) {
    const card = panelOf(email)?.querySelector('.spl-res-cards .card.spl-incoming');
    if (!card) return;
    card.classList.remove('spl-incoming');
    if (landed) card.classList.add('spl-landed');
  }
  // Lấy đá: số ở ngân hàng giảm đúng lúc từng viên rời (bảng mới đã ghi số cuối, nên tạm ghi lại số cũ rồi đếm xuống);
  // ô đá trong túi người lấy nảy khi viên cuối của màu đó tới. Bảng vẽ lại giữa chừng thì hiện luôn số cuối (không sai lệch).
  function takeFx(prev, doc, ev) {
    let i = 0;
    for (const [c, n] of ev.gems) {
      const numEl = overlay.querySelector(`.bank[data-gem="${c}"] .gn`);
      let left = prev.bank[c];
      if (numEl && left != null) numEl.textContent = left;
      for (let j = 0; j < n; j++, i++) {
        const t = FX.takeIn + i * FX.takeStep;
        fxTimers.push(setTimeout(() => { if (numEl?.isConnected) numEl.textContent = --left; }, t));
        if (j === n - 1) fxTimers.push(setTimeout(() => panelOf(ev.email)?.querySelector(`.pocket .gem.${c}`)?.classList.add('spl-landed'), t + FX.takeFly));
      }
    }
  }
  // Tiếng theo mốc animation: nhấc thẻ lúc bắt đầu, chạm ô (giữ / mua) lúc thẻ tới nơi, quý tộc sau khi thẻ vào ô.
  function moveSounds(ev, delay) {
    const at = (ms, fn) => fxTimers.push(setTimeout(fn, delay + ms));
    at(0, () => sfxA('lift'));
    at(FX.arrive, () => sfxA(ev.type === 'buy' ? 'buy' : 'reserve'));
    if (ev.type === 'buy' && ev.nobles) at(FX.fly, () => sfxA('noble'));
  }
  // Lấy đá: một tiếng "keng" mỗi viên lúc chạm kho (cùng lịch với viên bay).
  function takeSounds(ev) {
    let i = 0;
    for (const [, n] of ev.gems) for (let j = 0; j < n; j++, i++) { const k = i; fxTimers.push(setTimeout(() => sfxA('gem1', k), FX.takeIn + k * FX.takeStep + FX.takeFly)); }
  }
  function popBonus(ev) { panelOf(ev.email)?.querySelector(`.gem.bonus.${ev.bonus}`)?.classList.add('spl-landed'); }
  function clearMoveFx() { for (const f of [...flights]) endFlight(f, false); fxTimers.forEach(clearTimeout); fxTimers = []; incoming.clear(); resFlash.clear(); flashWin.clear(); freshCard.clear(); }

  // Coin bay từ ngân hàng vào túi người lấy, hoặc từ túi về ngân hàng khi mua thẻ (tab ẩn / giảm chuyển động: không bay).
  // timing(email) -> { at, dur } (giữ / mua: đá bay trong khung 0,3–1,2 s, nhiều viên so le trong 30 % đầu khung) hoặc
  // { at, step, each } (lấy đá: từng viên cách step, mỗi viên bay each) hoặc null (kiểu cũ 650 ms, so le 90 ms).
  function animateTokens(prev, doc, timing = null) {
    if (!overlay || calmMotion()) return;
    const bankRect = (c) => overlay.querySelector(`[data-gem="${c}"] .gem`)?.getBoundingClientRect();
    doc.players.forEach((p, i) => {
      const before = prev.players.find((q) => q.email === p.email);
      if (!before) return;
      const panel = overlay.querySelectorAll('.spl-player')[i];
      const pocket = panel?.querySelector('.pocket')?.getBoundingClientRect();
      if (!pocket) return;
      const n = [...COLORS, 'gold'].reduce((a, c) => a + Math.abs(p.tokens[c] - before.tokens[c]), 0);
      const tm = timing?.(p.email);
      const step = !tm ? 90 : tm.step ?? Math.min(90, n > 1 ? (tm.dur * 0.3) / (n - 1) : 0);
      const dur = !tm ? 650 : tm.each ?? tm.dur - step * Math.max(0, n - 1);
      let delay = tm ? tm.at : 0;
      for (const c of [...COLORS, 'gold']) {
        const d = p.tokens[c] - before.tokens[c];
        for (let k = 0; k < Math.abs(d); k++) {
          const from = d > 0 ? bankRect(c) : pocket, to = d > 0 ? pocket : bankRect(c);
          if (from && to) flyGem(c, from, to, delay, dur);
          delay += step;
        }
      }
    });
  }
  function flyGem(c, from, to, delay, duration = 650) {
    const el = document.createElement('span');
    el.className = `gem ${c} fly`;
    el.innerHTML = '<span class="gsh"></span>';
    el.style.cssText = `--g:${COLOR_INFO[c].hex};--t:${COLOR_INFO[c].text};left:${from.left + from.width / 2 - 16}px;top:${from.top + from.height / 2 - 16}px;opacity:0`; // ẩn trong lúc chờ tới lượt bay (animation đặt opacity khi chạy)
    document.body.appendChild(el);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
    el.animate([
      { transform: 'translate(0,0) scale(1.1)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(1.25)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.6)`, opacity: 0.2 },
    ], { duration, delay, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'forwards' }).onfinish = () => el.remove();
  }

  // ---- Overlay ----
  function openOverlay() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.className = 'spl panel';
    document.body.appendChild(overlay);
    overlay.addEventListener('click', onClick);
    overlay.addEventListener('input', onVol);
    overlay.addEventListener('mouseover', onHover);
    overlay.addEventListener('mouseleave', () => { if (!preview?.classList.contains('pin')) hidePreview(); });
    // Cảm ứng (trang riêng): chạm giữ 0,45 s vào thẻ mặt ngửa = xem bản to giữa màn (thay cho rê chuột); nhả tay là tắt, không tính là bấm.
    if (page) {
      // Menu ⋯ đang mở: chạm ngoài đầu bảng chỉ đóng menu, không xuyên xuống bàn (như ngăn kéo chat).
      if (!openOverlay.menuGuard) {
        openOverlay.menuGuard = true;
        document.addEventListener('click', (e) => { if (!moreOpen || !overlay || e.target.closest?.('.spl-head')) return; e.stopImmediatePropagation(); e.preventDefault(); moreOpen = false; render(); }, true);
      }
      overlay.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') return;
        const el = e.target.closest?.('[data-card]');
        if (!el || el.classList.contains('back')) return;
        clearTimeout(pressT); pressAt = { x: e.clientX, y: e.clientY };
        pressT = setTimeout(() => { pressAt = null; showBig(+el.dataset.card); }, 450);
      });
      const endPress = (e) => { clearTimeout(pressT); pressAt = null; if (preview?.classList.contains('big') && !preview.classList.contains('pin')) { hidePreview(); noClickUntil = performance.now() + 450; e?.preventDefault?.(); } };
      overlay.addEventListener('pointerup', endPress); overlay.addEventListener('pointercancel', endPress);
      overlay.addEventListener('pointermove', (e) => { if (pressAt && Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 10) { clearTimeout(pressT); pressAt = null; } });
      overlay.addEventListener('click', (e) => { if (performance.now() < noClickUntil) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
      overlay.addEventListener('contextmenu', (e) => { if (e.target.closest?.('[data-card]')) e.preventDefault(); });
    }
    render();
  }
  // Kéo thanh âm lượng: áp ngay (nhạc: chỉ bài của Splendor; hành động: tiếng Splendor sau đó), nhớ trên máy.
  function onVol(e) {
    const k = e.target?.dataset?.vol;
    if (!k) return;
    vol[k] = Math.max(0, Math.min(100, Number(e.target.value) || 0));
    try { localStorage.setItem(VOL_KEY[k], String(vol[k])); } catch { /* riêng tư */ }
    if (k === 'music') applyMusicVol();
    else if (e.type === 'input') { clearTimeout(onVol.t); onVol.t = setTimeout(() => sfxA('gem1', 2), 120); } // nghe thử mức mới
  }
  const ourTrack = () => (music.track === 'epic' || trackName() ? music.track : null);
  function applyMusicVol() { music.setVolume('epic', vol.music / 100); const t = ourTrack(); if (t) music.setVolume(t, vol.music / 100); }
  function closeOverlay() { hidePreview(); overlay?.remove(); overlay = null; epicWanted = false; stopMusic(); clearTimeout(confirmTimer); confirmLeave = false; seenSeats = null; seenMe = false; couldStart = false; rmConfirm = null; glowUntil = 0; enterUntil.clear(); clearMoveFx(); }

  // Rê chuột lên thẻ giữ (mặt ngửa, tức thẻ của mình): hiện bản to cùng bố cục thẻ trên bàn, đặt ở vùng bàn ngay trái cột token
  // (hoặc trái cột hành động ở màn rộng; không đè khung người chơi / cột token / nút), canh theo hàng thẻ đang rê và kẹp trong khung bàn / màn hình. Gắn vào body vì vẽ lại bàn thay innerHTML.
  let preview = null;
  function hidePreview() { preview?.remove(); preview = null; }
  function showBig(id, pinned = false) {
    hidePreview();
    preview = document.createElement('div');
    preview.className = `spl-preview big${pinned ? ' pin' : ''}`;
    preview.dataset.card = String(id);
    preview.innerHTML = cardHTML(id, { full: true });
    preview.firstElementChild.classList.remove('on', 'sel', 'can');
    document.body.appendChild(preview);
  }
  function onHover(e) {
    if (preview?.classList.contains('pin')) return; // bản to đang ghim (chạm lá giữ): rê / chạm chỗ khác không tắt, chỉ chạm lại mới đóng
    const el = e.target.closest?.('.spl-res .card[data-card]');
    if (!el) return hidePreview();
    if (preview?.dataset.card === el.dataset.card) return;
    hidePreview();
    preview = document.createElement('div');
    preview.className = 'spl-preview';
    preview.dataset.card = el.dataset.card;
    preview.innerHTML = cardHTML(+el.dataset.card, { full: true });
    preview.firstElementChild.classList.remove('on', 'sel', 'can');
    document.body.appendChild(preview);
    const { width: w, height: h } = preview.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    // Màn rộng: thanh hành động thành cột cạnh cột token (position static) thì đặt trái nó luôn, khỏi che nút Mua / Giữ
    const ac = overlay.querySelector('.spl-board > .spl-actcol');
    const edge = (ac && getComputedStyle(ac).position === 'static' ? ac : overlay.querySelector('.spl-board > .bankrow') || overlay.querySelector('.spl-side'))?.getBoundingClientRect();
    const left = Math.max(8, Math.min(edge ? edge.left : r.left, r.left) - 12 - w);
    const board = overlay.querySelector('.spl-board')?.getBoundingClientRect();
    const lo = Math.max(8, board ? board.top : 0), hi = Math.min(innerHeight, board ? board.bottom : innerHeight) - h;
    const top = Math.max(8, Math.min(Math.max(lo, r.top + r.height / 2 - h / 2), hi));
    preview.style.left = `${left}px`;
    preview.style.top = `${top}px`;
  }

  const canAfford = (p, card) => {
    let gold = 0;
    for (const c of COLORS) gold += Math.max(0, card.cost[c] - p.bonus[c] - p.tokens[c]);
    return gold <= p.tokens.gold;
  };
  // can: mình đủ token (tính cả bonus và vàng) để mua thẻ này -> viền xanh dương đậm làm gợi ý; thẻ khác không có khung.
  function cardHTML(id, { hidden = false, small = false, selectable = false, can = false, full = false, tier = null } = {}) {
    if (hidden || id == null) return `<div class="card back ${small ? 'small' : ''}"${tier ? ` data-tier="${tier}" title="Thẻ úp cấp ${TIER_NAME[tier]}"` : ''}>${tier ? `<i class="bk">${TIER_NAME[tier]}</i>` : ''}</div>`;
    const c = CARD_BY_ID[id];
    const cost = COLORS.filter((k) => c.cost[k]).map((k) => gem(k, c.cost[k])).join('');
    const f0 = small ? null : fxLive(freshCard, id); // thẻ vừa bổ sung vào hàng mở sau nước giữ / mua: hiện nhẹ ở 1,25–1,7 s
    // Thẻ gọn ở điện thoại (lay.m): không tranh, dải màu bonus (điểm + viên đá), giá chip nhỏ tối đa 2 hàng; vẫn là .card để chọn / bay như cũ.
    if (lay.m && !small && !full) return `<div class="card mob t${c.tier} c-${c.bonus} ${selectable ? 'sel' : ''} ${can ? 'can' : ''} ${sel.card === id ? 'on' : ''} ${f0 != null ? 'spl-fresh' : ''}" data-card="${id}" style="--g:${COLOR_INFO[c.bonus].hex}${f0 != null ? `;${fxVars(f0, FX.freshIn, FX.freshOut)}` : ''}">
      <div class="mt"><b class="pts">${c.points || ''}</b>${gem(c.bonus, '', 'ic')}</div><div class="mp">${cost}</div><i class="mk">${TIER_NAME[c.tier]}</i></div>`;
    return `<div class="card t${c.tier} c-${c.bonus} ${small ? 'small' : ''} ${selectable ? 'sel' : ''} ${can ? 'can' : ''} ${sel.card === id ? 'on' : ''} ${f0 != null ? 'spl-fresh' : ''}" data-card="${id}" style="--g:${COLOR_INFO[c.bonus].hex}${f0 != null ? `;${fxVars(f0, FX.freshIn, FX.freshOut)}` : ''}"${can ? ' title="Đủ token để mua"' : ''}>
      <div class="card-top"><b class="pts">${c.points || ''}</b><span class="card-bonus">${gem(c.bonus, '', 'ic')}</span></div>
      <div class="card-art">${cardArt(c.bonus, c.tier)}<span class="card-tier">${TIER_NAME[c.tier]}</span></div>
      <div class="card-cost">${cost}</div></div>`;
  }
  // Thẻ đang giữ nằm ngay trong khung người chơi: của mình hiện mặt (bấm để mua khi tới lượt); của người khác luôn là lá úp
  // (server cũng chỉ trả null cho thẻ giữ của người khác).
  // Lá giữ mới nhất của người vừa giữ ẩn (.spl-incoming) trong lúc thẻ đang bay tới, để không thấy hai lá cùng lúc.
  const reservedHTML = (p, mine, myTurn, canBuy) => {
    const wait = (incoming.get(p.email) ?? 0) > performance.now();
    return p.reserved.map((id, k) => {
      const h = mine ? cardHTML(id, { small: true, selectable: myTurn, can: canBuy(id) }) : cardHTML(null, { small: true, hidden: true, tier: backTier.get(p.email)?.[k] });
      return wait && k === p.reserved.length - 1 ? h.replace('class="card ', 'class="card spl-incoming ') : h;
    }).join('');
  };
  const tokensHTML = (t, withGold = true) => [...COLORS, ...(withGold ? ['gold'] : [])].filter((c) => t[c]).map((c) => gem(c, t[c])).join('') || '<span class="muted">—</span>';


  // Bảng kết quả: ván có người thật lấy hạng + Elo từ lịch sử (dòng mới nhất, xem); ván có bot không tính Elo.
  function resultRows(list, withBots) {
    const g = withBots ? { players: list.filter((p) => !p.left).map((p, i) => ({ ...p, place: i + 1, noElo: true })) } : lb.recent[0];
    const quitNames = new Set(list.filter((p) => p.left).map((p) => p.name)); // người rời giữa ván vẫn tính Elo (xếp cuối)
    return g ? g.players.map((p) => `<div class="spl-result ${p.place === 1 ? 'win' : ''}"><span>${p.place === 1 ? '🏆' : `#${p.place}`}</span><b>${esc(p.name)}</b><span>${p.points} điểm · ${p.cards} thẻ${quitNames.has(p.name) ? ' · rời bàn' : ''}</span>${p.noElo ? '<i class="muted">ván có bot · không tính Elo</i>' : `<i class="${p.eloAfter - p.eloBefore >= 0 ? 'up' : 'down'}">${p.eloAfter - p.eloBefore >= 0 ? '+' : ''}${p.eloAfter - p.eloBefore} Elo → ${p.eloAfter}</i>`}</div>`).join('') : '';
  }
  // Câu hỏi hết ván cho người thật còn ghế (hoặc đang chờ trả lời).
  const askHTML2 = (doc) => `<div class="spl-ask"><b>Chơi ván tiếp không?</b> <span class="muted">(tự tính là Không sau <b class="spl-ask-sec">${Math.max(0, Math.ceil(((doc.askUntil ?? 0) - Date.now()) / 1000))}</b> giây)</span>
    <button class="primary" data-again="1">Có (Space)</button><button class="ghost" data-again="0">Không</button></div>`;

  // ---- Sảnh chờ: lưới 4 ghế + nút chính + dòng trạng thái, cột phải 3 tab (xếp hạng / ván gần đây / luật) ----
  // Bảng vẽ lại cả khối mỗi lần doc đổi, nên trạng thái tạm (tab, nút "Gỡ bot?", ghế vừa vào, nút Bắt đầu vừa bật) giữ ngoài DOM.
  const LOBBY_TAB_KEY = 'spl-lobby-tab';
  let lobbyTab = (() => { try { return localStorage.getItem(LOBBY_TAB_KEY); } catch { return null; } })();
  let rmConfirm = null; // { email, until }: bấm "Gỡ" lần 1 thì 2 s sau mới gỡ được bằng lần bấm thứ 2
  // Mức bot khi chủ bàn bấm "+ Thêm bot": Khó (mặc định, bot biết chặn) hoặc Dễ (bot cũ, cho người mới). Nhớ lựa chọn trên máy.
  const BOT_LV_KEY = 'spl-bot-level';
  let botLevel = (() => { try { return localStorage.getItem(BOT_LV_KEY) === 'easy' ? 'easy' : 'hard'; } catch { return 'hard'; } })();
  const lvName = (lv) => (lv === 'hard' ? 'Khó' : 'Dễ');
  let seenSeats = null, seenMe = false, couldStart = false, glowUntil = 0, keyLockUntil = 0;
  const enterUntil = new Map(); // email -> hết hạn hiệu ứng mờ dần vào (vẽ lại trong lúc đó vẫn giữ class, không bị cắt mất)
  const myStats = () => lb.top.find((r) => r.name === me.name);
  function lobbyStatus(doc, you, isHost) {
    const notReady = doc.players.filter((p) => !p.ready);
    const needMore = doc.players.length < 2;
    const asking = (doc.asking || []).map((a) => esc(a.name)).join(', '); // còn người chưa trả lời "chơi tiếp"
    const canStart = !needMore && !notReady.length && !asking;
    const others = notReady.filter((p) => p !== you).map((p) => esc(p.name)).join(', ');
    if (!you.ready) return { btn: '<button class="primary spl-main" data-act="ready">✋ Sẵn sàng (Space)</button>', text: needMore && isHost ? 'Chờ bạn sẵn sàng · cần thêm 1 người: mời đồng nghiệp hoặc thêm bot' : 'Chờ bạn sẵn sàng', canStart: false };
    if (!isHost) return { btn: '<button class="ghost spl-main" data-act="ready" title="Bấm để huỷ sẵn sàng">✓ Đã sẵn sàng</button>', text: others ? `Chờ ${others} sẵn sàng` : asking ? `Chờ ${asking} trả lời chơi tiếp` : 'Chờ chủ bàn bắt đầu', canStart: false };
    const text = needMore ? 'Cần thêm 1 người: mời đồng nghiệp hoặc thêm bot' : others ? `Chờ ${others} sẵn sàng` : asking ? `Chờ ${asking} trả lời chơi tiếp` : 'Mọi người đã sẵn sàng';
    return { btn: `<button class="primary spl-main ${canStart && !couldStart ? 'spl-pulse' : ''}" data-act="start" ${canStart ? '' : 'disabled'}>▶ Bắt đầu${canStart ? ' (Space)' : ''}</button>`, text, canStart, unready: true };
  }
  function lobbyHTML(doc, you, isHost, watching) {
    const now = Date.now();
    if (rmConfirm && rmConfirm.until <= now) rmConfirm = null;
    // Ghế vừa có người vào thì mờ dần vào; lần đầu mình vào sảnh thì ghế mình sáng lên một chút.
    const emails = doc.players.map((p) => p.email);
    if (seenSeats) for (const e of emails) if (!seenSeats.includes(e)) enterUntil.set(e, now + 200);
    if (you && !seenMe) glowUntil = now + 400;
    seenSeats = emails; seenMe = !!you;
    const fresh = new Set(emails.filter((e) => (enterUntil.get(e) ?? 0) > now));
    const meNew = glowUntil > now;
    const seat = (p) => {
      const mine = p === you;
      const confirm = rmConfirm?.email === p.email;
      const chips = [p.email === doc.host ? '<em class="chip host">👑 Chủ bàn</em>' : '', p.bot ? `<em class="chip bot">🤖 Bot</em>${isHost && !watching ? `<button class="chip lv ${p.level === 'hard' ? 'hard' : 'easy'}" data-botlv="${esc(p.email)}" title="Bấm để đổi mức Dễ / Khó">${lvName(p.level)}</button>` : `<em class="chip lv ${p.level === 'hard' ? 'hard' : 'easy'}">${lvName(p.level)}</em>`}` : p.ready ? '<em class="chip ok">✓ Sẵn sàng</em>' : '<em class="chip wait">⏳ Chưa sẵn sàng</em>'].join('');
      return `<div class="spl-seat ${mine ? 'me' : ''} ${fresh.has(p.email) ? 'enter' : ''} ${mine && meNew ? 'glow' : ''}">
        <span class="spl-seat-av">${p.bot ? '🤖' : esc(p.name.slice(0, 2).toUpperCase())}</span>
        <div class="spl-seat-info"><div class="spl-seat-name"><b>${esc(p.bot ? p.name.replace(/^🤖\s*/u, '') : p.name)}</b>${mine ? ' <small>(bạn)</small>' : ''}${!p.bot && eloOf(p.name) ? `<small class="elo" title="Elo">${eloOf(p.name)}</small>` : ''}</div><div class="spl-seat-chips">${chips}</div></div>
        ${p.bot && isHost && !watching ? `<button class="spl-seat-rm ${confirm ? 'confirm' : ''}" data-rmbot="${esc(p.email)}">${confirm ? 'Gỡ bot?' : 'Gỡ'}</button>` : ''}
      </div>`;
    };
    const empty = Array.from({ length: Math.max(0, 4 - doc.players.length) }, () => `<div class="spl-seat empty">${isHost && !watching ? `<div class="spl-addbot"><button class="ghost" data-act="addBot">+ Thêm bot</button><div class="spl-lv" role="group" aria-label="Mức bot">${['easy', 'hard'].map((lv) => `<button class="${botLevel === lv ? 'on' : ''}" data-lv="${lv}" title="${lv === 'hard' ? 'Bot biết chặn đường, giữ thẻ bạn sắp mua' : 'Bot cũ, dễ thở cho người mới'}">${lvName(lv)}</button>`).join('')}</div></div>` : '<span class="muted">Đang chờ người…</span>'}</div>`).join('');
    const withBots = doc.players.some((p) => p.bot);
    const firstTime = !myStats()?.games;
    let action;
    if (watching || !you) action = '<p class="spl-lobby-status">👀 Đang xem · khi có ghế trống: Esc rồi Space để vào</p>';
    else {
      const st = lobbyStatus(doc, you, isHost);
      couldStart = st.canStart;
      action = `${st.btn}<p class="spl-lobby-status">${st.text}${st.unready ? ' · <button class="link" data-act="ready">Huỷ sẵn sàng</button>' : ''}</p>`;
    }
    const botChip = withBots ? `<em class="chip bot-elo" ${firstTime ? 'title="Ván có bot dùng để luyện tập: thắng thua không cộng trừ Elo trên bảng xếp hạng"' : ''}>Ván có bot không tính Elo</em>` : '';
    const routeOpt = page ? '' : `<label class="spl-routeopt" title="Ván bắt đầu thì cả tab chuyển sang trang Splendor riêng (nhẹ hơn); về văn phòng bằng nút 🏢"><input type="checkbox" data-routeauto ${routeAuto ? 'checked' : ''}> Tự chuyển sang trang Splendor khi vào ván</label>`;
    return `<div class="spl-lobby2">
      <div class="spl-lobby-main">
        <div class="spl-seats">${doc.players.map(seat).join('')}${empty}</div>
        <div class="spl-lobby-act">${action}${botChip}${routeOpt}${toast ? `<div class="spl-toast">${esc(toast)}</div>` : ''}</div>
      </div>
      ${lobbyTabsHTML()}
    </div>`;
  }
  function lobbyTabsHTML() {
    const stats = myStats();
    // Thẻ "🏆 Xếp hạng" trong sảnh gỡ 06/11 (chủ sản phẩm "dồn về 1 nơi"): bảng Elo ở cửa sổ 🏆 Xếp hạng chung (nút "🏆 Xem bảng", src/xephang.js mục Splendor).
    const tab = ['recent', 'rules'].includes(lobbyTab) ? lobbyTab : stats?.games ? 'recent' : 'rules';
    let body;
    if (tab === 'recent') {
      body = lb.recent.length ? lb.recent.slice(0, 5).map((g) => `<div class="spl-recent2"><small>${new Date(g.at).toLocaleDateString('vi-VN')}</small><div>${g.players.map((p) => `${p.place === 1 ? '🏆 ' : ''}${esc(p.name)} <i class="${p.eloAfter - p.eloBefore >= 0 ? 'up' : 'down'}">${p.eloAfter - p.eloBefore >= 0 ? '+' : ''}${p.eloAfter - p.eloBefore}</i>`).join(' · ')}</div></div>`).join('') : '<p class="muted">Chưa có ván nào.</p>';
    } else {
      body = `<ul class="spl-rules2">
        <li>Mỗi lượt làm <b>1</b> việc: lấy 3 token khác màu, lấy 2 token cùng màu (ngân hàng còn ≥ 4), giữ 1 thẻ + 1 vàng, hoặc mua 1 thẻ.</li>
        <li>Thẻ đã mua cho bonus giảm giá vĩnh viễn; vàng thay được mọi màu.</li>
        <li>Tối đa 10 token và 3 thẻ giữ. Đủ bonus thì quý tộc tự ghé (+3 điểm).</li>
        <li>Ai đạt ${WIN_POINTS} điểm thì chơi hết vòng rồi tính. Mỗi lượt có ${TURN_MS / 1000} giây.</li>
      </ul>`;
    }
    const btn = (k, label) => `<button class="${tab === k ? 'on' : ''}" data-ltab="${k}">${label}</button>`;
    return `<div class="spl-lobby-side"><div class="spl-tabs">${btn('recent', '🕘 Ván gần đây')}${btn('rules', '📜 Luật')}<button data-act="top3" title="Mở cửa sổ 🏆 Xếp hạng (Elo, top tuần)">🏆 Xem bảng</button></div><div class="spl-tab-body">${body}</div></div>`;
  }

  // Nhóm âm thanh là MỘT phần tử giữ suốt (gắn lại vào chỗ trống sau mỗi lần vẽ bảng), để kéo thanh âm lượng không bị đứt khi bot đi.
  let audioEl = null;
  function audioUI() {
    if (!audioEl) {
      audioEl = document.createElement('span');
      audioEl.className = 'spl-audio';
      audioEl.innerHTML = `<span class="spl-aud"><button class="ghost spl-tog" data-act="music" title="Bật / tắt nhạc nền khi đang chơi">🎵 Nhạc nền <b></b></button><input type="range" min="0" max="100" step="5" data-vol="music" aria-label="Âm lượng nhạc nền"><button class="ghost spl-next" data-act="nexttrack" title="Chuyển bài nhạc nền">⏭</button><span class="spl-track" title="Bài nhạc nền đang phát"></span></span>
        <span class="spl-aud"><button class="ghost spl-tog" data-act="sound" title="Bật / tắt tiếng hành động (lấy đá, giữ, mua, báo tới lượt)">🔊 Hành động <b></b></button><input type="range" min="0" max="100" step="5" data-vol="act" aria-label="Âm lượng tiếng hành động"></span>`;
    }
    const [mBtn, sBtn] = audioEl.querySelectorAll('.spl-tog');
    mBtn.querySelector('b').textContent = music.enabled ? 'Bật' : 'Tắt'; mBtn.classList.toggle('off', !music.enabled); mBtn.setAttribute('aria-pressed', String(music.enabled));
    sBtn.querySelector('b').textContent = sfx.on ? 'Bật' : 'Tắt'; sBtn.classList.toggle('off', !sfx.on); sBtn.setAttribute('aria-pressed', String(sfx.on));
    for (const inp of audioEl.querySelectorAll('[data-vol]')) if (document.activeElement !== inp) inp.value = String(vol[inp.dataset.vol]);
    audioEl.querySelector('.spl-next').hidden = !(game.doc?.status === 'playing' && music.enabled);
    return audioEl;
  }
  function render() {
    renderBoard();
    // Bàn vừa thay bằng phần tử mới: tắt transition một nhịp để thẻ / đá dưới con trỏ không chạy lại hiệu ứng nhô lên (trông như giật mỗi lần bấm)
    if (overlay) { overlay.classList.add('spl-nt'); clearTimeout(ntTimer); ntTimer = setTimeout(() => overlay?.classList.remove('spl-nt'), 160); }
    const slot = overlay?.querySelector('.spl-audio-slot');
    if (slot) slot.replaceWith(audioUI());
  }
  function renderBoard() {
    if (!overlay) return;
    hidePreview(); // thẻ đang rê bị thay bằng bản vẽ mới
    readLay();
    shownSec = null; // vẽ lại cả bảng: update() ghi lại số giây vào ô đồng hồ mới ngay khung kế
    const doc = game.doc;
    if (!doc) { overlay.innerHTML = '<div class="spl-head"><h2>💎 Splendor</h2><button class="ghost" data-act="leave">Rời bàn</button></div><p class="muted">Đang mở bàn…</p>'; return; }
    const you = doc.players[doc.youIndex];
    const isHost = doc.host === me.email;
    const myTurn = doc.status === 'playing' && doc.turn === doc.youIndex && !you?.left;
    const cur = doc.players[doc.turn];
    const watching = game.watching;
    // Gợi ý: thẻ (trên chợ hoặc mình đang giữ) mình đủ token để mua, cả khi chưa tới lượt để tính trước.
    const canBuy = (id) => doc.status === 'playing' && !doc.pending && !!you && !you.left && canAfford(you, CARD_BY_ID[id]);
    const timed = doc.status === 'playing' && cur && !cur.bot && doc.turnAt != null; // lượt người thật có đồng hồ

    const fsOk = lay.b && !!document.fullscreenEnabled; // Android Chrome: nút toàn màn (iOS Safari không có Fullscreen API cho trang)
    const head = `<div class="spl-head ${lay.b && moreOpen ? 'open' : ''}">${lay.b ? `<button class="ghost spl-more" data-act="more" aria-label="Menu: âm thanh, về văn phòng, rời bàn" aria-expanded="${moreOpen}">⋯</button>` : ''}<h2>💎 Splendor</h2>
      <span class="spl-status">${doc.status === 'lobby' ? `Sảnh · ${doc.players.length}/4 người` : doc.status === 'over' ? `🏆 ${esc(doc.winner)} thắng!` : `Vòng ${doc.round} · ${myTurn ? '<b class="you">Lượt của bạn</b>' : `lượt <b>${esc(cur?.name)}</b>`}${doc.lastRound ? ' · vòng cuối' : ''}`}${watching ? ' · <b class="you">👀 đang xem</b>' : ''}</span>
      ${doc.status === 'playing' && you && (isHost || isAbandoned(doc)) ? '<button class="ghost" data-act="reset" title="Huỷ ván đang chơi">Huỷ ván</button>' : ''}
      <span class="spl-audio-slot"></span>
      ${!page && doc.status !== 'lobby' ? `<button class="ghost" data-act="route" title="Chuyển cả tab sang trang Splendor riêng (nhẹ hơn, không vẽ văn phòng)">↗ Trang riêng</button>` : ''}
      ${fsOk ? `<button class="ghost" data-act="fs">${document.fullscreenElement ? '⤢ Thoát toàn màn' : '⛶ Toàn màn'}</button>` : ''}
      ${page ? '<button class="ghost" data-act="office" title="Về văn phòng 3D (ván vẫn giữ ghế)">🏢 Về văn phòng</button>' : ''}
      <button class="ghost" data-act="leave">${watching ? 'Thôi xem' : 'Rời bàn'} (Esc)</button></div>`;

    // Bố cục gọn: mỗi người một block nhỏ (tên, điểm, 3 khe thẻ giữ, 👑; 6 cột màu: ô vuông = thẻ / bonus, viên đá = đá trong túi).
    // Giữ đúng lớp mà hiệu ứng tìm (.spl-player, .pocket, .gem.bonus.<màu>, .spl-res-cards .card) để thẻ / đá bay về đúng block.
    const cell = (v, c, ex = '') => (v ? gem(c, v, ex) : '<i class="z">·</i>');
    const blockHTML = (p, i) => `<div class="spl-player spl-pb ${i === doc.turn && doc.status === 'playing' ? 'turn' : ''} ${i === doc.youIndex ? 'me' : ''} ${p.left ? 'left' : ''} ${fxLive(resFlash, p.email) != null ? 'resflash' : ''}"${fxLive(resFlash, p.email) != null ? ` style="${fxVars(resFlash.get(p.email), ...(flashWin.get(p.email) || [FX.flashIn, FX.flashOut]))}"` : ''}>
        <div class="pb-h"><span class="spl-av">${esc(p.name.replace(/^🤖\s*/, '').slice(0, 2).toUpperCase())}</span><b class="pb-n">${i === doc.youIndex ? 'Bạn' : esc(p.name.replace(/^🤖\s*/, ''))}</b>${p.nobles.length ? `<i class="pb-nb" title="Quý tộc">👑${p.nobles.length}</i>` : ''}<span class="spl-res"><span class="spl-res-cards">${reservedHTML(p, i === doc.youIndex, myTurn, canBuy)}</span>${'<i class="pb-slot"></i>'.repeat(Math.max(0, MAX_RESERVED - p.reserved.length))}</span><span class="pts">${p.points}</span></div>
        <div class="pocket pb-g">${COLORS.map((c) => `<span class="pb-c">${cell(p.tokens[c], c)}${cell(p.bonus[c], c, 'bonus')}</span>`).join('')}<span class="pb-c">${cell(p.tokens.gold, 'gold')}</span></div></div>`;
    const playersHTML = lay.b && doc.status !== 'lobby' ? `<div class="spl-players">${doc.players.map(blockHTML).join('')}</div>` : `<div class="spl-players">${doc.players.map((p, i) => `
      <div class="spl-player ${i === doc.turn && doc.status === 'playing' ? 'turn' : ''} ${i === doc.youIndex ? 'me' : ''} ${p.left ? 'left' : ''} ${fxLive(resFlash, p.email) != null ? 'resflash' : ''}"${fxLive(resFlash, p.email) != null ? ` style="${fxVars(resFlash.get(p.email), ...(flashWin.get(p.email) || [FX.flashIn, FX.flashOut]))}"` : ''}>
        <div class="row"><span class="spl-av">${esc(p.name.slice(0, 2).toUpperCase())}</span><b>${esc(p.name)}</b>${eloOf(p.name) ? `<small class="elo" title="Elo">${eloOf(p.name)}</small>` : ''}${p.email === doc.host ? '<i title="Chủ bàn">👑</i>' : ''}${i === doc.turn && doc.status === 'playing' ? '<em class="turn-tag">đang đi</em>' : ''}<span class="pts">${p.points}<small>/${WIN_POINTS}</small></span></div>
        <div class="row small pocket"><span class="lbl">Túi</span>${tokensHTML(p.tokens)}</div>
        <div class="row small"><span class="lbl">Bonus</span>${COLORS.filter((c) => p.bonus[c]).map((c) => gem(c, p.bonus[c], 'bonus')).join('') || '<span class="muted">—</span>'}</div>
        <div class="row small"><span class="lbl">Quý tộc</span>${p.nobles.length}</div>
        ${doc.status === 'lobby' ? '' : `<div class="spl-res"><span class="lbl">Giữ ${p.reserved.length}/${MAX_RESERVED}</span><div class="spl-res-cards">${reservedHTML(p, i === doc.youIndex, myTurn, canBuy)}</div></div>`}
      </div>`).join('')}</div>`;

    // Mình chưa trả lời "chơi tiếp": bàn đã về sảnh nhưng mình vẫn xem kết quả ván vừa xong và trả lời.
    overlay.classList.toggle('spl-play', doc.status !== 'lobby');
    if (doc.status === 'lobby' && isAsked(doc)) {
      overlay.classList.remove('spl-play');
      overlay.innerHTML = `<div class="spl-head"><h2>💎 Splendor</h2><span class="spl-status">🏆 ${esc(doc.lastOver?.winner)} thắng!</span><span class="spl-audio-slot"></span>${page ? '<button class="ghost" data-act="office">🏢 Về văn phòng</button>' : ''}<button class="ghost" data-act="leave">Rời bàn (Esc)</button></div>
        <div class="spl-lobby"><div class="spl-action over"><div class="lbl">Kết quả ván</div>${resultRows(doc.lastOver?.players || [], doc.lastOver?.withBots)}${askHTML2(doc)}</div>
        <p class="muted">Bàn đã có ${doc.players.filter((p) => !p.bot).length} người chơi tiếp: ${doc.players.filter((p) => !p.bot).map((p) => esc(p.name)).join(', ')}.</p></div>`;
      return;
    }

    if (doc.status === 'lobby') {
      overlay.innerHTML = `${head}${lobbyHTML(doc, you, isHost, watching)}`;
      return;
    }

    const noblesHTML = doc.nobles.map((id) => { const n = NOBLE_BY_ID[id]; return `<div class="noble" title="Quý tộc: đủ bonus sẽ tự ghé thăm (+3 điểm)"><span class="noble-face">${nobleArt(id)}<i class="noble-crown">👑</i></span><b>3</b><div class="noble-req">${COLORS.filter((c) => n.req[c]).map((c) => gem(c, n.req[c], 'bonus')).join('')}</div></div>`; }).join('');
    // Đồng hồ lượt: dial to ở cuối hàng quý tộc (góc phải bàn cờ) để thấy từ xa. Luôn có chỗ khi đang chơi — lượt bot không có
    // giờ nhưng vẫn giữ ô (ẩn bằng visibility), nếu không hàng quý tộc co giãn mỗi lượt. update() ghi số giây / vòng cạn dần;
    // ở đây ghi sẵn đúng trạng thái hiện tại để bảng vẽ lại giữa lượt không nháy (vòng chạy lại từ đầy, màu đổi từ xanh).
    const sec = timed ? turnSec() : 0;
    const timerHTML = doc.status === 'playing'
      ? `<div class="spl-timer ${timed ? '' : 'off'} ${myTurn ? 'mine' : ''} ${timed && sec <= 20 ? 'warn' : ''} ${timed && sec <= 10 ? 'low' : ''}" style="--p:${timerP(sec)}" title="Hết giờ thì máy đi hộ"><svg viewBox="0 0 48 48" aria-hidden="true"><circle class="trk" cx="24" cy="24" r="20"/><circle class="arc" cx="24" cy="24" r="20"/></svg><b class="spl-timer-n">${timed ? sec : ''}</b></div>`
      : '';
    const tiers = [3, 2, 1].map((t) => `<div class="tier">
        <div class="deck t${t} ${myTurn && sel.deckTier === t ? 'on' : ''} ${myTurn ? 'sel' : ''}" data-deck="${t}" title="Chồng bài cấp ${TIER_NAME[t]} · bấm để giữ thẻ úp"><i>${TIER_NAME[t]}</i><span>${doc.deckCounts[t]}</span></div>
        ${doc.market[t].map((id) => cardHTML(id, { selectable: myTurn, can: canBuy(id) })).join('')}</div>`).join('');
    const bankHTML = [...COLORS, 'gold'].map((c) => {
      const picked = sel.gems.filter((x) => x === c).length;
      const short = { w: 'Kim cương', b: 'Sapphire', g: 'Lục bảo', r: 'Ruby', k: 'Onyx', gold: 'Vàng' }[c];
      return `<button class="bank ${picked ? 'on' : ''}" data-gem="${c}" ${c === 'gold' || !myTurn || doc.bank[c] <= 0 ? 'disabled' : ''}>${gem(c, doc.bank[c])}${picked ? `<i>×${picked}</i>` : ''}<span class="bank-label">${short}</span></button>`;
    }).join('');

    // Người lạ xin vào khi đang chơi với bot: hỏi chủ bàn có mở ván mới cùng họ không.
    const asks = doc.status === 'playing' && isHost ? (doc.requests || []) : [];
    const askHTML = asks.map((r) => `<div class="spl-ask">🙋 <b>${esc(r.name)}</b> muốn vào chơi. Làm ván mới với ${esc(r.name)}? <span class="muted">(ván đang chơi với bot sẽ huỷ, cả bàn ra sảnh sẵn sàng)</span>
      <button class="primary" data-ans="${esc(r.email)}" data-ok="1">Đồng ý</button><button class="ghost" data-ans="${esc(r.email)}" data-ok="0">Không</button></div>`).join('');

    // Thanh hành động
    let action = '';
    if (doc.status === 'over') {
      const mine = you && !you.left && !you.bot;
      action = `<div class="spl-action over"><div class="lbl">Kết quả ván</div>${resultRows(doc.players.slice().sort((a, b) => (a.left ? 1 : 0) - (b.left ? 1 : 0) || b.points - a.points || a.cards.length - b.cards.length).map((p) => ({ name: p.name, points: p.points, cards: p.cards.length, left: p.left })), doc.players.some((p) => p.bot))}${mine ? askHTML2(doc) : '<div class="muted">Đang chờ người chơi trả lời có chơi tiếp không…</div>'}</div>`;
    }
    else if (!myTurn) action = `<div class="spl-action muted">${cur?.bot ? `<b>${esc(cur.name)}</b> đang nghĩ…` : `Đang chờ <b>${esc(cur?.name)}</b> đi…`}</div>`;
    else if (discard) {
      const need = doc.pending.count, chosen = Object.values(discard).reduce((s, n) => s + n, 0);
      const left = need - chosen;
      // Banner rõ số lượng; bấm thẳng vào đồng trong ví để trả 1 (nút ↩ trả lại 1); "Gợi ý trả" chọn sẵn từ màu nhiều nhất.
      action = `<div class="spl-action warn spl-disc"><div class="spl-disc-msg">Bạn có <b>${10 + need}</b> coin, tối đa 10: trả <b>${need}</b> đồng. <span class="${left === 0 ? 'ok' : ''}">${left === 0 ? '✓ Đủ rồi, bấm Xong' : `Còn ${left} đồng, bấm vào đồng muốn trả`}</span></div>
        <div class="spl-disc-coins">${[...COLORS, 'gold'].filter((c) => you.tokens[c]).map((c) => `<span class="disc ${discard[c] ? 'on' : ''}"><button class="disc-coin" data-disc="${c}" data-d="1" title="Bấm để trả 1 đồng ${COLOR_INFO[c]?.label || ''}" ${discard[c] >= you.tokens[c] || left <= 0 ? 'disabled' : ''}>${gem(c, you.tokens[c] - discard[c])}${discard[c] ? `<i>−${discard[c]}</i>` : ''}</button>${discard[c] ? `<button class="disc-undo" data-disc="${c}" data-d="-1" title="Lấy lại 1 đồng">↩</button>` : ''}</span>`).join('')}</div>
        <div class="spl-disc-btns"><button class="ghost" data-act="discardAuto" title="Chọn sẵn đồng từ màu đang nhiều nhất">Gợi ý trả</button>
        ${chosen ? '<button class="ghost" data-act="discardClear">Bỏ chọn</button>' : ''}
        <button class="primary" data-act="discard" ${chosen !== need ? 'disabled' : ''}>Xong (${chosen}/${need})</button></div></div>`;
    } else if (sel.card != null) {
      const c = CARD_BY_ID[sel.card];
      const mine = you.reserved.includes(sel.card);
      // Bố cục gọn: ghi luôn phần đá phải trả (sau khi trừ thẻ bonus; thiếu thì vàng bù) cạnh nút Mua.
      const pay = lay.b && canAfford(you, c) ? (() => { let g = 0; const t = COLORS.map((k) => { const need = Math.max(0, c.cost[k] - you.bonus[k]), use = Math.min(need, you.tokens[k]); g += need - use; return use ? gem(k, use) : ''; }).join(''); return `<span class="spl-pay">Bạn trả ${t}${g ? gem('gold', g) : ''}${t || g ? '' : ' 0 đá'}</span>`; })() : '';
      const txt = `Thẻ cấp ${c.tier}${c.points ? ` · ${c.points} điểm` : ''} · bonus ${gem(c.bonus, '', 'bonus')}`;
      action = `<div class="spl-action">${lay.b ? `<span class="spl-acttxt">${txt}</span>` : txt}${pay}
        <button class="primary" data-act="buy" ${canAfford(you, c) ? '' : 'disabled'}>Mua</button>
        ${mine ? '' : `<button class="ghost" data-act="reserve" ${you.reserved.length >= MAX_RESERVED ? 'disabled' : ''}>Giữ (+1 vàng)</button>`}
        <button class="ghost" data-act="clear">Bỏ chọn</button></div>`;
    } else if (sel.deckTier) {
      action = `<div class="spl-action">${lay.b ? `<span class="spl-acttxt">Giữ thẻ úp chồng cấp ${TIER_NAME[sel.deckTier]} (+1 vàng)</span>` : `Giữ thẻ úp từ chồng cấp ${sel.deckTier} (+1 vàng)`} <button class="primary" data-act="reserveDeck" ${you.reserved.length >= MAX_RESERVED ? 'disabled' : ''}>Giữ</button><button class="ghost" data-act="clear">Bỏ chọn</button></div>`;
    } else if (sel.gems.length) {
      const same = sel.gems.length === 2 && sel.gems[0] === sel.gems[1];
      const txt = `Lấy ${sel.gems.map((c) => gem(c, '')).join('')} ${same ? '(2 cùng màu)' : `(${sel.gems.length} màu khác nhau)`}`;
      action = `<div class="spl-action">${lay.b ? `<span class="spl-acttxt">${txt}</span>` : txt}
        <button class="primary" data-act="take">Lấy token</button><button class="ghost" data-act="clear">Bỏ chọn</button></div>`;
    } else action = lay.b ? '<div class="spl-action"><b class="you">Lượt của bạn</b> · chọn đá, hoặc chạm thẻ để mua / giữ (chạm giữ: xem to)</div>'
      : `<div class="spl-action">Lượt của bạn: bấm token để lấy, bấm thẻ để mua / giữ, bấm chồng bài để giữ thẻ úp.</div>`;

    overlay.innerHTML = `${head}
      <div class="spl-body">
        <div class="spl-left">
          <div class="spl-board">
            <div class="nobles"><div class="nobles-in">${noblesHTML}</div>${lay.b ? '' : timerHTML}</div>
            ${tiers}
            <div class="bankrow">${lay.b && timerHTML ? `<div class="spl-clock ${myTurn ? 'mine' : ''}">${timerHTML}<span class="spl-tlbl"><b>${myTurn ? 'Lượt bạn' : esc((cur?.name || '').replace(/^🤖\s*/, ''))}</b><i>${myTurn ? 'còn giây' : cur?.bot ? 'đang nghĩ' : 'đang đi'}</i></span></div>` : ''}${bankHTML}</div>
            <div class="spl-actcol">
              ${askHTML}
              ${confirmLeave ? '<div class="spl-action warn"><b>Rời bàn giữa ván?</b> <span title="Bàn chỉ còn 1 người thì người đó thắng">Bạn sẽ bỏ ván đang chơi.</span> <button class="primary" data-act="leaveYes">Rời bàn</button><button class="ghost" data-act="stay">Ở lại (Esc)</button></div>' : action /* thay chỗ thanh hành động: bàn không bị đẩy lên */}
              ${toast ? `<div class="spl-toast">${esc(toast)}</div>` : ''}
            </div>
          </div>
        </div>
        <div class="spl-side">
          ${playersHTML}
          <div class="spl-log">${doc.log.slice(page ? -15 : -8).map((l) => `<div>${esc(l)}</div>`).join('')}</div>
        </div>
      </div>`;
    if (pin != null) { if (lay.b && you?.reserved.includes(pin)) showBig(pin, true); else pin = null; }
  }

  async function act(name, args) {
    try {
      await client.mutation(`splendor:${name}`, { token, ...args });
      toast = '';
    } catch (err) {
      toast = errText(err);
      render();
      setTimeout(() => { toast = ''; render(); }, 3000);
    }
  }
  function onClick(e) {
    const t = e.target;
    const act0 = t.closest('[data-act]')?.dataset.act;
    // Bố cục gọn: chạm lá giữ của mình = ghim bản to giữa màn (lượt mình thì đồng thời chọn để Mua như cũ, chạm đúp vẫn mua vì bản to
    // không bắt chạm); chạm bất cứ chỗ nào khác trên bàn (đá, nút, thẻ khác) thì bỏ ghim trước khi xử lý.
    const resEl = lay.b ? t.closest('.spl-pb.me .spl-res-cards [data-card]') : null;
    const ownRes = resEl ? Number(resEl.dataset.card) : null;
    if (ownRes == null && pin != null) { pin = null; hidePreview(); }
    else if (ownRes != null) pin = pin === ownRes ? null : ownRes;
    // Đang hỏi rời bàn mà bấm chỗ khác (chọn token / thẻ…): coi như ở lại, tắt thanh hỏi để thấy lại thanh hành động.
    if (confirmLeave && !['leave', 'leaveYes', 'stay'].includes(act0)) { clearTimeout(confirmTimer); confirmLeave = false; }
    if (act0 === 'more') { moreOpen = !moreOpen; return render(); }
    if (moreOpen && ['fs', 'office', 'leave', 'reset'].includes(act0)) moreOpen = false;
    if (act0 === 'fs') { const d = document; (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen({ navigationUI: 'hide' }))?.catch?.(() => {}); setTimeout(render, 300); return; }
    if (act0 === 'leave') return leave();
    if (act0 === 'leaveYes') return leave({ force: true });
    if (act0 === 'stay') return askLeave(false);
    if (act0 === 'top3') return import('./xephang.js').then((m) => m.openRank('splendor')).catch(() => {}); // lối tắt: cửa sổ 🏆 Xếp hạng chung ở mục Splendor (chunk riêng)
    if (act0 === 'sound') { sfx.toggle(); return render(); }
    if (act0 === 'route') return goRoute(game.watching ? 'watch' : 'play');
    if (act0 === 'office') return goOffice();
    const ra = t.closest('[data-routeauto]');
    if (ra) { routeAuto = !!ra.checked; try { localStorage.setItem(ROUTE_KEY, routeAuto ? 'on' : 'off'); } catch { /* riêng tư */ } return; }
    if (act0 === 'music') { music.toggle(); return render(); }
    if (act0 === 'nexttrack') { if (spm) spm.next(); else if (epicWanted) startMusic(); return render(); }
    if (act0 === 'start') return act('start');
    if (act0 === 'ready') return act('ready');
    if (act0 === 'addBot') return act('addBot', { level: botLevel });
    const lvBtn = t.closest('[data-lv]');
    if (lvBtn) { botLevel = lvBtn.dataset.lv === 'easy' ? 'easy' : 'hard'; try { localStorage.setItem(BOT_LV_KEY, botLevel); } catch { /* chế độ riêng tư */ } return render(); }
    const botLv = t.closest('[data-botlv]');
    if (botLv) { const b = game.doc?.players.find((p) => p.email === botLv.dataset.botlv); return act('setBotLevel', { email: botLv.dataset.botlv, level: b?.level === 'hard' ? 'easy' : 'hard' }); }
    const ltab = t.closest('[data-ltab]');
    if (ltab) { lobbyTab = ltab.dataset.ltab; try { localStorage.setItem(LOBBY_TAB_KEY, lobbyTab); } catch { /* chế độ riêng tư */ } return render(); }
    const rm = t.closest('[data-rmbot]');
    if (rm) {
      // Gỡ bot hai bước: lần 1 nút đỏ "Gỡ bot?" trong 2 s, lần 2 trong 2 s đó mới gỡ.
      const email = rm.dataset.rmbot;
      if (rmConfirm?.email === email && rmConfirm.until > Date.now()) { rmConfirm = null; return act('removeBot', { email }); }
      rmConfirm = { email, until: Date.now() + 2000 };
      setTimeout(() => { if (rmConfirm?.email === email && rmConfirm.until <= Date.now()) { rmConfirm = null; render(); } }, 2050);
      return render();
    }
    const ans = t.closest('[data-ans]');
    if (ans) return act('answerRequest', { email: ans.dataset.ans, accept: ans.dataset.ok === '1' });
    if (act0 === 'reset') return act('reset');
    const again = t.closest('[data-again]');
    if (again) return act('playAgain', { again: again.dataset.again === '1' });
    if (act0 === 'clear') { sel = { gems: [], card: null, deckTier: null }; return render(); }
    if (act0 === 'take') return act('takeGems', { colors: sel.gems });
    if (act0 === 'buy') return act('buy', { cardId: sel.card });
    if (act0 === 'reserve') return act('reserve', { tier: CARD_BY_ID[sel.card].tier, cardId: sel.card });
    if (act0 === 'reserveDeck') return act('reserve', { tier: sel.deckTier });
    if (act0 === 'discard') return act('discard', { tokens: discard });
    if (act0 === 'discardClear' && discard) { for (const c of Object.keys(discard)) discard[c] = 0; return render(); }
    if (act0 === 'discardAuto' && discard) {
      // Gợi ý: lần lượt bớt 1 đồng ở màu đang còn nhiều nhất (vàng chỉ bớt khi hết cách), tới khi đủ số phải trả.
      const you = game.doc.players[game.doc.youIndex];
      for (const c of Object.keys(discard)) discard[c] = 0;
      for (let n = game.doc.pending.count; n > 0; n--) {
        const left = (c) => you.tokens[c] - discard[c];
        const pick = [...COLORS, 'gold'].filter((c) => left(c) > 0).sort((a, b) => (a === 'gold') - (b === 'gold') || left(b) - left(a))[0];
        if (!pick) break;
        discard[pick]++;
      }
      return render();
    }
    const d = t.closest('[data-disc]');
    if (d && discard) {
      const c = d.dataset.disc, you = game.doc.players[game.doc.youIndex];
      const used = Object.values(discard).reduce((s, n) => s + n, 0), dd = Number(d.dataset.d);
      if (dd > 0 && used >= game.doc.pending.count) return; // đã chọn đủ: không cho trả dư
      discard[c] = Math.max(0, Math.min(you.tokens[c], discard[c] + dd));
      return render();
    }
    const g = t.closest('[data-gem]');
    if (g && !g.disabled) {
      const c = g.dataset.gem, doc = game.doc;
      const count = sel.gems.filter((x) => x === c).length;
      // Bấm lần 2 vào cùng màu (khi chưa chọn màu khác) = lấy 2 token cùng màu; bấm lần 3 = bỏ chọn.
      if (count === 1 && sel.gems.length === 1 && doc.bank[c] >= 4) sel.gems.push(c);
      else if (count) sel.gems = sel.gems.filter((x) => x !== c);
      else if (sel.gems.length < 3 && !(sel.gems.length === 2 && sel.gems[0] === sel.gems[1])) sel.gems.push(c);
      sel.card = null; sel.deckTier = null;
      return render();
    }
    const card = t.closest('[data-card]');
    if (ownRes != null && !card.classList.contains('sel')) return render(); // chưa tới lượt: chỉ ghim / bỏ ghim bản to
    if (card && card.classList.contains('sel')) {
      // Bấm đúp (2 lần cách nhau < 350 ms vào cùng thẻ) = mua luôn, chỉ khi mua được; thiếu coin thì báo ngắn, thẻ vẫn đang chọn.
      const cid = Number(card.dataset.card), nowMs = performance.now(), doc = game.doc, me0 = doc.players[doc.youIndex];
      const dbl = lastCardClick.id === cid && nowMs - lastCardClick.t < 350;
      lastCardClick = dbl ? { id: null, t: 0 } : { id: cid, t: nowMs };
      if (dbl && !doc.pending && me0) {
        if (!canAfford(me0, CARD_BY_ID[cid])) { sel = { gems: [], deckTier: null, card: cid }; toast = 'Chưa đủ coin để mua thẻ này'; render(); setTimeout(() => { toast = ''; render(); }, 2000); return; }
        sel = { gems: [], card: null, deckTier: null };
        return act('buy', { cardId: cid });
      }
      sel = { gems: [], deckTier: null, card: sel.card === Number(card.dataset.card) ? null : Number(card.dataset.card) };
      return render();
    }
    const deck = t.closest('[data-deck]');
    if (deck && deck.classList.contains('sel')) {
      sel = { gems: [], card: null, deckTier: sel.deckTier === Number(deck.dataset.deck) ? null : Number(deck.dataset.deck) };
      return render();
    }
  }
  // Bật/tắt theo dõi splendor:get. Bỏ theo dõi thì quên bàn (game.doc = null), nhãn quay về tóm tắt.
  function syncGet(now) {
    const want = game.active || game.requested || game.near || game.watchNear || !!labelDoc?.youIn;
    if (want) getUntil = now + GET_LINGER_MS;
    if ((want || now <= getUntil) && !getSub) getSub = client.onUpdate('splendor:get', { token }, onDoc);
    else if (!want && now > getUntil && getSub) { getSub(); getSub = null; game.doc = null; renderBoardLabel(); }
  }
  const labelSub = client.onUpdate('splendor:label', { token }, (l) => { labelDoc = l; if (!game.doc) renderBoardLabel(); syncGet(performance.now()); if (!page) dispatchEvent(new Event('spl-seats')); }); // tóm tắt bàn: nhãn khi ở xa + biết mình có trong ván (youIn) mà đăng ký splendor:get
  function update(dt, near, watching = false) {
    void dt;
    game.near = near;
    game.watchNear = watching;
    syncGet(performance.now());
    const gone = isAbandoned(game.doc);
    promptObj.visible = !!me && near && !game.active;
    if (promptObj.visible) setPrompt(game.requested ? 'wait' : seatMode());
    // Đồng hồ lượt: chỉ ghi DOM khi số giây đổi; 5 giây cuối lượt của mình kêu tích-tắc.
    if (overlay && game.doc?.status === 'playing') {
      const sec = turnSec();
      if (sec !== shownSec) {
        shownSec = sec;
        const el = overlay.querySelector('.spl-timer:not(.off)'); // lượt bot: dial đang ẩn, khỏi ghi DOM / chạy nhấp nháy
        if (el) {
          el.querySelector('.spl-timer-n').textContent = sec;
          el.classList.toggle('warn', sec <= 20);
          el.classList.toggle('low', sec <= 10);
          el.style.setProperty('--p', String(timerP(sec))); // vòng cạn dần (CSS tự trượt mượt trong 1 giây)
        }
        if (sec > 0 && sec <= 5 && sec !== tickSec && isMyTurn(game.doc)) { tickSec = sec; sfxA('tick'); }
      }
    }
    // Đếm ngược câu hỏi "chơi tiếp" (chỉ ghi DOM khi số giây đổi).
    if (overlay) for (const el of overlay.querySelectorAll('.spl-ask-sec')) { const t = String(Math.max(0, Math.ceil(((game.doc?.askUntil ?? 0) - Date.now()) / 1000))); if (el.textContent !== t) el.textContent = t; }
    // Nhạc nền: chỉ khi bảng đang mở và ván đang chơi (người chơi lẫn người xem); vòng cuối trống dồn hơn.
    const wantMusic = !!overlay && game.doc?.status === 'playing' && music.enabled;
    // Chỉ đổi khi ý muốn đổi (không so với bài đang phát): người chơi bật nhạc máy hát giữa ván thì nhạc Splendor đã nhường, không tự bật lại mỗi khung.
    if (wantMusic !== epicWanted) { epicWanted = wantMusic; wantMusic ? startMusic() : stopMusic(); } // chỉ bật / tắt bài của Splendor (không tắt nhạc võ đài)
    if (epicWanted) applyMusicVol(); // bài mới của Splendor vừa phát: đặt đúng âm lượng riêng (setVolume bỏ qua khi không đổi)
    const lvl = game.doc?.lastRound ? 2 : 1;
    if (spm) spm.setLevel(lvl); else music.setLevel(lvl);
    // Tên bài nhỏ ở đầu bảng: tự sang bài / máy hát giành kênh thì chỉ ghi lại chữ khi đổi.
    const tEl = overlay?.querySelector('.spl-track');
    if (tEl) { const nm = trackName(), tx = nm ? `♪ ${nm}` : ''; if (tEl.textContent !== tx) tEl.textContent = tx; }
    // Ván vừa thành bỏ dở do thời gian trôi (dữ liệu không đổi): vẽ lại để hiện nút "Huỷ ván" cho người ở bàn.
    if (gone !== wasGone) { wasGone = gone; render(); }
  }
  function onKey(e) {
    const k = e.key.toLowerCase();
    // Đang xin vào: Esc huỷ yêu cầu.
    if (!game.active && game.requested && k === 'escape') { game.requested = false; client.mutation('splendor:leave', { token }).catch(() => {}); flashPrompt('Đã huỷ xin vào'); return true; }
    if (!game.active) { if (k === ' ' && game.near && me) { join(); return true; } return false; }
    if (k === 'escape') {
      // Esc lần lượt: tắt câu hỏi rời bàn -> bỏ chọn token/thẻ đang chọn -> hỏi rời bàn (giữa ván) / rời luôn (sảnh, kết quả).
      if (confirmLeave) askLeave(false);
      else if (sel.gems.length || sel.card != null || sel.deckTier) { sel = { gems: [], card: null, deckTier: null }; render(); }
      else leave();
      return true;
    }
    // Hết ván, đang được hỏi "chơi tiếp": Space = Có.
    const d = game.doc;
    if (k === ' ' && !game.watching && d && ((d.status === 'over' && d.youIndex >= 0 && !d.players[d.youIndex]?.left && !d.players[d.youIndex]?.bot) || (d.status === 'lobby' && isAsked(d)))) { if (!e.repeat) act('playAgain', { again: true }); return true; }
    // Sảnh: Space bật/tắt sẵn sàng.
    // Sảnh: chưa sẵn sàng thì Space = Sẵn sàng; chủ bàn đã sẵn sàng và bàn đủ điều kiện thì Space = Bắt đầu; huỷ sẵn sàng chỉ bằng nút.
    if (k === ' ' && game.doc?.status === 'lobby' && !game.watching) {
      const d = game.doc, mine = d.players[d.youIndex];
      // Bỏ qua Space dồn trong 0,6 s sau lần gửi trước (doc chưa kịp đổi thì lần 2 sẽ huỷ sẵn sàng / bắt đầu sớm).
      if (!e.repeat && mine && performance.now() > keyLockUntil) {
        if (!mine.ready) { keyLockUntil = performance.now() + 600; act('ready'); }
        else if (d.host === me.email && d.players.length >= 2 && d.players.every((p) => p.ready) && !d.asking?.length) { keyLockUntil = performance.now() + 600; act('start'); }
      }
      return true;
    }
    return ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k);
  }
  // Người đang ở bàn (ván đang chơi / vừa xong, chưa rời; không gồm bot) kèm chỗ ghế trong thế giới: văn phòng dùng để vẽ họ ngồi bàn
  // khi họ đã sang trang Splendor riêng (không còn trong relay). Chỉ từ splendor:label sẵn có, 0 tin / 0 đọc mới.
  function seatedAway() {
    const d = labelDoc;
    if (!d || (d.status !== 'playing' && d.status !== 'over')) return [];
    const c = table.getWorldPosition(new THREE.Vector3());
    return d.players.map((p, i) => ({ p, i })).filter(({ p }) => !p.bot && !p.left).map(({ p, i }) => {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const w = table.localToWorld(new THREE.Vector3(Math.sin(a) * 2.1, 0, Math.cos(a) * 2.1));
      return { name: p.name, x: w.x, z: w.z, rot: Math.atan2(c.x - w.x, c.z - w.z) };
    });
  }
  // Dừng hẳn (trang riêng khi tab khác đăng xuất): tắt nhạc / hiệu ứng / bảng, huỷ nhịp tim và 2 đăng ký splendor:get / splendor:label.
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    epicWanted = false; stopMusic(); closeOverlay();
    clearInterval(heartTimer); clearTimeout(remindTimer);
    getSub?.(); getSub = null; labelSub?.();
    game.active = game.watching = false;
  }
  return { game, relayout: () => { if (!disposed && overlay) render(); }, update: (...a) => (disposed ? undefined : update(...a)), onKey: (e) => (disposed ? false : onKey(e)), leave, join, watch, seatedAway, goOffice, dispose, JOIN_RANGE, WATCH_RANGE };
}
