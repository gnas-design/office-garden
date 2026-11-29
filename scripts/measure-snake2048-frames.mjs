// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo độ "đều" của rắn MÌNH theo từng khung vẽ (rAF) ở chủ bàn / một mình, với tần số quét và jitter khung thật (60 / 75 / 120 / 144 Hz).
// Lỗi gốc cần bắt (28/10, chủ sản phẩm báo "giật dù máy mạnh"): chủ bàn mô phỏng bước cố định 1/60 s nhưng vẽ theo rAF không nội suy → khung thì đi 0 bước, khung thì 2 bước.
// Chỉ số: mỗi khung tính quãng đầu rắn mình đi / (SPEED × dt). Khung "đều" = trong 0,75 … 1,25. In % khung lệch, hệ số biến thiên (CV) và số khung đứng yên (< 0,25).
// Dùng: node scripts/measure-snake2048-frames.mjs [--src=<thư mục src>] [--secs=20]
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const SRC = path.resolve(arg('src', new URL('../src', import.meta.url).pathname)), SECS = Number(arg('secs', 20));
const imp = (p) => import(pathToFileURL(path.join(SRC, p)).href);
const { createTable } = await imp('snake2048/net.js');
const { SPEED } = await imp('snake2048/data.js');
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rows = [];
for (const hz of [60, 75, 120, 144]) {
  const rnd = mulberry(hz), table = createTable({ name: 'Solo', best: 0, rnd: mulberry(5), now: () => 0 });
  table.join();
  let t = 0, px = null, py = null; const ratios = [];
  const frames = Math.round(SECS * hz), base = 1 / hz;
  for (let f = 0; f < frames + 120; f++) {
    const dt = Math.max(0.002, base + (rnd() - 0.5) * 0.0006); t += dt; // jitter khung ±0,3 ms như trình duyệt thật
    table.update(dt, { turn: 0, target: Math.PI / 3 + Math.sin(t * 0.7) * 0.6, boost: false });
    const me = table.me; if (!me?.alive) { px = null; continue; }
    if (f >= 120 && px != null) ratios.push(Math.hypot(me.x - px, me.y - py) / (SPEED * dt));
    px = me.x; py = me.y;
  }
  const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length, sd = Math.sqrt(ratios.reduce((a, b) => a + (b - mean) ** 2, 0) / ratios.length);
  rows.push({ hz, frames: ratios.length, uneven: `${(100 * ratios.filter((r) => r < 0.75 || r > 1.25).length / ratios.length).toFixed(1)} %`, still: ratios.filter((r) => r < 0.25).length, cv: +(sd / mean).toFixed(3) });
}
console.log(`src = ${SRC}`); console.table(rows);
