// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Server tĩnh nhỏ cho bản demo (demo-dist/). Cổng: PORT hoặc 5300 (bận thì thử cổng kế). Dừng: Ctrl+C.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../demo-dist');
if (!existsSync(path.join(ROOT, 'index.html'))) { console.error('Chưa có demo-dist/: chạy `npm run demo:build` trước.'); process.exit(1); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, path.normalize(p));
  if (!f.startsWith(ROOT) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end('404'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  createReadStream(f).pipe(res);
});
let port = +(process.env.PORT || 5300);
server.on('error', (e) => { if (e.code === 'EADDRINUSE' && !process.env.PORT && port < 5320) server.listen(++port, '127.0.0.1'); else throw e; });
server.on('listening', () => console.log(`Office Garden demo: http://127.0.0.1:${port}/  (Ctrl+C để dừng)`));
server.listen(port, '127.0.0.1');
