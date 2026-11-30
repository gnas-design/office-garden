// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Game rắn trên máy arcade: tới gần máy -> Space để chơi. Điểm cao nhất của mỗi người lưu trên Convex,
// top 5 hiện trong overlay (biển trên máy chỉ còn ở máy rắn cũ / lúc bảo trì). Khi chơi, màn hình máy 3D cũng chiếu đúng ván đang chơi.
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { gsfx, addSoundButton } from './gameSfx.js';
import { poemGate } from './gamePoem.js';

const COLS = 24, ROWS = 18, CELL = 20;
const JOIN_RANGE = 2.2;
const BOARD_Y = 4.4, PROMPT_Y = 3.0; // biển bảo trì trên bàn rắn: neo đáy ở 4,4 m (cao hơn hẳn đầu người ngồi / đứng); nhãn Space ở 3,0 m
const DIRS = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function createSnake({ client, token, me, machine, screen, lockWalk, teleport, onEnter, label, title, labelFn, approachFn, range = JOIN_RANGE, maintText }) {
  const game = { active: false, near: false };
  let snake, dir, queue = [], food, score = 0, alive = false, tickAt = 0, speed = 140, best = [];
  let overlay = null, canvas = null, ctx2d = null, scoreEl = null, shownScore = -1, submitted = false;

  // ---- Nhãn trên máy ----
  const prompt = document.createElement('button');
  prompt.className = 'pong-prompt';
  prompt.innerHTML = maintText ? '🚧 Đang bảo trì' : `${label || '🐍 Chơi rắn'} <kbd>Space</kbd>`;
  if (maintText) prompt.classList.add('maint'); // bảo trì (src/snake2048/maint.js): nhãn không bấm được, Space không vào
  let lastLabel = '';
  const enter = () => { if (!maintText) return onEnter ? onEnter() : join(); }; // có onEnter (Rắn Công Sở): vào game mới, rắn cũ mở bằng nút "Cổ điển" (joinClassic)
  prompt.addEventListener('click', enter);
  const promptWrap = document.createElement('div');
  promptWrap.appendChild(prompt);
  const promptObj = new CSS2DObject(promptWrap);
  promptObj.position.set(0, onEnter ? PROMPT_Y : 2.5, 0);
  promptObj.visible = false;
  machine.add(promptObj);
  // Biển trên máy: rắn cũ (không có onEnter) = kỷ lục rắn cũ; bảo trì = một dòng maintText. Bàn Rắn Công Sở (onEnter) KHÔNG còn biển bay
  // (đã duyệt "một cái bảng giống vườn thú nhưng dành cho game"): top tuần nằm ở Góc Vinh Danh (src/vinhdanh.js; Bảng Game đứng sàn giữa phòng đã gỡ 05/11)
  // bỏ luôn đăng ký top3:week / scores:top của biển và bảng "🏆 Trận này" (trong màn chơi đã có bảng điểm trận).
  if (maintText || !onEnter) {
    const board = document.createElement('div');
    board.className = 'pong-board';
    const boardWrap = document.createElement('div'); // CSS2D đặt wrapper theo tâm; CSS `.snake-board-wrap > .pong-board` kéo bảng lên để ĐÁY bảng nằm ở điểm neo
    boardWrap.className = 'snake-board-wrap';
    boardWrap.appendChild(board);
    const boardObj = new CSS2DObject(boardWrap);
    boardObj.position.set(0, BOARD_Y, 0);
    machine.add(boardObj);
    if (maintText) { board.classList.add('maint'); board.textContent = maintText; } // bảo trì: bảng một dòng, không đọc điểm Convex
    else client.onUpdate('scores:top', { token, game: 'snake' }, (rows) => {
      best = rows || [];
      board.innerHTML = best.length ? `🐍 Kỷ lục: <b>${esc(best[0].name)}</b> <i>${best[0].score}</i>` : '🐍 Rắn · chưa có kỷ lục';
      if (overlay) renderSide();
    });
  }
  const loadClassicBest = () => { if (onEnter) client.query('scores:top', { token, game: 'snake' }).then((rows) => { best = rows || []; if (overlay) renderSide(); }).catch(() => {}); };

  function reset() {
    snake = [[8, 9], [7, 9], [6, 9]];
    dir = [1, 0]; queue = [];
    score = 0; speed = 140; alive = true; submitted = false;
    placeFood();
    tickAt = performance.now() + speed;
  }
  function placeFood() {
    do food = [(Math.random() * COLS) | 0, (Math.random() * ROWS) | 0];
    while (snake.some(([x, y]) => x === food[0] && y === food[1]));
  }
  function tick() {
    if (queue.length) dir = queue.shift();
    const head = [snake[0][0] + dir[0], snake[0][1] + dir[1]];
    if (head[0] < 0 || head[0] >= COLS || head[1] < 0 || head[1] >= ROWS || snake.some(([x, y]) => x === head[0] && y === head[1])) {
      alive = false;
      gsfx('snakeDie');
      if (score > 0 && !submitted) { submitted = true; client.mutation('scores:submit', { token, game: 'snake', score }).catch(() => {}); }
      return;
    }
    snake.unshift(head);
    if (head[0] === food[0] && head[1] === food[1]) { score++; speed = Math.max(70, 140 - score * 4); placeFood(); gsfx('snakeEat'); } else snake.pop();
  }

  // Đứng vào chỗ trước máy, quay mặt vào máy (dùng chung cho rắn cũ và Rắn Công Sở).
  function approach() {
    if (approachFn) return approachFn(); // bàn nhiều ghế: main.js đưa người chơi tới ghế gần nhất
    const w = machine.localToWorld(machine.position.clone().set(0, 0, 1.05));
    const c = machine.getWorldPosition(machine.position.clone());
    teleport(w.x, w.z, Math.atan2(c.x - w.x, c.z - w.z));
  }
  function join() {
    if (game.active || !me) return;
    if (poemGate(join)) return; // thơ giờ làm hiện TRƯỚC khi vào, đóng thẻ mới vào
    game.active = true;
    lockWalk(true);
    approach();
    openOverlay();
    loadClassicBest();
    reset();
    screen.override = drawMini;
  }
  function leave() {
    if (!game.active) return;
    game.active = false;
    alive = false;
    lockWalk(false);
    screen.override = null;
    overlay?.remove();
    overlay = canvas = ctx2d = scoreEl = null;
  }

  function openOverlay() {
    overlay = document.createElement('div');
    overlay.className = 'snake panel';
    overlay.innerHTML = `
      <div class="pong-head"><span class="pong-names">🐍 Rắn · <b class="snake-score">0</b></span><button class="ghost snake-leave">Rời máy (Esc)</button></div>
      <div class="snake-body"><canvas width="${COLS * CELL}" height="${ROWS * CELL}"></canvas><div class="snake-side"></div></div>
      <div class="pong-hint">↑ ↓ ← → hoặc W A S D để lái · ăn mồi để dài ra, đâm tường hoặc tự cắn là thua</div>`;
    document.body.appendChild(overlay);
    canvas = overlay.querySelector('canvas');
    ctx2d = canvas.getContext('2d');
    scoreEl = overlay.querySelector('.snake-score');
    shownScore = -1;
    addSoundButton(overlay);
    overlay.querySelector('.snake-leave').addEventListener('click', leave);
    renderSide();
  }
  function renderSide() {
    const el = overlay?.querySelector('.snake-side');
    if (!el) return;
    el.innerHTML = `<div class="lbl">Top 5</div>${best.map((r, i) => `<div class="snake-row ${r.name === me.name ? 'me' : ''}"><span>${i + 1}. ${esc(r.name)}</span><b>${r.score}</b></div>`).join('') || '<div class="muted">Chưa có ai chơi</div>'}`;
  }

  // Vẽ ván lên canvas g kích thước w×h (overlay dùng CELL=20; màn hình máy 3D dùng 96×72).
  function paint(g, w, h) {
    const cw = w / COLS, ch = h / ROWS;
    g.fillStyle = '#05140a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ef4444';
    g.fillRect(food[0] * cw + 1, food[1] * ch + 1, cw - 2, ch - 2);
    snake.forEach(([x, y], i) => {
      g.fillStyle = i === 0 ? '#bbf7d0' : '#4ade80';
      g.fillRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2);
    });
  }
  function drawMini(g, w, h) { if (snake) paint(g, w, h); }
  function draw() {
    paint(ctx2d, canvas.width, canvas.height);
    if (shownScore !== score) { shownScore = score; scoreEl.textContent = score; } // draw chạy mỗi khung hình: chỉ ghi DOM khi đổi
    if (!alive) {
      const W = canvas.width, H = canvas.height;
      ctx2d.fillStyle = 'rgba(0,0,0,0.6)';
      ctx2d.fillRect(0, H / 2 - 34, W, 68);
      ctx2d.fillStyle = '#fff';
      ctx2d.textAlign = 'center';
      ctx2d.font = '700 20px Inter, system-ui, sans-serif';
      ctx2d.fillText(`Thua rồi · ${score} điểm`, W / 2, H / 2 - 4);
      ctx2d.font = '500 13px Inter, system-ui, sans-serif';
      ctx2d.fillText('Space để chơi lại · Esc để rời máy', W / 2, H / 2 + 20);
    }
  }

  function update(dt, near) {
    void dt;
    game.near = near;
    promptObj.visible = !!me && near && !game.active;
    if (labelFn && !maintText && promptObj.visible) { const html = `${labelFn()} <kbd>Space</kbd>`; if (html !== lastLabel) { lastLabel = html; prompt.innerHTML = html; } } // nhãn đổi theo chỗ còn trống
    if (!game.active) return;
    const now = performance.now();
    if (now - tickAt > 3 * speed) tickAt = now + speed; // tab ẩn / khựng lâu: không bù hàng loạt tick (rắn đâm tường khi quay lại)
    while (alive && now >= tickAt) { tick(); tickAt += speed; }
    if (ctx2d) draw();
  }
  function onKey(e) {
    const k = e.key.toLowerCase();
    if (!game.active) { if (k === ' ' && game.near && me) { if (!e.repeat) enter(); return true; } return false; }
    if (k === 'escape') { leave(); return true; }
    if (k === ' ') { if (!alive) reset(); return true; }
    const d = DIRS[k];
    if (d) {
      // Hàng đợi 2 bước: bấm Up rồi Left trong cùng một tick thì cả hai đều được nhận; kiểm đảo hướng/trùng với phím cuối hàng đợi.
      const last = queue.length ? queue[queue.length - 1] : dir;
      if (queue.length < 2 && !(d[0] === -last[0] && d[1] === -last[1]) && !(d[0] === last[0] && d[1] === last[1])) queue.push(d);
      return true;
    }
    return false;
  }
  return { game, update, onKey, leave, JOIN_RANGE: range, joinClassic: join, approach };
}
