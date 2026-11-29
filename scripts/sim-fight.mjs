// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Harness cân bằng Võ đài: bot đấu bot (simMatch, lv 0 hai bên), 30 cặp khác môn có thứ tự, tỉ lệ thắng hiệp mỗi môn, trung bình nhiều seed.
// Dùng: node scripts/sim-fight.mjs [--seeds=8] [--n=60] [--src=<thư mục src khác>] [--deps=<node_modules có three@0.160>] [--tally]
// three không cài trong repo (app nạp từ CDN): `npm i three@0.160.0` ở một thư mục tạm rồi truyền --deps=<thư mục đó>/node_modules.
// Gói src/fight.js bằng esbuild (tiếng / world.js thay bằng bản giả), DOM giả tối thiểu, Math.random = mulberry32 theo seed.
// Mục tiêu (thiết kế 2026-10-25-vo-dai-chot-sau-qa): mỗi môn 47–53 % (trung bình 8 seed).
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(arg('src', path.join(ROOT, 'src')));
const SEEDS = Number(arg('seeds', 8)), N = Number(arg('n', 60)), TALLY = process.argv.includes('--tally');
const OUT = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'simfight-')), 'fight.bundle.mjs');
const virt = {
  'sfx.js': 'const n = new Proxy({}, { get: (_, k) => (k === "track" ? null : k === "on" || k === "enabled" ? false : () => false) }); export const sfx = n; export const music = n; export const kit = n;',
  'fightSfx.js': 'export function hush() {} export function loadSamples() {} export const samplesReady = () => 0; export const FIGHT_SOUNDS = {};',
  'world.js': `import * as THREE from 'three'; export const RING_H = 0.45;
export function createFireSprite(scale = 0.6, color = '#fff') { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color, transparent: true })); s.scale.setScalar(scale); s.visible = false; return s; }
export function createShockRing(color = '#fde68a') { const m = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 8), new THREE.MeshBasicMaterial({ color, transparent: true })); m.visible = false; return m; }
export const setFightPose = () => {};`,
  'fightPose.js': 'export function animateFightPose() {}', // C-3: tư thế võ đài tách file riêng, sim không vẽ
};
await build({
  stdin: { contents: `export { createFight } from ${JSON.stringify(path.join(SRC, 'fight.js'))}; export * as THREE from 'three';`, resolveDir: ROOT, loader: 'js' }, bundle: true, format: 'esm', platform: 'node', outfile: OUT, logLevel: 'warning', nodePaths: [path.resolve(arg('deps', path.join(ROOT, 'node_modules')))],
  plugins: [{ name: 'stub', setup(b) {
    b.onResolve({ filter: /^\.\/(sfx|fightSfx|world|fightPose)\.js$/ }, (a) => ({ path: a.path.slice(2), namespace: 'v' }));
    b.onLoad({ filter: /.*/, namespace: 'v' }, (a) => ({ contents: virt[a.path], loader: 'js', resolveDir: ROOT }));
  } }],
});
// ---- DOM giả ----
const fakeEl = () => {
  const store = { style: {}, dataset: {}, children: [], className: '', textContent: '', innerHTML: '' };
  store.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  return new Proxy(store, { get(t, k) { if (k in t) return t[k]; if (k === 'querySelectorAll') return () => []; if (k === 'querySelector' || k === 'closest') return () => fakeEl(); if (k === 'getContext') return () => new Proxy({}, { get: () => () => ({ addColorStop() {} }) }); if (k === 'getBoundingClientRect') return () => ({ left: 0, top: 0, width: 0, height: 0 }); if (typeof k === 'symbol') return undefined; return () => fakeEl(); }, set(t, k, v) { t[k] = v; return true; } });
};
globalThis.document = { createElement: fakeEl, body: fakeEl(), hidden: false, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], activeElement: null };
globalThis.window = globalThis; globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.requestAnimationFrame = () => 0; globalThis.innerWidth = 1280; globalThis.innerHeight = 720;
const { createFight, THREE } = await import(pathToFileURL(OUT).href);
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mkCh = () => { const root = new THREE.Object3D(); const j = () => { const o = new THREE.Object3D(); root.add(o); return o; }; return { root, armR: { el: j() }, armL: { el: j() }, legR: { knee: j() }, legL: { knee: j() }, female: false }; };
const noop = () => {};
const STY = ['kb', 'karate', 'tkd', 'wc', 'vvn', 'judo'], NAME = { kb: 'Kickboxing', karate: 'Karatedo', tkd: 'Taekwondo', wc: 'Vịnh Xuân', vvn: 'Vovinam', judo: 'Judo' };
const per = Object.fromEntries(STY.map((s) => [s, []])), t0 = Date.now();
let tally = {};
for (let seed = 1; seed <= SEEDS; seed++) {
  Math.random = mulberry32(seed * 7919 + 13);
  const fight = createFight({ client: { query: () => new Promise(() => {}), mutation: () => new Promise(() => {}), onUpdate: () => noop, watchQuery: () => ({ onUpdate: () => noop, localQueryResult: () => undefined }) }, token: null, me: { ch: mkCh(), def: { name: 'P' } }, bot: { ch: mkCh(), def: { name: 'B' } }, anchor: new THREE.Object3D(), sign: new THREE.Object3D(), scene: { add: noop, remove: noop }, lockWalk: noop, enter: noop, exit: noop, cam: { shake: noop, focus: noop, unfocus: noop }, spark: new THREE.Object3D(), onMove: noop, sim: true });
  const won = Object.fromEntries(STY.map((s) => [s, [0, 0]])); // [hiệp thắng, tổng hiệp]
  for (const a of STY) for (const b of STY) {
    if (a === b) continue;
    for (let i = 0; i < N; i++) { const w = fight.simMatch(a, b); won[a][0] += w[0]; won[a][1] += w[0] + w[1]; won[b][0] += w[1]; won[b][1] += w[0] + w[1]; }
  }
  for (const s of STY) per[s].push((100 * won[s][0]) / won[s][1]);
  for (const [k, v] of Object.entries(fight.tally)) tally[k] = (tally[k] || 0) + v;
  console.error(`seed ${seed}: ${STY.map((s) => per[s].at(-1).toFixed(1)).join(' · ')}`);
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
console.log(`${SEEDS} seed × ${N} trận mỗi cặp (30 cặp khác môn), ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const s of STY) { const m = avg(per[s]); console.log(`${NAME[s].padEnd(11)} ${m.toFixed(1)} %${m < 47 || m > 53 ? '  ⚠ ngoài 47–53' : ''}`); }
if (TALLY) console.log(Object.fromEntries(Object.entries(tally).filter(([k]) => k.startsWith('cb.')).sort()));
