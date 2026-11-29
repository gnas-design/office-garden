// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎄 Nhạc nền Noel trong văn phòng: 4 bài tổng hợp thủ tục bằng Web Audio (không file, không bản thu). Giai điệu đều là bài cổ
// thuộc phạm vi công cộng, soạn lại hoà âm nhẹ, tiết tấu chậm: Jingle Bells (J. Pierpont 1857), Silent Night (F. Gruber 1818),
// We Wish You a Merry Christmas (dân ca Anh), Deck the Halls (dân ca xứ Wales). Module thuần: chỉ cần một BaseAudioContext
// (AudioContext thật hoặc OfflineAudioContext để kiểm), không import gì, để scripts / QA render thử từng bài.
// Mỗi bài = giai điệu (nốt MIDI, độ dài theo phách) + hợp âm từng ô nhịp + kiểu đệm. playBar(...) xếp lịch đúng một ô nhịp.
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// Hợp âm: tên → nốt MIDI quanh quãng 3 (C3 = 48). Bè trầm lấy nốt đầu hạ một quãng tám.
const C = {
  C: [48, 52, 55, 60], Cmaj7: [48, 52, 55, 59], C7: [48, 52, 55, 58], D7: [50, 54, 57, 60], Dm: [50, 53, 57, 60], Dm7: [50, 53, 57, 60],
  F: [53, 57, 60, 65], Fmaj7: [53, 57, 60, 64], F6: [53, 57, 60, 62], F7: [53, 57, 60, 63], G: [55, 59, 62, 55 + 12], G7: [55, 59, 62, 65],
  Gm7: [55, 58, 62, 65], A7: [57, 61, 64, 67], Bb: [58, 62, 65, 58 + 12], Bbmaj7: [58, 62, 65, 69], Am7: [57, 60, 64, 67], Em7: [52, 55, 59, 62],
};

// Giai điệu: chuỗi [nốt MIDI | 0 = nghỉ, số phách]. Viết ở giọng gốc, `key` dịch cả bài.
const N = (s) => s.trim().split(/\s+/).map((t) => { const [n, d] = t.split(':'); return [n === 'r' ? 0 : +n, +d]; });

export const SONGS = [
  {
    id: 'leng-keng', name: 'Leng keng tuyết', mood: 'Chuông leng keng + piano nhẹ (Jingle Bells)', style: 'jingle', bpm: 96, bpb: 4, key: 0, passes: 2,
    // Đoạn điệp khúc: E E E · E E E · E G C D E · F F F F · F E E E E · E D D E · D G · (lặp) · … G G F D · C
    melody: N(`
      76:1 76:1 76:2  76:1 76:1 76:2  76:1 79:1 72:1.5 74:0.5  76:4
      77:1 77:1 77:1.5 77:0.5  77:1 76:1 76:1 76:0.5 76:0.5  76:1 74:1 74:1 76:1  74:2 79:2
      76:1 76:1 76:2  76:1 76:1 76:2  76:1 79:1 72:1.5 74:0.5  76:4
      77:1 77:1 77:1.5 77:0.5  77:1 76:1 76:1 76:0.5 76:0.5  79:1 79:1 77:1 74:1  72:4`),
    chords: ['C', 'C', 'C', 'C', 'F', 'C', 'D7', 'G7', 'C', 'C', 'C', 'C', 'F', 'C', 'G7', 'C'],
  },
  {
    id: 'dem-thanh', name: 'Đêm thánh', mood: 'Hộp nhạc ru ngủ (Silent Night)', style: 'lullaby', bpm: 132, bpb: 6, key: 0, passes: 2,
    // 6/8 chậm: phách = móc đơn (132 móc đơn/phút ≈ 44 nhịp chấm/phút)
    melody: N(`
      67:3 69:1 67:2  64:6  67:3 69:1 67:2  64:6  74:4 74:2  71:6  72:4 72:2  67:6
      69:4 69:2  72:3 71:1 69:2  67:3 69:1 67:2  64:6  69:4 69:2  72:3 71:1 69:2  67:3 69:1 67:2  64:6
      74:4 74:2  77:3 74:1 71:2  72:6  76:6  72:3 67:1 64:2  67:3 65:1 62:2  60:6  r:6`),
    chords: ['C', 'C', 'C', 'C', 'G', 'G7', 'C', 'C', 'F', 'F', 'C', 'C', 'F', 'F', 'C', 'C', 'G', 'G7', 'C', 'C', 'C', 'G7', 'C', 'C'],
  },
  {
    id: 'chuc-mung', name: 'Chúc mừng Giáng sinh', mood: 'Hợp âm ấm kiểu jazz, nhịp valse (We Wish You a Merry Christmas)', style: 'waltz', bpm: 100, bpb: 3, key: 0, passes: 2,
    // ô nhịp đầu: 2 phách nghỉ + nốt đón C
    melody: N(`
      r:2 60:1
      65:1 65:0.5 67:0.5 65:0.5 64:0.5  62:1 62:1 62:1  67:1 67:0.5 69:0.5 67:0.5 65:0.5  64:1 60:1 60:1
      69:1 69:0.5 70:0.5 69:0.5 67:0.5  65:1 62:1 60:0.5 60:0.5  62:1 67:1 64:1  65:2 60:1
      65:1 65:1 65:1  64:2 64:1  65:1 64:1 62:1  60:2 67:1  69:1 67:1 65:1  72:1 60:1 60:0.5 60:0.5  62:1 67:1 64:1  65:3`),
    chords: ['F6', 'Fmaj7', 'Bbmaj7', 'G7', 'C7', 'A7', 'Dm7', 'C7', 'F6', 'Fmaj7', 'C7', 'Gm7', 'C7', 'Fmaj7', 'Bbmaj7', 'C7', 'F6'],
    lead: 1, // ô nhịp đón (không lặp ở lần 2)
  },
  {
    id: 'tuyet-roi', name: 'Tuyết rơi', mood: 'Không gian tuyết rơi, chậm và thưa (Deck the Halls)', style: 'ambient', bpm: 58, bpb: 4, key: 0, passes: 1,
    melody: N(`
      72:1.5 70:0.5 69:1 67:1  65:1 67:1 69:1 65:1  67:0.5 69:0.5 70:0.5 67:0.5 69:1.5 67:0.5  65:1 64:1 65:2
      72:1.5 70:0.5 69:1 67:1  65:1 67:1 69:1 65:1  67:0.5 69:0.5 70:0.5 67:0.5 69:1.5 67:0.5  65:1 64:1 65:2
      67:1.5 69:0.5 70:1 67:1  69:1.5 70:0.5 72:1 67:1  69:0.5 71:0.5 72:1 74:0.5 76:0.5 77:1  76:1 74:1 72:2
      72:1.5 70:0.5 69:1 67:1  65:1 67:1 69:1 65:1  74:0.5 74:0.5 74:0.5 74:0.5 72:1.5 70:0.5  69:1 67:1 65:2  r:4`),
    chords: ['F', 'F', 'Gm7', 'F', 'F', 'F', 'Gm7', 'F', 'C7', 'F', 'Dm7', 'C', 'F', 'F', 'Bbmaj7', 'F', 'Fmaj7'],
  },
];

// Trải giai điệu thành danh sách nốt theo phách tuyệt đối; tính số ô nhịp.
const prep = (s) => {
  if (s._ev) return s;
  let b = 0; const ev = [];
  for (const [m, d] of s.melody) { if (m) ev.push({ b, m: m + s.key, d }); b += d; }
  s._ev = ev; s._beats = b; s._bars = Math.ceil(b / s.bpb - 1e-6);
  return s;
};
for (const s of SONGS) prep(s);
/** Số ô nhịp của một lần chơi bài (gồm ô đón nếu có). */
export const songBars = (s) => prep(s)._bars;
/** Tổng số ô nhịp phát (các lần lặp; ô đón chỉ ở lần đầu). */
export const totalBars = (s) => songBars(s) + (s.passes - 1) * (songBars(s) - (s.lead || 0));
/** Thời lượng một bài (giây), chưa kể khoảng lặng giữa hai bài. */
export const songSeconds = (s) => (totalBars(s) * s.bpb * 60) / s.bpm;

/** Thứ tự xáo không lặp liền kề: trả hàm next() → bài kế (khác bài vừa phát). */
export function shuffler(list, rnd = Math.random) {
  let bag = [], last = null;
  return () => {
    if (!bag.length) { bag = list.slice(); for (let i = bag.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; } if (bag.length > 1 && bag[bag.length - 1] === last) bag.unshift(bag.pop()); }
    return (last = bag.pop());
  };
}

// ---------- Nhạc cụ (mỗi nốt vài oscillator + gain có bao, nối vào `out`) ----------
const noiseOf = new WeakMap();
function noise(ctx) {
  let b = noiseOf.get(ctx);
  if (!b) { b = ctx.createBuffer(1, ctx.sampleRate >> 1, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noiseOf.set(ctx, b); }
  return b;
}
function env(ctx, out, t, vol, attack, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.setTargetAtTime(0, t + attack, decay / 4); // tắt dần mềm (hằng số = 1/4 độ dài: còn ~2 % ở cuối)
  g.connect(out);
  return g;
}
function osc(ctx, type, f, t, end, to, detune = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune;
  o.connect(to); o.start(t); o.stop(end); return o;
}
// Chuông / glockenspiel: các hoạ âm không hài hoà tắt nhanh dần.
function bell(ctx, out, m, t, vol, lite) {
  const f = hz(m), parts = lite ? [[1, 1, 1.6]] : [[1, 1, 1.8], [2.76, 0.28, 0.6], [5.4, 0.1, 0.25]];
  for (const [r, v, d] of parts) { if (f * r > 12000) continue; const g = env(ctx, out, t, vol * v, 0.004, d); osc(ctx, 'sine', f * r, t, t + d + 0.1, g); }
}
// Hộp nhạc: sin cao + hoạ âm 3 rất nhẹ, tắt nhanh.
function musicBox(ctx, out, m, t, vol, lite) {
  const f = hz(m), g = env(ctx, out, t, vol, 0.003, 1.3); osc(ctx, 'sine', f, t, t + 1.4, g);
  if (!lite) { const g2 = env(ctx, out, t, vol * 0.18, 0.003, 0.35); osc(ctx, 'sine', f * 3, t, t + 0.45, g2); }
}
// Piano mềm: tam giác qua lọc thấp đóng dần + sin quãng tám nhẹ.
function piano(ctx, out, m, t, dur, vol, lite) {
  const f = hz(m), d = Math.min(Math.max(dur, 0.4), 2.4);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.3;
  lp.frequency.setValueAtTime(Math.min(f * 6, 5000), t); lp.frequency.setTargetAtTime(Math.min(f * 2, 2000), t, 0.25);
  const g = env(ctx, out, t, vol, 0.006, d); lp.connect(g);
  osc(ctx, 'triangle', f, t, t + d + 0.1, lp);
  if (!lite) { const g2 = env(ctx, out, t, vol * 0.25, 0.006, d * 0.6); osc(ctx, 'sine', f * 2, t, t + d * 0.6 + 0.1, g2); }
}
// "Rhodes" ấm: hai sin lệch nhẹ (rung) + chút hoạ âm 2 lúc gõ.
function rhodes(ctx, out, m, t, dur, vol, lite) {
  const f = hz(m), d = Math.min(Math.max(dur, 0.5), 3);
  const g = env(ctx, out, t, vol, 0.01, d);
  osc(ctx, 'sine', f, t, t + d + 0.1, g, -4);
  if (!lite) { osc(ctx, 'sine', f, t, t + d + 0.1, g, 5); const g2 = env(ctx, out, t, vol * 0.3, 0.004, 0.3); osc(ctx, 'sine', f * 2, t, t + 0.4, g2); }
}
// Nền pad: tam giác / sin lệch, vào chậm, nhả chậm.
function pad(ctx, out, m, t, dur, vol, lite, attack = 0.6) {
  const f = hz(m), g = ctx.createGain(), a = Math.min(attack, dur * 0.45);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + dur - a * 0.5); g.gain.linearRampToValueAtTime(0, t + dur + a);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(g); g.connect(out);
  osc(ctx, 'triangle', f, t, t + dur + a + 0.05, lp, -6);
  if (!lite) osc(ctx, 'sine', f, t, t + dur + a + 0.05, lp, 7);
}
// Bè trầm: sin tròn.
function bass(ctx, out, m, t, dur, vol) { const g = env(ctx, out, t, vol, 0.02, Math.max(0.4, dur)); osc(ctx, 'sine', hz(m), t, t + dur + 0.1, g); }
// Chuông xe tuần lộc: tiếng ồn lọc cao, rất ngắn, rất nhỏ.
function sleigh(ctx, out, t, vol) {
  const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = env(ctx, out, t, vol, 0.003, 0.12);
  src.buffer = noise(ctx); hp.type = 'bandpass'; hp.frequency.value = 7500; hp.Q.value = 1.4; src.connect(hp).connect(g);
  src.start(t, Math.random() * 0.3); src.stop(t + 0.16);
}

/** Vang nhẹ (delay có hồi tiếp, lọc thấp) + đường khô: trả { input, dispose }; bài nối nốt vào input. */
export function makeFx(ctx, out, wet = 0.22) {
  const input = ctx.createGain(), dry = ctx.createGain(), dl = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), w = ctx.createGain();
  dry.gain.value = 1; dl.delayTime.value = 0.36; fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2600; w.gain.value = wet;
  input.connect(dry).connect(out);
  input.connect(dl); dl.connect(lp).connect(fb).connect(dl); lp.connect(w).connect(out);
  return { input, dispose() { for (const n of [input, dry, dl, fb, lp, w]) try { n.disconnect(); } catch { /* đã ngắt */ } } };
}

// Âm lượng gốc từng lớp (vào bus nhạc; bus 0,5 → master 0,35 của src/sfx.js). Giữ nhỏ: nhạc nền khi làm việc (nhạc Splendor 'epic' đo cùng cách: RMS −20 dBFS, đỉnh 0,9).
const V = { mel: 0.12, melSoft: 0.08, chord: 0.035, bass: 0.11, pad: 0.026, sleigh: 0.018, twinkle: 0.035 }; // ≈ RMS −26 dBFS ở bus: nhỏ hơn nhạc Splendor ~6 dB

/**
 * Xếp lịch ô nhịp số `bar` (0-based, tính cả các lần lặp) của bài `s` bắt đầu lúc `t` (giây, theo ctx), nối vào `out`.
 * lite = máy yếu: bỏ lớp phụ (hoạ âm, đôi lệch, chuông lấp lánh). Trả số giây của ô nhịp.
 */
export function playBar(ctx, out, s, bar, t, lite = false) {
  prep(s);
  const B = 60 / s.bpm, nb = songBars(s), lead = s.lead || 0;
  const pass = bar < nb ? 0 : 1 + Math.floor((bar - nb) / (nb - lead));
  const local = pass === 0 ? bar : lead + ((bar - nb) % (nb - lead)); // ô nhịp trong một lần chơi
  const b0 = local * s.bpb, b1 = b0 + s.bpb, ch = C[s.chords[Math.min(local, s.chords.length - 1)]] || C.C;
  const second = pass > 0;
  // Giai điệu của ô nhịp này
  for (const e of s._ev) {
    if (e.b < b0 - 1e-6 || e.b >= b1 - 1e-6) continue;
    const at = t + (e.b - b0) * B + (s.style === 'waltz' ? 0.008 : 0), dur = e.d * B;
    if (s.style === 'jingle') { bell(ctx, out, e.m, at, V.mel * 0.8, lite); piano(ctx, out, e.m - 12, at, dur, V.melSoft * (second ? 0.9 : 0.6), lite); }
    else if (s.style === 'lullaby') { musicBox(ctx, out, e.m + 12, at, V.mel * 0.75, lite); if (second) piano(ctx, out, e.m, at, dur, V.melSoft * 0.5, lite); }
    else if (s.style === 'waltz') rhodes(ctx, out, e.m + (second ? 12 : 0), at, dur, V.mel * (second ? 0.6 : 0.85), lite);
    else bell(ctx, out, e.m + (second ? 0 : 12), at, V.mel * 0.6, lite);
  }
  if (local < lead) return s.bpb * B; // ô nhịp đón: chỉ nốt đón
  const root = ch[0] - 12;
  if (s.style === 'jingle') {
    bass(ctx, out, root, t, B * 1.8, V.bass); bass(ctx, out, ch[2] - 12, t + 2 * B, B * 1.8, V.bass * 0.8);
    for (const k of [1, 3]) for (const m of ch.slice(1)) piano(ctx, out, m, t + k * B, B * 0.9, V.chord, lite);
    for (let k = 0; k < s.bpb * (second ? 2 : 1); k++) sleigh(ctx, out, t + (k * B) / (second ? 2 : 1), V.sleigh * (k % 2 && second ? 0.6 : 1));
  } else if (s.style === 'lullaby') {
    for (const m of ch) pad(ctx, out, m, t, s.bpb * B, V.pad * 0.9, lite, 0.9);
    bass(ctx, out, root, t, s.bpb * B * 0.9, V.bass * 0.7);
    if (!lite) { const arp = [0, 1, 2, 3, 2, 1]; arp.forEach((k, i) => musicBox(ctx, out, ch[k] + 12, t + i * B, V.melSoft * 0.35, true)); }
  } else if (s.style === 'waltz') {
    bass(ctx, out, root, t, B * 1.6, V.bass); if (!lite) bass(ctx, out, ch[2] - 12, t + 2 * B, B * 0.8, V.bass * 0.55);
    for (const k of [1, 2]) for (const m of ch) rhodes(ctx, out, m + 12 * (m < 52), t + k * B + (k === 2 ? B * 0.08 : 0), B * 0.9, V.chord * 0.9, lite);
  } else {
    for (const m of ch) pad(ctx, out, m, t, s.bpb * B, V.pad, lite, 1.6);
    bass(ctx, out, root, t, s.bpb * B, V.bass * 0.45);
    if (!lite) { // lấp lánh: vài nốt ngũ cung rất cao, rơi thưa như bông tuyết (giữ cố định theo ô nhịp để bản kiểm lặp lại được)
      const pent = [0, 2, 4, 7, 9].map((x) => x + 84 + (s.key || 0) + 5);
      for (let i = 0; i < 2; i++) { const r = ((bar * 7 + i * 13) % 17) / 17; bell(ctx, out, pent[(bar * 3 + i * 2) % 5], t + (r * 0.8 + i * 0.5) * s.bpb * B * 0.5 + i * B, V.twinkle, true); }
    }
  }
  return s.bpb * B;
}
