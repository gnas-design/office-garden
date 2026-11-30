// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🚪 Cánh cửa thần kỳ = PHÒNG THAY ĐỒ (chủ sản phẩm 29–30/10): cửa hồng đứng một mình GIỮA sàn khu bàn làm việc (chỗ chậu cây nhỏ cũ)
// ở lại suốt (không phải đồ mùa). Bấm cửa / Space trong 1,5 m → chạy tới, cửa mở, bước qua, màn hồng → route #/thay-do (trang riêng; văn phòng ngừng vẽ).
// Trang (src/thay-do.js, chunk lười) gộp 👤 Nhân vật (Tuỳ chỉnh cũ) + 🎄 Cửa hàng Noel (chỉ trong mùa, src/season/xmas-shop.js) + 🎒 Kho đồ (chỉ khi còn đồ Halloween đã mua; cửa hàng Halloween gỡ 02/11/2026); nút 👤 Nhân vật thanh dưới mở thẳng trang (openRoom, không chạy tới cửa).
// Đồng bộ: KHÔNG thêm gì. Đang ở trang thì nhân vật đứng yên (người khác thấy đứng đó, 0 tin); rời trang thì trang lưu xong avatar (1 lần) rồi mới về,
// người khác đọc lại nhân vật theo đường sẵn có (~2 s). Chunk nạp lười ~1 s sau khi app yên; JS tải ngay chỉ thêm dòng gọi.
import * as THREE from 'three';
import { kit, sfx } from './sfx.js';
import { xmSeason, xmPhase, xmLiked } from './season/xm-time.js';

export const ROUTE = '#/thay-do';
const C = { frame: '#f472b6', leaf: '#f9a8d4', panel: '#ec4899', knob: '#fbbf24', base: '#be185d', sign: '#4c1d95' }; // mockup thiết kế canh-cua-than-ky.png
const W = 1.0, H = 2.1, FT = 0.1, OPEN_ANG = -1.66, NEAR_M = 1.5, FRONT_M = 0.7, YAW = 0.35; // 20°
const REDUCED = matchMedia?.('(prefers-reduced-motion: reduce)').matches || (navigator.hardwareConcurrency || 8) <= 4;
const CSS = `.dr-pill{position:fixed;z-index:5;transform:translate(-50%,-100%);pointer-events:none;padding:4px 10px;border-radius:999px;background:rgba(76,29,149,.92);border:1px solid #f472b6;color:#fdf2f8;font:700 12px Inter,system-ui,sans-serif;white-space:nowrap}
.dr-flash{position:fixed;inset:0;z-index:100002;background:#fbcfe8;pointer-events:none;opacity:0;transition:opacity .35s}`;

function beep(kind) { // cạch (mở / đóng) + vút 2 nốt (bước qua); theo nút tiếng chung
  if (!sfx.on || !kit.audio()) return;
  if (kind === 'click') kit.note(180, { dur: 0.06, type: 'square', vol: 0.25 });
  else { kit.note(520, { dur: 0.12, type: 'sine', vol: 0.3, to: 880 }); kit.note(880, { at: 0.1, dur: 0.16, type: 'sine', vol: 0.25, to: 1320 }); }
}

function buildDoor() {
  const root = new THREE.Group();
  const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const mFrame = lam(C.frame), mLeaf = lam(C.leaf, { emissive: '#000000' }), mPanel = lam(C.panel), mKnob = lam(C.knob, { emissive: '#7c4a03' });
  const box = (w, h, d, m, x, y, z, p = root) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o; };
  box(1.2, 0.04, 0.25, lam(C.base), 0, 0.02, 0); // đế
  for (const s of [-1, 1]) box(FT, H + FT, FT * 1.4, mFrame, s * (W / 2 + FT / 2), (H + FT) / 2, 0);
  box(W + FT * 2, FT, FT * 1.4, mFrame, 0, H + FT / 2, 0);
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: '#f9a8d4', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  portal.position.set(0, H / 2, -0.01); root.add(portal);
  const rays = new THREE.Group(); rays.visible = false; root.add(rays);
  for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1.6), new THREE.MeshBasicMaterial({ color: '#fdf2f8', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); r.position.set(0, H / 2, 0.02); r.rotation.z = (i / 6) * Math.PI; rays.add(r); }
  const pivot = new THREE.Group(); pivot.position.set(-W / 2, 0, 0.01); root.add(pivot); // bản lề trái
  box(W - 0.02, H - 0.02, 0.06, mLeaf, W / 2, H / 2, 0, pivot);
  for (const z of [0.032, -0.032]) for (const y of [H * 0.3, H * 0.7]) box(W * 0.7, H * 0.28, 0.01, mPanel, W / 2, y, z, pivot); // panel lõm hai mặt
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), mKnob); knob.position.set(W - 0.14, H * 0.47, 0.07); pivot.add(knob);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 32), new THREE.MeshBasicMaterial({ color: C.frame, transparent: true, opacity: 0.4, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.03, 0.75); root.add(ring);
  // biển trên đầu (sprite canvas)
  const cv = Object.assign(document.createElement('canvas'), { width: 512, height: 96 }), g2 = cv.getContext('2d');
  g2.fillStyle = C.sign; g2.beginPath(); g2.roundRect(4, 4, 504, 88, 40); g2.fill(); g2.strokeStyle = C.frame; g2.lineWidth = 6; g2.stroke();
  const xm = xmSeason(); // mùa Noel (14/11–31/12): biển đổi chữ, cửa vẫn là Phòng thay đồ; trước 14/11: "mở 14/11"
  g2.fillStyle = '#fdf2f8'; g2.font = `700 ${xm || xmPhase() === 'teaser' ? 31 : 40}px Inter, system-ui, sans-serif`; g2.textAlign = 'center'; g2.textBaseline = 'middle';
  g2.fillText(xm ? '🎄 Cửa hàng Noel · Thay đồ' : xmPhase() === 'teaser' ? '🎄 Noel · mở 14/11' : '👗 Phòng thay đồ', 256, 50);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false })); sign.scale.set(1.6, 0.3, 1); sign.position.set(0, H + 0.42, 0); root.add(sign);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, H + 0.3, 0.6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, H / 2, 0.15); root.add(hit);
  return { root, pivot, portal, rays, ring, hit, mLeaf, mats: { frame: mFrame, leaf: mLeaf, panel: mPanel, knob: mKnob } };
}

export function mountDoor({ scene, camera, floor, nav, actionHits, me, busy, focusOn, sendPos, pos, room: roomOpts }) { // roomOpts: { def, role, getAvatar, save, apply, shop } cho thay-do.js
  if (!document.getElementById('css-door')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'css-door', textContent: CSS }));
  const x = pos ? pos.x : (floor.x0 + floor.x1) / 2, z = pos ? pos.z : (floor.z0 + floor.z1) / 2; // giữa sàn khu bàn làm việc, đúng chỗ chậu cây nhỏ bị bỏ (main.js layout.door)
  const d = buildDoor();
  d.root.position.set(x, 0, z); d.root.rotation.y = YAW; scene.add(d.root); d.root.updateMatrixWorld(true);
  nav.block(x - 0.65, x + 0.65, z - 0.2, z + 0.2); nav.finalize(); // A* đi vòng; khung chặn đi xuyên
  const at = (dz) => { const v = d.root.localToWorld(new THREE.Vector3(0, 0, dz)); return { x: v.x, z: v.z, rot: YAW + Math.PI }; };
  const front = at(FRONT_M), inside = at(0.1);
  const pill = Object.assign(document.createElement('div'), { className: 'dr-pill', hidden: true }); document.body.appendChild(pill);
  const flash = Object.assign(document.createElement('div'), { className: 'dr-flash' }); document.body.appendChild(flash);
  let page = null, opening = false, viaDoor = false, busyAnim = false, near = false, hovered = false; // page = trang đang mở (thay-do.js openRoom)

  const tween = (ms, fn) => new Promise((res) => { const t0 = performance.now(); const step = (now) => { const u = Math.min(1, (now - t0) / ms); fn(1 - (1 - u) ** 3); if (u < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
  const flashOn = (on, ms) => new Promise((r) => { flash.style.transitionDuration = `${ms}ms`; flash.style.opacity = on ? '1' : '0'; setTimeout(r, ms); });
  const clearHash = () => { if (location.hash === ROUTE) history.replaceState(null, '', location.pathname + location.search); };

  const defTab = () => 'char';
  async function openPage(tab, door = false) {
    if (page || opening) return; opening = true;
    if (location.hash !== ROUTE) history.pushState({ room: 1 }, '', ROUTE);
    try {
      const m = await import('./thay-do.js');
      if (location.hash !== ROUTE) return; // Back trong lúc nạp chunk
      viaDoor = door;
      page = m.openRoom({ tab, ...roomOpts, onLeave: () => leave() });
      document.body.classList.add('route-on'); // main.js tick bỏ qua khung khi có lớp này: văn phòng ngừng vẽ
    } catch (e) { console.warn('[door] trang thay đồ', e); clearHash(); } finally { opening = false; }
  }
  let leaving = null;
  function leave() { // ← / Esc / Back: trang lưu xong (≤ 1,5 s, "Đang lưu…") mới về; lưu lỗi lần đầu thì ở lại báo lỗi
    if (leaving) return leaving;
    if (!page) { clearHash(); return Promise.resolve(); }
    leaving = (async () => {
      if (!(await page.close())) { if (location.hash !== ROUTE) history.pushState({ room: 1 }, '', ROUTE); return; }
      const fx = viaDoor && !REDUCED;
      if (fx) await flashOn(true, 300);
      page.remove(); page = null; document.body.classList.remove('route-on'); clearHash();
      if (viaDoor) { const m = me(); if (m) { m.ch.root.position.set(front.x, 0, front.z); m.ch.root.rotation.y = front.rot; m.autoTarget = null; } sendPos(); } // vào bằng nút 👤: nhân vật ở nguyên chỗ cũ
      if (fx) { await flashOn(false, 300); beep('click'); await tween(400, (e) => { d.pivot.rotation.y = OPEN_ANG + (api.rest - OPEN_ANG) * e; d.portal.material.opacity = 0.8 * (1 - e); }); d.rays.visible = false; }
    })().finally(() => { leaving = null; });
    return leaving;
  }
  async function enter() {
    if (busyAnim) return; busyAnim = true;
    try {
      if (!REDUCED) {
        beep('click');
        d.rays.visible = true;
        await tween(450, (e) => { d.pivot.rotation.y = api.rest + (OPEN_ANG - api.rest) * e; d.portal.material.opacity = 0.8 * e; });
        beep('whoosh');
        const m = me(), p0 = m.ch.root.position.clone();
        await tween(500, (e) => { m.ch.root.position.set(p0.x + (inside.x - p0.x) * e, 0, p0.z + (inside.z - p0.z) * e); });
        await flashOn(true, 350);
      }
      await openPage(defTab(), true);
      if (!REDUCED) await flashOn(false, 250);
    } finally { busyAnim = false; }
  }
  function go() {
    if (page || opening || busyAnim || busy()) return;
    me().autoTarget = { ...front, open: enter };
    focusOn(d.root.position, 2.0, true);
  }
  const xmTeaser = xmPhase() === 'teaser';
  d.hit.userData.title = xmSeason() ? '🚪 Cánh cửa thần kỳ · 🎄 Cửa hàng Noel · Thay đồ' : xmTeaser ? '🚪 Cánh cửa thần kỳ · 🎄 Noel mở 14/11 · Thay đồ' : '🚪 Cánh cửa thần kỳ · Phòng thay đồ';
  d.hit.userData.action = go;
  d.hit.userData.hover = (on) => { hovered = on; d.mLeaf.emissive.set(on ? '#831843' : '#000000'); };
  actionHits.push(d.hit);

  // Gần cửa ≤ 1,5 m: nhãn "Space / bấm để vào"; ring dưới chân nhấp 2 s. Vòng riêng nhẹ (1 phép đo khoảng cách), dừng khi đang ở trang.
  const v = new THREE.Vector3();
  (function loop(now) {
    requestAnimationFrame(loop);
    if (page) return;
    d.ring.material.opacity = 0.25 + 0.25 * (0.5 + 0.5 * Math.sin(now / 318));
    const m = me(); if (!m) return;
    const dist = Math.hypot(m.ch.root.position.x - front.x, m.ch.root.position.z - front.z);
    near = dist <= NEAR_M;
    // bình thường chỉ nhãn ngắn "🚪 Cửa thần kỳ" (như nhãn máy game); nhãn dài khi rê chuột hoặc đứng ≤ 1,5 m
    v.set(x, H + 0.75, z).project(camera);
    pill.hidden = v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05;
    if (!pill.hidden) {
      pill.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`; pill.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
      const t = near ? `${d.hit.userData.title} · Space / bấm để vào` : hovered ? d.hit.userData.title : '🚪 Cửa thần kỳ';
      if (pill.textContent !== t) pill.textContent = t;
    }
  })(0);
  addEventListener('keydown', (e) => {
    if (e.key !== ' ' || !near || page || e.repeat || /input|textarea|select/i.test(e.target?.tagName || '') || e.target?.isContentEditable || busy()) return;
    e.preventDefault(); e.stopImmediatePropagation(); go();
  }, true);
  addEventListener('popstate', () => { if (location.hash !== ROUTE && page) leave(); else if (location.hash === ROUTE && !page) openPage(defTab()); }); // Back / Forward (Esc do trang tự nghe)
  // 🔔 "Nhắc tôi khi mở" (teaser Noel): cờ localStorage 'xm-nhac' (chỉ máy này, 0 I/O). Lần mở app đầu tiên trong mùa: toast một lần rồi xoá cờ.
  try {
    const hearts = xmLiked().length; // 💖 "Muốn mua" (teaser v2): nhắc số bộ đang chờ, một lần
    if ((localStorage.getItem('xm-nhac') || (hearts && !localStorage.getItem('xm-thich-told'))) && xmSeason()) {
      localStorage.removeItem('xm-nhac'); if (hearts) localStorage.setItem('xm-thich-told', '1');
      const t = Object.assign(document.createElement('div'), { className: 'dr-pill', textContent: `🎄 Cửa hàng Noel mở rồi!${hearts ? ` Bạn có ${hearts} bộ 💖 đang chờ.` : ''} Rủ một người mua bộ đôi nhé 💞 ` }); // thiết kế 8e
      Object.assign(t.style, { position: 'fixed', left: '50%', top: '72px', transform: 'translateX(-50%)', zIndex: 60, pointerEvents: 'auto', padding: '8px 14px' });
      const b = Object.assign(document.createElement('button'), { textContent: 'Vào xem' });
      Object.assign(b.style, { marginLeft: '8px', padding: '2px 10px', borderRadius: '999px', border: '0', background: '#facc15', color: '#1a0b2e', font: '800 12px Inter,system-ui,sans-serif' });
      b.onclick = () => { t.remove(); go(); };
      t.appendChild(b); document.body.appendChild(t); setTimeout(() => t.remove(), 12000);
    }
  } catch { /* chế độ riêng tư */ }
  if (location.hash === ROUTE) openPage(defTab()); // F5 khi đang ở trang: về thì nhân vật ở chỗ lưu cuối
  // Móc cho lớp da theo mùa / sự kiện (Halloween 30/10–02/11 đã gỡ 02/11/2026; giữ móc cho mùa sau): đổi màu vật liệu, thêm phụ kiện vào root, góc khép rest (khe hé), màu màn phủ.
  const api = { go, open: (tab = 'char') => openPage(tab), root: d.root, pivot: d.pivot, ring: d.ring, portal: d.portal, mats: d.mats, rest: 0, setFlash: (c) => { flash.style.background = c; }, setTitle: (t) => { d.hit.userData.title = t; } };
  window.officeDoor = api; dispatchEvent(new CustomEvent('office-door', { detail: api }));
  return api;
}
