// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm nhạc nền Noel trong văn phòng (src/season/xm-nhac*.js), không cần trình duyệt / Convex
// 1) cổng mùa trong main.js (XM_MUSIC_FROM / TO) khớp XM_SEASON của pet-worker/src/shop.js; 13/11 không nạp, 14/11 → 31/12 nạp, 01/01 không;
// 2) chunk xm-nhac.js không nằm trong JS tải ngay (≤ 496 KB thô), chỉ import động từ main.js, báo cỡ chunk;
// 3) dữ liệu bài: số ô nhịp = số hợp âm, mỗi ô đủ phách, thời lượng; 4) xáo bài không lặp liền kề (10.000 lượt).
// Render âm thật (đỉnh, NaN, thời lượng) chạy trong Chrome: scripts/check-xm-nhac-render.mjs.
// Chạy: node scripts/check-xm-nhac.mjs
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { XM_SEASON } from '../pet-worker/src/shop.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0; const ok = (c, msg) => { if (!c) bad++; console.log(`${c ? '✓' : '✗'} ${msg}`); };

// 1) cổng mùa
const main = readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
const m = main.match(/const XM_MUSIC_FROM = '(\d\d-\d\d)', XM_MUSIC_TO = '(\d\d-\d\d)'/);
ok(m && m[1] === XM_SEASON.from && m[2] === XM_SEASON.to, `cổng mùa main.js ${m?.[1]}..${m?.[2]} khớp XM_SEASON ${XM_SEASON.from}..${XM_SEASON.to}`);
const gate = (day) => { const md = new Date(Date.parse(`${day}T09:00:00+07:00`) + 7 * 3600e3).toISOString().slice(5, 10); return md >= m[1] && md <= m[2]; };
for (const [d, want] of [['2026-11-13', false], ['2026-11-14', true], ['2026-12-25', true], ['2026-12-31', true], ['2027-01-01', false], ['2026-07-01', false]]) ok(gate(d) === want, `ngày ${d}: ${want ? 'nạp' : 'không nạp'} chunk nhạc Noel`);
ok(/import\('\.\/season\/xm-nhac\.js'\)/.test(main) && !/from '\.\/season\/xm-nhac/.test(main), 'main.js chỉ import động ./season/xm-nhac.js');

// 2) chunk
const OUT = path.join(ROOT, '.xm-nhac-out');
const r = await build({
  absWorkingDir: ROOT, entryPoints: ['src/main.js'], bundle: true, splitting: true, format: 'esm', target: 'es2022', minify: true,
  external: ['three', 'three/addons/*'], outdir: OUT, write: false, metafile: true, entryNames: 'app-[hash]', chunkNames: '[name]-[hash]', legalComments: 'none',
  plugins: [{ name: 'cfg', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]config\.js$/ }, () => ({ contents: 'export const CONVEX_URL="x";export const RELAY_URL="";export const PET_URL="";', loader: 'js' })); } }],
});
const rel = (f) => path.relative(OUT, path.resolve(ROOT, f)).split(path.sep).join('/');
const outs = Object.fromEntries(Object.entries(r.metafile.outputs).map(([k, v]) => [rel(k), v]));
const closure = (f, set = new Set()) => { if (set.has(f)) return set; set.add(f); for (const im of outs[f].imports) if (im.kind === 'import-statement' && !im.external) closure(rel(im.path), set); return set; };
const entry = Object.keys(outs).find((f) => outs[f].entryPoint === 'src/main.js'), initial = closure(entry);
const raw = (set) => [...set].filter((f) => f.endsWith('.js')).reduce((a, f) => a + outs[f].bytes, 0), kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const init = raw(initial);
ok(init <= 496 * 1024, `JS tải ngay ${kb(init)} thô (trần 496 KB)`);
const leak = [...initial].flatMap((f) => Object.keys(outs[f].inputs)).filter((i) => /src\/season\/xm-nhac/.test(i));
ok(!leak.length, `module nhạc Noel không nằm trong JS tải ngay${leak.length ? `: ${leak.join(', ')}` : ''}`);
const nc = Object.keys(outs).find((f) => outs[f].entryPoint === 'src/season/xm-nhac.js');
const set = nc ? new Set([...closure(nc)].filter((f) => !initial.has(f))) : new Set();
ok(!!nc, `chunk xm-nhac.js: ${kb(raw(set))} thô khi nạp (gồm chunk dùng chung chưa tải: ${set.size} file)`);

// 3) dữ liệu bài
const { SONGS, songBars, songSeconds, totalBars } = await import('../src/season/xm-nhac-bai.js');
ok(SONGS.length >= 3, `${SONGS.length} bài`);
for (const s of SONGS) {
  const beats = s.melody.reduce((a, [, d]) => a + d, 0), whole = Math.abs(beats / s.bpb - Math.round(beats / s.bpb)) < 1e-6;
  const pitches = s.melody.filter(([n]) => n).map(([n]) => n);
  ok(whole && songBars(s) === s.chords.length && pitches.every((n) => n >= 55 && n <= 84),
    `${s.id.padEnd(10)} ${s.name}: ${songBars(s)} ô nhịp × ${s.passes} lần = ${totalBars(s)} ô, ${songSeconds(s).toFixed(0)} s, ${s.bpm} bpm ${s.bpb} phách/ô, nốt ${Math.min(...pitches)}–${Math.max(...pitches)}`);
}

// 4) xáo bài
const { shuffler } = await import('../src/season/xm-nhac-bai.js');
{
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const next = shuffler(SONGS, rnd); let prev = null, rep = 0; const cnt = {};
  for (let i = 0; i < 10000; i++) { const s = next(); if (s === prev) rep++; prev = s; cnt[s.id] = (cnt[s.id] || 0) + 1; }
  ok(rep === 0 && Object.keys(cnt).length === SONGS.length, `xáo 10.000 lượt: lặp liền kề ${rep} lần, phân bố ${JSON.stringify(cnt)}`);
}
process.exit(bad ? 1 : 0);
