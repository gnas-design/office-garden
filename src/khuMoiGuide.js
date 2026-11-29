// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ✨ Dẫn đường khu mới.
// CHUNK LƯỜI: main.js chỉ nạp khi khuPending() có khu (trong 7 ngày, người này chưa ghé). Danh sách khu + đo lượt ghé ở src/khuMoi.js (gói chính).
// - Thẻ "Có khu mới" (DOM) một lần mỗi máy, sau toast cập nhật; "Để sau" → chip trên thanh dưới (cạnh nút Game) tới khi ghé hoặc hết 7 ngày.
// - Vệt mũi tên vàng theo đường A* (InstancedMesh ≤ 40 bản × 2 tam giác = 80 tam giác, 1 lệnh vẽ, chỉ khi đang dẫn; geometry / material tái dùng).
// - Mũi tên mép màn hình khi đích ngoài khung (DOM). Cổng: viên MỚI (DOM) + cột sáng (12 tam giác, 1 lệnh vẽ, cộng sáng, depthWrite false;
//   gắn thẳng vào scene, KHÔNG vào nhóm cảnh tĩnh khu đền). Đã ghé (onKhuArrive) thì tắt hết với khu đó; hết khu thì dọn sạch.
import * as THREE from 'three';
import { injectCss } from './css/inject.js';
import { khuPending, guiding, setVia, onKhuArrive } from './khuMoi.js';

const CSS = `.km-card{position:fixed;right:76px;bottom:250px;z-index:55;width:min(400px,calc(100vw - 32px));display:flex;gap:12px;padding:12px;background:#fffdf7;color:#1d2233;border-radius:16px;box-shadow:0 12px 40px #0008;font:500 13px/1.35 Inter,system-ui,sans-serif;animation:km-in .35s ease-out}
@keyframes km-in{from{opacity:0;transform:translateY(16px)}}
.km-th{position:relative;flex:none;width:128px;height:96px;border-radius:10px;background:#cfe6b8 center/cover no-repeat}
.km-th i{position:absolute;left:6px;top:6px;background:#e53935;color:#fff;font:900 10px Inter,system-ui,sans-serif;font-style:normal;padding:2px 7px;border-radius:8px}
.km-card h3{margin:0 0 3px;font-size:17px}.km-card p{margin:0 0 3px;color:#4a5068}.km-card small{color:#8a5a00;font-weight:700}
.km-bt{display:flex;gap:8px;margin-top:7px}.km-bt button{border:0;border-radius:10px;padding:7px 12px;font:800 13px Inter,system-ui,sans-serif;cursor:pointer}
.km-go{background:#f4a018;color:#1d1200}.km-later{background:#eceef4;color:#4a5068;font-weight:600!important}
.km-chip{border:1.5px solid #f4b740!important;background:#3a2a10!important;color:#ffd36a!important;display:inline-flex;align-items:center;gap:6px}
.km-chip .km-x{font-size:11px;padding:1px 6px;border-radius:8px;background:#0005}
.km-menu{position:fixed;z-index:66;background:#1b1f2e;border:1.5px solid #f4b740;border-radius:12px;padding:6px;display:flex;flex-direction:column;gap:4px}
.km-menu button{background:#2a3048;color:#ffd36a;border:0;border-radius:8px;padding:6px 10px;font:700 13px Inter,system-ui,sans-serif;text-align:left;cursor:pointer}
.km-moi{position:fixed;left:0;top:0;z-index:4;pointer-events:none;background:#e53935;color:#fff;font:900 10px Inter,system-ui,sans-serif;padding:2px 6px;border-radius:9px;box-shadow:0 0 8px #ff5252;animation:km-blink 1.4s ease-in-out infinite}
@keyframes km-blink{50%{opacity:.55}}
.km-edge{position:fixed;left:0;top:0;z-index:64;width:72px;height:72px;margin:-36px 0 0 -36px;border-radius:50%;background:#1b1f2ecc;border:2px solid #f4b740;color:#ffd36a;display:flex;flex-direction:column;align-items:center;justify-content:center;font:800 12px Inter,system-ui,sans-serif;cursor:pointer}
.km-edge b{font-size:20px;line-height:1}.km-edge u{position:absolute;inset:-12px;text-decoration:none;pointer-events:none}
.km-edge u:before{content:'';position:absolute;right:0;top:50%;margin-top:-7px;border:7px solid transparent;border-left:10px solid #f4b740}
.km-toast{position:fixed;left:50%;top:170px;transform:translateX(-50%);z-index:70;background:#fffdf7;color:#1d2233;border-radius:14px;padding:11px 18px;font:500 16px Inter,system-ui,sans-serif;box-shadow:0 10px 30px #0008}`;

const STEP = 1.2, MAX = 40, RUN = 6.8, RIDE = 1.7; // m giữa hai mũi tên, số mũi tên, tốc độ tự chạy (3,6 × 1,9), thang cuốn (m/s)
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ẩn danh */ } } };
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const O = new THREE.Object3D(), C = new THREE.Color();
let arrowGeo = null, arrowMat = null, beamGeo = null, beamMat = null;

/** ctx: { scene, camera, canvas, geo (DEN), me(): Vector3|null, path(a, b): Vector3[]|null, walk(x, z): bool, cancelWalk(), focusOn(v), busy(), bar (#mebar), chime() } */
export function mountKhuMoi(ctx) {
  injectCss('khu-moi', CSS);
  const { scene, camera, canvas, geo } = ctx, v3 = new THREE.Vector3(), t0 = performance.now();
  let zones = khuPending(), card = null, chip = null, menu = null, guide = null, checkAt = 0, sawToast = false, expireAt = 0;
  const per = new Map(); // key → { beam, moi }
  for (const k of zones) {
    beamGeo ||= (() => { const g = new THREE.CylinderGeometry(0.45, 0.45, 6, 6, 1, true), c = []; const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getY(i) > 0 ? 0 : 1; c.push(a, a * 0.78, a * 0.32); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; })(); // 6 cạnh × 2 = 12 tam giác, vàng ở chân → tắt ở đỉnh
    beamMat ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.35, 0.6), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false });
    const [bx, bz] = k.beacon(geo), beam = new THREE.Mesh(beamGeo, beamMat); beam.position.set(bx, 3, bz); beam.renderOrder = 3; scene.add(beam);
    const moi = document.createElement('span'); moi.className = 'km-moi'; moi.textContent = 'MỚI'; moi.hidden = true; document.body.appendChild(moi);
    per.set(k.key, { beam, moi, sign: k.sign(geo) });
  }
  const newest = () => zones.reduce((a, b) => (!a || b.from >= a.from ? b : a), null);
  const shown = (k) => !!ls.get(`khu-the:${k.key}`);

  // ---------- Thẻ + chip ----------
  function eta(k) {
    const p = ctx.me(); if (!p) return null;
    const [tx, tz] = k.target(geo), pts = ctx.path(p.clone(), new THREE.Vector3(tx, 0, tz)); if (!pts?.length) return null;
    let s = 0, a = p;
    for (const b of pts) { const d = Math.hypot(b.x - a.x, b.z - a.z), r = geo.region(b.x, b.z); s += d / (r === 'up' || r === 'dn' ? RIDE : RUN); a = b; }
    return Math.max(5, Math.round(s / 5) * 5);
  }
  function showCard(k) {
    for (const z of zones) ls.set(`khu-the:${z.key}`, '1');
    for (const x of k.seen || []) ls.set(x, '1'); // thẻ mời cũ (den-moi) khỏi mời lần hai
    const s = eta(k), more = zones.length - 1;
    card = document.createElement('div'); card.className = 'km-card';
    card.innerHTML = `<div class="km-th" style="background-image:url('${esc(k.thumb)}')"><i>✨ KHU MỚI</i></div><div><h3>${esc(k.icon)} ${esc(k.name)}</h3><p>${esc(k.blurb)}</p><p>${s ? `Đi bộ ~${s} s từ chỗ bạn · ` : ''}${esc(k.how || '')}</p>${more ? `<small>+${more} khu mới khác</small>` : ''}<div class="km-bt"><button class="km-go">🧭 Dẫn tôi tới</button><button class="km-later">Để sau</button></div></div>`;
    card.querySelector('.km-go').onclick = () => { closeCard(); start(k, 'card'); };
    card.querySelector('.km-later').onclick = () => closeCard();
    document.body.appendChild(card);
  }
  function closeCard() { card?.remove(); card = null; renderChip(); }
  function renderChip() {
    const list = zones.filter(shown);
    if (!list.length || !ctx.bar) { chip?.remove(); chip = null; return; }
    if (!chip) {
      chip = document.createElement('button'); chip.className = 'km-chip';
      const games = ctx.bar.querySelector('#meGames')?.closest('.emote-wrap');
      if (games) games.after(chip); else ctx.bar.appendChild(chip);
      chip.onclick = (e) => {
        if (e.target.closest('.km-x')) { stop(true); return; }
        const l = zones.filter(shown); if (l.length === 1) start(l[0], 'chip'); else if (l.length) openMenu();
      };
    }
    const one = list.length === 1 ? list[0] : null;
    chip.title = guide ? 'Đang chỉ đường · ✕ để tắt' : 'Khu mới · bấm để được dẫn tới';
    chip.innerHTML = `✨ ${one ? esc(one.name) : `${list.length} khu mới`} ${guide ? '<span class="km-x">✕ Tắt chỉ đường</span>' : '🧭'}`;
  }
  function openMenu() {
    menu?.remove(); menu = document.createElement('div'); menu.className = 'km-menu';
    for (const k of zones.filter(shown)) { const b = document.createElement('button'); b.textContent = `${k.icon} ${k.name}`; b.onclick = () => { menu.remove(); menu = null; start(k, 'chip'); }; menu.append(b); }
    const r = chip.getBoundingClientRect(); menu.style.left = `${r.left}px`; if (r.top < innerHeight / 2) menu.style.top = `${r.bottom + 8}px`; else menu.style.bottom = `${innerHeight - r.top + 8}px`; document.body.appendChild(menu); // chip ở thanh khu trên cùng: mở xuống
  }

  // ---------- Vệt mũi tên ----------
  function trailMesh() {
    arrowGeo ||= (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.42, -0.4, 0, -0.35, 0, 0, -0.12, 0.4, 0, -0.35], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); return g; })(); // ⌃ phi tiêu: 2 tam giác
    arrowMat ||= new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.InstancedMesh(arrowGeo, arrowMat, MAX); m.frustumCulled = false; m.renderOrder = 2; m.count = 0;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); return m;
  }
  function plan(k) { // lấy mẫu đường A* mỗi STEP m: [{ x, z, yaw }]
    const p = ctx.me(); if (!p) return [];
    const [tx, tz] = k.target(geo), pts = [p.clone(), ...(ctx.path(p.clone(), new THREE.Vector3(tx, 0, tz)) || [new THREE.Vector3(tx, 0, tz)])], out = [];
    let carry = STEP * 0.6;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 1e-4) continue;
      for (let s = carry; s <= d; s += STEP) out.push({ x: a.x + (dx * s) / d, z: a.z + (dz * s) / d, yaw: Math.atan2(dx, dz) });
      carry = (carry - d) % STEP; if (carry < 0) carry += STEP;
    }
    return out;
  }
  function start(k, via) {
    if (ctx.busy()) return;
    stop(false); setVia(k.key, via);
    const [tx, tz] = k.target(geo);
    guide = { k, pts: plan(k), idx: 0, mesh: trailMesh(), at: 0, repath: 0, edge: null };
    scene.add(guide.mesh); trail(0); // vẽ ngay (khung kế tiếp cập nhật sóng sáng)
    ctx.walk(tx, tz);
    renderChip();
  }
  function stop(cancel) {
    if (!guide) return;
    scene.remove(guide.mesh); guide.mesh.dispose?.(); guide.edge?.remove(); // InstancedMesh.dispose chỉ bỏ buffer bản sao; geometry / material giữ để tái dùng
    if (cancel) ctx.cancelWalk();
    guide = null; renderChip();
  }
  const onKey = (e) => { if (e.key === 'Escape' && guide) stop(true); if (e.key === 'Escape' && menu) { menu.remove(); menu = null; } };
  addEventListener('keydown', onKey);

  function edgeArrow(t) {
    const g = guide, p = ctx.me(); if (!g || !p) return;
    const [bx, bz] = g.k.beacon(geo), near = geo.near(p.x, p.z);
    v3.set(bx, 2, bz).project(camera);
    const out = !near && (Math.abs(v3.x) > 0.95 || Math.abs(v3.y) > 0.95);
    if (!out) { if (g.edge) g.edge.hidden = true; return; }
    if (!g.edge) { g.edge = document.createElement('div'); g.edge.className = 'km-edge'; g.edge.innerHTML = '<u></u><b></b><span></span>'; g.edge.onclick = () => ctx.focusOn(new THREE.Vector3(bx, 0, bz)); g.edge.querySelector('b').textContent = g.k.icon; document.body.appendChild(g.edge); }
    const r = canvas.getBoundingClientRect(), a = Math.atan2(-v3.y, v3.x), hw = r.width / 2 - 66, hh = r.height / 2 - 84, c = Math.cos(a), s = Math.sin(a);
    const k = Math.min(hw / Math.max(1e-3, Math.abs(c)), hh / Math.max(1e-3, Math.abs(s)));
    g.edge.hidden = false; g.edge.style.transform = `translate(${(r.left + r.width / 2 + c * k).toFixed(0)}px,${(r.top + r.height / 2 + s * k).toFixed(0)}px)`;
    g.edge.querySelector('u').style.transform = `rotate(${a}rad)`;
    const m = `${Math.round(Math.hypot(bx - p.x, bz - p.z))} m`, sp = g.edge.querySelector('span'); if (sp.dataset.k !== m) { sp.dataset.k = m; sp.textContent = m; }
  }
  function trail(t) {
    const g = guide, p = ctx.me(); if (!g || !p) return;
    if (t > g.repath) { // đi tay lệch khỏi vệt > 4 m: tìm lại đường từ chỗ đang đứng
      g.repath = t + 1;
      const q = g.pts[g.idx]; if (!q || Math.hypot(q.x - p.x, q.z - p.z) > 4) { g.pts = plan(g.k); g.idx = 0; }
    }
    let best = g.idx, bd = Infinity;
    for (let i = g.idx; i < Math.min(g.pts.length, g.idx + 12); i++) { const d = Math.hypot(g.pts[i].x - p.x, g.pts[i].z - p.z); if (d < bd) { bd = d; best = i; } }
    g.idx = best;
    const m = g.mesh, o = O, col = C, from = g.idx + 1, n = Math.max(0, Math.min(MAX, g.pts.length - from));
    for (let i = 0; i < n; i++) {
      const q = g.pts[from + i]; o.position.set(q.x, geo.baseY(q.x, q.z) + 0.02, q.z); o.rotation.set(0, q.yaw, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      let w = (t / 1.6 - i / 14) % 1; if (w < 0) w += 1; const b = 0.62 + 0.38 * Math.max(0, 1 - Math.abs(w - 0.5) * 5); // sóng sáng chạy từ chân nhân vật về phía khu, chu kỳ 1,6 s
      m.setColorAt(i, col.setRGB(b * 1.15, b * 0.95, b * 0.45));
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  function badges(t) {
    for (const [, z] of per) {
      z.beam.material.opacity = 0.7 + 0.3 * Math.sin(t * 2.2);
      v3.set(...z.sign).project(camera);
      const vis = Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1 && v3.z < 1;
      if (z.moi.hidden === vis) z.moi.hidden = !vis;
      if (vis) { const r = canvas.getBoundingClientRect(); z.moi.style.transform = `translate(${(r.left + (v3.x + 1) * r.width / 2 + 34).toFixed(0)}px,${(r.top + (1 - v3.y) * r.height / 2 - 10).toFixed(0)}px)`; }
    }
  }
  function drop(key) {
    const z = per.get(key); if (z) { scene.remove(z.beam); z.moi.remove(); per.delete(key); }
    if (guide?.k.key === key) stop(false);
    zones = zones.filter((k) => k.key !== key);
    if (card && !zones.length) { card.remove(); card = null; }
    renderChip();
    if (!zones.length) dispose();
  }
  function toast(k) {
    const el = document.createElement('div'); el.className = 'km-toast'; el.innerHTML = `🎉 Bạn đã khám phá <b>${esc(k.name)}</b>`; document.body.appendChild(el); setTimeout(() => el.remove(), 4500);
    ctx.chime?.();
  }
  onKhuArrive((k) => { if (!per.has(k.key)) return; toast(k); drop(k.key); });
  let dead = false;
  function dispose() {
    if (dead) return; dead = true;
    stop(false); card?.remove(); menu?.remove(); chip?.remove(); for (const k of [...per.keys()]) { const z = per.get(k); scene.remove(z.beam); z.moi.remove(); }
    per.clear(); removeEventListener('keydown', onKey);
    arrowGeo?.dispose(); arrowMat?.dispose(); beamGeo?.dispose(); beamMat?.dispose(); arrowGeo = arrowMat = beamGeo = beamMat = null;
  }
  renderChip();

  return {
    update(t) {
      if (dead) return;
      if (t > expireAt) { expireAt = t + 60; for (const k of zones) if (!guiding(k)) drop(k.key); if (dead) return; } // hết 7 ngày khi đang mở app
      if (t > checkAt) { // thẻ: sau toast cập nhật (≈ giây 15 sau khi vào, hoặc ngay khi toast tắt), không chồng bảng / game
        checkAt = t + 1;
        const k = newest(), toastOn = !!document.querySelector('.upd-toast');
        if (toastOn) sawToast = true;
        if (k && !card && !shown(k) && !toastOn && (sawToast || performance.now() - t0 > 11_000) && !document.querySelector('.upd-panel') && !document.hidden && !ctx.busy()) showCard(k);
      }
      badges(t); trail(t); edgeArrow(t);
    },
    dispose,
    get guiding() { return !!guide; },
  };
}
