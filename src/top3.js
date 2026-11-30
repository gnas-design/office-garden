// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Top 3 tuần các game (/ 7): chunk nạp lười (import khi mở bảng hoặc khi có danh hiệu).
// 1 Dữ liệu cho cửa sổ 🏆 Xếp hạng chung (src/xephang.js, chunk riêng; thiết kế). openTop3(game) cũ = lối tắt mở cửa sổ đó ở mục `game`.
//    "🏛️ Kỷ lục mọi thời" Rắn: loadAllTime (scores:top, 1 lần query, cache 5 phút).
//    Tuần này  = Convex `top3:week` { token, game, now (làm tròn phút) } → { from, to, rows: [{ name, wins, played }] }: đọc 1 lần khi mở, cache 60 s ở máy, KHÔNG onUpdate.
//    Tuần trước = Worker pet GET /top3 → { now, last: { day, from, to, games: { fight: [{ rank, name, wins, played, award, bonus }], splendor, snake2048 } }, titles: [{ game, name, label, day }], extra: { day, games: { bat, loto, karaoke, gym, co_* } } }
//                 (gộp thành { day, from, to, games, titles, extra }):
//                 đọc 1 lần, cache localStorage tới lần chốt kế (thứ Năm 21:00 giờ VN). Thiếu trường nào thì ẩn phần đó.
// 2) tagTitles(): huy hiệu danh hiệu top 1 trên thẻ tên (hiện đủ mọi danh hiệu xếp chồng dọc, không gộp +n). main.js gọi từ setTitles.
// Chạy local không có Convex / Worker: `?top3demo=1` dựng dữ liệu giả để soi giao diện.
import { getSession } from './api.js';
import { injectCss } from './css/inject.js';
import CSS from './css/top3.css.js';
import { FIRE_WEAK, FIRE_MAX_LIVE, FIRE_TITLE } from './titleFire.js';
import { chot } from './top3time.js';
import { CO_TITLE } from '../convex/lib/coelo.js'; // chữ danh hiệu cờ: nguồn một chỗ (hộp 🏆 + Worker dùng cùng)
injectCss('top3', CSS);

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const H = 3600e3, D = 86400e3, VN = 7 * H;
// Tên danh hiệu (khớp TITLES ở pet-worker/src/top3.js), màu theo game, ngưỡng, đơn vị, thước đo (Võ đài / Splendor = Elo hiện tại, Rắn = điểm cao nhất trong tuần).
export const GAMES = {
  fight: { icon: '🥊', name: 'Minh Chủ Võ Lâm', head: 'Võ đài', cls: 't1-fight', min: 0, unit: 'trận', sc: 'Elo đấu người hiện tại', by: 'Elo đấu người hiện tại · phải đấu với ≥ 3 người khác nhau trong tuần', idle: true },
  splendor: { icon: '💎', name: 'Phú Hộ Đá Quý', head: 'Splendor', cls: 't1-gem', min: 0, unit: 'ván', sc: 'Elo hiện tại', by: 'Elo hiện tại · phải chơi ≥ 1 ván trong tuần', idle: true },
  photobooth: { icon: '📸', name: 'Xí Xọn', head: 'Photobooth', cls: 't1-photo', min: 1, unit: '', sc: 'Số ảnh chụp trong tuần', by: 'Số ảnh chụp trong tuần · chỉ hạng 1 nhận thưởng', one: true },
  snake2048: { icon: '🐍', name: 'Xà Vương Luồn Lách', head: 'Rắn Công Sở', cls: 't1-snake', min: 1, unit: '', sc: 'Điểm cao nhất trong tuần', by: 'Điểm cao nhất trong tuần' },
  // Game mới (chỉ danh hiệu, không 🪷; khớp WEEK_TITLES ở pet-worker/src/week.js). Chỉ dùng cho pill trên thẻ tên (không có tab trong bảng: TABS bên dưới).
  leaf: { icon: '🍂', name: 'Kim Diệp Hữu Duyên', head: 'Lá Bồ Đề', cls: 't1-leaf', leaves: 1, tip: 'lá vàng: nhặt Lá của ngày càng nhiều ngày càng dễ trúng, đeo 3 ngày' },
  gym: { icon: '🏋️', name: 'Ông Hoàng Bá Khí', head: 'Gym', cls: 't1-gym', tip: 'điểm thể lực Gym cao nhất tuần trước' },
  bat: { icon: '🥣', name: 'Tâm Tịnh Như Bát', head: 'Bát xướng', cls: 't1-bat', tip: 'nghe bát xướng nhiều phút nhất tuần trước' },
  loto: { icon: '🎱', name: 'Thần Kinh Lô Tô', head: 'Lô tô', cls: 't1-loto', tip: 'kinh nhiều nhất tuần trước' },
  karaoke: { icon: '🚿🎤', name: 'Ca Sĩ Phòng Tắm', head: 'Karaoke', cls: 't1-kara', tip: 'tổng 5 bài karaoke cao nhất tuần trước, ≥ 3 bài hát hết' }, // khớp WEEK_TITLES.karaoke ở Worker
  // Cờ ("có danh hiệu là có thưởng"): top 1 Elo bảng người tuần trước (có ván với người trong tuần), khớp WEEK_TITLES.co_* ở Worker.
  ...Object.fromEntries([['vua', 'Cờ vua', 't1-covua'], ['tuong', 'Cờ tướng', 't1-cotuong'], ['caro', 'Caro', 't1-cocaro']].map(([g, head, cls]) => {
    const [icon, ...rest] = CO_TITLE[g].split(' ');
    return [`co_${g}`, { icon, name: rest.join(' '), head, cls, tip: `Elo ${head.toLowerCase()} (đấu người) cao nhất tuần trước` }];
  })),
  // Đã đặt tên, CHƯA trao (WEEK_SOON ở Worker): arcade 🕹️ Ông Hoàng Game Thùng, race 🏎️ Ma Tốc Độ, que 🀄 Đại Cát Chi Nhân (quẻ chưa cần). Thêm vào đây khi game mở.
};
export const BONUS = '🥇150 🥈100 🥉50 🪷';
export const IDLE_NOTE = 'Không chơi trận / ván nào trong tuần: sau chốt thứ Năm 21:00 Elo về 1000'; // (top3:resetIdle); chữ nháp, thiết kế chỉnh // khớp hằng số Worker

// Ngày (yyyy-mm-dd, giờ VN) từ chuỗi ngày hoặc ms; '' nếu không đọc được.
export const dayKey = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : typeof v === 'number' && v > 1e11 ? new Date(v + VN).toISOString().slice(0, 10) : '');
export const ddmm = (v) => { const k = dayKey(v); return k ? `${k.slice(8, 10)}/${k.slice(5, 7)}` : ''; };
const meNames = () => { const n = getSession()?.me?.name || '', s = n.split(' ').slice(-1)[0]; return [n, s]; };
export const isMe = (name) => !!name && meNames().includes(name);

// Lá vàng rơi theo gió (chỉ CSS, top3.css.js `.lf`; đơn vị em theo --s): [x %, cỡ, trễ s, chu kỳ s, trôi ngang, rơi dọc]; trôi chéo sang phải, mỗi lá fade in rồi fade out.
const LEAVES = [[8, 1, -1.2, 5.6, 3.2, 2.8], [24, .8, -3.6, 4.4, 2.6, 2.4], [41, 1.2, -.4, 6.4, 3.7, 3.1], [57, .8, -4.8, 4.9, 2.8, 2.6], [72, 1, -2.4, 5.9, 3.3, 2.9], [86, .7, -5.5, 4.2, 2.2, 2.2], [33, .9, -2.9, 5.2, 3, 3]]
  .map(([x, z, d, t, dx, dy]) => `<i class="lf" style="--x:${x}%;--z:${z}em;--d:${d}s;--t:${t}s;--dx:${dx}em;--dy:${dy}em"></i>`).join('');
// ---- Danh hiệu (cùng DOM với mockup title-top1-games.html) ----
// Pill ≤ 20 ký tự; tên > 18 ký tự thì co chữ 10,5 px. Không in ngày trên pill ("nhìn thô"), ngày chốt chỉ ở tooltip.
export function pill(t, px = 12, still = false) {
  const g = GAMES[t.game]; if (!g) return '';
  if ([...g.name].length > 18) px = Math.min(px, 10.5);
  const txt = esc(g.name), d = ddmm(t.day), tip = `${g.icon} ${g.name}${d ? ` · chốt ${d}` : ''} (${g.tip || `top 1 ${g.head} tuần trước`})`;
  return `<span class="title-top1 ${g.cls}${still ? ' static' : ''}" style="--s:${px}px" title="${esc(tip)}"><span class="p l">${g.icon}</span>`
    + `<span class="t"><span class="sh">${txt}</span><span class="sh2">${txt}</span><span class="g">${txt}</span></span><span class="p r">${g.icon}</span>`
    + `<span class="em"></span><span class="sp"></span><span class="sp"></span><span class="sp"></span>${g.leaves ? LEAVES : ''}</span>`;
}

// Thẻ tên: hiện ĐỦ mọi danh hiệu của người đó, xếp chồng dọc (mới nhất trên cùng; Chiến thần dọn phân `.tagfire` do main.js dựng sẵn, nằm ngay trên khối này; Gym `.taggym` ngay dưới).
// Gọi lại thoải mái: luôn xoá `.tagtop` cũ rồi dựng lại.
export function tagTitles(members, titles) {
  let live = 0; // huy hiệu lửa động ≤ FIRE_MAX_LIVE, từ cái sau tĩnh (cùng quy ước Chiến thần dọn phân)
  for (const m of members) {
    const wrap = m.tagEl?.parentElement; if (!wrap) continue;
    wrap.querySelectorAll('.tagtop').forEach((e) => e.remove());
    const nm = m.def?.name || '', short = nm.split(' ').slice(-1)[0];
    const mine = (titles || []).filter((t) => t && GAMES[t.game] && (t.name === nm || t.name === short)).sort((a, b) => (dayKey(b.day) < dayKey(a.day) ? -1 : 1));
    if (!mine.length) continue;
    const cleaner = wrap.querySelector('.tagfire') ? 1 : 0, n = cleaner + mine.length, dense = n >= 5; // hiện ĐỦ mọi danh hiệu, xếp chồng dọc; ≥ 5 thì thu nhỏ nhẹ
    const box = document.createElement('div'); box.className = `tagtop${dense ? ' dense' : ''}`;
    box.innerHTML = mine.map((t) => pill(t, dense ? 10 : 11, FIRE_WEAK || live++ >= FIRE_MAX_LIVE)).join('');
    wrap.insertBefore(box, m.tagEl);
  }
}

// ---- Dữ liệu ----
export const demo = () => !!getSession()?.local && new URLSearchParams(location.search).has('top3demo');
const weekCache = new Map(); // game -> { at, p } (60 s)
export function loadWeek(game) { // cửa sổ 🏆 (src/xephang.js): mở lại / đổi mục trong 60 s không đọc lại
  const c = weekCache.get(game); if (c && Date.now() - c.at < 60_000) return c.p;
  const s = getSession();
  const p = demo() ? Promise.resolve(demoWeek(game)) : s?.client ? s.client.query('top3:week', { token: s.token, game, now: Math.floor(Date.now() / 60_000) * 60_000 }) : Promise.resolve(null);
  weekCache.set(game, { at: Date.now(), p }); p.catch(() => weekCache.delete(game)); // lỗi thì lần mở sau thử lại
  return p;
}
// G1: /top3 có phần "của mình" (mine) ⇒ cache khoá theo email (máy dùng chung không lẫn người).
export const CHOT_CUOI_WIN = 15 * H; // khung gọi lại /top3 mỗi 10 phút: 15 giờ đầu sau chốt (đa số người chọn vào app sáng thứ Sáu); ngoài khung thấy ở lần mở app kế
const lsPrev = () => `top3-prev:${String(getSession()?.me?.email || '').toLowerCase()}`;
let prevP = null;
// "Tuần trước": cache localStorage { at, data } hợp lệ khi đã đọc SAU lần chốt gần nhất và là kết quả của đúng lần chốt đó (hoặc Worker chưa kịp chốt: thử lại sau 10 phút).
// force: bỏ cache (sau khi xác nhận / gọi lại 10 phút trong khung 21:00 → 12:00).
export function loadPrev(force = false) {
  const now = Date.now(), { last } = chot(now);
  let c = null; try { c = JSON.parse(localStorage.getItem(lsPrev()) || 'null'); } catch { /* riêng tư / hỏng */ }
  // 15 giờ đầu sau chốt (vận hành ~6.000 request / tuần): người chọn xác nhận là trao tiếp ngay ⇒ đọc lại sau 10 phút; ngoài khung như cũ.
  const live = c?.data?.cap && now - last < CHOT_CUOI_WIN;
  if (!force && !demo() && c?.data && 'extra' in c.data && c.at >= last && (dayKey(c.data.day) === dayKey(last) || now - c.at < 600_000)
    && !(live && now - c.at >= 600_000)) return Promise.resolve(c.data);
  prevP ||= (async () => {
    let data;
    if (demo()) data = demoPrev();
    else {
      const s = getSession(); if (!s) return null;
      const store = (await import('./pet/store.js')).sharedStore(s);
      if (!store.on) return null; // chưa nối Worker: ẩn cột này
      const r = await store.top3(); // Worker: { now, last: { day, from, to, games } | null, titles }
      // extra: bảng tuần trước game mới (Bát / Lô tô / Gym / cờ) cho cửa sổ 🏆; pending: { games, until, final } khi có người đạt > 2 đang chọn; mine: phần của mình (choose / got)
      data = { ...(r?.last || {}), titles: Array.isArray(r?.titles) ? r.titles : [], extra: r?.extra || null, pending: r?.pending || null, mine: r?.mine || null };
      try { localStorage.setItem(lsPrev(), JSON.stringify({ at: Date.now(), data })); } catch { /* đầy / riêng tư */ }
    }
    if (Array.isArray(data?.titles)) dispatchEvent(new CustomEvent('top3-titles', { detail: withMine(data) })); // thẻ tên cập nhật ngay (main.js lắng nghe)
    return data;
  })().finally(() => { prevP = null; });
  return prevP;
}

// (cũ) thẻ tên đeo tạm: Worker áp ngay nên titles đã đúng; giữ hàm cho nơi gọi.
export const withMine = (data) => (Array.isArray(data?.titles) ? data.titles : []);
// Lưu lựa chọn 2 danh hiệu (POST /week/keep): trả kết quả Worker; xong thì đọc lại /top3 (bỏ cache) để thẻ tên / bảng cập nhật.
export async function saveKeep(period, keep) {
  if (demo()) { // ?top3demo=chon&c2err=403|500|net: giả lỗi để kiểm tay
    const er = new URLSearchParams(location.search).get('c2err');
    if (er) throw Object.assign(new Error(er), er === 'net' ? { code: 'net' } : { code: er === '403' ? 'not-chooser' : 'server', status: Number(er) });
    demoKeep = [...keep]; await loadPrev(true); return { ok: true, keep, changed: true };
  }
  const s = getSession(); if (!s) throw new Error('auth');
  const store = (await import('./pet/store.js')).sharedStore(s);
  const r = await store.call('POST', '/week/keep', { period, keep });
  await loadPrev(true).catch(() => null);
  return r;
}
// Lúc mở app (main.js, sau khi app yên) và mỗi 10 phút trong 15 giờ đầu sau chốt: người đạt > 2 chưa xác nhận ⇒ popup BẮT BUỘC (chunk src/chon2.js);
// người được trao danh hiệu từ hạng kế ⇒ thẻ chúc mừng nêu tên (một lần cho mỗi bộ mục). force: đọc lại /top3.
export async function checkMine(force = false) {
  const data = await loadPrev(force).catch(() => null), m = data?.mine;
  if (!m) return;
  const ls = (k) => { try { return !!localStorage.getItem(k); } catch { return false; } };
  const c = m.choose;
  if (c && !c.keep && !c.locked) {
    let off = false; try { off = !!sessionStorage.getItem(`chon2-off:${c.period}`); } catch { /* riêng tư */ }
    if (off) return; // Để sau / lỗi 3 lần trong phiên
    if (!force && !demo()) return checkMine(true); // bản lưu có thể cũ (💩 đổi người ⇒ hết là người chọn): đọc lại /top3 một lần trước khi hiện popup
    import('./chon2.js').then((x) => x.openChoose(data)).catch((e) => console.warn('[chon2]', e));
    return;
  }
  if (m.got?.length) {
    const k = `chon2-got:${data.day}:${m.got.map((x) => x.game).join(',')}`;
    if (!ls(k)) import('./chon2.js').then((x) => { x.openGot(data); try { localStorage.setItem(k, '1'); } catch { /* riêng tư */ } }).catch((e) => console.warn('[chon2]', e));
  }
}

// "🏛️ Kỷ lục mọi thời" (mục Rắn của cửa sổ 🏆): top 3 `scores:top` game snake2048 (không reset), MỘT lần `query` khi mở tab, cache 5 phút, không onUpdate.
let allCache = null; // { at, p }
export function loadAllTime() {
  if (allCache && Date.now() - allCache.at < 300_000) return allCache.p;
  const s = getSession();
  const p = demo() ? Promise.resolve([{ name: 'Hùng', score: 32192 }, { name: 'Minh', score: 29770 }, { name: getSession()?.me?.name || 'SangLN', score: 26020 }])
    : s?.client ? s.client.query('scores:top', { token: s.token, game: 'snake2048' }) : Promise.resolve([]);
  allCache = { at: Date.now(), p }; p.catch(() => { allCache = null; });
  return p;
}

// Dữ liệu giả cho `?top3demo=1` (chỉ bản local).
function demoWeek(game) {
  const me = getSession()?.me?.name || 'SangLN', n = ['Thu Trà', me, 'Hùng', 'Yến', 'Minh', 'Tú', 'Khải'];
  const w = game === 'photobooth' ? [23, 17, 12, 9, 6, 3, 1] : game === 'fight' ? [1342, 1288, 1251, 1200, 1187, 1140, 1093] : game === 'snake2048' ? [8192, 6144, 4096, 2048, 1024, 512, 96] : [1265, 1230, 1212, 1180, 1166, 1120, 1080];
  return { from: chot(Date.now()).last + 10 * H, to: chot(Date.now()).next, rows: n.map((name, i) => ({ name, wins: w[i], played: game === 'snake2048' ? 1 : 12 - i + (i % 3) })) };
}
let demoKeep = null; // ?top3demo=chon: lựa chọn lưu trong phiên (không gọi Worker)
function demoPrev() {
  const me = getSession()?.me?.name || 'SangLN', { last } = chot(Date.now()), day = dayKey(last);
  const d = demoBase(me, last, day);
  // ?top3demo=chon: mình đạt 3 danh hiệu (Võ đài, Rắn, 💩), Worker đã áp mặc định; ?top3demo=got: mình được trao ♛ Napoleon (hạng 2) vì Thu Trà đã đủ 2
  const mode = new URLSearchParams(location.search).get('top3demo'), dl = chot(Date.now()).next;
  if (mode === 'chon') Object.assign(d, { cap: 2, mine: { choose: { period: day, deadline: dl, games: [{ game: 'fight', val: 1342 }, { game: 'snake2048', val: 12480 }, { game: 'cleaner', val: 31 }], keep: demoKeep, def: demoKeep || ['fight', 'snake2048'], locked: false } } });
  if (mode === 'got') Object.assign(d, { cap: 2, by: { co_vua: { rank: 2, by: ['Thu Trà'] } }, mine: { got: [{ game: 'co_vua', rank: 2, val: 1298, by: ['Thu Trà'] }] } });
  return d;
}
function demoBase(me, last, day) {
  const mk = (a, b, c, w, p) => [a, b, c].map((name, i) => ({ rank: i + 1, name, wins: w[i], played: p ? 1 : w[i] + 3, award: i + 1, bonus: [150, 100, 50][i] }));
  return { day, from: last - 7 * D + 10 * H, to: last, games: { fight: mk('Thu Trà', me, 'Hùng', [1310, 1275, 1240]), splendor: mk(me, 'Yến', 'Thu Trà', [1250, 1218, 1190]), snake2048: mk('Hùng', 'Minh', me, [10240, 7168, 5120], 1), photobooth: mk(me, 'Thu Trà', 'Yến', [31, 22, 15], 1).map((r) => (r.rank > 1 ? { ...r, award: 0, bonus: 0 } : r)) },
    titles: [{ game: 'fight', name: 'Thu Trà', day }, { game: 'splendor', name: me, day }, { game: 'snake2048', name: me, day }, { game: 'snake2048', name: 'Hùng', day },
      { game: 'leaf', name: 'Yến', day }, { game: 'gym', name: 'Minh', day }, { game: 'gym', name: 'Yến', day }, { game: 'bat', name: 'Thu Trà', day }, { game: 'loto', name: 'Hùng', day }, { game: 'karaoke', name: 'Tú', day },
      { game: 'co_vua', name: 'Tú', day }, { game: 'leaf', name: me, day }, { game: 'gym', name: me, day }, { game: 'co_vua', name: me, day }, { game: 'co_tuong', name: 'Khải', day }, { game: 'co_caro', name: 'Minh', day }], // game mới 05/11 + cờ 06/11: soi pill
    extra: { day, games: { bat: [{ rank: 1, name: 'Thu Trà', s: 186, award: 1 }, { rank: 2, name: me, s: 140 }, { rank: 3, name: 'Tú', s: 95 }], loto: [{ rank: 1, name: 'Hùng', s: 7, award: 1 }, { rank: 2, name: 'Yến', s: 5 }],
      karaoke: [{ rank: 1, name: 'Tú', s: 431, award: 1 }, { rank: 2, name: me, s: 402 }, { rank: 3, name: 'Thu Trà', s: 377 }],
      gym: [{ name: 'Minh', fit: 1240 }, { name: 'Yến', fit: 1240 }], co_vua: [{ name: 'Tú', elo: 1312 }], co_tuong: [{ name: 'Khải', elo: 1288 }], co_caro: [{ name: 'Minh', elo: 1250 }] } } };
}

// ---- Cửa sổ 🏆 Xếp hạng chung (06/11, chủ sản phẩm "một nút chung"): phần vẽ ở chunk riêng src/xephang.js; openTop3 giữ làm lối tắt cũ ----
export function openTop3(gid) { return import('./xephang.js').then((m) => m.openRank(gid)).catch((e) => console.warn('[xephang]', e)); }
