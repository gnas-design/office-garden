// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Tiếng riêng của tạ / chân (thiết kế gym: sắt "keng" khi đặt tạ về giá, thở "phù" mỗi rep đúng, REP VÀNG.
// Dùng chung cho st/lift.js và st/legs.js (esbuild gộp vào chunk bộ máy rep).
import { sfx, kit } from '../../sfx.js';

const { note, hiss } = kit;
sfx.add({
  gymClang: () => { note(1800, { dur: 0.25, type: 'triangle', vol: 0.18 }); hiss({ dur: 0.06, vol: 0.12, type: 'highpass', f: 4000 }); },
  gymPuff: () => hiss({ dur: 0.22, vol: 0.06, type: 'lowpass', f: 700, to: 300 }),
  gymGolden: () => [784, 988, 1175, 1568].forEach((f, i) => note(f, { at: i * 0.07, dur: 0.2, type: 'triangle', vol: 0.3 })),
});
