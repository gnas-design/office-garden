// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Kiểm 🦇 Píp đội nón + aura "Đêm tím" + khoá avatar petHat: node scripts/check-pip-hat.mjs (thoát mã 1 nếu sai).
// three: repo không cài (index.html lấy từ CDN). Đặt THREE_MODULE=<đường dẫn three.module.js> để chạy cả phần hình học bằng three THẬT (canvas giả cho texture);
// không đặt thì dùng three giả và bỏ qua phần hình học (vẫn kiểm số liệu, Convex petHat, nối dây). Kiểm: mọi nón pet đội lên Píp (gắn socket:head trong nhóm đầu, không theo cánh, món trùm không phình theo sải cánh),
// nón theo đầu khi lộn vòng, petHat chỉ nhận 'none' / id nón hợp lệ (id lạ bỏ), aura đủ lớp / đúng ngân sách lệnh vẽ, nối dây Kho đồ / Phòng thay đồ / bip.js.
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
const REAL = process.env.THREE_MODULE ? pathToFileURL(process.env.THREE_MODULE).href : null;
register('data:text/javascript,' + encodeURIComponent(`
const STUB = "const h={get:(t,k)=>k===Symbol.toPrimitive?()=>0:k==='then'?undefined:P,apply:()=>P,construct:()=>P};const P=new Proxy(function(){},h);export default P;export const Color=P,Vector3=P,Quaternion=P,Matrix4=P,Group=P,Mesh=P,Sprite=P,Box3=P,NormalBlending=1,AdditiveBlending=2,DoubleSide=2;";
const REAL = ${JSON.stringify(REAL)};
export async function resolve(s, c, next) {
  if (s === 'three') return { url: REAL || 'data:text/javascript,' + encodeURIComponent(STUB), shortCircuit: true };
  try { return await next(s, c); } catch (e) { if (/^\\.{1,2}\\//.test(s) && !/\\.[a-z]+$/.test(s)) return next(s + '.js', c); throw e; }
}
export async function load(u, c, next) { if (u.endsWith('.json')) return next(u, { ...c, importAttributes: { type: 'json' } }); return next(u, c); }`));
const THREE = await import('three');

const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('✗', msg); } };

const M = await import('../src/season/bip-model.js');
const H = await import('../src/season/halloween-hats.js');
const shop = await import('../pet-worker/src/shop.js');
const people = await import('../convex/people.js');

// ---- Vị trí nón loài bat ----
ok(JSON.stringify(H.PET_HAT.bat) === '[0.34,0,-0.02]' && JSON.stringify(H.PET_COVER.bat) === '[0.32,0.01,0]' && JSON.stringify(H.PET_HELMET.bat) === '[0.22,0,-0.065]', 'halloween-hats: loài bat đúng số thiết kế');

if (REAL) {
// ---- Mô hình: nhóm đầu + socket ----
const b = M.makeBip(), u = b.userData;
ok(u.head?.name === 'bip-head' && u.sock?.name === 'socket:head' && u.sock.parent === u.head, 'makeBip: socket:head nằm trong nhóm bip-head');
ok(u.sock.position.y === 0.14 && u.sock.position.z === 0.01, 'socket:head ở (0; 0,14; 0,01)');
ok(u.wings.every((w) => w.parent === u.body && !u.head.getObjectById(w.id)), 'cánh không thuộc nhóm đầu');
ok(u.ears.every((e) => e.parent === u.head && e.userData.hbSkip), 'tai thuộc nhóm đầu, không tính vào hộp đầu');

// ---- Píp đội MỌI nón pet ----
const HATS9 = Object.keys(shop.HW_PET).filter((k) => !shop.HW_PET[k].food);
ok(HATS9.length === 9, `9 nón pet (${HATS9.join(', ')})`);
b.updateMatrixWorld(true); const wb = new THREE.Box3(); for (const w of u.wings) wb.expandByObject(w, true); const span = wb.getSize(new THREE.Vector3()).x; // sải cánh (chỉ 2 cánh)
for (const id of HATS9) {
  const p = M.makeBip(); p.updateMatrixWorld(true);
  M.setBipHat(p, id); await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
  const g = p.userData.sock.getObjectByName('hw-wear');
  ok(!!g && g.children.length > 0, `${id}: đội được (có khối nón)`);
  if (!g) continue;
  ok(p.userData.hatKey === 'hw-' + id.slice(3), `${id}: hatKey`);
  let zoneOk = true; g.traverse((o) => { if (o.isMesh && o.userData.zone !== 'head') zoneOk = false; }); ok(zoneOk, `${id}: khối nón là vùng đầu (màn Đồng hành)`);
  p.updateMatrixWorld(true);
  const w = new THREE.Box3().setFromObject(g, true).getSize(new THREE.Vector3()).x;
  if (process.env.DBG) console.log(`  ${id}: rộng ${w.toFixed(2)} m, cỡ ${g.scale.x.toFixed(2)}`);
  ok(w > 0.05 && (w < span * 0.9 || id === 'hw:buffalo'), /* sừng trâu vốn rộng như bản người */ `${id}: nón rộng ${w.toFixed(2)} m < sải cánh ${span.toFixed(2)} m (không phình theo cánh)`);
  if (H.HATS['hw-' + id.slice(3)].cover) ok(g.scale.x < 0.7, `${id}: món trùm cỡ ${g.scale.x.toFixed(2)} vừa đầu`);
  // lộn vòng: nón đi theo đầu
  const before = g.getWorldPosition(new THREE.Vector3()).sub(p.userData.head.getWorldPosition(new THREE.Vector3())).length();
  p.userData.body.rotation.set(Math.PI, 0, 0); p.updateMatrixWorld(true);
  const after = g.getWorldPosition(new THREE.Vector3()).sub(p.userData.head.getWorldPosition(new THREE.Vector3())).length();
  ok(Math.abs(before - after) < 1e-6, `${id}: lộn vòng thì nón vẫn bám đầu`);
}
{ const p = M.makeBip(); M.setBipHat(p, 'hw:witch'); await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
  M.setBipHat(p, 'none'); ok(!p.userData.sock.getObjectByName('hw-wear') && p.userData.hatKey === null, "'none' tháo nón");
  M.setBipHat(p, 'hw:khongco'); await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
  ok(!p.userData.sock.getObjectByName('hw-wear'), 'id món không có trong HATS: không vẽ gì'); }

} else console.log('(bỏ qua phần hình học: chưa đặt THREE_MODULE)');
for (const bad of ['hw-witch', 'hw:', 'hw:WITCH', 'hw:../x', 'xm-onggia', 5, null, {}]) ok(M.bipHatKey(bad) === null, `bipHatKey bỏ id lạ ${JSON.stringify(bad)}`);
ok(M.bipHatKey('hw:witch') === 'hw-witch', 'bipHatKey hw:witch → hw-witch');
const PET_HATS = Object.keys(shop.HW_PET).filter((k) => !shop.HW_PET[k].food);

// ---- Convex: khoá petHat ----
ok(JSON.stringify(people.PET_HATS) === JSON.stringify(['none', ...PET_HATS]), 'people.PET_HATS = none + 9 nón pet (bỏ kẹo)');
for (const id of ['none', ...PET_HATS]) ok(people.cleanAvatar({ petHat: id }).petHat === id, `petHat nhận ${id}`);
for (const bad of ['hw:candy', 'hw-witch', 'hw:khongco', 'xm-onggia', 'bip', '', 'HW:WITCH', 5, null, {}, ['hw:witch']]) ok(!('petHat' in people.cleanAvatar({ petHat: bad, hat: 'cap' })), `petHat lạ bị bỏ: ${JSON.stringify(bad)}`);
ok(JSON.stringify(people.cleanAvatar({ petHat: 'hw:lol', pet: 'bip', hat: 'cap' })) === JSON.stringify({ hat: 'cap', pet: 'bip' }), 'petHat lạ không kéo theo khoá khác');

// ---- Aura "Đêm tím" ----
const A = M.PIP_AURA;
ok(M.SPECIAL_AURA.bip === '#7c4dff', 'màu riêng Píp tím đêm #7c4dff');
ok(A.halo[0] === 0.5 && A.halo[1] === 0.7 && A.haloWeak === 0.55 && A.haloPeriod === 2.4, 'quầng 0,5–0,7 nhấp 2,4 s; máy yếu 0,55');
ok(A.moon.op === 0.55 && A.moon.size === 0.95 && A.moon.tilt === -0.4, 'trăng khuyết 0,55 / 0,95 m / −0,4 rad');
ok(A.bats.n === 3 && A.bats.rx === 0.55 && A.bats.rz === 0.3 && A.bats.w === 1.4 && A.bats.hz === 9 && A.stars.n === 10 && A.trail.n === 5 && A.ripple === 2.8, '3 dơi con, 10 sao, vệt 5 đốm, gợn 2,8 s');
// (design): Píp mua aura theo bậc, cùng món au:* (bậc khớp AU_ITEMS), mỗi bậc mở thêm một phần; bậc ⑤ = đủ "Đêm tím"
ok(Object.entries(shop.AU_ITEMS).every(([k, x]) => M.PIP_TIER[k] === x.tier) && Object.keys(M.PIP_TIER).length === Object.keys(shop.AU_ITEMS).length, 'PIP_TIER khớp AU_ITEMS.tier (au:mam 1 … au:than 5)');
ok(M.bipTier({ aura: 'au:ruc' }) === 3 && M.bipTier({}) === 0 && M.bipTier(null) === 0 && M.bipTier({ aura: 'au:lol' }) === 0 && M.bipTier({ aura: '__proto__' }) === 0, 'bipTier: đeo au:ruc = 3; chưa đeo / id lạ = 0');
ok(JSON.stringify(M.PIP_PARTS) === JSON.stringify({ stars: 2, moon: 3, trail: 4, hang: 4, bats: 5 }) && A.bare.op === 0.32 && A.bare.size === 0.45, 'bậc mở phần: sao ②, trăng ③, vệt + hang ④, dơi ⑤; chưa đeo quầng 0,32 cỡ 0,45');
if (REAL) {
{ // từng bậc: phần hiện đúng, chưa đeo quầng nhỏ tĩnh; bậc ⑤ đủ như cũ; số khối vẽ không đổi (bật / tắt, không tạo thêm)
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 1, 5); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const p = M.makeBip(), n0 = []; p.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) n0.push(o); });
  for (let k = 0; k <= 5; k++) {
    M.setBipAura(p, k); M.animBip(p, 1 + k, 1 / 30, true, cam); const a = p.userData.aura, h = p.userData.halo;
    const want = { moon: k >= 3, stars: !M.WEAK && k >= 2, trail: !M.WEAK && k >= 4, bats: !M.WEAK && k >= 5 };
    const got = { moon: a.moon.visible, stars: !!a.stars?.visible, trail: !!a.trail?.visible, bats: !!a.bats?.visible };
    ok(JSON.stringify(got) === JSON.stringify(want), `bậc ${k}: ${JSON.stringify(got)}`);
    ok(k ? h.scale.x === 0.62 && h.material.opacity >= (M.WEAK ? 0.55 : 0.5) : h.scale.x === 0.45 && h.material.opacity === 0.32, `bậc ${k}: quầng ${h.scale.x} / ${h.material.opacity.toFixed(2)}`);
  }
  const n1 = []; p.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) n1.push(o); }); ok(n1.length === n0.length, `không tạo thêm khối khi đổi bậc (${n0.length} → ${n1.length})`);
  ok(M.makeBip().userData.tier === 0, 'makeBip mặc định chưa đeo (bậc 0)');
}
const u = M.makeBip().userData; M.setBipAura({ userData: u }, 5);
ok(u.halo.material.color.getHexString() === '7c4dff' && u.halo.material.blending === THREE.NormalBlending, 'quầng #7c4dff trộn thường (không ngả trắng trên cỏ)');
const drawn = []; u.aura.g.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) drawn.push(o); });
ok(drawn.length === (M.WEAK ? 1 : 4), `aura mỗi Píp ${drawn.length} lệnh vẽ (≤ 4)`);
ok(!M.WEAK && u.aura.bats.isInstancedMesh && u.aura.trail.isInstancedMesh && u.aura.stars.isPoints, 'dơi con + vệt dùng InstancedMesh, sao dùng Points');
{ const p = M.makeBip(), cam = new THREE.PerspectiveCamera(); M.setBipAura(p, 5); // bậc ⑤ = "Đêm tím" như trước 05/11 cam.position.set(3, 2, 5); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  for (let i = 0; i < 40; i++) { p.position.x += 0.05; M.animBip(p, i / 30, 1 / 30, true, cam); }
  const arr = [...p.userData.aura.stars.geometry.attributes.position.array, ...p.userData.aura.trail.instanceMatrix.array, ...p.userData.aura.bats.instanceMatrix.array];
  ok(arr.every(Number.isFinite), 'aura cập nhật không NaN');
  const op = p.userData.halo.material.opacity; ok(op >= 0.5 && op <= 0.7, `quầng ${op.toFixed(2)} trong 0,5–0,7`);
  let lit = 0; const m = new THREE.Matrix4(); for (let i = 0; i < 5; i++) { p.userData.aura.trail.getMatrixAt(i, m); if (m.elements[0] !== 0 || m.elements[1] !== 0) lit++; }
  ok(lit >= 3, `đang bay: vệt sương hiện ${lit}/5 đốm`);
  p.userData.auraFocus = true; M.animBip(p, 2, 1 / 30, false, cam); ok(!p.userData.aura.bats.visible, 'màn Đồng hành: ẩn dơi con'); }
}

// ---- Nối dây (đọc mã) ----
const rd = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const bip = rd('src/season/bip.js'), kho = rd('src/season/hw-kho.js'), td = rd('src/thay-do.js'), comp = rd('src/pet/companion.js');
ok(/setBipHat\(b\.obj, hatOf\(m\)\)/.test(bip) && /setBipHat\(nestBip, S\.bipPet\?\.look\?\.wear\?\.head\)/.test(bip), 'bip.js: nón trên Píp bay theo chủ (hatOf) + Píp ở hang (look.wear.head)');
ok(/m\.avatar\?\.petHat/.test(bip), 'bip.js: máy khác đọc avatar.petHat');
ok(/hangFx/.test(bip) && /WEAK \? null/.test(bip) && /!ad\.pin/.test(bip), 'bip.js: gợn + cột sương ở hang, máy yếu không có, màn Đồng hành ẩn');
ok(/setBipAura\(b\.obj, auraOf\(m\)\)/.test(bip) && /setBipAura\(nestBip, bipTier\(S\.bipPet\?\.look\?\.wear\)\)/.test(bip) && /tier >= PIP_PARTS\.hang/.test(bip), 'bip.js: bậc aura Píp bay theo chủ (auraOf) + ở hang; gợn / cột hang từ ④');
ok(/setBipAura\(b, bipTier\(pet\.look\?\.wear\)\)/.test(kho), 'Kho đồ: xem trước Píp theo bậc đang đeo');
{ const as = rd('src/pet/aura-shop.js'), au = rd('src/pet/aura.js'); ok(!/plot <= 20 && !x\.leaving\) \|\| null; \/\/ pet thường \(ô 21/.test(as) && /PIP_FX/.test(as) && /setBipAura\(b, sel\)/.test(as) && /color != null && !pip\(\)/.test(as), 'Cửa hàng Aura: nhận Píp (chip chọn pet, hiệu ứng Đêm tím theo bậc, không gửi màu)');
  ok(/p\.d\?\.plot > 20\) continue/.test(au), 'aura.js vườn: không vẽ aura pet thường lên Píp'); }
ok(!/plot !== 21/.test(kho) && /hwk-pets/.test(kho) && /setPetHat\?\.\(/.test(kho), 'Kho đồ: không còn chặn Píp, có chip chọn pet, ghi nháp petHat');
ok(/setPetHat: \(petHat\)/.test(td) && /a\.petHat \|\| 'none'/.test(td) && /!owns\(a\.petHat\)/.test(td), 'Phòng thay đồ: nháp petHat, so khác, nón chưa sở hữu không lưu');
ok(/name === 'hw-wear'/.test(comp), 'companion: nón không bị lấy làm thân');
ok(!/mutation\(|relay\.|sendPos|fetch\(/.test(rd('src/season/bip-model.js')), 'bip-model.js: 0 Convex, 0 relay');

console.log(`check-pip-hat: ${pass} đạt, ${fail} sai`);
process.exit(fail ? 1 : 0);
