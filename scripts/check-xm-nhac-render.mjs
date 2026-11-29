// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Render từng bài nhạc Noel (src/season/xm-nhac-bai.js) bằng OfflineAudioContext trong Chrome headless (tắt tiếng): đủ thời lượng,
// không NaN, đỉnh < 1 (đo ở mức bus nhạc, chưa qua master 0,35 × bus 0,5 của src/sfx.js), RMS; bản đủ lớp và bản máy yếu (lite).
// Cần server local đang chạy (npm start, cổng tuỳ ý). Chạy: node scripts/check-xm-nhac-render.mjs http://localhost:5173
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';

const base = process.argv[2] || 'http://localhost:5173';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', PORT = 9400 + Math.floor(Math.random() * 400);
const dir = mkdtempSync(path.join(tmpdir(), 'xm-nhac-'));
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, '--headless=new', '--mute-audio', '--use-mock-keychain', '--password-store=basic', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function json(p) { for (let i = 0; i < 50; i++) { try { return await (await fetch(`http://127.0.0.1:${PORT}${p}`, p.startsWith('/json/new') ? { method: 'PUT' } : {})).json(); } catch { await sleep(200); } } throw new Error('no cdp'); }
let bad = 0;
try {
  const t = await json(`/json/new?${encodeURIComponent(`${base}/styles.css`)}`);
  const sock = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = new Map(), errs = [];
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } if (m.method === 'Runtime.exceptionThrown' || (m.method === 'Runtime.consoleAPICalled' && /error|warning/.test(m.params.type))) errs.push(JSON.stringify(m.params).slice(0, 200)); };
  await new Promise((r) => { sock.onopen = r; });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); sock.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await sleep(1500);
  const expr = `(async () => {
    const M = await import('/src/season/xm-nhac-bai.js'); const out = [];
    for (const lite of [false, true]) for (const s of M.SONGS) {
      const sec = M.songSeconds(s), sr = 22050, len = Math.ceil((sec + 4) * sr);
      const ctx = new OfflineAudioContext(1, len, sr), fx = M.makeFx(ctx, ctx.destination);
      let t = 0.05; const n = M.totalBars(s); for (let b = 0; b < n; b++) t += M.playBar(ctx, fx.input, s, b, t, lite);
      const t0 = performance.now(), buf = await ctx.startRendering(), ms = performance.now() - t0, d = buf.getChannelData(0);
      let peak = 0, nan = 0, sum = 0, last = 0; for (let i = 0; i < d.length; i++) { const v = d[i]; if (!Number.isFinite(v)) { nan++; continue; } const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; if (a > 1e-4) last = i; }
      out.push({ id: s.id, name: s.name, lite, sec: +sec.toFixed(1), sched: +t.toFixed(1), heard: +(last / sr).toFixed(1), peak: +peak.toFixed(3), rmsDb: +(10 * Math.log10(sum / d.length)).toFixed(1), nan, renderMs: Math.round(ms) });
    }
    return out; })()`;
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500));
  for (const x of r.result.result.value) {
    const good = x.nan === 0 && x.peak < 1 && x.peak > 0.02 && x.heard >= x.sec - 3;
    if (!good) bad++;
    console.log(`${good ? '✓' : '✗'} ${x.id.padEnd(10)} ${x.lite ? 'lite' : 'đủ  '} ${String(x.sec).padStart(6)} s (nghe tới ${x.heard} s)  đỉnh bus ${x.peak.toFixed(3)} → loa ≈ ${(x.peak * 0.175).toFixed(3)}  RMS ${x.rmsDb} dBFS  NaN ${x.nan}  render ${x.renderMs} ms`);
  }
  if (errs.length) { bad++; console.log('✗ console:', errs.join('\n')); } else console.log('✓ console sạch');
  sock.close();
} catch (e) { bad++; console.error('✗', e.message); } finally { chrome.kill('SIGTERM'); await sleep(500); try { rmSync(dir, { recursive: true, force: true }); } catch { /* bỏ qua */ } }
process.exit(bad ? 1 : 0);
