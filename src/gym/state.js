// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạng thái Gym có giáo án ở máy khách. HỢP ĐỒNG khối A ↔ khối B (B chỉ gọi các hàm dưới
// không đụng Convex):
// todayPlan → { day: 'YYYY-MM-DD', dayNo, legDay, stations: [{ type, variant }] × 5 } (cả văn phòng cùng giáo án; variant 0..2 = dòng bảng)
//   progress()             → { day, done: { type: stars 1..3 }, tries: { type: n }, pct 0..100, full, sent }
//   canTry(type)           → { ok, reason: null | 'notToday' | 'done' | 'out' | 'rest', left, waitMs }   (3 lượt / trạm / ngày, nghỉ 20 s)
//   report(type, { ok, stars }) → { ok, pct, crossed60, full, reason }   gọi khi một lượt KẾT THÚC (đạt / fail). Rời máy / Esc giữa chừng: đừng gọi (không mất lượt).
//                             Chạm 60 % thì tự gọi gym:checkin (1 lần / ngày). 100 % thì nhớ cờ để lần checkin sau gửi prevFull.
//   onChange(fn)           → hàm huỷ. fn({ kind: 'progress' | 'checkin' | 'track' | 'day', ... }) sau mỗi thay đổi.
//   tier(avatar)           → { track, tier, title, keepShape, streakTier, weekFull, legDay, titles: [{ icon, label }] }   (đọc avatar.gym)
//   difficulty()           → 1..1,2 (nhịp nhanh / chặt hơn ~5 % mỗi nấc thân hình THẬT, tối đa +20 %)
//   setTrack(track, keepShape) → Promise   ('m' Đô con · 'b' Săn chắc · 'd' Dẻo dai); ≤ 3 lần / ngày (máy chủ chặn, lỗi có chữ)
//   card(name)             → Promise<{ name, streak, freeze, fit, tier, best, own, ... } | null>   (cache 5 phút, không subscribe)
//   weekStats()            → { fullDays, stars }   (tuần này, chỉ máy mình)
//   needTrack()            → true nếu chưa chọn hướng tập lần nào (hiện hộp chọn lần đầu vào gym)
//   summary()              → { streak, freeze, legRun }   (thẻ giáo án: 🔥 / ❄️ / "Leg Day liên tiếp n/4", chỉ máy mình)
// Avatar mình đổi (checkin lên nấc / đổi hướng): bắn sự kiện window 'gym-avatar' { detail: { gym } } và sửa getSession().me.avatar; bản deploy thì
// people:profiles cũng tự đẩy về. Lưu tiến độ ngày ở localStorage `gym:<tên>:p:<ngày>`, trạng thái chung `gym:<tên>:g`. 0 relay.
// Local (npm start): không có Convex, checkin / setTrack / card giả bằng chính luật máy chủ (convex/lib/gymcore.js), avatar lưu qua people:saveAvatar giả.
// ?gymday=YYYY-MM-DD (chỉ localhost) giả ngày để thử Leg Day / sang ngày.
import { getSession } from '../api.js';
import { starMul } from './theme.js';
import { vnDay, dayStr, dayOfStr, planOf, isLegDay, weekOf, tierOf, streakTierOf, parseGym, gymStr, applyCheckin, viewStreak, TIER_NAMES, TRACKS } from '../../convex/lib/gymcore.js';

export const TRIES = 3, REST_MS = 20_000;
export const TYPE_META = {
  run: { icon: '🏃', name: 'Máy chạy' }, bike: { icon: '🚴', name: 'Xe đạp' }, row: { icon: '🚣', name: 'Máy chèo' }, lift: { icon: '🏋️', name: 'Tạ thân trên' },
  legs: { icon: '🦵', name: 'Chân' }, box: { icon: '🥊', name: 'Boxing' }, swim: { icon: '🏊', name: 'Bơi' }, // yoga: game riêng, không phải trạm
};
export const TRACK_META = { m: { icon: '💪', name: 'Đô con' }, b: { icon: '🏃', name: 'Săn chắc' }, d: { icon: '🧘', name: 'Dẻo dai' } };
export const STREAK_TITLES = [null, { icon: '🔥', label: 'Đang lên lửa' }, { icon: '💪', label: 'Gym thủ' }, { icon: '🏅', label: 'Chiến binh bền bỉ' }, { icon: '🦾', label: 'Huyền thoại phòng Gym' }];
export const WEEK_TITLE = { icon: '⚡', label: 'Năng lượng tràn đầy' }, LEG_TITLE = { icon: '🦵', label: 'Chưa từng bỏ Leg Day' };

// ---- Ngày, lưu trữ ----
const fakeDay = (() => { try { const q = new URLSearchParams(location.search).get('gymday'); return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? dayOfStr(q) : NaN; } catch { return NaN; } })();
const today = () => (Number.isFinite(fakeDay) ? fakeDay : vnDay(Date.now()));
const me = () => getSession()?.me?.name || 'guest';
const K = (k) => `gym:${me()}:${k}`;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(K(k))) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(K(k), JSON.stringify(v)); } catch { /* riêng tư / đầy: chỉ mất khi F5 */ } };
const G = () => load('g', {}); // { srv, pendFull, keep, keepSet, track, weeks: { wk: { n, stars } }, fullWeek, leg: { last, run }, frozen: [] }
const P = (d = today()) => load(`p:${dayStr(d)}`, { done: {}, tries: {}, last: {}, sent: 0, full: 0 });
const pctOf = (p) => Math.min(100, (Object.keys(p.done).length + (p.bonus ? 1 : 0)) * 20); // bonus: Circuit liên hoàn (+1 vạch, ≤ 1 / ngày, 13.7 ý 3)

const subs = new Set();
const emit = (e) => { for (const f of subs) { try { f(e); } catch (err) { console.warn('[gym]', err); } } };
export const onChange = (fn) => { subs.add(fn); return () => subs.delete(fn); };
let lastDay = today();
const rollover = () => { const d = today(); if (d !== lastDay) { lastDay = d; emit({ kind: 'day', day: dayStr(d) }); } return d; };

// ---- Hợp đồng ----
export function todayPlan() { const d = rollover(), p = planOf(d); return { day: dayStr(d), dayNo: d, legDay: p.legDay, stations: p.stations }; }
export function progress() { const d = rollover(), p = P(d); return { day: dayStr(d), done: { ...p.done }, tries: { ...p.tries }, pct: pctOf(p), full: !!p.full, sent: !!p.sent }; }
export function canTry(type) {
  const d = rollover(), p = P(d), n = p.tries[type] || 0, left = Math.max(0, TRIES - n);
  if (!planOf(d).stations.some((s) => s.type === type)) return { ok: false, reason: 'notToday', left, waitMs: 0 };
  if (p.done[type]) return { ok: false, reason: 'done', left, waitMs: 0 };
  if (n >= TRIES) return { ok: false, reason: 'out', left: 0, waitMs: 0 };
  const waitMs = Math.max(0, (p.last[type] || 0) + REST_MS - Date.now());
  return waitMs > 0 ? { ok: false, reason: 'rest', left, waitMs } : { ok: true, reason: null, left, waitMs: 0 };
}
export function report(type, { ok, stars = 1 } = {}) {
  const c = canTry(type);
  if (!c.ok && c.reason !== 'rest') return { ok: false, reason: c.reason, pct: progress().pct, crossed60: false, full: false };
  const d = today(), p = P(d), before = pctOf(p);
  p.tries[type] = (p.tries[type] || 0) + 1; p.last[type] = Date.now();
  if (ok) p.done[type] = Math.max(1, Math.min(3, stars | 0));
  const pct = pctOf(p), crossed60 = before < 60 && pct >= 60;
  const full = markFull(d, p, pct);
  if (ok) { const g = G(), w = ((g.weeks ||= {})[weekOf(d)] ||= { n: 0, stars: 0 }); w.stars += p.done[type] * starMul(d, type); save('g', g); } // ngày chủ đề: trạm chủ đề ×2 sao tuần
  save(`p:${dayStr(d)}`, p);
  emit({ kind: 'progress', type, ok: !!ok, pct, crossed60, full });
  if (pct >= 60 && !p.sent) checkin();
  return { ok: true, reason: null, pct, crossed60, full };
}
function markFull(d, p, pct) {
  if (pct < 100 || p.full) return false;
  p.full = 1;
  const g = G(), wk = weekOf(d), w = ((g.weeks ||= {})[wk] ||= { n: 0, stars: 0 });
  w.n++; if (w.n >= 5) g.fullWeek = wk;
  g.pendFull = d; // thưởng 100 % đi kèm lần checkin kế (ngày sau): vẫn 1 ghi / ngày
  for (const k of Object.keys(g.weeks)) if (+k < wk - 1) delete g.weeks[k];
  save('g', g);
  return true;
}
// Circuit liên hoàn (src/gym/extras.js): +1 vạch ⚡ tối đa 1 lần / ngày, gộp vào checkin sẵn có (không ghi thêm Convex).
export function bonus() {
  const d = rollover(), p = P(d); if (p.bonus) return false;
  const before = pctOf(p); p.bonus = 1; const pct = pctOf(p), full = markFull(d, p, pct);
  save(`p:${dayStr(d)}`, p);
  emit({ kind: 'progress', type: 'circuit', ok: true, pct, crossed60: before < 60 && pct >= 60, full });
  if (pct >= 60 && !p.sent) checkin();
  return true;
}
// Tóm tắt cho thẻ giáo án của khối B: streak / ❄️ đang thấy (không ghi) và số Leg Day liên tiếp (cờ danh hiệu ≥ 4). Chỉ máy mình, từ localStorage.
export function summary() { const g = G(), v = viewStreak(g.srv || null, today()); return { streak: v.streak, freeze: v.freeze, legRun: g.leg?.run ?? 0 }; }
export function weekStats() { const w = G().weeks?.[weekOf(today())]; return { fullDays: w?.n || 0, stars: w?.stars || 0 }; }
export const needTrack = () => !G().track && !parseGym(getSession()?.me?.avatar?.gym);

export function tier(avatar) {
  const g = parseGym(avatar?.gym) || { track: 'b', tier: 0, streakTier: 0, weekFull: false, legDay: false };
  const mine = avatar && avatar === getSession()?.me?.avatar, keepShape = mine ? !!G().keep : false;
  const titles = [STREAK_TITLES[g.streakTier], g.weekFull && WEEK_TITLE, g.legDay && LEG_TITLE].filter(Boolean);
  return { ...g, title: TIER_NAMES[g.tier], keepShape, titles };
}
export function difficulty() { const s = G().srv; return 1 + 0.05 * Math.min(4, s ? tierOf(s.fit ?? 0) : 0); }

// ---- Máy chủ ----
const setMyGym = (gym) => {
  const s = getSession(); if (!gym || !s?.me) return;
  if (s.me.avatar?.gym === gym) return;
  s.me.avatar = { ...(s.me.avatar || {}), gym };
  try { dispatchEvent(new CustomEvent('gym-avatar', { detail: { gym } })); } catch { /* không có DOM (script kiểm) */ }
};
// Cờ Leg Day: số Leg Day liên tiếp đạt ≥ 60 %, Leg Day đã dùng ❄️ thì không tính cũng không đứt; bỏ Leg Day (không ❄️) thì về 0. ≥ 4 → danh hiệu.
function legFlag(g, d, frozen) {
  const leg = { last: null, run: 0, ...g.leg }, skip = new Set([...(g.frozen || []), ...frozen]); // last = ngày checkin cuối đã xét
  if (leg.last !== d) {
    if (leg.last != null) for (let x = leg.last + 1; x < d; x++) if (isLegDay(x) && !skip.has(x)) { leg.run = 0; break; }
    if (isLegDay(d)) leg.run++;
    leg.last = d;
  }
  g.leg = leg; // chỉ lưu khi checkin thành công (xem checkin)
  return leg.run >= 4;
}
let inflight = null;
export function checkin() {
  if (inflight) return inflight;
  const s = getSession(), d = today();
  if (!s?.client) return Promise.resolve(null);
  const g = G(), predicted = applyCheckin(g.srv || null, d, {});
  const frozen = predicted.already ? [] : predicted.frozen || [];
  const args = { prevFull: g.pendFull != null && g.pendFull < d, weekFull: g.fullWeek === weekOf(d) || g.fullWeek === weekOf(d) - 1, legDay: legFlag(g, d, frozen) };
  if (g.keepSet) args.keepShape = !!g.keep;
  const run = s.local ? localCheckin(g, d, args) : s.client.mutation('gym:checkin', { token: s.token, ...args });
  inflight = Promise.resolve(run).then((res) => {
    if (!res) return res;
    const g2 = G(); g2.leg = g.leg;
    g2.srv = { day: res.day, streak: res.streak, fit: res.fit, freeze: res.freeze, score: res.best };
    if (!res.already && args.prevFull) g2.pendFull = null;
    g2.frozen = [...(g2.frozen || []), ...(res.frozen || [])].filter((x) => x > d - 30);
    save('g', g2);
    const p = P(d); p.sent = 1; save(`p:${dayStr(d)}`, p);
    setMyGym(res.gym);
    cardCache.delete(me());
    emit({ kind: 'checkin', ...res });
    return res;
  }).catch((e) => { console.warn('[gym] checkin', e?.data ?? e?.message ?? e); return null; }).finally(() => { inflight = null; }); // lỗi: lần report / mở chunk sau thử lại
  return inflight;
}
// Vào chunk mà hôm nay đã ≥ 60 % nhưng chưa gửi được (mất mạng, đóng tab): gửi bù một lần.
queueMicrotask(() => { try { const p = P(); if (pctOf(p) >= 60 && !p.sent) checkin(); } catch { /* chưa có phiên */ } });

export async function setTrack(track, keepShape = false) {
  if (!TRACKS.includes(track)) throw new Error('Hướng tập không hợp lệ');
  const s = getSession(); if (!s?.client) return null;
  const res = s.local ? await localSetTrack(track, keepShape) : await s.client.mutation('gym:setTrack', { token: s.token, track, keepShape: !!keepShape });
  const g = G(); g.track = track; g.keep = !!keepShape; g.keepSet = true; save('g', g);
  setMyGym(res?.gym);
  cardCache.delete(me());
  emit({ kind: 'track', track, keepShape: !!keepShape, ...res });
  return res;
}

const cardCache = new Map(), CARD_TTL = 300_000;
export function card(name) {
  const c = cardCache.get(name); if (c && Date.now() - c.at < CARD_TTL) return c.p;
  const s = getSession();
  const p = !s?.client ? Promise.resolve(null) : s.local ? Promise.resolve(localCard(name)) : s.client.query('gym:card', { token: s.token, name, day: today() });
  cardCache.set(name, { at: Date.now(), p }); p.catch(() => cardCache.delete(name));
  return p;
}

// ---- Bản local: cùng luật máy chủ, lưu ở localStorage ----
function localGym(g, srv, flags) {
  const cur = parseGym(getSession()?.me?.avatar?.gym), keep = flags.keepShape ?? !!g.keep;
  return gymStr({ track: flags.track ?? cur?.track ?? g.track ?? 'b', tier: keep ? 0 : tierOf(srv.fit), streakTier: streakTierOf(srv.streak), weekFull: flags.weekFull ?? cur?.weekFull, legDay: flags.legDay ?? cur?.legDay });
}
async function saveLocalAvatar(gym) { const s = getSession(); await s.client.mutation('people:saveAvatar', { token: s.token, avatar: { ...(s.me.avatar || {}), gym } }); }
async function localCheckin(g, d, args) {
  const r = applyCheckin(g.srv || null, d, { prevFull: args.prevFull });
  if (r.already) return { already: true, day: d, ...g.srv, best: g.srv.score, tier: tierOf(g.srv.fit), frozen: [] };
  const srv = { day: d, streak: r.streak, fit: r.fit, freeze: r.freeze, score: r.best }, gym = localGym(g, srv, args);
  await saveLocalAvatar(gym);
  return { already: false, day: d, streak: r.streak, best: r.best, fit: r.fit, freeze: r.freeze, tier: tierOf(r.fit), frozen: r.frozen, broke: r.broke, gym };
}
async function localSetTrack(track, keepShape) {
  const g = G(), v = viewStreak(g.srv || null, today()), gym = localGym(g, { ...v }, { track, keepShape });
  await saveLocalAvatar(gym);
  return { gym, changed: true };
}
function localCard(name) {
  if (name !== me()) return null;
  const g = G(), v = viewStreak(g.srv || null, today());
  return { name, ...v, tier: tierOf(v.fit), best: g.srv?.score || 0, lastDay: g.srv?.day ?? null, today: today(), own: true };
}
