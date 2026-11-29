// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Màn tải lúc vào app ("tạo 1 thanh loading, load xong thì cho vào"): thanh tiến độ THẬT theo các bước có trọng số
// chia việc dựng nặng thành lát nhỏ (nhường trình duyệt vẽ thanh), tải xong mới mờ dần màn tải và cho vào. Markup + CSS nằm sẵn trong
// index.html (#boot) nên hiện ngay từ lúc HTML về, trước cả khi JS tải xong.
// Không vẽ cảnh 3D trong lúc tải (main.js tick() bỏ qua khi `booting()`), chặn phím / chuột tới app (màn tải phủ kín).
const el = typeof document !== 'undefined' ? document.getElementById('boot') : null;
const bar = el?.querySelector('.boot-fill'), label = el?.querySelector('.boot-step'), pct = el?.querySelector('.boot-pct');
// Trọng số các bước (tổng 100), theo số đo 05/11 trên máy chậm ×4: dựng nhân vật + gộp đồ là phần nặng nhất.
export const STEPS = {
  code: { w: 12, text: 'Đang tải mã ứng dụng' },
  data: { w: 8, text: 'Đang kết nối dữ liệu' },
  office: { w: 16, text: 'Đang dựng văn phòng' },
  people: { w: 18, text: 'Đang dựng nhân vật' },
  merge: { w: 16, text: 'Đang sắp xếp đồ đạc, lối đi' },
  zones: { w: 14, text: 'Đang nạp khu vực xung quanh' },
  gpu: { w: 16, text: 'Đang chuẩn bị đồ hoạ' },
};
const ORDER = Object.keys(STEPS);
let active = !!el, cur = 'code', frac = 0, lastYield = 0, slow = 0, stuck = 0, done = false;
const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
const base = (k) => ORDER.slice(0, ORDER.indexOf(k)).reduce((s, x) => s + STEPS[x].w, 0);
function paint() {
  if (!el) return;
  const p = Math.min(100, base(cur) + STEPS[cur].w * Math.min(1, frac));
  if (bar) bar.style.transform = `scaleX(${(p / 100).toFixed(3)})`; // transform: trình duyệt tự chạy chuyển tiếp trên luồng vẽ, không giật dù luồng chính bận
  if (label) label.textContent = `${STEPS[cur].text}…`;
  if (pct) pct.textContent = `${Math.round(p)}%`;
  el.setAttribute('aria-valuenow', String(Math.round(p)));
}
export const booting = () => active;

// Nhường trình duyệt một khung (vẽ thanh tiến độ, nhận sự kiện). Tab ẩn không có rAF: rơi về setTimeout.
const frame = () => new Promise((r) => { let ok = false; const go = () => { if (!ok) { ok = true; r(); } }; const to = setTimeout(go, 60); requestAnimationFrame(() => { clearTimeout(to); setTimeout(go, 0); }); });
// Lát việc: gọi thường xuyên trong vòng lặp nặng; chỉ thật sự nhường khi lát hiện tại đã chạy quá `ms` (mặc định 90 ms: mỗi lần nhường
// tốn một khung, nhường dày quá thì tổng thời gian vào chậm hẳn trên máy yếu; thanh tiến độ ~10 lần / giây là đủ mượt, vệt sáng chạy riêng).
export async function slice(f, ms = 90) {
  if (f != null) { frac = f; }
  if (!active || performance.now() - lastYield < ms) return;
  paint(); await frame(); lastYield = performance.now();
}
// Sang bước mới: ghi mốc (performance.mark 'boot:<bước>') và nhường một khung để thanh tiến độ cập nhật.
export async function step(k) {
  performance.mark(`boot:${k}`);
  if (!active) return;
  cur = k; frac = 0; stuck = performance.now(); paint();
  await frame(); lastYield = performance.now();
}
// Việc nạp nền vốn hẹn giờ sau khi vào (bảng Game, Vinh Danh, cổng đền...): đang tải thì chạy luôn trong màn tải (gom lại để chờ),
// đã vào rồi thì hẹn giờ như cũ.
const loads = [];
export function soon(fn, ms) {
  if (active) loads.push(Promise.resolve().then(fn).catch(() => {}));
  else setTimeout(fn, ms);
}
export const pending = () => loads.splice(0);
// Việc "sau khi app yên" (toast cập nhật, tóm tắt Vườn Pet): đếm giờ từ lúc vào app, không phải từ lúc dựng (máy chậm dựng lâu thì toast không bật ngay lúc vừa vào).
const later = [];
export function after(fn, ms) { if (active) later.push([fn, ms]); else setTimeout(fn, ms); }
// Chờ một lời hứa nhưng không quá `ms` (nạp khu / dữ liệu chậm thì vào luôn, khu tự nạp tiếp sau).
export const within = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => setTimeout(r, ms))]);

// Tải xong: thanh đầy, mờ dần màn tải (0,35 s) rồi gỡ khỏi DOM.
export function finish() {
  if (done) return; done = true;
  performance.mark('boot:enter');
  active = false; cur = 'gpu'; frac = 1; paint();
  for (const [fn, ms] of later.splice(0)) setTimeout(fn, ms);
  clearInterval(watch);
  removeEventListener('keydown', block, true); removeEventListener('keyup', block, true); removeEventListener('wheel', block, { capture: true });
  if (!el) return;
  el.classList.add('boot-out');
  setTimeout(() => el.remove(), 450);
}

// Lỗi / quá lâu: hiện "Vào luôn" (bỏ màn tải, phần còn lại tự nạp tiếp) + "Tải lại"; không kẹt vĩnh viễn.
let enterNow = null;
export const onEnterNow = (fn) => { enterNow = fn; const go = el?.querySelector('.boot-go'); if (go) go.hidden = false; };
function trouble(msg) {
  if (!el || done || el.classList.contains('boot-err')) return;
  el.classList.add('boot-err');
  const box = el.querySelector('.boot-help'); if (!box) return;
  box.hidden = false;
  const t = box.querySelector('.boot-msg'); if (t) t.textContent = msg;
  const go = box.querySelector('.boot-go');
  if (go) { go.hidden = !enterNow; go.onclick = () => { if (enterNow) { enterNow(); finish(); } }; } // "Vào luôn" chỉ có khi văn phòng đã dựng xong (đang chờ khu / đồ hoạ)
  const again = box.querySelector('.boot-retry'); if (again) again.onclick = () => location.reload();
}
// Bước hiện tại kẹt quá 15 s (hoặc cả màn tải quá 45 s) thì hiện lối thoát. Không tính lúc đang ở cổng đăng nhập / màn khoá (.gate).
const watch = el ? setInterval(() => {
  const now = performance.now();
  if (document.querySelector('body > .gate')) { stuck = now; slow += 1000; return; } // đang ở cổng đăng nhập: không tính giờ
  if (now - stuck > 15_000 || now - t0 - slow > 45_000) trouble('Tải lâu hơn bình thường (mạng chậm?). Bạn có thể vào luôn, phần còn lại tự nạp tiếp.');
}, 1000) : 0;
if (el) {
  stuck = performance.now();
  window.__bootAlive = true; // index.html: script nhỏ báo "không tải được mã" nếu cờ này chưa bật sau 25 s
  addEventListener('error', (e) => { if (active && !/ResizeObserver/.test(e.message || '')) trouble('Có lỗi khi tải ứng dụng. Thử tải lại trang nhé.'); });
}
// Đang tải: phím / cuộn không tới app (code dựng chưa xong, tránh lỗi gọi hàm chưa khởi tạo). Ô nhập của cổng đăng nhập vẫn gõ được.
function block(e) { if (active && !e.target?.closest?.('.gate')) e.stopImmediatePropagation(); }
if (el) { addEventListener('keydown', block, true); addEventListener('keyup', block, true); addEventListener('wheel', block, { capture: true }); }
if (el) { cur = 'code'; frac = 1; paint(); } // mã app đã về và chạy tới đây: xong bước 1
