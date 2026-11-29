// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo FPS Rắn Công Sở trong app thật (Chrome headless=new qua CDP, tắt tiếng). 1 tab app thật (đo) + (N−1) "người chơi nhẹ" (trang cùng origin chạy net.js, không 3D)
// nói chuyện qua relay local (BroadcastChannel; chạy `npm start` bản local, không CONVEX_URL). Cần Google Chrome ở /Applications.
// node scripts/measure-snake2048-fps.mjs <url> <số người> <giây> <host|client> [nhãn]   ·   BURN=12 THROTTLE=3 … : giả máy yếu (tải CPU nền + CPU chậm 3×)
// In một dòng JSON: fps, p50/p95/p99/max thời gian khung, số khung > 33 / > 50 ms, chuỗi ≥ 2 khung > 33 ms, long task, thời gian từng vòng rAF (tick = cảnh 3D, frame = game).
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
const [base = 'http://localhost:5174', nP = '6', secs = '20', role = 'client', label = ''] = process.argv.slice(2);
const N = Number(nP), SECS = Number(secs), PORT = 9400 + Math.floor(Math.random() * 400);
// NET="lag=120&jitter=40&spike=0.02&spikeMs=300": mạng giả ở relay local (src/local.js createLocalSnakeRelay), áp cho mọi tab
const NETQ = process.env.NET ? `&${process.env.NET}` : '';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = mkdtempSync(path.join(tmpdir(), 'snake-fps-'));
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, ...(process.env.HEADFUL === '1' ? [] : ['--headless=new']), '--window-size=1440,900', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...(process.env.CPU ? [] : []), 'about:blank'], { stdio: 'ignore' });
const consoleErr = []; // lỗi / cảnh báo console của các tab (app thật + người chơi nhẹ): in kèm kết quả để kiểm "console sạch"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withTimeout = (p, ms, what) => Promise.race([p, sleep(ms).then(() => { throw new Error(`hết giờ: ${what}`); })]);
async function json(p) { for (let i = 0; i < 50; i++) { try { return await (await fetch(`http://127.0.0.1:${PORT}${p}`, p.startsWith('/json/new') ? { method: 'PUT' } : {})).json(); } catch { await sleep(200); } } throw new Error('no cdp'); }
function connect(ws) {
  const sock = new WebSocket(ws); let id = 0; const pend = new Map();
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') consoleErr.push(`exception: ${(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || '').slice(0, 160)}`);
    if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) consoleErr.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 160)}`); if (m.method === 'Debugger.paused') { console.error('TREO TẠI:'); for (const f of m.params.callFrames.slice(0, 14)) console.error('  ', f.functionName || '(anon)', f.url.split('/').pop() + ':' + (f.location.lineNumber + 1) + ':' + f.location.columnNumber); process.exit(2); } };
  const ready = new Promise((r) => { sock.onopen = r; });
  const send = async (method, params = {}) => { await ready; const i = ++id; sock.send(JSON.stringify({ id: i, method, params })); return withTimeout(new Promise((r) => pend.set(i, r)), 60000, method); };
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
  const key = async (code) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, code, key: ' ', windowsVirtualKeyCode: 32, text: type === 'keyDown' ? ' ' : undefined }); };
  return { send, ev, key, close: () => sock.close() };
}
const RAF_HOOK = `(()=>{const raf=window.requestAnimationFrame.bind(window); window.__rafT={}; window.requestAnimationFrame=(cb)=>raf((t)=>{const s=performance.now(); cb(t); const d=performance.now()-s; if(window.__rafOn){(window.__rafT[cb.name||'anon'] ||= []).push(d);} });})()`;
const BOT = (name) => `(async()=>{const { createTable } = await import('/src/snake2048/net.js'); const { createLocalSnakeRelay } = await import('/src/local.js');
  const relay = createLocalSnakeRelay(${JSON.stringify(name)}); const t = createTable({ relay, name: ${JSON.stringify(name)}, best: 800 }); relay.onMessage((m)=>t.onMessage(m)); t.join(); window.__t=t;
  let last=performance.now(), a=Math.random()*6, revAt=0, boostT=0; setInterval(()=>{const now=performance.now(), dt=Math.min(0.1,(now-last)/1000); last=now; a+=(Math.random()-0.5)*0.25; const me=t.me; let target=a;
    if(boostT<=0 && Math.random()<dt/8) boostT=1; boostT-=dt; /* tăng tốc từng đợt 1 s, khoảng 8 s một lần, như người thật (trước 28/10: bật/tắt ngẫu nhiên mỗi khung, máy khách gửi điều khiển dồn dập, chủ bàn hạ nhịp cả trận) */
    if(me&&me.alive&&Math.hypot(me.x,me.y)>45) target=Math.atan2(-me.y,-me.x); t.update(dt,{target, boost: boostT>0}); if(me&&!me.alive&&now-revAt>2500){revAt=now; t.revive();} },16); return 1})()`;
async function realTab(name) {
  const t = await json(`/json/new?${encodeURIComponent('about:blank')}`); const c = connect(t.webSocketDebuggerUrl);
  await c.send('Page.enable'); await c.send('Runtime.enable'); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await c.send('Page.addScriptToEvaluateOnNewDocument', { source: RAF_HOOK });
  await c.send('Page.navigate', { url: `${base}/?as=${encodeURIComponent(name)}${NETQ}` }); await sleep(7000);
  await c.ev(`[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||b.title||'').includes('Chọn trò chơi trong Game Room'))?.click(), 1`); await sleep(300);
  await c.ev(`[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||b.title||b.textContent).includes('máy arcade chơi rắn'))?.click(), 1`);
  for (let k = 0; k < 60; k++) { await sleep(500); if (await c.ev(`!![...document.querySelectorAll('.pong-prompt')].find(p=>p.offsetParent && /Rắn Công Sở/.test(p.textContent))`)) break; }
  await c.key('Space');
  let st = '';
  for (let k = 0; k < 30; k++) { await sleep(500); st = await c.ev(`(()=>{const p=document.querySelector('.s48-panel [data-act=play]'); if(p && !document.querySelector('.s48-top-hud')){p.click(); return 'click'} return document.querySelector('.s48-top-hud')?.innerText||''})()`); if (st && st !== 'click' && !/Đang vào/.test(st)) break; }
  await c.ev(`(()=>{const cv=document.querySelector('.s48-stage canvas'); let a=Math.random()*6; window.__steer=setInterval(()=>{a+=(Math.random()-0.5)*0.6; const r=cv.getBoundingClientRect(); cv.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+r.width/2+Math.cos(a)*200, clientY:r.top+r.height/2+Math.sin(a)*150,bubbles:true}));},120); window.__rev=setInterval(()=>{document.querySelector('.s48-panel [data-act=play]')?.click()},1500); return 1})()`);
  return c;
}
const tabs = []; let burner = null;
try {
  await json('/json/version');
  const names = ['Yến', 'Ly', 'MinhThư', 'Khải', 'TùngVT', 'Tí', 'Châu'];
  const bots = async (k) => { for (let i = 0; i < k; i++) { const t = await json(`/json/new?${encodeURIComponent(`${base}/styles.css?as=${names[i]}${NETQ}`)}`); const c = connect(t.webSocketDebuggerUrl); await c.send('Runtime.enable'); await sleep(800); await c.ev(BOT(names[i])); tabs.push(c); await sleep(300); } };
  let m;
  if (role === 'client') { await bots(N - 1); await sleep(2000); m = await realTab('SangLN'); }
  else { m = await realTab('SangLN'); await bots(N - 1); }
  tabs.push(m);
  await m.send('Page.bringToFront'); if (process.env.THROTTLE) await m.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.THROTTLE) }); await sleep(5000);

  burner = process.env.BURN ? spawn(process.execPath, [new URL('./cpu-burn.mjs', import.meta.url).pathname, process.env.BURN, String(SECS + 8)], { stdio: 'ignore' }) : null; if (burner) await sleep(1500);
  await m.ev('window.__rafOn=true; for (const k in window.__rafT) window.__rafT[k]=[]; 1');
  await m.ev(`window.__res=null; new Promise((res)=>{const ft=[]; const lt=[]; let last=performance.now(); const po=new PerformanceObserver((l)=>{for(const e of l.getEntries()) lt.push(Math.round(e.duration));}); try{po.observe({type:'longtask'});}catch{}
    const end=last+${SECS * 1000}; function fm(now){ft.push(now-last); last=now; if(now<end) requestAnimationFrame(fm); else { try { po.disconnect(); ft.shift(); const s=[...ft].sort((a,b)=>a-b); const q=(p)=>s[Math.min(s.length-1,Math.floor(s.length*p))]; let runs=0, cur=0; for(const x of ft){ if(x>33){cur++; if(cur===2) runs++;} else cur=0; }
      res({fps:+(ft.length/${SECS}).toFixed(1), p50:+q(0.5).toFixed(1), p95:+q(0.95).toFixed(1), p99:+q(0.99).toFixed(1), max:+s[s.length-1].toFixed(1), over33:ft.filter(x=>x>33).length, over50:ft.filter(x=>x>50).length, runs33:runs, longtasks:lt.length, longMax:Math.max(0,...lt),
        raf:Object.fromEntries(Object.entries(window.__rafT).filter(([k])=>k!=='fm').map(([k,v])=>{const s2=[...v].sort((a,b)=>a-b); return [k,{n:v.length, avg:+(v.reduce((a,b)=>a+b,0)/Math.max(1,v.length)).toFixed(2), p95:+(s2[Math.floor(s2.length*0.95)]||0).toFixed(1), max:+(s2[s2.length-1]||0).toFixed(1)}]})) }); } catch(e){ res({err:String(e&&e.stack||e)}) } } } requestAnimationFrame(fm); }).then((r)=>{window.__res=r}); 1`);
  let res = null; for (let k = 0; k < SECS * 4 + 60 && !res; k++) { await sleep(500); res = await m.ev('window.__res'); if (k % 20 === 19) console.error('chờ', k, await m.ev('performance.now()|0')); }
  const hud = await m.ev(`document.querySelector('.s48-top-hud')?.innerText||''`);
  const net = await m.ev(`(()=>{const g=document.querySelector('.s48-wait'); return g&&!g.hidden?g.innerText:''})()`);
  const chip = await m.ev(`(()=>{const c=document.querySelector('.s48-chip'); return c ? !c.hidden : null})()`);
  console.log(JSON.stringify({ label, role, players: N, net: process.env.NET || '', hud, wait: net, chip, console: consoleErr.slice(0, 10), consoleN: consoleErr.length, ...res }));
} catch (e) { console.error('LỖI', e.message); } finally { try { burner?.kill(); } catch {} for (const c of tabs) c.close(); chrome.kill(); process.exit(0); }
