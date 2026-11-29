// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎱 Lô tô · màn chơi (chunk lười, mở khi Space / bấm bàn lô tô ở Am Công Việc). Thiết kế; UI -l.
// Chỉ chơi với nhau: ≥ 2 người mới bắt đầu; một mình thì "chờ thêm bạn". Vé retro thập niên 2000 (CSS thuần), màu vé người chơi tự chọn
// (localStorage 'den-loto', chỉ máy mình). Chữ người chơi / câu hô gán bằng textContent.
// Elo ("mọi game đối kháng đều có Elo"): người kinh thắng, mọi người còn lại trong ván thua; NGƯỜI THUA báo 1 lần / ván (co:lotoResult qua
// ../co/rank.js, kể cả khi đang giữ chỗ); người kinh không gọi, Elo cộng dần theo từng người thua xác nhận. Bảng Elo lô tô: co:top (cache 10 phút).
import { sfx, kit } from '../../sfx.js';
import { injectCss } from '../../css/inject.js';
import { budgetLevel } from '../../budget.js';
import { ticket, rowState, hoCau, MAU, MAX_VE } from './rules.js';
import { createLotoNet, MIN_NGUOI } from './net.js';
import * as R from '../co/rank.js';

const KEY = 'den-loto', IDLE_MS = 3 * 60_000, SAI_KHOA_MS = 10_000;
// Đóng bảng thì giữ chỗ 30 s (net.park): mở lại trong lúc đó không tốn tin relay (bỏ trần người). lastInput dùng chung cho luật "đang dùng máy".
let parked = null, lastInput = Date.now();
// Elo: báo theo seed (mỗi ván 1 lần), kết quả ván gần nhất hiện ở dòng trạng thái; ui = màn đang mở (null khi đã đóng / đang giữ chỗ)
const reported = new Set(); let lastElo = null, ui = null;
const sgn = (d) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0');
function reportElo(session, me, x) {
  if (!x || x.spect || !me || !x.ps.includes(me) || reported.has(x.sd)) return;
  reported.add(x.sd); if (reported.size > 50) reported.clear();
  if (x.w === me) { // người kinh: không báo kết quả; đọc lại bảng một lần sau 15 s (người thua đã báo xong) để thấy Elo mới
    lastElo = { sd: x.sd, txt: 'Elo lô tô cộng dần khi các bạn khác xác nhận' }; ui?.();
    setTimeout(() => R.loadTop(session, true).then(() => { lastElo = { sd: x.sd, txt: `Elo lô tô ${R.myElo('loto', 'p')}` }; ui?.(); }), 15_000); return;
  }
  const ps = [...new Set([me, x.w, ...x.ps.slice().sort()])].slice(0, 40); // máy chủ nhận ≤ 40 tên
  R.reportLoto(session, { sd: x.sd, w: x.w, v: x.v, r: x.r, k: x.k, ps }).then((res) => {
    lastElo = { sd: x.sd, txt: Number.isFinite(res.delta) && Number.isFinite(res.elo) ? `Elo lô tô ${res.before} → ${res.elo} (${sgn(res.delta)})` : R.why(res, { opp: x.w }) }; ui?.();
  });
}
const usingPc = () => (typeof document === 'undefined' || !document.hidden) || Date.now() - lastInput < IDLE_MS;
const readPref = () => { try { const p = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ve: p.ve >= 1 && p.ve <= MAX_VE ? p.ve | 0 : 2, mau: p.mau >= 0 && p.mau < MAU.length ? p.mau | 0 : 0, auto: p.auto !== false, w: p.w | 0, n: p.n | 0 }; } catch { return { ve: 2, mau: 0, auto: true, w: 0, n: 0 }; } };
const writePref = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* chế độ riêng tư */ } };

function snd(name, n = 45) {
  if (!sfx.on || !kit.audio()) return;
  const { note, hiss } = kit;
  if (name === 'so') { hiss({ dur: 0.18, vol: 0.12, type: 'bandpass', f: 2400, q: 2, attack: 0.005 }); note(520 + n * 6, { at: 0.12, dur: 0.12, type: 'triangle', vol: 0.18 }); } // lách cách lồng cầu + "ting"
  else if (name === 'tap') note(880, { dur: 0.05, type: 'triangle', vol: 0.12 });
  else if (name === 'cho') note(660, { dur: 0.1, type: 'sine', vol: 0.14 });
  else if (name === 'win') { note(784, { dur: 0.16, vol: 0.22 }); note(988, { at: 0.12, dur: 0.16, vol: 0.22 }); note(1319, { at: 0.24, dur: 0.4, vol: 0.24 }); }
  else if (name === 'sai') note(220, { dur: 0.18, type: 'square', vol: 0.08 });
}

const CSS = `.lt-ov{position:fixed;inset:0;z-index:80;background:radial-gradient(ellipse at 50% 30%,#5b3a1e 0%,#2a1a10 75%);color:#fff7ed;font-family:"Arial Rounded MT Bold","Nunito","Varela Round",ui-rounded,"Segoe UI",system-ui,sans-serif;user-select:none;overflow:auto}
.lt-ov button{font:inherit;cursor:pointer;border:0}
.lt-box{max-width:1080px;margin:0 auto;padding:16px 20px 24px;display:grid;grid-template-columns:300px 1fr;gap:18px}
.lt-top{grid-column:1/-1;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.lt-top h2{margin:0;font-size:24px;letter-spacing:.5px;text-shadow:0 2px 0 #0006}
.lt-chip{background:#ffffff1f;border:1px solid #ffffff38;border-radius:999px;padding:4px 12px;font-size:13.5px}
.lt-x{margin-left:auto;background:#7c2d12!important;color:#fff7ed;border-radius:12px;padding:8px 14px;font-weight:800;box-shadow:0 3px 0 #0006}
.lt-st{grid-column:1/-1;background:#fffaf0;color:#5b3a1e;border-radius:14px;padding:10px 14px;font-size:15px;font-weight:700;box-shadow:inset 0 -3px 0 #0001}
.lt-left{display:flex;flex-direction:column;gap:12px}
.lt-ball{align-self:center;width:150px;height:150px;border-radius:50%;display:grid;place-items:center;font-size:62px;font-weight:900;color:#5b1d0b;
 background:radial-gradient(circle at 35% 28%,#fff 0 10%,#fde68a 32%,#f59e0b 72%,#b45309 100%);box-shadow:0 8px 0 #0005,inset 0 -8px 16px #0003;text-shadow:0 2px 0 #fff8}
.lt-ball.new{animation:ltPop .5s ease-out}@keyframes ltPop{0%{transform:scale(.6) rotate(-20deg)}70%{transform:scale(1.08)}100%{transform:none}}
.lt-cau{text-align:center;font-size:16px;min-height:22px;color:#fde68a}
.lt-k{text-align:center;font-size:13px;opacity:.85}
.lt-bd{display:grid;grid-template-columns:repeat(10,1fr);gap:3px;background:#0003;border-radius:12px;padding:8px}
.lt-bd i{font-style:normal;font-size:11.5px;text-align:center;padding:3px 0;border-radius:6px;background:#ffffff12;color:#fff7ed99}
.lt-bd i.on{background:#fde68a;color:#5b1d0b;font-weight:800}
.lt-right{display:flex;flex-direction:column;gap:14px}
.lt-ve{--m:#c2410c;--l:#fde2d0;position:relative;background:linear-gradient(180deg,#fffdf6,#f5ecd3);border-radius:16px;padding:0 10px 10px;
 border:3px solid var(--m);box-shadow:0 4px 0 #0006,inset 0 0 0 3px #fffdf6,inset 0 0 0 4px var(--m)}
.lt-vh{display:flex;justify-content:space-between;align-items:center;margin:0 -10px 8px;padding:6px 14px;border-radius:12px 12px 0 0;color:#fff;font-size:13px;letter-spacing:2px;
 background:linear-gradient(180deg,color-mix(in srgb,var(--m) 70%,#fff) 0,var(--m) 55%,color-mix(in srgb,var(--m) 80%,#000) 100%);text-shadow:0 1px 0 #0005}
.lt-vh b{letter-spacing:3px}.lt-vh span{font-size:12px;letter-spacing:.5px;opacity:.95}
.lt-g{display:grid;grid-template-columns:repeat(9,1fr);gap:4px}
.lt-c{height:42px;border-radius:10px;display:grid;place-items:center;font-size:21px;font-weight:900;color:#3b2a1a;background:#fff;border:2px solid var(--l);box-shadow:inset 0 -3px 0 #0000000d}
.lt-c.e{background:repeating-linear-gradient(45deg,var(--l) 0 4px,#fff9ec 4px 9px);border-color:transparent;box-shadow:none}
.lt-c.d{cursor:pointer;outline:2px dashed var(--m);outline-offset:-5px}
.lt-c.on{color:#fff;border-color:transparent;text-shadow:0 1px 0 #0006;
 background:radial-gradient(circle at 34% 28%,#fff 0 9%,color-mix(in srgb,var(--m) 55%,#fff) 26%,var(--m) 62%,color-mix(in srgb,var(--m) 70%,#000) 100%);box-shadow:0 2px 0 #0004,inset 0 -3px 6px #0003}
.lt-row-cho{position:absolute;right:12px;bottom:-11px;background:#fde68a;color:#7c2d12;font-size:12px;border-radius:999px;padding:2px 9px;box-shadow:0 2px 0 #0004}
.lt-ve.win{animation:ltWin 1s ease-in-out 3}@keyframes ltWin{50%{transform:translateY(-4px);box-shadow:0 10px 0 #0005,inset 0 0 0 3px #fffdf6,inset 0 0 0 4px var(--m)}}
.lt-set{display:flex;flex-wrap:wrap;gap:10px;align-items:center;background:#0003;border-radius:14px;padding:10px 12px;font-size:14px}
.lt-set .grp{display:flex;gap:6px;align-items:center}
.lt-n{background:#fffaf0!important;color:#5b3a1e;border-radius:10px;padding:5px 11px;font-weight:800}.lt-n.on{background:#fde68a!important;box-shadow:inset 0 0 0 2px #b45309}
.lt-sw{width:26px;height:26px;border-radius:50%!important;padding:0!important;box-shadow:0 2px 0 #0005,inset 0 -3px 4px #0003}.lt-sw.on{outline:3px solid #fde68a;outline-offset:2px}
.lt-bt{display:flex;gap:10px;flex-wrap:wrap}
.lt-go{background:#15803d!important;color:#fff;border-radius:14px;padding:12px 20px;font-size:17px;font-weight:900;box-shadow:0 4px 0 #0006}
.lt-go:disabled,.lt-kinh:disabled{filter:grayscale(.7);opacity:.6;cursor:default}
.lt-kinh{flex:1;min-width:200px;border-radius:16px!important;padding:14px 20px;font-size:26px;font-weight:900;letter-spacing:4px;color:#fff;
 background:radial-gradient(circle at 50% 20%,#fca5a5 0,#dc2626 55%,#7f1d1d 100%)!important;box-shadow:0 5px 0 #450a0a,inset 0 2px 0 #fff6;text-shadow:0 2px 0 #0006}
.lt-ppl{display:flex;flex-wrap:wrap;gap:6px}.lt-ppl span{background:#fffaf0;color:#5b3a1e;border-radius:999px;padding:3px 10px;font-size:13px}.lt-ppl span.h{background:#fde68a}
.lt-note{position:fixed;left:50%;top:18%;transform:translateX(-50%);background:#fffaf0;color:#7c2d12;border-radius:14px;padding:12px 20px;font-size:18px;font-weight:800;box-shadow:0 6px 0 #0006;z-index:81}`;
injectCss('loto', CSS);

const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const btn = (txt, cls, fn) => { const b = el('button', cls, txt); b.type = 'button'; b.onclick = fn; return b; };

// o: { relay, session (Convex, Elo lô tô), name, am: { c, t }, lockWalk(on), onClose() }
export function openLoto(o) {
  const pref = readPref(), lv = () => budgetLevel(o.relay);
  const ov = el('div', 'lt-ov'), box = el('div', 'lt-box'); ov.append(box); document.body.appendChild(ov); o.lockWalk?.(true);
  let closed = false, saiUntil = 0, noteT = null, marks = new Set(), idleT = null, lost = false; lastInput = Date.now();
  const note = (t) => { const n = el('div', 'lt-note', t); ov.append(n); clearTimeout(noteT); noteT = setTimeout(() => n.remove(), 2600); };
  const top = el('div', 'lt-top'), title = el('h2', '', '🎱 Lô tô · Am Công Việc'), cCai = el('span', 'lt-chip'), cPpl = el('span', 'lt-chip'), cWin = el('span', 'lt-chip'), cElo = el('span', 'lt-chip');
  top.append(title, cCai, cPpl, cWin, cElo, btn('🚪 Rời sòng (Esc)', 'lt-x', () => close()));
  const st = el('div', 'lt-st');
  box.append(top, st);
  if (!o.relay?.has?.('lt') || lv() >= 3) { // relay cũ / mất relay / ≥ 95 %: không chơi với máy ⇒ chỉ báo chưa mở
    st.textContent = '🎱 Lô tô chưa mở: cần kết nối relay có hỗ trợ lô tô (hoặc relay đã hết hạn mức hôm nay). Lô tô chỉ chơi với nhau, không có chơi với máy.';
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } }; addEventListener('keydown', onKey, true);
    function close() { if (closed) return; closed = true; removeEventListener('keydown', onKey, true); ov.remove(); o.lockWalk?.(false); o.onClose?.(); }
    return { close };
  }
  const left = el('div', 'lt-left'), ball = el('div', 'lt-ball', '?'), cau = el('div', 'lt-cau'), kk = el('div', 'lt-k'), bd = el('div', 'lt-bd'), ppl = el('div', 'lt-ppl');
  const cells90 = []; for (let i = 1; i <= 90; i++) { const c = el('i', '', String(i)); cells90.push(c); bd.append(c); }
  const topEl = el('div', 'lt-ppl lt-top5');
  left.append(ball, cau, kk, bd, el('div', 'lt-k', '👥 Trong sòng'), ppl, el('div', 'lt-k', '🏆 Elo lô tô (top 5)'), topEl);
  const session = o.session || null;
  function paintElo() { // chip Elo của mình + top 5 (đọc từ cache co:top, không gọi thêm)
    const c = R.top(); if (!c || c.off || c.none) { cElo.hidden = true; topEl.textContent = c?.off ? 'Elo đang tắt tạm' : 'Bảng Elo chỉ có trên bản thật (đã đăng nhập)'; return; }
    const rk = R.rankOf('loto', 'p', o.name); cElo.hidden = false; cElo.textContent = `⭐ Elo ${R.myElo('loto', 'p')}${rk ? ` · hạng ${rk}` : ''}`;
    const list = (c.lists?.['loto:p'] || []).slice(0, 5); topEl.textContent = ''; if (!list.length) topEl.textContent = 'Chưa ai có ván tính Elo, kinh đầu tiên nhé!';
    list.forEach((r, i) => topEl.append(el('span', r.name === o.name ? 'h' : '', `${i ? i + 1 : '👑'} ${r.name} ${r.elo}`)));
  }
  R.loadTop(session).then(() => { if (!closed) paintElo(); });
  ui = () => { if (!closed) { paintElo(); render(); } };
  const right = el('div', 'lt-right'), vesEl = el('div', 'lt-right'), set = el('div', 'lt-set'), bt = el('div', 'lt-bt');
  const goB = btn('▶ Bắt đầu ván', 'lt-go', () => { lastInput = Date.now(); if (!net.start()) note(net.S.roster.size < MIN_NGUOI ? 'Cần ít nhất 2 người trong sòng' : 'Chưa bắt đầu được'); render(); });
  const kinhB = btn('KINH!', 'lt-kinh', () => kinh());
  // Mất kết nối relay: nút "Vào lại" (net / mkNet khai báo bên dưới, chỉ dùng lúc bấm)
  const reB = btn('🔄 Vào lại', 'lt-go lt-re', () => { lastInput = Date.now(); if (!lost) return; if (!o.relay?.connected || !o.relay?.has?.('lt')) return note('Chưa nối lại được relay, thử lại sau ít giây'); lost = false; net = mkNet(); renderVes(); render(); });
  reB.hidden = true;
  bt.append(reB, goB, kinhB); right.append(bt, vesEl, set); box.append(left, right); // nút KINH trên vé: 3 vé vẫn thấy nút không phải cuộn

  const mkNet = () => { const n = createLotoNet({ relay: o.relay, me: o.name, level: lv, active: usingPc, on: (ev, d) => onEv(ev, d), onKq: (x) => reportElo(session, o.name, x) }); n.join(pref.ve, pref.mau); return n; };
  let net = parked && parked.unpark() ? parked : null; parked = null;
  if (net) net.setOn((ev, d) => onEv(ev, d)); else net = mkNet(); // mở lại trong 30 s giữ chỗ: dùng tiếp, 0 tin
  // Mất kết nối relay: không tự vào lại liên tục, hiện nút "Vào lại" (gợi ý vận hành)
  const offStatus = o.relay?.onStatus?.((on) => { if (!on && !closed && !lost) { lost = true; net.leave(); onEv('lost'); } });

  // thiết lập: số vé, màu vé, tự dò số (chỉ máy mình; đổi trong ván thì ván sau mới đổi số vé)
  const veBs = [1, 2, 3].map((n) => btn(`${n} vé`, 'lt-n', () => { if (net.S.phase === 'choi' && !net.S.spect) return note('Ván sau mới đổi số vé nhé'); pref.ve = n; save(); }));
  const swBs = MAU.map((m, i) => { const b = btn('', 'lt-sw', () => { pref.mau = i; save(); }); b.style.background = `radial-gradient(circle at 35% 30%,#fff8 0 15%,${m[1]} 60%)`; b.title = m[0]; return b; });
  const autoB = btn('', 'lt-n', () => { pref.auto = !pref.auto; save(); });
  { const g1 = el('div', 'grp'), g2 = el('div', 'grp'); g1.append(el('span', '', '🎟️'), ...veBs); g2.append(el('span', '', '🎨 Màu vé'), ...swBs); set.append(g1, g2, autoB); }
  function save() { writePref(pref); net.setVe(pref.ve, pref.mau); renderVes(); render(); }

  let ves = [], veEls = [];
  function myVes() { return net.S.phase !== 'cho' && !net.S.spect && net.S.seed ? Array.from({ length: Math.min(pref.ve, MAX_VE) }, (_, v) => ticket(net.S.seed, o.name, v)) : []; }
  const drawn = () => new Set(net.S.seq ? net.S.seq.slice(0, net.S.k) : []);
  function renderVes() {
    vesEl.textContent = ''; veEls = [];
    ves = net.S.phase === 'cho' ? [] : myVes();
    const m = MAU[pref.mau];
    if (!ves.length) { const demo = el('div', 'lt-ve'); demo.style.setProperty('--m', m[1]); demo.style.setProperty('--l', m[2]); const h = el('div', 'lt-vh'); h.append(el('b', '', 'LÔ TÔ'), el('span', '', net.S.spect ? 'đang xem ván này · ván sau chơi' : 'vé phát khi chủ sòng bắt đầu ván')); const g = el('div', 'lt-g'); for (let i = 0; i < 27; i++) g.append(el('div', 'lt-c e')); demo.append(h, g); vesEl.append(demo); return; }
    ves.forEach((t, v) => {
      const ve = el('div', 'lt-ve'); ve.style.setProperty('--m', m[1]); ve.style.setProperty('--l', m[2]);
      const h = el('div', 'lt-vh'); h.append(el('b', '', 'LÔ TÔ'), el('span', '', `Vé ${v + 1} · ${o.name || 'bạn'}`)); const g = el('div', 'lt-g'), cells = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) { const n = t[r][c], d = el('div', n ? 'lt-c' : 'lt-c e', n ? String(n) : ''); if (n) d.onclick = () => tap(n); cells.push(d); g.append(d); }
      const cho = el('span', 'lt-row-cho'); cho.hidden = true; ve.append(h, g, cho); vesEl.append(ve); veEls.push({ ve, cells, cho });
    });
  }
  function tap(n) { lastInput = Date.now(); if (pref.auto || !drawn().has(n)) return; if (marks.has(n)) marks.delete(n); else { marks.add(n); snd('tap'); } render(); }
  function kinh() {
    lastInput = Date.now();
    if (Date.now() < saiUntil) return;
    const has = drawn(); let hit = null;
    ves.forEach((t, v) => rowState(t, has).forEach((s) => { if (!hit && !s.miss.length && (pref.auto || t[s.r].filter(Boolean).every((n) => marks.has(n)))) hit = [v, s.r]; }));
    if (!hit || !net.kinh(hit[0], hit[1])) { saiUntil = Date.now() + SAI_KHOA_MS; snd('sai'); note('Chưa kinh đâu 😄 (khoá nút 10 giây)'); render(); setTimeout(render, SAI_KHOA_MS + 50); }
  }
  let lastK = -1, choSeen = new Set();
  function render() {
    const S = net.S, has = drawn(), lvl = lv();
    cCai.textContent = S.host ? `🎤 Chủ sòng: ${S.host === o.name ? 'bạn' : S.host}` : '🎤 Chưa có chủ sòng';
    cPpl.textContent = `👥 ${S.roster.size} người`;
    cWin.textContent = `🏆 Bạn đã kinh ${pref.w} / ${pref.n} ván`;
    ppl.textContent = ''; for (const nm of S.roster.keys()) ppl.append(el('span', nm === S.host ? 'h' : '', nm === S.host ? `🎤 ${nm}` : nm));
    for (let i = 0; i < 90; i++) cells90[i].className = has.has(i + 1) ? 'on' : '';
    kk.textContent = S.phase === 'choi' ? `Đã hô ${S.k} / 90 số` : '';
    if (S.k !== lastK) { lastK = S.k; const n = S.k && S.seq ? S.seq[S.k - 1] : null; ball.textContent = n ? String(n) : '?'; cau.textContent = n ? hoCau(n) : ''; ball.classList.remove('new'); if (n) { void ball.offsetWidth; ball.classList.add('new'); } }
    reB.hidden = !lost; if (lost) { st.textContent = '📡 Mất kết nối relay. Bấm "🔄 Vào lại" khi mạng ổn.'; goB.hidden = true; kinhB.disabled = true; return; }
    st.textContent = S.phase === 'choi' ? (S.spect ? '👀 Bạn vào giữa ván: đang xem, ván sau sẽ có vé.' : `🎱 Đang hô số… đủ 5 số một hàng ngang thì bấm KINH!${lvl >= 1 ? ' · ⚡ tiết kiệm relay: 8 giây / số' : ''}`)
      : S.phase === 'xong' ? (S.winners.length ? `🏆 ${S.winners.join(', ')} KINH!${lastElo?.sd === S.seed && lastElo.txt ? ` · ${lastElo.txt}.` : ''} ${net.isHost ? 'Bấm "Bắt đầu ván" để chơi ván mới.' : 'Chờ chủ sòng mở ván mới.'}` : `Hết 90 số mà chưa ai kinh. ${net.isHost ? 'Bấm "Bắt đầu ván" để chơi lại.' : 'Chờ chủ sòng mở ván mới.'}`)
      : !S.host ? '⏳ Đang tìm chủ sòng…' : S.roster.size < MIN_NGUOI ? '⏳ Chờ thêm bạn dzô sòng… (lô tô chơi với nhau, cần ít nhất 2 người)' : net.isHost ? (lvl >= 2 ? '⚡ Relay gần hết hạn mức hôm nay: tạm không mở ván mới.' : `Bạn là chủ sòng. Đủ ${S.roster.size} người rồi, bấm "▶ Bắt đầu ván"!`) : `⏳ Chờ ${S.host} (chủ sòng) bắt đầu ván…`;
    goB.hidden = !net.isHost; goB.disabled = !net.canStart;
    kinhB.disabled = S.phase !== 'choi' || S.spect || Date.now() < saiUntil;
    veBs.forEach((b, i) => b.classList.toggle('on', pref.ve === i + 1)); swBs.forEach((b, i) => b.classList.toggle('on', pref.mau === i));
    autoB.textContent = pref.auto ? '✅ Tự dò số' : '☐ Tự dò số (bấm tay)';
    veEls.forEach(({ cells, cho, ve }, v) => {
      const t = ves[v]; if (!t) return; let k = 0, wait = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++, k++) { const n = t[r][c]; if (!n) continue; const on = pref.auto ? has.has(n) : marks.has(n); cells[k].classList.toggle('on', on); cells[k].classList.toggle('d', !pref.auto && has.has(n) && !on); }
      for (const s of rowState(t, has)) if (s.miss.length === 1) wait.push(s.miss[0]);
      cho.hidden = !wait.length || S.phase !== 'choi'; cho.textContent = `⏳ chờ ${wait.join(', ')}`;
      for (const w of wait) if (!choSeen.has(`${v}:${w}`)) { choSeen.add(`${v}:${w}`); snd('cho'); }
      ve.classList.toggle('win', S.phase === 'xong' && S.winners.includes(o.name));
    });
  }
  function onEv(ev, d) {
    if (closed) return;
    if (ev === 'go' || ev === 'sync') { marks = new Set(); choSeen = new Set(); lastK = -1; renderVes(); if (ev === 'go' && !d?.spect) { pref.n++; writePref(pref); } }
    if (ev === 'so') snd('so', d.n);
    if (ev === 'kq') { if (d.w.includes(o.name)) { pref.w++; writePref(pref); if (net?.S?.players?.size >= MIN_NGUOI) import('../../weekScore.js').then((m) => m.weekScore('loto', { n: net.S.players.size })).catch(() => {}); /* 🎱 Thần Kinh Lô Tô: chỉ người kinh ghi, bàn ≥ 2 người */ snd('win'); note('🎉 KINH! Bạn thắng ván này'); } else if (d.w.length) { snd('win'); note(`🏆 ${d.w.join(', ')} kinh!`); } else note('Hết 90 số, chưa ai kinh'); }
    if (ev === 'kinh' && !d.ok) note(`${d.name} báo kinh nhưng chưa đủ số 😄`);
    if (ev === 'dung') note(`Chủ sòng ${d} đã rời sòng, ván dừng`);
    if (ev === 'off') note('⚡ Relay gần hết hạn mức: chưa lập được sòng / ván mới');
    if (ev === 'sai') { /* kinh() tự báo */ }
    render();
  }
  // Rời bàn tự động (vận hành): chỉ tính người thật sự dùng máy: tab đang hiện hoặc có thao tác trong 3 phút; tab ẩn quá 3 phút ⇒ rời (cái rời ⇒ ván dừng)
  const act = () => { lastInput = Date.now(); if (!net.S.host) net.tryHost(); };
  let hiddenAt = document.hidden ? Date.now() : 0;
  const vis = () => { hiddenAt = document.hidden ? Date.now() : 0; };
  document.addEventListener('visibilitychange', vis);
  ov.addEventListener('pointerdown', act); ov.addEventListener('pointermove', act);
  idleT = setInterval(() => { if (document.hidden && hiddenAt && Date.now() - Math.max(hiddenAt, lastInput) > IDLE_MS) { close(true); } }, 15_000); // treo 3 phút: rời hẳn (không giữ chỗ)
  const onKey = (e) => { if (closed) return; act(); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === ' ' && !e.target.closest?.('input, textarea')) { e.preventDefault(); e.stopPropagation(); if (net.S.phase === 'choi') kinh(); } };
  addEventListener('keydown', onKey, true);
  const tick = setInterval(render, 1000);
  function close(hard = false) {
    if (closed) return; closed = true; ui = null; if (hard || lost || !net.S.inTable) net.leave(); else { const n = net; n.setOn(null); n.park(); parked = n; const offP = o.relay?.onStatus?.((on) => { if (on) return; offP?.(); if (parked === n) { n.leave(); parked = null; } }); } offStatus?.(); // đang giữ chỗ mà mất relay: bỏ chỗ (kết nối mới không còn ở bàn)
    clearInterval(idleT); clearInterval(tick); clearTimeout(noteT); // trước nằm sau `//` nên không chạy (mỗi lần mở / đóng bàn để lại vòng vẽ 1 s)
    removeEventListener('keydown', onKey, true); document.removeEventListener('visibilitychange', vis); ov.remove(); o.lockWalk?.(false); o.onClose?.();
  }
  renderVes(); render();
  return { close, net };
}
