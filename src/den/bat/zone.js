// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🥣 Góc bát xướng trên bãi cỏ đông đảo chính; brief dev. Nằm trong chunk cảnh đền.
// Cảnh tĩnh gộp màu vào `parts` của đền (+0 lệnh vẽ): sàn gỗ Ø 7 m, đôn, 7 bát mức ĐƠN GIẢN + đệm, 6 bồ đoàn, bình phong trúc, 2 đèn đá, nhang, dùi.
// NGOÀI BUỔI KHÔNG CÓ ÂM THANH NÀO: file này không đụng WebAudio. Cô Thanh Âm (NPC, chỉ máy mình) thở nhẹ, thỉnh thoảng chạm hờ một bát (không tiếng, không gợn).
// Vào buổi (Space ≤ 3 m / bấm cô, bát, bồ đoàn): ngồi bồ đoàn trống (cờ ngồi sẵn có: 1 tin vào, 1 tin ra), khoá đi lại, camera zoom, nạp lười ./buoi.js
// (âm + HUD + bát v2). Bát đơn giản ẩn bằng cách thu đỉnh của chúng về một điểm trong lưới gộp (không thêm lệnh vẽ), ra buổi trả lại.
import { BAT, layout, ZONE } from './bat.js';

export const SEAT_PAD = 'bồ đoàn nghe bát', SEAT_FLOOR = 'chỗ ngồi sàn nghe bát';
// o: { THREE, CSS2DObject, put, lit, lantern, root, seats, nav, actionHits, MX, MZ, MY, weak, pos(), me(), busy(), walkTo(x, z, rot, open), sit(seat|null), seatTaken(seat),
//      lockWalk(on), view(x, z, half) → zoom cũ, viewBack(zoom), members() }
export function mountBatZone(o) {
  const { THREE, put, MY: Y, weak } = o, L = layout(o.MX, o.MZ), { ZX, ZZ, NX, NZ, toSE, face } = L;
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
  const FL = 0.06; // mặt sàn gỗ cao 6 cm (mỏng để chân người đi trên sàn không lút)
  put(cyl(3.42, 3.5, FL, 24), '#a8794a', ZX, Y + FL / 2, ZZ); put(new THREE.CylinderGeometry(3.52, 3.52, FL + 0.03, 24, 1, true), '#7c4a21', ZX, Y + FL / 2, ZZ); // sàn + viền gỗ sẫm
  put(new THREE.RingGeometry(2.05, 2.14, 20).rotateX(-Math.PI / 2), '#7c4a21', ZX, Y + FL + 0.004, ZZ); // vòng trong
  put(cyl(0.36, 0.38, 0.14, 10), '#7c2d12', NX, Y + FL + 0.07, NZ); // đôn của cô (mặt đôn y + 0,2)
  // 7 bát mức đơn giản (≈ 900 tam giác): thân lathe 9 đoạn có lòng + đệm tròn màu luân xa. Ghi khoảng đỉnh trong lưới gộp để ẩn khi vào buổi.
  const vcount = () => o.parts.reduce((a, g) => a + g.attributes.position.count, 0), v0 = vcount();
  const PROF = { kim: [[0, 0], [0.6, 0], [0.95, 0.35], [1, 1], [0.9, 1], [0.85, 0.45], [0, 0.18]], pha: [[0, 0], [0.7, 0], [0.97, 0.3], [1, 1], [0.92, 1], [0.88, 0.3], [0, 0.12]] };
  for (const b of L.bowls) { const d = BAT[b.k], kim = d.loai === 'kim', bh = d.r * (kim ? 0.52 : 0.82);
    put(cyl(d.r * 0.82, d.r * 0.86, 0.1, 7), d.mau, b.x, Y + FL + 0.05, b.z); // đệm
    const lg = new THREE.LatheGeometry(PROF[d.loai].map(([u, v]) => new THREE.Vector2(u * d.r, v * bh)), 9); lg.computeVertexNormals();
    put(lg, kim ? '#b07a2a' : '#eef2fb', b.x, Y + FL + 0.09, b.z); b.top = Y + FL + 0.09 + bh; b.h = bh; }
  const simple = { start: v0, count: vcount() - v0, mesh: null, backup: null };
  // dùi gỗ đặt nghiêng cạnh 2 bát đồng (đầu bọc nỉ đỏ)
  for (const k of [0, 3]) { const b = L.bowls[k], mx = b.x + Math.cos(b.t) * (b.r + 0.18), mz = b.z + Math.sin(b.t) * (b.r + 0.18), a = -b.t + Math.PI / 2;
    put(cyl(0.014, 0.017, 0.3, 5).rotateZ(Math.PI / 2).rotateY(a), '#7c4a21', mx, Y + FL + 0.02, mz); put(new THREE.SphereGeometry(0.035, 5, 3).scale(1.5, 1, 1).rotateY(a), '#7f1d1d', mx + Math.cos(a) * 0.16, Y + FL + 0.03, mz - Math.sin(a) * 0.16); }
  // 6 bồ đoàn người nghe (hai cánh) + 6 chỗ ngồi sàn vòng ngoài khi hết bồ đoàn. Ngồi = cờ ngồi sẵn có (máy khác nhận theo vị trí), seat.bat để đứng dậy đúng chỗ.
  const COL = ['#c4b5fd', '#99f6e4', '#fde68a', '#fbcfe8', '#bfdbfe', '#bbf7d0'], pads = [], floor = [];
  L.pads.forEach((p, i) => { put(cyl(0.3, 0.32, 0.12, 7), COL[i], p.x, Y + FL + 0.06, p.z); const s = { x: p.x, z: p.z, rot: p.rot, h: 0.24, name: SEAT_PAD, bat: true }; o.seats.push(s); pads.push(s); });
  L.floor.forEach((p) => { const s = { x: p.x, z: p.z, rot: p.rot, h: 0.12, name: SEAT_FLOOR, bat: true }; o.seats.push(s); floor.push(s); });
  // bình phong trúc sau lưng cô (đồ cao chỉ ở tây bắc), 2 đèn đá, lư nhang
  { const { x: bx, z: bz } = L.screen, ry = Math.PI / 4; for (let k = -5; k <= 5; k++) { const w = k * 0.22; put(cyl(0.04, 0.045, 1.7 + (k % 2) * 0.12, 4), k % 3 ? '#a3a35a' : '#8a8a46', bx + Math.cos(ry) * w, Y + 0.9, bz - Math.sin(ry) * w); }
    for (const yy of [1.65, 0.6]) put(box(2.5, 0.05, 0.06), '#5b3a1e', bx, Y + yy, bz, ry); o.nav.block(bx - 0.95, bx + 0.95, bz - 0.95, bz + 0.95); }
  for (const [x, z] of L.lanterns) o.lantern(x, Y, z);
  { const t = toSE + 2.4, x = NX + Math.cos(t) * 0.8, z = NZ + Math.sin(t) * 0.8; put(cyl(0.07, 0.08, 0.1, 6), '#a8a29e', x, Y + FL + 0.05, z); put(cyl(0.006, 0.006, 0.3, 3), '#dc2626', x, Y + FL + 0.25, z); }
  o.nav.blockCircle(NX, NZ, 1.45); // cô + vòng bát: không đi xuyên (bồ đoàn đi qua được)

  // Nhãn nổi trong 3 m
  const tagEl = document.createElement('div'); tagEl.className = 'den-tag'; tagEl.style.setProperty('--c', '#0e7490'); tagEl.textContent = '🥣 Bát xướng · Space';
  const tag = new o.CSS2DObject(tagEl); tag.position.set(ZX - 0.6, Y + 2.3, ZZ - 0.6); tag.visible = false; o.root.add(tag);

  // ---------- Cô Thanh Âm: dựng khi mình tới gần (≤ 30 m), một nhân vật như người chơi; chỉ máy mình ----------
  let npc = null, npcLoad = null;
  const crossLegs = (c) => { for (const Lg of [c.legL, c.legR]) { const sx = Math.sign(Lg.hip.position.x) || 1; Lg.hip.rotation.order = 'YXZ'; Lg.hip.rotation.set(-1.5, sx * 0.55, 0); Lg.knee.rotation.set(0.15, 0, -sx * 1.55); } };
  const seatY = (c, top) => { c.root.updateMatrixWorld(true); let lo = Infinity; const v = new THREE.Vector3(); for (const Lg of [c.legL, c.legR]) for (const p of [Lg.knee.localToWorld(v.set(0, -0.45, 0)).y, Lg.knee.getWorldPosition(v).y]) lo = Math.min(lo, p); c.root.position.y += top - lo; };
  function buildNpc() {
    npcLoad ||= import('../../world.js').then(({ createCharacter }) => {
      const c = createCharacter({ id: 'npc-bat', name: 'Cô Thanh Âm' }, { color: '#92400e' }, { avatar: { gender: 'female', hairStyle: 'bun', hairColor: 'black' } });
      c.root.position.set(NX, Y, NZ); c.root.rotation.y = face; crossLegs(c); if (c.spine) c.spine.rotation.x = 0.12;
      const armR = [c.armL, c.armR].find((A) => (Math.sign(A.sh.position.x) || 1) < 0), armL = armR === c.armL ? c.armR : c.armL; // tay phải ở phía −x của nhân vật
      const wood = new THREE.MeshStandardMaterial({ color: '#5b3a1e' }), felt = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.95 });
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.4, 6), wood); stick.position.set(0, -0.32, 0.12); stick.rotation.x = 1.2; armR.el.add(stick);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), felt); tip.position.set(0, -0.32, 0.31); armR.el.add(tip);
      seatY(c, Y + FL + 0.14); c.root.userData.y0 = c.root.position.y; o.root.add(c.root);
      npc = { c, armR, armL, t0: 0, tapAt: 6 + Math.random() * 6, tap: -9, nod: -9, bow: -9, drive: null };
    }).catch((e) => { npcLoad = null; console.warn('[bat] npc', e); });
  }
  // Tư thế mỗi khung. drive (từ buoi.js): { aim: góc tới bát, hit: 0 nghỉ → 1 giơ → 2 chạm, rub: pha xoa vành hoặc −1 }
  function poseNpc(t) {
    const { c, armR, armL } = npc, d = npc.drive;
    c.root.position.y = c.root.userData.y0 + Math.sin(t * 1.2566) * 0.02; // thở: lưng nhún ±0,02 m, 5 s
    let shx = -0.85, elx = -0.55, shz = 0.05, yaw = 0;
    const idleTap = !d && t - npc.tap < 1.2; // ngoài buổi: chạm hờ (giơ 0,4 s, chạm, hạ) — không tiếng, không gợn
    if (!d && t > npc.tapAt) { npc.tap = t; npc.tapAt = t + 8 + Math.random() * 7; npc.tapAim = (Math.random() - 0.5) * 1.6; }
    if (idleTap) { const k = (t - npc.tap) / 1.2, h = k < 0.35 ? k / 0.35 : k < 0.5 ? 1 + (k - 0.35) / 0.15 : 2 * (1 - (k - 0.5) / 0.5); yaw = npc.tapAim * 0.35 * Math.sin(Math.PI * Math.min(1, k * 1.5));
      shx = h <= 1 ? -0.85 - 0.45 * h : -1.3 + 0.35 * Math.min(1, h - 1); elx = h <= 1 ? -0.55 : -0.55 - 0.3 * Math.min(1, h - 1); }
    if (d) { yaw = THREE.MathUtils.clamp(d.aim, -1.3, 1.3) * 0.35; // xoay thân về phía bát
      if (d.rub >= 0) { shx = -1.05 + Math.sin(d.rub) * 0.12; shz = 0.05 + Math.cos(d.rub) * 0.12; elx = -0.85; } // dùi đi vòng quanh miệng bát
      else if (d.hit > 0) { const h = d.hit; shx = h <= 1 ? -0.85 - 0.55 * h : -1.4 + 0.5 * (h - 1); elx = h <= 1 ? -0.55 : -0.55 - 0.35 * (h - 1); } } // giơ (vai −1,4) rồi chạm vành (vai −0,9, khuỷu −0,9)
    armR.sh.rotation.set(shx, -yaw * 0.6, shz); armR.el.rotation.set(elx, 0, 0); armL.sh.rotation.set(-0.55, 0, -0.35); armL.el.rotation.set(-1.1, 0, 0);
    if (c.spine) { const bw = t - npc.bow, b = bw < 2.4 ? Math.sin(Math.PI * Math.min(1, bw / 2.4)) * 0.45 : 0; c.spine.rotation.set(0.12 + b, yaw, 0); } // cúi chào
    const nd = t - npc.nod; c.head.rotation.x = nd < 0.7 ? Math.sin(nd / 0.7 * Math.PI * 2) * 0.22 : 0; // gật đầu đáp lại "Gõ cùng"
  }

  // ---------- Vào / ra buổi ----------
  let buoi = null, opening = false;
  const near = () => { const p = o.pos(); return !!p && Math.hypot(p.x - ZX, p.z - ZZ) <= ZONE.near && Math.abs(p.y - Y) < 0.6; }; // đứng trên / sát mép sàn gỗ
  const freeSeat = () => { const p = o.pos() || { x: ZX, z: ZZ }, by = (a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z);
    return pads.filter((s) => !o.seatTaken(s)).sort(by)[0] || floor.filter((s) => !o.seatTaken(s)).sort(by)[0] || null; };
  // hiện / ẩn bát đơn giản trong lưới gộp: thu đỉnh về 1 điểm (tam giác suy biến, không vẽ ra) rồi trả lại; chỉ tải lên đúng khoảng đó
  function showSimple(on) {
    const m = simple.mesh; if (!m || !simple.count) return; const a = m.geometry.attributes.position, s = simple.start * 3, n = simple.count * 3;
    if (!on && !simple.backup) { simple.backup = a.array.slice(s, s + n); a.array.fill(0, s, s + n); for (let i = 0; i < n; i += 3) { a.array[s + i] = ZX; a.array[s + i + 1] = Y; a.array[s + i + 2] = ZZ; } }
    else if (on && simple.backup) { a.array.set(simple.backup, s); simple.backup = null; } else return;
    if (a.addUpdateRange) { a.clearUpdateRanges?.(); a.addUpdateRange(s, n); } a.needsUpdate = true;
  }
  async function enter() {
    if (buoi || opening || o.busy()) return;
    const seat = freeSeat(); if (!seat) return;
    opening = true;
    try {
      if (!o.sit(seat)) return;
      o.lockWalk(true); buildNpc();
      const zoom0 = o.view(L.cam.x, L.cam.z, L.cam.half); // camera zoom 0,8 s (cơ chế focusOn chung)
      const [{ openBuoi }] = await Promise.all([import('./buoi.js'), npcLoad]);
      buoi = openBuoi({ THREE, root: o.root, L, Y: Y + FL, weak, npc: () => npc, showSimple, seat, pads, me: o.me, members: o.members,
        onClose: () => { buoi = null; o.sit(null); o.lockWalk(false); o.viewBack(zoom0); if (npc) { npc.drive = null; npc.bow = nowT; } } }); // ra: cô cúi chào
    } catch (e) { console.warn('[bat]', e); o.sit(null); o.lockWalk(false); } finally { opening = false; }
  }
  const go = () => { if (buoi || o.busy()) return; if (near()) { enter(); return; } const s = freeSeat(); if (s) o.walkTo(s.x, s.z, s.rot, () => enter()); };
  const hitM = new THREE.MeshBasicMaterial({ visible: false }), hit = (w, h, d, x, y, z, fn, title) => { const m = new THREE.Mesh(box(w, h, d), hitM); m.position.set(x, y, z); m.userData.action = fn; m.userData.title = title; o.root.add(m); o.actionHits.push(m); };
  hit(0.8, 1.3, 0.8, NX, Y + 0.7, NZ, go, '🥣 Cô Thanh Âm: tham gia buổi bát xướng');
  for (const b of L.bowls) hit(b.r * 2, 0.4, b.r * 2, b.x, Y + 0.25, b.z, () => (buoi ? buoi.goCung(b.k) : go()), `🥣 ${BAT[b.k].ten}: tham gia buổi bát xướng · trong buổi bấm để gõ cùng`);
  for (const s of pads) hit(0.6, 0.5, 0.6, s.x, Y + 0.25, s.z, go, '🥣 Ngồi nghe bát xướng');
  addEventListener('keydown', (e) => {
    if (buoi || e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key !== ' ' || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (near() && !o.busy()) { e.preventDefault(); enter(); }
  });

  let slowAt = 0, shownTag = false, nowT = 0;
  return {
    L, pads, floor, simple, get active() { return !!buoi; }, get buoi() { return buoi; }, get npc() { return npc; }, enter, go, near, showSimple, // go: Thầy xem hết lượt → "🥣 Sang nghe bát xướng"
    bind(mesh) { simple.mesh = mesh; }, // index.js gọi sau khi gộp `parts` thành lưới tĩnh
    hint: () => (!buoi && near() ? 'Space: tham gia buổi bát xướng 🥣' : null),
    update(dt, t) {
      nowT = t;
      if (t > slowAt) { slowAt = t + 0.5; const p = o.pos(), d = p ? Math.hypot(p.x - ZX, p.z - ZZ) : 99;
        if (!npc && d < 30 && Math.abs((p?.y ?? 0) - Y) < 3) buildNpc(); // dựng cô khi tới gần
        const on = !buoi && d <= 6 && Math.abs((p?.y ?? 0) - Y) < 0.6; if (on !== shownTag) { shownTag = on; tag.visible = on; } }
      if (npc) poseNpc(t);
      buoi?.update(dt, t);
    },
  };
}
