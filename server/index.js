// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Server nhỏ, không cần thư viện ngoài: phục vụ file tĩnh + endpoint /api/board.
// Token Jira/Linear chỉ nằm ở server (.env), không bao giờ gửi xuống trình duyệt.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, loadEnv, buildBoard } from './board.js';

loadEnv();
const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '127.0.0.1'; // HOST=0.0.0.0 để máy khác trong mạng vào được
const CACHE_MS = Number(process.env.CACHE_SECONDS || 60) * 1000;

let cache = null;
async function getBoard(force) {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.data;
  const { data } = await buildBoard();
  cache = { at: Date.now(), data };
  return data;
}

// Chỉ phục vụ file giao diện — không bao giờ lộ .env, team.config.json hay code server.
const STATIC = /^\/(index\.html|styles\.css|updates\.json|updates\/[\w-]+\.webp|src\/(?:moto\/|snake2048\/|pet\/|season\/|css\/|gym\/|gym\/engines\/|gym\/st\/|aha\/|den\/|den\/co\/|den\/lich\/|den\/thay\/|den\/bat\/|den\/la\/|den\/loto\/|den\/wish\/|karaoke\/|karaoke\/vendor\/|farm\/|quest\/)?[\w-]+(?:\.css)?\.js|pet-worker\/src\/(?:shop|time)\.js|convex\/lib\/(?:gymcore|coelo)\.js|convex\/splendorBot(?:Hard)?\.js|sounds\/[\w-]+\/[\w-]+\.m4a)$/; // convex/splendorBot*.js: bot thuần cho bàn Splendor giả bản local (src/splendorLocal.js); sounds/: âm thanh game (võ đài); src/moto, src/snake2048, src/gym (+ engines, st), src/aha: chunk nạp khi cần
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.m4a': 'audio/mp4', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    // Chỉ bản local xem thử Vườn Pet: PET_DEV_SECRET (khoá dev của pet-worker/.dev.vars) đặt ở môi trường lúc chạy server thì
    // GET /__petdev trả token dev 12 giờ cho trình duyệt trên chính máy này (không in ra URL / console). Không đặt biến thì 404.
    if (url.pathname === '/__petdev') {
      const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
      if (!process.env.PET_DEV_SECRET || !local) { res.writeHead(404); res.end(); return; }
      const { sign } = await import('../pet-worker/src/token.js');
      // ?as=<tên> (tab local ?as=…): mỗi tên một email dev riêng để thử nhiều người (dọn phân chung đếm email khác nhau)
      const as = (url.searchParams.get('as') || '').trim().slice(0, 40), slug = as.normalize('NFD').replace(/[^\w]/g, '').toLowerCase();
      const iat = Math.floor(Date.now() / 1000), email = (slug ? `${slug}@example.vn` : process.env.PET_DEV_EMAIL || 'admin@example.vn').toLowerCase();
      const token = await sign('v1.', { e: email, n: as || process.env.PET_DEV_NAME || 'SangLN', m: 1, a: 0, aud: 'pet-dev', iat, exp: iat + 12 * 3600 }, process.env.PET_DEV_SECRET);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ token })); return;
    }
    // ⛄ Ném tuyết bản local (?mates=1): relay giả xin vé đóng băng như relay thật ký. Chỉ khi đặt SNOW_DEV_SECRET (= SNOW_SECRET của Worker dev)
    // và gọi từ chính máy này; không đặt thì 404 (bản local chơi được, không có 🪷).
    if (url.pathname === '/__snowdev') {
      const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
      if (!process.env.SNOW_DEV_SECRET || !local) { res.writeHead(404); res.end(); return; }
      const { signSnow, snowNonce } = await import('../pet-worker/src/snowTicket.js');
      const by = (url.searchParams.get('by') || '').slice(0, 40), to = (url.searchParams.get('to') || '').slice(0, 40);
      if (!by || !to) { res.writeHead(400); res.end(); return; }
      const tk = await signSnow({ by, to, at: Date.now(), nonce: snowNonce() }, process.env.SNOW_DEV_SECRET);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ tk })); return;
    }
    if (url.pathname === '/api/board') {
      const data = await getBoard(url.searchParams.has('refresh'));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(data));
    }
    const p = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!STATIC.test(p)) { res.writeHead(404); return res.end('Not found'); }
    const file = path.join(ROOT, p);
    await stat(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch (err) {
    const isApi = url.pathname.startsWith('/api/');
    if (isApi) console.error('[api/board]', err.message);
    res.writeHead(isApi ? 502 : 404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: isApi ? err.message : 'Not found' }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Office Garden: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}  (nguồn dữ liệu: ${process.env.DATA_SOURCE || 'sample'})`);
});
