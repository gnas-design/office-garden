// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Event "Mưa phân" 29/10/2026 (chủ sản phẩm: "thả gấp 10 cục shit đồng đội… thông báo lúc 3h30 cho tất cả văn phòng".
// Bảng thông báo hiện 15:30–16:30 giờ VN hôm 29/10, 1 lần / trình duyệt (localStorage), không ghi giờ rơi (chủ sản phẩm dặn). Toast 16:00 khi mưa bắt đầu.
// 0 Convex / 0 relay. Cục phân to do Worker thả (rules.js EVENT), file này chỉ báo tin.
export const EVENT = { day: '2026-10-29', boardFrom: 15 * 60 + 30, boardTo: 16 * 60 + 20, rainFrom: 16 * 60, rainTo: 16 * 60 + 20 }; // chủ sản phẩm 16:08: kết thúc 16:20 (trước 16:30)
const KEY = `event-mua-phan-${EVENT.day}`, TOAST_KEY = `${KEY}-toast`;
const WEAK = (navigator.hardwareConcurrency || 8) <= 4 || matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const vn = (t = Date.now()) => { const d = new Date(t + 7 * 3_600_000); return { day: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; };
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} return null; };
const CSS = `.emp-ov{position:fixed;inset:0;z-index:100001;background:rgba(10,8,4,.55);display:grid;place-items:center;padding:16px;animation:empIn .25s ease-out}
.emp-card{position:relative;overflow:hidden;width:440px;max-width:100%;box-sizing:border-box;padding:22px 24px 16px;border-radius:16px;border:2px solid #f5d26b;background:linear-gradient(160deg,#5b3a1e,#2b1a0e);color:#fef3c7;text-align:center;font:500 14px/1.45 Inter,system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.5)}
.emp-card .ic{font-size:48px;line-height:1;display:block;animation:empBob 1.6s ease-in-out infinite}.emp-card h2{margin:8px 0 10px;font:900 26px/1.15 Inter,system-ui,sans-serif;color:#fde68a}
.emp-card p{margin:0 0 8px}.emp-chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:10px 0 14px}.emp-chips span{background:rgba(245,210,107,.15);border:1px solid rgba(245,210,107,.4);border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700}
.emp-go{border:0;border-radius:999px;background:#ec4899;color:#fff;font:800 15px Inter,system-ui,sans-serif;padding:10px 22px;cursor:pointer}.emp-ok{margin-left:8px;border:1px solid rgba(254,243,199,.4);background:none;color:#fef3c7;border-radius:999px;font:700 14px Inter,system-ui,sans-serif;padding:9px 16px;cursor:pointer}
.emp-x{position:absolute;top:8px;right:10px;border:0;background:none;color:#fde68a;font-size:20px;cursor:pointer}.emp-note{margin-top:10px;font-size:11px;opacity:.6}
.emp-rain{position:absolute;inset:0;pointer-events:none;overflow:hidden}.emp-rain i{position:absolute;top:-30px;font-style:normal;font-size:22px;opacity:.35;animation:empFall 3s linear infinite}
.emp-ov.weak .emp-rain i,.emp-ov.weak .ic{animation:none}.emp-ov.out{opacity:0;transition:opacity .25s}
.emp-toast{position:fixed;left:50%;top:80px;transform:translateX(-50%);z-index:100001;background:#5b3a1e;color:#fde68a;border:2px solid #f5d26b;border-radius:999px;padding:9px 18px;font:800 14px Inter,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4)}
@keyframes empIn{from{opacity:0}}@keyframes empBob{50%{transform:translateY(-6px)}}@keyframes empFall{to{transform:translateY(460px)}}`;

function showBoard({ onGarden }) {
  ls(KEY, '1');
  const ov = document.createElement('div'); ov.className = `emp-ov${WEAK ? ' weak' : ''}`;
  const rain = Array.from({ length: 7 }, (_, i) => `<i style="left:${8 + i * 13}%;animation-delay:${(i * 0.43).toFixed(2)}s">💩</i>`).join('');
  ov.innerHTML = `<div class="emp-card" role="dialog" aria-modal="true" aria-label="Sắp có mưa phân"><div class="emp-rain">${rain}</div><button class="emp-x" title="Đóng">✕</button>
<span class="ic">☁️💩</span><h2>💩 SẮP CÓ MƯA PHÂN 💩</h2>
<p>Có phân bí ẩn sắp xuất hiện khắp Vườn Pet, cả đội chuẩn&nbsp;bị&nbsp;chổi!</p>
<p>Cục nào cũng cần 2–3 người cùng dọn: rủ đồng đội ra vườn, chạy tới, bấm Space dồn dập!</p>
<div class="emp-chips"><span>🧹 Điểm Lao công</span><span>🪷 Công Đức</span><span>👑 Chiến thần dọn phân ngày mai</span></div>
<button class="emp-go">🐾 Ra vườn chờ sẵn</button><button class="emp-ok">Đã hiểu</button>
<div class="emp-note">Rơi lúc nào không ai biết · xem thêm ở Bảng vườn</div></div>`;
  const st = document.getElementById('css-emp') || Object.assign(document.createElement('style'), { id: 'css-emp', textContent: CSS }); if (!st.isConnected) document.head.appendChild(st);
  document.body.appendChild(ov);
  const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  function close() { removeEventListener('keydown', onKey, true); ov.classList.add('out'); setTimeout(() => ov.remove(), 260); }
  addEventListener('keydown', onKey, true);
  ov.addEventListener('click', (e) => {
    if (e.target.closest('.emp-go')) { close(); onGarden?.(); return; }
    if (e.target === ov || e.target.closest('.emp-x, .emp-ok')) close();
  });
  ov.querySelector('.emp-go').focus({ preventScroll: true });
}
function toast(text) {
  const st = document.getElementById('css-emp') || Object.assign(document.createElement('style'), { id: 'css-emp', textContent: CSS }); if (!st.isConnected) document.head.appendChild(st);
  const e = document.createElement('div'); e.className = 'emp-toast'; e.textContent = text; document.body.appendChild(e); setTimeout(() => e.remove(), 6000);
}
// main.js gọi một lần lúc mở app: kiểm giờ mỗi 30 s; đang trong game / màn Đồng hành (busy()) thì đợi lúc rảnh mới hiện bảng.
export function startEventMuaPhan({ busy = () => false, onGarden } = {}) {
  const q = new URLSearchParams(location.search), fake = q.get('empmin'); // QA: ?empmin=930 giả 15:30 (giờ * 100 + phút)
  const now = () => (fake ? { day: EVENT.day, min: Math.floor(+fake / 100) * 60 + (+fake % 100) } : vn());
  const check = () => {
    const t = now(); if (t.day !== EVENT.day) return;
    if (t.min >= EVENT.boardFrom && t.min < EVENT.boardTo && !ls(KEY) && !busy() && !document.hidden) showBoard({ onGarden });
    if (t.min >= EVENT.rainFrom && t.min < EVENT.rainTo && !ls(TOAST_KEY) && !document.hidden) { ls(TOAST_KEY, '1'); toast('☁️💩 Mưa phân bắt đầu! Phân đang rơi…'); }
  };
  if (vn().day !== EVENT.day && !fake) return;
  setTimeout(check, 2500); setInterval(check, 30_000);
}
