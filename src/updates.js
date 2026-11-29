// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bảng cập nhật (📢, thiết kế: team vừa làm gì mới. Đọc file tĩnh /updates.json (BA soạn
// build chép nguyên vào dist, không hash; BA sửa nội dung không đụng code), "đã xem" lưu localStorage theo id mục, 0 Convex / 0 relay.
// Chunk riêng, main.js nạp 5 s sau khi app yên. Hai lối vào: nút topbar và bảng tin bần ở Café (main.js dựng, ở đây bật tờ "MỚI").
// Chưa có khoá (người mới / máy mới) thì mọi mục là chưa xem. Mở bảng là đánh dấu đã xem hết; pill "Chưa xem" giữ sáng suốt lần mở đó.
// Toast nhắc một lần mỗi đợt (khoá = id mới nhất), không tự mở bảng, không nhắc khi đang trong game.
import { injectCss } from './css/inject.js';
import CSS_UPDATES from './css/updates.css.js';
injectCss('updates', CSS_UPDATES); // CSS riêng (tách khỏi styles.css 29/10), chèn lúc module nạp
const KEY = 'office-garden-updates-seen', TOAST_KEY = 'office-garden-updates-toast', SEEN_CAP = 300, MAX_ITEMS = 12;
const TAGS = { new: ['Mới', '#4ade80'], improve: ['Cải tiến', '#60a5fa'], fix: ['Sửa lỗi', '#fb923c'] };
// 3 tab (chủ sản phẩm chốt qua Aha, thiết kế vòng 2): kind của BA, thiếu thì suy từ tag (new → Mới phát hành; improve / fix → Cải tiến; soon → Sắp tới).
const TABS = [['new', 'Mới phát hành', 'Chưa có gì ở đây 🍃'], ['improve', 'Cải tiến', 'Chưa có gì ở đây 🍃'], ['soon', 'Sắp tới', 'Team đang nghĩ… 🤔']]; // không emoji: 3 tab vừa một dòng trong 400 px (thiết kế)
const kindOf = (it) => (['new', 'improve', 'soon'].includes(it.kind) ? it.kind : it.soon || it.tag === 'soon' ? 'soon' : it.tag === 'improve' || it.tag === 'fix' ? 'improve' : 'new');
const ZONE_ICON = { 'Vườn Pet': '🐾', 'Võ đài': '🥊', 'Rắn': '🐍', 'Photobooth': '📸', 'Văn phòng': '🏢' };
// "Đi xem →": id nút menu (mục có `go` thì dùng, không thì theo khu); chạy đúng onclick nút đó, không tự viết đường đi.
const ZONE_GO = { 'Vườn Pet': ['mePets', '🐾 Tới Vườn Pet'], 'Võ đài': ['meRing', '🥊 Lên võ đài'], 'Photobooth': ['meBooth', '📸 Tới Photobooth'], 'Rắn': ['meArcade', '🐍 Tới máy Rắn'] };

const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* chế độ riêng tư: bỏ qua */ } } };
const readSeen = () => { try { return new Set(JSON.parse(ls.get(KEY) || '[]')); } catch { return new Set(); } };
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtDay = (d) => { const [y, m, dd] = String(d).split('-'); return dd && m ? `${+dd}/${+m}${y && +y !== new Date().getFullYear() ? `/${y}` : ''}` : esc(d); };
// body nhiều dòng (tách \n, mỗi dòng mở đầu bằng emoji) thành danh sách; một dòng thì đoạn văn.
const body = (b) => { const ls2 = String(b ?? '').split('\n').map((l) => l.trim()).filter(Boolean); return ls2.length > 1 ? `<ul>${ls2.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ls2.length ? `<p>${esc(ls2[0])}</p>` : ''; };
const goOf = (it) => (it.go ? [String(it.go), ZONE_GO[it.area]?.[1] || 'Đi xem'] : ZONE_GO[it.area]) || null;

/** opts: { button, board?: { setFresh(on) }, busy(): đang trong game / màn Đồng hành, onOpen(): đóng #detail } */
export function createUpdates({ button, board, busy = () => false, onOpen = () => {} }) {
  let items = [], seen = readSeen(), panel = null, tab = 'new', loading = null;
  const isNew = (it) => !seen.has(it.id);
  const unseen = () => items.filter(isNew).length;

  function badge() {
    const n = unseen();
    let dot = button.querySelector('.upddot');
    if (n && !dot) { dot = document.createElement('span'); dot.className = 'upddot'; button.appendChild(dot); }
    if (dot) { dot.hidden = !n; dot.textContent = n > 9 ? '9+' : String(n); }
    button.title = n ? `Team vừa cập nhật: ${n} bản mới` : 'Team vừa cập nhật gì';
    board?.setFresh(n > 0);
  }

  async function load() {
    loading ||= fetch('updates.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : { items: [] })).then((d) => {
      items = (Array.isArray(d?.items) ? d.items : []).filter((it) => it && it.id && it.title).sort((a, b) => String(b.date).localeCompare(String(a.date))).filter((it, i, a) => a.filter((x) => kindOf(x) === kindOf(it)).indexOf(it) < MAX_ITEMS); // ≤ 12 mục mỗi tab
      badge();
    }).catch(() => {}).finally(() => { loading = null; });
    return loading;
  }

  function render() {
    const list = items.filter((it) => kindOf(it) === tab), soon = tab === 'soon', TB = TABS.find((x) => x[0] === tab);
    const cnt = (k) => items.filter((it) => kindOf(it) === k && it._new).length;
    panel.innerHTML = `<div class="upd-head"><div><b>📢 Bảng cập nhật</b><small>Team vừa làm gì mới${items[0] ? ` · bản gần nhất ${fmtDay(items.find((it) => kindOf(it) !== 'soon')?.date || items[0].date)}` : ''}</small></div><button class="upd-x" title="Đóng (Esc)">✕</button></div>
      <div class="upd-tabs">${TABS.map(([k, lb]) => `<button class="upd-tab${k === tab ? ' on' : ''}" data-k="${k}">${lb}${cnt(k) ? `<i>${cnt(k)}</i>` : ''}</button>`).join('')}</div>
      <div class="upd-list">${soon && list.length ? '<p class="upd-soonnote">Team đang làm, chưa bấm được đâu nhé 🙂</p>' : ''}${list.length ? list.map((it, i) => { const tg = TAGS[it.tag], go = !soon && goOf(it); return `<article class="upd-card${it._new && !soon ? ' fresh' : ''}${soon ? ' soon' : ''}">
        ${it.img ? `<div class="upd-img"><img src="${esc(it.img)}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.remove()"></div>` : ''}
        <div class="upd-meta"><span class="upd-ic">${esc(it.icon || ZONE_ICON[it.area] || '✨')}</span>${it.area ? `<span>${esc(it.area)}</span>` : ''}${soon ? '<span class="upd-tag" style="--c:#94a3b8">⏳ Sắp tới</span>' : tg ? `<span class="upd-tag" style="--c:${tg[1]}">${tg[0]}</span>` : ''}${it._new && !soon ? '<span class="upd-unseen">Chưa xem</span>' : ''}<span class="upd-day">${soon ? esc(it.eta || '') : fmtDay(it.date)}</span></div>
        <h4>${esc(it.title)}</h4>${body(it.body)}${go && document.getElementById(go[0]) ? `<button class="upd-go" data-i="${i}">${esc(go[1])} →</button>` : ''}</article>`; }).join('')
        + (soon ? '' : '<p class="upd-end">Bạn đã xem hết rồi 💛 · góp ý thì nhắn SangLN</p>') : `<p class="upd-empty">${TB[2]}</p>`}</div>`;
    panel.querySelector('.upd-x').onclick = close;
    panel.querySelectorAll('.upd-tab').forEach((b) => { b.onclick = () => { tab = b.dataset.k; render(); }; });
    panel.querySelectorAll('.upd-go').forEach((b) => { b.onclick = () => { const go = goOf(list[+b.dataset.i]); close(); document.getElementById(go[0])?.click(); }; });
  }

  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const onDown = (e) => { if (panel && !panel.contains(e.target) && !button.contains(e.target)) close(); };
  function close() {
    if (!panel) return;
    panel.remove(); panel = null;
    removeEventListener('keydown', onKey, true); removeEventListener('pointerdown', onDown, true);
  }
  async function open() {
    if (panel) { close(); return; }
    onOpen(); document.querySelector('.upd-toast')?.remove();
    panel = document.createElement('div'); panel.className = 'upd-panel panel'; panel.innerHTML = '<p class="upd-empty">Đang tải…</p>';
    document.body.appendChild(panel);
    addEventListener('keydown', onKey, true); addEventListener('pointerdown', onDown, true);
    await load(); if (!panel) return;
    items.forEach((it) => { it._new = isNew(it); seen.add(it.id); }); // tính "Chưa xem" trước khi ghi, giữ sáng suốt lần mở này
    tab = TABS.map((x) => x[0]).find((k) => items.some((it) => kindOf(it) === k && it._new)) || 'new'; // tab có mục chưa xem, ưu tiên Mới → Cải tiến → Sắp tới
    ls.set(KEY, JSON.stringify([...seen].slice(-SEEN_CAP))); badge(); render();
  }
  function toastOnce() { // một lần mỗi đợt: khoá = id mới nhất; đang trong game thì để lần sau
    const n = unseen(), top = items[0]?.id;
    if (!n || !top || ls.get(TOAST_KEY) === top || busy() || panel) return;
    ls.set(TOAST_KEY, top);
    const t = document.createElement('button'); t.className = 'upd-toast'; t.textContent = `📢 Team có ${n} cập nhật mới · bấm để đọc`;
    t.onclick = () => { t.remove(); open(); }; document.body.appendChild(t); setTimeout(() => t.remove(), 10_000);
  }

  load().then(() => setTimeout(toastOnce, 4000)); // thiết kế: đợi camera bay vào xong mới nhắc (≈ 4 s sau khi app yên), giữ 10 s
  return { open, close, refresh: load, get title() { const n = unseen(); return `📢 Bảng cập nhật · ${n ? `${n} bản mới` : 'bấm để đọc'}`; } };
}
