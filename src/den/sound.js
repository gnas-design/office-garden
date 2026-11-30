// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Âm thanh Đảo Đền (thiết kế): tổng hợp Web Audio, không file; theo nút 🔊 hiệu ứng (sfx.on, khoá office-garden-sfx).
// Không còn nền đảo (gió / nước bỏ 04/11); chỉ âm sự kiện: lắc xăm, que, khánh (vái hoá giải, Thầy xem), whoosh thang, bop thẻ.
import { sfx, kit } from '../sfx.js';

const { note, hiss } = kit;
export function createDenSound() {
  const ok = () => sfx.on && !document.hidden && !!kit.audio();
  const S = {
    shake: (dur) => { const n = dur > 1 ? 9 : 4; for (let i = 0; i < n; i++) { const at = (i / n) * dur + Math.random() * 0.05; hiss({ at, dur: 0.035, vol: 0.32, type: 'bandpass', f: 1500 + Math.random() * 700, q: 4, attack: 0.002 }); note(320 + Math.random() * 120, { at, dur: 0.05, type: 'triangle', vol: 0.12 }); } },
    knock: () => { for (let i = 0; i < 2; i++) { const at = i * 0.045 + Math.random() * 0.02; hiss({ at, dur: 0.035, vol: 0.3, type: 'bandpass', f: 1500 + Math.random() * 700, q: 4, attack: 0.002 }); note(320 + Math.random() * 120, { at, dur: 0.05, type: 'triangle', vol: 0.12 }); } }, // một nhịp lắc: cắt từ `shake`, 2 tiếng gõ gỗ
    stick: () => { hiss({ dur: 0.04, vol: 0.3, type: 'bandpass', f: 1200, q: 5, attack: 0.002 }); note(880, { at: 0.08, dur: 1.2, vol: 0.3, attack: 0.005 }); note(1760, { at: 0.08, dur: 0.6, vol: 0.08 }); },
    bell: (k = 1) => { for (const [f, v, d] of [[196, 0.5, 3], [392, 0.16, 2.2], [588, 0.1, 1.6], [784, 0.05, 1.2]]) note(f, { dur: d, vol: v * k, attack: 0.006 }); }, // k: hệ số to nhỏ (lá quý rung chuông 0,5)
    whoosh: () => hiss({ dur: 0.3, vol: 0.14, type: 'bandpass', f: 500, to: 1400, q: 1.2, attack: 0.05 }),
    bop: () => { note(150, { dur: 0.12, vol: 0.22, type: 'sine', attack: 0.004 }); hiss({ dur: 0.05, vol: 0.08, type: 'lowpass', f: 600, attack: 0.002 }); }, // 👣 bàn chân nảy trên thẻ Hôm nay (khu-den 19.2): "bộp" nhỏ, trầm
  };
  const play = (name, ...a) => { if (!ok()) return; try { S[name](...a); } catch { /* AudioContext lỗi: bỏ qua */ } };
  // Nền gió / nước khu đền BỎ HẲN (nghe như gió thổi, khó chịu): không tạo node nhiễu nào. Chỉ còn âm sự kiện.
  return { play };
}
