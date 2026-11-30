// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bảng ít mở của Vườn Pet (ví, bảng vườn 2 tab, Pet đợi chủ, đổi tên, đổi pet; Lao công ở cửa sổ 🏆 src/xephang.js): tách khỏi chunk garden (phương án c), garden.js nạp lười
// lần đầu mở một bảng. c: ngữ cảnh từ garden.js; data / panel / modal đọc qua getter vì garden.js gán lại.
import { fireBadge } from '../titleFire.js';
import { KIND_LABEL } from './ledger-labels.js';

export function makePanels(c) {
  const { mount, closePanel, store, toast, ERR, CURRENCY, PLOTS, num, esc, me, myPet, breedName, SP_OF, gardenNums, serverNow, refresh, feed, openAdopt, petPos, host } = c;
  const stopKeys = (inp) => { inp.addEventListener('keydown', (e) => e.stopPropagation()); inp.addEventListener('keyup', (e) => e.stopPropagation()); };
  const dmy = (ms) => { const d = new Date(ms), p2 = (n) => String(n).padStart(2, '0'); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}${d.getHours() || d.getMinutes() ? ` ${p2(d.getHours())}:${p2(d.getMinutes())}` : ''}`; }; // dd/mm [HH:mm]
  // KIND_LABEL: src/pet/ledger-labels.js (dùng chung với bảng 🪷 Công Đức ở cột nút phải, src/quest/dock.js)
  async function openWallet() {
    if (!store.on) return toast(ERR.off);
    mount(`<h3>${CURRENCY.icon} ${CURRENCY.name}: ${num(me()?.balance ?? 0)}</h3><div class="sub">Sổ giao dịch gần đây</div><div class="pg-rows">Đang tải…</div><button class="pg-back pg-more" hidden>Xem thêm</button>`);
    const box = c.panel.querySelector('.pg-rows'), more = c.panel.querySelector('.pg-more'), pn = c.panel;
    let before = 0, first = true;
    const load = async () => {
      try {
        const r = await store.wallet(before || undefined);
        if (c.panel !== pn) return;
        if (first) box.innerHTML = ''; first = false;
        box.insertAdjacentHTML('beforeend', r.rows.map((x) => `<div class="pg-led"><span>${esc(((x.kind === 'title' || x.kind === 'week') && x.note) || KIND_LABEL[x.kind] || x.kind)}<small>${dmy(x.at)}</small></span><b class="${x.amount < 0 ? 'neg' : 'pos'}">${x.amount > 0 ? '+' : ''}${num(x.amount)}</b></div>`).join(''));
        if (!r.rows.length && !before) box.textContent = 'Chưa có giao dịch nào. Cho bé ăn để nhận Công Đức đầu tiên nhé.';
        if (r.rows.length === 30) { before = r.rows[29].id; more.hidden = false; } else more.hidden = true;
      } catch (e) { if (c.panel === pn) box.textContent = ERR[e.code] || 'Không tải được sổ'; }
    };
    more.onclick = load; load();
  }
  const champTail = (t) => (t.n ? ` (hôm qua dọn ${t.n} đống${t.days >= 2 ? ` · ${t.days} ngày liên tiếp` : ''})` : '');
  const dayLeft = () => { const left = 86_400_000 - ((serverNow() + 7 * 3_600_000) % 86_400_000); return [Math.floor(left / 3_600_000), Math.floor((left % 3_600_000) / 60_000)]; }; // tới 00:00 giờ VN (chốt Chiến thần dọn phân)
  const TITLE = `<div style="margin-bottom:3px">${fireBadge(15)}</div>hôm nay`; // thiết kế 6.7: huy hiệu 💩 15 px ở tab Lao công // BA: danh hiệu "Chiến thần dọn phân" của hôm nay = người dọn nhiều nhất hôm qua
  // Thẻ "🧹 Lao công" dời sang cửa sổ 🏆 Xếp hạng chung ("dồn về 1 nơi"; src/xephang.js mục Lao công / Danh hiệu ngày): Bảng vườn còn 2 tab + nút "🏆 Lao công".
  const BTABS = [['today', '🌿 Vườn hôm nay'], ['wait', '🏷️ Pet đợi chủ']];
  const btabs = (on) => { const n = gardenNums(), dot = { today: n.free > 0 && !myPet() && store.on, wait: n.waiting > 0 }; return `<div class="pg-tabs pg-bt">${BTABS.map(([k, lb]) => `<button data-bt="${k}" class="${k === on ? 'on' : ''}">${lb}${dot[k] ? `<i class="pg-dot${k === 'wait' ? ' pink' : ''}"></i>` : ''}</button>`).join('')}<button data-rank title="Mở cửa sổ 🏆 Xếp hạng ở mục Lao công">🏆 Lao công</button></div>`; };
  const wireTabs = (pn) => (pn.classList.add('pg-mid'), pn).addEventListener('click', (e) => {
    if (e.target.closest('[data-rank]')) { closePanel(); import('../xephang.js').then((m) => m.openRank('laocong')).catch(() => toast(ERR.net)); return; }
    const b = e.target.closest('[data-bt]'); if (b && !b.classList.contains('on')) openGarden(b.dataset.bt);
  });
  function openGarden(tab = 'today') {
    if (c.modal) return; // trong màn Đồng hành không bấm được
    if (tab === 'lc') { closePanel(); import('../xephang.js').then((m) => m.openRank('laocong')).catch(() => toast(ERR.net)); return; } // lối cũ: mở cửa sổ 🏆 mục Lao công
    if (tab === 'wait') return openBoard();
    if (!store.on) return toast(ERR.off);
    if (!c.data) { refresh(true).then(() => c.data && openGarden()); return toast('Đang tải vườn…'); }
    const n = gardenNums(), mp = myPet(), t = c.data.titles?.cleaner, [hh, mm] = dayLeft(), mine = t && t.name === me()?.name;
    mount(`<h3>📋 Bảng vườn</h3>${btabs('today')}<div class="pg-bv"><div><b>${n.free}<small>/${PLOTS}</small></b><span>chỗ nhận pet</span></div><div><b>${n.cared}</b><span>bé được chăm</span></div><div><b>${n.poop}</b><span>cục ngoài sân</span></div></div>`
      + (n.free && !mp ? '<button class="pg-go" data-adopt>🐾 Nhận nuôi</button>' : !n.free ? '<div class="sub">🔒 Kín chỗ · xem tab Pet đợi chủ</div>' : '')
      + `<div class="sub">${TITLE}: ${t ? `<b>${esc(t.name)}</b>${champTail(t)}` : 'chưa ai'} · chốt mới sau ${hh} giờ ${mm} phút${mine ? ' · đó là bạn 🎉' : ''}</div>`
      + '<div class="sub" style="opacity:.7">Phân mỗi giờ một cục giờ làm, ai cũng dọn được</div>');
    wireTabs(c.panel); c.panel.addEventListener('click', (e) => { if (e.target.closest('[data-adopt]')) openAdopt(); });
  }
  function openBoard(forceFull = false) { // forceFull: Worker báo hết ô dù chưa đủ 20 pet (ô còn giữ cho chủ cũ)
    if (!store.on) return toast(ERR.off);
    if (!c.data) { refresh(true).then(() => c.data && openBoard(forceFull)); return toast('Đang tải vườn…'); }
    const m = me(), mp = myPet(), full = forceFull || (c.data.pets || []).length >= PLOTS, list = (c.data.pets || []).filter((x) => x.board).sort((a, b) => (b.boardAt || 0) - (a.boardAt || 0));
    const now = serverNow(), q = c.data.queue || {};
    const cardFor = (pd) => {
      let btn;
      if (pd.mine) btn = '<button data-act="back">💛 Đón về</button>';
      else if (mp) btn = '<button disabled title="Mỗi người chỉ nuôi một bé">Bạn đang nuôi một bé</button>';
      else if (m && m.swapAfter > now) btn = `<button disabled>Chờ tới ${dmy(m.swapAfter)}</button>`;
      else if (!pd.open) btn = `<button disabled title="Chủ cũ có 3 ngày làm việc để đón về">Mở nhận ${dmy(pd.prioUntil)}</button>`;
      else if (pd.offerHolder === 'other') btn = '<button disabled title="Đang giữ lượt cho người xếp hàng trước">Đang giữ lượt</button>';
      else btn = '<button data-act="adopt">💛 Nhận nuôi</button>';
      return `<div class="pg-bd" data-id="${esc(pd.id)}"><span class="ic">${SP_OF(pd)?.icon || '🐾'}</span><span class="nm"><b>${esc(pd.name)}</b> <small>${esc(breedName(pd))} · Cấp ${pd.level} · ${pd.fast ? 'chưa từng được chăm · mở nhận ngay' : `bị bỏ ${pd.k} ngày làm việc`}</small></span>${btn}</div>`;
    };
    const queueHtml = (full || q.pos) && !mp ? `<div class="sub">${q.pos ? '' : 'Vườn đã đủ 20 bé. '}${q.pos ? `Bạn đang ở hàng chờ, vị trí #${q.pos}.` : 'Vào hàng chờ để được nhận khi có bé mở nhận.'}</div><button class="pg-back" data-act="queue">${q.pos ? 'Rời hàng chờ' : `Vào hàng chờ${q.size ? ` (đang có ${q.size} người)` : ''}`}</button>` : '';
    mount(`<h3>📋 Bảng vườn</h3>${btabs('wait')}<div class="sub">${list.length ? 'Các bé bị bỏ quá 5 ngày làm việc, hoặc chưa được chăm lần nào trong 24 giờ làm việc đầu, đang tìm nhà.' : 'Không bé nào đợi chủ 💛'}</div>${queueHtml}<div class="pg-rows">${list.slice(0, 6).map(cardFor).join('')}</div>${list.length > 6 ? `<div class="sub">…và ${list.length - 6} bé nữa</div>` : ''}<div class="pg-err"></div>`);
    const pn = c.panel, err = pn.querySelector('.pg-err'); wireTabs(pn);
    pn.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      b.disabled = true; err.textContent = '';
      try {
        if (b.dataset.act === 'queue') { await store.queue(!q.pos); await refresh(true); if (c.panel === pn) openBoard(); return; }
        const id = b.closest('[data-id]').dataset.id;
        if (b.dataset.act === 'back') { feed(); await store.flush(); closePanel(); toast('Chào mừng bé về nhà 💛'); return; }
        await store.adoptBoard(id); await refresh(true); closePanel();
        const np = myPet(); if (np) { toast(`${np.name} đã về với bạn 💛`); host.focusOn(petPos(np.plot), 2.4); openRename(true); }
      } catch (e2) { b.disabled = false; err.textContent = ERR[e2.code] || 'Chưa nhận được, thử lại nhé'; refresh(true); }
    });
  }
  function openRename(adopted = false) {
    const p = myPet(); if (!p) return;
    mount(`<h3>${adopted ? 'Đặt tên lại cho bé?' : 'Đổi tên cho bé'}</h3><div class="sub">${adopted ? 'Miễn phí 1 lần cho chủ mới.' : 'Lần đầu miễn phí, từ lần sau 100 ' + CURRENCY.icon + '.'}</div><input maxlength="20" value="${esc(p.name)}"><div class="pg-err"></div><button class="pg-back" data-no>Giữ nguyên</button><button class="pg-go">Đổi tên</button>`);
    const pn = c.panel, inp = pn.querySelector('input'), err = pn.querySelector('.pg-err'); stopKeys(inp); inp.select();
    pn.addEventListener('click', async (e) => {
      if (e.target.closest('[data-no]')) return closePanel();
      if (!e.target.closest('.pg-go')) return;
      const name = inp.value.replace(/\s+/g, ' ').trim();
      if (!name || [...name].length > 20) { err.textContent = ERR.name; return; }
      if (name === p.name) return closePanel();
      try { const r = await store.rename(name); closePanel(); await refresh(true); toast(r.cost ? `Đã đổi tên (−${r.cost} ${CURRENCY.icon})` : 'Đã đổi tên'); }
      catch (e2) { err.textContent = ERR[e2.code] || 'Chưa đổi được'; }
    });
  }
  function openSwap() {
    const p = myPet(), m = me(); if (!p || !m) return;
    if (m.swapAfter > serverNow()) return toast(`Đổi pet bị khoá tới ${dmy(m.swapAfter)}`);
    mount(`<h3>🔄 Đổi pet</h3><div class="sub">Đổi pet sẽ nuôi lại từ đầu.</div><button class="pg-back" data-no>Thôi</button><button class="pg-go">Tiếp tục</button>`);
    c.panel.addEventListener('click', (e) => {
      if (e.target.closest('[data-no]')) return closePanel();
      if (!e.target.closest('.pg-go')) return;
      mount(`<h3>Chắc chắn?</h3><div class="sub">${esc(p.name)} sẽ thành huy hiệu kỷ niệm "🏅 Từng nuôi ${esc(p.name)}, cấp ${p.level}". Sau khi đổi, 7 ngày nữa mới đổi tiếp được.</div><button class="pg-back" data-no>Thôi</button><button class="pg-go">Chắc chắn</button>`);
      c.panel.addEventListener('click', (e2) => { if (e2.target.closest('[data-no]')) closePanel(); else if (e2.target.closest('.pg-go')) openAdopt('swap'); });
    });
  }
  return { openWallet, openGarden, openBoard, openRename, openSwap };
}
