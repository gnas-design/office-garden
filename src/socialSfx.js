// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Âm thanh ôm / hôn lén / vuốt má (. Tổng hợp Web Audio, theo nút 🔊 chung
// (sfx.on), không động tới nhạc. Một kênh: tiếng của mình (mình làm / mình bị) cắt tiếng đang phát; tiếng người đứng gần bị bỏ
// nếu kênh còn bận và tối đa 1 tiếng / 3 s. Tab ẩn không phát, trừ `force` (lời mời ôm gửi tới mình).
import { sfx, kit } from './sfx.js';

const { note, hiss } = kit;
// Mỗi tiếng: (out, v, arg) → độ dài (s) để biết kênh bận tới khi nào. v = âm lượng (1 trong cuộc, 0,35 người gần).
// Để bảng riêng (không sfx.add) vì cần độ dài trả về và kênh `out`; bật / tắt vẫn theo sfx.on.
const SO = {
  soHugAsk: (out, v) => { note(660, { dur: 0.09, vol: 0.3 * v, out }); note(880, { at: 0.1, dur: 0.14, vol: 0.3 * v, out }); return 0.3; },
  soHugSent: (out, v) => { note(520, { dur: 0.06, vol: 0.15 * v, to: 700, out }); return 0.1; },
  // arg = mốc chạm (0,78 s khi bước sát vào, 0,1 s khi ôm tại chỗ): hợp âm Đô trưởng rải + "bụp" vải.
  soHug: (out, v, at = 0.1) => {
    [523, 659, 784].forEach((f, i) => note(f, { at: at + i * 0.04, dur: 0.9, type: 'triangle', vol: 0.16 * v, attack: 0.08, out }));
    hiss({ at, dur: 0.12, vol: 0.25 * v, type: 'lowpass', f: 400, out });
    return at + 1;
  },
  soSnub: (out, v) => {
    const lp = kit.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 600; lp.connect(out);
    note(311, { dur: 0.22, type: 'sawtooth', vol: 0.14 * v, to: 294, out: lp });
    note(277, { at: 0.24, dur: 0.4, type: 'sawtooth', vol: 0.14 * v, to: 233, out: lp });
    return 0.7;
  },
  // "Chụt" ở đỉnh rướn (0,75 s) + "ting" tim; arg = mình là người bị hôn → thêm tim thình thịch (soKissed).
  soKiss: (out, v, kissed) => {
    hiss({ at: 0.75, dur: 0.035, vol: 0.35 * v, type: 'bandpass', f: 2500, q: 2, attack: 0.002, out });
    note(1200, { at: 0.75, dur: 0.06, vol: 0.2 * v, to: 1800, out });
    note(1568, { at: 1, dur: 0.18, vol: 0.12 * v, out });
    if (kissed) for (const at of [1, 1.18]) note(70, { at, dur: 0.09, vol: 0.35, to: 50, out });
    return 1.3;
  },
  // "Bẹp" lúc tay chạm (0,3 s); arg = mình bị văng → thêm "vèo".
  soPat: (out, v, hit) => {
    hiss({ at: 0.3, dur: 0.05, vol: 0.3 * v, type: 'highpass', f: 1800, attack: 0.002, out });
    if (hit) hiss({ at: 0.3, dur: 0.25, vol: 0.15, f: 900, to: 400, out });
    return 0.6;
  },
};

let chan = null, ends = 0, nearAt = 0;
export function socialSound(name, mine, v = 1, arg, force) {
  if (!sfx.on || (document.hidden && !force) || !kit.audio()) return;
  const c = kit.ctx, now = c.currentTime;
  if (!mine) {
    if (now < ends || Date.now() - nearAt < 3000) return;
    nearAt = Date.now();
  }
  if (chan) { // cắt tiếng cũ: hạ về 0 trong ~50 ms rồi tháo
    const old = chan;
    old.gain.setTargetAtTime(0, now, 0.015);
    setTimeout(() => old.disconnect(), 300);
  }
  chan = c.createGain();
  chan.connect(kit.master);
  try { ends = now + (SO[name]?.(chan, v, arg) || 0); } catch { ends = 0; } // AudioContext lỗi: bỏ qua
}
