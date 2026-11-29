// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🍃 Lá Bồ Đề: lá rơi, thẻ lá, sổ lá, ảnh chia sẻ 9:16, ô trong thẻ "Hôm nay của bạn".
// Chunk lười của đền: index.js nạp khi tới gần cây ≤ 8 m, bấm đống lá hoặc mở thẻ Hôm nay. Chữ + hàm rút lá ở la-bo-de.js, hình lá ở la-ve.js (SVG cho thẻ, canvas cho ảnh).
// Chạy hết ở máy: lá = hàm của (whoKey, ngày VN), sổ localStorage (so.js). Convex 0, relay 0. Mọi chữ lá vào DOM bằng textContent (SVG lá sinh từ hằng, không từ người dùng).
import * as LB from './la-bo-de.js';
import { laSvg, veThe } from './la-ve.js';
import { injectCss } from '../../css/inject.js';
import { vnDate, vnDayNum, dateOf } from '../book.js';
import { esc } from '../card.js';
import { readSo, writeSo } from './so.js';

export { laCuaNgay, laChung, ghiSo, TONG_LA } from './la-bo-de.js';
const TIER = { thuong: '', hiem: '✨ LÁ HIẾM', quy: '🌟 LÁ QUÝ' };

// Nhặt lá hôm nay: ghi sổ ngay lúc bấm (thoát giữa chừng vẫn tính đã nhặt). Nhặt lại cùng ngày: không đổi gì, ra đúng lá cũ.
export function nhat(key, ngay = vnDate()) {
  const la = LB.laCuaNgay(key, ngay), cur = readSo(key), moi = cur.cuoi !== ngay;
  if (!moi) return { la, so: cur, moi };
  const mi = LB.MAU.indexOf(la.mau), so = { ...cur, ...LB.ghiSo(cur, la, dateOf(vnDayNum() - 1)), ten: la.ten, hiem: la.hiem, mau: mi >= 0 ? { ...cur.mau, [la.ten]: mi } : cur.mau }; writeSo(key, so); // mau: màu lúc nhặt, sổ tô đúng màu thẻ
  return { la, so, moi };
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const svgBox = (cls, svg) => { const d = el('div', cls); d.insertAdjacentHTML('beforeend', svg); return d; };

// ---------- Lá rơi (1,2 s): lá SVG xoắn từ tán xuống tay, 3 bóng mờ làm vệt, màn tối nhẹ ----------
function fall(la, sound, done) {
  if (!document.body.animate || matchMedia?.('(prefers-reduced-motion: reduce)').matches) { done(); return; }
  const wrap = el('div', 'la-fall'), W = innerWidth, H = innerHeight, x0 = W / 2 - 45, y0 = H * 0.1, y1 = H * 0.6;
  const kf = (dx = 0) => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return { transform: `translate(${Math.sin(t * Math.PI * 3.2) * 90 * (1 - t * 0.55) + dx}px,${(y1 - y0) * t * t * 0.4 + (y1 - y0) * t * 0.6}px) rotate(${Math.sin(t * 6) * 60 + t * 200}deg) scale(${1 - t * 0.12})`, opacity: t > 0.9 ? 0.95 : 1 }; });
  [[0, 1, 0], [90, 0.3, -8], [180, 0.2, 10], [270, 0.12, -14]].map(([delay, op, dx], i) => { // [trễ ms, độ mờ, lệch ngang]: bóng đầu tiên là lá thật
    const d = svgBox('la-fl', laSvg(la.mau, la.hiem, 90)); d.style.cssText = `left:${x0}px;top:${y0}px;opacity:${op};${i === 0 && la.hiem !== 'thuong' ? `filter:drop-shadow(0 0 14px ${la.hiem === 'quy' ? '#fde68a' : '#fff'})` : 'filter:drop-shadow(0 0 8px #fff9)'}`;
    d.animate(kf(dx), { duration: 1200, delay, easing: 'cubic-bezier(.4,.1,.5,1)', fill: 'forwards' }); wrap.append(d); });
  document.body.append(wrap);
  wrap.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 1500, fill: 'forwards' });
  if (la.hiem === 'quy') setTimeout(() => sound?.play('bell', 0.5), 1000); // lá quý: một tiếng chuông nhỏ (bằng nửa tiếng chuông đền)
  setTimeout(() => { wrap.remove(); done(); }, 1250);
}

// ---------- Thẻ lá ----------
// Dựng DOM thẻ (hàm thuần, check-den dựng thử trong giả DOM không cần: kiểm bằng cardData). opt: { so, tick, onTick, onSave, onBook, onClose, ten }
export function buildCard(la, so, opt = {}) {
  const m = la.mau, card = el('div', `la-card ${la.hiem === 'thuong' ? '' : la.hiem}${opt.flip ? ' flip' : ''}`);
  card.style.setProperty('--nen', m.nen); card.style.setProperty('--chu', m.chu); card.style.setProperty('--chipbg', la.hiem === 'quy' ? m.vien : la.hiem === 'hiem' ? '#f1f5f9' : 'transparent');
  const [, mo, d] = la.ngay.split('-'), top = el('div', 'la-top');
  top.append(el('div', 'la-d', `🍃 LÁ CỦA NGÀY · ${d}/${mo}`), svgBox('la-lf', laSvg(m, la.hiem, 122)));
  if (TIER[la.hiem]) top.append(el('div', 'la-chip', TIER[la.hiem]));
  top.append(el('div', 'la-nm', la.ten));
  const bd = el('div', 'la-bd'), viec = el('div', 'la-viec'), ck = el('button', `la-ck${opt.tick ? ' on' : ''}`), vt = el('div'), sm = el('small', null, 'VIỆC NHỎ 5 PHÚT');
  ck.type = 'button'; ck.setAttribute('aria-pressed', opt.tick ? 'true' : 'false'); ck.title = 'Đánh dấu đã làm'; ck.textContent = opt.tick ? '✓' : '';
  ck.onclick = () => { const on = !ck.classList.contains('on'); ck.classList.toggle('on', on); ck.textContent = on ? '✓' : ''; ck.setAttribute('aria-pressed', String(on)); opt.onTick?.(on); };
  vt.append(sm, document.createTextNode(la.viec)); viec.append(ck, vt);
  const row = el('div', 'la-row'), mc = el('span'), dot = el('span', 'la-dot'); dot.style.background = m.la; const mb = el('b', null, m.ten); mc.append(dot, document.createTextNode('Màu của ngày: '), mb);
  row.append(mc, el('span', null, `🔥 ${so.chuoi} ngày liền`));
  const btns = el('div', 'la-btns'), mk = (t, cls, f) => { const b = el('button', cls, t); b.type = 'button'; b.onclick = f; return b; };
  const nameLbl = el('label', 'la-nm-opt'), nameCk = el('input'); nameCk.type = 'checkbox'; nameLbl.append(nameCk, document.createTextNode(' hiện tên tôi trên ảnh')); nameLbl.hidden = !opt.ten;
  btns.append(mk('📸 Lưu ảnh', 'p', () => opt.onSave?.(nameCk.checked ? opt.ten : null)), mk(`📒 Sổ lá ${so.da.length}/${LB.TONG_LA}`, '', () => opt.onBook?.()), mk('Đóng', '', () => opt.onClose?.()));
  bd.append(el('div', 'la-cau', `“${la.cau}”`), viec, row, el('div', 'la-chung', `${la.chung.icon} ${la.chung.chung}`), btns, nameLbl);
  card.append(top, bd); return card;
}
// Ảnh chia sẻ: vẽ canvas 1080 × 1920 trên máy, tải về la-bo-de-YYYY-MM-DD.png (không tải lên đâu). ten: tên người, chỉ khi bấm "hiện tên tôi".
export function luuAnh(la, so, ten) {
  const cv = veThe(document.createElement('canvas'), la, { so: { da: so.da.length, tong: LB.TONG_LA, chuoi: so.chuoi }, ten: ten || null });
  cv.toBlob((b) => { if (!b) return; const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = `la-bo-de-${la.ngay}.png`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, 'image/png');
  return cv;
}

let opening = false;
// ctx (index.js uiCtx): { show, close, key, sound, toast, name() }
export async function openLa(ctx, { skipFall = false } = {}) {
  if (opening) return; injectLaCss();
  const key = ctx.key(), { la, moi } = nhat(key), ngay = la.ngay;
  if (moi) import('../../weekScore.js').then((m) => m.weekScore('leaf')).then((r) => { if (r?.gold) ctx.toast?.(`🍂 Lá vàng! Bạn nhận danh hiệu Kim Diệp Hữu Duyên (3 ngày)${r.bonus > 0 ? ` và +${r.bonus} 🪷` : ''}`, 6000); }).catch(() => {}); // Worker ghi "đã nhặt lá hôm nay" (1 lần / ngày) và bốc lá vàng ngay: càng nhặt nhiều ngày trong tuần càng dễ trúng
  const showCard = (flip) => {
    const cur = readSo(key), box = ctx.show('', 'den-la'); box.style.setProperty('--c', la.mau.la);
    box.append(buildCard(la, cur, { flip, tick: !!cur.tick[ngay], ten: ctx.name?.() || '',
      onTick: (on) => { const s = readSo(key), t = { ...s.tick }; if (on) t[ngay] = 1; else delete t[ngay]; writeSo(key, { ...s, tick: t }); },
      onSave: (ten) => { luuAnh(la, readSo(key), ten); ctx.toast?.('📸 Đã lưu ảnh lá (1080 × 1920) vào máy bạn', 2800); },
      onBook: () => openSo(ctx, la), onClose: ctx.close }));
  };
  if (moi && !skipFall) { opening = true; fall(la, ctx.sound, () => { opening = false; showCard(true); }); } else showCard(false);
}

// ---------- Sổ lá: lưới 48 ô ----------
export const TAT_CA = [...LB.LA_THUONG.map((x) => [x[0], x[1], x[2], 'thuong']), ...LB.LA_HIEM.map((x) => [x[0], x[1], x[2], 'hiem']), ...LB.LA_QUY.map((x) => [x[0], x[1], x[2], 'quy'])];
export function openSo(ctx, la) {
  injectLaCss();
  const key = ctx.key(), so = readSo(key), got = new Set(so.da), box = ctx.show('', 'den-laso'), nViec = Object.keys(so.tick).length;
  const hd = el('div', 'la-so-hd'); hd.append(el('b', null, `📒 Sổ lá của bạn · ${got.size} / ${LB.TONG_LA}`), el('span', null, `🔥 ${so.chuoi} ngày liền · ✓ đã làm ${nViec} việc nhỏ`));
  const detail = el('div', 'la-so-dt', 'Bấm một lá đã nhặt để xem lại câu.'), grid = el('div', 'la-so-gr');
  TAT_CA.forEach(([cd, ten, cau, h], i) => {
    const has = got.has(ten), c = el('button', `la-so-c${has ? ' on' : ''}`), m = h === 'quy' ? LB.MAU_QUY : LB.MAU[so.mau?.[ten] ?? i % LB.MAU.length] || LB.MAU[0]; // màu lúc nhặt (khớp thẻ / ảnh); sổ cũ chưa ghi màu thì theo thứ tự
    c.type = 'button';
    if (has) { c.append(svgBox('lv', laSvg(m, h, 40)), el('div', 'nm', ten.replace('Lá ', ''))); c.onclick = () => { detail.textContent = `${LB.CHU_DE[cd].icon} ${ten}: “${cau}”`; }; }
    else { c.disabled = true; c.append(svgBox('lv off', laSvg(LB.MAU[3], 'thuong', 40)), el('div', 'nm', h === 'quy' ? '🌟 ?' : h === 'hiem' ? '✨ ?' : '?')); }
    grid.append(c);
  });
  const foot = el('div', 'la-so-ft', '36 lá thường · 8 lá hiếm · 4 lá quý. Sổ chỉ lưu trên máy này; đổi máy hoặc xoá dữ liệu trình duyệt thì sổ mất.');
  const bt = el('div', 'la-btns'), b1 = el('button', 'p', '← Thẻ hôm nay'), b2 = el('button', null, 'Đóng'); b1.type = b2.type = 'button'; b1.onclick = () => (la ? openLa(ctx, { skipFall: true }) : ctx.close()); b2.onclick = ctx.close; bt.append(b1, b2);
  box.append(hd, detail, grid, foot, bt);
}

// ---------- Ô trong thẻ "Hôm nay của bạn" (thay ô 🃏 đã định trước): đã nhặt / chưa nhặt ----------
export function cellHtml(key) {
  injectLaCss();
  const ngay = vnDate(), s = readSo(key);
  if (s.cuoi === ngay) { const la = LB.laCuaNgay(key, ngay); return `<div class="la-cell on" role="button" tabindex="0"><span class="lv">${laSvg(la.mau, la.hiem, 34)}</span><div><b>🍃 Lá Bồ Đề hôm nay: ${esc(la.ten)}</b><br><small>“${esc(la.cau)}” · bấm để mở thẻ</small></div></div>`; }
  return `<div class="la-cell"><span class="lv off">${laSvg(LB.MAU[0], 'thuong', 34)}</span><div><b>🍃 Bạn chưa nhặt lá hôm nay</b><br><small>Gốc cây bồ đề phía đông bắc sân · </small><button type="button" class="la-go">🧭 Dẫn tôi tới</button></div></div>`;
}
// ctx: { close, openLa(), goLa() }
export function bindCell(box, ctx) {
  const on = box.querySelector('.la-cell.on'); if (on) { const f = () => { ctx.close(); ctx.openLa(); }; on.onclick = f; on.onkeydown = (e) => { if (e.key === 'Enter') f(); }; }
  const go = box.querySelector('.la-go'); if (go) go.onclick = () => { ctx.close(); ctx.goLa(); };
}

export const injectLaCss = () => injectCss('den-la', CSS);
const CSS = `.la-fall{position:fixed;inset:0;z-index:69;pointer-events:none;background:radial-gradient(ellipse at 50% 55%,#0000 0,#0006 70%)}
.la-fl{position:fixed;will-change:transform,opacity}
.den-card.den-la{width:min(400px,calc(100vw - 32px));padding:0;border:0;border-radius:26px;background:#fffdf7;box-shadow:0 18px 50px #000a;color:#292524;overflow:auto}
.la-card{border-radius:26px;overflow:hidden;font:600 14px/1.4 Inter,"Segoe UI",system-ui,sans-serif}
.la-card.flip{animation:la-flip .5s ease-out}@keyframes la-flip{from{transform:perspective(900px) rotateY(90deg);opacity:.2}to{transform:none;opacity:1}}
.la-card.quy{box-shadow:inset 0 0 0 4px #f5d76e,inset 0 0 40px #f5d76e66}.la-card.hiem{box-shadow:inset 0 0 0 3px #e2e8f0,inset 0 0 26px #ffffff55}
.la-card.hiem .la-lf svg,.la-card.quy .la-lf svg{animation:la-tw 1.8s ease-in-out infinite}@keyframes la-tw{50%{filter:brightness(1.18)}}
.la-top{background:var(--nen);color:var(--chu);text-align:center;padding:16px 16px 12px}
.la-d{font-size:12px;font-weight:800;letter-spacing:.08em;opacity:.8}.la-lf{margin:6px 0 -4px}.la-lf svg{max-width:100%;height:auto}
.la-chip{display:inline-block;margin-top:4px;border-radius:999px;padding:3px 12px;font-size:12px;font-weight:900;background:var(--chipbg);color:var(--nen)}
.la-nm{font-size:27px;font-weight:900;margin-top:4px}
.la-bd{padding:12px 18px 14px}.la-cau{font-size:17px;font-weight:700;line-height:1.45;text-align:center;color:#1c1917}
.la-viec{margin-top:11px;background:#f5f5f0;border-radius:14px;padding:9px 12px;display:flex;gap:10px;align-items:flex-start;font-weight:700;font-size:14px;line-height:1.4}
.la-ck,.den-card button.la-ck{flex:0 0 22px;width:22px;height:22px;border-radius:7px;border:2.5px solid #65a30d;background:#fff;margin-top:1px;padding:0;cursor:pointer;color:#fff;font:900 14px/1 Inter,system-ui,sans-serif}.la-ck.on,.den-card button.la-ck.on{background:#65a30d}
.la-viec small{display:block;font-size:11px;font-weight:800;color:#65a30d;letter-spacing:.06em}
.la-row{display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-size:13px;font-weight:700;color:#57534e}
.la-dot{display:inline-block;width:14px;height:14px;border-radius:50%;vertical-align:-2px;margin-right:5px;border:2px solid #fff;box-shadow:0 0 0 1px #0003}.la-row b{color:#292524}
.la-chung{margin-top:9px;font-size:12.5px;font-weight:700;color:#44403c;background:#ecfccb;border-radius:12px;padding:7px 10px;line-height:1.4}
.la-btns{display:flex;gap:8px;margin-top:11px}.la-btns button{flex:1;border:0;border-radius:12px;padding:8px 4px;font:900 13px Inter,system-ui,sans-serif;background:#f5f5f0;color:#3f3f46;cursor:pointer}.la-btns button.p{background:#3f6212;color:#fff}.la-btns button:hover{filter:brightness(.95)}
.la-nm-opt{display:block;margin-top:8px;font-size:12px;font-weight:700;color:#57534e;text-align:center}
.den-card.den-laso{width:min(780px,calc(100vw - 32px));background:#292524;border:2px solid #57534e;border-radius:22px;padding:14px 16px;color:#fefce8;box-shadow:0 18px 50px #000a}
.la-so-hd{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px}.la-so-hd b{font-size:20px}.la-so-hd span{font-weight:800;font-size:13px;color:#d9f99d}
.la-so-dt{min-height:20px;font-size:13px;font-weight:600;color:#d6d3d1;margin:6px 0 10px}
.la-so-gr{display:flex;flex-wrap:wrap;gap:4px 0}.den-laso .la-so-c{width:62px;text-align:center;font:800 10px/1.15 Inter,system-ui,sans-serif;color:#a8a29e;background:none;border:0;border-radius:10px;padding:2px 0;cursor:default}.den-laso .la-so-c.on{color:#fefce8;background:#3f3a36;cursor:pointer}.den-laso .la-so-c.on:hover{filter:brightness(1.15)}
.la-so-c .lv.off{opacity:.35;filter:grayscale(1) brightness(.6)}.la-so-c .nm{height:22px;overflow:hidden}
.la-so-ft{margin-top:8px;font-size:11.5px;color:#a8a29e;font-weight:600}.den-laso .la-btns button{background:#44403c;color:#fefce8}.den-laso .la-btns button.p{background:#65a30d}
.la-cell{margin-top:8px;background:#ecfccb;border-radius:12px;padding:8px 10px;display:flex;gap:10px;align-items:center;font-size:13px;line-height:1.4;color:#1a2e05}.la-cell.on{cursor:pointer}.la-cell small{font-size:12px;font-weight:600}
.la-cell:not(.on){background:#f5f5f4;color:#44403c}.la-cell .lv.off{opacity:.5;filter:grayscale(1)}.la-cell .lv{flex:0 0 auto;line-height:0}
.la-go{border:0;background:#3f6212;color:#fff;border-radius:8px;padding:2px 9px;font:800 12px Inter,system-ui,sans-serif;cursor:pointer}`;
