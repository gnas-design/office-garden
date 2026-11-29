// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chèn CSS riêng của một module (src/css/*.css.js) đúng một lần, ngay khi module nạp (trước khi dựng DOM nên không chớp kiểu); giữ lại khi đóng game.
export function injectCss(id, css) {
  if (typeof document?.getElementById !== 'function' || document.getElementById(`css-${id}`)) return; // không có DOM thật (sim / script đo): bỏ qua
  const s = document.createElement('style'); s.id = `css-${id}`; s.textContent = css; document.head.appendChild(s);
}
