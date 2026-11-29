// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Suy ra nước "giữ thẻ" / "mua thẻ" / "lấy đá" từ hai bản doc splendor:get liên tiếp (chỉ client, không gọi server). Hàm thuần: không đụng DOM,
// kiểm bằng `node scripts/check-splendor-reserve.mjs`.
// Thẻ giữ của người khác server trả null (úp), nên thẻ nào bị giữ từ hàng mở được suy ra từ hàng mở: thẻ rời `market` mà
// không có ai mua (không nằm trong `cards` mới của ai). Giữ từ chồng úp: `deckCounts[tier]` giảm nhiều hơn số thẻ bổ sung
// vào hàng mở cấp đó. Thẻ của chính mình thì biết id thật (thẻ cuối của `reserved`).
import { CARD_BY_ID } from './splendorData.js';

const TIERS = [1, 2, 3];

// Trả mảng sự kiện { email, name, index (vị trí trong doc.players), tier, cardId (null nếu từ chồng / không rõ),
// fromDeck, slot (vị trí thẻ trong prev.market[tier], -1 nếu không có), gold (có nhận vàng) }. Rỗng nếu không có nước giữ
// hoặc không so được (lần đầu nạp, ván mới, về sảnh).
export function detectReserves(prev, doc) {
  if (!prev || !doc || prev.status !== 'playing' || (doc.status !== 'playing' && doc.status !== 'over')) return [];
  if (!prev.market || !doc.market || !prev.players || !doc.players) return [];
  const before = new Map(prev.players.map((p) => [p.email, p]));
  const movers = [];
  doc.players.forEach((p, index) => {
    const b = before.get(p.email);
    if (!b) return;
    const n = (p.reserved?.length ?? 0) - (b.reserved?.length ?? 0);
    for (let k = 0; k < n; k++) movers.push({ p, b, index, k, n });
  });
  if (!movers.length) return [];
  // Người vừa tới lượt (prev.turn) xếp trước: trường hợp hiếm có hai nước dồn vào một lần cập nhật thì nguồn gán cho họ trước.
  const turnEmail = prev.players[prev.turn]?.email;
  movers.sort((x, y) => (y.p.email === turnEmail) - (x.p.email === turnEmail));

  // Thẻ mới mua (ai cũng thấy `cards`): thẻ rời hàng mở vì bị mua thì không phải thẻ bị giữ.
  const bought = new Set();
  for (const p of doc.players) { const b = before.get(p.email); const had = new Set(b?.cards || []); for (const id of p.cards || []) if (!had.has(id)) bought.add(id); }
  const pool = []; // nguồn chưa ai nhận: { tier, cardId, slot } hoặc { tier, fromDeck }
  for (const t of TIERS) {
    const was = prev.market[t] || [], now = doc.market[t] || [];
    const nowSet = new Set(now), wasSet = new Set(was);
    was.forEach((id, slot) => { if (id != null && !nowSet.has(id) && !bought.has(id)) pool.push({ tier: t, cardId: id, slot }); });
    const refills = now.filter((id) => id != null && !wasSet.has(id)).length;
    const drop = (prev.deckCounts?.[t] ?? 0) - (doc.deckCounts?.[t] ?? 0);
    for (let k = 0; k < drop - refills; k++) pool.push({ tier: t, fromDeck: true });
  }
  const take = (pred) => { const i = pool.findIndex(pred); return i < 0 ? null : pool.splice(i, 1)[0]; };

  const out = [];
  for (const { p, b, index, k, n } of movers) {
    // Thẻ của chính mình: id thật nằm cuối `reserved` (server push vào cuối).
    const id = p.reserved[p.reserved.length - n + k];
    let src;
    if (id != null) {
      // Thẻ của mình: có trong hàng mở cũ thì giữ từ hàng mở, không thì từ chồng cấp của thẻ đó.
      const t = CARD_BY_ID[id]?.tier ?? null;
      src = take((s) => s.cardId === id) || take((s) => s.fromDeck && s.tier === t) || take((s) => s.fromDeck) || { tier: t, fromDeck: true };
    } else src = take((s) => s.cardId != null) || take((s) => s.fromDeck);
    const goldGain = (p.tokens?.gold ?? 0) - (b.tokens?.gold ?? 0);
    const bankDrop = (prev.bank?.gold ?? 0) - (doc.bank?.gold ?? 0);
    out.push({
      email: p.email, name: p.name, index,
      tier: src?.tier ?? null,
      cardId: src?.cardId ?? null,
      ownId: id ?? null, // id thật khi là thẻ của mình (kể cả giữ từ chồng)
      fromDeck: !!src?.fromDeck,
      slot: src?.slot ?? -1,
      gold: goldGain > k || (bankDrop > 0 && k === 0),
    });
  }
  return out;
}

// Nước MUA thẻ: thẻ mới xuất hiện trong `cards` của một người (ai cũng thấy). Nguồn: hàng mở cũ (slot) hoặc ô Giữ của họ
// (resSlot: vị trí trong `reserved` cũ; thẻ giữ của người khác là null nên không biết ô nào, lấy ô 0). paid: số đá thật bị trừ
// theo màu (gồm vàng); nobles: số quý tộc vừa ghé.
export function detectBuys(prev, doc) {
  if (!prev || !doc || prev.status !== 'playing' || (doc.status !== 'playing' && doc.status !== 'over')) return [];
  if (!prev.market || !doc.market || !prev.players || !doc.players) return [];
  const before = new Map(prev.players.map((p) => [p.email, p]));
  const out = [];
  doc.players.forEach((p, index) => {
    const b = before.get(p.email);
    if (!b) return;
    const had = new Set(b.cards || []);
    const fresh = (p.cards || []).filter((id) => !had.has(id));
    fresh.forEach((id, k) => {
      const c = CARD_BY_ID[id];
      const tier = c?.tier ?? null;
      const slot = tier ? (prev.market[tier] || []).indexOf(id) : -1;
      const resSlot = slot >= 0 ? -1 : Math.max(0, (b.reserved || []).indexOf(id));
      const paid = {};
      if (k === 0) for (const col of ['w', 'b', 'g', 'r', 'k', 'gold']) { const d = (b.tokens?.[col] ?? 0) - (p.tokens?.[col] ?? 0); if (d > 0) paid[col] = d; }
      out.push({
        type: 'buy', email: p.email, name: p.name, index, cardId: id, tier, bonus: c?.bonus ?? null, points: c?.points ?? 0,
        fromReserved: slot < 0, slot, resSlot, paid,
        nobles: k === fresh.length - 1 ? Math.max(0, (p.nobles?.length ?? 0) - (b.nobles?.length ?? 0)) : 0,
      });
    });
  });
  return out;
}

// Nước LẤY ĐÁ: túi một người có thêm đá thường (không tính vàng), không mua / giữ thẻ trong lần cập nhật này.
// Chỉ tính phần tăng (bot lấy rồi trả bớt ngay trong cùng nước thì vẫn thấy phần đã lấy). gems: [[màu, số viên], ...] theo thứ tự w b g r k.
const GEM_ORDER = ['w', 'b', 'g', 'r', 'k'];
export function detectTakes(prev, doc) {
  if (!prev || !doc || prev.status !== 'playing' || (doc.status !== 'playing' && doc.status !== 'over')) return [];
  if (!prev.players || !doc.players) return [];
  const before = new Map(prev.players.map((p) => [p.email, p]));
  const out = [];
  doc.players.forEach((p, index) => {
    const b = before.get(p.email);
    if (!b) return;
    if ((p.cards?.length ?? 0) !== (b.cards?.length ?? 0) || (p.reserved?.length ?? 0) !== (b.reserved?.length ?? 0)) return;
    const gems = GEM_ORDER.map((c) => [c, (p.tokens?.[c] ?? 0) - (b.tokens?.[c] ?? 0)]).filter(([c, n]) => n > 0 && (prev.bank?.[c] ?? 0) - (doc.bank?.[c] ?? 0) > 0);
    if (gems.length) out.push({ type: 'take', email: p.email, name: p.name, index, gems });
  });
  return out;
}
