// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Dựng bản demo tĩnh của Office Garden vào demo-dist/: chạy hoàn toàn trong trình duyệt, không cần tài khoản Convex / Cloudflare.
// Chép src/ + tài nguyên vào .demo-build/ (tạm), vá bản sao (patches.mjs), thêm shim Worker pet (D1 = sql.js), build bằng esbuild.
// Không sửa file nào của mã nguồn. Chạy: npm run demo (build + mở server tĩnh) hoặc npm run demo:build.
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyPatches } from './patches.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const APP = path.join(ROOT, '.demo-build');
const OUT = path.join(ROOT, 'demo-dist');

// 1. Chép nguồn (bản sao để vá).
rmSync(APP, { recursive: true, force: true });
mkdirSync(APP, { recursive: true });
for (const p of ['src', 'index.html', 'styles.css', 'updates.json', 'pet-worker/src', 'pet-worker/migrations', 'convex']) {
  if (existsSync(path.join(ROOT, p))) cpSync(path.join(ROOT, p), path.join(APP, p), { recursive: true });
}
cpSync(path.join(ROOT, existsSync(path.join(ROOT, 'team.config.json')) ? 'team.config.json' : 'team.config.example.json'), path.join(APP, 'team.config.json'));
mkdirSync(path.join(APP, 'src/demo'), { recursive: true });
cpSync(path.join(HERE, 'shim/petworker.js'), path.join(APP, 'src/demo/petworker.js'));
// Mọi migration D1 theo thứ tự (bỏ dữ liệu bài karaoke: bản demo không có YouTube).
const migs = readdirSync(path.join(APP, 'pet-worker/migrations')).filter((f) => f.endsWith('.sql') && !/karaoke_seed/.test(f)).sort();
writeFileSync(path.join(APP, 'src/demo/migrations.js'), migs.map((f, i) => `import m${i} from '../../pet-worker/migrations/${f}';`).join('\n') + `\nexport default [${migs.map((_, i) => `m${i}`).join(', ')}];\n`);

// 2. Vá bản sao.
applyPatches(APP);

// 3. Build.
rmSync(OUT, { recursive: true, force: true });
mkdirSync(path.join(OUT, 'assets'), { recursive: true });
const configPlugin = {
  name: 'demo-config',
  setup(b) {
    b.onLoad({ filter: /[\\/]src[\\/]config\.js$/ }, () => ({ contents: "export const CONVEX_URL = '';\nexport const RELAY_URL = '';\nexport const PET_URL = '';\n", loader: 'js' }));
  },
};
const js = await build({
  entryPoints: [path.join(APP, 'src/main.js')],
  bundle: true, splitting: true, format: 'esm', target: 'es2022', minify: true,
  external: ['three', 'three/addons/*'],
  plugins: [configPlugin],
  outdir: path.join(OUT, 'assets'), entryNames: 'app-[hash]', chunkNames: 'c-[hash]',
  metafile: true, legalComments: 'none', charset: 'utf8', logLevel: 'warning',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.sql': 'text' },
});
const outs = js.metafile.outputs;
const entryOut = Object.keys(outs).find((f) => outs[f].entryPoint && outs[f].entryPoint.endsWith('src/main.js'));
const appJs = 'assets/' + path.basename(entryOut);
const css = await build({ entryPoints: [path.join(APP, 'styles.css')], bundle: true, minify: true, write: false, outfile: 'styles.css', external: ['*.woff2'] });
writeFileSync(path.join(OUT, 'assets/styles.css'), css.outputFiles[0].text);

let html = readFileSync(path.join(APP, 'index.html'), 'utf8');
const swap = (from, to) => { if (!html.includes(from)) throw new Error(`index.html thiếu ${from}`); html = html.replace(from, to); };
swap('href="styles.css"', 'href="assets/styles.css"');
swap('<script type="module" src="src/main.js"></script>', `<script type="module" src="${appJs}"></script>`);
writeFileSync(path.join(OUT, 'index.html'), html);
if (existsSync(path.join(APP, 'updates.json'))) cpSync(path.join(APP, 'updates.json'), path.join(OUT, 'updates.json'));
if (existsSync(path.join(ROOT, 'updates'))) cpSync(path.join(ROOT, 'updates'), path.join(OUT, 'updates'), { recursive: true });
cpSync(path.join(ROOT, 'sounds'), path.join(OUT, 'sounds'), { recursive: true, filter: (p) => !/\.(md|wav)$/.test(p) });
cpSync(path.join(HERE, 'vendor'), path.join(OUT, 'vendor'), { recursive: true }); // sql.js wasm
rmSync(APP, { recursive: true, force: true });

let n = 0, total = 0;
const walk = (d) => { for (const f of readdirSync(d)) { const p = path.join(d, f); const s = statSync(p); if (s.isDirectory()) walk(p); else { n++; total += s.size; } } };
walk(OUT);
console.log(`demo-dist/: ${n} file, ${(total / 1048576).toFixed(2)} MB`);
