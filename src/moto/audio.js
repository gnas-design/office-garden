// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Âm thanh "Đua xe" tự tổng hợp bằng Web Audio (không file âm thanh): tiếng máy theo vòng tua, gió, ngã xe, nhạc nền rock điện tử.
// Đang dùng AudioContext riêng của game (một cái cho cả phiên, tạm ngừng khi rời game). Khi gắn vào main.js sẽ chuyển sang
// bộ chung (kit.ctx / kit.master / music.addTrack('moto', track)) — `track` bên dưới đã đúng dạng { bar, schedule(t, n, level, bus) }.
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const BPM = 140, BEAT = 60 / BPM, BAR = BEAT * 4, E8 = BEAT / 2;
const PROG = [[40, 47], [36, 43], [38, 45], [35, 42]]; // Em · C · D · B: [bass, quãng 5] (MIDI)
let noiseBuf = null;

function noise(ctx) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function syn(ctx, type, f, t, dur, vol, dest, { cutoff = 3000, attack = 0.005, release = 0.05, detune = 0, to = null } = {}) {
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
const kick = (ctx, t, v, dest) => syn(ctx, 'sine', 140, t, 0.22, v, dest, { to: 42, attack: 0.002, release: 0.15, cutoff: 600 });
const snare = (ctx, t, v, dest) => { hiss(ctx, t, 0.16, v, dest, { type: 'bandpass', f: 1900, q: 0.8 }); syn(ctx, 'triangle', 210, t, 0.1, v * 0.5, dest, { to: 140, attack: 0.002 }); };
const hat = (ctx, t, v, dest) => hiss(ctx, t, 0.04, v, dest, { f: 7500 });

// Một ô nhịp nhạc: bass móc 8 nốt (nhảy quãng tám), power chord ở phách 1 / 2,5 / 3,5, trống rock 4/4; ô 8–16 thêm giai điệu ngũ cung Mi.
const LEAD = [64, 67, 69, 71, 74, 71, 69, 67]; // E4 G4 A4 B4 D5 …
export function scheduleBar(t, n, level, bus, ctx) {
  const [root, fifth] = PROG[n % PROG.length];
  for (let e = 0; e < 8; e++) syn(ctx, 'sawtooth', hz(root + (e % 4 === 3 ? 12 : 0)), t + e * E8, E8 * 0.9, 0.11, bus, { cutoff: 520, attack: 0.004, release: 0.04 });
  for (const [b, d] of [[0, 1.4], [2.5, 0.9], [3.5, 0.5]]) for (const m of [root + 12, fifth + 12, root + 24]) syn(ctx, 'sawtooth', hz(m), t + b * BEAT, d * BEAT, 0.05, bus, { cutoff: 1800, detune: m % 2 ? 6 : -6, attack: 0.006, release: 0.06 });
  for (let b = 0; b < 4; b++) { if (b % 2 === 0) kick(ctx, t + b * BEAT, 0.5, bus); else snare(ctx, t + b * BEAT, 0.28, bus); hat(ctx, t + b * BEAT, 0.09, bus); hat(ctx, t + b * BEAT + E8, 0.06, bus); }
  if (n % 4 === 3) { kick(ctx, t + 3.75 * BEAT, 0.4, bus); kick(ctx, t + 2.5 * BEAT, 0.4, bus); }
  if (n % 8 >= 4 || level > 1) for (let e = 0; e < 8; e += 1 + (n % 2)) syn(ctx, 'square', hz(LEAD[(e + n) % 8] + (n % 4 === 3 ? 0 : 0)), t + e * E8, E8 * 0.8, 0.028, bus, { cutoff: 2600, attack: 0.008, release: 0.05, detune: 5 });
}
// Trên đường nhạc chung của sfx.js (bus mức 0,5) bài này qua một nút hạ âm để RMS ≈ −31 dBFS như nhạc võ đài; AudioContext riêng thì giữ nguyên (đã đo).
const MUSIC_MIX = 0.42;
const mixOf = (bus) => bus.__mix || (bus.__mix = (() => { const g = bus.context.createGain(); g.gain.value = bus.__standalone ? 1 : MUSIC_MIX; g.connect(bus); return g; })());
export const track = { bar: BAR, schedule: (t, n, level, bus) => scheduleBar(t, n, level, mixOf(bus), bus.context) };

// host = { kit, music, sfx } của src/sfx.js khi chạy trong văn phòng (dùng chung AudioContext, loa, nút bật tắt, một kênh nhạc); không có thì tự tạo AudioContext (trang thử)
export function createMotoAudio(host = null) {
  let ctx = null, master = null, musicBus = null, sfxBus = null;
  let eng = null, wind = null, timer = null, nextBar = 0, barNo = 0, musicOn = true, sfxOn = true;
  const sfxEnabled = () => (host ? host.sfx.on : sfxOn);
  const MUSIC_GAIN = 0.18; // đo RMS −22,1 dBFS ở 0,5 → 0,18 ≈ −31 dBFS như nhạc võ đài

  function ensure() {
    if (ctx) return ctx;
    if (host) {
      ctx = host.kit.audio();
      if (!ctx) return null;
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(host.kit.master);
      musicBus = ctx.createGain(); musicBus.gain.value = 0; // (không dùng: nhạc đi qua music.start của sfx.js)
    } else {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp).connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master); musicBus.__standalone = true;
    }
    sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
    return ctx;
  }
  function startEngine() {
    if (eng || !ensure()) return;
    const g = ctx.createGain(); g.gain.value = 0;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 700;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; lfo.frequency.value = 22; lg.gain.value = 7;
    lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency); // rung bố máy
    const m2 = ctx.createGain(); m2.gain.value = 0.55;
    o1.connect(fl); o2.connect(m2).connect(fl); fl.connect(g).connect(sfxBus);
    o1.start(); o2.start(); lfo.start();
    eng = { g, fl, o1, o2, lfo, nodes: [g, fl, o1, o2, lfo, lg, m2] };
    const wg = ctx.createGain(); wg.gain.value = 0;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 1200; wf.Q.value = 0.5;
    const ws = ctx.createBufferSource(); ws.buffer = noise(ctx); ws.loop = true;
    ws.connect(wf).connect(wg).connect(sfxBus); ws.start();
    wind = { g: wg, f: wf, s: ws, nodes: [wg, wf, ws] };
  }
  function stopEngine() {
    for (const x of [eng, wind]) if (x) { for (const n of x.nodes) { try { n.stop?.(); } catch { /* đã dừng */ } try { n.disconnect(); } catch { /* đã ngắt */ } } }
    eng = wind = null;
  }
  function pump() {
    if (!ctx || ctx.state !== 'running') return;
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
    while (nextBar < ctx.currentTime + 1.5) { track.schedule(nextBar, barNo++, 1, musicBus); nextBar += BAR; }
  }
  return {
    // Gọi sau thao tác của người dùng (bấm / gõ phím) để trình duyệt cho phát.
    wake() { if (!ensure()) return; if (ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    startMusic() {
      if (host) { if (!ensure() || !host.music.enabled) return; if (!host.__motoTrack) { host.music.addTrack('moto', track); host.__motoTrack = true; } host.music.start('moto'); return; }
      if (!musicOn || !ensure() || timer) return;
      musicBus.gain.cancelScheduledValues(ctx.currentTime); musicBus.gain.setValueAtTime(0.0001, ctx.currentTime); musicBus.gain.linearRampToValueAtTime(MUSIC_GAIN, ctx.currentTime + 1.5);
      nextBar = 0; barNo = 0; timer = setInterval(pump, 250); pump();
    },
    stopMusic() {
      if (host) { host.music.stop('moto'); return; }
      clearInterval(timer); timer = null;
      if (ctx && musicBus) { const t = ctx.currentTime; musicBus.gain.cancelScheduledValues(t); musicBus.gain.setValueAtTime(musicBus.gain.value, t); musicBus.gain.linearRampToValueAtTime(0.0001, t + 0.5); }
    },
    startEngine, stopEngine,
    // Cập nhật tiếng máy / gió mỗi khung: sp = tốc độ 0..1, throttle = đang ga, fall = đang ngã.
    engine(sp, throttle, fall, skid = 0) {
      if (!eng || !ctx) return;
      const t = ctx.currentTime, gear = Math.min(4, Math.floor(sp * 5)), inGear = sp * 5 - gear;
      const rpm = (0.18 + 0.82 * Math.min(1, inGear * 0.92 + (throttle ? 0.08 : 0))) * (fall ? 0.4 : 1); // mỗi số tăng vòng tua rồi tụt khi sang số
      const f = 55 + rpm * 150 + gear * 14;
      eng.o1.frequency.setTargetAtTime(f, t, 0.05); eng.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
      eng.fl.frequency.setTargetAtTime(500 + rpm * 1700, t, 0.08);
      eng.g.gain.setTargetAtTime(sfxEnabled() ? (fall ? 0.005 : 0.018 + 0.025 * rpm + (throttle ? 0.01 : 0)) : 0, t, 0.06);
      wind.g.gain.setTargetAtTime(sfxEnabled() ? sp * sp * 0.045 + skid * 0.05 : 0, t, 0.1); wind.f.frequency.setTargetAtTime(500 + sp * 2200 + skid * 1500, t, 0.1); // skid: bánh rít khi văng ra / ra mép
    },
    play(name, a = 1) {
      if (!sfxEnabled() || !ensure() || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (name === 'beep') syn(ctx, 'square', 440, t, 0.18, 0.12, sfxBus, { attack: 0.004 });
      else if (name === 'go') { syn(ctx, 'square', 880, t, 0.5, 0.14, sfxBus, { attack: 0.004 }); syn(ctx, 'sawtooth', 440, t, 0.5, 0.06, sfxBus); }
      else if (name === 'fall') { hiss(ctx, t, 0.5, 0.5 * a, sfxBus, { type: 'lowpass', f: 1800 }); syn(ctx, 'sine', 110, t, 0.4, 0.5 * a, sfxBus, { to: 40, attack: 0.002 }); hiss(ctx, t + 0.05, 1.1, 0.18, sfxBus, { type: 'bandpass', f: 3200, q: 1 }); }
      else if (name === 'bump') { syn(ctx, 'sine', 120, t, 0.18, 0.4, sfxBus, { to: 55, attack: 0.002 }); hiss(ctx, t, 0.1, 0.3, sfxBus, { type: 'lowpass', f: 1200 }); }
      else if (name === 'finish') [523, 659, 784, 1047].forEach((f, i) => syn(ctx, 'square', f, t + i * 0.12, 0.3, 0.11, sfxBus, { attack: 0.004 }));
      else if (name === 'up') [392, 523, 659, 784, 1047].forEach((f, i) => syn(ctx, 'triangle', f, t + i * 0.1, 0.35, 0.16, sfxBus));
      else if (name === 'swing') hiss(ctx, t, 0.16, 0.16 * a, sfxBus, { type: 'bandpass', f: 1500, q: 1.2 });
      else if (name === 'hit') { hiss(ctx, t, 0.08, 0.45 * a, sfxBus, { type: 'lowpass', f: 1600 }); syn(ctx, 'sine', 150, t, 0.16, 0.5 * a, sfxBus, { to: 60, attack: 0.002 }); }
      else if (name === 'kick') { syn(ctx, 'sine', 95, t, 0.22, 0.6 * a, sfxBus, { to: 40, attack: 0.002 }); hiss(ctx, t, 0.1, 0.4 * a, sfxBus, { type: 'lowpass', f: 900 }); hiss(ctx, t + 0.03, 0.25, 0.14, sfxBus, { type: 'bandpass', f: 2600, q: 0.8 }); } // rầm + trượt bánh
      else if (name === 'step') { for (let k = 0; k < 4; k++) hiss(ctx, t + k * 0.11, 0.05, 0.12, sfxBus, { type: 'lowpass', f: 700 }); } // vài bước chạy
      else if (name === 'kickstand') { syn(ctx, 'square', 220, t, 0.05, 0.12, sfxBus, { to: 110, attack: 0.002 }); hiss(ctx, t, 0.06, 0.18, sfxBus, { f: 3000 }); syn(ctx, 'triangle', 140, t + 0.16, 0.08, 0.14, sfxBus, { to: 90, attack: 0.002 }); } // dựng xe: tạch
      else if (name === 'rev') { syn(ctx, 'sawtooth', 70, t, 0.5, 0.16, sfxBus, { to: 260, attack: 0.02, cutoff: 1400, release: 0.2 }); syn(ctx, 'square', 35, t, 0.5, 0.08, sfxBus, { to: 130, attack: 0.02, cutoff: 900, release: 0.2 }); } // rồ ga
      else if (name === 'ko') { syn(ctx, 'sine', 90, t, 0.7, 0.7 * a, sfxBus, { to: 28, attack: 0.002 }); hiss(ctx, t, 0.45, 0.4 * a, sfxBus, { type: 'lowpass', f: 900 }); }
      else if (name === 'click') syn(ctx, 'triangle', 660, t, 0.07, 0.1, sfxBus, { attack: 0.003 });
    },
    setMusic(on) { musicOn = on; if (!on) this.stopMusic(); else if (ctx && !timer) this.startMusic(); return musicOn; },
    setSfx(on) { sfxOn = on; return sfxOn; },
    get ctx() { return ctx; }, get musicBus() { return musicBus; }, get master() { return master; },
    suspend() { this.stopEngine(); this.stopMusic(); if (!host) setTimeout(() => { if (!timer && !eng && ctx?.state === 'running') ctx.suspend().catch(() => {}); }, 900); }, // AudioContext chung không bao giờ bị tạm ngừng ở đây
  };
}
