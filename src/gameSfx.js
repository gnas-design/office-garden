// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Âm thanh đơn giản cho các game nhỏ: rắn (src/snake.js), đua xe (src/racer.js). Tiếng bắn ong (bee*) gỡ cùng game 05/11/2026.
// Tổng hợp bằng Web Audio, không có file âm thanh; dùng chung AudioContext / loa / nút bật tắt (khoá office-garden-sfx) của src/sfx.js
// qua `sfx.add`. Mỗi game gọi `gsfx(tên)`: không phát khi tab ẩn, và mỗi loại tiếng cách nhau ≥ 80 ms (không chồng dày). Chỉ người đang
// chơi nghe (game gọi khi `game.active`); người đứng xem không nghe.
import { kit, sfx } from './sfx.js';

const { note, hiss } = kit;
const up = (list, step, o) => list.forEach((f, i) => note(f, { at: i * step, ...o }));

sfx.add({
  // Đếm ngược 3-2-1 (đua xe 2 người): n > 0 bíp thấp, n = 0 ("bắt đầu") bíp cao.
  gameCount: (n = 1) => (n > 0 ? note(520, { dur: 0.14, vol: 0.4 }) : note(1040, { dur: 0.4, vol: 0.45 })),
  // Rắn.
  snakeEat: () => { note(1250, { dur: 0.06, type: 'square', vol: 0.1 }); note(1750, { at: 0.05, dur: 0.07, type: 'square', vol: 0.1 }); },
  snakeDie: () => { up([392, 330, 262, 196], 0.11, { dur: 0.16, type: 'square', vol: 0.12 }); note(220, { at: 0.1, dur: 0.5, type: 'sawtooth', vol: 0.12, to: 70 }); },
  // Đua xe.
  racerPass: () => hiss({ dur: 0.15, vol: 0.16, f: 600, to: 2500, q: 1.2 }), // vượt xe: vút nhẹ
  racerCrash: () => { note(90, { dur: 0.3, vol: 0.55, to: 45 }); hiss({ dur: 0.25, vol: 0.35, type: 'lowpass', f: 800 }); }, // va chạm: thịch
  racerLevel: () => up([523, 659, 784], 0.06, { dur: 0.18, type: 'triangle', vol: 0.4 }), // lên cấp tốc độ
});

const last = Object.create(null);
// Phát tiếng game: bỏ qua khi tab ẩn, và nếu cùng loại vừa phát chưa đủ 80 ms. Tắt âm (sfx.on) do sfx.play xử lý.
export function gsfx(name, ...args) {
  if (document.hidden) return;
  const t = performance.now();
  if (t - (last[name] ?? -1e9) < 80) return;
  last[name] = t;
  sfx.play(name, ...args);
}

// Nút 🔊 bật / tắt tiếng chung (cùng khoá với Splendor và võ đài), chèn vào đầu overlay game ngay trước nút "Rời".
export function addSoundButton(overlay) {
  const head = overlay?.querySelector('.pong-head');
  if (!head) return;
  const b = document.createElement('button');
  b.className = `ghost spl-sound game-snd${sfx.on ? '' : ' off'}`;
  b.title = 'Bật/tắt âm thanh (dùng chung với các game khác)';
  b.textContent = '🔊';
  b.addEventListener('click', () => { b.blur(); b.classList.toggle('off', !sfx.toggle()); });
  head.insertBefore(b, head.lastElementChild);
}
