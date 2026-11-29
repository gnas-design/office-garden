// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bot Splendor mức Khó (players[].level === 'hard', từ 06/11/2026): ngoài tối đa điểm của mình còn CHẶN đối thủ. Chạy trên
// server như bot Dễ (convex/splendorBot.js, giữ nguyên), chỉ trả về hành động; áp luật vẫn qua đúng applyTake/Reserve/Buy của
// người chơi nên không thể đi sai luật.
//
// Chỉ dùng thông tin công khai: trước khi tính, ván được che như người chơi thấy (thẻ giữ của người khác thành null, chồng bài
// úp chỉ còn số lượng). Không đoán bài úp, không nhìn thẻ giữ úp của người khác.
//
// Cách chọn nước: liệt kê ứng viên (bộ "của mình" như bot Dễ + mọi nước mua / lấy token / giữ từng thẻ trên chợ nhưng các nước
// thêm này chỉ được xét khi chúng chặn được, tức giảm mối đe doạ ≥ H.minBlock điểm). Mỗi ứng viên được chấm:
//   kế hoạch của mình: đi thử nước đó, rồi thử MỌI nước "của mình" ở lượt kế (lấy nhánh tốt nhất), thêm H.depth − 1 lượt
//                      heuristic, chấm như bot Dễ (điểm × 10 + bonus + token);
//   − H.opp  × 10 × điểm đối thủ lấy được ngay lượt sau (mỗi người còn lại đi một nước theo heuristic của bot Dễ, chỉ với thông
//              tin công khai của họ), + H.oppWin nếu nước đó đưa họ chạm 15;
//   − H.block × 10 × mối đe doạ (threat): điểm lớn nhất họ lấy được ngay (thẻ trên chợ đủ tiền, kể cả quý tộc ghé) + một phần
//              điểm lấy được sau một lượt lấy token (ngân hàng còn đủ màu), gấp H.urgent khi họ ≥ 12 điểm, cộng H.winNow /
//              H.win2 nếu họ có nước chạm 15 ngay / sau một lượt token;
//   − H.junk nếu là giữ một thẻ ngoài 4 mục tiêu đầu của mình (tốn một ô giữ chỉ để chặn).
// Nhờ vậy bot tự biết: mua trước / giữ chỗ thẻ đối thủ sắp mua (nhất là thẻ nhiều điểm, thẻ chạm 15, thẻ mang quý tộc tới), lấy
// màu ngân hàng đang cạn mà đối thủ cần, đối thủ sắp thắng thì ưu tiên chặn hơn tăng điểm riêng. Chạm 15 được thì luôn chạm,
// chọn nước có thứ hạng cuối tốt nhất; vòng cuối tính ai thắng theo luật hoà (nhiều điểm, rồi ít thẻ phát triển hơn).
// Token thừa: trả như bot Dễ (bỏ màu ít cần nhất, giữ vàng tới cùng); nước làm phải trả token thì kế hoạch tự thấy không lợi.
import { CARD_BY_ID, COLORS, MAX_TOKENS, MAX_RESERVED, WIN_POINTS } from '../src/splendorData.js';
import { _bot } from './splendorBot.js';

const { heuristicMove, rankTargets, applySim, cloneDoc, planScore, shortfall, canAfford, nobleAfter, colorWants, tokenCount } = _bot;

// Hệ số (dò bằng scripts/sim-splendor-bot.mjs).
export const H = { opp: 0.7, oppWin: 60, block: 0.4, next: 0.35, winNow: 12, win2: 3, urgent: 1.6, mid: 1, low: 0.5, minBlock: 1, junk: 6, depth: 2, acc: 0.02, first: 0.5, maxCands: 80, oppProg: 1, budget: 400 };

const marketCards = (d) => [1, 2, 3].flatMap((t) => d.market[t]).filter((id) => id != null).map((id) => CARD_BY_ID[id]);
const gainOf = (d, q, card) => card.points + (nobleAfter(d, q, card.bonus)?.points || 0);

// Ván như người chơi thứ i nhìn thấy.
export function publicView(doc, i) {
  const cnt = (t) => ({ length: doc.decks?.[t]?.length ?? doc.deckCounts?.[t] ?? 0 });
  return {
    ...doc,
    decks: { 1: cnt(1), 2: cnt(2), 3: cnt(3) },
    players: doc.players.map((p, j) => (j === i ? p : { ...p, reserved: p.reserved.map(() => null) })),
  };
}

// Sau đúng một lượt lấy token (ngân hàng d.bank), q có mua được thẻ không. Vàng q đang có bù các màu thiếu nhiều nhất.
function affordAfterTake(d, q, card) {
  const m = { ...shortfall(q, card).m };
  let g = q.tokens.gold;
  while (g > 0) {
    let c = null;
    for (const x of COLORS) if (m[x] > 0 && (!c || m[x] > m[c])) c = x;
    if (!c) break;
    m[c]--; g--;
  }
  const miss = COLORS.filter((c) => m[c] > 0);
  if (!miss.length) return true;
  if (miss.length === 1 && m[miss[0]] === 2) return d.bank[miss[0]] >= 4;
  return miss.length <= 3 && miss.every((c) => m[c] === 1 && d.bank[c] > 0);
}

// Mối đe doạ (đơn vị: điểm) của các đối thủ còn được đi trước lượt sau của mình.
function threat(d, i) {
  const market = marketCards(d);
  let total = 0;
  d.players.forEach((q, j) => {
    if (j === i || q.left) return;
    if (d.lastRound && j < i) return; // vòng cuối: người đứng trước mình đã đi xong
    let now = 0, next = 0;
    for (const card of market) {
      const g = gainOf(d, q, card);
      if (!g) continue;
      if (canAfford(q, card)) now = Math.max(now, g);
      else if (g > next && affordAfterTake(d, q, card)) next = g;
    }
    const urg = q.points >= 12 ? H.urgent : q.points >= 8 ? H.mid : H.low;
    total += urg * (now + H.next * Math.max(0, next - now));
    if (q.points + now >= WIN_POINTS) total += H.winNow;
    else if (q.points + next >= WIN_POINTS) total += H.win2;
  });
  return total;
}

// Bộ nước "của mình" như bước tính trước của bot Dễ: nước heuristic, mọi thẻ mua được, vài kiểu lấy token theo màu cần, giữ 2
// mục tiêu đầu.
function baseCandidates(d, i, h, targets) {
  const p = d.players[i];
  const want = colorWants(targets);
  const out = [h];
  for (const c of [...marketCards(d), ...p.reserved.filter((x) => x != null).map((id) => CARD_BY_ID[id])]) if (canAfford(p, c)) out.push({ type: 'buy', cardId: c.id });
  const avail = COLORS.filter((c) => d.bank[c] > 0).sort((a, b) => want[b] - want[a]);
  if (avail.length >= 3) out.push({ type: 'take', colors: avail.slice(0, 3) }, { type: 'take', colors: [avail[0], avail[1], avail[3] ?? avail[2]].filter((x, k, a) => a.indexOf(x) === k) });
  for (const c of avail.slice(0, 3)) if (d.bank[c] >= 4) out.push({ type: 'take', colors: [c, c] });
  if (p.reserved.length < MAX_RESERVED) for (const t of targets.filter((t) => !t.mine).slice(0, 2)) out.push({ type: 'reserve', tier: t.card.tier, cardId: t.card.id });
  return out;
}

// Các nước thêm (chỉ xét khi chặn được): mọi tổ hợp lấy token hợp lệ, giữ từng thẻ trên chợ.
function blockCandidates(d, i) {
  const p = d.players[i];
  const out = [];
  const avail = COLORS.filter((c) => d.bank[c] > 0);
  const room = MAX_TOKENS - tokenCount(p);
  // 3 màu khác nhau (ít hơn khi ngân hàng thiếu màu, hoặc vừa đủ chỗ trống để khỏi phải trả lại).
  const n = Math.min(3, avail.length);
  const ok = (k) => k === n || (k < n && k >= room && room > 0);
  for (let a = 0; a < avail.length; a++) {
    if (ok(1)) out.push({ type: 'take', colors: [avail[a]] });
    for (let b = a + 1; b < avail.length; b++) {
      if (ok(2)) out.push({ type: 'take', colors: [avail[a], avail[b]] });
      for (let c = b + 1; c < avail.length; c++) if (ok(3)) out.push({ type: 'take', colors: [avail[a], avail[b], avail[c]] });
    }
  }
  for (const c of avail) if (d.bank[c] >= 4) out.push({ type: 'take', colors: [c, c] });
  if (p.reserved.length < MAX_RESERVED) for (const c of marketCards(d)) out.push({ type: 'reserve', tier: c.tier, cardId: c.id });
  return out;
}

// Thứ hạng cuối của mình (ván kết thúc sau vòng này): người đứng sau mình còn một lượt, giả sử họ lấy điểm lớn nhất mua được.
function finalRank(d, i) {
  const me = d.players[i];
  const market = marketCards(d);
  let win = true;
  d.players.forEach((q, j) => {
    if (j === i || q.left) return;
    let pts = q.points, cards = q.cards.length;
    if (j > i) {
      let best = 0;
      for (const card of market) if (canAfford(q, card)) best = Math.max(best, gainOf(d, q, card));
      if (best) { pts += best; cards += 1; }
    }
    // Luật (endTurn): nhiều điểm hơn thắng; bằng điểm thì ít thẻ phát triển hơn; vẫn bằng thì người đứng trước (sort ổn định).
    if (pts > me.points || (pts === me.points && (cards < me.cards.length || (cards === me.cards.length && j < i)))) win = false;
  });
  return (win ? 1000 : 0) + me.points * 10 - me.cards.length;
}

// Kế hoạch của mình từ thế st: H.depth lượt heuristic, mỗi lượt cộng dồn chút để đạt sớm thì hơn.
let work = 0; // số nước đã đi thử trong lần chọn này; quá H.budget thì kế hoạch chỉ đi heuristic (giữ mỗi nước nhẹ, < 30 ms)
function greedy(st, i, steps, bonus) {
  const dd = cloneDoc(st);
  work += steps;
  let acc = 0;
  for (let k = 0; k < steps; k++) {
    const m = heuristicMove(dd, i);
    if (m.type === 'pass' || !applySim(dd, i, m)) break;
    acc += planScore(dd, i, 0) * H.acc;
  }
  return planScore(dd, i, bonus) + acc;
}
// Lượt kế: thử mọi nước "của mình", lấy nhánh tốt nhất (rồi H.depth − 1 lượt heuristic).
function planValue(st, i, bonus) {
  if (work > H.budget) return greedy(st, i, H.depth, bonus);
  const h = heuristicMove(st, i);
  let best = -Infinity;
  for (const m of baseCandidates(st, i, h, rankTargets(st, st.players[i]))) {
    const d2 = cloneDoc(st);
    work++;
    if (m.type === 'pass' || !applySim(d2, i, m)) continue;
    best = Math.max(best, greedy(d2, i, H.depth - 1, bonus) + planScore(d2, i, 0) * H.acc);
  }
  return best === -Infinity ? greedy(st, i, 0, bonus) : best;
}
// Điểm đối thủ lấy được nếu mỗi người còn lại (trước lượt sau của mình) đi một nước theo heuristic; số người chạm 15.
function oppReply(d, i) {
  const dr = cloneDoc(d);
  const n = dr.players.length;
  let gain = 0, wins = 0, cnt = 0;
  for (let k = 1; k < n; k++) {
    const j = (i + k) % n, q = dr.players[j];
    if (q.left) continue;
    const pts = q.points;
    const m = heuristicMove(dr, j);
    if (m.type !== 'pass') applySim(dr, j, m);
    gain += (q.points - pts) * (1 + H.oppProg * pts / WIN_POINTS);
    if (q.points >= WIN_POINTS && pts < WIN_POINTS) wins++;
    cnt++;
  }
  return { gain: cnt ? gain / Math.sqrt(cnt) : 0, wins };
}

export function chooseHardMove(doc, i) {
  const d0 = publicView(doc, i);
  const p = d0.players[i];
  work = 0;
  const h = heuristicMove(d0, i);
  if (h.type === 'pass') return h;
  const targets = rankTargets(d0, p);
  const base = baseCandidates(d0, i, h, targets);
  const cands = [...base, ...blockCandidates(d0, i)];
  const myTop = new Set(targets.slice(0, 4).map((t) => t.card.id));
  const t0 = threat(d0, i);
  const seen = new Set();
  let best = h, bestS = -Infinity;
  for (let ci = 0; ci < cands.length; ci++) {
    const mv = cands[ci];
    const key = mv.type + (mv.cardId ?? '') + (mv.colors ? mv.colors.join('') : '');
    if (seen.has(key)) continue;
    seen.add(key);
    if (seen.size > H.maxCands) break;
    const d = cloneDoc(d0);
    if (!applySim(d, i, mv)) continue;
    const me = d.players[i];
    let s;
    if (d0.lastRound) s = finalRank(d, i); // vòng cuối: chỉ còn chuyện ai thắng
    else if (me.points >= WIN_POINTS) s = 100000 + finalRank({ ...d, lastRound: true }, i); // chạm 15: luôn chạm, chọn thứ hạng tốt nhất
    else {
      let th = null;
      if (ci >= base.length) { // nước thêm: chỉ xét khi thật sự chặn được
        th = threat(d, i);
        if (th > t0 - H.minBlock) continue;
      }
      const r = oppReply(d, i);
      s = planValue(d, i, (me.points - p.points) * H.first);
      s -= H.opp * 10 * r.gain + H.oppWin * r.wins + H.block * 10 * (th ?? threat(d, i));
      if (mv.type === 'reserve' && !myTop.has(mv.cardId)) s -= H.junk;
    }
    if (s > bestS) { bestS = s; best = mv; }
  }
  return best;
}

// Trả token thừa: như bot Dễ (bỏ màu ít cần nhất, giữ vàng tới cùng).
export { chooseDiscard as chooseHardDiscard } from './splendorBot.js';
