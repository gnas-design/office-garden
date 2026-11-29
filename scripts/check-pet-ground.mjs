// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm pet không lún xuống sân (lỗi "lún" 28/10): dựng từng kiểu của mọi loài (src/pet-cat.js STYLES), cho làm lần lượt mọi hoạt ảnh,
// nghiêng quanh trục dọc thân ≤ 20° trừ belly / wallow / playdead (luật tư thế); đo điểm thấp nhất của các khối da (bỏ lông, vỏ lông; thân rắn đo đỉnh đã uốn theo xương) so với mặt sân y = 0; lúc nằm hẳn thì phải chạm sân.
// Chạy trên server local đang mở (npm start), Chrome headless=new qua CDP, tắt tiếng. Không cần đăng nhập, không gọi Convex / Worker.
// node scripts/check-pet-ground.mjs [url=http://localhost:5174] [ngưỡng cm=3]  ·  thoát mã 1 nếu có kiểu lún sâu hơn ngưỡng.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
const [base = 'http://localhost:5174', lim = '3'] = process.argv.slice(2);
const LIMIT = Number(lim), PORT = 9400 + Math.floor(Math.random() * 400);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'pet-ground-'))}`, '--headless=new', '--mute-audio', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function json(p) { for (let i = 0; i < 50; i++) { try { return await (await fetch(`http://127.0.0.1:${PORT}${p}`, { method: p.startsWith('/json/new') ? 'PUT' : 'GET' })).json(); } catch { await sleep(200); } } throw new Error('Chrome không mở cổng gỡ lỗi'); }
const CHECK = `(async () => {
  const THREE = await import('three'), M = await import('/src/pet-cat.js');
  const ACTS = ['yawn','lick','tilt','bounce','tongue','wink','sneeze','trip','alert','pant','wiggle','wheeze','nosey','flop','snort','snore','patrol','honk','flap','hiss','fluff','sway','hood','peek','playdead','belly','wallow','flapjoy','stiff','boing'];
  const ROLL_OK = new Set(['belly', 'wallow', 'playdead']); // được lật / lăn quá 20° (luật tư thế)
  const box = new THREE.Box3(), v = new THREE.Vector3(), out = {};
  for (const style of Object.keys(M.STYLES)) {
    const pet = M.createCat({ style, lod: 'full', shells: false }), r = pet.root, body = r.children[0];
    const rollDeg = () => { const e = body.matrixWorld.elements, h = Math.hypot(e[0], e[2]); return Math.abs(Math.atan2(e[1], h)) * 180 / Math.PI; }; // nghiêng quanh trục dọc thân
    const minY = () => { let y = Infinity; r.updateMatrixWorld(true); r.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible || !o.userData.own || o.material?.alphaToCoverage || o.material?.transparent) return;
      if (o.isSkinnedMesh) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) y = Math.min(y, o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).y); return; }
      box.setFromObject(o, true); y = Math.min(y, box.min.y); }); return y; };
    for (let i = 0; i < 30; i++) pet.update(0, 1 / 30); // t cố định: không tự chọn hoạt ảnh nhàn rỗi giữa chừng
    const rest = minY(); let worst = [rest, 'đứng'], lie = -Infinity, roll = [0, '-']; // lie: lúc nằm hẳn (ngã phịch, giả chết) điểm thấp nhất cao hơn lúc đứng bao nhiêu (lơ lửng; trăn đứng cuộn đã cách sân 3,5 cm)
    let lan = null; // heo lăn bùn: góc lăn chỉ tăng, không khung nào đứng yên ở 30–150°, khung cuối |roll| ≤ 10°
    for (const a of ACTS) { pet.play(a); let prz = 0, still = 0, back = 0; for (let i = 0; i < 150; i++) { pet.update(0, 1 / 30);
      if (a === 'wallow' && M.STYLES[style].species === 'pig') { const rz = body.rotation.z, deg = ((rz * 180 / Math.PI) % 360 + 360) % 360, tilt = Math.min(deg, 360 - deg);
        const dz = ((prz - rz) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); if (rz < prz - 1e-6 && dz > 0.01 && dz < 2 * Math.PI - 0.01) back++; /* về 0 sau n vòng không tính là quay ngược */ if (tilt >= 30 && tilt <= 150 && Math.abs(rz - prz) < 0.02) still++; prz = rz; if (i === 149) lan = { still, back, end: Math.round(tilt) }; } if (i % 3 === 0) { const y = minY(), k = (i + 1) / 30; if (y < worst[0]) worst = [y, a]; const rd = rollDeg(); if (!ROLL_OK.has(a) && rd > roll[0]) roll = [rd, a]; if ((a === 'flop' || a === 'playdead') && k > 1.7 && k < 2.7) lie = Math.max(lie, y); } } }
    out[style] = [lan, Math.round(worst[0] * 1000) / 10, worst[1], lie > -1 ? Math.round((lie - Math.max(0, rest)) * 1000) / 10 : null, Math.round(roll[0]), roll[1]]; pet.dispose?.();
  }
  return out;
})()`;
try {
  const t = await json(`/json/new?${encodeURIComponent(`${base}/?petdev=1`)}`), sock = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => { sock.onopen = r; });
  await sleep(4000); // chờ trang tải xong module
  const res = await new Promise((r) => { sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) r(m.result); }; sock.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: CHECK, awaitPromise: true, returnByValue: true } })); });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  let bad = 0;
  for (const [style, [lan, cm, act, lie, rd, ra]] of Object.entries(res.result.value)) {
    const lanOk = !lan || (!lan.still && !lan.back && lan.end <= 10);
    const ok = cm >= -LIMIT && !(lie > LIMIT) && rd <= 20 && lanOk; if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${style.padEnd(9)} thấp nhất ${String(cm).padStart(6)} cm (${act})${lie == null ? '' : ` · lúc nằm cách sân ${lie} cm`} · nghiêng tối đa ${rd}° (${ra})${lan ? ` · lăn bùn: ${lan.still} khung đứng ở 30–150°, ${lan.back} khung quay ngược, cuối ${lan.end}°` : ''}`);
  }
  console.log(bad ? `${bad} kiểu lún / lơ lửng quá ${LIMIT} cm hoặc nghiêng quá 20°` : `Không kiểu nào lún / lơ lửng quá ${LIMIT} cm, không nghiêng quá 20° (trừ ngửa bụng, lăn bùn, giả chết)`);
  sock.close(); chrome.kill(); process.exit(bad ? 1 : 0);
} catch (e) { console.error(e.message); chrome.kill(); process.exit(2); }
