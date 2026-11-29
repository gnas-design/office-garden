// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🍃 Vẽ lá bồ đề (SVG cho thẻ trong game, canvas cho ảnh chia sẻ 9:16). Dùng chung một đường viền lá để hai nơi giống hệt nhau.
// Lá bồ đề thật: hình tim, gốc hơi lõm, đuôi nhọn dài (drip tip), gân chính + 7 cặp gân phụ cong lên.
export const LA_PATH = 'M50 112 C30 117 5 102 5 73 C5 47 27 31 43 19 Q48 12 50 0 Q52 12 57 19 C73 31 95 47 95 73 C95 102 70 117 50 112 Z';
export const GAN = [ 'M50 112 L50 8', ...[0, 1, 2, 3, 4, 5, 6].map((i) => { const y = 102 - i * 12, k = 1 - i * 0.11, w = 40 * k; return `M50 ${y} Q${50 - w * 0.5} ${y - 6} ${50 - w} ${y - 16} M50 ${y} Q${50 + w * 0.5} ${y - 6} ${50 + w} ${y - 16}`; }) ];

const lighten = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = (v) => Math.round(v + (255 - v) * k); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
const darken = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = (v) => Math.round(v * (1 - k)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };

// SVG lá (w px rộng). hiem: 'thuong' | 'hiem' | 'quy'
export function laSvg(mau, hiem = 'thuong', w = 160, id = 'l' + Math.random().toString(36).slice(2, 7)) {
  const h = w * 1.45, glow = hiem === 'quy' ? `<filter id="${id}g" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` : '';
  const vien = hiem === 'quy' ? '#fde68a' : hiem === 'hiem' ? '#f1f5f9' : darken(mau.la, 0.25), sw = hiem === 'thuong' ? 1.4 : 2.6;
  const sparks = hiem === 'thuong' ? '' : [[18, 30], [86, 40], [12, 92], [90, 100], [70, 8], [30, 6]].slice(0, hiem === 'quy' ? 6 : 3).map(([x, y], i) => `<path d="M${x} ${y - 5} L${x + 1.3} ${y - 1.3} L${x + 5} ${y} L${x + 1.3} ${y + 1.3} L${x} ${y + 5} L${x - 1.3} ${y + 1.3} L${x - 5} ${y} L${x - 1.3} ${y - 1.3}Z" fill="${hiem === 'quy' ? '#fff3b0' : '#ffffff'}" opacity="${0.95 - i * 0.08}"/>`).join('');
  return `<svg width="${w}" height="${h}" viewBox="-8 -10 116 150" xmlns="http://www.w3.org/2000/svg"><defs>${glow}<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${lighten(mau.la, 0.35)}"/><stop offset=".55" stop-color="${mau.la}"/><stop offset="1" stop-color="${darken(mau.la, 0.2)}"/></linearGradient></defs>
  <path d="M50 112 Q49 124 44 132" stroke="${darken(mau.la, 0.35)}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
  <g ${glow ? `filter="url(#${id}g)"` : ''}><path d="${LA_PATH}" fill="url(#${id})" stroke="${vien}" stroke-width="${sw}"/></g>
  <g stroke="${lighten(mau.la, 0.55)}" stroke-width="1.1" fill="none" opacity=".75" stroke-linecap="round">${GAN.map((d) => `<path d="${d}"/>`).join('')}</g>${sparks}</svg>`;
}

// Ảnh chia sẻ 1080 × 1920 (canvas). la = laCuaNgay(...); opt: { ten (tên người, tuỳ chọn), so: { da, tong, chuoi } }
export function veThe(cv, la, opt = {}) {
  const W = 1080, H = 1920, g = cv.getContext('2d'); cv.width = W; cv.height = H;
  const m = la.mau, quy = la.hiem === 'quy', hiem = la.hiem === 'hiem';
  // nền: màu của ngày đậm + quầng sáng sau lá + lá bồ đề mờ rải làm hoạ tiết
  g.fillStyle = m.nen; g.fillRect(0, 0, W, H);
  const r = g.createRadialGradient(W / 2, 760, 40, W / 2, 760, 720); r.addColorStop(0, lighten(m.la, 0.15) + ''); r.addColorStop(0.45, m.la + '55'); r.addColorStop(1, m.nen + '00');
  g.globalAlpha = 0.55; g.fillStyle = r; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
  const P = new Path2D(LA_PATH);
  g.save(); g.globalAlpha = 0.07; g.fillStyle = m.chu; for (let i = 0; i < 14; i++) { g.save(); g.translate((i * 337) % W, 200 + ((i * 523) % 1500)); g.rotate(i * 0.9); g.scale(1.1, 1.1); g.translate(-50, -60); g.fill(P); g.restore(); } g.restore();
  // viền thẻ
  g.strokeStyle = quy ? m.vien : hiem ? '#e2e8f0' : m.chu + '55'; g.lineWidth = quy ? 14 : hiem ? 8 : 4; g.beginPath(); g.roundRect(44, 44, W - 88, H - 88, 56); g.stroke();
  if (quy) { g.strokeStyle = m.vien + '66'; g.lineWidth = 3; g.beginPath(); g.roundRect(72, 72, W - 144, H - 144, 40); g.stroke(); }
  g.textAlign = 'center'; g.fillStyle = m.chu;
  g.font = '800 40px Inter, "Segoe UI", system-ui, sans-serif'; g.globalAlpha = 0.85; g.fillText('🍃  LÁ CỦA NGÀY  ·  THIÊN CẢNH ĐÀI', W / 2, 168); g.globalAlpha = 1;
  const [y, mo, d] = la.ngay.split('-'); g.font = '700 38px Inter, system-ui'; g.globalAlpha = 0.7; g.fillText(`${d} / ${mo} / ${y}`, W / 2, 226); g.globalAlpha = 1;
  // lá lớn
  g.save(); g.translate(W / 2, 770); g.rotate(-0.12); const s = 5.4; g.scale(s, s); g.translate(-50, -60);
  if (quy || hiem) { g.shadowColor = quy ? '#fde68a' : '#ffffff'; g.shadowBlur = quy ? 60 : 34; }
  const lg = g.createLinearGradient(0, 0, 100, 112); lg.addColorStop(0, lighten(m.la, 0.35)); lg.addColorStop(0.55, m.la); lg.addColorStop(1, darken(m.la, 0.2));
  g.fillStyle = lg; g.fill(P); g.shadowBlur = 0; g.lineWidth = quy || hiem ? 1.6 : 0.9; g.strokeStyle = quy ? '#fde68a' : hiem ? '#f8fafc' : darken(m.la, 0.25); g.stroke(P);
  g.strokeStyle = lighten(m.la, 0.55); g.globalAlpha = 0.7; g.lineWidth = 0.7; g.lineCap = 'round'; for (const p of GAN) g.stroke(new Path2D(p)); g.globalAlpha = 1;
  g.strokeStyle = darken(m.la, 0.35); g.lineWidth = 2.4; g.beginPath(); g.moveTo(50, 112); g.quadraticCurveTo(49, 124, 44, 132); g.stroke(); g.restore();
  // độ hiếm
  const chip = quy ? '🌟 LÁ QUÝ' : hiem ? '✨ LÁ HIẾM' : null;
  if (chip) { g.font = '900 40px Inter, system-ui'; const tw = g.measureText(chip).width + 70; g.fillStyle = quy ? m.vien : '#f1f5f9'; g.beginPath(); g.roundRect(W / 2 - tw / 2, 1170, tw, 70, 35); g.fill(); g.fillStyle = m.nen; g.fillText(chip, W / 2, 1220); }
  // tên + câu
  g.fillStyle = m.chu; g.font = '900 96px Inter, system-ui'; g.fillText(la.ten, W / 2, 1345);
  g.font = '600 50px Inter, system-ui'; wrap(g, `“${la.cau}”`, W / 2, 1440, 860, 68);
  // việc nhỏ + màu
  g.globalAlpha = 0.25; g.fillRect(180, 1600, W - 360, 3); g.globalAlpha = 1;
  g.font = '800 36px Inter, system-ui'; g.globalAlpha = 0.75; g.fillText('VIỆC NHỎ 5 PHÚT', W / 2, 1666); g.globalAlpha = 1;
  g.font = '700 42px Inter, system-ui'; wrap(g, la.viec, W / 2, 1724, 860, 56);
  g.font = '700 32px Inter, system-ui'; g.globalAlpha = 0.7; const foot = [`Màu của ngày: ${m.ten}`, opt.so ? `Sổ lá ${opt.so.da}/${opt.so.tong}` : null, opt.ten || null].filter(Boolean).join('   ·   ');
  g.fillText(foot, W / 2, 1830); g.globalAlpha = 1;
  return cv;
}
function wrap(g, t, x, y, w, lh) { const ws = t.split(' '); let line = '', yy = y; for (const word of ws) { const tst = line ? line + ' ' + word : word; if (g.measureText(tst).width > w && line) { g.fillText(line, x, yy); line = word; yy += lh; } else line = tst; } if (line) g.fillText(line, x, yy); return yy; }
