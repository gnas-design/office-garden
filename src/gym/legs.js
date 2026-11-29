// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Máy tập chân: 2 máy đạp chân (leg press: ghế ngả 45°, bàn đạp nghiêng, 2 cột tạ) + 1 máy đá đùi (leg extension) ở hàng sau khu Tạ
// sau 3 ghế đẩy tạ (x gx0+16..+22, z gz0+7,0). Dựng trong chunk gym lúc nạp: mesh tĩnh (index.js gộp), vật cản qua nav.block, seat + vùng bấm thêm
// vào mảng seats / seatHits của main.js (tư thế 'legpress' / 'legext' do world.js vẽ, khối A). Người ngồi quay mặt về gương (−z).
// Phần động ("tạ đứng cứng đơ"): bàn đạp + khối tạ máy đạp chân trượt theo độ duỗi chân, tay đòn + con lăn máy đá đùi xoay theo cẳng chân
// khối tạ nhô lên theo lực; suy từ tư thế người đang ngồi (updateLegMachines mỗi khung, index.js) nên máy người khác cũng thấy, 0 tin mạng.
import * as THREE from 'three';
import { std, boxMesh } from '../world.js';

const metal = () => std('#9ca3af', { metalness: 0.7, roughness: 0.35 }), pad = () => std('#b91c1c', { roughness: 0.7 }), dark = () => std('#111827', { roughness: 0.6 });
const put = (g, m, x, y, z, rx = 0) => { m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m; };

export function createLegPress() {
  const g = new THREE.Group();
  put(g, boxMesh(0.72, 0.08, 1.5, metal()), 0, 0.04, 0);
  put(g, boxMesh(0.5, 0.1, 0.5, pad()), 0, 0.42, 0.38);
  put(g, boxMesh(0.5, 0.08, 0.75, pad()), 0, 0.72, 0.68, -0.8); // tựa lưng ngả 45°
  for (const dx of [-0.2, 0.2]) put(g, boxMesh(0.05, 0.05, 1.0, metal()), dx, 0.45, -0.2, -0.3); // ray trượt
  const sled = new THREE.Group(); sled.userData.dynamic = true; sled.position.set(0, 0.7, -0.6); sled.rotation.x = 0.6; g.add(sled); // bàn đạp nghiêng: tâm bám hai bàn chân người tập (updateLegMachines)
  put(sled, boxMesh(0.62, 0.55, 0.06, std('#475569', { roughness: 0.5 })), 0, 0, 0); put(sled, boxMesh(0.66, 0.06, 0.1, std('#f59e0b', { roughness: 0.5 })), 0, -0.28, 0.02); // tấm sáng hơn + gờ cam để thấy trượt
  for (const dx of [-0.2, 0.2]) put(sled, boxMesh(0.06, 0.06, 0.3, metal()), dx, -0.1, 0.17); // khung nối tấm với ray
  const stack = new THREE.Group(); stack.userData.dynamic = true; g.add(stack); // đĩa tạ trên 2 cột: nhô lên khi đẩy
  for (const dx of [-0.42, 0.42]) { put(g, boxMesh(0.16, 0.8, 0.16, dark()), dx, 0.44, -0.45); put(g, boxMesh(0.04, 1.0, 0.04, metal()), dx, 0.5, -0.33); put(stack, boxMesh(0.2, 0.08, 0.2, std('#374151', { roughness: 0.5 })), dx, 0.88, -0.45); } // 2 cột tạ + đĩa
  g.userData.legParts = { kind: 'legpress', sled, stack };
  for (const dx of [-0.3, 0.3]) put(g, boxMesh(0.04, 0.04, 0.3, metal()), dx, 0.55, 0.3); // tay nắm
  return g;
}
export function createLegExtension() {
  const g = new THREE.Group();
  put(g, boxMesh(0.62, 0.06, 1.0, metal()), 0, 0.03, 0);
  put(g, boxMesh(0.06, 0.45, 0.06, metal()), 0, 0.25, 0.1);
  put(g, boxMesh(0.5, 0.1, 0.5, pad()), 0, 0.5, 0.1);
  put(g, boxMesh(0.5, 0.65, 0.08, pad()), 0, 0.88, 0.38);
  // Tay đòn + con lăn: khung `arm` đặt ở gối người tập và xoay cùng cẳng chân (−y dọc cẳng, +z mũi giày); không ai ngồi thì thả thẳng xuống.
  const arm = new THREE.Group(); arm.userData.dynamic = true; arm.position.set(0, 0.5, -0.05); arm.rotation.y = Math.PI; g.add(arm);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 12), std('#f59e0b', { roughness: 0.6 })); roll.rotation.z = Math.PI / 2; put(arm, roll, 0, -0.42, 0.13); // con lăn trước cổ chân
  put(arm, boxMesh(0.04, 0.5, 0.04, metal()), 0.27, -0.22, 0.06); put(arm, boxMesh(0.06, 0.06, 0.06, metal()), 0.27, 0, 0); // tay đòn + trục
  put(g, boxMesh(0.18, 0.9, 0.18, dark()), 0.42, 0.45, 0.32); // cột tạ
  const stack = new THREE.Group(); stack.userData.dynamic = true; g.add(stack); put(stack, boxMesh(0.22, 0.08, 0.22, std('#374151', { roughness: 0.5 })), 0.42, 0.94, 0.32);
  g.userData.legParts = { kind: 'legext', arm, stack };
  for (const dx of [-0.3, 0.3]) put(g, boxMesh(0.04, 0.04, 0.25, metal()), dx, 0.6, 0.1); // tay nắm hai bên
  return g;
}
// Dựng 3 máy vào nhóm `root` (gốc ở gốc toạ độ thế giới để gộp tĩnh), chặn nav, thêm seat + vùng bấm. Trả danh sách seat mới.
const machines = []; // { m (nhóm máy, userData.legParts), seat }
export function mountLegs({ root, scene, nav, seats, seatHits, gx0, gz0 }) {
  const out = [];
  const list = [[createLegPress(), gx0 + 16.0, 'máy đạp chân', 'legpress', 0.5, 0.38], [createLegPress(), gx0 + 18.8, 'máy đạp chân', 'legpress', 0.5, 0.38], [createLegExtension(), gx0 + 21.7, 'máy đá đùi', 'legext', 0.55, 0.1]];
  const z = gz0 + 7.0, box = new THREE.Box3();
  for (const [m, x, name, pose, h, sz] of list) {
    m.position.set(x, 0, z); root.add(m); m.updateMatrixWorld(true);
    box.setFromObject(m); nav.block(box.min.x + 0.05, box.max.x - 0.05, box.min.z + 0.05, box.max.z - 0.05);
    const seat = { x, z: z + sz, rot: Math.PI, h, name, pose }; machines.push({ m, seat });
    seats.push(seat); out.push(seat);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 1.5), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(x, 0.6, z); hit.userData.seat = seat; scene.add(hit); seatHits.push(hit);
  }
  return out;
}

// Mỗi khung: phần động của máy chân bám THẲNG vào chân người đang ngồi ("chân đẩy mà bàn đạp đứng yên"), như thanh ghế tạ bám hai bàn tay
// máy đạp chân: tâm bàn đạp = giữa hai đế giày (gối local (0, −0,52, 0,05)), lùi 4 cm theo pháp tuyến tấm; đĩa tạ nhô theo độ duỗi (tới 40 cm).
// máy đá đùi: khung tay đòn = độ cao / độ sâu + hướng khớp gối của chân đang đá (con lăn luôn trước cổ chân); đĩa tạ nhô tới 30 cm. Không ai ngồi: về chỗ nghỉ.
// Suy từ tư thế (world.js 'legpress' / 'legext') nên máy người khác cũng thấy, 0 tin mạng.
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _qm = new THREE.Quaternion();
const REST_ARM = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0));
export function updateLegMachines(members) {
  for (const { m, seat } of machines) {
    const P = m.userData.legParts; if (!P) continue;
    const who = members.find((x) => x.sitting && x.sitting.pose === seat.pose && Math.abs(x.sitting.x - seat.x) < 0.1 && Math.abs(x.sitting.z - seat.z) < 0.1);
    if (!who) { if (P.kind === 'legpress') { P.sled.position.set(0, 0.7, -0.6); P.stack.position.y = 0; } else { P.arm.position.set(0, 0.5, -0.05); P.arm.quaternion.copy(REST_ARM); P.stack.position.y = 0; } continue; }
    const c = who.ch; c.root.updateMatrixWorld(true); m.updateMatrixWorld(true);
    if (P.kind === 'legpress') {
      c.legL.knee.localToWorld(_a.set(0, -0.52, 0.05)); c.legR.knee.localToWorld(_b.set(0, -0.52, 0.05)); m.worldToLocal(_a.add(_b).multiplyScalar(0.5));
      _n.set(0, Math.sin(0.6), Math.cos(0.6)); // pháp tuyến mặt tấm (về phía người)
      P.sled.position.copy(_a).addScaledVector(_n, -0.04);
      P.stack.position.y = clamp01(1 - (c.legL.knee.rotation.x - 0.1) / 1.7) * 0.4;
    } else {
      const K = (c.legL.knee.rotation.x <= c.legR.knee.rotation.x ? c.legL : c.legR).knee; // chân đang đá (duỗi hơn)
      K.getWorldPosition(_a); m.worldToLocal(_a); P.arm.position.set(0, _a.y, _a.z); // con lăn ngang cả hai chân: giữa máy
      K.getWorldQuaternion(_q); m.getWorldQuaternion(_qm); P.arm.quaternion.copy(_qm.invert().multiply(_q));
      P.stack.position.y = clamp01((1.5 - Math.min(c.legL.knee.rotation.x, c.legR.knee.rotation.x)) / 1.4) * 0.3;
    }
  }
}
