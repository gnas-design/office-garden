// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Nhạc theo trạm (thiết kế 13.7 ý 9): mỗi trạm (trừ bơi đã có 6 bài riêng ở swimMusic.js) 2 bản tổng hợp Web Audio cùng khuôn SWIM_TRACKS,
// bài đổi theo ngày (dayNo % 2). Đăng ký vào music chung (src/sfx.js) nên theo nút 🎵, tắt được, tự dừng máy hát khi phát. Không file, không mạng.
import { music, kit } from '../sfx.js';

const { note, hiss } = kit;
const st = (root, s) => root * Math.pow(2, s / 12);
// prog: nốt gốc mỗi ô; bass / lead: 8 móc đơn mỗi ô (null = nghỉ). kick: '4' mỗi phách · '2' phách 1 & 3 · 'row' trống thuyền rồng (phách 1 mạnh).
export const STATION_TRACKS = {
  run: [
    { id: 'gRun1', name: 'Đường Chạy', bpm: 128, root: 110, prog: [0, 0, -2, 3], bass: [0, 12, 0, 12, 0, 12, 0, 12], lead: [12, null, 15, 12, 19, null, 17, 15], leadType: 'square', hat: 16, kick: '4' },
    { id: 'gRun2', name: 'Nước Rút', bpm: 136, root: 98, prog: [0, 3, 5, 3], bass: [0, 0, 12, 0, 0, 12, 0, 12], lead: [7, 12, 7, 15, 7, 12, 19, 15], leadType: 'sawtooth', hat: 16, kick: '4' },
  ],
  bike: [
    { id: 'gBike1', name: 'Leo Đèo', bpm: 118, root: 87.31, prog: [0, -4, -2, 0], bass: [0, null, 0, 7, 0, null, 0, 7], lead: [12, null, null, 15, null, 12, 10, null], leadType: 'triangle', hat: 4, kick: '4' },
    { id: 'gBike2', name: 'Đổ Dốc', bpm: 126, root: 103.83, prog: [0, 5, 3, -2], bass: [0, 12, null, 12, 0, 12, null, 12], lead: [19, 17, 15, null, 19, 17, 22, null], leadType: 'square', hat: 16, kick: '4' },
  ],
  row: [
    { id: 'gRow1', name: 'Trống Thuyền Rồng', bpm: 108, root: 73.42, prog: [0, 0, 3, -2], bass: [0, null, null, null, 7, null, null, null], lead: [12, null, 12, null, 15, null, 10, null], leadType: 'triangle', hat: 0, kick: 'row' },
    { id: 'gRow2', name: 'Sông Dài', bpm: 112, root: 82.41, prog: [0, -4, 3, -5], bass: [0, null, 0, null, 7, null, 5, null], lead: [null, 15, null, 19, null, 17, null, 12], leadType: 'sine', hat: 4, kick: 'row', pad: 1 },
  ],
  lift: [
    { id: 'gLift1', name: 'Sắt Thép', bpm: 96, root: 65.41, prog: [0, 0, -2, -4], bass: [0, null, 0, null, 0, 3, null, 0], lead: [12, null, null, null, 10, null, 7, null], leadType: 'sawtooth', hat: 4, kick: '2' },
    { id: 'gLift2', name: 'Gồng Lên', bpm: 100, root: 73.42, prog: [0, 3, 0, 5], bass: [0, null, 12, null, 0, null, 12, 10], lead: [null, null, 15, null, null, null, 19, 17], leadType: 'square', hat: 4, kick: '2' },
  ],
  legs: [
    { id: 'gLegs1', name: 'Ngày Chân', bpm: 104, root: 77.78, prog: [0, -2, -4, -2], bass: [0, 0, null, 0, 0, 0, null, 7], lead: [12, null, 12, 15, null, 12, null, 10], leadType: 'square', hat: 4, kick: '4' },
    { id: 'gLegs2', name: 'Squat Nhảy', bpm: 112, root: 92.5, prog: [0, 5, 7, 5], bass: [0, 12, 0, 12, 0, 12, 0, 12], lead: [19, null, 15, null, 12, null, 15, 19], leadType: 'triangle', hat: 16, kick: '4' },
  ],
  box: [
    { id: 'gBox1', name: 'Võ Sĩ', bpm: 120, root: 82.41, prog: [0, 0, 1, -1], bass: [0, null, 0, 0, null, 0, null, 12], lead: [12, 13, 12, null, 15, null, 13, null], leadType: 'sawtooth', hat: 16, kick: '4' },
    { id: 'gBox2', name: 'Bao Cát', bpm: 128, root: 98, prog: [0, -2, 3, 1], bass: [0, 0, 12, 0, 0, 12, 0, 0], lead: [null, 12, null, 15, null, 19, 17, null], leadType: 'square', hat: 16, kick: '4' },
  ],
};
function schedule(tr) {
  const B = 60 / tr.bpm;
  return (t, n, _lvl, bus) => {
    const r = st(tr.root, tr.prog[n % tr.prog.length]), o = { out: bus, t0: t };
    for (let b = 0; b < 4; b++) {
      if (tr.kick === '4' || (tr.kick === '2' && b % 2 === 0) || tr.kick === 'row') note(tr.kick === 'row' && b === 0 ? 110 : 150, { ...o, at: b * B, dur: tr.kick === 'row' ? 0.28 : 0.16, vol: tr.kick === 'row' && b ? 0.3 : 0.55, to: 42 });
      if (b % 2) hiss({ ...o, at: b * B, dur: 0.09, vol: 0.16, f: 1500, q: 0.8 });
    }
    for (let i = 0; i < tr.hat; i++) hiss({ ...o, at: tr.hat === 16 ? (i * B) / 4 : i * B + B / 2, dur: 0.03, vol: tr.hat === 16 && i % 2 ? 0.03 : 0.055, type: 'highpass', f: 7000 });
    tr.bass.forEach((s, i) => { if (s != null) note(st(r, s) / 2, { ...o, at: (i * B) / 2, dur: B * 0.42, type: 'triangle', vol: 0.3 }); });
    if (n % 2 === 1) tr.lead.forEach((s, i) => { if (s != null) note(st(r, s) * 2, { ...o, at: (i * B) / 2, dur: B * 0.4, type: tr.leadType, vol: tr.leadType === 'sine' ? 0.12 : 0.045 }); });
    if (tr.pad) for (const s of [0, 3, 7]) note(st(r, s) * 2, { ...o, dur: 4 * B, type: 'sine', vol: 0.035, attack: 0.4 });
  };
}
for (const list of Object.values(STATION_TRACKS)) for (const tr of list) music.addTrack(tr.id, { bar: (4 * 60) / tr.bpm, schedule: schedule(tr) });

export const stationTrack = (type, dayNo) => { const l = STATION_TRACKS[type]; return l ? l[((dayNo % l.length) + l.length) % l.length] : null; };
let cur = null;
export function startStationMusic(type, dayNo) { const tr = stationTrack(type, dayNo); if (!tr) return null; cur = tr.id; music.start(tr.id); return tr; }
export function stopStationMusic() { if (cur) music.stop(cur); cur = null; }
