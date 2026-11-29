// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo bộ nhớ khi mở app lâu (Chrome headless qua CDP, tắt tiếng). Mỗi INTERVAL giây: ép dọn rác rồi ghi heap JS, số node DOM, listener,
// số mesh / geometry / texture trong cảnh, RAM cả cây Chrome. Cuối cùng in độ dốc (MB/giờ) để biết có rò rỉ không.
// PORT=5320 node server/index.js  →  MIN=30 INTERVAL=60 node scripts/measure-memory.mjs http://localhost:5320
import { spawn, execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
const [base = 'http://localhost:5320'] = process.argv.slice(2);
const MIN = Number(process.env.MIN || 30), INT = Number(process.env.INTERVAL || 60), PORT = 9500 + Math.floor(Math.random() * 300);
const dir = mkdtempSync(path.join(tmpdir(), 'mem-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [`--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, '--headless=new', '--window-size=1440,900', '--no-first-run', '--mute-audio', '--use-mock-keychain', '--password-store=basic', '--use-angle=metal', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' });
console.log('CHROME_PID', chrome.pid);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rss = () => { try { const t = execSync('ps -axo pid=,ppid=,rss=').toString().trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number)); const kids = new Set([chrome.pid]); let g = true; while (g) { g = false; for (const [p, pp] of t) if (kids.has(pp) && !kids.has(p)) { kids.add(p); g = true; } } return Math.round(t.filter(([p]) => kids.has(p)).reduce((a, [, , r]) => a + r, 0) / 1024); } catch { return -1; } };
const SCENE = `(()=>{try{let o=window.__denQA.me().ch.root;while(o.parent)o=o.parent;const g=new Set(),t=new Set(),m=new Set();let meshes=0;o.traverse(x=>{if(x.isMesh||x.isInstancedMesh||x.isLine||x.isPoints){meshes++;if(x.geometry)g.add(x.geometry);const ms=Array.isArray(x.material)?x.material:[x.material];for(const mm of ms){if(!mm)continue;m.add(mm);for(const k in mm){const v=mm[k];if(v&&v.isTexture)t.add(v)}}}});return {meshes,geoms:g.size,mats:m.size,tex:t.size}}catch(e){return null}})()`;
try {
  let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json(); break; } catch { await sleep(200); } }
  const sock = new WebSocket(list.webSocketDebuggerUrl); let id = 0; const pend = new Map();
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  await new Promise((r) => { sock.onopen = r; });
  const send = (method, params = {}) => { const i = ++id; sock.send(JSON.stringify({ id: i, method, params })); return new Promise((r) => pend.set(i, r)); };
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable'); await send('Performance.enable'); await send('HeapProfiler.enable');
  await send('Page.navigate', { url: `${base}/?as=SangLN${process.env.Q || ''}` });
  await sleep(15000);
  const rows = []; const N = Math.floor((MIN * 60) / INT);
  for (let i = 0; i <= N; i++) {
    await send('HeapProfiler.collectGarbage');
    const mt = Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map((x) => [x.name, x.value]));
    const sc = await ev(SCENE);
    const row = { min: Math.round((i * INT) / 6) / 10, heapMB: +(mt.JSHeapUsedSize / 1048576).toFixed(1), nodes: mt.Nodes, listeners: mt.JSEventListeners, docs: mt.Documents, rssMB: rss(), ...(sc || {}) };
    rows.push(row); console.log('ROW', JSON.stringify(row));
    if (i < N) await sleep(INT * 1000);
  }
  const fit = (k) => { const xs = rows.map((r) => r.min / 60), ys = rows.map((r) => r[k]); const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; const num = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0), den = xs.reduce((a, x) => a + (x - mx) ** 2, 0); return den ? +(num / den).toFixed(2) : 0; };
  console.log('SLOPE_PER_HOUR', JSON.stringify({ heapMB: fit('heapMB'), rssMB: fit('rssMB'), nodes: fit('nodes'), listeners: fit('listeners'), meshes: fit('meshes'), geoms: fit('geoms'), tex: fit('tex') }));
  sock.close();
} finally { try { process.kill(chrome.pid); } catch {} await sleep(500); try { execSync(`pkill -f -- '--user-data-dir=${dir}'`); } catch {} rmSync(dir, { recursive: true, force: true }); }
process.exit(0);
