// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm nhanh bot Splendor mức Khó trên vài thế cờ dựng tay (node scripts/check-splendor-bot.mjs, thoát 1 nếu sai):
//  1) đối thủ 12 điểm đủ tiền mua thẻ 3 điểm (chạm 15) → bot Khó giữ / mua mất thẻ đó;
//  2) vòng cuối, đang thắng nhờ ít thẻ hơn → không mua thẻ 0 điểm (thêm thẻ là thua khi hoà điểm); có thẻ 1 điểm thì mua;
//  3) không gian lận: thẻ giữ úp của đối thủ lộ hay không thì nước đi như nhau;
//  4) token: mọi nước trả về hợp lệ, không bỏ lượt khi còn nước.
import { CARD_BY_ID } from '../src/splendorData.js';
import { chooseHardMove } from '../convex/splendorBotHard.js';
import { chooseBotMove } from '../convex/splendorBot.js';

let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`); if (!cond) fails++; };
const tok = (o = {}) => ({ w: 0, b: 0, g: 0, r: 0, k: 0, gold: 0, ...o });
const z = () => ({ w: 0, b: 0, g: 0, r: 0, k: 0 });
const player = (o) => ({ email: o.name, name: o.name, tokens: tok(o.tokens), bonus: { ...z(), ...o.bonus }, cards: o.cards || [], reserved: o.reserved || [], nobles: [], points: o.points || 0, left: false, bot: !!o.bot, level: o.bot ? 'hard' : undefined });
const doc = (o) => ({
  status: 'playing', turn: o.turn, round: 20, lastRound: !!o.lastRound, pending: null, nobles: o.nobles || [],
  bank: o.bank || { w: 4, b: 4, g: 4, r: 4, k: 4, gold: 5 },
  market: o.market, decks: { 1: [30, 31], 2: [120], 3: [215] }, players: o.players,
});
const cardsN = (n) => Array.from({ length: n }, (_, k) => 8 + k); // thẻ cấp 1 bất kỳ, chỉ để đếm số thẻ

// 1) Chặn nước thắng: thẻ 105 (onyx, 3 điểm, giá 6 onyx). Đối thủ 12 điểm có 6 onyx.
{
  const d = doc({ turn: 1, market: { 1: [0, 1, 2, 3], 2: [105, 106, 107, 108], 3: [200, 201, 202, 203] },
    players: [player({ name: 'Người', points: 12, tokens: { k: 6 }, cards: cardsN(9) }), player({ name: 'Bot', bot: true, points: 9, tokens: { w: 1, b: 1 }, cards: cardsN(7) })] });
  const mv = chooseHardMove(d, 1);
  ok((mv.type === 'reserve' || mv.type === 'buy') && mv.cardId === 105, `chặn thẻ chạm 15 của đối thủ: ${JSON.stringify(mv)}`);
}
// 1b) Đối thủ 10 điểm sắp mua thẻ 4 điểm cấp 3 (201: sapphire 4đ giá 7 trắng) mà bot cũng gần mua được → bot giữ/mua thẻ đó.
{
  const d = doc({ turn: 1, market: { 1: [0, 1, 2, 3], 2: [100, 106, 107, 108], 3: [200, 205, 202, 203] },
    players: [player({ name: 'Người', points: 11, tokens: { w: 7 }, cards: cardsN(9) }), player({ name: 'Bot', bot: true, points: 8, tokens: { w: 5, gold: 1 }, cards: cardsN(7) })] });
  const card = CARD_BY_ID[205];
  const mv = chooseHardMove(d, 1);
  ok(card.points === 4 && (mv.type === 'reserve' || mv.type === 'buy') && mv.cardId === 205, `giữ / mua thẻ 4 điểm đối thủ đủ tiền (đối thủ 11 điểm): ${JSON.stringify(mv)}`);
}
// 2) Vòng cuối, mình đi cuối, hoà 15 điểm: mình 8 thẻ, đối thủ 9 thẻ → đang thắng; thẻ 6 (0 điểm, giá 3 lục bảo) mua được.
{
  const base = () => ({ turn: 1, lastRound: true, market: { 1: [6, 0, 1, 2], 2: [106, 107, 108, 109], 3: [200, 201, 202, 203] },
    players: [player({ name: 'Người', points: 15, cards: cardsN(9) }), player({ name: 'Bot', bot: true, points: 15, tokens: { g: 3 }, cards: cardsN(8) })] });
  const mv = chooseHardMove(doc(base()), 1);
  ok(!(mv.type === 'buy' && mv.cardId === 6), `vòng cuối không mua thẻ 0 điểm khi đang thắng nhờ ít thẻ: ${JSON.stringify(mv)}`);
  // Có thêm thẻ 7 (1 điểm, giá 4 sapphire) mua được → mua thẻ 7.
  const b = base(); b.market[1] = [6, 7, 1, 2]; b.players[1].tokens = tok({ g: 3, b: 4 });
  const mv2 = chooseHardMove(doc(b), 1);
  ok(mv2.type === 'buy' && mv2.cardId === 7, `vòng cuối mua thẻ có điểm: ${JSON.stringify(mv2)}`);
}
// 3) Không gian lận: đối thủ giữ úp 2 thẻ. Lộ id hay che đi thì nước đi phải như nhau.
{
  const mk = (res) => doc({ turn: 1, market: { 1: [0, 1, 2, 3], 2: [100, 101, 102, 103], 3: [200, 204, 208, 212] },
    players: [player({ name: 'Người', points: 7, tokens: { r: 2, g: 2, w: 1 }, reserved: res, cards: cardsN(6) }), player({ name: 'Bot', bot: true, points: 6, tokens: { b: 2, k: 1 }, cards: cardsN(5) })] });
  const a = JSON.stringify(chooseHardMove(mk([216, 217]), 1)), b = JSON.stringify(chooseHardMove(mk([null, null]), 1));
  ok(a === b, `không nhìn thẻ giữ úp của đối thủ: ${a} = ${b}`);
}
// 4) Đầy 10 token, chợ không mua được: vẫn có nước (không bỏ lượt).
{
  const d = doc({ turn: 1, market: { 1: [0, 1, 2, 3], 2: [100, 101, 102, 103], 3: [200, 201, 202, 203] },
    players: [player({ name: 'Người', points: 3, cards: cardsN(3) }), player({ name: 'Bot', bot: true, points: 3, tokens: { w: 4, b: 4, gold: 2 }, cards: cardsN(3) })] });
  const mv = chooseHardMove(d, 1);
  ok(mv.type !== 'pass', `đầy 10 token vẫn có nước: ${JSON.stringify(mv)} (bot Dễ: ${JSON.stringify(chooseBotMove(d, 1))})`);
}
if (fails) { console.error(`${fails} lỗi`); process.exit(1); }
console.log('Tất cả PASS');
