// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Nhạc nền tự sinh bằng Web Audio — không cần file nhạc. Mỗi bài là một cấu hình: nhịp, vòng hợp âm, thang âm giai điệu, âm sắc.
// Bắt đầu từ cao độ MIDI; hz() đổi sang tần số.
import { music as gameMusic } from './sfx.js';
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export const TRACKS = [
  { id: 'lofi', name: 'Lo-fi chill', mood: 'Thư giãn, buổi chiều', bpm: 72, chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]], scale: [72, 74, 76, 79, 81, 84], pad: 'triangle', lead: 'sine', cutoff: 1600, crackle: 0.05, hat: 0.04, leadRate: 0.45 },
  { id: 'rain', name: 'Rainy night', mood: 'Trầm, đêm mưa', bpm: 62, chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]], scale: [69, 72, 74, 76, 79, 81], pad: 'sine', lead: 'triangle', cutoff: 1200, crackle: 0.09, hat: 0.02, leadRate: 0.3 },
  { id: 'jazz', name: 'Jazz hop', mood: 'Nhịp nhàng, có swing', bpm: 86, chords: [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [57, 61, 64, 67]], scale: [72, 74, 75, 77, 79, 81, 82, 84], pad: 'triangle', lead: 'sine', cutoff: 2200, crackle: 0.04, hat: 0.06, leadRate: 0.6, swing: 0.14 },
  { id: 'bossa', name: 'Summer bossa', mood: 'Tươi, nắng', bpm: 98, chords: [[48, 52, 55, 59], [57, 60, 64, 67], [50, 53, 57, 60], [55, 59, 62, 65]], scale: [72, 74, 76, 77, 79, 81, 83, 84], pad: 'triangle', lead: 'sine', cutoff: 2600, crackle: 0.02, hat: 0.05, leadRate: 0.55, bossa: true },
  { id: 'synth', name: 'Synthwave', mood: 'Neon, chạy đêm', bpm: 104, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], scale: [69, 72, 74, 76, 79, 81], pad: 'sawtooth', lead: 'square', cutoff: 1800, crackle: 0, hat: 0.07, leadRate: 0.7, arp: true },
];

export function createLofi() {
  let ctx = null, master = null, tone = null, crackleGain = null, timer = null;
  let nextBeat = 0, beatIndex = 0, playing = false, track = TRACKS[0];

  function setup() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    master.connect(tone).connect(ctx.destination);
    // Tiếng rè đĩa than: noise lặp, lọc cao.
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.002 ? 1 : 0.06);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    crackleGain = ctx.createGain();
    src.connect(hp).connect(crackleGain).connect(master);
    src.start();
  }
  function applyTrack() {
    tone.frequency.value = track.cutoff;
    crackleGain.gain.value = track.crackle;
  }

  function note(freq, t, dur, { type = 'triangle', vol = 0.05, attack = 0.04 } = {}) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = (Math.random() - 0.5) * 12;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  function drum(t, kind, vol = 1) {
    if (kind === 'kick') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.35 * vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g).connect(master);
      o.start(t); o.stop(t + 0.3);
      return;
    }
    const len = kind === 'snare' ? 0.18 : 0.05;
    const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = kind === 'snare' ? 'bandpass' : 'highpass';
    f.frequency.value = kind === 'snare' ? 1800 : 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime((kind === 'snare' ? 0.12 : track.hat) * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    src.connect(f).connect(g).connect(master);
    src.start(t);
  }

  // Lên lịch trước ~0.3s để nhịp không bị giật khi tab bận.
  function schedule() {
    const BEAT = 60 / track.bpm;
    while (nextBeat < ctx.currentTime + 0.3) {
      const t = nextBeat;
      const bar = Math.floor(beatIndex / 4) % track.chords.length;
      const beat = beatIndex % 4;
      const chord = track.chords[bar];
      const swing = beat % 2 ? BEAT * (track.swing ?? 0.08) : 0;
      const padVol = track.pad === 'sawtooth' ? 0.02 : 0.035;
      if (beat === 0) for (const n of chord) note(hz(n), t + Math.random() * 0.03, BEAT * 3.8, { type: track.pad, vol: padVol, attack: 0.1 });
      // Bass
      if (track.bossa) { note(hz(chord[0] - 12), t, BEAT * 0.9, { type: 'sine', vol: 0.11 }); if (beat % 2) note(hz(chord[2] - 12), t + BEAT / 2, BEAT * 0.6, { type: 'sine', vol: 0.08 }); }
      else if (beat === 0 || beat === 2) note(hz(chord[0] - 12), t, BEAT * 1.6, { type: 'sine', vol: beat ? 0.09 : 0.12 });
      // Trống
      if (beat === 0 || (beat === 2 && (track.bossa || Math.random() < 0.4))) drum(t, 'kick');
      if (beat === 1 || beat === 3) drum(t + swing, 'snare', track.bossa ? 0.5 : 1);
      drum(t + swing, 'hat');
      drum(t + BEAT / 2 + BEAT * 0.08, 'hat', 0.7);
      // Giai điệu / arpeggio
      if (track.arp) {
        for (let k = 0; k < 4; k++) note(hz(chord[k % chord.length] + 12), t + (k * BEAT) / 4, BEAT * 0.3, { type: track.lead, vol: 0.025, attack: 0.01 });
      } else if (Math.random() < track.leadRate) {
        note(hz(track.scale[(Math.random() * track.scale.length) | 0]), t + swing, BEAT * 1.4, { type: track.lead, vol: 0.045 });
      }
      nextBeat += BEAT;
      beatIndex++;
    }
  }

  function start() {
    gameMusic.stop(); // một kênh nhạc: máy hát bật thì nhạc game (Splendor, võ đài) dừng
    if (!ctx) setup();
    applyTrack();
    ctx.resume();
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0.8, now + 1.2);
    nextBeat = now + 0.1;
    beatIndex = 0;
    clearInterval(timer);
    timer = setInterval(schedule, 100);
    playing = true;
  }
  function stop() {
    if (!ctx) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + 0.8);
    clearInterval(timer);
    playing = false;
  }

  // Nhạc game (Splendor, võ đài) bắt đầu thì máy hát dừng (không tự bật lại khi game xong); onStop để giao diện vẽ lại nút.
  let onStop = null;
  gameMusic.onStart(() => { if (playing) { stop(); onStop?.(); } });

  return {
    set onStop(fn) { onStop = fn; },
    get playing() { return playing; },
    get track() { return track; },
    tracks: TRACKS,
    play(id) { track = TRACKS.find((t) => t.id === id) || track; start(); },
    stop,
    toggle() { if (playing) stop(); else start(); return playing; },
  };
}
