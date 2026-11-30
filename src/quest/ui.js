// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📋 Nhiệm vụ hằng ngày ở máy khách.
// Chunk lười, main.js nạp sau khi app yên (qua src/quest/dock.js). Nút "📋 Nhiệm vụ" (icon trên, chữ dưới, nhãn n/7) đầu cột nút cạnh phải + bảng nhỏ bên trái cột (phím Q). Mọi số do máy chủ tính
// - Worker pet GET /quest: bộ 7 việc hôm nay (src/quest/pick.js) + tiến độ việc W (D1). Đọc lúc mở app, mỗi 10 phút khi tab hiện, khi mở bảng.
// - Convex quest:mine: việc C đã xong. CHỈ khi mở app / mở bảng / sau khi bấm nhận (không subscribe), cache 60 s.
// - POST /quest/claim { day? }: Worker kiểm lại đủ 7/7 rồi mới cộng 200 🪷; bộ hôm qua nhận bù được tới 12:00 VN (w.prev). Quên bấm là mất (không tự cộng).: KHÔNG có thông báo nào về nhận thưởng
//   (bỏ nhắc 23:00 và toast "hôm qua đã hết hạn"); chỉ có nút "Nhận 200 🪷" bật khi đủ 7/7.
import { BY_ID, REWARD, COUNT, vnDayOf } from './pick.js';
import { injectCss } from '../css/inject.js';

const W_EVERY = 10 * 60_000, C_TTL = 60_000;
const WD = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
// "Đi tới →": bấm đúng nút có sẵn của app (main.js tự lo đường đi / chuyển khu). Không có nút thì hiện gợi ý.
const GO = { ring: '#meRing', splendor: '#meSplendor', co: '#meCoVua', gym: '#meGym', booth: '#meBooth', kara: '#meKara', pets: '#mePets', farm: '#zFarm', den: '#zDen', snake: '#meArcade', pool: '#mePool' };
const HINT = { chat: 'Nhấn Enter để mở khung chat, gõ một câu chào nhé 👋', hug: 'Bấm vào một đồng nghiệp đang online → 🤗 Ôm (người kia đồng ý là xong)' };

injectCss('quest', `
.qs-panel{position:fixed;right:88px;top:76px;z-index:45;width:360px;max-height:calc(100vh - 140px);overflow:auto;background:rgba(255,255,255,.97);color:#1f2937;border-radius:14px;padding:12px 14px;font:13px Inter,system-ui,sans-serif;box-shadow:0 10px 32px rgba(0,0,0,.28)}
.qs-panel h3{margin:0 22px 8px 0;font-size:15px}.qs-x{position:absolute;right:10px;top:8px;border:0;background:none;font-size:16px;cursor:pointer;color:#64748b}
.qs-row{display:flex;align-items:flex-start;gap:8px;padding:8px 0;border-top:1px solid #eef2f7}.qs-row .ic{font-size:20px;width:26px;text-align:center;flex:none;line-height:1.3}.qs-row .tx{flex:1;min-width:0}
.qs-row .hd{display:flex;align-items:center;gap:8px;min-height:26px}.qs-row .nm{flex:1;min-width:0;font-weight:700}.qs-row .sub{font-size:11px;color:#64748b}
.qs-row .how{font-size:12.5px;line-height:1.35;color:#334155;margin-top:1px;overflow-wrap:anywhere}.qs-row .how b{color:#0f172a}
.qs-row .pg{display:flex;align-items:center;gap:8px;margin-top:5px}.qs-row .bar{flex:1;height:6px;border-radius:3px;background:#e5e7eb;overflow:hidden}.qs-row .bar>i{display:block;height:100%;background:#60a5fa}.qs-row .cnt{font-size:11px;font-weight:700;color:#64748b;min-width:28px;text-align:right}
.qs-row .how.t{cursor:pointer}.qs-row .how i{font-style:normal;color:#94a3b8;margin-left:4px;font-size:11px}.qs-row .tip{display:none;margin-top:3px;font-size:11.5px;line-height:1.35;color:#475569;background:#f1f5f9;border-radius:6px;padding:4px 7px}.qs-row.tp .tip{display:block}
.qs-row.ok .bar>i{background:#22c55e}.qs-row.ok .how{color:#94a3b8}.qs-row.ok .how b{color:#64748b}.qs-row.ok .cnt{color:#16a34a}.qs-row .ck{color:#16a34a;font-size:18px;font-weight:800}.qs-go{border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:4px 8px;font-size:12px;cursor:pointer;white-space:nowrap;flex:none}
.qs-dock{position:sticky;bottom:-12px;margin:0 -14px -12px;padding:8px 14px 12px;background:rgba(255,255,255,.98);box-shadow:0 -6px 12px rgba(255,255,255,.9)}
.qs-claim{display:block;width:100%;padding:10px;border:0;border-radius:10px;font:700 14px Inter,system-ui,sans-serif;background:#e5e7eb;color:#64748b;cursor:default}
.qs-claim.on{background:linear-gradient(#fde047,#f59e0b);color:#422006;cursor:pointer;animation:qs-pulse 1.2s infinite}@keyframes qs-pulse{50%{transform:scale(1.03)}}
.qs-foot{margin-top:6px;font-size:11px;color:#94a3b8;text-align:center}.qs-tip{margin-top:6px;font-size:12px;color:#475569;background:#f1f5f9;border-radius:8px;padding:6px 8px}
.qs-toast{position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:80;background:#0f172a;color:#fff;border-radius:999px;padding:9px 16px;font:600 13px Inter,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.3);pointer-events:none}
@media (max-width:600px) and (orientation:portrait){.qs-panel{left:10px;right:10px;width:auto;top:68px;max-height:calc(100vh - 130px);max-height:calc(100dvh - 130px)}}
`);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// *chữ* trong câu hướng dẫn (pick.js `how`) = in đậm; escape trước nên không chèn được HTML.
const howHtml = (s) => esc(s).replace(/\*([^*]+)\*/g, '<b>$1</b>');

/**
 * opts: { session (getSession() của api.js), store (pet/store.js sharedStore), mount (cột nút phải .rdock của dock.js),
 *         onBalance(n) (số 🪷 Vườn Pet / bảng Công Đức khớp ngay), busy() (đang trong game: không mở bảng bằng phím Q), onOpen() (đóng bảng khác của cột nút) }
 */
export function mountQuest({ session, store, mount = document.body, onBalance = () => {}, busy = () => false, onOpen = () => {} }) {
  const chip = document.createElement('button');
  chip.id = 'meQuest'; chip.className = 'rd-btn'; chip.type = 'button'; chip.hidden = true; chip.title = 'Nhiệm vụ hôm nay (phím Q)';
  chip.innerHTML = '<i>📋</i><span>Nhiệm vụ</span><b class="rd-badge"></b>';
  const badge = chip.querySelector('.rd-badge');
  mount.prepend(chip);
  let panel = null, tips = new Set(), w = null, c = null, cAt = 0, busyClaim = false, lastDone = null, wTimer = 0, scroll = 0;
  let toastEl = null, toastT = 0;
  const toast = (msg, ms = 3500) => { toastEl?.remove(); toastEl = document.createElement('div'); toastEl.className = 'qs-toast'; toastEl.textContent = msg; document.body.appendChild(toastEl); clearTimeout(toastT); toastT = setTimeout(() => toastEl?.remove(), ms); };
  const today = () => vnDayOf(Date.now());

  // Ghép tiến độ W (Worker) + C (Convex) thành 7 dòng.
  function rows() {
    if (!w) return [];
    const cd = c && c.day === w.day ? new Set(c.done) : null;
    return w.list.map((r) => { const q = BY_ID.get(r.id), done = r.src === 'C' ? !!cd?.has(r.id) : !!r.done; return { ...r, q, done, have: r.src === 'C' ? (done ? 1 : 0) : r.have ?? 0 }; });
  }
  const nDone = () => rows().filter((r) => r.done).length;
  // Nhận bù hôm qua tới 12:00 VN (cách C): Worker trả w.prev khi còn hạn; đủ việc W hôm qua thì mới hỏi Convex phần C hôm qua.
  const prevW = () => !!w?.prev && !w.prev.claimed && w.prev.list.every((r) => r.src !== 'W' || r.done);
  const prevReady = () => prevW() && c?.prev?.day === w.prev.day && w.prev.list.every((r) => r.src !== 'C' || c.prev.done.includes(r.id)) && Date.now() < w.prev.until;

  // 📣 thông báo một lần (src/quest/notice.js) đi kèm /quest: ?nseen=<id đã xem> để Worker khỏi đọc thêm.
  async function loadW() {
    try {
      const { seenId, showNotice } = await import('./notice.js'), seen = seenId();
      const r = await store.call('GET', `/quest${seen ? `?nseen=${encodeURIComponent(seen)}` : ''}`); w = r;
      if (r?.notice) showNotice(r.notice, { busy, onBalance });
      return r;
    } catch { return null; }
  }
  async function loadC(force = false) {
    if (!session?.client || !session?.token) return null;
    if (!force && c && Date.now() - cAt < C_TTL && c.day === today()) return c;
    try { c = await session.client.query('quest:mine', { token: session.token, ...(prevW() ? { prev: true } : {}) }); cAt = Date.now(); } catch { /* Convex chưa có hàm (deploy lệch) / mất mạng: giữ bản cũ */ }
    return c;
  }
  async function refresh({ withC = false, forceC = false } = {}) {
    const day0 = w?.day;
    await loadW();
    if (!w) return;
    if (withC || forceC) await loadC(forceC || (prevW() && !c?.prev));
    if (day0 && day0 !== w.day) { lastDone = null; c = null; } // qua 00:00 khi đang mở app: bộ mới
    noteNew();
    render();
  }
  // Việc vừa xong (so với lần đọc trước, cùng ngày): 1 toast nhỏ "✓ <việc> · n/7". Lần đọc đầu không báo.
  function noteNew() {
    const done = new Set(rows().filter((r) => r.done).map((r) => r.id));
    if (lastDone && lastDone.day === w.day) { const fresh = [...done].filter((id) => !lastDone.ids.has(id)); if (fresh.length && !w.claimed) toast(`✓ ${BY_ID.get(fresh[fresh.length - 1]).name} · ${done.size}/${COUNT}`); } // chỉ dòng chữ, không nút (nhận trong bảng)
    lastDone = { day: w.day, ids: done };
  }
  function render() {
    chip.hidden = !w || (!w.eligible && !w.claimed);
    if (!w) return;
    const n = nDone();
    // Nhãn nhỏ trên nút chỉ hiển thị n/7 (✓ khi đã nhận hôm nay); bấm là mở bảng, nút Nhận nằm trong bảng.
    badge.textContent = w.claimed ? '✓' : `${n}/${COUNT}`; badge.classList.toggle('ok', !!w.claimed || n >= COUNT); chip.classList.toggle('on', !!panel);
    if (panel) renderPanel();
  }
  function renderPanel() {
    const rs = rows(), n = rs.filter((r) => r.done).length, d = new Date(`${w.day}T00:00:00Z`);
    const title = `Nhiệm vụ hôm nay · ${WD[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const list = rs.map((r) => {
      const have = Math.min(r.have, r.q.need), pct = Math.round((have / r.q.need) * 100), sub = r.sub ? `<div class="sub">thay cho ${esc(BY_ID.get(r.sub).name)} (bạn chưa có ruộng)</div>` : '';
      const right = r.done ? '<span class="ck">✓</span>' : `<button class="qs-go" data-go="${r.q.go}">Đi tới →</button>`;
      const tp = r.q.tip ? tips.has(r.q.id) : false;
      return `<div class="qs-row${r.done ? ' ok' : ''}${tp ? ' tp' : ''}"><span class="ic">${r.q.icon}</span><div class="tx"><div class="hd"><span class="nm">${esc(r.q.name)}</span>${right}</div>${sub}<div class="how${r.q.tip ? ' t' : ''}"${r.q.tip ? ` data-tip="${r.q.id}" title="${esc(r.q.tip)}"` : ''}>${howHtml(r.q.how)}${r.q.tip ? '<i>ⓘ</i>' : ''}</div>${r.q.tip ? `<div class="tip">${esc(r.q.tip)}</div>` : ''}<div class="pg"><div class="bar"><i style="width:${pct}%"></i></div><span class="cnt">${have}/${r.q.need}</span></div></div></div>`;
    }).join('');
    const btn = w.claimed ? '<button class="qs-claim" disabled>Đã nhận hôm nay ✓</button>'
      : n >= COUNT ? `<button class="qs-claim on" data-claim>Nhận ${REWARD} 🪷</button>` : `<button class="qs-claim" disabled>Còn ${COUNT - n} việc nữa</button>`;
    const prevBtn = prevReady() ? `<button class="qs-claim on" data-claim-prev style="margin-bottom:6px">Nhận ${REWARD} 🪷 của hôm qua (tới 12:00)</button>` : '';
    const tip = rs.some((r) => r.sub) ? '<div class="qs-tip">🏡 Nhận ruộng ở Nông Trại để mở thêm việc</div>' : '';
    panel.innerHTML = `<button class="qs-x" data-x title="Đóng (Q)">✕</button><h3>${title}</h3>${list}${tip}<div class="qs-dock">${prevBtn}${btn}<div class="qs-foot">Xong đủ ${COUNT} việc nhận ${REWARD} 🪷 · quên bấm là mất · làm mới lúc 00:00</div></div>`;
    panel.scrollTop = scroll;
  }
  function open() {
    if (panel) return;
    onOpen();
    panel = document.createElement('div'); panel.className = 'qs-panel';
    panel.addEventListener('scroll', () => { scroll = panel.scrollTop; });
    panel.addEventListener('click', onPanelClick);
    document.body.appendChild(panel);
    render();
    refresh({ withC: true });
  }
  function close() { panel?.remove(); panel = null; chip.classList.remove('on'); }
  const toggle = () => (panel ? close() : open());
  chip.addEventListener('click', toggle);

  function onPanelClick(e) {
    const h = e.target.closest('[data-tip]'); // chạm vào câu hướng dẫn: mở / đóng chú thích chi tiết của việc đó
    if (h) { const id = Number(h.dataset.tip); if (!tips.delete(id)) tips.add(id); renderPanel(); return; }
    const t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-x')) { close(); return; }
    if (t.hasAttribute('data-claim')) { claim(); return; }
    if (t.hasAttribute('data-claim-prev')) { claim(w.prev.day); return; }
    const go = t.getAttribute('data-go');
    if (go) {
      close();
      const b = GO[go] && document.querySelector(GO[go]);
      if (b) b.click(); else toast(HINT[go] || 'Tới khu đó làm nhiệm vụ nhé', 5000);
    }
  }
  async function claim(day = null) {
    if (busyClaim) return; busyClaim = true;
    try {
      const r = await store.call('POST', '/quest/claim', day ? { day } : {});
      if (Number.isFinite(r.balance)) onBalance(r.balance);
      toast(`🏆 Xong ${COUNT}/${COUNT} nhiệm vụ ${day ? 'hôm qua' : 'hôm nay'} · +${r.amount} 🪷`, 5000);
      confetti();
      if (day) w = { ...w, prev: { ...w.prev, claimed: true } }; else w = { ...w, claimed: true };
    } catch (e) {
      if (e.code === 'chua-du') toast('Còn việc chưa xong, xem lại bảng nhé');
      else if (e.code === 'da-nhan') toast('Hôm nay bạn đã nhận rồi');
      else if (e.code === 'het-han') toast('Đã quá 12:00, phần thưởng hôm qua hết hạn');
      else if (e.code === 'chua-mo') toast('Nhận nuôi pet hoặc nhận ruộng để nhận thưởng nhiệm vụ nhé');
      else if (e.code === 'convex' || e.status >= 500) toast('Máy chủ đang bận, thử lại sau ít phút');
      else toast('Chưa nhận được, thử lại sau nhé');
    } finally { busyClaim = false; }
    await refresh({ forceC: true });
  }
  function confetti() {
    const box = document.createElement('div'); box.className = 'confetti';
    for (let i = 0; i < 18; i++) { const k = document.createElement('i'); k.style.cssText = `left:${10 + Math.random() * 80}%;background:${['#fb923c', '#facc15', '#4ade80', '#60a5fa', '#f472b6'][i % 5]};animation-delay:${Math.random() * 0.4}s;--r:${Math.round(Math.random() * 720 - 360)}deg`; box.appendChild(k); }
    document.body.appendChild(box); setTimeout(() => box.remove(), 2600);
  }

  // Phím Q: mở / đóng bảng (không khi đang gõ chữ hay đang trong game).
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyQ' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || chip.hidden) return;
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (!panel && busy()) return;
    toggle();
  });

  // Nhịp: W mỗi 10 phút khi tab hiện; qua 00:00 (giờ VN) thì đọc lại bộ mới. Không có nhắc / thông báo nhận thưởng.
  const schedule = () => { clearTimeout(wTimer); wTimer = setTimeout(tick, W_EVERY); };
  async function tick() { if (!document.hidden) await refresh(); schedule(); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && w && w.day !== today()) refresh({ withC: true }); });
  setInterval(() => { if (w && w.day !== today() && !document.hidden) refresh({ withC: true }); }, 60_000);

  refresh({ withC: true }).then(schedule);
  return { open, close, refresh, get data() { return w; } };
}
