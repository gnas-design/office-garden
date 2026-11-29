// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm nhạc nhảy Karaoke (src/karaoke/danceMusic.js) không cần trình duyệt: mô phỏng bộ đặt lịch nhạc chung (pump của src/sfx.js)
// với AudioContext giả (currentTime theo khối 128 mẫu), Date.now() lệch / trôi, trễ loa khác nhau, tab ẩn (pump ngừng vài giây).
// Khẳng định: (1) mốc mỗi ô vang ra loa là bội số 1 750 ms theo Date.now() (sai ≤ 30 ms); (2) bài = điệu của lượt (slotAt), đổi bài đúng ô 0 của lượt mới;
// (3) bắt đầu ở đầu ô kế (chờ ≤ 1,75 s), to dần 0,3 s; (4) các ô liền nhau, không hụt / chồng (trừ lúc tab ẩn); (5) 6 bài khác tên, khớp 6 điệu.
// Chạy: node scripts/check-karaoke-dance-music.mjs
globalThis.addEventListener ||= () => {}; // src/sfx.js gắn sự kiện đánh thức AudioContext lúc nạp
const { makeSchedule, plan, SONGS, BAR_MS, VOL } = await import('../src/karaoke/danceMusic.js');
const { slotAt, danceOf, DANCES, SLOT_MS } = await import('../src/karaoke/dance.js');

let fail = 0;
const ok = (c, msg) => { if (!c) { fail++; console.log('  FAIL', msg); } };
ok(BAR_MS === 1750 && SLOT_MS === 8 * BAR_MS, `BAR_MS ${BAR_MS}, SLOT_MS ${SLOT_MS}`);
ok(SONGS.length === DANCES.length && new Set(SONGS.map((s) => s.name)).size === 6, '6 bài, khác tên');
ok(Math.abs(VOL - 0.5 * 0.8) < 1e-9, 'âm lượng = 0,5 × 0,8');

function run({ T0, lat, ppm, hide = null, secs = 60, jitter = 0.05 }) {
  const SR = 48000, q = (x) => Math.floor((x * SR) / 128) * 128 / SR;
  let tau = 0; // giây thật
  const ctx = { get currentTime() { return q(tau); }, outputLatency: lat, baseLatency: 0 };
  const now = () => Math.floor(T0 + tau * 1000 * (1 + ppm / 1e6));
  const heard = (t0) => T0 + (t0 + lat) * 1000 * (1 + ppm / 1e6); // mốc Date.now() lúc nốt đặt ở t0 vang ra loa
  const bars = [], gain = [];
  const bus = { gain: { cancelScheduledValues: () => gain.push(['cancel']), setValueAtTime: (v, t) => gain.push(['set', v, t]), linearRampToValueAtTime: (v, t) => gain.push(['ramp', v, t]) } };
  const sched = makeSchedule({ now, ctx: () => ctx, play: (s, t0, i) => bars.push({ s, t0, i, w: heard(t0) }) });
  let nextBar = 0, barNo = 0, rnd = 7;
  const pump = () => { const ct = ctx.currentTime; if (nextBar < ct) nextBar = ct + 0.1; let guard = 0; while (nextBar < ct + 1.5) { nextBar += sched(nextBar, barNo++, 1, bus); if (++guard > 50) throw new Error('vòng lặp không tiến'); } };
  // music.start: nextBar = 0, pump ngay rồi mỗi 250 ms (lệch ngẫu nhiên); tab ẩn: không pump trong khoảng hide
  const startW = now();
  pump();
  while (tau < secs) {
    rnd = (rnd * 1103515245 + 12345) % 2147483648; tau += 0.25 + (rnd / 2147483648 - 0.5) * jitter;
    if (hide && tau > hide[0] && tau < hide[1]) continue;
    pump();
  }
  return { bars, gain, startW, heard };
}

const cases = [];
for (const lat of [0, 0.012, 0.045, 0.16]) for (const ppm of [0, 80, -80]) for (const off of [0, 1, 437, 1749, 6999, 13999]) cases.push({ T0: 1762700000000 + off, lat, ppm });
cases.push({ T0: 1762700012345, lat: 0.03, ppm: 20, hide: [10, 14.3] }, { T0: 1762700000777, lat: 0.03, ppm: 0, hide: [20, 21.1], jitter: 0.6 });
let maxErr = 0, nBars = 0, changes = 0;
for (const c of cases) {
  const { bars, gain, startW } = run(c), tag = `T0 ${c.T0} lat ${c.lat} ppm ${c.ppm}${c.hide ? ' tab ẩn' : ''}`;
  ok(bars.length >= 30, `${tag}: ${bars.length} ô`);
  const first = bars[0];
  ok(first && first.w - startW > 0 && first.w - startW <= BAR_MS + 200, `${tag}: ô đầu sau ${first && Math.round(first.w - startW)} ms (≤ 1 750 + 0,1 s đặt trước + trễ)`);
  const fade = gain.filter((g) => g[0] === 'ramp');
  ok(fade.length === 1 && Math.abs(fade[0][2] - first.t0 - 0.3) < 1e-9 && fade[0][1] === VOL, `${tag}: to dần 0,3 s đúng từ ô đầu`);
  for (let j = 0; j < bars.length; j++) {
    const b = bars[j], k = Math.round(b.w / BAR_MS), e = Math.abs(b.w - k * BAR_MS);
    maxErr = Math.max(maxErr, e); nBars++;
    ok(e <= 30, `${tag}: ô ${j} lệch ${e.toFixed(1)} ms`);
    ok(b.i === k % 8, `${tag}: ô ${j} số ô trong lượt ${b.i} ≠ ${k % 8}`);
    const sl = Math.floor((k * BAR_MS) / SLOT_MS);
    ok(b.s === SONGS[danceOf(sl)] && b.s === SONGS[slotAt(b.w + 5).d], `${tag}: ô ${j} sai bài (lượt ${sl})`);
    if (j) {
      const kp = Math.round(bars[j - 1].w / BAR_MS);
      if (!c.hide) ok(k === kp + 1, `${tag}: ô ${j} không liền (${kp} → ${k})`);
      else ok(k > kp, `${tag}: ô ${j} lùi / chồng`);
      if (bars[j - 1].s !== b.s) { changes++; ok(b.i === 0, `${tag}: đổi bài giữa lượt (ô ${b.i})`); }
    }
  }
}
// plan(): không bao giờ trả chờ 0 (pump sẽ lặp mãi)
for (let w = 0; w < 4000; w += 0.5) { const p = plan(1762700000000 + w); if (p.wait != null) ok(p.wait > 0.025 && p.wait <= BAR_MS / 1000, `plan(${w}) chờ ${p.wait}`); }
console.log(`${cases.length} kịch bản, ${nBars} ô, lệch lớn nhất ${maxErr.toFixed(2)} ms, ${changes} lần đổi bài (đều ở ô 0)`);
console.log(fail ? `FAIL ${fail}` : 'PASS');
process.exit(fail ? 1 : 0);
