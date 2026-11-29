// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Nhạc Boss nhảy Audition (thiết kế gym 29.7): 10 bài Kevin MacLeod (incompetech.com, CC BY 4.0; nguồn + đoạn cắt: sounds/boss/).
// File sounds/boss/<file>.mp3 (~1 MB, ~90 s, phách 0 = đầu file), chỉ tải khi đứng vào chỗ đánh Boss (chunk st/bossDance.js), không nhúng bundle.
// Phát qua kênh nhạc chung (music.addTrack, src/sfx.js): theo nút 🎵, nhỏ nhạc khi PERFECT ×5 (music.duck), nhạc game khác nhường.
// Đồng hồ bossClock = giây kể từ phách 0 (trừ độ trễ loa) như swimClock, để bộ máy seq.js chấm theo nhạc thật. Lượt dài hơn đoạn cắt thì lặp khít (len = số ô nhịp nguyên).
import { music, kit } from '../sfx.js';
import { BOSS_TRACKS, pickBossTrack } from './engines/danceBoss.js';

const DIR = 'sounds/boss/';
const buf = {}, bad = {}; // id → Promise<AudioBuffer | null> (.b khi xong); bad: tải lỗi, không thử lại trong phiên (im lặng, seq.js chạy giờ máy)
let origin = null, last = null, next = null;
function load(tr) {
  if (!tr || bad[tr.id] || !music.enabled || typeof document === 'undefined') return null; // node (scripts/check-*) không tải
  return (buf[tr.id] ||= fetch(DIR + tr.file + '.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
    .then((ab) => new Promise((res, rej) => { const c = kit.audio(); if (!c) return rej(new Error('no audio')); c.decodeAudioData(ab, res, rej); }))
    .then((b) => (buf[tr.id].b = b), (err) => { console.warn('[gym] nhạc Boss', tr.file, err?.message || err); bad[tr.id] = 1; return null; }));
}
// Bài của lượt tới: bốc trước (không trùng bài vừa nghe) và tải sẵn lúc chunk nạp (đứng vào chỗ Boss), để đếm ngược 3‑2‑1 đã có nhạc.
export function nextBossTrack() { const t = next || pickBossTrack(last); next = null; last = t.id; return t; }
export function preloadBoss() { next ||= pickBossTrack(last); load(next); }

for (const tr of BOSS_TRACKS) {
  music.addTrack(tr.id, {
    bar: 0.25,
    schedule(t, _n, _l, bus) {
      if (bus.src) return 3600; // đã phát: không gọi lại
      const b = buf[tr.id]?.b; if (!b) { if (bad[tr.id]) return 3600; load(tr); return 0.25; } // chưa tải xong: thử lại sau 0,25 s (đồng hồ null → seq.js chạy giờ máy, khớp lại khi nhạc vào)
      const s = kit.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0; s.loopEnd = Math.min(tr.len, b.duration);
      s.connect(bus); s.start(t, 0); bus.src = s; origin = { id: tr.id, t };
      return 3600;
    },
    stop(bus) { try { bus?.src?.stop(kit.ctx.currentTime + 1.5); } catch { /* đã dừng */ } return 0.25; },
  });
}
export function startBossMusic(tr) { if (!tr || music.track === tr.id) return; origin = null; load(tr); music.start(tr.id); }
export function stopBossMusic(tr) { if (tr) music.stop(tr.id); origin = null; }
export function bossClock(tr) {
  const c = kit.ctx;
  if (!tr || !origin || origin.id !== tr.id || music.track !== tr.id || !c || c.state !== 'running') return null;
  return c.currentTime - (c.outputLatency || c.baseLatency || 0) - origin.t;
}
