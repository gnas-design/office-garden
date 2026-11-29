// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🔔 Nhắc ngày đẹp của 4 bảng lịch: localStorage 'den-nhac' = [{ d: 'YYYY-MM-DD', v: 'toc' | 'nail' | 'ky' | 'hoc', lv: 0..3, seen? }].
// Rất nhỏ, gate.js (nạp sẵn sau 2,5 s) gọi showNhac(): đúng ngày đó vào app thì hiện một dòng nhắc nhỏ ở góc, MỘT lần; nhắc ngày đã qua tự dọn. Không mạng.
import { injectCss } from '../../css/inject.js';
import { vnDate } from '../book.js';

export const NHAC_KEY = 'den-nhac';
export const NHAC_TEN = { toc: '💇 cắt tóc', nail: '💅 làm nail', ky: '🤝 ký kết · gặp khách', hoc: '📝 thi cử · học mới' };
const LVT = ['bình thường', 'bình thường', 'tốt', 'rất tốt'];
export function readNhac() {
  try { const a = JSON.parse(localStorage.getItem(NHAC_KEY) || '[]'); return Array.isArray(a) ? a.filter((r) => r && /^\d{4}-\d{2}-\d{2}$/.test(r.d) && NHAC_TEN[r.v]) : []; } catch { return []; }
}
export function writeNhac(a) { try { if (a.length) localStorage.setItem(NHAC_KEY, JSON.stringify(a.slice(-30))); else localStorage.removeItem(NHAC_KEY); } catch { /* tab ẩn danh: bỏ qua */ } }
// Nhắc tới hạn hôm nay (chưa hiện): trả về rồi đánh dấu đã hiện; bỏ nhắc ngày đã qua
export function dueNhac(today = vnDate()) {
  const a = readNhac(), due = a.filter((r) => r.d === today && !r.seen);
  writeNhac(a.filter((r) => r.d >= today).map((r) => (r.d === today ? { ...r, seen: 1 } : r)));
  return due;
}
export function showNhac() {
  const due = dueNhac(); if (!due.length) return;
  injectCss('den-nhac', `.den-nhac{position:fixed;left:16px;top:124px;z-index:58;max-width:min(380px,calc(100vw - 32px));background:#fffaf0;border:2px solid #f59e0b;border-radius:14px;padding:9px 34px 9px 12px;font:700 13.5px/1.4 Inter,system-ui,sans-serif;color:#7c2d12;box-shadow:0 8px 24px #0004;animation:den-nhac .4s ease-out}
.den-nhac small{display:block;font-weight:600;color:#a16207;font-size:12px}.den-nhac button{position:absolute;right:6px;top:4px;border:0;background:none;font-size:16px;color:#9a3412;cursor:pointer}
@keyframes den-nhac{from{transform:translateY(-14px);opacity:0}}`);
  const el = document.createElement('div'); el.className = 'den-nhac';
  el.append(`🔔 Hôm nay ${due.map((r) => `${LVT[r.lv] || 'tốt'} để ${NHAC_TEN[r.v]}`).join(' · ')}`);
  const sm = document.createElement('small'); sm.textContent = 'Bạn đã đặt nhắc ở bảng lịch Thiên Cảnh Đài · cho vui, tham khảo 🙂'; el.append(sm);
  const x = document.createElement('button'); x.textContent = '✕'; x.title = 'Đóng'; x.onclick = () => el.remove(); el.append(x);
  document.body.appendChild(el); setTimeout(() => el.remove(), 15000);
}
