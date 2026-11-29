// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Âm thanh võ đài (src/fight.js). Dùng **mẫu âm thanh thật** (sounds/fight/*.m4a, nguồn và giấy phép: sounds/fight/)
// tiếng đấm nhẹ / mạnh và tiếng đỡ (Kenney, CC0), giọng người dẫn trận tiếng Anh và tiếng hô nhân vật nam khi tung Nộ / kỹ năng R
// (VoiceBosch, CC BY-SA 4.0), tiếng hô nhân vật nữ (cicifyre, CC0), nhạc nền đối kháng (Ville Nousiainen, CC0). Mẫu nạp khi vào đài (`loadSamples`); chưa nạp xong / nạp lỗi thì tạm dùng tiếng tổng hợp Web Audio.
// Tiếng Nộ, kỹ năng R theo môn, chuông hiệp, nổ K.O. vẫn tổng hợp. Dùng chung AudioContext / loa / nút bật tắt của src/sfx.js
// (sfx.add, music.addTrack). Tiếng võ đài lệch trái / phải theo vị trí trên đài (pan), một phần vào vang phòng (convolver, xung
// tự sinh 1,9 s) rồi qua bộ nén; đòn mạnh / K.O. hạ nhạc nền.
import { kit, sfx, music } from './sfx.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, +x || 0));
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
let fxBus = null, revIn = null;

function impulse(ctx, sec) { // xung vang: ồn trắng tắt dần, hai kênh lệch nhau
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
  return b;
}
function chain() {
  const ctx = kit.ctx;
  if (fxBus?.context === ctx) return fxBus;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.18;
  comp.connect(kit.master);
  fxBus = ctx.createGain(); fxBus.gain.value = 1.2; fxBus.connect(comp);
  const conv = ctx.createConvolver(); conv.buffer = impulse(ctx, 1.9);
  revIn = ctx.createGain(); revIn.gain.value = 0.8; revIn.connect(conv).connect(comp);
  return fxBus;
}
// Đầu ra cho một tiếng: lệch theo pan (−1 trái … 1 phải), gửi `wet` vào vang; tự ngắt sau `life` giây.
function out(pan = 0, wet = 0.15, life = 2) {
  const ctx = kit.ctx, b = chain(), g = ctx.createGain(), nodes = [g];
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p).connect(b); nodes.push(p); } else g.connect(b);
  if (wet > 0) { const s = ctx.createGain(); s.gain.value = wet; g.connect(s).connect(revIn); nodes.push(s); }
  setTimeout(() => { for (const n of nodes) try { n.disconnect(); } catch { /* đã ngắt */ } }, life * 1000);
  return g;
}
const { note, hiss } = kit;
// Chuông đấm bốc: các hoạ âm lệch (kim loại) tắt dần.
function bell(o, at = 0, f = 740, vol = 0.3) { for (const [m, d, v] of [[1, 1.5, 1], [2.76, 0.9, 0.45], [5.4, 0.5, 0.22], [8.93, 0.3, 0.1]]) note(f * m, { at, dur: d, vol: vol * v, attack: 0.002, out: o }); }

// ---- Mẫu âm thanh thật (sounds/fight/<tên>.m4a) ----
const SAMPLE_DIR = 'sounds/fight/';
const SAMPLE_NAMES = ['v_round1', 'v_round2', 'v_round3', 'v_fight', 'v_ko', 'v_win', 'v_lose', 'music_fight',
  ...[0, 1, 2, 3, 4].flatMap((i) => [`hit_l${i}`, `hit_h${i}`]), 'block0', 'block1', 'block2',
  'm_super0', 'm_super1', 'm_super2', ...[0, 1, 2, 3, 4, 5].map((i) => `m_skill${i}`), 'f_atk0', 'f_atk1', 'f_atk2']; // tiếng hô của nhân vật (nam / nữ)
const MUSIC_SEC = 1092136 / 44100; // độ dài vòng nhạc gốc (mẫu), để lặp khít bỏ qua đệm của bộ mã AAC
const smp = {}; // tên → { b: AudioBuffer, off: giây lặng đầu (đệm AAC) }
let loading = null;
const active = new Set(); // nguồn giọng đang phát / đang hẹn (hush dừng hết)
function lead(b) { const d = b.getChannelData(0), lim = Math.min(d.length, Math.floor(b.sampleRate * 0.12)); for (let i = 0; i < lim; i++) if (Math.abs(d[i]) > 0.003) return i / b.sampleRate; return 0; }
// Nạp mọi mẫu (một lần; gọi lúc vào đài, sau thao tác của người dùng). Lỗi từng file thì bỏ file đó (dùng tiếng tổng hợp).
export function loadSamples() {
  if (loading) return loading;
  if (!sfx.on && !music.enabled) return Promise.resolve(); // tắt cả tiếng lẫn nhạc: không tải (lần vào đài sau bật lại thì tải)
  const ctx = kit.audio(); if (!ctx) return Promise.resolve();
  loading = Promise.all(SAMPLE_NAMES.map((n) => fetch(SAMPLE_DIR + n + '.m4a').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
    .then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej))).then((b) => { smp[n] = { b, off: lead(b) }; }).catch(() => {})))
    .then(() => { if (!Object.keys(smp).length) loading = null; }); // lỗi hết (mất mạng): lần vào đài sau thử lại
  return loading;
}
// Phát một mẫu: ra `o` (đầu ra có pan / vang), âm lượng `vol`, tốc độ `rate`, bắt đầu sau `at` giây; trả về nguồn (hoặc null).
function playSample(name, o, { vol = 1, rate = 1, at = 0 } = {}) {
  const x = smp[name]; if (!x) return null;
  const ctx = kit.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = x.b; src.playbackRate.value = rate; g.gain.value = vol;
  src.connect(g).connect(o); src.start(ctx.currentTime + at, x.off);
  return src;
}
const pickOf = (pre, n) => `${pre}${Math.floor(Math.random() * n)}`;
// Người dẫn trận (giọng thu sẵn): vang hội trường vừa, không chồng câu: câu mới chờ câu đang đọc xong (vd. "Fight" sau "Second
// Round"), câu đang đọc còn > 1 s thì tắt dần 40 ms rồi đọc câu mới.
let voiceEnd = 0;
function voice(name, at = 0) {
  const x = smp[name]; if (!x) return;
  const ctx = kit.ctx, want = ctx.currentTime + at;
  let start = want;
  if (voiceEnd > want && voiceEnd - want < 1) start = voiceEnd + 0.03;
  else for (const v of active) { try { v.g.gain.setTargetAtTime(0.0001, want, 0.012); v.src.stop(want + 0.06); } catch { /* đã dừng */ } }
  const o = out(0, 0.28, 5), src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = x.b; g.gain.value = 1; src.connect(g).connect(o); src.start(start, x.off);
  const v = { src, g }; active.add(v); src.onended = () => active.delete(v);
  voiceEnd = start + x.b.duration - x.off;
  music.duck(0.5, Math.max(0.3, voiceEnd - ctx.currentTime)); // né giọng: nhạc nền hạ một nửa trong lúc người dẫn đọc
}
export const samplesReady = () => Object.keys(smp).length; // số mẫu đã nạp (để kiểm)
// Rời đài: dừng câu đang đọc / đang hẹn.
export function hush() { for (const v of active) try { v.src.stop(); } catch { /* đã dừng */ } active.clear(); voiceEnd = 0; }

// ---- Tiếng đánh. p = độ mạnh 0..1 (dmg / 18), pan = −1 (trái) … 1 (phải) ----
const SOUNDS = {
  // Trúng đòn: p < 0,6 = **đánh nhẹ** (tiếng "bốp" gọn, khô); p ≥ 0,6 = **đánh mạnh** (tiếng "bịch" trầm nặng, có vang, hạ nhạc
  // nền một nhịp). Không có tiếng tone trượt cao độ hay méo (nghe như đồ chơi).
  fHit: (p = 0.4, _b = 0, pan = 0) => {
    p = clamp(p, 0, 1);
    const rate = 0.94 + Math.random() * 0.12; // mỗi cú hơi khác nhau
    if (p < 0.6 && playSample(pickOf('hit_l', 5), out(pan, 0.06), { vol: 0.75 + 0.35 * p, rate })) return; // mẫu đấm vừa (Kenney)
    if (p >= 0.6 && playSample(pickOf('hit_h', 5), out(pan, 0.3, 3), { vol: 1, rate })) { music.duck(0.45, 0.25); return; } // mẫu đấm mạnh
    if (p < 0.6) { // chưa có mẫu: tiếng tổng hợp
      const o = out(pan, 0.05);
      hiss({ dur: 0.045, vol: 0.5 + 0.2 * p, type: 'lowpass', f: 3200, to: 900, attack: 0.001, out: o });
      note(150, { dur: 0.07, vol: 0.45 + 0.2 * p, to: 95, attack: 0.001, out: o });
      return;
    }
    const o = out(pan, 0.3, 3);
    hiss({ dur: 0.03, vol: 0.6, type: 'lowpass', f: 4200, to: 1200, attack: 0.001, out: o });
    note(88, { dur: 0.3, vol: 1.0, to: 42, attack: 0.001, out: o });
    hiss({ at: 0.005, dur: 0.24, vol: 0.45, type: 'lowpass', f: 700, to: 120, attack: 0.002, out: o });
    music.duck(0.45, 0.25);
  },
  // Đỡ được: tiếng "chát" găng / cẳng tay chặn đòn — sắc, cao hơn hẳn đánh nhẹ (tiếng da đập dải 1,8 kHz + va gọn), vang ngắn.
  fBlock: (_p = 0, _b = 0, pan = 0) => {
    const o = out(pan, 0.12);
    if (playSample(pickOf('block', 3), o, { vol: 1.15, rate: 0.95 + Math.random() * 0.1 })) { hiss({ dur: 0.03, vol: 0.4, f: 2300, q: 3, attack: 0.001, out: o }); note(190, { dur: 0.06, vol: 0.35, to: 120, attack: 0.001, out: o }); return; } // mẫu chặn (Kenney) to hơn + tiếng "cạch" ngắn: nghe rõ là đỡ được
    hiss({ dur: 0.035, vol: 0.55, f: 1800, q: 1.8, attack: 0.001, out: o });
    hiss({ dur: 0.06, vol: 0.3, type: 'lowpass', f: 2600, to: 700, attack: 0.001, out: o });
    note(170, { dur: 0.05, vol: 0.3, to: 120, attack: 0.001, out: o });
  },
  // Vỡ thủ: kính vỡ trầm — cú va trầm + chùm mảnh vỡ (ồn dải cao rời rạc, hoạ âm kim loại lệch ngắn) vang dài vừa.
  fGlass: (_p = 0, _b = 0, pan = 0) => {
    const o = out(pan, 0.35, 3);
    note(110, { dur: 0.35, vol: 0.8, to: 48, attack: 0.002, out: o });
    hiss({ dur: 0.12, vol: 0.55, f: 2400, to: 900, q: 0.9, attack: 0.001, out: o });
    for (let i = 0; i < 7; i++) { const at = 0.02 + i * 0.035 + Math.random() * 0.02; hiss({ at, dur: 0.05, vol: 0.32 - i * 0.03, f: 3800 + Math.random() * 2600, q: 5, attack: 0.001, out: o }); note(1800 + Math.random() * 2400, { at, dur: 0.18, vol: 0.06, attack: 0.001, out: o }); }
    music.duck(0.4, 0.3);
  },
  // Dash: tiếng gió lướt ngắn (ồn lọc dải 600 → 1400 Hz phồng lên rồi tắt) + tiếng chân trượt.
  fDash: (_p = 0, _b = 0, pan = 0) => { const o = out(pan, 0.05); hiss({ dur: 0.18, vol: 0.22, f: 600, to: 1400, q: 1.1, attack: 0.06, out: o }); hiss({ dur: 0.08, vol: 0.12, type: 'lowpass', f: 900, attack: 0.002, out: o }); },
  // Nộ (I): gồng sức — luồng gió trầm dâng lên + tiếng trầm phồng dần 0,8 s, rồi bung ra bằng cú nổ nặng.
  fSuper: (_p = 0, female = 0, pan = 0) => {
    const o = out(pan, 0.35, 3);
    playSample(female ? 'f_atk2' : pickOf('m_super', 3), out(pan, 0.25, 3), { vol: 1 }); music.duck(0.35, 0.6); // nhân vật gào lên khi tung Nộ (nữ: tiếng hô nữ), nhạc né
    hiss({ dur: 0.85, vol: 0.3, f: 180, to: 1400, q: 1.2, attack: 0.7, out: o });
    note(45, { dur: 0.85, vol: 0.55, to: 75, attack: 0.65, out: o });
    note(80, { at: 0.8, dur: 0.45, vol: 0.95, to: 35, attack: 0.002, out: o });
    hiss({ at: 0.8, dur: 0.35, vol: 0.5, type: 'lowpass', f: 1200, to: 150, attack: 0.002, out: o });
  },
  // Kỹ năng R, mỗi môn một tiếng riêng (k = thứ tự môn trong STYLES: 0 Kickboxing … 5 Judo). Gió = ồn lọc dải 500–1100 Hz phồng lên.
  fSkill: (k = 0, female = 0, pan = 0) => {
    playSample(female ? `f_atk${(clamp(k, 0, 5) | 0) % 3}` : `m_skill${clamp(k, 0, 5) | 0}`, out(pan, 0.2, 3), { vol: 0.95 }); music.duck(0.35, 0.6); // tiếng hô riêng của môn (nam) / tiếng hô nữ, nhạc né
    const o = out(pan, 0.2, 3), wind = (at, dur, vol, f0 = 500, f1 = 1100) => hiss({ at, dur, vol, f: f0, to: f1, q: 1.1, attack: dur * 0.5, out: o });
    switch (clamp(k, 0, 5) | 0) {
      case 0: wind(0, 0.12, 0.25); wind(0.14, 0.12, 0.25); bell(o, 0.02, 1400, 0.12); break; // Kickboxing: hai cú gió + chuông nhỏ
      case 1: hiss({ dur: 0.09, vol: 0.45, f: 1100, q: 0.8, attack: 0.005, out: o }); note(70, { dur: 0.45, vol: 0.85, to: 40, attack: 0.002, out: o }); hiss({ dur: 0.12, vol: 0.35, type: 'lowpass', f: 800, attack: 0.001, out: o }); break; // Karatedo: bật hơi kiai + taiko
      case 2: wind(0, 0.18, 0.28, 400, 1200); wind(0.16, 0.2, 0.3, 450, 1300); wind(0.34, 0.22, 0.26, 380, 900); break; // Taekwondo: gió xoay 3 vòng
      case 3: for (let i = 0; i < 6; i++) hiss({ at: i * 0.055, dur: 0.03, vol: 0.4 - i * 0.03, f: 1300 + (i % 2) * 300, q: 6, attack: 0.001, out: o }); break; // Vịnh Xuân: mộc nhân "cốc cốc" dồn
      case 4: wind(0, 0.25, 0.3, 350, 1000); note(95, { at: 0.05, dur: 0.4, vol: 0.75, to: 55, attack: 0.002, out: o }); hiss({ at: 0.05, dur: 0.1, vol: 0.3, type: 'lowpass', f: 900, attack: 0.001, out: o }); break; // Vovinam: gió lao + trống trầm
      default: for (let i = 0; i < 3; i++) hiss({ at: i * 0.03, dur: 0.04, vol: 0.38, f: 2100, q: 0.8, attack: 0.002, out: o }); note(130, { at: 0.08, dur: 0.12, vol: 0.4, to: 80, attack: 0.002, out: o }); // Judo: giật vải áo võ
    }
  },
  // ---- Theo pha trận (người dẫn trận: giọng thu sẵn tiếng Anh) ----
  fRound: (n = 1) => { bell(out(0, 0.3, 3)); voice(`v_round${clamp(n, 1, 3) | 0}`, 0.35); }, // "First / Second / Third Round"
  fFight: () => { const o = out(0, 0.3, 3); bell(o); bell(o, 0.2); voice('v_fight'); },
  fTime: () => { const o = out(0, 0.3, 3); bell(o); bell(o, 0.22); bell(o, 0.44); },
  // K.O.: cú đánh mạnh + tiếng nổ trầm dài, nhạc bị bóp nghẹt rồi mở lại; người dẫn "K.O.!".
  fKo: () => {
    SOUNDS.fHit(1);
    const o = out(0, 0.6, 3);
    note(60, { at: 0.02, dur: 1.0, vol: 0.9, to: 28, attack: 0.002, out: o });
    hiss({ at: 0.02, dur: 0.8, vol: 0.35, type: 'lowpass', f: 900, to: 90, attack: 0.002, out: o });
    music.muffle(2.2, 380); music.duck(0.55, 0.7);
    voice('v_ko', 0.2);
  },
  fWin: () => { sfx.play('win'); voice('v_win', 0.3); }, // "Victor"
  fLose: () => { sfx.play('end'); voice('v_lose', 0.3); }, // "Game Over"
};
sfx.add(SOUNDS);
export { SOUNDS as FIGHT_SOUNDS }; // để thử từng tiếng (sfx.play nuốt lỗi)

// ---- Nhạc nền 'fight': synthwave / electro đối kháng, vòng 16 ô nhịp, 132 bpm, La thứ (Am F C G | Am F C E, mỗi hợp âm 1 ô) ----
// Nhạc tổng hợp nên đi theo chất synth (không giả dàn nhạc giao hưởng):
// - trống: kick 4 phách (có tiếng click), snare phách 2 / 4 vang phòng ngắn, hi-hat móc kép có nhấn, open hat giữa phách;
// - bass: móc kép gốc / quãng tám (saw qua lọc tắt dần) + sub-bass sine;
// - pad: hợp âm saw lệch hai bên trái / phải, "nhún" theo kick (sidechain: tụt âm lượng mỗi phách rồi hồi);
// - nửa đầu vòng: arpeggio móc kép (pluck) qua delay; nửa sau (điệp khúc): giai điệu chính dễ nhớ (saw + square lệch, rung nhẹ)
//   qua delay ping-pong 3/16 phách; ô 7 / 15 có tiếng dâng (riser) + snare dồn, ô 0 / 8 chũm chọe.
// Mức 2 (hiệp quyết định, < 15 s, hoặc có bên < 25 % máu): cả vòng có giai điệu, hi-hat 32 nốt cuối ô, arpeggio chồng lên.
const FB = 60 / 132, FBAR = FB * 4, S16 = FB / 4;
const BASS = [33, 29, 36, 31, 33, 29, 36, 28]; // A1 F1 C2 G1 A1 F1 C2 E1
const PAD = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62], [57, 60, 64], [53, 57, 60], [55, 60, 64], [56, 59, 64]]; // Am F C G Am F C E
const HOOK = [ // giai điệu điệp khúc mỗi ô: [phách, MIDI, độ dài phách]
  [[0, 76, 0.5], [0.5, 76, 0.25], [0.75, 79, 0.5], [1.25, 81, 0.75], [2, 79, 0.5], [2.5, 76, 0.5], [3, 74, 0.5], [3.5, 72, 0.5]],
  [[0, 72, 0.75], [0.75, 74, 0.25], [1, 76, 1], [2, 72, 0.5], [2.5, 69, 1.5]],
  [[0, 67, 0.5], [0.5, 72, 0.5], [1, 76, 0.75], [1.75, 74, 0.25], [2, 72, 1], [3, 76, 1]],
  [[0, 74, 1.5], [1.5, 71, 0.5], [2, 74, 0.5], [2.5, 79, 1.5]],
  [[0, 81, 0.75], [0.75, 79, 0.25], [1, 76, 0.5], [1.5, 79, 0.5], [2, 81, 1], [3, 84, 1]],
  [[0, 83, 0.5], [0.5, 81, 0.5], [1, 77, 1], [2, 76, 0.5], [2.5, 72, 1.5]],
  [[0, 72, 0.5], [0.5, 76, 0.5], [1, 79, 0.5], [1.5, 84, 0.5], [2, 83, 0.75], [2.75, 79, 0.25], [3, 76, 1]],
  [[0, 80, 1], [1, 76, 0.5], [1.5, 71, 0.5], [2, 68, 1], [3, 71, 0.5], [3.5, 76, 0.5]],
];
// Các nút dùng chung của một lần phát (gắn vào bus mới mỗi lần music.start): pump (sidechain), delay ping-pong, phòng ngắn cho snare.
function rig(bus, s16 = S16) {
  if (bus.rig) return bus.rig;
  const ctx = kit.ctx;
  const pump = ctx.createGain(); pump.connect(bus);
  const room = ctx.createConvolver(); room.buffer = impulse(ctx, 0.9); const roomIn = ctx.createGain(); roomIn.gain.value = 0.5; roomIn.connect(room).connect(bus);
  const dIn = ctx.createGain(), dl = ctx.createDelay(1), dr = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
  dl.delayTime.value = s16 * 3; dr.delayTime.value = s16 * 3; fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 3200; wet.gain.value = 0.35;
  if (ctx.createStereoPanner) { // ping-pong: trái rồi phải
    const pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner(); pl.pan.value = -0.7; pr.pan.value = 0.7;
    dIn.connect(lp).connect(dl); dl.connect(pl).connect(wet); dl.connect(dr); dr.connect(pr).connect(wet); dr.connect(fb).connect(dl);
  } else { dIn.connect(lp).connect(dl); dl.connect(fb).connect(dl); dl.connect(wet); }
  wet.connect(pump);
  return (bus.rig = { pump, roomIn, dIn });
}
// Một nốt synth: các dao động `type` lệch `detune` (cent) qua lọc thấp (cutoff → to), ADSR đơn giản; ra `dest`, gửi thêm vào `send`.
function syn(type, f, t, dur, vol, dest, { cutoff = 3000, to = null, q = 0.8, attack = 0.005, release = 0.08, detune = [0], pan = 0, vib = 0, send = null, sendVol = 0.4 } = {}) {
  const ctx = kit.ctx, fl = ctx.createBiquadFilter(), g = ctx.createGain(), end = t + dur + release;
  fl.type = 'lowpass'; fl.Q.value = q; fl.frequency.setValueAtTime(cutoff, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + Math.max(0.02, dur));
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.setValueAtTime(vol, t + Math.max(attack, dur)); g.gain.exponentialRampToValueAtTime(0.0001, end);
  fl.connect(g);
  let o = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); o = p; }
  o.connect(dest);
  if (send) { const s = ctx.createGain(); s.gain.value = sendVol; o.connect(s).connect(send); }
  let lg = null;
  if (vib) { const lfo = ctx.createOscillator(); lg = ctx.createGain(); lfo.frequency.value = 5.5; lg.gain.value = vib; lfo.connect(lg); lfo.start(t + 0.12); lfo.stop(end); }
  for (const d of detune) { const v = ctx.createOscillator(); v.type = type; v.frequency.value = f; v.detune.value = d; if (lg) lg.connect(v.detune); v.connect(fl); v.start(t); v.stop(end + 0.02); }
}
function kick(t, bus, pump) {
  const ctx = kit.ctx, o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
  g.gain.setValueAtTime(0.95, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(g).connect(bus); o.start(t); o.stop(t + 0.35);
  hiss({ t0: t, dur: 0.006, vol: 0.25, type: 'highpass', f: 4000, attack: 0.001, out: bus });
  pump.gain.setValueAtTime(0.35, t); pump.gain.linearRampToValueAtTime(1, t + 0.2); // sidechain: pad / bass / delay "nhún" theo kick
}
function snare(t, v, bus, roomIn) {
  hiss({ t0: t, dur: 0.17, vol: v, f: 1900, q: 0.6, attack: 0.001, out: bus });
  hiss({ t0: t, dur: 0.12, vol: v * 0.8, f: 1900, q: 0.6, attack: 0.001, out: roomIn });
  syn('triangle', 190, t, 0.06, v * 0.6, bus, { to: 150, release: 0.04 });
}
const hat = (t, v, open, bus) => hiss({ t0: t, dur: open ? 0.12 : 0.028, vol: v, type: 'highpass', f: 8000, attack: 0.001, out: bus });
const crash = (t, v, bus, roomIn) => { hiss({ t0: t, dur: 1.4, vol: v, type: 'highpass', f: 5200, attack: 0.002, out: bus }); hiss({ t0: t, dur: 0.6, vol: v * 0.6, type: 'highpass', f: 4000, attack: 0.002, out: roomIn }); };
// Âm lượng nhạc võ đài (25/10/2026: giảm 40 %, mẫu 0,75 → 0,45; synth dự phòng qua nút phụ 0,6 cùng tỉ lệ). Mục tiêu mọi bài nhạc
// nền võ đài: RMS ở loa chung ~ −26 dBFS ±2, đỉnh tiếng đấm mạnh cao hơn ≥ 16 dB (đo trong spec).
const FIGHT_GAIN = 0.45, SYN_GAIN = 0.6;
const subBus = (bus, g) => { if (!bus.sub) { bus.sub = kit.ctx.createGain(); bus.sub.gain.value = g; bus.sub.connect(bus); } return bus.sub; };
function scheduleFight(t, n, level, bus0) {
  const m = smp.music_fight, bus = m ? bus0 : subBus(bus0, SYN_GAIN);
  if (m) { // có mẫu nhạc: một nguồn lặp khít (bỏ đệm đầu AAC), chạy tới khi music.stop; không lên lịch ô nhịp nữa (mức 2 không áp dụng)
    const src = kit.ctx.createBufferSource(), g = kit.ctx.createGain();
    src.buffer = m.b; src.loop = true; src.loopStart = m.off; src.loopEnd = Math.min(m.b.duration, m.off + MUSIC_SEC); g.gain.value = FIGHT_GAIN;
    src.connect(g).connect(bus0); src.start(t, m.off); bus0.loopSrc = src;
    return 1e6;
  }
  const { pump, roomIn, dIn } = rig(bus);
  const bar = n % 16, ch = bar % 8, hi = level > 1, chorus = hi || bar >= 8;
  const r = BASS[ch], pad = PAD[ch];
  // Trống.
  for (let b = 0; b < 4; b++) kick(t + b * FB, bus, pump);
  for (const b of [1, 3]) snare(t + b * FB, 0.42, bus, roomIn);
  for (let i = 0; i < 16; i++) { const late = hi && i >= 12; hat(t + i * S16, i % 4 === 2 ? 0.07 : i % 2 ? 0.035 : 0.05, i % 4 === 2 && !late, bus); if (late) hat(t + (i + 0.5) * S16, 0.03, false, bus); }
  if (bar === 0 || bar === 8) crash(t, 0.12, bus, roomIn);
  if (bar === 7 || bar === 15) { // ô cuối nửa vòng: tiếng dâng + snare dồn
    hiss({ t0: t, dur: FBAR, vol: 0.12, f: 400, to: 6000, q: 1.5, attack: FBAR * 0.95, out: pump });
    for (let i = 8; i < 16; i++) snare(t + i * S16, 0.12 + (i - 8) * 0.03, bus, roomIn);
  }
  // Bass móc kép: gốc / quãng tám, saw qua lọc tắt dần + sub sine (vào pump để nhún theo kick).
  for (let i = 0; i < 16; i++) {
    const m = r + 12 + (i % 4 === 2 ? 12 : 0);
    syn('sawtooth', hz(m), t + i * S16, S16 * 0.7, 0.08, pump, { cutoff: 1300, to: 260, q: 2, release: 0.03 });
    if (i % 2 === 0) syn('sine', hz(r + 12), t + i * S16, S16 * 1.6, 0.16, pump, { cutoff: 400, release: 0.03 });
  }
  // Pad: hợp âm saw lệch trái / phải, phồng nhẹ, nhún theo kick.
  for (const m of pad) for (const [d, pan] of [[-14, -0.6], [14, 0.6]]) syn('sawtooth', hz(m), t, FBAR * 0.98, chorus ? 0.022 : 0.016, pump, { cutoff: chorus ? 2600 : 1600, attack: 0.12, release: 0.15, detune: [d], pan });
  // Arpeggio móc kép (nửa đầu, hoặc chồng lên ở mức 2): nốt hợp âm đi lên, pluck qua delay.
  if (!chorus || hi) { const ar = [pad[0] + 12, pad[1] + 12, pad[2] + 12, pad[1] + 12]; for (let i = 0; i < 16; i++) syn('square', hz(ar[i % 4] + (i >= 8 ? 12 : 0)), t + i * S16, S16 * 0.5, hi ? 0.018 : 0.026, pump, { cutoff: 2600, to: 900, release: 0.05, send: dIn, sendVol: 0.5 }); }
  // Giai điệu chính ở điệp khúc (mức 2: cả vòng), saw + square lệch, rung nhẹ, qua delay.
  if (chorus) for (const [b, m, d] of HOOK[ch]) syn('sawtooth', hz(m), t + b * FB, d * FB * 0.92, 0.045, bus, { cutoff: 3600, q: 1, attack: 0.008, release: 0.12, detune: [-8, 8], vib: 7, send: dIn, sendVol: 0.55 });
}
music.addTrack('fight', { bar: FBAR, schedule: scheduleFight, stop: (bus) => { try { bus.loopSrc?.stop(kit.ctx.currentTime + 2.6); } catch { /* đã dừng */ } } }); // chưa có mẫu nhạc: synth tạm (bên trên) cho tới khi mẫu nạp xong

// ---- 3 bài võ đài tự sáng tác (25/10/2026, Web Audio, không file): mỗi hiệp chọn ngẫu nhiên một bài khác bài hiệp trước (fight.js).
// Mỗi bài vòng 16 ô nhịp, có mức 2 (hiệp quyết định / < 15 s / có bên < 25 % máu); âm lượng qua nút phụ để RMS ~ bài 'fight' (−31 dBFS).
const MIX = { taiko: 1.29, rock: 0.57, dnb: 0.98 }; // chỉnh theo số đo (spec): RMS mức 1 ≈ −31 dBFS như bài fight
function taikoHit(t, v, dest, f0 = 95) { note(f0, { t0: t, dur: 0.55, vol: v, to: 42, attack: 0.003, out: dest }); hiss({ t0: t, dur: 0.07, vol: v * 0.35, type: 'lowpass', f: 700, attack: 0.001, out: dest }); }
function pluck(t, m, v, dest, send = null, dur = 0.45) { // đàn tranh: triangle tắt nhanh, luyến lên nửa cung
  const ctx = kit.ctx, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(hz(m - 1), t); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.05);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest); if (send) { const sg = ctx.createGain(); sg.gain.value = 0.45; g.connect(sg).connect(send); }
  o.start(t); o.stop(t + dur + 0.05);
}
function gong(t, v, dest) { for (const [r, a] of [[1, 1], [2.41, 0.5], [3.93, 0.3], [5.4, 0.18]]) note(73 * r, { t0: t, dur: 2.6, vol: v * a, to: 73 * r * 0.985, attack: 0.004, out: dest }); hiss({ t0: t, dur: 0.5, vol: v * 0.25, f: 1500, q: 0.7, attack: 0.002, out: dest }); }
// Trống trận: 112 bpm, Rê thứ ngũ cung (D F G A C). Nền ngân Rê–La, taiko nhịp 3+3+2 (móc đơn), tom gỗ, pluck đàn tranh, sáo ở ô 8–15, chiêng ô 8 / 12.
const TB = 60 / 112, TBAR = TB * 4, T8 = TB / 2;
const PENTA = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79, 81]; // D3 … A5
const FLUTE = [[[0, 8, 3], [3, 9, 3], [6, 8, 2]], [[0, 7, 4], [4, 6, 2], [6, 5, 2]], [[0, 5, 2], [2, 6, 2], [4, 7, 2], [6, 8, 2]], [[0, 9, 6], [6, 8, 2]],
  [[0, 10, 3], [3, 9, 3], [6, 8, 2]], [[0, 9, 2], [2, 8, 2], [4, 7, 4]], [[0, 6, 2], [2, 7, 2], [4, 8, 3], [7, 9, 1]], [[0, 8, 8]]]; // [móc đơn, bậc ngũ cung, độ dài móc đơn]
function scheduleTaiko(t, n, level, bus0) {
  const bus = subBus(bus0, MIX.taiko), { roomIn, dIn } = rig(bus, T8 / 2), bar = n % 16, hi = level > 1;
  for (const m of [38, 45]) syn('triangle', hz(m), t, TBAR * 0.98, 0.05, bus, { cutoff: 700, attack: 0.3, release: 0.3 }); // nền ngân Rê–La
  for (let e = 0; e < 8; e++) { // taiko 3 + 3 + 2 (mức 2: dồn móc đơn), tom gỗ xen
    const main = e === 0 || e === 3 || e === 6;
    if (main || hi) taikoHit(t + e * T8, main ? (e === 0 ? 0.9 : 0.7) : 0.45, bus, main ? 95 : 120);
    if (main) hiss({ t0: t + e * T8, dur: 0.25, vol: 0.12, type: 'lowpass', f: 400, attack: 0.002, out: roomIn });
    else if (!hi && e % 2) note(220, { t0: t + e * T8, dur: 0.09, type: 'triangle', vol: 0.12, to: 160, attack: 0.002, out: bus }); // tom gỗ
  }
  if (bar >= 4) { const run = [0, 2, 1, 3, 2, 4, 3, 5]; for (let e = 0; e < 8; e++) pluck(t + e * T8, PENTA[run[(e + bar) % 8] + 5 + (bar % 4 === 3 ? 2 : 0)], bar >= 8 ? 0.05 : 0.08, bus, dIn); }
  if (bar >= 8 || hi) for (const [e, i, d] of FLUTE[bar % 8]) { // sáo: sine rung + tiếng hơi
    const m = PENTA[i] + (hi ? 12 : 0), tt = t + e * T8;
    syn('sine', hz(m), tt, d * T8 * 0.92, 0.07, bus, { cutoff: 4000, attack: 0.04, release: 0.12, vib: 9, send: roomIn, sendVol: 0.5 });
    hiss({ t0: tt, dur: Math.min(0.25, d * T8), vol: 0.025, f: hz(m) * 2, q: 3, attack: 0.03, out: bus });
  }
  if (bar === 8 || bar === 12) gong(t, 0.16, bus);
  if (bar === 0) crash(t, 0.06, bus, roomIn);
  if (hi && bar % 2 === 0) { hiss({ t0: t, dur: 0.18, vol: 0.22, f: 850, to: 600, q: 5, attack: 0.01, out: bus }); hiss({ t0: t, dur: 0.16, vol: 0.12, f: 1900, to: 1500, q: 6, attack: 0.01, out: bus }); } // tiếng hô "hây!"
}
// vận hành đối kháng: 150 bpm, Mi Phrygian, power chord méo E5–F5–G5–F5 (saw qua waveshaper), palm-mute móc đơn; điệp khúc ô 8–15 lead square + saw.
const RB = 60 / 150, RBAR = RB * 4, R8 = RB / 2, R16 = RB / 4;
const RROOT = [40, 41, 43, 41];
const RLEAD = [[[0, 64, 1], [1, 65, 0.5], [1.5, 67, 0.5], [2, 71, 1.5], [3.5, 69, 0.5]], [[0, 72, 1.5], [1.5, 71, 0.5], [2, 69, 1], [3, 67, 1]],
  [[0, 67, 0.5], [0.5, 69, 0.5], [1, 71, 1], [2, 74, 1], [3, 76, 1]], [[0, 77, 2], [2, 76, 1], [3, 74, 1]]]; // [phách, MIDI, phách]
function distOf(bus) {
  if (bus.dist) return bus.dist;
  const ctx = kit.ctx, ws = ctx.createWaveShaper(), cab = ctx.createBiquadFilter(), g = ctx.createGain(), k = 24, c = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); }
  ws.curve = c; cab.type = 'lowpass'; cab.frequency.value = 3400; g.gain.value = 0.32;
  ws.connect(cab).connect(g).connect(bus);
  return (bus.dist = ws);
}
function scheduleRock(t, n, level, bus0) {
  const bus = subBus(bus0, MIX.rock), { pump, roomIn, dIn } = rig(bus, R16), dist = distOf(pump), bar = n % 16, hi = level > 1, chorus = hi || bar >= 8, r = RROOT[bar % 4];
  for (const b of [0, 2]) kick(t + b * RB, bus, pump);
  if (hi) for (let i = 0; i < 16; i++) if (i % 8) note(140, { t0: t + i * R16, dur: 0.08, vol: 0.35, to: 55, attack: 0.002, out: bus }); // kick đôi móc kép
  for (const b of [1, 3]) snare(t + b * RB, 0.4, bus, roomIn);
  for (let e = 0; e < 8; e++) hiss({ t0: t + e * R8, dur: 0.22, vol: e % 2 ? 0.025 : 0.04, type: 'highpass', f: 6500, attack: 0.001, out: bus }); // ride
  if (bar === 0 || bar === 8) crash(t, 0.1, bus, roomIn);
  if (bar === 15) for (let i = 8; i < 16; i++) snare(t + i * R16, 0.1 + (i - 8) * 0.03, bus, roomIn);
  const chord = (tt, dur, open) => { for (const m of [r, r + 7, r + 12]) syn('sawtooth', hz(m), tt, dur, open ? 0.5 : 0.42, dist, { cutoff: open ? 4000 : 900, release: open ? 0.08 : 0.02, detune: [-6, 6] }); };
  if (chorus) { chord(t, RB * 1.9, true); chord(t + RB * 2, RB * 1.9, true); }
  else for (let e = 0; e < 8; e++) chord(t + e * R8, e === 0 ? R8 * 1.6 : R8 * 0.45, e === 0); // palm-mute móc đơn, phách đầu mở
  syn('sine', hz(r), t, RBAR * 0.95, 0.12, pump, { cutoff: 300, release: 0.05 }); // bass trầm theo gốc
  if (chorus) for (const [b, m, d] of RLEAD[bar % 4]) for (const h of hi ? [0, 3] : [0]) syn(h ? 'sawtooth' : 'square', hz(m + h), t + b * RB, d * RB * 0.92, h ? 0.03 : 0.045, bus, { cutoff: 3200, q: 1, attack: 0.01, release: 0.1, detune: [-7, 7], vib: 8, send: dIn, sendVol: 0.4 });
}
// Đêm neon: drum'n'bass 172 bpm, Fa thứ Fm–D♭–A♭–E♭, bass reese (2 saw lệch ±12 cent, lọc mở dần), breakbeat, pad tối; nửa đầu half-time, nửa sau full-time.
const DB = 60 / 172, DBAR = DB * 4, D16 = DB / 4;
const DROOT = [41, 37, 44, 39], DPAD = [[53, 56, 60], [49, 53, 56], [56, 60, 63], [51, 55, 58]];
function scheduleDnb(t, n, level, bus0) {
  const bus = subBus(bus0, MIX.dnb), { pump, roomIn, dIn } = rig(bus, D16), bar = n % 16, hi = level > 1, full = hi || bar >= 8, ch = bar % 4;
  if (full) { kick(t, bus, pump); kick(t + 2.5 * DB, bus, pump); for (const b of [1, 3]) snare(t + b * DB, 0.42, bus, roomIn); for (const i of [7, 13]) snare(t + i * D16, 0.08, bus, roomIn); }
  else { kick(t, bus, pump); snare(t + 2 * DB, 0.42, bus, roomIn); snare(t + 2.75 * DB, 0.07, bus, roomIn); }
  for (let i = 0; i < 16; i++) if (full || i % 2 === 0) hat(t + i * D16, i % 4 === 2 ? 0.05 : 0.03, i === 14, bus);
  if (bar === 0 || bar === 8) crash(t, 0.1, bus, roomIn);
  if (bar === 7) hiss({ t0: t, dur: DBAR, vol: 0.1, f: 300, to: 7000, q: 1.5, attack: DBAR * 0.95, out: pump });
  syn('sawtooth', hz(DROOT[ch] - 12), t, DBAR * 0.95, 0.1, pump, { cutoff: 160, to: full ? 1300 : 700, q: 3, attack: 0.04, release: 0.08, detune: [-12, 12] }); // reese
  syn('sine', hz(DROOT[ch] - 12), t, DBAR * 0.95, 0.14, pump, { cutoff: 200, release: 0.05 });
  for (const m of DPAD[ch]) syn('sawtooth', hz(m), t, DBAR * 0.98, 0.012, pump, { cutoff: 900, attack: 0.3, release: 0.3, detune: [-10, 10] }); // pad tối
  if (hi) { const ar = [...DPAD[ch], DPAD[ch][1] + 12]; for (let i = 0; i < 16; i++) pluck(t + i * D16, ar[i % 4] + 12, 0.035, bus, dIn, 0.18); } // arp pluck qua delay
}
music.addTrack('fight_taiko', { bar: TBAR, schedule: scheduleTaiko });
music.addTrack('fight_rock', { bar: RBAR, schedule: scheduleRock });
music.addTrack('fight_dnb', { bar: DBAR, schedule: scheduleDnb });
