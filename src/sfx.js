// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Hiệu ứng âm thanh game, tổng hợp bằng Web Audio (không cần file âm thanh). Dùng chung một AudioContext, tạo lúc
// phát lần đầu; trình duyệt chỉ cho phát sau khi người dùng đã bấm phím / chuột trên trang, nên tiếng đầu tiên
// trước đó có thể bị nuốt. Tab ẩn vẫn phát được (dùng cho báo "tới lượt" khi người chơi đang ở tab khác).
// Bật/tắt lưu theo từng máy (localStorage), mặc định bật.
const KEY = 'office-garden-sfx';
let ctx = null, master = null, mFilter = null, mDuck = null;
// Đường ra tạm cho một lần play (sfx.playVol): tiếng của một game đi qua gain riêng (âm lượng riêng, vd. "🔊 Hành động" Splendor), không đổi loa chung.
let route = null, volBus = null;
let duckEnd = 0, duckLvl = 1, duckTc = 0.1; // lần hạ nhạc đang chạy: mức, mốc bắt đầu hồi, hằng số thời gian hồi
let on = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
    // Đường nhạc nền cố định: bài đang phát → lọc (bóp nghẹt lúc K.O.) → hạ âm (nhường chỗ cho đòn mạnh) → loa chung.
    mFilter = ctx.createBiquadFilter(); mFilter.type = 'lowpass'; mFilter.frequency.value = 20000;
    mDuck = ctx.createGain();
    mFilter.connect(mDuck).connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// Một nốt: tần số f (Hz), bắt đầu sau `at` giây, dài `dur` giây, dạng sóng, âm lượng, trượt tần số tới `to`, thời gian vào `attack`.
function note(f, { at = 0, dur = 0.15, type = 'sine', vol = 0.6, to = null, attack = 0.012, out = null, t0 = null } = {}) {
  const t = (t0 ?? ctx.currentTime) + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
  o.connect(g).connect(out || route || master);
  o.start(t);
  o.stop(t + dur + 0.05);
}
// Tiếng ồn trắng 1 s, tạo một lần cho mỗi AudioContext rồi dùng chung (tiếng vung đòn, va đập, trống, đám đông).
let noiseBuf = null;
function noise() {
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
// Một tiếng ồn qua bộ lọc `type` ở tần số f (trượt tới `to`), dài `dur`, âm lượng `vol`, ra `out` (mặc định loa chung).
function hiss({ at = 0, dur = 0.1, vol = 0.4, type = 'bandpass', f = 1000, to = null, q = 1, attack = 0.004, out = null, t0 = null } = {}) {
  const t = (t0 ?? ctx.currentTime) + at;
  const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise(); src.loop = true; // bộ đệm 1 s: lặp để tiếng dài hơn không bị cắt cụt
  fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
  src.connect(fl).connect(g).connect(out || route || master);
  src.start(t, Math.random() * 0.6);
  src.stop(t + dur + 0.05);
}

const SOUNDS = {
  // Lấy token: vài tiếng "keng" đá quý (n = số token, tối đa 3).
  gems: (n = 3) => { for (let i = 0; i < Math.min(3, n); i++) note(1800 + i * 260, { at: i * 0.07, dur: 0.12, type: 'triangle', vol: 0.35 }); },
  // Mua thẻ: hợp âm rải đi lên.
  buy: () => [523, 659, 784].forEach((f, i) => note(f, { at: i * 0.06, dur: 0.22, type: 'triangle', vol: 0.45 })),
  // Giữ thẻ: tiếng lật bài ngắn + 1 tiếng vàng.
  reserve: () => { note(420, { dur: 0.08, type: 'square', vol: 0.12, to: 220 }); note(1400, { at: 0.09, dur: 0.14, type: 'triangle', vol: 0.3 }); },
  // Quý tộc ghé thăm: kèn nhỏ.
  noble: () => [392, 523, 659, 784].forEach((f, i) => note(f, { at: 0.25 + i * 0.09, dur: 0.25, type: 'sawtooth', vol: 0.18 })),
  // Tới lượt mình: "ding-dong" rõ, nghe được cả khi đang ở tab khác.
  turn: () => { note(988, { dur: 0.35, vol: 0.7 }); note(1319, { at: 0.18, dur: 0.5, vol: 0.7 }); },
  // Sắp hết giờ lượt: tích-tắc ngắn mỗi giây.
  tick: () => note(1200, { dur: 0.05, type: 'square', vol: 0.15 }),
  // Có người vào bàn / bắt đầu ván.
  join: () => note(660, { dur: 0.12, type: 'triangle', vol: 0.35 }),
  start: () => [440, 554, 659, 880].forEach((f, i) => note(f, { at: i * 0.08, dur: 0.2, type: 'triangle', vol: 0.4 })),
  // Thắng / hết ván.
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(f, { at: i * 0.12, dur: 0.3, type: 'triangle', vol: 0.5 })),
  end: () => [392, 330, 262].forEach((f, i) => note(f, { at: i * 0.16, dur: 0.3, type: 'triangle', vol: 0.4 })),
  // Splendor: nhấc thẻ khỏi bàn (tiếng giấy lướt nhẹ) và một viên đá chạm kho (keng ngắn, cao dần theo viên thứ k).
  lift: () => hiss({ dur: 0.16, vol: 0.18, type: 'bandpass', f: 2600, to: 1200, q: 0.8 }),
  gem1: (k = 0) => note(1800 + Math.min(k, 4) * 200, { dur: 0.1, type: 'triangle', vol: 0.32 }),

};

export const sfx = {
  get on() { return on; },
  toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* chế độ riêng tư */ }
    if (on) sfx.play('join');
    return on;
  },
  has: (name) => typeof name === 'string' && Object.hasOwn(SOUNDS, name),
  add(sounds) { Object.assign(SOUNDS, sounds); }, // bộ tiếng riêng của một game (vd. src/fightSfx.js)
  play(name, ...args) {
    if (!on || !sfx.has(name) || !audio()) return;
    try { SOUNDS[name](...args); } catch { /* AudioContext lỗi: bỏ qua, game vẫn chạy */ }
  },
  // Như play nhưng qua một gain riêng mức `vol` (0..1, 1 = to như play thường): âm lượng riêng của một game, không đụng game khác.
  // Các tiếng trong SOUNDS dựng nốt ngay lúc gọi (đồng bộ), nên đặt / gỡ `route` quanh lời gọi là đủ.
  playVol(vol, name, ...args) {
    if (!on || vol <= 0 || !sfx.has(name) || !audio()) return;
    if (!volBus || volBus.context !== ctx) { volBus = ctx.createGain(); volBus.connect(master); }
    volBus.gain.value = Math.min(1, vol);
    route = volBus;
    try { SOUNDS[name](...args); } catch { /* bỏ qua */ } finally { route = null; }
  },
};

// Nhạc nền game (Web Audio, không cần file nhạc), mỗi lúc phát một bài (`music.start(tên)`; mỗi game chỉ tắt bài của mình bằng
// `music.stop(tên)` nên Splendor gọi stop mỗi khung không tắt nhạc võ đài):
// - 'epic' (Splendor): trống trầm kiểu taiko, nền dây giọng thứ Am–F–C–G và chuỗi nốt rải, lặp 4 ô nhịp (84 bpm). Mức 2 (vòng cuối)
//   trống dồn hơn, nốt rải to hơn.
// - 'fight' (võ đài): nhạc đối kháng 138 bpm, bè trầm móc 8 nốt + hợp âm năm giật E–C–D–B, trống kick / snare / hi-hat. Mức 2 (hiệp
//   quyết định hoặc sắp hết giờ) hi-hat dày gấp đôi, thêm giai điệu ngũ cung.
// Lịch nốt đặt trước 1,5 s nên tab ẩn (timer bị giãn còn ~1 lần/giây) vẫn không hụt nhịp. Bật/tắt riêng với tiếng hiệu
// ứng (khoá office-garden-music, mặc định bật).
const MUSIC_KEY = 'office-garden-music';
const BEAT = 60 / 84, BAR = BEAT * 4;
const CHORDS = [[110, 130.81, 164.81], [87.31, 110, 130.81], [130.81, 164.81, 196], [98, 123.47, 146.83]];
const ARP = [0, 1, 2, 1, 0, 2, 1, 2];
let musicOn = (() => { try { return localStorage.getItem(MUSIC_KEY) !== 'off'; } catch { return true; } })();
let bus = null, timer = null, nextBar = 0, barNo = 0, level = 1, track = 'epic';
const levels = { epic: 1 }; // mức của từng bài (Splendor đặt mức mỗi khung, không đè mức của bài võ đài)
const vols = {}; // âm lượng riêng theo bài (0..1, mặc định 1); chỉ game nào đặt cho bài của mình (Splendor), bài khác giữ nguyên

function voice(f, at, dur, { type = 'sawtooth', vol = 0.05, cutoff = 900, attack = 0.3 } = {}) {
  const o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = type;
  o.frequency.value = f;
  fl.type = 'lowpass';
  fl.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + Math.min(attack, dur / 3));
  g.gain.linearRampToValueAtTime(0.0001, at + dur);
  o.connect(fl).connect(g).connect(bus);
  o.start(at);
  o.stop(at + dur + 0.05);
}
function drum(at, vol) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(95, at);
  o.frequency.exponentialRampToValueAtTime(38, at + 0.4);
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.45);
  o.connect(g).connect(bus);
  o.start(at);
  o.stop(at + 0.5);
}
function scheduleBar(t, n) {
  const ch = CHORDS[n % CHORDS.length];
  for (const f of ch) voice(f * 2, t, BAR, { vol: 0.045 }); // nền dây
  voice(ch[0] / 2, t, BAR, { type: 'triangle', vol: 0.13, cutoff: 400, attack: 0.05 }); // bè trầm
  ARP.forEach((k, i) => voice(ch[k] * 4, t + (i * BEAT) / 2, BEAT * 0.45, { type: 'triangle', vol: level > 1 ? 0.06 : 0.035, cutoff: 3000, attack: 0.01 }));
  // Trống: phách 1 mạnh, 2.5 + 3 vừa; ô nhịp cuối vòng dồn 4 tiếng; mức 2 thêm nhịp móc.
  const hits = [[0, 0.9], [1.5, 0.45], [2, 0.6]];
  if (n % 4 === 3) hits.push([3, 0.5], [3.25, 0.4], [3.5, 0.5], [3.75, 0.6]);
  if (level > 1) hits.push([0.5, 0.35], [1, 0.5], [2.5, 0.35], [3, 0.5]);
  for (const [b, v] of hits) drum(t + b * BEAT, v);
}
const MUSIC_TRACKS = { epic: { bar: BAR, schedule: scheduleBar } }; // bài khác đăng ký qua music.addTrack (vd. 'fight' ở src/fightSfx.js)
function pump() {
  if (!ctx || ctx.state !== 'running') return; // chưa được phép phát (chưa bấm gì) thì chờ, không dồn nốt
  if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
  const tr = MUSIC_TRACKS[track];
  level = levels[track] || 1;
  while (nextBar < ctx.currentTime + 1.5) { const adv = tr.schedule(nextBar, barNo++, level, bus); nextBar += typeof adv === 'number' ? adv : tr.bar; } // schedule trả số giây (vd. một vòng lặp mẫu dài) thì nhảy đúng chừng đó
}
const startHooks = []; // gọi mỗi khi một bài sắp phát (nguồn nhạc khác, vd. máy hát src/music.js, tự dừng để không chồng nhau)
export const music = {
  onStart(fn) { startHooks.push(fn); },
  get enabled() { return musicOn; },
  get playing() { return !!timer; },
  get track() { return timer ? track : null; }, // bài đang phát (null = không phát)
  toggle() {
    musicOn = !musicOn;
    try { localStorage.setItem(MUSIC_KEY, musicOn ? 'on' : 'off'); } catch { /* chế độ riêng tư */ }
    if (!musicOn) music.stop();
    return musicOn;
  },
  setLevel(n, name = 'epic') { levels[name] = n; },
  // Âm lượng riêng của một bài (0..1). Bài đó đang phát thì đổi mượt ngay; chỉ ảnh hưởng đúng bài này (võ đài / máy hát không đổi).
  setVolume(name, v) {
    v = Math.max(0, Math.min(1, Number(v) || 0));
    if (vols[name] === v) return;
    vols[name] = v;
    if (timer && track === name && bus) try { const now = ctx.currentTime; bus.gain.cancelScheduledValues(now); bus.gain.setValueAtTime(bus.gain.value, now); bus.gain.setTargetAtTime(Math.max(0.0001, 0.5 * v), now, 0.08); } catch { /* bỏ qua */ }
  },
  addTrack(name, tr) { MUSIC_TRACKS[name] = tr; levels[name] = levels[name] || 1; }, // tr = { bar (giây / ô nhịp), schedule(t, n, level, bus) → số giây tới lần gọi sau (tuỳ chọn), stop(bus) (tuỳ chọn: dừng nguồn riêng của bài; trả số = hằng số tắt dần) }
  // Hạ nhạc xuống `depth` (0..1) rồi trả lại sau `sec` giây (nhường chỗ cho đòn mạnh / K.O. / giọng người dẫn). Gọi chồng khi lần trước
  // chưa hồi: giữ mức thấp nhất và mốc hồi muộn nhất (tiếng đánh chen giữa câu người dẫn không làm nhạc to lại sớm).
  duck(depth = 0.5, sec = 0.25) {
    if (!mDuck) return;
    const now = ctx.currentTime, g = mDuck.gain, on = now < duckEnd;
    duckLvl = on ? Math.min(duckLvl, 1 - depth) : 1 - depth;
    duckEnd = Math.max(on ? duckEnd : 0, now + 0.02 + sec);
    duckTc = on ? Math.max(duckTc, sec * 0.5 + 0.05) : sec * 0.5 + 0.05;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(duckLvl, now + 0.02); g.setTargetAtTime(1, duckEnd, duckTc);
  },
  // Bóp nghẹt nhạc (lọc thấp còn `hz`) trong `sec` giây rồi mở lại (cảnh K.O.).
  muffle(sec = 2, hz = 380) {
    if (!mFilter) return;
    const now = ctx.currentTime, f = mFilter.frequency;
    f.cancelScheduledValues(now); f.setValueAtTime(Math.max(hz, f.value), now); f.exponentialRampToValueAtTime(hz, now + 0.12); f.setValueAtTime(hz, now + sec); f.exponentialRampToValueAtTime(20000, now + sec + 1.2);
  },
  // Phát bài `name`; đang phát bài khác thì đổi bài.
  start(name = 'epic') {
    if (!musicOn || !MUSIC_TRACKS[name] || (timer && track === name)) return;
    if (timer) music.stop();
    track = name;
    for (const fn of startHooks) try { fn(name); } catch { /* hook lỗi: bỏ qua */ }
    try {
      if (!audio()) return;
      bus = ctx.createGain();
      bus.gain.setValueAtTime(0.0001, ctx.currentTime);
      bus.gain.linearRampToValueAtTime(Math.max(0.0001, 0.5 * (vols[name] ?? 1)), ctx.currentTime + 2); // vào nhỏ dần lên
      bus.connect(mFilter);
      nextBar = 0; barNo = 0;
      timer = setInterval(pump, 250);
      pump();
    } catch (err) {
      // AudioContext lỗi: tắt nhạc cho phiên này, game vẫn chạy (không thử lại mỗi khung).
      console.warn('music', err);
      music.stop();
      musicOn = false;
    }
  },
  // Dừng nhạc; có `name` thì chỉ dừng khi đang phát đúng bài đó.
  stop(name = null) {
    if (!timer || (name && name !== track)) return;
    clearInterval(timer);
    timer = null;
    let tc = 0.25; // hằng số tắt dần (giây); stop(bus) của bài trả số khác thì dùng số đó (vd. nhạc nhảy karaoke 0,1)
    try { const v = MUSIC_TRACKS[track]?.stop?.(bus); if (v > 0) tc = v; } catch { /* bỏ qua */ }
    const b = bus;
    bus = null;
    if (!b) return;
    // Giữ mức âm lượng hiện tại (kể cả đang giữa đoạn vào nhỏ dần) rồi mới tắt dần, không cắt cụt.
    try { const now = ctx.currentTime, g = b.gain.value; b.gain.cancelScheduledValues(now); b.gain.setValueAtTime(g, now); b.gain.setTargetAtTime(0.0001, now, tc); } catch { /* bỏ qua */ }
    setTimeout(() => { try { b.disconnect(); } catch { /* đã ngắt */ } }, 2500);
  },
};
// Trình duyệt chỉ cho phát sau thao tác của người dùng: lần bấm / gõ đầu tiên đánh thức AudioContext (nếu đã tạo).
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (ctx?.state === 'suspended') ctx.resume().catch(() => {}); }, { capture: true, passive: true });
// Bộ công cụ cho file âm thanh riêng của từng game (src/fightSfx.js): dùng chung AudioContext, loa chung, tiếng ồn, nốt.
export const kit = { audio, note, hiss, noise, get ctx() { return ctx; }, get master() { return master; } };
