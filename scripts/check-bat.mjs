// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm 🥣 Buổi bát xướng Đảo Đền, brief dev: node scripts/check-bat.mjs [-v] (không ghi file, không mạng)
// 1) Mô hình âm (src/den/bat/bat.js): tỉ lệ hài bát đồng 1 : 2,83 : 5,42 : 8,77, 7 nốt C3 D4 E4 F3 G4 A4 B4, ≤ 8 oscillator / tiếng (máy yếu ≤ 4), bao âm không NaN.
// 2 10 bản dựng sẵn (BAN): hạt giống cố định → cùng chuỗi nốt mỗi lần, đúng thang nốt / nhịp của bản, mở xoa bát đồng 14 s, khép bát Gốc cuối − 8 s
//    không gõ một bát hai lần liền, dài 3–4 phút; thứ tự trộn (Fisher–Yates) đủ 10 bản mỗi vòng, không lặp liền kề kể cả nối vòng; "Gõ cùng" chọn bát hoà (quãng 5 / 4).
// 3) Bố trí: 7 bát không chồng nhau, nằm trong vòng chặn quanh cô, bồ đoàn không đè bát, chừa đông nam cho camera, cách bàn quẻ > 12 m, ghế đá ≈ 6 m, hồ sen > 9 m, lối đá.
// 4) Âm WebAudio (src/den/bat/am.js) với AudioContext giả: 🔊 tắt thì 0 node (không gọi AudioContext), ≤ 5 tiếng vang (≤ 40 osc), fade out 3 s rồi 0 oscillator, không NaN.
// 5) Không âm ngoài buổi: zone.js / index.js không đụng WebAudio, buoi.js chỉ nạp lười; chạy buổi thật (three thật + DOM giả): vào có tiếng, 🔊 tắt 0 node,
//    thẻ chào tự ẩn 4 s, ⏭ chuyển bản, 15 phút vẫn lặp không tăng oscillator, không hẹn giờ / thẻ kết thúc; ra buổi (chỉ Esc / ⏹) gỡ bát v2 + gợn, trả bát đơn giản, 0 oscillator; tam giác / lệnh vẽ.
// 6) Chunk lười src/den/bat/buoi.js (+ am, v2, HUD) ≤ 20 KB gzip, không nằm trong chunk đền / gói tải ngay.
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const verbose = process.argv.includes('-v');
let bad = 0;
const ok = (cond, msg) => { if (!cond) bad++; if (!cond || verbose) console.log(`${cond ? '✓' : '✗'} ${msg}`); };
const fin = (x) => typeof x === 'number' && Number.isFinite(x);
const B = await import(path.join(ROOT, 'src/den/bat/bat.js'));
const { BAT, BAN, METAL, voices, env, tail, plan, banPlan, shuffle, queue, hoaNhat, layout, PENTA, breathAt } = B;

// ---------- 1) Mô hình âm ----------
ok([1, 2.83, 5.42, 8.77].every((r, i) => Math.abs(METAL[i] - r) < 0.006), `tỉ lệ hài bát đồng chế độ (n,0): ${METAL.map((r) => r.toFixed(2)).join(' : ')}`);
const WANT = { C: 130.8, D: 293.7, E: 329.6, F: 174.6, G: 392, A: 440, B: 493.9 };
ok(BAT.length === 7 && BAT.every((b) => Math.abs(b.hz - WANT[b.not]) < 0.06) && BAT.map((b) => b.not).join('') === 'CDEFGAB', `7 bát C–B: ${BAT.map((b) => `${b.not}${b.oct} ${b.hz}`).join(', ')}`);
ok(BAT.filter((b) => b.loai === 'kim').map((b) => b.not).join('') === 'CF' && BAT.filter((b) => b.loai === 'pha').length === 5, '2 bát đồng trầm (C3, F3) + 5 bát pha lê');
{ const all = []; for (const b of BAT) for (const c of ['go', 'xoa']) for (const w of [false, true]) all.push({ b, c, w, v: voices(b, c, 1, 440, w) });
  ok(all.every(({ v, w }) => v.length * 2 <= (w ? 4 : 8)), 'mỗi tiếng ≤ 8 oscillator (máy yếu ≤ 4: bỏ cặp phách hài 3–4)');
  ok(all.every(({ v }) => v.every((x) => fin(x.f) && fin(x.g) && fin(x.a) && fin(x.t) && fin(x.beat) && x.f > 20 && x.g > 0 && x.a > 0 && x.t > 0)), 'mọi giọng: tần số / biên độ / thời gian là số hữu hạn dương (không NaN)');
  const kimGo = voices(BAT[0], 'go'), kimXoa = voices(BAT[0], 'xoa'), pha = voices(BAT[1], 'go');
  ok(kimGo.length === 4 && kimGo.every((v, i) => Math.abs(v.f / kimGo[0].f - METAL[i]) < 1e-9) && kimGo.map((v) => v.t).join() === '30,14,7,3.5' && kimGo.every((v) => v.a <= 0.005), 'bát đồng gõ: 4 hài theo tỉ lệ vòng, tắt −60 dB sau 30 / 14 / 7 / 3,5 s, lên 4 ms');
  ok(kimXoa[0].a >= 2 && kimXoa[1].a > kimXoa[0].a && kimXoa[2].g < kimGo[2].g, 'xoa vành: âm gốc dâng ~2,2 s, hài sau chậm hơn, hài cao nhỏ hơn tiếng gõ');
  ok(pha.length === 3 && pha[0].t === 22 && pha[0].g > 5 * pha[1].g && Math.abs(pha[1].f / pha[0].f - 2.01) < 1e-9, 'bát pha lê: gần chỉ âm gốc, ngân 22 s, hài ×2,01 / ×3,03 rất nhỏ');
  ok([1.6, 2.4, 3.1, 4].every((b, i) => kimGo[i].beat === b) && pha[0].beat === 0.35, 'ngân phách: cặp sine lệch 1,6 / 2,4 / 3,1 / 4,0 Hz (đồng), 0,35 Hz (pha lê)');
  const e = (t) => env(kimGo[0], t); ok(e(-1) === 0 && Math.abs(e(0.004) - 1) < 1e-9 && Math.abs(e(30.004) - 0.001) < 1e-4 && e(10) > e(20), 'bao âm: lên tuyến tính, tắt mũ về −60 dB đúng 30 s');
  ok(Math.abs(env(kimXoa[0], 2.2 + 10, 14) - 1) < 1e-9 && tail(kimXoa, 14) > 40, 'xoa vành giữ đủ thời gian kéo rồi mới tắt'); }

// ---------- 2) 10 bản dựng sẵn + thứ tự trộn ----------
{ let issues = []; const info = [];
  ok(BAN.length === 10 && new Set(BAN.map((b) => b.seed)).size === 10 && BAN.every((b) => b.ten && b.ic && b.phut >= 3 && b.phut <= 4 && b.not.every((k) => k >= 0 && k < 7) && b.gap[0] < b.gap[1]), `10 bản: tên + biểu tượng, hạt giống cố định khác nhau, dài 3–4 phút (${BAN.map((b) => b.ic).join(' ')})`);
  BAN.forEach((b, bi) => { const p = banPlan(bi), end = b.phut * 60, xoa = p.filter((e) => e.cach === 'xoa').length; info.push(`${b.ic}${p.length}`);
    if (JSON.stringify(p) !== JSON.stringify(banPlan(bi)) || JSON.stringify(p) !== JSON.stringify(plan(b.seed, b.phut, b))) issues.push(`${b.ten}: không cố định`);
    if (!(p[0].cach === 'xoa' && [0, 3].includes(p[0].k) && p[0].keo === 14 && p[0].t < 1)) issues.push(`${b.ten}: mở`);
    const L = p[p.length - 1]; if (!(L.k === 0 && L.cach === 'go' && Math.abs(L.t - (end - 8)) < 1e-9)) issues.push(`${b.ten}: khép`);
    if (!(p.length >= 20 && p.length <= 40 && xoa >= 1 && xoa <= 5)) issues.push(`${b.ten}: ${p.length} tiếng / ${xoa} xoa`);
    for (let i = 1; i < p.length; i++) { const a = p[i - 1], e = p[i];
      if (!(e.t > a.t) || !fin(e.t) || !fin(e.vel) || e.t >= end || e.vel <= 0 || e.vel > 1) issues.push(`${b.ten}: thời gian ${i}`);
      if (e.cach === 'go' && !e.khep && !b.not.includes(e.k)) issues.push(`${b.ten}: nốt ngoài thang ${e.k}`);
      if (i < p.length - 1 && a.cach === 'go' && e.cach === 'go' && a.k === e.k) issues.push(`${b.ten}: gõ lặp ${i}`);
      if (i < p.length - 1 && a.cach === 'go' && e.cach === 'go' && e.t - a.t < b.gap[0] - 1e-9) issues.push(`${b.ten}: dày ${i}`);
      if (e.cach === 'xoa' && (![0, 3].includes(e.k) || !(e.keo >= 12 && e.keo <= 16))) issues.push(`${b.ten}: xoa ${e.k}`); } });
  ok(issues.length === 0, `mỗi bản: cùng hạt giống ra cùng chuỗi nốt, mở xoa bát đồng 14 s, khép bát Gốc cuối − 8 s, nốt đúng thang của bản, cách ≥ khoảng nghỉ bản, không gõ lặp, 20–40 tiếng (${info.join(' ')})${issues.length ? ': ' + issues.slice(0, 6).join(', ') : ''}`);
  { let n = 0, chen = 0, khepChen = 0; for (let sd = 1; sd <= 2000; sd++) for (const phut of [3, 3.5, 4]) { const p = plan(sd, phut, { xoa: 2 + (sd % 4) }); n++;
      for (const x of p.filter((e) => e.cach === 'xoa')) for (const e of p) if (e !== x && e.t >= x.t - 1e-9 && e.t < x.t + x.keo) { chen++; if (e.khep) khepChen++; } }
    ok(n === 6000 && chen === 0 && khepChen === 0, `${n} kế hoạch ngẫu nhiên: ${chen} tiếng gõ chen lúc xoa, ${khepChen} tiếng khép chen xoa`); }
  const perm = (a) => a.length === 10 && new Set(a).size === 10 && a.every((i) => i >= 0 && i < 10);
  ok([1, 2, 99, 12345].every((sd) => perm(shuffle(sd))) && JSON.stringify(shuffle(7)) === JSON.stringify(shuffle(7)) && JSON.stringify(shuffle(7)) !== JSON.stringify(shuffle(8)), 'shuffle: hoán vị đủ 10 bản, cùng hạt ra cùng thứ tự, hạt khác ra thứ tự khác');
  let adj = 0, rounds = 0, roundOk = true; for (let sd = 1; sd <= 200; sd++) { const qq = queue(sd * 31); let prev = -1, seen = new Set();
    for (let n = 0; n < 50; n++) { const i = qq.next(); if (i === prev) adj++; prev = i; seen.add(i); if (qq.pos === 10) { if (seen.size !== 10) roundOk = false; seen = new Set(); rounds++; } } }
  ok(adj === 0 && roundOk && rounds === 200 * 5, `hàng phát lặp: 200 buổi × 50 bản (${rounds} vòng) mỗi vòng đủ 10 bản, không bản nào phát liền 2 lần (kể cả nối vòng): ${adj} lặp liền kề`); }
{ const pc = (k) => ((BAT[k].semi % 12) + 12) % 12, h = [0, 1, 2, 3, 4, 5, 6].map(hoaNhat);
  ok(h.every((k, i) => PENTA.includes(k) && k !== i) && [0, 1, 2, 3, 4, 5, 6].every((i) => [5, 7].includes((pc(h[i]) - pc(i) + 12) % 12) || i === 2) && hoaNhat(-1) === 0,
    `"Gõ cùng" chọn bát hoà nhất: ${h.map((k, i) => `${BAT[i].not}→${BAT[k].not}`).join(' ')} (quãng 5 / 4 trong ngũ cung; chưa có nốt → bát Gốc)`); }
{ const b = [0, 2, 3.99, 4, 9.99, 10].map(breathAt); ok(b[0].hit && b[1].hit && b[2].hit && !b[3].hit && !b[4].hit && b[5].hit && b[0].left === 4 && b[3].left === 6, 'vòng hơi thở: hít 4 s, thở ra 6 s, đếm giây'); }

// ---------- 3) Bố trí ----------
const { denGeo } = await import(path.join(ROOT, 'src/den/height.js')), { mainSpots } = await import(path.join(ROOT, 'src/den/spots.js'));
const G = { x0: -54.05, x1: -22.05, z0: 0.4, z1: 40.4 }, g = denGeo(G), M = g.main, S = mainSpots(M), Lz = layout(M.x, M.z);
{ const bw = Lz.bowls, over = []; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const d = Math.hypot(bw[i].x - bw[j].x, bw[i].z - bw[j].z); if (d < bw[i].r + bw[j].r + 0.03) over.push(`${BAT[i].not}-${BAT[j].not} ${d.toFixed(2)}`); }
  ok(over.length === 0, `7 bát không chồng nhau (khe ≥ 3 cm)${over.length ? ': ' + over.join(', ') : ''}`);
  const ord = [...bw].sort((a, b) => a.t - b.t).map((b) => BAT[b.k].r), mid = ord.indexOf(Math.max(...ord));
  ok(mid === 3 && ord.slice(0, 3).every((r, i, a) => i === 0 || r > a[i - 1]) && ord.slice(4).every((r, i, a) => i === 0 || r < a[i - 1]), 'bát Gốc to nhất ở giữa, nhỏ dần ra hai bên');
  ok(bw.every((b) => Math.hypot(b.x - Lz.NX, b.z - Lz.NZ) + b.r <= 1.45), 'cả vòng bát nằm trong vòng chặn 1,45 m quanh cô (không ai đi xuyên)');
  ok([...Lz.pads, ...Lz.floor].every((p) => bw.every((b) => Math.hypot(p.x - b.x, p.z - b.z) > b.r + 0.35) && Math.hypot(p.x - Lz.NX, p.z - Lz.NZ) > 1.45 + 0.25), 'bồ đoàn / chỗ ngồi sàn không đè bát, ngoài vòng chặn quanh cô');
  ok(Lz.pads.every((p) => Math.hypot(p.x - Lz.ZX, p.z - Lz.ZZ) <= 3.5 - 0.3) && Lz.floor.every((p) => Math.hypot(p.x - Lz.ZX, p.z - Lz.ZZ) <= 3.5 - 0.1), '6 bồ đoàn + 6 chỗ ngồi sàn đều trên sàn gỗ Ø 7 m');
  const fan = (x, z) => { const a = Math.atan2(z - Lz.ZZ, x - Lz.ZX) - Lz.toSE; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.8; };
  ok(Lz.pads.every((p) => !fan(p.x, p.z)) && Math.abs(Lz.toSE - Math.PI / 4) < 1e-9, 'chừa phía đông nam (camera nhìn thẳng vào cô và bát), cô quay mặt về đông nam');
  const onMain = (x, z) => ((x - M.x) / (M.rx - 0.5)) ** 2 + ((z - M.z) / (M.rz - 0.5)) ** 2 <= 1;
  ok([[Lz.ZX + 3.5, Lz.ZZ], [Lz.ZX - 3.5, Lz.ZZ], [Lz.ZX, Lz.ZZ + 3.5], [Lz.ZX, Lz.ZZ - 3.5]].every(([x, z]) => onMain(x, z)), 'sàn gỗ nằm trọn trên mặt đảo chính');
  const dR = Math.hypot(Lz.ZX - S.RING.x, Lz.ZZ - S.RING.z) - 3.5, dB = Math.hypot(Lz.ZX - S.BENCHES[2][0], Lz.ZZ - S.BENCHES[2][1]), dP = Math.hypot(Lz.ZX - S.POND.x, Lz.ZZ - S.POND.z), dPath = Math.min(...S.PATH.map(([x, z]) => Math.hypot(x - Lz.ZX, z - Lz.ZZ)));
  ok(dR > 9 && dB > 6 && dP > 9 && dPath > 3.5 + 0.6, `cách vòng sáng ${(dR + 3.5).toFixed(1)} m (> 12), ghế đá ${dB.toFixed(1)} m, hồ sen ${dP.toFixed(1)} m, lối đá ${dPath.toFixed(1)} m (không chắn lối)`);
  ok(g.denOn(Lz.ZX, Lz.ZZ)?.k === 'main' || Math.abs((g.denOn(Lz.ZX, Lz.ZZ)?.y ?? M.y) - M.y) < 1e-6, 'tâm sàn trên mặt đi đảo chính'); }

// ---------- 4) Âm WebAudio với AudioContext giả ----------
const sim = { t: 0, timers: [] };
class FakeCtx {
  constructor() { this.made = { osc: 0, gain: 0, comp: 0 }; this.osc = new Set(); this.badParam = 0; this.destination = { connect() {} }; FakeCtx.n++; }
  get currentTime() { return sim.t; }
  P(v) { const ctx = this; return { value: v, events: [], cancelScheduledValues() {}, setValueAtTime(x, t) { if (!fin(x) || !fin(t)) ctx.badParam++; this.value = x; return this; }, linearRampToValueAtTime(x, t) { if (!fin(x) || !fin(t)) ctx.badParam++; this.value = x; return this; }, setTargetAtTime(x, t, c) { if (!fin(x) || !fin(t) || !fin(c) || c <= 0) ctx.badParam++; return this; }, exponentialRampToValueAtTime(x, t) { if (!fin(x) || !fin(t) || x <= 0) ctx.badParam++; this.value = x; return this; } }; }
  N(extra = {}) { return { connect(n) { return n; }, disconnect() {}, ...extra }; }
  createGain() { this.made.gain++; return this.N({ gain: this.P(1) }); }
  createBiquadFilter() { return this.N({ type: '', frequency: this.P(1000), Q: this.P(1) }); }
  createBuffer(c, n) { return { sampleRate: 48000, getChannelData: () => new Float32Array(n) }; }
  get sampleRate() { return 48000; }
  createDynamicsCompressor() { this.made.comp++; return this.N({ threshold: this.P(0), ratio: this.P(1), attack: this.P(0), release: this.P(0) }); }
  createOscillator() { const ctx = this; this.made.osc++; const o = this.N({ type: 'sine', frequency: this.P(440), start() {}, stop(t) { o.stopAt = t; }, onended: null, stopAt: Infinity }); ctx.osc.add(o); return o; }
  tick() { for (const o of [...this.osc]) if (o.stopAt <= sim.t) { this.osc.delete(o); o.onended?.(); } }
}
FakeCtx.n = 0;
const step = (ctx, to, fn) => { while (sim.t < to - 1e-9) { sim.t = Math.min(to, sim.t + 0.05); fn?.(sim.t); ctx?.tick(); for (const x of sim.timers.filter((x) => x.at <= sim.t)) { sim.timers.splice(sim.timers.indexOf(x), 1); x.fn(); } } };
globalThis.setTimeout = (fn, ms) => { sim.timers.push({ at: sim.t + (ms || 0) / 1000, fn }); return sim.timers.length; };
globalThis.clearTimeout = () => {};
const flush = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
{ const { createAm, MAX_TIENG, MASTER } = await import(path.join(ROOT, 'src/den/bat/am.js'));
  let ctx = null, asked = 0, on = false; const am = createAm({ ctxOf: () => { asked++; return (ctx ||= new FakeCtx()); }, out: () => ({}), on: () => on });
  am.strike(BAT[0], 'go', 1); am.strike(BAT[3], 'xoa', 0.8, 14);
  ok(asked === 0 && ctx === null && am.osc === 0 && !am.hasGraph, '🔊 tắt: không gọi AudioContext, 0 node');
  on = true; const n1 = am.strike(BAT[0], 'go', 1), n2 = am.strike(BAT[1], 'go', 1);
  ok(n1 === 8 && n2 === 6 && am.osc === 14 && ctx.made.comp === 1, `bát đồng 8 oscillator, bát pha lê 6; master → compressor (${ctx.made.comp})`);
  for (let i = 0; i < 6; i++) am.strike(BAT[i % 2 ? 0 : 3], 'go', 0.9); step(ctx, 1.0);
  ok(am.tieng <= MAX_TIENG && am.osc <= MAX_TIENG * 8, `≤ ${MAX_TIENG} tiếng vang cùng lúc (${am.tieng}), ≤ 40 oscillator (${am.osc}); tiếng cũ fade τ 0,1 s, dừng 0,8 s`);
  step(ctx, 40); ok(am.osc === 0 && am.tieng === 0, 'tiếng bát tự tắt hẳn: hết oscillator sau khi ngân xong');
  am.strike(BAT[3], 'xoa', 0.75, 14); am.strike(BAT[4], 'go', 1); const t0 = sim.t; am.fadeOut(3); step(ctx, t0 + 2.9); const mid = am.osc; step(ctx, t0 + 3.3);
  ok(mid > 0 && am.osc === 0 && !am.hasGraph && am.fade === 0, `Esc giữa lúc xoa vành: còn tiếng trong 3 s (${mid} osc), sau 3 s 0 oscillator, master đã gỡ`);
  ok(ctx.badParam === 0, 'mọi tham số WebAudio là số hữu hạn (không NaN)');
  ok(MASTER === 0.25, 'master 0,25 (vừa nhỏ)'); }

// ---------- 5) Không âm ngoài buổi + chạy buổi thật ----------
const src = (f) => readFileSync(path.join(ROOT, f), 'utf8'), zoneSrc = src('src/den/bat/zone.js'), idxSrc = src('src/den/index.js');
ok(![zoneSrc, idxSrc].some((s) => /AudioContext|createOscillator|from '\.\/am\.js'|from '\.\/bat\/am\.js'|from '\.\/bat\/buoi\.js'|from '\.\/buoi\.js'/.test(s)) && /import\('\.\/buoi\.js'\)/.test(zoneSrc),
  'ngoài buổi không có âm: zone.js / index.js không đụng WebAudio, buoi.js (âm) chỉ nạp lười khi tham gia');
ok(!/sound\.play\(|kit\.|sfx\.play/.test(zoneSrc), 'zone.js không phát tiếng nào (cô chạm hờ bát ngoài buổi: không tiếng, không gợn)');
let THREE = null; try { THREE = await import('three'); } catch { console.log('(bỏ qua chạy buổi 3D: cần three trong node_modules, vd. symlink tạm node_modules/three)'); }
const SIZES = {};
if (THREE) {
  const mkEl = (tag) => { const e = { tag, style: { setProperty() {}, removeProperty() {} }, dataset: {}, _cls: new Set(), children: [], textContent: '', innerHTML: '', parent: null, onclick: null, disabled: false,
    classList: { add: (c) => e._cls.add(c), remove: (c) => e._cls.delete(c), toggle: (c, v) => { const on = v ?? !e._cls.has(c); if (on) e._cls.add(c); else e._cls.delete(c); return on; }, contains: (c) => e._cls.has(c) },
    appendChild(c) { c.parent = e; this.children.push(c); return c; }, remove() { if (e.parent) { e.parent.children.splice(e.parent.children.indexOf(e), 1); e.parent = null; } }, setAttribute() {}, addEventListener() {}, removeEventListener() {},
    _q: {}, querySelector(s) { return (this._q[s] ||= Object.assign(mkEl('q'), { parent: e })); },
    querySelectorAll(s) { return (this._q['*' + s] ||= s === '.p' ? [3, 5, 10].map((p) => Object.assign(mkEl('b'), { dataset: { p: String(p) } })) : s.includes('span') ? BAT.map((b, i) => Object.assign(mkEl('s'), { dataset: { k: String(i) } })) : []); }, closest: () => null };
    Object.defineProperty(e, 'firstChild', { get: () => e.querySelector('span') }); return e; };
  const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : typeof k === 'string' && /^(fill|stroke|clear|begin|close|move|line|arc|rect|save|restore|translate|rotate|scale|set|draw|quadratic|bezier|round|get|put|create)/.test(k) ? () => ({ data: new Uint8ClampedArray(4) }) : t[k]), set: (t, k, v) => { t[k] = v; return true; } });
  const listeners = { win: [], doc: [] };
  globalThis.document = { createElement: (tag) => (tag === 'canvas' ? { width: 0, height: 0, getContext: () => ctx2d, style: {} } : mkEl(tag)), getElementById: () => null, head: mkEl('head'), body: mkEl('body'), hidden: false,
    addEventListener: (k, f) => listeners.doc.push([k, f]), removeEventListener: (k, f) => { listeners.doc = listeners.doc.filter((x) => x[1] !== f); } };
  globalThis.addEventListener = (k, f, c) => listeners.win.push([k, f, c]); globalThis.removeEventListener = (k, f) => { listeners.win = listeners.win.filter((x) => x[1] !== f); };
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 8, deviceMemory: 8, userAgent: 'node' }, configurable: true, writable: true });
  globalThis.window = globalThis; globalThis.AudioContext = FakeCtx;
  const { CSS2DObject } = await import('three/addons/renderers/CSS2DRenderer.js');
  const { mountBatZone } = await import(path.join(ROOT, 'src/den/bat/zone.js'));
  const { sfx, kit } = await import(path.join(ROOT, 'src/sfx.js'));
  const tint = (gm, hex) => { const c = new THREE.Color(hex), n = gm.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(col, i * 3); gm.setAttribute('color', new THREE.BufferAttribute(col, 3)); gm.deleteAttribute('uv'); return gm.index ? gm.toNonIndexed() : gm; };
  const parts = [], put = (gm, hex, x, y, z, ry = 0) => { if (ry) gm.rotateY(ry); gm.translate(x, y, z); parts.push(tint(gm, hex)); return gm; };
  parts.push(tint(new THREE.BoxGeometry(1, 1, 1), '#fff')); // một món cảnh đền có trước (khoảng đỉnh bát không bắt đầu từ 0)
  const root = new THREE.Group(), seats = [], actionHits = [], keys = { lock: false, sat: null, view: 0, back: 0 };
  const me = { sitting: null, ch: { root: { position: new THREE.Vector3(Lz.ZX + 2, M.y, Lz.ZZ + 2) } } };
  const zone = mountBatZone({ THREE, CSS2DObject, put, lantern: (x, y, z) => put(new THREE.BoxGeometry(0.3, 1, 0.3), '#999', x, y, z), parts, root, seats, nav: { block() {}, blockCircle() {} }, actionHits,
    MX: M.x, MZ: M.z, MY: M.y, weak: false, pos: () => me.ch.root.position, me: () => me, busy: () => keys.lock, walkTo() {}, members: () => [],
    sit: (s) => { me.sitting = s; keys.sat = s; return true; }, seatTaken: () => false, lockWalk: (on) => { keys.lock = on; }, view: () => { keys.view++; return 1.5; }, viewBack: () => { keys.back++; } });
  const zParts = parts.slice(1), zTris = zParts.reduce((a, gm) => a + gm.attributes.position.count / 3, 0) - 0, simpleTris = zone.simple.count / 3;
  const mesh = new THREE.Mesh((await import('three/addons/utils/BufferGeometryUtils.js')).mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true })); root.add(mesh); zone.bind(mesh);
  SIZES.zoneTris = Math.round(zTris); SIZES.simpleTris = Math.round(simpleTris);
  ok(zTris <= 2000 && simpleTris >= 600 && simpleTris <= 1100, `cảnh tĩnh góc bát ${Math.round(zTris)} tam giác (+0 lệnh vẽ, gộp màu), trong đó 7 bát mức đơn giản ${Math.round(simpleTris)}`);
  ok(seats.filter((s) => s.bat).length === 12 && seats.filter((s) => s.name === 'bồ đoàn nghe bát').length === 6, '6 bồ đoàn "bồ đoàn nghe bát" + 6 chỗ ngồi sàn (seat.bat: cờ ngồi sẵn có, đứng dậy đúng chỗ)');
  // Ngoài buổi: đi ngang 60 s, đứng gần, ngồi bồ đoàn chưa tham gia → không AudioContext / oscillator nào
  const n0 = FakeCtx.n; let tt = 0; for (let i = 0; i < 1200; i++) { tt += 0.05; zone.update(0.05, tt); } await flush(); for (let i = 0; i < 400; i++) { tt += 0.05; zone.update(0.05, tt); }
  me.sitting = zone.pads[0]; for (let i = 0; i < 400; i++) { tt += 0.05; zone.update(0.05, tt); } me.sitting = null;
  ok(FakeCtx.n === n0 && !kit.ctx, `đi ngang / đứng gần / ngồi bồ đoàn chưa tham gia 90 s: 0 AudioContext, 0 oscillator (cô ${zone.npc ? 'đã dựng, chạm hờ không tiếng' : 'chưa dựng'})`);
  if (zone.npc) { const c = zone.npc.c; let t3 = 0, dr = 0, lo = Infinity; const v = new THREE.Vector3(); c.root.updateMatrixWorld(true); c.root.traverseVisible((m) => { if (m.isMesh && m.material?.visible !== false) { dr++; t3 += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; } });
    for (const Lg of [c.legL, c.legR]) lo = Math.min(lo, Lg.knee.getWorldPosition(v).y, Lg.knee.localToWorld(v.set(0, -0.45, 0)).y);
    SIZES.npcTris = Math.round(t3); SIZES.npcDraws = dr; ok(lo > M.y + 0.1 && lo < M.y + 0.35, `Cô Thanh Âm ngồi xếp bằng trên đôn (gối / bàn chân cao ${(lo - M.y).toFixed(2)} m, mặt đôn 0,20 m), ${dr} mesh / ${Math.round(t3)} tam giác (một nhân vật như người chơi)`); }
  // Vào buổi
  const before = mesh.geometry.attributes.position.array.slice();
  me.ch.root.position.set(Lz.ZX + 1, M.y, Lz.ZZ + 1); ok(zone.near() && /Space/.test(zone.hint() || ''), 'đứng trên sàn: gợi ý "Space: tham gia buổi bát xướng"');
  await zone.enter(); await flush();
  ok(zone.active && keys.lock && keys.view === 1 && keys.sat?.bat, 'tham gia: ngồi bồ đoàn trống (1 tin ngồi), khoá đi lại, camera zoom');
  const v2 = root.getObjectByName('bat-v2'); let v2t = 0; v2?.traverse((m) => { if (m.isMesh) v2t += m.geometry.attributes.position.count / 3; });
  const v2d = v2 ? v2.children.length : 0; SIZES.v2Tris = Math.round(v2t); SIZES.v2Draws = v2d;
  let fx = 0, fxT = 0; root.traverse((m) => { if (m.isInstancedMesh) { fx++; fxT += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * m.count; } }); SIZES.fxDraws = fx; SIZES.fxTris = Math.round(fxT);
  ok(v2 && v2d === 3 && v2t > 4000 && v2t <= 6500, `bát v2 trong buổi: ${v2d} lệnh vẽ (vải / đồng / pha lê), ${Math.round(v2t)} tam giác (thiết kế ≈ 6.300); gợn sáng ${fx} lệnh vẽ instanced`);
  const pa = mesh.geometry.attributes.position.array, s0 = zone.simple.start * 3, s1 = s0 + zone.simple.count * 3; let collapsed = true; for (let i = s0; i < s1; i += 3) if (pa[i] !== Math.fround(Lz.ZX) || pa[i + 2] !== Math.fround(Lz.ZZ)) { collapsed = false; break; }
  let others = true; for (let i = 0; i < s0; i++) if (pa[i] !== before[i]) { others = false; break; }
  ok(collapsed && others, 'bát đơn giản ẩn trong lưới gộp (đỉnh thu về 1 điểm), phần cảnh khác không đổi: +0 lệnh vẽ');
  const buoi = zone.active && (await import(path.join(ROOT, 'src/den/bat/buoi.js'))); void buoi;
  let maxOsc = 0; const run = (sec) => { const to = sim.t + sec; while (sim.t < to - 1e-9) { sim.t += 0.05; tt += 0.05; zone.update(0.05, tt); kit.ctx?.tick?.(); for (const x of sim.timers.filter((x) => x.at <= sim.t)) { sim.timers.splice(sim.timers.indexOf(x), 1); x.fn(); } maxOsc = Math.max(maxOsc, kit.ctx?.osc.size || 0); } };
  run(40); const c1 = kit.ctx;
  ok(c1 && c1.made.osc > 0 && maxOsc <= 40, `trong buổi có tiếng: ${c1?.made.osc} oscillator đã tạo trong 40 s, tối đa ${maxOsc} cùng lúc (≤ 40)`);
  const hand = zone.npc?.drive; ok(!zone.npc || (hand && fin(hand.aim) && fin(hand.hit) && fin(hand.rub)), 'tay cô theo nhịp (aim / hit / rub là số hữu hạn)');
  // 🔊 tắt giữa buổi: tắt nhanh, rồi không tạo node nào
  sfx.toggle(); run(1); const madeOff = c1.made.osc; run(60);
  ok(!sfx.on && c1.made.osc === madeOff && c1.osc.size === 0, `🔊 tắt: 0 oscillator mới trong 60 s, 0 còn sống (gợn sáng vẫn chạy)`);
  sfx.toggle(); const madeOn = c1.made.osc; run(30); ok(c1.made.osc > madeOn, 'bật 🔊 lại giữa buổi: có tiếng lại (fade in 2 s)');
  // Esc: ra buổi
  const esc = listeners.win.find((x) => x[0] === 'keydown' && x[2] === true); let stopped = false;
  esc?.[1]({ key: 'Escape', target: { closest: () => null }, preventDefault() {}, stopImmediatePropagation() { stopped = true; } });
  ok(stopped && !zone.active && !keys.lock && keys.back === 1 && me.sitting === null, 'Esc: rời buổi, chặn phím không lọt sang lắc xăm / chuông, đứng dậy (1 tin), mở khoá đi lại, camera về');
  ok(document.body.children.some((e) => /bat-toast/.test(e.className || '') && /Đã nghe \d+ phút · hẹn gặp lại/.test(e.innerHTML)), 'ra buổi: toast (2 s) "🌿 Đã nghe N phút · hẹn gặp lại"');
  ok(!root.getObjectByName('bat-v2') && ![...root.children].some((m) => m.isInstancedMesh), 'ra buổi: bát v2 + gợn sáng đã gỡ (dispose)');
  let restored = true; for (let i = 0; i < before.length; i++) if (pa[i] !== before[i]) { restored = false; break; }
  ok(restored, 'ra buổi: bát đơn giản trả lại đúng từng đỉnh');
  run(2.5); const midOsc = c1.osc.size; run(1.2);
  ok(c1.osc.size === 0 && !listeners.win.some((x) => x[2] === true), `âm tắt dần 3 s rồi dừng hẳn (còn ${midOsc} osc ở 2,5 s, 0 sau 3,1 s), gỡ phím của buổi`);
  const made = c1.made.osc; for (let i = 0; i < 600; i++) { tt += 0.05; sim.t += 0.05; zone.update(0.05, tt); c1.tick(); } ok(c1.made.osc === made, 'sau khi ra: 30 s không tạo oscillator nào');
  // Không hẹn giờ: 10 bản nối tiếp, lặp mãi; thẻ chào 4 s; ⏭ Bản khác
  const bsrc = src('src/den/bat/buoi.js'); ok(!/bat-end|hết giờ|còn \$\{mmss|data-p=|timeUp|Nghe thêm/.test(bsrc), 'không còn hẹn giờ 3 / 5 / 10 phút, không thẻ kết thúc (ra chỉ khi Esc / ⏹ Dừng nghe)');
  await zone.enter(); await flush(); const S = zone.buoi;
  const hiEl = document.body.children.find((e) => /bat-hi/.test(e.className || ''));
  ok(hiEl && /Bạn đang nghe âm thanh chữa lành/.test(hiEl.innerHTML) && /không thay thế điều trị/.test(hiEl.innerHTML) && /10 bản phát ngẫu nhiên, lặp liên tục/.test(hiEl.innerHTML), 'vào buổi: thẻ chào "🎧 Bạn đang nghe âm thanh chữa lành" + dòng "giúp thư giãn, không thay thế điều trị"');
  const trEl = document.body.children.find((e) => /bat-tr/.test(e.className || '')), chip = () => trEl.querySelector('.ban').textContent;
  ok(/^🎵 Bản 1\/10 · \S+ .+ · 🔀 ngẫu nhiên · 🔁 lặp$/.test(chip()) && /⏭ Bản khác/.test(trEl.innerHTML) && /⏹ Dừng nghe \(Esc\)/.test(trEl.innerHTML), `HUD: chip "${chip()}", nút ⏭ Bản khác, ⏹ Dừng nghe (Esc)`);
  run(5); ok(hiEl._cls.has('out'), 'thẻ chào tự ẩn sau 4 s');
  const b0 = S.ban, p0 = S.played; S.skip(); run(1); const midB = S.ban, oscMid = c1.osc.size; run(1.3);
  ok(midB === b0 && S.ban !== b0 && S.played === p0 + 1 && S.queue.pos === 2 && /^🎵 Bản 2\/10/.test(chip()), `⏭ Bản khác: tắt dần 2 s (còn ${oscMid} osc ở 1 s) rồi sang bản kế "${BAN[S.ban].ten}" (Bản 2/10)`);
  maxOsc = 0; const madeB = c1.made.osc; let liveEnd = 0, maxT = 0, banSeen = new Set([b0]); for (let k = 0; k < 900; k++) { run(1); banSeen.add(S.ban); maxT = Math.max(maxT, S.am.tieng); } liveEnd = c1.osc.size;
  ok(zone.active && S.played >= 5 && maxT <= 5 && maxOsc <= 48 && liveEnd <= 40 && c1.made.osc > madeB, `để 15 phút: vẫn trong buổi, tự nối ${S.played} bản (${banSeen.size} bản khác nhau), ≤ ${maxT} tiếng vang (trần 5), tối đa ${maxOsc} oscillator cùng lúc (40 + 1 tiếng cũ đang fade 0,8 s), cuối còn ${liveEnd} (không tăng dần)`);
  { let ok2 = true; const q2 = S.queue; const ord = q2.order; ok2 = new Set(ord).size === 10; ok(ok2, 'thứ tự đang phát là hoán vị đủ 10 bản'); }
  esc && listeners.win.find((x) => x[2] === true)?.[1]({ key: 'Escape', target: { closest: () => null }, preventDefault() {}, stopImmediatePropagation() {} }); const toast15 = document.body.children.some((e) => /bat-toast/.test(e.className || '') && /Đã nghe 15 phút/.test(e.innerHTML)); run(3.5);
  ok(!zone.active && c1.osc.size === 0 && toast15, 'Esc sau 15 phút: tắt dần 3 s rồi 0 oscillator, toast "Đã nghe 15 phút"');
  const hudLeft = document.body.children.filter((e) => /bat-(tl|tr|br|now|mute|vig|hi)\b/.test(e.className || '')).length; ok(hudLeft === 0, 'HUD buổi đã gỡ hết');
  // Bắt đầu buổi khi 🔊 đang tắt: không một node nào
  sfx.toggle(); const m0 = c1.made.osc, g0 = c1.made.gain; await zone.enter(); await flush(); run(45);
  ok(zone.active && c1.made.osc === m0 && c1.made.gain === g0, '🔊 tắt từ trước: vào buổi vẫn được (cô vẫn gõ, có gợn) nhưng 0 node âm thanh');
  const strip = document.body.children.find((e) => /bat-mute/.test(e.className || '')); ok(strip && strip.style.display !== 'none', 'dải "🔇 Âm thanh đang tắt" hiện');
  zone.active && esc && listeners.win.find((x) => x[2] === true)?.[1]({ key: 'Escape', target: { closest: () => null }, preventDefault() {}, stopImmediatePropagation() {} }); run(4); sfx.toggle();
}

// ---------- 6) Chunk lười ----------
{ const OUT = path.join(ROOT, '.bat-chunks-out');
  const r = await build({ absWorkingDir: ROOT, entryPoints: ['src/main.js'], bundle: true, splitting: true, format: 'esm', target: 'es2022', minify: true, external: ['three', 'three/addons/*'], outdir: OUT, write: false, metafile: true, entryNames: 'app-[hash]', chunkNames: '[name]-[hash]', legalComments: 'none',
    plugins: [{ name: 'cfg', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]config\.js$/ }, () => ({ contents: 'export const CONVEX_URL="x";export const RELAY_URL="";export const PET_URL="";', loader: 'js' })); } }] });
  const rel = (f) => path.relative(OUT, path.resolve(ROOT, f)).split(path.sep).join('/');
  const bytes = Object.fromEntries(r.outputFiles.map((f) => [path.relative(OUT, f.path).split(path.sep).join('/'), f.contents]));
  const outs = Object.fromEntries(Object.entries(r.metafile.outputs).map(([k, v]) => [rel(k), v]));
  const gz = (f) => gzipSync(bytes[f], { level: 9 }).length, kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  const closure = (f, set = new Set()) => { if (set.has(f)) return set; set.add(f); for (const im of outs[f].imports) if (im.kind === 'import-statement' && !im.external) closure(rel(im.path), set); return set; };
  const of = (s) => Object.keys(outs).find((f) => outs[f].entryPoint === s), entry = of('src/main.js'), initial = closure(entry), den = closure(of('src/den/index.js'));
  const bo = of('src/den/bat/buoi.js'), lazy = bo ? [...closure(bo)].filter((f) => !initial.has(f) && !den.has(f) && f.endsWith('.js')) : [];
  const n = lazy.reduce((a, f) => a + gz(f), 0); SIZES.chunk = n;
  ok(bo && n > 0 && n <= 20 * 1024, `chunk lười buổi bát xướng (buoi + am + v2 + HUD) ${kb(n)} gzip ≤ 20 KB (thiết kế ước ~8 KB)`);
  ok(![...initial, ...den].some((f) => outs[f].inputs['src/den/bat/buoi.js'] || outs[f].inputs['src/den/bat/am.js'] || outs[f].inputs['src/den/bat/v2.js']), 'âm / HUD / bát v2 không nằm trong gói tải ngay hay chunk cảnh đền');
  const zIn = [...den].reduce((a, f) => a + (outs[f].inputs['src/den/bat/zone.js']?.bytesInOutput || 0) + (outs[f].inputs['src/den/bat/bat.js']?.bytesInOutput || 0), 0); SIZES.zoneRaw = zIn;
  ok(zIn > 0 && zIn < 14 * 1024, `zone.js + bat.js trong chunk cảnh đền ${kb(zIn)} thô`); }

if (Object.keys(SIZES).length) console.log(`  số đo: ngoài buổi ${SIZES.zoneTris ?? '?'} tam giác tĩnh (+0 lệnh vẽ; bát đơn giản ${SIZES.simpleTris ?? '?'}), cô Thanh Âm ${SIZES.npcTris ?? '?'} tam giác / ${SIZES.npcDraws ?? '?'} mesh; trong buổi + bát v2 ${SIZES.v2Tris ?? '?'} tam giác / ${SIZES.v2Draws ?? '?'} lệnh vẽ, gợn sáng ${SIZES.fxTris ?? '?'} / ${SIZES.fxDraws ?? '?'}; chunk ${SIZES.chunk ? (SIZES.chunk / 1024).toFixed(1) + ' KB gzip' : '?'}`);
console.log(bad ? `✗ ${bad} mục sai` : '✓ Bát xướng: tất cả đạt');
process.exit(bad ? 1 : 0);
