// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎵 Nhạc bát rất nhỏ khi ngồi xem thầy (thiết kế thay-xem 9.1.6, chốt 9.2.6): dùng lại bộ âm bát xướng (bat/bat.js + bat/am.js), 1 bản ngẫu nhiên, master 0,12,
// chỉ khi đang ngồi xem; thoát thì tắt dần 2 s rồi huỷ mọi oscillator. Theo nút 🔊 chung (sfx.on) + chip "🎵 nhạc bát nhỏ" riêng (localStorage 'den-thay-nhac' = '0' tắt).
// Tab ẩn: tắt nhanh 0,3 s. Không tải file, 0 mạng.
import { sfx, kit } from '../../sfx.js';
import { BAN, BAT, banPlan, NGHI } from '../bat/bat.js';
import { createAm } from '../bat/am.js';

const KEY = 'den-thay-nhac', GAIN = 0.12;
export const nhacOn = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const setNhac = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ẩn danh */ } };

export function createNhac() {
  let alive = true, want = nhacOn(), iv = 0, t0 = 0, pl = [], next = 0, cur = Math.floor(Math.random() * BAN.length), playing = false;
  const on = () => alive && want && sfx.on && !document.hidden;
  const am = createAm({ ctxOf: () => kit.audio(), out: () => kit.master, on, gain: GAIN });
  const start = () => { pl = banPlan(cur); next = 0; t0 = performance.now() / 1000; playing = true; am.fadeIn(2); };
  const tick = () => {
    if (!on()) { if (playing) { playing = false; am.fadeOut(0.3); } return; }
    if (!playing) start();
    const t = performance.now() / 1000 - t0;
    while (next < pl.length && pl[next].t <= t) { const e = pl[next++]; am.strike(BAT[e.k], e.cach, e.vel, e.keo || 0); }
    if (next >= pl.length && t > pl[pl.length - 1].t + NGHI + 8) { cur = (cur + 1) % BAN.length; start(); } // hết bản: sang bản kế, lặp mãi
  };
  iv = setInterval(tick, 200); tick();
  return {
    get on() { return want; },
    toggle() { want = !want; setNhac(want); if (!want) { playing = false; am.fadeOut(0.3); } tick(); return want; },
    stop() { if (!alive) return; alive = false; clearInterval(iv); am.fadeOut(2); },
    get osc() { return am.osc; },
  };
}
