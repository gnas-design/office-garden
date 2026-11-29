// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trang cài đặt admin đợt 1: chủ sản phẩm tự đổi giờ khoá, nhóm bị khoá, người được
// miễn, chữ màn khoá + dòng nhắc; có hiệu lực ngay. Chunk lười (main.js import() khi bấm ⚙️, chỉ admin thấy nút).
// Máy chủ (convex/settings.js) mới là nơi kiểm quyền + hợp lệ; ở đây chỉ là form. Chữ chủ sản phẩm nhập và dữ liệu nhật ký CHỈ vào DOM qua
// textContent / value (bảo mật điểm 6), không bao giờ innerHTML. `?admindemo` trên localhost: form với dữ liệu giả, không gọi máy chủ.
import { injectCss } from './css/inject.js';
import { snowCfg, hhmm } from './season/snow-rules.js';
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

const DAYS = [[1, 'T2'], [2, 'T3'], [3, 'T4'], [4, 'T5'], [5, 'T6'], [6, 'T7'], [0, 'CN']];
const vnDate = (t) => new Date(t + 7 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');
const errText = (e) => String(e?.data ?? e?.message ?? e).replace(/^.*ConvexError:\s*/, '');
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
/** api: { get(), log(), save(cfg, confirm) } → Promise; demo: dữ liệu giả. */
export function openAdminSettings(session, { demo = false } = {}) {
  if (open) { open.focus?.(); return; }
  const api = demo ? demoApi() : {
    get: () => session.client.query('settings:get', { token: session.token }),
    log: () => session.client.query('settings:log', { token: session.token }),
    save: (cfg, confirm) => session.client.mutation('settings:save', { token: session.token, cfg, ...(confirm ? { confirm: true } : {}) }),
    session,
  };
  const box = h('div', { className: 'adm-set panel', role: 'dialog', 'aria-label': 'Cài đặt khoá đăng nhập' });
  open = box; document.body.append(box);
  const close = () => { box.remove(); open = null; removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  box.append(h('h2', {}, '⚙️ Cài đặt khoá đăng nhập', h('button', { className: 'x', title: 'Đóng', text: '✕', onclick: close })), h('div', { className: 'muted', text: 'Đang tải…' }));
  Promise.all([api.get(), api.log()]).then(([g, logs]) => render(box, api, g, logs, close, demo)).catch((e) => { box.lastChild.textContent = `Không tải được: ${errText(e)}`; });
}

function render(box, api, g, logs, close, demo, flash = null, session = api.session) {
  let cfg = structuredClone(g.cfg);
  box.replaceChildren(h('h2', {}, '⚙️ Cài đặt khoá đăng nhập', h('button', { className: 'x', title: 'Đóng', text: '✕', onclick: close })));
  if (demo) box.append(h('div', { className: 'demo', text: 'DEMO trên localhost: dữ liệu giả, không gọi máy chủ, không lưu thật.' }));
  box.append(h('div', { className: 'muted', text: g.source === 'config'
    ? 'Đang chạy theo team.config.json (chưa lưu lần nào). Form điền sẵn đúng trạng thái đang chạy, kể cả người được miễn.'
    : `Lưu lần cuối ${vnDate(g.updatedAt)} bởi ${g.updatedBy}. Đã có bản ghi: danh sách miễn chỉ lấy từ đây.` }));

  // --- Chế độ + lịch ---
  const modeSec = h('section', {}, h('h3', { text: '⏰ Khoá theo giờ (giờ VN)' }));
  const modeRow = h('div', { className: 'row' });
  for (const [m, label] of [['schedule', 'Khoá trong các khung giờ dưới'], ['off', 'Tắt: không khoá ai']]) {
    modeRow.append(h('label', { className: 'chip' }, h('input', { type: 'radio', name: 'adm-mode', value: m, checked: cfg.mode === m, onchange: () => { cfg.mode = m; paint(); } }), label));
  }
  const dayRow = h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Ngày:' }));
  for (const [d, label] of DAYS) dayRow.append(h('label', { className: 'chip' }, h('input', { type: 'checkbox', checked: cfg.weekdays.includes(d), onchange: (e) => { cfg.weekdays = e.target.checked ? [...cfg.weekdays, d] : cfg.weekdays.filter((x) => x !== d); paint(); } }), label));
  const winBox = h('div', { className: 'row' });
  const drawWins = () => {
    winBox.replaceChildren(h('span', { className: 'muted', text: 'Khung:' }));
    cfg.windows.forEach((w, i) => {
      const inp = (k) => h('input', { type: 'text', className: 'hm', value: w[k], maxLength: 5, placeholder: 'HH:MM', oninput: (e) => { w[k] = e.target.value.trim(); paint(false); } });
      winBox.append(h('span', { className: 'row' }, inp('from'), '–', inp('to'), h('button', { className: 'b del', type: 'button', title: 'Bỏ khung', text: '✕', onclick: () => { cfg.windows.splice(i, 1); drawWins(); paint(); } })));
    });
    if (cfg.windows.length < g.limits.windows) winBox.append(h('button', { className: 'b', type: 'button', text: '+ Thêm khung', onclick: () => { cfg.windows.push({ from: '09:00', to: '12:00' }); drawWins(); paint(); } }));
  };
  drawWins();
  modeSec.append(modeRow, dayRow, winBox, h('div', { className: 'muted', text: 'Khung [từ, tới): giờ "tới" là vào được. Khoá cả ngày thì đặt 00:00–24:00. Không qua nửa đêm, không chồng, tối đa 6 khung.' }));

  // --- Nhóm ---
  const grpSec = h('section', {}, h('h3', { text: '👥 Nhóm bị khoá' }));
  const chips = (list, key, label) => h('div', { className: 'row' }, h('span', { className: 'muted', text: label }),
    list.map((x) => h('label', { className: 'chip' }, h('input', { type: 'checkbox', checked: cfg[key].includes(x), onchange: (e) => { cfg[key] = e.target.checked ? [...cfg[key], x] : cfg[key].filter((y) => y !== x); paint(); } }), x)));
  grpSec.append(chips(g.offices, 'offices', 'Văn phòng:'), chips(g.roles, 'roles', 'Vai trò:'));
  if (g.fixedBlocked.length) grpSec.append(h('div', { className: 'muted', text: `Khoá riêng trong team.config.json (không sửa ở đây): ${g.fixedBlocked.join(', ')}` }));

  // --- Miễn ---
  const exSec = h('section', {}, h('h3', { text: '✅ Người được miễn (vẫn vào được dù thuộc nhóm khoá)' }));
  const peopleBox = h('div', { className: 'people' });
  const inGroup = (p) => cfg.offices.includes(p.office) || cfg.roles.includes(p.role);
  const drawPeople = () => {
    const list = g.people.filter((p) => !p.admin).sort((a, b) => (inGroup(b) - inGroup(a)) || a.name.localeCompare(b.name, 'vi'));
    peopleBox.replaceChildren(...list.map((p) => h('label', { className: inGroup(p) ? 'hit' : '', title: `${p.email} · ${p.office} · ${p.role}` },
      h('input', { type: 'checkbox', checked: cfg.exempt.includes(p.email), onchange: (e) => { cfg.exempt = e.target.checked ? [...cfg.exempt, p.email] : cfg.exempt.filter((x) => x !== p.email); paint(false); } }),
      `${p.name} · ${p.office} · ${p.role}`)));
  };
  exSec.append(h('div', { className: 'muted', text: 'Tên vàng = đang thuộc nhóm bị khoá. Admin luôn vào được nên không có trong danh sách.' }), peopleBox);

  // --- Chữ ---
  const txSec = h('section', {}, h('h3', { text: '💬 Chữ trên màn khoá' }));
  const lock = h('input', { type: 'text', className: 'wide', maxLength: g.limits.text, value: cfg.lockText, placeholder: 'Để trống = chữ mặc định', oninput: (e) => { cfg.lockText = e.target.value; paint(false); } });
  const note = h('input', { type: 'text', className: 'wide', maxLength: g.limits.text, value: cfg.notice, placeholder: 'Dòng nhắc thêm (để trống = không có)', oninput: (e) => { cfg.notice = e.target.value; paint(false); } });
  const until = h('input', { type: 'date', value: cfg.noticeUntil, oninput: (e) => { cfg.noticeUntil = e.target.value; paint(false); } });
  const pvWhen = h('div'), pvNote = h('div');
  txSec.append(h('div', { className: 'muted', text: 'Viết HH:MM ở chỗ muốn hiện giờ mở lại. Tối đa 200 ký tự.' }), lock,
    h('div', { className: 'row' }, note), h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Dòng nhắc hiện tới hết ngày:' }), until, h('span', { className: 'muted', text: `(tối đa ${g.limits.aheadDays} ngày tới)` })),
    h('div', { className: 'preview' }, h('b', { text: '⏰ Giờ vàng làm việc đã đến!' }), pvWhen, pvNote));

  // --- Lưu ---
  const msg = h('div', { className: 'msg' });
  const impact = h('span', { className: 'muted' });
  const saveBtn = h('button', { className: 'b go', type: 'button', text: '💾 Lưu (có hiệu lực ngay)' });
  const foot = h('div', { className: 'foot' }, saveBtn, impact);
  const say = (t, kind = '') => { msg.textContent = t; msg.className = `msg ${kind}`; };
  saveBtn.onclick = async () => {
    saveBtn.disabled = true; say('Đang lưu…');
    const body = { ...cfg, weekdays: [...new Set(cfg.weekdays)], lockText: cfg.lockText || '' };
    try {
      let r = await api.save(body, false);
      if (r.needConfirm) {
        if (!confirm(`Lưu cài đặt này sẽ khoá ${r.impact.people} người, ${r.impact.hours} giờ / ngày (quá ngưỡng ${g.limits.confirmPeople} người hoặc ${g.limits.confirmHours} giờ). Chắc chắn lưu?`)) { say('Chưa lưu.'); return; }
        r = await api.save(body, true);
      }
      if (r.unchanged) { say('Không có gì thay đổi.', 'ok'); return; }
      const done = `Đã lưu lúc ${vnDate(Date.now()).slice(11)}: khoá ${r.impact.people} người, ${r.impact.hours} giờ / ngày. Có hiệu lực ngay.`;
      say(done, 'ok');
      const [g2, l2] = await Promise.all([api.get(), api.log()]);
      render(box, api, g2, l2, close, demo, done);
    } catch (e) { say(errText(e), 'err'); } finally { saveBtn.disabled = false; }
  };

  // --- Nhật ký ---
  const logSec = h('section', {}, h('h3', { text: '📜 Nhật ký (20 lần lưu gần nhất)' }));
  const sum = (a, b) => {
    if (!b) return 'Về lại team.config.json (vận hành, CLI)';
    if (!a) return 'Lưu lần đầu (trước đó theo team.config.json)';
    const ch = [];
    if (a.mode !== b.mode) ch.push(`chế độ ${a.mode} → ${b.mode}`);
    if (a.weekdays.join() !== b.weekdays.join()) ch.push('ngày');
    const ws = (x) => x.windows.map((w) => `${w.from}–${w.to}`).join(', ');
    if (ws(a) !== ws(b)) ch.push(`khung ${ws(a) || '∅'} → ${ws(b) || '∅'}`);
    if (a.offices.join() !== b.offices.join() || a.roles.join() !== b.roles.join()) ch.push('nhóm');
    if (a.exempt.join() !== b.exempt.join()) ch.push('người miễn');
    if (a.lockText !== b.lockText || a.notice !== b.notice || a.noticeUntil !== b.noticeUntil) ch.push('chữ');
    return ch.join(' · ') || 'không đổi';
  };
  if (!logs.length) logSec.append(h('div', { className: 'muted', text: 'Chưa có lần lưu nào.' }));
  else logSec.append(h('table', {}, h('tr', {}, h('th', { text: 'Lúc' }), h('th', { text: 'Ai' }), h('th', { text: 'Đổi gì' }), h('th')),
    logs.map((r) => h('tr', {}, h('td', { text: vnDate(r.at) }), h('td', { text: r.by }), h('td', { className: 'sum', text: sum(r.prev, r.next) }),
      h('td', {}, h('button', { className: 'b', type: 'button', text: '↩ Bản trước', disabled: !r.prev, title: r.prev ? 'Nạp giá trị trước lần lưu này vào form (bấm Lưu để áp dụng)' : 'Trước đó là team.config.json: muốn về config thì nhờ vận hành (CLI)',
        onclick: () => { cfg = structuredClone(r.prev); render2(); say('Đã nạp bản trước vào form. Kiểm lại rồi bấm Lưu để áp dụng.'); } }))))));

  const render2 = () => { // nạp lại giá trị form từ cfg (quay về bản trước)
    modeRow.querySelectorAll('input').forEach((i) => { i.checked = i.value === cfg.mode; });
    dayRow.querySelectorAll('input').forEach((i, k) => { i.checked = cfg.weekdays.includes(DAYS[k][0]); });
    grpSec.querySelectorAll('.row').forEach((row, ri) => row.querySelectorAll('input').forEach((i) => { i.checked = cfg[ri ? 'roles' : 'offices'].includes(i.parentElement.textContent); }));
    lock.value = cfg.lockText; note.value = cfg.notice; until.value = cfg.noticeUntil;
    drawWins(); paint();
  };
  function paint(people = true) {
    const off = cfg.mode === 'off';
    for (const el of [dayRow, winBox]) el.style.opacity = off ? 0.45 : 1;
    if (people) drawPeople();
    const t = cfg.lockText.trim(), sample = '12:00';
    pvWhen.textContent = t ? t.split('HH:MM').join(sample) : `Office Garden tạm nghỉ trong giờ làm việc, hẹn gặp bạn lúc ${sample} nhé.`;
    pvNote.textContent = cfg.notice.trim(); pvNote.hidden = !cfg.notice.trim();
    const n = g.people.filter((p) => !p.admin && !cfg.exempt.includes(p.email) && (inGroup(p) || g.fixedBlocked.includes(p.email))).length;
    const hrs = off || !cfg.weekdays.length ? 0 : cfg.windows.reduce((s, w) => { const m = (x) => (/^\d\d:\d\d$/.test(x) ? +x.slice(0, 2) * 60 + +x.slice(3) : 0); return s + Math.max(0, m(w.to) - m(w.from)); }, 0) / 60;
    impact.textContent = off ? 'Tắt: không khoá ai.' : `Ước tính: khoá ${n} người, ${Math.round(hrs * 100) / 100} giờ / ngày (máy chủ đếm lại khi lưu). Đang có hiệu lực: ${g.impact.people} người, ${g.impact.hours} giờ / ngày.`;
  }
  paint();
  if (flash) say(flash, 'ok');
  box.append(modeSec, grpSec, exSec, txSec, msg, foot, logSec, giftSection(session, demo), snowSection(session, demo), wishSection(session, demo), aboutSection());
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
    h('div', { className: 'muted', text: 'Người nhận = mọi thành viên (kể cả đang khoá đăng nhập, kể cả admin), trừ email loại trừ. Mỗi người một dòng sổ, ngoài mọi trần; cùng mã quà thì chạy lại không cộng đôi.' }),
    h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Mã quà:' }), id, h('span', { className: 'muted', text: '🪷 mỗi người:' }), amount),
    h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Loại trừ (email):' }), ex),
    h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Tiêu đề:' }), title), body,
    h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Nút:' }), btn),
    h('div', { className: 'row' }, look, go, msg), out);
}

// ⛄ Ném Tuyết (backend 8e, làn 0): bật / tắt, 🪷 mỗi lần đóng băng, trần ngày, trần mỗi cặp, khung giờ VN. Lưu ở Worker pet (kv 'snow-cfg', POST /admin/snow-cfg),
// Worker kẹp lại (🪷 0–10, ngày 0–20, cặp 0–3), có hiệu lực trong ≤ 1 phút. Demo: chỉ trong tab.
const parseHm = (x) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(x).trim()); return m && +m[1] <= 24 && +m[2] < 60 ? Math.min(1440, +m[1] * 60 + +m[2]) : null; };
function snowSection(session, demo) {
  const sec = h('section', {}, h('h3', { text: '⛄ Ném tuyết (mùa Noel)' }), h('div', { className: 'muted', text: 'Đang tải…' }));
  let mem = { cfg: snowCfg(null), reward: false };
  const api = demo ? { get: async () => structuredClone(mem), save: async (cfg) => { mem.cfg = snowCfg(cfg); return { cfg: mem.cfg }; } } : (() => {
    const st = () => import('./pet/store.js').then((m) => m.sharedStore(session));
    return { get: async () => (await st()).call('GET', '/snow/me'), save: async (cfg) => (await st()).call('POST', '/admin/snow-cfg', { cfg }) };
  })();
  const draw = (g) => {
    const c = snowCfg(g.cfg), msg = h('div', { className: 'msg' }), say = (t, k = '') => { msg.textContent = t; msg.className = `msg ${k}`; };
    const on = h('input', { type: 'checkbox', checked: !!c.on });
    const num = (v, max) => h('input', { type: 'text', className: 'hm', value: String(v), maxLength: 2, title: `0–${max}` });
    const lotus = num(c.lotus, 10), day = num(c.day, 20), pair = num(c.pair, 3);
    const slots = [0, 1, 2, 3].map((i) => h('input', { type: 'text', className: 'hm', style: 'width:110px', placeholder: 'HH:MM–HH:MM', value: c.slots[i] ? `${hhmm(c.slots[i][0])}–${hhmm(c.slots[i][1])}` : '' }));
    const save = h('button', { className: 'b go', type: 'button', text: '💾 Lưu ném tuyết' });
    save.onclick = async () => {
      const sl = []; for (const el of slots) { const v = el.value.trim(); if (!v) continue; const [a, b] = v.split(/[–-]/).map(parseHm); if (a == null || b == null || a >= b) { say(`Khung "${v}" chưa đúng dạng HH:MM–HH:MM`, 'err'); return; } sl.push([a, b]); }
      const cfg = { on: on.checked ? 1 : 0, lotus: Number(lotus.value), day: Number(day.value), pair: Number(pair.value), slots: sl };
      save.disabled = true; say('Đang lưu…');
      try { const r = await api.save(cfg); g = { ...g, cfg: r.cfg }; sec.replaceChildren(...draw(g)); sec.querySelector('.msg').textContent = 'Đã lưu (máy chủ kẹp số ngoài giới hạn về mặc định), có hiệu lực trong 1 phút.'; sec.querySelector('.msg').className = 'msg ok'; }
      catch (e) { say(errText(e), 'err'); } finally { save.disabled = false; }
    };
    return [h('h3', { text: '⛄ Ném tuyết (mùa Noel 14/11–31/12)' }),
      h('div', { className: 'muted', text: g.reward ? 'Thưởng 🪷 đang bật (vé relay đã có khoá).' : 'Thưởng 🪷 chưa bật (chưa đặt khoá SNOW_SECRET hoặc 🪷 / trần = 0): chỉ chơi cho vui.' }),
      h('div', { className: 'row' }, h('label', { className: 'chip' }, on, 'Bật nút ⛄'), h('span', { className: 'muted', text: '🪷 / lần (0–10):' }), lotus, h('span', { className: 'muted', text: 'Trần lần / ngày (0–20):' }), day, h('span', { className: 'muted', text: 'Mỗi cặp / ngày (0–3):' }), pair),
      h('div', { className: 'row' }, h('span', { className: 'muted', text: 'Khung giờ VN:' }), ...slots),
      h('div', { className: 'row' }, save, msg)];
  };
  api.get().then((g) => { mem = demo ? mem : g; sec.replaceChildren(...draw(g)); }).catch((e) => { sec.lastChild.textContent = `Không tải được cài đặt ném tuyết: ${errText(e)}`; });
  return sec;
}

// 🎐 Thẻ nguyện vọng (Bảng Nguyện Vọng Thiên Cảnh Đài): 200 thẻ mới nhất kèm email người viết (CHỈ admin; Worker GET /admin/wishes), nút Xoá (POST /admin/wish-del).
// Nội dung người dùng chỉ vào DOM qua textContent. Demo: 2 thẻ giả trong tab.
function wishSection(session, demo) {
  const sec = h('section', {}, h('h3', { text: '🎐 Thẻ nguyện vọng' }), h('div', { className: 'muted', text: 'Đang tải…' }));
  let mem = [{ k: 'wish:0000000000001:demo', n: 'Người A', t: 'Bình an nhé cả nhà', c: 0, at: Date.now() - 60_000, email: 'demo1@example.test' }, { k: 'wish:0000000000002:demo', n: 'Người B', t: 'Hẹn một ngày cà phê lại đủ mặt cả nhóm', c: 2, at: Date.now(), email: 'demo2@example.test' }];
  const api = demo ? { list: async () => ({ list: structuredClone(mem) }), del: async (k) => { mem = mem.filter((x) => x.k !== k); return { ok: true, gone: true }; } } : (() => {
    const st = () => import('./pet/store.js').then((m) => m.sharedStore(session));
    return { list: async () => (await st()).call('GET', '/admin/wishes'), del: async (k) => (await st()).call('POST', '/admin/wish-del', { k }) };
  })();
  const load = () => api.list().then((r) => {
    const msg = h('div', { className: 'msg' }), rows = r.list || [];
    sec.replaceChildren(h('h3', { text: `🎐 Thẻ nguyện vọng (${rows.length} thẻ mới nhất)` }), h('div', { className: 'muted', text: 'Email chỉ admin thấy. Xoá là mất hẳn thẻ (không khôi phục).' }), msg);
    if (!rows.length) { sec.append(h('div', { className: 'muted', text: 'Chưa có thẻ nào.' })); return; }
    sec.append(h('table', {}, h('tr', {}, h('th', { text: 'Lúc' }), h('th', { text: 'Người viết' }), h('th', { text: 'Nội dung' }), h('th')),
      rows.map((w) => h('tr', {}, h('td', { text: vnDate(w.at) }), h('td', { text: `${w.n || '—'}\n${w.email || ''}`, style: 'white-space:pre-line' }), h('td', { text: w.t }),
        h('td', {}, h('button', { className: 'b del', type: 'button', text: 'Xoá', onclick: async (e) => {
          if (!confirm(`Xoá thẻ của ${w.n || w.email}?\n"${w.t}"`)) return;
          e.target.disabled = true;
          try { await api.del(w.k); e.target.closest('tr').remove(); msg.textContent = 'Đã xoá thẻ.'; msg.className = 'msg ok'; } catch (err) { msg.textContent = `Không xoá được: ${err?.code || err?.message || err}`; msg.className = 'msg err'; e.target.disabled = false; }
        } }))))));
  }).catch((e) => { sec.lastChild.textContent = `Không tải được thẻ nguyện vọng: ${e?.code || e?.message || e}`; });
  load();
  return sec;
}

// Dữ liệu giả cho ?admindemo (localhost): giống dạng settings:get / settings:log, lưu trong bộ nhớ tab, không gọi mạng.
function demoApi() {
  const people = [['Người A', 'HN', 'dev'], ['Người B', 'HN', 'qc'], ['Người C', 'HN', 'mkt'], ['Người D', 'HN', 'mktm'], ['Người E', 'HN', 'em'], ['Người F', 'SG', 'hr'], ['Người G', 'HN', 'hrm'], ['Người H', 'SG', 'dev'], ['Người I', 'SG', 'designer'], ['Admin', 'SG', 'pdm']]
    .map(([name, office, role], i) => ({ email: `demo${i + 1}@example.test`, name, office, role, admin: name === 'Admin' }));
  let cfg = { mode: 'schedule', weekdays: [1, 2, 3, 4, 5, 6], windows: [{ from: '09:00', to: '12:00' }, { from: '13:00', to: '18:00' }], offices: ['HN'], roles: ['hr', 'hrm'], exempt: ['demo4@example.test', 'demo5@example.test'], lockText: 'Office Garden tạm nghỉ trong giờ làm việc, hẹn gặp bạn lúc HH:MM nhé.', notice: '🥚 Đừng quên 18:15 hôm nay có pet Píp xuất hiện nhé!', noticeUntil: '2026-10-30' };
  let source = 'config', updatedAt = null; const logs = [];
  const impactOf = (c) => {
    const people_ = c.mode === 'off' ? 0 : people.filter((p) => !p.admin && !c.exempt.includes(p.email) && (c.offices.includes(p.office) || c.roles.includes(p.role))).length;
    const hours = c.mode === 'off' || !c.weekdays.length ? 0 : c.windows.reduce((s, w) => s + (+w.to.slice(0, 2) * 60 + +w.to.slice(3) - (+w.from.slice(0, 2) * 60 + +w.from.slice(3))), 0) / 60;
    return { people: people_, hours, needConfirm: people_ > 20 || hours > 12 };
  };
  const HM = /^(?:([01]\d|2[0-3]):[0-5]\d|24:00)$/;
  return {
    get: async () => ({ source, cfg: structuredClone(cfg), updatedAt, updatedBy: source === 'settings' ? 'demo-admin@example.test' : null, offices: ['HN', 'SG'], roles: ['designer', 'dev', 'em', 'hr', 'hrm', 'mkt', 'mktm', 'pdm', 'qc'], people, fixedBlocked: [], impact: impactOf(cfg), limits: { windows: 6, exempt: 50, text: 200, aheadDays: 60, confirmPeople: 20, confirmHours: 12 } }),
    log: async () => structuredClone(logs.slice(0, 20)),
    save: async (c, confirm) => {
      for (const w of c.windows) if (!HM.test(w.from) || !HM.test(w.to) || w.from >= w.to) throw new Error(`Khung ${w.from}–${w.to}: giờ phải dạng HH:MM và bắt đầu trước kết thúc (demo)`);
      const impact = impactOf(c);
      if (impact.needConfirm && !confirm) return { saved: false, needConfirm: true, impact };
      logs.unshift({ id: String(Date.now()), at: Date.now(), by: 'demo-admin@example.test', prev: source === 'config' ? null : structuredClone(cfg), next: structuredClone(c) });
      cfg = structuredClone(c); source = 'settings'; updatedAt = Date.now();
      return { saved: true, impact };
    },
  };
}
