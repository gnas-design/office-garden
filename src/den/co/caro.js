// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ❌⭕ Caro 5 · Am Vui Vẻ: bàn 25 × 25 (từ 10/11/2026, chủ sản phẩm "mở rộng bàn cờ"; trước 15 × 15), X đi trước, đủ 5 ô liền
// (ngang / dọc / chéo, từ 5 trở lên) là thắng. "Luật chặn 2 đầu" BẬT sẵn (trước tắt sẵn), người chơi tắt được ở hộp chọn ván
// dãy 5 bị quân đối thủ chặn cả hai đầu thì không tính; mép bàn không tính là chặn. Đầy bàn là hoà.
// Cỡ bàn: MỘT hằng NB dùng cho luật, máy, vẽ, ghi ô, mã nước relay (net.js). Mỗi ván mang cỡ riêng s.n (∈ SIZES) để còn chơi được với máy bản cũ
// (15 × 15) trong lúc chuyển: lời mời / trả lời relay kèm `n` (net.js); bản cũ không gửi `n` ⇒ ván 15 × 15 (OLD).
// Máy: chấm điểm mẫu (5, 4 mở, 4 bị chặn, 3 mở…) cho cả công và thủ; Dễ bỏ qua 3 mở của người chơi 40 % số lần; Khó xem trước 1 nước đáp.
export const NB = 25, OLD = 15, SIZES = [NB, OLD]; // SIZES[0] = cỡ mặc định của bản này; OLD = cỡ của máy chưa gửi `n`
export const BLOCK2 = true; // luật chặn 2 đầu mặc định (ván máy, lời mời người, preview); ván người luôn theo b2 trong lời mời
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
const COLS = 'abcdefghijklmnopqrstuvwxyz';
const sizeOf = (b) => (b.length === NB * NB ? NB : b.length === OLD * OLD ? OLD : Math.round(Math.sqrt(b.length)));
const cellN = (n, x, y) => (x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x);
export const cname = (i, n = NB) => COLS[i % n] + (n - ((i / n) | 0)); // cột a–y (bàn 15: a–o), hàng 1–25 từ dưới lên

export function init(o = {}) {
  const n = SIZES.includes(o.n) ? o.n : NB;
  return { n, b: new Array(n * n).fill(0), turn: 0, hist: [], over: null, check: false, block2: o.block2 == null ? BLOCK2 : !!o.block2, line: null };
}
// Dải quân liền qua ô i theo hướng (dx, dy): số quân, số đầu mở, 2 ô đầu mút
function run(b, i, dx, dy, v, n = sizeOf(b)) {
  const x0 = i % n, y0 = (i / n) | 0; let k = 1, open = 0; const ends = [];
  for (const s of [1, -1]) { let x = x0 + dx * s, y = y0 + dy * s; while (b[cellN(n, x, y)] === v) { k++; x += dx * s; y += dy * s; } const e = cellN(n, x, y); ends.push(e); if (e >= 0 && !b[e]) open++; }
  return { n: k, open, ends };
}
export function winLine(s, i) {
  const v = s.b[i]; if (!v) return null;
  const n = sizeOf(s.b), cell = (x, y) => cellN(n, x, y);
  for (const [dx, dy] of DIRS) {
    const r = run(s.b, i, dx, dy, v, n); if (r.n < 5) continue;
    if (s.block2 && r.ends.every((e) => e >= 0 && s.b[e] && s.b[e] !== v)) continue; // chặn hai đầu: không tính (mép bàn e = −1 không phải chặn)
    const x0 = i % n, y0 = (i / n) | 0; let a = 0, z = 0; while (s.b[cell(x0 - dx * (a + 1), y0 - dy * (a + 1))] === v) a++; while (s.b[cell(x0 + dx * (z + 1), y0 + dy * (z + 1))] === v) z++;
    return [cell(x0 - dx * a, y0 - dy * a), cell(x0 + dx * z, y0 + dy * z)];
  }
  return null;
}
export function play(s, i) {
  if (typeof i === 'object') i = i?.i;
  const n = sizeOf(s.b);
  if (s.over || !Number.isInteger(i) || !(i >= 0 && i < n * n) || s.b[i]) return null;
  const side = s.turn; s.b[i] = side + 1;
  const text = `${side ? 'O' : 'X'} ${cname(i, n)}`; s.hist.push({ m: { i }, side, text });
  s.line = winLine(s, i); s.turn ^= 1;
  s.over = s.line ? { w: side, why: '5 ô liền' } : s.hist.length >= n * n ? { w: -1, why: 'Đầy bàn (hoà)' } : null;
  return { text, snd: 'pen' };
}
export function undo(s) { const h = s.hist.pop(); if (!h) return; s.b[h.m.i] = 0; s.turn = h.side; s.over = null; s.line = null; }

// ---------- máy ----------
const SHAPE = (n, open) => (n >= 5 ? 1e7 : open === 0 ? 0 : n === 4 ? (open === 2 ? 1e6 : 1e5) : n === 3 ? (open === 2 ? 1e4 : 800) : n === 2 ? (open === 2 ? 300 : 40) : open === 2 ? 10 : 2);
// Điểm khi bên v đặt vào ô trống i (dull: bỏ qua 3 mở, dùng cho mức Dễ khi tính thủ)
export function score(b, i, v, dull = false) {
  b[i] = v; let sum = 0, big = 0; const n = sizeOf(b);
  for (const [dx, dy] of DIRS) { const r = run(b, i, dx, dy, v, n); let sc = SHAPE(r.n, r.open); if (dull && sc === 1e4) sc = 50; sum += sc; if (sc >= 1e4) big++; }
  b[i] = 0;
  return sum + (big >= 2 ? 5e5 : 0); // hai đường 3 mở / 4 cùng lúc ≈ một nước 4 mở
}
// Ô ứng viên: ô trống trong bán kính 2 quanh quân đã có (số ô chấm điểm theo số quân, không theo cỡ bàn); bàn trống: ô giữa
function cands(b) {
  const n = sizeOf(b), out = [], seen = new Uint8Array(n * n); let any = false;
  for (let i = 0; i < n * n; i++) if (b[i]) { any = true; const x = i % n, y = (i / n) | 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const c = cellN(n, x + dx, y + dy); if (c >= 0 && !b[c] && !seen[c]) { seen[c] = 1; out.push(c); } } }
  return any ? out : [cellN(n, n >> 1, n >> 1)];
}
export function best(s, lv = 'vua', rnd = Math.random) {
  const b = s.b, me = s.turn + 1, op = 3 - me, dull = lv === 'de' && rnd() < 0.4;
  const list = cands(b).map((i) => ({ i, v: score(b, i, me) + score(b, i, op, dull) * 0.9 + rnd() * (lv === 'de' ? 30 : 3) })).sort((a, z) => z.v - a.v);
  if (!list.length) return null;
  if (lv === 'kho' && list[0].v < 1e6) { // xem trước: đặt thử 6 ô tốt nhất, trừ nước đáp mạnh nhất của đối thủ
    let top = null;
    for (const c of list.slice(0, 6)) { b[c.i] = me; let worst = 0; for (const j of cands(b)) worst = Math.max(worst, score(b, j, op)); b[c.i] = 0; const v = c.v - worst * 0.6; if (!top || v > top.v) top = { i: c.i, v }; }
    return { i: top.i };
  }
  if (lv === 'de' && list.length > 2 && list[0].v < 1e5 && rnd() < 0.3) return { i: list[1 + ((rnd() * 2) | 0)].i };
  return { i: list[0].i };
}

// ---------- vẽ (mockup co.html?s=3; bàn 25: ----------
// Bàn 25: ô 30 đơn vị, lề 30 có toạ độ cột a–y trên / dưới, hàng 1–25 hai bên, 5 chấm mốc; bàn 15 giữ như cũ (ô 34, lề 20).
// SVG co theo khung màn chơi (play.js), phóng to / dời bằng lăn chuột / kéo (M.zoom). Lưới vẽ bằng MỘT path.
function svg(s, V) {
  const n = s.n || sizeOf(s.b), big = n > OLD, SZ = big ? 30 : 34, O = big ? 30 : 20, W = O * 2 + SZ * n, k = SZ / 34; // k: tỉ lệ nét quân theo ô
  const X = (i) => O + (i % n) * SZ, Y = (i) => O + ((i / n) | 0) * SZ;
  let g = `<rect width="${W}" height="${W}" rx="20" fill="#9d174d"/><rect x="10" y="10" width="${W - 20}" height="${W - 20}" rx="12" fill="#fffaf3"/>`;
  let d = '';
  for (let j = 0; j <= n; j++) d += `M${O + j * SZ} ${O}V${O + n * SZ}M${O} ${O + j * SZ}H${O + n * SZ}`;
  g += `<path d="${d}" stroke="#f9a8d4" stroke-width="1.3" fill="none" pointer-events="none"/>`;
  if (big) { // toạ độ ở lề (chữ nhỏ, không bắt chuột) + chấm mốc giúp đếm ô
    let t = '';
    for (let j = 0; j < n; j++) { const cx = O + j * SZ + SZ / 2, cy = O + j * SZ + SZ / 2 + 4; t += `<text x="${cx}" y="${O - 7}">${COLS[j]}</text><text x="${cx}" y="${W - O + 17}">${COLS[j]}</text><text x="${O / 2 + 3}" y="${cy}">${n - j}</text><text x="${W - O / 2 - 3}" y="${cy}">${n - j}</text>`; }
    g += `<g font-size="10.5" font-weight="700" fill="#be185d" text-anchor="middle" font-family="system-ui,sans-serif" pointer-events="none">${t}</g>`;
    const q = [6, n >> 1, n - 7];
    for (const a of q) for (const z of q) if ((a === z && a === (n >> 1)) || (a !== (n >> 1) && z !== (n >> 1))) g += `<circle cx="${O + a * SZ + SZ / 2}" cy="${O + z * SZ + SZ / 2}" r="2.6" fill="#f472b6" pointer-events="none"/>`;
  }
  const last = s.hist[s.hist.length - 1]?.m.i, p = 9 * k, sw = 5 * k;
  for (let i = 0; i < n * n; i++) {
    const x = X(i), y = Y(i), v = s.b[i];
    if (i === last || i === V.hint?.i) g += `<rect x="${x + 2}" y="${y + 2}" width="${SZ - 4}" height="${SZ - 4}" rx="6" fill="${i === last ? '#fde047' : '#38bdf8'}" fill-opacity=".55" pointer-events="none"/>`;
    if (v === 1) g += `<g class="${i === last && V.anim ? 'co-pop' : ''}" stroke="#dc2626" stroke-width="${sw}" stroke-linecap="round" pointer-events="none"><line x1="${x + p}" y1="${y + p}" x2="${x + SZ - p}" y2="${y + SZ - p}"/><line x1="${x + SZ - p}" y1="${y + p}" x2="${x + p}" y2="${y + SZ - p}"/></g>`;
    else if (v === 2) g += `<circle class="${i === last && V.anim ? 'co-pop' : ''}" cx="${x + SZ / 2}" cy="${y + SZ / 2}" r="${11 * k}" fill="none" stroke="#2563eb" stroke-width="${sw}" pointer-events="none"/>`;
    g += `<rect data-id="${i}" x="${x}" y="${y}" width="${SZ}" height="${SZ}" fill="transparent"/>`;
  }
  if (s.line) { const [a, z] = s.line; g += `<line x1="${X(a) + SZ / 2}" y1="${Y(a) + SZ / 2}" x2="${X(z) + SZ / 2}" y2="${Y(z) + SZ / 2}" stroke="#dc2626" stroke-width="${sw}" stroke-opacity=".6" stroke-linecap="round" pointer-events="none"/>`; }
  return { w: W, h: W, g };
}

export default {
  id: 'caro', title: 'Caro 5', bot: 'Bé Đào', botAv: '🌸', sides: ['❌ Chéo', '⭕ Tròn'], first: ['đi trước', 'đi sau'],
  sizes: SIZES, block2: BLOCK2, zoom: true, // net.js: cỡ bàn trong lời mời; play.js: chặn 2 đầu bật sẵn, phóng to bàn lớn
  init, play, undo, svg,
  click: (s, V, id) => (s.b[+id] ? null : { i: +id }),
  think: (s, lv) => new Promise((res) => setTimeout(() => res(best(s, lv)), 250)), // nghĩ nhanh (bàn 25: đo trong check-co.mjs), chờ 0,25 s cho tự nhiên
  hint: (s) => Promise.resolve(best(s, 'kho')),
  drawOk: (s, bot) => { const b = s.b, me = bot + 1, op = 3 - me; let a = 0, z = 0; for (const i of cands(b)) { a = Math.max(a, score(b, i, me)); z = Math.max(z, score(b, i, op)); } return a < 1e4 && z < 1e4 && s.hist.length >= 30; },
  capText: () => '',
  tip: (s) => `Bấm ô trống để đánh · đủ 5 ô liền là thắng${s?.block2 ? ' · đang bật chặn 2 đầu' : ''}${(s?.n || NB) > OLD ? ' · lăn chuột: phóng to' : ''}`,
  rules: `Bàn ${NB} × ${NB} (cột a–y, hàng 1–${NB} từ dưới lên), X đi trước. Ai có đủ 5 ô liền theo hàng ngang, dọc hoặc chéo (từ 5 trở lên) là thắng. "Luật chặn 2 đầu" bật sẵn: 5 ô bị quân đối thủ chặn cả hai đầu không tính thắng (mép bàn không tính là chặn); bỏ dấu ở hộp chọn ván để chơi không chặn. Đầy bàn là hoà. Bàn lớn: lăn chuột để phóng to / thu nhỏ, kéo để dời bàn, bấm đúp để về vừa màn hình.`,
};
