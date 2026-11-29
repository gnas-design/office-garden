// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy D "nhảy cầu chấm điểm" (dạng 3): dùng hoạt ảnh nhảy cầu sẵn có (main.js applyBoardDive). Từ nhịp nhún cuối tới lúc bay
// bấm theo chuỗi hiện ra (↑ xoay, ← → vặn), rồi NHẢ mọi phím trước khi chạm nước; 3 giám khảo chấm 0–10, trung bình ≥ 6,0 là Đạt.
import { clamp, JC, starsOf, clear, text } from './kit.js';

const ICON = { up: '↑', left: '←', right: '→' };
export function make(q, o) {
  const e = { t: 0, res: null, drive: {} }, say = (s, c) => o.say?.(s, c), held = new Set();
  const h = o.boardH?.() || 1, n = h >= 3 ? 3 : 2;
  const seq = Array.from({ length: n }, (_, i) => ['up', 'left', 'right'][(Math.floor(Date.now() / 1000) + i * 2) % 3]);
  let i = 0, okN = 0, err = 0, open = false, wasAir = false, scores = null;
  const end = (ok, why, r) => { if (!e.res) e.res = { ok, stars: ok ? starsOf(r, 0.6) : 0, why }; };
  e.down = (k) => {
    held.add(k);
    if (!open || i >= n || !ICON[k]) return;
    if (k === seq[i]) { okN++; say(['Xoay!', 'Vặn!'][k === 'up' ? 0 : 1], JC[2]); o.sfx?.('hit'); } else { err++; say('Sai động tác', JC[0]); o.sfx?.('miss'); }
    i++; if (i >= n) say('Nhả hết phím!', '#38bdf8');
  };
  e.up = (k) => held.delete(k);
  e.step = (dt) => {
    e.t += dt;
    const d = o.dive?.();
    if (d && (d.phase === 'air' || d.phase === 'bounce')) open = true;
    if (d?.phase === 'air') wasAir = true;
    if (!d && wasAir && !scores) {
      const clean = held.size === 0;
      if (!clean) { o.ev?.('flop'); return end(false, 'Đập bụng! Chưa nhả phím khi chạm nước'); }
      const base = 3 + 6 * (okN / n) + 1 - err * 0.5;
      scores = [0, 1, 2].map((j) => clamp(Math.round((base + Math.sin(e.t * 7 + j * 2.1) * 0.5) * 2) / 2, 0, 10));
      const avg = (scores[0] + scores[1] + scores[2]) / 3;
      say(`🧑‍⚖️ ${scores.map((s) => s.toFixed(1)).join(' · ')}`, '#facc15');
      return end(avg >= 6, `Giám khảo ${scores.map((s) => s.toFixed(1)).join(' / ')} · TB ${avg.toFixed(1)}`, avg / 10);
    }
    if (!d && !wasAir && e.t > 3) e.cancel = true; // không lên cầu (bị đẩy / đi chỗ khác): huỷ, không mất lượt
  };
  e.lane = (g, w, hh) => { // dải dưới chân (khung HUD chung)
    clear(g, w, hh); g.fillStyle = 'rgba(15,23,42,.85)'; g.fillRect(0, 0, w, hh);
    seq.forEach((k, j) => { g.fillStyle = j < i ? '#14532d' : j === i && open ? '#facc15' : '#334155'; g.fillRect(w / 2 - n * 30 + j * 60 + 4, 10, 52, 40); text(g, ICON[k], w / 2 - n * 30 + j * 60 + 30, 30, 24, j === i && open ? '#111' : '#f8fafc', 'center', 900); });
    text(g, !open ? 'Chuẩn bị… nhún trên ván' : i < n ? 'BẤM THEO CHUỖI!' : held.size ? 'NHẢ HẾT PHÍM!' : 'Vào nước thẳng người…', w / 2, 68, 14, i >= n && held.size ? '#f87171' : '#cbd5e1', 'center', 800);
  };
  e.stat = () => ({ big: `${okN}/${n}`, label: 'ĐỘNG TÁC ĐÚNG', sub: `Cầu ${h >= 3 ? '3 m' : '1 m'} · bấm theo chuỗi rồi nhả hết phím` });
  e.cue = () => ({ open, next: seq[i], done: i >= n });
  e.hint = [['↑', 'xoay'], ['←', ''], ['→', 'vặn'], ['', 'nhả hết trước khi chạm nước']];
  return e;
}
