// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo độ khó khi có bot săn (ngưỡng TƯƠNG ĐỐI theo trung vị M): ván 10 phút, rắn "người" do một PROXY YẾU HƠN bot cùng cấp lái
// (lỡ tay 15 %, phản xạ chậm thêm 0,1 s), chết thì hồi sinh sau 3 s. Đo: % thời gian bị săn, có / không ván nào đứng nhất bàn liên tục ≥ 2 phút.
// Mục tiêu: proxy cấp 10: đứng nhất ≥ 2 phút trong ≥ 25 % số ván, bị săn ≤ 40 % thời gian; proxy cấp 5: bị săn 10–25 % thời gian, đứng nhất ≥ 2 phút trong < 10 % số ván.
// Dùng: node scripts/sim-snake2048-hunt.mjs [cấp = 10] [số ván = 8] [phút = 10] [--nohunt]   (chậm: vài chục giây CPU mỗi ván; không nằm trong sim-snake2048.mjs)
import { createWorld, step, reviveHuman, mass, leaderboard } from '../src/snake2048/sim.js';
import { think } from '../src/snake2048/bots.js';
import { STEP, HUNT_MULT, HUNT_FLOOR } from '../src/snake2048/data.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), nohunt = process.argv.includes('--nohunt');
const multArg = process.argv.find((a) => a.startsWith('--mult=')); if (multArg) multArg.slice(7).split(',').forEach((v, i) => { HUNT_MULT[i] = Number(v); }); // --mult=3,4.5,7: thử hệ số khác (ghi đè HUNT_MULT trong tiến trình này)
const LEVEL = Number(args[0] || 10), N = Number(args[1] || 8), MIN = Number(args[2] || 10);
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function play(seed) {
  const w = createWorld({ level: 3, playerName: 'Người', rnd: mulberry(seed) });
  const p = w.player; p.level = LEVEL; p.handicap = { slip: 0.15, react: 0.1 }; p.ai = { next: 0, desired: p.angle, boost: false, wander: p.angle, boostT: 0 };
  let deadT = 0, huntT = 0, lvT = [0, 0, 0, 0], stalkerKills = 0, deaths = 0, streak = 0, best = 0, peak = 0, topT = 0;
  for (let i = 0; i < MIN * 60 * 60; i++) {
    if (p.alive) { const c = think(w, p, STEP); w.inputs[p.id] = { target: c.angle, boost: c.boost }; } else { deadT += STEP; if (deadT > 3) { reviveHuman(w, p); deadT = 0; } }
    if (nohunt) w.hunt.t = -1e9; // đối chứng: không chạy updateHunt (không bot săn, không Thợ Săn)
    const before = p.alive; step(w, w.inputs[p.id] || {}, STEP);
    if (nohunt) { w.hunt.level = 0; for (const s of w.snakes) s.hunting = false; }
    if (before && !p.alive) deaths++;
    if (p.alive) peak = Math.max(peak, mass(p));
    if (w.hunt.level > 0) huntT += STEP;
    lvT[w.hunt.level] += STEP; for (const e of w.events) if (e.type === 'stalkerDown' && e.by === p.id) stalkerKills++;
    if (i % 30 === 0) { const lb = leaderboard(w, 1); const first = p.alive && lb.top[0]?.id === p.id; if (first) { streak += 0.5; best = Math.max(best, streak); topT += 0.5; } else streak = 0; }
    w.events.length = 0; w.player.over = false;
  }
  return { huntShare: huntT / (MIN * 60), best, peak, deaths, topShare: topT / (MIN * 60), lv: lvT.map((x) => x / (MIN * 60)), stalkerKills };
}
const runs = Array.from({ length: N }, (_, i) => play(100 + i * 7 + LEVEL)), avg = (f) => runs.reduce((a, r) => a + f(r), 0) / N;
console.log(`proxy cấp ${LEVEL}${nohunt ? ' (không săn, đối chứng)' : ''} · hệ số ${HUNT_MULT.join('/')} × M, sàn ${HUNT_FLOOR} · ${N} ván × ${MIN} phút: bị săn TB ${(avg((r) => r.huntShare) * 100).toFixed(0)} % thời gian (từng ván: ${runs.map((r) => (r.huntShare * 100).toFixed(0)).join(', ')} %) · đứng nhất bàn TB ${(avg((r) => r.topShare) * 100).toFixed(0)} % thời gian · đứng nhất liên tục ≥ 2 phút: ${runs.filter((r) => r.best >= 120).length}/${N} ván (dài nhất ${Math.max(...runs.map((r) => r.best)).toFixed(0)} s) · đỉnh điểm TB ${Math.round(avg((r) => r.peak))} · chết TB ${avg((r) => r.deaths).toFixed(1)} · thời gian ở mức 1/2/3: ${[1, 2, 3].map((k) => (avg((r) => r.lv[k]) * 100).toFixed(0) + ' %').join(' / ')} · hạ Thợ Săn TB ${avg((r) => r.stalkerKills).toFixed(1)}/ván`);
