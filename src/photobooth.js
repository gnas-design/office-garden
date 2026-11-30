// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Photobooth kiểu Hàn: chọn kiểu chụp (1 tấm Polaroid, 4 cắt dọc, lưới 2×2, 6 cắt), khung theo trend và màu ảnh, đếm ngược
// từng tấm, ghép thành ảnh JPEG rồi treo lên tường ảnh (Convex File Storage). Mỗi ảnh 2 file: ảnh to (độ phân giải ×2, chỉ tải
// khi mở xem / tải về) và ảnh nhỏ (thumbnail, cỡ bố cục gốc) cho tường ảnh và lưới album, để băng thông không tăng.
// Ảnh gốc từng tấm được giữ lại nên đổi khung / màu sau khi chụp vẫn xem lại ngay. createGallery: album + xem ảnh to (khung trên tường).
import { kit, sfx } from './sfx.js';
import { injectCss } from './css/inject.js';
import CSS_PHOTOBOOTH from './css/photobooth.css.js';
import { xmSeason } from './season/xm-time.js'; // 🎄 mùa Noel: 3 khung + 8 sticker Noel (QA local ?xmnow=YYYY-MM-DD)
injectCss('photobooth', CSS_PHOTOBOOTH); // CSS riêng (tách khỏi styles.css 29/10), chèn lúc module nạp
const CELL_W = 960, CELL_H = 720; // mỗi tấm chụp gốc (4:3, đã lật gương như preview); camera xin 1280×960
const OUT_SCALE = 2; // ảnh to = bố cục LAYOUTS × 2 (vd 4 cắt dọc 528×1712); thumbnail = bố cục gốc ×1
const BLUR_REF = 480; // độ mờ "da mịn" tính theo cỡ tấm cũ (480 px) cho cùng cảm giác ở mọi độ phân giải
const MAX_JPEG = 300_000, MAX_THUMB = 90_000, Q_FULL = 0.88, Q_THUMB = 0.8; // server nhận ≤ 320 KB / 100 KB (convex/photos.js)

// Kiểu chụp: số tấm + bố cục ảnh ghép. Kích thước tính bằng px của ảnh xuất ra.
const LAYOUTS = {
  polaroid: { label: '1 tấm', shots: 1, W: 360, H: 334, cells: [[12, 12, 336, 252]], foot: [264, 70] },
  strip4: { label: '4 tấm dọc', shots: 4, W: 264, H: 856, cells: [0, 1, 2, 3].map((k) => [12, 12 + k * 188, 240, 180]), foot: [764, 92] },
  grid4: { label: '2×2', shots: 4, W: 512, H: 476, cells: [0, 1, 2, 3].map((k) => [12 + (k % 2) * 248, 12 + Math.floor(k / 2) * 188, 240, 180]), foot: [388, 88] },
  grid6: { label: '6 tấm', shots: 6, W: 512, H: 664, cells: [0, 1, 2, 3, 4, 5].map((k) => [12 + (k % 2) * 248, 12 + Math.floor(k / 2) * 188, 240, 180]), foot: [576, 88] },
};
const FILTERS = {
  none: { label: 'Gốc', css: 'none' },
  bw: { label: 'Trắng đen', css: 'grayscale(1) contrast(1.12) brightness(1.04)' },
  vintage: { label: 'Vintage', css: 'sepia(0.35) saturate(0.85) contrast(1.05) brightness(1.06)' },
  soft: { label: 'Hồng hào', css: 'brightness(1.08) saturate(1.2) contrast(0.94)' },
};
// Làm đẹp (bật cùng lúc với màu ảnh, vẽ bằng canvas, không xử lý từng điểm ảnh):
// má hồng = 2 vệt hồng tròn mềm ở vị trí má theo khung oval canh mặt (không nhận diện mặt), phủ trong suốt, 3 mức;
// da mịn = vẽ chồng bản làm mờ nhẹ với độ trong 0,35; sáng da = sáng/tương phản nhẹ + lớp trắng ấm mỏng.
const BEAUTY = {
  blush: { label: '🌸 Má hồng' },
  smooth: { label: '✨ Da mịn' },
  bright: { label: '💡 Sáng da' },
};
const BLUSH_A = [0, 0.2, 0.3, 0.42]; // độ đậm má hồng theo mức 1..3 (độ phủ ở tâm vệt; soft-light thử rồi, trên da gần như không thấy)
const BRIGHT_CSS = ['', 'brightness(1.03) contrast(0.98)', 'brightness(1.06) contrast(0.96)', 'brightness(1.1) contrast(0.94)']; // sáng da theo mức 0..3
const BRIGHT_A = [0, 0.04, 0.08, 0.12]; // lớp trắng ấm theo mức
const SMOOTH_A = [0, 0.22, 0.35, 0.5]; // độ trong của bản làm mờ (da mịn) theo mức
const LEVEL = ['tắt', 'nhẹ', 'vừa', 'đậm']; // mỗi thanh làm đẹp 0..3
// Khung oval canh mặt, toạ độ chuẩn hoá theo ô ảnh 4:3 (tâm, bán trục ngang / dọc). Má ở 28 % / 72 % ngang, 62 % dọc oval.
const OVAL = { u: 0.5, v: 0.47, ru: 0.2, rv: 0.36 };
function paintCheeks(g, x, y, w, h, level) {
  const cx = x + OVAL.u * w, rx = OVAL.ru * w, top = y + (OVAL.v - OVAL.rv) * h, oh = 2 * OVAL.rv * h;
  const r = 0.58 * rx, cy = top + 0.62 * oh;
  for (const k of [0.28, 0.72]) {
    const px = cx - rx + k * 2 * rx;
    const gr = g.createRadialGradient(px, cy, 0, px, cy, r);
    gr.addColorStop(0, `rgba(255,105,135,${BLUSH_A[level]})`);
    gr.addColorStop(0.55, `rgba(255,105,135,${BLUSH_A[level] * 0.55})`);
    gr.addColorStop(1, 'rgba(255,105,135,0)');
    g.fillStyle = gr;
    g.fillRect(px - r, cy - r, 2 * r, 2 * r);
  }
}
// Sticker dán lúc chụp: emoji (vẽ bằng chữ) và hình vẽ tay SVG nhỏ. w = bề ngang mặc định theo bề ngang ô ảnh, ar = rộng/cao.
// 🎄 Bộ sticker Noel (concept Noel, chỉ trong mùa xmSeason): 2 hình vẽ (mũ Noel gắn đầu, sừng tuần lộc) + 6 emoji.
const XM = xmSeason(), XM_EMOJI = ['⛄', '🎁', '🔔', '🍪', '❄️', '🍭'], XM_KEYS = ['santaHat', 'antlers'];
const EMOJI = ['❤️', '💖', '✨', '⭐', '🌸', '🎀', '👑', '🐱', '🐶', '🐰', '🦋', '🍓', '🎉', '😎', '🥰', '💯'];
const DRAWN = {
  catEars: { label: 'Tai mèo', w: 0.42, vb: '0 0 120 48', svg: '<path d="M8 46 22 4 46 38Z" fill="#1f2937"/><path d="M16 40 23 14 38 34Z" fill="#f9a8d4"/><path d="M112 46 98 4 74 38Z" fill="#1f2937"/><path d="M104 40 97 14 82 34Z" fill="#f9a8d4"/>' },
  bunny: { label: 'Tai thỏ', w: 0.3, vb: '0 0 100 90', svg: '<g transform="rotate(-12 32 46)"><ellipse cx="32" cy="46" rx="14" ry="42" fill="#fff" stroke="#e5e7eb" stroke-width="3"/><ellipse cx="32" cy="50" rx="7" ry="31" fill="#fbcfe8"/></g><g transform="rotate(12 68 46)"><ellipse cx="68" cy="46" rx="14" ry="42" fill="#fff" stroke="#e5e7eb" stroke-width="3"/><ellipse cx="68" cy="50" rx="7" ry="31" fill="#fbcfe8"/></g>' },
  whiskers: { label: 'Râu mèo', w: 0.4, vb: '0 0 120 40', svg: '<g stroke="#111827" stroke-width="3" stroke-linecap="round"><path d="M8 8 44 16M4 21h40M8 34l36-8M112 8 76 16M116 21H76M112 34l-36-8"/></g>' },
  heartGlasses: { label: 'Kính tim', w: 0.42, vb: '0 0 120 50', svg: '<g fill="#ef4444" stroke="#7f1d1d" stroke-width="3"><path d="M30 44C10 30 4 18 14 9 22 2 30 8 30 14 30 8 38 2 46 9 56 18 50 30 30 44Z"/><path d="M90 44C70 30 64 18 74 9 82 2 90 8 90 14 90 8 98 2 106 9 116 18 110 30 90 44Z"/></g><path d="M48 16q12-8 24 0" fill="none" stroke="#7f1d1d" stroke-width="4"/><path d="M20 14q4-4 8-2M80 14q4-4 8-2" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>' },
  crown: { label: 'Vương miện', w: 0.3, vb: '0 0 100 60', svg: '<path d="M8 56 14 14 34 34 50 6 66 34 86 14 92 56Z" fill="#facc15" stroke="#b45309" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="40" r="6" fill="#ec4899"/><circle cx="28" cy="44" r="4" fill="#38bdf8"/><circle cx="72" cy="44" r="4" fill="#38bdf8"/>' },
  catCheeks: { label: 'Má mèo', w: 0.45, vb: '0 0 120 40', svg: '<ellipse cx="22" cy="22" rx="16" ry="10" fill="#fb7185" opacity=".6"/><ellipse cx="98" cy="22" rx="16" ry="10" fill="#fb7185" opacity=".6"/><g stroke="#be123c" stroke-width="2.5" stroke-linecap="round"><path d="M14 18l6 6M22 16l6 6M30 18l6 6M84 18l6 6M92 16l6 6M100 18l6 6"/></g>' },
  hi: { label: 'Bong bóng Hi!', w: 0.26, vb: '0 0 100 70', svg: '<path d="M14 4h72a10 10 0 0 1 10 10v30a10 10 0 0 1-10 10H40L22 68l4-14H14A10 10 0 0 1 4 44V14A10 10 0 0 1 14 4Z" fill="#fff" stroke="#111827" stroke-width="3"/><text x="50" y="41" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="26" fill="#ec4899">Hi!</text>' },
  cute: { label: 'Chữ Cute', w: 0.3, vb: '0 0 120 50', svg: '<text x="60" y="38" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="36" fill="#f9a8d4" stroke="#be185d" stroke-width="2.5" paint-order="stroke">Cute</text><path d="M108 8c-3-4-9-1-6 4l6 5 6-5c3-5-3-8-6-4Z" fill="#ec4899"/>' },
  cloud: { label: 'Mây', w: 0.3, vb: '0 0 100 60', svg: '<path d="M22 54a16 16 0 0 1-2-32 22 22 0 0 1 42-8 16 16 0 0 1 24 14 13 13 0 0 1-4 26Z" fill="#fff" stroke="#cbd5e1" stroke-width="3"/>' },
};
if (XM) Object.assign(DRAWN, {
  santaHat: { xm: true, label: 'Mũ Noel', w: 0.42, vb: '0 0 120 90', svg: '<path d="M14 70C26 30 52 8 84 12c14 2 22 14 18 30-4-8-12-12-18-10 6 10 8 22 6 38Z" fill="#c8102e" stroke="#7f0a1d" stroke-width="3" stroke-linejoin="round"/><rect x="6" y="64" width="98" height="20" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="3"/><circle cx="102" cy="46" r="11" fill="#f8fafc" stroke="#cbd5e1" stroke-width="3"/>' },
  antlers: { xm: true, label: 'Sừng tuần lộc', w: 0.46, vb: '0 0 140 70', svg: '<g fill="none" stroke="#8b5a2b" stroke-width="8" stroke-linecap="round"><path d="M40 66C34 44 26 30 12 18M30 40 14 40M24 28 26 8"/><path d="M100 66c6-22 14-36 28-48M110 40h16M116 28l-2-20"/></g><circle cx="40" cy="62" r="6" fill="#c8102e"/><circle cx="100" cy="62" r="6" fill="#c8102e"/>' },
});
const stickerImg = {}; // ảnh SVG tạo một lần khi cần
let onStickerLoad = null; // ảnh vẽ tay tải xong thì vẽ lại preview (lần dán đầu tiên ảnh chưa kịp tải)
const imgOf = (key) => {
  const d = DRAWN[key];
  if (!stickerImg[key]) {
    const [, , vw, vh] = d.vb.split(' ').map(Number);
    d.ar = vw / vh;
    const im = new Image();
    im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${d.vb}" width="${vw * 4}" height="${vh * 4}">${d.svg}</svg>`)}`;
    im.onload = () => onStickerLoad?.();
    stickerImg[key] = im;
  }
  return stickerImg[key];
};
// Kích thước sticker (px) trong một ô ảnh rộng w: emoji vuông 0,14·w, hình vẽ theo w mặc định và tỉ lệ của nó.
const stickerSize = (st, w) => {
  if (st.emoji) { const sz = 0.14 * w * st.s; return [sz, sz]; }
  const d = DRAWN[st.key]; imgOf(st.key);
  const sw = d.w * w * st.s; return [sw, sw / d.ar];
};
function paintSticker(g, st, x, y, w, h) {
  const [sw, sh] = stickerSize(st, w);
  g.save();
  g.translate(x + st.u * w, y + st.v * h);
  g.rotate(st.r);
  if (st.emoji) {
    g.font = `${Math.round(sh)}px ${EF}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(st.emoji, 0, sh * 0.06);
  } else {
    const im = imgOf(st.key);
    if (im.complete && im.naturalWidth) g.drawImage(im, -sw / 2, -sh / 2, sw, sh);
  }
  g.restore();
}
const MAX_STICKERS = 8;

// Khung: màu nền, màu chữ, hoạ tiết (vẽ trước ảnh) và sticker (vẽ sau ảnh).
const star = (g, x, y, r, color) => {
  g.fillStyle = color; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.32 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.fill();
};
const heart = (g, x, y, r, color) => {
  g.fillStyle = color; g.beginPath();
  g.moveTo(x, y + r * 0.9);
  g.bezierCurveTo(x - r * 1.3, y, x - r * 0.6, y - r, x, y - r * 0.35);
  g.bezierCurveTo(x + r * 0.6, y - r, x + r * 1.3, y, x, y + r * 0.9);
  g.fill();
};
const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const IF = 'Inter, system-ui, sans-serif';
const EF = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif';
const em = (g, t, x, y, s = 20) => { g.font = `${s}px ${EF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); g.textBaseline = 'alphabetic'; };
// Hoạ cụ khung Noel (canvas, 0 ảnh)
const XC = { red: '#c8102e', pine: '#1f6f43', gold: '#f6c453', goldL: '#fde68a', night: '#0f2a44', night2: '#1d4e7a' };
// Cỡ trang trí theo bề ngang ảnh ghép (6 tấm thấy khung rất nhỏ): 1 tấm / 4 dọc (264–360 px) giữ ×1, lưới 2 cột (512 px) phóng ×1,42; số chấm tuyết, số bóng đèn theo diện tích / bề ngang.
const kOf = (L) => L.k || Math.min(1.45, Math.max(1, L.W / 360));
function nightBg(g, L) { const gr = g.createLinearGradient(0, 0, 0, L.H); gr.addColorStop(0, XC.night); gr.addColorStop(1, XC.night2); return gr; }
function snowDots(g, L, seed, n, color = 'rgba(248,250,252,.85)') { const k = kOf(L), r = rnd(seed * 97), nn = Math.max(12, Math.round(n * L.W * L.H / 200000)); g.fillStyle = color; for (let i = 0; i < nn; i++) { g.beginPath(); g.arc(r() * L.W, r() * L.H, (0.8 + r() * 1.8) * k, 0, Math.PI * 2); g.fill(); } }
function pine(g, x, y, h) { g.fillStyle = '#6b3f1d'; g.fillRect(x - h * 0.065, y - h * 0.18, h * 0.13, h * 0.18); for (const [k, w, c] of [[0.18, 0.5, XC.pine], [0.42, 0.4, '#14532d'], [0.64, 0.3, XC.pine]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - h * w / 2, y - h * k); g.lineTo(x + h * w / 2, y - h * k); g.lineTo(x, y - h * (k + 0.36)); g.fill(); } }
function lightString(g, L, x0, x1, y, n = Math.round((x1 - x0) / 17)) { const k = kOf(L), dr = 7 * k; g.strokeStyle = '#14532d'; g.lineWidth = 1.5 * k; g.beginPath(); for (let i = 0; i <= 40; i++) { const u = i / 40; g.lineTo(x0 + (x1 - x0) * u, y + Math.abs(Math.sin(u * Math.PI * 4)) * dr); } g.stroke();
  const P = [XC.red, XC.gold, '#22c55e', '#ffffff']; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, x = x0 + (x1 - x0) * u, yy = y + Math.abs(Math.sin(u * Math.PI * 4)) * dr + 4 * k; g.fillStyle = P[i % 4]; g.shadowColor = P[i % 4]; g.shadowBlur = 6; g.beginPath(); g.ellipse(x, yy, 2.6 * k, 3.6 * k, 0, 0, Math.PI * 2); g.fill(); } g.shadowBlur = 0; }
function bauble(g, x, h, c, k = 1) { g.strokeStyle = XC.gold; g.lineWidth = k; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.fillStyle = XC.gold; g.fillRect(x - 3 * k, h, 6 * k, 4 * k); g.fillStyle = c; g.beginPath(); g.arc(x, h + 12 * k, 9 * k, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(x - 3 * k, h + 9 * k, 2.5 * k, 0, Math.PI * 2); g.fill(); }
function snowCap(g, w, h, k = 1) { const st = 14 * k; g.fillStyle = '#f8fafc'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); for (let x = w; x >= 0; x -= st) g.quadraticCurveTo(x - st / 2, h + (6 + ((x / st) % 3) * 3) * k, x - st, h); g.closePath(); g.fill(); }
// Cây thông ở dải chân ảnh: kiểu nhiều tấm ở hai góc dưới (lưới rộng thêm hai cây nhỏ); 1 tấm chữ chiếm bên trái nên cặp cây nhỏ nằm bên phải, phía trên dòng chữ Noel.
function footPines(g, L) {
  const k = kOf(L), [fy] = L.foot;
  if (L.shots === 1 && L.W > 200 && !L.pv) { pine(g, L.W - 24, fy + 36, 34); pine(g, L.W - 52, fy + 36, 26); return; }
  pine(g, 22 * k, L.H - 10 * k, 46 * k); pine(g, L.W - 22 * k, L.H - 10 * k, 40 * k); star(g, 22 * k, L.H - 60 * k, 6 * k, XC.gold);
  if (L.W > 400) { pine(g, 54 * k, L.H - 10 * k, 30 * k); pine(g, L.W - 52 * k, L.H - 10 * k, 28 * k); }
}
const FRAMES = {
  white: { label: 'Trắng tinh', swatch: '#ffffff', bg: '#ffffff', fg: '#111827', sub: '#6b7280' },
  black: { label: 'Đen', swatch: '#111111', bg: '#111111', fg: '#f5f5f5', sub: '#a3a3a3' },
  pink: {
    label: 'Hồng pastel', swatch: '#ffc8dd', bg: '#ffd6e7', fg: '#be185d', sub: '#db2777',
    after(g, L, spots) { spots(9, 7).forEach(([x, y, k]) => heart(g, x, y, 6 + (k % 3) * 3, ['#ff4d8d', '#ff8fb8', '#ffffff'][k % 3])); },
  },
  y2k: {
    label: 'Y2K', swatch: 'linear-gradient(135deg,#c4b5fd,#93c5fd)', fg: '#ffffff', sub: '#ede9fe',
    bgPaint(g, L) { const gr = g.createLinearGradient(0, 0, L.W, L.H); gr.addColorStop(0, '#c4b5fd'); gr.addColorStop(0.5, '#f0abfc'); gr.addColorStop(1, '#93c5fd'); return gr; },
    after(g, L, spots) { spots(12, 11).forEach(([x, y, k]) => star(g, x, y, 5 + (k % 3) * 3, k % 2 ? '#ffffff' : '#fef08a')); },
  },
  gingham: {
    label: 'Caro xanh', swatch: 'repeating-conic-gradient(#93c5fd 0 25%,#eff6ff 0 50%) 0 0/10px 10px', fg: '#1e3a8a', sub: '#1d4ed8',
    before(g, L) {
      g.fillStyle = '#eff6ff'; g.fillRect(0, 0, L.W, L.H);
      g.fillStyle = 'rgba(96,165,250,0.45)';
      for (let x = 0; x < L.W; x += 24) g.fillRect(x, 0, 12, L.H);
      for (let y = 0; y < L.H; y += 24) g.fillRect(0, y, L.W, 12);
    },
  },
  film: {
    label: 'Cuộn phim', swatch: '#1c1917', bg: '#1c1917', fg: '#fbbf24', sub: '#d6d3d1',
    after(g, L) {
      // Lỗ phim dọc hai mép (khung dọc) hoặc dọc mép trên/dưới.
      g.fillStyle = '#f5f5f4';
      if (L.H > L.W) for (let y = 8; y < L.H - 8; y += 22) { g.fillRect(2, y, 7, 11); g.fillRect(L.W - 9, y, 7, 11); }
      else for (let x = 8; x < L.W - 8; x += 22) { g.fillRect(x, 1, 11, 7); g.fillRect(x, L.H - 8, 11, 7); }
    },
  },
  cherry: {
    label: 'Kem cherry', swatch: '#fff1e0', bg: '#fff1e0', fg: '#9f1239', sub: '#be123c',
    after(g, L, spots) { spots(7, 5).forEach(([x, y, k]) => em(g, ['🍒', '🎀', '🍓'][k % 3], x, y)); },
  },
  // 💞 Khung Đồ đôi Noel: chỉ hiện (và tự chọn) khi lúc mở buồng mình đang đứng ≤ 2 m cạnh người mặc bộ đôi (main.js → xm-doi.js partner); không lưu lựa chọn.
  doidoi: {
    label: 'Đồ đôi 💞', duo: true, today: '💞', swatch: 'linear-gradient(135deg,#fbcfe8,#f472b6)', bg: '#ffe4ef', fg: '#be185d', sub: '#db2777',
    get cap() { return duoWith ? `💞 Đồ đôi cùng ${duoWith}` : '💞 Đồ đôi Noel'; },
    after(g, L, spots) {
      const step = 26; // viền tim chạy quanh mép khung
      for (let x = 10; x < L.W - 6; x += step) { heart(g, x, 9, 5, '#ec4899'); heart(g, x + step / 2, L.H - 9, 5, '#f472b6'); }
      for (let y = 10 + step; y < L.H - step; y += step) { heart(g, 9, y, 5, '#f472b6'); heart(g, L.W - 9, y, 5, '#ec4899'); }
      spots(6, 31).forEach(([x, y, k]) => heart(g, x, y, 7 + (k % 3) * 2, ['#ff4d8d', '#ffffff', '#fb7185'][k % 3]));
    },
  },
  // 🎄 8 khung Noel (concept Noel, mockup 14c; xm: true): chỉ hiện trong mùa XM_SEASON (xmSeason, cùng cổng cửa hàng / nhạc Noel)
  // lên trước khung thường + chip "🎄 Noel". Nền đêm tuyết #0f2a44 → #1d4e7a trừ khung gỗ / băng giá / thiệp đỏ.
  xm1: { label: 'Tuyết + thông', xm: true, today: '🎄', swatch: `linear-gradient(180deg,${XC.night},${XC.night2})`, fg: '#ffffff', sub: XC.goldL, bgPaint: nightBg,
    after(g, L) { snowDots(g, L, 11, 70); footPines(g, L); dayCaption(g, L, 'Merry Christmas 🎄', XC.gold); } },
  xm2: { label: 'Dây đèn', xm: true, today: '🎄', swatch: `linear-gradient(180deg,${XC.night},${XC.night2})`, fg: '#ffffff', sub: XC.goldL, bgPaint: nightBg,
    after(g, L) { snowDots(g, L, 12, 40); lightString(g, L, 4, L.W - 4, 6 * kOf(L)); dayCaption(g, L, 'Giáng sinh an lành ✨', XC.goldL); } },
  xm3: { label: 'Quả châu treo', xm: true, today: '🎄', swatch: `linear-gradient(180deg,${XC.night},${XC.night2})`, fg: '#ffffff', sub: XC.goldL, bgPaint: nightBg,
    after(g, L) { const k = kOf(L); snowDots(g, L, 13, 40); (L.W > 400 ? [[0.1, 26, XC.red], [0.3, 12, XC.pine], [0.5, 20, XC.gold], [0.7, 12, XC.red], [0.9, 30, XC.pine]] : [[0.12, 26, XC.red], [0.5, 14, XC.gold], [0.88, 34, XC.pine]]).forEach(([u, h, c]) => bauble(g, L.W * u, h * k, c, k)); dayCaption(g, L, 'Merry Christmas 🔔', XC.goldL); } },
  xm4: { label: 'Gỗ có tuyết', xm: true, today: '🎄', swatch: 'linear-gradient(180deg,#f8fafc 0 22%,#7c4a22 22%)', bg: '#7c4a22', fg: '#fff1d6', sub: '#fde68a',
    before(g, L) { g.fillStyle = '#7c4a22'; g.fillRect(0, 0, L.W, L.H); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; for (let y = 10; y < L.H; y += 18) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(L.W / 3, y + 4, L.W * 2 / 3, y - 4, L.W, y + 2); g.stroke(); } },
    after(g, L) { snowCap(g, L.W, 14 * kOf(L), kOf(L)); dayCaption(g, L, 'Ấm áp mùa đông ☕', '#fde68a'); } },
  xm5: { label: 'Kính băng giá', xm: true, today: '🎄', swatch: 'linear-gradient(135deg,#bfe6ff,#ffffff)', fg: '#0c4a6e', sub: '#0369a1',
    bgPaint(g, L) { const gr = g.createLinearGradient(0, 0, L.W, L.H); gr.addColorStop(0, '#bfe6ff'); gr.addColorStop(1, '#f0f9ff'); return gr; },
    after(g, L) { const k = kOf(L); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.4 * k; const r = rnd(55); for (const [cx, cy] of [[0, 0], [L.W, 0], [0, L.H], [L.W, L.H]]) for (let i = 0; i < 9; i++) { const a = r() * 6.28, l = (18 + r() * 40) * k; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); g.lineTo(cx + Math.cos(a + 0.4) * l * 0.6, cy + Math.sin(a + 0.4) * l * 0.6); g.stroke(); }
      g.strokeStyle = '#ffffff'; g.lineWidth = 4 * k; g.strokeRect(4 * k, 4 * k, L.W - 8 * k, L.H - 8 * k); snowDots(g, L, 14, 24, '#ffffff'); dayCaption(g, L, 'Băng giá ❄️', '#0369a1'); } },
  xm6: { label: 'Thiệp đỏ', xm: true, today: '🎄', swatch: XC.red, bg: XC.red, fg: '#ffffff', sub: XC.goldL, capC: XC.gold,
    after(g, L) { const k = kOf(L); g.save(); g.strokeStyle = XC.gold; g.lineWidth = 2 * k; g.setLineDash([6 * k, 4 * k]); g.strokeRect(7 * k, 7 * k, L.W - 14 * k, L.H - 14 * k); g.restore(); snowDots(g, L, 15, 18, 'rgba(255,255,255,.7)'); },
    cap: 'Merry Christmas' },
  xm7: { label: 'Polaroid dây đèn', xm: true, today: '🎄', swatch: `linear-gradient(180deg,${XC.night},${XC.night2})`, fg: '#ffffff', sub: XC.goldL, bgPaint: nightBg,
    before(g, L) { g.fillStyle = '#ffffff'; for (const [x, y, w, h] of L.cells) g.fillRect(x - 6, y - 6, w + 12, h + 12); },
    after(g, L) { const k = kOf(L); lightString(g, L, 4, L.W - 4, 5 * k); g.fillStyle = '#a0632b'; for (const [x, y, w] of L.cells) g.fillRect(x + w / 2 - 4 * k, y - 12, 8 * k, 14 * k); dayCaption(g, L, 'Kỷ niệm Noel 📸', XC.goldL); } },
  xm8: { label: 'Tuần lộc', xm: true, today: '🎄', swatch: `linear-gradient(180deg,${XC.night},${XC.night2})`, fg: '#ffffff', sub: XC.goldL, bgPaint: nightBg,
    after(g, L) { const k = kOf(L); snowDots(g, L, 16, 60); if (L.shots === 1 && L.W > 200 && !L.pv) { em(g, '🦌', L.W - 26, L.foot[0] + 30, 28); em(g, '🛷', L.W - 62, L.foot[0] + 32, 20); } else { em(g, '🦌', L.W - 24 * k, L.H - 26 * k, 34 * k); em(g, '🛷', 22 * k, L.H - 22 * k, 24 * k); if (L.W > 400) { em(g, '🦌', L.W - 62 * k, L.H - 20 * k, 22 * k); em(g, '⛄', 56 * k, L.H - 22 * k, 24 * k); } } dayCaption(g, L, 'Ho ho ho 🎅', XC.goldL); } },
  // Khung theo ngày (dữ liệu tĩnh trong bundle, giờ VN): chỉ hiện đúng ngày, lên đầu danh sách + chip "Hôm nay". days: 'MM-DD' (hằng năm) hoặc 'YYYY-MM-DD' (một năm cụ thể).
  tet: { // khoảng ngày Tết Đinh Mùi 2027 chỉnh ở đây
    label: 'Tết', swatch: 'linear-gradient(135deg,#b91c1c,#facc15)', bg: '#b91c1c', fg: '#fde047', sub: '#fecaca', days: ['2027-02-05', '2027-02-12'], today: '🧧',
    after(g, L, spots) {
      spots(8, 17).forEach(([x, y, k]) => em(g, ['🧧', '🌸', '🏮', '🎆'][k % 4], x, y));
      dayCaption(g, L, 'Chúc mừng năm mới 🧧', '#fef9c3');
    },
  },
};
// Dòng chữ nhỏ của khung theo ngày ở đầu dải chân ảnh (trên tên người chụp; 1 tấm thì căn phải ngang dòng ngày).
function dayCaption(g, L, text, color) {
  g.fillStyle = color; g.font = `700 12px ${IF}`;
  if (L.shots === 1) { g.textAlign = 'right'; g.fillText(text, L.W - 14, L.foot[0] + 52); } else { g.textAlign = 'center'; g.fillText(text, L.W / 2, L.foot[0] + 14); }
}
// Ngày hiện tại theo giờ Việt Nam (UTC+7) 'YYYY-MM-DD'. QA: ?pbday=MM-DD | YYYY-MM-DD ép ngày; ?pbday=<khoá khung theo ngày> ép hiện khung đó.
const forcedDay = () => { try { return new URLSearchParams(location.search).get('pbday'); } catch { return null; } };
const pbToday = () => { const f = forcedDay() || '', d = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10); return /^\d\d-\d\d$/.test(f) ? `${d.slice(0, 5)}${f}` : /^\d{4}-\d\d-\d\d$/.test(f) ? f : d; };
const inDays = (r) => { const d = pbToday(), v = r[0].length === 5 ? d.slice(5) : d; return r[0] <= v && v <= r[1]; };
// Khung đang hiện: khung theo ngày đúng ngày rồi các khung thường (nhóm 🎃 Halloween gỡ 02/11/2026).
let duoWith = null; // tên ngắn bạn đôi lúc mở buồng (khung 💞), null = không đứng cạnh ai mặc bộ đôi
const frameKeys = () => { const f = forcedDay(), xm = xmSeason(), all = Object.keys(FRAMES).filter((k) => !FRAMES[k].duo); return [...all.filter((k) => FRAMES[k].days && (k === f || inDays(FRAMES[k].days))), ...all.filter((k) => FRAMES[k].xm && (xm || k === f)), ...all.filter((k) => !FRAMES[k].days && !FRAMES[k].xm)]; };

// Vùng chữ chân ảnh (tên / chữ khung / ngày): 1 tấm căn trái từ x = 16, nhiều tấm căn giữa. Sticker không rải vào vùng này ± 8 px.
const footBox = (L) => { const one = L.shots === 1, half = Math.min(L.W / 2 - 22, 120); return one ? { x: 16, w: Math.min(200, L.W * 0.56) } : { x: L.W / 2 - half, w: half * 2 }; };
// Nền khung (màu / gradient / hoạ tiết trước ảnh) và lớp trang trí vẽ sau ảnh (sticker rải ở viền / chân ảnh, không đè lên ô ảnh).
// Dùng chung cho ảnh ghép và thumbnail khung.
function paintBack(g, L, F) {
  g.fillStyle = F.bgPaint ? F.bgPaint(g, L) : F.bg || '#ffffff';
  g.fillRect(0, 0, L.W, L.H);
  F.before?.(g, L);
}
function paintFront(g, L, F, spotsFn) {
  const [fy] = L.foot, one = L.shots === 1, ft = footBox(L), l = ft.x - 8, r0 = ft.x + ft.w + 8;
  const spots = spotsFn || ((n, seed) => {
    if (one) return [[11, 11, 0], [L.W - 11, 11, 1]].slice(0, n); // 1 tấm viền hẹp: chỉ 2 góc trên
    const r = rnd(seed), out = [];
    for (let tries = 0; out.length < n && tries < 400; tries++) {
      const x = 6 + r() * (L.W - 12), y = 6 + r() * (L.H - 12);
      const onCell = L.cells.some(([cx, cy, cw, ch]) => x > cx - 16 && x < cx + cw + 16 && y > cy - 16 && y < cy + ch + 16);
      const onText = y > fy - 8 && x > l && x < r0;
      if (!onCell && !onText) out.push([x, y, out.length]);
    }
    return out;
  });
  F.after?.(g, L, spots);
}
// Khung phủ lên màn xem trước (chọn "Tuyết + thông" mà camera không hiện gì). Màn xem trước là MỘT ô ảnh 4:3 nên vẽ "vành khung" của ô đó
// bố cục ảo 1 ô có đúng cỡ ô và lề của kiểu chụp đang chọn (1 tấm 336×252, còn lại 240×180, lề 12 px) co theo màn, nền khung + hoạ cụ viền vẽ bằng chính hàm của ảnh ghép,
// ô giữa trong suốt cho camera lộ ra. Vẽ MỘT lần mỗi khi đổi khung / kiểu / cỡ màn (không vẽ lại mỗi khung hình); máy yếu chỉ vẽ nền + vành, bỏ hoạ cụ.
const LOWEND = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
function paintPreviewFrame(g, w, h, L0, F, simple = LOWEND) {
  const [, , cw, ch] = L0.cells[0], m = 12, W = cw + m * 2, s = w / W, H = h / s, my = (H - ch) / 2;
  const L = { W, H, shots: 1, k: W > 300 ? 1.35 : 1, pv: true, cells: [[m, my, cw, ch]], foot: [H + 60, 40] }; // dải chân ảnh nằm ngoài màn (chữ chân không vẽ ở xem trước)
  g.save(); g.scale(s, s);
  paintBack(g, L, F);
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fillRect(m, my, cw, ch); g.globalCompositeOperation = 'source-over'; // ô camera trong suốt
  if (!simple) { // hoạ cụ rải đều quanh vành (đúng khung đang chọn: tim, sao, tuyết, đèn, châu…)
    const ring = (n, seed) => { const r = rnd(seed), P = 2 * (W + H), out = []; for (let i = 0; i < n; i++) { const d = ((i + 0.5 + (r() - 0.5) * 0.4) / n) * P; out.push(d < W ? [d, my / 2, i] : d < W + H ? [W - m / 2, d - W, i] : d < 2 * W + H ? [2 * W + H - d, H - my / 2, i] : [m / 2, P - d, i]); } return out; };
    paintFront(g, L, F, ring);
  }
  g.restore();
}
// Chữ chân ảnh: tên thương hiệu nhỏ kiểu booth Hàn (hoặc chữ của khung: cap) + tên người chụp + ngày.
function paintFoot(g, L, F, name, date) {
  const [fy, fh] = L.foot, one = L.shots === 1, tx = one ? 16 : L.W / 2;
  const maxW = F.cap ? footBox(L).w : one ? L.W - 32 : L.W - 24;
  // Chữ dài (tên dài) co cỡ cho vừa chiều ngang thay vì tràn ra ngoài.
  const fit = (text, font, size) => { let px = size; g.font = font.replace('#', px); while (px > 9 && g.measureText(text).width > maxW) g.font = font.replace('#', --px); };
  const line1 = F.cap || (one ? name : 'office 네컷 ✦'), line2 = F.cap || !one ? `${name} · ${date}` : `${date} · office 네컷`, y1 = fy + (one ? 30 : fh * 0.42);
  g.textAlign = one ? 'left' : 'center';
  g.fillStyle = F.capC || F.fg;
  fit(line1, F.capFont || `800 #px ${IF}`, one ? 20 : 22);
  g.fillText(line1, tx, y1);
  g.fillStyle = F.sub;
  fit(line2, `600 #px ${IF}`, 13);
  g.fillText(line2, tx, fy + (one ? 52 : fh * 0.72));
  if (F.cap2) { g.font = `700 8px ${IF}`; if (one) g.textAlign = 'right'; g.fillText(F.cap2, one ? L.W - 16 : tx, fy + (one ? 52 : fh * 0.86)); } // 1 tấm: cuối dòng tên, căn phải
}

// Tiếng photobooth (dùng chung AudioContext / nút bật tắt âm của sfx.js): bíp đếm ngược, màn trập máy ảnh.
sfx.add({
  // Bíp mỗi giây đếm ngược; bíp cuối ("cười") cao và dài hơn.
  pbBeep: (last = false) => kit.note(last ? 1320 : 880, { dur: last ? 0.2 : 0.09, type: 'sine', vol: last ? 0.5 : 0.35 }),
  // Màn trập: "tách" sắc (nhiễu cao) rồi "cạch" trầm ngay sau; vol để máy người khác chụp nghe nhỏ hơn.
  pbShutter: (vol = 1) => {
    kit.hiss({ dur: 0.04, vol: 0.5 * vol, type: 'highpass', f: 3500, attack: 0.001 });
    kit.note(180, { at: 0.012, dur: 0.05, type: 'square', vol: 0.18 * vol, to: 90, attack: 0.002 });
    kit.hiss({ at: 0.075, dur: 0.07, vol: 0.38 * vol, type: 'bandpass', f: 1800, q: 1.5, attack: 0.001 });
  },
});
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Cảnh báo kho ảnh gần đầy (photos:usage): admin được nhắc từ 70%, mọi người được báo từ 90%. Chỉ báo một lần mỗi mức mỗi phiên.
function watchUsage({ client, token, me, onChange }) {
  const toast = document.createElement('div');
  toast.className = 'pb-usage panel';
  toast.hidden = true;
  toast.innerHTML = '<span></span><button class="ghost" title="Ẩn">✕</button>';
  document.body.appendChild(toast);
  toast.querySelector('button').onclick = () => { toast.hidden = true; };
  let shown = '';
  client.onUpdate('photos:usage', { token }, (u) => {
    if (!u) return;
    const mine = u.level === 'full' || (u.level === 'warn' && me.isAdmin); // mức mà người này cần biết
    onChange?.(u, mine);
    if (!mine) { shown = ''; toast.hidden = true; return; }
    if (shown === u.level) return;
    shown = u.level;
    const detail = me.isAdmin && u.bytes != null ? ` (${u.count} ảnh, ${(u.bytes / 1e6).toFixed(0)} MB)` : '';
    toast.firstChild.textContent = u.level === 'full' ? `⚠️ Kho ảnh photobooth đã dùng ${u.pct}%${detail}. Nhờ admin dọn bớt ảnh nhé.` : `Kho ảnh photobooth đã dùng ${u.pct}%${detail}. Vào Album gỡ bớt ảnh khi cần.`;
    toast.hidden = false;
  });
}

const load = (k, def, ok) => { try { const v = localStorage.getItem(`pb.${k}`); return ok[v] ? v : def; } catch { return def; } };
const save = (k, v) => { try { localStorage.setItem(`pb.${k}`, v); } catch { /* bỏ qua */ } };

// Hình sơ đồ bố cục (SVG vẽ từ chính LAYOUTS nên thêm kiểu mới là tự có thẻ): tờ ảnh, từng ô chụp đánh số, dải chân ảnh.
const layoutThumb = (L) => `<svg class="pb-thumb" viewBox="-6 -6 ${L.W + 12} ${L.H + 12}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><rect width="${L.W}" height="${L.H}" rx="12" fill="#f8fafc" stroke="currentColor" stroke-width="7"/>${L.cells.map(([x, y, w, h], k) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#cbd5e1"/>${L.shots > 1 ? `<text x="${x + w / 2}" y="${y + h / 2}" fill="#475569" font-size="${Math.round(h * 0.55)}" font-weight="800" text-anchor="middle" dominant-baseline="central" font-family="Inter,system-ui,sans-serif">${k + 1}</text>` : ''}`).join('')}<rect x="${L.shots === 1 ? 16 : L.W * 0.3}" y="${L.foot[0] + L.foot[1] * 0.4}" width="${L.W * 0.4}" height="${Math.max(7, L.foot[1] * 0.1)}" rx="3" fill="#94a3b8"/></svg>`;
// Ảnh mẫu nhỏ cho thumbnail khung / màu (vẽ offscreen một lần, cache dạng dataURL): nền xám hoặc nền màu + mặt cười.
const smiley = (g, cx, cy, r, colored) => {
  g.fillStyle = colored ? '#fcd9b8' : '#e5e7eb'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  g.fillStyle = colored ? '#7c2d12' : '#6b7280';
  g.beginPath(); g.arc(cx - r * 0.35, cy - r * 0.15, r * 0.1, 0, 7); g.arc(cx + r * 0.35, cy - r * 0.15, r * 0.1, 0, 7); g.fill();
  g.strokeStyle = g.fillStyle; g.lineWidth = r * 0.1; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy + r * 0.05, r * 0.5, 0.2, Math.PI - 0.2); g.stroke();
  if (colored) { g.fillStyle = 'rgba(251,113,133,0.55)'; g.beginPath(); g.arc(cx - r * 0.55, cy + r * 0.25, r * 0.17, 0, 7); g.arc(cx + r * 0.55, cy + r * 0.25, r * 0.17, 0, 7); g.fill(); }
};
const thumbCache = {};
function sampleThumb(key, size, draw) {
  if (thumbCache[key]) return thumbCache[key];
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return (thumbCache[key] = c.toDataURL('image/png'));
}
const frameThumb = (k) => sampleThumb(`f-${k}`, 112, (g) => { // ảnh mẫu xám lồng đúng khung (dùng chính hàm vẽ khung của ảnh ghép)
  const L = { W: 112, H: 112, shots: 1, cells: [[12, 12, 88, 66]], foot: [84, 28] };
  paintBack(g, L, FRAMES[k]);
  g.fillStyle = '#9ca3af'; g.fillRect(12, 12, 88, 66);
  smiley(g, 56, 45, 22, false);
  paintFront(g, L, FRAMES[k]);
});
const filterThumb = (k) => sampleThumb(`c-${k}`, 80, (g, n) => {
  const gr = g.createLinearGradient(0, 0, n, n); gr.addColorStop(0, '#fda4af'); gr.addColorStop(1, '#93c5fd');
  g.fillStyle = gr; g.fillRect(0, 0, n, n); smiley(g, n / 2, n / 2, n * 0.34, true);
  if (FILTERS[k].css !== 'none') { // áp filter lên chính ảnh mẫu (vẽ lại qua canvas phụ vì ctx.filter chỉ tác dụng lúc drawImage)
    const t = document.createElement('canvas'); t.width = t.height = n; t.getContext('2d').drawImage(g.canvas, 0, 0);
    g.clearRect(0, 0, n, n); g.filter = FILTERS[k].css; g.drawImage(t, 0, 0); g.filter = 'none';
  }
});

export function createPhotobooth({ client, token, me, onHung, onFlash, onAlbum, duo }) {
  watchUsage({ client, token, me, onChange: (u, mine) => { usageMsg = mine ? `⚠️ Kho ảnh đã dùng ${u.pct}%` : ''; showUsage?.(); } });
  let usageMsg = '', showUsage = null;
  const box = document.createElement('div');
  box.className = 'pb';
  box.hidden = true;
  const NONE = { frame: 'white', filter: 'none' }; // chip đầu mỗi nhóm = "Không" (bỏ chọn)
  const chip = (k) => { const o = FRAMES[k], bd = o.today ? `${o.today} ${o.duo ? 'Đang đôi' : o.xm ? 'Noel' : 'Hôm nay'}` : ''; return `<button class="pb-chip pb-fr${k === NONE.frame ? ' pb-none' : ''}" data-frame="${k}">${bd ? `<b class="pb-today">${bd}</b>` : ''}<img class="pb-fthumb" data-fthumb="${k}" alt="" width="56" height="56"><span>${k === NONE.frame ? '✕ Không khung' : o.label}</span>${k === NONE.frame ? '<em>= Trắng tinh</em>' : ''}</button>`; };
  const frameChips = chip('doidoi').replace('<button ', '<button style="display:none" ') + frameKeys().map(chip).join(''); // chip 💞 ẩn, open() bật khi đang đồ đôi
  const filterChips = Object.entries(FILTERS).map(([k, o]) => `<button class="pb-chip pb-fl${k === NONE.filter ? ' pb-none' : ''}" data-filter="${k}"><img class="pb-cthumb" data-cthumb="${k}" alt="" width="40" height="40"><span>${k === NONE.filter ? '✕ Gốc' : o.label}</span></button>`).join('');
  const S = (t) => `<section class="pb-sec"><div class="pb-sh"><b>${t}</b><span class="pb-sum"></span></div>`; // đầu khối tuỳ chọn + pill tóm tắt
  box.innerHTML = `<div class="pb-card panel"><div class="pb-head"><b>📸 Photobooth</b><span class="muted">Chụp kiểu Hàn · chọn kiểu, khung, màu rồi chụp</span><button class="pb-top3 ghost" title="Bảng tuần 📸 Xí Xọn: ai chụp nhiều nhất">🏅 Top tuần</button><button class="pb-close ghost" title="Đóng">✕</button></div><div class="pb-opts">${S('Kiểu')}<div class="pb-row pb-row-lay">${Object.entries(LAYOUTS).map(([k, L]) => `<button class="pb-chip pb-lay-card" data-layout="${k}">${layoutThumb(L)}<b>${L.label}</b><small>${L.shots} tấm</small></button>`).join('')}</div></section>${S('Khung &amp; màu')}<div class="pb-row pb-rf"><span class="lbl">Khung</span>${frameChips}</div><div class="pb-row pb-rf"><span class="lbl">Màu</span>${filterChips}</div></section>${S('Làm đẹp')}<div class="pb-beauty">${Object.entries(BEAUTY).map(([k, o]) => `<label class="pb-sl"><span class="pb-sl-n">${o.label}</span><input type="range" min="0" max="3" step="1" value="0" data-bq="${k}" aria-label="${o.label}"><span class="pb-sl-v" data-bv="${k}">tắt</span></label>`).join('')}<button class="pb-chip pb-none" data-beauty-none title="Tắt hết làm đẹp"><span class="pb-x">✕ </span>Không làm đẹp</button></div></section>${S('Sticker')}<div class="pb-row pb-stk"><button class="pb-chip pb-none" data-clear title="Gỡ hết sticker"><span class="pb-x">✕ </span>Không sticker</button>${XM ? '<button class="pb-chip" data-pack="xm">🎄 Noel</button>' : ''}<button class="pb-chip" data-pack="emoji">😀 Emoji</button><button class="pb-chip" data-pack="drawn">✏️ Vẽ tay</button><div class="pb-tgt" hidden></div><div class="pb-stk-items"></div><div class="pb-stk-bar"><span class="pb-stk-hint muted"></span><button class="pb-chip pb-clear2" data-clear hidden>🗑️ Gỡ hết</button></div></div></section><button class="pb-album ghost">🖼️ Album ảnh</button></div><div class="pb-main"><div class="pb-view"><div class="pb-bezel"><div class="pb-stage"><video class="pb-video" autoplay playsinline muted></video><canvas class="pb-ov pb-ov-base"></canvas><canvas class="pb-ov pb-ov-fx"></canvas><canvas class="pb-ov pb-ov-frame"></canvas><canvas class="pb-ov pb-ov-top" title="Kéo để dời · lăn chuột để phóng to/thu nhỏ · Shift + lăn để xoay · bấm đúp để xoá"></canvas><canvas class="pb-canvas" hidden></canvas><div class="pb-count" hidden></div><div class="pb-progress" hidden></div><div class="pb-flash"></div><div class="pb-nocam" hidden><b>📷 Chưa mở được camera</b><span></span><button class="pb-retry primary">Thử lại</button></div></div></div><div class="pb-msg muted" role="status"></div><div class="pb-map"><span class="pb-map-svg"></span><span class="pb-map-t"></span><button class="pb-tag" title="Đổi khung &amp; màu"></button></div><div class="pb-redo" hidden><span class="muted">Bấm vào một tấm để chụp lại đúng tấm đó</span><div class="pb-redo-i"></div></div><div class="pb-warn" hidden></div></div><div class="pb-actions"><button class="pb-shoot primary">📸 Chụp</button><button class="pb-retake ghost" hidden>🔁 Chụp lại cả bộ</button><button class="pb-hang primary" hidden>🖼️ Treo lên tường</button><button class="pb-save ghost" hidden title="Lưu ảnh về máy">💾 Lưu</button><span class="pb-sumline muted"></span></div></div></div>`;
  document.body.appendChild(box);
  const $ = (q) => box.querySelector(q);
  const video = $('.pb-video'), canvas = $('.pb-canvas'), count = $('.pb-count'), msg = $('.pb-msg'), progress = $('.pb-progress');
  let stream = null, shots = [], shotBlob = null, shotThumb = null, busy = false, hanging = false, session = 0, composeId = 0, closeTimer = 0;
  const pick = { layout: load('layout', 'strip4', LAYOUTS), frame: load('frame', 'white', Object.fromEntries(frameKeys().map((k) => [k, 1]))), filter: load('filter', 'none', FILTERS) };
  showUsage = () => { const w = $('.pb-warn'); w.textContent = usageMsg; w.hidden = !usageMsg; };
  let beauty = { blush: 0, smooth: 0, bright: 0 }; // mỗi cái mức 0..3 (bản cũ lưu true/false + level chung: true → mức 2 / level)
  try {
    const old = JSON.parse(localStorage.getItem('pb.beauty') || '{}');
    for (const k of Object.keys(beauty)) beauty[k] = old[k] === true ? (k === 'blush' ? Math.min(3, Math.max(1, +old.level || 2)) : 2) : Math.min(3, Math.max(0, Math.round(+old[k]) || 0));
  } catch { /* bỏ qua */ }
  let pack = 'emoji'; // khay sticker đang mở: 'emoji' | 'drawn' | null (thu gọn: bấm lại chip đang mở)
  try { const v = localStorage.getItem('pb-stickers'); pack = v === 'drawn' ? 'drawn' : v === 'none' ? null : v === 'xm' || (XM && !v) ? (XM ? 'xm' : 'emoji') : 'emoji'; /* trong mùa mở sẵn khay 🎄 Noel */ } catch { /* bỏ qua */ }
  let stickers = []; // { emoji | key, u, v (0..1 theo ô ảnh), s, r, shot }; mỗi lần mở photobooth làm lại từ đầu
  // Sticker riêng từng tấm (backlog 13): shot = −1 dán mọi tấm, k = chỉ tấm k. target = mục đang dán vào (hàng "Dán vào").
  let target = -1;
  const inScope = (st) => st.shot === target; // chip đang chọn / bấm lại để gỡ / Gỡ hết: chỉ tính sticker của đúng mục đang dán
  const clearScope = (st) => target < 0 || st.shot === target; // Gỡ hết: ở "Mọi tấm" gỡ tất cả, ở "Tấm k" chỉ gỡ sticker riêng của tấm k
  const editing = () => !busy && target >= 0 && target < shots.length; // đã chụp + chọn một tấm: khung camera hiện tấm gốc đó để kéo sticker
  const prevShot = () => (busy && mapShot >= 0 ? mapShot : target); // lúc chụp tấm k thì camera hiện sticker của tấm k (tạo dáng theo)
  const onPrev = (st) => st.shot < 0 || st.shot === prevShot();
  const drawnOn = (k) => stickers.filter((st) => st.shot < 0 || st.shot === k).length;
  const full = () => (target >= 0 ? drawnOn(target) : Math.max(0, ...Array.from({ length: LAYOUTS[pick.layout].shots }, (_, k) => drawnOn(k)))) >= MAX_STICKERS; // tối đa 8 sticker trên một tấm
  const ovBase = $('.pb-ov-base'), ovFx = $('.pb-ov-fx'), ovFrame = $('.pb-ov-frame'), ovTop = $('.pb-ov-top'), stage = $('.pb-stage');
  const overlays = [ovBase, ovFx, ovFrame, ovTop];
  const prevOn = () => !box.hidden && (!video.hidden || editing()); // lớp phủ đang hiện: camera, hoặc tấm gốc đang sửa sticker
  onStickerLoad = () => { if (prevOn()) drawTop(); };
  const bubbled = {};
  let hoverLay = null, hoverT = 0, hov = null; // kiểu đang rê chuột (lưới xem trước); sticker đang rê chuột (hiện ✕)
  let ovW = 0, ovH = 0, loopOn = false, lastLoop = 0;
  const colorCss = () => [FILTERS[pick.filter].css === 'none' ? '' : FILTERS[pick.filter].css, BRIGHT_CSS[beauty.bright]].filter(Boolean).join(' ') || 'none';
  function sizeOverlay() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    ovW = stage.clientWidth; ovH = stage.clientHeight;
    for (const c of overlays) { const d = c === ovFrame ? Math.min(dpr, 1.25) : dpr; c.width = Math.round(ovW * d); c.height = Math.round(ovH * d); c.getContext('2d').setTransform(d, 0, 0, d, 0, 0); } // lớp khung chỉ cần độ nét vừa (đỡ RAM)
    frameKey = '';
  }
  // Lớp khung: vẽ lại chỉ khi đổi khung / kiểu chụp / cỡ màn. Trắng tinh = "không khung" nên để trống.
  let frameKey = '';
  function drawFrameOv() {
    const key = `${pick.frame}|${pick.layout}|${ovW}x${ovH}`;
    if (key === frameKey) return;
    frameKey = key;
    const g = ovFrame.getContext('2d');
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ovFrame.width, ovFrame.height); g.restore();
    if (pick.frame === NONE.frame || !ovW) return;
    paintPreviewFrame(g, ovW, ovH, LAYOUTS[pick.layout], FRAMES[pick.frame]);
  }
  // Lớp dưới: da mịn (khung video làm mờ, lật gương như preview) + sáng da (lớp trắng ấm). Cần khung video mới nên vẽ lại ~30 lần/giây khi bật da mịn.
  function drawBase() {
    const g = ovBase.getContext('2d');
    g.clearRect(0, 0, ovW, ovH);
    if (editing()) { // sửa sticker tấm k: vẽ tấm gốc (đã lật gương) + màu, da mịn như lúc ghép
      const src = shots[target];
      g.save(); g.filter = colorCss(); g.drawImage(src, 0, 0, ovW, ovH); g.filter = 'none';
      if (beauty.smooth) { g.filter = `${colorCss() === 'none' ? '' : colorCss()} blur(${(1.2 * ovW * (ovBase.width / ovW || 1) / BLUR_REF).toFixed(2)}px)`; g.globalAlpha = SMOOTH_A[beauty.smooth]; g.drawImage(src, 0, 0, ovW, ovH); }
      g.restore();
    } else if (beauty.smooth && video.videoWidth) {
      const vw = video.videoWidth, vh = video.videoHeight, sc = Math.max(ovW / vw, ovH / vh), sw = ovW / sc, sh = ovH / sc;
      g.save(); g.translate(ovW, 0); g.scale(-1, 1);
      g.filter = `${colorCss() === 'none' ? '' : colorCss()} blur(${(1.2 * ovW * (ovBase.width / ovW || 1) / BLUR_REF).toFixed(2)}px)`; // blur tính theo px bitmap (nhân dpr), không theo setTransform
      g.globalAlpha = SMOOTH_A[beauty.smooth];
      g.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, ovW, ovH);
      g.restore();
    }
    if (beauty.bright) { g.fillStyle = `rgba(255,240,220,${BRIGHT_A[beauty.bright]})`; g.fillRect(0, 0, ovW, ovH); }
  }
  // Lớp má hồng (vẽ giống hệt lúc ghép ảnh) và lớp trên: khung oval canh mặt + sticker.
  function drawTop() {
    const f = ovFx.getContext('2d'), g = ovTop.getContext('2d');
    f.clearRect(0, 0, ovW, ovH); g.clearRect(0, 0, ovW, ovH);
    if (beauty.blush) {
      paintCheeks(f, 0, 0, ovW, ovH, beauty.blush);
      g.save();
      g.strokeStyle = `rgba(255,255,255,${busy ? 0.18 : 0.55})`; g.setLineDash([6, 6]); g.lineWidth = 2;
      g.beginPath(); g.ellipse(OVAL.u * ovW, OVAL.v * ovH, OVAL.ru * ovW, OVAL.rv * ovH, 0, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
    for (const st of stickers) if (onPrev(st)) paintSticker(g, st, 0, 0, ovW, ovH);
    if (hov && stickers.includes(hov) && onPrev(hov) && !busy) { // nút ✕ gỡ sticker khi rê chuột
      const [x, y] = xPos(hov);
      g.fillStyle = '#ec4899'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 3.5, y - 3.5); g.lineTo(x + 3.5, y + 3.5); g.moveTo(x + 3.5, y - 3.5); g.lineTo(x - 3.5, y + 3.5); g.stroke();
    }
  }
  const xPos = (st) => { // góc trên phải của sticker (xoay theo sticker), kẹp trong khung hình
    const [sw, sh] = stickerSize(st, ovW), c = Math.cos(st.r), sn = Math.sin(st.r), lx = sw / 2, ly = -sh / 2;
    return [Math.min(ovW - 10, Math.max(10, st.u * ovW + lx * c - ly * sn)), Math.min(ovH - 10, Math.max(10, st.v * ovH + lx * sn + ly * c))];
  };
  const xHit = (e) => { if (!hov) return false; const r = ovTop.getBoundingClientRect(), [x, y] = xPos(hov); return Math.hypot(e.clientX - r.left - x, e.clientY - r.top - y) <= 11; };
  // Sơ đồ ô NGOÀI camera (bỏ lưới số phủ lên hình camera, rối mặt khi chụp): hàng cao 44 px dưới camera, sơ đồ thu nhỏ đúng tỉ lệ
  // kiểu đang chọn (hoặc đang rê thẻ Kiểu), ô sắp chụp hồng, ô đã chụp xám có ✓, lúc chụp ô hiện tại nhún 1 Hz; chữ trạng thái; chip khung · màu bên phải.
  let mapShot = -1, mapDone = 0; // tấm đang chụp (−1: chưa chụp), số tấm đã xong
  function drawGrid() {
    const shooting = busy && mapShot >= 0, key = (!shooting && hoverLay) || pick.layout, L = LAYOUTS[key], W = 40, H = 50, sc = Math.min(W / L.W, H / L.H), fw = L.W * sc, fh = L.H * sc, ox = (W - fw) / 2, oy = (H - fh) / 2;
    const cur = shooting ? mapShot : !shots.length || key !== pick.layout ? 0 : -1;
    $('.pb-map-svg').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><rect x="${ox}" y="${oy}" width="${fw}" height="${fh}" rx="3" fill="#f8fafc"/>${L.cells.map(([x, y, w, h], k) => {
      const done = shooting ? k < mapDone && k !== mapShot : key === pick.layout && k < shots.length, now = k === cur;
      return `<rect class="${now && shooting ? 'pb-map-now' : ''}" x="${ox + x * sc}" y="${oy + y * sc}" width="${w * sc}" height="${h * sc}" rx="1.5" fill="${now ? '#ec4899' : done ? '#94a3b8' : '#cbd5e1'}"/><text x="${ox + (x + w / 2) * sc}" y="${oy + (y + h / 2) * sc}" font-size="9" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="#fff">${done && !now ? '✓' : L.shots > 1 ? k + 1 : ''}</text>`; }).join('')}</svg>`;
    const sec = (k) => (k === 0 ? 3 : 2);
    $('.pb-map-t').textContent = shooting ? (L.shots > 1 ? `Đang chụp tấm ${mapShot + 1}/${L.shots} · cười lên 😄` : 'Đang chụp · cười lên 😄')
      : key === pick.layout && shots.length >= L.shots && L.shots > 1 ? `Xong ${L.shots} tấm · bấm tấm nào để chụp lại`
      : L.shots > 1 ? `Kiểu ${L.shots} tấm · chụp ${L.shots} lần, tấm đầu ${sec(0)} s, mỗi tấm sau ${sec(1)} s` : `Kiểu 1 tấm · đếm 3 s`;
  }
  const redraw = () => { if (prevOn()) { drawFrameOv(); drawBase(); drawTop(); } drawGrid(); syncLoop(); };
  function syncLoop() {
    const want = beauty.smooth && !box.hidden && !video.hidden;
    if (want && !loopOn) { loopOn = true; requestAnimationFrame(loop); }
    if (!want) loopOn = false;
  }
  function loop(t) {
    if (!loopOn) return;
    if (t - lastLoop > 33) { lastLoop = t; drawBase(); }
    requestAnimationFrame(loop);
  }
  new ResizeObserver(() => { if (!box.hidden) { sizeOverlay(); redraw(); } }).observe(stage);
  // Sticker: kéo thả để dời, lăn chuột để to / nhỏ (0,5×–2,5×), Shift + lăn để xoay, bấm đúp để xoá.
  const hit = (e) => {
    const r = ovTop.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    for (let i = stickers.length - 1; i >= 0; i--) {
      const st = stickers[i];
      if (!onPrev(st)) continue;
      const [sw, sh] = stickerSize(st, ovW);
      const dx = px - st.u * ovW, dy = py - st.v * ovH, c = Math.cos(-st.r), sn = Math.sin(-st.r);
      const lx = dx * c - dy * sn, ly = dx * sn + dy * c;
      if (Math.abs(lx) <= sw / 2 + 4 && Math.abs(ly) <= sh / 2 + 4) return { st, i, px, py };
    }
    return null;
  };
  let drag = null;
  function endDrag() { const moved = drag?.moved; drag = null; ovTop.style.cursor = ''; if (moved) later(); }
  let laterT = 0; // đã chụp, đang kéo / lăn sticker trên tấm gốc: ghép lại sau khi ngừng tay 0,3 s (khoá Treo trong lúc chờ)
  const later = () => { if (!shots.length || busy) return; clearTimeout(laterT); $('.pb-hang').disabled = $('.pb-save').disabled = true; laterT = setTimeout(() => compose(), 300); };
  ovTop.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return; // chuột phải / giữa: không kéo (menu chuột phải có thể nuốt pointerup)
    if (xHit(e)) { e.preventDefault(); stickers.splice(stickers.indexOf(hov), 1); hov = null; ovTop.style.cursor = ''; drawTop(); syncStickers(); later(); return; } // nút ✕ trên sticker
    const h = hit(e);
    if (!h) return;
    e.preventDefault();
    stickers.push(stickers.splice(h.i, 1)[0]); // đưa lên trên cùng
    drag = { st: h.st, ox: h.px - h.st.u * ovW, oy: h.py - h.st.v * ovH };
    ovTop.setPointerCapture(e.pointerId);
    drawTop();
  });
  ovTop.addEventListener('pointermove', (e) => {
    if (drag && !e.buttons) endDrag();
    if (!drag) {
      const h = hit(e), nh = h ? h.st : xHit(e) ? hov : null;
      ovTop.style.cursor = xHit(e) ? 'pointer' : h ? 'grab' : '';
      if (nh !== hov) { hov = nh; drawTop(); }
      return;
    }
    const r = ovTop.getBoundingClientRect();
    drag.st.u = Math.min(1, Math.max(0, (e.clientX - r.left - drag.ox) / ovW));
    drag.st.v = Math.min(1, Math.max(0, (e.clientY - r.top - drag.oy) / ovH));
    drag.moved = true;
    ovTop.style.cursor = 'grabbing';
    drawTop();
  });
  ovTop.addEventListener('pointerleave', () => { if (!drag && hov) { hov = null; drawTop(); } });
  ovTop.addEventListener('pointerup', () => endDrag());
  ovTop.addEventListener('pointercancel', endDrag);
  ovTop.addEventListener('wheel', (e) => {
    const h = hit(e);
    if (!h) return;
    e.preventDefault();
    // Shift + lăn: nhiều trình duyệt đổi sang deltaX. Firefox gửi theo dòng (deltaMode 1, ±3) nên đổi về px cho đều tay.
    const d = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    if (e.shiftKey) h.st.r += d * 0.004;
    else h.st.s = Math.min(2.5, Math.max(0.5, h.st.s * Math.exp(-d * 0.0015)));
    drawTop();
    later();
  }, { passive: false });
  ovTop.addEventListener('dblclick', (e) => { const h = hit(e); if (h) { stickers.splice(h.i, 1); hov = null; drawTop(); syncStickers(); later(); } });
  function syncStickers(from = null) { // from: nút vừa bấm (giữ focus bàn phím sau khi vẽ lại khay)
    box.querySelectorAll('[data-pack]').forEach((b) => b.classList.toggle('on', b.dataset.pack === pack));
    // Sticker đã dán hiện "đang chọn" kèm số tấm; bấm lại thì gỡ tấm dán gần nhất của loại đó (chọn rồi bỏ chọn được).
    const n = (f) => stickers.filter((st) => inScope(st) && f(st)).length, badge = (k) => (k ? ` on" data-n="${k > 1 ? k : ''}` : '');
    const bE = (e) => { const c = n((st) => st.emoji === e); return `<button class="pb-stkb${badge(c)}" data-emoji="${e}" title="${c ? 'Bấm để gỡ' : 'Dán'} ${e}">${e}</button>`; };
    const bK = (k) => { const d = DRAWN[k], c = n((st) => st.key === k); return `<button class="pb-stkb${badge(c)}" data-key="${k}" title="${c ? 'Bấm để gỡ' : 'Dán'} ${d.label}"><img src="${imgOf(k).src}" alt="${d.label}"></button>`; };
    const bD = () => Object.keys(DRAWN).filter((k) => !DRAWN[k].xm).map(bK);
    const items = pack === 'emoji' ? EMOJI.map(bE) : pack === 'drawn' ? bD() : pack === 'xm' && XM ? [...XM_KEYS.map(bK), ...XM_EMOJI.map(bE)] : [];
    $('.pb-stk-items').innerHTML = items.join('');
    if (from && (from.dataset.emoji || from.dataset.key)) $(from.dataset.emoji ? `.pb-stkb[data-emoji="${from.dataset.emoji}"]` : `.pb-stkb[data-key="${from.dataset.key}"]`)?.focus();
    const N = LAYOUTS[pick.layout].shots, tg = $('.pb-tgt'), mine = stickers.filter(clearScope).length;
    tg.hidden = N < 2; // 1 tấm: không cần chọn tấm
    if (N > 1) tg.innerHTML = `<span class="lbl">Dán vào</span>${[-1, ...Array.from({ length: N }, (_, k) => k)].map((k) => { const c = stickers.filter((st) => st.shot === k).length; return `<button class="pb-chip${k === target ? ' on' : ''}" data-tgt="${k}" title="${k < 0 ? 'Sticker hiện trên mọi tấm' : `Sticker chỉ hiện ở tấm ${k + 1}`}">${k < 0 ? 'Mọi tấm' : k + 1}${c ? `<i class="pb-tgt-n">${c}</i>` : ''}</button>`; }).join('')}`;
    box.querySelector('[data-clear]').classList.toggle('on', !mine);
    $('.pb-clear2').hidden = !mine; // chip "✕ Không sticker" = Gỡ hết (đang dán vào một tấm: gỡ hết sticker riêng của tấm đó)
    $('.pb-stk-hint').textContent = full() ? `Tối đa ${MAX_STICKERS} sticker một tấm · bấm sticker để gỡ`
      : editing() ? `Đang sửa tấm ${target + 1}: kéo để dời · lăn chuột đổi cỡ · bấm "Mọi tấm" để xem ảnh ghép`
      : target >= 0 ? `Sticker mới chỉ dán vào tấm ${target + 1} · kéo để dời · lăn chuột đổi cỡ (Shift để xoay)`
      : 'Bấm để dán · kéo để dời · lăn chuột đổi cỡ (Shift để xoay) · bấm lại sticker để gỡ';
    syncSum();
  }
  function syncBeauty() {
    box.querySelectorAll('[data-bq]').forEach((r) => { r.value = beauty[r.dataset.bq]; r.style.setProperty('--v', `${beauty[r.dataset.bq] * 33.3}%`); });
    box.querySelectorAll('[data-bv]').forEach((v) => { v.textContent = beauty[v.dataset.bv] ? `${LEVEL[beauty[v.dataset.bv]]} · xem ngay` : 'tắt'; });
    box.querySelector('[data-beauty-none]').classList.toggle('on', !beauty.blush && !beauty.smooth && !beauty.bright);
    try { localStorage.setItem('pb.beauty', JSON.stringify(beauty)); } catch { /* bỏ qua */ }
  }
  const stopStream = (s) => s?.getTracks().forEach((t) => t.stop());

  const frameName = () => (pick.frame === NONE.frame ? 'Không khung' : FRAMES[pick.frame].label), filterName = () => (pick.filter === NONE.filter ? 'Gốc' : FILTERS[pick.filter].label);
  const beautyName = () => [beauty.blush ? `Má hồng ${LEVEL[beauty.blush]}` : '', beauty.smooth ? `Da mịn ${LEVEL[beauty.smooth]}` : '', beauty.bright ? `Sáng da ${LEVEL[beauty.bright]}` : ''].filter(Boolean).join(', ') || 'không';
  // Pill tóm tắt ở đầu mỗi khối bên trái + dòng tóm tắt dưới nút Chụp.
  function syncSum() {
    const L = LAYOUTS[pick.layout], sum = [`${L.label} · ${L.shots} tấm`, `${frameName()} · ${filterName()}`, beautyName(), `${stickers.length} sticker`];
    box.querySelectorAll('.pb-sum').forEach((t, i) => { t.textContent = sum[i]; });
    $('.pb-sumline').textContent = `Kiểu ${L.shots} tấm · ${frameName()} · ${filterName()}`;
  }
  let thumbsDone = false;
  function fillThumbs() { // thumbnail khung / màu vẽ offscreen một lần lúc mở bảng đầu tiên, rồi dùng cache
    if (thumbsDone) return;
    thumbsDone = true;
    box.querySelectorAll('[data-fthumb],[data-cthumb]').forEach((im) => { im.src = im.dataset.fthumb ? frameThumb(im.dataset.fthumb) : filterThumb(im.dataset.cthumb); });
  }
  function syncChips() {
    for (const kind of ['layout', 'frame', 'filter']) {
      box.querySelectorAll(`[data-${kind}]`).forEach((b) => {
        const on = b.dataset[kind] === pick[kind];
        b.classList.toggle('on', on);
        b.title = on ? (kind === 'layout' ? 'Đang chọn' : 'Đang chọn · bấm lại để bỏ') : kind === 'layout' ? '' : (kind === 'frame' ? FRAMES : FILTERS)[b.dataset[kind]].label; // thẻ kiểu đã ghi sẵn tên + số tấm
      });
    }
    $('.pb-bezel').style.background = FRAMES[pick.frame].swatch;
    $('.pb-bezel').dataset.f = pick.frame; // hoạ tiết mép khung (lỗ phim...) bằng CSS
    $('.pb-tag').textContent = `khung ${frameName() === 'Không khung' ? 'trắng' : frameName()} · màu ${filterName()}`; // viền camera đổi theo khung ngay
    video.style.filter = colorCss() === 'none' ? '' : colorCss(); // xem trước màu + sáng da ngay trên camera
    fillThumbs();
    syncBeauty();
    syncStickers();
    redraw();
    $('.pb-shoot').textContent = `📸 Chụp ${LAYOUTS[pick.layout].shots > 1 ? `${LAYOUTS[pick.layout].shots} tấm` : '(đếm 3 giây)'}`;
  }
  $('.pb-album').onclick = () => onAlbum?.();
  $('.pb-top3').onclick = () => import('./xephang.js').then((t) => t.openRank('photobooth')).catch(() => {}); // danh hiệu Xí Xọn: cửa sổ 🏆 Xếp hạng chung ở mục Xí Xọn
  $('.pb-tag').onclick = () => box.querySelectorAll('.pb-sec')[1].scrollIntoView({ block: 'nearest' }); // chip khung · màu dưới camera: cuộn tới khối Khung & màu
  box.querySelector('.pb-opts').addEventListener('click', (e) => {
    if (e.target.closest('[data-clear]')) { if (!hanging && stickers.some(clearScope)) { stickers = stickers.filter((st) => !clearScope(st)); hov = null; drawTop(); syncStickers(); if (shots.length && !busy) compose(); } return; }
    const tb = e.target.closest('[data-tgt]');
    if (tb) { if (!busy && !hanging) setTarget(+tb.dataset.tgt); return; }
    if (e.target.closest('[data-beauty-none]')) { if (!hanging) { beauty.blush = beauty.smooth = beauty.bright = 0; syncChips(); if (shots.length && !busy) compose(); } return; }
    const sb = e.target.closest('.pb-stkb');
    if (sb) {
      if (hanging) return;
      const same = (st) => (sb.dataset.emoji ? st.emoji === sb.dataset.emoji : st.key === sb.dataset.key);
      const last = stickers.map(same).lastIndexOf(true);
      if (last >= 0 && !e.shiftKey) { stickers.splice(last, 1); drawTop(); syncStickers(sb); if (shots.length) compose(); return; } // đã dán: bấm lại là gỡ; Shift + bấm thì dán thêm tấm nữa
      if (full()) { $('.pb-stk-hint').textContent = `Tối đa ${MAX_STICKERS} sticker một tấm, bấm đúp một cái để xoá`; return; }
      const j = stickers.filter(onPrev).length % 4;
      stickers.push({ ...(sb.dataset.emoji ? { emoji: sb.dataset.emoji } : { key: sb.dataset.key }), u: 0.5 + (j % 2 ? 0.06 : -0.06) * (j > 1 ? 2 : 1), v: 0.42 + (j > 1 ? 0.1 : 0), s: 1, r: 0, shot: target });
      drawTop(); syncStickers(sb);
      if (shots.length) compose(); // đã chụp: ghép lại ngay với sticker mới
      return;
    }
    const b = e.target.closest('.pb-chip');
    if (!b || hanging) return;
    if (b.dataset.pack) { pack = pack === b.dataset.pack ? null : b.dataset.pack; try { localStorage.setItem('pb-stickers', pack || 'none'); } catch { /* bỏ qua */ } syncStickers(); return; } // bấm lại chip đang mở: thu gọn khay
    if (busy) return;
    let tip = null; // chip vừa chọn lần đầu: hiện bong bóng "Bấm lại để bỏ"
    const DEF = NONE; // bấm lại màu / khung đang chọn: bỏ chọn, về Gốc / Không khung (kiểu chụp luôn phải có một)
    for (const kind of ['layout', 'frame', 'filter']) {
      if (!b.dataset[kind]) continue;
      const next = pick[kind] === b.dataset[kind] ? DEF[kind] : b.dataset[kind];
      if (!next || next === pick[kind]) continue; // bấm lại kiểu chụp đang chọn: không xoá ảnh vừa chụp
      pick[kind] = next;
      if (!FRAMES[next]?.duo) save(kind, pick[kind]); // khung 💞 chỉ tạm (theo lúc mở buồng), không nhớ
      if ((kind === 'frame' || kind === 'filter') && next !== NONE[kind] && !bubbled[kind]) { bubbled[kind] = true; tip = kind; }
      // Đổi kiểu chụp sau khi đã chụp -> số tấm khác nên phải chụp lại; đổi khung / màu thì ghép lại ngay.
      if (kind === 'layout') { // đổi kiểu: bỏ sticker riêng của tấm không còn; kiểu 1 tấm thì sticker riêng tấm 1 thành "mọi tấm"
        const n = LAYOUTS[next].shots;
        target = -1; stickers = stickers.filter((st) => st.shot < n);
        if (n < 2) for (const st of stickers) st.shot = -1;
      }
      if (kind === 'layout' && shots.length) reset();
      else if (shots.length) compose();
    }
    syncChips();
    if (tip) { // bong bóng nhắc cách bỏ chọn, chỉ lần đầu mỗi nhóm
      const sp = document.createElement('span');
      sp.className = 'pb-bubble'; sp.textContent = 'Bấm lại để bỏ ✓';
      box.querySelector(`[data-${tip}="${pick[tip]}"]`)?.appendChild(sp);
      setTimeout(() => sp.remove(), 2600);
    }
  });

  // Thanh làm đẹp (da mịn, sáng da, má hồng; mức 0..3): kéo là thấy ngay trên camera; thả ra mới ghép lại ảnh đã chụp.
  box.querySelector('.pb-opts').addEventListener('input', (e) => { const r = e.target.closest('[data-bq]'); if (!r || hanging) return; beauty[r.dataset.bq] = +r.value; syncChips(); });
  box.querySelector('.pb-opts').addEventListener('change', (e) => { if (e.target.closest('[data-bq]') && shots.length && !busy && !hanging) compose(); });
  // Rê chuột 0,15 s lên thẻ kiểu chụp ⇒ lưới của kiểu đó phủ lên camera; rê ra thì về kiểu đang chọn.
  const optsEl = box.querySelector('.pb-opts');
  optsEl.addEventListener('pointerover', (e) => {
    const c = e.target.closest('.pb-lay-card');
    if (!c || busy) return;
    clearTimeout(hoverT);
    hoverT = setTimeout(() => { hoverLay = c.dataset.layout; drawGrid(); }, 150);
  });
  optsEl.addEventListener('pointerout', (e) => {
    const c = e.target.closest('.pb-lay-card');
    if (!c || c.contains(e.relatedTarget)) return;
    clearTimeout(hoverT);
    if (hoverLay) { hoverLay = null; drawGrid(); }
  });
  $('.pb-redo').addEventListener('click', (e) => { const b = e.target.closest('[data-redo]'); if (b && !busy && !hanging) shoot(+b.dataset.redo); }); // chụp lại đúng một tấm
  function renderRedo() { // dải thumbnail các tấm gốc sau khi chụp
    const w = $('.pb-redo'), list = $('.pb-redo-i');
    list.textContent = '';
    shots.forEach((src, k) => {
      const b = document.createElement('button'), t = document.createElement('canvas');
      b.className = `pb-redo-b${k === target ? ' sel' : ''}`; b.dataset.redo = k; b.title = `Chụp lại tấm ${k + 1}`;
      t.width = 96; t.height = 72; t.getContext('2d').drawImage(src, 0, 0, 96, 72);
      b.appendChild(t);
      b.insertAdjacentHTML('beforeend', `<i>${k + 1}</i><u>↻ chụp lại</u>`);
      list.appendChild(b);
    });
    w.hidden = !shots.length;
  }

  async function open() {
    const my = ++session; // mỗi lần mở là một phiên: đóng giữa chừng thì stream/đếm ngược của phiên cũ bị bỏ
    stopStream(stream); stream = null;
    busy = false; box.classList.remove('busy'); count.hidden = true; progress.hidden = true; // mở lại khi phiên cũ đang chụp: không kẹt
    clearTimeout(closeTimer); // tự đóng sau khi treo của phiên trước không được đóng nhầm phiên này
    box.hidden = false;
    msg.textContent = '';
    stickers = []; target = -1;
    { const p = duo?.() || null, on = !!p; duoWith = p ? String(p).split(' ').slice(-1)[0] : null; // 💞 đồ đôi: hiện chip khung tim + tự chọn; hết đôi thì về khung đã nhớ
      $('[data-frame="doidoi"]').style.display = on ? '' : 'none';
      if (on) pick.frame = 'doidoi'; else if (pick.frame === 'doidoi') pick.frame = load('frame', 'white', Object.fromEntries(frameKeys().map((k) => [k, 1]))); }
    reset();
    sizeOverlay();
    syncChips();
    startCam(my);
  }
  const CAM_PERM = ['📷 Chưa mở được camera', 'Cho phép camera ở biểu tượng ổ khoá trên thanh địa chỉ rồi bấm Thử lại'], CAM_NONE = ['📷 Không tìm thấy camera trên máy này', 'Cắm / bật camera rồi bấm Thử lại'];
  const CAM_ERR = { NotAllowedError: CAM_PERM, SecurityError: CAM_PERM, NotFoundError: CAM_NONE, OverconstrainedError: CAM_NONE, NotReadableError: ['📷 Camera đang được ứng dụng khác dùng', 'Tắt ứng dụng đó rồi bấm Thử lại'] }; // lỗi getUserMedia -> thẻ tiếng Việt
  async function startCam(my) { // xin camera (mở hộp và nút Thử lại dùng chung); my = phiên hiện tại
    const nocam = $('.pb-nocam');
    stopStream(stream); stream = null; video.srcObject = null; // thử lại không để rò stream cũ
    nocam.hidden = true;
    $('.pb-shoot').disabled = true;
    msg.textContent = 'Đang xin quyền camera…';
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 960 }, facingMode: 'user' }, audio: false }); // ideal: camera yếu hơn thì trả cỡ lớn nhất nó có
      if (my !== session || box.hidden) { stopStream(s); return; } // đã đóng trong lúc chờ cấp quyền -> tắt camera ngay
      stream = s;
      video.srcObject = stream;
      msg.textContent = '';
      $('.pb-shoot').disabled = false;
    } catch (err) {
      if (my !== session) return;
      msg.textContent = '';
      const [t, sub] = CAM_ERR[err?.name] || ['📷 Chưa mở được camera', 'Kiểm tra camera của máy rồi bấm Thử lại'];
      nocam.querySelector('b').textContent = t; nocam.querySelector('span').textContent = sub;
      nocam.title = `${err?.name || 'Error'}: ${err?.message || ''}`; // tên lỗi gốc chỉ để gỡ lỗi
      nocam.hidden = false;
      $('.pb-shoot').disabled = true;
    }
  }
  function close() {
    session++;
    composeId++;
    clearTimeout(closeTimer);
    busy = false;
    hanging = false;
    box.classList.remove('busy');
    count.hidden = true;
    progress.hidden = true;
    box.hidden = true;
    hoverLay = null; hov = null;
    loopOn = false;
    stopStream(stream);
    stream = null;
    video.srcObject = null;
  }
  function reset() {
    if (hanging) return; // đang tải ảnh lên: không xoá ảnh giữa chừng
    composeId++;
    shots = []; shotBlob = null; shotThumb = null;
    canvas.hidden = true; stage.classList.remove('pb-res');
    video.hidden = false;
    for (const c of overlays) c.hidden = false;
    $('.pb-redo').hidden = true;
    progress.hidden = true;
    $('.pb-shoot').hidden = false;
    $('.pb-shoot').disabled = !stream; // chưa có camera (đang xin quyền / lỗi) thì chưa chụp được
    $('.pb-retake').hidden = true;
    $('.pb-hang').hidden = $('.pb-save').hidden = true;
    $('.pb-hang').disabled = $('.pb-save').disabled = false;
    if (stream) msg.textContent = '';
    syncStickers();
    redraw();
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // Một tấm gốc: cắt khung video theo 4:3, lật gương như preview.
  function grab() {
    const c = document.createElement('canvas');
    c.width = CELL_W; c.height = CELL_H;
    const g = c.getContext('2d');
    const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
    const s = Math.max(CELL_W / vw, CELL_H / vh), sw = CELL_W / s, sh = CELL_H / s, sx = (vw - sw) / 2, sy = (vh - sh) / 2;
    g.translate(CELL_W, 0); g.scale(-1, 1);
    g.drawImage(video, sx, sy, sw, sh, 0, 0, CELL_W, CELL_H);
    return c;
  }
  async function shoot(only = -1) { // only >= 0: chụp lại đúng tấm đó (đếm 3 giây rồi ghép lại)
    if (busy || !stream || hanging) return;
    const again = only >= 0 && only < shots.length;
    busy = true;
    box.classList.add('busy');
    const my = session, L = LAYOUTS[pick.layout];
    $('.pb-shoot').disabled = true;
    hoverLay = null;
    if (again) { // về camera: ẩn ảnh ghép, dải tấm gốc và các nút
      canvas.hidden = true; stage.classList.remove('pb-res'); video.hidden = false;
      for (const c of overlays) c.hidden = false;
      $('.pb-redo').hidden = true; $('.pb-retake').hidden = true; $('.pb-hang').hidden = $('.pb-save').hidden = true;
    } else shots = [];
    drawTop(); // khung oval mờ đi trong lúc chụp
    drawGrid(); // lưới xem trước ẩn trong lúc chụp
    syncLoop();
    for (const [i, k] of (again ? [only] : Array.from({ length: L.shots }, (_, n) => n)).entries()) {
      mapShot = k; mapDone = again ? L.shots : i; drawGrid(); // sơ đồ ngoài: ô đang chụp nhún hồng, chữ "Đang chụp tấm k/n" (không còn số trên camera)
      count.hidden = false;
      // Tấm đầu đếm 3 giây, các tấm sau 2 giây (kịp đổi tạo dáng như booth Hàn). Chụp lại một tấm thì đếm 3 giây.
      for (const n of [...(i === 0 ? ['3'] : []), '2', '1', '😁']) { count.textContent = n; sfx.play('pbBeep', n === '😁'); await wait(n === '😁' ? 400 : 750); if (my !== session) return; }
      count.hidden = true;
      $('.pb-flash').classList.add('on');
      sfx.play('pbShutter');
      onFlash?.(); // đèn flash 3D cạnh buồng nháy cùng
      setTimeout(() => $('.pb-flash').classList.remove('on'), 300);
      if (again) shots[k] = grab(); else shots.push(grab());
      await wait(350);
      if (my !== session) return;
    }
    progress.hidden = true; mapShot = -1;
    try { await compose(); } catch { // canvas ×2 hết bộ nhớ (máy yếu), toBlob lỗi...: không kẹt trạng thái đang chụp
      if (my !== session) return;
      busy = false; box.classList.remove('busy'); msg.textContent = 'Ghép ảnh lỗi, bấm Chụp lại nhé';
      $('.pb-shoot').hidden = true; $('.pb-retake').hidden = false;
      return;
    }
    if (my !== session) return;
    box.classList.remove('busy');
    stage.style.setProperty('--ar', `${canvas.width} / ${canvas.height}`); // PB-5: khung xem trước co theo tỉ lệ ảnh ghép, ảnh phóng cao ~92 % khung
    busy = false;
    showStage();
    drawGrid();
    syncLoop();
    syncStickers();
    $('.pb-shoot').hidden = true;
    $('.pb-retake').hidden = false;
    $('.pb-hang').hidden = $('.pb-save').hidden = false;
  }
  // Sau khi chụp: "Mọi tấm" ⇒ hiện ảnh ghép; chọn "Tấm k" ⇒ hiện tấm gốc k với lớp phủ để kéo / lăn sticker riêng của tấm đó.
  function showStage() {
    if (!shots.length || busy) return;
    const ed = editing();
    canvas.hidden = ed; stage.classList.toggle('pb-res', !ed); video.hidden = true;
    for (const c of overlays) c.hidden = !ed;
    if (ed) { sizeOverlay(); redraw(); }
    renderRedo();
  }
  function setTarget(k) {
    if (k === target) return;
    target = k; hov = null;
    if (shots.length) showStage(); else drawTop();
    syncStickers();
  }
  // Ghép các tấm theo kiểu chụp + khung + màu đang chọn vào canvas ở độ phân giải ×OUT_SCALE (vẽ bằng toạ độ bố cục gốc qua
  // setTransform), rồi nén JPEG ảnh to và thu nhỏ thành thumbnail (mỗi file giảm chất lượng tới khi vừa trần của nó).
  async function compose() {
    if (!shots.length) return;
    const id = ++composeId; // lần ghép mới nhất mới được ghi shotBlob (bấm đổi khung liên tiếp)
    shotBlob = shotThumb = null; $('.pb-hang').disabled = $('.pb-save').disabled = true; // đang ghép lại: không cho treo bản khung cũ (mở lại khi nén xong)
    const L = LAYOUTS[pick.layout], F = FRAMES[pick.frame], filter = colorCss(), stk = stickers.map((st) => ({ ...st })), bt = { ...beauty };
    await Promise.all(stk.filter((st) => st.key).map((st) => imgOf(st.key).decode().catch(() => {}))); // sticker vẽ tay phải tải xong trước khi vẽ
    if (id !== composeId) return;
    const S = OUT_SCALE;
    canvas.width = L.W * S; canvas.height = L.H * S;
    const g = canvas.getContext('2d');
    g.setTransform(S, 0, 0, S, 0, 0);
    g.imageSmoothingQuality = 'high'; // tấm 960×720 thu vào ô: lọc chất lượng cao (gán canvas.width đã reset context)
    g.filter = 'none';
    paintBack(g, L, F);
    L.cells.forEach(([x, y, w, h], k) => {
      const src = shots[k] || shots[shots.length - 1];
      g.filter = filter;
      const s = Math.max(w / CELL_W, h / CELL_H), sw = w / s, sh = h / s;
      const sx = (CELL_W - sw) / 2, sy = (CELL_H - sh) / 2;
      g.drawImage(src, sx, sy, sw, sh, x, y, w, h);
      g.filter = 'none';
      g.save();
      g.beginPath(); g.rect(x, y, w, h); g.clip(); // mọi lớp dưới đây không tràn ra khung (quầng mờ của da mịn)
      if (bt.smooth) { // da mịn: chồng bản làm mờ nhẹ
        g.filter = `${filter === 'none' ? '' : filter} blur(${(1.2 * w * S / BLUR_REF).toFixed(2)}px)`; // bán kính blur tính theo px canvas, không theo setTransform
        g.globalAlpha = SMOOTH_A[bt.smooth];
        g.drawImage(src, sx, sy, sw, sh, x, y, w, h);
        g.globalAlpha = 1;
        g.filter = 'none';
      }
      if (bt.bright) { g.fillStyle = `rgba(255,240,220,${BRIGHT_A[bt.bright]})`; g.fillRect(x, y, w, h); }
      if (bt.blush) paintCheeks(g, x, y, w, h, bt.blush);
      for (const st of stk) if (st.shot < 0 || st.shot === k) paintSticker(g, st, x, y, w, h); // toạ độ chuẩn hoá theo ô ảnh; shot −1 = mọi tấm, k = chỉ tấm k
      g.restore();
    });
    paintFront(g, L, F); // hoạ tiết khung ngẫu nhiên có seed, chỉ ở viền / chân ảnh
    paintFoot(g, L, F, me.name, new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }));
    const jpeg = async (c, q, max) => { // lần ghép đã bị thay (đổi khung liên tiếp) thì dừng nén sớm
      let b = await new Promise((r) => c.toBlob(r, 'image/jpeg', q));
      while (b && b.size > max && q > 0.45 && id === composeId) { q -= 0.08; b = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); }
      return b;
    };
    const blob = await jpeg(canvas, Q_FULL, MAX_JPEG);
    if (id !== composeId) return;
    const tc = document.createElement('canvas'); tc.width = L.W; tc.height = L.H;
    const tg = tc.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(canvas, 0, 0, L.W, L.H);
    const thumb = await jpeg(tc, Q_THUMB, MAX_THUMB);
    tc.width = tc.height = 0; // trả bộ nhớ canvas thumbnail ngay (Safari giữ lâu)
    if (id === composeId) { shotBlob = blob; shotThumb = thumb; if (!hanging) $('.pb-hang').disabled = $('.pb-save').disabled = false; }
  }
  let sent = null; // file đã tải lên của lần treo trước bị lỗi: { blob, storageId, thumbId } (bấm Treo lại thì dùng lại, không tải lại)
  async function hang() {
    const blob = shotBlob, thumb = shotThumb, my = session; // giữ bản đang hiển thị (không bị Chụp lại / đổi khung thay giữa chừng)
    if (!blob || !blob.size || hanging) { if (!blob?.size) msg.textContent = 'Ảnh chưa sẵn sàng, thử lại nhé'; return; }
    hanging = true;
    $('.pb-hang').disabled = $('.pb-save').disabled = true;
    $('.pb-retake').disabled = true;
    msg.textContent = 'Đang treo lên tường…';
    try {
      // Ảnh nằm trong Convex File Storage: mỗi file xin URL -> POST JPEG -> nhận storageId; rồi báo photos:add cả ảnh to + thumbnail.
      const upload = async (b) => {
        const url = await client.mutation('photos:generateUploadUrl', { token });
        const up = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: b });
        if (!up.ok) throw new Error('Tải ảnh lên không được');
        return (await up.json()).storageId;
      };
      // Thumbnail tải lỗi thì vẫn treo ảnh to (tường / album dùng ảnh to cho ảnh đó); ảnh to lỗi thì báo lỗi như cũ.
      if (sent?.blob !== blob) sent = { blob };
      const [full, small] = await Promise.allSettled([sent.storageId ?? upload(blob), sent.thumbId ?? (thumb?.size ? upload(thumb) : Promise.resolve(null))]);
      if (full.status === 'fulfilled') sent.storageId = full.value;
      if (small.status === 'fulfilled' && small.value) sent.thumbId = small.value;
      if (full.status === 'rejected') throw full.reason;
      const res = await client.mutation('photos:add', { token, storageId: sent.storageId, ...(sent.thumbId ? { thumbId: sent.thumbId } : {}) });
      if (res?.error) { sent = null; throw new Error(res.error); } // máy chủ đã xoá / từ chối file: lần sau tải lại
      sent = null;
      onHung?.();
      if (my !== session) return; // đã đóng (và có thể đã mở phiên mới) trong lúc tải: không đụng giao diện của phiên mới
      msg.textContent = 'Đã treo lên tường ảnh 🎉';
      closeTimer = setTimeout(close, 900);
    } catch (err) {
      if (my !== session) return;
      msg.textContent = `Không treo được: ${err.message || err}`;
      $('.pb-hang').disabled = $('.pb-save').disabled = false;
    } finally {
      if (my === session) { hanging = false; $('.pb-retake').disabled = false; }
    }
  }
  $('.pb-close').onclick = close;
  $('.pb-retry').onclick = () => startCam(session);
  $('.pb-shoot').onclick = shoot;
  $('.pb-retake').onclick = reset;
  $('.pb-hang').onclick = hang;
  $('.pb-save').onclick = () => { // lưu ảnh đang hiển thị về máy (cùng bản ghép sẽ treo)
    if (!shotBlob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(shotBlob);
    a.download = `photobooth-${me.name}-${new Date().toISOString().slice(0, 10)}.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) close(); });
  return { open, close, get isOpen() { return !box.hidden; }, heardShutter: () => sfx.play('pbShutter', 0.35) }; // heardShutter: có người khác chụp (nghe nhỏ)
}

// Xem ảnh (một bảng chung cho album và ảnh trên tường):
// - Album ("Xem tất cả"): bảng to, lưới ảnh ô vuông, cuộn tới gần cuối thì tự tải trang kế (photos:page, 12 ảnh/trang).
// - Ảnh đơn nằm ngay trong bảng: ‹ › hoặc ← / → (hoặc vuốt ngang) qua ảnh, Esc / ▦ về lưới đúng chỗ đang xem, Esc lần nữa đóng.
//   Mở từ tường ảnh thì ← / → đi qua các ảnh đang treo trên tường; "▦ Xem tất cả" chuyển sang album.
// - Tải về; chủ ảnh hoặc admin gỡ ảnh (bấm 2 lần), gỡ xong tự sang ảnh kế.
export function createGallery({ client, token, me, onBooth }) {
  const box = document.createElement('div');
  box.className = 'pb gallery';
  box.hidden = true;
  box.innerHTML = `<div class="pb-card panel gl-card">
    <div class="pb-head"><b class="gl-title">🖼️ Album ảnh</b><span class="muted gl-count"></span><span class="gl-filt" role="group" aria-label="Lọc ảnh"><button class="ghost on" data-mine="0">Tất cả</button><button class="ghost" data-mine="1">Của tôi</button></span><button class="gl-all ghost" title="Xem tất cả ảnh dạng lưới">▦ Xem tất cả</button><button class="pb-close ghost" title="Đóng">✕</button></div>
    <div class="gl-body">
      <div class="al-grid"></div>
      <div class="gl-one" hidden><button class="gl-nav gl-prev" title="Ảnh trước (←)">‹</button><img class="gl-img" alt="Ảnh photobooth" draggable="false"><button class="gl-nav gl-next" title="Ảnh sau (→)">›</button></div>
    </div>
    <div class="gl-bar" hidden><b class="gl-name"></b><span class="muted gl-time"></span><span class="muted gl-pos"></span><button class="gl-dl ghost">⬇ Tải về</button><button class="gl-rm ghost" hidden></button></div>
  </div>`;
  document.body.appendChild(box);
  const $ = (q) => box.querySelector(q);
  const grid = $('.al-grid'), one = $('.gl-one'), img = $('.gl-img'), bar = $('.gl-bar'), rm = $('.gl-rm');
  const sentinel = document.createElement('div');
  sentinel.className = 'al-end';
  const empty = document.createElement('div'); // album trống / "Của tôi" chưa có ảnh (không thay innerHTML lưới để giữ dải cuối cho cuộn vô tận)
  empty.className = 'al-empty muted'; empty.hidden = true;
  // Album: danh sách đã tải (mới nhất trước). Ảnh đơn xem trên `list` (album hoặc các ảnh trên tường), vị trí `idx`.
  let cursor = null, done = false, loading = null, failedAt = 0, gen = 0, photos = []; // loading = promise trang đang tải
  let from = 'album', list = [], idx = -1, armTimer = 0;
  // Lọc "Của tôi" (backlog 13): lọc ở máy trên các trang photos:page đã tải (không đổi hàm Convex). mines = ảnh của mình trong `photos`;
  // ô ảnh người khác có lớp al-other, lưới có lớp al-mine thì ẩn chúng; dải cuối nhích lên nên cuộn vô tận tự tải tiếp tới khi đủ ảnh / hết trang.
  let mine = false, mines = [];
  const isMine = (p) => p.email === me.email;
  const shownList = () => (mine ? mines : photos);
  const viewing = () => !one.hidden;
  const cell = (p) => `<button class="al-item${isMine(p) ? '' : ' al-other'}" data-id="${esc(p.id)}" title="${esc(p.name)} · ${new Date(p.at).toLocaleDateString('vi-VN')}"><img src="${esc(p.thumb || p.url)}" loading="lazy" alt=""><span>${esc(p.name)}</span></button>`;
  function syncHead() {
    const albumNow = from === 'album';
    $('.gl-title').textContent = albumNow ? '🖼️ Album ảnh' : '🖼️ Tường ảnh';
    const L = shownList(), gridNow = albumNow && !viewing();
    $('.gl-count').textContent = gridNow && L.length ? `${L.length} ảnh${mine ? ' của bạn' : ''}${done ? '' : '+'}` : '';
    $('.gl-all').hidden = !viewing();
    $('.gl-filt').hidden = !gridNow;
    box.querySelectorAll('[data-mine]').forEach((b) => b.classList.toggle('on', +b.dataset.mine === +mine));
    grid.classList.toggle('al-mine', mine);
    const none = albumNow && !L.length;
    empty.hidden = !none || (!done && !mine);
    if (none) empty.innerHTML = !done ? '<span>🔎</span>Đang tìm ảnh của bạn…' : mine ? '<span>📷</span>Bạn chưa treo ảnh nào<button class="primary">📸 Vào photobooth</button>' : '<span>📷</span>Chưa có ảnh nào<button class="primary">📸 Vào photobooth</button>';
  }
  const fill = () => { if (!done && !box.hidden && from === 'album' && sentinel.getBoundingClientRect().top < grid.getBoundingClientRect().bottom + 300) next(); };
  function setMine(on) { // đổi Tất cả / Của tôi trên lưới (ảnh đã tải giữ nguyên, không tải lại)
    if (on === mine) return;
    mine = on;
    try { localStorage.setItem('pb.albumMine', mine ? '1' : ''); } catch { /* bỏ qua */ }
    syncHead();
    grid.scrollTop = 0;
    fill(); // ít ảnh của mình: lưới ngắn lại ⇒ tải tiếp
  }
  try { mine = localStorage.getItem('pb.albumMine') === '1'; } catch { /* bỏ qua */ }
  function next() {
    if (done) return Promise.resolve();
    if (loading) return loading; // đang tải: chờ chung lần tải đó (bấm → ở ảnh cuối lúc cuộn vô tận đang tải)
    if (Date.now() - failedAt < 4000) return Promise.resolve(); // vừa lỗi: nghỉ vài giây, không gọi liên tục
    const my = gen;
    loading = (async () => {
      let ok = false;
      try {
        const r = await client.query('photos:page', { token, cursor });
        if (my !== gen) return;
        cursor = r.cursor; done = r.done;
        const fresh = r.items.filter((p) => !photos.some((x) => x.id === p.id));
        photos.push(...fresh);
        mines.push(...fresh.filter(isMine));
        sentinel.insertAdjacentHTML('beforebegin', fresh.map(cell).join(''));
        ok = true;
      } catch { // lỗi mạng / máy chủ: nghỉ 4 s rồi thử lại một lần (dải cuối vẫn trong khung nhìn thì IO không báo lại)
        failedAt = Date.now();
        setTimeout(() => { if (my === gen && !box.hidden && from === 'album') next(); }, 4100);
      }
      if (my !== gen) return;
      loading = null;
      syncHead();
      if (viewing()) showAt(idx); // đang xem ảnh cuối thì cập nhật "3 / 48+"
      // Lưới chưa đủ dài để cuộn (màn to) mà vẫn còn trang: tải tiếp luôn (chỉ khi lần này thành công).
      if (ok) fill();
    })();
    return loading;
  }
  // Cuộn vô tận: dải cuối lưới lọt vào khung nhìn (cách 300 px) thì tải trang kế.
  new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting) && from === 'album' && !box.hidden) next(); }, { root: grid, rootMargin: '0px 0px 300px 0px' }).observe(sentinel);
  const preload = (p) => { if (p) new Image().src = p.url; };
  const disarm = () => {
    clearTimeout(armTimer); rm.dataset.armed = '';
    const p = list[idx];
    if (p) rm.textContent = p.email === me.email ? '🗑️ Gỡ ảnh của tôi' : `🗑️ Gỡ ảnh của ${p.name} (admin)`;
  };
  function showAt(i) {
    const p = list[i];
    if (!p) return;
    idx = i;
    one.hidden = false; bar.hidden = false;
    // Hiện ngay thumbnail (đã có trong cache), ảnh to tải xong thì thay: mạng chậm không hiện nhầm ảnh trước kèm tên ảnh mới.
    img.src = p.thumb || p.url;
    if (p.thumb && p.thumb !== p.url) { const big = new Image(); big.onload = () => { if (list[idx] === p && !one.hidden) img.src = p.url; }; big.src = p.url; }
    $('.gl-name').textContent = p.name;
    $('.gl-time').textContent = new Date(p.at).toLocaleString('vi-VN');
    const more = from === 'album' && !done;
    $('.gl-pos').textContent = `${i + 1} / ${list.length}${more ? '+' : ''}`;
    $('.gl-prev').disabled = i <= 0;
    $('.gl-next').disabled = i >= list.length - 1 && !more;
    rm.hidden = !(p.email === me.email || me.isAdmin);
    disarm();
    preload(list[i + 1]); // chỉ tải trước ảnh kế (ảnh to nặng hơn thumbnail ~4 lần; ảnh trước đa phần đã xem rồi, đã có trong cache)
    syncHead();
  }
  async function step(d) {
    if (!viewing()) return;
    const j = idx + d;
    if (j < 0) return;
    if (j >= list.length) { // tới ảnh cuối đã tải mà album còn trang sau: tải rồi đi tiếp ("Của tôi": tải tới khi gặp ảnh của mình)
      if (from !== 'album' || done) return;
      const my = gen;
      for (let t = 0; t < 40 && j >= list.length && !done; t++) {
        const c = cursor;
        await next();
        if (my !== gen) return;
        if (c === cursor && !done) break; // trang lỗi: thôi, không gọi liên tục
      }
      if (j >= list.length) return;
    }
    showAt(j);
  }
  function toGrid() {
    if (from !== 'album') { // mở từ tường: chuyển sang album, bắt đầu tải
      openAlbum();
      return;
    }
    const p = list[idx];
    one.hidden = true; bar.hidden = true;
    img.removeAttribute('src');
    syncHead();
    if (p) grid.querySelector(`[data-id="${CSS.escape(p.id)}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  function openAlbum() {
    gen++; cursor = null; done = false; loading = null; failedAt = 0; photos = []; mines = []; grid.innerHTML = ''; grid.append(empty, sentinel);
    from = 'album'; list = shownList();
    one.hidden = true; bar.hidden = true;
    grid.hidden = false;
    box.hidden = false;
    syncHead();
    next();
  }
  // Mở một ảnh (từ khung trên tường). wall = các ảnh đang treo, để ← / → đi qua.
  function show(photo, wall) {
    if (!photo) return;
    gen++;
    from = 'wall';
    list = wall?.length ? wall.slice() : [photo];
    grid.hidden = true;
    box.hidden = false;
    showAt(Math.max(0, list.findIndex((p) => p.id === photo.id)));
  }
  const close = () => { disarm(); gen++; box.hidden = true; one.hidden = true; bar.hidden = true; img.removeAttribute('src'); };
  $('.pb-close').onclick = close;
  $('.gl-all').onclick = toGrid;
  $('.gl-prev').onclick = () => step(-1);
  $('.gl-next').onclick = () => step(1);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  grid.addEventListener('click', (e) => {
    if (e.target.closest('.al-empty button')) return onBooth?.();
    const b = e.target.closest('.al-item'), L = shownList();
    const i = b ? L.findIndex((x) => x.id === b.dataset.id) : -1;
    if (i >= 0) { list = L; showAt(i); } // "Của tôi": ← / → chỉ đi qua ảnh của mình
  });
  box.querySelector('.gl-filt').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mine]');
    if (b) setMine(b.dataset.mine === '1');
  });
  // Vuốt / kéo ngang trên ảnh để qua ảnh.
  let swipe = null;
  img.addEventListener('pointerdown', (e) => { swipe = { x: e.clientX, y: e.clientY }; img.setPointerCapture(e.pointerId); });
  img.addEventListener('pointerup', (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
  });
  img.addEventListener('pointercancel', () => { swipe = null; });
  $('.gl-dl').onclick = async () => {
    const p = list[idx];
    if (!p) return;
    const day = Number.isFinite(p.at) ? new Date(p.at).toISOString().slice(0, 10) : 'anh';
    const name = `photobooth-${p.name}-${day}.jpg`.replace(/[^\w.\-À-ỹ]+/g, '_');
    try { // tải về bằng blob (ảnh nằm ở domain Convex nên thuộc tính download của link không có tác dụng)
      const res = await fetch(p.url);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch { $('.gl-pos').textContent = 'Không tải về được, thử chuột phải → Lưu ảnh'; }
  };
  rm.onclick = async () => {
    const p = list[idx];
    if (!p) return;
    if (!rm.dataset.armed) { // bấm lần đầu: đổi nút thành xác nhận, 4 s không bấm tiếp thì thôi
      rm.dataset.armed = '1'; rm.textContent = '❗ Bấm lần nữa để gỡ';
      armTimer = setTimeout(disarm, 4000);
      return;
    }
    const at = idx, my = gen; // chốt vị trí: trong lúc chờ máy chủ người dùng có thể bấm → sang ảnh khác
    rm.disabled = true;
    try { await client.mutation('photos:remove', { token, id: p.id }); } catch {
      rm.disabled = false; disarm(); rm.textContent = '⚠️ Gỡ không được, thử lại';
      return;
    }
    rm.disabled = false;
    // Bỏ khỏi album (lưới) và danh sách đang xem, rồi tự sang ảnh kế (hết ảnh thì về lưới / đóng).
    const k = photos.findIndex((x) => x.id === p.id);
    if (k >= 0) photos.splice(k, 1);
    const m = mines.findIndex((x) => x.id === p.id);
    if (m >= 0) mines.splice(m, 1);
    grid.querySelector(`[data-id="${CSS.escape(p.id)}"]`)?.remove();
    if (list !== photos && list !== mines) { const j = list.findIndex((x) => x.id === p.id); if (j >= 0) list.splice(j, 1); }
    syncHead();
    if (my !== gen || box.hidden) return; // bảng đã đóng / mở lại trong lúc gỡ: chỉ cập nhật dữ liệu, không mở lại ảnh đơn
    if (list.length) showAt(Math.min(at, list.length - 1));
    else if (from === 'album') toGrid();
    else close();
  };
  addEventListener('keydown', (e) => {
    if (box.hidden || e.target.closest?.('input, textarea')) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); if (viewing() && from === 'album') toGrid(); else close(); return; }
    if (!viewing() || e.altKey || e.metaKey || e.ctrlKey) return; // Alt+← (lùi trang), Cmd+← … để trình duyệt xử lý
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); step(e.key === 'ArrowLeft' ? -1 : 1); }
  }, true); // capture: đi trước phím điều khiển nhân vật / game
  return { show, open: openAlbum, close, get isOpen() { return !box.hidden; } };
}
