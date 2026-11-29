// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🧭 Cột nút cạnh phải: ba nút dọc, icon trên chữ dưới, sát dưới thanh trên: 📋 Nhiệm vụ · 🪷 Công Đức · 🌾 Lịch sử Nông Trại.
// Chunk lười, main.js nạp sau khi app yên (thay chip "📋 n/7" trên thanh trên và chip ví 🪷 / 🔥 của Vườn Pet). Spec: "Cột nút cạnh phải".
// Chỉ đọc dữ liệu có sẵn của Worker pet, không bảng / hàm mới:
// - 🪷 Công Đức: GET /wallet (sổ ledger, 30 dòng / trang, "Xem thêm") khi mở bảng; tách + (cộng) và − (trừ), lọc 3 tab.
// - 🌾 Lịch sử Nông Trại: GET /farm/me khi mở bảng → `inbox` (farm_inbox: ai tưới / bắt sâu / thu hoạch / dọn giùm ruộng mình, 20 tin gần nhất trong 14 ngày).
//   Thu hoạch giùm ghi mỗi luống một tin: gộp cùng người + cùng việc + cùng mốc giờ thành một dòng "<người> hái giùm n luống".
import { mountQuest } from './ui.js';
import { KIND_LABEL } from '../pet/ledger-labels.js';
import { CROPS, trai, pickAdd, stealText } from '../farm/rules.js';
import { injectCss } from '../css/inject.js';

injectCss('rdock', `
/* Vị trí cột nút do đoạn đo ở dưới đặt (biến trên :root): --rdock-r = khoảng cách tới mép phải, --rdock-t = top, --rdock-fr = mép phải cho các dải / thẻ đứng bên TRÁI cột nút (thẻ pet, thanh tải lại, dải boss). Chưa đo thì dùng giá trị cũ (12 / 76 / 88). */
.rdock{position:fixed;right:var(--rdock-r,12px);top:var(--rdock-t,76px);z-index:32;display:flex;flex-direction:column;gap:6px;transition:right .35s cubic-bezier(.2,.9,.3,1),top .25s ease}
.rdock.away{visibility:hidden;pointer-events:none}
/* Đang trong game / màn phủ toàn màn (CS-20261115-01): ẩn hẳn cột nút (display none, không để khoảng trống), hiện lại ngay khi thoát. Lớp trên <html>, đặt bởi coverNow ở dưới. */
html.rd-cover .rdock,html.rd-cover .rd-panel,html.rd-cover .qs-panel{display:none!important}
.rd-btn{position:relative;width:64px;padding:7px 2px 6px;display:flex;flex-direction:column;align-items:center;gap:2px;border-radius:12px;background:var(--panel-solid,rgba(11,16,32,.92));border:1px solid var(--border);color:var(--text);font:600 11px/1.15 Inter,system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.3)}
.rd-btn[hidden]{display:none}.rd-btn i{font-style:normal;font-size:22px;line-height:1}.rd-btn span{white-space:normal;text-align:center}
.rd-btn:hover,.rd-btn.on{background:rgba(42,53,87,.95);border-color:rgba(255,255,255,.25)}
.rd-badge{position:absolute;top:-6px;right:-6px;min-width:18px;padding:1px 5px;border-radius:9px;background:#2563eb;color:#fff;font:800 10px/14px Inter,system-ui,sans-serif;border:2px solid #0b1020}.rd-badge:empty{display:none}.rd-badge.ok{background:#16a34a}
@media not ((max-width:600px) and (orientation:portrait)){
body:has(.rdock) .pg-right{right:var(--rdock-fr,88px)!important}
body:has(.rdock) .qs-panel{right:calc(var(--rdock-r,12px) + 76px);top:var(--rdock-t,76px)}
}
@media (min-width:761px){body:has(.rdock) .reload-bar{right:var(--rdock-fr,88px)!important}}
/* Cột pet của Vườn Pet (.pg-right: thẻ pet / thẻ giúp, rộng 236) đang hiện thì thanh tải lại và hai bảng của cột nút nằm tiếp sang TRÁI cột pet (236 + 14) chứ không đè lên. */
@media (min-width:761px){body:has(.rdock):has(.pg-right>.pg-me:not([hidden]),.pg-right>.pg-help,.pg-right>.pg-chip:not([hidden])) .reload-bar{right:calc(var(--rdock-fr,88px) + 250px)!important}}
@media not ((max-width:600px) and (orientation:portrait)){body:has(.rdock):has(.pg-right>.pg-me:not([hidden]),.pg-right>.pg-help,.pg-right>.pg-chip:not([hidden])) :is(.rd-panel,.qs-panel){right:calc(var(--rdock-r,12px) + 326px)}}
.rd-panel{position:fixed;right:calc(var(--rdock-r,12px) + 76px);top:var(--rdock-t,76px);z-index:45;width:330px;max-height:calc(100vh - 150px);overflow:auto;background:rgba(255,255,255,.97);color:#1f2937;border-radius:14px;padding:12px 14px;font:13px Inter,system-ui,sans-serif;box-shadow:0 10px 32px rgba(0,0,0,.28)}
.rd-panel h3{margin:0 22px 6px 0;font-size:15px}.rd-panel .sub{font-size:11px;color:#64748b}
.rd-x{position:absolute;right:10px;top:8px;border:0;background:none;font-size:16px;cursor:pointer;color:#64748b}
.rd-sum{display:flex;gap:8px;margin:8px 0}.rd-sum div{flex:1;border-radius:10px;padding:6px 8px;text-align:center}.rd-sum b{display:block;font-size:18px}.rd-sum span{font-size:11px}
.rd-sum .p{background:#dcfce7;color:#166534}.rd-sum .m{background:#fee2e2;color:#991b1b}
.rd-tabs{display:flex;gap:6px;margin:6px 0}.rd-tabs button{flex:1;padding:5px;border:0;border-radius:999px;background:#f1f5f9;color:#1f2937;font:600 12px Inter,system-ui,sans-serif}.rd-tabs button.on{background:#f5d26b}
.rd-row{display:flex;align-items:center;gap:8px;padding:7px 0;border-top:1px solid #eef2f7}.rd-row .tx{flex:1;min-width:0}.rd-row small{display:block;font-size:11px;color:#64748b}
.rd-amt{font-weight:800;font-size:14px;white-space:nowrap;font-family:Inter,system-ui,sans-serif}.rd-amt.p{color:#16a34a}.rd-amt.m{color:#dc2626}
.rd-ic{font-size:20px;width:28px;text-align:center;flex:none}.rd-who{color:#0f172a}
.rd-more{display:block;width:100%;margin-top:8px;padding:7px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;color:#1f2937;font:600 12px Inter,system-ui,sans-serif}
.rd-empty{padding:10px 0;color:#64748b}
`);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n || 0).toLocaleString('vi-VN');
const p2 = (n) => String(n).padStart(2, '0');
const when = (at) => { const d = new Date(at); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const ago = (at) => { const m = Math.round((Date.now() - at) / 60_000); return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.floor(m / 60)} giờ trước` : `${Math.floor(m / 1440)} ngày trước`; };
const ERR = { off: 'Chưa kết nối được máy chủ Công Đức', net: 'Mất mạng, thử lại sau nhé' };

// Gộp tin hộp thư Nông Trại thành từng lần giúp (cùng người, cùng việc, cùng mốc giờ). Mới nhất trước.
export function helpEvents(ib) {
  const out = [], by = new Map();
  for (const m of [...ib].sort((x, y) => y.at - x.at)) {
    const k = `${m.from_name}|${m.kind}|${m.at}`; let e = by.get(k);
    if (!e) { e = { at: m.at, who: m.from_name, kind: m.kind, beds: 0, kg: 0, took: 0, left: 0, steal: 0, pts: 0, fee: 0, crops: [] }; by.set(k, e); out.push(e); }
    if (m.kind === 'water' || m.kind === 'bug') e.beds += m.n || 0; // 🐛 bug: n = số luống bắt sâu giùm
    else if (m.kind === 'pick') pickAdd(e, m); // dòng mới gộp mỗi cây một dòng (n = phần người hái, q = cả luống); dòng cũ q null mỗi luống một dòng
    else if (m.kind === 'merit') { e.beds++; e.lotus = (e.lotus || 0) + (m.n || 0); } // 🌟 hái giùm Cây Công Đức: n = 🪷 chủ còn nhận (80 %)
    else { e.beds++; if (m.crop) e.crops.push(m.crop); if (m.n) e.fee++; }
  }
  return out;
}
const cropsOf = (cs) => [...new Set(cs)].map((c) => CROPS[c]?.emoji || '').join('');
const EV = { water: ['💧', 'tưới giùm'], bug: ['🐛', 'bắt sâu giùm'], pick: ['🧺', 'hái giùm'], clean: ['🧹', 'dọn giùm'], merit: ['🌟', 'hái trộm'] };
function evLine(e) {
  const [ic, verb] = EV[e.kind] || ['🌾', 'giúp'];
  if (e.kind === 'pick' && e.steal) return `<div class="rd-row"><span class="rd-ic">${ic}</span><div class="tx"><b class="rd-who">${esc(e.who)}</b> ${stealText(e, (x) => `<b>${x}</b>`)} · bạn +${num(e.pts)} điểm<small>${when(e.at)} · ${ago(e.at)}</small></div></div>`; // hái trộm nông sản thật
  const extra = e.kind === 'merit' ? ` Cây Công Đức · bạn còn +${num(e.lotus)} 🪷` : e.kind === 'pick' ? ` ${cropsOf(e.crops)} · ${trai(e.kg)} về kho · bạn +${num(e.pts)} điểm` : e.kind === 'clean' ? ` hư ${cropsOf(e.crops)}${e.fee ? ' · <span class="rd-amt m">−' + e.fee + '</span> 🪷' : ''}` : '';
  return `<div class="rd-row"><span class="rd-ic">${ic}</span><div class="tx"><b class="rd-who">${esc(e.who)}</b> ${verb} <b>${e.beds}</b> luống${extra}<small>${when(e.at)} · ${ago(e.at)}</small></div></div>`;
}

// ---------- Tự né các thẻ / bảng nổi bám cạnh phải ----------
// MỘT danh sách khai báo ở đây: phần tử cố định (position:fixed) bám cạnh phải mà cột nút không được đè. Thêm thẻ mới bám phải thì thêm selector vào đây.
// Thẻ đang hiện mà chồng lên ô của cột nút thì: thẻ thấp (≤ 140 px: thẻ Gym thu gọn, huy hiệu) → cột nút tụt xuống dưới thẻ; thẻ cao → cột nút dời sang TRÁI thẻ.
// Không đo từng khung hình: MutationObserver chỉ chạy đo (gộp một lần / khung) khi một phần tử trong danh sách đổi class / hidden / thêm / bớt.
export const DODGE = [
  '.detail.open',                          // bảng chi tiết task / hồ sơ người (right 12, rộng 360)
  '#gymCard', '.gymcard',                  // thẻ giáo án Gym (đủ / .mini) và thẻ cũ
  '.bboard', '.fight-new', '.fight-hud', '.snake', // bảng Boss Gym, huy hiệu + thanh máu Võ đài (giữa màn: chỉ né khi cửa sổ hẹp), bảng Rắn
  '.nt-card:not(.mid):not(.pop):not(.nt-seedpick)', // thẻ Nông Trại bên phải
  '.pg-card:not(.pg-help):not(.pg-mid)',   // thẻ / bảng Vườn Pet bên phải (thẻ pet .pg-right đi theo cột nút, không nằm trong danh sách này)
];
const DODGE_SEL = DODGE.join(',');
// Màn phủ toàn màn → ẩn cả cột nút. Ba nguồn, đều rẻ, không sửa từng game:
//  1. busy() = inGame() của main.js (cờ walkLocked mà MỌI game đặt qua lockWalk: Splendor, Võ đài, Rắn, đua xe, cờ / Caro / Lô tô, Karaoke, minigame + Boss Gym, Arcade, moto) + game.active;
//  2. COVER: vài lớp đã biết phủ gần hết màn nhưng không đặt cờ trên (bảng Splendor chừa mép, màn Noel);
//  3. coverGeo(): con trực tiếp của <body>, position:fixed, nhìn thấy, nhận chuột và phủ ≥ 92 % cả hai chiều cửa sổ (màn chụp ảnh, bảng quà lên cấp, mọi hộp thoại nền mờ…). Lớp pointer-events:none (viền tối, loé sáng), <canvas> và #stage (khung 3D luôn phủ màn) không tính.
export const COVER = ['.spl', '.xm-ov', '.moto-root', '.s48-root'];
const COVER_SEL = COVER.join(',');
/** Thuần: hình chữ nhật r của phần tử fixed có phủ gần hết cửa sổ vw × vh không (≥ 92 % mỗi chiều). */
export const coversScreen = (r, vw, vh) => r.width >= vw * 0.92 && r.height >= vh * 0.92;
function coverGeo(dock) {
  for (const el of document.body.children) {
    if (el === dock || el.id === 'stage' || el.tagName === 'CANVAS' || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none' || +cs.opacity < 0.05) continue;
    if (coversScreen(el.getBoundingClientRect(), innerWidth, innerHeight)) return true;
  }
  return false;
}
const WATCH_SEL = DODGE.map((x) => x.replace(/:not\([^)]*\)/g, '').replace(/\.open$/, '')).join(','); // tên gốc (bỏ điều kiện hiện): thẻ vừa mất class .open / .mini / [hidden] vẫn phải kích đo lại
const GAP = 12, DOCK_W = 64, LEFT_MIN = 340; // LEFT_MIN: bên trái cột nút phải còn ≥ 340 px (cột trái / thanh trên), không thì ẩn cột nút. Chiều cao tối thiểu 224 = ba nút khi đủ (🌾 xuống hai dòng)

/** Thuần: cho ô cột nút (w × h) và các hình chữ nhật thẻ đang hiện, trả { r, t, fr, away }. vw / vh là cỡ cửa sổ. Không đụng DOM nên test được. */
export function dockSpot(rects, vw, vh, h, w = DOCK_W) {
  let r = 12, t = 76, rowLeft = Infinity;
  for (let i = 0; i < 8; i++) {
    const L = vw - r - w, R = vw - r, B = t + h;
    let hit = null;
    for (const k of rects) if (k.right > L + 4 && k.left < R - 4 && k.bottom > t + 4 && k.top < B - 4 && (!hit || k.left < hit.left)) hit = k;
    if (!hit) break;
    if (hit.bottom - hit.top <= 140) { t = Math.ceil(hit.bottom) + 8; rowLeft = Math.min(rowLeft, hit.left); } else r = Math.ceil(vw - hit.left) + GAP;
  }
  const fr = Math.max(r + w + GAP, Number.isFinite(rowLeft) ? Math.ceil(vw - rowLeft) + GAP : 0);
  return { r, t, fr, away: vw - r - w < LEFT_MIN || t + h > vh - 8 };
}

/**
 * opts: { session, store (pet/store.js sharedStore), busy() (đang trong game), getBalance() (số 🪷 đã biết, vd. từ Vườn Pet), onBalance(n),
 *         farmOn() (Nông Trại đã mở cho mình: hiện nút 🌾), onFarmMe(d) (đưa dữ liệu /farm/me cho thông báo Nông Trại để xoá chấm đỏ) }
 */
export function mountDock({ session, store, busy = () => false, getBalance = () => null, onBalance = () => {}, farmOn = () => true, onFarmMe = () => {} }) {
  const dock = document.createElement('div'); dock.className = 'rdock'; document.body.appendChild(dock);
  let panel = null, which = '', farmBal = null;
  const btn = (id, icon, label, title) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.className = 'rd-btn'; b.title = title; b.innerHTML = `<i>${icon}</i><span>${label}</span>`; dock.appendChild(b); return b; };
  const quest = mountQuest({ session, store, mount: dock, onBalance: (n) => { farmBal = n; onBalance(n); }, busy, onOpen: () => close() });
  const bWallet = btn('meCongDuc', '🪷', 'Công Đức', 'Công Đức: sổ cộng (+) và trừ (−)');
  const bFarm = btn('meFarmLog', '🌾', 'Lịch sử Nông Trại', 'Ai làm gì với luống của bạn');
  const syncFarm = () => { bFarm.hidden = !farmOn(); if (bFarm.hidden && which === 'farm') close(); };
  syncFarm(); setInterval(syncFarm, 30_000);

  // Đo vị trí: đặt biến CSS trên :root (xem đầu css), gộp một lần mỗi khung hình.
  const root = document.documentElement, mq = matchMedia('(max-width:600px) and (orientation:portrait)');
  let raf = 0, late = 0, cur = '';
  let covered = false;
  function coverNow() { // trả true nếu trạng thái "ẩn trong game" vừa đổi
    let on = false;
    try { on = !!busy() || !!document.querySelector(COVER_SEL) || coverGeo(dock); } catch { /* giữ trạng thái cũ là không ẩn */ }
    if (on === covered) return false;
    covered = on; root.classList.toggle('rd-cover', on);
    if (on) { quest.close(); close(); }
    return true;
  }
  function measure() {
    raf = 0; coverNow();
    const sp = mq.matches ? { r: 12, t: 76, fr: 88, away: false }
      : dockSpot([...document.querySelectorAll(DODGE_SEL)].map((e) => e.getBoundingClientRect()).filter((k) => k.width > 0 && k.height > 0), innerWidth, innerHeight, Math.max(dock.offsetHeight, 224));
    const key = `${sp.r}|${sp.t}|${sp.fr}|${sp.away}`; if (key === cur) return; cur = key;
    root.style.setProperty('--rdock-r', `${sp.r}px`); root.style.setProperty('--rdock-t', `${sp.t}px`); root.style.setProperty('--rdock-fr', `${sp.fr}px`);
    dock.classList.toggle('away', sp.away);
    if (sp.away) { quest.close(); close(); }
  }
  const sched = () => { if (!raf) raf = requestAnimationFrame(measure); clearTimeout(late); late = setTimeout(measure, 450); }; // 450 ms: bảng trượt (.detail) xong mới có toạ độ cuối
  const hits = (n) => n.nodeType === 1 && (n.matches(WATCH_SEL) || !!n.querySelector(WATCH_SEL));
  // Ngoài thẻ trong DODGE: con trực tiếp của <body> thêm / bớt / đổi class (màn game, hộp thoại) và class của chính <body> (route-on, in-fight, pc-open…) cũng kích đo lại cờ "ẩn trong game".
  let ct = 0; const schedCover = () => { if (!ct) ct = setTimeout(() => { ct = 0; if (coverNow()) sched(); }, 80); }; // ≤ 12 lần / giây dù <body> đổi liên tục
  new MutationObserver((ms) => { let hit = false, near = false; for (const m of ms) { if (m.target === document.body || m.target.parentNode === document.body) near = true; if (!hit && (m.type === 'attributes' ? m.target.closest?.(WATCH_SEL) : [...m.addedNodes, ...m.removedNodes].some(hits))) hit = true; } if (hit) sched(); else if (near) schedCover(); })
    .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  addEventListener('resize', sched); document.addEventListener('transitionend', (e) => { if (e.propertyName === 'transform' && e.target.matches?.(WATCH_SEL)) sched(); }, true);
  setInterval(() => { if (coverNow()) sched(); }, 600); // dự phòng: game đổi cờ khoá đi lại mà không thêm / bớt phần tử nào. Chỉ đọc cờ + vài selector, rẻ
  sched();

  function close() { panel?.remove(); panel = null; which = ''; bWallet.classList.remove('on'); bFarm.classList.remove('on'); }
  function open(kind) {
    quest.close(); close();
    which = kind; (kind === 'wallet' ? bWallet : bFarm).classList.add('on');
    panel = document.createElement('div'); panel.className = 'rd-panel';
    panel.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) close(); });
    document.body.appendChild(panel);
    return panel;
  }
  bWallet.onclick = () => (which === 'wallet' ? close() : openWallet());
  bFarm.onclick = () => (which === 'farm' ? close() : openFarm());
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel) close(); });

  // ---------- 🪷 Công Đức: sổ + / − ----------
  function openWallet() {
    const pn = open('wallet');
    let bal = getBalance() ?? farmBal;
    // Chưa biết số dư (chưa nạp Vườn Pet): đọc /farm/me một lần (đã có `balance`; giống nhịp thông báo Nông Trại, chỉ khi Nông Trại mở cho mình). Không có thì tiêu đề chỉ ghi "Công Đức".
    if (getBalance() == null && farmOn()) store.call('GET', '/farm/me').then((d) => { if (Number.isFinite(d?.balance)) { farmBal = bal = d.balance; draw(); } }).catch(() => {});
    let rows = [], before = 0, tab = 'all', done = false, err = '';
    const draw = () => {
      if (panel !== pn) return;
      const plus = rows.filter((x) => x.amount > 0), minus = rows.filter((x) => x.amount < 0);
      const sp = plus.reduce((s, x) => s + x.amount, 0), sm = minus.reduce((s, x) => s + x.amount, 0);
      const list = tab === 'plus' ? plus : tab === 'minus' ? minus : rows;
      const body = err ? `<div class="rd-empty">${esc(err)}</div>` : !rows.length && done ? '<div class="rd-empty">Chưa có giao dịch nào. Cho bé ăn hoặc làm nhiệm vụ để nhận Công Đức đầu tiên nhé.</div>'
        : !rows.length ? '<div class="rd-empty">Đang tải…</div>'
          : list.length ? list.map((x) => { const lb = ((x.kind === 'title' || x.kind === 'week') && x.note) || KIND_LABEL[x.kind] || x.note || x.kind, p = x.amount > 0;
            return `<div class="rd-row"><div class="tx">${esc(lb)}<small>${when(x.at)}</small></div><span class="rd-amt ${p ? 'p' : 'm'}">${p ? '+' : '−'}${num(Math.abs(x.amount))}</span></div>`; }).join('')
            : `<div class="rd-empty">Chưa có dòng ${tab === 'plus' ? 'cộng' : 'trừ'} trong ${rows.length} giao dịch gần nhất.</div>`;
      pn.innerHTML = `<button class="rd-x" data-x title="Đóng (Esc)">✕</button><h3>🪷 Công Đức${bal != null ? `: ${num(bal)}` : ''}</h3>
        <div class="rd-sum"><div class="p"><b>+${num(sp)}</b><span>Cộng</span></div><div class="m"><b>−${num(Math.abs(sm))}</b><span>Trừ</span></div></div>
        <div class="sub">Tính trên ${rows.length} giao dịch gần nhất${done ? '' : ' (bấm Xem thêm để tính thêm)'}</div>
        <div class="rd-tabs">${[['all', 'Tất cả'], ['plus', '+ Cộng'], ['minus', '− Trừ']].map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${body}${!done && rows.length ? '<button class="rd-more" data-more>Xem thêm</button>' : ''}`;
    };
    const load = async () => {
      try {
        const r = await store.wallet(before || undefined);
        rows = rows.concat(r.rows || []);
        if ((r.rows || []).length === 30) before = r.rows[29].id; else done = true;
      } catch (e) { err = ERR[e.code] || 'Không tải được sổ Công Đức'; done = true; }
      draw();
    };
    pn.addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.tab) { tab = t.dataset.tab; draw(); } else if (t.hasAttribute('data-more')) { t.disabled = true; load(); }
    });
    draw(); load();
  }

  // ---------- 🌾 Lịch sử Nông Trại: ai làm gì với luống của mình ----------
  async function openFarm() {
    const pn = open('farm');
    const head = '<button class="rd-x" data-x title="Đóng (Esc)">✕</button><h3>🌾 Lịch sử Nông Trại</h3><div class="sub">Ai làm gì với luống của bạn · 14 ngày gần nhất</div>';
    pn.innerHTML = `${head}<div class="rd-empty">Đang tải…</div>`;
    let d;
    try { d = await store.call('GET', '/farm/me'); } catch (e) { if (panel === pn) pn.innerHTML = `${head}<div class="rd-empty">${esc(ERR[e.code] || 'Không tải được Nông Trại')}</div>`; return; }
    if (Number.isFinite(d?.balance)) { farmBal = d.balance; onBalance(d.balance); }
    try { onFarmMe(d); } catch { /* chỉ là chấm đỏ */ }
    if (panel !== pn) return;
    const ib = d?.inbox || [], evs = helpEvents(ib);
    const body = !d?.plot && !ib.length ? '<div class="rd-empty">Bạn chưa có ruộng. Nhận ruộng ở 🌾 Nông Trại để bạn bè tưới, hái, dọn giùm nhé.</div>'
      : evs.length ? evs.map(evLine).join('') + (ib.length >= 20 ? '<div class="sub" style="margin-top:6px">Hiện 20 tin gần nhất trong 14 ngày</div>' : '')
        : '<div class="rd-empty">Chưa có ai giúp ruộng bạn trong 14 ngày qua.</div>';
    pn.innerHTML = head + body;
  }

  return { quest, close, refresh: () => quest.refresh() };
}
