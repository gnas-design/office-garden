// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Nút trên thanh tên (#mebar) kiểu cột nút cạnh phải: icon <i> trên, chữ <span> dưới (styles.css ".mebar"). Đặt lại icon / chữ mà không đụng sự kiện.
export function setMeBtn(btn, icon, label) {
  const i = btn.firstElementChild, t = i?.nextElementSibling;
  if (i?.tagName === 'I' && t) { i.textContent = icon; t.textContent = label; return; }
  const a = document.createElement('i'), b = document.createElement('span');
  a.setAttribute('aria-hidden', 'true'); a.textContent = icon; b.textContent = label; btn.replaceChildren(a, b);
}
