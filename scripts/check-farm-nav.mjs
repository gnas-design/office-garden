// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm lưới đi lại Nông Trại: dựng chunk src/farm/index.js trong Node (DOM giả), dùng ĐÚNG src/nav.js (A* trên lưới 0,4 m, thân r = 0,35 m),
// rồi chứng minh có đường hai chiều: cổng vườn ↔ Chợ phiên / Tiệm / Trạm Rô-bốt / bảng / giếng / cổng 12 ruộng, và Chợ phiên ↔ cổng từng ruộng.
// Thêm: mỗi khe cổng ruộng (rộng 1,6 m) phải còn lối vào ≥ 1,0 m; mỗi ghế / vật cản mới không được bít cổng. Chạy: node scripts/check-farm-nav.mjs [--map out.svg]
import { writeFileSync } from 'node:fs';
const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : k === 'style' || k === 'dataset' || k === 'classList' ? deep() : deep()), apply: () => deep(), construct: () => deep(), set: () => true });
globalThis.document = new Proxy({}, { get: (t, k) => (k === 'fonts' ? undefined : deep()) }); globalThis.window = globalThis; globalThis.location = { hostname: 'localhost', search: '' };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.addEventListener = () => {}; globalThis.requestAnimationFrame = () => 0;
try { Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 8, deviceMemory: 8, userAgent: '' }, configurable: true }); } catch {}
const THREE = await import('three');
const { createNav } = await import('../src/nav.js');
const { mountFarm } = await import('../src/farm/index.js');
// Bố cục giả đúng công thức main.js (cx = rào tây vườn, cz = lối chính); chỉ phần quanh làng cần chính xác.
const CX = 0, CZ = 0, G = { x0: CX, x1: CX + 40, z0: CZ - 20, z1: CZ + 20, doorZ: CZ };
const F = { x0: CX - 36, x1: CX - 0.3, z0: G.z0, z1: G.z1, cx: CX, cz: CZ, gates: [{ z: CZ, hw: 1.5 }, { z: CZ + 8, hw: 1.5 }], denX0: CX - 43, v: { x0: CX - 34, x1: CX - 0.3, z0: G.z0 - 1.8, z1: G.z1 + 0.25 } };
const WORLD = { x0: CX - 80, x1: CX + 80, z0: CZ - 60, z1: CZ + 80 };
const nav = createNav(WORLD);
// rào tây vườn: hàng hoa chừa 2 lối 3 m (main.js 1404)
{ let z = G.z0; for (const q of [...F.gates].sort((a, b) => a.z - b.z)) { nav.block(G.x0 - 0.3, G.x0 + 0.05, z, q.z - q.hw); z = q.z + q.hw; } nav.block(G.x0 - 0.3, G.x0 + 0.05, z, G.z1); }
const host = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), controls: {}, renderer: { domElement: deep(), capabilities: { getMaxAnisotropy: () => 4 } }, F, G, nav, actionHits: [], session: { me: { name: 'x' } }, dirty() {}, me: () => null, meName: () => 'x', busy: () => false, idleMs: () => 0, walkTo() {}, jumpTo() {}, actPose() {}, meChar: () => null, goPets() {}, petRest: () => false, focusOn() {} };
const origFetch = globalThis.fetch; globalThis.fetch = () => new Promise(() => {});
let farm; try { farm = mountFarm(host); } catch (e) { console.error('mountFarm lỗi:', e); process.exit(2); }
const P = farm?.__nav || null;
// Điểm mục tiêu lấy từ SPOT / BOX do chunk công bố qua cửa sổ debug (chỉ khi hostname localhost) hoặc tính lại tại đây.
const dbg = globalThis.__farmDbg || null;
if (!dbg) { console.error('Không có __farmDbg (cần hostname localhost)'); process.exit(2); }
const { BOX, SPOT } = dbg;
const R = 0.35, fails = [];
const free = (x, z) => !nav.hits(x, z, R);
const pt = (x, z) => new THREE.Vector3(x, 0, z);
const lenOf = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0);
// Đường đi "thật": mọi đoạn nối phải đi được (mẫu 0,1 m, thân r = 0,30) và hai đầu đều là điểm trống; đoạn cuối A* nối thẳng tới đích nên phải kiểm riêng.
const walkable = (p) => p.every((q, i) => !i || (() => { const a = p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(q.x - a.x, q.z - a.z) / 0.1)); for (let k = 0; k <= n; k++) if (nav.hits(a.x + (q.x - a.x) * k / n, a.z + (q.z - a.z) * k / n, 0.3)) return false; return true; })());
const route = (name, a, b, maxRatio = 2.2) => {
  const p = nav.path(pt(...a), pt(...b));
  const ok = !!p && Math.hypot(p.at(-1).x - b[0], p.at(-1).z - b[1]) < 0.6 && walkable(p);
  const L = p ? lenOf(p) : Infinity, d = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const good = ok && L <= d * maxRatio + 6; // vòng quá xa (> 2,2 × đường chim bay + 6 m) cũng coi là bị bít
  console.log(`${good ? 'OK  ' : 'FAIL'} ${name}: ${ok ? L.toFixed(1) + ' m (thẳng ' + d.toFixed(1) + ')' : 'KHÔNG TỚI ĐƯỢC'}`);
  if (!good) fails.push(name);
  return p;
};
// Điểm đứng gần nhất còn trống quanh điểm tương tác (người chơi đứng cạnh vật chứ không đứng trong nó).
const standNear = (x, z) => { let best = null; for (let r = 0; r < 3 && !best; r += 0.1) for (let a = 0; a < 6.28; a += 0.2) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (free(px, pz)) { best = [px, pz]; break; } } return best; };
// Đo bề rộng hành lang tại điểm: quét ngang / dọc tìm đoạn trống liền quanh điểm (m)
const clearWidth = (x, z) => { const w = (dx, dz) => { let a = 0, b = 0; while (a < 4 && free(x - dx * (a + 0.05), z - dz * (a + 0.05))) a += 0.05; while (b < 4 && free(x + dx * (b + 0.05), z + dz * (b + 0.05))) b += 0.05; return a + b; }; return Math.min(...[[1, 0], [0, 1]].map(([dx, dz]) => w(dx, dz))) || 0; };
const spawn = [CX + 1.2, CZ]; // vừa vào cổng chính vườn
const spots = { 'Chợ phiên': [SPOT.stall.x, SPOT.stall.z + 1.9], 'Giếng': [SPOT.well.x, SPOT.well.z + 1.9], 'Tiệm Nông Cụ': [SPOT.shop.x + 2.4, SPOT.shop.z], 'Trạm Rô-bốt': [SPOT.robot.x, SPOT.robot.z + 1.5], 'Bảng nông dân tuần': [SPOT.board.x + 1.5, SPOT.board.z + 1.5] };
for (const k of Object.keys(spots)) spots[k] = standNear(...spots[k]);
for (const [k, v] of Object.entries(spots)) { if (!free(...v)) { console.log(`FAIL điểm đứng "${k}" nằm trong vật cản`); fails.push(k + ' điểm'); } route(`cổng vườn → ${k}`, spawn, v); route(`${k} → cổng vườn`, v, spawn); }
const gatePt = (n) => { const Q = BOX[n]; return [Q.cx, Q.gz + Q.dir * 0.7]; }; // cách cổng 0,7 m, phía quảng trường (dir = hướng từ ruộng về quảng trường)
const inPt = (n) => { const Q = BOX[n]; return [Q.cx, Q.gz - Q.dir * 1.2]; };       // vừa qua cổng, trong ruộng
// Bề sâu lối trước cổng: từ mặt rào cổng đi ra phía quảng trường tới vật cản gần nhất, quét ở các vị trí cạnh khe cổng (|lệch| 0,95–1,4 m, chưa tới cọc tên ở +1,9 m) và lấy chỗ hẹp nhất.
// Khoảng trống thật giữa mặt rào và mặt vật cản = độ sâu quét được của tâm thân + 0,76 m (đệm thân 0,35 + bề dày rào 0,06 + đệm 0,35).
const frontGap = (Q) => { let m = 3; for (let off = 0.95; off <= 1.4; off += 0.05) for (const sg of [-1, 1]) { let d = 0, z = Q.gz + Q.dir * 0.42; while (d < 3 && free(Q.cx + sg * off, z)) { d += 0.02; z += Q.dir * 0.02; } m = Math.min(m, d); } return m + 0.76; };
const map = [];
for (let n = 1; n <= 12; n++) {
  const Q = BOX[n], g0 = gatePt(n), g1 = inPt(n);
  const slot = clearWidth(Q.cx, Q.gz) + 2 * R; // khe cổng thật (m) = khoảng trống của tâm thân + 2 × bán kính thân (nhỏ hơn 1,0 m là kẹt)
  const wFront = frontGap(Q), straight = walkable([pt(...g0), pt(Q.cx, Q.gz), pt(...g1)]);
  const okW = free(Q.cx, Q.gz) && free(...g0) && free(...g1) && slot >= 1.0 && straight;
  console.log(`${okW ? 'OK  ' : 'FAIL'} ruộng ${n}: cổng (${(Q.cx - CX).toFixed(1)}, ${(Q.gz - CZ).toFixed(1)}) khe ${slot.toFixed(2)} m; chỗ hẹp nhất trước cổng ${wFront.toFixed(2)} m; đi thẳng trước cổng → trong ruộng ${straight ? 'được' : 'BỊ CHẶN'}`);
  if (!okW) fails.push(`ruộng ${n}: cổng bít / khe hẹp / không đi thẳng vào được`);
  route(`cổng vườn → cổng ruộng ${n}`, spawn, g0); route(`cổng ruộng ${n} → cổng vườn`, g0, spawn);
  route(`Chợ phiên → trong ruộng ${n}`, spots['Chợ phiên'], g1); route(`trong ruộng ${n} → Chợ phiên`, g1, spots['Chợ phiên']);
  if (wFront < 1.0) { console.log(`FAIL ruộng ${n}: lối trước cổng hẹp ${wFront.toFixed(2)} m (< 1,0 m)`); fails.push(`ruộng ${n} hành lang hẹp`); }
}
// Hành lang chính: lối vườn → quảng trường, cửa quảng trường, lối trước cổng hai làng phải rộng ≥ 1,0 m (khe thật)
for (const [k, x, z] of [['lối vườn → quảng trường (giữa)', CX - 6, CZ], ['cửa đông quảng trường', CX - 11.5, CZ], ['lối trước cổng làng bắc (x−20)', CX - 20, CZ - 5.4], ['lối trước cổng làng bắc (x−14)', CX - 14, CZ - 5.4], ['lối trước cổng làng bắc (x−9)', CX - 9, CZ - 5.4], ['lối trước cổng làng nam (x−20)', CX - 20, CZ + 5.4], ['lối giữa hai hàng (x−17,5)', CX - 17.5, CZ - 13.8]]) { const w = clearWidth(x, z) + 2 * R; const ok = w >= 1.0; console.log(`${ok ? 'OK  ' : 'FAIL'} hành lang ${k}: ${w.toFixed(2)} m`); if (!ok) fails.push('hành lang hẹp: ' + k); }
// Chợ phiên ↔ cổng ruộng nào cũng được kiểm ở trên. Thêm: lưới "đi được" của khu để vẽ mặt bằng.
if (process.argv.includes('--map')) {
  const out = process.argv[process.argv.indexOf('--map') + 1] || 'farm-nav.svg', S = 22, x0 = CX - 46, x1 = CX + 2, z0 = CZ - 24, z1 = CZ + 28, st = 0.2;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${(x1 - x0) * S / 2}" height="${(z1 - z0) * S / 2}" viewBox="${x0} ${z0} ${x1 - x0} ${z1 - z0}"><rect x="${x0}" y="${z0}" width="${x1 - x0}" height="${z1 - z0}" fill="#4a7a3c"/>`;
  for (let x = x0; x < x1; x += st) for (let z = z0; z < z1; z += st) if (nav.hits(x + st / 2, z + st / 2, R)) s += `<rect x="${x}" y="${z}" width="${st}" height="${st}" fill="#c0392b" opacity=".75"/>`;
  for (let n = 1; n <= 12; n++) { const Q = BOX[n]; s += `<rect x="${Q.x0}" y="${Q.z0}" width="${Q.x1 - Q.x0}" height="${Q.z1 - Q.z0}" fill="none" stroke="#fff" stroke-width=".08"/><text x="${Q.cx}" y="${Q.cz}" font-size="1.4" fill="#fff" text-anchor="middle">${n}</text><circle cx="${Q.cx}" cy="${Q.gz}" r=".25" fill="#ffd23f"/>`; }
  for (const [k, v] of Object.entries(SPOT)) s += `<text x="${v.x}" y="${v.z - 1.2}" font-size="1" fill="#fff" text-anchor="middle">${k}</text>`;
  s += '</svg>'; writeFileSync(out, s); console.log('mặt bằng:', out);
}
console.log(fails.length ? `\nKẾT QUẢ: ${fails.length} lỗi\n - ${fails.join('\n - ')}` : '\nKẾT QUẢ: PASS');
process.exit(fails.length ? 1 : 0);
