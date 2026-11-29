// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bộ máy lượt Boss chung NHẢY AUDITION (thiết kế gym, "lấy nguyên bộ của bơi apply cho đánh boss"): bọc nguyên engines/seq.js (bộ máy bơi
// dãy mũi tên + Space đúng phách, ô đỏ bấm ngược, bấm sai được gõ lại, kho phím swimKeys theo mức 1 → 5, FINISH 2 phím) ở dạng đứng tại chỗ (q.noLane:
// không làn, không ô quay đầu) và không thua giữa chừng (q.noFail). Thuần JS (không DOM) để scripts/check-gym-boss.mjs chạy được.
// Sát thương (cú vào Boss, gửi một lần gym:bossHit khi hết lượt như cũ, máy chủ cắt trần 100): HOÀN HẢO 8, TỐT 5, MISS 0, FINISH HOÀN HẢO 16 / TỐT 8 (lượt nhảy dài hơn, Boss còn khó → ×~1,6 so với 5 / 3 / 10 / 5 của thiết kế)
// combo ≥ 5 HOÀN HẢO liền: +1 mỗi nhịp HOÀN HẢO từ nhịp thứ 5. Lượt hoàn hảo 16 × 8 + 12 + 16 = 156, lượt trung bình 101 (cắt 100 ở máy, trần máy chủ 100 không đổi); 9 000 máu ≈ 90 lượt trung bình.
import { make as seqMake } from './seq.js';
export const DANCE_N = 16; // = BOSS_DANCE_Q.n (src/gym/bossDanceQ.js, quest nằm trong chunk boss.js)
export const DANCE_DMG = { perfect: 8, good: 5, miss: 0, finp: 16, fing: 8 };
export const DANCE_COMBO_AT = 5, DANCE_COMBO_PLUS = 1;
// (Cũ, trước 13/11 chiều) 5 bài ngày của bơi (bỏ "Trăng Đáy Hồ" vì là bài đêm); Boss nhảy nay dùng BOSS_TRACKS bên dưới.
export const NIGHT_TRACK = 'swimMoon';
export const dayTracks = (list) => list.filter((t) => t.id !== NIGHT_TRACK);
export const pickTrack = (list, rnd = Math.random) => { const d = dayTracks(list); return d[Math.floor(rnd() * d.length) % d.length]; };
// 13/11 (thiết kế gym 29.7, đã duyệt): Boss nhảy đổi sang 10 bài Kevin MacLeod (CC BY 4.0, file sounds/boss/<file>.mp3 ≈ 1 MB, đoạn ~90 s cắt đúng phách 0).
// len = độ dài đoạn = số ô nhịp nguyên (lặp khít lưới phách nếu lượt dài hơn).
export const BOSS_TRACKS = [
  ['dance-monster', 'Dance Monster', 120], ['voltaic', 'Voltaic', 120], ['delightful-d', 'Delightful D', 120], ['special-spotlight', 'Special Spotlight', 126],
  ['rhinoceros', 'Rhinoceros', 126], ['motivator', 'Motivator', 126], ['enter-the-party', 'Enter the Party', 120], ['ether-disco', 'Ether Disco', 120],
  ['cognitive-dissonance', 'Cognitive Dissonance', 120], ['long-time-coming', 'Long Time Coming', 120],
].map(([file, name, bpm]) => ({ id: 'boss_' + file, file, name, bpm, len: (bpm === 120 ? 45 : 47) * 240 / bpm }));
export const bossCredit = (t) => `"${t.name}" Kevin MacLeod (incompetech.com) · Licensed under Creative Commons: By Attribution 4.0 · creativecommons.org/licenses/by/4.0/`;
// Bốc ngẫu nhiên, không trùng bài vừa nghe (prev = id).
export const pickBossTrack = (prev, rnd = Math.random, list = BOSS_TRACKS) => { const d = list.filter((t) => t.id !== prev); return d[Math.floor(rnd() * d.length) % d.length]; };
// Cú của một nhịp theo kết quả chấm (k: 'perfect' | 'good' | 'miss' | 'finp' | 'fing', combo sau nhịp đó).
export const danceDmgOf = (k, combo = 0) => (DANCE_DMG[k] ?? 0) + (k === 'perfect' && combo >= DANCE_COMBO_AT ? DANCE_COMBO_PLUS : 0);

// Điệu đang nhảy theo số phách từ đầu bài (32 phách / điệu, off = điệu đầu ngẫu nhiên 0..n−1): { d (0..n−1), u (0..1) }.
// Đầu bài đồng hồ nhạc có thể âm (trừ độ trễ loa) → kẹp beats ≥ 0, chỉ số luôn dương (QA FAIL 13/11: DANCES[-1]).
export const danceSlot = (beats, off = 0, n = 6) => { const b = Math.max(0, Number.isFinite(beats) ? beats : 0), slot = Math.floor(b / 32); return { d: (((off + slot) % n) + n) % n, u: (b - slot * 32) / 32 }; };

// o.track = bài đã bốc ({ bpm }); o.hit?(k, n, combo) mỗi nhịp có kết quả (trạm diễn sóng nhạc / Boss trúng đòn). o.onb: tập thử, 0 cú.
export function make(q, o, rnd = Math.random) {
  const judge = o.judge;
  let e = null;
  const o2 = { ...o, judge: (k, combo) => { if (e && !o.onb && k in DANCE_DMG) { const n = danceDmgOf(k, combo); e.dmg += n; e.last = { k, n, combo, at: e.t }; o.hit?.(k, n, combo); } judge?.(k, combo); } };
  e = seqMake({ ...q, n: q.n || DANCE_N, style: 'free', bpm: o.track?.bpm || q.bpm || 124, noLane: 1, noFail: 1, finish: true, legs: undefined }, o2, rnd);
  e.dmg = 0; e.last = null; e.useDown = true; // ↓ dùng trong dãy (lõi chỉ cho ↓ khi bộ máy khai useDown / eng 's')
  return e;
}
