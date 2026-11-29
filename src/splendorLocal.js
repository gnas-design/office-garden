// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bàn Splendor GIẢ cho bản chạy local (npm start, không có Convex): một người chơi với 1–3 bot ngay trong trình duyệt, để thử
// giao diện / animation trong ván thật. Chỉ src/local.js nạp file này (lười, lần đầu gọi splendor:*); bản deploy không dùng.
// Luật CHÉP từ convex/splendor.js (startGame, endTurn, finishOrDiscard, applyTake / Reserve / Buy / Discard, autoMove) — sửa luật
// ở server thì sửa cả đây; bot dùng THẲNG convex/splendorBot.js + splendorBotHard.js (module thuần). Không ghi gì ra ngoài: không Elo,
// không bảng xếp hạng, tải lại trang là mất bàn. Không có: xin vào, nhiều người thật, AFK, xếp hạng.
import { CARDS, CARD_BY_ID, NOBLES, NOBLE_BY_ID, COLORS, TOKENS_FOR, WIN_POINTS, MAX_TOKENS, MAX_RESERVED, TURN_MS } from './splendorData.js';
import { chooseBotMove, chooseDiscard } from '../convex/splendorBot.js';
import { chooseHardMove } from '../convex/splendorBotHard.js';

const BOT_DELAY_MS = 1200;
const BOT_NAMES = ['🤖 Ruby', '🤖 Sapphire', '🤖 Emerald', '🤖 Onyx'];
const GEM_EMOJI = { w: '⚪', b: '🔵', g: '🟢', r: '🔴', k: '⚫' };
const zero = () => ({ w: 0, b: 0, g: 0, r: 0, k: 0 });
const total = (t) => Object.values(t).reduce((s, n) => s + n, 0);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fail = (msg) => { throw new Error(msg); };
const pushLog = (doc, text) => { doc.log = [...doc.log.slice(-14), text]; };
const newPlayer = (user) => ({ email: user.email, name: user.name, tokens: { ...zero(), gold: 0 }, bonus: zero(), cards: [], reserved: [], nobles: [], points: 0, lastSeen: Date.now(), left: false, ready: !!user.bot, ...(user.bot ? { bot: true, level: user.level === 'easy' ? 'easy' : 'hard' } : {}) });
const isHard = (p) => p.bot && p.level === 'hard';

// ---- Luật (chép convex/splendor.js) ----
function startGame(doc) {
  const n = doc.players.length, per = TOKENS_FOR[n];
  const decks = { 1: shuffle(CARDS.filter((c) => c.tier === 1).map((c) => c.id)), 2: shuffle(CARDS.filter((c) => c.tier === 2).map((c) => c.id)), 3: shuffle(CARDS.filter((c) => c.tier === 3).map((c) => c.id)) };
  const market = { 1: decks[1].splice(0, 4), 2: decks[2].splice(0, 4), 3: decks[3].splice(0, 4) };
  const players = shuffle([...doc.players]).map((p) => ({ ...newPlayer(p), name: p.name }));
  return { ...doc, status: 'playing', players, requests: [], moveNo: (doc.moveNo || 0) + 1, bank: { w: per, b: per, g: per, r: per, k: per, gold: 5 }, decks, market,
    nobles: shuffle(NOBLES.map((x) => x.id)).slice(0, n + 1), turn: 0, round: 1, lastRound: false, pending: null, winner: null,
    log: [`Ván mới: ${n} người chơi. ${players[0]?.name ?? ''} đi trước.`], updatedAt: Date.now() };
}
function endTurn(doc) {
  const me = doc.players[doc.turn];
  const noble = !me.left && doc.nobles.map((id) => NOBLE_BY_ID[id]).find((nb) => COLORS.every((c) => me.bonus[c] >= nb.req[c]));
  if (noble) { doc.nobles = doc.nobles.filter((id) => id !== noble.id); me.nobles.push(noble.id); me.points += noble.points; pushLog(doc, `👑 Quý tộc ghé thăm ${me.name} (+3)`); }
  if (!me.left && me.points >= WIN_POINTS && !doc.lastRound) { doc.lastRound = true; pushLog(doc, `🏁 ${me.name} đạt ${me.points} điểm — vòng cuối!`); }
  let next = doc.turn, guard = 0;
  do { next = (next + 1) % doc.players.length; guard++; } while (doc.players[next].left && guard <= doc.players.length);
  const wrapped = next <= doc.turn;
  if (wrapped) doc.round++;
  if (wrapped && doc.lastRound) {
    doc.status = 'over';
    const alive = doc.players.filter((p) => !p.left).sort((a, b) => b.points - a.points || a.cards.length - b.cards.length);
    doc.winner = alive[0]?.name ?? null;
    pushLog(doc, `🏆 ${doc.winner} thắng với ${alive[0]?.points} điểm!`);
  } else doc.turn = next;
  doc.moveNo = (doc.moveNo || 0) + 1;
  doc.updatedAt = Date.now();
}
function finishOrDiscard(doc) {
  const me = doc.players[doc.turn];
  if (total(me.tokens) > MAX_TOKENS) { doc.pending = { type: 'discard', count: total(me.tokens) - MAX_TOKENS }; doc.updatedAt = Date.now(); } else endTurn(doc);
}
function applyTake(doc, me, colors) {
  if (doc.pending) fail('Bạn cần trả bớt token trước');
  if (!colors.length || colors.length > 3 || colors.some((c) => !COLORS.includes(c))) fail('Chọn 1–3 màu');
  const same = colors.length === 2 && colors[0] === colors[1];
  if (!same && new Set(colors).size !== colors.length) fail('Phải là 3 màu khác nhau, hoặc 2 token cùng màu');
  if (same && doc.bank[colors[0]] < 4) fail('Lấy 2 cùng màu chỉ khi ngân hàng còn ≥ 4');
  for (const c of colors) { if (doc.bank[c] <= 0) fail('Ngân hàng hết màu này'); doc.bank[c]--; me.tokens[c]++; }
  pushLog(doc, `${me.name} lấy ${colors.map((c) => GEM_EMOJI[c]).join('')}`);
  finishOrDiscard(doc);
}
function applyReserve(doc, me, tier, cardId) {
  if (doc.pending) fail('Bạn cần trả bớt token trước');
  if (![1, 2, 3].includes(tier)) fail('Cấp thẻ không hợp lệ');
  if (me.reserved.length >= MAX_RESERVED) fail('Chỉ được giữ tối đa 3 thẻ');
  let id;
  if (cardId != null) {
    const pos = doc.market[tier].indexOf(cardId);
    if (pos < 0) fail('Thẻ không còn trên bàn');
    id = cardId;
    doc.market[tier][pos] = doc.decks[tier].shift() ?? null;
    doc.market[tier] = doc.market[tier].filter((x) => x != null);
  } else { id = doc.decks[tier].shift(); if (id == null) fail('Chồng bài đã hết'); }
  me.reserved.push(id);
  if (doc.bank.gold > 0) { doc.bank.gold--; me.tokens.gold++; }
  pushLog(doc, `${me.name} giữ một thẻ cấp ${tier}`);
  finishOrDiscard(doc);
}
function applyBuy(doc, me, cardId) {
  if (doc.pending) fail('Bạn cần trả bớt token trước');
  const card = CARD_BY_ID[cardId];
  if (!card) fail('Thẻ không hợp lệ');
  const inReserved = me.reserved.indexOf(cardId), inMarket = doc.market[card.tier].indexOf(cardId);
  if (inReserved < 0 && inMarket < 0) fail('Thẻ không có để mua');
  let goldNeeded = 0;
  const pay = zero();
  for (const c of COLORS) { const need = Math.max(0, card.cost[c] - me.bonus[c]); pay[c] = Math.min(need, me.tokens[c]); goldNeeded += need - pay[c]; }
  if (goldNeeded > me.tokens.gold) fail('Không đủ token để mua thẻ này');
  for (const c of COLORS) { me.tokens[c] -= pay[c]; doc.bank[c] += pay[c]; }
  me.tokens.gold -= goldNeeded; doc.bank.gold += goldNeeded;
  if (inReserved >= 0) me.reserved.splice(inReserved, 1);
  else { doc.market[card.tier][inMarket] = doc.decks[card.tier].shift() ?? null; doc.market[card.tier] = doc.market[card.tier].filter((x) => x != null); }
  me.cards.push(cardId); me.bonus[card.bonus]++; me.points += card.points;
  pushLog(doc, `${me.name} mua thẻ cấp ${card.tier}${card.points ? ` (+${card.points})` : ''}`);
  endTurn(doc);
}
function applyDiscard(doc, me, tokens) {
  if (doc.pending?.type !== 'discard') fail('Không cần trả token');
  if (total(tokens) !== doc.pending.count) fail(`Cần trả đúng ${doc.pending.count} token`);
  for (const c of Object.keys(tokens)) if (!Number.isInteger(tokens[c]) || tokens[c] < 0 || tokens[c] > me.tokens[c]) fail('Số token không hợp lệ');
  for (const c of Object.keys(tokens)) { me.tokens[c] -= tokens[c]; doc.bank[c] += tokens[c]; }
  doc.pending = null;
  endTurn(doc);
}
// Bot (và máy đi hộ người hết giờ, bằng nước bot Dễ như server).
function autoMove(doc, i) {
  const me = doc.players[i];
  try {
    if (!doc.pending) {
      const mv = isHard(me) ? chooseHardMove(doc, i) : chooseBotMove(doc, i);
      if (mv.type === 'buy') applyBuy(doc, me, mv.cardId);
      else if (mv.type === 'take') applyTake(doc, me, mv.colors);
      else if (mv.type === 'reserve') applyReserve(doc, me, mv.tier, mv.cardId);
      else { pushLog(doc, `${me.name} bỏ lượt`); endTurn(doc); }
    }
    if (doc.pending?.type === 'discard' && doc.turn === i) applyDiscard(doc, me, chooseDiscard(doc, i));
  } catch (err) {
    console.error('[local splendor] auto move', err);
    doc.pending = null; pushLog(doc, `${me.name} bỏ lượt`); endTurn(doc);
  }
}

// me: { name, email } của phiên local (email có thể null: so khớp vẫn đúng vì chỉ có một người thật). push(tên, giá trị): đẩy cho onUpdate.
export function createLocalSplendor(me, push) {
  // Bàn giả sống qua lần chuyển trang cùng tab (văn phòng <-> trang Splendor riêng tải lại trang): lưu sessionStorage của tab.
  const SAVE_KEY = 'spl-local-doc:' + me.name;
  let doc = (() => { try { return JSON.parse(sessionStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; } })(), botTimer = 0, turnTimer = 0;
  if (doc?.status === 'playing') doc.timerFor = null; // tải lại: hẹn lại đồng hồ lượt người / lượt bot
  const idx = () => doc?.players.findIndex((p) => !p.bot && p.email === me.email) ?? -1;
  const view = () => {
    if (!doc) return null;
    const { decks, ...rest } = doc;
    return JSON.parse(JSON.stringify({ ...rest, deckCounts: { 1: decks[1].length, 2: decks[2].length, 3: decks[3].length },
      players: rest.players.map((p) => (!p.bot && p.email === me.email ? p : { ...p, reserved: p.reserved.map(() => null) })), youIndex: idx() }));
  };
  const label = () => (doc ? { status: doc.status, winner: doc.winner ?? null, players: doc.players.map(({ name, points, left, bot }) => ({ name, points, left, bot })), youIn: idx() >= 0 && !doc.players[idx()].left } : null);
  // Sau mỗi thay đổi: hẹn lượt bot / đồng hồ người (như save() của server), rồi đẩy bản mới cho bảng + nhãn.
  function emit() {
    clearTimeout(botTimer); clearTimeout(turnTimer);
    if (doc?.status === 'playing') {
      const cur = doc.players[doc.turn], moveNo = doc.moveNo;
      if (cur?.bot && !cur.left) botTimer = setTimeout(() => { if (doc?.status === 'playing' && doc.moveNo === moveNo) { autoMove(doc, doc.turn); emit(); } }, BOT_DELAY_MS);
      else if (cur && !cur.bot) {
        if (doc.timerFor !== moveNo) { doc.timerFor = moveNo; doc.turnAt = Date.now(); }
        turnTimer = setTimeout(() => { if (doc?.status === 'playing' && doc.moveNo === moveNo) { pushLog(doc, `⏱ ${cur.name} hết giờ, máy đi hộ`); autoMove(doc, doc.turn); emit(); } }, Math.max(0, TURN_MS - (Date.now() - doc.turnAt)));
      }
    }
    try { if (doc) sessionStorage.setItem(SAVE_KEY, JSON.stringify(doc)); else sessionStorage.removeItem(SAVE_KEY); } catch { /* đầy / riêng tư */ }
    push('splendor:get', view());
    push('splendor:label', label());
  }
  if (doc) queueMicrotask(emit); // bàn khôi phục: hẹn lại lượt bot / đồng hồ và đẩy bản hiện tại
  const lobby = (players) => ({ status: 'lobby', players, host: me.email, requests: [], log: doc?.log?.slice(-3) || [], moveNo: (doc?.moveNo || 0) + 1, bank: { ...zero(), gold: 0 }, decks: { 1: [], 2: [], 3: [] }, market: { 1: [], 2: [], 3: [] }, nobles: [], turn: 0, round: 0, lastRound: false, pending: null, winner: null, updatedAt: Date.now() });
  const meTurn = () => { const i = idx(); if (!doc || doc.status !== 'playing') fail('Ván chưa bắt đầu'); if (i < 0) fail('Bạn không ở bàn này'); if (doc.turn !== i) fail('Chưa tới lượt bạn'); return doc.players[i]; };
  const handlers = {
    join() { if (!doc) doc = lobby([newPlayer(me)]); else if (idx() < 0) { if (doc.status !== 'lobby') fail('Bàn đang chơi'); doc.players.push(newPlayer(me)); } else doc.players[idx()].left = false; },
    leave() { doc = null; }, // một người thật: rời là dẹp bàn
    heartbeat() { return 'skip'; },
    ready() { const p = doc?.players[idx()]; if (!p || doc.status !== 'lobby') fail('Chỉ sẵn sàng được ở sảnh'); p.ready = !p.ready; },
    start() { if (doc?.status !== 'lobby') fail('Bàn không ở sảnh'); if (doc.players.length < 2) fail('Cần ít nhất 2 người (thêm bot)'); if (doc.players.some((p) => !p.ready)) fail('Chưa ai cũng sẵn sàng'); doc = startGame(doc); },
    addBot({ level }) {
      if (doc?.status !== 'lobby') fail('Chỉ thêm bot được khi đang ở sảnh');
      if (doc.players.length >= 4) fail('Bàn đã đủ 4 ghế');
      const name = BOT_NAMES.find((n) => !doc.players.some((p) => p.name === n));
      doc.players.push(newPlayer({ email: `bot:${name}`, name, bot: true, level }));
      pushLog(doc, `${name} (${level === 'easy' ? 'Dễ' : 'Khó'}) vào bàn`);
    },
    removeBot({ email }) { if (doc?.status !== 'lobby') fail('Chỉ gỡ bot ở sảnh'); doc.players = doc.players.filter((p) => p.email !== email); },
    setBotLevel({ email, level }) { const b = doc?.players.find((p) => p.email === email && p.bot); if (b) b.level = level === 'easy' ? 'easy' : 'hard'; },
    takeGems({ colors }) { applyTake(doc, meTurn(), colors); },
    reserve({ tier, cardId }) { applyReserve(doc, meTurn(), tier, cardId); },
    buy({ cardId }) { applyBuy(doc, meTurn(), cardId); },
    discard({ tokens }) { applyDiscard(doc, meTurn(), tokens); },
    reset() { if (doc) doc = lobby(doc.players.map((p) => ({ ...newPlayer(p), name: p.name, ready: !!p.bot }))); },
    playAgain({ again }) { if (doc?.status !== 'over') return; doc = again ? lobby(doc.players.filter((p) => !p.left).map((p) => ({ ...newPlayer(p), name: p.name, ready: true }))) : null; },
    answerRequest() {},
  };
  return {
    view(name) { return name === 'splendor:get' ? view() : name === 'splendor:label' ? label() : null; },
    has: (fn) => fn in handlers,
    // Như transaction của server: luật từ chối giữa chừng thì trả bàn về trạng thái trước nước đi.
    mutation(fn, args = {}) {
      const before = doc && structuredClone(doc);
      let r;
      try { r = handlers[fn](args); } catch (err) { doc = before; throw err; }
      if (r !== 'skip') emit();
      return null;
    },
  };
}
