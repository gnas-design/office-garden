// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bot Splendor: chọn nước đi bằng đánh giá tham lam có tính trước (không ngẫu nhiên), chạy trên server.
// Chỉ đọc trạng thái ván và trả về hành động; việc áp luật vẫn qua đúng các hàm của người chơi (convex/splendor.js),
// nên bot không thể đi sai luật.
//
// Ý tưởng:
//  - Giá trị một thẻ = điểm + tiến độ tới quý tộc trên bàn + độ hữu ích của bonus (giảm giá cho các thẻ đáng mua khác),
//    đầu ván ưu tiên gom bonus rẻ, cuối ván ưu tiên điểm.
//  - "Hiệu suất" = giá trị / (số lượt cần để đủ tiền + 1). Thẻ hiệu suất cao nhất là mục tiêu.
//  - Mua nếu đủ tiền và đáng mua; không thì lấy token đúng màu mục tiêu cần; giữ thẻ khi lấy token không giúp được,
//    khi thẻ quan trọng sắp mua được (lấy vàng), hoặc để chặn đối thủ sắp thắng.
import { CARD_BY_ID, NOBLE_BY_ID, COLORS, MAX_TOKENS, MAX_RESERVED, WIN_POINTS } from '../src/splendorData.js';

// Hệ số đánh giá (đã dò bằng mô phỏng hàng trăm ván).
export const W = { pts: 1.4, noble: 1.3, use: 0.07, early: 0.8, price: 0.12, wait: 1.6, reserveMin: 3, depth: 2, plan: 1 };
const sum = (o) => COLORS.reduce((s, c) => s + (o[c] || 0), 0);
const tokenCount = (p) => sum(p.tokens) + p.tokens.gold;

// Còn thiếu bao nhiêu mỗi màu (sau bonus và token đang có), và tổng thiếu sau khi dùng vàng.
function shortfall(p, card) {
  const m = {};
  let raw = 0;
  for (const c of COLORS) { m[c] = Math.max(0, card.cost[c] - p.bonus[c] - p.tokens[c]); raw += m[c]; }
  return { m, short: Math.max(0, raw - p.tokens.gold), raw };
}
const canAfford = (p, card) => shortfall(p, card).short === 0;

// Quý tộc mà người chơi sẽ nhận nếu có thêm bonus màu `color` (giống endTurn: quý tộc đầu tiên đủ điều kiện).
function nobleAfter(doc, p, color) {
  const bonus = { ...p.bonus, [color]: p.bonus[color] + 1 };
  return doc.nobles.map((id) => NOBLE_BY_ID[id]).find((nb) => COLORS.every((c) => bonus[c] >= nb.req[c]));
}

function cardValue(doc, p, card, visible) {
  const owned = sum(p.bonus);
  const late = Math.min(1, (p.points + owned / 2) / WIN_POINTS); // 0 đầu ván → 1 cuối ván
  let v = card.points * (W.pts + late);
  // Tiến độ tới quý tộc: màu này còn thiếu cho quý tộc nào thì cộng, quý tộc càng gần càng đáng.
  for (const id of doc.nobles) {
    const nb = NOBLE_BY_ID[id];
    if (p.bonus[card.bonus] >= nb.req[card.bonus]) continue;
    const remaining = COLORS.reduce((s, c) => s + Math.max(0, nb.req[c] - p.bonus[c]), 0);
    v += (3 / Math.max(1, remaining)) * W.noble;
  }
  // Bonus giảm giá cho các thẻ khác đang thấy (chợ + thẻ mình giữ).
  let use = 0;
  for (const o of visible) if (o.id !== card.id && o.cost[card.bonus] > p.bonus[card.bonus]) use += (o.points + 0.6) * W.use;
  v += Math.min(1.4, use) * (1 - late * 0.6);
  if (owned < 7) v += W.early * (1 - late); // đầu ván: có thêm bonus nào cũng quý
  return v;
}

// Điểm của việc mua ngay thẻ này.
function buyScore(doc, p, card, visible) {
  const noble = nobleAfter(doc, p, card.bonus);
  const gain = card.points + (noble ? noble.points : 0);
  let s = cardValue(doc, p, card, visible) + (noble ? 4 : 0);
  if (p.points + gain >= WIN_POINTS) s += 100; // nước thắng
  if (doc.lastRound) s += gain * 10;           // vòng cuối: vét điểm
  // Mua bằng nhiều vàng là phí vàng.
  s -= Math.max(0, shortfall({ ...p, tokens: { ...p.tokens, gold: 0 } }, card).raw) * 0.15;
  return s;
}

// Muốn màu nào bao nhiêu (theo vài mục tiêu đầu).
function colorWants(targets) {
  const want = Object.fromEntries(COLORS.map((c) => [c, 0]));
  targets.slice(0, 3).forEach((t, k) => {
    const w = [1, 0.45, 0.2][k];
    for (const c of COLORS) want[c] += w * Math.min(t.sf.m[c], 4);
  });
  return want;
}

function pickGems(doc, p, targets) {
  if (!targets.length) return null;
  const want = colorWants(targets);
  let room = MAX_TOKENS - tokenCount(p);
  if (room <= 0) {
    // Đầy 10 token: vẫn "đổi" được — lấy màu đang cần rồi trả lại màu thừa (chooseDiscard bỏ màu ít cần nhất).
    const spare = COLORS.reduce((s, c) => s + (want[c] === 0 ? p.tokens[c] : 0), 0);
    if (!spare) return null;
    room = Math.min(3, spare);
  }
  const best = targets[0].sf.m;
  const missing = COLORS.filter((c) => best[c] > 0);
  // Chỉ thiếu 1 màu mà cần ≥ 2: lấy 2 token cùng màu (ngân hàng còn ≥ 4).
  if (missing.length === 1 && best[missing[0]] >= 2 && doc.bank[missing[0]] >= 4 && room >= 2) return [missing[0], missing[0]];
  // Thiếu đúng 2 màu, một màu thiếu ≥ 2: 2 cùng màu đó nhanh hơn rải 3 màu.
  if (missing.length === 2 && room >= 2) {
    const big = missing.find((c) => best[c] >= 2 && doc.bank[c] >= 4);
    const small = missing.find((c) => c !== big);
    if (big && best[small] <= 1 && (p.tokens.gold > 0 || best[small] === 0)) return [big, big];
  }
  const avail = COLORS.filter((c) => doc.bank[c] > 0);
  let pick = avail.filter((c) => want[c] > 0).sort((a, b) => want[b] - want[a]).slice(0, 3);
  if (!pick.length) {
    // Mục tiêu không cần màu nào còn trong ngân hàng: 2 cùng màu của màu cần nhất nếu được.
    const c2 = COLORS.filter((c) => want[c] > 0 && doc.bank[c] >= 4).sort((a, b) => want[b] - want[a])[0];
    if (c2 && room >= 2) return [c2, c2];
    return null;
  }
  // Còn chỗ thì lấy thêm màu mình đang ít nhất (dự trữ), nhưng không lấy quá chỗ trống.
  if (pick.length < 3 && room > pick.length) {
    const extra = avail.filter((c) => !pick.includes(c)).sort((a, b) => (p.bonus[a] + p.tokens[a]) - (p.bonus[b] + p.tokens[b]));
    pick = [...pick, ...extra].slice(0, Math.min(3, room));
  }
  return pick.slice(0, Math.max(1, Math.min(3, room)));
}

// Trả bớt token (khi vượt 10): bỏ màu ít cần nhất, giữ vàng tới cùng.
export function chooseDiscard(doc, i) {
  const p = doc.players[i];
  const count = doc.pending?.count ?? 0;
  const targets = rankTargets(doc, p);
  const want = colorWants(targets);
  const left = { ...p.tokens };
  const out = { w: 0, b: 0, g: 0, r: 0, k: 0, gold: 0 };
  for (let n = 0; n < count; n++) {
    const c = COLORS.filter((x) => left[x] > 0).sort((a, b) => (want[a] - left[a] * 0.01) - (want[b] - left[b] * 0.01))[0] || 'gold';
    left[c]--; out[c]++;
  }
  return out;
}

function rankTargets(doc, p) {
  const market = [1, 2, 3].flatMap((t) => doc.market[t]).map((id) => CARD_BY_ID[id]);
  const reserved = p.reserved.filter((id) => id != null).map((id) => CARD_BY_ID[id]);
  const visible = [...market, ...reserved];
  return visible.map((card) => {
    const sf = shortfall(p, card);
    const turns = Math.ceil(sf.short / 3);
    // Giá tiền thật sau bonus (token phải bỏ ra): thẻ rẻ so với giá trị thì đáng nhắm hơn.
    const price = COLORS.reduce((s, c) => s + Math.max(0, card.cost[c] - p.bonus[c]), 0);
    const eff = cardValue(doc, p, card, visible) / (turns + 1 + price * W.price) + (reserved.includes(card) ? 0.15 : 0);
    return { card, sf, turns, price, mine: reserved.includes(card), eff };
  }).sort((a, b) => b.eff - a.eff);
}

// Trả về { type: 'buy', cardId } | { type: 'take', colors } | { type: 'reserve', tier, cardId? } | { type: 'pass' }.
function heuristicMove(doc, i) {
  const p = doc.players[i];
  const market = [1, 2, 3].flatMap((t) => doc.market[t]).map((id) => CARD_BY_ID[id]);
  const reserved = p.reserved.filter((id) => id != null).map((id) => CARD_BY_ID[id]);
  const visible = [...market, ...reserved];
  const targets = rankTargets(doc, p);
  const buys = visible.filter((c) => canAfford(p, c)).map((c) => ({ c, s: buyScore(doc, p, c, visible) })).sort((a, b) => b.s - a.s);
  const canReserve = p.reserved.length < MAX_RESERVED;

  // 1) Nước thắng / vòng cuối: mua thẻ nhiều điểm nhất có thể.
  if (buys[0] && buys[0].s >= 100) return { type: 'buy', cardId: buys[0].c.id };
  if (doc.lastRound && buys.length) return { type: 'buy', cardId: buys[0].c.id };

  // 2) Chặn: đối thủ mua được một thẻ trên chợ mà đủ để chạm 15 điểm -> mình mua trước hoặc giữ mất thẻ đó.
  const opps = doc.players.filter((q, j) => j !== i && !q.left);
  for (const card of market) {
    const threat = opps.some((q) => canAfford(q, card) && q.points + card.points + (nobleAfter(doc, q, card.bonus)?.points || 0) >= WIN_POINTS);
    if (!threat || card.points < 2) continue;
    if (canAfford(p, card)) return { type: 'buy', cardId: card.id };
    if (canReserve) return { type: 'reserve', tier: card.tier, cardId: card.id };
  }

  // 3) Mua nếu đáng: so với hiệu suất của mục tiêu tốt nhất.
  const best = targets[0];
  if (buys.length) {
    const b = buys[0];
    // Mặc định mua (bonus tích sớm rất lợi), trừ khi lượt sau mua được một mục tiêu tốt hơn hẳn mà mua bây giờ làm chậm nó.
    const waitFor = best && best.card.id !== b.c.id && best.turns <= 1 && cardValue(doc, p, best.card, visible) > b.s * W.wait && tokenCount(p) < 8;
    if (!waitFor) return { type: 'buy', cardId: b.c.id };
  }

  // 4) Giữ thẻ đáng giá khi gần mua được (vàng bù phần thiếu) và thẻ đó có điểm.
  if (canReserve && best && !best.mine && best.card.points >= W.reserveMin && best.sf.short > 0 && best.sf.short <= 2 && doc.bank.gold > 0) {
    return { type: 'reserve', tier: best.card.tier, cardId: best.card.id };
  }

  // 5) Lấy token cho mục tiêu.
  const colors = pickGems(doc, p, targets);
  if (colors) return { type: 'take', colors };

  // 6) Không lấy được token có ích: giữ mục tiêu (lấy vàng), hoặc giữ thẻ úp cấp cao.
  if (canReserve) {
    const r = targets.find((t) => !t.mine);
    if (r) return { type: 'reserve', tier: r.card.tier, cardId: r.card.id };
    const tier = [3, 2, 1].find((t) => (doc.decks?.[t]?.length ?? 0) > 0);
    if (tier) return { type: 'reserve', tier };
  }
  if (buys.length) return { type: 'buy', cardId: buys[0].c.id };
  // 7) Đầy token mà màu nào cũng "cần": vẫn đổi 1 token màu cần nhất (trả lại màu ít cần nhất) thay vì bỏ lượt.
  const want = colorWants(targets);
  const swap = COLORS.filter((c) => doc.bank[c] > 0).sort((a, b) => want[b] - want[a])[0];
  if (swap && targets.length) return { type: 'take', colors: [swap] };
  // 8) Đường cùng: lấy bất kỳ màu nào còn (không vượt chỗ trống), không được thì bỏ lượt.
  const room = MAX_TOKENS - tokenCount(p);
  const any = COLORS.filter((c) => doc.bank[c] > 0).slice(0, Math.max(1, Math.min(3, room)));
  if (any.length && room > 0) return { type: 'take', colors: any };
  return { type: 'pass' };
}

// ---------------------------------------------------------------------------
// Tính trước vài lượt của chính mình: mỗi nước ứng viên được "đi thử" thêm W.depth lượt theo heuristic trên bản sao
// (bỏ qua đối thủ, chợ không lật thẻ mới), rồi chấm theo điểm + máy bonus đạt được, đạt sớm thì hơn.
// ---------------------------------------------------------------------------
function cloneDoc(doc) {
  return {
    ...doc,
    players: doc.players.map((p) => ({ ...p, tokens: { ...p.tokens }, bonus: { ...p.bonus }, reserved: [...p.reserved], cards: [...p.cards], nobles: [...(p.nobles || [])] })),
    bank: { ...doc.bank }, market: { 1: [...doc.market[1]], 2: [...doc.market[2]], 3: [...doc.market[3]] }, nobles: [...doc.nobles],
    decks: { 1: [], 2: [], 3: [] }, pending: null,
  };
}
// Áp nước đi lên bản sao (luật giống server, chỉ cho riêng người i).
function applySim(d, i, mv) {
  const p = d.players[i];
  if (mv.type === 'buy') {
    const card = CARD_BY_ID[mv.cardId];
    let gold = 0;
    for (const c of COLORS) { const need = Math.max(0, card.cost[c] - p.bonus[c]); const pay = Math.min(need, p.tokens[c]); p.tokens[c] -= pay; d.bank[c] += pay; gold += need - pay; }
    p.tokens.gold -= gold; d.bank.gold += gold;
    p.bonus[card.bonus]++; p.points += card.points; p.cards.push(card.id);
    p.reserved = p.reserved.filter((x) => x !== card.id);
    d.market[card.tier] = d.market[card.tier].filter((x) => x !== card.id);
    const nb = d.nobles.map((id) => NOBLE_BY_ID[id]).find((n) => COLORS.every((c) => p.bonus[c] >= n.req[c]));
    if (nb) { d.nobles = d.nobles.filter((id) => id !== nb.id); p.points += nb.points; p.nobles.push(nb.id); }
  } else if (mv.type === 'take') {
    for (const c of mv.colors) { if (d.bank[c] <= 0) return false; d.bank[c]--; p.tokens[c]++; }
  } else if (mv.type === 'reserve') {
    if (mv.cardId == null) return false; // thẻ úp: không biết trước, không mô phỏng
    d.market[mv.tier] = d.market[mv.tier].filter((x) => x !== mv.cardId);
    p.reserved.push(mv.cardId);
    if (d.bank.gold > 0) { d.bank.gold--; p.tokens.gold++; }
  } else return true;
  const over = tokenCount(p) - MAX_TOKENS;
  if (over > 0) {
    d.pending = { type: 'discard', count: over };
    const out = chooseDiscard(d, i);
    for (const c of Object.keys(out)) { p.tokens[c] -= out[c]; d.bank[c] += out[c]; }
    d.pending = null;
  }
  return true;
}
function planScore(d, i, firstPoints) {
  const p = d.players[i];
  const late = Math.min(1, (p.points + sum(p.bonus) / 2) / WIN_POINTS);
  return p.points * 10 + sum(p.bonus) * 3.2 * (1 - late * 0.7) + tokenCount(p) * 0.35 + p.tokens.gold * 0.4 + firstPoints;
}

export function chooseBotMove(doc, i) {
  const h = heuristicMove(doc, i);
  if (!W.plan || h.type === 'pass') return h;
  const p = doc.players[i];
  // Nước bắt buộc (thắng ngay, vòng cuối, chặn đối thủ sắp thắng) do heuristic quyết, không cần tính.
  if (h.type === 'buy') {
    const card = CARD_BY_ID[h.cardId];
    if (doc.lastRound || p.points + card.points + (nobleAfter(doc, p, card.bonus)?.points || 0) >= WIN_POINTS) return h;
  }
  const market = [1, 2, 3].flatMap((t) => doc.market[t]).map((id) => CARD_BY_ID[id]);
  const reserved = p.reserved.filter((x) => x != null).map((id) => CARD_BY_ID[id]);
  const targets = rankTargets(doc, p);
  const want = colorWants(targets);
  // Ứng viên: nước heuristic, mọi thẻ mua được, vài kiểu lấy token theo màu cần, giữ 2 mục tiêu đầu.
  const cands = [h];
  for (const c of [...market, ...reserved]) if (canAfford(p, c)) cands.push({ type: 'buy', cardId: c.id });
  const avail = COLORS.filter((c) => doc.bank[c] > 0).sort((a, b) => want[b] - want[a]);
  if (avail.length >= 3) cands.push({ type: 'take', colors: avail.slice(0, 3) }, { type: 'take', colors: [avail[0], avail[1], avail[3] ?? avail[2]].filter((x, k, a) => a.indexOf(x) === k) });
  for (const c of avail.slice(0, 3)) if (doc.bank[c] >= 4) cands.push({ type: 'take', colors: [c, c] });
  if (p.reserved.length < MAX_RESERVED) for (const t of targets.filter((t) => !t.mine).slice(0, 2)) cands.push({ type: 'reserve', tier: t.card.tier, cardId: t.card.id });
  const seen = new Set();
  let best = h, bestS = -Infinity;
  for (const mv of cands) {
    const key = JSON.stringify(mv);
    if (seen.has(key)) continue;
    seen.add(key);
    const d = cloneDoc(doc);
    if (!applySim(d, i, mv)) continue;
    const firstPoints = (d.players[i].points - p.points) * 0.5; // điểm có ngay lượt này: thưởng thêm chút (chắc ăn hơn)
    let acc = 0;
    for (let k = 0; k < W.depth; k++) {
      const m2 = heuristicMove(d, i);
      if (m2.type === 'pass' || !applySim(d, i, m2)) break;
      acc += planScore(d, i, 0) * 0.02; // đạt sớm thì cộng dồn nhiều hơn
    }
    const sc = planScore(d, i, firstPoints) + acc;
    if (sc > bestS) { bestS = sc; best = mv; }
  }
  return best;
}

// Dùng lại cho bot mức Khó (convex/splendorBotHard.js). Bot cũ (mức Dễ) giữ nguyên, chỉ thêm dòng xuất này.
export const _bot = { heuristicMove, rankTargets, applySim, cloneDoc, planScore, shortfall, canAfford, nobleAfter, colorWants, tokenCount, sum };
