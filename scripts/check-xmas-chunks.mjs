// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo chunk trang phục Noel: src/season/xmas-outfits.js (hình 20 bộ, nạp khi có người mặc xm-*) ≤ 40 KB (đã nén gọn, chưa gzip)
// cửa hàng src/season/xmas-shop.js (chỉ nạp khi mở Phòng thay đồ trong mùa) báo cỡ; ⛄ Ném Tuyết snow-gate ≤ 10 KB, snow ≤ 24 KB; không module Noel nào nằm trong JS tải ngay.
// Chạy: node scripts/check-xmas-chunks.mjs [-v] [--root=<thư mục repo khác để so JS tải ngay>] (không ghi file, không cần Convex).
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const ROOT = path.resolve(arg('root') || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const OUT = path.join(ROOT, '.xmas-chunks-out'), verbose = process.argv.includes('-v');
const r = await build({
  absWorkingDir: ROOT, entryPoints: ['src/main.js'], bundle: true, splitting: true, format: 'esm', target: 'es2022', minify: true,
  external: ['three', 'three/addons/*'], outdir: OUT, write: false, metafile: true, entryNames: 'app-[hash]', chunkNames: '[name]-[hash]', legalComments: 'none',
  plugins: [{ name: 'cfg', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]config\.js$/ }, () => ({ contents: 'export const CONVEX_URL="x";export const RELAY_URL="";export const PET_URL="";', loader: 'js' })); } }],
});
const rel = (f) => path.relative(OUT, path.resolve(ROOT, f)).split(path.sep).join('/');
const bytes = Object.fromEntries(r.outputFiles.map((f) => [path.relative(OUT, f.path).split(path.sep).join('/'), f.contents]));
const outs = Object.fromEntries(Object.entries(r.metafile.outputs).map(([k, v]) => [rel(k), v]));
const gz = (f) => gzipSync(bytes[f], { level: 9 }).length, kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const closure = (f, set = new Set()) => { if (set.has(f)) return set; set.add(f); for (const im of outs[f].imports) if (im.kind === 'import-statement' && !im.external) closure(rel(im.path), set); return set; };
const entry = Object.keys(outs).find((f) => outs[f].entryPoint === 'src/main.js'), initial = closure(entry);
const raw = (set) => [...set].filter((f) => f.endsWith('.js')).reduce((a, f) => a + outs[f].bytes, 0), gzs = (set) => [...set].filter((f) => f.endsWith('.js')).reduce((a, f) => a + gz(f), 0);
console.log(`JS tải ngay: ${kb(raw(initial))} thô, ${kb(gzs(initial))} gzip (${initial.size} file)`);
const of = (src) => Object.keys(outs).find((f) => outs[f].entryPoint === src);
let bad = 0;
const inInitial = [...initial].flatMap((f) => Object.keys(outs[f].inputs)).filter((i) => /src\/season\/(xm|snow)|pet-worker\/src\/shop\.js/.test(i));
if (inInitial.length) { bad++; console.log(`✗ module Noel / shop.js nằm trong JS tải ngay: ${inInitial.join(', ')}`); }
// ⛄ Ném Tuyết: cổng nút ≤ 10 KB (gồm xm-time + shop.js dùng chung), game ≤ 24 KB thô, cả hai ngoài JS tải ngay.
for (const [src, lim] of [['src/season/xmas-outfits.js', 40], ['src/season/xmas-shop.js', 0], ['src/season/snow-gate.js', 10], ['src/season/snow.js', 24]]) {
  const o = of(src); if (!o) { if (lim) { bad++; console.log(`✗ không thấy chunk ${src}`); } continue; }
  const set = [...closure(o)].filter((f) => !initial.has(f)), n = raw(new Set(set)), over = lim && n > lim * 1024; if (over) bad++;
  console.log(`${over ? '✗' : '✓'} ${src.padEnd(30)} ${kb(n).padStart(8)} thô, ${kb(gzs(new Set(set))).padStart(7)} gzip (gồm chunk dùng chung chưa tải: ${set.length} file)${lim ? `  trần ${lim} KB thô` : ''}`);
  if (verbose) for (const f of set) console.log(`    ${f}: ${Object.entries(outs[f].inputs).map(([k, v]) => `${k} ${(v.bytesInOutput / 1024).toFixed(1)}`).join(', ')}`);
}
process.exit(bad ? 1 : 0);
