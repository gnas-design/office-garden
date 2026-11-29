// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Cờ đảo am · Elo + bảng xếp hạng (Convex convex/co.js; UX). Chỉ file này gọi Convex trong src/den/co/.
// - co:top: MỘT truy vấn trả 6 bảng top 10 + Elo của mình; client.query (không onUpdate), ≤ 1 lần / 10 phút, cache trong bộ nhớ.
// - co:botResult / co:pvpResult / co:pvpClaim / co:lotoResult (🎱 lô tô, người thua): ≤ 1 lần mỗi ván mỗi người (pvpResult gọi lại 1 lần sau 5 s nếu đang chờ đối thủ; lần gọi lại không ghi).
// - Ván thắng chờ đối thủ xác nhận (đối thủ chịu thua / hết giờ / rời bàn): nhớ mã ván ở localStorage[KEY + ':claim'], tự xin xử thắng khi quá 10 phút.
import { BOT_ELO, START, CLAIM_MS, CLAIM_WHY, expect, K_NEW, K_OLD, K_GAMES, short, MIN_EACH, LOTO, CO_TITLE } from '../../../convex/lib/coelo.js';
export { BOT_ELO, START, short, MIN_EACH };
const KEY = 'den-co', TOP_MS = 10 * 60_000;
export const TITLE = CO_TITLE; // danh hiệu top 1 bảng người (nguồn một chỗ: convex/lib/coelo.js; cờ: trao tuần + 150 🪷 lúc chốt thứ Năm 21:00, Worker pet)
let cache = null, cacheAt = 0, loading = null;
const ok = (s) => !!(s?.client && s.token);

export function loadTop(session, force = false) {
  if (!ok(session)) return Promise.resolve(null);
  if (!force && cache && Date.now() - cacheAt < TOP_MS) return Promise.resolve(cache);
  return (loading ||= session.client.query('co:top', { token: session.token }).then((r) => { cache = r || { lists: {}, me: {}, none: true }; cacheAt = Date.now(); return cache; })
    .catch((e) => { console.warn('[co] top', e?.message || e); cacheAt = Date.now(); cache ||= { lists: {}, me: {}, none: true }; return cache; }).finally(() => { loading = null; }));
}
export const top = () => cache;
export const eloOff = () => !!cache?.off;
export const mine = (game, kind) => cache?.me?.[`${game}:${kind}`] || null;
export const myElo = (game, kind) => mine(game, kind)?.elo ?? START;
// Hạng (1..10) của một tên trong bảng đã cache, 0 nếu ngoài top
export const rankOf = (game, kind, name) => (cache?.lists?.[`${game}:${kind}`] || []).findIndex((r) => r.name === name) + 1;
export const eloByName = (game, name) => (cache?.lists?.[`${game}:p`] || []).find((r) => r.name === name)?.elo ?? null;
export const titleOf = (game, name) => ((cache?.lists?.[`${game}:p`] || [])[0]?.name === name ? TITLE[game] : '');
export const top1 = (game) => (cache?.lists?.[`${game}:p`] || [])[0] || null;
// Dự báo Elo đổi khi gặp đối thủ Elo `opp` (thắng / hoà / thua), theo K của mình
export function forecast(game, opp) {
  const m = mine(game, 'p'), e = m?.elo ?? START, k = (m?.g || 0) < K_GAMES ? K_NEW : K_OLD, x = expect(e, opp ?? START);
  return [k * (1 - x), k * (0.5 - x), -k * x].map(Math.round);
}
function remember(game, kind, r) { // cập nhật Elo của mình trong cache từ kết quả trả về (không đọc lại)
  if (!cache || !r || !Number.isFinite(r.elo)) return;
  const k = `${game}:${kind}`, old = cache.me?.[k] || { g: 0, dd: 0, md: 0 };
  (cache.me ||= {})[k] = { ...old, elo: r.elo, g: (old.g || 0) + 1, dd: (old.dd || 0) + (r.delta || 0), md: kind === 'm' ? (old.md || 0) + 1 : old.md };
}

const call = async (session, fn, args) => { if (!ok(session)) return { local: true }; try { return (await session.client.mutation(fn, { token: session.token, ...args })) ?? { local: true }; } catch (e) { return { err: String(e?.data || e?.message || e).slice(0, 120) }; } };
export async function reportBot(session, a) {
  const before = myElo(a.game, 'm'), r = await call(session, 'co:botResult', a);
  if (r.off && cache) cache.off = true;
  if (Number.isFinite(r.delta)) remember(a.game, 'm', r);
  return { ...r, before };
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
export async function reportPvp(session, a) {
  const before = myElo(a.game, 'p');
  let r = await call(session, 'co:pvpResult', a);
  if (r.pending) { await wait(5000); r = await call(session, 'co:pvpResult', a); }
  if (r.off && cache) cache.off = true;
  if (Number.isFinite(r.delta) && Number.isFinite(r.elo)) remember(a.game, 'p', r);
  if (r.pending && a.res === 'w' && CLAIM_WHY.includes(a.why)) addClaim({ mid: a.mid, game: a.game, at: Date.now() });
  return { ...r, before };
}
// 🎱 Lô tô: người THUA báo một lần khi ván có người kinh (a = { sd, w, v, r, k, ps }); người kinh không gọi (Elo cộng dần khi người thua xác nhận).
export async function reportLoto(session, a) {
  const before = myElo(LOTO, 'p'), r = await call(session, 'co:lotoResult', a);
  if (r.off && cache) cache.off = true;
  if (Number.isFinite(r.delta) && Number.isFinite(r.elo)) remember(LOTO, 'p', r);
  return { ...r, before };
}
// ---------- xin xử thắng (đối thủ không báo) ----------
const readClaims = () => { try { return JSON.parse(localStorage.getItem(KEY + ':claim') || '[]').filter((c) => c && Date.now() - c.at < 3 * 86_400_000); } catch { return []; } };
const writeClaims = (l) => { try { localStorage.setItem(KEY + ':claim', JSON.stringify(l.slice(-5))); } catch { /* chế độ riêng tư */ } };
function addClaim(c) { writeClaims([...readClaims().filter((x) => x.mid !== c.mid), c]); }
export async function claimDue(session) { // gọi khi mở màn chơi: ván chờ quá 10 phút thì xin xử thắng (≤ 3 lần)
  const due = readClaims().filter((c) => Date.now() - c.at >= CLAIM_MS + 5000).slice(0, 3), out = [];
  for (const c of due) {
    const r = await call(session, 'co:pvpClaim', { mid: c.mid });
    if (!r.wait && !r.err?.includes?.('mạng')) writeClaims(readClaims().filter((x) => x.mid !== c.mid));
    if (Number.isFinite(r.delta)) { remember(c.game, 'p', r); out.push({ ...c, ...r }); }
  }
  return out;
}

// ---------- lý do không tính Elo: đúng MỘT câu ----------
export function why(r, o = {}) {
  const opp = o.opp || 'đối thủ', short = o.game === 'caro' ? 'dưới 6 nước mỗi bên' : 'dưới 10 nước mỗi bên';
  if (r.off) return 'Elo đang tắt tạm';
  if (r.local) return 'Elo chỉ tính trên bản thật (đã đăng nhập)';
  if (r.unrated === 'short') return `Ván ${short}, chưa tính Elo`;
  if (r.unrated === 'undo') return 'Đã đi lại / dùng gợi ý, ván này không tính Elo';
  if (r.unrated === 'kinh') return 'Vé kinh không khớp, ván này không tính Elo';
  if (r.unrated === 'who') return `Không tìm thấy tài khoản ${opp}, ván này không tính Elo`;
  if (r.capped) return 'Ván này không tính Elo'; // dữ liệu cũ (trần cặp đã bỏ 05/11)
  if (r.disputed) return 'Hai bên báo khác nhau, ván bị bỏ';
  if (r.pending) return `Đang chờ ${opp} xác nhận… (tự xin xử thắng sau 10 phút)`;
  if (r.err) return `Chưa ghi được Elo: ${r.err}`;
  return '';
}
// Hộp 🏆 Xếp hạng cũ (rankBox) gỡ 06/11: bảng Elo hiện ở cửa sổ chung src/xephang.js (đọc loadTop ở đây, cùng cache 10 phút).
