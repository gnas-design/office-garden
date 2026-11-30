// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// TỐI ĐA 2 DANH HIỆU TRÊN THẺ TÊN / NGƯỜI, NGƯỜI CHƠI TỰ CHỌN, ÁP NGAY ("đưa lên liền và áp dụng liền", "chứ ko có để nay mai gì cả"
// thiết kế; vận hành 1–9.
// Phần THUẦN (không D1). Đếm vào giới hạn: danh hiệu game tuần (11 game, gồm 🎤 Karaoke từ 10/11) + 💩 Chiến thần dọn phân (ngày) + 🍂 Lá vàng. KHÔNG đếm: khối Gym cá nhân (taggym).
// - "Người đạt" tự nhiên mỗi mục = nhóm hạng đầu (hoà = cùng nhóm). Ai tự nhiên đạt > max (2) = NGƯỜI CHỌN: đeo 2 cái đã chọn (title_keep), chưa chọn ⇒ 2 cái đầu theo `order`.
// - Mục người chọn không đeo: người hoà còn lại của nhóm đầu giữ; không có thì trao nhóm xếp kế đầu tiên còn người KHÔNG phải người chọn và đang giữ < max
//   (danh hiệu tự nhiên của người khác không bao giờ bị lấy lại; xét theo `order` ⇒ dây chuyền); hết người ⇒ trống. 🍂 không có người kế (quà ngẫu nhiên) ⇒ chỉ ẩn.
// - Tất định: cùng (ảnh chụp, 💩 / 🍂 hiện tại, lựa chọn) ⇒ cùng kết quả. 🪷 KHÔNG đổi (chủ sản phẩm "chỉ nhường danh hiệu, ko cần đổi công đức").
import { HOUR } from './time.js';

export const TITLE_CAP = {
  max: 2, // số danh hiệu tối đa mỗi người đeo trên thẻ tên
  from: Date.UTC(2026, 10, 5, 14), // áp từ kỳ chốt thứ Năm 05/11/2026 21:00 VN ("áp dụng liền": kỳ đang đeo); so với `to` của kỳ
  next: 10, // số người xếp kế tối đa chụp mỗi mục (vận hành: ≤ ~10)
  // Thứ tự mặc định (đổi ở đây). 💩 / 🍂 xếp sau mọi danh hiệu game tuần (mặc định dev: game tuần là thành tích cả tuần, 💩 đổi mỗi ngày, 🍂 là quà).
  order: ['fight', 'splendor', 'snake2048', 'co_tuong', 'co_vua', 'co_caro', 'gym', 'bat', 'loto', 'karaoke', 'photobooth', 'cleaner', 'leaf'], // karaoke 🚿🎤 (10/11)
  top: 3, // chỉ trao tiếp trong top 3 của danh mục ("trong top 3 thôi"); cả top 3 không ai nhận được ⇒ danh hiệu không trao, không hiển thị
  // "nếu họ ko onl thì chọn mặc định 2 cái hiển thị cho đến khi họ vào": KHÔNG có hạn / lưới 12:00. Người đạt > 2 chưa xác nhận đeo 2 mặc định, danh hiệu dư
  // chưa trao (không hiển thị) tới khi họ vào app xác nhận; cả kỳ không vào ⇒ kỳ đó không trao. Xác nhận được tới lần chốt kế (kỳ mới thay ảnh chụp).
};
// Hạn xác nhận = lần chốt kế (thứ Năm 21:00), cho mọi kỳ.
export const keepDeadline = (to) => to + 7 * 24 * HOUR;
export const EXTRA_KEYS = ['cleaner', 'leaf'];
export const capOn = (to) => Number.isFinite(to) && to >= TITLE_CAP.from;
const pos = (g) => { const i = TITLE_CAP.order.indexOf(g); return i < 0 ? TITLE_CAP.order.length : i; };
export const byOrder = (a, b) => pos(a) - pos(b) || String(a).localeCompare(String(b));

// Nhóm danh sách đã xếp theo khoá (hoà khoá ⇒ cùng nhóm). key = null ⇒ mỗi người một nhóm.
export function groupBy(list, key = null) {
  const out = [];
  for (const r of list || []) { const last = out[out.length - 1]; if (key && last && key(last[0]) === key(r)) last.push(r); else out.push([r]); }
  return out;
}
const clean = (gs) => (Array.isArray(gs) ? gs : []).map((gr) => (Array.isArray(gr) ? gr : [gr]).filter((c) => c && typeof c.email === 'string')).filter((gr) => gr.length);
const entry = (c) => ({ email: c.email, name: c.name, rank: c.rank, val: c.val ?? null });

// Ảnh chụp phần game tuần (có email: chỉ lưu kv riêng 'top3:pending:<day>', không bao giờ trả máy khách): { game: [[entry]] } nhóm đầu + ≤ next người kế.
export function trimGames(cands) {
  const out = {};
  for (const g of Object.keys(cands || {}).sort(byOrder)) {
    const gs = clean(cands[g]); if (!gs.length) continue;
    const keep = [gs[0].map(entry)];
    let n = 0;
    for (const gr of gs.slice(1)) { if (n >= TITLE_CAP.next || !(gr[0]?.rank <= TITLE_CAP.top)) break; keep.push(gr.map(entry)); n += gr.length; } // chỉ giữ tới hạng 3 (trao tiếp trong top 3)
    out[g] = keep;
  }
  return out;
}

// Lựa chọn hợp lệ: đúng `max` mục khác nhau, đều trong `options`; trả bản chuẩn hoá theo order, sai ⇒ null.
export function normKeep(options, keep, max = TITLE_CAP.max) {
  if (!Array.isArray(options) || !Array.isArray(keep) || keep.length !== max || !keep.every((g) => typeof g === 'string' && options.includes(g)) || new Set(keep).size !== max) return null;
  return [...keep].sort(byOrder);
}

// all: { mục: [[entry]] } (game tuần + 'cleaner' / 'leaf' hiện tại). keeps: Map / object email → mảng mục.
// opt.hold: người chọn CHƯA xác nhận đeo 2 mặc định, mục họ không đeo chưa trao ai (held) tới khi họ xác nhận. Trao tiếp chỉ xét hạng ≤ TITLE_CAP.top.
// Trả { holders: { mục: [entry] }, by: { mục: { rank, names } } (chỉ mục trao kế / bỏ trống), keep: { email: [mục đeo] }, choosers: { email: { name, games, vals } } }.
export function planTitles(all, keeps = null, max = TITLE_CAP.max, opt = {}) {
  const kp = keeps instanceof Map ? keeps : new Map(Object.entries(keeps || {}));
  const keys = Object.keys(all || {}).map((g) => [g, clean(all[g])]).filter(([, gs]) => gs.length).sort((a, b) => byOrder(a[0], b[0]));
  const nat = {}, counts = new Map();
  for (const [g, gs] of keys) { nat[g] = gs[0]; for (const c of gs[0]) counts.set(c.email, (counts.get(c.email) || 0) + 1); }
  const choosers = {}, keep = {}, waiting = new Set();
  for (const [e, n] of [...counts].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (n <= max || e.startsWith('?')) continue; // khoá giả '?tên' (ảnh chụp bù không ghép được email): đeo như cũ, không thành người chọn
    const games = keys.map(([g]) => g).filter((g) => nat[g].some((c) => c.email === e));
    const first = nat[games[0]].find((c) => c.email === e);
    choosers[e] = { name: first.name, games, vals: Object.fromEntries(games.map((g) => [g, nat[g].find((c) => c.email === e).val ?? null])) };
    const k = normKeep(games, kp.get(e), max);
    keep[e] = k || games.slice(0, max);
    if (!k && opt.hold) waiting.add(e);
  }
  const holders = {}, by = {}, held = [];
  for (const [g, gs] of keys) {
    const n0 = gs[0], kept = n0.filter((c) => !choosers[c.email] || keep[c.email].includes(g));
    if (kept.length) { holders[g] = kept; continue; }
    if (n0.some((c) => waiting.has(c.email))) { holders[g] = []; held.push(g); continue; } // chờ người chọn vào app xác nhận
    const names = n0.map((c) => c.name);
    let got = [];
    for (const gr of gs.slice(1)) {
      if (!(gr[0]?.rank <= TITLE_CAP.top)) break; // chỉ trong top 3
      got = gr.filter((c) => !choosers[c.email] && (counts.get(c.email) || 0) < max);
      if (got.length) break;
      names.push(...gr.map((c) => c.name));
    }
    for (const c of got) counts.set(c.email, (counts.get(c.email) || 0) + 1);
    holders[g] = got;
    by[g] = { rank: got[0]?.rank ?? null, names };
  }
  return { holders, by, keep, choosers, held, waiting: [...waiting] };
}
