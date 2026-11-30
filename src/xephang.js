// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🏆 Xếp hạng: MỘT cửa sổ cho mọi bảng xếp hạng ("làm 1 nút chung cho tất cả các loại xếp hạng… dồn về 1 nơi"; thiết kế thiết kế
// + cột mục phẳng. Chunk lười: nạp khi bấm #meRank / lối tắt 🏅 trong game.
// - openRank(muc): mở ở mục `muc` ('day' | 'titles' | 'special' | 'snake2048' | 'fight' | 'splendor' | 'photobooth' | 'co:vua' | 'co:tuong' | 'co:caro' |
//   'loto' | 'bat' | 'karaoke' | 'leaf' | 'gym' | 'laocong'); bỏ trống thì main.js (sự kiện 'rank-ctx') cho biết khu đang đứng: Thiên Cảnh Đài → cờ, Gym → Gym, còn lại Danh hiệu tuần.
// - Cột trái: 📅 Danh hiệu ngày · 🔥 Danh hiệu tuần · ✨ Danh hiệu đặc biệt · vạch · thư mục ▾ 🎮 Game / ▾ 🌿 Hoạt động (gập / mở), dòng mờ "sắp có". Bên phải là bảng của dòng đó.
// - Dữ liệu: KHÔNG hàm mới, KHÔNG onUpdate. Chỉ đọc khi mở đúng mục, giữ cache đang có: /top3 (Worker, tới lần chốt; src/top3.js loadPrev), top3:week (60 s),
//   scores:top snake2048 / gym (5 phút), co:top (10 phút, src/den/co/rank.js), fight:top / splendor:leaderboard (60 s ở đây), /garden/cleaners (5 phút, store).
// - Esc / ✕ / bấm nền: đóng. Mở cửa sổ thì đánh dấu đã xem lần chốt gần nhất (localStorage 'rank-seen-chot', main.js tắt chấm vàng trên nút).
import { getSession } from './api.js';
import { injectCss } from './css/inject.js';
import CSS from './css/xephang.css.js';
import { chot } from './top3time.js';
import { GAMES, BONUS, IDLE_NOTE, esc, ddmm, isMe, demo, loadWeek, loadPrev, loadAllTime } from './top3.js';
import { FIRE_TITLE } from './titleFire.js';
import { CO_TITLE } from '../convex/lib/coelo.js';
injectCss('xephang', CSS);

const H = 3600e3, D = 86400e3, LS_SEEN = 'rank-seen-chot', WEEK_BONUS = 150;
const num = (v) => Number(v || 0).toLocaleString('vi-VN');
const MEDAL = ['🥇', '🥈', '🥉'], NEED_GARDEN = 'Vào Vườn Pet (cửa hông văn phòng) để xem bảng Lao công.';
const left = (ms) => (ms >= D ? `${Math.floor(ms / D)} ngày ${Math.floor((ms % D) / H)} giờ` : ms >= H ? `${Math.floor(ms / H)} giờ ${Math.floor((ms % H) / 60e3)} phút` : `${Math.max(1, Math.ceil(ms / 60e3))} phút`);
const myName = () => getSession()?.me?.name || '';

// Cột mục: [id, nhãn, mô tả đầu cửa sổ]; null = vạch ngăn; soon = mờ, không bấm.
const CO_G = { vua: 'Cờ vua', tuong: 'Cờ tướng', caro: 'Caro' };
// Cột trái (chủ sản phẩm "danh hiệu tuần chia ra 2 cây thư mục, 1 là game, 2 là activities"): 3 dòng danh hiệu, vạch, 2 thư mục ▾ / ▸ (mặc định mở).
// [id, nhãn, mô tả đầu cửa sổ, soon]; { f: id thư mục, t: nhãn } = đầu thư mục; null = vạch ngăn. soon = mờ, không bấm.
const NAV = [
  ['day', '📅 Danh hiệu ngày', 'Chốt mỗi ngày lúc 00:00'],
  ['titles', '🔥 Danh hiệu tuần', 'Danh hiệu đeo trên thẻ tên tới lần chốt sau'],
  ['special', '✨ Danh hiệu đặc biệt', 'Danh hiệu may mắn, không theo kỳ tuần'],
  null,
  { f: 'game', t: '🎮 Game' },
  ['snake2048', '🐍 Rắn', '🎮 Game Room · điểm cao nhất tuần'], ['fight', '🥊 Võ đài', '🥊 Võ đài · Elo'], ['splendor', '💎 Splendor', '🎮 Game Room · Elo'],
  ['vua', `${CO_TITLE.vua.split(' ')[0]} Cờ vua`, '⛩ Thiên Cảnh Đài · Elo'], ['tuong', '🐘 Cờ tướng', '⛩ Thiên Cảnh Đài · Elo'], ['caro', '❌⭕ Caro', '⛩ Thiên Cảnh Đài · Elo'],
  ['loto', '🎱 Lô tô', '⛩ Thiên Cảnh Đài · kinh nhiều nhất tuần'],
  ['arcade', '🕹️ Arcade', '', 1], ['race', '🏎️ Đua xe', '', 1],
  { f: 'act', t: '🌿 Hoạt động' },
  ['photobooth', '📸 Chụp ảnh', '📸 Photobooth · số ảnh tuần (danh hiệu Xí Xọn)'], ['bat', '🥣 Bát xướng', '⛩ Thiên Cảnh Đài · phút nghe tuần'], ['karaoke', '🎤 Karaoke', '🎤 Phòng Karaoke VIP · tổng 5 bài cao nhất tuần'],
  ['gym', '🏋️ Gym', '🏋️ Gym · chuỗi tập, điểm thể lực tuần'], ['laocong', '🧹 Lao công', '🐾 Vườn Pet · dọn phân'],
  ['que', '🀄 Quẻ', '', 1],
];
const items = () => NAV.filter(Array.isArray);
const ALIAS = { snake: 'snake2048', co: 'vua', 'co:vua': 'vua', 'co:tuong': 'tuong', 'co:caro': 'caro', leaf: 'special', cleaner: 'day', lao: 'laocong' };

// ---- Dữ liệu (cache theo từng hàm đã có; bản ?top3demo=1 dùng dữ liệu giả) ----
const qc = new Map();
function cq(fn, args, ttl, fake) {
  const k = fn + JSON.stringify(args), c = qc.get(k); if (c && Date.now() - c.at < ttl) return c.p;
  const s = getSession();
  const p = demo() ? Promise.resolve(fake()) : s?.client ? s.client.query(fn, { token: s.token, ...args }) : Promise.resolve(null);
  qc.set(k, { at: Date.now(), p }); p.catch(() => qc.delete(k)); return p;
}
const NAMES = () => ['Thu Trà', myName() || 'SangLN', 'Hùng', 'Yến', 'Minh', 'Tú', 'Khải', 'Tí', 'Thạch', 'Phong', 'Uyên', 'Kiên'];
const fake = (n, base, step, f) => NAMES().slice(0, n).map((name, i) => f(name, Math.round(base - i * step), i));
const fightTop = (kind) => cq('fight:top', { kind }, 60_000, () => fake(5, 1342, 31, (name, elo) => ({ name, elo })));
const splTop = () => cq('splendor:leaderboard', {}, 60_000, () => ({ top: fake(10, 1265, 17, (name, elo, i) => ({ name, elo, games: 20 - i, wins: 11 - i })), recent: [] }));
const gymTop = () => cq('scores:top', { game: 'gym' }, 300_000, () => fake(5, 24, 4, (name, score) => ({ name, score })));
async function coTop() {
  if (demo()) { const l = (b) => fake(10, b, 14, (name, elo, i) => ({ name, elo, g: 20 - i, w: 12 - i, dr: 1 })); return { lists: { 'vua:p': l(1312), 'vua:m': l(1180), 'tuong:p': l(1302), 'tuong:m': l(1150), 'caro:p': l(1250), 'caro:m': l(1120), 'loto:p': l(1090) }, me: {} }; }
  return (await import('./den/co/rank.js')).loadTop(getSession());
}
async function cleaners(range, ctx) {
  if (demo()) return { top: fake(5, 18, 3, (name, n) => ({ name, n })), me: { rank: 2, n: 15 } };
  if (range === 'today' && ctx.cleanersToday) return ctx.cleanersToday; // vườn đã tải (garden.js data.cleaners): không gọi thêm
  // GET /garden/cleaners chạy ensurePlayer ở Worker (tạo dòng players cho người chưa từng vào vườn): chỉ gọi khi vườn đã tải trong phiên này (GET /garden đã tạo dòng rồi).
  if (!ctx.gardenReady) return { need: true };
  const s = getSession(); if (!s) return null;
  const store = (await import('./pet/store.js')).sharedStore(s); if (!store.on) return null;
  return store.cleaners(range);
}

// ---- Vẽ danh sách: top 10, huy chương top 3, dòng của mình tô vàng, mình ngoài top 10 thì nối sau "…" ----
// items: [{ name, sc, sub, bn, low }]
function listHtml(items, { limit = 10, empty = 'Chưa có ai.' } = {}) {
  if (!items?.length) return `<div class="xh-note">${empty}</div>`;
  const rk = items.map((r, i) => i); for (let i = 1; i < items.length; i++) if (items[i].sc === items[i - 1].sc) rk[i] = rk[i - 1]; // hoà điểm: cùng hạng (vd. hoà hạng 1 Gym đều 🥇)
  const row = (r, i) => `<div class="xh-r${isMe(r.name) ? ' me' : ''}${r.low ? ' low' : ''}"><span class="h">${MEDAL[rk[i]] || rk[i] + 1}</span><span class="n">${esc(r.name)}${isMe(r.name) ? ' (bạn)' : ''}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span><span class="s">${esc(r.sc)}</span>${r.bn != null ? `<span class="b">${esc(r.bn)}</span>` : ''}</div>`;
  const mi = items.findIndex((r) => isMe(r.name));
  return items.slice(0, limit).map(row).join('') + (mi >= limit ? `<div class="xh-r gap">…</div>${row(items[mi], mi)}` : '');
}
const col = (h, sub, body) => `<div class="xh-col"><h4>${h}</h4>${sub ? `<small>${sub}</small>` : ''}${body}</div>`;
const rankLine = (items, what, unit = '') => { const i = (items || []).findIndex((r) => isMe(r.name)), h = i < 0 ? 0 : items.findIndex((r) => r.sc === items[i].sc) + 1; return i < 0 ? `Bạn: chưa có tên trong bảng ${what}` : `Bạn: hạng <b>${h}</b> ${what} · <b>${esc(items[i].sc)}</b>${unit}${h > 1 ? ` · hạng 1: ${esc(items[0].sc)}` : ''}`; };
const tabs = (list, on, attr = 'sub', cls = '') => list.map(([k, t]) => `<button type="button" class="${cls}${k === on ? ' on' : ''}" data-${attr}="${k}">${t}</button>`).join('');

// ---- Cửa sổ ----
let open = null; // { back, nav, sub, kind, ctx, seq }
export function openRank(muc, ctx0) {
  const ctx = { ...(ctx0 || {}) };
  dispatchEvent(new CustomEvent('rank-ctx', { detail: ctx })); // main.js điền: zone, cleaner (danh hiệu ngày), cleanersToday
  let id = ALIAS[muc] || muc;
  if (!items().some((n) => n[0] === id && !n[3])) id = ctx.zone === 'den' ? 'vua' : ctx.zone === 'gym' ? 'gym' : 'day';
  close();
  try { localStorage.setItem(LS_SEEN, String(chot(Date.now()).last)); } catch { /* riêng tư */ }
  dispatchEvent(new CustomEvent('rank-seen'));
  const back = document.createElement('div'); back.className = 'xh-back';
  back.innerHTML = `<div class="xh-win" role="dialog" aria-label="Xếp hạng"><div class="xh-hd"><h2>🏆 Xếp hạng</h2><small></small><button type="button" aria-label="Đóng" title="Đóng (Esc)">✕</button></div>`
    + `<div class="xh-bd"><nav class="xh-nav">${(() => { let f = ''; return NAV.map((n) => { if (!n) return '<hr>'; if (n.f) { f = n.f; return `<button type="button" class="fold" data-fold="${n.f}" aria-expanded="true">▾ ${n.t}</button>`; } return `<button type="button" data-nav="${n[0]}"${f ? ` data-in="${f}"` : ''} class="${f ? 'kid' : ''}${n[3] ? ' soon" disabled title="Bắt đầu tính khi mở' : ''}">${n[1]}</button>`; }).join(''); })()}</nav><div class="xh-ct"></div></div><div class="xh-ft"></div></div>`;
  document.body.appendChild(back);
  const key = (e) => { e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } }; // phím không lọt xuống game bên dưới (Esc không làm rời bàn / rời đài)
  addEventListener('keydown', key, true);
  back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
  back.querySelector('.xh-hd button').addEventListener('click', close);
  back.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.fold) { const on = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(on)); b.textContent = `${on ? '▾' : '▸'}${b.textContent.slice(1)}`; back.querySelectorAll(`[data-in="${b.dataset.fold}"]`).forEach((x) => { x.hidden = !on; }); }
    else if (b.dataset.nav) show(b.dataset.nav);
    else if (b.dataset.go) openRank(b.dataset.go, ctx);
    else if (b.dataset.sub) { open.sub = b.dataset.sub; paint(); }
    else if (b.dataset.kind) { open.kind = b.dataset.kind; paint(); }
  });
  open = { back, key, ctx, nav: null, sub: null, kind: 'p', seq: 0 };
  show(id);
  return open;
}
function close() { if (!open) return; removeEventListener('keydown', open.key, true); open.back.remove(); open = null; }
export const closeRank = close;

function show(id) {
  if (!open) return;
  open.nav = id; open.sub = null; open.kind = 'p';
  open.back.querySelectorAll('.xh-nav button').forEach((b) => b.classList.toggle('on', b.dataset.nav === id));
  open.back.querySelector('.xh-nav button.on')?.scrollIntoView?.({ block: 'nearest' });
  paint();
}
// Vẽ panel phải: đặt "Đang tải…" rồi gọi hàm mục; kết quả về muộn (đã đổi mục / đóng) thì bỏ.
function paint() {
  const o = open; if (!o) return;
  const seq = ++o.seq, ct = o.back.querySelector('.xh-ct'), ft = o.back.querySelector('.xh-ft');
  o.back.querySelector('.xh-hd small').textContent = items().find((n) => n[0] === o.nav)?.[2] || '';
  const live = () => open === o && o.seq === seq;
  const set = (html, foot = '') => { if (!live()) return; ct.innerHTML = html; ft.innerHTML = foot; };
  set('<div class="xh-note">Đang tải…</div>');
  const fn = PANELS[o.nav] || (() => set('<div class="xh-note">Bắt đầu tính khi game mở.</div>'));
  Promise.resolve().then(() => fn(o, set)).catch((e) => { console.warn('[xephang]', e); set('<div class="xh-note">Không tải được bảng này, thử mở lại sau.</div>'); });
}

// ---- Từng mục ----
const WEEK_GROUPS = [['🎮 Game', ['snake2048', 'fight', 'splendor', 'co_vua', 'co_tuong', 'co_caro', 'loto']], ['🌿 Hoạt động', ['photobooth', 'bat', 'karaoke', 'gym']]]; // 💩 và 🍂 có mục riêng
const GO = { co_vua: 'co:vua', co_tuong: 'co:tuong', co_caro: 'co:caro' };
// Số nhỏ màu xám ở cột "Người đạt" (điểm / Elo / phút / số lần, +🪷 nếu có).
// cap (kỳ từ 12/11, tối đa 2 danh hiệu / người): người đeo là dòng `title` (có thể hạng 2, 3… khi người xếp trên đã đủ 2), không phải award 1.
function weekNum(g, gm, ex, cap, exCap, passed = false) { // passed: danh hiệu trao cho người xếp kế ⇒ 150 🪷 game mới vẫn ở người đứng đầu gốc, người đeo không có +150
  const r1 = (gm[g] || []).find((r) => (cap ? r.title : r.award === 1)), e1 = exCap && (g === 'bat' || g === 'loto' || g === 'karaoke') ? (ex[g] || []).find((r) => r.title) : (ex[g] || [])[0], plus = (b) => (b ? ` · +${b} 🪷` : ''), wk = passed ? 0 : WEEK_BONUS;
  switch (g) {
    case 'snake2048': return r1 ? `${num(r1.wins)} điểm${plus(r1.bonus)}` : '';
    case 'fight': case 'splendor': return r1 ? `Elo ${num(r1.wins)}${plus(r1.bonus)}` : '';
    case 'photobooth': return r1 ? `${num(r1.wins)} ảnh${plus(r1.bonus)}` : '';
    case 'loto': return e1 ? `${num(e1.s)} lần kinh${plus(wk)}` : '';
    case 'bat': return e1 ? `${num(e1.s)} phút${plus(wk)}` : '';
    case 'karaoke': return e1 ? `${num(e1.s)} điểm${plus(wk)}` : '';
    case 'gym': return e1 ? `${num(e1.fit)} điểm thể lực${plus(wk)}` : '';
    default: return e1 ? `Elo ${num(e1.elo)}${plus(wk)}` : '';
  }
}
// Bảng 3 cột (chủ sản phẩm "hạng mục → danh hiệu → người đạt"): rows = [{ ic, cat, title, holders, sub, go }]. Dòng của mình tô vàng nhạt; hoà: tên cách dấu phẩy; chưa ai: "chưa có".
function titleTable(rows, head = true) {
  return `<div class="xh-tt">${head ? '<div class="xh-tr hd"><span>Hạng mục</span><span>Danh hiệu</span><span>Người đạt</span></div>' : ''}${rows.map((r) => {
    const mine = r.holders.some(isMe), who = r.holders.length ? `<b>${r.holders.map((n) => esc(n) + (isMe(n) ? ' (bạn)' : '')).join(', ')}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}` : '<span class="none">chưa có</span>';
    return `<button type="button" class="xh-tr${mine ? ' me' : ''}"${r.go ? ` data-go="${r.go}" title="Xem bảng ${esc(r.cat)}"` : ' disabled'}><span class="c">${r.ic} ${esc(r.cat)}</span><span class="t">${esc(r.title)}</span><span class="w">${who}</span></button>`;
  }).join('')}</div>`;
}
const CAT = { snake2048: 'Rắn', fight: 'Võ đài', splendor: 'Splendor', photobooth: 'Chụp ảnh', co_vua: 'Cờ vua', co_tuong: 'Cờ tướng', co_caro: 'Caro', loto: 'Lô tô', bat: 'Bát xướng', karaoke: 'Karaoke', gym: 'Gym' };
const CAT_IC = { co_vua: CO_TITLE.vua.split(' ')[0], co_tuong: '🐘', co_caro: '❌⭕' };
const PANELS = {
  async titles(o, set) {
    const now = Date.now(), { last, next } = chot(now);
    const cd = `<div class="xh-cd"><span>⏳ Chốt tuần sau: thứ Năm ${ddmm(next)} 21:00 · còn ${left(next - now)}</span><span>Chốt ${ddmm(last)} · giữ tới thứ Năm ${ddmm(next)} 21:00</span></div>`;
    set(`${cd}<div class="xh-note">Đang tải…</div>`);
    const data = await loadPrev().catch(() => null), t = data?.titles || [], gm = data?.games || {}, ex = data?.extra?.games || {};
    // Tối đa 2 danh hiệu (rút gọn): bảng hiện như thường theo người ĐEO (Worker áp ngay); không băng / ghi chú. by: game trao cho người xếp kế ⇒ không ghi +150 🪷 game mới.
    const mine = [], by = data?.by || {};
    const sub = (g) => weekNum(g, gm, ex, data?.cap, data?.extra?.cap, !!by[g]?.rank);
    const held = new Set(data?.held || []), hide = (g) => held.has(g) || (by[g] && !by[g].rank); // chưa trao (chờ người đạt > 2 vào app xác nhận) / cả top 3 đã đủ 2 ⇒ ẩn hẳn
    const parts = WEEK_GROUPS.map(([h, gs], gi) => `<div class="xh-gh">${h}</div>${titleTable(gs.filter((g) => !hide(g)).map((g) => {
      const G = GAMES[g], hs = [...new Set(t.filter((x) => x.game === g).map((x) => x.name))]; if (hs.some(isMe)) mine.push(`${G.icon} ${G.name}`);
      return { ic: CAT_IC[g] || G.icon, cat: CAT[g], title: `${G.icon} ${G.name}`, holders: hs, sub: sub(g), go: GO[g] || g };
    }), gi === 0)}`).join(''); // hàng tiêu đề cột chỉ ở bảng đầu: Game + Hoạt động vừa một màn
    set(`${cd}${parts}${data ? '' : '<div class="xh-note">Chưa đọc được kết quả chốt tuần trước (cần đăng nhập bản thật).</div>'}`,
      mine.length ? `Bạn: đang giữ <b>${mine.length}</b> danh hiệu tuần · ${esc(mine.join(' · '))}` : 'Bạn: chưa giữ danh hiệu tuần nào · chơi để giành ở lần chốt sau');
  },
  async day(o, set) {
    const t = o.ctx.cleaner, now = Date.now(), toMid = D - ((now + 7 * H) % D);
    const head = `<div class="xh-cd"><span>⏳ Chốt ngày: 00:00 · còn ${left(toMid)}</span><span>người dọn nhiều nhất hôm nay làm Chiến thần ngày mai</span></div>`
      + titleTable([{ ic: '🧹', cat: 'Lao công Vườn Pet', title: `💩 ${FIRE_TITLE}`, holders: t?.name ? [t.name] : [], sub: t?.n ? `hôm qua dọn ${t.n} đống${t.days >= 2 ? ` · ${t.days} ngày liên tiếp` : ''}` : '', go: 'laocong' }]);
    set(`${head}<div class="xh-note">Đang tải…</div>`);
    const d = await cleaners('today', o.ctx).catch(() => null), items = (d?.top || []).map((r) => ({ name: r.name, sc: `🧹 ${r.n}` }));
    set(`${head}<div style="margin-top:14px">${col('Lao công hôm nay', 'đang tính, chốt 00:00', listHtml(items, { empty: d?.need ? NEED_GARDEN : d ? 'Chưa ai dọn hôm nay.' : 'Vườn Pet chưa mở.' }))}</div>`,
      d?.me?.rank ? `Bạn: hạng <b>${d.me.rank}</b> lao công hôm nay · <b>${d.me.n}</b> đống` : t?.name && isMe(t.name) ? 'Bạn đang là 💩 Chiến thần dọn phân hôm nay' : 'Bạn: chưa dọn đống nào hôm nay');
  },
  async special(o, set) {
    const data = await loadPrev().catch(() => null), now = Date.now();
    const leaf = (data?.titles || []).filter((x) => x.game === 'leaf' && (!x.until || x.until > now)), G = GAMES.leaf;
    set(titleTable([{ ic: '🍃', cat: 'Lá của ngày', title: `${G.icon} ${G.name}`, holders: [...new Set(leaf.map((x) => x.name))], sub: leaf[0]?.until ? `đeo tới ${ddmm(leaf[0].until)} · +${WEEK_BONUS} 🪷` : '' }])
      + '<div class="xh-who" style="margin-top:14px"><b>🍂 Lá vàng</b><span class="x">Nhặt Lá của ngày ở gốc cây bồ đề (Thiên Cảnh Đài) để có cơ hội nhận lá vàng. Nhặt càng nhiều ngày càng dễ trúng.</span><span class="x">Một người giữ 3 ngày, hết hạn thì mở lại cho người khác.</span></div>',
      leaf.some((x) => isMe(x.name)) ? 'Bạn đang giữ 🍂 Kim Diệp Hữu Duyên' : 'Bạn: chưa giữ danh hiệu đặc biệt nào');
  },
  snake2048: (o, set) => weekPanel(o, set, 'snake2048', [['week', '📅 Tuần'], ['all', '🏛️ Kỷ lục mọi thời']]),
  fight: (o, set) => weekPanel(o, set, 'fight', [['week', '📅 Tuần'], ['pvp', '⚔ Đấu người · Elo'], ['bot', '🤖 Đấu máy · Elo']]),
  splendor: (o, set) => weekPanel(o, set, 'splendor', [['week', '📅 Tuần'], ['elo', '📊 Elo mọi thời']]),
  photobooth: (o, set) => weekPanel(o, set, 'photobooth', null),
  vua: (o, set) => coPanel(o, set, 'vua'), tuong: (o, set) => coPanel(o, set, 'tuong'), caro: (o, set) => coPanel(o, set, 'caro'),
  async loto(o, set) {
    const [c, data] = await Promise.all([coTop().catch(() => null), loadPrev().catch(() => null)]);
    const elo = (c?.lists?.['loto:p'] || []).map((r) => ({ name: r.name, sc: num(r.elo), sub: `${r.g} ván` })), wk = (data?.extra?.games?.loto || []).map((r) => ({ name: r.name, sc: `${num(r.s)} lần` }));
    set(`<div class="xh-ttl">Danh hiệu: ${esc(CO_TITLE.loto)} · kinh nhiều nhất tuần · +${WEEK_BONUS} 🪷</div><div class="xh-cols">${col('Tuần trước · số lần kinh', data?.extra?.day ? `Đã chốt ${ddmm(data.extra.day)}` : 'Kết quả đã chốt', listHtml(wk, { empty: 'Chưa có ai kinh.' }))}${col('Elo lô tô', 'mọi thời · cập nhật mỗi 10 phút', listHtml(elo, { empty: c?.none ? 'Chỉ có trên bản thật (đã đăng nhập).' : 'Chưa ai có ván tính Elo.' }))}</div>`,
      rankLine(elo, 'Elo lô tô'));
  },
  async bat(o, set) {
    const data = await loadPrev().catch(() => null), wk = (data?.extra?.games?.bat || []).map((r) => ({ name: r.name, sc: `${num(r.s)} phút` }));
    set(`<div class="xh-ttl">Danh hiệu: ${esc(GAMES.bat.icon)} ${esc(GAMES.bat.name)} · nghe bát xướng nhiều phút nhất tuần · +${WEEK_BONUS} 🪷</div>${col('Tuần trước', data?.extra?.day ? `Đã chốt ${ddmm(data.extra.day)}` : 'Kết quả đã chốt', listHtml(wk, { empty: 'Chưa có ai nghe bát tuần trước.' }))}<div class="xh-fn"><span>Bát xướng ở bãi cỏ phía đông Chính Đài (Thiên Cảnh Đài) · số phút tuần này chốt thứ Năm 21:00</span></div>`,
      rankLine(wk, 'Bát xướng tuần trước'));
  },
  // 🎤 Karaoke VIP: Worker GET /karaoke/top (week | song | busy) + /karaoke/hot cho danh sách bài; open.kind = vid đang xem.
  async karaoke(o, set) {
    const sub = o.sub || 'week', bar = `<div class="xh-ttl">Danh hiệu: ${esc(GAMES.karaoke.icon)} ${esc(GAMES.karaoke.name)} · hạng 1 điểm tuần, cần ≥ 3 bài hát hết · +${WEEK_BONUS} 🪷</div><div class="xh-tabs">${tabs([['week', '📅 Tuần này'], ['prev', '🏁 Tuần trước'], ['song', '🎵 Theo bài'], ['busy', '🎙️ Chăm hát']], sub)}</div>`;
    const fn = '<div class="xh-fn"><span>Phòng Karaoke VIP ở nửa phải Game Room · bấm một cây mic để hát · mỗi bài chỉ tính lần cao nhất · tuần chốt thứ Năm 21:00</span></div>';
    set(`${bar}<div class="xh-note">Đang tải…</div>`);
    if (sub === 'prev') { // kết quả ĐÃ CHỐT (kv top3:extra qua GET /top3, như Bát / Lô tô), không gọi /karaoke
      const data = await loadPrev().catch(() => null), wk = (data?.extra?.games?.karaoke || []).map((r) => ({ name: r.name, sc: `${num(r.s)} điểm` }));
      return set(`${bar}${col('Tuần trước · tổng 5 bài cao nhất', data?.extra?.day ? `Đã chốt ${ddmm(data.extra.day)} · chỉ tính người ≥ 3 bài` : 'Kết quả đã chốt', listHtml(wk, { empty: 'Tuần trước chưa ai đủ 3 bài hát hết.' }))}${fn}`, rankLine(wk, 'Karaoke tuần trước'));
    }
    const s = getSession(), st = s && (await import('./pet/store.js').then((m) => m.sharedStore(s)).catch(() => null));
    if (!st?.on) return set(`${bar}<div class="xh-note">Bảng Karaoke chỉ có trên bản thật (đã đăng nhập).</div>${fn}`, 'Bạn: vào Phòng Karaoke VIP hát một bài nhé');
    const get = (p) => st.call('GET', p).catch(() => null);
    if (sub === 'song') {
      const hot = (await get('/karaoke/hot'))?.items || [], vid = o.kind !== 'p' ? o.kind : hot[0]?.vid;
      const chips = hot.length ? `<div class="xh-tabs">${tabs(hot.map((x) => [x.vid, esc(x.title.length > 28 ? `${x.title.slice(0, 27)}…` : x.title)]), vid, 'kind')}</div>` : '';
      const d = vid ? await get(`/karaoke/top?range=song&song=${encodeURIComponent(vid)}`) : null, items = (d?.top || []).map((r) => ({ name: r.name, sc: `${r.score} điểm` }));
      return set(`${bar}${chips}${d?.song ? col(`🎵 ${esc(d.song.title)}`, `${esc(d.song.channel)} · top 10 mọi thời`, listHtml(items)) : '<div class="xh-note">Chưa có bài nào được hát hết trong 7 ngày qua.</div>'}${fn}`, d?.me ? `Bạn: hạng <b>${d.me.rank}</b> bài này · <b>${d.me.score}</b> điểm` : 'Bạn: chưa hát hết bài này');
    }
    const d = await get(`/karaoke/top?range=${sub}`), wk = sub === 'week';
    const items = (d?.top || []).map((r) => (wk ? { name: r.name, sc: `${num(r.pts)} điểm`, sub: `${r.n} bài` } : { name: r.name, sc: `${num(r.min)} phút`, sub: `${r.n} bài` }));
    set(`${bar}${col(wk ? 'Tuần này · tổng 5 bài cao nhất' : 'Chăm hát tuần này', d ? `Đang tính · chốt thứ Năm ${ddmm(chot(Date.now()).next)} 21:00${wk ? ' · mờ = chưa đủ 3 bài' : ' · chỉ hiển thị, không trao danh hiệu'}` : 'Không tải được bảng', listHtml(items.map((r, i) => ({ ...r, low: wk && (d.top[i]?.n || 0) < 3 })), { empty: 'Chưa ai hát hết bài nào tuần này.' }))}${fn}`,
      d?.me ? `Bạn: hạng <b>${d.me.rank}</b> · ${wk ? `<b>${num(d.me.pts)}</b> điểm tuần` : `<b>${d.me.min}</b> phút, ${d.me.n} bài`}` : 'Bạn: chưa hát hết bài nào tuần này');
  },
  async gym(o, set) {
    const [top, data] = await Promise.all([gymTop().catch(() => []), loadPrev().catch(() => null)]);
    const st = (Array.isArray(top) ? top : []).map((r) => ({ name: r.name, sc: `${r.score} ngày` })), fit = (data?.extra?.games?.gym || []).map((r) => ({ name: r.name, sc: `${num(r.fit)} điểm` }));
    set(`<div class="xh-ttl">Danh hiệu: ${GAMES.gym.icon} ${esc(GAMES.gym.name)} · điểm thể lực Gym cao nhất tuần · +${WEEK_BONUS} 🪷</div><div class="xh-cols">${col('Ông Hoàng Bá Khí tuần trước', data?.extra?.day ? `Đã chốt ${ddmm(data.extra.day)} · hoà thì cùng nhận` : 'Kết quả đã chốt', listHtml(fit, { empty: 'Chưa có ai.' }))}${col('🔥 Chuỗi tập dài nhất', 'số ngày tập liền', listHtml(st, { empty: 'Chưa có ai.' }))}</div>`,
      rankLine(st, 'chuỗi tập Gym'));
  },
  async laocong(o, set) {
    const sub = o.sub || 'today', T = [['today', 'Hôm nay'], ['week', 'Tuần này'], ['all', 'Tổng']], t = o.ctx.cleaner;
    const d = await cleaners(sub, o.ctx).catch(() => null), items = (d?.top || []).map((r) => ({ name: r.name, sc: `🧹 ${r.n}` }));
    if (d?.need) return set(`<div class="xh-tabs">${tabs(T, sub)}</div><div class="xh-note">${NEED_GARDEN}</div>`, 'Bạn: vào Vườn Pet để xem hạng lao công');
    set(`<div class="xh-tabs">${tabs(T, sub)}</div>${sub === 'today' ? `<div class="xh-ttl">💩 ${esc(FIRE_TITLE)} hôm nay: ${t?.name ? esc(t.name) : 'chưa ai'} · người dọn nhiều nhất hôm nay làm Chiến thần ngày mai</div>${(o.ctx.resting || []).map((n) => `<div class="xh-ttl">🏆 ${esc(n)} đang ở tượng vàng · ai sẽ là người tiếp theo?</div>`).join('')}` : ''}${listHtml(items, { empty: d ? 'Chưa ai dọn, bấm vào đống 💩 ngoài sân Vườn Pet để mở hàng nhé.' : 'Vườn Pet chưa mở.' })}`,
      d?.me?.rank ? `Bạn: hạng <b>${d.me.rank}</b> lao công ${T.find((x) => x[0] === sub)[1].toLowerCase()} · <b>${d.me.n}</b> đống` : 'Bạn: chưa dọn đống nào');
  },
};

// Game Room: Tuần trước | Tuần này (top3:week + /top3) + thẻ con Elo / Kỷ lục.
async function weekPanel(o, set, gid, T) {
  const g = GAMES[gid], sub = o.sub || 'week', bar = T ? `<div class="xh-tabs">${tabs(T, sub)}</div>` : '';
  if (sub === 'all') {
    const rows = (await loadAllTime().catch(() => [])) || [], items = rows.map((r) => ({ name: r.name, sc: num(r.score) }));
    return set(`${bar}${col('🏛️ Kỷ lục Rắn mọi thời', 'điểm cao nhất · không reset', listHtml(items))}`, rankLine(items, 'kỷ lục Rắn', ' điểm'));
  }
  if (sub === 'pvp' || sub === 'bot') {
    const rows = (await fightTop(sub).catch(() => [])) || [], items = rows.map((r) => ({ name: r.name, sc: num(r.elo) }));
    return set(`${bar}${col(sub === 'pvp' ? '⚔ Elo đấu người' : '🤖 Elo đấu máy', 'mọi thời · top 5', listHtml(items))}`, rankLine(items, sub === 'pvp' ? 'Elo đấu người' : 'Elo đấu máy'));
  }
  if (sub === 'elo') {
    const lb = await splTop().catch(() => null), items = (lb?.top || []).map((r) => ({ name: r.name, sc: num(r.elo), sub: `${r.wins}/${r.games} ván thắng` }));
    return set(`${bar}${col('📊 Elo Splendor', 'mọi thời · ván có bot không tính Elo', listHtml(items, { empty: 'Chưa có ván nào kết thúc. Mỗi người bắt đầu 1000 Elo.' }))}`, rankLine(items, 'Elo Splendor'));
  }
  const [w, p] = await Promise.allSettled([loadWeek(gid), loadPrev()]);
  const now = Date.now(), { last, next } = chot(now), rest = !demo() && now - last < 10 * H;
  const toItems = (rows, prev) => (rows || []).map((r) => ({ name: r.name, sc: num(r.wins ?? 0), sub: g.unit && r.played != null ? `${r.played} ${g.unit}` : '', low: !prev && g.min && (r.wins ?? 0) < g.min, bn: prev ? (r.bonus ? `+${r.bonus} 🪷` : '') : undefined }));
  const prevRows = p.status === 'fulfilled' ? p.value?.games?.[gid] : null, weekRows = w.status === 'fulfilled' ? w.value?.rows : null;
  const prevI = toItems(prevRows, true), weekI = toItems(weekRows, false);
  const cPrev = prevI.length ? col('Tuần trước', p.value?.day ? `Đã chốt ${ddmm(p.value.day)}` : 'Kết quả đã chốt', listHtml(prevI)) : p.status === 'rejected' ? col('Tuần trước', '', '<div class="xh-note">Không tải được kết quả tuần trước.</div>') : '';
  const cWeek = rest ? '' : w.status === 'rejected' ? col('Tuần này', '', '<div class="xh-note">Không tải được bảng tuần này.</div>') : col('Tuần này', `Đang tính · chốt thứ Năm ${ddmm(next)} 21:00`, listHtml(weekI, { empty: g.unit ? 'Chưa ai thắng trận / ván nào tuần này.' : 'Chưa ai có điểm tuần này.' }));
  const parts = [cPrev, cWeek].filter(Boolean);
  const fn = `<div class="xh-fn"><span>${esc(g.by)}</span>${g.idle ? `<span class="w">⚠️ ${esc(IDLE_NOTE)}</span>` : ''}<span class="pill">${g.one ? '🥇150 🪷' : BONUS}</span>${rest ? '<span>Kỳ mới bắt đầu thứ Sáu 07:00</span>' : ''}</div>`;
  set(`${bar}<div class="xh-ttl">Danh hiệu: ${g.icon} ${esc(g.name)} · top 1 tuần trước</div><div class="xh-cols${parts.length < 2 ? ' one' : ''}">${parts.join('') || '<div class="xh-note">Kỳ mới bắt đầu thứ Sáu 07:00.</div>'}</div>${fn}`,
    rest ? rankLine(prevI, `${g.head} tuần trước`) : rankLine(weekI, `${g.head} tuần này`));
}

// Cờ vua / Cờ tướng / Caro: thẻ con Với người | Với máy (co:top, cache 10 phút).
async function coPanel(o, set, game) {
  const kind = o.kind || 'p', c = await coTop().catch(() => null);
  const kinds = `<div class="xh-tabs"><span class="sp"></span>${tabs([['p', '👥 Với người'], ['m', '🤖 Với máy']], kind, 'kind', 'k')}</div>`;
  if (c?.off) return set(`${kinds}<div class="xh-note">Elo đang tắt tạm.</div>`);
  const list = c?.lists?.[`${game}:${kind}`] || [], m = c?.me?.[`${game}:${kind}`];
  const items = list.map((r) => ({ name: r.name, sc: num(r.elo), sub: `${r.g} ván · ${r.w}-${r.dr}-${Math.max(0, r.g - r.w - r.dr)}` }));
  const i = items.findIndex((r) => isMe(r.name)), what = `${CO_G[game].toLowerCase()} ${kind === 'p' ? 'với người' : 'với máy'}`;
  const foot = i >= 0 ? `Bạn: hạng <b>${i + 1}</b> ${what} · Elo <b>${items[i].sc}</b>${i > 0 ? ` · cách hạng 1: ${list[0].elo - list[i].elo} điểm` : ''}` : m ? `Bạn: ngoài top 10 ${what} · Elo <b>${num(m.elo)}</b>` : `Bạn: chưa có ván ${what} tính Elo`;
  set(`${kinds}<div class="xh-ttl">${kind === 'p' ? `${esc(CO_TITLE[game])} · top 1 đấu người tuần · +${WEEK_BONUS} 🪷` : 'Đấu máy: luyện tay, không có danh hiệu'}</div>`
    + listHtml(items, { empty: c?.none ? 'Bảng xếp hạng chỉ có trên bản thật (đã đăng nhập).' : 'Chưa ai có ván tính Elo, bạn là người đầu tiên nhé!' })
    + '<div class="xh-fn"><span>Elo khởi đầu 1000 · cập nhật mỗi 10 phút · chỉ hiện người có ít nhất 1 ván tính Elo · T-H-B: thắng-hoà-bại</span></div>', foot);
}
