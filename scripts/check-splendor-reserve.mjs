// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm hàm thuần detectReserves / detectBuys / detectTakes (src/splendorDiff.js): suy ra nước "giữ thẻ", "mua thẻ", "lấy đá"
// từ hai bản doc splendor:get.
// Chạy: node scripts/check-splendor-reserve.mjs (thoát 1 nếu sai).
import { detectReserves, detectBuys, detectTakes } from '../src/splendorDiff.js';

let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`); if (!cond) fails++; };
const tok = (o = {}) => ({ w: 0, b: 0, g: 0, r: 0, k: 0, gold: 0, ...o });
const pl = (name, o = {}) => ({ email: `${name}@x`, name, tokens: tok(o.tokens), cards: o.cards || [], reserved: o.reserved || [], nobles: [], points: 0 });
const base = (o = {}) => ({
  status: 'playing', turn: 0, bank: { w: 4, b: 4, g: 4, r: 4, k: 4, gold: 5 },
  market: { 1: [0, 1, 2, 3], 2: [100, 101, 102, 103], 3: [200, 201, 202, 203] }, deckCounts: { 1: 30, 2: 20, 3: 10 },
  players: [pl('An'), pl('Bot')], ...o,
});
const clone = (d) => JSON.parse(JSON.stringify(d));

// 1) Người khác (thẻ úp với mình) giữ thẻ 101 từ hàng mở cấp 2; ô đó bổ sung thẻ 104 từ chồng.
{
  const prev = base({ turn: 1 });
  const doc = clone(prev);
  doc.turn = 0; doc.market[2] = [100, 104, 102, 103]; doc.deckCounts[2] = 19; doc.bank.gold = 4;
  doc.players[1].reserved = [null]; doc.players[1].tokens.gold = 1;
  const ev = detectReserves(prev, doc);
  ok(ev.length === 1 && ev[0].name === 'Bot' && ev[0].cardId === 101 && ev[0].tier === 2 && ev[0].slot === 1 && !ev[0].fromDeck && ev[0].gold && ev[0].index === 1, `giữ từ hàng mở: ${JSON.stringify(ev)}`);
}
// 2) Người khác giữ úp từ chồng cấp 3 (hàng mở không đổi), ngân hàng hết vàng: không nhận vàng.
{
  const prev = base({ turn: 1, bank: { w: 4, b: 4, g: 4, r: 4, k: 4, gold: 0 } });
  const doc = clone(prev);
  doc.turn = 0; doc.deckCounts[3] = 9; doc.players[1].reserved = [null];
  const ev = detectReserves(prev, doc);
  ok(ev.length === 1 && ev[0].fromDeck && ev[0].tier === 3 && ev[0].cardId == null && !ev[0].gold, `giữ từ chồng: ${JSON.stringify(ev)}`);
}
// 3) Mình giữ thẻ 2 (biết id thật), chồng cấp 1 đã hết nên hàng mở cấp 1 co lại còn 3 thẻ.
{
  const prev = base({ deckCounts: { 1: 0, 2: 20, 3: 10 } });
  const doc = clone(prev);
  doc.turn = 1; doc.market[1] = [0, 1, 3]; doc.players[0].reserved = [2]; doc.players[0].tokens.gold = 1; doc.bank.gold = 4;
  const ev = detectReserves(prev, doc);
  ok(ev.length === 1 && ev[0].cardId === 2 && ev[0].slot === 2 && ev[0].ownId === 2 && ev[0].tier === 1, `mình giữ từ hàng mở: ${JSON.stringify(ev)}`);
}
// 4) Mình giữ úp từ chồng cấp 2 (thấy id 150 nhưng animation không lộ mặt: fromDeck).
{
  const prev = base();
  const doc = clone(prev);
  doc.turn = 1; doc.deckCounts[2] = 19; doc.players[0].reserved = [120]; doc.players[0].tokens.gold = 1; doc.bank.gold = 4;
  const ev = detectReserves(prev, doc);
  ok(ev.length === 1 && ev[0].fromDeck && ev[0].tier === 2 && ev[0].cardId == null && ev[0].ownId === 120, `mình giữ từ chồng: ${JSON.stringify(ev)}`);
}
// 5) Mua thẻ từ hàng mở (không giữ): không có sự kiện; mua thẻ đang giữ: không có sự kiện.
{
  const prev = base({ turn: 1, players: [pl('An'), pl('Bot', { reserved: [null] })] });
  const doc = clone(prev);
  doc.turn = 0; doc.market[1] = [0, 9, 2, 3]; doc.deckCounts[1] = 29; doc.players[1].cards = [1];
  ok(detectReserves(prev, doc).length === 0, 'mua từ hàng mở: không báo giữ');
  const doc2 = clone(prev);
  doc2.turn = 0; doc2.players[1].reserved = []; doc2.players[1].cards = [57];
  ok(detectReserves(prev, doc2).length === 0, 'mua thẻ đang giữ: không báo giữ');
}
// 6) Lấy đá, lần đầu nạp (prev null), sảnh -> chơi (ván mới): không báo.
{
  const prev = base();
  const doc = clone(prev); doc.turn = 1; doc.players[0].tokens.r = 1; doc.bank.r = 3;
  ok(detectReserves(prev, doc).length === 0, 'lấy đá: không báo');
  ok(detectReserves(null, doc).length === 0, 'lần đầu nạp: không báo');
  const lobby = { ...clone(prev), status: 'lobby' };
  const started = clone(prev); started.players[1].reserved = [null];
  ok(detectReserves(lobby, started).length === 0, 'sảnh -> ván mới: không báo');
}
// 7) Nước cuối ván (playing -> over) vẫn báo; hai nước dồn một lần cập nhật (hiếm): hai sự kiện, nguồn không trùng.
{
  const prev = base({ turn: 1 });
  const doc = clone(prev);
  doc.status = 'over'; doc.market[3] = [200, 204, 202, 203]; doc.deckCounts[3] = 9; doc.deckCounts[1] = 29;
  doc.players[1].reserved = [null]; doc.players[0].reserved = [null];
  const ev = detectReserves(prev, doc);
  ok(ev.length === 2 && ev[0].name === 'Bot' && ev[0].cardId === 201 && ev[1].fromDeck && ev[1].tier === 1, `hai nước dồn: ${JSON.stringify(ev)}`);
}

// 8) Mua thẻ 101 từ hàng mở (trả 2 đỏ + 1 vàng), có 1 quý tộc ghé.
{
  const prev = base({ turn: 1, players: [pl('An'), pl('Bot', { tokens: { r: 3, gold: 1 } })] });
  const doc = clone(prev);
  doc.turn = 0; doc.market[2] = [100, 104, 102, 103]; doc.deckCounts[2] = 19;
  doc.players[1].cards = [101]; doc.players[1].tokens = tok({ r: 1 }); doc.players[1].nobles = [300]; doc.bank.r += 2; doc.bank.gold += 1;
  const ev = detectBuys(prev, doc);
  ok(ev.length === 1 && ev[0].cardId === 101 && ev[0].slot === 1 && !ev[0].fromReserved && ev[0].paid.r === 2 && ev[0].paid.gold === 1 && ev[0].nobles === 1 && ev[0].index === 1, `mua từ hàng mở: ${JSON.stringify(ev)}`);
  ok(detectReserves(prev, doc).length === 0, 'mua từ hàng mở: không nhầm thành giữ');
}
// 9) Người khác mua thẻ đang giữ (thẻ giữ úp: null) -> fromReserved, resSlot 0; mình mua thẻ giữ thứ 2 -> resSlot 1.
{
  const prev = base({ turn: 1, players: [pl('An', { reserved: [5, 120] }), pl('Bot', { reserved: [null, null] })] });
  const doc = clone(prev);
  doc.turn = 0; doc.players[1].reserved = [null]; doc.players[1].cards = [10];
  const ev = detectBuys(prev, doc);
  ok(ev.length === 1 && ev[0].fromReserved && ev[0].resSlot === 0 && ev[0].cardId === 10, `người khác mua thẻ giữ: ${JSON.stringify(ev)}`);
  const doc2 = clone(prev);
  doc2.turn = 1; doc2.players[0].reserved = [5]; doc2.players[0].cards = [120];
  const ev2 = detectBuys(prev, doc2);
  ok(ev2.length === 1 && ev2[0].fromReserved && ev2[0].resSlot === 1 && ev2[0].index === 0, `mình mua thẻ giữ: ${JSON.stringify(ev2)}`);
}
// 10) Không có mua: giữ thẻ, lấy đá, lần đầu nạp, ván mới.
{
  const prev = base({ turn: 1 });
  const doc = clone(prev); doc.players[1].reserved = [null]; doc.deckCounts[3] = 9;
  ok(detectBuys(prev, doc).length === 0, 'giữ thẻ: không báo mua');
  ok(detectBuys(null, doc).length === 0, 'lần đầu nạp: không báo mua');
  const lobby = { ...clone(prev), status: 'lobby' }; const started = clone(prev); started.players[0].cards = [1];
  ok(detectBuys(lobby, started).length === 0, 'sảnh -> ván mới: không báo mua');
}

// 11) Lấy đá: 3 khác màu, 2 cùng màu (bot lấy rồi trả bớt 1 ngay trong cùng nước vẫn báo phần đã lấy); giữ / mua / trả đá: không báo lấy.
{
  const prev = base({ turn: 1 });
  const d3 = clone(prev); d3.turn = 0; for (const c of ['w', 'g', 'k']) { d3.players[1].tokens[c] = 1; d3.bank[c] = 3; }
  const e3 = detectTakes(prev, d3);
  ok(e3.length === 1 && e3[0].name === 'Bot' && e3[0].gems.map((g) => g.join('')).join() === 'w1,g1,k1', `lấy 3 đá: ${JSON.stringify(e3)}`);
  const d2 = clone(prev); d2.turn = 0; d2.players[1].tokens.r = 2; d2.bank.r = 2;
  const e2 = detectTakes(prev, d2);
  ok(e2.length === 1 && e2[0].gems.length === 1 && e2[0].gems[0][0] === 'r' && e2[0].gems[0][1] === 2, `lấy 2 đá đỏ: ${JSON.stringify(e2)}`);
  const giu = clone(prev); giu.players[1].reserved = [null]; giu.players[1].tokens.gold = 1; giu.bank.gold = 4; giu.deckCounts[3] = 9;
  ok(detectTakes(prev, giu).length === 0, 'giữ thẻ (+vàng): không báo lấy đá');
  const tra = clone(base({ turn: 1, players: [pl('An'), pl('Bot', { tokens: { r: 4 } })] })); const tra2 = clone(tra); tra2.players[1].tokens.r = 3; tra2.bank.r = 5;
  ok(detectTakes(tra, tra2).length === 0, 'trả đá thừa: không báo lấy');
  ok(detectTakes(null, d3).length === 0, 'lần đầu nạp: không báo lấy');
}

console.log(fails ? `\n${fails} FAIL` : '\nPASS hết');
process.exit(fails ? 1 : 0);
