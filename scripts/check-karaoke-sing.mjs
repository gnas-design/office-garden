// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm dáng hát ở mic (src/karaoke/sing.js): hàm thuần, không cần trình duyệt / three.
// Chạy: node scripts/check-karaoke-sing.mjs → PASS / FAIL. Kiểm: phong cách ổn định theo tên + đủ 4 kiểu trên tên mẫu; mọi khung không NaN;
// biên độ từng khớp trong giới hạn; bàn chân không xuyên sàn (FK háng → gối → đế giày như src/world.js leg); không giật giữa 2 khung 60 fps
// khoảnh khắc và cúi chào vào / ra liền mạch; tay phải cầm mic sát miệng ngoài khoảnh khắc / cúi chào.
import { BEAT, MOMENT_BEATS, BOW_S, STYLES, styleOf, newPose, singPose } from '../src/karaoke/sing.js';

let fail = 0;
const ok = (c, msg) => { if (!c) { fail++; console.log('  ✗', msg); } };
const KEYS = Object.keys(newPose()), ANG = KEYS.filter((k) => k !== 'px' && k !== 'py' && k !== 'ry');
const pose = (s, b, mu = -1, bow = -1) => singPose(newPose(), s, b, mu, bow);
// Độ hạ đế giày so với lúc đứng thẳng (m, dương = lún). Đứng thẳng đế giày cao hơn gốc nhân vật 3 cm (hông H + 0,02 − 0,97) nên ≤ 1,5 cm vẫn chưa chạm sàn. Euler XYZ của three: Rx(a)·Rz(z), gối Rx(k); đùi 0,45, gối → đế 0,52.
const sink = (o, a, z, k) => { const y = -(0.45 + 0.52 * Math.cos(k)) * Math.cos(z) * Math.cos(a) + 0.52 * Math.sin(k) * Math.sin(a); return (-y) - 0.97 - o.py; };

// 1. Phong cách theo tên
console.log('1. styleOf');
const names = ['SangLN', 'Yến', 'Đông', 'Liên', 'Huyền', 'Quân', 'Hà', 'Bảo', 'Minh', 'Quân', 'thiết kế', 'qa1', 'qa2', 'qa3', 'qa4', 'qa5', 'qa6'];
const seen = new Set();
for (const n of names) { const s = styleOf(n); ok(s === styleOf(n) && s === styleOf(String(n)), `${n}: không ổn định`); ok(Number.isInteger(s) && s >= 0 && s < 4, `${n}: ngoài 0..3`); seen.add(s); }
ok(seen.size === 4, `tên mẫu chỉ ra ${seen.size} / 4 phong cách`);
ok([undefined, null, ''].every((n) => styleOf(n) === styleOf('')), 'tên trống phải ra cùng một kiểu');
console.log('  ', names.map((n) => `${n}=${STYLES[styleOf(n)]}`).join(' · '));
console.log('   phân bố 2 000 tên ngẫu nhiên:', [0, 1, 2, 3].map((s) => Array.from({ length: 2000 }, (_, i) => styleOf('user' + i * 7919)).filter((x) => x === s).length).join(' / '));

// 2. Quét khung: NaN, biên, chân, giật
const LIM = { // [min, max] mọi phong cách, mọi trạng thái (khoảnh khắc / cúi chào)
  Ls0: [-2.9, 0.05], Ls1: [-0.4, 0.7], Le: [-2, 0.01], Rs0: [-2.7, 0.01], Rs1: [-0.35, 0.45], Re: [-2, 0.01],
  Lh0: [-0.6, 0.01], Lh1: [-0.1, 0.35], Lk: [0, 1.1], Rh0: [-0.6, 0.01], Rh1: [-0.35, 0.1], Rk: [0, 1.1],
  sp0: [-0.31, 0.81], sp1: [-0.01, 0.01], sp2: [-0.09, 0.09], hd0: [-0.31, 0.31], hd1: [-0.16, 0.16], hd2: [-0.07, 0.07],
  py: [-0.08, 0.05], px: [-0.041, 0.041], ry: [-0.16, Math.PI * 2 + 0.16],
};
const STEP = 1 / 60 / BEAT; // 1 khung 60 fps tính bằng phách
const MAXD = { ang: 0.2, ry: 0.36, m: 0.012 }; // rad / khung 60 fps (12 rad/s: giơ tay nhanh trong khoảnh khắc vẫn mượt, không nhảy cóc)
console.log('2. quét 4 phong cách × 40 phách × (thường, khoảnh khắc, cúi chào)');
for (let s = 0; s < 4; s++) {
  const ext = Object.fromEntries(KEYS.map((k) => [k, [Infinity, -Infinity]])); let maxSink = -Infinity, prev = null, jumps = 0;
  const scan = (label, mf, bf, b0 = 0, b1 = 40) => { prev = null;
    for (let b = b0; b < b1; b += STEP) {
      const mu = mf(b), bow = bf(b), o = pose(s, b + 3.37, mu, bow);
      for (const k of KEYS) { const v = o[k]; if (!Number.isFinite(v)) { ok(false, `${STYLES[s]} ${label} b=${b.toFixed(2)} ${k} NaN`); return; } ext[k][0] = Math.min(ext[k][0], v); ext[k][1] = Math.max(ext[k][1], v);
        if (v < LIM[k][0] || v > LIM[k][1]) { ok(false, `${STYLES[s]} ${label} b=${b.toFixed(2)} ${k}=${v.toFixed(3)} ngoài [${LIM[k]}]`); return; } }
      maxSink = Math.max(maxSink, sink(o, o.Lh0, o.Lh1, o.Lk), sink(o, o.Rh0, o.Rh1, o.Rk));
      if (prev) for (const k of KEYS) { let d = Math.abs(o[k] - prev[k]); if (k === 'ry') d = Math.min(d, Math.abs(d - 2 * Math.PI)); const lim = k === 'ry' ? MAXD.ry : k === 'px' || k === 'py' ? MAXD.m : MAXD.ang; if (d > lim) { jumps++; if (jumps < 4) ok(false, `${STYLES[s]} ${label} giật ${k} Δ=${d.toFixed(3)} tại b=${b.toFixed(2)}`); } }
      prev = o;
    } };
  scan('thường', () => -1, () => -1);
  scan('khoảnh khắc', (b) => { const u = ((b % 12) - 4) / MOMENT_BEATS; return u >= 0 && u <= 1 ? u : -1; }, () => -1); // mỗi 12 phách (6 s) một lần, bắt đầu phách 4
  scan('cúi chào', (b) => -1, (b) => { const u = (b - 6) * BEAT / BOW_S; return u >= 0 && u <= 1 ? u : -1; }, 0, 6 + BOW_S / BEAT); // hết cúi chào là room.js thả người (dáng đứng thường)
  ok(maxSink <= 0.015, `${STYLES[s]}: bàn chân lún ${(maxSink * 100).toFixed(1)} cm`);
  ok(jumps === 0, `${STYLES[s]}: ${jumps} khung giật`);
  console.log(`   ${STYLES[s].padEnd(6)} lún tối đa ${(maxSink * 100).toFixed(2)} cm · hông py ${ext.py.map((v) => (v * 100).toFixed(1)).join('…')} cm · px ±${(Math.max(-ext.px[0], ext.px[1]) * 100).toFixed(1)} cm · gối ${ext.Lk[1].toFixed(2)} · thân x ${ext.sp0.map((v) => v.toFixed(2)).join('…')} · đầu x ${ext.hd0.map((v) => v.toFixed(2)).join('…')} · ry ${ext.ry[1].toFixed(2)}`);
}

// 3. Biên độ (dáng thường, quét 8 phách)
console.log('3. biên độ mục 2d');
const range = (s, k) => { let lo = Infinity, hi = -Infinity; for (let b = 0; b < 8; b += 0.01) { const v = pose(s, b)[k]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; };
const near = (a, b, e = 0.006) => Math.abs(a - b) <= e;
{ const px = range(0, 'px'), sp2 = range(0, 'sp2'); ok(near(px[1], 0.04) && near(px[0], -0.04), `Ballad hông ±4 cm (${px})`); ok(near(sp2[1], 0.08) && near(sp2[0], -0.08), `Ballad thân ±0,08 (${sp2})`); }
{ const py = range(1, 'py'), hd = range(1, 'hd0'); ok(near(py[0], -0.05), `Pop hông hạ 5 cm (${py})`); ok(hd[1] - hd[0] > 0.1, 'Pop gật đầu'); }
{ const lz = range(2, 'Lh1'), rz = range(2, 'Rh1'), sp = range(2, 'sp0'), hd = range(2, 'hd0'); ok(near(lz[0], 0.25) && near(rz[1], -0.25), `vận hành chân dạng ±0,25 (${lz} / ${rz})`); ok(sp[0] >= 0.2 - 1e-9, `vận hành khom ≥ 0,2 (${sp})`); ok(near(hd[1] - hd[0], 0.3, 0.01), `vận hành gật 0,3 (${hd})`); }
{ const py = range(3, 'py'), ls = range(3, 'Ls0'); ok(py[0] >= -0.031 && py[0] < -0.02, `Rap nhún nhỏ hơn Pop (${py})`); ok(ls[1] - ls[0] > 0.5, 'Rap tay chỉ lên xuống'); }
// nhịp: Pop / Rap nhún đúng 120 BPM (Pop đáy mỗi 1 phách, Rap mỗi nửa phách)
{ const per = (s, k) => { let n = 0, last = pose(s, 0)[k], down = false; for (let b = 0.001; b < 8; b += 0.001) { const v = pose(s, b)[k]; if (v < last) down = true; else if (down && v > last) { n++; down = false; } last = v; } return n; }; ok(per(1, 'py') === 8, `Pop 8 nhún / 8 phách (${per(1, 'py')})`); ok(per(3, 'py') === 16, `Rap 16 nhún / 8 phách (${per(3, 'py')})`); }
// tay phải cầm mic sát miệng ở dáng thường
for (let s = 0; s < 4; s++) for (let b = 0; b < 8; b += 0.37) { const o = pose(s, b); ok(o.Rs0 === -1.25 && o.Rs1 === 0.42 && o.Re === -1.95, `${STYLES[s]} tay mic lệch`); }

// 4. Khoảnh khắc / cúi chào vào ra liền mạch
console.log('4. khoảnh khắc / cúi chào');
const same = (a, b, e = 1e-6, skip = []) => KEYS.every((k) => skip.includes(k) || Math.abs(a[k] - b[k]) <= e);
for (let s = 0; s < 4; s++) {
  const b = 5.3; ok(same(pose(s, b, 0), pose(s, b)), `${STYLES[s]} khoảnh khắc u=0 ≠ dáng thường`);
  const end = pose(s, b, 1), base = pose(s, b); ok(same(end, base, 1e-6, ['ry']) && near(((end.ry - base.ry) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) % (2 * Math.PI - 1e-9), 0, 1e-6), `${STYLES[s]} khoảnh khắc u=1 ≠ dáng thường`);
  const mid = pose(s, b, 0.5); ok(mid.Ls0 < -1.5, `${STYLES[s]} khoảnh khắc không giơ tay (${mid.Ls0})`);
  ok(same(pose(s, b, -1, 0), pose(s, b)), `${STYLES[s]} cúi chào bắt đầu ≠ dáng hát`);
  const bw = pose(s, b, -1, 0.5); ok(near(bw.sp0, 0.8) && bw.Rs0 > -0.3, `${STYLES[s]} cúi chào: thân 0,8 + hạ mic (${bw.sp0}, ${bw.Rs0})`);
  const fin = pose(s, b, -1, 1); ok(near(fin.sp0, 0) && near(fin.ry, 0) && near(fin.px, 0) && near(fin.Rs0, 0) && near(fin.Ls1, -0.08), `${STYLES[s]} cúi chào xong chưa về dáng đứng`);
}
{ const o = pose(1, 2, 0.55); ok(near(o.ry - pose(1, 2).ry, 2 * Math.PI, 1e-6) || o.ry > 6, 'Pop xoay đủ một vòng'); ok(Math.abs(o.px) <= 0.03, 'Pop xoay không lệch chỗ đứng'); }
{ let top = 0; for (let u = 0; u <= 1; u += 0.01) top = Math.max(top, pose(3, 2, u).py - pose(3, 2).py); ok(near(top, 0.04 + 0.03 * (0.5 - 0.5 * Math.cos(2 * Math.PI * 2 * 2)), 0.035), `Rap bật nhẹ (${top.toFixed(3)})`); }

// 5. Không cấp phát: singPose ghi vào o truyền vào, trả đúng o
{ const o = newPose(); ok(singPose(o, 2, 1.2, 0.3) === o, 'singPose phải ghi vào o truyền vào'); }

console.log(fail ? `FAIL (${fail})` : 'PASS');
process.exit(fail ? 1 : 0);
