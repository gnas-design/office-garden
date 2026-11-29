// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// "Đua xe": game đua xe máy đường giả 3D. Chạy hoàn toàn ở máy người chơi (không ghi Convex); tiến trình lưu ở localStorage qua save.js.
// Nạp bằng import() khi vào game. Bước 1: lõi đua + bot. Giao diện game (game / join / leave / onKey) giống các game khác trong main.js.
import { buildTrack } from './track.js';
import { createRace, step, rankOf } from './sim.js';
import { aimOf } from './combat.js';
import { createRenderer, fmtTime, W, H } from './render.js';
import { createMotoAudio } from './audio.js';
import { STEP, TIERS, TRACKS, MAX_SPEED, SEG, CURRENCY, REWARDS } from './data.js';
import * as store from './save.js';
import { computeRewards, applyPodium } from './rewards.js';
import * as shop from './shop.js';
import { poemGate } from '../gamePoem.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] };
const MEDAL = ['🥇', '🥈', '🥉'];

const CSS = `
.moto-root{position:fixed;inset:0;z-index:60;background:#05070d;display:flex;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif;user-select:none}
.moto-stage{position:relative;width:min(100vw,calc(100vh*16/9));aspect-ratio:16/9;max-height:100vh}
.moto-stage canvas{width:100%;height:100%;display:block;background:#000;image-rendering:auto}
.moto-panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);min-width:min(420px,86%);max-width:92%;padding:22px 28px;border-radius:16px;background:rgba(8,12,24,.84);border:1px solid rgba(255,255,255,.14);color:#e2e8f0;text-align:center;box-shadow:0 16px 60px rgba(0,0,0,.5);backdrop-filter:blur(6px)}
.moto-panel h1{margin:0 0 2px;font-size:34px;letter-spacing:.06em;font-weight:900;color:#fbbf24;text-shadow:0 3px 0 #b45309}
.moto-panel .sub{color:#94a3b8;font-size:13px;margin-bottom:14px}
.moto-panel .row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px}
.moto-panel button{font:700 15px Inter,system-ui,sans-serif;padding:10px 18px;border-radius:10px;border:0;cursor:pointer;color:#0b1220;background:#fbbf24}
.moto-panel button.ghost{background:rgba(255,255,255,.1);color:#e2e8f0}
.moto-panel button:hover{filter:brightness(1.12)}
.moto-panel kbd{background:rgba(0,0,0,.25);border-radius:4px;padding:1px 6px;font-size:12px}
.moto-keys{margin-top:12px;font-size:12px;color:#94a3b8;line-height:1.7}
.moto-stat{display:flex;gap:18px;justify-content:center;margin:6px 0 2px;color:#cbd5e1;font-size:14px}.moto-stat b{color:#fff}
.moto-res h2{margin:0;font-size:30px;font-weight:900}
.moto-res table{width:100%;margin:12px 0 0;border-collapse:collapse;font-size:14px;text-align:left}
.moto-res td{padding:4px 8px}.moto-res tr.me{background:rgba(251,191,36,.18);font-weight:800;color:#fde68a}.moto-res td:last-child{text-align:right;font-family:"Courier New",monospace}
.moto-up{margin-top:10px;font-weight:800;color:#4ade80}
.moto-xu{display:flex;justify-content:space-between;padding:3px 8px;font-size:14px}.moto-xu.neg{color:#fca5a5}.moto-xu.tot{border-top:1px solid rgba(255,255,255,.2);margin-top:4px;padding-top:6px;font-weight:800;color:#fde68a}
.moto-carry{margin-top:8px;font-size:13px;color:#cbd5e1}
.moto-panel.moto-shop{min-width:min(720px,94%)}
.shop-tabs{display:flex;gap:6px;justify-content:center;margin:6px 0 10px}.shop-tabs .tab{background:rgba(255,255,255,.08);color:#cbd5e1;padding:7px 14px}.shop-tabs .tab.on{background:#fbbf24;color:#0b1220}
.shop-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;max-height:46vh;overflow:auto;text-align:center}
.shop-card{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:10px 8px;display:flex;flex-direction:column;gap:4px}
.shop-card.eq{border-color:#fbbf24;background:rgba(251,191,36,.12)}.shop-card.locked{opacity:.5;filter:grayscale(1)}
.shop-card .ic{font-size:34px;line-height:1.1}.shop-card.locked .ic{filter:brightness(0)}.shop-card .nm{font-weight:800;font-size:14px}.shop-card .nm b{color:#fde68a}
.shop-card .st{display:flex;flex-direction:column;gap:1px;font-size:11px;color:#94a3b8}.shop-card .pips{color:#fbbf24;letter-spacing:1px}.shop-card .pips i{color:rgba(255,255,255,.18);font-style:normal}
.shop-card .pr{color:#fde68a;font-weight:700;font-size:13px}.shop-card .bt{display:flex;flex-direction:column;gap:4px}.shop-card .bt button{font-size:12px;padding:6px 8px}.shop-card .bt button:disabled{opacity:.45;cursor:default}.shop-card .bt .on{background:rgba(251,191,36,.3);color:#fde68a}
.shop-card .lk{font-size:11px;color:#cbd5e1}
.shop-slot{grid-column:1/-1;text-align:left;font-weight:800;color:#fde68a;font-size:13px;margin-top:4px}
.shop-card.bike{grid-column:span 2}.shop-card .stat{display:flex;align-items:center;gap:6px;justify-content:space-between;font-size:11px;color:#94a3b8}.shop-card .stat .pips{flex:1;text-align:left;margin-left:4px;font-size:10px}.shop-card .pips b{color:#38bdf8;font-weight:400}.shop-card .stat em{font-size:10px;color:#64748b}
.shop-card .stat .up{font-size:10px;padding:2px 6px;border-radius:6px;background:#38bdf8;color:#0b1220}.shop-card .stat .up:disabled{opacity:.4}
.shop-card .sw{display:inline-block;width:14px;height:14px;border-radius:50%;margin-right:6px;vertical-align:middle;border:1px solid rgba(255,255,255,.5)}
.moto-tracks{display:flex;gap:6px;justify-content:center;margin:2px 0 8px;flex-wrap:wrap}.moto-tracks button{padding:6px 12px;font-size:13px}.moto-panel .moto-tracks button.on{background:#fbbf24;color:#0b1220}.shop-empty{grid-column:1/-1;padding:24px;color:#94a3b8}
`;

export function createMoto({ me = null, lockWalk = () => {}, openClassic = null, onExit = () => {}, host = null } = {}) {
  const game = { active: false, near: false };
  const audio = createMotoAudio(host);
  let root = null, stage = null, canvas = null, g = null, panel = null, renderer = null;
  let raf = 0, last = 0, acc = 0;
  let mode = 'menu';                        // menu | race | pause | results
  let track = null, race = null, preview = null, data = store.load();
  const tracks = {}; // đường đã dựng (dựng một lần cho mỗi đường)
  let goT = 0, toast = '', toastT = 0, doneT = 0, lastCount = 4;
  const held = new Set();
  let press = { j: false, k: false }; // phím đánh: cạnh bấm, giữ tới khi một bước mô phỏng nhận
  const fpsRing = [];

  const trackInfo = () => TRACKS.find((t) => t.id === data.track && t.tier <= data.tier) || TRACKS[0];
  const pickTrack = () => { const t = trackInfo(); data.track = t.id; track = tracks[t.id] || (tracks[t.id] = buildTrack(t.id)); return track; };
  const raceOpts = () => ({ tier: data.tier, playerName: me?.name || 'Bạn', bike: shop.effectiveStats(data), look: shop.lookOf(data), armor: shop.armorOf(data) });
  const tierName = () => TIERS[data.tier - 1].name;
  const input = () => ({
    throttle: KEYS.up.some((k) => held.has(k)), brake: KEYS.down.some((k) => held.has(k)),
    left: KEYS.left.some((k) => held.has(k)), right: KEYS.right.some((k) => held.has(k)),
  });

  function setPanel(html, cls = '') {
    panel?.remove(); panel = null;
    if (!html) return;
    panel = document.createElement('div');
    panel.className = `moto-panel ${cls}`;
    panel.innerHTML = html;
    stage.appendChild(panel);
    for (const b of panel.querySelectorAll('[data-act]')) b.addEventListener('click', (e) => { e.currentTarget.blur(); act(b.dataset.act); });
  }
  function act(a) {
    audio.wake(); audio.play('click');
    if (a === 'race') startRace();
    else if (a === 'menu') showMenu();
    else if (a === 'shop') showShop(shopTab);
    else if (a.startsWith('tab:')) showShop(a.slice(4));
    else if (a.startsWith('track:')) { data.track = a.slice(6); store.save(data); showMenu(); }
    else if (a.startsWith('buy:')) { const [, tb, id] = a.split(':'); const it = shop.items(tb).find((i) => i.id === id); if (it) { const why = shop.buy(data, { ...it, locked: it.tier > data.tier }); if (!why) { store.save(data); audio.play('pickup'); } } showShop(tb); }
    else if (a.startsWith('equip:')) { const [, tb, id] = a.split(':'); if (shop.equip(data, tb, id)) { store.save(data); audio.play('click'); } showShop(tb); }
    else if (a.startsWith('up:')) { const [, bike, stat] = a.split(':'); if (!shop.upgrade(data, bike, stat)) { store.save(data); audio.play('pickup'); } showShop('upgrade'); }
    else if (a === 'resume') { mode = 'race'; setPanel(''); audio.startEngine(); audio.startMusic(); }
    else if (a === 'classic') { leave(); openClassic?.(); }
    else if (a === 'quit') leave();
  }

  let shopTab = 'bike';
  function showShop(tab = 'bike') {
    mode = 'shop'; shopTab = tab;
    if (!preview) { pickTrack(); preview = createRace({ track, ...raceOpts() }); }
    setPanel(shop.shopHtml(data, tab), 'moto-shop');
  }
  function showMenu() {
    mode = 'menu';
    audio.stopEngine(); audio.suspend();
    pickTrack();
    preview = createRace({ track, ...raceOpts() });
    const best = data.best[trackInfo().id];
    const picker = TRACKS.filter((t) => t.tier <= data.tier + 1).map((t) => t.tier > data.tier ? `<button class="ghost" disabled title="Mở ở hạng ${esc(TIERS[t.tier - 1].name)}">🔒 ${esc(TIERS[t.tier - 1].name)}</button>` : `<button class="ghost ${t.id === trackInfo().id ? 'on' : ''}" data-act="track:${t.id}">${t.icon} ${esc(t.name)}</button>`).join('');
    setPanel(`
      <h1>🏍️ ĐUA XE</h1>
      <div class="sub">Đua xe máy · đường ${esc(trackInfo().name)}</div>
      ${TRACKS.length > 1 && data.tier > 1 ? `<div class="moto-tracks">${picker}</div>` : ''}
      <div class="moto-stat"><span>Hạng <b>${esc(tierName())}</b></span><span>${CURRENCY} <b>${data.xu}</b></span><span>Đã đua <b>${data.races}</b></span><span>Kỷ lục <b>${best ? fmtTime(best) : '--'}</b></span></div>
      <div class="moto-keys"><kbd>W</kbd> ga · <kbd>S</kbd> phanh · <kbd>A</kbd> <kbd>D</kbd> lái · <kbd>J</kbd> đấm · <kbd>K</kbd> đá · <kbd>Esc</kbd> tạm dừng<br>Đâm vật bên đường quá nhanh là ngã xe · về top 3 để lên hạng</div>
      <div class="row"><button data-act="race">▶ Đua (Space)</button>${data.races > 0 ? '<button class="ghost" data-act="shop">🛒 Cửa hàng</button>' : ''}${openClassic ? '<button class="ghost" data-act="classic">🧱 Cổ điển</button>' : ''}<button class="ghost" data-act="quit">Thoát (Esc)</button></div>`);
  }

  function startRace() {
    pickTrack();
    race = createRace({ track, ...raceOpts() });
    hitstop = 0; renderer.view.aim = null; renderer.view.hpShow.clear(); renderer.view.flash.clear(); renderer.view.fx.length = 0; renderer.view.edge = null;
    mode = 'race'; setPanel(''); press = { j: false, k: false };
    goT = 0; toast = ''; toastT = 0; doneT = 0; lastCount = 4; acc = 0;
    renderer.view.bgX = 0; renderer.view.lean = 0; renderer.view.ids.clear();
    audio.wake(); audio.startEngine(); audio.startMusic();
  }

  function finishRace() {
    mode = 'results';
    audio.stopEngine();
    const res = race.results, mine = res.find((r) => r.isPlayer);
    data.races++;
    const prev = data.best[trackInfo().id];
    const isBest = !prev || mine.time < prev;
    if (isBest) data.best[trackInfo().id] = mine.time;
    const pod = applyPodium(data, trackInfo().id, mine.rank);
    let up = '';
    if (pod.up) { up = `⬆ Lên hạng ${TIERS[data.tier - 1].name}!${pod.opened.length ? ` Mở đường ${pod.opened.join(', ')}` : ''}`; audio.play('up'); }
    else if (mine.rank <= 3 && pod.need.length) up = `Top 3 ✓ · còn cần top 3 ở: ${pod.need.join(', ')} để lên hạng`;
    else if (data.tier < TIERS.length && pod.need.length) up = `Về top 3 ở ${pod.need.join(', ')} để lên hạng`;
    const rw = computeRewards({ rank: mine.rank, hits: mine.hits, kos: mine.kos, wear: mine.wear });
    data.xu += rw.total;
    store.save(data);
    const xuRows = rw.lines.map((l) => `<div class="moto-xu ${l.xu < 0 ? 'neg' : ''}"><span>${esc(l.label)}</span><span>${l.xu > 0 ? '+' : ''}${l.xu} ${CURRENCY}</span></div>`).join('') + `<div class="moto-xu tot"><span>Tổng · có ${data.xu} ${CURRENCY}</span><span>+${rw.total} ${CURRENCY}</span></div>`;
    const rows = res.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${MEDAL[r.rank - 1] || r.rank}</td><td>${esc(r.name)}</td><td>${fmtTime(r.time)}</td></tr>`).join('');
    setPanel(`
      <div class="moto-res"><h2>${MEDAL[mine.rank - 1] || '🏁'} ${mine.rank === 1 ? 'Về nhất!' : `Về hạng ${mine.rank}`}</h2>
      <div class="sub">${fmtTime(mine.time)}${isBest ? ' · kỷ lục mới' : ''} · ngã ${mine.falls} lần · trúng ${mine.hits} đòn · hạ ${mine.kos}</div>
      <table>${rows}</table><div style="margin-top:10px">${xuRows}</div>${data.races === 1 ? '<div class="moto-up" style="color:#fde68a">🛒 Cửa hàng đã mở ở menu!</div>' : ''}${up ? `<div class="moto-up" ${pod.up ? '' : 'style="color:#cbd5e1;font-weight:600"'}>${up}</div>` : ''}</div>
      <div class="row"><button data-act="race">Đua tiếp (Space)</button><button class="ghost" data-act="shop">🛒 Cửa hàng</button><button class="ghost" data-act="menu">Menu (M)</button></div>`, 'moto-res');
  }

  const nameOf = (id) => race.racers[id]?.name || '';
  const near = (id) => id === 0 || Math.abs(race.racers[id].z - race.player.z) < 40 * SEG; // chỉ phát tiếng của xe ở gần
  const flo = (id, text, color, size = 22, life = 0.9) => renderer.view.floaters.push({ id, text, color, size, life, t0: renderer.view.t });
  let hitstop = 0; // giây còn khựng sau khi trúng đòn (không bước mô phỏng)
  function handleEvents() {
    const p = race.player;
    for (const e of race.events) {
      if (e.type === 'go') { audio.play('go'); goT = 1.2; }
      else if (e.type === 'fall' && e.id === 0) { audio.play('fall', 0.6 + e.speed * 0.6); renderer.view.shake = 14; renderer.view.shakeT = 0.4; }
      else if (e.type === 'fall') { const d = Math.abs((race.racers[e.id].z - p.z) / SEG); if (d < 40) audio.play('fall', 0.25); }
      else if (e.type === 'bump' && (e.id === 0 || e.player)) { audio.play('bump'); renderer.view.shake = 6; renderer.view.shakeT = 0.15; }
      else if (e.type === 'fallphase') { if (near(e.id)) audio.play(e.phase === 'getup' ? 'step' : e.phase === 'lift' ? 'kickstand' : 'rev', e.id === 0 ? 1 : 0.5); }
      else if (e.type === 'finish' && e.id === 0) { audio.play('finish'); doneT = 2.4; }
      else if (e.type === 'swing') { if (near(e.id)) audio.play('swing', e.id === 0 ? 1 : 0.6); }
      else if (e.type === 'hit') {
        const V = renderer.view;
        if (near(e.id) || near(e.by)) audio.play(e.kind === 'kick' ? 'kick' : 'hit', 1);
        V.flash.set(e.id, V.t); V.fx.push({ id: e.id, t0: V.t, kind: e.kind }); // chớp trắng + tia lửa
        if (e.by === 0 || e.id === 0) hitstop = 0.06;                           // khựng 60 ms khi người chơi dính vào
        if (e.by === 0) { V.hpShow.set(e.id, V.t + 2); flo(e.id, `+${REWARDS.hit}`, '#fde68a', 24); } // thanh máu đối thủ 2 s + chữ nổi tiền
        if (e.id === 0) {
          flo(0, `−${e.dmg}`, '#fca5a5', 24); V.shake = 8; V.shakeT = 0.18;
          const at = race.racers[e.by]; V.edge = { side: at && at.x < race.player.x ? -1 : 1, t0: V.t }; // viền đỏ phía bị đánh
        }
      }
      else if (e.type === 'miss' && e.id === 0) flo(0, 'trượt', '#94a3b8', 16, 0.6);
      else if (e.type === 'ko') {
        if (near(e.id)) audio.play('ko', e.id === 0 ? 1 : 0.6);
        if (e.id === 0) { renderer.view.shake = 16; renderer.view.shakeT = 0.5; toast = `${nameOf(e.by)} hạ gục bạn`; toastT = 1.8; }
        else if (e.by === 0) { toast = `Bạn hạ ${nameOf(e.id)}!`; toastT = 1.8; flo(e.id, 'HẠ!', '#f87171', 30, 1.1); }
      }
    }
    race.events.length = 0;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    fpsRing.push(dt); if (fpsRing.length > 120) fpsRing.shift();
    const v = renderer.view;
    v.t += dt; v.shakeT = Math.max(0, v.shakeT - dt);
    if (mode === 'race') {
      if (hitstop > 0) hitstop = Math.max(0, hitstop - dt); else acc += dt;
      let n = 0;
      const inp = input();
      v.steer = (inp.left ? -2 : 0) + (inp.right ? 2 : 0);
      while (acc >= STEP && n++ < 6) {
        const hit = { jPress: press.j, kPress: press.k }; // mỗi phím đánh chỉ vào một bước
        press = { j: false, k: false };
        step(race, race.playerDone ? {} : race.player.fallT > 0 ? hit : { ...inp, ...hit });
        acc -= STEP;
      }
      if (acc > STEP * 6) acc = 0;
      if (race.phase === 'count') { const c = Math.ceil(race.countT); if (c < lastCount && c >= 1) { lastCount = c; audio.play('beep'); } }
      handleEvents();
      const p = race.player, sp = p.speed / MAX_SPEED;
      const aim = race.phase === 'go' && p.fallT <= 0 && !race.playerDone ? aimOf(race, p) : null; // đối thủ đang được nhắm (vòng vàng, mũi tên, ô J / K)
      v.aim = aim;
      if (aim && aim.id >= 0 && !data.hints.fight) { toast = 'Đấm [J] · Đá [K]'; toastT = 3; data.hints.fight = true; store.save(data); } // gợi ý một lần
      v.bgX += dt * sp * track.segs[Math.min(track.segs.length - 1, Math.floor(p.z / 200))].curve * 140; // cua phải → nền trôi sang trái
      audio.engine(race.phase === 'count' ? 0 : sp, race.phase === 'count' ? false : inp.throttle && p.fallT <= 0, p.fallT > 0, p.fallT > 0 ? 0 : p.skid || 0);
      goT = Math.max(0, goT - dt); toastT = Math.max(0, toastT - dt);
      if (race.playerDone) { doneT -= dt; if (doneT <= 0 && race.results) finishRace(); }
      renderer.render(g, race, p);
      renderer.hud(g, race, p, { trackName: trackInfo().name, goT, toast, toastT });
    } else if (mode === 'pause') {
      v.steer = 0;
      renderer.render(g, race, race.player);
      renderer.hud(g, race, race.player, { trackName: trackInfo().name });
    } else if (mode === 'results') {
      v.steer = 0;
      renderer.render(g, race, race.player);
    } else if (preview) {
      renderer.render(g, preview, preview.player);
    }
  }

  function onKeyUp(e) { held.delete(e.code); }
  function onBlur() { held.clear(); if (mode === 'race') pause(); }
  function pause() {
    if (mode !== 'race' || race.playerDone) return;
    mode = 'pause'; audio.stopEngine(); audio.stopMusic();
    setPanel(`<h1 style="font-size:28px">TẠM DỪNG</h1><div class="row"><button data-act="resume">Tiếp tục (Esc)</button><button class="ghost" data-act="menu">Về menu</button><button class="ghost" data-act="quit">Thoát game</button></div>`);
  }

  function join() {
    if (game.active) return;
    if (poemGate(join)) return; // thơ giờ làm hiện TRƯỚC khi vào, đóng thẻ mới vào
    game.active = true;
    lockWalk(true);
    if (!document.getElementById('moto-style')) { const st = document.createElement('style'); st.id = 'moto-style'; st.textContent = CSS; document.head.appendChild(st); }
    root = document.createElement('div'); root.className = 'moto-root';
    stage = document.createElement('div'); stage.className = 'moto-stage';
    canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    g = canvas.getContext('2d');
    stage.appendChild(canvas); root.appendChild(stage); document.body.appendChild(root);
    renderer = renderer || createRenderer();
    addEventListener('keyup', onKeyUp); addEventListener('blur', onBlur);
    data = store.load();
    audio.wake();
    showMenu();
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(frame);
  }
  function leave() {
    if (!game.active) return;
    game.active = false;
    cancelAnimationFrame(raf); raf = 0;
    removeEventListener('keyup', onKeyUp); removeEventListener('blur', onBlur);
    held.clear();
    audio.suspend();
    root?.remove(); root = stage = canvas = g = panel = null;
    race = preview = null; // thả tay đua / đường cũ để bộ nhớ không phình sau nhiều cuộc đua
    lockWalk(false);
    onExit();
  }

  function onKey(e) {
    if (!game.active) return false;
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    const c = e.code;
    audio.wake();
    if (KEYS.up.includes(c) || KEYS.down.includes(c) || KEYS.left.includes(c) || KEYS.right.includes(c)) { held.add(c); return true; }
    if (e.repeat) return true;
    if (mode === 'race') {
      if (c === 'KeyJ') { press.j = true; return true; }
      if (c === 'KeyK') { press.k = true; return true; }
    }
    if (c === 'Escape') {
      if (mode === 'race') pause();
      else if (mode === 'pause') act('resume');
      else if (mode === 'results' || mode === 'shop') showMenu();
      else leave();
    } else if (c === 'Space' || c === 'Enter') {
      if (mode === 'menu' || (mode === 'results' && doneT <= 0)) startRace();
      else if (mode === 'pause') act('resume');
    } else if (c === 'KeyM' && (mode === 'results' || mode === 'pause' || mode === 'shop')) showMenu();
    return true; // đang chơi: nuốt mọi phím để không đi lại / mở thứ khác ngoài văn phòng
  }

  return {
    game, join, leave, onKey, update() {},
    // Số đo cho QA: khung hình trung bình (ms) và FPS suy ra.
    stats() { const a = fpsRing.slice(-60); const avg = a.reduce((s, x) => s + x, 0) / (a.length || 1); return { avgMs: avg * 1000, fps: avg ? 1 / avg : 0, mode, hasRace: !!race }; },
    get _debug() { return { race, data, audio, held, renderer, mode }; },
  };
}
