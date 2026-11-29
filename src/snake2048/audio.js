// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Âm thanh Rắn 2048 tự tổng hợp bằng Web Audio (không file): "pop" theo giá trị khối, hợp âm gộp đi lên, gió khi tăng tốc, "chát" cắt đầu,
// tiếng trầm rơi khi chết; nhạc nền electro nhẹ 110 bpm Fa trưởng. Đang dùng AudioContext riêng của game (một cái cho cả phiên);
// khi gắn vào main.js sẽ chuyển sang bộ chung (kit.ctx, music.addTrack('snake2048', track)): `track` đã đúng dạng { bar, schedule(t, n, level, bus) }.
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const BPM = 110, BEAT = 60 / BPM, BAR = BEAT * 4, E8 = BEAT / 2;
const PROG = [[41, 0], [38, 1], [46, 2], [36, 3]]; // F · Dm · Bb · C (bass MIDI); chỉ số 2: hợp âm
const CHORD = [[65, 69, 72], [62, 65, 69], [70, 74, 77], [67, 72, 76]]; // F A C · D F A · Bb D F · G C E
let noiseBuf = null;
const noise = (ctx) => {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
};
function syn(ctx, type, f, t, dur, vol, dest, { cutoff = 4000, attack = 0.006, release = 0.06, to = null, detune = 0 } = {}) {
  const o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); o.detune.value = detune;
  fl.type = 'lowpass'; fl.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setValueAtTime(vol, t + Math.max(attack, dur - release)); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(fl).connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
function hiss(ctx, t, dur, vol, dest, { type = 'highpass', f = 6000, q = 0.7 } = {}) {
  const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise(ctx); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
// Một ô nhịp nhạc: bass móc 8 nốt, hợp âm gảy ở phách 1 / 2,5, kick nhẹ + hat; ô lẻ thêm arp.
export function scheduleBar(t, n, level, bus, ctx) {
  const [root, ci] = PROG[n % PROG.length], ch = CHORD[ci];
  for (let e = 0; e < 8; e++) syn(ctx, 'triangle', hz(root + (e % 4 === 2 ? 12 : 0)), t + e * E8, E8 * 0.85, 0.1, bus, { cutoff: 700, attack: 0.004 });
  for (const [b, d] of [[0, 1.6], [2.5, 1]]) for (const m of ch) syn(ctx, 'sine', hz(m), t + b * BEAT, d * BEAT, 0.035, bus, { cutoff: 2400, attack: 0.02, release: 0.1 });
  for (let b = 0; b < 4; b++) { if (b % 2 === 0) syn(ctx, 'sine', 130, t + b * BEAT, 0.18, 0.28, bus, { to: 45, attack: 0.002, release: 0.12, cutoff: 600 }); hiss(ctx, t + b * BEAT + E8, 0.04, 0.05, bus, { f: 7500 }); }
  if (n % 2) for (let k = 0; k < 8; k++) syn(ctx, 'square', hz(ch[k % 3] + 12), t + k * E8, E8 * 0.5, 0.012, bus, { cutoff: 2800, attack: 0.004, release: 0.04 });
}
// Trên đường nhạc chung của sfx.js (bus mức 0,5) bài này qua một nút hạ âm cho RMS ≈ −31 dBFS; AudioContext riêng thì giữ nguyên (đã đo).
const MUSIC_MIX = 1.85;
const mixOf = (bus) => bus.__mix || (bus.__mix = (() => { const g = bus.context.createGain(); g.gain.value = bus.__standalone ? 1 : MUSIC_MIX; g.connect(bus); return g; })());
export const track = { bar: BAR, schedule: (t, n, level, bus) => scheduleBar(t, n, level, mixOf(bus), bus.context) };

// host = { kit, music, sfx } của src/sfx.js khi chạy trong văn phòng (dùng chung AudioContext, loa, nút bật tắt, một kênh nhạc); không có thì tự tạo AudioContext (trang thử)
export function createAudio(host = null) {
  let ctx = null, master = null, musicBus = null, sfxBus = null, wind = null, timer = null, nextBar = 0, barNo = 0, musicOn = true, sfxOn = true;
  const sfxEnabled = () => (host ? host.sfx.on : sfxOn);
  const MUSIC_GAIN = 0.46; // đo RMS −36,7 dBFS ở 0,17, −33,9 ở 0,33 → 0,46 ≈ −31 dBFS như nhạc võ đài
  function ensure() {
    if (ctx) return ctx;
    if (host) {
      ctx = host.kit.audio(); if (!ctx) return null;
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(host.kit.master);
      musicBus = ctx.createGain(); musicBus.gain.value = 0; // (không dùng: nhạc đi qua music.start của sfx.js)
    } else {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp).connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master); musicBus.__standalone = true;
    }
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    return ctx;
  }
  function pump() {
    if (!ctx || ctx.state !== 'running') return;
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
    while (nextBar < ctx.currentTime + 1.5) { track.schedule(nextBar, barNo++, 1, musicBus); nextBar += BAR; }
  }
  const api = {
    wake() { if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    startMusic() { if (host) { if (!ensure() || !host.music.enabled) return; if (!host.__s48Track) { host.music.addTrack('snake2048', track); host.__s48Track = true; } host.music.start('snake2048'); return; } if (!musicOn || !ensure() || timer) return; const t = ctx.currentTime; musicBus.gain.cancelScheduledValues(t); musicBus.gain.setValueAtTime(0.0001, t); musicBus.gain.linearRampToValueAtTime(MUSIC_GAIN, t + 1.5); nextBar = 0; barNo = 0; timer = setInterval(pump, 250); pump(); },
    stopMusic() { if (host) { host.music.stop('snake2048'); return; } clearInterval(timer); timer = null; if (ctx && musicBus) { const t = ctx.currentTime; musicBus.gain.cancelScheduledValues(t); musicBus.gain.setValueAtTime(musicBus.gain.value, t); musicBus.gain.linearRampToValueAtTime(0.0001, t + 0.5); } },
    // Gió khi tăng tốc: bật / tắt mềm theo `on`.
    wind(on) {
      if (!ensure()) return;
      if (!wind) { const g = ctx.createGain(), f = ctx.createBiquadFilter(), s = ctx.createBufferSource(); g.gain.value = 0; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.6; s.buffer = noise(ctx); s.loop = true; s.connect(f).connect(g).connect(sfxBus); s.start(); wind = { g, f, s }; }
      wind.g.gain.setTargetAtTime(on && sfxEnabled() ? 0.06 : 0, ctx.currentTime, 0.08);
    },
    stopWind() { if (wind) { try { wind.s.stop(); wind.s.disconnect(); wind.g.disconnect(); wind.f.disconnect(); } catch { /* đã dừng */ } wind = null; } },
    play(name, a = 1) {
      if (!sfxEnabled() || !ensure() || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (name === 'pop') syn(ctx, 'sine', 300 * (1 + Math.min(1.6, a * 0.12)), t, 0.09, 0.22, sfxBus, { to: 200 * (1 + Math.min(1.6, a * 0.12)), attack: 0.002, release: 0.05 }); // a = log2(giá trị)
      else if (name === 'merge') { const base = 392 * 2 ** (Math.min(a, 11) / 12 * 1.2); [1, 1.25, 1.5, 2].forEach((r, i) => syn(ctx, 'triangle', base * r, t + i * 0.055, 0.22, 0.13, sfxBus, { attack: 0.003 })); }
      else if (name === 'cut') { hiss(ctx, t, 0.12, 0.45, sfxBus, { type: 'bandpass', f: 2200, q: 1 }); syn(ctx, 'square', 180, t, 0.16, 0.18, sfxBus, { to: 70, attack: 0.002 }); }
      else if (name === 'die') { syn(ctx, 'sawtooth', 320, t, 0.8, 0.22, sfxBus, { to: 55, attack: 0.004, cutoff: 1200, release: 0.4 }); hiss(ctx, t, 0.4, 0.2, sfxBus, { type: 'lowpass', f: 800 }); }
      else if (name === 'win') [523, 659, 784, 1047, 1319].forEach((f, i) => syn(ctx, 'triangle', f, t + i * 0.09, 0.45, 0.16, sfxBus));
      else if (name === 'click') syn(ctx, 'triangle', 660, t, 0.07, 0.1, sfxBus, { attack: 0.003 });
      else if (name === 'lock') syn(ctx, 'square', 150, t, 0.06, 0.06, sfxBus, { attack: 0.002 });
    },
    setMusic(on) { musicOn = on; if (!on) api.stopMusic(); else if (ctx && !timer) api.startMusic(); return musicOn; },
    setSfx(on) { sfxOn = on; return sfxOn; },
    suspend() { api.stopWind(); api.stopMusic(); if (!host) setTimeout(() => { if (!timer && !wind && ctx?.state === 'running') ctx.suspend().catch(() => {}); }, 900); }, // AudioContext chung không bao giờ bị tạm ngừng ở đây
    get ctx() { return ctx; }, get musicBus() { return musicBus; },
  };
  return api;
}
