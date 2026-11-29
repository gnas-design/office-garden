// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎵 Nhạc nền khi 💃 nhảy ở Phòng Karaoke (thiết kế). Tự sinh Web Audio, không file, 0 Convex / relay.
// 6 bài (một bài mỗi điệu, cùng thứ tự DANCES), cùng 137,14 BPM: 1 ô nhịp = 4 phách = 1 750 ms, 1 lượt 14 s = 8 ô. Lưới phách tính từ Date.now()
// như slotAt() (không từ lúc bấm) ⇒ nhạc, người mình và cả sàn flash mob cùng nhịp; bài = slotAt(mốc ô).d nên đổi bài đúng lúc đổi điệu.
// Bù trễ loa (outputLatency) như swimClock. Đi qua kênh nhạc chung (music.addTrack, src/sfx.js): theo 🎵 chung, phát thì nhạc game khác nhường.
// Chỉ phát trên máy người đang nhảy; room.js bật / tắt (không bao giờ khi đang hát: loa lọt mic làm sai điểm).
import { music, kit } from '../sfx.js';
import { slotAt, BEAT_MS } from './dance.js';

const { note, hiss } = kit;
export const BAR_MS = 4 * BEAT_MS, ID = 'kDance', VOL = 0.4, TOL = 30; // VOL = mức nhạc game (0,5) × 0,8; TOL: lệch lưới (ms) còn chấp nhận
const B = BEAT_MS / 1000, E = B / 2, st = (r, s) => r * 2 ** (s / 12);
// prog: nốt gốc mỗi ô (lặp 4); bass / lead / l2 (ô lẻ): 8 móc đơn (nửa cung so với nốt gốc ô, null = nghỉ). kick / clap: phách 0..3.
export const SONGS = [
  { name: 'Tia Lửa', root: 110, prog: [0, 0, -4, -2], kick: [0, 1, 2, 3], clap: [1, 3], hat: 16, bass: [0, 0, 12, 0, 0, 12, 0, 12], bt: 'sawtooth', stab: 1, rise: 1 },
  { name: 'Cầu Bay', root: 130.81, prog: [0, -3, 5, 7], kick: [0, 2], clap: [1, 3], hat: 8, bass: [0, null, 12, 0, null, 12, 0, null], bt: 'triangle',
    lead: [null, 16, null, 19, 24, null, 19, 16], l2: [null, 19, 16, null, 12, 16, null, 19], lt: 'triangle', lv: 0.09 },
  { name: 'Gấu Rung', root: 87.31, prog: [0, 0, 3, -2], kick: [0], snare: [2], hat: 8, bass: [0, 0, 0, 0, 0, 0, 0, 0], bt: 'sawtooth', wob: 1 },
  { name: 'Quan Họ Remix', root: 261.63, prog: [0, 0, -5, -3], kick: [0, 1, 2, 3], clap: [], hat: 8, bass: [-24, null, null, -24, null, null, -17, null], bt: 'triangle',
    lead: [0, 2, 5, null, 7, 5, 2, null], l2: [9, 7, 5, null, 2, 5, 0, null], lt: 'sine', lv: 0.13, glide: 1 },
  { name: 'Kẹo Ngọt', root: 98, prog: [0, 5, -3, -5], kick: [0, 2], clap: [1, 3], dbl: 1, hat: 8, bass: [0, 12, 0, 12, 0, 12, 0, 12], bt: 'triangle',
    lead: [24, 28, 31, 36, 31, 28, 24, null], l2: [28, null, 31, null, 26, null, 24, null], lt: 'square', lv: 0.035 },
  { name: 'Vina Bounce', root: 110, prog: [0, 0, -4, -2], kick: [0, 1, 2, 3], clap: [], hat: 'open', bass: [null, 0, null, 0, null, 0, null, 0], bt: 'square', vina: 1,
    lead: [12, null, 12, 15, null, 12, 10, null], lt: 'sawtooth', lv: 0.04 },
];

// Một ô nhịp của bài s bắt đầu đúng t (giây, đồng hồ AudioContext); i = ô 0..7 trong lượt, ô 7 có trống dồn + "hey!" chuyển điệu.
function bar(s, t, i, bus) {
  const o = { out: bus, t0: t }, r = st(s.root, s.prog[i % 4]), last = i === 7;
  for (let b = 0; b < 4; b++) {
    if (s.kick.includes(b)) note(150, { ...o, at: b * B, dur: 0.16, vol: 0.55, to: 45 });
    if (s.snare?.includes(b)) hiss({ ...o, at: b * B, dur: 0.2, vol: 0.3, f: 1800, q: 0.7 });
    if (s.clap.includes(b) && !(last && b > 1)) for (let k = 0; k <= (s.dbl || 0); k++) hiss({ ...o, at: b * B + k * B / 4, dur: 0.09, vol: 0.18, f: 1500, q: 0.8 });
  }
  if (s.hat === 16) for (let k = 0; k < 16; k++) hiss({ ...o, at: k * B / 4, dur: 0.03, vol: k % 2 ? 0.035 : 0.06, type: 'highpass', f: 7000 });
  else for (let k = 0; k < 4; k++) hiss({ ...o, at: k * B + E, dur: s.hat === 'open' ? 0.14 : 0.03, vol: 0.06, type: 'highpass', f: 7000 });
  let out = bus;
  if (s.wob) { // bass gầm qua lowpass rung theo móc đơn (LFO 1/8)
    const c = kit.ctx, f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6; f.connect(bus); out = f;
    f.frequency.setValueAtTime(1100, t); for (let k = 1; k <= 8; k++) f.frequency.linearRampToValueAtTime(k % 2 ? 220 : 1100, t + k * E);
    setTimeout(() => { try { f.disconnect(); } catch { /* đã ngắt */ } }, (t - c.currentTime + 4 * B + 0.5) * 1000);
  }
  s.bass.forEach((v, k) => { if (v != null) { const f = st(r, v) / 2; note(f, { ...o, out, at: k * E, dur: s.wob ? E : E * 0.8, type: s.bt, vol: s.wob ? 0.22 : s.vina ? 0.1 : 0.3, to: s.vina ? f * 0.6 : null }); } });
  const ld = i % 2 && s.l2 ? s.l2 : s.lead;
  ld?.forEach((v, k) => { if (v != null) { const f = st(r, v); note(f, { ...o, at: k * E, dur: s.glide ? E * 0.95 : E * 0.5, type: s.lt, vol: s.lv, to: s.glide && ld[k + 1] != null ? st(r, ld[k + 1]) : null, attack: s.glide ? 0.04 : 0.01 }); } });
  if (s.stab) for (let k = 1; k < 8; k += 2) for (const v of [12, 15, 19]) note(st(r, v), { ...o, at: k * E, dur: 0.09, type: 'sawtooth', vol: 0.03 });
  if (s.rise && i % 4 === 3) hiss({ ...o, dur: 4 * B, vol: 0.1, type: 'highpass', f: 600, to: 9000, attack: 1.4 });
  if (last) {
    for (let k = 8; k < 16; k++) hiss({ ...o, at: k * B / 4, dur: 0.07, vol: 0.06 + (k - 8) * 0.025, f: 1600 });
    if (s.wob) note(90, { ...o, at: 2 * B, dur: 0.8, type: 'sawtooth', vol: 0.2, to: 50 }); // "gràoo"
    hiss({ ...o, at: 3 * B + E, dur: 0.18, vol: 0.3, f: 1100, q: 2 }); note(420, { ...o, at: 3 * B + E, dur: 0.18, type: 'sawtooth', vol: 0.08, to: 290 }); // "hey!"
  }
}

// Lưới: mốc ms (đồng hồ chung) mà nốt đặt ở t sẽ vang ra loa → ô gần nhất. Lệch ≤ TOL thì phát ô đó (dời cho đúng mốc), không thì chờ tới đầu ô kế.
export function plan(wall) {
  const k = Math.round(wall / BAR_MS), err = wall - k * BAR_MS;
  if (Math.abs(err) > TOL) return { wait: (Math.ceil(wall / BAR_MS) * BAR_MS - wall) / 1000 };
  const s = slotAt(k * BAR_MS);
  return { k, err, d: s.d, i: ((k % 8) + 8) % 8 };
}
export const log = []; // 16 ô gần nhất { at: mốc ms, d, i } (QA local / scripts/check-karaoke-dance-music.mjs)
let fresh = false;
// env (thay được khi kiểm): now() = Date.now(), ctx() = AudioContext, play = bar
export function makeSchedule(env = { now: () => Date.now(), ctx: () => kit.ctx, play: bar }) {
  return (t, n, _l, bus) => {
    const c = env.ctx(), g = bus?.gain;
    if (n === 0) { fresh = true; g?.cancelScheduledValues(c.currentTime); g?.setValueAtTime(0.0001, c.currentTime); } // im tới đầu ô kế (bỏ vào nhỏ dần 2 s mặc định)
    const p = plan(env.now() + (t - c.currentTime + (c.outputLatency || c.baseLatency || 0)) * 1000);
    if (p.wait != null) return p.wait;
    const t0 = t - p.err / 1000;
    if (fresh) { fresh = false; g?.setValueAtTime(0.0001, t0); g?.linearRampToValueAtTime(VOL, t0 + 0.3); }
    env.play(SONGS[p.d], t0, p.i, bus);
    log.push({ at: p.k * BAR_MS, d: p.d, i: p.i }); if (log.length > 16) log.shift();
    return BAR_MS / 1000 - p.err / 1000;
  };
}
music.addTrack(ID, { bar: BAR_MS / 1000, schedule: makeSchedule(), stop: () => 0.1 }); // stop → hằng số tắt dần 0,1 s ⇒ ~im sau 0,5 s

export const songAt = (ms) => SONGS[slotAt(ms).d];
export const playing = () => music.track === ID;
export function start() { music.start(ID); }
export function stop() { music.stop(ID); }
export { music };
