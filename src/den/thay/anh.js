// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 📸 Ảnh lưu kết quả Thầy xem (thiết kế thay-xem 9.1.3 + 9.2.3; mockup thayxem2.html?s=4): canvas dọc 1080 × 1350 vẽ ngay trên máy rồi tải về, KHÔNG gửi đi đâu.
// Nền thiên hà + hạt sao + vòng 12 cung, 3 lá chính xếp quạt (Chủ đạo · Mặt Trời · Cung Mọc) ánh vàng, tên + con giáp + Trăng + Linh hồn, câu của thầy,
// Năm cá nhân + 🌖 Trăng hôm nay (không có "Lá của ngày": lá đó chỉ ở đền chính), viền vàng. KHÔNG in ngày / giờ / nơi sinh. Xem cho người khác thì ghi "Thầy xem cho: …".
// Chunk lười riêng (nạp khi bấm 📸).
import * as X from './thayxem.js';
import * as S from './so-chi-tiet.js';

const W = 1080, H = 1350, FONT = 'Inter, "Segoe UI", system-ui, sans-serif';
function wrap(g, text, maxW) { const out = []; let line = ''; for (const w of String(text).split(' ')) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// R: reading() của ket-qua.js; o: { name, chi ('Canh Ngọ 🐴'), quote, other (xem cho người khác), rare }
export function drawImage(R, o) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const bg = g.createRadialGradient(W / 2, H * 0.3, 40, W / 2, H * 0.4, H * 0.8); bg.addColorStop(0, '#4c1d95'); bg.addColorStop(0.55, '#1e1b4b'); bg.addColorStop(1, '#07051a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  let s = 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 220; i++) { const r = rnd() < 0.12 ? 2.6 : 1.3; g.globalAlpha = 0.25 + rnd() * 0.6; g.fillStyle = rnd() < 0.2 ? '#c4b5fd' : '#fff'; g.beginPath(); g.arc(rnd() * W, rnd() * H, r, 0, 7); g.fill(); }
  for (let i = 0; i < 3; i++) { const x = [220, 860, 540][i], y = [300, 520, 1150][i], n = g.createRadialGradient(x, y, 0, x, y, 260); n.addColorStop(0, ['#f472b633', '#a78bfa33', '#60a5fa22'][i]); n.addColorStop(1, '#0000'); g.globalAlpha = 1; g.fillStyle = n; g.fillRect(x - 260, y - 260, 520, 520); }
  g.globalAlpha = 1;
  // vòng 12 cung
  const cx = W / 2, cy = 520; g.strokeStyle = '#fde68a'; g.globalAlpha = 0.35; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 400, 0, 7); g.stroke(); g.globalAlpha = 0.2; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 352, 0, 7); g.stroke();
  g.globalAlpha = 0.7; g.fillStyle = '#fde68a'; g.font = `32px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) { const a = ((i * 30 - 75) * Math.PI) / 180; g.fillText(`${X.SIGN[i].ky}︎`, cx + Math.cos(a) * 376, cy + Math.sin(a) * 376); }
  g.globalAlpha = 1;
  g.fillStyle = '#fde68a'; g.font = `900 26px ${FONT}`; g.textBaseline = 'alphabetic';
  g.fillText(o.other ? `☁️ THIÊN CẢNH ĐÀI · THẦY XEM CHO: ${String(o.name).toUpperCase()}`.slice(0, 60) : '☁️  THIÊN CẢNH ĐÀI · THẦY TÂM AN', W / 2, 72);
  // 3 lá chính
  const { so, sao } = R, SG = X.SIGN;
  const cards = [[String(so.lp), 'SỐ CHỦ ĐẠO', S.SO_CHI_TIET[so.lp].ten, ['#fffbeb', '#fde68a']], [sao.cusp ? '☯' : `${SG[sao.sun].ky}︎`, 'MẶT TRỜI', SG[sao.sun].ten, ['#ede9fe', '#c4b5fd']],
    sao.asc != null ? [`${SG[sao.asc].ky}︎`, 'CUNG MỌC', SG[sao.asc].ten, ['#ede9fe', '#a78bfa']] : [sao.moonMaybe ? '?' : `${SG[sao.moon].ky}︎`, 'MẶT TRĂNG', sao.moonMaybe ? 'cần giờ sinh' : SG[sao.moon].ten, ['#ede9fe', '#a78bfa']]];
  cards.forEach(([n, lb, t, [c0, c1]], i) => {
    g.save(); g.translate(W / 2 + (i - 1) * 300, 400 + (i === 1 ? -28 : 0)); g.rotate(((i - 1) * 7 * Math.PI) / 180);
    g.shadowColor = o.rare && i === 0 ? '#fbbf24' : '#fde68a99'; g.shadowBlur = o.rare && i === 0 ? 90 : 60;
    const lg = g.createLinearGradient(-130, -200, 130, 200); lg.addColorStop(0, c0); lg.addColorStop(1, c1); g.fillStyle = lg; rr(g, -130, -200, 260, 400, 28); g.fill();
    g.shadowBlur = 0; g.lineWidth = 6; g.strokeStyle = '#fbbf24'; g.stroke();
    g.fillStyle = '#3b0764'; g.textAlign = 'center'; g.font = `900 128px ${FONT}`; g.textBaseline = 'middle'; g.fillText(n, 0, -40);
    g.textBaseline = 'alphabetic'; g.font = `900 22px ${FONT}`; g.fillText(lb, 0, 90); g.font = `800 28px ${FONT}`; for (const [k, l] of wrap(g, t, 230).slice(0, 2).entries()) g.fillText(l, 0, 132 + k * 32);
    g.restore();
  });
  // tên + con giáp
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `900 60px ${FONT}`; g.fillText(String(o.name || 'Con').slice(0, 32), W / 2, 790);
  g.fillStyle = '#c4b5fd'; g.font = `700 28px ${FONT}`;
  g.fillText([o.chi, sao.moonMaybe ? null : `Trăng ${SG[sao.moon].ten}`, so.su ? `Linh hồn ${so.su}` : null].filter(Boolean).join(' · '), W / 2, 840);
  // câu của thầy
  g.font = `italic 700 30px ${FONT}`; const ql = wrap(g, `"${o.quote}"`, W - 200).slice(0, 4), qh = 60 + ql.length * 42;
  g.fillStyle = '#ffffff14'; g.strokeStyle = '#ffffff33'; g.lineWidth = 2; rr(g, 80, 900, W - 160, qh, 32); g.fill(); g.stroke();
  g.fillStyle = '#ede9fe'; ql.forEach((l, i) => g.fillText(l, W / 2, 900 + 52 + i * 42));
  // năm cá nhân + trăng hôm nay
  const y2 = 900 + qh + 70, td = sao.today, ph = X.PHASE[td.ph.k];
  g.font = `800 27px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#c4b5fd'; g.fillText('🔢 Năm cá nhân ', 90, y2); let w0 = g.measureText('🔢 Năm cá nhân ').width; g.fillStyle = '#fde68a'; g.fillText(`${so.py} · ${S.NAM_CA_NHAN[so.py].chuDe.replace(/^Năm /, '').toLowerCase()}`, 90 + w0, y2);
  g.textAlign = 'right'; g.fillStyle = '#c4b5fd'; g.fillText(`${ph.split(' ')[0]} Trăng hôm nay ở ${SG[td.mk].ten}`, W - 90, y2);
  if (o.rare) { g.textAlign = 'center'; g.fillStyle = '#fde68a'; g.font = `900 26px ${FONT}`; g.fillText('⭐ Hôm nay gặp lá hiếm Sao chiếu mệnh', W / 2, y2 + 56); }
  g.textAlign = 'center'; g.fillStyle = '#a78bfa'; g.font = `700 24px ${FONT}`; g.fillText('Office Garden', W / 2, H - 40);
  // viền vàng
  g.lineWidth = 10; g.strokeStyle = '#fbbf24'; rr(g, 14, 14, W - 28, H - 28, 44); g.stroke(); g.lineWidth = 2; g.strokeStyle = '#fde68a88'; rr(g, 32, 32, W - 64, H - 64, 34); g.stroke();
  return cv;
}
export function saveImage(R, o) {
  const cv = drawImage(R, o), name = `thay-xem-${String(o.name || 'con').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-|-$/g, '') || 'con'}.png`;
  return new Promise((res) => cv.toBlob((b) => { if (!b) return res(false); const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); res(true); }, 'image/png'));
}
