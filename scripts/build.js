// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Build bản tĩnh cho Cloudflare vào dist/: chỉ gồm file giao diện + Convex client.
// Không copy server/, .env hay team.config.json -> không lộ ra web.
// CONVEX_URL lấy từ biến môi trường (đặt trên Cloudflare) hoặc .env.local (do `npx convex dev` tạo).
//
// JS gộp + nén gọn bằng esbuild, tách chunk (splitting): gói chính app-<hash>.js + chunk dùng chung, phần chỉ nạp khi cần
// (võ đài src/fight.js, dynamic import trong main.js) thành chunk riêng; three.js vẫn lấy từ CDN qua importmap trong index.html. CSS nén gọn.
// Mọi file trong dist/assets/ mang mã hash nội dung trong tên -> Cloudflare cache 1 năm (dist/_headers), sửa code là đổi tên file;
// index.html không hash nên trình duyệt luôn hỏi lại, nhận đúng tên file mới. Chạy local (npm start) vẫn phục vụ src/ gốc.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const ASSETS = path.join(DIST, 'assets');

const localEnv = existsSync(path.join(ROOT, '.env.local')) ? parseEnv(readFileSync(path.join(ROOT, '.env.local'), 'utf8')) : {};
const convexUrl = process.env.CONVEX_URL || localEnv.CONVEX_URL;
// Bộ chuyển tiếp realtime (tuỳ chọn): wss://... của worker Cloudflare. Không đặt thì app dùng Convex cho vị trí.
const relayUrl = process.env.RELAY_URL || localEnv.RELAY_URL || '';
// Worker Vườn Pet (https://office-garden-pet.<tài khoản>.workers.dev): không đặt thì Vườn Pet chưa mở nhận nuôi.
const petUrl = process.env.PET_URL || localEnv.PET_URL || '';
if (!convexUrl) {
  console.error('Thiếu CONVEX_URL (chạy `npm run setup` hoặc `npx convex dev` để tạo .env.local, hoặc đặt biến môi trường CONVEX_URL).');
  process.exit(1);
}

rmSync(DIST, { recursive: true, force: true });
mkdirSync(ASSETS, { recursive: true });

const hashed = (name, ext, content) => {
  const file = `${name}-${createHash('sha256').update(content).digest('hex').slice(0, 10)}${ext}`;
  writeFileSync(path.join(ASSETS, file), content);
  return `assets/${file}`;
};

// Convex client (nạp động bằng thẻ <script> trong src/api.js).
const convexJs = hashed('convex.browser', '.js', readFileSync(path.join(ROOT, 'node_modules/convex/dist/browser.bundle.js')));

// src/config.js thay bằng giá trị của bản deploy (file trong repo để trống cho chạy local).
const configPlugin = {
  name: 'deploy-config',
  setup(b) {
    b.onLoad({ filter: /[\\/]src[\\/]config\.js$/ }, () => ({
      contents: `export const CONVEX_URL = ${JSON.stringify(convexUrl)};\nexport const RELAY_URL = ${JSON.stringify(relayUrl)};\nexport const PET_URL = ${JSON.stringify(petUrl)};\n`,
      loader: 'js',
    }));
  },
};
// Đường dẫn Convex client trong src/api.js thay ngay lúc nạp nguồn (trước khi esbuild tính hash tên file, nên hash luôn đúng nội dung).
const convexPathPlugin = {
  name: 'convex-path',
  setup(b) {
    b.onLoad({ filter: /[\\/]src[\\/]api\.js$/ }, (args) => {
      const src = readFileSync(args.path, 'utf8');
      if (!src.includes('vendor/convex.browser.js')) throw new Error('Không thấy đường dẫn vendor/convex.browser.js trong src/api.js');
      return { contents: src.replaceAll('vendor/convex.browser.js', convexJs), loader: 'js' };
    });
  },
};
const js = await build({
  entryPoints: [path.join(ROOT, 'src/main.js')],
  bundle: true,
  splitting: true, // import('./fight.js') → chunk riêng nạp khi cần
  format: 'esm', // main.js dùng top-level await
  target: 'es2022',
  minify: true,
  external: ['three', 'three/addons/*'],
  plugins: [configPlugin, convexPathPlugin],
  outdir: ASSETS,
  entryNames: 'app-[hash]',
  chunkNames: '[name]-[hash]',
  metafile: true,
  legalComments: 'none',
});
const rel = (f) => path.relative(DIST, path.resolve(ROOT, f)).split(path.sep).join('/'); // 'assets/…'
const outs = js.metafile.outputs;
// Chỉ lấy output của src/main.js: esbuild cũng gắn entryPoint cho file nạp bằng import() động (vd. snake2048.js), lấy cái đầu tiên có thể ra nhầm.
const entryOut = Object.keys(outs).find((f) => outs[f].entryPoint === 'src/main.js');
if (!entryOut || !path.basename(entryOut).startsWith('app-')) throw new Error(`Không tìm thấy gói app từ src/main.js (được: ${entryOut})`);
const appJs = rel(entryOut);
// Gói tải ngay lúc mở trang = app + chunk nó import tĩnh (đệ quy); còn lại là chunk nạp khi cần.
const initial = new Set();
const walk = (f) => { if (initial.has(f)) return; initial.add(f); for (const im of outs[f].imports) if (im.kind === 'import-statement' && outs[im.path]) walk(im.path); };
walk(entryOut);
const lazyJs = Object.keys(outs).filter((f) => !initial.has(f) && f.endsWith('.js')).map(rel);
const initialJs = [...initial].map(rel);

const css = await build({ entryPoints: [path.join(ROOT, 'styles.css')], bundle: true, minify: true, write: false, outfile: 'styles.css', external: ['*.woff2'] });
const appCss = hashed('styles', '.css', css.outputFiles[0].text);

let html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const swap = (from, to) => {
  if (!html.includes(from)) throw new Error(`index.html không còn ${from}`);
  html = html.replace(from, to);
};
swap('href="styles.css"', `href="${appCss}"`);
swap('<script type="module" src="src/main.js"></script>', `<script type="module" src="${appJs}"></script>`);
// C-2: tải song song thay vì nối tiếp. modulepreload các chunk tải ngay + three.js / addon (lấy từ import external của gói tải ngay
// trong metafile, đổi ra URL theo importmap của index.html), preload script Convex (api.js chèn sau khi loadBoard xong), preconnect CDN / font.
const imap = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
const cdnOf = (spec) => (imap[spec] ? imap[spec] : Object.entries(imap).filter(([k]) => k.endsWith('/') && spec.startsWith(k)).map(([k, v]) => v + spec.slice(k.length))[0]);
const ext = new Set(); for (const f of initial) for (const im of outs[f].imports) if (im.external && /^three(\/|$)/.test(im.path)) ext.add(im.path);
const pre = [
  '<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin />', '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
  ...[...ext].map(cdnOf).filter(Boolean).map((u) => `<link rel="modulepreload" href="${u}" crossorigin />`),
  ...initialJs.filter((f) => f !== appJs).map((f) => `<link rel="modulepreload" href="${f}" />`),
  `<link rel="preload" as="script" href="${convexJs}" />`,
];
swap('</head>', `  ${pre.join('\n  ')}\n</head>`);
writeFileSync(path.join(DIST, 'index.html'), html);
// Âm thanh game (sounds/<game>/*.m4a, nạp khi cần bằng đường dẫn tương đối, vd. src/fightSfx.js): chép nguyên vào dist/sounds.
// Bảng cập nhật 📢: updates.json (BA soạn) chép nguyên, không hash; src/updates.js tải bằng fetch no-cache nên sửa nội dung không cần đổi JS.
cpSync(path.join(ROOT, 'updates.json'), path.join(DIST, 'updates.json'));
// Header cho Cloudflare (Workers static assets hoặc Pages đọc dist/_headers): cache 1 năm cho file có hash, 1 ngày cho âm thanh.
writeFileSync(path.join(DIST, '_headers'), [
  '/*', '  Permissions-Policy: microphone=(self), camera=(self)',
  '/assets/*', '  Cache-Control: public, max-age=31536000, immutable',
  '/sounds/*', '  Cache-Control: public, max-age=86400', '',
].join('\n'));
if (existsSync(path.join(ROOT, 'updates'))) cpSync(path.join(ROOT, 'updates'), path.join(DIST, 'updates'), { recursive: true }); // ảnh thẻ (thiết kế, WebP 480×270 ≤ 40 KB), chỉ tải khi mở bảng (loading=lazy)
cpSync(path.join(ROOT, 'sounds'), path.join(DIST, 'sounds'), { recursive: true, filter: (p) => !/\.md$/.test(p) });

console.log(`Đã build vào dist/ (Convex: ${convexUrl}${relayUrl ? `, relay: ${relayUrl}` : ''})`);

// Bảng dung lượng + cảnh báo ngân sách (chỉ cảnh báo, không làm build lỗi trên Cloudflare).
const BUDGETS = [
  { files: initialJs, label: 'JS ứng dụng tải ngay (app + chunk dùng chung)', limitKb: 500 },
  { files: [appCss], label: 'CSS', limitKb: 65 }, // 29/10: tách CSS Võ đài / Photobooth / Bảng cập nhật vào chunk (src/css/*.css.js) còn ~60 KB; mục tiêu vận hành ≤ 45 KB khi tách thêm Splendor. Game mới đặt CSS trong src/css riêng
];
const fmt = (n) => `${(n / 1024).toFixed(1)} KB`;
const rows = [...initialJs, ...lazyJs, appCss, convexJs, 'index.html'].map((f) => {
  const buf = readFileSync(path.join(DIST, f));
  return { f, raw: buf.length, gz: gzipSync(buf, { level: 9 }).length, br: brotliCompressSync(buf).length };
});
const w = Math.max(...rows.map((r) => r.f.length));
console.log(`${'File'.padEnd(w)}  ${'Thô'.padStart(10)}  ${'gzip'.padStart(10)}  ${'brotli'.padStart(10)}`);
for (const r of rows) console.log(`${r.f.padEnd(w)}  ${fmt(r.raw).padStart(10)}  ${fmt(r.gz).padStart(10)}  ${fmt(r.br).padStart(10)}${lazyJs.includes(r.f) ? '  (nạp khi cần)' : ''}`);
const sum = (files) => files.reduce((a, f) => a + rows.find((r) => r.f === f).raw, 0);
console.log(`JS tải ngay: ${fmt(sum(initialJs))} (${initialJs.length} file); nạp khi cần: ${fmt(sum(lazyJs))} (${lazyJs.length} file)`);
for (const { files, label, limitKb } of BUDGETS) {
  const size = sum(files) / 1024;
  if (size > limitKb) console.warn(`⚠ CẢNH BÁO NGÂN SÁCH: ${label} ${size.toFixed(0)} KB vượt ngưỡng ${limitKb} KB (${files.join(', ')}). Build vẫn thành công.`);
}
