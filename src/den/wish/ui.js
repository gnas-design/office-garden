// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎐 Bảng Nguyện Vọng: bảng đọc + viết thẻ (chunk lười, chỉ nạp khi mở; mockup thiết kế 01-bang-nguyen-vong.png).
// Nội dung người dùng chỉ đi qua textContent (không innerHTML). Mạng: GET /wishes khi mở + 30 s / lần khi bảng còn mở (?after=), POST /wish, POST /wish-del (chủ thẻ).
// thẻ luôn hiện tên người viết (không ẩn danh); người viết tự gỡ thẻ của mình.
import { injectCss } from '../../css/inject.js';
import { PAPER } from './spot.js';

const MAX = 140, PER_PAGE = 3, POLL_MS = 30_000;
const CSS = `
.wish-ov{position:fixed;inset:0;z-index:60;background:#2b1a0e66;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.wish-box{width:min(680px,100%);max-height:calc(100dvh - 32px);overflow:auto;background:#fdf8ef;border:3px solid #8a5a33;border-radius:18px;box-shadow:0 18px 50px #0006;font:500 14px/1.45 Inter,system-ui,sans-serif;color:#4a2c14;box-sizing:border-box}
.wish-box *{box-sizing:border-box}
.wish-sec{margin:12px;border:2px solid #d9b98f;border-radius:14px;overflow:hidden;background:#fffaf2}
.wish-hd{padding:12px 16px;background:linear-gradient(#f6d9a8,#f1c98d);border-bottom:2px solid #d9b98f;position:relative}
.wish-hd.w{background:linear-gradient(#e2efd6,#d3e7c3)}
.wish-hd h3{margin:0;font:800 20px/1.25 Inter,system-ui,sans-serif;color:#4a2c14}
.wish-hd p{margin:3px 0 0;font-size:13px;color:#6b4423}
.wish-x{position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:12px;background:#fff7e8;color:#6b4423;font:700 18px Inter,system-ui,sans-serif;cursor:pointer}
.wish-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:12px}
.wish-card{position:relative;min-height:120px;border-radius:10px;padding:18px 12px 10px;color:#3d2410;box-shadow:0 2px 0 #0000000f;display:flex;flex-direction:column;gap:6px;word-break:break-word}
.wish-card:before{content:'';position:absolute;top:6px;left:50%;width:8px;height:8px;margin-left:-4px;border:1.5px solid #a07850;border-radius:50%;background:#fffdf7}
.wish-card .t{flex:1;white-space:pre-wrap;overflow:hidden;max-height:12em}.wish-card{overflow:hidden}
.wish-card .by{font:700 12px Inter,system-ui,sans-serif;color:#7a5634}
.wish-card .del{align-self:flex-start;min-height:44px;padding:4px 10px;border:1.5px solid #c4a07a;border-radius:9px;background:#fffaf2;color:#7a3d14;font:700 12px Inter,system-ui,sans-serif;cursor:pointer}
.wish-empty{grid-column:1/-1;padding:18px;text-align:center;color:#7a5634}
.wish-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 12px 12px}
.wish-nav button{white-space:nowrap;min-height:44px;min-width:44px;padding:0 14px;border:2px solid #d9b98f;border-radius:22px;background:#fffaf2;color:#5b3416;font:800 13px Inter,system-ui,sans-serif;cursor:pointer}
.wish-nav button:disabled{opacity:.4;cursor:default}
.wish-nav span{font:800 13px Inter,system-ui,sans-serif;color:#6b4423;text-align:center}
.wish-w{padding:12px}
.wish-w textarea{width:100%;min-height:92px;resize:vertical;border:2px solid #d9b98f;border-radius:12px;padding:10px 12px;background:#fffdf9;color:#3d2410;font:500 15px/1.45 Inter,system-ui,sans-serif}
.wish-w textarea:focus{outline:2px solid #f59e0b;outline-offset:1px}
.wish-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;flex-wrap:wrap}
.wish-pal{display:flex;align-items:center;gap:6px;font:800 13px Inter,system-ui,sans-serif}
.wish-pal button{width:36px;height:36px;border:2px solid #d9cbb5;border-radius:9px;cursor:pointer;padding:0}
.wish-pal button[aria-pressed=true]{border:3px solid #8a5a33;box-shadow:0 0 0 2px #fdf8ef inset}
.wish-cnt{font:800 13px Inter,system-ui,sans-serif;color:#7a5634}
.wish-cnt.over{color:#b91c1c}
.wish-note{font-size:12.5px;color:#6b4423}
.wish-go{width:100%;min-height:50px;margin-top:10px;border:0;border-radius:14px;background:linear-gradient(#f6a54a,#e0802a);box-shadow:0 4px 0 #b4601c;color:#fff;font:800 17px Inter,system-ui,sans-serif;cursor:pointer}
.wish-go:disabled{opacity:.55;cursor:default}
.wish-msg{min-height:18px;margin-top:8px;font:700 13px Inter,system-ui,sans-serif;color:#b45309;text-align:center}
.wish-foot{text-align:center;font-size:12px;color:#7a5634;margin-top:6px}
@media (max-width:560px){.wish-ov{padding:8px}.wish-box{max-height:calc(100dvh - 16px)}.wish-sec{margin:8px}.wish-cards{grid-template-columns:1fr;gap:8px}.wish-card{min-height:0}.wish-pal button{width:44px;height:44px}.wish-hd h3{font-size:18px;padding-right:40px}.wish-nav button{padding:0 10px;font-size:12px}.wish-nav span{font-size:12px}}
`;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const len = (s) => [...s].length;
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const vnHm = (ms) => { const d = new Date(ms + 7 * 3600e3), today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10), hm = d.toISOString().slice(11, 16), day = d.toISOString().slice(0, 10);
  return day === today ? hm : `${day.slice(8, 10)}/${day.slice(5, 7)} ${hm}`; };
const ERR = {
  nhanh: (d) => `Chậm lại chút nhé, đợi ${d?.wait || 20} giây rồi treo tiếp.`, rate: () => 'Chậm lại chút nhé, đợi vài giây rồi thử lại.',
  ngay: (d) => `Hôm nay bạn đã treo đủ ${d?.perDay || 5} thẻ. Mai viết tiếp nhé.`, trung: () => 'Thẻ này bạn vừa treo rồi.',
  link: () => 'Thẻ không chứa đường link nhé.', lap: () => 'Bớt lặp một ký tự liên tục giúp mình nhé.', dai: () => `Tối đa ${MAX} chữ thôi nhé.`, trong: () => 'Viết vài chữ đã nhé.',
  test: () => 'Tài khoản thử không treo thẻ được.', member: () => 'Chỉ thành viên trong team mới treo thẻ được.', 'not-mine': () => 'Chỉ người viết mới gỡ được thẻ này.',
  off: () => 'Bảng chưa kết nối được máy chủ ở bản này.', net: () => 'Mất kết nối, thử lại sau nhé.',
};
const errText = (e) => (ERR[e?.code] || (() => 'Có lỗi, thử lại sau nhé.'))(e?.data);

let list = [], latest = 0;
const merge = (rows) => { const seen = new Set(list.map((x) => x.k)); list = [...rows.filter((x) => !seen.has(x.k)), ...list].sort((a, b) => b.at - a.at || (a.k < b.k ? 1 : -1)).slice(0, 60); latest = list[0]?.at || latest; };

// ctx: { store() → store Vườn Pet (call), setWishes(list), onClose() }
export async function fetchWishes(store, after = 0) {
  const r = await store.call('GET', after ? `/wishes?after=${after}` : '/wishes');
  if (after) merge(r.list || []); else { list = (r.list || []).slice(0, 60); latest = list[0]?.at || 0; }
  return list;
}

export function openWish(ctx) {
  injectCss('wish', CSS);
  const store = ctx.store();
  let page = 0, color = 0, sending = false, poll = 0, closed = false;
  const ov = el('div', 'wish-ov'), box = el('div', 'wish-box'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Bảng Nguyện Vọng');
  // Đọc
  const s1 = el('div', 'wish-sec'), h1 = el('div', 'wish-hd'), x = el('button', 'wish-x', '✕'); x.title = 'Đóng (Esc)'; x.setAttribute('aria-label', 'Đóng');
  h1.append(el('h3', null, '🎐 Bảng Nguyện Vọng'), el('p', null, 'Gửi nhau một lời chúc.'), x);
  const grid = el('div', 'wish-cards'), nav = el('div', 'wish-nav'), prev = el('button', null, '‹ Thẻ trước'), next = el('button', null, 'Thẻ sau ›'), cnt = el('span', null, '');
  nav.append(prev, cnt, next); s1.append(h1, grid, nav);
  // Viết
  const s2 = el('div', 'wish-sec'), h2 = el('div', 'wish-hd w');
  h2.append(el('h3', null, '✍️ Viết thẻ của bạn'), el('p', null, 'Chúc mọi người một điều tốt lành.'));
  const w = el('div', 'wish-w'), ta = el('textarea'); ta.placeholder = `Viết lời chúc của bạn… (tối đa ${MAX} chữ)`; ta.maxLength = MAX * 2; ta.rows = 3; ta.setAttribute('aria-label', 'Lời chúc');
  const row = el('div', 'wish-row'), pal = el('div', 'wish-pal'); pal.append(el('span', null, 'Màu giấy:'));
  const sw = PAPER.map((c, i) => { const b = el('button'); b.style.background = c; b.title = `Màu giấy ${i + 1}`; b.setAttribute('aria-label', `Màu giấy ${i + 1}`); b.onclick = () => { color = i; paint(); }; pal.append(b); return b; });
  const ct = el('span', 'wish-cnt', `0/${MAX}`); row.append(pal, ct);
  const note = el('div', 'wish-note', 'Thẻ sẽ hiện tên của bạn. Bạn gỡ được bất cứ lúc nào.'); note.style.marginTop = '8px';
  const go = el('button', 'wish-go', '🎐 Treo lên giàn'), msg = el('div', 'wish-msg'), foot = el('div', 'wish-foot', 'Thẻ treo lại ở Thiên Cảnh Đài để mọi người cùng đọc');
  w.append(ta, row, note, go, msg, foot); s2.append(h2, w);
  box.append(s1, s2); ov.append(box); document.body.append(ov);

  function paint() { sw.forEach((b, i) => b.setAttribute('aria-pressed', String(i === color))); }
  function count() { const n = len(clean(ta.value)); ct.textContent = `${n}/${MAX}`; ct.classList.toggle('over', n > MAX); go.disabled = sending || !n || n > MAX; }
  function render() {
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE)); page = Math.min(page, pages - 1);
    grid.textContent = '';
    if (!list.length) grid.append(el('div', 'wish-empty', 'Chưa có thẻ nào. Bạn treo thẻ đầu tiên nhé 🎐'));
    for (const it of list.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE)) {
      const c = el('div', 'wish-card'); c.style.background = PAPER[it.c] || PAPER[0];
      c.append(el('div', 't', it.t), el('div', 'by', `— ${it.n || 'Một người bạn'} · ${vnHm(it.at)}`));
      if (it.mine) { const d = el('button', 'del', 'Gỡ thẻ'); d.onclick = () => del(it, d); c.append(d); }
      grid.append(c);
    }
    cnt.textContent = list.length ? `${list.length >= 60 ? '60+' : list.length} lời chúc đang treo` : '';
    prev.disabled = page <= 0; next.disabled = page >= pages - 1;
  }
  async function del(it, b) {
    if (b.dataset.k !== '1') { b.dataset.k = '1'; b.textContent = 'Bấm lần nữa để gỡ'; return; } // xác nhận một lần
    b.disabled = true;
    try { await store.call('POST', '/wish-del', { k: it.k }); list = list.filter((y) => y.k !== it.k); render(); ctx.setWishes(list); msg.textContent = 'Đã gỡ thẻ.'; }
    catch (e) { msg.textContent = errText(e); b.disabled = false; }
  }
  async function refresh(full) {
    try { await fetchWishes(store, full ? 0 : latest); if (!closed) { render(); ctx.setWishes(list); } }
    catch (e) { if (!closed && full) { msg.textContent = errText(e); render(); } }
  }
  async function send() {
    const t = clean(ta.value); if (!t || len(t) > MAX || sending) return;
    sending = true; count(); msg.textContent = 'Đang treo…';
    try {
      const r = await store.call('POST', '/wish', { text: t, c: color });
      merge([r.wish]); ta.value = ''; page = 0; render(); ctx.setWishes(list);
      msg.textContent = r.left > 0 ? `Đã treo thẻ lên giàn 🎐 (hôm nay còn ${r.left} thẻ)` : 'Đã treo thẻ lên giàn 🎐';
    } catch (e) { msg.textContent = errText(e); }
    sending = false; count();
  }
  function close() { if (closed) return; closed = true; clearInterval(poll); ov.remove(); removeEventListener('keydown', esc, true); ctx.onClose?.(); }
  const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
  addEventListener('keydown', esc, true);
  ov.addEventListener('keydown', (e) => e.stopPropagation()); // gõ chữ trong bảng không điều khiển cảnh (+ / − / 0 zoom, WASD, Space…)
  ov.onclick = (e) => { if (e.target === ov) close(); };
  x.onclick = close; prev.onclick = () => { page--; render(); }; next.onclick = () => { page++; render(); };
  ta.oninput = count; go.onclick = send;
  ta.onkeydown = (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } };
  paint(); count(); render();
  refresh(true);
  poll = setInterval(() => { if (!document.hidden) refresh(false); }, POLL_MS);
  if (matchMedia('(pointer:fine)').matches) setTimeout(() => ta.focus(), 50);
  return { close };
}
