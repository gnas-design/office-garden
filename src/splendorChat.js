// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chat riêng của bàn Splendor (cột phải trang Splendor riêng, 7.15). KHÔNG đổi Convex: dùng chat:send / chat:recent sẵn có, tin của
// bàn mang tiền tố cố định TABLE_PREFIX; trang Splendor chỉ hiện tin có tiền tố, chat văn phòng (src/chat.js) bỏ qua tin đó (không bong bóng,
// không vào khung chat chung). Luật server giữ nguyên: 200 ký tự (gồm tiền tố), 1 tin / 0,7 s mỗi người, bảng giữ 200 tin gần nhất.
// Đọc: như chat văn phòng, sau lần đầu theo dõi với `after` = tin mới nhất nên mỗi tin mới chỉ đọc lại vài dòng. Không phát tiếng.
export const TABLE_PREFIX = '💎› ';
export const isTableMsg = (m) => typeof m?.text === 'string' && m.text.startsWith(TABLE_PREFIX);

// Mốc `after` mới cho lần theo dõi chat:recent kế tiếp (dùng chung cho chat văn phòng và chat bàn), tính trên CẢ danh sách server trả
// (kể cả tin bị lọc bỏ): một bên im mà bên kia nói chuyện thì mốc vẫn dời, không đọc lại 40 tin mỗi tin mới. null = giữ mốc cũ.
export function advanceAfter(list, after, resubAt) {
  const last = list[list.length - 1]?.t;
  return last && last !== after && (!after || list.length >= resubAt) ? last : null;
}
const KEEP = 50, RESUB_AT = 8, MAX = 200 - TABLE_PREFIX.length;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// mount: phần tử cột chat (trang tự đặt vị trí). Trả { destroy }.
export function createTableChat({ client, token, me, mount }) {
  mount.innerHTML = `<div class="spc-head"><button type="button" class="spc-toggle" aria-expanded="true"><span>💬 Chat bàn</span><i class="spc-dot" hidden></i></button></div>
    <div class="spc-items" role="log" aria-live="polite"></div>
    <form class="spc-form"><input class="spc-input" maxlength="${MAX}" placeholder="Nhắn cho cả bàn… (Enter gửi)" autocomplete="off" aria-label="Tin nhắn cho bàn"><button type="submit" class="spc-send" aria-label="Gửi">➤</button></form>
    <div class="spc-err" hidden></div>`;
  const items = mount.querySelector('.spc-items'), input = mount.querySelector('.spc-input'), dot = mount.querySelector('.spc-dot'), err = mount.querySelector('.spc-err');
  const toggle = mount.querySelector('.spc-toggle');
  let msgs = [], after = 0, unsub = null, live = true, unread = false, errTimer = 0;
  const collapsed = () => mount.classList.contains('collapsed');
  // Bố cục hẹp: cột chat thu thành thanh dưới; tin mới khi đang thu chỉ hiện chấm nhỏ trên nút (không badge số, không tiếng).
  toggle.addEventListener('click', () => {
    mount.classList.toggle('collapsed');
    toggle.setAttribute('aria-expanded', String(!collapsed()));
    if (!collapsed()) { unread = false; dot.hidden = true; items.scrollTop = items.scrollHeight; }
  });
  function render() {
    const atBottom = items.scrollHeight - items.scrollTop - items.clientHeight < 24;
    items.innerHTML = msgs.map((m) => `<div class="spc-msg ${m.name === me.name ? 'me' : ''}"><b>${esc(m.name)}</b><span>${esc(m.text.slice(TABLE_PREFIX.length))}</span><time>${new Date(m.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time></div>`).join('')
      || '<div class="spc-empty">Chưa có tin nào. Chào cả bàn một câu nhé!</div>';
    if (atBottom) items.scrollTop = items.scrollHeight; // chỉ tự cuộn khi đang ở đáy (đang đọc tin cũ thì để yên)
  }
  function watch() {
    const prev = unsub;
    let on = true;
    const stop = client.onUpdate('chat:recent', { token, ...(after ? { after } : {}) }, (list) => { if (on && live) onList(list || []); });
    unsub = () => { on = false; stop(); };
    prev?.();
  }
  function onList(list) {
    const fresh = list.filter((m) => isTableMsg(m) && !msgs.some((x) => x.id === m.id));
    const next = advanceAfter(list, after, RESUB_AT);
    if (next) { after = next; queueMicrotask(watch); }
    if (!fresh.length) return;
    msgs = [...msgs, ...fresh].slice(-KEEP);
    render();
    if (collapsed() && fresh.some((m) => m.name !== me.name)) { unread = true; dot.hidden = false; }
  }
  mount.querySelector('.spc-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = input.value.trim().slice(0, MAX);
    if (!t) return;
    input.value = '';
    try { await client.mutation('chat:send', { token, text: TABLE_PREFIX + t }); items.scrollTop = items.scrollHeight; } catch (er) {
      input.value = t; // gửi lỗi (vd. "Gửi chậm lại chút nhé"): trả chữ lại ô, báo một dòng nhỏ dưới ô 3 s (không toast)
      err.textContent = String(er?.data ?? er?.message ?? er).replace(/^.*ConvexError:\s*/, '');
      err.hidden = false; clearTimeout(errTimer); errTimer = setTimeout(() => { err.hidden = true; }, 3000);
    }
  });
  // Gõ trong ô chat: phím không điều khiển bàn (Space / Esc của Splendor).
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') input.blur(); });
  render();
  watch();
  return { destroy() { live = false; unsub?.(); } };
}
