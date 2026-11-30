// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🥚 Trứng pet mùa + 🦇 Píp, BẢN CHỐT 30/10 + chủ sản phẩm đổi luật 30/10 trưa.
// Chunk nạp lười (main.js khi có ai mang Píp, "Píp ở lại sau mùa"; điều kiện mùa Halloween gỡ 02/11/2026; garden.js đẩy dữ liệu vườn vào qua feed()). 0 relay, 0 Convex thêm
// ngoài 1 lần ghi avatar.pet khi Píp của mình nở / mất. Dữ liệu trứng từ Worker (/garden/summary hoặc /garden, ≤ 1 lần / 60 s khi trứng đang ngoài bản đồ).
// - Trứng 'wild': mọi máy tính cùng một ô đi được từ seed (nav sẵn có). Gần < 1,2 m: Space / bấm → POST /egg/claim.
//   Người đang có pet thường: hộp xác nhận "pet cũ sẽ rời đi" rồi claim { replace: true }; pet cũ diễn chia tay ở vườn (farewell).
// - Đã nhặt: trứng nằm ở hang ô 21 (treo trên rặng tre), hào quang tím, nở sau 10 phút ngay tại hang; Píp bay theo chủ (mọi người thấy qua avatar.pet).
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { injectCss } from '../css/inject.js';
import CSS_BIP from '../css/bip.css.js';
import { createStore } from '../pet/store.js';
import { kit, sfx } from '../sfx.js';
import { WEAK, STILL, PURPLE, PIP_AURA, auraTex, flatMat, glow, makeBip, bipPlay, animBip, setBipHat, setBipAura, bipTier, PIP_PARTS } from './bip-model.js'; // mô hình Píp tách riêng (Kho đồ xem trước Píp đội nón)
export { makeBip, bipPlay } from './bip-model.js';
import { cheerKind, createCheer, remoteCheer } from '../pet/batPlay.js'; // 🦇 Píp chơi cùng + Píp ở gym

// Khung giờ trứng rơi (giữ khớp EGG.from / to ở pet-worker/src/egg.js; giờ thật lấy từ egg.appearAt). Chỉ để báo trước, không lộ chỗ.
// "đúng 18:15 luôn", "thông báo đúng giờ rõ ràng": chữ người dùng thấy ghi thẳng giờ rơi (trước là khung ngẫu nhiên 16:30–17:00, giấu giờ thật).
// Khung EGG_SHOW 18:00–18:30 (Worker `win`) vẫn dùng làm mốc bắt đầu đọc dày, để thẻ báo 18:12 hiện kịp.
const EGG_TIME = '18:15', NOTI_FROM_H = 13, SOON_POLL_MS = 20_000; // giữ khớp EGG (pet-worker/src/egg.js)
const NEST = 21, NEAR_M = 1.2, NEST_NEAR_M = 2.4, MAX_BIP = 2, POLL_MS = 60_000;
const DEMO = new URLSearchParams(location.search).has('bipdemo');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const isBip = (p) => p && !p.leaving && (p.breed === 'bip' || p.species === 'bat' || p.plot === NEST);
const left = (ms) => { const m = Math.max(0, Math.ceil(ms / 60_000)); return m >= 60 ? `${Math.floor(m / 60)} g ${m % 60} p` : `${m} p`; }; // "41 g 20 p"
const vnD = (ms) => new Date(ms + 7 * 36e5).toISOString().slice(0, 10);
const vnDay = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);

injectCss('bip', CSS_BIP);

let toastEl = null, toastT = 0;
function toast(msg) { toastEl?.remove(); toastEl = document.createElement('div'); toastEl.className = 'bip-t'; toastEl.textContent = msg; document.body.appendChild(toastEl); clearTimeout(toastT); toastT = setTimeout(() => toastEl?.remove(), 4200); }

// ---------- Hình: hào quang, trứng (Píp + aura "Đêm tím" + nón: ./bip-model.js) ----------

function makeEgg() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#5b21b6'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#facc15'; g.lineWidth = 3; g.lineJoin = 'round';
  for (const y of [18, 40]) { g.beginPath(); for (let x = 0; x <= 128; x += 8) g.lineTo(x, y + ((x / 8) % 2 ? -6 : 6)); g.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
  const pts = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; pts.push(new THREE.Vector2(Math.sin(a) * 0.17 * (1 - 0.18 * Math.cos(a)), 0.25 - Math.cos(a) * 0.25)); }
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.4 });
  const root = new THREE.Group(), shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), mat);
  const halo = glow(PURPLE, 0.6); halo.scale.setScalar(1.4); halo.position.y = 0.25;
  root.add(shell, halo); root.userData = { shell, halo, mat };
  return root;
}

// Chữ / emoji bay lên trên Píp (CSS2D, chỉ máy mình), tự gỡ sau 1,1 s.
function pop(b, text) { if (!b) return; const el = document.createElement('div'); el.className = 'bip-pop'; el.textContent = text; const o = new CSS2DObject(el); o.position.set((Math.random() - 0.5) * 0.2, 0.35, 0); b.add(o); setTimeout(() => { b.remove(o); el.remove(); }, 1100); }
const pip = () => { if (sfx.on && kit.audio()) { kit.note(2300, { dur: 0.05, vol: 0.06 }); kit.note(2800, { at: 0.07, dur: 0.06, vol: 0.05 }); } }; // "píp!" nhỏ, theo nút 🔊

// ---------- Trạng thái chung (một trứng, một Píp) ----------
const S = { egg: null, bipPet: null, skew: 0, mineEgg: false, farewell: null, hatchShown: false };
try { S.farewell = JSON.parse(localStorage.getItem('bip-bye') || 'null'); } catch { /* riêng tư */ }
let office = null; // API phần văn phòng (mountBip)
const now = () => Date.now() + S.skew;

/** Văn phòng: trứng trên bản đồ, hang ô 21, Píp bay theo chủ. host xem main.js. */
export function mountBip(host) {
  const { scene, camera, nav, layout, rooms } = host, G = layout.garden;
  const myName = host.session?.me?.name || '';
  // Dùng chung store của main.js (petSum.store: token + giới hạn 60 s chung); vùng văn phòng = sàn tới hết lounge (ngoài vườn).
  host.getStore = async () => (host.petSum.store ||= createStore(host.session));
  host.area = { x0: layout.floor.x0, x1: layout.lounge.x1, z0: layout.floor.z0, z1: layout.floor.z1 };
  host.myPet = () => host.garden()?.data?.pets?.find((p) => p.mine && p.plot < NEST && !p.leaving);
  host.setPet = (v) => { const m = host.me(); if (!m) return; const a = { ...m.avatar }; if (v) a.pet = v; else delete a.pet; m.avatar = a; host.session.client.mutation('people:saveAvatar', { token: host.session.token, avatar: a }).catch(() => {}); };
  const members = () => host.members;
  // Hang ô 21 (tổ treo): mái lá + dây treo từ cành tre phía tây + ổ bát mở miệng (thấy trứng), khe giữa dãy sau; đáy ổ cao ~1,1 m, không chiếm đất.
  const HANG = new THREE.Vector3(G.x0 + 0.95, 2.6, (G.z0 + G.z1) / 2 + 0.2), EGG_AT = new THREE.Vector3(HANG.x, HANG.y - 1.42, HANG.z);
  const hang = new THREE.Group(); hang.position.copy(HANG); scene.add(hang);
  { const nestM = new THREE.MeshStandardMaterial({ color: '#5b3a1e', roughness: 1, flatShading: true, side: THREE.DoubleSide }), leafM = new THREE.MeshStandardMaterial({ color: '#3f2a14', roughness: 1, flatShading: true });
    const pts = []; for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * 0.5, -Math.cos(a) * 0.42)); }
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), nestM); bowl.position.y = -1.1; hang.add(bowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 5, 12).rotateX(Math.PI / 2), nestM); rim.position.y = -1.1; hang.add(rim);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.55, 8), leafM); roof.position.y = 0.05; hang.add(roof);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 3), leafM); c.position.set(Math.cos(a) * 0.42, -0.5, Math.sin(a) * 0.42); hang.add(c); }
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 5).rotateZ(Math.PI / 2), leafM); branch.position.set(-0.5, 0.36, 0); hang.add(branch); }
  // ⑥ "Đêm tím" ở hang (3 lệnh vẽ, chỉ một hang): đế + gợn + cột sương dưới Píp đang đậu. Máy yếu: không có.
  const hangFx = WEAK ? null : (() => { const g = new THREE.Group(); g.visible = false; scene.add(g);
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), flatMat(auraTex.disc(), '#7c4dff', 0.55)); disc.position.y = 0.02; g.add(disc);
    const rip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), flatMat(auraTex.ring(), '#c4b5fd', 0.75)); rip.position.y = 0.03; g.add(rip);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.55, 1, 18, 1, true).translate(0, 0.5, 0), flatMat(auraTex.beam(), '#8b5cf6', 0.4)); g.add(beam);
    return { g, rip, beam }; })();
  const hangHalo = glow(PURPLE, 0.3); hangHalo.scale.setScalar(2.2); hangHalo.position.set(0, -1.0, 0); hang.add(hangHalo);
  const tagEl = document.createElement('div'); tagEl.className = 'bip-tag'; const tag = new CSS2DObject(tagEl); tag.position.set(0, 0.9, 0); hang.add(tag); // thiết kế: neo cao (≈ 3,5 m) cho khỏi che thẻ tên nhân vật đứng dưới
  const hangHit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.3, 0.8), new THREE.MeshBasicMaterial({ visible: false })); hangHit.position.y = -0.8; hang.add(hangHit);
  hangHit.userData.title = () => S.egg?.state === 'nest' ? '🥚 Trứng chờ chủ · Space để nhặt' : tagEl.textContent;
  hangHit.userData.action = () => { if (S.egg?.state === 'nest') walkThen(HANG.x + 1.3, HANG.z, () => claim('nest')); else if (S.egg?.state === 'incubating') openEggCard(); else if (S.bipPet) openCard(); };
  // Vòng tiến độ ấp quanh tổ (mặt quay ra +x), sáng dần theo % đã ấp.
  const progM = new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const prog = new THREE.Mesh(new THREE.BufferGeometry(), progM); prog.rotation.x = -Math.PI / 2; prog.position.set(0, -1.06, 0); hang.add(prog); let progK = -1;
  const warmBtn = document.createElement('button'); warmBtn.className = 'bip-warm'; warmBtn.hidden = true; document.body.appendChild(warmBtn); warmBtn.onclick = () => warm();
  const playBtn = document.createElement('button'); playBtn.className = 'bip-warm pick'; playBtn.hidden = true; document.body.appendChild(playBtn); playBtn.onclick = () => playEgg();
  host.actionHits.push(hangHit);

  const egg = makeEgg(); egg.visible = false; scene.add(egg);
  const eggHit = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.6), new THREE.MeshBasicMaterial({ visible: false })); eggHit.position.y = 0.3; egg.add(eggHit);
  eggHit.userData.title = '🥚 Trứng lạ · Space để nhặt'; eggHit.userData.action = () => { if (S.egg?.state === 'wild') walkThen(spot.x + 0.7, spot.z, () => claim('wild')); };
  host.actionHits.push(eggHit);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.95, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#c4b5fd', transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); ring.position.y = 0.02; egg.add(ring);
  const prompt = document.createElement('button'); prompt.className = 'bip-warm pick'; prompt.hidden = true; prompt.innerHTML = '🥚 Nhặt trứng <kbd>Space</kbd>'; prompt.onclick = () => near && near !== 'warm' && claim(near); document.body.appendChild(prompt);
  const chip = document.createElement('div'); chip.className = 'bip-chip'; chip.hidden = true; document.body.appendChild(chip);

  // Vị trí trứng: tất định từ seed (hoặc egg.spot nếu Worker gửi) trên ô đi được của văn phòng (ngoài vườn, ngoài hồ bơi), cách vật cản ≥ 0,7 m.
  let spot = null, spotSeed = null;
  function spotOf(e) {
    if (e.spot && Number.isFinite(e.spot.x)) return e.spot;
    if (spotSeed === e.seed && spot) return spot;
    const a = host.area, r = mulberry(Number(e.seed) || 1), P = rooms.pool, inPool = (x, z) => P && x > P.x0 - 0.5 && x < P.x1 + 0.5 && z > P.z0 - 0.5 && z < P.z1 + 0.5;
    let p = null;
    for (let i = 0; i < 600 && !p; i++) { const x = a.x0 + 1 + r() * (a.x1 - a.x0 - 2), z = a.z0 + 1 + r() * (a.z1 - a.z0 - 2); if (!nav.hits(x, z, 0.7) && !inPool(x, z)) p = { x: +x.toFixed(2), z: +z.toFixed(2) }; }
    spotSeed = e.seed; return (spot = p || { x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 });
  }
  function areaName(p) {
    const c = rooms.cafeHw, w = (o) => { if (!o?.getWorldPosition) return [null]; const q = o.getWorldPosition(new THREE.Vector3()); return [q.x, q.z]; };
    const list = [['Café', c ? (c.X0 + c.X1) / 2 : null, c?.cafeZ], ['bàn Splendor', ...w(rooms.splendor)], ['sofa đua xe', ...w(rooms.sofa)], ['võ đài', ...w(rooms.ringAnchor)], ['bàn Rắn', ...w(rooms.snakeTable)]];
    if (rooms.gym) list.push(['phòng gym', (rooms.gym.x0 + rooms.gym.x1) / 2, (rooms.gym.z0 + rooms.gym.z1) / 2]);
    let best = null; for (const [n, x, z] of list) { if (x == null) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < 10 && (!best || d < best.d)) best = { n, d }; }
    return best ? best.n : 'bàn làm việc';
  }

  // Píp bay theo người: một con / chủ (thực tế 1), mọi máy tự mô phỏng từ vị trí nhân vật (0 tin relay).
  const bips = new Map(); // tên chủ → { obj, pos }
  let nestBip = null; // Píp lượn quanh hang khi chủ ở trong vườn / không trực tuyến
  // 🦇 Màn Đồng hành của Píp: garden.js playExt(ad) mở đúng màn của pet thường; ad giống pet vườn (d, pos, home, pin, near).
  // Khi màn đặt ad.pin (đứng chơi / sà hồ), Píp ở hang bay tới đó, lơ lửng 0,6 m, quay về phía camera. home rất xa: màn coi như pet đang ở sân.
  const ad = { kind: 'bip', d: null, pos: new THREE.Vector3(), home: { x: 1e9, z: 1e9 }, pin: null, near: null };
  const myKey = () => host.me()?.def?.name || myName;
  function enterPlay() {
    if (!S.bipPet?.id) return;
    const g = host.garden?.(); if (!g?.playExt) { toast('🦇 Vườn chưa sẵn sàng, thử lại sau chút nhé'); return; }
    walkThen(HANG.x + 1.6, HANG.z, () => setTimeout(() => { if (!nestBip || host.garden?.()?.modal) return; ad.d = S.bipPet; ad.near = { root: nestBip, play: (n) => bipPlay(nestBip, n), lookAt() {} }; ad.pos.set(HANG.x + 1.5, 0, HANG.z); g.playExt(ad); }, 350)); // đứng chơi ngay trước Hang treo: camera từ giữa vườn nhìn vào, hang + tre làm nền
  }
  // Ngoài văn phòng: bấm Píp chỉ vuốt nhanh (xoay một vòng, "píp!", 💜), chỉ trên máy người bấm, 0 tin. Chủ: thêm nút "chơi ở Vườn ›" đi tới hang.
  let strokeAt = 0;
  function strokeOut(o, key) {
    if (performance.now() - strokeAt < 700) return; strokeAt = performance.now();
    bipPlay(o, 'stroke'); pop(o, 'píp!'); setTimeout(() => pop(o, '💜'), 200); pip();
    if (key === myKey() && S.bipPet?.mine !== false) {
      toastEl?.remove(); toastEl = document.createElement('div'); toastEl.className = 'bip-t'; toastEl.innerHTML = '🦇 Píp khoái lắm!<br><button class="go">🦇 Píp · chơi ở Vườn ›</button>'; document.body.appendChild(toastEl);
      toastEl.querySelector('button').onclick = () => { toastEl?.remove(); enterPlay(); }; clearTimeout(toastT); toastT = setTimeout(() => toastEl?.remove(), 4200);
    }
  }
  // 🏋️ Píp ở gym (/ phòng gym): phản ứng suy từ sự kiện trạm trên máy mình (gym/index.js: 'gym-pt' start / end, 'gym-bip' chữ chấm), 0 tin, không đổi điểm.
  const cheer = createCheer(); let gymOn = false, gymOff = 0, loopUntil = 0, patUntil = 0;
  function react(r) {
    const b = bips.get(myKey())?.obj; if (!b || !r || STILL) return;
    bipPlay(b, r); globalThis.__bipCheer = { r, at: performance.now() }; // Píp 2D ở trạm canvas (gym/pip2d.js) phản ứng cùng
    if (r === 'flip') { pop(b, 'píp!'); pop(b, '💜'); setTimeout(() => pop(b, '💜'), 150); pip(); }
    else if (r === 'sad') pop(b, '💧'); else if (r === 'cover') pop(b, '🙈');
    else if (r === 'loop') { loopUntil = performance.now() + 1800; pop(b, '💜✨'); } else if (r === 'pat') { patUntil = performance.now() + 1600; pop(b, '🫶'); }
  }
  addEventListener('gym-pt', (e) => { const d = e.detail || {}; if (d.kind === 'start') { gymOn = true; clearTimeout(gymOff); } else if (d.kind === 'end') { react(cheer.push(d.ok ? 'pass' : 'fail')); gymOff = setTimeout(() => { gymOn = false; }, 2200); } });
  addEventListener('gym-bip', (e) => { if (gymOn) react(cheer.push(cheerKind(e.detail?.text))); });
  const inGarden = (p) => p.x > G.x0 - 0.3 && p.x < G.x1 && p.z > G.z0 && p.z < G.z1;
  function ownerOut(m) { const p = m.ch.root.position; return host.isOnline(m) && m.ch.root.visible !== false && !inGarden(p); }
  // Nón trên Píp bay theo chủ: của mình theo look.wear.head (Worker /garden); người khác theo avatar.petHat (Convex, 'none' = không nón)
  // chưa có khoá thì lấy look của Píp trong dữ liệu vườn nếu đúng chủ.
  function hatOf(m) {
    const bp = S.bipPet, own = bp && (m === host.me() ? bp.mine : !bp.mine && bp.ownerName === m.def.name);
    if (m === host.me() && own) return bp.look?.wear?.head ?? null;
    const h = m.avatar?.petHat; if (typeof h === 'string') return h;
    return own ? bp.look?.wear?.head ?? null : null;
  }
  // ✨ Bậc aura Píp (mua theo bậc, món 'au:*' đeo ở look.wear.aura của Píp ô 21): đọc từ dữ liệu vườn (/garden, mọi máy đã tải để biết trứng / Píp).
  // Không phải Píp trong dữ liệu vườn (chưa tải / khác chủ) = 0 (quầng nhỏ). Không thêm khoá avatar / Convex.
  function auraOf(m) { const bp = S.bipPet, own = bp && (m === host.me() ? bp.mine : !bp.mine && bp.ownerName === m.def.name); return own ? bipTier(bp.look?.wear) : 0; }
  function owners() {
    const list = members().filter((m) => m.avatar?.pet === 'bip').slice(0, MAX_BIP);
    if (DEMO && !list.length && !S.mineEgg) { const o = members().find((m) => m !== host.me()); if (o) list.push(o); }
    return list;
  }

  let card = null;
  const pct = (e) => (e?.hatchAt ? Math.min(1, Math.max(0, 1 - (e.hatchAt - now()) / (48 * 3_600_000))) : 0); // % đã ấp so với 48 giờ (sưởi / chơi làm nhanh hơn)
  function openEggCard() {
    card?.remove(); const e = S.egg || {}; card = document.createElement('div'); card.className = 'bip-card';
    card.innerHTML = `<button class="x" aria-label="Đóng">×</button><h3>🥚 <b>Trứng Píp</b></h3><small>✨ Pet mùa Halloween 2026 · duy nhất</small><p></p><p class="who"></p><div class="bt"><button class="go"></button>${S.mineEgg ? '<button class="go pl"></button>' : ''}</div>`;
    const [p1, p2] = card.querySelectorAll('p'), b = card.querySelector('.go'), pl = card.querySelector('.pl');
    if (pl) { const wait = (e.playNext || 0) > now(); pl.textContent = wait ? `⏳ Chơi lại sau ${left(e.playNext - now())}` : '🎲 Chơi với trứng · −1 giờ'; pl.disabled = wait; if (wait) pl.classList.add('no'); pl.onclick = () => { card.remove(); card = null; playEgg(); }; }
    p1.textContent = `${S.mineEgg ? 'Của bạn' : `Của ${e.holder || '…'}`} · còn ${left((e.hatchAt || now()) - now())} · ${e.warmTotal || 0} lượt sưởi`;
    p2.textContent = e.warmers?.length ? `🔥 Đã sưởi: ${e.warmers.slice(-12).join(', ')}${e.warmers.length > 12 ? '…' : ''}` : 'Chưa ai sưởi hôm nay. Mỗi người 1 lần / ngày, −20 phút.';
    b.textContent = e.warmedToday ? '✓ Bạn đã hỗ trợ hôm nay' : '🔥 Hỗ trợ ấp · −20 phút'; b.disabled = !!e.warmedToday; if (e.warmedToday) b.classList.add('no');
    b.onclick = () => { card.remove(); card = null; warm(); };
    card.querySelector('.x').onclick = () => { card.remove(); card = null; };
    document.body.appendChild(card);
  }
  let warming = false;
  async function warm() {
    const e = S.egg; if (warming || !e || e.state !== 'incubating' || e.warmedToday) return;
    warming = true;
    try {
      if (DEMO) S.egg = { ...e, warmedToday: true, warmToday: (e.warmToday || 0) + 1, warmTotal: (e.warmTotal || 0) + 1, hatchAt: e.hatchAt - 20 * 60_000, warmers: [...(e.warmers || []), myName] };
      else { const s = await host.getStore(); const r = await s.warmEgg(); S.eggAt = r.now || Date.now() + (S.skew || 0); s.dirty?.(); if (r.egg) S.egg = r.egg; else S.egg = { ...e, warmedToday: true, hatchAt: e.hatchAt - 20 * 60_000 }; }
      fire(); toast(`🔥 Bạn đã sưởi trứng · −20 phút · còn ${left(S.egg.hatchAt - now()).replace(/ \d+ p$/, '')}`); schedule();
    } catch (err) {
      if (err.code === 'da-suoi') { S.egg = { ...e, warmedToday: true }; toast('✓ Bạn đã hỗ trợ ấp hôm nay rồi'); } else toast('Không sưởi được trứng, thử lại sau nhé');
    } finally { warming = false; }
  }
  function openCard() {
    card?.remove(); const d = S.bipPet || {}; card = document.createElement('div'); card.className = 'bip-card';
    const owner = d.mine ? 'bạn' : d.ownerName || S.egg?.holder || '';
    card.innerHTML = `<button class="x" aria-label="Đóng">×</button><h3>🦇 <b></b></h3><small>✨ Dơi Píp · duy nhất</small><p></p>${d.id ? `<div class="bt"><button class="go pl">🐾 Chơi cùng Píp</button><button class="go">🍖 ${d.mine ? 'Cho Píp ăn' : 'Cho ăn giúp'}</button></div>` : ''}`;
    card.querySelector('b').textContent = d.name || 'Píp';
    card.querySelector('p').textContent = `Của ${owner}${d.level ? ` · Cấp ${d.level}` : ''}${d.no != null ? ` · Bụng ${Math.round(d.no)} / 100` : ''} · bay theo chủ khắp văn phòng, ngủ ở hang ô 21.`;
    card.querySelector('.x').onclick = () => { card.remove(); card = null; };
    card.querySelector('.pl')?.addEventListener('click', () => { card.remove(); card = null; enterPlay(); }); // màn Đồng hành (cả Píp của người khác: giúp chăm)
    card.querySelector('.go:not(.pl)')?.addEventListener('click', async () => { const s = await host.getStore(); s.act(d.id, { t: 'feed' }); s.flush().catch(() => {}); toast('🍖 Píp chóp chép… cảm ơn nha!'); card.remove(); card = null; });
    document.body.appendChild(card);
  }

  // ---------- Dữ liệu ----------
  let pt = 0, lastFetch = 0;
  async function fetchEgg(fresh) {
    if (DEMO) return;
    clearTimeout(pt);
    if (document.hidden) { pt = setTimeout(() => fetchEgg(fresh), POLL_MS); return; }
    try {
      const s = await host.getStore(); if (!s.on) return;
      let d = null;
      if (fresh === 'soon') d = await s.garden(true); // trong khung chờ trứng: bỏ cache 60 s của store (summary không có trứng), giữ ?v= nên Worker trả bản gọn 'same' kèm egg (Aha /: trước đây rơi trễ ~60 s)
      else {
        if (!fresh) { const sm = await s.summary(); if (sm && 'egg' in sm) d = sm; }
        if (!d) { if (fresh) s.dirty(); d = await s.garden(); }
      }
      lastFetch = Date.now(); feed(d);
    } catch { pt = setTimeout(fetchEgg, 5 * 60_000); return; }
    schedule();
  }
  function schedule() {
    clearTimeout(pt); const e = S.egg; if (!e) return;
    let ms = 0;
    const active = !document.hidden && !document.body.classList.contains('route-on') && !host.busy?.(); // đang ở văn phòng, tab hiện, không trong game
    const hint = active && e.nextPollMs ? Math.max(1000, Math.min(SOON_POLL_MS, e.nextPollMs)) : SOON_POLL_MS; // Worker quyết nhịp (1 s quanh lúc rơi), client không biết giờ
    if (e.state === 'soon') { const w0 = e.win?.[0] ?? e.appearAt ?? now(); ms = now() < w0 ? Math.min(w0 - now() + 500, 30 * 60_000) : hint; } // trong khung: đọc theo nhịp Worker (20 s, quanh lúc rơi 1 s)
    else if (e.state === 'wild') ms = active ? SOON_POLL_MS : POLL_MS; // trứng đang ngoài bản đồ: 20 s khi tab hiện để thấy sớm ai nhặt (dải khoe 3 phút)
    else if (e.state === 'incubating' && S.mineEgg) ms = Math.min(10 * 60_000, Math.max(2000, (e.hatchAt || 0) - now() + 2500)); // chủ: người khác sưởi làm hatchAt sớm lên → đọc lại ≤ 10 phút / lần
    const inWin = e.state === 'soon' && now() >= (e.win?.[0] ?? e.appearAt ?? now());
    if (ms) pt = setTimeout(() => fetchEgg(inWin || (e.state === 'wild' && active) ? 'soon' : e.state === 'incubating'), ms); // 'soon' = ép đọc /garden bỏ cache 60 s (wild cũng phải ép để dải khoe hiện ≤ 20 s)
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; const e = S.egg; if (e?.state === 'wild' && Date.now() - lastFetch > POLL_MS) fetchEgg(); else if (e?.state === 'soon' && now() >= (e.win?.[0] ?? Infinity) && Date.now() - lastFetch > 1000) fetchEgg('soon'); }); // quay lại tab trong khung chờ: đọc ngay

  // Báo giờ rơi ("đến 16:40 thông báo… 16h43, giấu giây"): thẻ nổi giữa trên, KHÔNG phủ màn
  // chỉ hiện chuỗi Worker trả (egg.announce "HH:MM", bundle không có giờ thật). 1 lần / trình duyệt / ngày (egg-board-<ngày>); đang game / Đồng hành / Phòng thay đồ /
  // Photobooth thì chờ thoát (lần đọc kế ≤ 10 s). Đóng / sau 12 s thì thu thành chip tin đồn "🥚 Píp rơi lúc HH:MM · còn ~N'".
  let annShown = false, annCard = null;
  const annLeft = (at) => { const [h, m] = String(at).split(':').map(Number), d = new Date(now() + 7 * 36e5); d.setUTCHours(h, m, 0, 0); return Math.ceil((d.getTime() - 7 * 36e5 - now()) / 60_000); };
  const annBusy = () => host.busy?.() || document.body.classList.contains('route-on') || document.body.classList.contains('pc-open') || !!document.querySelector('.pb:not([hidden])');
  function annPill(at) { const n = annLeft(at); return n > 1 ? `⏳ còn khoảng ${n} phút` : '⏳ sắp rơi rồi…'; }
  function announce(at) {
    at = String(at).replace(/[^0-9:]/g, '');
    if (annCard) { annCard.querySelector('.ba-pill').textContent = annPill(at); return; }
    if (annShown || annBusy()) return;
    const key = `egg-board-${vnDay()}`;
    try { if (localStorage.getItem(key)) { annShown = true; return; } localStorage.setItem(key, '1'); } catch { /* chế độ riêng tư: 1 lần / phiên */ }
    annShown = true;
    if (!document.getElementById('bip-ann-css')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'bip-ann-css', textContent: `.bip-ann{position:fixed;left:50%;top:64px;z-index:100003;width:380px;max-width:calc(100vw - 32px);box-sizing:border-box;transform:translateX(-50%);padding:14px 16px 12px;border-radius:16px;background:linear-gradient(160deg,#1e1033,#2e1065);border:1px solid #a78bfa;box-shadow:0 0 24px rgba(167,139,250,.35),0 14px 36px rgba(0,0,0,.45);color:#f5f3ff;font:500 13px Inter,system-ui,sans-serif;animation:baIn .3s ease-out}
.bip-ann .ba-h{display:flex;align-items:center;gap:10px;font:800 20px Inter,system-ui,sans-serif}.bip-ann .ba-egg{font-size:32px;display:inline-block;animation:baWob 1.2s ease-in-out infinite}
.bip-ann p{margin:6px 0 8px;opacity:.75}.bip-ann .ba-row{display:flex;align-items:center;gap:8px}.bip-ann .ba-pill{padding:3px 10px;border-radius:999px;background:rgba(167,139,250,.18);border:1px solid rgba(167,139,250,.5);font-weight:700;font-size:12px}
.bip-ann .ba-ok{margin-left:auto;border:0;border-radius:999px;background:#f472b6;color:#1e1033;font:800 13px Inter,system-ui,sans-serif;padding:6px 14px;cursor:pointer}.bip-ann .ba-x{position:absolute;top:6px;right:10px;border:0;background:none;color:#c4b5fd;font-size:16px;cursor:pointer}
.bip-ann.weak .ba-egg{animation:none}@keyframes baIn{from{opacity:0;transform:translate(-50%,-16px)}}@keyframes baWob{25%{transform:rotate(6deg)}75%{transform:rotate(-6deg)}}` }));
    const weak = (navigator.hardwareConcurrency || 8) <= 4 || matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    annCard = document.createElement('div'); annCard.className = `bip-ann${weak ? ' weak' : ''}`; annCard.setAttribute('role', 'status');
    annCard.innerHTML = `<button class="ba-x" title="Đóng (Esc)">✕</button><div class="ba-h"><span class="ba-egg">🥚</span><span>Píp sẽ rơi lúc ${at}!</span></div><p>Píp sẽ rơi ở bất kì nơi nào, vạn sự tùy duyên</p><div class="ba-row"><span class="ba-pill">${annPill(at)}</span><button class="ba-ok">Đã biết</button></div>`;
    document.body.appendChild(annCard);
    { const tb = document.querySelector('.topbar')?.getBoundingClientRect(); if (tb) annCard.style.top = `${Math.max(64, Math.round(tb.bottom + 8))}px`; } // thiết kế: dưới topbar (topbar xuống 2 hàng ở màn hẹp), không che nút
    if (sfx.on && kit.audio()) { kit.note(880, { dur: 0.14, vol: 0.3 }); kit.note(1320, { at: 0.16, dur: 0.2, vol: 0.28 }); } // ding 2 nốt theo nút 🔊
    const close = () => { annCard?.remove(); annCard = null; removeEventListener('keydown', onK, true); clearTimeout(tm); };
    const onK = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
    annCard.addEventListener('click', (e) => { if (e.target.closest('.ba-ok, .ba-x')) close(); }); addEventListener('keydown', onK, true);
    const tm = setTimeout(close, 12_000);
  }
  // Khoe người nhặt trứng (qua Aha): dải chữ chạy ngang dưới topbar trong 3 phút kể từ egg.claimedAt (Worker chỉ trả trong 3 phút đầu)
  // vào muộn / tải lại thấy phần còn lại; ✕ thì tắt hẳn cho lần nhặt đó (localStorage egg-flex-<claimedAt>); không nhận chuột trừ nút ✕. 0 relay / Convex.
  let flexEl = null, flexAt = 0;
  const FLEX_MS = 3 * 60_000;
  function flex(e) {
    const at = e?.claimedAt; if (!at || !e.holder) return;
    const left = at + FLEX_MS - now(); if (left <= 0 || flexAt === at) return;
    try { if (localStorage.getItem(`egg-flex-${at}`)) return; } catch { /* */ }
    flexAt = at; flexEl?.remove();
    if (!document.getElementById('bip-flex-css')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'bip-flex-css', textContent: `.bip-flex{position:fixed;left:50%;transform:translateX(-50%);z-index:100002;width:min(560px,60vw);height:30px;box-sizing:border-box;overflow:hidden;pointer-events:none;border-radius:999px;background:linear-gradient(90deg,#2e1065,#7c3aed,#2e1065);border:1px solid #f5d26b;color:#fde68a;font:800 14px/28px Inter,system-ui,sans-serif;white-space:nowrap;padding-right:30px}
.bip-flex span{display:inline-block;padding-left:100%;animation:bipFlex 16s linear infinite}.bip-flex button{pointer-events:auto;position:absolute;right:4px;top:3px;width:22px;height:22px;border:0;border-radius:999px;background:rgba(0,0,0,.35);color:#f5f3ff;font-size:12px;cursor:pointer}
@keyframes bipFlex{to{transform:translateX(-100%)}}@media (prefers-reduced-motion: reduce){.bip-flex span{animation:none;padding-left:14px;display:block;overflow:hidden;text-overflow:ellipsis}}` }));
    const name = [...String(e.holder).replace(/[<>&"]/g, '')].slice(0, 16).join(''), mine = e.mine ?? e.holder === myName; // thiết kế: tên ≤ 16 ký tự như thẻ tên
    const msg = mine ? '🏆 Bạn nhặt được trứng Píp! · Mọi người đang được rủ tới sưởi giúp 🔥' : `🏆 ${name} nhặt được trứng Píp! 🥚 · Ghé Hang treo sưởi trứng giúp ${name} nhé 🔥`;
    if (sfx.on && kit.audio()) [523, 659, 784].forEach((f, i) => kit.note(f, { at: i * 0.11, dur: 0.14, vol: 0.28 })); // fanfare C5–E5–G5 ~0,35 s, 1 lần
    flexEl = document.createElement('div'); flexEl.className = 'bip-flex'; flexEl.setAttribute('role', 'status');
    flexEl.innerHTML = `<span>${msg}</span><button title="Tắt">✕</button>`;
    const tb = document.querySelector('.topbar')?.getBoundingClientRect(); flexEl.style.top = `${Math.max(64, tb ? Math.round(tb.bottom + 8) : 64)}px`; // đúng chỗ chip tin đồn, pill này thay chip trong 3 phút
    document.body.appendChild(flexEl);
    const end = () => { flexEl?.remove(); flexEl = null; };
    flexEl.querySelector('button').onclick = () => { try { localStorage.setItem(`egg-flex-${at}`, '1'); } catch { /* */ } end(); };
    setTimeout(end, left);
  }
  function feed(d) { // dữ liệu Worker (summary / garden)
    if (!d) return;
    if (d.egg?.announce) announce(d.egg.announce);
    if (d.egg?.claimedAt) flex(d.egg);
    if (d.now) S.skew = d.now - Date.now();
    if ('egg' in d && !(d.now && S.eggAt && d.now < S.eggAt)) { const was = S.egg; S.egg = d.egg || null; if (d.now) S.eggAt = d.now; // BUG-017: bỏ bản cũ hơn lần nhặt / sưởi / chơi // người khác vừa nhặt (trứng đang ngoài bản đồ → đã có chủ)
      if (was?.state === 'wild' && now() >= (was.appearAt || 0) && S.egg?.holder && S.egg.state !== 'wild' && !(S.egg.mine ?? S.egg.holder === myName)) toast(`🥚 ${S.egg.holder} nhặt được trứng Píp · ấp ở Hang treo`);
      if (was?.state === 'incubating' && S.egg?.state === 'hatched' && !S.egg.mine && S.egg.holder) toast(`🦇 Píp đã nở! Chủ: ${S.egg.holder}`); }
    const e = S.egg;
    S.mineEgg = !!e && (e.mine ?? (e.holder && e.holder === myName));
    if (Array.isArray(d.pets) && !(DEMO && S.bipPet?.id === 'demo')) { S.bipPet = d.pets.find(isBip) || null; if (ad.d && S.bipPet && ad.d.id === S.bipPet.id) { Object.assign(ad.d, S.bipPet); S.bipPet = ad.d; } } // màn Đồng hành đang giữ ad.d: cập nhật tại chỗ
    // avatar.pet: ghi MỘT lần khi khác bản đang lưu (nở → 'bip'; Píp mất → gỡ). Chỉ gỡ khi có đủ dữ liệu (danh sách pets, hoặc trứng đã về hang / ngoài bản đồ).
    const meM = host.me(); if (!meM || DEMO) return;
    const has = !!(S.bipPet?.mine || (e?.state === 'hatched' && S.mineEgg)), sure = Array.isArray(d.pets) || (e && e.state !== 'hatched');
    if (e?.state === 'incubating' && S.mineEgg && e.warmYesterday > 0) { try { if (localStorage.getItem('bip-warm-y') !== vnDay()) { localStorage.setItem('bip-warm-y', vnDay()); setTimeout(() => toast(`🔥 Hôm qua ${e.warmYesterday} đồng nghiệp đã sưởi trứng của bạn`), 2500); } } catch { /* */ } }
    if (has && meM.avatar?.pet !== 'bip') { if (!S.hatchShown) startHatch(); host.setPet('bip'); }
    else if (!has && sure && meM.avatar?.pet === 'bip') host.setPet(null);
  }

  function walkThen(x, z, fn) { const m = host.me(); if (!m || host.busy()) return; if (Math.hypot(m.ch.root.position.x - x, m.ch.root.position.z - z) < 1.3) return fn(); m.autoTarget = { x, z, open: fn }; }

  let claiming = false, viewing = null, flying = null;
  async function oldPet() { // pet thường của mình (đọc dữ liệu vườn đã có; chưa có thì 1 lần /garden, giới hạn 60 s chung)
    if (DEMO) return /pet=/.test(location.search) ? { id: 'demo-old', name: 'Mướp', breed: new URLSearchParams(location.search).get('pet'), species: 'cat' } : null;
    const g = host.myPet(); if (g || host.garden()?.data) return g || null;
    try { const d = await (await host.getStore()).garden(); return d?.pets?.find((p) => p.mine && p.plot < NEST && !p.leaving) || null; } catch { return null; }
  }
  // Flow: Space → B1 hộp thông tin [Nhường người khác] [Chọn nuôi] → chưa có pet: B5 claim ngay
  // có pet: B2 phân cảnh bịn rịn [Suy nghĩ lại → B1] [💧 Chia tay → B4 rưng rưng, mờ dần + B5 claim { replace: true }].
  function claim(where) { if (!claiming && !viewing && host.me()) infoBox(where); }
  function mini(cv, w, h, cz, ly) {
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(w, h, false);
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 30); cam.position.set(0, cz * 0.3, cz); cam.lookAt(0, ly, 0);
    sc.add(new THREE.HemisphereLight('#e9d5ff', '#1e1b4b', 2.2)); const dl = new THREE.DirectionalLight('#ffffff', 1.6); dl.position.set(2, 3, 2); sc.add(dl);
    return { r, sc, cam, kill() { r.dispose(); r.forceContextLoss?.(); } };
  }
  function modal(cls, html, onEsc) { // một hộp một lúc; Esc gọi onEsc
    card?.remove(); card = document.createElement('div'); card.className = `bip-card ${cls}`; card.innerHTML = html; document.body.appendChild(card);
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); onEsc(); } };
    addEventListener('keydown', onKey, true); viewing = true;
    return () => { removeEventListener('keydown', onKey, true); card?.remove(); card = null; viewing = null; };
  }
  function remind() { // nhắc 1 lần / người sau 13:00: bảng nhỏ giữa màn, Esc / "Đã nhớ 👀"
    const close = modal('', `<h3>🥚 <b>Nhắc nè: trứng Píp rơi đúng ${EGG_TIME} chiều nay</b></h3><p>Rơi chỗ nào không ai biết. Canh màn hình, nghe tiếng "cục cục" là chạy ✨</p><p class="who">Nhặt rồi mới biết nở ra gì… à, dơi bông đó 🦇</p><div class="bt"><button class="go">Đã nhớ 👀</button></div>`, () => close());
    card.querySelector('.go').onclick = () => close();
  }
  function infoBox(where) {
    const close = modal('wide', '<h3>🥚 <b>Trứng Píp · pet mùa Halloween</b></h3><div class="bip-info"><div class="bip-view"><canvas width="200" height="180"></canvas></div><div><p><b>Píp</b> · dơi bông mùa Halloween 2026, <b>duy nhất</b> cả văn phòng: lông đen ánh tím, mắt tím phát sáng.</p><p>Ấp <b>48 giờ</b> ở Hang treo ô 21 · chủ 🎲 Chơi với trứng mỗi giờ <b>−1 giờ</b> · bạn bè 🔥 Hỗ trợ ấp <b>−20 phút</b> / người / ngày.</p><p class="who">Nở xong Píp ở lại với bạn, bay theo bạn khắp văn phòng (mọi người đều thấy).</p></div></div><div class="bt"><button class="go no">Nhường người khác</button><button class="go">Chọn nuôi</button></div>', () => done());
    const v = mini(card.querySelector('canvas'), 200, 180, 2.5, 0.05), b = makeBip(), eg = makeEgg(); b.position.set(-0.22, 0.12, 0); eg.position.set(0.3, -0.3, -0.1); eg.scale.setScalar(0.8); v.sc.add(b, eg);
    let raf = 0, t = 0, last = performance.now();
    (function step(n) { raf = requestAnimationFrame(step); const dt = Math.min(0.05, ((n || last) - last) / 1000); last = n || last; t += dt; b.rotation.y = Math.sin(t * 0.8) * 0.8; eg.userData.shell.rotation.z = Math.sin(t * 3) * 0.08; animBip(b, t, dt, false, v.cam); v.r.render(v.sc, v.cam); })();
    const done = () => { cancelAnimationFrame(raf); v.kill(); close(); };
    const [no, ok] = card.querySelectorAll('.bt button');
    no.onclick = done;
    ok.onclick = async () => { done(); claiming = true; try { const old = await oldPet(); if (old) farewellView(old, where); else await doClaim(where, false); } finally { claiming = false; } };
    ok.focus();
  }
  async function doClaim(where, replace, quiet) {
    const p = host.me().ch.root.position, from = where === 'wild' && spot ? new THREE.Vector3(spot.x, 0, spot.z) : null;
    try {
      if (DEMO) { S.egg = { ...S.egg, state: 'incubating', holder: myName, mine: true, claimedAt: now(), hatchAt: now() + (/fast/.test(location.search) ? 15_000 : 48 * 3_600_000), warmTotal: 0 }; S.mineEgg = true; }
      else { const s = await host.getStore(); const r = await s.claimEgg(p.x, p.z, replace); feed(r); if (r.egg) S.egg = r.egg; S.eggAt = r.now || Date.now() + (S.skew || 0); S.mineEgg = true; s.dirty?.(); } // BUG-017: vườn đọc bản mới ở lần kế
      if (from) { burst(from); flying = { from, t0: performance.now() }; } else burst(EGG_AT);
      if (!quiet) bigToast(); schedule(); return true;
    } catch (err) {
      const c = err.code, dd = err.data || {};
      toast(c === 'het' ? `Chậm rồi, ${dd.by || dd.holder || 'người khác'} nhặt mất 🥚` : c === 'da-co' ? 'Bạn đã có một Píp mùa này rồi 🦇' : c === 'chua' ? 'Trứng chưa xuất hiện đâu 🥚' : c === 'xa' ? 'Lại gần trứng hơn chút nữa nhé' : c === 'co-pet' ? 'Bạn đang có pet, thử nhặt lại để chọn nhé' : 'Không nhặt được trứng, thử lại nhé');
      fetchEgg(true); return false;
    }
  }
  function bigToast() { // B5: toast lớn 3 s + pháo giấy tím + nút "🏡 Tới hang"
    toastEl?.remove(); toastEl = document.createElement('div'); toastEl.className = 'bip-t big';
    toastEl.innerHTML = '<b>🥚 Bạn đã nhận trứng Píp!</b><br>Đã đem về Hang treo (ô 21) để ấp · còn 48 giờ<br><button class="go">🏡 Tới hang</button>';
    toastEl.querySelector('button').onclick = () => { const m = host.me(); if (m && !host.busy()) m.autoTarget = { x: HANG.x + 1.6, z: HANG.z + 0.8 }; toastEl?.remove(); };
    document.body.appendChild(toastEl); clearTimeout(toastT); toastT = setTimeout(() => toastEl?.remove(), 5000);
    const box = document.createElement('div'); box.className = 'confetti';
    for (let i = 0; i < 18; i++) { const c = document.createElement('i'); c.style.cssText = `left:${10 + Math.random() * 80}%;background:${['#a855f7', '#c4b5fd', '#7c3aed', '#f0abfc'][i % 4]};animation-delay:${Math.random() * 0.4}s;--r:${Math.round(Math.random() * 720 - 360)}deg`; box.appendChild(c); }
    document.body.appendChild(box); setTimeout(() => box.remove(), 2600);
  }
  // B2 phân cảnh bịn rịn: khung 520 × 360, pet cũ đi qua đi lại buồn (chậm 50 %, đầu cúi), cuối lượt quay nhìn camera; câu 1 → 2 → 3 mỗi 2,5 s. Không tự hết giờ.
  async function farewellView(old, where) {
    const { createCat, STYLES } = await import('../pet-cat.js');
    const style = Object.keys(STYLES).find((k) => STYLES[k].breed === old.breed); if (!style) return doClaim(where, true);
    const close = modal('wide', '<h3>🥚 <b></b></h3><p class="who"></p><div class="bip-view"><canvas width="520" height="360"></canvas><div class="bip-bub"></div></div><div class="bt"><button class="go no">Suy nghĩ lại</button><button class="go">💧 Chia tay</button></div>', () => stay());
    card.querySelector('h3 b').textContent = `Bạn đã có ${old.name}`;
    card.querySelector('.who').textContent = `Chỉ nuôi được một bé · nhận Píp thì ${old.name} phải rời vườn · đồ, kho và ví vẫn giữ`;
    const bub = card.querySelector('.bip-bub'), [no, ok] = card.querySelectorAll('.bt button'), v = mini(card.querySelector('canvas'), 520, 360, 5.2, 0.3);
    v.sc.add(new THREE.Mesh(new THREE.CircleGeometry(1.7, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3f6b35', roughness: 1 }))); // nền cỏ ô chuồng
    const hut = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.6), new THREE.MeshStandardMaterial({ color: '#7c5a3a', roughness: 1 })); hut.position.set(0, 0.4, -1.1); v.sc.add(hut);
    const o = createCat({ style, lod: 'mid' }).root; o.rotation.order = 'YXZ'; v.sc.add(o);
    // Vật liệu pet-cat dùng chung giữa các con cùng kiểu (vườn): KHÔNG đổi opacity; "mờ dần" = thu nhỏ + bay lên.
    const tears = [glow('#bfdbfe', 0), glow('#bfdbfe', 0)], halo = glow('#c4b5fd', 0); tears.forEach((x) => { x.scale.setScalar(0.08); v.sc.add(x); }); halo.scale.setScalar(1.4); v.sc.add(halo);
    const sp = STYLES[style].species || old.species; // thiết kế: câu theo LOÀI THẬT (pug nói câu chó)
    const all = (BYE[sp] || BYE.cat).map((x) => x.replaceAll('{chủ}', myName.split(' ').slice(-1)[0] || 'chủ'));
    const t0 = performance.now(); let raf = 0, mood = 0, moodAt = 0, back = false; // mood 1 = vui, 2 = rưng rưng (chia tay)
    const done = () => { cancelAnimationFrame(raf); v.kill(); close(); };
    const happy = (then) => { mood = 1; moodAt = performance.now(); bub.textContent = HAPPY[sp] || HAPPY.cat; o.scale.setScalar(1); setTimeout(() => { done(); then?.(); }, 1300); };
    const stay = () => { if (!mood) happy(() => infoBox(where)); }; // B3: quay về B1
    const bye = async () => {
      if (mood) return; mood = 2; moodAt = performance.now(); bub.textContent = all[3]; ok.disabled = no.disabled = true;
      const okClaim = await doClaim(where, true, true); // B5 gọi ngay lúc chia tay; hỏng (409 het…) → pet về vui, ở lại
      if (!okClaim) happy(); else back = true;
    };
    (function step() {
      raf = requestAnimationFrame(step);
      const k = (performance.now() - t0) / 1000;
      if (!mood) { const LEG = 5, PASS = LEG + 1, n = Math.floor(k / PASS), u = k - n * PASS, dir = n % 2 ? -1 : 1;
        o.position.set(dir * (Math.min(1, u / LEG) - 0.5) * 2.2, u < LEG ? Math.abs(Math.sin(u * 4)) * 0.02 : 0, 0); o.rotation.set(0.26, u < LEG ? dir * Math.PI / 2 : 0, 0); // chậm 50 %, cọ mép khung, cuối lượt nhìn camera
        bub.textContent = all[Math.floor(k / 2.5) % 3]; }
      else if (mood === 1) { const q = (performance.now() - moodAt) / 1000; o.rotation.set(-0.1, 0, 0); o.position.y = Math.abs(Math.sin(q * 9)) * 0.12; tears.forEach((x) => { x.material.opacity = 0; }); halo.material.opacity = 0; }
      else { // B4: nhìn camera, đầu cúi 15°, mắt ngấn nước lấp lánh 2 Hz, giọt trượt má, run nhẹ 2 lần; sau 2,2 s mờ dần 2 s bay lên 10 cm + vòng sáng
        const q = (performance.now() - moodAt) / 1000, f = back ? Math.max(0, Math.min(1, (q - 2.2) / 2)) : 0, hy = o.position.x;
        o.rotation.set(0.26, 0, q < 1.2 ? Math.sin(q * 25) * 0.03 * (q % 0.6 < 0.3 ? 1 : 0) : 0); o.position.y = f * 0.1;
        tears.forEach((x, i) => { const s2 = i ? -1 : 1; x.position.set(hy + s2 * 0.07, 0.5 - ((q + i * 0.4) % 0.8) * 0.18, 0.32); x.material.opacity = (0.5 + 0.4 * Math.sin(q * Math.PI * 4)) * (1 - f); });
        halo.position.set(hy, 0.3, 0); halo.material.opacity = f * 0.7 * (1 - f) * 3;
        o.scale.setScalar(1 - 0.95 * f); if (f >= 1) { done(); bigToast(); return; }
      }
      v.r.render(v.sc, v.cam);
    })();
    ok.onclick = bye; no.onclick = stay; ok.focus();
  }
  // B6 🎲 Chơi với trứng (chỉ chủ): −1 giờ ấp, nghỉ 1 giờ (egg.playNext). Trứng gõ vỏ, lắc mạnh, loé tím + tim.
  let playing = false, shakeUntil = 0;
  async function playEgg() {
    const e = S.egg; if (playing || !e || e.state !== 'incubating' || !S.mineEgg) return;
    if (e.playNext > now()) return toast(`⏳ Chơi lại sau ${left(e.playNext - now())}`);
    playing = true;
    try {
      if (DEMO) S.egg = { ...e, hatchAt: e.hatchAt - 3_600_000, playNext: now() + 3_600_000, plays: (e.plays || 0) + 1 };
      else { const s = await host.getStore(); const r = await s.playEgg(); S.eggAt = r.now || Date.now() + (S.skew || 0); s.dirty?.(); S.egg = r.egg || { ...e, hatchAt: e.hatchAt - 3_600_000, playNext: now() + 3_600_000 }; }
      shakeUntil = performance.now() + 3000; hearts(); burst(EGG_AT, 0.6); toast(`🎲 Píp con thích lắm! −1 giờ ấp · còn ${left(S.egg.hatchAt - now())}`); schedule();
    } catch (err) {
      const dd = err.data || {}; if (dd.next) S.egg = { ...e, playNext: dd.next };
      toast(err.status === 409 ? '⏳ Trứng đang nghỉ, chơi lại sau nhé' : 'Không chơi được với trứng, thử lại sau nhé');
    } finally { playing = false; }
  }

  // ---------- Hiệu ứng ----------
  const fx = []; // { o, t0, dur, step }
  function burst(at, big = 1) {
    const g = new THREE.Group(); g.position.set(at.x, at.y ?? 0.4, at.z); scene.add(g);
    const h = glow(PURPLE, 0.9); h.scale.setScalar(0.6); g.add(h);
    const lm = new THREE.LineBasicMaterial({ color: '#ddd6fe', transparent: true, blending: THREE.AdditiveBlending });
    const pts = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0), new THREE.Vector3(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0)); }
    const rays = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lm); g.add(rays);
    fx.push({ o: g, t0: performance.now(), dur: 1200, step: (k) => { h.scale.setScalar(0.6 + 1.8 * big * Math.sin(Math.min(1, k * 1.6) * Math.PI / 2) * (1 - 0.5 * k)); h.material.opacity = 0.9 * (1 - k); rays.scale.setScalar(1 + 3 * big * Math.min(1, k / 0.5)); lm.opacity = Math.max(0, 1 - k / 0.5); rays.quaternion.copy(camera.quaternion); } });
  }

  function fire() { // hạt lửa nhỏ bay lên tổ 1 s
    const g = new THREE.Group(); g.position.copy(EGG_AT); scene.add(g); const ps = [];
    for (let i = 0; i < 8; i++) { const sp = glow(i % 2 ? '#fb923c' : '#fde047', 0.9); sp.scale.setScalar(0.12); sp.position.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5); g.add(sp); ps.push(sp); }
    fx.push({ o: g, t0: performance.now(), dur: 1000, step: (k) => { for (const [i, sp] of ps.entries()) { sp.position.y = k * (0.6 + (i % 3) * 0.2); sp.material.opacity = 0.9 * (1 - k); } } });
  }
  function hearts() {
    const g = new THREE.Group(); g.position.copy(EGG_AT).setY(EGG_AT.y + 0.4); scene.add(g); const ps = [];
    for (let i = 0; i < 6; i++) { const sp = glow(i % 2 ? '#f472b6' : '#c084fc', 0.9); sp.scale.setScalar(0.16); sp.position.set((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6); g.add(sp); ps.push(sp); }
    fx.push({ o: g, t0: performance.now(), dur: 1200, step: (k) => { for (const [i, sp] of ps.entries()) { sp.position.y = k * (0.5 + (i % 3) * 0.25); sp.material.opacity = 0.9 * (1 - k); } } });
  }
  // Nở tại hang: trứng nứt 3 nhịp (0 / 0,6 / 1,2 s, mạnh dần), 1,8 s ánh tím bung 3×, Píp bay vọt ra.
  let hatching = null;
  function startHatch() {
    if (hatching) return; S.hatchShown = true; egg.position.copy(EGG_AT); egg.scale.setScalar(1);
    hatching = { t0: performance.now() };
    const n = S.egg?.warmTotal || 0; toast(`🦇 Píp đã nở! Chủ: ${host.me()?.def.name || 'bạn'}${n ? ` · ${n} người đã sưởi` : ''}`);
  }

  // ---------- Vòng cập nhật ----------
  const v = new THREE.Vector3(), tmp = new THREE.Vector3();
  let near = null, t = 0, ataT = 0, pre = false;
  function update(dt) {
    t += dt; const e = S.egg, meM = host.me(), T = now();
    // Trứng ngoài bản đồ
    const wild = !!e && e.state === 'wild' && T >= (e.appearAt || 0);
    if (wild) { const p = spotOf(e); if (egg.parent !== scene) scene.add(egg); egg.position.set(p.x, 0, p.z); egg.scale.setScalar(1.5); } // thiết kế: to 1,5× (≈ 0,75 m)
    const soon = !!e && (e.state === 'soon' || (e.state === 'wild' && !wild));
    if (soon) pre = true; else if (wild && pre) { pre = false; toast(`🥚 Trứng lạ vừa rơi! Nghe đâu gần khu ${areaName(spotOf(e))}… 🏃`); } // chỉ người đang online lúc trứng rơi
    const inNest = !!e && (e.state === 'nest' || e.state === 'incubating');
    if (inNest && !hatching) { if (egg.parent !== scene) scene.add(egg); egg.scale.setScalar(1);
      const f = flying ? Math.min(1, (performance.now() - flying.t0) / 1600) : 1; // trứng bay về tổ (vòng cung) sau khi nhận
      if (f < 1) { egg.position.lerpVectors(flying.from, EGG_AT, f); egg.position.y += Math.sin(f * Math.PI) * 3; } else { flying = null; egg.position.copy(EGG_AT); } }
    egg.visible = wild || inNest || !!hatching; ring.visible = wild;
    if (wild && !hatching) { egg.userData.halo.scale.setScalar(2.2); ring.material.opacity = WEAK ? 0.6 : 0.45 + 0.3 * Math.sin(t * 2.2); } // thiết kế: trứng ngoài bản đồ to như đống 3 người, sáng từ xa
    else egg.userData.halo.scale.setScalar(1.4);
    if (egg.visible && !hatching) { // ngoài bản đồ: rung nhẹ mỗi 4 s; trong hang lúc ấp: lúc lắc quanh đáy, nhanh + mạnh dần theo % ấp (máy yếu / giảm chuyển động: tĩnh)
      const k = e?.state === 'incubating' ? pct(e) : -1, sh = egg.userData.shell;
      const hard = performance.now() < shakeUntil; // 🎲 vừa chơi: gõ vỏ, lắc mạnh 3 s
      if (k >= 0) { egg.userData.ph = (egg.userData.ph || 0) + dt * Math.PI * 2 / (hard ? 0.35 : 3 - 2 * k); sh.rotation.z = STILL && !hard ? 0 : Math.sin(egg.userData.ph) * (hard ? 0.35 : 0.08 + 0.17 * k); }
      else sh.rotation.z = !STILL && (t % 4) < 0.6 ? Math.sin((t % 4) * 30) * 0.12 : 0; egg.userData.halo.material.opacity = (WEAK ? 0.6 : 0.5 + 0.2 * Math.sin(t * 2.6)) * (wild ? 1.4 : 1); }
    hangHalo.visible = inNest || !!S.bipPet || (e?.state === 'hatched');
    if (hangHalo.visible) { const hot = e?.state === 'incubating' && pct(e) > 0.75 ? 0.2 : 0; hangHalo.material.opacity = (WEAK ? 0.45 : 0.4 + 0.15 * Math.sin((t / 2.4) * Math.PI * 2)) + hot; hangHalo.scale.setScalar(1.7 + hot * 2); }
    hang.visible = !!e && e.state !== 'gone' || !!S.bipPet;
    chip.hidden = (!wild && !soon) || !!annCard || !!flexEl; // thẻ báo giờ đang mở thì ẩn chip (khỏi chồng chữ), đóng thẻ thì chip hiện bản thu gọn
    if (wild) chip.textContent = `🥚 Trứng lạ đang nằm đâu đó gần khu ${areaName(spot)}…`;
    else if (soon && e.announce && !annCard) { const a = String(e.announce).replace(/[^0-9:]/g, ''), n = annLeft(a); chip.textContent = `🥚 Píp rơi lúc ${a} · ${n > 1 ? `còn ~${n}'` : 'sắp rơi…'}`; } // sau 16:40: chip thu gọn của thẻ báo giờ
    else if (soon) { const at = e.win?.[0] ?? e.appearAt ?? T; chip.textContent = vnD(at) === vnD(T) ? `🥚 Trứng Píp rơi đúng ${EGG_TIME} hôm nay · đâu đó 👀` : `🥚 Nghe đồn ${['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'][new Date(at + 7 * 36e5).getUTCDay()]} có trứng lạ…`; }

    // Bảng tên hang (+ "Ấp · còn N phút" của mình)
    if (t - ataT > 1) { ataT = t;
      if (soon && vnD(e.win?.[0] ?? e.appearAt ?? T) === vnD(T)) { // báo trước trong ngày trứng rơi (không lộ chỗ)
        const ul = document.querySelector('.hw-sub'); // (1) dòng trong bảng chào mừng Halloween nếu đang mở
        if (ul && !ul.querySelector('.bip-li')) { const li = document.createElement('li'); li.className = 'bip-li'; li.innerHTML = '<i>🥚</i><span></span>'; li.lastChild.textContent = `Đúng ${EGG_TIME} chiều nay có một quả trứng lạ rơi đâu đó trong văn phòng. Ai nhặt được trước thì nuôi 🦇 Píp · pet duy nhất mùa này.`; ul.appendChild(li); }
        const key = `bip-noti:${vnD(T)}`; // (2) nhắc một lần mỗi người, sau 13:00 giờ VN, trước appearAt
        if (new Date(T + 7 * 36e5).getUTCHours() >= NOTI_FROM_H && T < (e.win?.[1] ?? e.appearAt ?? 0)) { let seen = true; try { seen = !!localStorage.getItem(key); if (!seen) localStorage.setItem(key, '1'); } catch { /* */ } if (!seen && !viewing) remind(); }
      }
      const rest = left((e?.hatchAt || T) - T), owner = S.bipPet ? (S.bipPet.mine ? 'bạn' : S.bipPet.ownerName) : e?.holder;
      if (e?.state === 'incubating') tagEl.textContent = `🥚 Đang ấp · còn ${rest}${e.plays != null ? ` · 🎲 ${e.plays} lần chơi` : ''} · 🔥 ${e.warmTotal || 0} lượt sưởi · ${S.mineEgg ? 'của bạn' : owner || ''}`;
      else if (e?.state === 'nest') tagEl.textContent = '🥚 Trứng chờ chủ';
      else if (S.bipPet || e?.state === 'hatched') { tagEl.textContent = ''; const b = document.createElement('b'); b.textContent = S.bipPet?.name || 'Píp'; tagEl.append('🦇 ', b, ` · ${owner || ''}`); }
      else tagEl.textContent = '🥚 Chờ trứng mùa…';
      if (S.mineEgg && e?.state === 'incubating') { chip.hidden = false; chip.textContent = `🥚 Píp · còn ${rest} · ${e.warmTotal || 0} lượt sưởi`; }
      const k = e?.state === 'incubating' ? Math.round(pct(e) * 100) / 100 : -1; prog.visible = k >= 0;
      if (k >= 0 && k !== progK) { progK = k; prog.geometry.dispose(); prog.geometry = new THREE.RingGeometry(0.6, 0.66, 40, 1, Math.PI / 2, -Math.PI * 2 * Math.max(0.01, k)); progM.opacity = 0.3 + 0.6 * k; }
      if (S.mineEgg && e?.state === 'incubating' && T >= (e.hatchAt || Infinity) && !S.hatchShown) startHatch();
    }

    // Khoảnh khắc nở
    if (hatching) {
      const k = (performance.now() - hatching.t0) / 1000, sh = egg.userData.shell;
      const beat = [0, 0.6, 1.2].findIndex((b) => k >= b && k < b + 0.35);
      sh.rotation.z = beat >= 0 ? Math.sin((k - [0, 0.6, 1.2][beat]) * 40) * 0.1 * (beat + 1) : 0;
      egg.userData.mat.emissiveIntensity = 0.9 + (beat >= 0 ? 0.5 * (beat + 1) : 0);
      if (k >= 1.8 && !hatching.popped) { hatching.popped = true; egg.visible = false; burst({ x: EGG_AT.x, y: EGG_AT.y + 0.3, z: EGG_AT.z }, 1.6); if (S.egg) S.egg = { ...S.egg, state: 'hatched' }; hatching.fly = makeBip(); hatching.fly.position.copy(EGG_AT).setY(EGG_AT.y + 0.3); scene.add(hatching.fly); }
      if (hatching.fly) { const f = hatching.fly; f.position.y += dt * 1.2; f.position.x += dt * 0.8; animBip(f, t, dt, true, camera); }
      if (k > 3.2) { if (hatching.fly) { const mm = host.me(); if (mm) { const b = { obj: hatching.fly, pos: hatching.fly.position.clone() }; bips.set(mm.def.name, b); } } egg.userData.mat.emissiveIntensity = 0.9; egg.userData.shell.rotation.z = 0; hatching = null; fetchEgg(true); }
    }

    // Píp theo chủ
    const own = owners(), alive = new Set();
    if (DEMO && meM && S.egg?.state === 'hatched' && !own.includes(meM)) own.unshift(meM);
    for (const m of own) {
      if (!ownerOut(m)) continue;
      const key = m.def.name; alive.add(key); let b = bips.get(key);
      if (!b) { const o = makeBip(); scene.add(o); b = { obj: o, pos: m.ch.root.position.clone().setY(1.8) }; o.position.copy(b.pos); bips.set(key, b);
        const hb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 4), new THREE.MeshBasicMaterial({ visible: false })); o.add(hb); b.hit = hb; // vuốt nhanh ngoài văn phòng
        hb.userData.title = () => (key === myKey() ? `🦇 ${S.bipPet?.name || 'Píp'} · chơi ở Vườn ›` : `🦇 Píp của ${key} · vuốt`); hb.userData.action = () => strokeOut(o, key); host.actionHits.push(hb); }
      if (m !== meM) { const ra = m.remoteAct || null; if (ra !== b.lastAct) { b.lastAct = ra; const rc = ra && remoteCheer(ra); if (rc && !STILL) bipPlay(b.obj, rc); } } // máy khác: suy từ act trạm đã có
      const r = m.ch.root, base = host.baseY ? host.baseY(r.position.x, r.position.z) : 0, head = base + (m.ch.headTop || 1.7) + 0.15, ry = r.rotation.y; // base: độ cao mặt đi dưới chân chủ (Đảo Đền / cầu / thang) để Píp bay theo lên đảo
      const gm = gymOn && m === meM, T2 = performance.now();
      if (gm && T2 < loopUntil) { const a = t * 3.4; v.set(r.position.x + Math.cos(a) * 0.7, head + 0.3, r.position.z + Math.sin(a) * 0.7); } // đạt lượt: bay vòng quanh đầu
      else if (gm) { const az = Math.atan2(camera.position.x - r.position.x, camera.position.z - r.position.z); v.set(r.position.x + Math.cos(az) * 0.9, head + (T2 < patUntil ? -0.2 : 0.15), r.position.z - Math.sin(az) * 0.9); } // trong trạm gym: đậu bên PHẢI nhân vật theo hướng camera cận cảnh (HUD bên trái), không đè mặt / thân ở mọi trạm (máy chạy / xe đạp bị che); fail: hạ thấp ngang vai
      else if (m.sitting) { const a = t * 0.9; v.set(r.position.x + Math.cos(a) * 0.8, head + 0.25 + Math.sin(t * 1.7) * 0.1, r.position.z + Math.sin(a) * 0.8); }
      else v.set(r.position.x - Math.sin(ry) * 0.7 + Math.cos(ry) * 0.35, head, r.position.z - Math.cos(ry) * 0.7 - Math.sin(ry) * 0.35);
      tmp.copy(b.pos); b.pos.lerp(v, 1 - Math.exp(-3.5 * dt)); b.obj.position.copy(b.pos);
      const sp = tmp.distanceTo(b.pos) / Math.max(dt, 1e-3);
      if (sp > 0.2) b.obj.rotation.y = Math.atan2(b.pos.x - tmp.x, b.pos.z - tmp.z); else b.obj.rotation.y += (Math.atan2(r.position.x - b.pos.x, r.position.z - b.pos.z) - b.obj.rotation.y) * Math.min(1, dt * 2);
      setBipAura(b.obj, auraOf(m)); animBip(b.obj, t, dt, sp > 0.6, camera); setBipHat(b.obj, hatOf(m));
    }
    globalThis.__bipMine = bips.has(myKey()); globalThis.__bipStill = STILL; // gym/pip2d.js: chỉ vẽ Píp 2D khi Píp đang theo mình
    for (const [k, b] of bips) if (!alive.has(k)) { if (b.hit) { const i = host.actionHits.indexOf(b.hit); if (i >= 0) host.actionHits.splice(i, 1); } scene.remove(b.obj); bips.delete(k); }
    // Píp quanh hang: đã nở nhưng chủ đang ở vườn / ngoại tuyến
    const showNest = !hatching && (S.bipPet || e?.state === 'hatched') && !bips.size;
    if (showNest && !nestBip) { nestBip = makeBip(); scene.add(nestBip); const hitB = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 4), new THREE.MeshBasicMaterial({ visible: false })); nestBip.add(hitB); hitB.userData.title = () => `🦇 ${S.bipPet?.name || 'Píp'} · bấm để chơi cùng`; hitB.userData.action = () => (S.bipPet?.id ? enterPlay() : openCard()); host.actionHits.push(hitB); nestBip.userData.hit = hitB; }
    if (nestBip) { nestBip.visible = !!showNest; nestBip.userData.hit.visible = !!showNest; setBipAura(nestBip, bipTier(S.bipPet?.look?.wear));
      if (showNest && ad.pin) { tmp.set(ad.pin.x, 0.6, ad.pin.z); nestBip.position.lerp(tmp, 1 - Math.exp(-4 * dt)); nestBip.rotation.y = ad.pin.yaw - 1.25 - 0.3; ad.pos.set(nestBip.position.x, 0, nestBip.position.z); animBip(nestBip, t, dt, false, camera); } // màn Đồng hành / sà hồ giữ chỗ
      else if (showNest) { const a = t * 0.6; nestBip.position.set(HANG.x + 1.2 + Math.cos(a) * 1.0, HANG.y - 0.2 + Math.sin(t * 1.3) * 0.25, HANG.z + Math.sin(a) * 1.6); nestBip.rotation.y = a + Math.PI; ad.pos.set(nestBip.position.x, 0, nestBip.position.z); animBip(nestBip, t, dt, false, camera); }
      nestBip.userData.auraFocus = !!ad.pin; setBipHat(nestBip, S.bipPet?.look?.wear?.head); }
    if (hangFx) { const on = !!showNest && !ad.pin && !!nestBip && nestBip.userData.tier >= PIP_PARTS.hang; hangFx.g.visible = on; // ⑥ Píp đậu hang (aura từ ④ Huyền ảo): đế tím + gợn mỗi 2,8 s + cột sương từ đất lên Píp (màn Đồng hành: ẩn)
      if (on) { const p = nestBip.position, u = (t % PIP_AURA.ripple) / PIP_AURA.ripple; hangFx.g.position.set(p.x, 0, p.z); hangFx.rip.scale.setScalar(1 + 1.4 * u); hangFx.rip.material.opacity = 0.75 * (1 - u); hangFx.beam.scale.y = Math.max(0.3, p.y - 0.15); } }

    // Gần trứng: nhãn Space
    near = null;
    if (meM && !claiming) { const p = meM.ch.root.position;
      if (wild && Math.hypot(p.x - spot.x, p.z - spot.z) < NEAR_M) near = 'wild';
      else if (e?.state === 'nest' && Math.hypot(p.x - HANG.x, p.z - HANG.z) < NEST_NEAR_M) near = 'nest';
      else if (e?.state === 'incubating' && Math.hypot(p.x - HANG.x, p.z - HANG.z) < NEST_NEAR_M) near = 'warm'; }
    warmBtn.hidden = near !== 'warm' || host.busy();
    { const p = meM?.ch.root.position, under = !!p && Math.hypot(p.x - HANG.x, p.z - HANG.z) < 1.6; // đứng ngay dưới hang: bảng tên + nút mờ 50 %
      const op = under ? '0.5' : ''; tagEl.style.opacity = op; warmBtn.style.opacity = op; playBtn.style.opacity = op; }
    if (!warmBtn.hidden) { tmp.set(HANG.x, HANG.y + 1.35, HANG.z).project(camera); warmBtn.style.left = `${(tmp.x * 0.5 + 0.5) * innerWidth}px`; warmBtn.style.top = `${(-tmp.y * 0.5 + 0.5) * innerHeight}px`;
      const key = `${!!e.warmedToday}|${e.warmToday || 0}`; if (warmBtn.dataset.k !== key) { warmBtn.dataset.k = key; warmBtn.classList.toggle('done', !!e.warmedToday);
        warmBtn.innerHTML = e.warmedToday ? '✓ Bạn đã hỗ trợ hôm nay' : '🔥 Hỗ trợ ấp · −20 phút <kbd>Space</kbd>'; if (e.warmToday) { const sm = document.createElement('small'); sm.textContent = `🔥 ${e.warmToday} người đã sưởi hôm nay`; warmBtn.appendChild(sm); } } }
    playBtn.hidden = warmBtn.hidden || !S.mineEgg;
    if (!playBtn.hidden) { const wait = (e.playNext || 0) > T; playBtn.style.left = warmBtn.style.left; playBtn.style.top = `${parseFloat(warmBtn.style.top) + (e.warmToday ? 66 : 48)}px`; playBtn.classList.toggle('done', wait);
      const txt = wait ? `⏳ Chơi lại sau ${left(e.playNext - T)}` : '🎲 Chơi với trứng · −1 giờ'; if (playBtn.textContent !== txt) playBtn.textContent = txt; }
    if (near === 'warm') near = S.mineEgg && !((e.playNext || 0) > T) ? 'play' : e.warmedToday ? null : 'warm';
    prompt.hidden = !near || near === 'warm' || near === 'play' || host.busy();
    if (!prompt.hidden) { const at = near === 'wild' ? tmp.set(spot.x, 0.85, spot.z) : tmp.set(HANG.x, HANG.y + 1.0, HANG.z); at.project(camera); prompt.style.left = `${(at.x * 0.5 + 0.5) * innerWidth}px`; prompt.style.top = `${(-at.y * 0.5 + 0.5) * innerHeight}px`; }

    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i], k = (performance.now() - f.t0) / f.dur; if (k >= 1) { scene.remove(f.o); fx.splice(i, 1); } else f.step(k); }
  }
  addEventListener('keydown', (ev) => {
    if (ev.key !== ' ' || !near || viewing || ev.repeat || /input|textarea|select/i.test(ev.target?.tagName || '') || ev.target?.isContentEditable || host.busy()) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); if (near === 'warm') warm(); else if (near === 'play') playEgg(); else claim(near);
  }, true);

  if (DEMO) { const q = new URLSearchParams(location.search).get('bipdemo'); S.egg = q === 'nest' ? { state: 'nest' } : q === 'ap' ? { state: 'incubating', holder: 'Lan', claimedAt: now() - 20 * 3_600_000, hatchAt: now() + 28 * 3_600_000, warmToday: 3, warmTotal: 7, warmers: ['Lan', 'Minh', 'Hà'] } : q === 'hatched' ? { state: 'hatched', holder: myName, mine: true } : { state: 'wild', appearAt: q === 'soon' ? now() + 20_000 : 0, seed: 20261030 }; S.mineEgg = !!S.egg.mine; if (q === 'hatched') S.bipPet = { id: 'demo', name: 'Píp', mine: true, plot: NEST, level: 1, no: 80, sach: 60, vui: 50, play: { snack: 0, vui: 0 }, drink: 0, graze: 0, look: { wear: { head: new URLSearchParams(location.search).get('hat') || undefined, aura: new URLSearchParams(location.search).get('aura') || undefined } } }; } // &hat=hw:witch: thử Píp đội nón; &aura=au:ruc: thử bậc aura // demo: đủ chỉ số cho màn Đồng hành
  else fetchEgg();
  if (DEMO) window.__bip = { S, egg, HANG, startHatch, host, camera, enterPlay, react, cheer, ad, get nest() { return nestBip; }, get bips() { return bips; }, get spot() { return spot; } }; // soi local (QA: enterPlay mở Đồng hành Píp)
  office = { feed, update };
  return office;
}

/** Garden.js gọi mỗi lần áp dữ liệu vườn: đẩy egg / Píp vào phần văn phòng, và diễn chia tay pet cũ (nếu có) khi mình đang ở vườn. */
export function feed(d) { office?.feed(d); }

// Chia tay pet cũ (Píp thay pet thường): Worker trả pet cũ trong /garden.pets với leaving: true, leaveAt → mọi máy đang ở vườn diễn
// một lần: đi qua đi lại 3 lượt 1,5 m trước cửa chuồng (60 % tốc, đầu cúi), cuối lượt dừng 1 s ngoái nhìn; bong bóng 3 câu / 2,5 s (2 câu theo seed + câu cuối);
// chủ ở vườn thì vòng qua chân chủ; rồi đi về phía cổng, mờ 1,5 s, để lại 💧. ≈ 15 s. Máy yếu: 1 lượt + 2 câu.
const HAPPY = { cat: 'Biết ngay mà! 🥰', dog: 'Gâu! Thương quá!', goose: 'Honk!', pig: 'Ột ột!', snake: 'Xì~' };
const BYE = {
  cat: ['Hừ… đổi tôi lấy con dơi à?', 'Thôi được, tôi vốn không cần ai.', 'Nhớ cho nó ăn đúng giờ, không như tôi…', 'Meo. Tạm biệt {chủ}. Tôi đi đây, đừng khóc.'],
  dog: ['Ơ… mình không ngoan hả {chủ}?', 'Gâu! Mình vẫn thương {chủ} nhất!', 'Dơi mà biết nhặt bóng không đó?', 'Thôi, mình đi. Gặp lại ở Góc Vinh Danh nha! 🐾'],
  goose: ['QUÁC?! Đuổi tôi?!', 'Tôi đã gác cổng vườn này bao ngày!', 'Con dơi đó mà hư, tôi quay lại mổ nó.', 'Honk… tạm biệt {chủ}. Giữ ao sạch nhé.'],
  pig: ['Ột… hết cơm ngon rồi sao?', 'Bùn chỗ này tôi lăn quen rồi mà…', 'Nhớ để dành cho tôi một củ bắp.', 'Ột ột… đi đây. {chủ} mập mạp khoẻ mạnh nha.'],
  snake: ['Xì… ta đã nghi từ lâu.', 'Dơi bay được, ta trườn được, hơn gì nhau?', 'Nhớ sưởi đèn cho nó, nó cũng máu lạnh đấy.', 'Xììì… tạm biệt {chủ}. Ta lột da lần nữa rồi đi.'],
};
const byeSeen = new Set();
function byeLines(pd, owner) { // seed chọn 2 trong 3 câu đầu (máy yếu 1) + câu 4 luôn cuối; {chủ} = tên ngắn của chủ
  const rnd = mulberry([...String(pd.id)].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)), all = (BYE[pd.species] || BYE.cat).map((x) => x.replaceAll('{chủ}', owner || 'chủ')), pick = [0, 1, 2].sort(() => rnd() - 0.5);
  return WEAK ? [all[pick[0]], all[3]] : [all[pick[0]], all[pick[1]], all[3]];
}
/** g: { root, make(breed) → { root } | null, petPos(n), plotYaw(n), gate: {x,z}, inside(), me() → Vector3 | null }; pd: pet leaving. */
export function farewell(g, pd) {
  const key = `bip-bye:${pd.id}`;
  if (byeSeen.has(key) || !g.inside() || (pd.leaveAt && Date.now() - pd.leaveAt > 10 * 60_000)) return;
  try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* */ }
  const pet = g.make(pd.breed); if (!pet) return; byeSeen.add(key);
  const lines = byeLines(pd, String(pd.ownerName || '').split(' ').slice(-1)[0]), PASSES = WEAK ? 1 : 3;
  const home = g.petPos(pd.plot), yaw = g.plotYaw(pd.plot), ax = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const base = home.clone().addScaledVector(fwd, 0.6), o = pet.root; o.rotation.order = 'YXZ'; o.position.copy(base); g.root.add(o);
  const bub = document.createElement('div'); bub.className = 'bip-bub'; const lab = new CSS2DObject(bub); lab.position.set(0, 1.0, 0); o.add(lab);
  // vật liệu pet-cat dùng chung: không đổi opacity, mờ dần = thu nhỏ
  const SPD = 0.6, LEG = 1.5 / SPD, PASS = LEG + 1, tWalk = PASSES * PASS, mine = !!pd.mine && g.me();
  const tCirc = mine ? 3 : 0, tOut = tWalk + tCirc, END = tOut + 2.5, t0 = performance.now(), gate = new THREE.Vector3(g.gate.x, 0, g.gate.z);
  let lastY = yaw;
  (function step() {
    const k = (performance.now() - t0) / 1000;
    bub.textContent = lines[Math.min(lines.length - 1, Math.floor(k / 2.5))];
    if (k < tWalk) { // đi qua đi lại, cuối lượt dừng 1 s ngoái nhìn
      const n = Math.floor(k / PASS), u = k - n * PASS, dir = n % 2 ? -1 : 1, s = Math.min(1, u / LEG);
      o.position.copy(base).addScaledVector(ax, dir * (s - 0.5) * 1.5);
      lastY = u < LEG ? Math.atan2(ax.x * dir, ax.z * dir) : Math.atan2(fwd.x, fwd.z);
      o.position.y = u < LEG ? Math.abs(Math.sin(u * 6)) * 0.03 : 0;
    } else if (k < tOut) { // vòng qua chân chủ
      const p = g.me(), a = ((k - tWalk) / tCirc) * Math.PI * 2;
      if (p) { const tg = new THREE.Vector3(p.x + Math.cos(a) * 0.7, 0, p.z + Math.sin(a) * 0.7); o.position.lerp(tg, 0.08); lastY = Math.atan2(tg.x - o.position.x, tg.z - o.position.z); }
    } else { // đi về phía cổng, mờ dần, để lại 💧
      const u = Math.min(1, (k - tOut) / 1.5); o.position.lerp(gate, 0.006); lastY = Math.atan2(gate.x - o.position.x, gate.z - o.position.z);
      o.scale.setScalar(Math.max(0.02, 1 - u)); bub.style.opacity = String(1 - u);
      if (u >= 1 && !o.userData.drop) { o.userData.drop = 1; const d = document.createElement('div'); d.textContent = '💧'; d.style.fontSize = '22px'; const dl = new CSS2DObject(d); dl.position.copy(o.position).setY(0.4); g.root.add(dl); setTimeout(() => { g.root.remove(dl); d.remove(); }, 2000); g.root.remove(o); bub.remove(); }
    }
    o.rotation.set(0.18, lastY, 0); // đầu cúi
    if (k < END && !o.userData.drop) requestAnimationFrame(step);
  })();
}
