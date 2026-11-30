// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chat nhanh kiểu Figma: bấm "/" để gõ, Enter gửi. Tin nhắn hiện thành bong bóng trên đầu nhân vật
// của người gửi (mọi người đều thấy) trong vài giây, và lưu ở khung chat góc dưới trái.
const BUBBLE_MS = 8000;
// Tương tác giữa hai người: text = tên người kia. Dòng hiển thị trong khung lịch sử.
const ACTION_TEXT = { gesture: '🖐️ vuốt má', kiss: '💋 hôn lén', hug_ask: '🤗 muốn ôm', hug: '🤗 ôm', hug_no: '😏 chê' };
import { isTableMsg, advanceAfter } from './splendorChat.js'; // tin chat riêng của bàn Splendor (tiền tố 💎›): không hiện ở văn phòng
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function createChat({ client, token, me, members, showBubble, onGesture, onMyLastGesture }) {
  const seen = new Set();
  let messages = [], box = null, input = null, log = null, open = false;
  let loadedAt = 0;

  // ---- Khung lịch sử góc dưới trái ----
  log = document.createElement('div');
  log.className = 'chat-log';
  log.innerHTML = '<div class="chat-head"><span>💬 Chat</span><kbd>/</kbd> để gõ</div><div class="chat-items"></div>';
  document.body.appendChild(log);
  log.querySelector('.chat-head').addEventListener('click', () => log.classList.toggle('expanded'));

  // ---- Ô nhập ----
  box = document.createElement('form');
  box.className = 'chat-box';
  box.innerHTML = '<span class="chat-who"></span><input maxlength="200" placeholder="Nhắn gì đó… (Enter gửi · Esc đóng)" autocomplete="off" /><button type="submit">Gửi</button>';
  box.hidden = true;
  document.body.appendChild(box);
  input = box.querySelector('input');
  box.querySelector('.chat-who').textContent = me.name;
  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return close();
    input.value = '';
    close();
    try { await client.mutation('chat:send', { token, text }); } catch (err) {
      console.warn('chat', err);
      reportError(err);
      if (!input.value) { input.value = text; openBox(); } // giữ chữ đã gõ để khỏi gõ lại
    }
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } e.stopPropagation(); });

  // Gửi chat bị chặn / lỗi: báo bằng bong bóng trên đầu nhân vật mình (giống vuốt má báo lỗi), không im lặng.
  function reportError(err) {
    const msg = String(err?.data ?? err?.message ?? err);
    const who = members.find((x) => x.def.name === me.name);
    if (who) showBubble(who, /chậm lại/.test(msg) ? 'Gửi nhanh quá, đợi chút nhé' : 'Chưa gửi được, thử lại nhé', 3, true);
  }
  // prefill (nút "💬 Nhắn" trong panel người): chèn `@tên ` lên đầu chữ đang gõ dở; đóng bằng Esc mà chỉ còn đúng chữ đó thì xoá, khỏi lỡ gửi `@tên` trơ trọi.
  let lastPrefill = '';
  function openBox(prefill) {
    open = true; box.hidden = false;
    if (prefill && !input.value.startsWith(prefill)) input.value = prefill + input.value.replace(/^\s+/, '');
    if (prefill) lastPrefill = prefill;
    input.focus();
  }
  function close() { open = false; box.hidden = true; if (lastPrefill && input.value.trim() === lastPrefill.trim()) input.value = ''; lastPrefill = ''; input.blur(); }

  function renderLog() {
    const items = log.querySelector('.chat-items');
    const shown = log.classList.contains('expanded') ? messages : messages.slice(-5);
    items.innerHTML = shown.map((m) => `<div class="chat-item ${m.name === me.name ? 'me' : ''}"><b>${esc(m.name)}</b> ${ACTION_TEXT[m.kind] ? `${ACTION_TEXT[m.kind]} <b>${esc(m.text)}</b>` : esc(m.text)}<time>${new Date(m.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time></div>`).join('') || '<div class="muted">Chưa có tin nhắn. Bấm / để chat.</div>';
    items.scrollTop = items.scrollHeight;
  }

  // Theo dõi chat:recent với after = mốc đã có: mỗi tin mới chỉ đọc lại vài tin nhỏ (< RESUB_AT) thay vì cả 40 tin (~6,6 KB)
  // trên mọi tab. Đăng ký lại với mốc mới ngay sau lần tải đầu (không có after), rồi chỉ khi đã gom đủ RESUB_AT tin: đăng ký lại
  // mỗi tin thì tốn 2 function call / tin / tab. Danh sách hiển thị giữ ở client (bỏ tin trùng id), tối đa KEEP_MSGS tin.
  const KEEP_MSGS = 40, RESUB_AT = 8;
  let after = 0, unsub = null;
  function watch() {
    const prev = unsub;
    let live = true;
    const stop = client.onUpdate('chat:recent', { token, ...(after ? { after } : {}) }, (list) => { if (live) onList(list || []); });
    unsub = () => { live = false; stop(); };
    prev?.();
  }
  function onList(list) {
    const fresh = list.filter((m) => !isTableMsg(m) && !messages.some((x) => x.id === m.id));
    // Dời mốc `after` TRƯỚC khi bỏ qua danh sách toàn tin bàn Splendor: văn phòng im mà bàn nói chuyện thì mỗi tin mới vẫn chỉ đọc vài dòng.
    const next = advanceAfter(list, after, RESUB_AT); // server cũ (chưa có `t`): giữ một lần đăng ký như trước
    if (next) { after = next; queueMicrotask(watch); }
    if (loadedAt && !fresh.length) return;
    messages = [...messages, ...fresh].slice(-KEEP_MSGS);
    if (!loadedAt) {
      loadedAt = Date.now();
      for (const m of messages) seen.add(m.id);
      for (const kind of ['gesture', 'kiss']) {
        const mine = [...messages].reverse().find((m) => m.kind === kind && m.name === me.name);
        if (mine) onMyLastGesture?.(kind, mine.at);
      }
      renderLog();
      return;
    }
    for (const m of messages) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      if (Date.now() - m.at < BUBBLE_MS) {
        const who = members.find((x) => x.def.name === m.name);
        if (ACTION_TEXT[m.kind]) {
          const other = members.find((x) => x.def.name === m.text);
          if (who && other) onGesture?.(m.kind, who, other);
        } else if (who) showBubble(who, m.text, m.kind === 'emoji' ? 4 : BUBBLE_MS / 1000, m.kind !== 'emoji');
      }
    }
    renderLog();
  }
  watch();

  // Phím: "/" mở ô chat (khi không ở trong ô nhập khác). Trả về true nếu đã xử lý.
  // Ô chat mở nhưng mất focus (click ra cảnh): phím lại điều khiển nhân vật / game như thường; "/" focus lại ô, Esc đóng ô.
  function onKey(e) {
    if (open && document.activeElement === input) return true; // đang gõ: không cho phím điều khiển nhân vật / game
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openBox(); return true; }
    if (open && e.key === 'Escape') { close(); return true; }
    return false;
  }
  // Thả cảm xúc: gửi một emoji, hiện to trên đầu nhân vật.
  const sendEmoji = (emoji) => client.mutation('chat:send', { token, text: emoji, kind: 'emoji' }).catch((err) => { console.warn('chat', err); reportError(err); });
  // Tương tác: kind = gesture (vuốt má) | kiss | hug_ask | hug | hug_no; server kiểm tra luật + cooldown.
  const sendGesture = (targetName, kind = 'gesture') => client.mutation('chat:send', { token, text: targetName, kind });
  // Một dòng chat thường do app soạn sẵn (Vườn Pet 📣 Gọi đồng đội), cùng chat:send và luật chống dồn của server.
  const sendText = (text) => client.mutation('chat:send', { token, text }).catch((err) => { console.warn('chat', err); reportError(err); throw err; });
  return { onKey, sendEmoji, sendGesture, sendText, open: openBox, get isOpen() { return open; } };
}
