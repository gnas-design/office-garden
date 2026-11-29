// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Mô phỏng bot Splendor: Khó (convex/splendorBotHard.js) vs Dễ (bot cũ convex/splendorBot.js), Khó vs Khó, và bàn 3–4 bot.
// Luật chép từ convex/splendor.js (applyTake / applyReserve / applyBuy / applyDiscard / endTurn, hoà: ít thẻ hơn thắng).
// Kiểm: không treo (≤ 100 vòng), mọi nước hợp lệ theo luật, token ≤ 10 sau mỗi lượt, giữ ≤ 3, ngân hàng không âm, tổng token bảo toàn.
// Chạy: node scripts/sim-splendor-bot.mjs [số ván mỗi cặp, mặc định 300]  → thoát 1 nếu có lỗi luật / treo / Khó thắng Dễ ≤ 62 % (cổng chống tụt; số thật ~70 %, dao động ±4 % theo seed) / một nước > 60 ms.
// Đổi bộ bài: SPL_SEED=<số>. Dò hệ số: SPL_H='{"block":0.8}' SPL_ONLY=1 (chỉ cặp Khó vs Dễ) hoặc SPL_ONLY=multi (bàn 3–4 người).
import { CARDS, NOBLES, NOBLE_BY_ID, CARD_BY_ID, COLORS, TOKENS_FOR, WIN_POINTS, MAX_TOKENS, MAX_RESERVED } from '../src/splendorData.js';
import { chooseBotMove, chooseDiscard } from '../convex/splendorBot.js';
import { chooseHardMove, chooseHardDiscard, H } from '../convex/splendorBotHard.js';

if (process.env.SPL_H) Object.assign(H, JSON.parse(process.env.SPL_H)); // dò hệ số: SPL_H='{"block":0.8}'
const ONLY = process.env.SPL_ONLY; // chỉ chạy cặp Khó vs Dễ khi dò

const N = Number(process.argv[2]) || 300;
let seed = Number(process.env.SPL_SEED) || 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const zero = () => ({ w: 0, b: 0, g: 0, r: 0, k: 0 });
const total = (t) => Object.values(t).reduce((s, n) => s + n, 0);
class RuleError extends Error {}
const fail = (m) => { throw new RuleError(m); };

function newGame(kinds) {
  const n = kinds.length, per = TOKENS_FOR[n];
  const decks = { 1: shuffle(CARDS.filter((c) => c.tier === 1).map((c) => c.id)), 2: shuffle(CARDS.filter((c) => c.tier === 2).map((c) => c.id)), 3: shuffle(CARDS.filter((c) => c.tier === 3).map((c) => c.id)) };
  const market = { 1: decks[1].splice(0, 4), 2: decks[2].splice(0, 4), 3: decks[3].splice(0, 4) };
  return {
    status: 'playing', players: kinds.map((k, i) => ({ email: `bot:${i}`, name: `${k}${i}`, kind: k, bot: true, tokens: { ...zero(), gold: 0 }, bonus: zero(), cards: [], reserved: [], nobles: [], points: 0, left: false })),
    bank: { w: per, b: per, g: per, r: per, k: per, gold: 5 }, decks, market, nobles: shuffle(NOBLES.map((x) => x.id)).slice(0, n + 1),
    turn: 0, round: 1, lastRound: false, pending: null, winner: null,
  };
}
function endTurn(doc) {
  const me = doc.players[doc.turn];
  const noble = doc.nobles.map((id) => NOBLE_BY_ID[id]).find((nb) => COLORS.every((c) => me.bonus[c] >= nb.req[c]));
  if (noble) { doc.nobles = doc.nobles.filter((id) => id !== noble.id); me.nobles.push(noble.id); me.points += noble.points; }
  if (me.points >= WIN_POINTS && !doc.lastRound) doc.lastRound = true;
  const next = (doc.turn + 1) % doc.players.length;
  const wrapped = next <= doc.turn;
  if (wrapped) doc.round++;
  if (wrapped && doc.lastRound) {
    doc.status = 'over';
    const alive = [...doc.players].sort((a, b) => b.points - a.points || a.cards.length - b.cards.length);
    doc.winner = alive[0];
  } else doc.turn = next;
}
function finishOrDiscard(doc) {
  const me = doc.players[doc.turn];
  if (total(me.tokens) > MAX_TOKENS) doc.pending = { type: 'discard', count: total(me.tokens) - MAX_TOKENS };
  else endTurn(doc);
}
function applyTake(doc, me, colors) {
  if (!colors.length || colors.length > 3 || colors.some((c) => !COLORS.includes(c))) fail('Chọn 1–3 màu');
  const same = colors.length === 2 && colors[0] === colors[1];
  if (!same && new Set(colors).size !== colors.length) fail('3 màu khác nhau hoặc 2 cùng màu');
  if (same && doc.bank[colors[0]] < 4) fail('2 cùng màu khi ngân hàng ≥ 4');
  for (const c of colors) { if (doc.bank[c] <= 0) fail('Ngân hàng hết màu'); doc.bank[c]--; me.tokens[c]++; }
  finishOrDiscard(doc);
}
function applyReserve(doc, me, tier, cardId) {
  if (![1, 2, 3].includes(tier)) fail('Cấp không hợp lệ');
  if (me.reserved.length >= MAX_RESERVED) fail('Giữ tối đa 3');
  let id;
  if (cardId != null) {
    const pos = doc.market[tier].indexOf(cardId);
    if (pos < 0) fail('Thẻ không còn trên bàn');
    id = cardId;
    doc.market[tier][pos] = doc.decks[tier].shift() ?? null;
    doc.market[tier] = doc.market[tier].filter((x) => x != null);
  } else { id = doc.decks[tier].shift(); if (id == null) fail('Chồng bài hết'); }
  me.reserved.push(id);
  if (doc.bank.gold > 0) { doc.bank.gold--; me.tokens.gold++; }
  finishOrDiscard(doc);
}
function applyBuy(doc, me, cardId) {
  const card = CARD_BY_ID[cardId];
  if (!card) fail('Thẻ không hợp lệ');
  const inR = me.reserved.indexOf(cardId), inM = doc.market[card.tier].indexOf(cardId);
  if (inR < 0 && inM < 0) fail('Thẻ không có để mua');
  let gold = 0; const pay = zero();
  for (const c of COLORS) { const need = Math.max(0, card.cost[c] - me.bonus[c]); pay[c] = Math.min(need, me.tokens[c]); gold += need - pay[c]; }
  if (gold > me.tokens.gold) fail('Không đủ token');
  for (const c of COLORS) { me.tokens[c] -= pay[c]; doc.bank[c] += pay[c]; }
  me.tokens.gold -= gold; doc.bank.gold += gold;
  if (inR >= 0) me.reserved.splice(inR, 1);
  else { doc.market[card.tier][inM] = doc.decks[card.tier].shift() ?? null; doc.market[card.tier] = doc.market[card.tier].filter((x) => x != null); }
  me.cards.push(cardId); me.bonus[card.bonus]++; me.points += card.points;
  endTurn(doc);
}
function applyDiscard(doc, me, tokens) {
  if (total(tokens) !== doc.pending.count) fail('Trả sai số token');
  for (const c of Object.keys(tokens)) if (!Number.isInteger(tokens[c]) || tokens[c] < 0 || tokens[c] > me.tokens[c]) fail('Số token trả không hợp lệ');
  for (const c of Object.keys(tokens)) { me.tokens[c] -= tokens[c]; doc.bank[c] += tokens[c]; }
  doc.pending = null;
  endTurn(doc);
}

const stats = { moves: 0, ms: 0, maxMs: 0, hardMoves: 0, hardMs: 0, hardMax: 0, blocks: 0 };
function play(kinds) {
  const doc = newGame(kinds);
  const tokenSum = () => total(doc.bank) + doc.players.reduce((s, p) => s + total(p.tokens), 0);
  const T0 = tokenSum();
  let passes = 0;
  while (doc.status === 'playing') {
    if (doc.round > 100) return { hung: true, doc };
    const i = doc.turn, me = doc.players[i], hard = me.kind === 'hard';
    const t = performance.now();
    const mv = hard ? chooseHardMove(doc, i) : chooseBotMove(doc, i);
    const dt = performance.now() - t;
    stats.moves++; stats.ms += dt; stats.maxMs = Math.max(stats.maxMs, dt);
    if (hard) { stats.hardMoves++; stats.hardMs += dt; stats.hardMax = Math.max(stats.hardMax, dt); }
    if (mv.type === 'buy') applyBuy(doc, me, mv.cardId);
    else if (mv.type === 'take') applyTake(doc, me, mv.colors);
    else if (mv.type === 'reserve') applyReserve(doc, me, mv.tier, mv.cardId);
    else { passes++; endTurn(doc); }
    if (doc.pending) applyDiscard(doc, me, hard ? chooseHardDiscard(doc, i) : chooseDiscard(doc, i));
    if (total(me.tokens) > MAX_TOKENS) fail(`token > 10 (${total(me.tokens)})`);
    if (me.reserved.length > MAX_RESERVED) fail('giữ > 3');
    if (Object.values(doc.bank).some((x) => x < 0)) fail('ngân hàng âm');
    if (tokenSum() !== T0) fail('tổng token không bảo toàn');
  }
  return { doc, passes };
}

function series(label, makeKinds, games) {
  const wins = {}, rounds = [];
  let errors = 0, hung = 0, passes = 0;
  for (let g = 0; g < games; g++) {
    const kinds = makeKinds(g);
    try {
      const r = play(kinds);
      if (r.hung) { hung++; continue; }
      passes += r.passes;
      wins[r.doc.winner.kind] = (wins[r.doc.winner.kind] || 0) + 1;
      rounds.push(r.doc.round - 1);
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      errors++;
      if (errors <= 3) console.error(`  lỗi luật (${label}, ván ${g}): ${e.message}`);
    }
  }
  const avg = rounds.reduce((s, x) => s + x, 0) / Math.max(1, rounds.length);
  console.log(`${label}: ${games} ván · thắng ${JSON.stringify(wins)} · vòng TB ${avg.toFixed(1)} · lỗi luật ${errors} · treo ${hung} · bỏ lượt ${passes}`);
  return { wins, errors, hung, avg };
}

const t0 = performance.now();
// 2 người, đổi lượt đi trước mỗi ván.
const MULTI = ONLY === 'multi'; // SPL_ONLY=multi: chỉ chạy bàn 3–4 người khi dò
const skip = { wins: {}, errors: 0, hung: 0 };
const hve = MULTI ? skip : series('Khó vs Dễ (2 người)', (g) => (g % 2 ? ['hard', 'easy'] : ['easy', 'hard']), N);
if (ONLY && !MULTI) { const w = (hve.wins.hard || 0) / N; console.log(`Khó ${(w * 100).toFixed(1)}%`); process.exit(0); }
const hvh = MULTI ? skip : series('Khó vs Khó (2 người)', () => ['hard', 'hard'], Math.ceil(N / 2));
const eve = MULTI ? skip : series('Dễ vs Dễ (2 người)', () => ['easy', 'easy'], Math.ceil(N / 2));
const h3 = series('1 Khó vs 2 Dễ (3 người)', (g) => { const k = ['easy', 'easy', 'easy']; k[g % 3] = 'hard'; return k; }, Math.ceil(N / 2));
const h4 = series('1 Khó vs 3 Dễ (4 người)', (g) => { const k = ['easy', 'easy', 'easy', 'easy']; k[g % 4] = 'hard'; return k; }, Math.ceil(N / 2));
const rate = (hve.wins.hard || 0) / N;
console.log(`Khó thắng Dễ (2 người): ${(rate * 100).toFixed(1)}% · 1 Khó/3 người: ${(((h3.wins.hard || 0) / Math.ceil(N / 2)) * 100).toFixed(1)}% (ngẫu nhiên 33%) · 1 Khó/4 người: ${(((h4.wins.hard || 0) / Math.ceil(N / 2)) * 100).toFixed(1)}% (ngẫu nhiên 25%)`);
console.log(`Thời gian một nước: TB ${(stats.ms / stats.moves).toFixed(2)} ms (mọi bot) · Khó TB ${(stats.hardMs / Math.max(1, stats.hardMoves)).toFixed(2)} ms, chậm nhất ${stats.hardMax.toFixed(1)} ms · tổng ${((performance.now() - t0) / 1000).toFixed(1)} s`);
const bad = [hve, hvh, eve, h3, h4].reduce((s, r) => s + r.errors + r.hung, 0);
if (bad || rate <= 0.62 || stats.hardMax > 60) { console.error('FAIL'); process.exit(1); }
console.log('PASS');
