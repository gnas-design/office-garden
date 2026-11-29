// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Danh sách nhạc nền Splendor (chunk riêng, chỉ nạp khi ván Splendor bắt đầu phát nhạc; mục Splendor "Nhạc nền").
// Tất cả tự sáng tác bằng Web Audio (không file nhạc, không thư viện): mỗi bài một bộ hợp âm / giai điệu / nhịp riêng, có cấu trúc
// đoạn (dạo đầu, A, B, kết) và giai điệu sinh từ "mô-típ" ngẫu nhiên theo hạt giống mỗi lần phát, lặp lại có biến tấu nên không lặp máy móc.
// Phát xáo trộn (không lặp liền kề), hết một bài thì tự sang bài khác, nút ⏭ chuyển bài. Bài gốc 'epic' (sfx.js) nằm chung danh sách.
// Mỗi bài chạy trên bộ phát nhạc chung của sfx.js (`music.addTrack` / `music.start`): một kênh nhạc, nút 🎵, đặt lịch trước 1,5 s.
// Máy yếu (≤ 4 nhân hoặc ≤ 4 GB) bỏ bớt lớp âm (tiếng lạo xạo lo-fi, hi-hat dày, bớt giọng pad, bớt vang).
import { music } from './sfx.js';

const WEAK = typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4);
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const pick = (r, a) => a[Math.floor(r() * a.length)];

// ---------- Nhạc cụ tổng hợp (mọi nút nối vào `out` của bài; ngữ cảnh lấy từ out.context nên chạy được cả OfflineAudioContext) ----------
const NOISE = new WeakMap();
function noiseOf(ac) {
  let b = NOISE.get(ac);
  if (!b) { b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; NOISE.set(ac, b); }
  return b;
}
// Một nốt: kiểu gảy (tắt dần theo `tau`) hoặc kiểu ngân (`hold`: giữ tới hết `dur` rồi nhả `rel`). Tuỳ chọn: lọc thấp (có quét `cut2`),
// luyến từ cao độ khác (`bend` nửa cung → đúng nốt trong 0,1 s), rung (`vib` tỉ lệ tần số, bắt đầu sau 0,25 s), lệch cent (`det`), gửi vang.
function tone(o, f, t, dur, { type = 'triangle', vol = 0.1, a = 0.006, tau = 0.4, hold = false, rel = 0.12, cut = 0, cut2 = 0, q = 0.7, bend = 0, vib = 0, det = 0, send = 0 } = {}) {
  const ac = o.out.context, os = ac.createOscillator(), g = ac.createGain();
  os.type = type; if (det) os.detune.value = det;
  if (bend) { os.frequency.setValueAtTime(f * 2 ** (bend / 12), t); os.frequency.exponentialRampToValueAtTime(f, t + 0.1); } else os.frequency.setValueAtTime(f, t);
  let node = os;
  if (cut) {
    const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(cut, t); if (cut2) fl.frequency.exponentialRampToValueAtTime(cut2, t + Math.max(0.05, Math.min(dur, tau * 3)));
    node.connect(fl); node = fl;
  }
  a = Math.min(a, dur * 0.5);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  if (hold) g.gain.setValueAtTime(vol, t + dur); else g.gain.setTargetAtTime(0, t + a, tau);
  g.gain.setTargetAtTime(0, t + dur, rel);
  node.connect(g).connect(o.out);
  if (send && o.room) g.connect(o.room.in);
  let lfo = null;
  if (vib) {
    lfo = ac.createOscillator(); const lg = ac.createGain(); lfo.frequency.value = 5.2;
    lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * vib, t + Math.min(dur, 0.25) + 0.15);
    lfo.connect(lg).connect(os.frequency); lfo.start(t); lfo.stop(t + dur + rel * 6);
  }
  const end = t + (hold ? dur : Math.min(dur, a + tau * 7)) + rel * 6;
  os.start(t); os.stop(end);
}
// Hợp âm ngân (pad): nhiều dao động chung một bộ lọc + một đường âm lượng (rẻ CPU hơn mỗi nốt một bộ lọc). `swell`: lọc mở dần rồi khép.
function pad(o, freqs, t, dur, { type = 'sawtooth', vol = 0.03, a = 1.5, rel = 1.5, cut = 900, swell = 0, det = 6, send = 0 } = {}) {
  const ac = o.out.context, fl = ac.createBiquadFilter(), g = ac.createGain();
  fl.type = 'lowpass'; fl.Q.value = 0.8;
  fl.frequency.setValueAtTime(cut, t);
  if (swell) { fl.frequency.linearRampToValueAtTime(cut + swell, t + dur * 0.5); fl.frequency.linearRampToValueAtTime(cut, t + dur); }
  a = Math.min(a, dur * 0.5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + dur); g.gain.setTargetAtTime(0, t + dur, rel / 3);
  fl.connect(g).connect(o.out);
  if (send && o.room) g.connect(o.room.in);
  freqs.forEach((f, i) => { const os = ac.createOscillator(); os.type = type; os.frequency.value = f; os.detune.value = (i % 2 ? det : -det); os.connect(fl); os.start(t); os.stop(t + dur + rel * 2); });
}
// Hợp âm gảy / bấm: nhiều dao động (mỗi nốt × mỗi độ lệch cent) chung một bộ lọc + một đường âm lượng tắt dần (rẻ CPU).
function stab(o, freqs, t, dur, { type = 'triangle', vol = 0.03, a = 0.006, tau = 0.8, rel = 0.15, cut = 0, cut2 = 0, dets = [0], strum = 0, send = 0 } = {}) {
  const ac = o.out.context, g = ac.createGain();
  let inp = g;
  if (cut) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 0.7; fl.frequency.setValueAtTime(cut, t); if (cut2) fl.frequency.exponentialRampToValueAtTime(cut2, t + Math.max(0.05, Math.min(dur, tau * 3))); fl.connect(g); inp = fl; }
  a = Math.min(a, dur * 0.5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setTargetAtTime(0, t + a, tau); g.gain.setTargetAtTime(0, t + dur, rel);
  g.connect(o.out);
  if (send && o.room) g.connect(o.room.in);
  const end = t + Math.min(dur, a + tau * 7) + rel * 6;
  freqs.forEach((f, i) => { for (const d of dets) { const os = ac.createOscillator(); os.type = type; os.frequency.value = f; if (d) os.detune.value = d; os.connect(inp); os.start(t + i * strum); os.stop(end); } }); // strum: gảy lệch từng dây
}
// Chuông FM (ngọc trai / đàn rung): sóng mang sin, sóng điều chế tỉ lệ `ratio`, độ sáng giảm nhanh hơn âm lượng.
function bell(o, f, t, { vol = 0.05, dur = 2.2, ratio = 3.5, index = 1.2, send = 0.5 } = {}) {
  const ac = o.out.context, c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
  c.frequency.value = f; m.frequency.value = f * ratio;
  mg.gain.setValueAtTime(f * index, t); mg.gain.setTargetAtTime(0, t, dur * 0.15);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, dur / 5);
  m.connect(mg).connect(c.frequency); c.connect(g).connect(o.out);
  if (send && o.room) { const s = ac.createGain(); s.gain.value = send; g.connect(s).connect(o.room.in); }
  c.start(t); m.start(t); c.stop(t + dur + 0.1); m.stop(t + dur + 0.1);
}
// Tiếng ồn qua lọc (hi-hat, chổi quét, lắc, tiếng lạo xạo đĩa than, mặt trống).
function hiss(o, t, { type = 'highpass', f = 7000, q = 0.8, vol = 0.03, a = 0.002, len = 0.05, send = 0 } = {}) {
  const ac = o.out.context, src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseOf(ac); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setTargetAtTime(0, t + a, len / 3);
  src.connect(fl).connect(g).connect(o.out);
  if (send && o.room) g.connect(o.room.in);
  src.start(t, Math.random() * 1.5); src.stop(t + a + len * 2.5);
}
// Trống trầm: sin trượt từ f0 xuống f1.
function kick(o, t, vol = 0.3, { f0 = 110, f1 = 45, len = 0.32 } = {}) {
  const ac = o.out.context, os = ac.createOscillator(), g = ac.createGain();
  os.frequency.setValueAtTime(f0, t); os.frequency.exponentialRampToValueAtTime(f1, t + len * 0.6);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  os.connect(g).connect(o.out); os.start(t); os.stop(t + len + 0.02);
}
function snare(o, t, vol = 0.1, { f = 1900, body = 190, len = 0.16 } = {}) {
  hiss(o, t, { type: 'bandpass', f, q: 0.7, vol, len });
  tone(o, body, t, len, { type: 'triangle', vol: vol * 0.6, a: 0.002, tau: len / 4 });
}
// Mõ / song lang / gõ vành: sin ngắn, hơi trượt xuống.
function wood(o, t, vol = 0.06, f = 1100) { tone(o, f, t, 0.08, { type: 'sine', vol, a: 0.001, tau: 0.025, bend: 2 }); }
// Cồng nhỏ: vài sin không hoà âm, tắt dần chậm.
function gong(o, t, vol = 0.05, f = 82) { [1, 2.76, 5.4, 8.9].forEach((k, i) => tone(o, f * k, t, 5, { type: 'sine', vol: vol / (i + 1), a: 0.01, tau: 1.6 / (i * 0.5 + 1), det: i * 4, send: 0.6 })); }

// Vang phòng rẻ: một đường trễ có hồi tiếp qua lọc thấp (không dùng ConvolverNode cho đỡ CPU). Máy yếu bỏ vang.
function makeOut(bus, mix, { delay = 0.29, fb = 0.32, wet = 0.22, damp = 2600 } = {}) {
  const ac = bus.context, out = ac.createGain(); out.gain.value = mix; out.connect(bus);
  let room = null;
  if (!WEAK) {
    const inp = ac.createGain(), d = ac.createDelay(1), f = ac.createGain(), lp = ac.createBiquadFilter(), w = ac.createGain();
    d.delayTime.value = delay; f.gain.value = fb; lp.type = 'lowpass'; lp.frequency.value = damp; w.gain.value = wet;
    inp.connect(d); d.connect(lp).connect(f).connect(d); lp.connect(w).connect(out);
    room = { in: inp, nodes: [inp, d, f, lp, w] };
  }
  return { out, room };
}

// ---------- Hợp âm và giai điệu ----------
const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const Q = { maj: [0, 4, 7], min: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], m7b5: [0, 3, 6, 10], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], 9: [0, 4, 7, 10, 14], sus: [0, 5, 7, 10, 14], 6: [0, 4, 7, 9], '7b9': [0, 4, 7, 10, 13] };
// 'F:maj7' → { root (lớp cao độ), ints, pcs (các lớp cao độ), tones (lớp cao độ của 1-3-5-7 cho giai điệu bám) }
function ch(s) { const [r, q = 'maj'] = s.split(':'), root = PC[r], ints = Q[q]; return { root, ints, pcs: ints.map((i) => (root + i) % 12), tones: ints.filter((i) => i < 12).map((i) => (root + i) % 12) }; }
// Xếp hợp âm thành các nốt MIDI từ `lo` đi lên (bỏ nốt gốc nếu `rootless`, dành cho bè trầm).
function voicing(c, lo, { rootless = false, max = 4 } = {}) {
  const ints = (rootless ? c.ints.filter((i) => i % 12) : c.ints).slice(0, max);
  return ints.map((i) => { let m = lo + ((((c.root + i) - lo) % 12) + 12) % 12; return m; }).sort((x, y) => x - y);
}
const bassOf = (c, lo = 36) => lo + (((c.root - lo) % 12) + 12) % 12;
// Các nốt MIDI trong [lo, hi] thuộc thang âm (danh sách lớp cao độ).
const scaleOf = (pcs, lo, hi) => { const s = []; for (let m = lo; m <= hi; m++) if (pcs.includes(m % 12)) s.push(m); return s; };

// Giai điệu theo mô-típ 2 ô nhịp: nhịp lấy từ kho "ô" của bài, đường đi là bước trên thang âm. Trong một đoạn 8 ô nhịp: cặp 1 = mô-típ,
// cặp 2 = biến tấu (đổi vài bước / một ô nhịp), cặp 3 = mô-típ dời lên (sequence), cặp 4 = câu kết (nửa đầu mô-típ rồi ngân nốt hợp âm).
// Gặp lại đoạn cùng nhãn: dùng lại mô-típ nhưng đổi ~30 % bước, nên nhận ra được mà không lặp y hệt. Nốt rơi vào phách mạnh bám nốt hợp âm.
function makeMelody(r, { scale, cells, strong, beats }) {
  const motifs = {};
  const stepsFor = (n) => Array.from({ length: n }, () => pick(r, [-2, -1, -1, 1, 1, 2, 0, -3, 3]));
  const fresh = () => { const c = [pick(r, cells), pick(r, cells)]; return { cells: c, steps: c.map((x) => stepsFor(x.length)), alt: pick(r, cells), shift: pick(r, [2, 3, -2]) }; };
  let idx = Math.floor(scale.length * 0.55), seen = {};
  return {
    // Gọi ở đầu mỗi đoạn mới.
    section(label) {
      if (!motifs[label]) motifs[label] = fresh();
      else if (seen[label]) { const m = motifs[label]; m.steps = m.steps.map((s) => s.map((x) => (r() < 0.3 ? pick(r, [-2, -1, 1, 2]) : x))); if (r() < 0.4) m.alt = pick(r, cells); }
      seen[label] = true; return motifs[label];
    },
    // Các nốt của ô nhịp k (0..7) trong đoạn có mô-típ m, hợp âm c: [{ pos (phách), dur (phách), m (MIDI), end (nốt kết) }]
    bar(m, k, c) {
      const pair = k >> 1, half = k & 1;
      let cell = m.cells[half], steps = m.steps[half];
      if (pair === 1 && half === 1) { cell = m.alt; steps = stepsFor(cell.length); }
      if (pair === 3 && half === 1) {
        // Câu kết: một nốt dài trên nốt hợp âm gần nhất (dừng hẳn ở ô cuối mỗi đoạn).
        idx = snap(idx, c); return [{ pos: 0, dur: beats - (k === 7 ? 0.5 : 0), m: scale[idx], end: true }];
      }
      if (half === 0) { if (pair === 2) idx = clamp(idx + m.shift); idx = snap(idx, c); }
      return cell.map(([pos, dur], i) => {
        idx = clamp(idx + (steps[i] ?? 0));
        if (strong.includes(pos)) idx = snap(idx, c);
        return { pos, dur, m: scale[idx] };
      });
    },
  };
  function clamp(i) { if (i < 0) return -i; if (i >= scale.length) return 2 * (scale.length - 1) - i; return i; }
  function snap(i, c) { for (const d of [0, 1, -1, 2, -2]) { const j = clamp(i + d); if (c.tones.includes(scale[j] % 12)) return j; } return i; }
}

// Khung chung một bài: `form` = các đoạn 8 ô nhịp; `play(o, t, sec, k, n, level)` vẽ một ô nhịp. Hết bài (n ≥ tổng ô nhịp) thì im lặng
// (bộ điều phối bên dưới tự sang bài khác ngay sau đó).
function song({ bpm, beats = 4, form, mix, room, play }) {
  const beat = 60 / bpm, bar = beat * beats, bars = form.length * 8, outs = new WeakMap();
  return {
    bar, bars, beat, len: bars * bar,
    schedule(t, n, level, bus) {
      let o = outs.get(bus); if (!o) { o = makeOut(bus, mix, room); outs.set(bus, o); }
      if (n >= bars) return;
      const sec = form[Math.floor(n / 8)];
      try { play(o, t, sec, n % 8, n, level); } catch (err) { console.warn('splendorMusic', err); }
    },
    stop(bus) { const o = outs.get(bus); outs.delete(bus); if (o) setTimeout(() => { try { o.out.disconnect(); o.room?.nodes.forEach((x) => x.disconnect()); } catch { /* đã ngắt */ } }, 3000); },
  };
}

// ---------- Các bài ----------
// 1. Lounge Hổ Phách: jazz lounge 96 bpm, nhịp swing, Fa trưởng (ii–V–I), e-piano đệm, bass đi bộ, ride + chổi quét, vibraphone hát.
function jazz(seed) {
  const r = rng(seed), SW = 2 / 3; // nốt móc swing rơi ở 2/3 phách
  const A = ['F:maj7', 'D:m7', 'G:m7', 'C:7', 'A:m7', 'D:7', 'G:m7', 'C:7'].map(ch);
  const B = ['Bb:maj7', 'Eb:9', 'A:m7', 'D:7', 'G:m7', 'C:7', 'F:6', 'C:7'].map(ch);
  const mel = makeMelody(r, { scale: scaleOf([5, 7, 9, 10, 0, 2, 4], 65, 84), beats: 4, strong: [0, 2], cells: [
    [[0, 1], [1, SW], [1 + SW, 1 + 1 / 3], [3, 1]], [[SW, 1 / 3], [1, 1], [2, 2]], [[0, 1 + SW], [1 + SW, 1 / 3], [2, SW], [2 + SW, 1 + 1 / 3]],
    [[0, 3]], [[1, SW], [1 + SW, 1 / 3], [2, SW], [2 + SW, 1 / 3], [3, 1]], [], [[0, SW], [SW, 1 / 3], [1, SW], [1 + SW, 2 + 1 / 3]] ] });
  const COMP = [[[0, 1.5]], [[0, 0.6], [1 + SW, 0.9]], [[1 + SW, 0.5], [3, 0.8]], [[SW, 0.4], [2, 1.2]], [[0, 0.5], [2 + SW, 1]]];
  const form = [{ l: 'A', intro: 1 }, { l: 'A', m: 1 }, { l: 'B', m: 1 }, { l: 'A', m: 1 }, { l: 'A', m: 1, busy: 1 }, { l: 'B', m: 1 }, { l: 'A', m: 1 }, { l: 'A', end: 1 }];
  let mot;
  const s = song({ bpm: 96, form, mix: 1.26, room: { delay: 0.23, fb: 0.25, wet: 0.18 }, play(o, t, sec, k, n, level) {
    const P = sec.l === 'A' ? A : B, c = P[k], nx = P[(k + 1) % 8], b = s.beat;
    if (k === 0) mot = mel.section(sec.l);
    const last = sec.end && k === 7;
    // E-piano: 2 sin (gốc + bội 2 ngắn) mỗi nốt, rootless.
    const vc = voicing(c, 52, { rootless: true, max: 4 });
    const pat = last ? [[0, 3.5]] : (sec.intro && k < 2 ? [[0, 3.5]] : pick(r, COMP));
    for (const [p, d] of pat) { const fs = vc.map(mtof); stab(o, fs, t + p * b, d * b, { type: 'sine', vol: 0.045, tau: 0.9, send: 1 }); stab(o, fs.map((f) => f * 2), t + p * b, d * b, { type: 'sine', vol: 0.012, tau: 0.18 }); }
    // Bass đi bộ (dạo đầu đi 2 phách), nốt cuối là nốt dẫn nửa cung tới gốc hợp âm kế.
    const root = bassOf(c, 36), next = bassOf(nx, 36);
    const walk = last ? [root] : (sec.intro && k < 4) ? [root, null, bassOf({ root: (c.root + 7) % 12 }, 36), null] : [root, root + pick(r, [c.ints[1], 7]), root + pick(r, [7, c.ints[2] ?? 7, 12]), next + pick(r, [-1, 1])];
    walk.forEach((m, i) => { if (m != null) tone(o, mtof(m), t + i * b, last ? b * 3.5 : b * 0.95, { type: 'triangle', vol: 0.2, tau: last ? 1.2 : 0.35, cut: 700 }); });
    // Ride swing + hi-hat chân + chổi quét.
    if (!last) {
      const ride = [0, 1, 1 + SW, 2, 3, 3 + SW]; if (level > 1 || sec.busy) ride.push(SW, 2 + SW);
      if (!(sec.intro && k < 2)) for (const p of ride) hiss(o, t + p * b + (r() - 0.5) * 0.01, { type: 'bandpass', f: 7200, q: 0.9, vol: p % 1 ? 0.016 : 0.024, len: 0.22 });
      for (const p of [1, 3]) hiss(o, t + p * b, { f: 7500, vol: 0.02, len: 0.035 });
      if (!WEAK) for (const p of [0, 2]) hiss(o, t + p * b, { type: 'bandpass', f: 2800, q: 0.5, vol: 0.012, a: 0.12, len: 0.4 });
    } else bell(o, mtof(vc[vc.length - 1] + 12), t, { vol: 0.03, ratio: 4, index: 0.5, dur: 3 });
    // Vibraphone: chuông FM tỉ lệ 4, độ sáng thấp.
    if (sec.m) for (const nt of mel.bar(mot, k, c)) bell(o, mtof(nt.m), t + nt.pos * b, { vol: nt.end ? 0.06 : 0.055, ratio: 4, index: 0.45, dur: Math.max(1, nt.dur * b * 1.6), send: 0.5 });
  } });
  return s;
}

// 2. Lo-fi Lục Bảo: lo-fi hip hop 74 bpm, Đô thứ / Mi giáng trưởng, e-piano lệch cent qua lọc thấp, trống boom-bap swing, bass sin, tiếng đĩa than.
function lofi(seed) {
  const r = rng(seed), S16 = 0.29; // 16 nốt swing
  const A = ['Ab:maj7', 'G:m7', 'F:m9', 'Bb:sus', 'Ab:maj7', 'G:m7', 'F:m9', 'Bb:7'].map(ch);
  const B = ['C:m9', 'Ab:maj7', 'F:m7', 'G:7', 'C:m9', 'Db:maj7', 'F:m7', 'G:7b9'].map(ch);
  const mel = makeMelody(r, { scale: scaleOf([0, 3, 5, 7, 10], 63, 82), beats: 4, strong: [0, 2], cells: [
    [[0, 1.5], [1.5, 0.5], [2, 2]], [[0.5, 0.5], [1, 1], [2.5, 1.5]], [[0, 3]], [], [[1, 0.5], [1.5, 0.5], [2, 1], [3, 1]], [[0, 0.75], [0.75, 0.25], [1, 3]], [] ] });
  const form = [{ l: 'A', intro: 1 }, { l: 'A', m: 1 }, { l: 'B', m: 1 }, { l: 'A', m: 1 }, { l: 'B', brk: 1 }, { l: 'A', m: 1 }, { l: 'A', end: 1 }];
  let mot;
  const s = song({ bpm: 74, form, mix: 0.83, room: { delay: 0.405, fb: 0.35, wet: 0.25, damp: 1800 }, play(o, t, sec, k, n, level) {
    const P = sec.l === 'A' ? A : B, c = P[k], b = s.beat;
    if (k === 0) mot = mel.section(sec.l);
    const last = sec.end && k >= 6;
    const vc = voicing(c, 55, { max: 5 });
    for (const [p, d] of (last ? [[0, 3.8]] : [[0, 1.9], [2.5, 1.4]])) stab(o, vc.map(mtof), t + p * b, d * b, { type: 'triangle', vol: 0.02, a: 0.012, tau: 1.1, rel: 0.25, cut: 1300, dets: WEAK ? [0] : [-9, 8], send: 1 });
    const root = bassOf(c, 36);
    if (!(sec.intro && k < 4)) {
      tone(o, mtof(root), t, b * 1.6, { type: 'sine', vol: 0.32, a: 0.01, tau: 0.8, rel: 0.1 });
      if (!last) tone(o, mtof(root + pick(r, [0, 7, 12])), t + 2.5 * b, b * 1.2, { type: 'sine', vol: 0.26, a: 0.01, tau: 0.6, rel: 0.1 });
    }
    const drums = !(sec.intro && k < 4) && !last;
    if (drums) {
      const kicks = sec.brk ? [0] : [0, 1.5 + S16, 2.5]; // phách 1, nốt 16 swing ngay trước phách 3, phách 3 rưỡi
      if (!sec.brk && r() < 0.35) kicks.push(3.5 + S16);
      for (const p of kicks) kick(o, t + p * b, 0.34, { f0: 95, f1: 42, len: 0.38 });
      for (const p of [1, 3]) if (!sec.brk || p === 3) snare(o, t + p * b + 0.03, 0.09, { f: 1500, body: 180, len: 0.2 });
      const step = WEAK ? 1 : 0.5;
      for (let p = 0; p < 4; p += step) { if (r() < 0.12) continue; const sw = p % 1 ? 0.06 : 0; /* phách đảo trễ nhẹ (swing) */ hiss(o, t + (p + sw) * b, { f: 7800, vol: (p % 1 ? 0.012 : 0.02) * (level > 1 ? 1.3 : 1), len: 0.03 }); }
      if (level > 1) hiss(o, t + 3.5 * b, { f: 6000, vol: 0.014, len: 0.18 });
    }
    // Tiếng lạo xạo đĩa than: vài tiếng tách ngẫu nhiên mỗi ô nhịp (máy yếu bỏ).
    if (!WEAK) for (let i = 0, nn = 3 + Math.floor(r() * 5); i < nn; i++) hiss(o, t + r() * s.bar, { f: 2500 + r() * 4000, vol: 0.008 + r() * 0.012, len: 0.006 });
    if (sec.m) for (const nt of mel.bar(mot, k, c)) tone(o, mtof(nt.m), t + nt.pos * b, nt.dur * b, { type: 'triangle', vol: 0.06, a: 0.008, tau: 0.5, cut: 2200, cut2: 900, send: 1.2 });
  } });
  return s;
}

// 3. Dạ Khúc Kim Cương: piano cổ điển nhẹ nhịp 3/4, 84 bpm, Rê trưởng, tay trái rải hợp âm, tay phải hát giai điệu.
function nocturne(seed) {
  const r = rng(seed);
  const A = ['D', 'B:min', 'G', 'A', 'D', 'F#:min', 'G', 'A:7'].map(ch);
  const A2 = ['D', 'B:min', 'E:min', 'A', 'D', 'G', 'A:7', 'D'].map(ch);
  const B = ['G', 'A', 'F#:min', 'B:min', 'E:min', 'A', 'D', 'A:7'].map(ch);
  const mel = makeMelody(r, { scale: scaleOf([2, 4, 6, 7, 9, 11, 1], 66, 88), beats: 3, strong: [0], cells: [
    [[0, 2], [2, 1]], [[0, 1], [1, 1], [2, 1]], [[0, 1.5], [1.5, 0.5], [2, 1]], [[0, 3]], [[0, 0.5], [0.5, 0.5], [1, 1], [2, 1]], [[1, 1], [2, 1]] ] });
  const form = [{ l: 'A', intro: 1 }, { l: 'A', m: 1 }, { l: 'A2', m: 1 }, { l: 'B', m: 1 }, { l: 'A', m: 1 }, { l: 'B', m: 1 }, { l: 'A2', m: 1 }, { l: 'A2', end: 1 }];
  const piano = (o, f, t, dur, vol) => { const lo = f < 200; tone(o, f, t, dur, { type: 'triangle', vol, a: 0.004, tau: lo ? 0.9 : 0.65, rel: 0.3, cut: 3200, cut2: 900, send: 0.8 }); tone(o, f * 2, t, dur, { type: 'sine', vol: vol * 0.25, a: 0.003, tau: 0.25 }); };
  let mot;
  const s = song({ bpm: 84, beats: 3, form, mix: 1.78, room: { delay: 0.31, fb: 0.38, wet: 0.26, damp: 2200 }, play(o, t, sec, k, n, level) {
    const P = sec.l === 'A' ? A : sec.l === 'A2' ? A2 : B, c = P[k], b = s.beat;
    if (k === 0) mot = mel.section(sec.l);
    const root = bassOf(c, 38), last = sec.end && k === 7;
    if (last) { // hợp âm rải chậm kết bài
      [root - 12, root, root + 7, root + 12, root + 16, root + 19].forEach((m, i) => piano(o, mtof(m), t + i * 0.09, b * 3, 0.07));
      return;
    }
    piano(o, mtof(root), t, b * 2.8, 0.11);
    if (level > 1) piano(o, mtof(root - 12), t, b * 2.8, 0.06);
    const third = c.ints[1], fifth = 7, slow = sec.end || (sec.intro && k < 2);
    const lh = slow ? [[1, fifth], [2, 12 + third]] : [[0.5, fifth], [1, 12], [1.5, 12 + third], [2, 12], [2.5, fifth]];
    for (const [p, iv] of lh) piano(o, mtof(root + iv), t + p * b, b * 1.2, 0.045);
    if (sec.m) for (const nt of mel.bar(mot, k, c)) piano(o, mtof(nt.m), t + nt.pos * b + (r() - 0.5) * 0.012, nt.dur * b * 1.1, nt.end ? 0.08 : 0.075 + r() * 0.015);
  } });
  return s;
}

// 4. Cung Đình Hồng Ngọc: ngũ cung phương Đông 72 bpm (Rê – Mi – Fa thăng – La – Si), đàn tranh gảy có luyến, sáo trúc ngân rung,
// nền ngân dây (bồng), song lang, chuông nhỏ và cồng mỗi đoạn.
function east(seed) {
  const r = rng(seed), PENT = [2, 4, 6, 9, 11];
  const A = ['D', 'D', 'B:min', 'D', 'G', 'G', 'A', 'D'].map(ch).map((c) => ({ ...c, tones: c.tones.filter((p) => PENT.includes(p)) }));
  const B = ['G', 'G', 'D', 'D', 'E:min', 'B:min', 'A', 'D'].map(ch).map((c) => ({ ...c, tones: c.tones.filter((p) => PENT.includes(p)) }));
  const mel = makeMelody(r, { scale: scaleOf(PENT, 62, 86), beats: 4, strong: [0, 2], cells: [
    [[0, 1], [1, 0.5], [1.5, 0.5], [2, 2]], [[0, 2], [2, 1], [3, 1]], [[0, 0.5], [0.5, 0.5], [1, 1], [2, 1], [3, 1]], [[0, 3], [3, 1]], [[0, 1.5], [1.5, 0.5], [2, 2]], [] ] });
  const form = [{ l: 'A', intro: 1 }, { l: 'A', m: 'tranh' }, { l: 'B', m: 'sao' }, { l: 'A', m: 'tranh' }, { l: 'B', m: 'sao' }, { l: 'A', end: 1 }];
  const tranh = (o, f, t, dur, vol, bend = 0) => tone(o, f, t, dur, { type: 'triangle', vol, a: 0.003, tau: 0.55, rel: 0.2, cut: 4200, cut2: 1100, bend, vib: dur > 0.9 ? 0.012 : 0, send: 0.9 });
  const sao = (o, f, t, dur, vol) => { tone(o, f, t, dur, { type: 'sine', vol, a: 0.09, hold: true, rel: 0.18, vib: 0.009, send: 1 }); tone(o, f * 2, t, dur, { type: 'sine', vol: vol * 0.12, a: 0.12, hold: true, rel: 0.15 }); if (!WEAK) hiss(o, t, { type: 'bandpass', f: f * 2, q: 2, vol: vol * 0.25, a: 0.05, len: 0.12 }); };
  const scale = scaleOf(PENT, 62, 93);
  let mot;
  const s = song({ bpm: 72, form, mix: 1.5, room: { delay: 0.42, fb: 0.4, wet: 0.28, damp: 2400 }, play(o, t, sec, k, n, level) {
    const P = sec.l === 'A' ? A : B, c = P[k], b = s.beat;
    if (k === 0) { mot = mel.section(sec.l); gong(o, t, sec.intro ? 0.06 : 0.04, 73.4); }
    // Nền ngân: gốc + quãng năm (đổi theo đoạn), lọc thấp.
    if (k % 2 === 0) { const d = sec.l === 'A' ? 38 : 43; pad(o, [mtof(d), mtof(d + 7), mtof(d + 12)], t, s.bar * 2, { type: 'triangle', vol: 0.05, a: 1.2, rel: 2, cut: 600, det: 4 }); }
    // Vuốt đàn tranh đầu đoạn.
    if (k === 0 && !sec.end) for (let i = 0; i < 9; i++) tranh(o, mtof(scale[i + 2]), t + 0.15 + i * 0.055, 0.6, 0.03 + i * 0.002);
    const last = sec.end && k === 7;
    // Đệm tranh trầm: rải gốc – năm – tám mỗi phách (đoạn sáo dày hơn).
    if (!last) {
      const root = 50 + ((c.root - 50 + 120) % 12), pat = sec.m === 'sao' ? [0, 1, 1.5, 2, 3, 3.5] : [0, 1, 2, 3];
      pat.forEach((p, i) => tranh(o, mtof(root + [0, 7, 12, 7, 0, 7][i % 6]), t + p * b, b, 0.035));
    } else tranh(o, mtof(62), t, b * 4, 0.07, -2);
    // Song lang + chuông nhỏ.
    if (!(sec.intro && k < 2) && !last) { for (const p of level > 1 ? [0, 1.5, 2, 3, 3.5] : [0, 2.5]) wood(o, t + p * b, 0.05, 1250); if (k % 4 === 0) bell(o, 2349, t + 2 * b, { vol: 0.012, ratio: 1.41, index: 0.3, dur: 2 }); }
    if (sec.m) for (const nt of mel.bar(mot, k, c)) {
      if (sec.m === 'tranh') tranh(o, mtof(nt.m), t + nt.pos * b, nt.dur * b, 0.075, r() < 0.3 ? 2 : 0);
      else sao(o, mtof(nt.m + 12 > 90 ? nt.m : nt.m + 12), t + nt.pos * b, nt.dur * b * 0.95, 0.05);
    }
  } });
  return s;
}

// 5. Sảnh Ngọc Trai: ambient sang trọng 60 bpm, không trống: pad dài lọc mở / khép chậm, chuông FM thưa có vang, nền trầm sin.
function ambient(seed) {
  const r = rng(seed);
  const A = ['Eb:maj9', 'C:m9', 'Ab:maj9', 'Bb:sus'].map(ch);
  const B = ['G:m7', 'Ab:maj7', 'F:m9', 'Bb:sus'].map(ch);
  const form = [{ l: 'A', intro: 1 }, { l: 'A', b: 1 }, { l: 'B', b: 2 }, { l: 'A', b: 2 }, { l: 'B', b: 1 }, { l: 'A', end: 1 }];
  const notes = scaleOf([3, 5, 7, 10, 0], 72, 91);
  const s = song({ bpm: 60, form, mix: 0.7, room: { delay: 0.5, fb: 0.5, wet: 0.35, damp: 2000 }, play(o, t, sec, k, n, level) {
    const P = sec.l === 'A' ? A : B, c = P[k >> 1];
    if (k % 2 === 0) {
      const vc = voicing(c, 53, { max: WEAK ? 3 : 5 });
      pad(o, vc.map(mtof), t, s.bar * 2 + 0.5, { type: WEAK ? 'triangle' : 'sawtooth', vol: WEAK ? 0.03 : 0.018, a: 2.5, rel: 3, cut: 450, swell: 900, send: 1 });
      if (!(sec.intro && k < 2)) tone(o, mtof(bassOf(c, 36)), t, s.bar * 2, { type: 'sine', vol: 0.16, a: 2, hold: true, rel: 1.2 });
    }
    if (sec.end && k >= 6) return;
    const nb = (sec.b || 0) + (level > 1 ? 1 : 0) + (sec.intro && k >= 4 ? 1 : 0);
    for (let i = 0; i < nb; i++) { if (r() < 0.25) continue; let m = pick(r, notes); if (!c.pcs.includes(m % 12) && r() < 0.6) m = notes.find((x) => x >= m && c.pcs.includes(x % 12)) ?? m; bell(o, mtof(m), t + Math.floor(r() * 8) * 0.5, { vol: 0.03 + r() * 0.02, ratio: pick(r, [3.5, 2, 1.41]), index: 0.9, dur: 3.5, send: 1 }); }
    if (k === 4 && sec.l === 'B') tone(o, mtof(notes[notes.length - 1] + 5), t, s.bar, { type: 'sine', vol: 0.012, a: 1.5, hold: true, rel: 1, vib: 0.004, send: 1 });
  } });
  return s;
}

// 6. Bossa Lam Ngọc: bossa nova 132 bpm (cảm giác 2), La thứ / Son trưởng, guitar nylon đệm kiểu bossa, bass ngón cái, lắc, gõ vành, sáo hát.
function bossa(seed) {
  const r = rng(seed);
  const A = ['A:m7', 'D:9', 'G:maj7', 'C:maj7', 'F#:m7b5', 'B:7', 'E:m7', 'E:7'].map(ch);
  const B = ['A:m7', 'D:7', 'B:m7', 'E:7', 'A:m7', 'D:7', 'G:maj7', 'B:7b9'].map(ch);
  const mel = makeMelody(r, { scale: scaleOf([9, 11, 0, 2, 4, 6, 7], 69, 88), beats: 4, strong: [0, 2], cells: [
    [[0, 1.5], [1.5, 1], [2.5, 1.5]], [[0.5, 0.5], [1, 0.5], [1.5, 1.5], [3, 1]], [[0, 4]], [[1, 1], [2, 0.5], [2.5, 1.5]], [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 2.5]], [] ] });
  const GTR = [[[0, 1], [1.5, 1], [3, 1]], [[1, 1], [2.5, 1.5]]]; // nhịp bossa 2 ô nhịp
  const form = [{ l: 'A', intro: 1 }, { l: 'A', m: 1 }, { l: 'A', m: 1 }, { l: 'B', m: 1 }, { l: 'A', m: 1 }, { l: 'B', m: 1 }, { l: 'A', m: 1 }, { l: 'A', end: 1 }];
  let mot;
  const s = song({ bpm: 132, form, mix: 1.0, room: { delay: 0.34, fb: 0.28, wet: 0.2 }, play(o, t, sec, k, n, level) {
    const P = sec.l === 'A' ? A : B, c = sec.end && k === 7 ? ch('A:m9') : P[k], b = s.beat;
    if (k === 0) mot = mel.section(sec.l);
    const last = sec.end && k === 7;
    const vc = voicing(c, 52, { rootless: true, max: 4 });
    for (const [p, d] of (last ? [[0, 4]] : GTR[n % 2])) stab(o, vc.map(mtof), t + p * b, d * b, { type: 'triangle', vol: 0.045, a: 0.003, tau: last ? 1.2 : 0.3, rel: 0.08, cut: 1900, cut2: 1000, strum: 0.012, send: 0.6 });
    const root = bassOf(c, 40) - 12 < 33 ? bassOf(c, 40) : bassOf(c, 40) - 12;
    if (!(sec.intro && k < 4)) {
      const bl = last ? [[0, root, 4]] : [[0, root, 1.4], [1.5, root, 0.4], [2, root + 7, 1.4], [3.5, root + 7, 0.4]];
      for (const [p, m, d] of bl) tone(o, mtof(m), t + p * b, d * b, { type: 'triangle', vol: 0.22, a: 0.005, tau: 0.35, cut: 650 });
      if (!last) for (const p of [0, 2]) kick(o, t + p * b, 0.18, { f0: 80, f1: 50, len: 0.25 });
    }
    if (!last) {
      for (let p = 0; p < 4; p += 0.5) hiss(o, t + p * b, { type: 'bandpass', f: 6500, q: 1.2, vol: [0.022, 0.01, 0.016, 0.01][(p * 2) % 4] * (level > 1 ? 1.3 : 1), a: 0.015, len: 0.06 });
      if (!(sec.intro && k < 2)) for (const p of n % 2 ? [1, 2] : [0, 1.5, 3]) wood(o, t + p * b, 0.03, 1700);
    }
    if (sec.m) for (const nt of mel.bar(mot, k, c)) tone(o, mtof(nt.m), t + nt.pos * b, nt.dur * b * 0.92, { type: 'sine', vol: 0.06, a: 0.05, hold: true, rel: 0.12, vib: 0.007, send: 0.8 });
  } });
  return s;
}

// 7. Chợ Thương Nhân: dân ca phục hưng nhịp 6/8 (66 nhịp chấm / phút), Rê Dorian, đàn lute rải, trống khung, sáo dọc.
function lute(seed) {
  const r = rng(seed);
  const A = ['D:min', 'C', 'D:min', 'A:min', 'F', 'C', 'D:min', 'A:min'].map(ch);
  const B = ['F', 'C', 'G', 'D:min', 'Bb', 'C', 'A', 'D:min'].map(ch);
  const mel = makeMelody(r, { scale: scaleOf([2, 4, 5, 7, 9, 11, 0], 67, 88), beats: 6, strong: [0, 3], cells: [
    [[0, 2], [2, 1], [3, 3]], [[0, 1], [1, 1], [2, 1], [3, 2], [5, 1]], [[0, 3], [3, 1.5], [4.5, 0.5], [5, 1]], [[0, 6]], [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1]], [[3, 3]] ] });
  const form = [{ l: 'A', intro: 1 }, { l: 'A', m: 1 }, { l: 'A', m: 1 }, { l: 'B', m: 1 }, { l: 'A', m: 1 }, { l: 'B', m: 1 }, { l: 'A', m: 1 }, { l: 'A', end: 1 }];
  let mot;
  const s = song({ bpm: 200, beats: 6, form, mix: 1.95, room: { delay: 0.3, fb: 0.3, wet: 0.2 }, play(o, t, sec, k, n, level) {
    const P = sec.l === 'A' ? A : B, c = P[k], b = s.beat;
    if (k === 0) mot = mel.section(sec.l);
    const root = bassOf(c, 43), last = sec.end && k === 7;
    const arp = last ? [[0, 0]] : [[0, 0], [1, 7], [2, 12], [3, 12 + c.ints[1]], [4, 12], [5, 7]];
    for (const [p, iv] of arp) tone(o, mtof(root + iv), t + p * b, last ? b * 6 : b * 1.6, { type: 'sawtooth', vol: p ? 0.028 : 0.04, a: 0.003, tau: last ? 1 : 0.28, rel: 0.1, cut: 2300, cut2: 700, send: 0.7 });
    if (last) { tone(o, mtof(root + 12 + c.ints[1]), t + 0.05, b * 6, { type: 'sawtooth', vol: 0.03, a: 0.003, tau: 1, cut: 2000, cut2: 700 }); return; }
    if (!(sec.intro && k < 2)) {
      for (const p of [0, 3]) kick(o, t + p * b, 0.24, { f0: 90, f1: 58, len: 0.3 });
      for (const p of [2, 5]) hiss(o, t + p * b, { type: 'bandpass', f: 1300, q: 1, vol: 0.05, len: 0.07 });
      if (!WEAK) hiss(o, t + 4 * b, { type: 'bandpass', f: 1300, q: 1, vol: 0.02, len: 0.05 });
      if (level > 1) for (let p = 0; p < 6; p++) hiss(o, t + p * b, { f: 8500, vol: p % 3 ? 0.01 : 0.018, a: 0.004, len: 0.09 }); // trống lục lạc vòng cuối
    }
    if (sec.m) for (const nt of mel.bar(mot, k, c)) tone(o, mtof(nt.m), t + nt.pos * b, nt.dur * b * 0.9, { type: 'triangle', vol: 0.065, a: 0.025, hold: true, rel: 0.08, cut: 3200, vib: nt.dur >= 2 ? 0.006 : 0, send: 0.6 });
  } });
  return s;
}

// ---------- Danh sách và bộ điều phối ----------
// `make(seed)` trả bài mới (giai điệu khác mỗi lần phát); 'epic' là bài gốc trong sfx.js (lặp vô hạn), cho chạy ~2 phút rồi đổi.
export const TRACKS = [
  { id: 'epic', name: 'Đế Chế Đá Quý', style: 'epic taiko (bài gốc)', len: 120 },
  { id: 'spl_jazz', name: 'Lounge Hổ Phách', style: 'jazz lounge swing', make: jazz },
  { id: 'spl_lofi', name: 'Lo-fi Lục Bảo', style: 'lo-fi hip hop', make: lofi },
  { id: 'spl_piano', name: 'Dạ Khúc Kim Cương', style: 'piano cổ điển 3/4', make: nocturne },
  { id: 'spl_east', name: 'Cung Đình Hồng Ngọc', style: 'ngũ cung phương Đông', make: east },
  { id: 'spl_ambient', name: 'Sảnh Ngọc Trai', style: 'ambient sang trọng', make: ambient },
  { id: 'spl_bossa', name: 'Bossa Lam Ngọc', style: 'bossa nova', make: bossa },
  { id: 'spl_lute', name: 'Chợ Thương Nhân', style: 'dân ca phục hưng 6/8', make: lute },
];
const BY = Object.fromEntries(TRACKS.map((x) => [x.id, x]));
export const isOurs = (id) => !!id && Object.hasOwn(BY, id);

let cur = null, bag = [], startAt = 0, len = 0, iv = null, lvl = 1;
function nextId() {
  if (!bag.length) {
    bag = TRACKS.map((x) => x.id);
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    if (bag[0] === cur) bag.push(bag.shift()); // không lặp liền kề khi sang vòng xáo mới
  }
  return bag.shift();
}
function tick() {
  if (!cur || music.track !== cur) { clearInterval(iv); iv = null; if (music.track !== cur) cur = null; return; } // máy hát / game khác giữ kênh, hoặc đã tắt
  if (performance.now() - startAt > len * 1000) play();
}
// Phát bài `id` (bỏ trống: bài kế trong túi xáo). Bài cũ tắt dần, bài mới vào dần (sfx.js).
export function play(id = null) {
  if (!music.enabled) return;
  id = id && BY[id] ? id : nextId();
  if (id === cur && music.track === cur) id = nextId();
  const def = BY[id];
  let l = def.len;
  if (def.make) { const tr = def.make((Math.random() * 2 ** 32) >>> 0); music.addTrack(id, tr); l = tr.len + 1.5; }
  music.setLevel(lvl, id);
  cur = id; len = l; startAt = performance.now();
  music.start(id);
  if (!iv) iv = setInterval(tick, 1000);
}
export const next = () => play();
export function stop() { clearInterval(iv); iv = null; if (isOurs(music.track)) music.stop(); cur = null; }
export function setLevel(n) { lvl = n; if (cur) music.setLevel(n, cur); }
// Tên bài Splendor đang phát (null nếu không phát / kênh nhạc đang thuộc máy hát hay game khác).
export function current() { const t = music.track; return isOurs(t) ? BY[t].name : null; }
