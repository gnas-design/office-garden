// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🔮 Góc Thầy xem ở Am Bình An + 5, ảnh 35 / 36; thay Ô ăn quan: đúng chỗ góc trà Lo.tea (spots.js amLayout).
// Bàn tròn thấp phủ khăn tím than viền vàng + 8 sao vàng (thiên hà 04/11), quả cầu pha lê tím trên đế đồng, 5 thẻ số xoè quạt, ấm trà + 2 chén, lư nhang, đôn thầy, bồ đoàn khách, đèn giấy.
// NPC Thầy Tâm An: createCharacter (áo #1e3a8a) + khăn xếp, râu bạc, ria, lông mày; NGỒI XẾP BẰNG rồi "nướng" cả người vào lưới `parts` của cảnh
// (+0 lệnh vẽ, ≈ 2.700 tam giác; đầu trọc dưới khăn để bớt ~550 tam giác tóc). Quả cầu là mesh riêng thở sáng 3 s, chỉ hiện khi mình ở trong 25 m
// (tối đa +1 lệnh vẽ lúc đứng gần). NPC chỉ ở máy mình, không relay. Space ≤ 2 m hoặc bấm bàn: ngồi bồ đoàn khách (o.sit, 1 tin vị trí như ghế đá), thầy chào,
// camera zoom sát bàn (v2: o.view / o.viewBack như bát xướng), rồi mở màn Thầy xem (thay/ui.js, chunk lười). Trong chunk cảnh đền, nhỏ.
// Mạng: chỉ sổ 🙏 Cảm ơn thầy (thay/cam-on.js, Convex thay:wall MỘT lần khi Space ở bàn, cache 5 phút, không onUpdate). Biển "🙏 N người cảm ơn thầy" trên đầu thầy
// dùng chung kết quả đó (CSS2D, textContent, 0 tam giác); chưa đọc sổ / lỗi / off thì ẩn biển. Đi ngang am không gọi gì.
export const GAME_ID = 'thay';
export const NEAR = 2;
// Khung bàn xoay rot (giống bàn cờ): u+ = sau bàn (thầy ngồi, quay mặt ra camera), v− = khách ngồi bên trái màn hình
export function thaySpots(x, z, rot) { const c = Math.cos(rot), s = Math.sin(rot), L = (u, v) => [x + c * u - s * v, z + s * u + c * v]; return { L, thay: L(0.95, 0), guest: L(0, -0.95), lamp: L(0.3, 0.95) }; }
const CHAO = ['Ngồi xuống đây con, uống chén trà rồi thầy xem cho 🍵', 'À, con đến rồi. Để thầy nhìn quả cầu xem nào 🔮', 'Trà đang nóng. Con đưa thầy ngày sinh nhé 🍵'];

// Nướng nhân vật đã tạo dáng thành BufferGeometry (position, normal, color) toạ độ thế giới: SkinnedMesh lấy đỉnh theo xương, mesh thường theo matrixWorld.
// hidden(p): đỉnh bị che hẳn (vd. trong khăn xếp); tam giác có cả 3 đỉnh bị che thì bỏ (không thấy được, bớt tam giác cho trần cảnh).
function bake(THREE, rootObj, hidden = () => false) {
  rootObj.updateMatrixWorld(true);
  const out = [], v = new THREE.Vector3(), col = new THREE.Color();
  rootObj.traverseVisible((m) => {
    if (!m.isMesh || !m.material || m.material.visible === false || Array.isArray(m.material)) return;
    const g = m.geometry, idx = g.index, n = idx ? idx.count : g.attributes.position.count, pos = [], cc = [], ca = g.attributes.color, tri = [];
    if (!ca) col.copy(m.material.color);
    for (let k = 0; k < n; k++) {
      const i = idx ? idx.getX(k) : k;
      if (m.isSkinnedMesh) m.getVertexPosition(i, v); else v.fromBufferAttribute(g.attributes.position, i);
      v.applyMatrix4(m.matrixWorld); if (ca) col.fromBufferAttribute(ca, i);
      tri.push([v.x, v.y, v.z, col.r, col.g, col.b, hidden(v)]);
      if (tri.length === 3) { if (!tri.every((q) => q[6])) for (const q of tri) { pos.push(q[0], q[1], q[2]); cc.push(q[3], q[4], q[5]); } tri.length = 0; }
    }
    if (!pos.length) return;
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); b.computeVertexNormals(); out.push(b);
  });
  return out;
}
// Thầy ngồi xếp bằng tại (tx, ty, tz), quay mặt `face` (tư thế mockup rong.html makeThay, "thầy ngồi kì vậy" → xếp bằng)
export function buildThay(THREE, createCharacter, tx, ty, tz, face) {
  const c = createCharacter({ id: 'npc-thay', name: 'Thầy Tâm An', role: 'npc', office: '' }, { color: '#1e3a8a', label: 'Thầy', short: 'T' },
    { avatar: { gender: 'male', hairStyle: 'bald', hairColor: '#9ca3af', top: 'shirt', topColor: '#1e3a8a', pants: '#1e1b4b', shoes: '#3f2a16' } });
  c.root.position.set(tx, ty, tz); c.root.rotation.y = face;
  for (const Lg of [c.legL, c.legR]) { const sx = Math.sign(Lg.hip.position.x) || 1; Lg.hip.rotation.order = 'YXZ'; Lg.hip.rotation.set(-1.5, sx * 0.55, 0); Lg.knee.rotation.set(0.15, 0, -sx * 1.55); } // đùi ngang + xoè, cẳng chân gập chéo
  if (c.spine) c.spine.rotation.x = 0.15;
  for (const A of [c.armL, c.armR]) { const sx = Math.sign(A.sh.position.x) || 1; A.sh.rotation.set(-0.8, 0, -sx * 0.2); A.el.rotation.set(-0.9, 0, 0); } // hai tay ôm hờ quanh quả cầu
  c.root.updateMatrixWorld(true);
  { let lo = Infinity; for (const Lg of [c.legL, c.legR]) for (const p of [Lg.knee.localToWorld(new THREE.Vector3(0, -0.45, 0)), Lg.knee.getWorldPosition(new THREE.Vector3())]) lo = Math.min(lo, p.y); c.root.position.y += ty + 0.2 - lo; } // gối chạm mặt đôn
  const M = (g, color, x, y, z) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color })); m.position.set(x, y, z); c.head.add(m); }; // sọ: tâm y 0,2, bán kính 0,24 so với gốc đầu
  M(new THREE.CylinderGeometry(0.25, 0.26, 0.24, 10), '#1e1b4b', 0, 0.37, 0); M(new THREE.TorusGeometry(0.255, 0.035, 3, 8).rotateX(Math.PI / 2), '#312e81', 0, 0.27, 0); // khăn xếp + vành
  M(new THREE.ConeGeometry(0.1, 0.3, 6).rotateX(Math.PI), '#f8fafc', 0, -0.06, 0.13); // râu bạc dài
  for (const k of [-1, 1]) { M(new THREE.BoxGeometry(0.1, 0.025, 0.02), '#e7e5e4', k * 0.06, 0.11, 0.232); M(new THREE.BoxGeometry(0.07, 0.018, 0.012), '#f5f5f4', k * 0.08, 0.27, 0.228); } // ria + lông mày bạc
  c.root.updateMatrixWorld(true);
  const inv = c.head.matrixWorld.clone().invert(), hp = new THREE.Vector3();
  return bake(THREE, c.root, (p) => { hp.copy(p).applyMatrix4(inv); return hp.y > 0.26 && hp.y < 0.48 && Math.hypot(hp.x, hp.z) < 0.245; }); // đỉnh sọ trong khăn xếp
}

// o: { THREE, put, lit, raw(g), root, seats, seatHits, nav, actionHits, CSS2DObject, createCharacter, x, y, z, rot, am: { c }, onIsland(p), pos(), sit(seat|null),
//      seatTaken(seat), lockWalk(on), busy(), idle(), walkTo(x, z, rot, open), ctx() → ctx cho thay/ui.js, view(x, z, half) → zoom cũ, viewBack(zoom),
//      session(), myName(), goBat() }
export function mountThay(o) {
  const { THREE, put, lit, x, y, z } = o, rot = o.rot ?? -3 * Math.PI / 4, { L, thay: [tx, tz], guest: [kx, kz], lamp: [lx, lz] } = thaySpots(x, z, rot);
  const cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n);
  put(new THREE.PlaneGeometry(2.4, 1.9).rotateX(-Math.PI / 2), '#2e1065', x, y + 0.05, z, -rot); // thảm tím than (thiên hà, thay chiếu cói; cao hơn sàn tinh đồ 0,03)
  put(cyl(0.66, 0.7, 0.3, 10), '#2e1065', x, y + 0.2, z); put(new THREE.CylinderGeometry(0.672, 0.672, 0.025, 10, 1, true), '#fbbf24', x, y + 0.34, z); // bàn tròn phủ khăn tím than (mặt khăn = mặt bàn) + viền vàng
  for (let q = 0; q < 8; q++) put(new THREE.OctahedronGeometry(0.035, 0), '#fde68a', x + Math.cos(q * 0.785) * 0.69, y + 0.22, z + Math.sin(q * 0.785) * 0.69); // 8 sao vàng quanh vạt khăn
  put(cyl(0.13, 0.16, 0.06, 8), '#a16207', x, y + 0.4, z); // đế đồng quả cầu
  for (let k = 0; k < 5; k++) { const [px, pz] = L(-0.34, -0.3 + k * 0.15); put(new THREE.PlaneGeometry(0.1, 0.15).rotateX(-Math.PI / 2), ['#fde68a', '#fecaca', '#bfdbfe', '#bbf7d0', '#e9d5ff'][k], px, y + 0.375, pz, -rot + (k - 2) * 0.15); } // 5 thẻ số xoè quạt
  { const [px, pz] = L(-0.3, 0.32); put(new THREE.SphereGeometry(0.08, 6, 4), '#7c2d12', px, y + 0.44, pz); for (const k of [-1, 1]) put(cyl(0.025, 0.02, 0.035, 5), '#f5f5f4', px + 0.13 * k, y + 0.385, pz + 0.1); } // ấm trà + 2 chén
  { const [px, pz] = L(-0.42, -0.42); put(cyl(0.05, 0.06, 0.12, 6), '#a8a29e', px, y + 0.42, pz); put(cyl(0.006, 0.006, 0.22, 3), '#dc2626', px, y + 0.59, pz); } // lư nhang nhỏ
  put(cyl(0.34, 0.36, 0.14, 8), '#7c2d12', tx, y + 0.07, tz); put(cyl(0.3, 0.32, 0.12, 8), o.am.c, kx, y + 0.06, kz); // đôn thầy + bồ đoàn khách
  lit(new THREE.OctahedronGeometry(0.14, 0), '#e9d5ff', lx, y + 0.2, lz); // đèn sao bát diện đặt đất (thay đèn giấy)
  for (const g of buildThay(THREE, o.createCharacter, tx, y, tz, Math.atan2(x - tx, z - tz))) o.raw(g);
  const ballM = new THREE.MeshStandardMaterial({ color: '#c4b5fd', emissive: '#8b5cf6', emissiveIntensity: 0.8, roughness: 0.15 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 6), ballM); ball.position.set(x, y + 0.58, z); ball.visible = false; o.root.add(ball);
  o.nav.blockCircle(x, z, 0.75); o.nav.blockCircle(tx, tz, 0.4);
  const seat = { x: kx, z: kz, y, rot: Math.atan2(x - kx, z - kz), h: 0.18, name: 'chỗ xem thầy', co: GAME_ID }; o.seats.push(seat);
  const hitM = new THREE.MeshBasicMaterial({ visible: false });
  { const h = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.7), hitM); h.position.set(kx, y + 0.25, kz); h.userData.seat = seat; o.root.add(h); o.seatHits.push(h); }
  const tagEl = document.createElement('div'); tagEl.className = 'den-tag thay-tag'; tagEl.style.setProperty('--c', '#6d28d9'); tagEl.textContent = '🔮 Thầy Tâm An · Space để xem';
  const tag = new o.CSS2DObject(tagEl); tag.position.set(tx, y + 2.35, tz); tag.visible = false; o.root.add(tag);
  const bubEl = document.createElement('div'); bubEl.className = 'den-bub'; bubEl.style.setProperty('--c', '#6d28d9');
  const bub = new o.CSS2DObject(bubEl); bub.position.set(tx, y + 2.9, tz); bub.visible = false; o.root.add(bub);
  const signEl = document.createElement('div'); signEl.className = 'den-tag thay-sign'; signEl.style.setProperty('--c', '#b45309'); // 🙏 N người cảm ơn thầy (textContent)
  const sign = new o.CSS2DObject(signEl); sign.position.set(tx, y + 2.0, tz); sign.visible = false; o.root.add(sign); let signN = 0;
  const onWall = (w) => { signN = w && Number.isInteger(w.people) ? w.people : 0; if (signN) signEl.textContent = `🙏 ${signN} người cảm ơn thầy`; };
  let bubT = 0, open = null, opening = false, zoom0 = null;
  const say = (text, ms = 2000) => { bubEl.textContent = text; bub.visible = true; clearTimeout(bubT); bubT = setTimeout(() => { bub.visible = false; }, ms); };
  const near = () => { const p = o.pos(); return !!p && Math.hypot(p.x - x, p.z - z) <= NEAR && Math.abs(p.y - y) < 1.2; };
  async function enter() {
    if (open || opening || !o.idle()) return;
    if (o.seatTaken(seat)) { say('Có người đang xem, con đợi chút nhé 🍵'); return; }
    opening = true;
    try {
      o.sit(seat); o.lockWalk(true); say(CHAO[Math.floor(Math.random() * CHAO.length)]);
      zoom0 = o.view?.(x, z, 1.7); // camera sà xuống sát bàn (focusOn chung ~1 s)
      const [{ openThay }] = await Promise.all([import('./ui.js'), new Promise((r) => setTimeout(r, 1200))]); // câu chào + zoom 1,2 s rồi mở màn
      const ctx = { ...o.ctx(), session: () => o.session?.() || null, myName: () => o.myName?.() || '', goBat: () => o.goBat?.(), onWall,
        bow: () => say('🙏 Thầy chắp tay cảm ơn con', 1800), nod: () => say('💤 …', 2500) };
      open = openThay(ctx, { onClose: (thanked) => { open = null; o.lockWalk(false); o.sit(null); o.viewBack?.(zoom0); if (thanked) say('🙏 Đi bình an nhé con', 2200); } });
    } catch (e) { console.warn('[thay]', e); o.lockWalk(false); o.sit(null); o.viewBack?.(zoom0); } finally { opening = false; }
  }
  const go = () => { if (!o.idle()) return; if (near()) enter(); else o.walkTo(kx, kz, seat.rot, enter); };
  { const h = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 1.4), hitM); h.position.set(x, y + 0.45, z); h.userData.action = go; h.userData.title = '🔮 Thầy Tâm An: xin thầy xem'; o.root.add(h); o.actionHits.push(h); }
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key !== ' ' || open || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (near() && o.idle()) { e.preventDefault(); enter(); }
  });
  return {
    seat, enter, near, say, get open() { return open; }, thay: { x: tx, z: tz }, ball,
    hint: () => (!open && !opening && near() ? 'Space: xin Thầy Tâm An xem số & sao 🔮' : null),
    update() { const p = o.pos(), on = !!p && o.onIsland(p); if (tag.visible !== (on && !open)) tag.visible = on && !open; if (sign.visible !== (on && !open && signN > 0)) sign.visible = on && !open && signN > 0; const b = !!p && Math.hypot(p.x - x, p.z - z) < 25 && Math.abs(p.y - y) < 12; if (ball.visible !== b) ball.visible = b; },
    anim(t) { if (ball.visible) ballM.emissiveIntensity = 0.55 + 0.55 * (0.5 - 0.5 * Math.cos((t / 3) * Math.PI * 2)); }, // thở sáng chu kỳ 3 s
  };
}
