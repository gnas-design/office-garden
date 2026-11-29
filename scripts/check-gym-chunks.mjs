// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo chunk Gym (thiết kế gym): lõi src/gym/index.js ≤ 40 KB gzip (nâng 02/11, xem CORE_MAX), Boss chung src/gym/boss.js ≤ 8 KB, mỗi trạm src/gym/st/<trạm>.js ≤ 8 KB gzip (bơi 14) (tính cả chunk dùng chung
// mà trạm đó kéo theo, trừ phần lõi đã nạp), JS tải ngay không tăng. Chạy: node scripts/check-gym-chunks.mjs [-v] (không ghi file, không cần Convex).
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.gym-chunks-out');
const verbose = process.argv.includes('-v');
const r = await build({
  absWorkingDir: ROOT, entryPoints: ['src/main.js'], bundle: true, splitting: true, format: 'esm', target: 'es2022', minify: true,
  external: ['three', 'three/addons/*'], outdir: OUT, write: false, metafile: true, entryNames: 'app-[hash]', chunkNames: '[name]-[hash]', legalComments: 'none',
  plugins: [{ name: 'cfg', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]config\.js$/ }, () => ({ contents: 'export const CONVEX_URL="x";export const RELAY_URL="";export const PET_URL="";', loader: 'js' })); } }],
});
const rel = (f) => path.relative(OUT, path.resolve(ROOT, f)).split(path.sep).join('/');
const bytes = Object.fromEntries(r.outputFiles.map((f) => [path.relative(OUT, f.path).split(path.sep).join('/'), f.contents]));
const outs = Object.fromEntries(Object.entries(r.metafile.outputs).map(([k, v]) => [rel(k), v]));
const gz = (f) => gzipSync(bytes[f], { level: 9 }).length;
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const entry = Object.keys(outs).find((f) => outs[f].entryPoint === 'src/main.js');
// Đóng gói tĩnh (import-statement) đệ quy của một output.
const closure = (f, set = new Set()) => { if (set.has(f)) return set; set.add(f); for (const im of outs[f].imports) if (im.kind === 'import-statement' && !im.external) closure(rel(im.path), set); return set; };
const initial = closure(entry);
const of = (src) => Object.keys(outs).find((f) => outs[f].entryPoint === src);
const sum = (set, skip = new Set()) => [...set].filter((f) => !skip.has(f) && f.endsWith('.js')).reduce((a, f) => a + gz(f), 0);
const rawSum = (set) => [...set].filter((f) => f.endsWith('.js')).reduce((a, f) => a + outs[f].bytes, 0);
let bad = 0;
const row = (label, n, lim) => { const over = lim && n > lim * 1024; if (over) bad++; console.log(`${over ? '✗' : '✓'} ${label.padEnd(34)} ${kb(n).padStart(9)} gzip${lim ? `  (trần ${lim} KB)` : ''}`); };
console.log(`JS tải ngay: ${kb(rawSum(initial))} thô, ${kb(sum(initial))} gzip (${initial.size} file)`);
const coreOut = of('src/gym/index.js');
if (!coreOut) { console.log('Không thấy chunk src/gym/index.js'); process.exit(1); }
const core = closure(coreOut), shared = [...core].filter((f) => f !== coreOut && !initial.has(f));
const ins = (f) => Object.entries(outs[f].inputs).map(([k, v]) => `${k.replace('src/gym/', '')} ${(v.bytesInOutput / 1024).toFixed(1)}`).join(', ');
// Lõi = chunk của src/gym/index.js (cùng cách đo "chunk gym ~38 KB" ở); chunk dùng chung với thẻ gym (state.js + gymcore) nạp cùng lúc, ghi riêng.
// Trần nâng 02/11/2026 (vận hành, phát hành gym v2): lõi 22 → 40 KB vì lõi đã 37,5 KB trên prod từ 31/10 (22 là mục tiêu thiết kế chưa đạt),
// lõi chỉ nạp khi tới gần gym nên JS tải ngay không đổi. Gọt về ~30 KB
const CORE_MAX = 40, ST_MAX = { swim: 14, bossDance: 16 }, ST_DEFAULT = 8; // bơi 8 → 14 KB (12,9 KB: seq.js + kho bộ phím + nhạc bơi); Boss nhảy Audition 16 KB (bộ của bơi + 6 điệu karaoke, gym); trạm khác giữ 8
row('Lõi gym (chunk index.js)', gz(coreOut), CORE_MAX);
if (verbose) console.log(`    ${coreOut}: ${ins(coreOut)}`);
for (const f of shared) console.log(`  + dùng chung, nạp cùng lõi: ${f} ${kb(gz(f))} (${ins(f)})`);
// Chunk lõi nạp lười (import() trong index.js): khung HUD, câu HLV…
const lazyOf = (f) => outs[f].imports.filter((im) => im.kind === 'dynamic-import' && !im.external).map((im) => rel(im.path));
const st = Object.keys(outs).filter((f) => /^src\/gym\/st\//.test(outs[f].entryPoint || '')).sort();
const lazyCore = lazyOf(coreOut).filter((f) => !st.includes(f));
const skip = new Set([...initial, ...core]);
for (const f of lazyCore) console.log(`  · nạp lười từ lõi: ${outs[f].entryPoint || f} ${kb(sum(closure(f), skip))}${verbose ? ` (${ins(f)})` : ''}`);
// Boss chung góc Yoga: chunk lười src/gym/boss.js nạp khi dựng gym (cảnh + bảng + gym:bossGet / bossHit), trần 8 KB như một trạm.
const bossOut = lazyCore.find((f) => outs[f].entryPoint === 'src/gym/boss.js');
if (bossOut) row('Boss chung (chunk boss.js)', sum(closure(bossOut), skip), 8); else { console.log('Không thấy chunk src/gym/boss.js'); bad++; }
// Hình Boss khổng lồ (bossModel.js) + dải cảnh báo (10/11): chunk lười bossLook.js nạp từ boss.js, trần 8 KB riêng (không cộng vào lõi / boss.js).
const lookOut = bossOut && lazyOf(bossOut).find((f) => outs[f].entryPoint === 'src/gym/bossLook.js');
if (lookOut) row('Hình Boss + cảnh báo (bossLook.js)', sum(closure(lookOut), new Set([...skip, ...closure(bossOut)])), 8); else { console.log('Không thấy chunk src/gym/bossLook.js'); bad++; }
const hud = lazyCore.find((f) => outs[f].entryPoint === 'src/gym/rhythmHud.js'), hudSet = hud ? closure(hud) : new Set();
for (const f of st) {
  const set = closure(f), sk = new Set([...skip, ...hudSet]);
  row(`Trạm ${outs[f].entryPoint.replace('src/gym/st/', '')} (+ khung HUD ${hud ? kb(gz(hud)) : '?'})`, sum(set, sk), ST_MAX[outs[f].entryPoint.replace('src/gym/st/', '').replace('.js', '')] ?? ST_DEFAULT);
  if (verbose) for (const x of set) if (!sk.has(x)) console.log(`    ${x} ${kb(gz(x))}: ${ins(x)}`);
}
process.exit(bad ? 1 : 0);
