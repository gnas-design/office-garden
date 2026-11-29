// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Boss chung nhảy Audition (thiết kế gym): phần hiển thị, chunk lười nạp từ boss.js lúc đứng vào chỗ đánh hoặc lần đầu thấy act boss:*.
// (1) Lượt của mình (st/bossDance.js phát 'gym-boss-fx'): chip "−5" bay lên trên Đại ca, Boss lắc + nháy trắng (HOÀN HẢO / FINISH), lắc nhẹ (TỐT),
//     hất mặt cười khẩy + 😏 (MISS), đổ mồ hôi 💦 (combo ≥ 5), ngửa ra sau (FINISH). Gắn vào bossModel qua model.fx (chạy sau anim mỗi lần vẽ).
// (2) Người khác đang nhảy (act boss:dance / boss:fin trong tin pos có sẵn): nhảy theo đồng hồ chung như flash mob karaoke, FINISH giơ hai tay 1,4 s, Boss ngửa.
// 0 Convex, 0 tin relay mới. Tên người không vẽ ở đây.
import { dancePose } from '../karaoke/dance.js';

const DUR = { hit: 0.5, tap: 0.3, fin: 1.2, smirk: 1 };

export function mountFx({ look, toScr, bx, bz, wob }) {
  const rx = { k: '', at: -9, lit: false };
  // Chạy sau bossModel.anim: cộng lắc / ngửa / hất mặt vào thân trên, nháy trắng 0,15 s.
  function hook(t, ups, M, lk) {
    const ra = t - rx.at, d = DUR[rx.k] || 0, on = ra >= 0 && ra < d, k = on ? 1 - ra / d : 0, sm = rx.k === 'smirk', angry = lk === 'angry';
    for (const u of ups) {
      u.rotation.z += (rx.k === 'fin' ? 0.32 * Math.sin(Math.min(1, ra / d) * Math.PI) : sm ? 0.1 * k : 0);
      u.position.x += sm ? 0 : Math.sin(ra * 48) * (rx.k === 'tap' ? 0.05 : 0.12) * k;
      u.rotation.y = sm ? 0.28 * Math.sin(ra * 9) * k : 0;
    }
    const fl = on && (rx.k === 'hit' || rx.k === 'fin') && ra < 0.15;
    if (fl) { M.vc.emissive.set('#ffffff'); M.vc.emissiveIntensity = 0.7; rx.lit = true; }
    else if (rx.lit) { rx.lit = false; M.vc.emissive.set(angry ? '#7f1d1d' : '#000000'); if (!angry) M.vc.emissiveIntensity = 1; }
  }
  function react(k) {
    const L = look(); if (L?.model) L.model.fx = hook; else { wob.v += k === 'tap' ? 0.8 : 1.8; return; } // chưa có hình Đại ca: lắc bao
    rx.k = k; rx.at = performance.now() / 1000;
  }
  function pop(text, y, color) {
    const [x, yy] = toScr(bx, y, bz), d = document.createElement('div'); d.className = 'bchip'; d.textContent = text;
    d.style.left = `${x + (Math.random() - 0.5) * 60}px`; d.style.top = `${yy}px`; if (color) d.style.color = color;
    document.body.appendChild(d); setTimeout(() => d.remove(), 1900);
  }
  function onFx(d) {
    if (d.kind === 'miss') { react('smirk'); pop('😏', 5.6, '#fde68a'); return; }
    if (d.n > 0) pop(`−${d.n}`, 4.6);
    react(d.kind === 'finp' ? 'fin' : d.kind === 'good' ? 'tap' : 'hit');
    if (d.kind === 'perfect' && d.combo >= 5) pop('💦', 6.2, '#38bdf8');
  }
  function remote(m, a) {
    const now = performance.now() / 1000; if (a !== m.bossSeen) { m.bossSeen = a; m.bossAt = now; if (a === 'boss:fin') react('fin'); }
    dancePose(m.ch, Date.now());
    if (a === 'boss:fin' && now - m.bossAt < 1.4) { const c = m.ch; c.armL.sh.rotation.set(-2.75, 0, 0.5); c.armR.sh.rotation.set(-2.75, 0, -0.5); c.armL.el.rotation.x = 0; c.armR.el.rotation.x = 0; }
    return true;
  }
  return { onFx, remote, react };
}
