// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đo độ mượt võ đài đấu người trong app thật: 2 tab (host SangLN, khách Yến) đấu nhau qua relay giả có trễ (src/local.js createLocalDuelRelay,
// BroadcastChannel; chạy `npm start` bản local, không CONVEX_URL). Chrome headless=new qua CDP, tắt tiếng; mỗi tab có bot bấm phím (đi, đòn, nhảy;
// tự Sẵn sàng / chọn môn / đấu lại). Cần Google Chrome ở /Applications.
// node scripts/measure-fight-lag.mjs [url=http://localhost:5174] [giây=40] [nhãn]
//   LAG=120 JITTER=40 SPIKE=0.02 SPIKE_MS=300 : trễ một chiều (ms), lệch ± (ms), xác suất mỗi tin bị khựng thêm SPIKE_MS (mặc định như đường qua Singapore)
//   BURN=8 THROTTLE=3 : giả máy yếu (tải CPU nền + CPU chậm 3× ở cả hai tab; THROTTLE_HOST / THROTTLE_GUEST cho riêng một bên) · SEED=1 · HEADFUL=1 · JSON=1 (in số liệu thô)
// In bảng: FPS, khung > 33 ms, thời gian vòng rAF; độ giật vị trí / tư thế (cả hai nhân vật, ở cả host và khách); lệch so với host; độ trễ ra đòn; tin gửi lên / giây.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
const [base = 'http://localhost:5174', secs = '40', label = ''] = process.argv.slice(2);
const SECS = Number(secs), PORT = 9400 + Math.floor(Math.random() * 400), E = process.env;
const LAG = E.LAG ?? '120', JITTER = E.JITTER ?? '40', SPIKE = E.SPIKE ?? '0.02', SPIKE_MS = E.SPIKE_MS ?? '300', SEED = Number(E.SEED || 1);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = mkdtempSync(path.join(tmpdir(), 'fight-lag-'));
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, ...(E.HEADFUL === '1' ? [] : ['--headless=new']), '--window-size=1280,800', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withTimeout = (p, ms, what) => Promise.race([p, sleep(ms).then(() => { throw new Error(`hết giờ: ${what}`); })]);
async function json(p) { for (let i = 0; i < 50; i++) { try { return await (await fetch(`http://127.0.0.1:${PORT}${p}`, p.startsWith('/json/new') ? { method: 'PUT' } : {})).json(); } catch { await sleep(200); } } throw new Error('no cdp'); }
function connect(ws) {
  const sock = new WebSocket(ws); let id = 0; const pend = new Map(); const logs = [];
  sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') logs.push(`EXC ${m.params.exceptionDetails?.exception?.description?.slice(0, 300) || m.params.exceptionDetails?.text}`); if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push(`${m.params.type} ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300)}`); };
  const ready = new Promise((r) => { sock.onopen = r; });
  const send = async (method, params = {}) => { await ready; const i = ++id; sock.send(JSON.stringify({ id: i, method, params })); return withTimeout(new Promise((r) => pend.set(i, r)), 60000, method); };
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
  return { send, ev, logs, close: () => sock.close() };
}
// Mỗi khung (sau mọi vòng rAF của khung đó): ghi vị trí / trạng thái / tư thế hai nhân vật theo đồng hồ tuyệt đối (so được giữa hai tab), và thời gian từng vòng rAF.
const HOOK = `(()=>{const raf=window.requestAnimationFrame.bind(window); window.__rafT={}; window.__S=[]; let lastFt=-1;
  window.requestAnimationFrame=(cb)=>raf((t)=>{const s=performance.now(); cb(t); const d=performance.now()-s; if(!window.__rec) return; (window.__rafT[cb.name||'anon'] ||= []).push(d);
    const p=window.__fight?.probe?.(); if(!p||!p.active) return; const row={T:performance.timeOrigin+performance.now(), ph:p.phase, x:p.sup||p.cine, f:p.f.map(F=>[F.u,F.v,F.y,F.st,F.t,F.pose,F.pu,F.a])};
    if(t===lastFt) window.__S[window.__S.length-1]=row; else window.__S.push(row); lastFt=t; });})()`;
// Bot bấm phím trong trang (đồng hồ chính xác, ghi lúc bấm): đi qua lại, ra đòn mỗi 0,35–0,9 s, thỉnh thoảng nhảy; tự Sẵn sàng / chọn môn / đấu lại.
const BOT = (me, seed) => `(()=>{let a=${seed}|0; const rnd=()=>{a=(a+0x6d2b79f5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296;};
  const K={KeyA:'a',KeyD:'d',KeyH:'h',KeyJ:'j',KeyY:'y',KeyU:'u',Space:' ',Enter:'Enter',ShiftLeft:'Shift'}; const key=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code,key:K[code]||code.replace('Digit',''),bubbles:true}));
  const tap=(code)=>{key('keydown',code); setTimeout(()=>key('keyup',code),60);};
  window.__P=[]; let hold=null, moveAt=0, atkAt=0, uiAt=0, overAt=0;
  window.__bot=setInterval(()=>{const p=window.__fight?.probe?.(); if(!p||!p.active) return; const now=performance.now();
    if(p.phase==='ready'&&now>uiAt){uiAt=now+1000; tap('Enter');}
    if(p.phase==='pick'&&now>uiAt){uiAt=now+1000; tap('Digit'+(1+Math.floor(rnd()*6)));}
    if(p.phase==='over'){ overAt ||= now+1500; if(now>overAt&&now>uiAt){uiAt=now+2000; tap('Enter');} } else overAt=0;
    if(p.phase!=='fight'){ if(hold){key('keyup',hold); hold=null;} return; }
    if(now>moveAt){ if(hold) key('keyup',hold); const r=rnd(); hold=r<0.4?'KeyA':r<0.8?'KeyD':null; if(hold) key('keydown',hold); moveAt=now+300+rnd()*900; }
    if(now>atkAt){ atkAt=now+350+rnd()*550; const r=rnd(); const code=r<0.3?'KeyH':r<0.55?'KeyJ':r<0.72?'KeyY':r<0.9?'KeyU':'Space'; const F=p.f[${me}];
      window.__P.push({T:performance.timeOrigin+performance.now(), k:code, st:F.st, ph:p.phase, x:p.sup||p.cine}); tap(code); } },30); return 1})()`;
async function tab(name) {
  const t = await json(`/json/new?${encodeURIComponent('about:blank')}`); const c = connect(t.webSocketDebuggerUrl);
  await c.send('Page.enable'); await c.send('Runtime.enable'); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await c.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
  await c.send('Page.navigate', { url: `${base}/?as=${encodeURIComponent(name)}&lag=${LAG}&jitter=${JITTER}&spike=${SPIKE}&spikeMs=${SPIKE_MS}` });
  return c;
}
async function toRing(c) { // đi tới đài (nút 🥊), chờ võ đài nạp và đứng cạnh đài
  for (let k = 0; k < 40; k++) { await sleep(500); if (await c.ev(`!!document.querySelector('#meRing')`)) break; }
  await sleep(1500);
  await c.ev(`document.querySelector('#meRing')?.click(), 1`);
  for (let k = 0; k < 80; k++) { await sleep(500); if (await c.ev(`!!window.__fight?.probe?.().near`)) return; if (k % 10 === 9) await c.ev(`document.querySelector('#meRing')?.click(), 1`); }
  throw new Error('không tới được đài');
}
const space = (c) => c.ev(`window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true})), window.dispatchEvent(new KeyboardEvent('keyup',{code:'Space',key:' ',bubbles:true})), 1`);
const tabs = []; let burner = null;
try {
  await json('/json/version');
  const H = await tab('SangLN'); tabs.push(H); await sleep(1500);
  const G = await tab('Yến'); tabs.push(G);
  await sleep(6000);
  await Promise.all([toRing(H), toRing(G)]);
  await space(H); await sleep(500);
  await H.ev(`document.querySelector('.fight-board [data-m=create]')?.click(), 1`); await sleep(1500);
  await space(G);
  let ok = false;
  for (let k = 0; k < 40 && !ok; k++) { await sleep(500); ok = await G.ev(`(()=>{const b=document.querySelector('.fight-board [data-j]'); if(b){b.click(); return true} return false})()`); }
  if (!ok) throw new Error('khách không thấy phòng của host');
  await H.ev(BOT(0, SEED * 7919 + 1)); await G.ev(BOT(1, SEED * 7919 + 2));
  for (let k = 0; k < 80; k++) { await sleep(500); const [a, b] = [await H.ev(`window.__fight.probe().phase`), await G.ev(`window.__fight.probe().phase`)]; if (a === 'fight' && b === 'fight') break; if (k === 79) throw new Error(`chưa vào trận: ${a}/${b}`); }
  if (E.THROTTLE || E.THROTTLE_HOST) await H.send('Emulation.setCPUThrottlingRate', { rate: Number(E.THROTTLE_HOST || E.THROTTLE) });
  if (E.THROTTLE || E.THROTTLE_GUEST) await G.send('Emulation.setCPUThrottlingRate', { rate: Number(E.THROTTLE_GUEST || E.THROTTLE) });
  burner = E.BURN ? spawn(process.execPath, [new URL('./cpu-burn.mjs', import.meta.url).pathname, E.BURN, String(SECS + 10)], { stdio: 'ignore' }) : null;
  await sleep(3000);
  const START = `window.__rec=true; window.__S=[]; window.__P=[]; for (const k in window.__rafT) window.__rafT[k]=[]; window.__rs0={...(window.__localDuelRelay?.stats.sent||{})}; window.__ft=[]; window.__lt=[]; window.__fl=performance.now();
    try{ window.__po=new PerformanceObserver((l)=>{for(const e of l.getEntries()) window.__lt.push(Math.round(e.duration));}); window.__po.observe({type:'longtask'}); }catch{}
    (function fm(now){ window.__ft.push(now-window.__fl); window.__fl=now; if(window.__rec) requestAnimationFrame(fm); })(performance.now()); 1`;
  await Promise.all([H.ev(START), G.ev(START)]);
  await sleep(SECS * 1000);
  const STOP = `(()=>{window.__rec=false; window.__po?.disconnect(); const s1=window.__localDuelRelay?.stats.sent||{}, s0=window.__rs0||{}; const sent={}; for(const k in s1){const d=s1[k]-(s0[k]||0); if(d) sent[k]=d;}
    return {S:window.__S, P:window.__P, ft:window.__ft.slice(1), lt:window.__lt, sent, raf:Object.fromEntries(Object.entries(window.__rafT).filter(([k])=>k!=='fm').map(([k,v])=>{const s=[...v].sort((a,b)=>a-b); return [k,{n:v.length, avg:+(v.reduce((a,b)=>a+b,0)/Math.max(1,v.length)).toFixed(2), p95:+(s[Math.floor(s.length*0.95)]||0).toFixed(1), max:+(s[s.length-1]||0).toFixed(1)}]}))}})()`;
  const [h, g] = await Promise.all([H.ev(STOP), G.ev(STOP)]);
  const out = analyse(h, g);
  out.label = label; out.net = { lag: +LAG, jitter: +JITTER, spike: +SPIKE, spikeMs: +SPIKE_MS }; out.cpu = { burn: E.BURN || 0, throttle: E.THROTTLE || 0, tH: E.THROTTLE_HOST || 0, tG: E.THROTTLE_GUEST || 0 };
  out.console = { host: H.logs.filter((l) => !/favicon|DevTools/.test(l)).slice(0, 8), guest: G.logs.filter((l) => !/favicon|DevTools/.test(l)).slice(0, 8) };
  if (E.JSON === '1') console.log(JSON.stringify({ h, g }));
  if (E.FULL === '1') console.log(JSON.stringify(out, null, 1));
  const row = (who, r) => { const sm = r.smooth; return `${who.padEnd(6)} fps ${r.frames.fps} · >33ms ${r.frames.over33} · rAF tick avg ${r.frames.raf.tick?.avg ?? '-'} p95 ${r.frames.raf.tick?.p95 ?? '-'} ms · tin/s ${r.sendPerS.total} ${JSON.stringify(r.sendPerS.by)}
       nhân vật host: jerk ${sm.hostChar.jerkPm}/ph nhảy ${sm.hostChar.telePm}/ph tư thế lùi ${sm.hostChar.backPm}/ph nhảy tới ${sm.hostChar.skipPm}/ph nháy ${sm.hostChar.flickPm}/ph thô ${sm.hostChar.roughness}
       nhân vật khách: jerk ${sm.guestChar.jerkPm}/ph nhảy ${sm.guestChar.telePm}/ph tư thế lùi ${sm.guestChar.backPm}/ph nhảy tới ${sm.guestChar.skipPm}/ph nháy ${sm.guestChar.flickPm}/ph thô ${sm.guestChar.roughness}
       trễ ra đòn (mình) p50 ${r.attackLatencyMs.p50} p90 ${r.attackLatencyMs.p90} ms (n ${r.attackLatencyMs.n})`; };
  console.log(`== ${label} · mạng ${LAG}±${JITTER} ms, khựng ${SPIKE}×${SPIKE_MS} ms · CPU burn ${E.BURN || 0} throttle ${E.THROTTLE || '-'}/${E.THROTTLE_HOST || '-'}/${E.THROTTLE_GUEST || '-'} · ${SECS} s`);
  console.log(row('HOST', out.host)); console.log(`       đòn khách hiện ở host p50 ${out.host.guestAttackSeenAtHostMs.p50} p90 ${out.host.guestAttackSeenAtHostMs.p90} ms`);
  console.log(row('KHÁCH', out.guest)); console.log(`       lệch so với host (m): host ${JSON.stringify(out.guest.errVsHost.hostChar)} · khách ${JSON.stringify(out.guest.errVsHost.guestChar)}`);
  console.log(`       console: host ${out.console.host.length} dòng, khách ${out.console.guest.length} dòng ${[...out.console.host, ...out.console.guest].join(' | ').slice(0, 400)}`);
} catch (e) { console.error('LỖI', e.message); for (const c of tabs) console.error(c.logs.slice(0, 10).join('\n')); } finally { try { burner?.kill(); } catch {} for (const c of tabs) c.close(); chrome.kill(); process.exit(0); }

// ---------------- Phân tích ----------------
function q(a, p, d = 1) { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(d); }
function frames(r) { const ft = r.ft; return { fps: +(ft.length / SECS).toFixed(1), p50: q(ft, 0.5), p95: q(ft, 0.95), max: q(ft, 1), over33: ft.filter((x) => x > 33).length, over50: ft.filter((x) => x > 50).length, longtasks: r.lt.length, raf: r.raf }; }
// Độ giật của nhân vật i theo các khung đã vẽ ở một tab (chỉ lúc đang đấu, không cảnh Nộ / phim K.O.):
//  jerk: số lần vận tốc ngang đổi > 2 m/s giữa hai khung liền (/phút) · tele: số lần nhảy > 0,25 m trong một khung (/phút)
//  back: đồng hồ tư thế t lùi > 15 ms cùng trạng thái / đòn (không tính đòn mới bắt đầu lại) · skip: t nhảy tới hơn thời gian khung + 50 ms · flick: tư thế đổi rồi đổi lại trong 120 ms
function smooth(S, i) {
  let jerk = 0, tele = 0, back = 0, skip = 0, flick = 0, n = 0, rough = 0, prev = null, pv = null; const poses = [];
  for (const s of S) {
    const ok = s.ph === 'fight' && !s.x; const F = s.f[i];
    if (!ok) { prev = null; pv = null; continue; }
    if (prev) {
      const dt = (s.T - prev.T) / 1000; if (dt <= 0 || dt > 0.1) { prev = { T: s.T, F }; pv = null; continue; }
      const du = F[0] - prev.F[0], dv = F[1] - prev.F[1], dy = F[2] - prev.F[2], d = Math.hypot(du, dv, dy), vel = du / dt;
      if (d > 0.25) tele++;
      if (pv != null) { const dd = Math.abs(vel - pv); rough += dd; n++; if (dd > 2) jerk++; }
      pv = vel;
      if (F[3] === prev.F[3] && F[7] === prev.F[7]) { const dtp = F[4] - prev.F[4]; if (dtp < -0.015 && F[4] > 0.08) back++; else if (dtp > dt + 0.05) skip++; } // đồng hồ tư thế t: lùi (không phải đòn mới bắt đầu lại ~0) / nhảy tới
      if (F[5] !== prev.F[5]) poses.push([s.T, prev.F[5], F[5]]);
    }
    prev = { T: s.T, F };
  }
  for (let k = 1; k < poses.length; k++) if (poses[k][2] === poses[k - 1][1] && poses[k][0] - poses[k - 1][0] < 120) flick++;
  const min = SECS / 60;
  return { jerkPm: Math.round(jerk / min), telePm: Math.round(tele / min), backPm: Math.round(back / min), skipPm: Math.round(skip / min), flickPm: Math.round(flick / min), roughness: +(rough / Math.max(1, n)).toFixed(3) };
}
// Lệch vị trí khách so với host: cùng thời điểm (gồm cả độ trễ mạng), và sau khi bù trễ D tốt nhất (chỉ còn phần méo hình).
function error(Sh, Sg, i) {
  const H = Sh.filter((s) => s.ph === 'fight' && !s.x); if (H.length < 10) return null;
  const at = (T) => { let lo = 0, hi = H.length - 1; if (T < H[0].T || T > H[hi].T) return null; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (H[m].T <= T) lo = m; else hi = m; } const a = H[lo], b = H[hi]; if (b.T - a.T > 100) return null; const w = (T - a.T) / Math.max(1e-6, b.T - a.T); return a.f[i][0] + (b.f[i][0] - a.f[i][0]) * w; };
  const G = Sg.filter((s) => s.ph === 'fight' && !s.x);
  const errs = (D) => { const e = []; for (const s of G) { const u = at(s.T - D); if (u != null) e.push(Math.abs(s.f[i][0] - u)); } return e; };
  let best = { D: 0, m: 1e9 };
  for (let D = 0; D <= 500; D += 10) { const e = errs(D); if (e.length > 50) { const m = e.reduce((a, b) => a + b, 0) / e.length; if (m < best.m) best = { D, m }; } }
  const e0 = errs(0), eb = errs(best.D);
  return { p50: q(e0, 0.5, 3), p90: q(e0, 0.9, 3), delayMs: best.D, p50AtDelay: q(eb, 0.5, 3), p90AtDelay: q(eb, 0.9, 3) };
}
// Trễ ra đòn: từ lúc bấm (đang đứng / đi, đang đấu) tới khung đầu tiên nhân vật đó ở trạng thái ra đòn (atk / cast / jump) trên màn của tab đó.
function latency(P, S, i) {
  const out = [];
  for (const p of P) {
    if (p.ph !== 'fight' || p.x || !['idle', 'walk'].includes(p.st)) continue;
    const want = p.k === 'Space' ? ['jump'] : ['atk', 'cast', 'super'];
    const s = S.find((x) => x.T > p.T && x.T - p.T < 1500 && (want.includes(x.f[i][3]) || (p.k === 'Space' && x.f[i][2] > 0.05)));
    if (s) out.push(s.T - p.T);
  }
  return { n: out.length, p50: q(out, 0.5), p90: q(out, 0.9) };
}
function analyse(h, g) {
  const mps = (r) => { const t = Object.values(r.sent).reduce((a, b) => a + b, 0); return { total: +(t / SECS).toFixed(2), by: Object.fromEntries(Object.entries(r.sent).map(([k, v]) => [k, +(v / SECS).toFixed(2)])) }; };
  return {
    host: { frames: frames(h), sendPerS: mps(h), smooth: { hostChar: smooth(h.S, 0), guestChar: smooth(h.S, 1) }, attackLatencyMs: latency(h.P, h.S, 0), guestAttackSeenAtHostMs: latency(g.P, h.S, 1) },
    guest: { frames: frames(g), sendPerS: mps(g), smooth: { hostChar: smooth(g.S, 0), guestChar: smooth(g.S, 1) }, attackLatencyMs: latency(g.P, g.S, 1), errVsHost: { hostChar: error(h.S, g.S, 0), guestChar: error(h.S, g.S, 1) } },
  };
}
