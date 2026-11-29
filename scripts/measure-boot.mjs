// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo thời gian vào app (Chrome headless=new qua CDP, tắt tiếng): long task, mốc paint, request, tổng thời gian chặn luồng chính.
// node scripts/measure-boot.mjs <url> [THROTTLE=4] [giây=20]   ·  trước khi chạy: npm start ở cổng riêng (bản local, tự vào bằng ?as=).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
const [base = 'http://localhost:5320', secs = '20'] = process.argv.slice(2);
const RATE = Number(process.env.THROTTLE || 4), SECS = Number(secs), PORT = 9500 + Math.floor(Math.random() * 300);
const dir = mkdtempSync(path.join(tmpdir(), 'boot-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [`--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, '--headless=new', '--window-size=1440,900', '--no-first-run', '--mute-audio', '--use-mock-keychain', '--password-store=basic', '--use-angle=metal', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HOOK = `(()=>{window.__lt=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask',buffered:true})}catch{}
window.__raf=[];let last=0;const f=t=>{if(last)window.__raf.push(Math.round(t-last));last=t;requestAnimationFrame(f)};requestAnimationFrame(f);
window.__dc=0;{const Q=WebGL2RenderingContext.prototype,de=Q.drawElements;Q.drawElements=function(...a){window.__dc++;return de.apply(this,a)}}window.__gl={link:0,wait:0,waitMax:0,t:[]};const P=WebGL2RenderingContext.prototype,lp=P.linkProgram,gp=P.getProgramParameter;
P.linkProgram=function(p){window.__gl.link++;return lp.call(this,p)};
P.getProgramParameter=function(p,k){const t=performance.now();const r=gp.call(this,p,k);const d=performance.now()-t;if(k===this.LINK_STATUS){window.__gl.wait+=d;if(d>window.__gl.waitMax)window.__gl.waitMax=d;if(d>5)window.__gl.t.push([Math.round(t),Math.round(d)])}return r};})()`;
try {
  let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json(); break; } catch { await sleep(200); } }
  const sock = new WebSocket(list.webSocketDebuggerUrl); let id = 0; const pend = new Map(); const reqs = [];
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === 'Network.responseReceived') reqs.push(m.params.response.url.replace(/^https?:\/\/[^/]+/, ''));
    if (m.method === 'Network.loadingFinished') reqs.push(['fin', m.params.encodedDataLength]); };
  await new Promise((r) => { sock.onopen = r; });
  const send = (method, params = {}) => { const i = ++id; sock.send(JSON.stringify({ id: i, method, params })); return new Promise((r) => pend.set(i, r)); };
  const ev = async (x) => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); if (process.env.PROF) { await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 1000 }); await send('Profiler.start'); }
  await send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
  if (RATE > 1) await send('Emulation.setCPUThrottlingRate', { rate: RATE });
  await send('Page.navigate', { url: `${base}/?as=SangLN` });
  await sleep(SECS * 1000);
  if (process.env.DRAG) { // đo khung hình lúc kéo chuột xoay camera: DRAG=<giây>
    await ev('window.__raf.length=0;window.__lt.length=0;window.__dc0=window.__dc;window.__fr=[];(function g(){let l=window.__dc;const f=()=>{if(window.__dc!==l){window.__fr.push(performance.now());l=window.__dc}requestAnimationFrame(f)};f()})();1');
    const t0 = Date.now(); let a = 0;
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 700, y: 400, button: 'left', buttons: 1, clickCount: 1 });
    while (Date.now() - t0 < Number(process.env.DRAG) * 1000) { a += 0.15; await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700 + Math.cos(a) * 250, y: 400 + Math.sin(a) * 120, button: 'left', buttons: 1 }); await sleep(16); }
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 700, y: 400, button: 'left', buttons: 0, clickCount: 1 });
    const dr = JSON.parse(await ev('JSON.stringify(window.__fr)')); const gaps = dr.slice(1).map((v, i) => Math.round(v - dr[i])).sort((x, y) => x - y); console.log('DRAWN', JSON.stringify({ drawnFrames: dr.length, perSec: Math.round(dr.length / Number(process.env.DRAG)), gapP50: gaps[Math.floor(gaps.length / 2)], gapP95: gaps[Math.floor(gaps.length * 0.95)], gapMax: gaps[gaps.length - 1] }));
    const f = JSON.parse(await ev('JSON.stringify(window.__raf)')).sort((x, y) => x - y); const q = (p) => f[Math.min(f.length - 1, Math.floor(f.length * p))];
    console.log('DRAG', JSON.stringify({ rate: RATE, frames: f.length, fps: Math.round(f.length / Number(process.env.DRAG)), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: f[f.length - 1], over50: f.filter((x) => x > 50).length }));
  }
  const r = await ev(`(()=>{const lt=window.__lt,raf=window.__raf,n=performance.getEntriesByType('navigation')[0];const paints=Object.fromEntries(performance.getEntriesByType('paint').map(p=>[p.name,Math.round(p.startTime)]));
   const sum=lt.reduce((a,x)=>a+x[1],0),blk=lt.reduce((a,x)=>a+Math.max(0,x[1]-50),0);
   const big=raf.filter(x=>x>100);const canvas=!!document.querySelector('canvas');
   return JSON.stringify({rate:${RATE},dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd),paints,longtasks:lt.length,ltSumMs:Math.round(sum),blockingMs:Math.round(blk),top:lt.slice().sort((a,b)=>b[1]-a[1]).slice(0,8),firstLTs:lt.slice(0,6),rafFrames:raf.length,rafGt100:big.length,rafMax:Math.max(0,...raf),canvas,gl:{link:window.__gl.link,waitMs:Math.round(window.__gl.wait),maxMs:Math.round(window.__gl.waitMax),n5:window.__gl.t.length,first:window.__gl.t.slice(0,5)},nRes:performance.getEntriesByType('resource').length})})()`);
  console.log(r);
  if (process.env.PROF) {
    const pr = (await send('Profiler.stop')).result.profile; const byId = new Map(pr.nodes.map((n) => [n.id, n])); const self = new Map();
    pr.samples.forEach((sid, i) => { self.set(sid, (self.get(sid) || 0) + (pr.timeDeltas[i] || 0)); });
    const agg = new Map(); for (const [nid, us] of self) { const n = byId.get(nid), cf = n.callFrame; const k = `${cf.functionName || '(anon)'} ${cf.url.replace(/^https?:\/\/[^/]+/, '')}:${cf.lineNumber}`; agg.set(k, (agg.get(k) || 0) + us); }
    const par = new Map(); pr.nodes.forEach((n) => (n.children || []).forEach((c) => par.set(c, n.id)));
    const top = [...self].sort((a, b) => b[1] - a[1]).filter(([nid]) => byId.get(nid).callFrame.functionName !== '(idle)').slice(0, 3);
    for (const [nid, us] of top) { const ch = []; let c = nid; while (c && ch.length < 12) { const cf = byId.get(c).callFrame; ch.push(`${cf.functionName || '(anon)'}@${cf.url.split('/').pop()}:${cf.lineNumber}`); c = par.get(c); } console.log(`CHAIN ${Math.round(us / 1000)}ms: ${ch.join(' < ')}`); }
    const incl = new Map(); const tot = (nid) => { const n = byId.get(nid); let t = self.get(nid) || 0; for (const c of n.children || []) t += tot(c); incl.set(nid, t); return t; }; tot(pr.nodes[0].id);
    const incAgg = new Map(); for (const [nid, us] of incl) { const cf = byId.get(nid).callFrame; if (!/\/src\//.test(cf.url)) continue; const k = `${cf.functionName || '(anon)'} ${cf.url.replace(/^https?:\/\/[^/]+/, '')}:${cf.lineNumber}`; incAgg.set(k, Math.max(incAgg.get(k) || 0, us)); }
    console.log('INCL (src, ms):\n' + [...incAgg].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, us]) => `${Math.round(us / 1000)}ms  ${k}`).join('\n'));
    console.log([...agg].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, us]) => `${Math.round(us / 1000)}ms  ${k}`).join('\n'));
  }
  sock.close();
} finally { chrome.kill(); await sleep(500); try { rmSync(dir, { recursive: true, force: true }); } catch {} }
