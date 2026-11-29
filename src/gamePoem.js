// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Thơ nhắc khéo trước khi vào Đua xe, Võ đài, Rắn trong giờ làm 09:00–16:00 (SangLN 29/10, đổi từ 18h: "không được để chủ sản phẩm thấy").
// Thất ngôn tứ tuyệt, bản thiết kế chuốt (chủ sản phẩm sửa bài 2, 3, 4, 5; thêm bài hài 7–14): Chọn ngẫu nhiên, không lặp bài vừa hiện.
// Chỉ máy mình, 0 Convex / 0 relay. Hiện TRƯỚC khi vào game ("bấm đã hiểu hoặc hết giờ thì mới cho vào"), lúc rời không hiện
// đầu join() mỗi game gọi `poemGate(join)`; lớp phủ chặn chuột / phím, nút "Tôi đã đọc và hiểu ý thơ (5)" mờ khi đếm, hết 5 s sáng;
// PHẢI bấm nút (hoặc Enter) mới vào, không tự vào nữa; Space không tính (đang chơi hay bấm nhầm); Esc = huỷ, không vào
// không tính lần hiện. Hai lần hiện cách nhau ≥ 3 giờ.
export const POEM_HOURS = { from: 9, to: 16 }; // giờ Việt Nam (GMT+7), [from, to), mọi ngày
export const POEM_GAP_MS = 3 * 3_600_000;
export const POEM_WAIT_S = 5; // đếm ngược trên nút
export const POEM_OK = 'Tôi đã đọc và hiểu ý thơ';
// Thay bản chuốt mới: chỉ sửa mảng dưới (bài 6 lúc rời game đã bỏ khỏi luồng).
export const POEMS = [
  ['Giờ này công việc đợi ai ơi', 'Nhấp chuột đi chơi, liếc khắp nơi', 'Ngó trước nhìn sau rồi hãy bấm', 'Kẻo mà sếp ghé, khổ cho đời'],
  ['Đài võ tung quyền giữa buổi chiều', 'Đua xe, rắn lượn, thú vui nhiều', 'Ngày còn công việc, chưa tan buổi', 'Sếp ghé bất ngờ, thế là tiêu'],
  ['Đua xe, đấm đá, rắn thi tài', 'Hành chính giờ này cũng chẳng sai', 'Mắt liếc cửa phòng, tay giữ chuột', 'Sếp mà xuất hiện, hết ngày mai'],
  ['Chơi game thư giãn có sao mà', 'Liếc cửa thường xuyên, kẻo sếp qua', 'Thấy bóng sếp sang, ta tắt đã', 'Sếp đi, bật lại, cười vang nhà'],
  ['Chơi game một chút, dạ thênh thang', 'Mắt vẫn để chừng bóng sếp sang', 'Một nút tắt nhanh, êm mọi chuyện', 'Xong rồi chơi tiếp, vẫn hiên ngang'],
  ['Tiếng giày sếp vọng cuối hành lang', 'Chuột lướt thật nhanh, mắt ngó ngang', 'Alt Tab liền tay, bảng tính hiện', 'Sếp ngang, ta gõ, dáng đàng hoàng'],
  ['Cà phê một tách nhấp trên tay', 'Mắt dán màn hình, vẻ bận thay', 'Game vẫn chạy ngầm sau cửa sổ', 'Sếp qua gật gật: chăm ghê thay'],
  ['Nghe bước sếp gần, tim đập lên', 'Tay run chuột lệch, bắn sai bên', 'Hoá ra đồng nghiệp đi ngang ghế', 'Hú vía xong rồi, bấm tiếp thêm'],
  ['Một bảng tính kia mở sẵn mà', 'Game nằm sau đó, chẳng ai tra', 'Sếp đi qua ghế, thấy toàn số', 'Khẽ gật đầu khen: siêng quá ha'],
  ['Ngón trỏ canh me phím tắt nhanh', 'Sếp chưa tới cửa, đã yên lành', 'Màn hình phút chốc toàn công việc', 'Để sếp gật gù: bạn thật lanh'],
  ['Bạn ngồi bàn cạnh, canh giùm thôi', 'Hễ thấy sếp qua, ho một hồi', 'Tín hiệu vừa nghe, game tắt vội', 'Hai người chăm chỉ, gõ như thoi'],
  ['Tai nghe đeo sẵn, mắt mênh mông', 'Sếp hỏi: họp chi? Gật thật lòng', 'Kỳ thực tai nghe chẳng có tiếng', 'Màn hình rắn lượn, bóng bay vòng'],
  ['Gõ phím rào rào cho tự nhiên', 'Ai ngờ đang bấm đá liên miên', 'Đâu hay sếp đứng sau lưng ghế', 'Khẽ bảo: đá hay, chơi tiếp liền'],
];
const KEY = 'office-hours-notice-at', LAST = 'office-hours-notice-poem';

const vnHour = (t = Date.now()) => new Date(t + 7 * 3_600_000).getUTCHours();
export const inWorkHours = (t) => { const h = vnHour(t); return h >= POEM_HOURS.from && h < POEM_HOURS.to; };
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} return null; };
const due = () => !document.hidden && inWorkHours() && Date.now() - (+ls(KEY) || 0) >= POEM_GAP_MS;
function pick() { // ngẫu nhiên, không lặp bài vừa hiện
  const last = +(ls(LAST) ?? -1); let i = Math.floor(Math.random() * POEMS.length);
  if (i === last && POEMS.length > 1) i = (i + 1 + Math.floor(Math.random() * (POEMS.length - 1))) % POEMS.length;
  return i;
}
// Đầu join() mỗi game: `if (poemGate(join)) return;` → true = đang hiện cổng, game chỉ vào khi bấm nút đã đọc (hoặc Enter).
let gateEl = null, passing = false;
export function poemGate(go) {
  if (passing) return false;
  if (gateEl) return true; // cổng đang hiện: bấm vào game lần nữa thì nuốt
  if (!due()) return false;
  const idx = pick();
  const wrap = gateEl = document.createElement('div'); wrap.className = 'gp-gate';
  wrap.innerHTML = `<div class="gp-card" role="dialog" aria-modal="true" aria-label="Nhắc vui giờ làm"><span class="gp-ic">🤫</span><div class="gp-t">${POEMS[idx].map((l) => `<i>${l}</i>`).join('')}</div><span class="gp-sub">Giờ làm việc · nhắc vui thôi</span><button class="gp-ok" disabled>${POEM_OK} (${POEM_WAIT_S})</button></div>`;
  const btn = wrap.querySelector('.gp-ok');
  let left = POEM_WAIT_S;
  const tick = setInterval(() => {
    left -= 1;
    if (left > 0) { btn.textContent = `${POEM_OK} (${left})`; return; }
    clearInterval(tick); btn.disabled = false; btn.textContent = POEM_OK; btn.focus({ preventScroll: true });
  }, 1000);
  const key = (e) => { // cổng nuốt mọi phím: game / đi lại không nhận gì
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type !== 'keydown') return;
    if (e.key === 'Escape') end(false);
    else if (e.key === 'Enter' && !btn.disabled) end(true);
  };
  function end(enter) {
    if (gateEl !== wrap) return;
    clearInterval(tick); removeEventListener('keydown', key, true); removeEventListener('keyup', key, true);
    gateEl = null; wrap.remove();
    if (!enter) return; // Esc: không vào, không tính lần hiện
    ls(KEY, String(Date.now())); ls(LAST, String(idx));
    passing = true; try { go(); } finally { passing = false; }
  }
  btn.onclick = (e) => { e.stopPropagation(); if (!btn.disabled) end(true); };
  for (const t of ['pointerdown', 'pointerup', 'click', 'wheel', 'contextmenu']) wrap.addEventListener(t, (e) => e.stopPropagation()); // không lọt xuống cảnh 3D
  addEventListener('keydown', key, true); addEventListener('keyup', key, true);
  document.body.appendChild(wrap);
  return true;
}
