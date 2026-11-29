// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🙏 Hộp Cảm ơn thầy + 📜 sổ lời cảm ơn (DOM). Nạp lười khi bấm 🙏 trong màn Thầy xem. API + cache: cam-on.js.
// AN TOÀN (bảo mật): tên, emoji, lời nhắn, lời thầy đặt bằng textContent / createTextNode; không innerHTML, không biến link thành <a>. Ô lời nhắn trống mặc định.
import { EMO, MAX, peek, loadWall, thank, clearMine, hideRow, ago } from './cam-on.js';

// Dựng DOM nhỏ an toàn: chỉ textContent
const E = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

// Hộp cảm ơn trong màn thầy. host: phần tử cha. o: { session, myName, say(text), onClose(thanked), sound }
export function openThanks(host, o) {
  const box = E('div', 'thx-ov'), L = E('div', 'thx-l'), Rr = E('div', 'thx-r');
  box.append(L, Rr); host.appendChild(box);
  let emo = '💗', sent = false, busy = false;
  const head = E('div', 'thx-h', '🙏 Cảm ơn thầy'), note = E('div', 'thx-sm', 'Mỗi ngày con cảm ơn thầy 1 lần (sửa được 3 lần) · lời nhắn mọi người cùng thấy');
  const emos = E('div', 'thx-emo'); for (const e of EMO) { const b = E('button', e === emo ? 'on' : '', e); b.type = 'button'; b.onclick = () => { emo = e; for (const x of emos.children) x.classList.toggle('on', x === b); }; emos.appendChild(b); }
  const ta = E('textarea', 'thx-ta'); ta.maxLength = MAX; ta.rows = 3; ta.placeholder = 'Lời nhắn cho thầy (không bắt buộc, tối đa 120 ký tự)'; ta.value = ''; // trống mặc định (bảo mật 13)
  const cnt = E('div', 'thx-cnt', `0/${MAX}`); ta.addEventListener('input', () => { cnt.textContent = `${Array.from(ta.value).length}/${MAX}`; });
  const send = E('button', 'p', '🙏 Gửi lời cảm ơn'), only = E('button', '', 'Chỉ cảm ơn, không nhắn'), done = E('button', 'done', 'Xong, chào thầy 🙏');
  for (const b of [send, only, done]) b.type = 'button';
  const row = E('div', 'thx-row'); row.append(send, only, E('span', 'thx-sm r', 'Lời nhắn hiện tên con · không gửi nội dung lá số'));
  const res = E('div', 'thx-res'); res.hidden = true;
  const mineLine = E('div', 'thx-mine'); mineLine.hidden = true;
  L.append(head, note, emos, ta, cnt, row, mineLine, res, done);
  const W = { h: E('div', 'thx-wh'), emo: E('div', 'thx-ec'), list: E('div', 'thx-list'), foot: E('div', 'thx-sm c', '20 lời mới nhất · cuộn xem thêm') };
  Rr.append(W.h, W.emo, W.list, W.foot);
  const drawMine = (w) => {
    const m = w?.mine; mineLine.hidden = !m?.today;
    if (m?.today) { mineLine.textContent = ''; mineLine.append(E('b', '', 'Hôm nay con đã cảm ơn thầy '), E('span', '', `${m.emo}${m.text ? ` "${m.text}"` : ''}`), E('span', 'thx-sm', ` · còn sửa ${Math.max(0, 3 - (m.ed || 0))} lần${m.hidden ? ' · lời đang ẩn' : ''}`));
      send.textContent = '✏️ Sửa lời cảm ơn'; only.textContent = 'Xoá lời nhắn'; }
  };
  const drawWall = (w) => {
    Rr.hidden = !w; if (!w) return;
    W.h.textContent = ''; W.h.append(E('span', 't', '📜 Sổ cảm ơn thầy'), E('span', 'n', `🙏 ${w.people} người cảm ơn thầy · ${w.times} lượt · hôm nay ${w.today}`));
    W.emo.textContent = ''; for (const e of EMO) W.emo.append(E('span', '', `${e} ${w.emo?.[e] || 0}`));
    W.list.textContent = '';
    if (!w.list.length) W.list.append(E('div', 'thx-sm c', 'Chưa có ai để lại lời. Con là người đầu tiên nhé 🍵'));
    for (const r of w.list) {
      const it = E('div', `thx-it${r.mine ? ' mine' : ''}${r.hidden ? ' hid' : ''}`), body = E('div', 'b'), who = E('div', 'w');
      who.append(E('span', '', r.name), r.mine ? E('span', 'me', ' (con)') : '', E('span', 'a', ` · ${ago(r.at)}`), r.hidden ? E('span', 'hd', ' · đang ẩn') : '');
      body.append(who); if (r.text) body.append(E('div', 'tx', r.text));
      it.append(E('span', 'e', r.emo), body);
      if (w.admin) { const hb = E('button', 'hide', r.hidden ? '👁 Hiện' : '🙈 Ẩn'); hb.type = 'button'; hb.title = 'Chỉ admin thấy nút này';
        hb.onclick = async () => { hb.disabled = true; const x = await hideRow(o.session, r.id, !r.hidden); if (x.err) { o.toast?.(`⚠️ ${x.err}`); hb.disabled = false; return; } drawWall(peek() || w); }; it.append(hb); }
      W.list.append(it);
    }
  };
  drawWall(peek()); drawMine(peek());
  loadWall(o.session).then((w) => { if (!box.isConnected) return; drawWall(w); drawMine(w); });
  async function go(withText) {
    if (busy) return; busy = true; send.disabled = only.disabled = true;
    const editing = !!peek()?.mine?.today;
    if (editing && !withText) { const x = await clearMine(o.session); busy = false; send.disabled = only.disabled = false; if (x.err) { o.toast?.(`⚠️ ${x.err}`); return; } drawWall(peek()); drawMine(peek()); o.say?.('Ừ, thầy cất lời nhắn đi rồi 🍵'); return; }
    const r = await thank(o.session, emo, withText ? ta.value : '', o.myName);
    busy = false; send.disabled = only.disabled = false;
    if (r.err) { o.toast?.(`⚠️ ${r.err}`); return; }
    sent = true; ta.value = ''; cnt.textContent = `0/${MAX}`;
    res.hidden = false; res.textContent = '';
    if (r.local) { res.textContent = 'Thầy nhận lòng con. Đi bình an nhé 🍵'; o.say?.('🙏 Thầy nhận lòng con'); }
    else if (r.edit) { res.textContent = `Thầy đã sửa lời của con (còn ${r.left} lần hôm nay) 🍵`; o.say?.('Thầy đọc rồi, cảm ơn con 🍵'); }
    else { res.append('Thầy cảm ơn con. Con là người thứ ', E('b', '', String(r.people)), ` cảm ơn thầy đấy 🍵${r.n > 1 ? ` (lần thứ ${r.n} của con)` : ''}`); o.say?.(`🙏 Con là người thứ ${r.people} cảm ơn thầy đấy`); }
    o.sound?.play('stick');
    drawWall(peek()); drawMine(peek());
  }
  send.onclick = () => go(true); only.onclick = () => go(false);
  done.onclick = () => close(true);
  function close(thanked = sent) { box.remove(); o.onClose?.(thanked || sent); }
  return { close, el: box, get sent() { return sent; } };
}

export const CSS = `.thx-ov{position:absolute;inset:0;z-index:5;display:flex;gap:22px;align-items:stretch;justify-content:center;padding:62px 30px 24px;background:#07051acc;animation:den-fade .2s}
.thx-l{width:min(520px,44vw);align-self:flex-start;background:#fffaf0;color:#2e1065;border-radius:22px;padding:18px 20px;border:4px solid #fbbf24;box-shadow:0 20px 60px #000c;display:flex;flex-direction:column;gap:10px}
.thx-h{font-size:22px;font-weight:900;color:#b45309}.thx-sm{font-size:12px;font-weight:600;opacity:.72}.thx-sm.r{margin-left:auto}.thx-sm.c{text-align:center}
.thx-emo{display:flex;gap:8px}.thx-emo button{width:52px;height:52px;border-radius:14px;font-size:26px;background:#f5ead6;border:2px solid transparent;cursor:pointer;padding:0}.thx-emo button.on{background:#fde68a;border-color:#b45309}
.thx-ta{width:100%;box-sizing:border-box;border:2px solid #ddd6fe;border-radius:12px;padding:10px 12px;font:700 14px/1.4 Inter,system-ui,sans-serif;color:#1e1b4b;resize:none}.thx-cnt{text-align:right;font-size:11px;opacity:.55;margin-top:-6px}
.thx-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.thx-l button{font:900 14px Inter,system-ui,sans-serif;border-radius:12px;padding:8px 14px;border:2px solid #ddd6fe;background:#fff;color:#3b0764;cursor:pointer}.thx-l button.p{background:#7c3aed;border-color:#7c3aed;color:#fff}.thx-l button:disabled{opacity:.5}
.thx-l button.done{align-self:flex-end;background:#fef3c7;border-color:#fbbf24}
.thx-res{background:#fef3c7;border-radius:12px;padding:10px 12px;font-weight:800;font-size:14px;text-align:center}.thx-res b{font-size:18px}.thx-mine{background:#f5f3ff;border-radius:12px;padding:8px 12px;font-size:13px;font-weight:700;word-break:break-word}
.thx-r{width:min(620px,48vw);background:#1e1b4bee;border:2px solid #a78bfa;border-radius:22px;padding:14px 18px;color:#ede9fe;display:flex;flex-direction:column;min-height:0}
.thx-wh{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.thx-wh .t{font-size:20px;font-weight:900;color:#fde68a}.thx-wh .n{margin-left:auto;font-weight:900;font-size:14px}
.thx-ec{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.thx-ec span{background:#ffffff14;border-radius:10px;padding:3px 9px;font-size:13px;font-weight:800}
.thx-list{margin-top:10px;display:flex;flex-direction:column;gap:8px;overflow:auto;flex:1;min-height:0;padding-right:4px}
.thx-it{background:#ffffff10;border:1px solid #ffffff22;border-radius:14px;padding:9px 12px;display:flex;gap:10px;align-items:flex-start}.thx-it.mine{background:#fde68a22;border-color:#fde68a}.thx-it.hid{opacity:.6;border-style:dashed}
.thx-it .e{font-size:24px}.thx-it .b{flex:1;min-width:0}.thx-it .w{font-size:13px;font-weight:900;color:#e9d5ff}.thx-it .w .a{font-weight:600;opacity:.6}.thx-it .w .me{color:#fde68a}.thx-it .w .hd{color:#fca5a5}
.thx-it .tx{font-size:14px;font-weight:600;margin-top:2px;word-break:break-word;overflow-wrap:anywhere;white-space:pre-wrap;unicode-bidi:plaintext}
.thx-it .hide{background:#ffffff1a;border:1px solid #fff4;color:#fff;border-radius:9px;font:800 12px Inter,sans-serif;padding:4px 8px;cursor:pointer;white-space:nowrap}`;
