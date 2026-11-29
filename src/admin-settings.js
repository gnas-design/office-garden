// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bảng ⚙️ Cài đặt của admin: Quà Công Đức cả đội + thông báo, mục ℹ️ Giới thiệu. Chunk lười (main.js import() khi bấm ⚙️, chỉ admin thấy nút).
// Máy chủ (Worker pet) mới là nơi kiểm quyền; ở đây chỉ là form. Chữ chỉ vào DOM qua textContent / value, không bao giờ innerHTML.
import { injectCss } from './css/inject.js';
import { GIFT_PRESET } from './gift-preset.js';

injectCss('admin-settings', `
.adm-set { position: fixed; top: 64px; left: 50%; transform: translateX(-50%); z-index: 40; width: 640px; max-width: calc(100vw - 24px); max-height: calc(100vh - 84px); overflow: auto; padding: 14px 16px; font-size: 13px; display: grid; gap: 12px; }
.adm-set h2 { margin: 0; font-size: 16px; display: flex; align-items: center; gap: 8px; }
.adm-set h2 .x { margin-left: auto; background: none; border: 0; font-size: 18px; color: var(--muted); }
.adm-set h3 { margin: 0 0 6px; font-size: 13px; }
.adm-set section { display: grid; gap: 6px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; background: rgba(255, 255, 255, 0.02); }
.adm-set .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.adm-set label.chip { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border: 1px solid var(--border); border-radius: 999px; cursor: pointer; user-select: none; }
.adm-set label.chip:has(input:checked) { background: rgba(96, 165, 250, 0.18); border-color: rgba(96, 165, 250, 0.5); }
.adm-set textarea { width: 100%; box-sizing: border-box; min-height: 96px; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--border); background: rgba(255, 255, 255, 0.06); color: var(--text); font: inherit; resize: vertical; }
.adm-set input[type=text], .adm-set input[type=date] { padding: 6px 8px; border-radius: 8px; border: 1px solid var(--border); background: rgba(255, 255, 255, 0.06); color: var(--text); font: inherit; }
.adm-set input.hm { width: 64px; text-align: center; font-variant-numeric: tabular-nums; }
.adm-set input.wide { width: 100%; box-sizing: border-box; }
.adm-set button.b { padding: 6px 12px; border: 1px solid var(--border); border-radius: 8px; background: rgba(255, 255, 255, 0.06); font-weight: 600; }
.adm-set button.b.go { background: #4ade80; color: #052e16; border: 0; font-weight: 800; }
.adm-set button.b.del { padding: 3px 8px; color: #fecaca; }
.adm-set button:disabled { opacity: .5; cursor: default; }
.adm-set .people { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 4px 10px; max-height: 180px; overflow: auto; }
.adm-set .people label { display: flex; gap: 6px; align-items: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.adm-set .people label.hit { color: #fde68a; }
.adm-set .preview { padding: 8px 10px; border-radius: 8px; background: rgba(0, 0, 0, 0.25); display: grid; gap: 4px; }
.adm-set .msg { min-height: 18px; font-weight: 600; }
.adm-set .msg.err { color: #fca5a5; } .adm-set .msg.ok { color: #86efac; }
.adm-set .demo { padding: 6px 10px; border-radius: 8px; background: rgba(251, 191, 36, 0.15); color: #fde68a; font-weight: 700; }
.adm-set table { width: 100%; border-collapse: collapse; font-size: 12px; }
.adm-set td, .adm-set th { padding: 4px 6px; border-top: 1px solid var(--border); text-align: left; vertical-align: top; }
.adm-set td.sum { color: var(--muted); }
.adm-set .foot { display: flex; align-items: center; gap: 10px; position: sticky; bottom: -14px; padding: 8px 0; background: var(--panel-solid); }
`);

// Mục nhỏ cuối bảng cài đặt: giới thiệu, giấy phép.
function aboutSection() {
  return h('details', { className: 'adm-about', style: 'margin-top:14px;opacity:.75;font-size:12px' },
    h('summary', { text: 'ℹ️ Giới thiệu' }),
    h('div', { className: 'muted', text: 'Office Garden · văn phòng 3D cho nhóm làm việc · mã nguồn mở AGPL-3.0-or-later.' }),
    h('div', { className: 'muted', text: '© 2026 SangLN. Thư viện và âm thanh bên thứ ba: xem NOTICE trong mã nguồn.' }));
}
// Dựng phần tử, chữ luôn qua textContent.
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el[k] = v; else if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) el.append(c);
  return el;
}


let open = null;
/** demo: không gọi máy chủ (bản demo trong trình duyệt). */
export function openAdminSettings(session, { demo = false } = {}) {
  if (open) { open.focus?.(); return; }
  const box = h('div', { className: 'adm-set panel', role: 'dialog', 'aria-label': 'Cài đặt' });
  open = box; document.body.append(box);
  const close = () => { box.remove(); open = null; removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  box.append(h('h2', {}, '⚙️ Cài đặt', h('button', { className: 'x', title: 'Đóng', text: '✕', onclick: close })));
  if (demo) box.append(h('div', { className: 'demo', text: 'DEMO: dữ liệu giả, không gọi máy chủ, không lưu thật.' }));
  box.append(giftSection(session, demo), aboutSection());
}

// 🎁 Quà cả đội + thông báo một lần (Worker POST /admin/gift, src/gift.js; chạy. Điền sẵn từ src/gift-preset.js.
// Bước 1 "Xem thử" (dryRun, không ghi): danh sách người nhận / bị loại / ví mới, tổng 🪷. Bước 2 "Gửi quà" chỉ bật sau khi xem thử, hỏi xác nhận.
// Chạy lại cùng mã quà không cộng đôi (ref UNIQUE). Demo: không gọi máy chủ.
function giftSection(session, demo) {
  const P = GIFT_PRESET, msg = h('div', { className: 'msg' }), say = (t, k = '') => { msg.textContent = t; msg.className = `msg ${k}`; };
  const id = h('input', { type: 'text', value: P.id, style: 'width:170px', readOnly: true, disabled: true, title: 'Mã quà cố định (src/gift-preset.js): cùng mã thì mỗi người chỉ nhận một lần' }), amount = h('input', { type: 'text', className: 'hm', value: String(P.amount), style: 'width:70px' });
  const ex = h('input', { type: 'text', className: 'wide', value: P.exclude.join(', ') });
  const title = h('input', { type: 'text', className: 'wide', value: P.notice.title }), body = h('textarea', { value: P.notice.body }), btn = h('input', { type: 'text', value: P.notice.btn, style: 'width:140px' });
  const out = h('div', { className: 'preview', hidden: true });
  const look = h('button', { className: 'b', type: 'button', text: '👀 Xem thử (không ghi)' }), go = h('button', { className: 'b go', type: 'button', text: '🎁 Gửi quà', disabled: true });
  const st = () => import('./pet/store.js').then((m) => m.sharedStore(session));
  let last = null; // kết quả xem thử gần nhất (số người cho câu xác nhận)
  const req = (dryRun) => ({ id: P.id, amount: Number(amount.value), exclude: ex.value.split(/[\s,;]+/).filter(Boolean), dryRun, notice: { title: title.value, body: body.value, btn: btn.value, days: P.notice.days } });
  const call = async (b) => demo ? { dryRun: b.dryRun, granted: [{ email: 'demo1@example.test', name: 'Người A', newWallet: true }], excluded: b.exclude.map((e) => ({ email: e })), skipped: [], total: b.amount, rosterSize: 2 } : (await st()).call('POST', '/admin/gift', b);
  const show = (r) => {
    const names = (a) => a.map((x) => x.name ? `${x.name} (${x.email})` : x.email).join(', ') || '—';
    out.replaceChildren(
      h('div', { text: `${r.dryRun ? 'XEM THỬ, chưa ghi' : 'ĐÃ GỬI'}: ${r.granted.length} người × ${Number(r.amount ?? amount.value).toLocaleString('vi-VN')} 🪷 = ${Number(r.total).toLocaleString('vi-VN')} 🪷 (danh sách thành viên máy chủ: ${r.rosterSize} người)` }),
      h('div', { text: `Nhận: ${names(r.granted)}` }),
      h('div', { text: `Ví mới (chưa từng mở Vườn Pet): ${names(r.granted.filter((x) => x.newWallet))}` }),
      h('div', { text: `Bị loại: ${names(r.excluded)}` }),
      h('div', { text: `Bỏ qua (đã nhận / ngoài danh sách): ${names(r.skipped)}` }),
      r.ledgerCount != null ? h('div', { text: `Sổ: ${r.ledgerCount} dòng quà, tổng ${Number(r.ledgerSum).toLocaleString('vi-VN')} 🪷` }) : '');
    out.hidden = false;
  };
  const errOf = (e) => e?.code === 'exclude-unknown' ? `Email loại trừ không có trong danh sách: ${(e.data?.unknown || []).join(', ')}` : e?.code === 'admin' ? 'Chỉ admin' : `Lỗi: ${e?.code || e?.message || e}`;
  look.onclick = async () => { look.disabled = true; say('Đang xem thử…'); try { const r = await call(req(true)); last = r; show(r); go.disabled = !r.granted.length; say(r.granted.length ? 'Kiểm danh sách rồi bấm Gửi quà.' : 'Không còn ai cần gửi (đã nhận hết).', 'ok'); } catch (e) { say(errOf(e), 'err'); } finally { look.disabled = false; } };
  go.onclick = async () => {
    const b = req(false);
    const n = last?.granted?.length || 0;
    if (!confirm(`Gửi quà thật: ${n} người × ${b.amount.toLocaleString('vi-VN')} = ${(n * b.amount).toLocaleString('vi-VN')} 🪷, mỗi người chỉ nhận một lần (mã ${P.id}), và bật thông báo?\nMuốn lùi phải ghi dòng trừ, không xoá sổ.`)) return;
    go.disabled = look.disabled = true; say('Đang gửi…');
    try { const r = await call(b); show(r); say(`Đã gửi ${r.granted.length} người. Thông báo hiện ở lần mở app kế tiếp (hoặc trong ≤ 10 phút nếu đang mở).`, 'ok'); } catch (e) { say(errOf(e), 'err'); go.disabled = false; } finally { look.disabled = false; }
  };
  [amount, ex, title, body, btn].forEach((el) => el.addEventListener('input', () => { go.disabled = true; }));
  return h('section', {}, h('h3', { text: '🎁 Quà Công Đức cả đội + thông báo' }),
    h('div', { className: 'muted', text: 'Người nhận = mọi thành viên (kể cả admin), trừ email loại trừ. Mỗi người một dòng sổ, ngoài mọi trần; cùng mã quà thì chạy lại không cộng đôi.' }),
    h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Mã quà:' }), id, h('span', { className: 'muted', text: '🪷 mỗi người:' }), amount),
    h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Loại trừ (email):' }), ex),
    h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Tiêu đề:' }), title), body,
    h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Nút:' }), btn),
    h('div', { className: 'row' }, look, go, msg), out);
}
