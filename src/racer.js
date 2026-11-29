// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Game đua xe kiểu máy Brick Game ngày xưa, chơi trên TV phòng game: tới gần sofa -> Space để chơi,
// nhân vật ngồi xuống sofa trong lúc chơi. Né xe bằng cách chuyển làn, càng lúc càng nhanh.
// 1 người: kỷ lục lưu trên Convex (game 'racer'). 2 người: hai đường đua cạnh nhau, cùng một dòng xe, ai sống lâu hơn thắng.
// 2 người phải cùng bấm phím tăng tốc của mình (P1: W, P2: ↑) để sẵn sàng; vào ván nào cũng đếm ngược 3-2-1.
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { gsfx, addSoundButton } from './gameSfx.js';
import { poemGate } from './gamePoem.js';

// Đua xe đang BẢO TRÌ: không vào được (Space, bấm nhãn, nút Đua xe, Đua xe mới src/moto), TV tối + rào / biển bảo trì.
// Mở lại = đặt RACE_MAINTENANCE = false (một dòng). Ví Công Đức, kỷ lục `scores` game 'racer' và dữ liệu Đua xe giữ nguyên.
export const RACE_MAINTENANCE = true;
export const RACE_MAINT_TEXT = '🚧 Đang bảo trì · sắp có bản mới';

const COLS = 11, ROWS = 20, CELL = 18, LANES = 3;
const VIEW_W = COLS * CELL, HUD_W = 110, GAP = 24;
const W = (VIEW_W + HUD_W) * 2 + GAP, H = ROWS * CELL + 20;
const JOIN_RANGE = 2.4;
// Hình chiếc xe 3×4 ô như trên máy Brick Game.
const CAR = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [0, 3], [2, 3]];
const LCD = { bg: '#9ead86', off: 'rgba(31,42,26,0.08)', on: '#1f2a1a', dim: '#55624a' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const SOLO_KEYS = { left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], boost: ['KeyW', 'ArrowUp', 'Space'] };
const VS_KEYS = [
  { left: ['KeyA'], right: ['KeyD'], boost: ['KeyW'] },
  { left: ['ArrowLeft'], right: ['ArrowRight'], boost: ['ArrowUp'] },
];

// Bộ sinh số ngẫu nhiên có seed: 2 người cùng seed -> gặp cùng một dòng xe, công bằng.
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const laneCol = (lane) => 1 + lane * 3;
const carCells = (lane, row) => CAR.map(([dx, dy]) => [laneCol(lane) + dx, row + dy]);

export function createRacer({ client, token, me, anchor, tv, screen, lockWalk, sit, onEnter }) {
  const game = { active: false, near: false };
  const held = new Set(), startKeys = new Set();
  let overlay = null, canvas = null, ctx2d = null, best = [];
  let mode = 'menu', menuSel = 0, over = false, time = 0, submitted = false;
  let racers = [];
  let phase = 'play', phaseT = 0, ready = [false, false]; // phase: ready (chờ 2 người) | count (đếm ngược) | play
  // Tên tài khoản gắn vào đường đua nào (0 = trái/W, 1 = phải/↑); Tab ở sảnh để đổi.
  let meSide = 0;
  const nameFor = (i) => (i === meSide ? me?.name || 'Bạn' : `Người chơi ${i + 1}`);
  const COUNTDOWN = 3;
  let cdN = -1; // số đếm ngược đã bíp (3-2-1, 0 = bắt đầu); -1 = chưa bíp
  const countBeep = (n) => { if (n !== cdN) { cdN = n; gsfx('gameCount', n); } };

  // ---- Nhãn: lời mời trên sofa, kỷ lục trên TV ----
  const prompt = document.createElement('button');
  prompt.className = 'pong-prompt';
  prompt.innerHTML = RACE_MAINTENANCE ? '🚧 Đang bảo trì' : '🏎️ Đua xe <kbd>Space</kbd>';
  if (RACE_MAINTENANCE) prompt.classList.add('maint');
  const enter = () => (RACE_MAINTENANCE ? undefined : onEnter ? onEnter() : join()); // bảo trì: không vào được // có onEnter (Đua xe): vào game mới, game Brick cũ mở bằng nút "Cổ điển" (joinClassic)
  prompt.addEventListener('click', enter);
  const promptWrap = document.createElement('div');
  promptWrap.appendChild(prompt);
  const promptObj = new CSS2DObject(promptWrap);
  promptObj.position.set(0, 1.7, 0);
  promptObj.visible = false;
  anchor.add(promptObj);
  const board = document.createElement('div');
  board.className = 'pong-board';
  const boardObj = new CSS2DObject(board);
  boardObj.position.set(0, 1.8, 0);
  tv.add(boardObj);

  client.onUpdate('scores:top', { token, game: 'racer' }, (rows) => {
    best = rows || [];
    if (RACE_MAINTENANCE) { board.classList.add('maint'); board.textContent = RACE_MAINT_TEXT; board.title = best.length ? `Kỷ lục: ${best[0].name} ${best[0].score}` : ''; return; } // bảo trì: nhãn một dòng, kỷ lục vẫn giữ
    board.innerHTML = best.length ? `🏎️ Kỷ lục: <b>${esc(best[0].name)}</b> <i>${best[0].score}</i>` : '🏎️ Đua xe · chưa có kỷ lục';
    if (overlay) renderSide();
  });

  // ---- Ván chơi ----
  function makeRacer(i, keys, seed, name) {
    return {
      i, keys, name, rng: mulberry(seed), lane: 1, cars: [], acc: 0, nextSpawn: 3, phase: 0,
      rows: 0, passed: 0, score: 0, level: 1, alive: true, time: 0, crashT: 0, crashAt: null,
    };
  }
  function start(m) {
    submitSolo();
    mode = m; over = false; submitted = false; held.clear();
    for (const c of ['Space', 'Enter', 'NumpadEnter']) startKeys.add(c);
    const seed = (Math.random() * 1e9) | 0;
    racers = m === 'solo'
      ? [makeRacer(0, SOLO_KEYS, seed, me?.name || 'Bạn')]
      : [makeRacer(0, VS_KEYS[0], seed, nameFor(0)), makeRacer(1, VS_KEYS[1], seed, nameFor(1))];
    phase = m === 'versus' ? 'ready' : 'count'; phaseT = 0; cdN = -1; ready = [false, false];
  }
  const baseTick = (r) => Math.max(36, 150 - (r.level - 1) * 12);
  const tickMs = (r) => baseTick(r) / (r.keys.boost.some((c) => held.has(c)) ? 2.2 : 1);

  function crashed(r) {
    const mine = carCells(r.lane, ROWS - 4);
    return r.cars.some((c) => carCells(c.lane, c.row).some(([x, y]) => mine.some(([mx, my]) => mx === x && my === y)));
  }
  function submitSolo() {
    const r = racers[0];
    if (mode === 'solo' && r && r.score > 0 && !submitted) { submitted = true; client.mutation('scores:submit', { token, game: 'racer', score: r.score }).catch(() => {}); }
  }
  function crash(r) {
    r.alive = false; r.crashT = 0; r.crashAt = r.time;
    gsfx('racerCrash');
    if (racers.every((q) => !q.alive)) {
      over = true; submitSolo();
      // Hết ván: sau tiếng va chạm. 2 người: có người thắng thì fanfare, hoà thì tiếng kết.
      const [x, y] = racers, end = mode === 'versus' && y && x.rows !== y.rows ? 'win' : 'end';
      setTimeout(() => { if (over && game.active) gsfx(end); }, 350);
    }
  }
  function tick(r) {
    r.phase++; r.rows++;
    for (const c of r.cars) c.row++;
    const before = r.cars.length;
    r.cars = r.cars.filter((c) => c.row < ROWS);
    const gone = before - r.cars.length;
    r.passed += gone;
    r.score = r.passed * 10 + r.rows;
    const lvl = r.level;
    r.level = 1 + Math.floor(r.passed / 7); // cứ vượt 7 xe là lên 1 cấp tốc độ
    if (r.level > lvl) gsfx('racerLevel'); else if (gone > 0) gsfx('racerPass');
    if (--r.nextSpawn <= 0) {
      // Luôn chừa ít nhất 1 làn trống; từ màn 3 có thể ra 2 xe cùng hàng.
      const lanes = [0, 1, 2].sort(() => r.rng() - 0.5);
      const roll = r.rng(), two = r.level >= 3 && roll < Math.min(0.45, (r.level - 2) * 0.07);
      for (const lane of lanes.slice(0, two ? 2 : 1)) r.cars.push({ lane, row: -4 });
      // Vùng tông cùng làn dài 5 hàng -> chừa thêm số hàng đủ ~260ms (theo tốc độ chưa tăng tốc) để kịp đổi làn.
      const minGap = 6 + Math.ceil(260 / baseTick(r));
      r.nextSpawn = minGap + Math.floor(r.rng() * 3);
    }
    if (crashed(r)) crash(r);
  }
  function step(dt) {
    time += dt;
    if (phase !== 'play') {
      if (phase === 'count') {
        phaseT += dt;
        if (phaseT >= COUNTDOWN) { phase = 'play'; countBeep(0); } else countBeep(Math.ceil(COUNTDOWN - phaseT));
      }
      return;
    }
    for (const r of racers) {
      if (!r.alive) { r.crashT += dt; continue; }
      if (over) continue;
      r.time += dt;
      r.acc += dt * 1000;
      let guard = 0;
      while (r.alive && r.acc >= tickMs(r) && guard++ < 8) { r.acc -= tickMs(r); tick(r); }
    }
  }
  function steer(r, d) {
    if (!r.alive || over || phase !== 'play') return;
    const lane = Math.max(0, Math.min(LANES - 1, r.lane + d));
    if (lane === r.lane) return;
    r.lane = lane;
    if (crashed(r)) crash(r);
  }

  // ---- Vẽ kiểu màn LCD ----
  function cell(g, ox, oy, x, y, on) {
    if (y < 0 || y >= ROWS) return;
    const px = ox + x * CELL, py = oy + y * CELL;
    g.fillStyle = on ? LCD.on : LCD.off;
    g.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
    g.fillStyle = on ? LCD.bg : 'rgba(158,173,134,0.6)';
    g.fillRect(px + 3, py + 3, CELL - 6, CELL - 6);
    g.fillStyle = on ? LCD.on : LCD.off;
    g.fillRect(px + 5, py + 5, CELL - 10, CELL - 10);
  }
  function text(g, str, x, y, size = 13, color = LCD.on, align = 'left', weight = 700) {
    g.font = `${weight} ${size}px Menlo, ui-monospace, "Courier New", monospace`;
    g.textAlign = align; g.fillStyle = color;
    g.fillText(str, x, y);
  }
  function drawRacer(g, r, ox) {
    const oy = 10;
    const lit = new Set();
    const on = (x, y) => lit.add(x + ',' + y);
    // Lề đường chạy: vạch đứt trôi xuống theo tốc độ.
    for (let y = 0; y < ROWS; y++) if ((((y - r.phase) % 4) + 4) % 4 !== 3) { on(0, y); on(COLS - 1, y); }
    for (const c of r.cars) for (const [x, y] of carCells(c.lane, c.row)) on(x, y);
    if (r.alive) for (const [x, y] of carCells(r.lane, ROWS - 4)) on(x, y);
    else if (Math.floor(r.crashT * 8) % 2 === 0 || r.crashT > 1.5) {
      // Nổ: hình chữ X 4×4 nhấp nháy tại chỗ tông.
      const x0 = laneCol(r.lane), y0 = ROWS - 4;
      for (const [k, d] of [[0, 0], [1, 1], [2, 1], [3, 2]]) { on(x0 + d, y0 + k); on(x0 + 2 - d, y0 + k); }
    }
    g.fillStyle = LCD.bg;
    g.fillRect(ox, 0, VIEW_W + HUD_W, H);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) cell(g, ox, oy, x, y, lit.has(x + ',' + y));
    g.strokeStyle = LCD.on; g.lineWidth = 2;
    g.strokeRect(ox + 1, oy - 2, VIEW_W - 2, ROWS * CELL + 4);
    const hx = ox + VIEW_W + 12;
    text(g, r.name.slice(0, 12), hx, 30, 13);
    text(g, 'ĐIỂM', hx, 64, 11, LCD.dim); text(g, String(r.score).padStart(6, '0'), hx, 82, 17);
    text(g, 'TỐC ĐỘ', hx, 112, 11, LCD.dim); text(g, String(r.level), hx, 132, 20);
    text(g, 'THỜI GIAN', hx, 162, 11, LCD.dim); text(g, `${r.time.toFixed(1)}s`, hx, 182, 17);
    text(g, 'XE ĐÃ VƯỢT', hx, 212, 11, LCD.dim); text(g, String(r.passed), hx, 232, 17);
    const keys = mode === 'solo' ? ['← → / A D: đổi làn', '↑ W Space: nhanh'] : r.i === 0 ? ['A D: chuyển làn', 'W: tăng tốc'] : ['← →: chuyển làn', '↑: tăng tốc'];
    keys.forEach((k, j) => text(g, k, hx, 300 + j * 16, 10, LCD.dim, 'left', 500));
    if (!r.alive && !over) { g.fillStyle = 'rgba(31,42,26,0.85)'; g.fillRect(ox + 10, H / 2 - 22, VIEW_W - 20, 40); text(g, 'TÔNG XE!', ox + VIEW_W / 2, H / 2 + 5, 18, LCD.bg, 'center'); }
    if (phase === 'ready') {
      // Ô sẵn sàng nằm ngay trên đường đua của người đó (P1 trái, P2 phải).
      const ok = ready[r.i];
      g.fillStyle = ok ? 'rgba(31,42,26,0.9)' : 'rgba(31,42,26,0.75)';
      g.fillRect(ox + 10, H / 2 - 40, VIEW_W - 20, 76);
      text(g, ok ? 'SẴN SÀNG ✓' : 'CHƯA SẴN SÀNG', ox + VIEW_W / 2, H / 2 - 18, 15, LCD.bg, 'center', 800);
      text(g, `${r.i === 0 ? 'P1 trái' : 'P2 phải'}${r.i === meSide ? ' · BẠN' : ''}`, ox + VIEW_W / 2, H / 2 + 2, 11, '#c7d2b5', 'center', 700);
      text(g, ok ? 'chờ người kia…' : `bấm ${r.i === 0 ? 'W' : '↑'} để sẵn sàng`, ox + VIEW_W / 2, H / 2 + 20, 11, '#c7d2b5', 'center', 600);
      if (r.i === 1) text(g, 'Tab: đổi phía của bạn', ox - GAP / 2, H - 2, 10, '#c7d2b5', 'center', 600);
    } else if (phase === 'count') {
      g.fillStyle = 'rgba(31,42,26,0.8)'; g.fillRect(ox + 40, H / 2 - 36, VIEW_W - 80, 64);
      text(g, String(Math.ceil(COUNTDOWN - phaseT)), ox + VIEW_W / 2, H / 2 + 14, 40, LCD.bg, 'center', 800);
    }
  }
  function paint(g) {
    g.fillStyle = '#2b3326';
    g.fillRect(0, 0, W, H);
    if (mode === 'menu') return paintMenu(g);
    if (mode === 'solo') drawRacer(g, racers[0], (W - VIEW_W - HUD_W) / 2);
    else racers.forEach((r, k) => drawRacer(g, r, k * (VIEW_W + HUD_W + GAP)));
    if (over) {
      g.fillStyle = 'rgba(31,42,26,0.9)';
      g.fillRect(W / 2 - 210, H / 2 - 60, 420, 120);
      let title, sub;
      if (mode === 'solo') { title = 'TÔNG XE RỒI!'; sub = `${racers[0].score} điểm · sống ${racers[0].time.toFixed(1)}s · tốc độ ${racers[0].level}`; }
      else {
        // Hai bên gặp cùng một dòng xe theo từng hàng -> ai đi được xa hơn là sống lâu hơn (tăng tốc không bị thiệt).
        const [a, b] = racers, diff = a.rows - b.rows;
        title = diff === 0 ? 'HOÀ!' : `🏆 ${(diff > 0 ? a : b).name} THẮNG`;
        sub = `${a.name}: ${a.score} điểm · ${b.name}: ${b.score} điểm`;
      }
      text(g, title, W / 2, H / 2 - 16, 24, LCD.bg, 'center', 800);
      text(g, sub, W / 2, H / 2 + 12, 13, LCD.bg, 'center', 500);
      text(g, 'Enter chơi lại · M về menu · Esc rời game', W / 2, H / 2 + 40, 12, '#c7d2b5', 'center', 500);
    }
  }
  function paintMenu(g) {
    g.fillStyle = LCD.bg;
    g.fillRect(W / 2 - 220, 10, 440, H - 20);
    // Hai chiếc xe trang trí chạy lên xuống.
    for (const [k, x] of [[0, W / 2 - 205], [1, W / 2 + 151]]) {
      const yy = 30 + Math.floor((time * 6 + k * 7) % 14) * CELL;
      for (const [dx, dy] of CAR) cell(g, x, 10, dx, Math.min(ROWS - 4, Math.floor(yy / CELL) - 1) + dy, true);
    }
    text(g, 'ĐUA XE', W / 2, 90, 40, LCD.on, 'center', 800);
    text(g, 'BRICK GAME 9999 IN 1', W / 2, 114, 12, LCD.dim, 'center', 600);
    ['1 NGƯỜI · càng lúc càng nhanh', '2 NGƯỜI · ai sống lâu hơn'].forEach((o, k) => {
      const y = 170 + k * 50, sel = k === menuSel;
      g.fillStyle = sel ? LCD.on : 'rgba(31,42,26,0.1)';
      g.fillRect(W / 2 - 150, y - 24, 300, 38);
      text(g, `${k + 1}. ${o}`, W / 2, y, 15, sel ? LCD.bg : LCD.on, 'center');
    });
    text(g, '↑ ↓ chọn · Enter / Space bắt đầu · hoặc bấm 1 / 2', W / 2, 290, 11, LCD.dim, 'center', 500);
    text(g, '2P: P1 (trái) A D + W · P2 (phải) ← → + ↑', W / 2, 314, 11, LCD.dim, 'center', 500);
    text(g, 'Tông 1 xe là thua · giữ phím lên để chạy nhanh', W / 2, 334, 11, LCD.dim, 'center', 500);
  }

  // ---- Vào / rời game ----
  const onKeyUp = (e) => { held.delete(e.code); startKeys.delete(e.code); };
  const onBlur = () => held.clear();
  function join() {
    if (RACE_MAINTENANCE || game.active || !me) return; // bảo trì: cả nút "Cổ điển" cũng không vào
    if (poemGate(join)) return; // thơ giờ làm hiện TRƯỚC khi vào, đóng thẻ mới vào
    game.active = true;
    lockWalk(true);
    sit();
    openOverlay();
    mode = 'menu'; racers = [];
    addEventListener('keyup', onKeyUp);
    addEventListener('blur', onBlur);
    screen.override = drawMini;
  }
  function leave() {
    if (!game.active) return;
    submitSolo();
    game.active = false;
    held.clear();
    removeEventListener('keyup', onKeyUp);
    removeEventListener('blur', onBlur);
    lockWalk(false); // vẫn ngồi trên sofa; đi lại là tự đứng dậy
    screen.override = null;
    overlay?.remove();
    overlay = canvas = ctx2d = null;
  }
  function openOverlay() {
    overlay = document.createElement('div');
    overlay.className = 'racer panel';
    overlay.innerHTML = `
      <div class="pong-head"><span class="pong-names">🏎️ Đua xe</span><span class="game-modes"><button class="ghost" data-m="solo">1 người</button><button class="ghost" data-m="versus">2 người</button></span><button class="ghost racer-leave">Rời game (Esc)</button></div>
      <canvas width="${W}" height="${H}"></canvas>
      <div class="racer-side"></div>`;
    document.body.appendChild(overlay);
    canvas = overlay.querySelector('canvas');
    ctx2d = canvas.getContext('2d');
    addSoundButton(overlay);
    overlay.querySelector('.racer-leave').addEventListener('click', leave);
    overlay.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { b.blur(); start(b.dataset.m); }));
    renderSide();
  }
  function renderSide() {
    const el = overlay?.querySelector('.racer-side');
    if (!el) return;
    el.innerHTML = `<span class="lbl">Top 5 · 1 người</span>${best.map((r, i) => `<span class="snake-row ${r.name === me.name ? 'me' : ''}"><span>${i + 1}. ${esc(r.name)}</span><b>${r.score}</b></span>`).join('') || '<span class="muted">Chưa có ai chơi</span>'}`;
  }

  // Màn hình TV 3D (96×72): co cả khung vào cho vừa.
  function drawMini(g, w, h) {
    if (!canvas) return;
    g.fillStyle = '#2b3326';
    g.fillRect(0, 0, w, h);
    const s = Math.min(w / W, h / H);
    g.drawImage(canvas, (w - W * s) / 2, (h - H * s) / 2, W * s, H * s);
  }

  function update(dt, near) {
    game.near = near;
    promptObj.visible = !!me && near && !game.active;
    if (!game.active) return;
    step(Math.min(0.1, dt));
    if (ctx2d) paint(ctx2d);
  }
  function onKey(e) {
    const code = e.code, k = e.key.toLowerCase();
    if (!game.active) { if (k === ' ' && game.near && me) { if (!e.repeat) enter(); return true; } return false; }
    if (e.metaKey || e.ctrlKey) return false;
    if (code === 'Escape') { leave(); return true; }
    if (e.repeat && startKeys.has(code)) return true; // phím vừa bấm để bắt đầu, đang giữ
    held.add(code);
    if (mode === 'menu') {
      if (e.repeat) return true;
      if (['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS'].includes(code)) menuSel = 1 - menuSel;
      else if (code === 'Digit1' || code === 'Numpad1') start('solo');
      else if (code === 'Digit2' || code === 'Numpad2') start('versus');
      else if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') start(menuSel ? 'versus' : 'solo');
      return true;
    }
    if (over) {
      if (e.repeat) return true;
      if (code === 'Enter' || code === 'NumpadEnter') start(mode);
      else if (code === 'KeyM') { submitSolo(); mode = 'menu'; racers = []; }
      return true;
    }
    if (e.repeat) return true; // giữ phím không tự nhảy nhiều làn
    if (phase === 'ready') {
      if (code === 'Tab') { meSide = 1 - meSide; racers.forEach((r) => { r.name = nameFor(r.i); }); return true; }
      racers.forEach((r) => { if (r.keys.boost.includes(code)) ready[r.i] = !ready[r.i]; });
      if (ready[0] && ready[1]) { phase = 'count'; phaseT = 0; cdN = -1; }
      if (code === 'KeyM') { mode = 'menu'; racers = []; }
      return true;
    }
    for (const r of racers) {
      if (r.keys.left.includes(code)) steer(r, -1);
      if (r.keys.right.includes(code)) steer(r, 1);
    }
    return true; // đang chơi: nuốt mọi phím để không đi lại / mở thứ khác
  }
  return { game, update, onKey, leave, JOIN_RANGE, joinClassic: join, sit: () => sit() };
}
