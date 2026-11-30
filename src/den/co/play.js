// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Màn chơi bàn cờ Thiên Cảnh Đài (tên mã den, UX thiết kế): lớp HTML / SVG phủ cảnh, bàn nhìn thẳng từ trên xuống, phe mình ở dưới.
// Trái: thẻ đối thủ, dải lượt, thẻ mình (quân đã ăn, đồng hồ khi chơi với người). Giữa: bàn. Phải: sổ nước + nút theo chế độ.
// Hai chế độ: 🤖 chơi với máy (Elo máy, đi lại / gợi ý thì ván không tính) và ⚔ chơi với người (net.js qua relay `co`, đồng hồ, Elo người; người ngồi ghế xem chỉ xem).
// Elo / xếp hạng: rank.js (Convex co:*). Thống kê thắng / thua với máy vẫn lưu localStorage['den-co']. Chunk nạp lười khi ngồi vào bàn;
// luật + máy + vẽ từng trò ở file riêng (vua / tuong / caro), nạp khi mở trò đó. Mọi chữ động gán bằng textContent.
import { sfx, kit } from '../../sfx.js';
import { injectCss } from '../../css/inject.js';
import { createNet, CLOCK, EMO } from './net.js';
import * as R from './rank.js';

const GAMES = { vua: () => import('./vua.js'), tuong: () => import('./tuong.js'), caro: () => import('./caro.js') };
export const LV = { de: 'Dễ', vua: 'Vừa', kho: 'Khó' };
const NEXT = { de: 'vua', vua: 'kho' };
const KEY = 'den-co';
export const WAIT_MS = 180_000; // Sảnh Caro: bàn chờ quá 3 phút không ai vào thì tự đóng

// ---------- thống kê trên máy ----------
const mem = {};
export function readStats() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return mem; } }
export function addResult(game, lv, r) { // r: 'w' | 'l' | 'd'
  const st = readStats(), g = (st[game] ||= {}), x = (g[lv] ||= { w: 0, l: 0, d: 0, s: 0 });
  x[r]++; x.s = r === 'w' ? x.s + 1 : 0; (st.last ||= {})[game] = lv;
  try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { Object.assign(mem, st); }
  return x;
}

// ---------- âm thanh (theo nút 🔊 hiệu ứng chung, khoá office-garden-sfx) ----------
function snd(name) {
  if (!sfx.on || !kit.audio()) return;
  const { note, hiss } = kit;
  if (name === 'tap' || name === 'cap') { hiss({ dur: 0.04, vol: 0.35, type: 'bandpass', f: 1800, q: 3, attack: 0.002 }); note(name === 'cap' ? 260 : 420, { dur: 0.07, type: 'triangle', vol: 0.25 }); if (name === 'cap') note(180, { at: 0.06, dur: 0.08, type: 'triangle', vol: 0.18 }); }
  else if (name === 'pen') hiss({ dur: 0.16, vol: 0.18, type: 'highpass', f: 3500, q: 0.7, attack: 0.01 });
  else if (name === 'chk') { note(1568, { dur: 0.5, vol: 0.3 }); note(2093, { at: 0.12, dur: 0.6, vol: 0.22 }); }
  else if (name === 'win') sfx.play('win');
  else if (name === 'end') sfx.play('end');
  else if (name === 'tick') note(1200, { dur: 0.03, type: 'square', vol: 0.08 });
}

const CSS = `.co-ov{position:fixed;inset:0;z-index:80;background:radial-gradient(ellipse at 50% 40%,#3b4a63 0%,#1e2636 70%,#141a26 100%);color:#fff7ed;font-family:Inter,"Segoe UI",system-ui,sans-serif;user-select:none;overflow:hidden}
.co-ov button{font:inherit;cursor:pointer;border:0}
.co-top{position:absolute;left:0;right:0;top:0;height:54px;display:flex;align-items:center;gap:12px;padding:0 22px}
.co-chip{background:var(--c);border-radius:12px;padding:6px 14px;font-weight:900;font-size:17px;box-shadow:0 3px 0 #0005;white-space:nowrap}
.co-sub{opacity:.8;font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.co-tr{margin-left:auto;display:flex;gap:8px}
.co-ib{background:#ffffff1a!important;border:1px solid #ffffff33!important;border-radius:10px;padding:6px 10px;font-size:14px;font-weight:700;color:#fff7ed}
.co-mid{position:absolute;left:310px;right:310px;top:60px;bottom:46px;display:flex;align-items:center;justify-content:center}
.co-ov.pre .co-board{opacity:.45;filter:saturate(.7)}
.co-board{position:relative;max-width:100%;max-height:100%;display:flex;transform-origin:0 0}
.co-mid.zoomable{overflow:hidden}.co-board.zm{cursor:grab}.co-board.zm.dr{cursor:grabbing}
.co-board svg{max-width:100%;max-height:calc(100vh - 110px);height:auto;filter:drop-shadow(0 18px 24px #0008)}
.co-board [data-id]{cursor:pointer}
.co-side{position:absolute;top:70px;width:270px;display:flex;flex-direction:column;gap:12px}
.co-l{left:22px}.co-r{right:22px}
.co-pc{background:#fffaf0;color:#431407;border-radius:16px;padding:12px 14px;border:3px solid transparent;box-shadow:0 4px 0 #0004}
.co-pc.turn{border-color:var(--c);box-shadow:0 0 0 4px color-mix(in srgb,var(--c) 35%,transparent),0 4px 0 #0004}
.co-pc .n{display:flex;align-items:center;gap:10px;font-weight:900;font-size:16px}
.co-av{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font-size:20px;background:#fde68a;border:2px solid #fff;flex:none}
.co-pc .s{font-size:12.5px;font-weight:600;opacity:.75;margin-top:4px}
.co-pc .cap{margin-top:8px;min-height:24px;font-size:19px;line-height:1.2;word-break:break-all}
.co-tag:empty{display:none}
.co-tag{font-size:11px;font-weight:800;border-radius:6px;padding:1px 6px;background:var(--c);color:#fff;margin-left:auto}
.co-turn{background:var(--c);color:#fff;font-weight:900;text-align:center;border-radius:12px;padding:9px;font-size:16px;box-shadow:0 3px 0 #0005}
.co-turn.wait{background:#475569}
.co-turn.idle{background:#ffffff14;box-shadow:none;border:1px dashed #ffffff40;font-weight:700;opacity:.85}
.co-mv{background:#fffaf0;color:#431407;border-radius:16px;padding:10px 14px;font-size:13.5px;font-weight:600;box-shadow:0 4px 0 #0004;min-height:90px}
.co-mv h4{margin:0 0 6px;font-size:14px;color:#9a3412}
.co-mv ol{margin:0;padding-left:26px;columns:2;column-gap:14px;line-height:1.55}
.co-mv li.last{background:#fde68a;border-radius:4px}
.co-btns{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.co-b{background:#fffaf0!important;color:#7c2d12;border-radius:12px;padding:9px 6px;text-align:center;font-weight:800;font-size:13.5px;box-shadow:0 3px 0 #0005;white-space:nowrap}
.co-b:disabled{opacity:.45;cursor:default}
.co-b.x{grid-column:span 2;background:#7c2d12!important;color:#fff7ed}
.co-b.p{background:var(--c)!important;color:#fff}
.co-hint{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);background:#000a;border-radius:10px;padding:6px 14px;font-size:13.5px;font-weight:600;white-space:nowrap;max-width:calc(100vw - 40px);overflow:hidden;text-overflow:ellipsis}
.co-card{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);background:#fffaf0;color:#431407;border-radius:22px;padding:14px 26px;text-align:center;border:4px solid var(--c);box-shadow:0 20px 50px #000a;z-index:2;min-width:360px}
.co-card .big{font-size:30px;font-weight:900;color:var(--c)}
.co-card .sm{font-weight:700;margin-top:4px;font-size:14px}
.co-card .row{display:flex;gap:10px;justify-content:center;margin-top:12px;flex-wrap:wrap}
.co-card .co-b{padding:9px 16px}
.co-card.menu{top:50%;bottom:auto;transform:translate(-50%,-50%)}
.co-card.menu .big{font-size:24px}
.co-card.res{padding:10px 20px}.co-card.res .big{font-size:26px}.co-card.res .row{flex-wrap:nowrap;margin-top:8px}.co-card.res .co-b{padding:8px 12px}
.co-card .lv{display:flex;gap:10px;justify-content:center;margin-top:12px}
.co-card .lv .co-b{min-width:86px;font-size:15px}
.co-card .opt{display:flex;gap:14px;justify-content:center;margin-top:12px;font-size:13.5px;font-weight:700;flex-wrap:wrap}
.co-card .opt label{display:flex;gap:5px;align-items:center;cursor:pointer}
.co-card .rules{max-width:520px;text-align:left;font-weight:600;font-size:14px;line-height:1.55;margin-top:8px}
.co-han{font-family:"Kaiti SC","STKaiti","KaiTi","Songti SC",serif}
text.co-pz{font-family:'Apple Symbols','Segoe UI Symbol','Noto Sans Symbols 2',serif}
.co-sl{animation:coSlide .18s ease-out}
@keyframes coSlide{from{transform:translate(var(--dx),var(--dy))}}
.co-pop{animation:coPop .18s ease-out;transform-box:fill-box;transform-origin:center}
@keyframes coPop{from{transform:scale(.3);opacity:.2}}
.co-chk{animation:coChk .5s ease-in-out 4 alternate;opacity:.15}
@keyframes coChk{from{opacity:.15}to{opacity:.7}}
.co-clk{display:inline-block;margin-top:8px;background:#1c1917;color:#fff;border-radius:10px;padding:4px 12px;font:900 26px/1.1 ui-monospace,Menlo,monospace;letter-spacing:1px}
.co-clk.run{background:#16a34a}.co-clk.low{background:#dc2626;animation:coBlink 1s steps(2) infinite}
@keyframes coBlink{50%{opacity:.55}}
.co-elo{font-size:12px;font-weight:900;background:#fde68a;color:#78350f;border-radius:8px;padding:1px 7px;margin-left:4px}
.co-ttl{font-size:10.5px;font-weight:900;color:#a16207;display:block;margin-top:2px}
.co-modes{display:grid;grid-template-columns:1fr 1fr;gap:18px;width:min(820px,calc(100vw - 80px))}
.co-mode{background:#fffaf0;color:#431407;border-radius:20px;padding:14px 16px;border:4px solid #0f766e;box-shadow:0 20px 50px #000a;text-align:left;display:flex;flex-direction:column;gap:8px}
.co-mode.p{border-color:var(--c)}.co-mode h3{margin:0;font-size:20px;color:#0f766e}.co-mode.p h3{color:var(--c)}
.co-mode .sm{font-size:12.5px;font-weight:700;opacity:.8}
.co-mode .lvs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.co-mode .lvs .co-b{display:flex;flex-direction:column;font-size:15px}.co-mode .lvs .co-b small{font-size:11px;opacity:.8}
.co-mode .lvs .co-b.p{background:#0f766e!important}
.co-mode .nums{display:grid;grid-template-columns:1fr 1fr;gap:8px}.co-mode .nums div{background:#fef3c7aa;border-radius:12px;padding:6px;text-align:center;font-size:12px;font-weight:800}
.co-mode .nums b{display:block;font-size:20px;color:#0f766e}
.co-mode .go{background:#0f766e!important;color:#fff;padding:11px;font-size:15px}.co-mode.p .go{background:var(--c)!important}
.co-seat{border:2px solid #fde68a;border-radius:14px;padding:7px 10px;display:flex;align-items:center;gap:8px;font-weight:800;font-size:13.5px}
.co-seat.wait{border-style:dashed;animation:coBlink 1.6s steps(2) infinite}.co-seat .r{margin-left:auto;font-size:12px;opacity:.75}
.co-fc{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;font-size:12px;font-weight:800}.co-fc div{background:#fef3c7aa;border-radius:10px;padding:4px}.co-fc b{display:block;font-size:17px}
.co-fc .w b{color:#16a34a}.co-fc .d b{color:#64748b}.co-fc .l b{color:#dc2626}
.co-mrow{display:flex;gap:10px;justify-content:center;margin-top:12px;flex-wrap:wrap}
.co-toast{position:absolute;left:50%;top:6px;transform:translateX(-50%);z-index:3;background:#fffaf0;color:#431407;border:3px solid #f59e0b;border-radius:16px;padding:8px 14px;display:flex;gap:10px;align-items:center;font-weight:800;box-shadow:0 10px 30px #0008;white-space:nowrap}
.co-toast .co-b{padding:6px 12px}.co-toast small{opacity:.7;font-size:11.5px}
.co-away{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);z-index:3;background:#991b1b;color:#fff;border-radius:12px;padding:7px 14px;font-weight:800;font-size:14px;white-space:nowrap}
.co-info{background:#fffaf0;color:#431407;border-radius:16px;padding:10px 14px;font-size:12.5px;font-weight:700;box-shadow:0 4px 0 #0004}
.co-emos{display:flex;gap:4px;justify-content:center;background:#fffaf0;border-radius:12px;padding:6px}.co-emos button{font-size:22px;background:none!important;padding:2px 5px}
.co-fly{position:absolute;right:-8px;top:-14px;font-size:34px;animation:coFly 2s ease-out forwards;pointer-events:none}
@keyframes coFly{0%{transform:scale(.4)}15%{transform:scale(1.2)}100%{transform:translateY(-26px);opacity:0}}
.co-pc{position:relative}
.co-elo-big{font-size:22px;font-weight:900;color:#16a34a;margin-top:6px}.co-elo-big.l{color:#64748b}
.co-why{background:#fef3c7;border:2px solid #f59e0b;border-radius:12px;padding:6px 10px;margin-top:8px;font-weight:800;font-size:13px}
@media (max-width:1100px){.co-side{width:220px}.co-mid{left:250px;right:250px}}`;

const fmt = (ms) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const sgn = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');
const first = (n) => String(n || '').split(' ').slice(-1)[0];
const elx = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
const btx = (txt, cls, fn) => { const x = document.createElement('button'); x.className = `co-b ${cls}`; x.textContent = txt; x.onclick = fn; return x; };

// 🏆 Xếp hạng: cửa sổ chung src/xephang.js (gộp hộp Elo cũ). o: { game } → mở mục cờ đó.
export const openRank = (o) => import('../../xephang.js').then((m) => m.openRank(`co:${o?.game || 'vua'}`)).catch((e) => console.warn('[xephang]', e));

// Mở màn chơi. o: { game: 'vua'|'tuong'|'caro', am: { c, t }, sub, name, lockWalk(on), onClose(note), session, relay, oppAt(), watcherAt(), players(), watch, budget(), onTop(top1),
// lobby: Sảnh Caro (sanh.js, -s): { entry: 'bot' | 'host' | 'join' | 'watch', host (tên chủ bàn khi join / watch), people (relay.people hoặc null), setAct(a) } }
export async function openPlay(o) {
  injectCss('den-co', CSS);
  const M = (await GAMES[o.game]()).default, game = o.game, me = o.name || 'Bạn';
  const ov = document.createElement('div'); ov.className = 'co-ov'; ov.style.setProperty('--c', o.am.c);
  ov.innerHTML = `<div class="co-top"><span class="co-chip"></span><span class="co-sub"></span><div class="co-tr"><button class="co-ib rk">🏆 Xếp hạng</button><button class="co-ib snd"></button><button class="co-ib help">❔ Luật chơi</button></div></div>
<div class="co-side co-l"><div class="co-pc opp"><div class="n"><span class="co-av"></span><span class="nm"></span><span class="co-tag"></span></div><div class="s"></div><div class="clkw"></div><div class="cap"></div></div>
<div class="co-turn"></div><div class="co-pc me"><div class="n"><span class="co-av">🧑</span><span class="nm"></span><span class="co-tag">Bạn</span></div><div class="s"></div><div class="clkw"></div><div class="cap"></div></div></div>
<div class="co-mid"><div class="co-board"></div></div>
<div class="co-side co-r"><div class="co-mv"><h4>📜 Nước đi</h4><ol></ol></div><div class="co-btns"></div><div class="co-x"></div></div>
<div class="co-hint"></div>`;
  const $ = (s) => ov.querySelector(s), boardEl = $('.co-board'), mid = $('.co-mid');
  $('.co-chip').textContent = `${o.am.t} · ${M.title}`;
  document.body.appendChild(ov);
  o.lockWalk?.(true);
  const st0 = readStats();
  // mode: null (menu) · 'bot' · 'pvp' · 'watch'
  let mode = null, S = null, preview = null, V = { me: 0, sel: null }, level = st0.last?.[game] || null, iFirst = true, block2 = !!M.block2, token = 0, thinking = false, card = null, dlg = null, closed = false, toastT = 0;
  let drawWait = false, dirty = false, t0 = 0, menuKey = '', lastTick = -1, endInfo = null, toastEl = null, awayEl = null, emoOpen = false;
  const bot = () => V.me ^ 1;
  const session = o.session || null;
  const relayOk = () => !!o.relay?.has?.('co');
  const budget = () => (o.relay?.saving ? 1 : Number(o.relay?.budget) || 0);
  const L = o.lobby || null, LEAVE = L ? '⬅ Về sảnh' : '🚪 Rời bàn';
  let hostWait = L?.entry === 'host' ? Date.now() : 0, actNow = null, closeNote = ''; // chủ bàn đang chờ người (mốc mở bàn), act đã gửi
  if (L) { o.watch = L.entry === 'watch'; o.players = () => [L.host]; o.watcherAt = () => null; // sảnh: không ghế; đối thủ "còn ở bàn" = còn trong relay.people (rớt mạng thì relay xoá)
    o.oppAt = () => { const n = net?.opp, pp = L.people?.(); return n && (!pp || pp.has(n)) ? n : null; }; }
  const net = relayOk() ? createNet({ relay: o.relay, M, game, me, oppAt: () => o.oppAt?.() || null, watcherAt: () => o.watcherAt?.() || null, myElo: () => R.myElo(game, 'p'), watch: !!o.watch, on: onNet,
    ...(L ? { lobby: true, present: (n) => { const pp = L.people?.(); return !pp || pp.has(n); }, host: () => L.entry === 'host', open: () => !!hostWait, watchHost: L.entry === 'watch' ? L.host : undefined } : {}) }) : null;
  const G = () => net?.game || null;
  const Z = { z: 1, x: 0, y: 0, n: 0, drag: null, moved: false };
  const zApply = () => { const w = boardEl.offsetWidth, h = boardEl.offsetHeight; Z.x = Math.min(0, Math.max(w * (1 - Z.z), Z.x)); Z.y = Math.min(0, Math.max(h * (1 - Z.z), Z.y));
    boardEl.style.transform = Z.z > 1 ? `translate(${Z.x}px,${Z.y}px) scale(${Z.z})` : ''; boardEl.classList.toggle('zm', Z.z > 1); };
  const zReset = () => { Z.z = 1; Z.x = 0; Z.y = 0; zApply(); };
  const sndBtn = () => { $('.snd').textContent = sfx.on ? '🔊' : '🔇'; $('.snd').title = sfx.on ? 'Tắt tiếng' : 'Bật tiếng'; };
  sndBtn();
  const setHint = (t, ms = 0) => { $('.co-hint').textContent = t; clearTimeout(toastT); toastT = ms ? setTimeout(() => { toastT = 0; render(); }, ms) : 0; };
  const el = elx, btn = btx;
  R.loadTop(session).then(() => { if (!closed) { o.onTop?.(R.top1(game)); render(); if (!mode && !card?.classList.contains('busy')) menu(); } });
  R.claimDue(session).then((l) => { for (const c of l) if (!closed) setHint(`⚖️ Đã xử thắng ván chờ: Elo ${sgn(c.delta)}`, 4000); });

  // ---------- nút cột phải theo chế độ ----------
  function setButtons() {
    const box = $('.co-btns'); box.textContent = ''; $('.co-x').textContent = '';
    if (mode === 'watch') { box.append(btn('🚪 Thôi xem (Esc)', 'x b-leave', leave)); return; }
    if (mode === 'pvp') {
      box.append(btn('🤝 Xin hoà', 'b-draw', offerDraw), btn('🏳️ Chịu thua', 'b-resign', resignAsk), btn('😄 Thả emoji', 'b-emo', toggleEmo), el('button', 'co-b b-wat'), btn(`${LEAVE} = chịu thua`, 'x b-leave', leave));
      const info = el('div', 'co-info', R.eloOff() ? '⚔ Elo đang tắt tạm, ván không tính điểm · không đi lại, không gợi ý' : '⚔ Ván tính Elo người · không giới hạn số ván · không đi lại, không gợi ý'); $('.co-x').append(info); return;
    }
    box.append(btn('🤝 Xin hoà', 'b-draw', botDraw), btn('🏳️ Chịu thua', 'b-resign', resignAsk), btn('↩️ Đi lại', 'b-undo', undo), btn('💡 Gợi ý', 'b-hint', hintAsk), btn(`${LEAVE} (Esc)`, 'x b-leave', leave));
  }

  function render() {
    if (closed) return;
    const g = G(), pv = mode === 'pvp' || mode === 'watch';
    if (pv && g) { S = g.S; V.me = g.side; }
    const busy = !S || S.over || thinking || S.turn !== V.me || pv; ov.classList.toggle('pre', !S);
    const B = S || (preview ||= M.init({ block2 })); // chưa vào ván: vẽ thế đầu mờ phía sau hộp chọn
    if (M.zoom && B.n !== Z.n) { Z.n = B.n; zReset(); } // đổi cỡ bàn (ván bản cũ 15 × 15): về vừa khung
    { const { w, h, g: svg } = M.svg(B, V); boardEl.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`; V.anim = false; }
    const b = bot(), mine = V.me, f0 = S ? (S.hist.length ? S.hist[0].side : S.turn) : 0, fl = (side) => (S ? M.first[side === f0 ? 0 : 1] : '');
    const oppName = pv && g ? g.names[b] : null, myName = pv && g ? g.names[mine] : me;
    $('.opp .co-av').textContent = pv ? '🧑' : M.botAv;
    $('.opp .nm').textContent = pv ? (oppName || '…') : `Máy · ${M.bot}`; $('.me .nm').textContent = myName;
    const eloOpp = pv ? (mode === 'pvp' ? g?.oppElo ?? R.eloByName(game, oppName) : R.eloByName(game, oppName)) : mode === 'bot' && level ? R.BOT_ELO[level] : null;
    const eloMe = mode === 'watch' ? R.eloByName(game, myName) : mode === 'pvp' ? R.myElo(game, 'p') : R.myElo(game, 'm');
    chip($('.opp .nm'), eloOpp, pv ? R.titleOf(game, oppName) : ''); chip($('.me .nm'), R.eloOff() ? null : eloMe, pv ? R.titleOf(game, myName) : '');
    $('.opp .co-tag').textContent = pv ? 'Người' : level ? LV[level] : ''; $('.me .co-tag').textContent = mode === 'watch' ? 'Người' : 'Bạn';
    const net0 = mode === 'pvp' && g && !g.over ? (g.awayAt ? ' · 🔴 rớt mạng' : ' · 🟢') : '';
    $('.opp .s').textContent = `${M.sides[b]} · ${fl(b)}${net0}`; $('.me .s').textContent = `${M.sides[mine]} · ${fl(mine)}${pv ? ` · +${CLOCK[game][1] / 1000} s mỗi nước` : ''}`;
    $('.opp .cap').textContent = S ? M.capText(S, b) : ''; $('.me .cap').textContent = S ? M.capText(S, mine) : '';
    $('.opp').classList.toggle('turn', !!S && !S.over && S.turn === b); $('.me').classList.toggle('turn', !!S && !S.over && S.turn === mine);
    const tl = $('.co-turn'); tl.classList.toggle('wait', !!S && !S.over && S.turn !== mine); tl.classList.toggle('idle', !S);
    const who = (side) => (mode === 'watch' ? g?.names[side] : side === mine ? 'Bạn' : pv ? first(oppName) : M.bot);
    tl.textContent = !S ? '⏳ Chưa bắt đầu ván' : S.over ? (S.over.w === -1 ? '🤝 Hoà' : S.over.w === -2 ? '⚠️ Ván bị huỷ' : mode === 'watch' ? `🏆 ${g?.names[S.over.w]} thắng` : S.over.w === mine ? '🎉 Bạn thắng' : `😌 ${who(S.over.w)} thắng`)
      : mode === 'watch' ? `⏳ Lượt ${g?.names[S.turn]}` : S.turn === mine ? `🟢 Lượt của bạn${S.check ? ' · Chiếu!' : ''}` : pv ? `⏳ ${first(oppName)} đang nghĩ…` : `⏳ ${M.bot} đang nghĩ…`;
    const list = S ? S.hist : [], from = Math.max(0, list.length - 12), ol = $('.co-mv ol'); ol.textContent = ''; ol.start = from + 1;
    list.slice(from).forEach((hh, i, a) => { const li = document.createElement('li'); li.textContent = hh.text; if (i === a.length - 1) li.className = 'last'; ol.appendChild(li); });
    $('.co-mv h4').textContent = `📜 Nước đi${list.length ? ` (${list.length})` : ''}`;
    const q = (s) => $(s) || {};
    q('.b-draw').disabled = q('.b-resign').disabled = !S || !!S.over || !S.hist.length; q('.b-hint').disabled = busy;
    q('.b-undo').disabled = !S || !!S.over || !S.hist.some((hh) => hh.side === mine);
    if (mode === 'pvp') { q('.b-draw').disabled = !g || !!g.over || g.S.hist.length - g.drawSent < 10; q('.b-resign').disabled = !g || !!g.over; q('.b-emo').disabled = !g; const w = L ? net.watchers.length : o.watcherAt?.() ? 1 : 0; $('.b-wat') && ($('.b-wat').textContent = `👀 ${w} người xem`); }
    clocks();
    if (!toastT) setHint(S ? (S.over ? `${S.over.why}` : drawWait && mode === 'pvp' ? '🤝 Đã gửi lời xin hoà… (đối thủ có 20 s trả lời)' : mode === 'watch' ? '👀 Bạn đang xem · Esc thôi xem' : S.check && S.turn === mine ? 'Chiếu! Phải gỡ chiếu' : M.tip(S, V)) : mode === 'watch' ? '👀 Chờ ván bắt đầu · Esc thôi xem' : 'Chọn cách chơi · Esc rời bàn');
  }
  function chip(nmEl, elo, title) { // chip Elo + danh hiệu cạnh tên (giữ textContent của tên)
    nmEl.querySelectorAll('.co-elo,.co-ttl').forEach((x) => x.remove());
    if (Number.isFinite(elo)) nmEl.append(el('span', 'co-elo', String(Math.round(elo))));
    if (title) nmEl.append(el('span', 'co-ttl', title));
  }
  function clocks() { // đồng hồ hai bên (chỉ ván người / xem): xanh khi đang chạy, đỏ nhấp nháy dưới 30 s
    const g = G(), show = (mode === 'pvp' || mode === 'watch') && g;
    for (const [sel, side] of [['.opp', V.me ^ 1], ['.me', V.me]]) {
      const w = $(`${sel} .clkw`);
      if (!show) { if (w.firstChild) w.textContent = ''; continue; }
      let c = w.firstChild; if (!c) { c = el('span', 'co-clk'); w.append(c); }
      const left = net.clockOf(side), run = !g.over && g.S.turn === side;
      const txt = fmt(left); if (c.textContent !== txt) c.textContent = txt;
      c.classList.toggle('run', run && left >= 30_000); c.classList.toggle('low', run && left < 30_000);
    }
  }
  function closeCard() { card?.remove(); card = null; }
  function showCard(cls, build) { closeCard(); card = document.createElement('div'); card.className = `co-card ${cls}`; build(card); mid.appendChild(card); return card; }

  // ---------- màn chọn chế độ: 2 thẻ Máy / Người ----------
  function menu() {
    if (mode === 'watch') return watchWait();
    mode = null; S = null; token++; thinking = false; setButtons(); render();
    const opp = o.oppAt?.() || null, wat = o.watcherAt?.() || null; menuKey = `${opp}|${wat}|${net?.ask?.mid || ''}|${R.top() ? 1 : 0}`;
    if (net?.invite) return inviteCard(net.invite);
    if (net?.ask) return askingCard();
    if (hostWait) return hostCard();
    showCard('menu wide', (c) => {
      c.style.background = 'none'; c.style.border = '0'; c.style.boxShadow = 'none'; c.style.padding = '0';
      const modes = el('div', 'co-modes');
      // 🤖 máy
      const mb = el('div', 'co-mode'); const mm = R.mine(game, 'm'), myM = mm?.elo ?? R.START;
      const lv0 = level || Object.keys(R.BOT_ELO).reduce((a, k) => (Math.abs(R.BOT_ELO[k] - myM) < Math.abs(R.BOT_ELO[a] - myM) ? k : a), 'de');
      let pick = lv0;
      mb.append(el('h3', '', '🤖 Chơi với máy'), el('div', 'sm', `${M.bot} · không giới hạn thời gian · có đi lại, gợi ý (ván đó không tính Elo)`));
      const lvs = el('div', 'lvs'), go = btn('', 'go', () => start(pick));
      const paintLv = () => { lvs.textContent = ''; for (const k of ['de', 'vua', 'kho']) { const b = btn('', k === pick ? 'p' : '', () => { pick = k; paintLv(); }); b.append(el('span', '', LV[k]), el('small', '', `Elo máy ${R.BOT_ELO[k]}`)); lvs.append(b); } go.textContent = `▶ Chơi với máy ${LV[pick]}`; };
      paintLv(); const lvNote = el('div', 'sm', level ? 'Mức bạn chơi lần trước' : 'Mức gợi ý theo Elo máy của bạn'); // Aha 04/11: chọn sẵn mức gần Elo máy, ghi rõ là gợi ý
      const nums = el('div', 'nums'), n1 = el('div', '', 'Elo máy của bạn'), n2 = el('div', '', 'Hôm nay đã chơi'); n1.append(el('b', '', R.eloOff() ? 'tắt' : String(myM))); n2.append(el('b', '', `${mm?.md || 0} ván`)); nums.append(n1, n2);
      const opt = el('div', 'opt'), f = el('label'), fi = el('input'); fi.type = 'checkbox'; fi.checked = iFirst; fi.onchange = () => { iFirst = fi.checked; }; f.append(fi, el('span', '', 'Mình đi trước')); opt.append(f);
      if (game === 'caro') { const l = el('label'), i = el('input'); i.type = 'checkbox'; i.checked = block2; i.onchange = () => { block2 = i.checked; }; l.title = 'Bật sẵn. Dãy 5 bị quân đối thủ chặn cả hai đầu thì không thắng (mép bàn không tính là chặn). Bỏ dấu để chơi không chặn.'; l.append(i, el('span', '', 'Luật chặn 2 đầu (bật sẵn)')); opt.append(l); }
      mb.append(lvs, lvNote, nums, opt, go);
      // ⚔ người
      const pb = el('div', 'co-mode p'), [base, inc] = CLOCK[game];
      pb.append(el('h3', '', '⚔ Chơi với người'), el('div', 'sm', `Đồng hồ ${base / 60000} phút + ${inc / 1000} s mỗi nước · không đi lại · tính Elo người${M.sizes ? ` · bàn ${M.sizes[0]} × ${M.sizes[0]} · luật chặn 2 đầu theo ô bên trái` : ''}`));
      const myP = R.myElo(game, 'p'), s1 = el('div', 'co-seat'); s1.append(el('span', '', '🧑'), el('span', '', `Bạn · ${first(me)}`), el('span', 'co-elo', R.eloOff() ? 'Elo tắt' : `Elo ${myP}`));
      const s2 = el('div', `co-seat${opp ? '' : ' wait'}`), oe = opp ? R.eloByName(game, opp) : null;
      if (opp) { s2.append(el('span', '', '🧑'), el('span', '', `${opp} đang ngồi ghế đối diện`)); if (oe) s2.append(el('span', 'co-elo', `Elo ${oe}`)); s2.append(el('span', 'r', '✋ sẵn sàng')); }
      else s2.append(el('span', '', '⏳'), el('span', '', 'Chờ người… rủ ai đó ngồi ghế kia nhé'));
      const s3 = el('div', 'co-seat'); s3.append(el('span', '', '👀'), el('span', '', wat ? `Ghế xem: ${wat} đang xem` : 'Ghế xem: trống'), el('span', 'r', 'không chơi'));
      const [fw, fd, fls] = R.forecast(game, oe ?? R.START), fc = el('div', 'co-fc');
      for (const [cls, t, v] of [['w', `Thắng${opp ? ' ' + first(opp) : ''}`, fw], ['d', 'Hoà', fd], ['l', 'Thua', fls]]) { const d = el('div', cls, t); d.append(el('b', '', sgn(v))); fc.append(d); }
      const lock = !net ? 'relay chưa sẵn sàng, chơi với máy nhé' : budget() >= 0.85 ? '⚔ tạm khoá hôm nay, chơi với máy nhé' : '';
      const pg = btn(lock || (opp ? `⚔ Bắt đầu với ${first(opp)}` : '⏳ Chờ người…'), 'go', () => { if (net?.invitePlay(opp, iFirst, block2)) askingCard(); });
      pg.disabled = !!lock || !opp;
      pb.append(s1, s2, s3, fc, pg); if (R.eloOff()) pb.append(el('div', 'sm', 'Elo đang tắt tạm, ván không tính điểm'));
      modes.append(mb); if (!L) modes.append(pb); // sảnh: chơi với người đi qua danh sách bàn, ở đây chỉ còn máy
      const row = el('div', 'co-mrow'); row.append(btn('🏆 Xếp hạng', '', rankCard), btn(LEAVE, 'x', close));
      c.append(modes, row);
      const s = readStats()[game]; if (s) c.append(el('div', 'sm', Object.entries(LV).filter(([k]) => s[k]).map(([k, n]) => `${n}: ${s[k].w} thắng · ${s[k].l} thua · ${s[k].d} hoà`).join('  |  ')));
    });
  }
  function askingCard() {
    const a = net?.ask; if (!a) return menu();
    showCard('menu busy', (c) => { c.append(el('div', 'big', L ? `⚔ Đang vào bàn của ${a.to}…` : `⚔ Đã mời ${a.to}`), el('div', 'sm', 'Đang chờ trả lời… (tự huỷ sau 60 s)')); const row = el('div', 'row'); row.append(btn('Huỷ mời', '', () => { net.cancelAsk(); if (L) close(); else menu(); }), btn(LEAVE, 'x', close)); c.append(row); });
  }
  // Sảnh: chủ bàn chờ người. Ai bấm ⚔ Vào chơi thì tự nhận (không hỏi lại); 3 phút không ai vào thì bàn tự đóng, về sảnh.
  function hostCard() {
    showCard('menu busy', (c) => {
      c.append(el('div', 'big', '⏳ Bàn của bạn đang chờ người'), el('div', 'sm co-hw', ''), el('div', 'sm', `Đồng hồ ${CLOCK[game][0] / 60000} phút + ${CLOCK[game][1] / 1000} s · tính Elo người · ai trong sảnh bấm ⚔ Vào chơi là bắt đầu`));
      const opt = el('div', 'opt'); for (const [t, get, set] of [['Mình đi trước', () => iFirst, (v) => { iFirst = v; }], ['Luật chặn 2 đầu', () => block2, (v) => { block2 = v; }]]) { const l = el('label'), i = el('input'); i.type = 'checkbox'; i.checked = get(); i.onchange = () => set(i.checked); l.append(i, el('span', '', t)); opt.append(l); }
      const row = el('div', 'row'); row.append(btn('✖ Huỷ bàn', 'x', close)); c.append(opt, row); waitLeft();
    });
  }
  function inviteCard(iv) {
    if (mode === 'bot' && S && !S.over) { // đang chơi máy: hiện toast trên bàn
      return toast(`⚔ ${iv.from} mời bạn ván ${M.title.toLowerCase()}`, [['⚔ Vào chơi', 'p', () => { token++; thinking = false; net.accept(); }], ['Để sau', '', () => { net.decline(); }]]);
    }
    const [base, inc] = CLOCK[game];
    showCard('menu busy', (c) => {
      c.append(el('div', 'big', `⚔ ${iv.from} mời bạn ván ${M.title.toLowerCase()}`), el('div', 'sm', `${iv.from} cầm ${M.sides[iv.side ^ 1].toLowerCase()} · bạn cầm ${M.sides[iv.side].toLowerCase()} · đồng hồ ${base / 60000} phút + ${inc / 1000} s${iv.b2 ? ' · luật chặn 2 đầu' : M.block2 != null ? ' · không chặn 2 đầu' : ''}${iv.n ? ` · bàn ${iv.n} × ${iv.n}` : ''}`));
      if (Number.isFinite(iv.e)) { const [fw, fd, fl] = R.forecast(game, iv.e); c.append(el('div', 'sm', `Elo ${iv.from}: ${iv.e} · thắng ${sgn(fw)} · hoà ${sgn(fd)} · thua ${sgn(fl)}`)); }
      const row = el('div', 'row'); row.append(btn('⚔ Vào chơi', 'p', () => net.accept()), btn('Để sau', '', () => { net.decline(); menu(); })); c.append(row);
    });
  }
  function watchWait() {
    mode = 'watch'; setButtons(); render();
    const [a, b] = o.players?.() || [];
    showCard('menu busy', (c) => { c.append(el('div', 'big', `👀 Ghế xem ${a && b ? `· ${first(a)} ⚔ ${first(b)}` : ''}`), el('div', 'sm', L ? `Đang lấy ván của ${a}… (chưa có ván thì đợi ván sau)` : a && b ? 'Đang chờ / đang lấy ván của hai người chơi…' : 'Chưa có ván. Hai người ngồi hai ghế chơi rồi bắt đầu thì bạn xem được ở đây.')); const row = el('div', 'row'); row.append(btn(L ? '⬅ Về sảnh' : '🚪 Thôi xem', 'x', close)); c.append(row); });
  }
  function rankCard() { openRank({ game }); } // cửa sổ chung nằm trên màn chơi (z 95 > 80), Esc đóng cửa sổ trước (onKey bỏ qua khi .xh-back đang mở)
  const afterDlg = () => { if (endInfo) return showEnd(); if (!S) menu(); else if (S.over && mode === 'bot') end(); };
  function toast(text, acts, small) {
    toastEl?.remove(); toastEl = el('div', 'co-toast'); toastEl.append(el('span', '', text));
    for (const [t, cls, fn] of acts) toastEl.append(btn(t, cls, () => { toastEl?.remove(); toastEl = null; fn(); }));
    if (small) toastEl.append(el('small', '', small));
    mid.append(toastEl);
  }
  const unToast = () => { toastEl?.remove(); toastEl = null; };

  // ---------- chơi với máy ----------
  function start(lv) {
    mode = 'bot'; level = lv; closeCard(); token++; thinking = false; endInfo = null; dirty = false; t0 = Date.now();
    V = { me: iFirst ? 0 : 1, sel: null };
    S = M.init({ block2 });
    setButtons(); snd('tap'); render(); next();
  }
  async function next() {
    if (mode !== 'bot' || !S || S.over) return mode === 'bot' && S?.over ? end() : undefined;
    if (S.turn === V.me) return render();
    const t = ++token; thinking = true; render();
    let m = null; try { m = await M.think(S, level, () => t !== token || closed); } catch (e) { console.warn('[co]', e); }
    if (t !== token || closed) return;
    thinking = false; if (m) apply(m); else render();
  }
  function apply(m) {
    if (mode === 'pvp') { const r = net.move(m); V.sel = null; V.promo = null; if (r) { V.anim = true; drawWait = false; snd(r.snd); } render(); return; }
    const r = M.play(S, m); if (!r) return render();
    V.anim = true; V.hint = null; V.sel = null; snd(r.snd);
    render(); next();
  }
  async function end() {
    render();
    const mine = V.me, w = S.over.w, r = w === -1 ? 'd' : w === mine ? 'w' : 'l', x = addResult(game, level, r), n = S.hist.length;
    snd(r === 'w' ? 'win' : 'end');
    const ms = Math.max(1, Date.now() - t0), clean = !dirty, rated = clean && !R.short(game, n);
    const base = { kind: 'm', r, why: S.over.why, n, streak: r === 'w' && x.s >= 2 ? x.s : 0 };
    endInfo = { ...base, pending: rated, res: rated ? null : (dirty ? { unrated: 'undo' } : { unrated: 'short' }), before: R.myElo(game, 'm') };
    showEnd();
    if (rated) { const res = await R.reportBot(session, { game, lv: level, res: r, n, ms, clean: true }); if (endInfo?.kind === 'm' && !closed) { endInfo = { ...endInfo, pending: false, res }; showEnd(); } }
  }
  // ---------- thẻ kết quả ----------
  function showEnd() {
    const e = endInfo; if (!e) return;
    showCard('res', (c) => {
      const win = e.r === 'w', oppN = e.opp ? first(e.opp) : M.bot;
      c.style.borderColor = win ? '#16a34a' : e.r === 'd' ? 'var(--c)' : '#94a3b8';
      c.append(el('div', 'big', e.r === 'w' ? (e.kind === 'p' ? `🏆 Bạn thắng ${oppN}!` : '🎉 Bạn thắng!') : e.r === 'd' ? '🤝 Hoà' : e.r === 'x' ? '⚠️ Ván bị huỷ' : `😌 ${oppN} thắng ván này`));
      c.append(el('div', 'sm', `${e.why} · ${e.n} nước${e.streak ? ` · thắng máy ${LV[level]} ${e.streak} ván liền` : ''}${e.r === 'l' ? ' · ván sau gỡ nhé' : ''}`));
      const kindTxt = e.kind === 'p' ? `Elo người ${M.title.toLowerCase()}` : `Elo máy ${M.title.toLowerCase()}`;
      if (e.pending) c.append(el('div', 'sm', '⏳ Đang ghi Elo…'));
      else if (e.res && Number.isFinite(e.res.delta) && Number.isFinite(e.res.elo) && !R.why(e.res, { opp: e.opp, game })) {
        const d = e.res.delta; c.append(el('div', `co-elo-big${d < 0 ? ' l' : ''}`, `${kindTxt} · ${e.before} → ${e.res.elo} (${sgn(d)})`));
        const extra = []; const rk = R.rankOf(game, e.kind, me); if (rk) extra.push(`hạng ${rk}`);
        const m = R.mine(game, e.kind); if (m) extra.push(`Elo hôm nay ${sgn(m.dd || 0)}`);
        if (e.kind === 'm') extra.push(`${win ? 'thắng' : e.r === 'd' ? 'hoà' : 'thua'} ${M.bot} mức ${LV[level]}`);
        c.append(el('div', 'sm', extra.join(' · ')));
      } else if (e.res && e.r !== 'x') { const w = R.why(e.res, { opp: e.opp, game }); if (w) c.append(el('div', 'co-why', w)); }
      const row = el('div', 'row');
      if (e.kind === 'p') { if (net?.lastGame?.opp && o.oppAt?.() === net.lastGame.opp) row.append(btn('🔁 Đấu lại', 'p', () => { endInfo = null; if (net.rematch(block2)) askingCard(); })); }
      else { row.append(btn('🔁 Ván nữa', 'p', () => start(level))); if (NEXT[level]) row.append(btn(`⬆️ Máy ${LV[NEXT[level]]}`, '', () => start(NEXT[level]))); row.append(btn('🎲 Đổi cách chơi', '', () => { endInfo = null; menu(); })); }
      row.append(btn('🏆 Xếp hạng', '', rankCard), btn(LEAVE, '', close)); c.append(row);
    });
  }

  // ---------- chơi với người: sự kiện từ net.js ----------
  function onNet(ev, d) {
    if (closed) return;
    if (ev === 'invite' && hostWait && !G()) return net.accept({ s: iFirst ? 0 : 1, b2: block2 }); // sảnh: chủ bàn tự nhận người vào
    if (ev === 'full') { closeNote = L?.entry === 'watch' ? 'Bàn đủ người xem (tối đa 2)' : `Bàn của ${d} đã có người hoặc đã đóng`; if (L && !G()) close(); return; }
    if (ev === 'invite') { if (mode !== 'pvp' || G()?.over) { if (endInfo && mode === 'pvp') return toast(`⚔ ${d.from} mời đấu lại`, [['⚔ Vào chơi', 'p', () => net.accept()], ['Để sau', '', () => net.decline()]]); inviteCard(d); } return; }
    if (ev === 'asking') return;
    if (ev === 'idle') { unToast(); if (L?.entry === 'join' && !G()) { closeNote ||= 'Chủ bàn chưa trả lời, thử bàn khác nhé'; return close(); } if (!mode) menu(); return; }
    if (ev === 'note') return setHint(d, 3500);
    if (ev === 'drawGone') { if (toastEl?.dataset.k === 'draw') unToast(); return; } // hộp xin hoà: hết 20 s / đã trả lời / có nước mới thì gỡ
    if (ev === 'drawNo') { drawWait = false; return; }
    if (ev === 'start') {
      unToast(); closeCard(); token++; thinking = false; endInfo = null; drawWait = false; hostWait = 0;
      if (mode !== 'watch') mode = 'pvp';
      V = { me: d.side, sel: null }; S = d.S; setButtons(); snd('tap'); render(); return;
    }
    if (ev === 'move') { V.anim = true; drawWait = false; snd(d.snd); render(); return; } // có nước mới: lời xin hoà cũ hết hiệu lực
    if (ev === 'draw') { toast(`🤝 ${first(d)} xin hoà`, [['Đồng ý', 'p', () => net.answerDraw(true)], ['Từ chối', '', () => net.answerDraw(false)]], 'tự từ chối sau 20 s'); toastEl.dataset.k = 'draw'; return; }
    if (ev === 'away') { if (!awayEl) { awayEl = el('div', 'co-away'); mid.append(awayEl); } return; }
    if (ev === 'back') { awayEl?.remove(); awayEl = null; setHint(`${first(d)} đã quay lại`, 2500); return; }
    if (ev === 'emo') { const card0 = d.from === (G()?.names[V.me]) ? $('.me') : $('.opp'); const f = el('span', 'co-fly', d.e); card0.append(f); setTimeout(() => f.remove(), 2100); return; }
    if (ev === 'end') { awayEl?.remove(); awayEl = null; unToast(); drawWait = false; clearTimeout(toastT); toastT = 0; pvpEnd(); }
  }
  async function pvpEnd() {
    const g = G(); if (!g) return;
    render();
    if (mode === 'watch') { endInfo = null; snd('end'); showCard('res', (c) => { c.append(el('div', 'big', g.over.w === -1 ? '🤝 Hoà' : g.over.w === -2 ? '⚠️ Ván bị huỷ' : `🏆 ${g.names[g.over.w]} thắng`), el('div', 'sm', `${g.over.why} · ${g.S.hist.length} nước`)); const row = el('div', 'row'); row.append(btn('🏆 Xếp hạng', '', rankCard), btn(L ? '⬅ Về sảnh' : '🚪 Thôi xem', '', close)); c.append(row); }); return; }
    const res = net.result(), n = g.S.hist.length;
    if (!res) { endInfo = { kind: 'p', r: 'x', why: g.over.why, n, opp: net.opp }; showEnd(); return; }
    snd(res.res === 'w' ? 'win' : 'end');
    const rated = !R.short(game, n) && !R.eloOff();
    endInfo = { kind: 'p', r: res.res, why: g.over.why, n, opp: res.opp, pending: rated, res: rated ? null : R.eloOff() ? { off: true } : { unrated: 'short' }, before: R.myElo(game, 'p') };
    showEnd();
    if (rated) { const r = await R.reportPvp(session, { game, ...res }); if (endInfo?.kind === 'p' && !closed) { endInfo = { ...endInfo, pending: false, res: r }; showEnd(); } }
  }
  function offerDraw() { if (net?.offerDraw()) { drawWait = true; render(); } else setHint('Mỗi người xin hoà tối đa 1 lần / 10 nước', 2500); }
  function toggleEmo() {
    const x = $('.co-x'); const old = x.querySelector('.co-emos'); if (old) { old.remove(); return; }
    const box = el('div', 'co-emos'); EMO.forEach((e, i) => box.append(btn(e, '', () => { if (!net.emote(i)) setHint('Mỗi 3 giây một emoji thôi nhé', 2000); box.remove(); }))); x.prepend(box);
  }

  // ---------- chung ----------
  function confirm(text, yes, yesTxt) {
    dlg?.remove(); dlg = showCard('menu', (c) => { c.append(el('div', 'sm', text)); const row = el('div', 'row'); row.append(btn(yesTxt, 'x', () => { dlg = null; closeCard(); yes(); }), btn('Ở lại', 'p', () => { dlg = null; closeCard(); afterDlg(); })); c.append(row); });
  }
  function close() {
    if (closed) return; closed = true; token++; clearTimeout(toastT); clearInterval(tickT);
    net?.leave(); net?.close(); if (L && actNow) L.setAct(null); // sảnh: rời bàn xoá đúng act caro (1 tin vị trí)
    removeEventListener('keydown', onKey, true); ov.remove(); if (!L) o.lockWalk?.(false); o.onClose?.(closeNote);
  }
  const playing = () => (mode === 'pvp' ? !!net?.playing : S && !S.over && S.hist.length);
  function leave() {
    if (mode === 'pvp' && net?.playing) confirm(`Rời bàn giữa ván là chịu thua. ${L ? 'Về sảnh' : 'Rời bàn'}?`, close, `${LEAVE} = chịu thua`);
    else if (mode === 'bot' && playing()) confirm('Rời bàn giữa ván? Ván bỏ dở không tính thắng thua.', close, LEAVE);
    else close();
  }
  function resignAsk() {
    if (mode === 'pvp') { if (net?.playing) confirm('Chịu thua ván này?', () => net.resign(), '🏳️ Chịu thua'); return; }
    if (playing()) confirm('Chịu thua ván này?', () => { token++; thinking = false; S.over = { w: bot(), why: 'Bạn chịu thua' }; end(); }, '🏳️ Chịu thua');
  }
  function botDraw() {
    if (mode !== 'bot' || !playing() || thinking) return;
    if (M.drawOk(S, bot())) { token++; S.over = { w: -1, why: `${M.bot} đồng ý hoà` }; end(); } else setHint(`🙅 ${M.bot} chưa muốn hoà, đánh tiếp nhé`, 2500);
  }
  function undo() {
    if (mode !== 'bot' || !S || S.over || !S.hist.some((hh) => hh.side === V.me)) return;
    token++; thinking = false; closeCard(); dlg = null; dirty = true;
    while (S.hist.length) { const side = S.hist[S.hist.length - 1].side; M.undo(S); if (side === V.me) break; }
    V.sel = null; V.hint = null; V.promo = null; render(); next();
  }
  async function hintAsk() {
    if (mode !== 'bot' || !S || S.over || thinking || S.turn !== V.me) return;
    dirty = true; const t = token; setHint('💡 Đang tìm nước hay… (ván này không tính Elo)'); const m = await M.hint(S, () => t !== token || closed);
    if (t !== token || closed || !m) return; V.hint = m; V.sel = null; render();
  }
  const canMove = () => S && !S.over && S.turn === V.me && (mode === 'bot' ? !thinking : mode === 'pvp' && !!net?.playing);
  // Phóng to bàn lớn (caro 25 × 25, M.zoom): lăn chuột phóng to / thu nhỏ quanh con trỏ (1–3 lần), kéo để dời bàn, bấm đúp vào lề / nền để về vừa khung.
  // Chỉ đổi transform của .co-board (không vẽ lại SVG, 0 tin). Kéo quá 4 px thì lần bấm đó không tính là đánh cờ.
  if (M.zoom) {
    mid.classList.add('zoomable');
    mid.addEventListener('wheel', (e) => {
      e.preventDefault(); const r = boardEl.getBoundingClientRect(), lx = (e.clientX - r.left) / Z.z, ly = (e.clientY - r.top) / Z.z;
      const z2 = Math.min(3, Math.max(1, Z.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      Z.x += lx * (Z.z - z2); Z.y += ly * (Z.z - z2); Z.z = z2; if (z2 === 1) Z.x = Z.y = 0; zApply();
    }, { passive: false });
    boardEl.addEventListener('pointerdown', (e) => { Z.moved = false; if (Z.z > 1 && e.button === 0) Z.drag = { sx: e.clientX, sy: e.clientY, x0: Z.x, y0: Z.y, id: e.pointerId }; });
    boardEl.addEventListener('pointermove', (e) => {
      const d = Z.drag; if (!d) return; const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
      if (!Z.moved && Math.hypot(dx, dy) > 4) { Z.moved = true; boardEl.classList.add('dr'); try { boardEl.setPointerCapture(d.id); } catch { /* bỏ qua */ } } // chỉ bắt chuột khi đã kéo: bấm thường vẫn trúng ô
      if (Z.moved) { Z.x = d.x0 + dx; Z.y = d.y0 + dy; zApply(); }
    });
    const up = () => { Z.drag = null; boardEl.classList.remove('dr'); };
    boardEl.addEventListener('pointerup', up); boardEl.addEventListener('pointercancel', up);
    mid.addEventListener('dblclick', (e) => { if (!e.target.closest?.('[data-id]')) zReset(); });
  }
  boardEl.addEventListener('click', (e) => {
    if (Z.moved) { Z.moved = false; return; } // vừa kéo bàn: không đánh
    const id = e.target.closest?.('[data-id]')?.dataset.id; if (id == null || !canMove()) return;
    const m = M.click(S, V, id); V.hint = null; if (m) apply(m); else render();
  });
  boardEl.addEventListener('contextmenu', (e) => { e.preventDefault(); V.sel = null; V.promo = null; render(); });
  $('.snd').onclick = () => { sfx.toggle(); sndBtn(); };
  $('.rk').onclick = rankCard;
  $('.help').onclick = () => { dlg = null; showCard('menu', (c) => { c.append(el('div', 'big', `❔ ${M.title}`), el('div', 'rules', `${M.rules} Chơi với người: đồng hồ ${CLOCK[game][0] / 60000} phút + ${CLOCK[game][1] / 1000} s mỗi nước, hết giờ là thua; không đi lại / gợi ý; rời bàn hoặc rớt mạng quá 60 s là thua. Elo khởi đầu 1000, ván ngắn (dưới ${R.MIN_EACH[game]} nước mỗi bên) không tính.`)); const row = el('div', 'row'); row.append(btn('Đã hiểu', 'p', () => { closeCard(); afterDlg(); })); c.append(row); }); };
  // nhịp 4 lần / giây: đồng hồ, hết giờ, rớt mạng, lời mời; menu tự vẽ lại khi người ngồi / đứng ghế khác
  const tickT = setInterval(() => {
    if (closed) return;
    net?.tick();
    const g = G();
    if (g && (mode === 'pvp' || mode === 'watch')) {
      clocks();
      if (awayEl) { const s = Math.ceil(net.awayLeft() / 1000), on = first(net.opp); const t = `📡 ${on} rớt mạng / rời ghế… đợi thêm ${s} s · đồng hồ của ${on} vẫn chạy · hết giờ thì bạn thắng`; if (awayEl.textContent !== t) awayEl.textContent = t; }
      const left = net.clockOf(V.me), sec = Math.ceil(left / 1000);
      if (mode === 'pvp' && !g.over && g.S.turn === V.me && left < 10_000 && sec !== lastTick) { lastTick = sec; snd('tick'); }
    }
    if (L) { // act theo trạng thái, chỉ gửi khi đổi: chủ chờ caro:wait · chủ đang chơi caro:play · khách caro:in · còn lại không act
      const want = g && !g.over && !g.spect ? (L.entry === 'host' ? 'caro:play' : 'caro:in') : hostWait ? 'caro:wait' : null;
      if (want !== actNow) { actNow = want; L.setAct(want); }
      if (hostWait) { if (Date.now() - hostWait >= WAIT_MS) { closeNote = 'Bàn chờ 3 phút không ai vào nên đã tự đóng'; return close(); } waitLeft(); }
    }
    if (!mode && !dlg && !card?.classList.contains('busy')) { const k = `${o.oppAt?.() || null}|${o.watcherAt?.() || null}|${net?.ask?.mid || ''}|${R.top() ? 1 : 0}`; if (k !== menuKey) menu(); }
  }, 250);
  // Phím: đang trong màn chơi thì mọi phím thuộc màn chơi (không tới đi lại / gym / gieo quẻ / lắc xăm)
  function onKey(e) {
    if (closed || document.querySelector('.xh-back')) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); if (dlg) { dlg = null; closeCard(); afterDlg(); } else leave(); return; }
    if (e.key === ' ') { e.preventDefault(); return; }
    if (M.key && canMove()) { const m = M.key(S, V, e); if (m) { e.preventDefault(); apply(m); } }
  }
  addEventListener('keydown', onKey, true);
  function waitLeft() { const x = card?.querySelector('.co-hw'); if (x) { const t = `Bàn tự đóng sau ${fmt(WAIT_MS - (Date.now() - hostWait))} nếu không ai vào`; if (x.textContent !== t) x.textContent = t; } }
  if (L?.entry === 'join') { if (net) { net.invitePlay(L.host, false, false); askingCard(); } else { closeNote = 'Relay chưa sẵn sàng'; close(); } }
  else if (o.watch) { mode = 'watch'; watchWait(); net?.spectate(o.players?.() || []); } else menu();
  return { close, get state() { return S; }, get view() { return V; }, get mode() { return mode; }, net, M, start, apply, undo, menu, get thinking() { return thinking; } };
}
