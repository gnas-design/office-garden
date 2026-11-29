// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm tư thế pet theo TỪNG KHUNG HÌNH (mèo chạy lún chân, mèo ngửa bụng lơ lửng chổng đầu): mọi kiểu × (đứng, đi, chạy
// theo pha 0..1, mọi hoạt ảnh) × LOD full / mid. Mỗi khung đo 2 số so với mặt sân y = 0:
//   lún  = điểm thấp nhất của DA (bỏ lông) < −ngưỡng  → chân / thân cắm xuống đất
//   bổng = điểm thấp nhất của DA + LÔNG > +ngưỡng ở khung phải chạm đất → lơ lửng (trừ pha bay của chạy, nhún nhảy, vỗ cánh nhấc người)
// Báo thêm phần nào thấp nhất lúc nằm ngửa (đầu / thân / chân) để bắt lỗi "chổng đầu".
// node scripts/check-pet-pose.mjs [url=http://localhost:5184] [ngưỡng cm=2.5]  ·  thoát mã 1 nếu có lỗi. Cần server local (npm start), Chrome.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
const [base = 'http://localhost:5184', lim = '2.5'] = process.argv.slice(2);
const LIMIT = Number(lim) / 100, PORT = 9400 + Math.floor(Math.random() * 400);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'pet-pose-'))}`, '--headless=new', '--mute-audio', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function json(p) { for (let i = 0; i < 50; i++) { try { return await (await fetch(`http://127.0.0.1:${PORT}${p}`, { method: p.startsWith('/json/new') ? 'PUT' : 'GET' })).json(); } catch { await sleep(200); } } throw new Error('Chrome không mở cổng gỡ lỗi'); }
const CHECK = (LIMIT) => `(async () => {
  const THREE = await import('three'), M = await import('/src/pet-cat.js');
  const LIMIT = ${LIMIT};
  const ACTS = ['yawn','lick','tilt','bounce','tongue','wink','sneeze','trip','alert','pant','wiggle','wheeze','nosey','flop','snort','snore','patrol','honk','flap','hiss','fluff','sway','hood','peek','playdead','belly','wallow','flapjoy','stiff','boing'];
  const AIR = new Set(['bounce', 'boing', 'flapjoy', 'flap']); // được rời đất có chủ đích
  /* khung chuyển tư thế (lật vào / ra, ngồi xuống nằm, lăn xong nằm): được nhấc ≤ 4 cm trong ≈ 0,5 s; sau đó phải áp sân */
  const TRANS = (a, i) => (a === 'belly' && (i < 15 || (i > 88 && i < 112))) || (a === 'playdead' && (i < 20 || (i > 80 && i < 115))) || (a === 'flop' && ((i > 30 && i < 50) || (i > 85 && i < 105))) || (a === 'wallow' && i > 75 && i < 92);
  const v = new THREE.Vector3(), box = new THREE.Box3(), bad = [];
  const partOf = (o, r) => { for (let g = o; g && g !== r; g = g.parent) { const n = g.userData.part || g.name; if (n) return n; } return '?'; };
  for (const style of Object.keys(M.STYLES)) for (const lod of ['full', 'mid']) {
    const pet = M.createCat({ style, lod, shells: true }), r = pet.root;
    const skip = new Set([...(pet.rig ? [pet.rig.head, ...pet.rig.legs] : [])]), inSkip = (o) => { for (let g = o; g; g = g.parent) if (skip.has(g)) return true; return false; };
    const meas = () => { let skin = Infinity, all = Infinity, back = Infinity, who = ''; r.updateMatrixWorld(true); r.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible || !o.userData.own) return;
      const fur = !!(o.material?.alphaToCoverage || o.material?.transparent);
      let y = Infinity;
      if (o.isSkinnedMesh) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) y = Math.min(y, o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).y); }
      else { const a = o.geometry.attributes.position; if (!a) return; const step = Math.max(1, Math.floor(a.count / 600)); for (let i = 0; i < a.count; i += step) y = Math.min(y, v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).y); }
      if (!fur && y < skin) skin = y;
      if (pet.rig && !inSkip(o) && y < back) back = y; // lưng = thân + đuôi, kể cả lông (con lông dày nằm trên lớp lông)
      if (y < all) { all = y; who = partOf(o, r); }
    }); return { skin, all, back, who }; };
    for (let i = 0; i < 30; i++) pet.update(0, 1 / 30);
    const sp = M.STYLES[style].species, rec = (what, m, air) => {
      if (m.skin < -LIMIT) bad.push([style, lod, what, 'lún', Math.round(m.skin * 1000) / 10, m.who]);
      else if (m.all < -LIMIT * 1.6) bad.push([style, lod, what, 'lông cắm sân', Math.round(m.all * 1000) / 10, m.who]);
      else if (!air && m.all > LIMIT) bad.push([style, lod, what, 'bổng', Math.round(m.all * 1000) / 10, m.who]);
      else if (m.lying && m.back > LIMIT * 2) bad.push([style, lod, what, 'lưng không áp sân', Math.round(m.back * 1000) / 10, m.who]);
    };
    rec('đứng', meas(), false);
    for (const run of [0, 1]) for (let ph = 0; ph < 1; ph += 0.05) { pet.gait(ph, 1, run); pet.update(1, 1 / 30); pet.update(1, 1 / 30); rec((run ? 'chạy' : 'đi') + ' pha ' + ph.toFixed(2), meas(), run > 0); }
    pet.gait(0, 0, 0); for (let i = 0; i < 20; i++) pet.update(2, 1 / 30);
    for (const a of ACTS) { if (pet.has && !pet.has(a)) continue; if (a === 'wallow' && sp !== 'pig') continue; /* lăn bùn chỉ heo dùng (REACT / JOY) */ pet.play(a); let worst = null; for (let i = 0; i < 160; i++) { pet.update(3 + i / 30, 1 / 30); const m = meas();
      m.lying = a === 'belly' && i > 20 && i < 85; // ngửa bụng hẳn (0,7 … 2,8 s): lưng phải áp sân, không chỉ đầu chạm
      const tr = TRANS(a, i), sink = m.skin < -LIMIT || m.all < -LIMIT * 1.6, fl = !AIR.has(a) && !tr && m.all > LIMIT, bk = m.lying && m.back > LIMIT * 2; if ((sink || fl || bk) && !worst) worst = [i, m]; }
      if (worst) rec(a + ' khung ' + worst[0], worst[1], AIR.has(a) || TRANS(a, worst[0])); } /* ngửa bụng: 0,5 s lật vào / lật ra được nhấc nhẹ */
    pet.dispose?.();
  }
  return bad;
})()`;
try {
  const t = await json(`/json/new?${encodeURIComponent(`${base}/?petdev=1`)}`), sock = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => { sock.onopen = r; });
  await sleep(4000);
  const res = await new Promise((r) => { sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) r(m.result); }; sock.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: CHECK(LIMIT), awaitPromise: true, returnByValue: true } })); });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  const bad = res.result.value, agg = new Map(); // gom: kiểu · lod · nhóm (đi / chạy / tên hoạt ảnh) · loại → số tệ nhất
  for (const [style, lod, what, kind, cm] of bad) { const k = `${style} ${lod} ${what.split(' ')[0]} ${kind}`, o = agg.get(k); if (!o || Math.abs(cm) > Math.abs(o.cm)) agg.set(k, { style, lod, g: what.split(' ')[0], kind, cm, what }); }
  for (const o of agg.values()) console.log(`✗ ${o.style.padEnd(9)} ${o.lod.padEnd(4)} ${o.g.padEnd(9)} ${o.kind} ${String(o.cm).padStart(6)} cm (${o.what})`);
  console.log(bad.length ? `${bad.length} lỗi tư thế (ngưỡng ${LIMIT * 100} cm)` : `Mọi kiểu × mọi tư thế đều chạm sân trong ±${LIMIT * 100} cm`);
  sock.close(); chrome.kill(); process.exit(bad.length ? 1 : 0);
} catch (e) { console.error(e.message); chrome.kill(); process.exit(2); }
