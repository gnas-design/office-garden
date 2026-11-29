// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Thẻ quẻ lá xăm 2 cột (thiết kế, mockup 13 / 14 / 15): HTML thuần, mọi chữ qua esc. Tách khỏi index.js để check-den render thử cả 100 quẻ không cần three / DOM.
// Kèm sổ "hoá giải vui" quẻ Hạ: localStorage 'den-giai' = { "<key>|<ngày VN>|<số quẻ>": số lần vái 0..3 }, xoá mục cũ hơn 30 ngày.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Bộ màu theo bậc: Thượng đỏ son, Trung nâu hổ phách, Hạ chàm (bậc Thượng Thượng / Hạ Hạ dùng chung màu bậc gần nhất)
export const THEME = {
  th: { band: '#b91c1c', band2: '#dc2626', seal: '#dc2626', z: '上', ten: 'Thượng', k: 'tốt', glow: '#fbbf24' },
  tr: { band: '#92400e', band2: '#b45309', seal: '#b45309', z: '中', ten: 'Trung', k: 'bình', glow: '#fef3c7' },
  ha: { band: '#312e81', band2: '#4338ca', seal: '#4338ca', z: '下', ten: 'Hạ', k: 'cần cẩn thận', glow: '#a5b4fc' },
};
export const themeOf = (bac) => THEME[bac === 'tt' ? 'th' : bac === 'hh' ? 'ha' : bac] || THEME.tr;
const DIGIT = '〇一二三四五六七八九';
// Số chữ Hán 1..100 (第一籤 … 第一百籤)
export function hanNum(n) {
  if (n === 100) return '一百';
  const t = Math.floor(n / 10), o = n % 10;
  return n < 10 ? DIGIT[n] : `${t > 1 ? DIGIT[t] : ''}十${o ? DIGIT[o] : ''}`;
}
// Q = module que.js; opts: { again, readOnly, who, giai } — giai: số lần vái đã đánh (0..3) cho quẻ Hạ của chính mình, null = không hiện ô hoá giải
export function cardHtml(qq, Q, { again = false, readOnly = false, who = '', giai = null } = {}) {
  const b = Q.BAC[qq.bac];
  const T = themeOf(qq.bac), xau = !!b.xau, own = xau && giai != null && !readOnly && !who, solved = own && giai >= 3;
  const sub = who ? `<div class="again">Quẻ hôm nay của ${esc(who)}</div>` : again ? '<div class="again">Hôm nay gieo rồi, mai quay lại nhé</div>' : '';
  const viec = Q.VIEC.map(([f, t]) => `<div><b>${esc(t)}</b>${esc(qq[f])}</div>`).join('');
  const dots = [0, 1, 2].map((i) => `<i class="${i < giai ? 'f' : ''}">${i < giai ? '✓' : ''}</i>`).join('');
  const giaiBox = !own ? '' : `<div class="giai"><span class="bl">🙏</span><div><b>${solved ? 'Đã hoá giải xong!' : 'Hoá giải vui: vái 3 lần'}</b>${solved ? 'Sổ quẻ đã đánh dấu 🙏. Lời dưới đây chỉ là lời nhắc cẩn thận thôi nha.' : 'Quẻ chỉ để vui. Vái đủ 3 lần là “xoay vận”, lòng nhẹ hơn hẳn.'}</div><div class="dots">${dots}</div></div>`;
  const vui = xau && !own ? '<div class="vui">Chỉ để vui, tham khảo · ngày mai gieo lại nhé 🍀</div>' : '';
  const ok = own && !solved ? '<button class="ok vai">🙏 Vái 3 lần</button>' : '<button class="ok">Đã nhớ 👍</button>';
  const bt = readOnly ? '<button class="ok">Đóng</button>' : `${ok}<button class="book">📜 Sổ quẻ</button><button class="lock" disabled>🔒 Gieo lại · <span class="cd"></span></button>`;
  return `<button class="x" title="Đóng (Esc)">✕</button>
    <div class="strip" lang="zh-Hant"><div class="top">觀音靈籤</div><div class="num n${hanNum(qq.no).length + 2}">第${hanNum(qq.no)}籤</div><div class="poem">${qq.th.map(esc).join('<br>')}</div><div class="arab" lang="vi">Quẻ ${qq.no} / ${Q.QUE.length}</div></div>
    ${solved ? '<div class="stamp" lang="zh-Hant">已解<small lang="vi">ĐÃ HOÁ GIẢI</small></div>' : ''}
    <div class="main"><div class="seal"><div><b lang="zh-Hant">${T.z}</b><small>${esc(T.ten.toUpperCase())}</small></div></div>
      <div class="kick">${b.ic} Quẻ ${esc(b.ten)} · ${esc(T.k)}</div><h2>${esc(qq.ten)}</h2><div class="hz"><span lang="zh-Hant">${esc(qq.han)}</span> · tích truyện</div>${sub}${vui}
      <div class="hv">${qq.hv.map((l) => `<span>${esc(l)}</span>`).join('')}</div>${giaiBox}
      <div class="ng"><b>Nghĩa:</b> ${esc(qq.nghia)}</div>
      <div class="six">${viec}</div>
      <div class="bt">${bt}<span class="fun">Quẻ để vui, tham khảo ✨</span></div></div>`;
}
export const cardClass = (qq, Q, { giai = null } = {}) => `den-que b-${themeOf(qq.bac) === THEME.ha ? 'ha' : themeOf(qq.bac) === THEME.th ? 'th' : 'tr'}${Q.BAC[qq.bac]?.xau ? ' xau' : ''}${Q.BAC[qq.bac]?.xau && giai >= 3 ? ' solved' : ''}`;
export const cardStyle = (qq) => { const T = themeOf(qq.bac); return `--band:${T.band};--band2:${T.band2};--seal:${T.seal}`; };

// ---------- Hoá giải vui (quẻ Hạ) ----------
export const GIAI_KEY = 'den-giai', GIAI_MAX = 3;
const DAY = 86_400_000, memGiai = {}; // tab ẩn danh / localStorage hỏng: nhớ trong phiên
const gk = (key, date, no) => `${key}|${date}|${no}`;
export function readGiai() { try { const g = JSON.parse(localStorage.getItem(GIAI_KEY) || '{}'); return g && typeof g === 'object' && !Array.isArray(g) ? g : {}; } catch { return {}; } }
export function giaiOf(key, date, no) { const v = readGiai()[gk(key, date, no)] ?? memGiai[gk(key, date, no)]; return Number.isInteger(v) ? Math.max(0, Math.min(GIAI_MAX, v)) : 0; }
// Đánh thêm một tiếng (tối đa 3); trả số tiếng mới. Xoá mục có ngày cũ hơn 30 ngày so với `date`.
export function addGiai(key, date, no) {
  const n = Math.min(GIAI_MAX, giaiOf(key, date, no) + 1), cut = Date.parse(`${date}T00:00:00Z`) - 30 * DAY, g = readGiai();
  for (const k of Object.keys(g)) { const d = Date.parse(`${k.split('|').at(-2)}T00:00:00Z`); if (!(d >= cut)) delete g[k]; }
  g[gk(key, date, no)] = n; memGiai[gk(key, date, no)] = n;
  try { localStorage.setItem(GIAI_KEY, JSON.stringify(g)); } catch { /* tab ẩn danh: chỉ nhớ trong phiên */ }
  return n;
}
