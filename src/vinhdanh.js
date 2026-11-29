// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bảng hướng dẫn "🎮 GAME ROOM có gì" (06/11, chủ sản phẩm "mấy cái board dựng sẵn thì kiểu bảng hướng dẫn zone đó có gì").
// Đứng đúng chỗ Góc Vinh Danh cũ (khung 3D createGameBoard(FAME_BOARD) ở src/world.js, đặt ở main.js), chỉ đổi mặt canvas: vẽ MỘT lần, không xoay vòng, không tải dữ liệu.
// Bấm bảng: main.js mở cửa sổ 🏆 Xếp hạng (src/xephang.js). Chunk lười nhỏ, nạp 1,5 s sau khi mở app. Món đang tắt thì bỏ dòng (Arcade Công Đức chưa lên: chưa in).
const LINES = [
  ['🐍', 'Rắn', 'bàn 8 người, ngồi là vào ván'],
  ['💎', 'Splendor', 'bàn cờ 4 người, chơi với máy cũng được'],
  ['🏎️', 'Đua xe', 'đang bảo trì'],
  ['📸', 'Chụp ảnh', 'ở Café'],
  ['🥊', 'Võ đài', 'đi lối kính phía dưới'],
];
const FOOT = 'Lại gần, bấm vào máy hoặc ghế để chơi · 🏆 Xếp hạng ở thanh dưới';

export function paintGameGuide(board, dirty) {
  const { canvas, tex, face } = board.userData, g = canvas.getContext('2d'), W = canvas.width, Hc = canvas.height, S = W / 768;
  const font = (w, px) => { g.font = `${w} ${Math.round(px * S)}px Inter, system-ui, sans-serif`; };
  const bg = g.createLinearGradient(0, 0, 0, Hc); bg.addColorStop(0, '#221f5c'); bg.addColorStop(1, '#0d0b2a');
  g.fillStyle = bg; g.fillRect(0, 0, W, Hc);
  g.strokeStyle = 'rgba(252,211,77,.55)'; g.lineWidth = 4 * S; g.strokeRect(10 * S, 10 * S, W - 20 * S, Hc - 20 * S);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  font(900, 50); g.fillStyle = '#fcd34d'; g.fillText('🎮 GAME ROOM', 34 * S, 78 * S);
  font(700, 22); g.fillStyle = '#a5b4fc'; g.textAlign = 'right'; g.fillText('có gì', W - 34 * S, 78 * S); g.textAlign = 'left';
  LINES.forEach(([ic, name, tail], i) => {
    const y = (142 + i * 58) * S, max = W - 68 * S;
    font(400, 32); g.fillStyle = '#fff'; g.fillText(ic, 34 * S, y);
    font(900, 32); g.fillStyle = '#ffffff'; const head = `${name}:`; g.fillText(head, 84 * S, y);
    const x = 84 * S + g.measureText(head).width + 10 * S;
    let sz = 28; do font(600, sz); while (g.measureText(tail).width > max - x + 34 * S && --sz > 18);
    g.fillStyle = '#e0e7ff'; g.fillText(tail, x, y);
  });
  g.fillStyle = 'rgba(165,180,252,.3)'; g.fillRect(34 * S, Hc - 70 * S, W - 68 * S, 2 * S);
  let fs = 21; do font(600, fs); while (g.measureText(FOOT).width > W - 68 * S && --fs > 14);
  g.fillStyle = '#a5b4fc'; g.fillText(FOOT, 34 * S, Hc - 36 * S);
  face.material.color.set('#ffffff'); tex.needsUpdate = true; dirty?.();
}
