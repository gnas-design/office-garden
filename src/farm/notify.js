// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌾 Thông báo cho chủ ruộng khi được giúp (. Chunk nhỏ, không three.js.
// Dữ liệu: hộp thư trong GET /farm/me (Worker pet), KHÔNG relay. Chủ đang mở app: toast góc phải dưới (≤ 3 thẻ, thẻ mới ở dưới, tự tắt 5 s, thanh đếm ngược,
// không nút; bấm thẻ ⇒ camera bay tới ruộng mình) + chấm đỏ có số trên nút khu 🌾 Nông Trại tới khi chủ vào khu. Chủ không mở app: tin cũ (lần đọc đầu
// tiên sau khi mở app) KHÔNG toast, chỉ cộng chấm đỏ; vào Nông Trại thì gộp vào thẻ "☀️ Trong lúc bạn vắng" như cũ (src/farm/index.js).
// Nhịp đọc: lần đầu sau 20 s, rồi ≤ 1 lần / 3 phút khi tab hiện và có thao tác trong 3 phút; không có ruộng thì dừng; đang đứng trong Nông Trại thì
// chunk farm tự đọc /farm/me và gọi feed() (không đọc thêm). Mốc "đã thấy" lưu localStorage theo email.
import { sharedStore } from '../pet/store.js';
import * as F from './rules.js';

const QS = /^(localhost|127\.)/.test(location.hostname) ? Number(new URLSearchParams(location.search).get('farmnote')) : 0; // chỉ localhost: ?farmnote=<giây> rút nhịp đọc để kiểm
const POLL_MS = QS > 0 ? QS * 1000 : 3 * 60_000, IDLE_MS = 3 * 60_000, SHOW_MS = 5000, MAX = 3;
const css = document.createElement('style');
css.textContent = `
.ntn-wrap{position:fixed;right:76px;bottom:92px;z-index:58;display:flex;flex-direction:column;gap:10px;width:370px;pointer-events:none;font-family:"Baloo 2",Inter,system-ui,sans-serif}
.ntn{position:relative;pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:12px;background:#fff7e6;border:3px solid #8a5a2b;border-radius:18px;box-shadow:0 6px 0 #8a5a2b,0 12px 26px rgba(0,0,0,.2);padding:10px 14px 12px 10px;overflow:hidden;animation:ntnIn .25s ease-out}
.ntn em{font-style:normal;flex:none;width:46px;height:46px;border-radius:50%;border:2.5px solid #8a5a2b;display:flex;align-items:center;justify-content:center;font-size:23px;padding-top:2px}
.ntn.pick em{background:#ffe9a8}.ntn.water em{background:#d6efff}.ntn.clean em{background:#f3e3cc}
.ntn b{display:block;white-space:nowrap;font-size:14px;font-weight:800;color:#4a2e1a;line-height:1.2}.ntn b .m{font-family:Inter,system-ui,sans-serif;font-weight:800} /* dấu trừ: Baloo 2 vẽ '−' giống dấu chấm */
.ntn small{font-size:12px;font-weight:600;color:#7a5536}
.ntn i{position:absolute;left:0;bottom:0;height:5px;width:100%;transform-origin:left;animation:ntnBar 5s linear forwards}
.ntn.pick i{background:#f0a800}.ntn.water i{background:#3b9be8}.ntn.clean i{background:#c9853f}
.ntn:hover{transform:translateY(-2px)}
@keyframes ntnIn{from{opacity:0;transform:translateX(30px)}}@keyframes ntnBar{to{transform:scaleX(0)}}
#zFarm{position:relative}#zFarm .ntn-dot{position:absolute;top:-7px;right:-7px;min-width:20px;height:20px;border-radius:10px;background:#e8453f;color:#fff;border:2px solid #fff;font:800 11px/16px Inter,system-ui,sans-serif;text-align:center;padding:0 4px;box-shadow:0 2px 4px rgba(0,0,0,.35)}
`;
document.head.appendChild(css);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const noteText = (m) => (m.kind === 'merit' ? ['🌟', `${m.from_name} hái trộm Cây Công Đức của bạn · bạn còn +${Number(m.n || 0).toLocaleString('vi-VN')} 🪷`] : m.kind === 'pick' ? ['🧺', m.q != null ? `${m.from_name} ${F.stealText(F.pickAdd(F.pickEvent(), m))} · bạn +${m.pts} điểm` : `${m.from_name} thu hoạch hộ 1 ${F.CROPS[m.crop]?.emoji || ''} · bạn +${m.pts} điểm`] // hái trộm nông sản thật (dòng cũ q null in kiểu cũ); 'merit' = Cây Công Đức
  : m.kind === 'water' ? ['💧', `${m.from_name} tưới giùm ${m.n} luống của bạn`] : m.kind === 'bug' ? ['🐛', `${m.from_name} bắt sâu giùm ${m.n} luống của bạn${m.crop === 'cd' ? ' (có Cây Công Đức)' : ''}`] : ['🧹', `${m.from_name} dọn giùm 1 luống hư${m.n ? ' · −1 🪷' : ''}`]);
const ago = (at) => { const m = Math.round((Date.now() - at) / 60_000); return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : `${Math.floor(m / 60)} giờ trước`; };

/** opts: { session, email, button: () => Element (nút 🌾 Nông Trại), inFarm: () => bool, idleMs: () => ms, goMine: () => void } */
export function mountFarmNotify(opts) {
  const store = sharedStore(opts.session), key = `farm-note-at:${opts.email || ''}`;
  const ls = { get: () => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } }, set: (v) => { try { localStorage.setItem(key, String(v)); } catch { /* ẩn danh */ } } };
  let seenAt = ls.get(), lastAt = 0, first = true, unread = 0, stopped = false, timer = 0, busy = false;
  const wrap = document.createElement('div'); wrap.className = 'ntn-wrap'; document.body.appendChild(wrap);
  function dot() {
    const b = opts.button?.(); if (!b) return;
    let d = b.querySelector('.ntn-dot');
    if (!unread) { d?.remove(); return; }
    if (!d) { d = document.createElement('span'); d.className = 'ntn-dot'; b.appendChild(d); }
    d.textContent = unread > 9 ? '9+' : String(unread);
  }
  function toast(m) {
    const [ic, txt] = noteText(m), e = document.createElement('div');
    e.className = `ntn ${m.kind}`; e.innerHTML = `<em>${ic}</em><div><b>${esc(txt).replace(/−(\d+)/g, '<span class="m">−$1</span>')}</b><small>${ago(m.at)}</small></div><i></i>`;
    e.onclick = () => { e.remove(); opts.goMine?.(); };
    wrap.appendChild(e); while (wrap.children.length > MAX) wrap.firstElementChild.remove(); // thẻ mới ở dưới, tối đa 3
    setTimeout(() => e.remove(), SHOW_MS);
  }
  // Nhận dữ liệu /farm/me (từ lần đọc của chunk này hoặc của chunk farm). Lần đầu sau khi mở app: không toast (tin lúc vắng), chỉ cộng chấm đỏ.
  function feed(d) {
    if (!d?.me) return;
    if (!d.plot) { stopped = true; unread = 0; dot(); return; } // chưa có ruộng: không ai giúp được, thôi đọc
    stopped = false;
    const inbox = (d.inbox || []).slice().sort((a, b) => a.at - b.at), base = Math.max(seenAt, lastAt);
    const fresh = inbox.filter((m) => m.at > base);
    if (opts.inFarm?.()) { markSeen(inbox); return; }
    if (!first) fresh.slice(-MAX).forEach(toast);
    if (first && !seenAt) seenAt = d.me.readAt || 0; // máy mới: tin trước lần đọc gần nhất coi như đã thấy
    unread = inbox.filter((m) => m.at > seenAt).length;
    lastAt = Math.max(lastAt, ...inbox.map((m) => m.at), 0); first = false; dot();
  }
  function markSeen(inbox = []) { seenAt = Math.max(seenAt, lastAt, ...inbox.map((m) => m.at), Date.now() - 1000); lastAt = seenAt; ls.set(seenAt); unread = 0; first = false; dot(); }
  async function poll() {
    clearTimeout(timer); timer = setTimeout(poll, POLL_MS);
    if (busy || stopped || document.hidden || opts.inFarm?.() || (opts.idleMs?.() ?? 0) > IDLE_MS) return;
    busy = true;
    try { feed(await store.call('GET', '/farm/me')); } catch { /* lỗi mạng / Worker tắt: lần sau thử lại */ } finally { busy = false; }
  }
  timer = setTimeout(poll, QS > 0 ? 2000 : 20_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - (poll.at || 0) > POLL_MS) { poll.at = Date.now(); poll(); } });
  return { feed, markSeen, get unread() { return unread; } };
}
