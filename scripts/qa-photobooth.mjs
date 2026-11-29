// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// QA khung Photobooth bằng Chrome thật + camera giả (tắt tiếng, không Keychain): với mỗi kiểu chụp, chụp thử rồi lưu
// (a) màn xem trước (có khung phủ) của từng khung Noel, (b) ảnh ghép từng khung. Ghép lưới bằng sharp-free canvas trong trang.
// node scripts/qa-photobooth.mjs <thư mục ra> [khóa khung,khóa khung...]   (mặc định xm1..xm8)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.resolve(process.argv[2] || 'qa-out'); mkdirSync(out, { recursive: true });
const FR = (process.argv[3] || 'xm1,xm2,xm3,xm4,xm5,xm6,xm7,xm8').split(',');
const LAY = ['polaroid', 'strip4', 'grid4', 'grid6'];
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css' };
const srv = createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(root, u); if (!f.startsWith(root) || !existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); r.end(readFileSync(f)); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const web = srv.address().port, PORT = 9700 + Math.floor(Math.random() * 200);
const dir = mkdtempSync(path.join(tmpdir(), 'pbqa-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [`--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, '--headless=new', '--window-size=1280,900', '--no-first-run', '--mute-audio', '--use-mock-keychain', '--password-store=basic', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanup = () => { try { chrome.kill('SIGKILL'); } catch {} srv.close(); try { rmSync(dir, { recursive: true, force: true }); } catch {} };
process.on('exit', cleanup);
try {
  let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json(); break; } catch { await sleep(200); } }
  const sock = new WebSocket(list.webSocketDebuggerUrl); let id = 0; const pend = new Map();
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  await new Promise((r) => { sock.onopen = r; });
  const send = (method, params = {}) => { const i = ++id; sock.send(JSON.stringify({ id: i, method, params })); return new Promise((r) => pend.set(i, r)); };
  const ev = async (x) => { const r = (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails)); return r.result?.value; };
  const shot = async (clip, file) => { const r = await send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } }); writeFileSync(path.join(out, file), Buffer.from(r.result.data, 'base64')); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${web}/scripts/qa-photobooth.html?xmnow=2026-12-01` });
  for (let i = 0; i < 100 && !(await ev('window.ready')); i++) await sleep(200);
  await ev(`localStorage.clear(); pb.open()`);
  await sleep(1500);
  const info = {};
  for (const lay of LAY) {
    await ev(`document.querySelector('[data-layout="${lay}"]').click()`);
    await sleep(300);
    // (a) màn xem trước từng khung (trước khi chụp)
    for (const fr of FR) {
      await ev(`document.querySelector('[data-frame="${fr}"]').click()`); await sleep(250);
      const c = await ev(`(()=>{const r=document.querySelector('.pb-bezel').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`);
      await shot(c, `xem-truoc-${fr}-${lay}.png`);
    }
    // (b) chụp một lần rồi đổi khung (ghép lại)
    await ev(`document.querySelector('.pb-shoot').click()`);
    for (let i = 0; i < 200; i++) { await sleep(300); if (await ev(`(()=>{const b=document.querySelector('.pb-save');return !b.hidden&&!b.disabled})()`)) break; }
    for (const fr of FR) {
      await ev(`document.querySelector('[data-frame="${fr}"]').click()`);
      await sleep(400);
      for (let i = 0; i < 100; i++) { if (await ev(`(()=>{const b=document.querySelector('.pb-save');return !b.hidden&&!b.disabled})()`)) break; await sleep(200); }
      const d = await ev(`document.querySelector('.pb-canvas').toDataURL('image/png')`);
      writeFileSync(path.join(out, `anh-ghep-${fr}-${lay}.png`), Buffer.from(d.split(',')[1], 'base64'));
    }
    await ev(`document.querySelector('.pb-retake').click()`); await sleep(500);
  }
  console.log('xong ->', out);
} finally { cleanup(); }
