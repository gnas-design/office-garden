// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm ✨ aura pet thường: node scripts/check-aura.mjs (thoát mã 1 nếu sai).
// three: repo không cài (index.html lấy từ CDN). Đặt THREE_MODULE=<đường dẫn three.module.js> để chạy phần dựng hình bằng three THẬT (canvas giả cho texture):
// trần lệnh vẽ (≤ 5 cả vườn, máy yếu ≤ 3), trần hạt (160 / 40), màn Đồng hành ẩn cột + hạt ½, zoom xa chỉ đế, không NaN. Không đặt thì chỉ kiểm số liệu + nối dây.
// Có esbuild (node_modules) thì đo cỡ chunk aura.js (≤ 8 KB min, không tính shop.js dùng chung) và aura-shop.js.
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
const REAL = process.env.THREE_MODULE ? pathToFileURL(process.env.THREE_MODULE).href : null;
register('data:text/javascript,' + encodeURIComponent(`
const STUB = "const h={get:(t,k)=>k===Symbol.toPrimitive?()=>0:k==='then'?undefined:P,apply:()=>P,construct:()=>P};const P=new Proxy(function(){},h);export default P;export const Color=P,Vector3=P,Quaternion=P,Matrix4=P,Group=P,Mesh=P,InstancedMesh=P,InstancedBufferAttribute=P,BufferAttribute=P,BufferGeometry=P,PlaneGeometry=P,CylinderGeometry=P,MeshBasicMaterial=P,PointsMaterial=P,Points=P,CanvasTexture=P,SRGBColorSpace=1,NormalBlending=1,AdditiveBlending=2,DoubleSide=2,FrontSide=0;";
const REAL = ${JSON.stringify(REAL)};
export async function resolve(s, c, next) {
  if (s === 'three') return { url: REAL || 'data:text/javascript,' + encodeURIComponent(STUB), shortCircuit: true };
  if (REAL && s.startsWith('three/addons/')) return { url: new URL('../examples/jsm/' + s.slice(13), REAL).href, shortCircuit: true };
  if (!REAL && s.endsWith('/pet-cat.js')) return { url: 'data:text/javascript,' + encodeURIComponent('export const STYLES = {};'), shortCircuit: true }; // three giả: không dựng mèo
  try { return await next(s, c); } catch (e) { if (/^\\.{1,2}\\//.test(s) && !/\\.[a-z]+$/.test(s)) return next(s + '.js', c); throw e; }
}`));
const THREE = await import('three');
const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('✗', msg); } };
const A = await import('../src/pet/aura.js');
const { AU_ITEMS, AU_COLORS, SLOTS } = await import('../pet-worker/src/shop.js');

// ---- Số liệu ----
ok(A.AURA_TIERS.length === 6 && A.AURA_TIERS.slice(1).map((t) => t.name).join() === 'Mầm,Lấp lánh,Rực,Huyền ảo,Huyền thoại', '5 bậc đúng tên');
ok(A.AURA_TIERS[1].id === 'au:mam' && A.AURA_TIERS.slice(1).every((t) => AU_ITEMS[t.id]?.tier === t.k) && Object.keys(AU_ITEMS).length === 5, 'bậc 1–5 khớp món Worker AU_ITEMS (id ↔ tier); ① Mầm = au:mam ()');
ok(A.AURA_TIERS.slice(1).map((t) => t.base).join() === '0.42,0.55,0.62,0.66,0.7' && A.AURA_TIERS.slice(1).map((t) => t.sp || 0).join() === '0,5,9,12,14', 'độ mờ đế 0,42 → 0,70, hạt 0 / 5 / 9 / 12 / 14');
ok(A.AURA_TIERS.slice(1).every((t) => t.base <= 0.7), 'trần độ mờ 0,7');
ok(A.AURA_COLORS.length === AU_COLORS && A.AURA_COLORS.map((c) => c.c).join() === '#2f6fe8,#e8508f,#f08a24,#16a37f,#8b5cf6,#dc2f45', '6 màu chủ chọn đúng mã');
ok(A.GOLD === '#f5b841' && !A.AURA_COLORS.some((c) => c.c === A.GOLD || c.c === '#7c4dff'), 'vàng kim riêng bậc 5, tím đêm riêng Píp (không bán)');
ok(A.KIND_COLOR.ngau === 0 && A.KIND_COLOR.cute === 1 && A.KIND_COLOR.goofy === 2, 'mặc định theo kiểu: Ngầu lam · Dễ thương hồng · Ngố hổ phách');
ok(AU_ITEMS['au:mam'].price === 0 && !AU_ITEMS['au:mam'].need && AU_ITEMS['au:lap'].need === 'au:mam', '① Mầm nhận miễn phí (giá 0), ② cần ① trước');
ok([150, 300, 550, 1000].join() === ['au:lap', 'au:ruc', 'au:huyen', 'au:than'].map((k) => AU_ITEMS[k].price).join() && SLOTS.includes('aura'), 'giá 150 / 300 / 550 / 1.000, slot aura');
// tierOf / colorOf
ok(A.tierOf(undefined) === 0 && A.tierOf({}) === 0 && A.tierOf({ aura: 'au:mam' }) === 1 && A.tierOf({ aura: 'au:lap' }) === 2 && A.tierOf({ aura: 'au:than' }) === 5, 'tierOf: chưa đeo = 0 (không aura, ), món = bậc');
for (const bad of ['au:khong', '__proto__', 'constructor', 'hw:witch', 5, null, {}]) ok(A.tierOf({ aura: bad }) === 0, `tierOf bỏ id lạ ${JSON.stringify(bad)} (= 0)`);
ok(A.colorOf({}, 'cute') === 1 && A.colorOf({ aura: 'au:ruc', auraC: 4 }, 'cute') === 4 && A.colorOf({ auraC: 4 }, 'goofy') === 2, 'colorOf: auraC chỉ khi đang đeo món, không thì theo kiểu');
for (const bad of [6, -1, 1.5, '3', null]) ok(A.colorOf({ aura: 'au:ruc', auraC: bad }, 'ngau') === 0, `colorOf bỏ màu lạ ${JSON.stringify(bad)}`);
ok(A.colorOf({}, 'xx') === 0, 'kiểu lạ: màu 0');

// ---- Dựng hình (three thật) ----
if (REAL) {
  const root = new THREE.Group();
  const list = (n, tier, o = {}) => Array.from({ length: n }, (_, i) => ({ x: i * 2, z: 0, tier: typeof tier === 'function' ? tier(i) : tier, ci: i % 6, seed: i + 1, ...o }));
  const parts = (a) => { const out = { mesh: 0, pts: 0 }; a.group.traverse((o) => { if (o.isInstancedMesh && o.visible && o.count) out.mesh++; if (o.isPoints && o.visible) out.pts = o.geometry.drawRange.count; }); return out; };
  const a = A.createAura({ root, cap: 20 });
  a.update(1.35, list(20, 5), 16);
  ok(a.drawCalls() === 5, `20 pet bậc 5: ${a.drawCalls()} lệnh vẽ (5: đế, vòng, gợn, cột, hạt)`);
  { const p = parts(a); ok(p.pts > 0 && p.pts <= A.SPARK_MAX, `hạt cả vườn ${p.pts} ≤ ${A.SPARK_MAX}`); }
  { let lights = 0; root.traverse((o) => { if (o.isLight) lights++; }); ok(lights === 0, '0 đèn mới'); }
  const ring = a.group.children.find((o) => o.isInstancedMesh && o.count === 40); ok(!!ring, 'bậc 5: 2 vòng mỗi pet (vàng kim + màu)');
  const arr = []; a.group.traverse((o) => { if (o.isInstancedMesh) arr.push(...o.instanceMatrix.array.slice(0, o.count * 16), ...o.userData.op.array.slice(0, o.count)); if (o.isPoints) arr.push(...o.geometry.attributes.position.array.slice(0, o.geometry.drawRange.count * 3)); });
  ok(arr.length > 0 && arr.every(Number.isFinite), 'không NaN');
  ok(a.group.children.filter((o) => o.isInstancedMesh).every((o) => o.material.blending === THREE.NormalBlending) && a.group.children.find((o) => o.isPoints).material.blending === THREE.AdditiveBlending, 'đế / vòng / gợn / cột trộn thường, chỉ hạt cộng sáng');
  const ops = a.group.children.filter((o) => o.isInstancedMesh).flatMap((o) => [...o.userData.op.array.slice(0, o.count)]); ok(ops.every((v) => v >= 0 && v <= 0.7 + 1e-6), 'độ mờ mọi lớp ≤ 0,7');
  for (let k = 1; k <= 5; k++) { a.update(2, list(1, k), 16); const exp = [2, 3, 4, 5, 5][k - 1]; /* ① đế + vòng · ② + hạt · ③ + gợn · ④⑤ + cột */ ok(a.drawCalls() === exp, `bậc ${k}: ${a.drawCalls()} lệnh vẽ (mong ${exp})`); }
  a.update(2, list(1, 1), 16); ok(parts(a).pts === 0, 'bậc 1: không hạt');
  a.update(2, list(1, 4, { focus: true }), 16); { const col = a.group.children.find((o) => o.geometry?.type === 'CylinderGeometry'); ok(!col.visible, 'màn Đồng hành: ẩn cột sáng'); ok(parts(a).pts === 6, `màn Đồng hành: hạt ½ (${parts(a).pts}/12)`); }
  a.update(2, list(20, 5, { lite: true }), 16); ok(a.drawCalls() === 1 && parts(a).pts === 0, 'zoom xa: chỉ đế (1 lệnh vẽ)');
  a.update(2, [], 16); ok(a.drawCalls() === 0, 'không pet: 0 lệnh vẽ');
  a.burst(); a.update(3, list(1, 2), 16); ok(parts(a).pts > 5, 'pháo sáng khi đeo lần đầu: thêm hạt'); a.update(5.5, list(1, 2), 16); ok(parts(a).pts === 5, 'pháo sáng tắt sau 2 s');
  a.dispose(); ok(!root.children.length, 'dispose gỡ khỏi cảnh');
  { // mountGarden: pet ngoài vườn bỏ, màn Đồng hành chỉ pet đang chơi, zoom xa chỉ đế, camera rời vườn thì ẩn
    const pets = new Map([['a', { d: { id: 'a', breed: 'b1', look: { wear: { aura: 'au:huyen', auraC: 3 } } }, pos: { x: 0, y: 0, z: 0 }, i: 0 }], ['b', { d: { id: 'b', breed: 'b1', look: {} }, pos: { x: 99, y: 0, z: 0 }, i: 1 }], ['c', { d: { id: 'c', breed: 'b1', look: { wear: {} } }, pos: { x: 2, y: 0, z: 0 }, i: 2 }]]);
    const cam = { zoom: 1, top: 10, bottom: -10 }; let f = null, vis = true;
    globalThis.innerHeight = 800;
    const g = A.mountGarden({ root, cap: 20, weak: false, camera: cam, pets, inside: (x) => x < 50, on: () => vis, focus: () => f, kindOf: () => 'cute' });
    ok(A.kindOfBreed(Object.values((await import('../src/pet-cat.js')).STYLES).find((x) => x.kind === 'goofy').breed) === 'goofy', 'kindOfBreed: giống → kiểu');
    g.step(1); ok(g.aura.drawCalls() === 5 && g.aura.group.children[0].count === 1, 'vườn: chỉ pet trong vườn ĐÃ ĐEO aura (pet chưa nhận / dắt ra ngoài: không vẽ)');
    ok(g.chip(pets.get('a').d).includes('Huyền ảo') && g.chip(pets.get('a').d).includes('#16a37f') && g.chip(pets.get('b').d) === '', 'chip ✨ ④ Huyền ảo màu Ngọc bích; bậc 1 không chip');
    cam.zoom = 0.3; g.step(1.1); ok(g.aura.drawCalls() === 1, 'zoom < 0,42: chỉ đế'); cam.zoom = 1;
    f = 'c'; g.step(1.2); ok(g.aura.drawCalls() === 0, 'màn Đồng hành pet chưa đeo aura: không vẽ gì'); f = null;
    vis = false; g.step(1.3); ok(!g.aura.group.visible, 'camera rời vườn: ẩn cả nhóm');
    g.aura.dispose();
  }
  const w = A.createAura({ root, cap: 20, weak: true });
  w.update(1, list(20, 5), 16);
  ok(w.drawCalls() <= 3, `máy yếu: ${w.drawCalls()} lệnh vẽ (≤ 3: đế, vòng, hạt; không gợn / cột)`);
  { const p = parts(w); ok(p.pts <= A.SPARK_WEAK && p.pts <= 40, `máy yếu: hạt ${p.pts} ≤ 40 (2 mỗi pet, không sao vàng)`); }
  { const d = w.group.children[0]; w.update(0, list(1, 5), 16); const o1 = d.userData.op.array[0]; w.update(0.6, list(1, 5), 16); ok(o1 === d.userData.op.array[0], 'máy yếu: đế không thở'); }
  w.dispose();
} else console.log('(bỏ qua phần dựng hình: chưa đặt THREE_MODULE)');

// ---- Nối dây (đọc mã) ----
const rd = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const garden = rd('src/pet/garden.js'), td = rd('src/thay-do.js'), main = rd('src/main.js'), shopUi = rd('src/pet/aura-shop.js'), idx = rd('pet-worker/src/index.js');
ok(/import\('\.\/aura\.js'\)/.test(garden) && !/^import .*aura/m.test(garden), 'garden: aura.js nạp lười (không vào chunk vườn)');
ok(/m\.mountGarden\(/.test(garden) && /aura\?\.step\(t\)/.test(garden) && /weak: WEAK/.test(garden) && /focus: \(\) => modal && companion\?\.petId/.test(garden), 'garden: nối mountGarden mỗi khung, máy yếu, màn Đồng hành');
ok(/aura\?\.chip\(pd\)/.test(garden) && /aura\?\.chip\(p\)/.test(garden) && /officeDoor\?\.open\('aura'\)/.test(rd('src/pet/companion.js')), 'garden: chip ✨ trên thẻ rê chuột + thẻ pet; màn Đồng hành có nút ✨ mở Phòng thay đồ › Aura');
ok(/data-t="aura"/.test(td) && /cur\.tick\?\.\(/.test(td) && /auraTab\?\.dispose\(\)/.test(td), 'Phòng thay đồ: tab ✨ Aura pet, khung xem trước có tick, dọn khi rời');
ok(/aura: \(o\) => import\('\.\/pet\/aura-shop\.js'\)/.test(main), 'main.js: chunk aura-shop.js lười');
ok(/op: 'buy', item: id/.test(shopUi) && /op: 'wear', pet: pet\.id, item: id/.test(shopUi) && /slot: 'aura'/.test(shopUi) && !/convex|relay/i.test(shopUi.replace(/^\/\/.*$/gm, '')), 'cửa hàng: buy / wear / unwear slot aura qua Worker, 0 Convex / relay');
ok(/!has\(sel\) && sel === 1/.test(shopUi) && /Nhận miễn phí/.test(shopUi) && !/k === 1 \|\| owned/.test(shopUi), 'cửa hàng: ① Mầm "Nhận miễn phí" (không còn "có sẵn")');
ok(/if \(!tier( \|\| p\.d\?\.plot > 20)?\) continue/.test(rd('src/pet/aura.js')), 'mountGarden: pet chưa đeo aura bỏ qua (mặc định tắt)');
ok(/no\('thu-tu'\)/.test(idx) && !/fail\(409, 'dac-biet'\)/.test(idx) && /p\.species !== 'bat' && Number\.isInteger\(body\.color\)/.test(idx) && /wear\.auraC = col/.test(idx), 'Worker: thu-tu, Píp đeo aura được (không còn dac-biet) nhưng không nhận màu, auraC');

// ---- Cỡ chunk (cần esbuild) ----
try {
  const { build } = await import('esbuild');
  for (const [f, lim] of [['src/pet/aura.js', 8], ['src/pet/aura-shop.js', 16]]) {
    const r = await build({ entryPoints: [new URL('../' + f, import.meta.url).pathname], bundle: true, minify: true, write: false, format: 'esm', external: ['three', '../pet-cat.js', './aura.js', '../../pet-worker/src/shop.js', '../season/bip-model.js'] }); // shop.js dùng chung (xm-time / kho / cửa hàng Noel); bip-model.js chunk Píp riêng (nạp lười khi xem Píp)
    const kb = r.outputFiles[0].contents.length / 1024; console.log(`# ${f}: ${kb.toFixed(1)} KB min`); ok(kb <= lim, `${f} ${kb.toFixed(1)} KB ≤ ${lim} KB`);
  }
} catch (e) { console.log('(bỏ qua đo cỡ chunk: không có esbuild)', e?.code || ''); }

console.log(`check-aura: ${pass} đạt, ${fail} sai`);
process.exit(fail ? 1 : 0);
