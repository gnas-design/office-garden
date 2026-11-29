// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🥣 Âm bát xướng bằng WebAudio (thiết kế sound-bath): mỗi hài = 2 OscillatorNode sine lệch `beat` Hz (ngân phách) + 1 GainNode bao âm.
// Đường tín hiệu: giọng → bus của tiếng → master (0,25 × mức fade) → DynamicsCompressor nhẹ → loa chung kit.master (theo nút 🔊 chung).
// Chỉ tạo node khi đang trong buổi VÀ 🔊 bật (on() true); ngoài buổi không có node nào. stopAll() huỷ mọi oscillator, ngắt master.
// ctxOf(): trả AudioContext (dùng chung src/sfx.js), out(): node đích (kit.master). Không tải file.
import { voices, tail } from './bat.js';

export const MASTER = 0.25, MAX_TIENG = 5, CAT_TAU = 0.1, CAT_STOP = 0.8; // CAT_*: cắt tiếng cũ nhất khi gõ quá 5 tiếng (hằng số thời gian fade / giờ dừng oscillator)
export function createAm({ ctxOf, out, on, weak = false, a4 = () => 440, gain = MASTER }) { // gain: mức master (Thầy xem dùng 0,12: nhạc bát rất nhỏ)
  let master = null, comp = null, fade = 0; const live = []; // live: tiếng còn vang { bus, osc[], end }
  let nOsc = 0; // số oscillator đang sống (để kiểm: ngoài buổi / 🔊 tắt = 0)
  const graph = () => { const c = ctxOf(); if (!c) return null;
    if (!master) { master = c.createGain(); master.gain.value = 0; comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.4;
      master.connect(comp).connect(out()); }
    return c; };
  // Đưa master về mức gain × k trong `s` giây (k = 1 vào, 0 ra)
  function level(k, s) { const c = graph(); if (!c) return; fade = k; const g = master.gain, now = c.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(gain * k, now + Math.max(0.02, s)); }
  const kill = (L, after = 0) => { for (const o of L.osc) { try { o.stop(after); } catch { /* đã dừng */ } } };
  // Một tiếng: bát b, cách 'go' | 'xoa', lực vel, keo (giây giữ khi xoa vành). Trả số oscillator đã tạo (0 nếu 🔊 tắt / ngoài buổi).
  function strike(b, cach = 'go', vel = 1, keo = 0) {
    if (!on()) return 0;
    const c = graph(); if (!c || !(vel > 0)) return 0;
    if (fade <= 0) level(1, 2);
    const now = c.currentTime, vs = voices(b, cach, vel, a4(), weak), hold = cach === 'xoa' ? Math.max(0, keo - vs[0].a) : 0, end = now + tail(vs, hold) + 0.1;
    while (live.length >= MAX_TIENG) { const L = live.shift(), g = L.bus.gain; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.setTargetAtTime(0, now, CAT_TAU); kill(L, now + CAT_STOP); } // tiếng cũ quá 5: fade-out τ 0,1 s rồi mới dừng oscillator lúc 0,8 s (còn e^-8 ≈ -69 dB: không còn click; trước đây dừng lúc 0,3 s còn -32 dB)
    const bus = c.createGain(); bus.gain.value = 1; bus.connect(master); const L = { bus, osc: [], end }; live.push(L);
    for (const v of vs) { const g = c.createGain(), pk = v.g * 0.5; // 2 sine cộng nhau: mỗi cái nửa biên độ
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(pk, now + v.a);
      if (hold) g.gain.setValueAtTime(pk, now + v.a + hold);
      g.gain.setTargetAtTime(0.0001, now + v.a + hold, v.t / 6.9); g.connect(bus);
      for (const f of [v.f, v.f + v.beat]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g); o.start(now); o.stop(end); nOsc++;
        o.onended = () => { nOsc--; try { o.disconnect(); } catch { /* đã ngắt */ } const i = L.osc.indexOf(o); if (i >= 0) L.osc.splice(i, 1); if (!L.osc.length) { try { bus.disconnect(); } catch { /* đã ngắt */ } const j = live.indexOf(L); if (j >= 0) live.splice(j, 1); } };
        L.osc.push(o); } }
    return L.osc.length;
  }
  // Tắt dần s giây rồi huỷ hết (ra buổi: 3 s; 🔊 tắt / tab ẩn: 0,3 s). Trả Promise khi xong.
  function fadeOut(s = 3) {
    return new Promise((res) => { const c = master && ctxOf(); if (!c) { stopAll(); res(); return; } level(0, s); setTimeout(() => { if (fade === 0) stopAll(); res(); }, s * 1000 + 60); });
  }
  function stopAll() {
    for (const L of live.splice(0)) { kill(L); try { L.bus.disconnect(); } catch { /* đã ngắt */ } }
    if (master) { try { master.disconnect(); comp.disconnect(); } catch { /* đã ngắt */ } master = comp = null; }
    fade = 0;
  }
  return { strike, fadeIn: (s = 2) => level(1, s), fadeOut, stopAll, get osc() { return nOsc; }, get tieng() { return live.length; }, get fade() { return fade; }, get hasGraph() { return !!master; } };
}
