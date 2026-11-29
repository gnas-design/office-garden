// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Chổi / ky quét phân + chạy tới cục phân (tách khỏi garden.js 29/10 để chunk vườn ≤ 90 KB; vận hành). Nạp lười, refactor thuần: không đổi hành vi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
// ---------- Dọn phải CHẠY TỚI ("phân phải chạy lại đúng chỗ để dọn"; thiết kế 6.1b) ----------
// Bấm cục (hoặc cụm) → vào hàng đợi (≤ 6, theo thứ tự bấm, số nhỏ trên cục chờ, bấm lại cục chờ = bỏ) → nhân vật tự đi (A* của main) tới điểm
// cách tâm 0,6 m; tới ≤ 1 m thì quay mặt, động tác xúc 0,6 s (cụm 0,9 s) rồi mới dọn (cleanList như cũ: gom lô 30 s, không ghi thêm, không relay).
// Huỷ cả hàng: bấm sàn / phím đi (main đổi autoTarget), Esc, mở thẻ, vào màn Đồng hành. Không tới được thì không chạy, toast.
const WALK_CLEAN = { stand: 0.6, reach: 1.0, max: 6 };
// Chổi quét vào ky ("cầm chổi quét quét vào cái đồ dọn rác"; thiết kế 6.1b + pet-quet-phan.png): hiện mô hình 0,15 s → quét 3 nhịp 0,2 s (cụm: 4 nhịp)
// → nhịp cuối cục trượt 0,25 m vào ky trong 0,15 s rồi mất → ✨ ×3 + bụi; chổi / ky mờ 0,3 s rồi tắt. Máy yếu / reduced-motion: 1 nhịp 0,4 s, không sao, không bụi.
const SWEEP = { show: 0.15, beat: 0.2, beats: 3, beatsCluster: 4, slide: 0.15, slideM: 0.25, fade: 0.3, swing: 0.35, lite: 0.4 };
const sweepLite = (WEAK) => WEAK || matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** ctx: { root, el, host, WEAK, poops() → [{ p, t, x, z, dry }], poopGeo, poopMat, DRY, CLUSTER_N, inside(x, z), qKey(q), toast, floatText, layoutCare(), cleanList(list) } */
export function createSweep(ctx) {
  const { root, el, host, poopGeo, DRY, CLUSTER_N, inside, qKey, toast, floatText, layoutCare, cleanList } = ctx;
  const poopMesh = { material: ctx.poopMat }, SWEEP_LITE = sweepLite(ctx.WEAK);
  const cq = []; let cqTag = null, cqBusy = false; // cq: [{ keys: Set }]; cqTag: lệnh đi đang chạy của main; cqBusy: đang xúc
  const qRingMat = new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }); // thiết kế storyboard: #fde68a 2 lớp, nhấp 0,8 s
  const qRingGeo = mergeGeometries([new THREE.RingGeometry(0.42, 0.48, 36), ...Array.from({ length: 12 }, (_, k) => new THREE.RingGeometry(0.53, 0.56, 4, 1, (k / 12) * Math.PI * 2, (Math.PI * 2) / 24))]).rotateX(-Math.PI / 2); // vòng đặc + vòng nét đứt
  const qMarks = Array.from({ length: WALK_CLEAN.max }, () => {
    const ring = new THREE.Mesh(qRingGeo, qRingMat); ring.visible = false; ring.renderOrder = 2; root.add(ring);
    const lab = new CSS2DObject(el('div', 'pg-qn', '')); lab.visible = false; lab.element.style.display = 'none'; root.add(lab);
    return { ring, lab };
  });
  const sweepKit = (() => {
    const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, transparent: true });
    const broom = new THREE.Group(), pan = new THREE.Group(); // chổi: gốc ở tay (đỉnh cán), cán chĩa xuống −Y tới đầu rơm sát đất
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.9, 5), mat('#8b5a2b')); stick.position.y = -0.45; broom.add(stick);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.13, 0.22, 6, 1, true), mat('#e3b341')); head.position.y = -1.0; broom.add(head);
    const pm = mat('#22c55e'), pin = mat('#15803d'); // ky nhựa 0,3 × 0,25 m: đáy + thành sau + hai bên, cán 0,2 m; miệng (−Z cục bộ) hướng về cục
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.25), pin); base.position.set(0, 0.006, 0); pan.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.015), pm); back.position.set(0, 0.045, 0.125); pan.add(back);
    for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.06, 0.25), pm); side.position.set(sx * 0.15, 0.03, 0); pan.add(side); }
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), pm); grip.rotation.x = -0.9; grip.position.set(0, 0.11, 0.2); pan.add(grip);
    const mats = [stick.material, head.material, pm, pin];
    for (const g of [broom, pan]) { g.visible = false; root.add(g); }
    return { broom, pan, mats };
  })();
  let sweep = null; // { t0, beats, total, c, f, pivot, items: [{ q, from, at }], done, endAt }
  function stepSweep(now) {
    const k = sweepKit;
    if (!sweep) return;
    const w = sweep, u = (now - w.t0) / 1000;
    const fadeU = w.endAt ? (now - w.endAt) / 1000 : 0;
    const a = Math.min(1, u / SWEEP.show) * (w.endAt ? Math.max(0, 1 - fadeU / SWEEP.fade) : 1);
    for (const m of k.mats) m.opacity = a;
    k.broom.visible = k.pan.visible = a > 0.01;
    if (w.endAt && fadeU >= SWEEP.fade) { k.broom.visible = k.pan.visible = false; if (sweep === w) sweep = null; return; }
    const sw = u < SWEEP.show ? 0 : Math.sin(((u - SWEEP.show) / w.beat) * Math.PI) * SWEEP.swing; // mỗi nhịp một lần vung ngang
    k.broom.position.copy(w.pivot); k.broom.scale.setScalar(w.len);
    k.broom.quaternion.copy(w.aim).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sw));
    for (const it of w.items) { // cục trượt vào ky ở nhịp cuối (cụm: lần lượt)
      const s01 = Math.min(1, Math.max(0, (u - it.at) / SWEEP.slide));
      if (!it.mesh) continue;
      it.mesh.position.set(it.from.x + w.f.x * SWEEP.slideM * s01, 0.05, it.from.z + w.f.z * SWEEP.slideM * s01);
      it.mesh.visible = s01 < 1;
    }
    host.dirty?.();
  }
  const sweeping = new Set(); // khoá cục đang được quét: layoutCare ẩn bản gốc, bản sao trượt vào ky
  const cqList = (it) => ctx.poops().filter((q) => it.keys.has(qKey(q)));
  const centerOf = (list) => ({ x: list.reduce((a, q) => a + q.x, 0) / list.length, z: list.reduce((a, q) => a + q.z, 0) / list.length });
  function renderQueue() {
    qMarks.forEach((mk, k) => {
      const it = cq[k], list = it ? cqList(it) : [];
      const on = list.length > 0; mk.ring.visible = on; mk.lab.visible = on && cq.length > 1; mk.lab.element.style.display = mk.lab.visible ? '' : 'none';
      if (!on) return;
      const c = centerOf(list), r = list.length > 1 ? 1.4 : 1; mk.ring.position.set(c.x, 0.04, c.z); mk.ring.scale.set(r, 1, r);
      mk.lab.position.set(c.x, 0.45, c.z); mk.lab.element.textContent = String(k + 1);
    });
    host.dirty?.();
  }
  function standFor(c, m) { // điểm đứng cách tâm 0,6 m, ưu tiên phía mình đang đứng; thử 8 hướng; null = không tới được
    const a0 = Math.atan2(m.x - c.x, m.z - c.z), from = new THREE.Vector3(m.x, 0, m.z);
    for (const da of [0, 0.79, -0.79, 1.57, -1.57, 2.36, -2.36, 3.14]) {
      const x = c.x + Math.sin(a0 + da) * WALK_CLEAN.stand, z = c.z + Math.cos(a0 + da) * WALK_CLEAN.stand;
      if (!inside(x, z) || host.nav.hits(x, z, 0.25)) continue;
      if (host.nav.path(from, new THREE.Vector3(x, 0, z))) return { x, z, rot: Math.atan2(c.x - x, c.z - z) };
    }
    return null;
  }
  // Không tới được: cục rung 0,3 s (±2 cm, 3 lần; bản sao rung, bản gốc ẩn qua `sweeping`) + 🙅 + toast (thiết kế 6.1b).
  let shakes = [];
  function stepShake(now) {
    let end = false;
    for (const k of shakes) {
      const u = (now - k.t0) / 300;
      if (u >= 1) { k.meshes.forEach((m) => m.removeFromParent()); k.keys.forEach((x) => sweeping.delete(x)); k.done = end = true; continue; }
      const dx = Math.sin(u * Math.PI * 6) * 0.02; k.meshes.forEach((m, j) => m.position.set(k.from[j].x + dx, 0.05, k.from[j].z));
    }
    if (end) { shakes = shakes.filter((k) => !k.done); layoutCare(); }
    host.dirty?.();
  }
  function unreachable(c, list = []) {
    floatText(new THREE.Vector3(c.x, 0, c.z), '🙅'); toast('🙅 Không với tới cục này');
    const live = list.filter((q) => !sweeping.has(qKey(q))); if (!live.length) return;
    const meshes = live.map((q) => { const m = new THREE.Mesh(poopGeo, poopMesh.material); m.position.set(q.x, 0.05, q.z); if (q.dry) m.scale.setScalar(DRY.scale); root.add(m); sweeping.add(qKey(q)); return m; });
    shakes.push({ t0: performance.now(), meshes, from: live.map((q) => ({ x: q.x, z: q.z })), keys: live.map(qKey) }); layoutCare();
  }
  function cqCancel(say) {
    const had = cq.length > 0 || cqTag; cq.length = 0; cqTag = null; renderQueue(); // đang quét dở thì để chuỗi đó xong (cục đã vào ky)
    if (had && say) toast('Thôi, không dọn nữa');
  }
  function cqNext() {
    cqTag = null;
    while (cq.length) {
      const it = cq[0], list = cqList(it);
      if (!list.length) { cq.shift(); continue; } // cục đã có người dọn mất
      const m = host.getMe?.(); if (!m) return cqCancel(false);
      const c = centerOf(list);
      if (Math.hypot(m.x - c.x, m.z - c.z) <= WALK_CLEAN.reach) { cqScoop(it, list, c); return; }
      const st = standFor(c, m);
      if (!st) { cq.shift(); unreachable(c, list); continue; }
      const tag = cqTag = {}; host.walkTo?.(st.x, st.z, st.rot, { tag, onArrive: () => cqArrive(tag) });
      if (host.walkTag?.() !== tag) { cqCancel(false); return; } // main không cho đi (đang trong game / khoá đi)
      renderQueue(); return;
    }
    renderQueue();
  }
  function cqArrive(tag) {
    if (tag !== cqTag) return; cqTag = null;
    const it = cq[0]; if (!it) return;
    const list = cqList(it); if (!list.length) { cq.shift(); return cqNext(); }
    const c = centerOf(list), m = host.getMe?.();
    if (!m || Math.hypot(m.x - c.x, m.z - c.z) > WALK_CLEAN.reach) { cq.shift(); unreachable(c, list); return cqNext(); }
    cqScoop(it, list, c);
  }
  function cqScoop(it, list, c) {
    const m = host.getMe?.(); if (!m) return cqCancel(false);
    const lite = SWEEP_LITE, beats = lite ? 1 : list.length >= CLUSTER_N ? SWEEP.beatsCluster : SWEEP.beats, beat = lite ? SWEEP.lite : SWEEP.beat;
    const total = (lite ? 0 : SWEEP.show) + beats * beat; // giây
    const f = new THREE.Vector3(c.x - m.x, 0, c.z - m.z); if (f.lengthSq() < 1e-6) f.set(0, 0, 1); f.normalize();
    const side = new THREE.Vector3(f.z, 0, -f.x); // bên tay phải nhân vật
    const k = sweepKit;
    k.pan.position.set(c.x + f.x * 0.28, 0, c.z + f.z * 0.28); k.pan.rotation.set(0, Math.atan2(f.x, f.z), 0); // ky đặt sát sau cục, miệng (−Z cục bộ) hướng về nhân vật / cục
    const target = new THREE.Vector3(c.x - f.x * 0.12, 0.05, c.z - f.z * 0.12); // đầu chổi chạm đất ngay trước cục (phía nhân vật)
    const pivot = new THREE.Vector3(m.x + side.x * 0.18 + f.x * 0.25, 0.85, m.z + side.z * 0.18 + f.z * 0.25); // tay phải
    const aim = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), target.clone().sub(pivot).normalize());
    const t0 = performance.now(), start = lite ? 0 : SWEEP.show;
    const items = list.map((q, j) => { // nhịp cuối (cụm: chia đều các nhịp cuối) cục trượt vào ky
      const at = list.length > 1 ? start + beat * Math.max(0, beats - list.length + j) + beat * 0.5 : start + beat * (beats - 1) + beat * 0.25;
      const mesh = new THREE.Mesh(poopGeo, poopMesh.material); mesh.position.set(q.x, 0.05, q.z); if (q.dry) mesh.scale.setScalar(DRY.scale); root.add(mesh);
      sweeping.add(qKey(q)); return { q, from: { x: q.x, z: q.z }, at, mesh };
    });
    if (sweep) for (const x of sweep.items) x.mesh?.removeFromParent(); // chuỗi trước còn mờ dần: thay luôn
    const len = Math.min(1.2, target.distanceTo(pivot) / 1.08); // chổi dài 1,1 m: co cho đầu rơm vừa chạm đất
    sweep = { t0, beat, beats, c, f, pivot, aim, len, items, endAt: 0 };
    layoutCare(); // ẩn bản gốc của cục đang quét
    cqBusy = true; host.actPose?.('scoop', total * 1000, c.x, c.z);
    setTimeout(() => {
      cqBusy = false;
      for (const x of items) { x.mesh.removeFromParent(); x.mesh = null; sweeping.delete(qKey(x.q)); }
      if (sweep && sweep.items === items) sweep.endAt = performance.now(); // chổi / ky mờ 0,3 s rồi tắt
      if (!lite) { floatText(new THREE.Vector3(k.pan.position.x, 0, k.pan.position.z), '💨'); for (let j = 0; j < 3; j++) setTimeout(() => floatText(new THREE.Vector3(c.x + (j - 1) * 0.3, 0.2 * j, c.z), '✨'), j * 90); }
      const i = cq.indexOf(it); if (i >= 0) cq.splice(i, 1);
      const now = cqList(it); if (now.length) cleanList(now); else layoutCare();
      cqNext(); // cục kế bắt đầu ngay khi sao bay
    }, total * 1000);
  }
  function enqueue(list) { // việc đầu của queueClean ở garden.js: list = các cục < 3 giờ vừa bấm (cả cụm nếu đang sáng)
    const keys = new Set(list.map(qKey));
    const at = cq.findIndex((it) => [...keys].some((k) => it.keys.has(k)));
    if (at > 0) { cq.splice(at, 1); renderQueue(); return; } // bấm lại cục chờ: bỏ khỏi hàng
    if (at === 0) return; // đang chạy tới chính cục này
    if (cq.length >= WALK_CLEAN.max) { toast(`Hàng dọn tối đa ${WALK_CLEAN.max} chỗ, dọn xong đã nhé`); return; }
    const m = host.getMe?.(); if (!m) return;
    const c = centerOf(list);
    if (Math.hypot(m.x - c.x, m.z - c.z) > WALK_CLEAN.reach && !standFor(c, m)) { unreachable(c, list); return; }
    cq.push({ keys }); renderQueue();
    if (cq.length === 1 && !cqBusy) cqNext();
  }
  function tick(t) { // gọi mỗi khung từ update() của garden.js
    if (cqTag && host.walkTag?.() !== cqTag) cqCancel(true); // bấm sàn / phím đi: main đổi lệnh đi → huỷ hàng dọn
    if (cq.length) { qRingMat.opacity = 0.55 + 0.35 * Math.sin((t * Math.PI * 2) / 0.8); host.dirty?.(); } // vòng vàng nhấp 0,8 s
    if (shakes.length) stepShake(performance.now());
    if (sweep) stepSweep(performance.now());
  }
  return { cq, sweeping, enqueue, cancel: cqCancel, render: renderQueue, tick, state: () => ({ n: cq.length, walking: !!cqTag, busy: cqBusy, tag: host.walkTag?.() === cqTag }) };
}
