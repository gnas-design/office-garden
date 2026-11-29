// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 6 bản nhạc nền (4 bản đầu + Tia Chớp 136, Trăng Đáy Hồ 122 theo thiết kế 3.7f) cho quest bơi kiểu Audition: tự sáng tác, tổng hợp Web Audio (không file, không bản quyền), 120–130 BPM
// ô nhịp 4 phách, lặp 4 ô. Đăng ký vào music chung (src/sfx.js) nên theo nút 🎵, tắt được, tự dừng máy hát khi phát.
// Mỗi bài = một bảng tham số nhỏ + một hàm lịch chung (bass + trống + giai điệu ngắn). Ghi lại mốc phách 0 trên đồng hồ AudioContext
// (swimClock) để bộ máy S chấm Perfect đúng theo nhạc thật, kể cả khi khung hình chậm.
import { music, kit } from '../sfx.js';

const { note, hiss } = kit;
const st = (root, s) => root * Math.pow(2, s / 12);
// prog: nốt gốc mỗi ô (nửa cung so với root). bass / lead: 8 móc đơn mỗi ô (nửa cung so với nốt gốc ô, null = nghỉ).
export const SWIM_TRACKS = [
  { id: 'swimWave', name: 'Sóng Xanh', bpm: 120, root: 110, prog: [0, -4, 3, -2], bass: [0, null, 0, 12, 0, null, 0, 12], hat: 'off', clap: 1,
    lead: [12, null, 15, null, 19, 17, 15, null], leadType: 'triangle' },
  { id: 'swimStroke', name: 'Sải Tay', bpm: 124, root: 98, prog: [0, 0, 5, 3], bass: [0, 12, 0, 12, 0, 12, 0, 12], hat: '16', clap: 1,
    lead: [null, 7, null, 12, null, 10, 7, null], leadType: 'square' },
  { id: 'swimDeep', name: 'Lặn Sâu', bpm: 126, root: 87.31, prog: [0, 3, -2, 5], bass: [0, null, null, 0, null, null, 7, null], hat: 'off', clap: 0,
    lead: [19, null, null, 17, null, null, 15, null], leadType: 'sine', pad: 1 },
  { id: 'swimFinish', name: 'Về Đích', bpm: 130, root: 116.54, prog: [0, -2, -4, -5], bass: [0, 0, 12, 0, 0, 12, 0, 12], hat: '16', clap: 1,
    lead: [12, 15, 19, 15, 12, 15, 19, 22], leadType: 'sawtooth' },
  { id: 'swimBolt', name: 'Tia Chớp', bpm: 136, root: 110, prog: [0, 0, -2, 3], bass: [0, 0, 12, 0, 0, 12, 0, 12], hat: '16', clap: 2,
    lead: [0, 7, 12, 15, 19, 15, 12, 7], leadType: 'sawtooth', every: 1 },
  { id: 'swimMoon', name: 'Trăng Đáy Hồ', bpm: 122, root: 82.41, prog: [0, -4, 3, -2], bass: [0, null, null, null, 7, null, null, null], hat: 'off', clap: 0, soft: 1,
    lead: [19, null, null, null, 15, null, null, null], leadType: 'sine', pad: 1 },
];
// Bài theo BPM (dạng bơi / đoạn hỗn hợp đặt BPM; bơi đêm luôn Trăng Đáy Hồ).
export const trackOf = (bpm, night) => (night && SWIM_TRACKS.find((t) => t.id === 'swimMoon')) || SWIM_TRACKS.reduce((a, t) => (Math.abs(t.bpm - bpm) < Math.abs(a.bpm - bpm) ? t : a));

let origin = null; // { id, t } mốc phách 0 (giây, đồng hồ AudioContext) của bài đang phát
function schedule(tr) {
  const B = 60 / tr.bpm;
  return (t, n, _lvl, bus) => {
    if (n === 0) origin = { id: tr.id, t };
    const r = st(tr.root, tr.prog[n % tr.prog.length]), o = { out: bus, t0: t };
    for (let b = 0; b < 4; b++) { // trống: kick mỗi phách, clap phách 2 và 4
      note(150, { ...o, at: b * B, dur: 0.16, vol: tr.soft ? 0.25 : 0.55, to: 45 });
      if (tr.clap && (b % 2 || tr.clap > 1)) hiss({ ...o, at: b * B, dur: 0.09, vol: 0.18, f: 1500, q: 0.8 });
    }
    const hats = tr.hat === '16' ? 16 : 4;
    for (let i = 0; i < hats; i++) hiss({ ...o, at: tr.hat === '16' ? (i * B) / 4 : i * B + B / 2, dur: 0.03, vol: tr.hat === '16' && i % 2 ? 0.035 : 0.06, type: 'highpass', f: 7000 });
    tr.bass.forEach((s, i) => { if (s != null) note(st(r, s) / 2, { ...o, at: (i * B) / 2, dur: B * 0.42, type: 'triangle', vol: 0.32 }); });
    if (n % 2 === 1 || tr.every || tr.id === 'swimFinish') tr.lead.forEach((s, i) => { if (s != null) note(st(r, s) * 2, { ...o, at: (i * B) / 2, dur: B * 0.4, type: tr.leadType, vol: tr.leadType === 'sine' ? 0.12 : 0.05 }); });
    if (tr.pad) for (const s of [0, 3, 7]) note(st(r, s) * 2, { ...o, dur: 4 * B, type: 'sine', vol: 0.04, attack: 0.4 });
  };
}
for (const tr of SWIM_TRACKS) music.addTrack(tr.id, { bar: (4 * 60) / tr.bpm, schedule: schedule(tr) });

export function startSwimMusic(tr) { if (!tr || music.track === tr.id) return; origin = null; music.start(tr.id); }
export function stopSwimMusic(tr) { if (tr) music.stop(tr.id); origin = null; }
// Giây kể từ phách 0 của bài (đã trừ độ trễ loa), hoặc null khi nhạc không phát (tắt 🎵 / chưa được phép phát).
export function swimClock(tr) {
  const c = kit.ctx;
  if (!tr || !origin || origin.id !== tr.id || music.track !== tr.id || !c || c.state !== 'running') return null;
  return c.currentTime - (c.outputLatency || c.baseLatency || 0) - origin.t;
}
