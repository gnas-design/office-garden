// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đồ đội đầu Halloween cho nhân vật người (chunk nạp lười, world.js chỉ gọi fillHat khi avatar.hat bắt đầu bằng 'hw-').
// Mesh low-poly theo brief + phác mockups/halloween-mon-tham-khao.png. Toạ độ theo `head` của
// createCharacter (gốc ở cổ, sọ tâm y 0,2 bán kính R = 0,24, mặt hướng +z, mũ tóc tới y ~0,47). Chỉ vẽ id có trong HATS: id lạ → không vẽ gì (bảo mật).
// Vật liệu dùng chung theo màu (cache C); fillHat dựng mỗi món MỘT lần làm mẫu rồi clone mesh (chung hình học + vật liệu).
import * as THREE from 'three';

const C = {};
/** Vật liệu phẳng dùng chung theo màu; e = cường độ phát sáng (chỉ bí ngô + mắt chuột). */
const M = (c, e) => C[c + (e || '')] ||= new THREE.MeshStandardMaterial({
  color: c, roughness: 0.8, metalness: 0.02, flatShading: true, side: THREE.DoubleSide, ...(e && { emissive: c, emissiveIntensity: e }),
});
const part = (g, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m);
  return m;
};
const cyl = (rt, rb, h, n = 8, open) => new THREE.CylinderGeometry(rt, rb, h, n, 1, open);
const ball = (r, w = 6, h = 5) => new THREE.SphereGeometry(r, w, h);
const cone = (r, h, n = 4) => new THREE.ConeGeometry(r, h, n);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const S = [-1, 1];
/** Mép răng cưa: đẩy đỉnh lẻ của hàng đáy trụ hở lên `d`. */
const jag = (geo, d) => {
  const p = geo.attributes.position, n = geo.parameters.radialSegments + 1;
  for (let i = p.count - n; i < p.count; i++) if ((i % n) & 1) p.setY(i, p.getY(i) + d);
  return geo;
};
/** Sừng lưỡi liềm: chuỗi đoạn trụ thon từ (x,y,z) ra phía `s`, mỗi đoạn [dài, góc so với phương ngang]; đoạn cuối màu chóp `tip`. */
const horn = (g, mat, tip, s, x, y, z, segs, r) => {
  segs.forEach(([L, a], i) => {
    const dx = Math.cos(a) * s, dy = Math.sin(a), r2 = r * (1 - (i + 1) / (segs.length + 0.3));
    part(g, cyl(r2, r, L + 0.02, 6), i < segs.length - 1 ? mat : tip, x + dx * L / 2, y + dy * L / 2, z, 0, 0, Math.atan2(-dx, dy));
    x += dx * L; y += dy * L; r = r2;
  });
};
/** Đầu thú trùm kiểu mascot (trâu / ngựa): sọ thon 4 cạnh (cao `h`) + mõm (kích thước mz, tâm cao my) + mắt đen có đốm trắng + 2 lỗ mũi. */
const beast = (g, skin, snout, o) => {
  const k = M('#0f172a'), w = M('#f8fafc');
  part(g, cyl(0.39, 0.44, o.h, 4), skin, 0, 0.21, -0.01, 0, Math.PI / 4);
  part(g, cyl(o.mz[0] * 0.6, o.mz[0] * 0.7, o.mz[2], 4).rotateY(Math.PI / 4).scale(1, 1, o.mz[1] / o.mz[0]), snout, 0, o.my, 0.23 + o.mz[2] / 2, Math.PI / 2 + o.t);
  for (const s of S) {
    part(g, ball(0.045, 6, 4), k, 0.17 * s, 0.32, 0.29).scale.z = 0.5;
    part(g, ball(0.015, 4, 3), w, 0.15 * s, 0.335, 0.31);
    part(g, box(0.05, 0.035, 0.03), k, 0.06 * s, o.my - o.mz[2] * o.t / 2, 0.24 + o.mz[2] * (1 + Math.cos(o.t)) / 2);
  }
};

// Danh mục đồ đội của người = DỮ LIỆU: { id: { cover?, emoji, name, tag?, desc, build(group, o) } }. Giá + id bán lấy từ pet-worker/src/shop.js (HW_AVATAR, nguồn duy nhất);
// thiết kế đổi món thì sửa bảng này (+ HW_ITEMS ở Worker), khung hộp không đổi. Có trong HW_AVATAR mà chưa có ở đây: hộp hiện 🎁 + id, đội chưa vẽ gì.
// `cover`: mũ trùm, world.js ẩn tóc khi đội (mũ phủ kín sọ 0,24 + tóc 0,27 + mắt / kính). `o.lite`: trâu chỉ sừng + tai, ngựa chỉ bờm + tai (pet không dùng nữa từ 30/10: pet đội bản đầy đủ qua `wearPet`).
export const HATS = {
  'hw-pumpkin': { cover: true, emoji: '🎃', name: 'Đèn bí ngô', tag: '🆕 Mới lên kệ', desc: 'Ai nhìn cũng tưởng bạn là đèn trang trí.', build: (g) => {
    const geo = ball(0.37, 16, 8), p = geo.attributes.position; // 8 múi: cột lẻ thụt vào thành rãnh
    for (let i = 0; i < p.count; i++) if ((i % 17) & 1) { p.setX(i, p.getX(i) * 0.88); p.setZ(i, p.getZ(i) * 0.88); }
    part(g, geo, M('#f97316'), 0, 0.22, 0).scale.set(1.08, 0.85, 1.04);
    part(g, cyl(0.035, 0.055, 0.14, 5), M('#3f6212'), 0.02, 0.58, 0, 0, 0, -0.3);
    const y = M('#fde047', 0.8);
    for (const s of S) part(g, cyl(0.075, 0.075, 0.05, 3), y, 0.12 * s, 0.3, 0.33, Math.PI / 2, 0, Math.PI).scale.z = 0.8;
    part(g, cyl(0.04, 0.04, 0.05, 3), y, 0, 0.21, 0.36, Math.PI / 2);
    for (let i = -2; i <= 2; i++) part(g, cyl(0.045, 0.045, 0.05, 3), y, i * 0.055, 0.12 + (i & 1) * 0.012, 0.345 - i * i * 0.012, Math.PI / 2, 0, (i & 1) * Math.PI);
  } },
  'hw-nonla': { emoji: '🎋', name: 'Nón lá rơm', desc: 'Ra ruộng cũng được, chạy deadline cũng được.', build: (g) => {
    const red = M('#dc2626'), straw = M('#b8964d');
    part(g, cone(0.48, 0.32, 16), M('#d4b36a'), 0, 0.54, 0);
    part(g, jag(cyl(0.48, 0.54, 0.11, 24, true), 0.055), straw, 0, 0.335, 0);
    for (const s of S) {
      part(g, ball(0.05), red, 0.06 * s, 0.71, 0, 0, 0, 0.5 * s).scale.set(1.5, 0.7, 0.6);
      part(g, cyl(0.006, 0.006, 0.36, 3), straw, 0.24 * s, 0.17, 0.04, 0.12, 0, -0.38 * s); // quai
    }
    part(g, ball(0.03, 5, 4), red, 0, 0.71, 0.01);
  } },
  'hw-witch': { emoji: '🧙', name: 'Nón phù thủy', desc: 'Chổi bay để dành cho lần sau.', build: (g) => {
    const k = M('#18181b');
    part(g, cyl(0.46, 0.46, 0.025, 16), k, 0, 0.4, 0);
    part(g, cyl(0.25, 0.27, 0.22, 12), k, 0, 0.5, 0);
    part(g, cyl(0.262, 0.272, 0.07, 12), M('#7e22ce'), 0, 0.44, 0);
    part(g, box(0.09, 0.08, 0.02), M('#facc15'), 0, 0.44, 0.27);
    part(g, cyl(0.13, 0.25, 0.26, 10), k, -0.02, 0.73, -0.01, -0.12, 0, 0.1);
    part(g, cone(0.13, 0.28, 8), k, -0.09, 0.96, -0.06, -0.5, 0, 0.6);
  } },
  'hw-mouse': { emoji: '🐭', name: 'Mũ chuột', desc: 'Chuột văn phòng, mắt đỏ vì OT.', build: (g) => { // mặt chuột nằm trên trán mũ, không che mắt người
    const blue = M('#1e3a4a'), red = M('#dc2626');
    part(g, new THREE.SphereGeometry(0.29, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.37), blue, 0, 0.2, 0);
    part(g, new THREE.SphereGeometry(0.29, 12, 8, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, Math.PI * 0.36, Math.PI * 0.16), blue, 0, 0.2, 0);
    for (const s of S) {
      part(g, new THREE.TorusGeometry(0.1, 0.022, 4, 12), M('#334155'), 0.21 * s, 0.6, -0.03, 0, 0, 0); // thiết kế: tai cao + xa hơn cho khỏi giống mũ bảo hiểm
      part(g, cyl(0.1, 0.1, 0.025, 12), M('#f1f5f9'), 0.21 * s, 0.6, -0.03, Math.PI / 2);
      part(g, ball(0.032), M('#ef4444', 0.3), 0.075 * s, 0.44, 0.205);
      part(g, box(0.035, 0.29, 0.02), red, 0.275 * s, 0.03, 0.08, 0.1);
    }
    part(g, cone(0.055, 0.13), M('#fb923c'), 0, 0.39, 0.26, Math.PI / 2 + 0.5);
  } },
  'hw-bucket': { cover: true, emoji: '🪺', name: 'Thùng tổ chim', desc: 'Trứng chưa nở, deadline đã tới.', build: (g) => { // trùm kín đầu như nón ma (thùng úp, khe mắt), tổ chim trên nóc
    const nest = M('#5c3a1e'), stick = M('#4a2e14');
    part(g, cyl(0.3, 0.33, 0.62, 8, true), M('#8b5a2b'), 0, 0.16, 0, 0, Math.PI / 8);
    part(g, cyl(0.3, 0.3, 0.01, 8), nest, 0, 0.47, 0, 0, Math.PI / 8);
    for (const [y, r] of [[-0.06, 0.325], [0.34, 0.305]]) part(g, cyl(r + 0.004, r + 0.004, 0.035, 8, true), M('#94a3b8'), 0, y, 0, 0, Math.PI / 8);
    for (const sx of [-1, 1]) part(g, new THREE.BoxGeometry(0.11, 0.035, 0.02), M('#111827'), 0.1 * sx, 0.2, 0.315); // khe mắt nhìn ra
    part(g, new THREE.TorusGeometry(0.17, 0.065, 4, 10), nest, 0, 0.52, 0, Math.PI / 2);
    for (const [x, z] of [[-0.06, 0.03], [0.06, 0.03], [0, -0.06]]) part(g, ball(0.06), M('#fef3c7'), x, 0.54, z).scale.y = 1.25;
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4; part(g, cyl(0.012, 0.012, 0.24, 4), stick, Math.sin(a) * 0.22, 0.58, Math.cos(a) * 0.22, Math.cos(a) * 0.8, 0, -Math.sin(a) * 0.8); }
  } },
  'hw-catear': { emoji: '🐱', name: 'Tai mèo lông trắng', desc: 'Meo meo, đừng ai bắt em họp.', build: (g) => {
    const w = M('#f8fafc'), y = M('#eab308');
    part(g, new THREE.TorusGeometry(0.28, 0.028, 4, 14, Math.PI), y, 0, 0.2, 0.03, -0.2);
    for (const s of S) {
      for (const [d, r] of [[0, 0], [0.025, 0.25], [0.045, -0.3]]) part(g, cone(0.12, 0.28, 3), w, (0.16 + d) * s, 0.6 - d, -0.01 - d, 0, r * s, -0.35 * s).scale.z = 0.5; // 3 lớp lông lệch (thiết kế)
      part(g, cone(0.065, 0.17, 3), M('#fbcfe8'), 0.155 * s, 0.58, 0.035, 0, 0, -0.35 * s).scale.z = 0.3;
      part(g, new THREE.IcosahedronGeometry(0.07), w, 0.21 * s, 0.46, 0.02);
    }
    for (let i = 0; i < 3; i++) part(g, new THREE.IcosahedronGeometry(0.075 - i * 0.012), w, 0.04 - i * 0.035, 0.48 + i * 0.03, 0.1 + i * 0.03);
    part(g, ball(0.03, 5, 4), M('#facc15'), 0, 0.41, 0.25);
  } },
  'hw-buffalo': { cover: true, emoji: '🐃', name: 'Đầu trâu', tag: '👑 Món đinh', desc: 'Trâu nào cũng từng là nhân viên.', build: (g, o = {}) => { // mặt nạ trùm trọn đầu kiểu mascot
    const k = M('#374151'), h = M('#4b5563');
    if (!o.lite) {
      beast(g, k, h, { h: 0.56, mz: [0.34, 0.24, 0.2], my: 0.09, t: 0.1 });
      part(g, box(0.3, 0.12, 0.04), M('#fca5a5'), 0, 0.085, 0.435, 0.1);
    }
    for (const s of S) {
      horn(g, h, M('#1f2937'), s, 0.22 * s, 0.42, -0.02, [[0.2, 0.08], [0.18, 0.55], [0.15, 1.45]], 0.068);
      part(g, ball(0.09, 6, 3), k, 0.35 * s, 0.3, 0.02, 0, 0, -0.5 * s).scale.set(1, 0.3, 0.6); // tai lá
    }
  } },
  'hw-horse': { cover: true, emoji: '🐴', name: 'Đầu ngựa', tag: '👑 Món đinh', desc: 'Mã đáo thành công, hay là mã đáo deadline.', build: (g, o = {}) => { // trùm trọn đầu: mõm dài thon + tai nhọn + bờm
    const b = M('#8b5a2b'), mane = M('#3f2a1a');
    if (!o.lite) {
      beast(g, b, M('#a8703f'), { h: 0.6, mz: [0.24, 0.22, 0.42], my: 0.08, t: 0.3 });
      part(g, box(0.07, 0.3, 0.02), M('#f8fafc'), 0, 0.3, 0.315, -0.08);
    }
    for (let i = 0; i < 6; i++) { const a = 0.45 - i * 0.38; part(g, box(0.07, 0.15, 0.13), mane, 0, 0.21 + Math.cos(a) * 0.33, Math.sin(a) * 0.33, a); }
    for (const s of S) part(g, cone(0.065, 0.2, 3), b, 0.15 * s, 0.6, -0.02, 0, 0, -0.18 * s).scale.z = 0.6;
  } },
  'hw-ghost': { cover: true, emoji: '👻', name: 'Nón ma trắng', desc: 'Vải trắng trùm kín, đồng nghiệp không nhận ra.', build: (g) => { // trùm đầu tới vai, mép răng cưa bay nhẹ, 2 đĩa mắt đen
    const w = M('#f8fafc');
    part(g, new THREE.SphereGeometry(0.33, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), w, 0, 0.21, 0);
    part(g, jag(cyl(0.33, 0.45, 0.4, 16, true), 0.08), w, 0, 0.01, 0).userData.flap = 1;
    for (const s of S) part(g, cyl(0.06, 0.06, 0.02, 8), M('#111827'), 0.11 * s, 0.22, 0.33, Math.PI / 2 - 0.3).scale.x = 0.75;
  } },
};

const T = {};
/** Váy ma bay nhẹ ~1 Hz (đổi theo frame kế tiếp, không cần vòng lặp riêng). */
function flap() { this.rotation.y = Math.sin(performance.now() / 160) * 0.06; this.scale.y = 1 + Math.sin(performance.now() / 160 + 1) * 0.05; }
/** Đổ mesh vào group `g` (group rỗng world.js đã gắn vào đầu). An toàn khi nhân vật đã bị gỡ trước lúc chunk về / id lạ. */
// Mũ cho pet (Vườn Pet + xem trước tab Pet, "mũ lệch so với đầu pet, nhất là mèo"): đặt giữa đầu (bù socket:head lệch x của mèo)
// cỡ + dời theo loài, đo trong ?petlab=1 30/10 (nhìn chính diện + nghiêng). [scale, dz, dy] theo hệ toạ độ socket:head.
export const PET_HAT = { cat: [0.32, -0.045, 0], dog: [0.42, -0.07, -0.06], pig: [0.44, 0, 0], goose: [0.32, 0, 0], snake: [0.32, 0, 0], bat: [0.34, 0, -0.02] }; // bat = 🦇 Píp
export function placePetHat(g, sock, sp) { const [k, dz, dy] = PET_HAT[sp] || [0.3, 0, 0]; g.scale.setScalar(k); g.position.set(-sock.position.x, -0.42 * k + dy, dz); }
// Món TRÙM ĐẦU trên pet ("đầu trâu chỉ còn sừng, nón ma như vải dán trán"): bản ĐẦY ĐỦ như người, khối ụp trọn đầu pet.
// Tâm khối đặt vào tâm hộp bao đầu pet (đo một lần mỗi con từ mesh đang hiện dưới nhóm đầu, cả tai / lông / hoa cài, hệ socket:head) nên mọi giống
// cùng loài đều trúng tâm; bảng chỉ giữ cỡ + dời thêm theo loài. Mặt nạ quay theo +z của socket:head (mặt pet). Đo ở ?petlab=1 30/10 (lưới 5 loài × 3 giống).
// PET_COVER[sp] = [scale, dz, dy]: scale = cỡ tối thiểu (đầu to hơn thì wearPet tự nới, xem dưới), dz / dy cộng vào tâm đầu, đơn vị socket:head. Mắt / mõm mặt nạ (người: tâm khối y 0,21, mắt 0,32, mõm 0,09) rơi ngang mắt / mũi pet.
export const PET_COVER = { cat: [0.62, 0.03, 0.01], dog: [0.5, 0.02, 0.01], pig: [0.5, 0.02, 0.01], goose: [0.27, 0.015, 0.0], snake: [0.17, 0.015, 0.0], bat: [0.32, 0.01, 0.0] };
// Thùng tổ chim trên pet = mũ sắt (không trùm mặt): đáy thùng ngang lông mày (trên mắt pet), lộ mắt. [scale, dz, dy] như trên; dy cộng vào đỉnh mắt.
export const PET_HELMET = { cat: [0.48, 0.0, 0.015], dog: [0.42, 0.0, 0.01], pig: [0.42, 0.0, 0.01], goose: [0.18, 0.0, 0.008], snake: [0.17, 0.0, 0.006], bat: [0.22, 0.0, -0.065] }; // bat dy −0,065: mắt Píp to (đốm mắt cao), đo 03/11 cho đáy thùng ngang mắt như mockup (thiết kế ghi 0 khi dựng bằng khối cầu thay đầu)
const PET_HEAD_ONLY = { 'hw-bucket': 1 }; // cover ở người nhưng ở pet là mũ sắt
const HC = 0.21, BUCKET_BOTTOM = -0.15; // tâm khối trùm của mẫu người (y); đáy thùng tổ chim (y)
/** Hộp bao đầu pet trong hệ socket:head (cache trên socket): { c: tâm, s: cỡ, eye: tâm mắt (glint trắng) hoặc null }. */
export function petHeadBox(sock) {
  if (sock.userData.hb) return sock.userData.hb;
  const host = sock.parent, inv = new THREE.Matrix4(), m = new THREE.Matrix4(), v = new THREE.Vector3(), bb = new THREE.Box3(), eb = new THREE.Box3();
  host.updateMatrixWorld(true); sock.updateMatrix();
  inv.copy(host.matrixWorld).invert().premultiply(m.copy(sock.matrix).invert()); // thế giới → socket
  host.traverseVisible((o) => {
    if (!o.isMesh || o.userData.hbSkip || o.name === 'hw-wear' || o.parent?.name === 'hw-wear') return; // hbSkip: khối không tính vào đầu (tai Píp: món trùm vừa khít, tai vẫn lộ)
    const p = o.geometry.attributes.position, st = Math.max(1, (p.count / 3000) | 0), into = o.material?.isMeshBasicMaterial ? eb : bb;
    m.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < p.count; i += st) into.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m));
  });
  if (eb.isEmpty() === false) bb.union(eb);
  return (sock.userData.hb = { c: bb.getCenter(new THREE.Vector3()), s: bb.getSize(new THREE.Vector3()), eye: eb.isEmpty() ? null : eb });
}
/** Đội món `key` (id 'hw-…') lên pet: MỘT hàm cho xem trước tab Pet, Vườn Pet bản gần và màn Đồng hành. Trả về group (đã gắn vào socket). */
export function wearPet(sock, sp, key) {
  const g = new THREE.Group(); g.name = 'hw-wear';
  if (!Object.hasOwn(HATS, key)) return g;
  HATS[key].build(g, { sp }); // bản đầy đủ (bỏ lite)
  if (HATS[key].cover) {
    const hb = petHeadBox(sock), helmet = PET_HEAD_ONLY[key], [k0, dz, dy] = (helmet ? PET_HELMET : PET_COVER)[sp] || (helmet ? [0.45, 0, 0] : [0.55, 0, 0]);
    // cỡ bảng là cỡ tối thiểu; giống đầu bè / mắt lồi (vd trăn Bé Nút) tự nới cho đủ trùm: khối người rộng 0,6, cao 0,56, sâu 0,66 (thùng: rộng 0,66)
    const k = helmet ? Math.max(k0, hb.s.x * 1.1 / 0.66) : Math.max(k0, hb.s.x * 1.15 / 0.6, hb.s.y * 1.05 / 0.56, hb.s.z / 0.66);
    g.scale.setScalar(k);
    if (helmet) g.position.set(hb.c.x, (hb.eye ? hb.eye.max.y : hb.c.y) - BUCKET_BOTTOM * k + dy, hb.c.z + dz);
    else g.position.set(hb.c.x, hb.c.y - HC * k + dy, hb.c.z + dz);
    const box = new THREE.Box3(); // hộp khối trong hệ của g (cho fitPetWear)
    for (const m of g.children) { m.geometry.computeBoundingBox(); m.updateMatrix(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix)); }
    g.userData = { base: g.position.clone(), k, box, head: new THREE.Box3().setFromCenterAndSize(hb.c, hb.s), fit: (root, dt) => fitPetWear(g, root, dt) };
  } else placePetHat(g, sock, sp);
  sock.add(g);
  return g;
}
// Tư thế cúi ăn / ngủ / nằm / hắt xì / rắn nằm: khối trùm to hơn đầu nên có lúc cắm xuống sân. Mỗi khung (chỉ pet bản gần đang đội món trùm)
// đáy khối (8 góc hộp, toạ độ thế giới) thấp hơn mặt sân của pet (y gốc pet; đang bơi là mức chìm) thì nhấc khối lên theo phương đứng đúng phần lún.
// Đầu lộn ngược sát sân (ngửa bụng, lăn bùn, rắn chết giả): cần nhấc quá 90 % khoảng trống trên đỉnh đầu trong khối thì khối phải ẩn tạm. Không tắt bụp
// đo ở cỡ đầy đủ, cần nhấc vượt 55 % mức đó (hoặc đoán theo tốc độ tăng sẽ vượt 100 % trong 0,15 s) là bắt đầu co khối về 0 quanh tâm đầu trong 0,15 s (hết vượt 40 % thì phóng lại 0,15 s)
// lúc co / phóng vẫn nhấc khỏi sân. Máy yếu / reduced-motion: ẩn / hiện ngay.
const _c = new THREE.Vector3(), _w = new THREE.Vector3();
const SNAP = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || (globalThis.navigator?.hardwareConcurrency || 8) <= 4 || (globalThis.navigator?.deviceMemory || 8) <= 4;
const SHRINK_S = 0.15, SHRINK_ON = 0.55, SHRINK_OFF = 0.4;
function spanY(box, mw) { let lo = Infinity, hi = -Infinity; for (let i = 0; i < 8; i++) { _c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(mw); lo = Math.min(lo, _c.y); hi = Math.max(hi, _c.y); } return [lo, hi]; }
export function fitPetWear(g, root, dt = 1 / 60) { // root: gốc pet (cat.root), mặt sân = y của gốc
  const u = g.userData, sock = g.parent; if (!u.base || !sock || !root) return;
  g.position.copy(u.base); g.scale.setScalar(u.k); g.updateWorldMatrix(true, false); // đo ở cỡ đầy đủ
  const ground = root.matrixWorld.elements[13] + 0.005, [lo, hi] = spanY(u.box, g.matrixWorld), [, headHi] = spanY(u.head, sock.matrixWorld);
  const over = (ground - lo) / Math.max(1e-4, (hi - headHi) * 0.9); // > 1: nhấc cho khỏi lún thì khối rời đầu
  const pred = over + Math.max(0, over - (u.over ?? over)) * SHRINK_S / Math.max(dt, 1e-3); u.over = over; // đoán trước 0,15 s (lăn bùn lộn rất nhanh)
  u.tgt = over > SHRINK_ON || pred > 1 ? 0 : over < SHRINK_OFF ? 1 : u.tgt ?? 1;
  u.s = SNAP ? u.tgt : u.tgt > (u.s ?? 1) ? Math.min(u.tgt, u.s + dt / SHRINK_S) : Math.max(u.tgt, (u.s ?? 1) - dt / SHRINK_S);
  if (u.s <= 0) { g.visible = false; return; }
  g.visible = true;
  if (u.s < 1) { const hc = u.head.getCenter(_w); g.position.copy(u.base).sub(hc).multiplyScalar(u.s).add(hc); g.scale.setScalar(u.k * u.s); g.updateWorldMatrix(false, false); } // co quanh tâm đầu
  const [lo2, hi2] = u.s < 1 ? spanY(u.box, g.matrixWorld) : [lo, hi], need = ground - lo2;
  u.overS = need / Math.max(1e-4, (hi2 - headHi) * 0.9);
  if (need > 0) { g.getWorldPosition(_w); _w.y += need; g.position.copy(sock.worldToLocal(_w)); }
}
// Mũ pet ở xa ("đứng xa có pet có mũ pet không"): 1 InstancedMesh nón nhỏ màu theo món cho cả vườn (1 draw call), đầu theo loài (đo ?petlab=1).
const FAR_HEAD = { cat: [0.66, 0.41], dog: [0.9, 0.38], pig: [0.61, 0.39], goose: [0.79, 0.27], snake: [0.87, 0.51] }; // [y, z] trong toạ độ pet
const FAR_COL = { witch: '#1f1b2e', pumpkin: '#f97316', nonla: '#d6b36a', mouse: '#6b7280', ghost: '#f8fafc', bucket: '#8b5a2b', catear: '#f8fafc', buffalo: '#3f3f46', horse: '#7c4a2d' };
export function createFarHats(root, cap) {
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), V = new THREE.Vector3(), C = new THREE.Color(), ONE = new THREE.Vector3(1, 1, 1);
  const mesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.11, 0.22, 7).translate(0, 0.11, 0), new THREE.MeshLambertMaterial(), cap);
  mesh.frustumCulled = false; mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
  for (let i = 0; i < cap; i++) mesh.setMatrixAt(i, ZERO);
  root.add(mesh);
  return {
    set(i, sp, id, pos, quat) { // sp null = ẩn
      const h = sp && FAR_HEAD[sp];
      if (!h) { mesh.setMatrixAt(i, ZERO); return; }
      V.set(0, h[0], h[1]).applyQuaternion(quat).add(pos); M.compose(V, quat, ONE); mesh.setMatrixAt(i, M); mesh.setColorAt(i, C.set(FAR_COL[id.slice(3)] || '#a855f7'));
    },
    commit() { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; },
  };
}
export function fillHat(g, id, o = {}) {
  if (!Object.hasOwn(HATS, id) || !g.parent || g.children.length) return false;
  const k = id + (o.lite ? '~' : '');
  if (!T[k]) HATS[id].build(T[k] = new THREE.Group(), o); // mẫu dựng một lần, các nhân vật clone (chung hình học + vật liệu)
  for (const m of T[k].children) { const c = g.add(m.clone()).children.at(-1); if (m.userData.flap) c.onBeforeRender = flap; }
  return HATS[id].cover ? 'cover' : true; // 'cover': mũ trùm, world.js ẩn tóc
}
