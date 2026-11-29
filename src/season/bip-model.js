// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🦇 Mô hình Píp (makeBip / animBip / bipPlay) + aura riêng "Đêm tím" + nón pet trên Píp. Tách khỏi season/bip.js (03/11) để 🎒 Kho đồ (hw-kho.js)
// xem trước Píp đội nón mà không nạp cả chunk trứng / hang. Thiết kế: (mockup aura/05-pip-doi-non.png, 06-pip-aura-dem-tim.png).
// Aura Píp MUA THEO BẬC (design): cùng món 'au:*' của cửa hàng Aura, đeo ở look.wear.aura của Píp (ô 21); màu luôn tím riêng (SPECIAL_AURA, không đổi màu).
// Mỗi bậc mở thêm một phần "Đêm tím" (PIP_PARTS): 0 chưa đeo = quầng nhỏ 0,32 · ① quầng như cũ · ② + sao · ③ + trăng · ④ + vệt sương, gợn / cột ở hang (bip.js) · ⑤ + 3 dơi = đủ như trước 05/11.
// setBipAura(b, tier) bật / tắt phần đã dựng sẵn (không tạo thêm khối): lệnh vẽ ≤ bản cũ ở mọi bậc. Chỉ vẽ ở client: 0 relay, 0 Convex, D1 không đổi.
// Ngân sách vẽ mỗi Píp: quầng (có từ trước) + tối đa 4 lệnh vẽ (trăng, 3 dơi con instanced, 10 sao Points, vệt sương 5 đốm instanced); tối đa 2 Píp bay theo chủ (MAX_BIP).
// Máy yếu (WEAK): chỉ quầng tĩnh (0,32 chưa đeo / 0,55 từ ①) + trăng khuyết (từ ③); không dơi con / sao / vệt / gợn / cột. Màn Đồng hành (userData.auraFocus): ẩn dơi con (cột sương ở hang do bip.js ẩn).
import * as THREE from 'three';
import { BAT_POSE_S } from '../pet/batPlay.js';

export const WEAK = (globalThis.navigator?.hardwareConcurrency || 8) <= 4 || (globalThis.navigator?.deviceMemory || 8) <= 4;
export const STILL = WEAK || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const PURPLE = '#a78bfa';
// Màu aura riêng của pet đặc biệt (mua bậc như pet thường từ 05/11, nhưng không đổi màu). Pet mùa sau thêm một dòng.
export const SPECIAL_AURA = { bip: '#7c4dff' };
// Thông số "Đêm tím" (khớp mockups/aura/pip-aura.html; scripts/check-pip.mjs kiểm).
export const PIP_AURA = {
  halo: [0.5, 0.7], haloWeak: 0.55, haloPeriod: 2.4, // ① quầng lõi, trộn thường (cộng sáng trên cỏ ngả trắng)
  moon: { color: PURPLE, op: 0.55, size: 0.95, tilt: -0.4 }, // ② trăng khuyết sau lưng
  bats: { n: 3, color: '#5b21b6', rx: 0.55, rz: 0.3, w: 1.4, bob: 0.1, hz: 9, size: 0.28 }, // ③ dơi con bóng tím
  stars: { n: 10, color: '#d2c4ff', px: 15 }, // ④ sao tím lấp lánh (cộng sáng)
  trail: { n: 5, color: '#8b5cf6', op: 0.6, life: 0.6, every: 0.1 }, // ⑤ vệt sương khi bay
  ripple: 2.8, // ⑥ gợn ở hang (bip.js), chu kỳ giây
  bare: { op: 0.32, size: 0.45 }, // chưa đeo aura: quầng tím nhỏ, tĩnh (vẫn nhận ra là Píp); bậc ≥ ① quầng cỡ 0,62 như cũ
};
// Bậc của món aura (khớp AU_ITEMS.tier trong pet-worker/src/shop.js; check-pip-hat kiểm) — không import shop.js để chunk Píp khỏi kéo bảng cửa hàng.
export const PIP_TIER = { 'au:mam': 1, 'au:lap': 2, 'au:ruc': 3, 'au:huyen': 4, 'au:than': 5 };
/** Bậc aura Píp đang đeo theo look.wear (chưa đeo / id lạ = 0). */
export const bipTier = (wear) => { const k = wear?.aura; return typeof k === 'string' && Object.hasOwn(PIP_TIER, k) ? PIP_TIER[k] : 0; };
// Bậc tối thiểu để hiện từng phần "Đêm tím": sao ②, trăng ③, vệt sương + gợn / cột ở hang ④, dơi con ⑤.
export const PIP_PARTS = { stars: 2, moon: 3, trail: 4, hang: 4, bats: 5 };
/** Đặt bậc aura cho Píp `b` (gọi mỗi khung được). Mặc định makeBip = 0 (chưa đeo). */
export function setBipAura(b, tier) { const u = b?.userData; if (!u) return; const k = Math.max(0, Math.min(5, tier | 0)); if (u.tier === k) return; u.tier = k; u.halo.scale.setScalar(k ? 0.62 : PIP_AURA.bare.size); }

// ---------- Texture vẽ một lần (canvas), dùng chung mọi Píp ----------
const tex = (n, fn) => { const c = document.createElement('canvas'); c.width = c.height = n; fn(c.getContext('2d'), n); return new THREE.CanvasTexture(c); };
const radial = (stops) => (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); for (const [k, c] of stops) r.addColorStop(k, c); g.fillStyle = r; g.fillRect(0, 0, n, n); };
const T = {};
export const auraTex = {
  glow: () => (T.glow ||= tex(64, radial([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]))),
  disc: () => (T.disc ||= tex(128, radial([[0, 'rgba(255,255,255,.9)'], [0.45, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]))),
  ring: () => (T.ring ||= tex(128, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, n * 0.3, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.6, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); })),
  beam: () => (T.beam ||= tex(64, (g, n) => { const r = g.createLinearGradient(0, n, 0, 0); r.addColorStop(0, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); })),
  star: () => (T.star ||= tex(64, (g) => { radial([[0, '#fff'], [0.25, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']])(g, 64); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(32, 3); g.lineTo(36, 28); g.lineTo(61, 32); g.lineTo(36, 36); g.lineTo(32, 61); g.lineTo(28, 36); g.lineTo(3, 32); g.lineTo(28, 28); g.closePath(); g.fill(); })),
  moon: () => (T.moon ||= tex(128, (g, n) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(n / 2, n / 2, n * 0.42, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(n / 2 + n * 0.17, n / 2 - n * 0.08, n * 0.38, 0, Math.PI * 2); g.fill(); })),
  bat: () => (T.bat ||= tex(128, (g, n) => { const c = n / 2; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(c, c - 8); g.quadraticCurveTo(c - 18, c - 26, c - 54, c - 12); g.quadraticCurveTo(c - 40, c - 4, c - 36, c + 10); g.quadraticCurveTo(c - 24, c, c - 14, c + 12); g.quadraticCurveTo(c - 6, c + 4, c, c + 16); g.quadraticCurveTo(c + 6, c + 4, c + 14, c + 12); g.quadraticCurveTo(c + 24, c, c + 36, c + 10); g.quadraticCurveTo(c + 40, c - 4, c + 54, c - 12); g.quadraticCurveTo(c + 18, c - 26, c, c - 8); g.fill(); g.beginPath(); g.moveTo(c - 6, c - 8); g.lineTo(c - 9, c - 18); g.lineTo(c - 2, c - 10); g.moveTo(c + 6, c - 8); g.lineTo(c + 9, c - 18); g.lineTo(c + 2, c - 10); g.fill(); })),
};
/** Vật liệu phẳng trong suốt (mặc định trộn thường, không ghi chiều sâu). */
export const flatMat = (map, color, op, add = false) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: op, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide });
/** Sprite quầng (trứng, pháo, nước mắt… dùng cộng sáng như cũ; quầng Píp truyền add = false). */
export const glow = (color = PURPLE, op = 0.5, add = true) => new THREE.Sprite(new THREE.SpriteMaterial({ map: auraTex.glow(), color, transparent: true, opacity: op, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false }));

// Vật liệu / hình học aura dùng chung (mọi Píp cùng một bộ: ít chương trình shader, không cấp phát mỗi con).
const SH = {};
const shared = () => SH.ok ? SH : Object.assign(SH, {
  ok: true,
  moon: new THREE.SpriteMaterial({ map: auraTex.moon(), color: PIP_AURA.moon.color, transparent: true, opacity: PIP_AURA.moon.op, depthWrite: false, rotation: PIP_AURA.moon.tilt }),
  batGeo: new THREE.PlaneGeometry(PIP_AURA.bats.size, PIP_AURA.bats.size), batMat: flatMat(auraTex.bat(), PIP_AURA.bats.color, 0.95),
  starMat: new THREE.PointsMaterial({ map: auraTex.star(), size: PIP_AURA.stars.px, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  dotGeo: new THREE.PlaneGeometry(1, 1), dotMat: flatMat(auraTex.disc(), PIP_AURA.trail.color, PIP_AURA.trail.op),
});

function wingGeo() {
  const s = new THREE.Shape(); s.moveTo(0, 0.04); s.lineTo(0.12, 0.1); s.lineTo(0.28, 0.07); s.quadraticCurveTo(0.24, 0.0, 0.26, -0.06); s.quadraticCurveTo(0.19, -0.02, 0.16, -0.07); s.quadraticCurveTo(0.1, -0.02, 0.06, -0.06); s.lineTo(0, -0.03);
  return new THREE.ShapeGeometry(s);
}
const BIP_SCALE = 1.35; // ~1,3× đầu mèo, nhìn rõ ở góc camera văn phòng
/** Píp: root > body (nhịp bay, tư thế) > bip-head (thân lõi, mắt, tai, nanh + socket:head cho nón; KHÔNG gồm cánh / chân, để món trùm đo theo đầu). */
export function makeBip() {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); head.name = 'bip-head'; root.add(body); body.add(head);
  const fur = new THREE.MeshStandardMaterial({ color: '#1e1033', emissive: '#3b0764', emissiveIntensity: 0.35, roughness: 0.9, flatShading: true });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 2), fur);
  const fluff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.168, 1), new THREE.MeshStandardMaterial({ color: '#4c1d95', transparent: true, opacity: 0.45, roughness: 1, flatShading: true }));
  core.userData.zone = 'body'; fluff.userData.zone = 'body'; head.add(core, fluff); // userData.zone: vùng chạm cho màn Đồng hành (batPlay.batZone)
  const eyeM = new THREE.MeshStandardMaterial({ color: '#c084fc', emissive: '#a855f7', emissiveIntensity: 1.6 }), dotM = new THREE.MeshBasicMaterial({ color: '#ffffff' }), eyeG = new THREE.SphereGeometry(0.045, 10, 8), dotG = new THREE.SphereGeometry(0.014, 6, 4);
  const earG = new THREE.ConeGeometry(0.05, 0.12, 4), fangG = new THREE.ConeGeometry(0.012, 0.035, 4).rotateX(Math.PI), fangM = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const wingM = new THREE.MeshStandardMaterial({ color: '#2e1065', emissive: '#4c1d95', emissiveIntensity: 0.3, side: THREE.DoubleSide, roughness: 0.7 }), wg = wingGeo(), wings = [], ears = [], eyes = [], footG = new THREE.ConeGeometry(0.022, 0.05, 4).rotateX(Math.PI);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(eyeG, eyeM); e.position.set(s * 0.055, 0.03, 0.12); e.userData.zone = 'head'; head.add(e); eyes.push(e);
    const d = new THREE.Mesh(dotG, dotM); d.position.set(s * 0.055 + 0.012, 0.05, 0.16); d.userData.zone = 'head'; head.add(d); eyes.push(d);
    const ear = new THREE.Mesh(earG, fur); ear.position.set(s * 0.08, 0.16, 0); ear.rotation.z = -s * 0.35; ear.userData.zone = 'ear'; ear.userData.hbSkip = true; head.add(ear); ears.push(ear); // tai không tính vào hộp đầu: món trùm vừa khít đầu, tai vẫn lộ (mockup 05)
    const f = new THREE.Mesh(fangG, fangM); f.position.set(s * 0.022, -0.055, 0.138); f.userData.zone = 'head'; head.add(f);
    const piv = new THREE.Group(); piv.position.set(s * 0.12, 0.02, -0.02); piv.scale.x = s; const w = new THREE.Mesh(wg, wingM); w.userData.zone = 'wing'; piv.add(w); body.add(piv); wings.push(piv);
    const foot = new THREE.Mesh(footG, fur); foot.position.set(s * 0.045, -0.165, -0.01); foot.userData.zone = 'feet'; body.add(foot); // chân móc (treo ngược)
  }
  const sock = new THREE.Group(); sock.name = 'socket:head'; sock.position.set(0, 0.14, 0.01); head.add(sock); // nón pet (wearPet loài 'bat'), giữa hai tai
  const halo = glow(SPECIAL_AURA.bip, PIP_AURA.bare.op, false); halo.scale.setScalar(PIP_AURA.bare.size); root.add(halo);
  root.scale.setScalar(BIP_SCALE);
  root.userData = { body, head, sock, wings, ears, eyes, halo, aura: makeAura(root), ph: Math.random() * 6, pose: null, hatKey: null, tier: 0 }; // tier: bậc aura (setBipAura), mặc định chưa đeo
  return root;
}

// ---------- Aura "Đêm tím" (con của root, khung trục thế giới, tỉ lệ 1:1 thế giới) ----------
function makeAura(root) {
  const S = shared(), g = new THREE.Group(); g.name = 'bip-aura'; g.scale.setScalar(1 / BIP_SCALE); root.add(g);
  const moon = new THREE.Sprite(S.moon); moon.scale.setScalar(PIP_AURA.moon.size); moon.renderOrder = -1; moon.visible = false; g.add(moon); // mọi phần ẩn tới khi đủ bậc (stepAura bật theo userData.tier)
  const a = { g, moon, bats: null, stars: null, trail: null, hist: [], hi: 0, last: -1 };
  if (WEAK) return a;
  const B = PIP_AURA.bats, bats = new THREE.InstancedMesh(S.batGeo, S.batMat, B.n); bats.frustumCulled = false; g.add(bats);
  const n = PIP_AURA.stars.n, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), cA = new THREE.Color(PIP_AURA.stars.color), cB = new THREE.Color('#ffffff');
  for (let i = 0; i < n; i++) (i % 3 ? cA : cB).toArray(col, i * 3);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(pg, S.starMat); stars.frustumCulled = false; g.add(stars);
  const trail = new THREE.InstancedMesh(S.dotGeo, S.dotMat, PIP_AURA.trail.n); trail.frustumCulled = false; g.add(trail);
  for (let i = 0; i < PIP_AURA.trail.n; i++) { a.hist.push({ x: 0, y: 0, z: 0, t0: -9 }); trail.setMatrixAt(i, ZERO); }
  bats.visible = stars.visible = trail.visible = false;
  Object.assign(a, { bats, stars, trail });
  return a;
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), _q = new THREE.Quaternion(), _cq = new THREE.Quaternion(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _w = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3();
function stepAura(b, t, moving, cam) {
  const a = b.userData.aura; if (!a) return;
  b.updateWorldMatrix(true, false); b.getWorldQuaternion(_q); a.g.quaternion.copy(_q.invert()); // khung trục thế giới: Píp quay / lộn vòng không kéo aura theo
  if (cam) cam.getWorldQuaternion(_cq); else _cq.identity();
  _r.set(1, 0, 0).applyQuaternion(_cq); _u.set(0, 1, 0).applyQuaternion(_cq); _f.set(0, 0, -1).applyQuaternion(_cq);
  const k = b.userData.tier || 0, PP = PIP_PARTS;
  a.moon.visible = k >= PP.moon;
  if (a.moon.visible) a.moon.position.copy(_r).multiplyScalar(0.12).addScaledVector(_u, 0.12).addScaledVector(_f, 0.25); // trăng sau lưng (xa camera hơn Píp)
  if (WEAK) return;
  const B = PIP_AURA.bats;
  a.bats.visible = k >= PP.bats && !b.userData.auraFocus; // màn Đồng hành: ẩn dơi con cho khỏi che
  a.stars.visible = k >= PP.stars; a.trail.visible = k >= PP.trail;
  if (a.bats.visible) {
    for (let i = 0; i < B.n; i++) { const an = t * B.w + i * 2.09; _p.set(Math.cos(an) * B.rx, 0.12 + Math.sin(t * 2 + i) * B.bob, Math.sin(an) * B.rz); _s.set(0.7 + 0.3 * Math.abs(Math.sin(t * B.hz + i * 1.7)), 1, 1); a.bats.setMatrixAt(i, _m.compose(_p, _cq, _s)); }
    a.bats.instanceMatrix.needsUpdate = true;
  }
  if (a.stars.visible) { const P = a.stars.geometry.attributes.position, arr = P.array;
    for (let i = 0; i < PIP_AURA.stars.n; i++) { const an = i * 2.4 + t * 0.6, rr = 0.3 + (i % 4) * 0.07; arr[i * 3] = Math.cos(an) * rr; arr[i * 3 + 1] = -0.15 + ((i * 0.37 + t * 0.4) % 1) * 0.6; arr[i * 3 + 2] = Math.sin(an) * rr * 0.6; }
    P.needsUpdate = true; }
  if (!a.trail.visible) return;
  const TR = PIP_AURA.trail; b.getWorldPosition(_w);
  if (moving && t - a.last > TR.every) { a.last = t; const h = a.hist[(a.hi = (a.hi + 1) % TR.n)]; h.x = _w.x; h.y = _w.y; h.z = _w.z; h.t0 = t; }
  for (let k = 0; k < TR.n; k++) { // k = 0 mới nhất
    const h = a.hist[(a.hi - k + TR.n) % TR.n], f = 1 - (t - h.t0) / TR.life;
    if (f <= 0) { a.trail.setMatrixAt(k, ZERO); continue; }
    _p.set(h.x - _w.x, h.y - _w.y, h.z - _w.z); _s.setScalar(0.4 * (1 - (k + 1) / 7) * f); a.trail.setMatrixAt(k, _m.compose(_p, _cq, _s));
  }
  a.trail.instanceMatrix.needsUpdate = true;
}

// ---------- Nón pet trên Píp (cùng hàm wearPet với Vườn Pet, loài 'bat') ----------
let hatsMod = null;
/** id món pet ('hw:<id>') → khoá bảng HATS ('hw-<id>'); 'none' / lạ → null. */
export const bipHatKey = (id) => (typeof id === 'string' && /^hw:[a-z]{2,16}$/.test(id) ? 'hw-' + id.slice(3) : null);
/** Đội / tháo nón trên Píp `b` (gọi mỗi khung được: cùng món thì bỏ qua). Nón gắn vào socket:head trong nhóm đầu: lộn vòng / treo ngược thì nón theo đầu, không vỗ theo cánh. */
export function setBipHat(b, id) {
  const u = b?.userData; if (!u?.sock) return;
  const want = bipHatKey(id); if (u.hatKey === want) return; u.hatKey = want;
  u.sock.getObjectByName('hw-wear')?.removeFromParent();
  if (!want) return;
  (hatsMod ||= import('./halloween-hats.js')).then(({ HATS, wearPet }) => {
    if (u.hatKey !== want || !Object.hasOwn(HATS, want)) return;
    wearPet(u.sock, 'bat', want).traverse((o) => { if (o.isMesh) o.userData.zone = 'head'; }); // bấm trúng nón ở màn Đồng hành = vùng đầu
  }).catch(() => {});
}

// ---------- Tư thế + nhịp bay ----------
// Tư thế Píp: bipPlay(obj, tên) chạy một lần BAT_POSE_S[tên] giây, animBip đè lên nhịp bay gốc. Máy yếu / giảm chuyển động: chỉ đứng yên.
export function bipPlay(b, name) { if (!b || STILL) return; b.userData.pose = { name, t0: performance.now() / 1000, dur: BAT_POSE_S[name] || 0.8 }; }
const ease = (k) => k * k * (3 - 2 * k), hump = (k) => Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
/** Mỗi khung: nhịp bay / tư thế + aura. cam: camera đang vẽ (billboard trăng / dơi con / vệt); không có thì coi như nhìn thẳng −z. */
export function animBip(b, t, dt, moving, cam) {
  const u = b.userData, ps = u.pose, k = ps ? (performance.now() / 1000 - ps.t0) / ps.dur : 1, P = ps && k < 1 ? ps.name : null, h = hump(k);
  if (ps && k >= 1) u.pose = null;
  const fast = P === 'flap' || P === 'spinjoy' || P === 'startle' ? 2 : P === 'nap' || P === 'hang' || P === 'hug' || P === 'cover' ? 0.15 : 1, flap = Math.sin(t * Math.PI * 2 * 6 * fast + u.ph);
  const spread = P === 'spread' || P === 'hiss' ? h : 0, hugK = P === 'hug' || P === 'cover' || P === 'nap' || P === 'eat' ? h : 0, droop = P === 'sad' || P === 'pat' ? h : 0;
  for (const [i, w] of u.wings.entries()) { const sg = i ? 1 : -1; w.rotation.y = sg * (flap * 0.7 * (1 - hugK) * (1 - spread) - 1.25 * hugK); w.rotation.z = -sg * 0.5 * droop; w.scale.setScalar(1 + 0.3 * spread); w.scale.x *= i ? 1 : -1; }
  u.body.position.set(0, Math.sin(t * 3 + u.ph) * 0.04 + (P === 'startle' || P === 'flap' || P === 'giggle' ? 0.12 * h : 0) - (P === 'sad' ? 0.15 * h : 0) - (P === 'swoop' ? 0.18 * h : 0), 0);
  u.body.rotation.set(P === 'flip' ? ease(k) * Math.PI * 2 : P === 'eat' || P === 'lick' ? Math.sin(k * Math.PI * 6) * 0.18 : P === 'hiss' ? -0.2 * h : 0,
    P === 'stroke' || P === 'spinjoy' ? ease(k) * Math.PI * 2 : P === 'cover' ? Math.PI * h : 0,
    P === 'hang' ? Math.PI * ease(Math.min(1, Math.min(k, 1 - k) / 0.2)) : P === 'tilt' ? 0.35 * h : 0); // treo ngược: lật 180° trong 20 % đầu, giữ, lật lại
  for (const [i, e] of u.ears.entries()) e.rotation.z = (i ? 0.35 : -0.35) + (P === 'earflick' ? Math.sin(k * Math.PI * 8) * 0.4 : 0) + (i ? 1 : -1) * 0.6 * droop;
  const squint = P === 'giggle' || P === 'eat' || P === 'lick' ? 0.3 : P === 'nap' ? 0.15 : 1; for (const e of u.eyes) e.scale.y = squint;
  const [h0, h1] = PIP_AURA.halo;
  u.halo.material.opacity = !u.tier ? PIP_AURA.bare.op : WEAK ? PIP_AURA.haloWeak : h0 + (h1 - h0) * (0.5 + 0.5 * Math.sin((t / PIP_AURA.haloPeriod) * Math.PI * 2)); // chưa đeo: quầng nhỏ tĩnh 0,32
  stepAura(b, t, moving, cam);
}
