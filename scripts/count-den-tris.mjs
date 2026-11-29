// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đếm tam giác + lệnh vẽ của cảnh ☁️ Đảo Đền (src/den/index.js) bằng three THẬT, DOM giả: node scripts/count-den-tris.mjs → JSON
// { full: { tris, draws, clouds, haze, seats }, weak: {…} }. Gọi từ scripts/check-den.mjs (tiến trình con); thiếu three trong node_modules thì thoát mã 2.
// Đếm như renderer: mesh / instanced mesh có material.visible và đang hiện (hộp bấm ẩn, que rơi ẩn không tính); instanced × số bản.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let THREE; try { THREE = await import('three'); } catch { process.exit(2); }

const el = () => { const e = { style: { setProperty() {} }, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, children: [], appendChild(c) { this.children.push(c); return c; }, remove() {}, setAttribute() {}, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], textContent: '', innerHTML: '' }; return e; };
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : typeof k === 'string' && /^(fill|stroke|clear|begin|close|move|line|arc|rect|save|restore|translate|rotate|scale|set|draw|quadratic|bezier|round|ellipse)/.test(k) ? () => {} : t[k]), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: (tag) => (tag === 'canvas' ? { width: 0, height: 0, getContext: () => ctx2d, style: {} } : el()), getElementById: () => null, head: el(), body: el(), hidden: true };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { denGeo } = await import(path.join(ROOT, 'src/den/height.js'));
const { amLayout } = await import(path.join(ROOT, 'src/den/spots.js'));
const G = { x0: -54.05, x1: -22.05, z0: 0.4, z1: 40.4 };

async function count(weak) {
  Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: weak ? 4 : 8, deviceMemory: weak ? 4 : 8, userAgent: 'node' }, configurable: true, writable: true });
  const { mountDen } = await import(path.join(ROOT, 'src/den/index.js') + `?w=${weak}`);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-30, 30, 20, -20, 0.1, 500); camera.position.set(40, 40, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const seats = [], geo = denGeo(G);
  const den = mountDen({ scene, camera, geo, nav: { block() {}, blockCircle() {} }, actionHits: [], seats, seatHits: [], me: () => null, busy: () => false, walkTo() {}, musicOn: () => false, session: null, self: () => ({}), pos: () => null, members: () => [] });
  let tris = 0, draws = 0, clouds = 0, haze = 0, gTris = 0, gDraws = 0;
  if (den.gal) den.gal.group.visible = true; // 🌌 thiên hà (Am Bình An) chỉ hiện khi am trong khung hình: đếm như lúc đang hiện, tách riêng (gDraws gồm cả Points / LineSegments)
  const inGal = (o) => { for (let p = o; p; p = p.parent) if (p.userData?.galaxy) return true; return false; };
  den.root.traverseVisible((o) => {
    const draw = o.isMesh || o.isPoints || o.isLine || o.isSprite; if (!draw || !o.material || o.material.visible === false) return;
    if (inGal(o)) { gDraws++; if (o.isMesh) { const g = o.geometry; gTris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } return; }
    if (!o.isMesh) return;
    const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3, k = o.isInstancedMesh ? o.count : 1;
    tris += n * k; draws++;
    if (o.isInstancedMesh && o.geometry.attributes.color && !o.material.map && o.material.vertexColors && o.material.roughness === 1) clouds += n * k;
    if (o.isInstancedMesh && o.material.map && o.renderOrder === 2) haze = k;
  });
  const staticTris = Math.round(tris); tris += gTris;
  // 🌌 khoảng hở nhỏ nhất (m, đã trừ bán kính) từ vòng chặn của thạch anh tới: đầu lối cầu, bàn + 3 chỗ + thầy (bảng lịch đã dời ra Chính Đài)
  let clear = null; if (den.gal) { const I = geo.isl.find((x) => x.k === 'ba'), Lo = amLayout(I, geo.main), th = den.thay?.thay, T = den.amTables.find((x) => x.k === 'ba');
    const refs = [...Lo.path, [T.x, T.z], th ? [th.x, th.z] : [T.x, T.z], ...seats.filter((s) => Math.hypot(s.x - T.x, s.z - T.z) < 3).map((s) => [s.x, s.z])];
    clear = Math.min(...den.gal.blocks.flatMap(([x, z, r]) => refs.map(([a, b]) => Math.hypot(a - x, b - z) - r))); }
  return { tris: Math.round(tris), staticTris, gTris: Math.round(gTris), gDraws, galClear: clear == null ? null : +clear.toFixed(2), draws, clouds: Math.round(clouds), haze, seats: seats.filter((s) => s.name === 'bồ đoàn trà').length, coSeats: seats.filter((s) => s.co && s.co !== 'thay').length, thaySeats: seats.filter((s) => s.name === 'chỗ xem thầy').length, bangs: den.bangs?.length || 0, thay: !!den.thay, amTables: den.amTables?.length || 0 };
}
console.log(JSON.stringify({ rev: THREE.REVISION, full: await count(false), weak: await count(true) }));
process.exit(0);
