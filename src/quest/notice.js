// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📣 Thông báo một lần từ admin. Dữ liệu đi kèm GET /quest của Worker pet
// (src/quest/ui.js đã gọi lúc mở app + mỗi 10 phút): KHÔNG thêm nhịp hỏi mới. Đã xem: localStorage 'notice-seen' = id (mỗi máy một lần),
// gửi lại ?nseen=<id> để Worker khỏi đọc thêm. Không âm thanh, không hiệu ứng; chờ khi không ở trong game / màn phủ rồi mới hiện.
import { injectCss } from '../css/inject.js';

const KEY = 'notice-seen';
let mem = '';
export const seenId = () => { try { return localStorage.getItem(KEY) || mem; } catch { return mem; } };
const markSeen = (id) => { mem = id; try { localStorage.setItem(KEY, id); } catch { /* chế độ riêng tư: nhớ trong phiên */ } };

injectCss('notice', `
.nt-ov{position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.45);animation:nt-in .35s ease}
.nt-card{width:min(440px,100%);max-height:calc(100dvh - 32px);overflow:auto;background:#fffdf8;color:#1f2937;border-radius:18px;padding:26px 26px 20px;box-shadow:0 18px 48px rgba(0,0,0,.35);font:15px/1.6 Inter,system-ui,sans-serif}
.nt-card h2{margin:0 0 12px;font-size:20px;line-height:1.3;color:#7c2d12}
.nt-body{white-space:pre-line;color:#334155}
.nt-gift{margin:16px 0 4px;padding:10px 12px;border-radius:12px;background:#fef3c7;color:#78350f;font-size:14px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}
.nt-gift b{font-size:16px}
.nt-ok{display:block;width:100%;margin-top:16px;padding:12px;border:0;border-radius:12px;background:#b45309;color:#fff;font:700 15px Inter,system-ui,sans-serif;cursor:pointer}
.nt-ok:hover{background:#92400e}.nt-ok:focus-visible{outline:3px solid #fcd34d;outline-offset:2px}
@keyframes nt-in{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.nt-ov{animation:none}}
`);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n || 0).toLocaleString('vi-VN');
let showing = '';

/** n: { id, title, body, btn, amount?, balance? } từ GET /quest; busy(): đang trong game / màn phủ (chờ rồi hiện); onBalance(n): khớp số 🪷. */
export function showNotice(n, { busy = () => false, onBalance = () => {} } = {}) {
  if (!n?.id || showing === n.id || seenId() === n.id) return;
  showing = n.id;
  const covered = () => busy() || document.documentElement.classList.contains('rd-cover') || document.hidden;
  const open = () => {
    if (covered()) { setTimeout(open, 3000); return; }
    const ov = document.createElement('div'); ov.className = 'nt-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'ntTitle');
    const gift = Number.isFinite(n.amount) ? `<div class="nt-gift"><span>Quà: <b>+${num(n.amount)} 🪷</b></span>${Number.isFinite(n.balance) ? `<span>Số dư mới: <b>${num(n.balance)} 🪷</b></span>` : ''}</div>` : '';
    ov.innerHTML = `<div class="nt-card"><h2 id="ntTitle">${esc(n.title)}</h2><div class="nt-body">${esc(n.body)}</div>${gift}<button type="button" class="nt-ok">${esc(n.btn || 'Đóng')}</button></div>`;
    document.body.appendChild(ov);
    const ok = ov.querySelector('.nt-ok'); ok.focus({ preventScroll: true });
    ok.addEventListener('click', () => { markSeen(n.id); ov.remove(); if (Number.isFinite(n.balance)) onBalance(n.balance); });
  };
  open();
}
