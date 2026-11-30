// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ❌⭕ Sảnh Caro: nhiều bàn người với người cùng lúc (UX; vận hành duyệt; -s).
// Mở từ bàn caro ở Am Tình Duyên (Space) hoặc menu 🎮 Game "❌⭕ Caro online" ở bất kỳ đâu. Lớp phủ HTML, không ghế 3D, 0 tam giác.
// KHÔNG kiểu tin relay mới, KHÔNG sửa relay / Convex: danh sách bàn đọc từ relay.people (act của tin vị trí sẵn có: chủ chờ 'caro:wait', chủ đang chơi 'caro:play',
// khách 'caro:in' không liệt kê); vào bàn = tin co 'ask' tới chủ (tb chung 'caro', ván tách bằng mid / from / to); xem = 'sync' tới chủ (≤ 2 người xem / bàn).
// Sảnh giữ watch 'co:caro' lúc mở (1 tin bật + 1 tin tắt). Ván chạy trong play.js (đồng hồ 5 phút + 3 s, Elo người caro như bàn cũ). Mọi tên gán bằng textContent.
import { injectCss } from '../../css/inject.js';
import { coWatch } from './net.js';
import * as R from './rank.js';

export const MAX_TABLES = 10, ACT_GAP_MS = 2_000; // trần 10 bàn đồng thời; tạo / huỷ bàn cách nhau ≥ 2 s (mỗi lần đổi act = 1 tin)
// people: Map tên → pos (relay.people). Trả { wait: [tên], play: [tên] } theo act của chủ bàn (bỏ chính mình), xếp theo tên cho ổn định.
export function listTables(people, me) {
  const wait = [], play = [];
  for (const [n, p] of people || []) { if (n === me) continue; if (p?.act === 'caro:wait') wait.push(n); else if (p?.act === 'caro:play') play.push(n); }
  return { wait: wait.sort(), play: play.sort() };
}
// Khoá theo hạn mức relay / trần bàn / nhịp đổi act. budget: 0..1 (relay.saving = 1). Trả { pvp (được chơi người), create, join, why }.
export function locks({ people, budget = 0, tables = 0, sinceAct = 1e9 }) {
  if (!people || budget >= 0.95) return { pvp: false, create: false, join: false, why: 'Relay đang tiết kiệm hoặc chưa nối, hôm nay chơi với máy nhé' };
  if (budget >= 0.85) return { pvp: true, create: false, join: false, why: '⚔ Tạm khoá tạo / vào bàn hôm nay (hạn mức relay), vẫn xem được' };
  if (tables >= MAX_TABLES) return { pvp: true, create: false, join: true, why: 'Sảnh đầy 10 bàn, vào bàn đang chờ, xem hoặc chơi với máy' };
  return { pvp: true, create: sinceAct >= ACT_GAP_MS, join: true, why: '' };
}

const CSS = `.cs-ov{position:fixed;inset:0;z-index:79;background:#0f172acc;display:flex;align-items:center;justify-content:center;font-family:Inter,"Segoe UI",system-ui,sans-serif;user-select:none}
.cs-ov[hidden]{display:none}
.cs-ov button{font:inherit;cursor:pointer;border:0}
.cs-box{width:min(830px,calc(100vw - 32px));max-height:calc(100vh - 40px);overflow:auto;background:#fffaf0;color:#431407;border:4px solid var(--c);border-radius:24px;padding:18px 22px;box-shadow:0 24px 60px #000a}
.cs-hd{display:flex;align-items:center;gap:10px}.cs-hd h2{margin:0;font-size:24px;font-weight:900;color:var(--c)}
.cs-me{margin-left:auto;font-weight:800;font-size:14px;white-space:nowrap}
.cs-chip{background:#fde68a;border-radius:10px;padding:1px 8px;font-weight:900;font-size:13px;margin-left:6px}
.cs-sub,.cs-ft,.cs-why{font-size:13px;font-weight:700;opacity:.75;margin-top:4px}
.cs-why{opacity:1;color:#b45309}
.cs-bt{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0 10px}
.cs-b{background:#fff7ed;color:#7c2d12;border-radius:12px;padding:10px 16px;font-weight:800;font-size:15px;box-shadow:0 3px 0 #0003}
.cs-b.p{background:var(--c);color:#fff}.cs-b:disabled{opacity:.45;cursor:not-allowed}
.cs-n{font-weight:900;font-size:16px;margin:6px 0}
.cs-ls{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:10px}
.cs-t{display:flex;align-items:center;gap:12px;border:2px solid #86efac;border-radius:16px;padding:10px 12px;background:#fff}
.cs-t.pl{border-color:#bfdbfe}.cs-ic{width:40px;height:40px;border-radius:12px;background:#fdf2f8;display:grid;place-items:center;font-size:20px;flex:none}
.cs-nm{font-weight:900;font-size:16px}.cs-st{font-size:12.5px;font-weight:800;color:#16a34a}.cs-t.pl .cs-st{color:#2563eb}
.cs-t .cs-b{margin-left:auto;padding:7px 12px;font-size:14px}.cs-t:not(.pl) .cs-b{background:#16a34a;color:#fff}
.cs-emp{font-weight:700;opacity:.7;padding:14px 4px}`;

const elx = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
const bx = (txt, cls, fn) => { const x = elx('button', `cs-b ${cls}`, txt); x.onclick = fn; return x; };

// o: { relay, session, name, lockWalk(on), setAct(a) (đặt / xoá act caro của mình + 1 tin vị trí), am: { c, t }, onClose() }
export function openLobby(o) {
  injectCss('den-co-sanh', CSS);
  const me = o.name || 'Bạn', relay = o.relay || null, am = o.am || { c: '#db2777', t: '💗 Am Tình Duyên' };
  const ov = elx('div', 'cs-ov'), box = elx('div', 'cs-box'); ov.style.setProperty('--c', am.c); ov.append(box); document.body.append(ov);
  o.lockWalk?.(true);
  const peopleOk = () => (relay?.connected && !relay.blocked && relay.has?.('co') ? relay.people : null);
  const budget = () => (relay?.saving ? 1 : Number(relay?.budget) || 0);
  let watching = false, game = null, closed = false, key = '', note = '', noteT = 0, actAt = -1e9;
  const watch = (on) => { if (on === watching || !peopleOk()) return; watching = on; coWatch(relay, 'caro', on); };
  watch(true);
  const setAct = (a) => { actAt = Date.now(); o.setAct?.(a); };
  const say = (t) => { note = t || ''; clearTimeout(noteT); if (note) noteT = setTimeout(() => { note = ''; draw(true); }, 6000); draw(true); };

  async function play(entry, host) {
    if (game) return;
    ov.hidden = true; game = true;
    try {
      const { openPlay } = await import('./play.js');
      if (closed) return;
      game = await openPlay({ game: 'caro', am, name: me, session: o.session || null, relay, lockWalk: () => {},
        lobby: { entry, host, people: peopleOk, setAct }, onClose: (n) => { game = null; if (closed) return; ov.hidden = false; watch(true); say(n); } });
    } catch (e) { console.warn('[sanh]', e); game = null; ov.hidden = false; say('Không mở được bàn, thử lại nhé'); }
  }
  function draw(force) {
    if (closed || game) return;
    const pp = peopleOk(), { wait, play: pl } = listTables(pp, me), L = locks({ people: pp, budget: budget(), tables: wait.length + pl.length, sinceAct: Date.now() - actAt });
    const k = `${wait}|${pl}|${L.create}|${L.join}|${L.pvp}|${note}|${R.top() ? 1 : 0}`;
    if (!force && k === key) return; key = k; box.textContent = '';
    const hd = elx('div', 'cs-hd'); hd.append(elx('h2', '', `❌⭕ Sảnh Caro · ${am.t.replace(/^\S+ /, '')}`));
    const mi = elx('div', 'cs-me', 'Elo caro của bạn'); mi.append(elx('span', 'cs-chip', R.eloOff() ? 'tắt' : String(R.myElo('caro', 'p')))); hd.append(mi);
    box.append(hd, elx('div', 'cs-sub', 'Nhiều bàn cùng lúc · 5 phút + 3 s mỗi nước · tính Elo người · mở được từ bàn caro hoặc menu Game'));
    const bt = elx('div', 'cs-bt'), cb = bx('➕ Tạo bàn mới (chờ người vào)', 'p', () => play('host')), qb = bx('⚡ Vào bàn đang chờ bất kỳ', '', () => { const n = wait[Math.floor(Math.random() * wait.length)]; if (n) play('join', n); });
    cb.disabled = !L.create; qb.disabled = !L.join || !wait.length; bt.append(cb, qb, bx('🤖 Chơi với máy', '', () => play('bot')), bx('🏆 Xếp hạng', '', () => import('../../xephang.js').then((m) => m.openRank('co:caro'))), bx('✖ Đóng (Esc)', '', close));
    box.append(bt);
    if (note || L.why) box.append(elx('div', 'cs-why', note || L.why));
    box.append(elx('div', 'cs-n', `${wait.length + pl.length} bàn đang mở · ${wait.length} bàn chờ người`));
    const ls = elx('div', 'cs-ls');
    for (const n of wait) { const r = elx('div', 'cs-t'), tx = elx('div'), nm = elx('div', 'cs-nm', n), e = R.eloByName('caro', n); if (e != null) nm.append(elx('span', 'cs-chip', String(e)));
      tx.append(nm, elx('div', 'cs-st', 'chờ người')); const b = bx('⚔ Vào chơi', '', () => play('join', n)); b.disabled = !L.join; r.append(elx('div', 'cs-ic', '⏳'), tx, b); ls.append(r); }
    for (const n of pl) { const r = elx('div', 'cs-t pl'), tx = elx('div'); tx.append(elx('div', 'cs-nm', n), elx('div', 'cs-st', 'đang chơi')); const b = bx('👀 Xem', '', () => play('watch', n)); b.disabled = !L.pvp; r.append(elx('div', 'cs-ic', '👀'), tx, b); ls.append(r); }
    if (!wait.length && !pl.length) ls.append(elx('div', 'cs-emp', pp ? 'Chưa có bàn nào. Bấm ➕ Tạo bàn mới rồi rủ mọi người vào nhé.' : 'Không đọc được danh sách bàn lúc này.'));
    box.append(ls, elx('div', 'cs-ft', 'Bàn tạo xong ai cũng thấy trong sảnh (không cần ngồi cạnh nhau) · chờ quá 3 phút không ai vào thì bàn tự đóng · mỗi người 1 bàn một lúc · mỗi bàn tối đa 2 người xem'));
  }
  const tick = setInterval(() => draw(false), 1000);
  const offs = [relay?.onPeople?.(() => draw(false)), relay?.onStatus?.((up) => { watching = false; if (up) watch(true); draw(true); })]; // nối lại relay: kênh watch mất phía relay, bật lại (1 tin)
  // 🏆 Xếp hạng (cửa sổ chung src/xephang.js) đang mở: Esc đóng lớp trên cùng trước, lần sau mới đóng sảnh
  function onKey(e) { if (closed || game || document.querySelector('.xh-back')) return; e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === ' ') e.preventDefault(); }
  addEventListener('keydown', onKey, true);
  function close() {
    if (closed) return; closed = true; clearInterval(tick); clearTimeout(noteT); for (const f of offs) f?.();
    if (game?.close) game.close(); watch(false); o.setAct?.(null);
    removeEventListener('keydown', onKey, true); ov.remove(); o.lockWalk?.(false); o.onClose?.();
  }
  R.loadTop(o.session || null).then(() => draw(true)).catch(() => {});
  draw(true);
  return { close, get open() { return !closed; }, get inGame() { return !!game; }, draw };
}
