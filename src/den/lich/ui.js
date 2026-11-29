// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📅 Thẻ "Hôm nay của bạn" (thay kết quả gieo quẻ), hộp "Bạn tuổi gì?" và màn lịch tháng 4 loại (một bảng ở Chính Đài từ 05/11; thiết kế, mockup lich.html?s=1..6).
// Chunk lười: nạp khi gieo quẻ, Space ở bảng lịch, tab "Hôm nay của con" của Thầy xem, hoặc mở sổ quẻ. Tính hết ở máy (lich.js), 0 mạng.
// Lưu trên máy: 'den-tuoi' = chi 0–11 (−1 = bỏ qua, xem chung; KHÔNG lưu năm), 'den-nhac' (nhac.js). Tuổi ưu tiên năm sinh âm lịch ở 'den-thay' (Thầy xem).
// HTML dựng bằng chuỗi; mọi chữ có thể đến từ người dùng / dữ liệu quẻ đi qua esc. Các hàm *Html thuần để scripts/check-lich.mjs render thử.
import * as L from './lich.js';
import { injectCss } from '../../css/inject.js';
import { vnDate, msToMidnight } from '../book.js';
import { esc, themeOf } from '../card.js';
import { readNhac, writeNhac, NHAC_TEN } from './nhac.js';

export const TUOI_KEY = 'den-tuoi', THAY_KEY = 'den-thay';
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ẩn danh */ } }, del: (k) => { try { localStorage.removeItem(k); } catch { /* ẩn danh */ } } };
export function readThay() { try { const o = JSON.parse(ls.get(THAY_KEY) || 'null'); return o && [o.d, o.m, o.y].every(Number.isInteger) && o.y > 1800 ? o : null; } catch { return null; } }
// Tuổi dùng cho thẻ: năm sinh (Thầy xem) > con giáp đã chọn > không xét tuổi. asked: đã hỏi rồi (kể cả bỏ qua) thì không hỏi lại trước khi lắc.
export function tuoiNow() {
  const t = readThay(); if (t) return { chi: L.tuoiOf(t.d, t.m, t.y), src: 'sinh', asked: true };
  const v = ls.get(TUOI_KEY), n = v == null ? NaN : Number(v);
  return Number.isInteger(n) && n >= 0 && n < 12 ? { chi: n, src: 'chon', asked: true } : { chi: null, src: null, asked: n === -1 };
}
export const saveTuoi = (chi) => ls.set(TUOI_KEY, String(chi));
export const clearTuoi = () => ls.del(TUOI_KEY);
export const todayYMD = () => { const [y, m, d] = vnDate().split('-').map(Number); return { d, m, y }; };
const BK = (bac) => (bac === 'hh' ? 'ha' : bac); // Hạ Hạ tính như Hạ
export const saoFor = (date, who, bac) => { const [y, m, d] = date.split('-').map(Number); return L.homNay(L.day(d, m, y), tuoiNow().chi, who, BK(bac)).sao; }; // ★ cho sổ quẻ (tính lại, sổ không đổi định dạng)
const stars = (n) => `${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span>`;
const pad = (n) => String(n).padStart(2, '0');
const AMC = { ba: ['#7c3aed', '📅 Bảng lịch Chính Đài'], hh: ['#2563eb', '📅 Bảng lịch Chính Đài'], cv: ['#ea580c', '📅 Bảng lịch Chính Đài'], vv: ['#db2777', '📅 Bảng lịch Chính Đài'] }; // màu theo loại lịch (màu am cũ); từ 05/11 chỉ còn MỘT bảng, ở Chính Đài
const foot = (on, flip) => `<svg class="${on ? 'on' : ''}" width="46" height="80" viewBox="0 0 46 80" style="${flip ? 'transform:scaleX(-1)' : ''}"><g fill="${on ? '#059669' : '#d1d5db'}"><ellipse cx="24" cy="50" rx="15" ry="26"/><circle cx="12" cy="16" r="6"/><circle cx="23" cy="11" r="5.5"/><circle cx="32" cy="14" r="4.6"/><circle cx="38" cy="20" r="3.8"/><circle cx="41" cy="27" r="3.2"/></g></svg>`;

// ---------- Thẻ "Hôm nay của bạn" ----------
// mode 'que': sau lắc xăm (đủ nút); 'thay': trong màn Thầy xem (không nút Đổi tuổi, tuổi lấy từ năm sinh). qq = quẻ hôm nay (null = chưa gieo).
export const injectLichCss = () => injectCss('den-lich', CSS);
export function todayHtml({ D, tuoi, who, qq, Q, mode = 'que', extra = '', solved = false, la = '' }) { // la: HTML ô 🍃 Lá Bồ Đề (src/den/la/ui.js cellHtml, chỉ mode 'que'; Thầy xem không có lá)
  const H = L.homNay(D, tuoi, who, qq ? BK(qq.bac) : null), n = L.NEN[D.truc], b = qq && Q.BAC[qq.bac], T = qq && themeOf(qq.bac);
  const chip = tuoi == null ? '🎲 Xem chung (chưa chọn tuổi)' : `${L.GIAP[tuoi]} Tuổi ${L.CHI[tuoi]} · ${H.q.ten}`;
  const by = tuoi == null ? `theo can ngày ${L.CAN[D.can]} · xem chung` : `theo can ngày ${L.CAN[D.can]} và tuổi ${L.CHI[tuoi]}`;
  const que = qq ? `<div class="que" style="--b1:${T.band};--b2:${T.band2}"><span class="s">🎋</span><div class="tt">Quẻ ${qq.no} · ${b.ic} ${esc(b.ten)} · ${esc(qq.ten)}<small>Quẻ hôm nay cộng vào vận ngày · lá xăm đầy đủ ở đây</small></div>${b.xau && mode === 'que' ? (solved ? '<span class="done">🙏 Đã hoá giải</span>' : '<button class="giai">🙏 Hoá giải</button>') : ''}<button class="xam">📜 Mở lá xăm ›</button></div>`
    : '<div class="que none"><span class="s">🎋</span><div class="tt">Chưa gieo quẻ hôm nay<small>Lên Đền An Lành lắc xăm 6 lần, quẻ sẽ cộng vào vận ngày</small></div></div>';
  const lock = '<button class="lock" disabled title="0 giờ mở">📅 Ngày mai thế nào? 🔒 <span class="cd">0h mở</span></button>';
  const row = mode === 'que' ? `<div class="row"><button class="ok">Đã nhớ 👍</button>${lock}<button class="tuoi">🐴 Đổi tuổi</button><button class="book">📜 Sổ quẻ</button></div>` : `<div class="row">${lock}</div>`;
  return `${mode === 'que' ? '<button class="x" title="Đóng (Esc)">✕</button>' : ''}
  <div class="hd"><b>📅 HÔM NAY CỦA ${mode === 'que' ? 'BẠN' : 'CON'}</b><span class="sm">quẻ để vui, tham khảo ✨</span></div>
  <div class="sub">${L.THU[D.wd]} ${D.d}/${D.m}/${D.y} · Âm ${D.L.d}/${D.L.m}${D.L.leap ? ' (nhuận)' : ''} năm ${L.namCanChi(D.L.y)} · ngày <b class="han">${D.canChi}</b> · Trực ${D.trucTen} · ${D.hd ? 'Hoàng đạo' : 'Hắc đạo'} ${D.thanTen}</div>${extra ? `<div class="sub ex">${esc(extra)}</div>` : ''}
  <div class="grid"><div>
    <div class="score"><div class="sm">Vận hôm nay</div><div class="st">${stars(H.sao)}</div><div class="lv">${L.LV[H.sao - 1]}</div><div class="tuoic">${chip}</div></div>
    <div class="feet"><div class="sm">Ra cửa / rời bàn làm việc</div><div class="ft">${foot(H.chan === 'trái', true)}${foot(H.chan === 'phải', false)}</div>
      <div class="t">👣 Bước chân ${H.chan.toUpperCase()} trước</div><div class="sm">${by} · luật cho vui</div></div>
  </div><div>
    <div class="areas">${H.area.map((a) => `<div class="ar"><div class="n">${L.MANG[a.a]}<i>${stars(a.sao)}</i></div><div class="l">${L.LOI[a.a][a.sao - 1]}</div></div>`).join('')}</div>
    <div class="info"><div><b>✅ Nên</b>${n[0]}</div><div><b>⛔ Kiêng</b>${n[1]}</div>
      <div><b>⏰ Giờ đẹp trong giờ làm</b>${H.gioTot.join(' · ') || 'giờ nào cũng ổn, làm chậm mà chắc'}</div><div><b>🧭 Hướng tốt</b>Hỷ thần ${H.huongHy} · Tài thần ${H.huongTai}</div>
      <div><b>🎨 Màu may mắn</b><span class="sw" style="background:${H.mau[2]}"></span>${H.mau[0]}, ${H.mau[1]}</div><div><b>🔢 Số may mắn</b>${H.so}</div></div>
    ${la}${que}${row}
  </div></div>`;
}
export const tickLock = (box) => { const cd = box.querySelector('.cd'); if (!cd) return; const f = () => { if (!box.isConnected) return clearInterval(iv); const s = Math.ceil(msToMidnight() / 1000); cd.textContent = `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; }; const iv = setInterval(f, 1000); f(); };
export const bopLater = (box, sound) => setTimeout(() => { if (box.isConnected) sound?.play('bop'); }, 820); // bàn chân được chọn nảy: tiếng "bộp" nhỏ

// ctx (index.js): { show, close, key, todayNo, loadQue, openCard, openBook, vai, toast, sound, solved(no) }
export async function openToday(ctx) {
  injectCss('den-lich', CSS);
  const { d, m, y } = todayYMD(), D = L.day(d, m, y), no = ctx.todayNo(), Q = no ? await ctx.loadQue() : null, qq = no ? Q.queOf(no) : null;
  const La = await ctx.loadLa?.().catch(() => null); // 🍃 ô Lá Bồ Đề (chunk lười la/ui.js); lỗi nạp thì thẻ vẫn mở, không có ô
  const box = ctx.show(todayHtml({ D, tuoi: tuoiNow().chi, who: ctx.key(), qq, Q, mode: 'que', solved: !!(qq && ctx.solved?.(no)), la: La ? La.cellHtml(ctx.key()) : '' }), 'den-hn', `--c:${qq ? themeOf(qq.bac).band : '#b91c1c'}`);
  La?.bindCell(box, ctx);
  const on = (sel, f) => { const el = box.querySelector(sel); if (el) el.onclick = f; };
  on('.x', ctx.close); on('.ok', ctx.close); on('.book', ctx.openBook); on('.xam', () => ctx.openCard(no));
  on('.giai', () => { ctx.close(); ctx.vai(); }); on('.tuoi', () => askTuoi(ctx, () => openToday(ctx)));
  tickLock(box); bopLater(box, ctx.sound);
  return box;
}

// ---------- Hộp "Bạn tuổi gì?" (mockup 29) ----------
export function tuoiHtml(sel, saved = false) {
  return `<button class="x" title="Đóng (Esc)">✕</button><h2>🐲 Bạn tuổi gì?</h2>
  <div class="sm c">Để xem ngày hôm nay hợp hay xung với tuổi bạn. Chỉ hỏi một lần, chỉ lưu con giáp trên máy bạn (không lưu năm sinh, không gửi đi đâu).</div>
  <div class="g">${L.CHI.map((c, i) => `<button data-chi="${i}" class="${i === sel ? 'on' : ''}"><span>${L.GIAP[i]}</span>${c}</button>`).join('')}</div>
  <div class="sm c">hoặc gõ năm sinh: <input class="yr" inputmode="numeric" maxlength="4" placeholder="1990" aria-label="Năm sinh"> <b class="cc"></b><br><small>sinh trước Tết âm lịch thì chọn con giáp năm trước</small></div>
  <div class="bt"><button class="ok go">Xem hôm nay ✨</button><button class="skip">Bỏ qua, xem chung</button>${saved ? '<button class="del">🗑 Xoá tuổi đã lưu</button>' : ''}</div>`;
}
export function askTuoi(ctx, then) {
  injectCss('den-lich', CSS);
  const t = tuoiNow(); let sel = t.chi;
  const box = ctx.show(tuoiHtml(sel, t.src === 'chon'), 'den-tuoi', '--c:#b91c1c');
  const mark = () => box.querySelectorAll('[data-chi]').forEach((b) => b.classList.toggle('on', +b.dataset.chi === sel));
  box.querySelectorAll('[data-chi]').forEach((b) => { b.onclick = () => { sel = +b.dataset.chi; mark(); }; });
  const yr = box.querySelector('.yr'), cc = box.querySelector('.cc');
  yr.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); // gõ số không tới phím tắt camera ('0' về góc nhìn gốc, + / − zoom) của main.js
  yr.oninput = () => { const y = +yr.value; if (/^\d{4}$/.test(yr.value) && y >= 1900 && y <= 2100) { sel = L.namChi(y); cc.textContent = `→ ${L.namCanChi(y)} ${L.GIAP[sel]}`; mark(); } else cc.textContent = ''; };
  box.querySelector('.x').onclick = ctx.close;
  box.querySelector('.go').onclick = () => { if (sel == null) { cc.textContent = 'Chọn một con giáp nhé 🙂'; return; } saveTuoi(sel); then?.(); };
  box.querySelector('.skip').onclick = () => { saveTuoi(-1); then?.(); };
  const del = box.querySelector('.del'); if (del) del.onclick = () => { clearTuoi(); sel = null; mark(); del.remove(); ctx.toast?.('🗑 Đã xoá tuổi đã lưu trên máy này'); };
  return box;
}

// ---------- Màn lịch tháng ----------
export const hasNhac = (date, v) => readNhac().some((r) => r.d === date && r.v === v);
export function toggleNhac(date, v, lv) { const a = readNhac(), on = !a.some((r) => r.d === date && r.v === v); writeNhac(on ? [...a, { d: date, v, lv }] : a.filter((r) => !(r.d === date && r.v === v))); return on; }
const cmp = (a, b) => (a.y - b.y) || (a.m - b.m) || (a.d - b.d);
// viec: toc | nail | ky | hoc; m, y: tháng xem; today: { d, m, y }; sel: ngày đang chọn (null = ngày đẹp nhất sắp tới); nav: [lùi được, tới được]
export function calHtml({ viec, m, y, today, sel, nav = [true, true] }) {
  const V = L.VIEC[viec], [c, amT] = AMC[V.am], t = L.thang(viec, m, y), first = (t[0].D.wd + 6) % 7, past = (x) => cmp(x.D, today) < 0, isT = (x) => cmp(x.D, today) === 0;
  const fut = t.filter((x) => !past(x)), pool = fut.length ? fut : t, best = [...pool].sort((a, b) => b.s - a.s || a.D.d - b.D.d)[0], S0 = t.find((x) => x.D.d === sel) || best, S = S0.D, mu = L.MUC[S0.lv];
  const ten1 = V.ten.split(' · ')[0].toLowerCase(), date = `${S.y}-${pad(S.m)}-${pad(S.d)}`, isPast = past(S0), on = hasNhac(date, viec);
  const chip = !fut.length ? 'Tháng đã qua' : `🌟 Đẹp nhất ${fut.length < t.length ? 'tới cuối tháng' : 'tháng này'}: ${L.THU[best.D.wd]} ${best.D.d}/${m}`;
  const cells = Array(first).fill('<div></div>').concat(t.map((x) => `<button class="c lv${x.lv}${past(x) ? ' past' : ''}${isT(x) ? ' today' : ''}${x === S0 ? ' sel' : ''}" data-d="${x.D.d}"><span class="d">${x.D.d}</span><span class="a${x.D.L.d === 1 ? ' m1' : ''}">${x.D.L.d === 1 ? `1/${x.D.L.m}` : x.D.L.d}</span><span class="i">${['⚠️ Tránh', '', '✅ Tốt', '🌟 Rất tốt'][x.lv]}</span>${isT(x) ? '<span class="tg">Hôm nay</span>' : ''}</button>`)).join('');
  const gio = S.gioHD.filter((h) => h >= 4 && h <= 9).map(L.gioTen).join(' · ');
  const nhac = isPast ? '<button class="nhac" disabled>Ngày đã qua</button>' : `<button class="nhac${on ? ' on' : ''}">${on ? '✓ Đã đặt nhắc · bấm để bỏ' : '🔔 Nhắc tôi hôm đó'}</button>`;
  return `<button class="x" title="Đóng (Esc)">✕</button>
  <div class="hd"><b>${V.ic} Lịch ${esc(V.ten.toLowerCase())}</b><span class="mo">Tháng ${m}/${y}</span><span class="nav"><button data-nav="-1" ${nav[0] ? '' : 'disabled'} title="Tháng trước">◀</button><button data-nav="1" ${nav[1] ? '' : 'disabled'} title="Tháng sau">▶</button></span>
    <span class="sm">${amT} · theo âm lịch, cho vui</span><span class="best">${chip}</span></div>
  <div class="lc-l"><div class="cal">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((w) => `<div class="w">${w}</div>`).join('')}${cells}</div>
    <div class="leg">${[3, 2, 1, 0].map((l) => `<span><i class="lv${l}"></i>${L.MUC[l].ten}</span>`).join('')}<span class="r">số nhỏ góc phải = ngày âm · đỏ = mùng 1</span></div>
    <div class="tabs">${Object.entries(L.VIEC).map(([k, v]) => `<button data-tab="${k}" class="${k === viec ? 'on' : ''}">${v.ic} ${esc(v.ten)}</button>`).join('')}<span class="r">← chọn loại lịch</span></div></div>
  <div class="det"><div class="big">${L.THU[S.wd]} ${S.d}/${S.m}/${S.y}</div><div class="sm">Âm ${S.L.d}/${S.L.m}${S.L.leap ? ' (nhuận)' : ''} · ngày <span class="han">${S.canChi}</span></div>
    <div class="lvb lv${S0.lv}">${mu.ic} ${mu.ten} để ${esc(ten1)}</div>
    <b>Vì sao?</b><ul>${S0.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
    <div class="g"><b>⏰ Giờ đẹp:</b> ${gio || 'không có giờ hoàng đạo trong giờ làm, chọn giờ thoải mái'}</div>
    <div class="g"><b>🗓 Đặt nhắc:</b> ${nhac}<div class="sm">Hôm đó vào app thấy một dòng nhắc nhỏ ở góc (lưu trên máy này).</div></div>
    <div class="sm ft">Lịch để vui, tham khảo thôi 🙂 Bấm ngày bất kỳ để xem.</div></div>`;
}
export function openCal(ctx, viec) {
  injectCss('den-lich', CSS);
  const today = todayYMD(); let off = 0, sel = null, box = null;
  const render = () => {
    const mm = today.m - 1 + off, m = ((mm % 12) + 12) % 12 + 1, y = today.y + Math.floor(mm / 12), html = calHtml({ viec, m, y, today, sel, nav: [off > -2, off < 2] }), c = AMC[L.VIEC[viec].am][0];
    if (!box?.isConnected) { box = ctx.show(html, 'den-lich', `--c:${c}`); box.onclick = click; } else { box.innerHTML = html; box.style.setProperty('--c', c); }
    return { m, y };
  };
  let cur = null;
  function click(e) {
    const el = e.target.closest('button'); if (!el || el.disabled) return;
    if (el.classList.contains('x')) return ctx.close();
    if (el.dataset.d) sel = +el.dataset.d;
    else if (el.dataset.nav) { off = Math.max(-2, Math.min(2, off + +el.dataset.nav)); sel = null; }
    else if (el.dataset.tab) { viec = el.dataset.tab; sel = null; }
    else if (el.classList.contains('nhac')) {
      const D = L.day(sel ?? +box.querySelector('.c.sel').dataset.d, cur.m, cur.y), r = L.cham(viec, D), date = `${D.y}-${pad(D.m)}-${pad(D.d)}`, onN = toggleNhac(date, viec, r.lv);
      sel = D.d; ctx.toast?.(onN ? `🔔 Sẽ nhắc bạn ${L.THU[D.wd]} ${D.d}/${D.m}: ${L.MUC[r.lv].ten.toLowerCase()} để ${NHAC_TEN[viec].replace(/^\S+ /, '')}` : 'Đã bỏ nhắc ngày này');
    } else return;
    cur = render();
  }
  cur = render();
  return box;
}

const CSS = `.den-card.den-hn,.den-card.den-lich,.den-card.den-tuoi{border:0;border-radius:20px;background:#fbf3e2 repeating-linear-gradient(0deg,#00000006 0 1px,transparent 1px 7px);box-shadow:0 0 0 3px #fbbf24,0 0 0 9px var(--c),0 30px 60px #000a;color:#431407;max-height:calc(100vh - 36px)}
.den-hn .x,.den-lich .x,.den-tuoi .x{right:14px;top:10px;width:30px;height:30px;border-radius:50%;background:#0000000f;padding:0;font-size:15px;font-weight:900}
.den-hn .sm,.den-lich .sm,.den-tuoi .sm{font-size:12.5px;font-weight:600;opacity:.78}.den-hn .han,.den-lich .han{font-family:"Kaiti SC","STKaiti","KaiTi","Songti SC",serif;font-size:15px}
.den-hn button,.den-lich button,.den-tuoi button{font:800 13.5px Inter,system-ui,sans-serif;border-radius:12px;padding:7px 12px;border:2px solid #e7d3b3;background:#fffaf0;color:#7c2d12;cursor:pointer;white-space:nowrap}
.den-hn button.ok,.den-tuoi button.ok{background:var(--c);border-color:var(--c);color:#fff}.den-hn button.lock{background:#e7e5e4;border-color:#d6d3d1;color:#78716c;cursor:default}
.den-card.den-hn{width:min(900px,calc(100vw - 32px));padding:20px 24px 18px;animation:hn-open .45s ease-out}@keyframes hn-open{from{transform:scale(.85) translateY(30px);opacity:0}}
.den-hn .hd{display:flex;align-items:baseline;gap:12px;justify-content:flex-start}.den-hn .hd b{font-size:23px;font-weight:900;color:#9a3412;letter-spacing:.5px}
.den-hn .sub{font-size:13.5px;font-weight:700;opacity:.82;margin-top:2px;padding-right:30px}.den-hn .sub.ex{color:#6d28d9;opacity:1}
.den-hn .grid{display:grid;grid-template-columns:240px 1fr;gap:16px;margin-top:12px}
.den-hn .score{background:#fff8e7;border:2px solid #f3d9a6;border-radius:18px;padding:12px;text-align:center}.den-hn .st{font-size:28px;letter-spacing:2px;color:#f59e0b}.den-hn .off{opacity:.22}
.den-hn .lv{font-size:24px;font-weight:900;color:var(--c)}.den-hn .tuoic{display:inline-block;background:#fde68a;border-radius:20px;padding:4px 12px;font-weight:800;font-size:13px;margin-top:6px}
.den-hn .feet{margin-top:12px;background:#ecfdf5;border:2px dashed #34d399;border-radius:18px;padding:10px;text-align:center}.den-hn .feet .t{font-weight:900;font-size:17px;color:#065f46}
.den-hn .ft{display:flex;justify-content:center;gap:16px;margin:6px 0}.den-hn .ft svg{opacity:0;animation:hn-in .35s ease-out forwards}.den-hn .ft svg+svg{animation-delay:.35s}
.den-hn .ft svg.on{filter:drop-shadow(0 0 10px #34d399);animation:hn-in .35s ease-out forwards,hn-bop .28s ease-in-out .8s 2}.den-hn .ft svg+svg.on{animation-delay:.35s,.8s}
@keyframes hn-in{from{opacity:0;translate:0 10px}to{opacity:1;translate:0 0}}@keyframes hn-bop{50%{translate:0 -9px}}
.den-hn .areas{display:grid;grid-template-columns:1fr 1fr;gap:9px}.den-hn .ar{background:#fff;border-radius:14px;padding:9px 11px;border:1.5px solid #f1e3c8}
.den-hn .ar .n{display:flex;justify-content:space-between;font-weight:900;font-size:14.5px}.den-hn .ar .n i{font-style:normal;color:#f59e0b;letter-spacing:1px}.den-hn .ar .l{font-size:13px;font-weight:600;margin-top:3px;line-height:1.35}
.den-hn .info{display:grid;grid-template-columns:1fr 1fr;gap:7px 14px;margin-top:10px;font-size:13px;font-weight:600}.den-hn .info b{display:block;font-size:11.5px;color:#9a3412;text-transform:uppercase;letter-spacing:.4px}
.den-hn .sw{display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:-2px;border:1px solid #0003;margin-right:4px}
.den-hn .que{margin-top:12px;display:flex;align-items:center;gap:10px;background:linear-gradient(90deg,var(--b1),var(--b2));color:#fff7ed;border-radius:14px;padding:8px 12px}.den-hn .que.none{background:#e7e5e4;color:#57534e}
.den-hn .que .s{font-size:24px}.den-hn .que .tt{font-weight:900;font-size:14.5px;flex:1;min-width:0}.den-hn .que .tt small{display:block;font-weight:600;opacity:.85;font-size:12px}.den-hn .que .done{font-weight:800;font-size:13px}
.den-hn .row{display:flex;gap:8px;margin-top:12px;align-items:center;flex-wrap:wrap}
.den-card.den-tuoi{width:min(760px,calc(100vw - 32px));padding:24px 28px;text-align:center}.den-tuoi h2{margin:0;font-size:25px;color:#9a3412}.den-tuoi .c{font-size:13.5px}
.den-tuoi .g{display:grid;grid-template-columns:repeat(6,1fr);gap:9px;margin:16px 0}.den-tuoi .g button{background:#fff;border:2px solid #f1e3c8;border-radius:16px;padding:8px 4px;font-size:14px}.den-tuoi .g button span{display:block;font-size:32px}
.den-tuoi .g button.on{border-color:var(--c);background:#fff7ed;box-shadow:0 0 0 3px #fbbf24}.den-tuoi .yr{width:84px;font:800 15px Inter,system-ui,sans-serif;border:2px solid #e7d3b3;border-radius:10px;padding:5px 8px;text-align:center}
.den-tuoi .bt{margin-top:14px;justify-content:center}
.den-card.den-lich{width:min(1180px,calc(100vw - 24px));padding:16px 20px;display:grid;grid-template-columns:1fr 320px;gap:16px}
.den-lich .hd{grid-column:span 2;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding-right:36px}.den-lich .hd b{font-size:24px;font-weight:900;color:var(--c)}.den-lich .mo{font-size:19px;font-weight:900}
.den-lich .nav{display:flex;gap:6px}.den-lich .nav button{width:34px;height:34px;padding:0}.den-lich .nav button:disabled{opacity:.35;cursor:default}
.den-lich .best{margin-left:auto;background:#fde68a;border-radius:12px;padding:5px 12px;font-weight:800;font-size:13.5px}
.den-lich .cal{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;align-content:start}.den-lich .w{text-align:center;font-weight:900;font-size:12.5px;color:#9a3412}
.den-lich .c{position:relative;height:68px;border-radius:12px;background:#fff;border:1.5px solid #f1e3c8;padding:4px 7px;text-align:left;display:block;white-space:normal;color:#431407}
.den-lich .c .d{font-size:20px;font-weight:900;display:block}.den-lich .c .a{position:absolute;right:7px;top:6px;font-size:11.5px;font-weight:700;opacity:.65}.den-lich .c .a.m1{color:#dc2626;opacity:1}
.den-lich .c .i{position:absolute;left:7px;bottom:4px;font-size:11.5px;font-weight:800}.den-lich .c .tg{position:absolute;left:32px;top:8px;font-size:10px;font-weight:900;background:var(--c);color:#fff;border-radius:6px;padding:0 5px}
.den-lich .c.lv3,.den-lich i.lv3{background:#fef3c7;border-color:#fbbf24}.den-lich .c.lv2,.den-lich i.lv2{background:#ecfdf5;border-color:#86efac}.den-lich .c.lv0,.den-lich i.lv0{background:#f3f4f6;border-color:#e5e7eb;color:#6b7280}.den-lich i.lv1{background:#fff}
.den-lich .c.past{opacity:.45}.den-lich .c.today{box-shadow:0 0 0 3px var(--c)}.den-lich .c.sel{box-shadow:0 0 0 3px #f59e0b,0 6px 14px #0002;transform:translateY(-2px)}
.den-lich .leg,.den-lich .tabs{display:flex;gap:10px;font-size:12.5px;font-weight:700;margin-top:8px;flex-wrap:wrap;align-items:center}.den-lich .leg span{display:inline-flex;gap:5px;align-items:center}.den-lich .leg i{width:14px;height:14px;border-radius:4px;display:inline-block;border:1px solid #0002}
.den-lich .r{margin-left:auto;opacity:.7;font-weight:700}.den-lich .tabs{gap:6px}.den-lich .tabs button{padding:5px 10px;font-size:12.5px;background:#f5ead6;border-color:#f5ead6}.den-lich .tabs button.on{background:var(--c);border-color:var(--c);color:#fff}
.den-lich .det{background:#fff;border-radius:18px;border:2px solid #f1e3c8;padding:13px 15px;font-size:14px;font-weight:600;line-height:1.45;align-self:start}.den-lich .det .big{font-size:20px;font-weight:900}
.den-lich .lvb{display:inline-block;border-radius:10px;padding:3px 10px;font-weight:900;margin:8px 0;background:#e7e5e4}.den-lich .lvb.lv3{background:#fbbf24}.den-lich .lvb.lv2{background:#86efac}.den-lich .lvb.lv0{background:#9ca3af;color:#fff}
.den-lich ul{margin:4px 0 0;padding-left:18px}.den-lich .g{margin-top:9px;background:#fff8e7;border-radius:12px;padding:7px 10px}.den-lich .nhac{padding:4px 10px;font-size:13px}.den-lich .nhac.on{background:#dcfce7;border-color:#86efac;color:#166534}
.den-lich .ft{margin-top:9px}
@media (max-width:900px){.den-card.den-lich{grid-template-columns:1fr}.den-lich .hd{grid-column:auto}.den-hn .grid{grid-template-columns:1fr}.den-tuoi .g{grid-template-columns:repeat(4,1fr)}}`;
