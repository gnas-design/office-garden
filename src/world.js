// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
import * as THREE from 'three';
import { resolveAvatar } from './avatar.js';
import { compactGroups, skinJoints, surfaceMaterial } from './batch.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const std = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...opts });

function mesh(geo, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}
export const boxMesh = (w, h, d, mat) => mesh(new THREE.BoxGeometry(w, h, d), mat);
// Material màu-theo-đỉnh dùng chung cho đồ nhỏ tự gộp (ly, buồng chụp, máy hát): một chương trình shader cho tất cả.
let _smallPaint = null;
const smallPaint = () => (_smallPaint ??= surfaceMaterial(std('#ffffff')));

// ---------------------------------------------------------------------------
// Nhân vật low-poly: pelvis -> spine -> (torso, head, arms); pelvis -> legs.
// Nhân vật nhìn về +z trong local space; tay phải nằm ở phía -x.
// Diện mạo lấy từ avatar (src/avatar.js): người dùng tự chọn, hoặc mặc định theo role.
// ---------------------------------------------------------------------------
const HW_COVER = ['hw-pumpkin', 'hw-buffalo', 'hw-horse', 'hw-ghost', 'hw-bucket']; // giữ khớp cờ cover trong src/season/halloween-hats.js
export function createCharacter(def, role, { seated, avatar } = {}) {
  const av = resolveAvatar(def, avatar);
  const mats = [];
  const M = (c, o) => { const m = std(c, o); mats.push(m); return m; };
  const topColor = av.topColor === 'role' ? role.color : av.topColor;
  const shirt = M(topColor);
  const pants = M(av.pants);
  const skin = M(av.skin, { roughness: 0.6 });
  // Tay áo, cẳng tay, ống quyển có material riêng (cùng màu) để đồ tập tô lại được từng phần (áo ba lỗ, quần đùi…), xem setOutfit.
  const sleeve = M(topColor), shinM = M(av.pants);
  const hair = M(av.hairColor);
  const dark = M('#1f2330');
  const shoeM = M(av.shoes);
  const accent = M(role.color);
  const white = M('#f8fafc');
  const female = av.gender === 'female';
  const tags = {}; // các phần đồ đạc đổi đồ tập thì ẩn đi (mũ, kính, phụ kiện áo, đồ cầm tay)
  const tag = (name, o) => { (tags[name] ||= []).push(o); return o; };
  const build = ({ xslim: 0.74, slim: 0.86, normal: 1, broad: 1.18, xbroad: 1.38 }[av.build] ?? 1) * (female ? 0.92 : 1);
  const gs = gymShape(av.gym), tw = gs.chest * gs.waist; // thân hình gym (avatar.gym, convex/gym.js): chỉ nhân scale lúc dựng; nấc 0 = như cũ
  const scale = ({ xshort: 0.84, short: 0.92, normal: 1, tall: 1.08, xtall: 1.16 }[av.height] ?? 1) * (female ? 0.96 : 1) * gs.h;
  const hipW = female ? 0.16 : 0.13; // nữ: vai hẹp hơn, hông rộng hơn

  const root = new THREE.Group();
  const H = seated ? 0.62 : 0.98;
  const pelvis = new THREE.Group();
  pelvis.position.y = H;
  root.add(pelvis);
  const spine = new THREE.Group();
  spine.scale.setScalar(scale);
  pelvis.add(spine);

  const torso = mesh(new THREE.CapsuleGeometry(0.25, 0.36, 4, 14), shirt);
  torso.position.y = 0.36;
  torso.scale.set(build * tw, 1, 0.8 * build * tw);
  spine.add(torso);
  if (female) {
    // Eo thon: thân trên hơi rộng hơn hông.
    torso.scale.set(build * 0.95 * tw, 1, 0.78 * build * tw);
    const hips = mesh(new THREE.SphereGeometry(0.24, 14, 10), pants);
    hips.position.y = 0.06;
    hips.scale.set(build * 1.1 * gs.waist, 0.5, 0.8 * build * gs.waist);
    spine.add(hips);
  }

  const head = new THREE.Group();
  head.position.y = 0.84;
  spine.add(head);
  const neck = mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 8), skin);
  neck.position.y = -0.04;
  head.add(neck);
  const skull = mesh(new THREE.SphereGeometry(0.24, 20, 16), skin);
  skull.position.y = 0.2;
  head.add(skull);
  const at = (obj, x, y, z) => { obj.position.set(x, y, z); head.add(obj); return obj; };

  // ---- Tóc: mỗi kiểu một hình khối riêng, mũ đội lên trên tóc chứ không che ----
  const hairM = M(av.hairColor, { roughness: 0.9 });
  const hs = HW_COVER.includes(av.hat) ? 'bald' : av.hairStyle; // mũ Halloween trùm đầu: không dựng tóc (tóc gộp vào mesh skinned, ẩn sau không được)
  let hairCap = null; // phần tóc ôm sọ; các khối tóc khác (mái, búi, đuôi ngựa, tóc dài…) ẩn khi đội mũ bơi
  if (hs !== 'bald') {
    // Mũ tóc ôm đỉnh + gáy, dày hơn hộp sọ để nhìn rõ màu.
    const cap = hairCap = at(mesh(new THREE.SphereGeometry(0.27, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM), 0, 0.2, -0.01);
    cap.rotation.x = -0.25;
    // Mái trước (trừ kiểu dựng và xoăn có khối riêng).
    if (!['spiky', 'curly', 'side'].includes(hs)) {
      const fringe = at(boxMesh(0.36, 0.09, 0.1, hairM), 0, 0.37, 0.19);
      fringe.rotation.x = 0.25;
    }
  }
  if (hs === 'side') {
    // Mái lệch: khối tóc vuốt sang một bên, che nửa trán.
    const fringe = at(boxMesh(0.3, 0.1, 0.12, hairM), 0.08, 0.36, 0.19);
    fringe.rotation.set(0.25, 0, -0.45);
    const tip = at(boxMesh(0.12, 0.16, 0.1, hairM), -0.17, 0.3, 0.17);
    tip.rotation.z = 0.35;
  }
  if (hs === 'spiky') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const r = i % 2 ? 0.1 : 0.17;
      const spike = at(mesh(new THREE.ConeGeometry(0.075, 0.26, 6), hairM), Math.cos(a) * r, 0.5, Math.sin(a) * r - 0.03);
      spike.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
    }
  }
  if (hs === 'curly') {
    // Xoăn: nhiều cục tròn phủ quanh đầu, phồng hơn hộp sọ.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, y = i % 2 ? 0.38 : 0.26, r = i % 2 ? 0.19 : 0.27;
      at(mesh(new THREE.SphereGeometry(0.1, 10, 8), hairM), Math.cos(a) * r, y, Math.sin(a) * r - 0.02);
    }
    at(mesh(new THREE.SphereGeometry(0.12, 10, 8), hairM), 0, 0.48, 0);
  }
  if (hs === 'bob') {
    // Bob: tóc ôm hai bên má xuống tới cằm, gáy dày.
    for (const sd of [-1, 1]) at(boxMesh(0.09, 0.42, 0.26, hairM), 0.25 * sd, 0.14, -0.02);
    at(boxMesh(0.5, 0.4, 0.1, hairM), 0, 0.14, -0.22);
  }
  if (hs === 'long') {
    // Dài: tóc xoã sau lưng tới vai và hai lọn trước ngực.
    at(boxMesh(0.5, 0.62, 0.14, hairM), 0, -0.02, -0.19);
    for (const sd of [-1, 1]) at(boxMesh(0.09, 0.5, 0.18, hairM), 0.23 * sd, 0.02, 0.0);
  }
  if (hs === 'bun') at(mesh(new THREE.SphereGeometry(0.13, 12, 10), hairM), 0, 0.46, -0.12);
  if (hs === 'ponytail') {
    at(mesh(new THREE.SphereGeometry(0.08, 10, 8), hairM), 0, 0.28, -0.27); // búi buộc
    const tail = at(mesh(new THREE.CapsuleGeometry(0.065, 0.4, 4, 8), hairM), 0, 0.02, -0.34);
    tail.rotation.x = 0.35;
  }

  // ---- Mắt, miệng, kính, râu ----
  for (const s of [-1, 1]) {
    const x = 0.085 * s;
    if (av.eyes === 'wide') {
      at(mesh(new THREE.SphereGeometry(0.045, 10, 8), white, { cast: false }), x, 0.21, 0.205);
      at(mesh(new THREE.SphereGeometry(0.025, 8, 6), dark, { cast: false }), x, 0.21, 0.245);
    } else if (av.eyes === 'happy') {
      at(mesh(new THREE.TorusGeometry(0.03, 0.009, 4, 10, Math.PI), dark, { cast: false }), x, 0.2, 0.225);
    } else if (av.eyes === 'sleepy') {
      at(boxMesh(0.065, 0.012, 0.01, dark), x, 0.205, 0.232);
    } else {
      at(mesh(new THREE.SphereGeometry(0.028, 8, 6), dark, { cast: false }), x, 0.21, 0.215);
    }
  }
  if (female) {
    for (const sd of [-1, 1]) {
      const lash = at(boxMesh(0.07, 0.012, 0.01, dark), 0.085 * sd, 0.245, 0.228);
      lash.rotation.z = -0.25 * sd;
    }
  }
  if (av.mouth === 'smile') {
    const m = at(mesh(new THREE.TorusGeometry(0.04, 0.009, 4, 12, Math.PI), dark, { cast: false }), 0, 0.12, 0.225);
    m.rotation.z = Math.PI;
  } else if (av.mouth === 'neutral') {
    at(boxMesh(0.07, 0.012, 0.01, dark), 0, 0.105, 0.232);
  } else if (av.mouth === 'open') {
    at(mesh(new THREE.SphereGeometry(0.03, 10, 8), M('#7f1d1d'), { cast: false }), 0, 0.1, 0.222).scale.set(1, 0.8, 0.4);
  }
  if (av.glasses !== 'none') {
    const frame = av.glasses === 'sun' ? dark : M('#2a2f3d');
    for (const s of [-1, 1]) {
      const ring = av.glasses === 'square'
        ? mesh(new THREE.TorusGeometry(0.062, 0.011, 4, 4), frame, { cast: false })
        : mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 16), frame, { cast: false });
      if (av.glasses === 'square') ring.rotation.z = Math.PI / 4;
      tag('glasses', at(ring, 0.085 * s, 0.21, 0.23));
      if (av.glasses === 'sun') tag('glasses', at(mesh(new THREE.CircleGeometry(0.055, 16), M('#111827', { roughness: 0.2 }), { cast: false }), 0.085 * s, 0.21, 0.232));
    }
    tag('glasses', at(boxMesh(0.06, 0.012, 0.01, frame), 0, 0.215, 0.235));
  }
  if (av.beard === 'mustache') at(boxMesh(0.12, 0.025, 0.03, hair), 0, 0.135, 0.225);
  if (av.beard === 'stubble' || av.beard === 'full') {
    const geo = new THREE.SphereGeometry(av.beard === 'full' ? 0.25 : 0.243, 16, 8, Math.PI / 2 - 1.15, 2.3, Math.PI * 0.55, Math.PI * 0.32);
    const mat = av.beard === 'full' ? hair : M(av.hairColor, { transparent: true, opacity: 0.45 });
    at(mesh(geo, mat, { cast: false }), 0, 0.2, 0.005);
  }

  // ---- Mũ / tai nghe ----
  if (av.hat === 'headphones') {
    tag('hat', at(mesh(new THREE.TorusGeometry(0.265, 0.025, 8, 24, Math.PI), dark), 0, 0.22, 0));
    for (const s of [-1, 1]) {
      const cup = tag('hat', at(mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 14), accent), 0.26 * s, 0.2, 0));
      cup.rotation.z = Math.PI / 2;
    }
  }
  if (av.hat === 'cap') {
    const top = tag('hat', at(mesh(new THREE.SphereGeometry(0.285, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), accent), 0, 0.26, 0));
    top.rotation.x = -0.1;
    const brim = tag('hat', at(boxMesh(0.26, 0.02, 0.17, accent), 0, 0.36, 0.3));
    brim.rotation.x = 0.15;
  }
  if (av.hat === 'beanie') {
    tag('hat', at(mesh(new THREE.SphereGeometry(0.29, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), accent), 0, 0.25, 0));
    const rim = tag('hat', at(mesh(new THREE.TorusGeometry(0.275, 0.035, 6, 24), accent), 0, 0.3, 0));
    rim.rotation.x = Math.PI / 2;
    tag('hat', at(mesh(new THREE.SphereGeometry(0.06, 8, 6), white), 0, 0.56, 0));
  }
  if (av.hat === 'beret') {
    // Mũ nồi đội lệch về sau, để lộ mái tóc phía trước.
    const beret = tag('hat', at(mesh(new THREE.CylinderGeometry(0.25, 0.22, 0.08, 20), accent), 0.05, 0.46, -0.08));
    beret.rotation.set(0.25, 0, -0.22);
    tag('hat', at(mesh(new THREE.SphereGeometry(0.035, 8, 6), accent), 0.03, 0.51, -0.08));
  }

  if (typeof av.hat === 'string' && av.hat.startsWith('hw-')) { // đồ đội Halloween: mô hình nạp lười (src/season/halloween-hats.js), group rỗng giữ chỗ
    const hg = tag('hat', at(new THREE.Group(), 0, 0, 0));
    import('./season/halloween-hats.js').then((m) => m.fillHat(hg, av.hat)).catch(() => {});
  }

  // ---- Áo ----
  if (av.top === 'hoodie') {
    const hood = mesh(new THREE.TorusGeometry(0.17, 0.07, 8, 16, Math.PI), shirt);
    hood.position.set(0, 0.7, -0.12);
    hood.rotation.set(-0.3, 0, Math.PI);
    spine.add(tag('extras', hood));
    const pocket = boxMesh(0.26 * build, 0.1, 0.02, M(new THREE.Color(topColor).multiplyScalar(0.8)));
    pocket.position.set(0, 0.2, 0.2 * build);
    spine.add(tag('extras', pocket));
  }
  if (av.top === 'shirt') {
    for (const s of [-1, 1]) {
      const collar = boxMesh(0.09, 0.05, 0.02, white);
      collar.position.set(0.05 * s, 0.73, 0.15);
      collar.rotation.z = 0.5 * s;
      spine.add(tag('extras', collar));
    }
    for (let i = 0; i < 3; i++) {
      const btn = mesh(new THREE.SphereGeometry(0.012, 6, 4), white, { cast: false });
      btn.position.set(0, 0.6 - i * 0.12, 0.205 * build);
      spine.add(tag('extras', btn));
    }
  }
  if (av.top === 'blazer') {
    const inner = boxMesh(0.12, 0.32, 0.02, white);
    inner.position.set(0, 0.52, 0.19 * build);
    spine.add(tag('extras', inner));
    const tie = boxMesh(0.06, 0.28, 0.02, accent);
    tie.position.set(0, 0.5, 0.2 * build + 0.005);
    spine.add(tag('extras', tie));
  }
  if (def.role === 'pm' || def.role === 'qc') {
    const badge = boxMesh(0.1, 0.13, 0.02, white);
    badge.position.set(-0.1, 0.42, 0.21 * build);
    spine.add(tag('extras', badge));
  }

  const longSleeve = av.top === 'hoodie' || av.top === 'blazer';
  const fore = longSleeve ? M(topColor) : M(av.skin, { roughness: 0.6 }); // cẳng tay: tay áo dài hoặc da
  function arm(side) {
    const sh = new THREE.Group();
    sh.position.set(0.31 * side * build * gs.sh, 0.6, 0);
    spine.add(sh);
    const up = mesh(new THREE.CapsuleGeometry(0.075, 0.22, 4, 8), sleeve);
    up.position.y = -0.15; up.scale.set(gs.arm, 1, gs.arm);
    sh.add(up);
    const el = new THREE.Group();
    el.position.y = -0.32;
    sh.add(el);
    const fo = mesh(new THREE.CapsuleGeometry(0.065, 0.2, 4, 8), fore);
    fo.position.y = -0.14; fo.scale.set(gs.arm, 1, gs.arm);
    el.add(fo);
    const hand = mesh(new THREE.SphereGeometry(0.075, 10, 8), skin);
    hand.position.y = -0.3;
    el.add(hand);
    return { sh, el };
  }
  function leg(side) {
    const hip = new THREE.Group();
    hip.position.set(hipW * side * build, 0.02, 0);
    pelvis.add(hip);
    const th = mesh(new THREE.CapsuleGeometry(0.095, 0.28, 4, 8), pants);
    th.position.y = -0.22; th.scale.set(gs.leg * gs.thigh, 1, gs.leg * gs.thigh);
    hip.add(th);
    const knee = new THREE.Group();
    knee.position.y = -0.45;
    hip.add(knee);
    const shin = mesh(new THREE.CapsuleGeometry(0.085, 0.3, 4, 8), shinM);
    shin.position.y = -0.24; shin.scale.set(gs.leg * gs.calf, 1, gs.leg * gs.calf);
    knee.add(shin);
    const foot = boxMesh(0.14, 0.08, 0.24, shoeM);
    foot.position.set(0, -0.48, 0.05);
    knee.add(foot);
    return { hip, knee };
  }
  const armL = arm(1), armR = arm(-1);
  const legL = leg(1), legR = leg(-1);

  // ---- Đồ cầm tay theo role ----
  if (def.role === 'designer' || def.role === 'ba') {
    const pen = mesh(new THREE.CylinderGeometry(0.012, 0.006, 0.22, 6), def.role === 'designer' ? accent : dark);
    pen.position.set(0, -0.34, 0.05);
    pen.rotation.x = 0.7;
    armR.el.add(tag('held', pen));
  }
  // Ly cà phê cầm tay: EM lúc nào cũng cầm ở tay trái; người khác cầm tay phải, chỉ hiện khi đang uống.
  const handMug = createMug('#f8fafc');
  handMug.position.set(0, -0.3, 0.08);
  handMug.rotation.x = Math.PI / 2; // cẳng tay đưa ra trước thì ly đứng thẳng
  handMug.visible = def.role === 'em';
  (def.role === 'em' ? armL : armR).el.add(handMug);
  // Điếu thuốc kẹp ở tay phải, chỉ hiện khi đứng trong khu hút thuốc.
  const cig = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 6), std('#f8fafc'));
  stick.rotation.z = Math.PI / 2;
  cig.add(stick);
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), new THREE.MeshBasicMaterial({ color: '#fb923c' }));
  ember.position.x = -0.055;
  cig.add(ember);
  cig.position.set(0.02, -0.31, 0.1);
  cig.visible = false;
  cig.userData.dynamic = true; // không cho compactGroups gộp vào cẳng tay (nhóm này bật/tắt riêng)
  armR.el.add(cig);
  if (def.role === 'pm') {
    const tablet = boxMesh(0.3, 0.24, 0.02, dark);
    tablet.position.y = -0.4;
    armL.el.add(tag('held', tablet));
  }
  // Cuốn sách mở để nằm đọc trên gối lười (chỉ hiện ở kiểu nằm 'read').
  const book = new THREE.Group();
  const bookCover = M(pickOne(['#b91c1c', '#1d4ed8', '#15803d', '#7c3aed', '#c2410c']));
  for (const sd of [-1, 1]) {
    const half = new THREE.Group();
    half.rotation.y = sd * 0.35;
    const cov = boxMesh(0.2, 0.28, 0.014, bookCover);
    cov.position.x = sd * 0.1;
    half.add(cov);
    const page = boxMesh(0.19, 0.27, 0.012, white);
    page.position.set(sd * 0.1, 0, 0.012);
    half.add(page);
    book.add(half);
  }
  book.position.set(0.14, -0.36, 0.06);
  book.rotation.set(-0.2, 0, 0);
  book.visible = false;
  armR.el.add(book);

  // Vùng click lớn, vô hình — giúp bấm trúng nhân vật dễ hơn.
  const hit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 2.3, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.y = 1.15;
  root.add(hit);

  const c = {
    root, pelvis, spine, head, armL, armR, legL, legR, mats, hit, H, seated, handMug, cig, scale, build, book, lie: null,
    phase: Math.random() * 100,
  };
  // Cả người (mọi khớp, mọi màu đặc) gộp thành 1 SkinnedMesh -> 1 lệnh vẽ; khớp vẫn xoay như cũ (khớp = xương).
  // Phần còn lại (râu lún phún trong suốt…) gộp theo material trong từng khớp.
  root.userData.dynamic = true;
  const joints = [pelvis, spine, head, armL.sh, armL.el, armR.sh, armR.el, legL.hip, legL.knee, legR.hip, legR.knee];
  for (const o of head.children) if (o.material === hairM && o !== hairCap) tag('hairOut', o);
  const skinned = skinJoints(root, joints, surfaceMaterial(M('#ffffff')));
  compactGroups(root);
  // Đồ tập (setOutfit): nhớ vùng đỉnh của áo/quần/giày/tóc và các phần cần ẩn trong mesh gộp; đồ thêm là mesh riêng, ẩn sẵn.
  c.wear = outfitParts(skinned, { shirt, sleeve, fore, pants, shin: shinM, shoe: shoeM, hair: hairM }, tags);
  c.skinColor = av.skin; c.female = female; c.outfit = null; c.mugDefault = def.role === 'em'; // EM luôn cầm ly, trừ lúc mặc đồ tập
  c.tw = tw; c.gs = gs; // cỡ thân cho trang phục mùa (src/season/xmas-outfits.js)
  const gear = (parent, o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); o.userData.dynamic = true; o.visible = false; parent.add(o); return o; };
  const capM = M(SWIM_CAP), goggleM = M('#1e3a8a'), gloveM = M('#dc2626'), bandM = M('#ef4444');
  const swimGear = gear(head, new THREE.Group());
  const dome = mesh(new THREE.SphereGeometry(0.29, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), capM); // mũ bơi trùm tóc
  dome.position.y = 0.2; dome.rotation.x = -0.15; swimGear.add(dome);
  for (const sd of [-1, 1]) { const lens = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12), goggleM); lens.rotation.x = Math.PI / 2; lens.position.set(0.085 * sd, 0.215, 0.225); swimGear.add(lens); }
  const strap = mesh(new THREE.TorusGeometry(0.262, 0.013, 4, 24), goggleM); strap.rotation.x = Math.PI / 2; strap.position.y = 0.215; swimGear.add(strap);
  const glove = (el) => { const g = gear(el, new THREE.Group(), 0, -0.32, 0.02); g.add(mesh(new THREE.SphereGeometry(0.115, 12, 10), gloveM)); const cuff = mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.08, 10), white); cuff.position.y = 0.11; g.add(cuff); return g; };
  const band = gear(head, mesh(new THREE.TorusGeometry(0.272, 0.03, 6, 24), bandM), 0, 0.3, 0); band.rotation.x = Math.PI / 2 - 0.25; // băng đô chạy bộ
  // Quần bơi nam: thân (áo) tô màu da phủ xuống tới giữa hai đùi -> thêm vòng quần quanh hông cho khỏi lộ dải da.
  const trunksM = M(OUTFITS.swim.pants);
  const trunks = gear(spine, mesh(new THREE.CylinderGeometry(0.255, 0.24, 0.2, 16), trunksM), 0, 0.02, 0); trunks.scale.set(build, 1, 0.82 * build);
  // Võ phục: đai thắt ngang eo (nút + 2 dải thả trước bụng), cổ áo chữ V (Taekwondo, Judo), khuy tàu (Vịnh Xuân). Màu / độ rộng theo bộ đồ (setOutfit).
  const beltM = M('#111827'), collarM = M('#111827');
  const belt = gear(spine, new THREE.Group(), 0, 0.07, 0);
  const band2 = mesh(new THREE.TorusGeometry(female ? 0.27 : 0.228, 0.03, 6, 24), beltM); band2.rotation.x = Math.PI / 2; band2.scale.set(build, 0.82 * build, 1.6); belt.add(band2);
  const knotZ = (female ? 0.24 : 0.2) * build;
  const knot = boxMesh(0.07, 0.06, 0.04, beltM); knot.position.z = knotZ; belt.add(knot);
  for (const sd of [-1, 1]) { const tl = boxMesh(0.035, 0.16, 0.015, beltM); tl.position.set(0.03 * sd, -0.09, knotZ + 0.005); tl.rotation.z = 0.15 * sd; belt.add(tl); }
  const chestZ = (y) => Math.sqrt(0.0625 - Math.max(0, y - 0.54) ** 2) * 0.8 * build + 0.008; // mặt trước ngực ở độ cao y (thân là capsule r 0,25)
  const collar = gear(spine, new THREE.Group());
  for (const sd of [-1, 1]) { const b = boxMesh(0.045, 0.24, 0.014, collarM); b.position.set(0.055 * sd, 0.63, chestZ(0.63)); b.rotation.z = -0.42 * sd; collar.add(b); }
  const knots = gear(spine, new THREE.Group());
  for (let i = 0; i < 4; i++) { const y = 0.66 - i * 0.12, k = boxMesh(0.1, 0.02, 0.016, white); k.position.set(0, y, chestZ(y)); knots.add(k); }
  // Logo tròn Vovinam trên ngực trái (đĩa vàng, tâm đỏ).
  const logo = gear(spine, new THREE.Group(), 0.11 * build, 0.6, chestZ(0.6) + 0.004);
  logo.add(mesh(new THREE.CircleGeometry(0.05, 16), M('#facc15'))); const dot = mesh(new THREE.CircleGeometry(0.022, 12), M('#dc2626')); dot.position.z = 0.002; logo.add(dot); logo.rotation.y = 0.35;
  c.gear = { swim: swimGear, gloves: [glove(armL.el), glove(armR.el)], band, bandM, trunks, trunksM, belt, beltM, collar, collarM, knots, logo };
  // Gym nấc 3–4: 6 múi (decal dùng chung, hiện khi bụng lộ: setOutfit), đai / băng đô vàng và vòng sáng (chỉ trong gym: setGymGear). Nấc 0–2 không thêm mesh.
  if (gs.abs) c.gear.abs = gear(spine, new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.24), new THREE.MeshBasicMaterial({ map: absTex(), transparent: true, opacity: gs.abs, depthWrite: false })), 0, 0.3, 0.2 * build * tw * (female ? 0.975 : 1) + 0.006);
  if (gs.gold) {
    const goldM = M('#facc15', { metalness: 0.6, roughness: 0.3 });
    const g = gs.gold === 'belt' ? gear(spine, mesh(new THREE.TorusGeometry(female ? 0.27 : 0.235, 0.04, 6, 24), goldM), 0, 0.07, 0) : gear(head, mesh(new THREE.TorusGeometry(0.272, 0.032, 6, 24), goldM), 0, 0.31, 0);
    g.rotation.x = Math.PI / 2 - (gs.gold === 'belt' ? 0 : 0.25); if (gs.gold === 'belt') g.scale.set(build * tw, 0.82 * build * tw, 1.6);
    c.gymGold = g;
  }
  if (gs.ring) { const r = c.gymRing = gear(root, new THREE.Mesh(new THREE.RingGeometry(0.42, 0.6, 28), new THREE.MeshBasicMaterial({ color: '#a7f3d0', transparent: true, opacity: 0.45, depthWrite: false }))); r.rotation.x = -Math.PI / 2; r.position.y = 0.02; }
  // Nhân vật không đổ bóng vào shadow map (bóng đổ chỉ vẽ lại khi đồ đạc đổi); main.js vẽ bóng giả dưới chân.
  root.traverse((o) => { o.castShadow = false; });
  setStanding(c, !seated);
  // Trang phục mùa cả người (avatar.outfit 'xm-<id>', Noel 03/11): chunk lười tô lại thân + gắn MỘT mesh món kèm (src/season/xmas-outfits.js).
  if (typeof av.outfit === 'string' && av.outfit.startsWith('xm-')) import('./season/xmas-outfits.js').then((m) => m.dress(c, av.outfit, av)).catch(() => {});
  return c;
}

// ---------------------------------------------------------------------------
// Đồ tập theo môn: tô lại màu từng phần trong mesh gộp (áo, tay áo, cẳng tay, quần, ống quyển, giày, tóc), ẩn mũ / kính / phụ kiện áo /
// đồ cầm tay bằng cách dồn đỉnh về một điểm, và bật đồ thêm (mũ + kính bơi, găng, băng đô). Không thêm lệnh vẽ, không gửi gì lên mạng:
// main.js suy ra môn từ tư thế (ghế tập / đang bơi) nên máy người khác cũng thấy cùng bộ đồ.
// 'skin' = màu da (để trần, đi chân đất); 'cap' = màu mũ bơi (tóc giấu trong mũ).
// ---------------------------------------------------------------------------
const SWIM_CAP = '#f8fafc';
const MA_HIDE = ['extras', 'held']; // võ phục chỉ đổi quần áo: giữ nguyên tóc, mũ, kính của nhân vật (bỏ mũ là lộ tóc → như đổi kiểu tóc)
const OUTFITS = {
  swim: { shirt: 'skin', sleeve: 'skin', fore: 'skin', pants: '#1e3a8a', shin: 'skin', shoe: 'skin', hair: 'cap', hide: ['hat', 'extras', 'held', 'glasses', 'hairOut'], gear: ['swim', 'trunks'] },
  swimF: { shirt: '#db2777', sleeve: 'skin', fore: 'skin', pants: '#db2777', shin: 'skin', shoe: 'skin', hair: 'cap', hide: ['hat', 'extras', 'held', 'glasses', 'hairOut'], gear: ['swim'] },
  box: { shirt: '#111827', sleeve: 'skin', fore: 'skin', pants: '#1d4ed8', shin: 'skin', shoe: '#f8fafc', hide: ['hat', 'extras', 'held', 'glasses'], gear: ['gloves'] },
  yoga: { shirt: '#c4b5fd', sleeve: 'skin', fore: 'skin', pants: '#1f2937', shin: '#1f2937', shoe: 'skin', hide: ['hat', 'extras', 'held'], gear: [] },
  cardio: { shirt: '#0ea5e9', sleeve: '#0ea5e9', fore: 'skin', pants: '#111827', shin: 'skin', shoe: '#f8fafc', hide: ['hat', 'extras', 'held'], gear: ['band'] },
  sun: { shirt: 'skin', sleeve: 'skin', fore: 'skin', pants: '#1e3a8a', shin: 'skin', shoe: 'skin', hide: ['hat', 'extras', 'held'], gear: ['trunks'] }, // tắm nắng: đồ bơi, không mũ bơi
  sunF: { shirt: '#db2777', sleeve: 'skin', fore: 'skin', pants: '#db2777', shin: 'skin', shoe: 'skin', hide: ['hat', 'extras', 'held'], gear: [] },
  lift: { shirt: '#374151', sleeve: 'skin', fore: 'skin', pants: '#111827', shin: 'skin', shoe: '#f8fafc', hide: ['hat', 'extras', 'held'], gear: [] },
  // Võ phục theo môn ở võ đài (fight.js outfitOf → 'ma_<môn>'): đi chân đất (trừ Vịnh Xuân giày vải đen); belt / collar / trunks = màu đồ thêm, collarW = bề rộng cổ áo.
  ma_kb: { shirt: 'skin', sleeve: 'skin', fore: 'skin', pants: '#b91c1c', shin: 'skin', shoe: '#f1f5f9', hide: MA_HIDE, gear: ['gloves', 'trunks', 'band'], trunks: '#facc15', gloveS: 1.3, band: '#f8fafc' }, // cởi trần, quần Muay đỏ cạp vàng, găng đỏ to, băng mongkol trên đầu, cổ chân quấn băng trắng
  ma_kbF: { shirt: '#111827', sleeve: 'skin', fore: 'skin', pants: '#b91c1c', shin: 'skin', shoe: '#f1f5f9', hide: MA_HIDE, gear: ['gloves', 'trunks', 'band'], trunks: '#facc15', gloveS: 1.3, band: '#f8fafc' }, // áo thể thao
  ma_karate: { shirt: '#ffffff', sleeve: '#ffffff', fore: 'skin', pants: '#ffffff', shin: '#ffffff', shoe: 'skin', hide: MA_HIDE, gear: ['belt'], belt: '#111827' }, // karategi trắng tinh, tay áo lửng (lộ cẳng tay), đai đen thắt nút buông hai đầu, chân trần
  ma_tkd: { shirt: '#dc2626', sleeve: '#f8fafc', fore: '#f8fafc', pants: '#f8fafc', shin: '#f8fafc', shoe: 'skin', hide: MA_HIDE, gear: ['belt', 'collar'], belt: '#111827', collar: '#111827', collarW: 0.045 }, // dobok trắng cổ chữ V đen + giáp ngực hogu đỏ (thi đấu WT)
  ma_wc: { shirt: '#111827', sleeve: '#111827', fore: '#111827', pants: '#111827', shin: '#111827', shoe: '#0b0f19', hide: MA_HIDE, gear: ['knots'] }, // áo cổ trụ khuy tàu đen
  ma_vvn: { shirt: '#1d4ed8', sleeve: '#1d4ed8', fore: '#1d4ed8', pants: '#1d4ed8', shin: '#1d4ed8', shoe: 'skin', hide: MA_HIDE, gear: ['belt', 'logo'], belt: '#facc15' }, // võ phục xanh dương, hoàng đai, logo tròn ngực trái
  ma_judo: { shirt: '#f3efe4', sleeve: '#f3efe4', fore: '#f3efe4', pants: '#f3efe4', shin: '#f3efe4', shoe: 'skin', hide: MA_HIDE, gear: ['belt', 'collar'], belt: '#111827', collar: '#b8b2a3', collarW: 0.11 }, // judogi vải dày màu ngà, ve áo rất rộng nổi rõ, đai đen (khác dobok Taekwondo: giáp ngực đỏ)
};
function outfitParts(sk, mats, tags) {
  if (!sk) return null;
  const { mesh: sm, ranges } = sk, g = sm.geometry, byMat = {};
  const keyOf = new Map(Object.entries(mats).map(([k, m]) => [m, k]));
  for (const [o, r] of ranges) { const k = keyOf.get(o.material); if (k) (byMat[k] ||= []).push(r); }
  const hide = {};
  for (const [t, list] of Object.entries(tags)) hide[t] = list.map((o) => ranges.get(o) || o); // không gộp được (trong suốt…) thì giữ mesh để bật/tắt
  return { geo: g, byMat, hide, baseColor: g.attributes.color.array.slice(), basePos: g.attributes.position.array.slice() };
}
// kind: 'swim' | 'sun' | 'box' | 'yoga' | 'cardio' | 'lift' | 'ma_<môn võ>' | null (đồ thường). Gọi mỗi khung cũng được (đổi mới làm).
export function setOutfit(c, kind) {
  kind = kind || null;
  if (c.outfit === kind || !c.wear) return;
  c.outfit = kind;
  const w = c.wear, col = w.geo.attributes.color, pos = w.geo.attributes.position;
  col.array.set(w.baseColor);
  pos.array.set(w.basePos);
  const o = kind && OUTFITS[c.female && OUTFITS[kind + 'F'] ? kind + 'F' : kind]; // nữ: bản F nếu có (đồ bơi liền)
  if (o) {
    const tint = new THREE.Color();
    for (const [part, list] of Object.entries(w.byMat)) {
      const v = o[part];
      if (!v) continue;
      tint.set(v === 'skin' ? c.skinColor : v === 'cap' ? SWIM_CAP : v);
      for (const [s, n] of list) for (let i = s; i < s + n; i++) col.setXYZ(i, tint.r, tint.g, tint.b);
    }
  }
  for (const [t, list] of Object.entries(w.hide)) {
    const hidden = !!o?.hide.includes(t);
    for (const r of list) {
      if (!Array.isArray(r)) { r.visible = !hidden; continue; }
      if (!hidden) continue;
      const [s, n] = r, x = pos.getX(s), y = pos.getY(s), z = pos.getZ(s);
      for (let i = s; i < s + n; i++) pos.setXYZ(i, x, y, z); // dồn về 1 điểm = ẩn
    }
  }
  col.needsUpdate = true;
  pos.needsUpdate = true;
  const on = (g) => !!o?.gear.includes(g);
  c.gear.swim.visible = on('swim');
  for (const gl of c.gear.gloves) { gl.visible = on('gloves'); gl.scale.setScalar(o?.gloveS ?? 1); } // găng quyền anh Kickboxing to hơn rõ
  c.gear.band.visible = on('band'); c.gear.bandM.color.set(o?.band || '#ef4444'); // băng đô (chạy bộ) / mongkol (Muay Thái)
  c.gear.trunks.visible = on('trunks');
  if (on('trunks')) c.gear.trunksM.color.set(o.trunks || OUTFITS.swim.pants);
  c.gear.belt.visible = on('belt'); if (o?.belt) c.gear.beltM.color.set(o.belt);
  c.gear.collar.visible = on('collar');
  if (o?.collar) { c.gear.collarM.color.set(o.collar); for (const b of c.gear.collar.children) b.scale.x = (o.collarW ?? 0.045) / 0.045; }
  c.gear.knots.visible = on('knots');
  c.gear.logo.visible = on('logo');
  c.handMug.visible = !o && c.mugDefault; // đang uống thì applyDrink tự bật lại ở khung sau
  if (c.gear.abs) c.gear.abs.visible = !!o && (o.shirt === 'skin' || kind === 'box' || kind === 'lift'); // 6 múi: cởi trần / đồ bơi nam / đấm bốc / tạ ba lỗ
}

// ---------------------------------------------------------------------------
// Thân hình gym 5 nấc. avatar.gym = <m|b|d><nấc 0–4><bậc streak><tuần trọn vẹn><Leg Day>.
// Thân (ngực × eo) chỉ đổi trong ±8 % để ngồi ghế không xuyên; chân to ở nấc cao cho cả 3 hướng.
// ---------------------------------------------------------------------------
export function gymShape(s) {
  const r = { sh: 1, arm: 1, chest: 1, waist: 1, leg: 1, thigh: 1, calf: 1, h: 1, abs: 0, gold: 0, ring: false, t: 0 };
  if (typeof s !== 'string' || !/^[mbd][0-4][0-4][01][01]$/.test(s)) return r;
  const k = s[0], t = r.t = +s[1], i = Math.min(t, 3);
  if (k === 'm') { r.sh = 1 + 0.05 * t; r.arm = 1 + 0.08 * t; r.chest = [1, 1, 1.04, 1.06, 1.08][t]; r.abs = t > 2 ? 0.55 : 0; if (t > 3) r.gold = 'belt'; }
  else if (k === 'b') { r.waist = [1, 0.97, 0.94, 0.92][i]; r.leg = 1 + 0.04 * i; if (t > 1) r.sh = 1.03; r.abs = t > 2 ? 0.3 : 0; }
  else { r.h = 1 + 0.01 * i; if (t > 1) r.arm = r.leg = 1.03; r.ring = t > 2; }
  if (t > 3 && k !== 'm') r.gold = 'band';
  r.thigh = r.calf = [1, 1, 1, 1.06, 1.12][t];
  if (k === 'm' && t > 3) r.thigh *= 1.15; // Đô con nấc 4: không "chân gà"
  if (s[4] === '1') r.thigh *= 1.04; // 🦵 Chưa từng bỏ Leg Day
  return r;
}
let _absTex = null;
function absTex() { // 6 múi: 1 canvas 64 × 64 dùng chung mọi nhân vật
  if (_absTex) return _absTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
  for (let r = 0; r < 3; r++) for (const c of [0, 1]) { x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(8 + c * 26, 4 + r * 20, 22, 17); x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(10 + c * 26, 5 + r * 20, 18, 4); }
  x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(30, 2, 4, 60);
  return (_absTex = new THREE.CanvasTexture(cv));
}
// Đồ gym chỉ hiện khi ở gym (main.js gọi mỗi khung; giống lần trước thì bỏ qua): đai vàng (Đô con nấc 4) / băng đô vàng (2 hướng kia nấc 4),
// vòng sáng dưới chân (Dẻo dai nấc ≥ 3, đứng yên trong gym, máy yếu bỏ), hào quang mờ 10 phút sau ngày 100 % (chỉ nhân vật mình, máy yếu bỏ).
export function setGymGear(c, inGym, { idle = false, aura = false, weak = false } = {}) {
  const k = `${+!!inGym}${+!!idle}${+!!aura}${+!!weak}`; if (c.gymK === k) return; c.gymK = k;
  if (c.gymGold) c.gymGold.visible = !!inGym;
  if (c.gymRing) c.gymRing.visible = !!(inGym && idle && !weak);
  if (aura && !weak && !c.gymAura) { const a = c.gymAura = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.1, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })); a.position.y = 1.05; a.userData.dynamic = true; c.root.add(a); }
  if (c.gymAura) c.gymAura.visible = !!(aura && !weak);
}

// Đổi tư thế đứng / ngồi (khi người dùng tự đi lại rồi quay về chỗ).
export function setStanding(c, standing, seatH) {
  c.standing = standing;
  c.H = standing ? 0.98 : (seatH ?? 0.62);
  c.pelvis.position.y = c.H;
  c.pelvis.position.z = 0; // tư thế 'lean' lùi hông cho người to khỏi lút lan can
  c.headTop = c.H + 1.3 * c.scale;
  // Thoát mọi tư thế nằm (gối lười) / yoga: dựng người lại, cất sách, hết vặn mình.
  c.lie = null;
  c.lieTilt = null;
  c.lean = null;
  c.pelvis.rotation.set(0, 0, 0);
  c.spine.rotation.set(0, 0, 0);
  c.head.rotation.set(0, 0, 0);
  if (c.book) c.book.visible = false;
  for (const l of [c.legL, c.legR]) {
    l.hip.rotation.set(standing ? 0 : -Math.PI / 2, 0, 0);
    l.knee.rotation.set(standing ? 0 : Math.PI / 2, 0, 0);
  }
}

// ---------------------------------------------------------------------------
// Animation: các role giống nhau làm động tác giống nhau (lệch pha ngẫu nhiên).
// ---------------------------------------------------------------------------
// Lan can khu hút thuốc: mặt tựa cao LEAN_RAIL_Y; tư thế 'lean' đặt khuỷu tay ở LEAN_ELBOW_Y (mặt tựa + nửa bề dày cẳng tay).
export const LEAN_RAIL_Y = 1.17;
// Các kiểu đứng ở lan can (c.lean); thứ tự này là mã gửi kèm vị trí (main.js sitOn), chỉ thêm vào cuối.
export const LEAN_STYLES = ['front', 'back', 'side', 'foot'];
const LEAN_ELBOW_Y = LEAN_RAIL_Y + 0.085; // + bán kính cẳng tay 0.065 và 0.02 cho cẳng tay/bàn tay khỏi lún mặt tựa
// boosted: vừa uống cà phê -> làm liên tục, không dừng nghỉ.
// run (0..1): mức chạy khi đang đi (walker/hop), 1 = chạy hẳn: bước nhanh và rộng ~1,8 lần, người đổ tới ~10°, khuỷu gập đánh mạnh.
// Pose võ đài nằm ở src/fightPose.js (chunk võ đài, C-3 29/10); fight.js gắn hàm vẽ vào đây lúc nạp.
let fightPoseImpl = null;
export const setFightPose = (fn) => { fightPoseImpl = fn; };
export function animateCharacter(c, roleKey, t, walking, boosted = false, run = 0) {
  const tt = t + c.phase;
  const s = Math.sin;
  const { head, armL, armR, spine, pelvis } = c;
  if (roleKey.startsWith('f_')) return fightPoseImpl?.(c, roleKey.slice(2), c.fightU ?? 0, tt); // pose võ đài: src/fightPose.js (fight.js gắn bằng setFightPose)

  switch (roleKey) {
    case 'dev': {
      // Gõ phím liên tục, thỉnh thoảng dừng lại suy nghĩ.
      const typing = boosted || s(tt * 0.45) > -0.55 ? 1 : 0;
      armL.sh.rotation.set(-0.62 + s(tt * 17) * 0.07 * typing, 0, -0.14);
      armL.el.rotation.x = -0.95 + s(tt * 21) * 0.12 * typing;
      armR.sh.rotation.set(-0.62 + s(tt * 19 + 1) * 0.07 * typing, 0, 0.14);
      armR.el.rotation.x = -0.95 + s(tt * 23 + 2) * 0.12 * typing;
      head.rotation.set(0.12 + s(tt * 3) * 0.03 * typing, typing ? 0 : s(tt * 1.2) * 0.3, typing ? 0 : 0.1);
      spine.rotation.x = 0.06;
      break;
    }
    case 'designer': {
      // Vẽ vòng tròn trên bảng vẽ điện tử.
      armR.sh.rotation.set(-0.72 + s(tt * 3) * 0.12, 0, 0.1 + Math.cos(tt * 3) * 0.12);
      armR.el.rotation.x = -0.85;
      armL.sh.rotation.set(-0.5, 0, -0.12);
      armL.el.rotation.x = -1.0;
      head.rotation.set(0.25, s(tt * 0.7) * 0.15, s(tt * 0.5) * 0.12);
      spine.rotation.x = 0.1;
      break;
    }
    case 'qc': {
      // Gõ phím chạy thử, chốc chốc ngừng tay nhìn kỹ màn hình (chồm người tới, đầu nghiêng nhẹ). Kính lúp cầm tay đã bỏ 27/10/2026.
      const check = !boosted && s(tt * 0.4) > 0.6; // boost (cà phê): gõ liên tục như dev
      const k = check ? 0 : 1;
      armL.sh.rotation.set(-0.62 + s(tt * 16) * 0.07 * k, 0, -0.14);
      armL.el.rotation.x = -0.95 + s(tt * 20) * 0.12 * k;
      armR.sh.rotation.set(-0.62 + s(tt * 18 + 1) * 0.07 * k, 0, 0.14);
      armR.el.rotation.x = -0.95 + s(tt * 22 + 2) * 0.12 * k;
      head.rotation.set(check ? 0.2 : 0.1 + s(tt * 3) * 0.03, 0, check ? s(tt * 0.8) * 0.08 : 0);
      spine.rotation.x = check ? 0.18 : 0.08;
      break;
    }
    case 'ba': {
      // Ghi chép, thỉnh thoảng ngẩng lên nhìn màn hình.
      const look = s(tt * 0.35) > 0.7;
      armR.sh.rotation.set(-0.7, 0, 0.12 + s(tt * 1.1) * 0.08);
      armR.el.rotation.x = -0.85 + (look ? 0 : s(tt * 11) * 0.06);
      armL.sh.rotation.set(-0.55, 0, -0.2);
      armL.el.rotation.x = -1.1;
      head.rotation.set(look ? -0.05 : 0.38 + s(tt * 2) * 0.04, 0, 0);
      spine.rotation.x = look ? 0.02 : 0.12;
      break;
    }
    case 'pdm': {
      // Review thiết kế: lúc ngả người chống cằm suy nghĩ, lúc chồm tới chỉ vào màn hình góp ý.
      const thinking = s(tt * 0.3) > 0;
      if (thinking) {
        armR.sh.rotation.set(-1.0, 0, 0.35);
        armR.el.rotation.x = -2.0;
        head.rotation.set(0.05, 0, s(tt * 0.6) * 0.12);
        spine.rotation.x = -0.06;
      } else {
        armR.sh.rotation.set(-1.35 + s(tt * 2.2) * 0.1, 0, 0.12 + s(tt * 1.1) * 0.08);
        armR.el.rotation.x = -0.2;
        head.rotation.set(0.1 + s(tt * 3) * 0.06, 0, 0);
        spine.rotation.x = 0.14;
      }
      armL.sh.rotation.set(-0.6, 0, -0.12);
      armL.el.rotation.x = -1.0 + (thinking ? 0 : s(tt * 5) * 0.05);
      break;
    }
    case 'em': {
      // Gõ phím review code, thỉnh thoảng nhấp cà phê và quay sang nhìn team.
      const sip = !boosted && tt % 9 < 1.6;
      const lookTeam = s(tt * 0.5) > 0.8;
      armR.sh.rotation.set(-0.62 + s(tt * 15) * 0.06, 0, 0.14);
      armR.el.rotation.x = -0.95 + s(tt * 19) * 0.1;
      if (sip) {
        armL.sh.rotation.set(-0.95, 0, -0.35);
        armL.el.rotation.x = -2.1;
        head.rotation.set(-0.15, 0, 0);
      } else {
        armL.sh.rotation.set(-0.62 + s(tt * 17 + 1) * 0.06, 0, -0.14);
        armL.el.rotation.x = -0.95 + s(tt * 21) * 0.1;
        head.rotation.set(0.1, lookTeam ? 0.6 : 0, 0);
      }
      spine.rotation.x = 0.05;
      break;
    }
    case 'relax': {
      // Ngồi ghế thư giãn: tay đặt lên đùi, thỉnh thoảng nhìn quanh, gật gù.
      armL.sh.rotation.set(-0.35 + s(tt * 0.9) * 0.03, 0, -0.25);
      armR.sh.rotation.set(-0.35 - s(tt * 0.9) * 0.03, 0, 0.25);
      armL.el.rotation.x = armR.el.rotation.x = -0.9;
      head.rotation.set(0.05 + s(tt * 0.7) * 0.05, s(tt * 0.35) * 0.45, 0);
      spine.rotation.set(-0.08, 0, 0);
      break;
    }
    case 'coolsit': {
      // Ngồi ghế băng kiểu ngầu: ngả lưng, dang chân, một chân duỗi, tay trái vắt lên lưng ghế, tay phải rít thuốc.
      const { legL: L, legR: R } = c;
      pelvis.position.y = c.H;
      spine.rotation.set(-0.28, s(tt * 0.3) * 0.08, 0);
      L.hip.rotation.set(-1.15, 0, 0.42); L.knee.rotation.set(0.35, 0, 0); // chân trái duỗi ra trước, dang rộng
      R.hip.rotation.set(-Math.PI / 2, 0, -0.5); R.knee.rotation.set(Math.PI / 2 - 0.1, 0, 0); // chân phải dang ngang, bàn chân chạm đất
      armL.sh.rotation.set(0.55, 0, 1.35); armL.el.rotation.x = -0.35; // tay trái vắt lên lưng ghế
      const cyc = (tt * 0.2) % 1, up = cyc < 0.3 ? Math.sin((cyc / 0.3) * Math.PI) : 0;
      armR.sh.rotation.set(-0.25 - up * 1.05, 0, 0.45 - up * 0.3);
      armR.el.rotation.x = -0.9 - up * 1.5;
      head.rotation.set(-0.2 - 0.1 * up, 0.25 + s(tt * 0.35) * 0.3, -0.08);
      break;
    }
    case 'swim': {
      // Bơi sải: người nằm sấp dọc hướng đi (+z), tay quạt luân phiên, chân đập, đầu ngẩng thở.
      const wv = tt * 6;
      pelvis.position.y = c.H;
      pelvis.rotation.set(Math.PI / 2 - 0.12, 0, s(wv * 0.5) * 0.08);
      spine.rotation.set(0.05, 0, 0);
      head.rotation.set(-1.0 + s(wv * 0.5) * 0.15, s(wv * 0.5) * 0.4, 0);
      armL.sh.rotation.set(-1.6 + s(wv) * 1.6, 0, 0.25);
      armR.sh.rotation.set(-1.6 - s(wv) * 1.6, 0, -0.25);
      armL.el.rotation.x = armR.el.rotation.x = -0.4;
      c.legL.hip.rotation.set(s(wv * 2) * 0.3, 0, 0.05);
      c.legR.hip.rotation.set(-s(wv * 2) * 0.3, 0, -0.05);
      c.legL.knee.rotation.set(0.25 + Math.max(0, s(wv * 2)) * 0.3, 0, 0);
      c.legR.knee.rotation.set(0.25 + Math.max(0, -s(wv * 2)) * 0.3, 0, 0);
      break;
    }
    case 'cycle': {
      // Đạp xe tập: ngồi hơi chồm, tay nắm ghi-đông, chân đạp vòng.
      const wv = tt * 7;
      pelvis.position.y = c.H;
      spine.rotation.set(0.35, 0, 0);
      head.rotation.set(-0.25, 0, 0);
      armL.sh.rotation.set(-1.1, 0, -0.2); armR.sh.rotation.set(-1.1, 0, 0.2);
      armL.el.rotation.x = armR.el.rotation.x = -0.4;
      c.legL.hip.rotation.set(-Math.PI / 2 + 0.5 + s(wv) * 0.35, 0, 0); c.legL.knee.rotation.set(1.1 - s(wv) * 0.5, 0, 0);
      c.legR.hip.rotation.set(-Math.PI / 2 + 0.5 - s(wv) * 0.35, 0, 0); c.legR.knee.rotation.set(1.1 + s(wv) * 0.5, 0, 0);
      break;
    }
    case 'quy': {
      // Đảo Đền: quỳ bồ đoàn, hai tay cầm ống xăm trước ngực; c.quyK (−1..1, src/den/index.js) = nhịp lắc, vai cộng ±0,35
      const k = c.quyK || 0;
      pelvis.position.y = c.H; spine.rotation.set(0.12, 0, 0); head.rotation.set(0.15, 0, 0);
      for (const l of [c.legL, c.legR]) { l.hip.rotation.set(-0.25, 0, 0); l.knee.rotation.set(1.75, 0, 0); }
      armL.sh.rotation.set(-1.05 - k * 0.35, 0, -0.35); armR.sh.rotation.set(-1.25 - k * 0.35, 0, 0.35);
      armL.el.rotation.x = armR.el.rotation.x = -0.55;
      break;
    }
    case 'row': {
      // Máy chèo: kéo tay về rồi duỗi, thân ngả ra sau theo nhịp, chân co duỗi.
      const k = (s(tt * 2.2) + 1) / 2; // 0 duỗi tới trước, 1 kéo về
      pelvis.position.y = c.H;
      spine.rotation.set(0.35 - k * 0.6, 0, 0);
      head.rotation.set(-0.2, 0, 0);
      armL.sh.rotation.set(-1.4 + k * 0.9, 0, -0.15); armR.sh.rotation.set(-1.4 + k * 0.9, 0, 0.15);
      armL.el.rotation.x = armR.el.rotation.x = -0.2 - k * 1.3;
      c.legL.hip.rotation.set(-Math.PI / 2 + 0.2 + k * 0.6, 0, 0.1); c.legR.hip.rotation.set(-Math.PI / 2 + 0.2 + k * 0.6, 0, -0.1);
      c.legL.knee.rotation.set(0.3 + (1 - k) * 1.2, 0, 0); c.legR.knee.rotation.set(0.3 + (1 - k) * 1.2, 0, 0);
      break;
    }
    case 'box': {
      // Đấm bao cát: hai tay thủ, luân phiên tung đấm thẳng, chân nhún. "người khác nhìn đấm nhanh quá": nhịp 5 → 3 rad/s (chậm ~1,7 lần
      // ~1 cú / giây), tay lao nhanh rồi rút chậm (bình phương phần dương) cho rõ lực; gym/index.js (d.punch → animT) dùng cùng hệ số 3.
      const wv = tt * 3;
      const jab = Math.max(0, s(wv)) ** 2, cross = Math.max(0, -s(wv)) ** 2;
      for (const l of [c.legL, c.legR]) { l.hip.rotation.x *= 0.85; l.knee.rotation.x *= 0.85; }
      c.legL.hip.rotation.set(0.15, 0, 0.12); c.legR.hip.rotation.set(-0.15, 0, -0.12);
      pelvis.position.y = c.H - 0.04 + Math.abs(s(wv * 0.5)) * 0.03;
      spine.rotation.set(0.15, (jab - cross) * 0.25, 0);
      head.rotation.set(-0.1, 0, 0);
      armL.sh.rotation.set(-1.2 - jab * 0.6, 0, -0.3); armL.el.rotation.x = -2.0 + jab * 1.9;
      armR.sh.rotation.set(-1.2 - cross * 0.6, 0, 0.3); armR.el.rotation.x = -2.0 + cross * 1.9;
      break;
    }
    case 'yogamat': {
      // Tập yoga trên thảm: xoay vòng 3 tư thế, mỗi tư thế ~5 giây, chuyển mượt.
      const cyc = (tt * 0.07) % 1, ph = cyc * 3, idx = Math.floor(ph), u = ph - idx, ease = u < 0.15 ? u / 0.15 : u > 0.85 ? (1 - u) / 0.15 : 1;
      pelvis.position.y = c.H;
      if (idx === 0) {
        // Chiến binh: chân trước gập, chân sau duỗi, hai tay dang ngang.
        c.legL.hip.rotation.set(-0.9 * ease, 0, 0.1); c.legL.knee.rotation.set(1.0 * ease, 0, 0);
        c.legR.hip.rotation.set(0.6 * ease, 0, -0.1); c.legR.knee.rotation.set(0, 0, 0);
        armL.sh.rotation.set(0, 0, 1.5 * ease); armR.sh.rotation.set(0, 0, -1.5 * ease);
        armL.el.rotation.x = armR.el.rotation.x = -0.05;
        spine.rotation.set(0, 0.4 * ease, 0); head.rotation.set(0, 0.6 * ease, 0);
        pelvis.position.y = c.H - 0.22 * ease;
      } else if (idx === 1) {
        // Cây: đứng một chân, chân kia co gác, hai tay chắp trên đầu.
        c.legL.hip.rotation.set(0, 0, 0); c.legL.knee.rotation.set(0, 0, 0);
        c.legR.hip.rotation.set(-0.3 * ease, 0, -1.1 * ease); c.legR.knee.rotation.set(1.9 * ease, 0, 0);
        armL.sh.rotation.set(-2.9 * ease, 0, 0.45 * ease); armR.sh.rotation.set(-2.9 * ease, 0, -0.45 * ease);
        armL.el.rotation.x = armR.el.rotation.x = -0.35 * ease;
        spine.rotation.set(0, 0, 0); head.rotation.set(-0.15 * ease, 0, 0);
        pelvis.position.y = c.H + s(tt * 2) * 0.01;
      } else {
        // Gập người vươn tay chạm chân rồi ngả ra sau.
        const b = (s(tt * 1.2) + 1) / 2;
        c.legL.hip.rotation.set(0, 0, 0.25 * ease); c.legR.hip.rotation.set(0, 0, -0.25 * ease);
        c.legL.knee.rotation.set(0, 0, 0); c.legR.knee.rotation.set(0, 0, 0);
        spine.rotation.set((1.1 * b - 0.25) * ease, 0, 0);
        armL.sh.rotation.set((-2.6 + b * 1.2) * ease, 0, -0.2); armR.sh.rotation.set((-2.6 + b * 1.2) * ease, 0, 0.2);
        armL.el.rotation.x = armR.el.rotation.x = -0.1;
        head.rotation.set((0.3 * b - 0.3) * ease, 0, 0);
      }
      break;
    }
    case 'scoop': {
      // Dọn phân ở Vườn Pet (thiết kế 6.1b): khom người, gối chùng, hai tay chụm phía trước vung xúc nhanh (0,6–0,9 s).
      const w = s(tt * 10);
      pelvis.position.y = c.H - 0.14;
      spine.rotation.set(0.7, 0, 0);
      head.rotation.set(-0.3, 0, 0);
      c.legL.hip.rotation.set(-0.55, 0, 0.1); c.legR.hip.rotation.set(-0.35, 0, -0.1);
      c.legL.knee.rotation.set(0.8, 0, 0); c.legR.knee.rotation.set(0.6, 0, 0);
      armL.sh.rotation.set(-1.15 - 0.45 * w, 0, -0.15); armR.sh.rotation.set(-1.0 - 0.45 * w, 0, 0.15); // âm = vung ra trước (thân đã cúi 0,7)
      armL.el.rotation.x = armR.el.rotation.x = -0.35;
      break;
    }
    case 'farmSow': case 'farmWater': case 'farmFert': case 'farmPick': case 'farmHoe': {
      // 🌾 Nông Trại (ui-v2/20–23, 17): động tác 3 khung chuẩn bị → làm → xong trong c.farmDur ms từ c.farmAt (performance.now); hiệu ứng luống ở src/farm/index.js.
      // Số góc theo ghi chú dưới từng khung mockup (độ → radian; âm = đưa ra trước). Chân mặc định đứng; ngồi xổm (thu) gập gối.
      const u = Math.min(1, Math.max(0, (performance.now() - (c.farmAt || 0)) / (c.farmDur || 900))), D = Math.PI / 180;
      const ph = (a, b) => Math.min(1, Math.max(0, (u - a) / (b - a))), sm = (x) => x * x * (3 - 2 * x); // 0..1 trong đoạn [a, b], làm mượt
      const k1 = sm(ph(0, 0.22)), k3 = sm(ph(0.8, 1)), on = k1 * (1 - k3); // vào tư thế · ra tư thế
      pelvis.position.y = c.H; pelvis.rotation.set(0, 0, 0);
      c.legL.hip.rotation.set(0, 0, 0.04); c.legR.hip.rotation.set(0, 0, -0.04); c.legL.knee.rotation.set(0, 0, 0); c.legR.knee.rotation.set(0, 0, 0);
      armL.sh.rotation.set(0, 0, -0.08); armR.sh.rotation.set(0, 0, 0.08); armL.el.rotation.x = armR.el.rotation.x = -0.15;
      spine.rotation.set(0, 0, 0); head.rotation.set(0, 0, 0);
      if (roleKey === 'farmSow') { // ảnh 20: tay trái ôm túi hạt trước bụng, tay phải bốc hạt rồi vung rắc 2 lần, cúi 15°
        const w = s(ph(0.25, 0.8) * Math.PI * 4);
        spine.rotation.x = 15 * D * on; head.rotation.x = 12 * D * on;
        armL.sh.rotation.set(-45 * D * on, 0, -0.1); armL.el.rotation.x = -80 * D * on;
        armR.sh.rotation.set((-35 - 30 * Math.max(0, w)) * D * on, 0, 0.12 + 0.15 * on); armR.el.rotation.x = (-30 - 25 * Math.max(0, -w)) * D * on;
      } else if (roleKey === 'farmWater') { // ảnh 21: hai vai đưa trước 45°, nghiêng bình 40° (thân ngả 10°), rồi hạ
        spine.rotation.x = 10 * D * sm(ph(0.25, 0.4)) * (1 - k3); head.rotation.x = 15 * D * on;
        armR.sh.rotation.set(-45 * D * on, 0, 0.1); armR.el.rotation.x = (-40 * D) * on; armR.sh.rotation.z = 0.1 - 0.35 * sm(ph(0.25, 0.45)) * (1 - k3);
        armL.sh.rotation.set(-35 * D * on, 0, -0.1); armL.el.rotation.x = -50 * D * on;
      } else if (roleKey === 'farmFert') { // ảnh 22: ôm bao bên trái, tay phải xúc rồi rắc, cúi 20°
        const w = s(ph(0.3, 0.8) * Math.PI * 3);
        spine.rotation.x = 20 * D * on; head.rotation.x = 15 * D * on;
        armL.sh.rotation.set(-30 * D * on, 0, -0.25 * on); armL.el.rotation.x = -90 * D * on;
        armR.sh.rotation.set((-50 - 25 * w) * D * on, 0, 0.12); armR.el.rotation.x = (-35 + 15 * w) * D * on;
      } else if (roleKey === 'farmPick') { // ảnh 23: ngồi xổm (hông 70°, gối 110°), tay phải với hái, ném qua vai vào giỏ lưng
        const sq = sm(ph(0, 0.25)) * (1 - k3), toss = sm(ph(0.55, 0.75)) * (1 - k3);
        pelvis.position.y = c.H - 0.32 * sq; spine.rotation.x = 25 * D * sq * (1 - toss) - 10 * D * toss; head.rotation.x = 15 * D * sq;
        c.legL.hip.rotation.set(-70 * D * sq, 0, 0.12); c.legR.hip.rotation.set(-70 * D * sq, 0, -0.12); c.legL.knee.rotation.x = c.legR.knee.rotation.x = 110 * D * sq;
        armR.sh.rotation.set((-60 * (1 - toss) - 150 * toss) * D * on, 0, 0.12); armR.el.rotation.x = (-20 - 60 * toss) * D * on;
        armL.sh.rotation.set(-30 * D * sq, 0, -0.15); armL.el.rotation.x = -30 * D * sq;
      } else { // farmHoe — ảnh 17: hai tay giơ cuốc qua đầu rồi bổ xuống 2 nhát, cúi 25°
        const ch = s(ph(0.2, 0.85) * Math.PI * 2), up = (1 - ch) / 2; // 2 nhát
        spine.rotation.x = (25 * (1 - up) - 5 * up) * D * on; head.rotation.x = 10 * D * on;
        for (const a of [armL, armR]) { a.sh.rotation.x = (-60 - 100 * up) * D * on; a.el.rotation.x = -25 * D * on; }
        armL.sh.rotation.z = -0.05; armR.sh.rotation.z = 0.05;
        c.legL.hip.rotation.x = -18 * D * on; c.legR.hip.rotation.x = 10 * D * on; c.legL.knee.rotation.x = 15 * D * on;
      }
      break;
    }
    case 'crouch': {
      // Đứng trên bục chuẩn bị nhảy: khom người, tay vươn tới trước, gối chùng, hơi nhún.
      const k = 0.85 + s(tt * 3) * 0.05;
      pelvis.position.y = c.H - 0.32 * k;
      spine.rotation.set(0.95, 0, 0);
      head.rotation.set(-0.55, 0, 0);
      c.legL.hip.rotation.set(-1.1 * k, 0, 0.15); c.legR.hip.rotation.set(-1.0 * k, 0, -0.15);
      c.legL.knee.rotation.set(1.5 * k, 0, 0); c.legR.knee.rotation.set(1.45 * k, 0, 0);
      armL.sh.rotation.set(0.6, 0, -0.25); armR.sh.rotation.set(0.6, 0, 0.25);
      armL.el.rotation.x = armR.el.rotation.x = -0.15;
      break;
    }
    case 'dive': {
      // Lao xuống nước: thân duỗi thẳng, hai tay chụm trước đầu, chân khép (thân nghiêng do pelvis xoay theo c.diveTilt).
      pelvis.position.y = c.H;
      pelvis.rotation.set(c.diveTilt ?? 0.6, 0, 0);
      spine.rotation.set(0, 0, 0);
      head.rotation.set(-0.5, 0, 0);
      armL.sh.rotation.set(-3.0, 0, 0.12); armR.sh.rotation.set(-3.0, 0, -0.12);
      armL.el.rotation.x = armR.el.rotation.x = -0.05;
      c.legL.hip.rotation.set(0.05, 0, 0.03); c.legR.hip.rotation.set(0.05, 0, -0.03);
      c.legL.knee.rotation.set(0, 0, 0); c.legR.knee.rotation.set(0, 0, 0);
      break;
    }
    case 'bounce': {
      // Nhún trên mũi ván: c.bounceP 0..1 mỗi nhịp; 0–0,3 nhún xuống (khuỵu gối, tay đánh ra sau), 0,3–1 bật lên (duỗi chân, vung tay lên đầu).
      const p = c.bounceP ?? 0, press = p < 0.3 ? Math.sin((p / 0.3) * Math.PI) : 0, fly = p >= 0.3 ? Math.sin(((p - 0.3) / 0.7) * Math.PI) : 0;
      pelvis.position.y = c.H - 0.18 * press;
      pelvis.rotation.set(0, 0, 0);
      spine.rotation.set(0.25 * press, 0, 0);
      head.rotation.set(-0.1, 0, 0);
      c.legL.hip.rotation.set(-0.7 * press, 0, 0.05); c.legR.hip.rotation.set(-0.7 * press, 0, -0.05);
      c.legL.knee.rotation.set(1.3 * press, 0, 0); c.legR.knee.rotation.set(1.3 * press, 0, 0);
      armL.sh.rotation.set(0.5 * press - 2.9 * fly, 0, 0.12); armR.sh.rotation.set(0.5 * press - 2.9 * fly, 0, -0.12);
      armL.el.rotation.x = armR.el.rotation.x = -0.1;
      break;
    }
    case 'flip': {
      // Nhào lộn trên không: cả người xoay quanh hông theo c.flip (rad, xoay tới trước); c.tuck 0 = duỗi thẳng tay qua đầu, 1 = ôm gối.
      const k = c.tuck ?? 0;
      pelvis.position.y = c.H;
      pelvis.rotation.set(c.flip ?? 0, 0, 0);
      spine.rotation.set(0.45 * k, 0, 0);
      head.rotation.set(-0.5 + 0.8 * k, 0, 0);
      c.legL.hip.rotation.set(0.05 - 2.0 * k, 0, 0.03); c.legR.hip.rotation.set(0.05 - 2.0 * k, 0, -0.03);
      c.legL.knee.rotation.set(2.3 * k, 0, 0); c.legR.knee.rotation.set(2.3 * k, 0, 0);
      armL.sh.rotation.set(-3.0 + 2.2 * k, 0, 0.12 + 0.2 * k); armR.sh.rotation.set(-3.0 + 2.2 * k, 0, -0.12 - 0.2 * k);
      armL.el.rotation.x = armR.el.rotation.x = -0.05 - 1.3 * k;
      break;
    }
    case 'legpress': {
      // Máy đạp chân (gym): ngồi ngả 45°, chân co (u 0) / duỗi đẩy bàn đạp (u 1). Quest đặt c.gymU theo phím; không có thì tự nhịp.
      const u = c.gymU ?? (s(tt * 1.6) + 1) / 2;
      pelvis.position.y = c.H; pelvis.rotation.set(-0.75, 0, 0);
      spine.rotation.set(0, 0, 0); head.rotation.set(0.45, 0, 0);
      armL.sh.rotation.set(0.25, 0, 0.35); armR.sh.rotation.set(0.25, 0, -0.35); armL.el.rotation.x = armR.el.rotation.x = -0.5;
      c.legL.hip.rotation.set(-1.8 + 0.2 * u, 0, 0.12); c.legR.hip.rotation.set(-1.8 + 0.2 * u, 0, -0.12);
      c.legL.knee.rotation.set(1.7 * (1 - u) + 0.1, 0, 0); c.legR.knee.rotation.set(1.7 * (1 - u) + 0.1, 0, 0);
      break;
    }
    case 'legext': {
      // Máy đá đùi (gym): ngồi thẳng, cẳng chân đá lên (u 1) / thả (u 0) từng bên. Quest đặt c.gymL / c.gymR; không có thì tự đá xen kẽ.
      const w = s(tt * 2), uL = c.gymL ?? Math.max(0, w), uR = c.gymR ?? Math.max(0, -w);
      pelvis.position.y = c.H; pelvis.rotation.set(0, 0, 0);
      spine.rotation.set(-0.08, 0, 0); head.rotation.set(0.05, 0, 0);
      armL.sh.rotation.set(0.1, 0, 0.3); armR.sh.rotation.set(0.1, 0, -0.3); armL.el.rotation.x = armR.el.rotation.x = -0.35;
      c.legL.hip.rotation.set(-Math.PI / 2, 0, 0.06); c.legR.hip.rotation.set(-Math.PI / 2, 0, -0.06);
      c.legL.knee.rotation.set(1.5 - 1.4 * uL, 0, 0); c.legR.knee.rotation.set(1.5 - 1.4 * uR, 0, 0);
      break;
    }
    case 'run': {
      // Chạy trên máy: như đi nhưng nhanh và vung tay mạnh, thân hơi chúi.
      const wv = tt * 11;
      c.legL.hip.rotation.set(s(wv) * 0.7, 0, 0);
      c.legR.hip.rotation.set(-s(wv) * 0.7, 0, 0);
      c.legL.knee.rotation.set(Math.max(0, -s(wv)) * 1.1, 0, 0);
      c.legR.knee.rotation.set(Math.max(0, s(wv)) * 1.1, 0, 0);
      armL.sh.rotation.set(-s(wv) * 0.7, 0, -0.1);
      armR.sh.rotation.set(s(wv) * 0.7, 0, 0.1);
      armL.el.rotation.x = armR.el.rotation.x = -1.3;
      pelvis.position.y = c.H + Math.abs(s(wv)) * 0.06;
      spine.rotation.set(0.12, 0, 0);
      head.rotation.set(-0.05, 0, 0);
      break;
    }
    case 'lift': {
      // Nằm ngửa đẩy tạ: hạ tạ (push 0) thì cánh tay trên dang ngang, cẳng tay dựng đứng, tạ sát ngực; đẩy (push 1) thì duỗi thẳng tay lên.
      // main.js đặt thanh tạ vào giữa hai bàn tay nên tạ lên xuống theo nhịp này (~0,25 m).
      const push = (s(tt * 1.6) + 1) / 2, P = (a, b) => a + (b - a) * push;
      pelvis.position.y = c.H;
      pelvis.rotation.set(-Math.PI / 2, 0, 0);
      spine.rotation.set(0, 0, 0);
      head.rotation.set(0.2, 0, 0);
      armL.sh.rotation.set(P(0, -1.5), 0, P(1.35, 0.25));
      armR.sh.rotation.set(P(0, -1.5), 0, -P(1.35, 0.25));
      armL.el.rotation.x = armR.el.rotation.x = P(-1.55, 0);
      c.legL.hip.rotation.set(-Math.PI / 2 + 0.9, 0, 0.25); c.legL.knee.rotation.set(1.3, 0, 0);
      c.legR.hip.rotation.set(-Math.PI / 2 + 0.9, 0, -0.25); c.legR.knee.rotation.set(1.3, 0, 0);
      break;
    }
    case 'smoke': {
      // Đứng hút thuốc: tay phải đưa điếu lên miệng rít một hơi rồi hạ xuống, tay trái đút túi, đầu ngước phả khói.
      for (const l of [c.legL, c.legR]) { l.hip.rotation.x *= 0.85; l.knee.rotation.x *= 0.85; }
      pelvis.position.y = c.H;
      const cyc = (tt * 0.22) % 1; // một chu kỳ ≈ 4.5s: 0–0.3 đưa lên rít, 0.3–0.5 hạ, còn lại đứng phả khói
      const up = cyc < 0.3 ? Math.sin((cyc / 0.3) * Math.PI) : 0;
      armR.sh.rotation.set(-0.45 - up * 0.9, 0, 0.3 - up * 0.25);
      armR.el.rotation.x = -1.1 - up * 1.35;
      armL.sh.rotation.set(0.15, 0, -0.1);
      armL.el.rotation.x = -0.7;
      head.rotation.set(-0.12 * up - (cyc > 0.3 && cyc < 0.6 ? 0.2 : 0), s(tt * 0.4) * 0.3, 0);
      spine.rotation.set(0.03, 0, 0);
      break;
    }
    case 'lean': {
      // Đứng ở lan can khu hút thuốc (mặt tựa cao LEAN_RAIL_Y, tâm cách chỗ đứng 0,5 m về +z local). Kiểu dáng c.lean (LEAN_STYLES):
      // 'front' chống hai cẳng tay lên mặt tựa nhìn xa xăm · 'back' quay lưng dựa lan can, tay vịn mép, ngửa mặt nhìn trời ·
      // 'side' đứng nghiêng, khuỷu trái tì mặt tựa, chân phải bắt chéo · 'foot' gác chân phải lên thanh rào dưới, cẳng tay trái gác mặt tựa.
      // Kiểu nào cũng kẹp thuốc tay phải, chốc chốc rít rồi phả khói, lâu lâu cúi đầu thở dài (c.sighing -> main.js hiện 😮‍💨).
      // Quay người / dịch hông bằng pelvis (gốc nhân vật đứng yên ở chỗ tựa) để máy khác chỉ cần vị trí + mã kiểu là dựng lại được.
      const { legL: L, legR: R } = c, sc = c.scale, b = c.build ?? 1, style = c.lean || 'front';
      const sig = (tt * 0.045) % 1, sigh = sig > 0.55 && sig < 0.8 ? Math.sin(((sig - 0.55) / 0.25) * Math.PI) : 0;
      const cyc = (tt * 0.16) % 1, up = sigh ? 0 : cyc < 0.28 ? Math.sin((cyc / 0.28) * Math.PI) : 0;
      const exhale = !sigh && cyc > 0.3 && cyc < 0.55 ? Math.sin(((cyc - 0.3) / 0.25) * Math.PI) : 0;
      const breath = s(tt * 0.5) * 0.01;
      // Tay phải hút thuốc: từ dáng nghỉ (x, z, khuỷu) hoà về dáng đưa điếu lên miệng (giống 'smoke') theo up; khuỷu gập hết trong 40% đầu,
      // vai nâng theo up² để bàn tay thu về sát người rồi mới nâng lên, không quét qua mặt tựa.
      const fe = Math.min(1, up / 0.4), fs = up * up;
      const smokeR = (x, z, el) => { armR.sh.rotation.set(x + (-1.35 - x) * fs - sigh * 0.04, 0, z + (0.05 - z) * fs); armR.el.rotation.x = el + (-2.45 - el) * fe; };
      // Cẳng tay gác ngang mặt tựa khi người đổ về trước th: góc bắp tay tính theo chiều cao để khuỷu ở LEAN_ELBOW_Y.
      const onRail = (th) => {
        const phi = -Math.acos(THREE.MathUtils.clamp((0.6 * Math.cos(th) - (LEAN_ELBOW_Y - 0.98) / sc) / 0.32, -1, 1));
        return [phi - th, -Math.PI / 2 + 0.05 - phi];
      };
      // Người to đổ về trước: lùi hông để ngực (capsule bán kính 0,2·build·scale) ở độ cao mặt tựa không vượt 0,36 (mép trong 0,39).
      const chestBack = (th) => { const r = 0.2 * b * sc, along = (LEAN_RAIL_Y - 0.98 + r * Math.sin(th)) / Math.cos(th); return Math.max(0, along * Math.sin(th) + r * Math.cos(th) - 0.36); };
      if (style === 'back') {
        // Quay lưng (hông xoay π): lưng tựa mép trong mặt tựa, chân duỗi chéo cổ chân ra trước, tay trái vươn ra sau đặt lên mép ngoài
        // mặt tựa (IK hai đoạn tay trong mặt phẳng dọc: vai -> bàn tay ở z 0,6, y mặt tựa + bán kính bàn tay; người to dang tay ít lại cho
        // khỏi chạm cột); tay phải cầm thuốc buông bên hông (vịn lan can thì lúc đưa lên rít bàn tay quét xuyên mặt tựa).
        const ph = 0.15 + sigh * 0.05, pz = 0.38 - 0.2 * b * sc - 0.19 * Math.sin(ph);
        const spread = THREE.MathUtils.clamp(0.12 - 0.2 * (b * sc - 1), -0.05, 0.12), l1 = 0.32 * sc * Math.cos(spread), l2 = 0.3 * sc * Math.cos(spread);
        const dz = 0.6 - (pz + 0.6 * sc * Math.sin(ph)), dy = LEAN_RAIL_Y + 0.075 * sc - (c.H - 0.03 + 0.6 * sc * Math.cos(ph));
        const d = THREE.MathUtils.clamp(Math.hypot(dz, dy), 0.05, l1 + l2 - 1e-3), cl = (v) => THREE.MathUtils.clamp(v, -1, 1);
        const beta = Math.atan2(dz, -dy) + Math.acos(cl((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))); // bắp tay ngả ra sau (khuỷu nhô ra sau, cẳng tay gập về)
        const bend = Math.PI - Math.acos(cl((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)));
        pelvis.rotation.set(0, Math.PI, 0);
        pelvis.position.set(0, c.H - 0.03, pz);
        spine.rotation.set(-ph - breath, s(tt * 0.2) * 0.03, 0);
        L.hip.rotation.set(-0.3, 0, -0.08); L.knee.rotation.set(0.04, 0, 0);
        R.hip.rotation.set(-0.24, 0, 0.1); R.knee.rotation.set(0.04, 0, 0);
        armL.sh.rotation.set(beta + ph, 0, spread); armL.el.rotation.x = -bend;
        smokeR(0.15, -0.15, -0.5);
        head.rotation.set(-0.6 + s(tt * 0.15) * 0.08 + up * 0.45 - exhale * 0.3 + sigh * 0.9, s(tt * 0.1) * 0.3 * (1 - up), 0);
      } else if (style === 'side') {
        // Nghiêng người (hông xoay −π/2: vai trái về phía lan can, mặt nhìn dọc lan can), thân ngả sang trái; bắp tay trái dang ra vừa đủ để
        // khuỷu xuống tới LEAN_ELBOW_Y (người cao vai cao hơn: bắp tay thẳng đứng, khuỷu hơi cao hơn mặt tựa) rồi dịch hông cho khuỷu ở giữa mặt tựa.
        // Cẳng tay trái nằm dọc lan can; chân phải bắt chéo trước chân trái; quay đầu nhìn ra ngoài lan can.
        const tilt = 0.12, l1 = 0.32 * sc;
        const shY = c.H + sc * (0.6 * Math.cos(tilt) - 0.31 * b * Math.sin(tilt)), shZ = sc * (0.31 * b * Math.cos(tilt) + 0.6 * Math.sin(tilt));
        const drop = shY - LEAN_ELBOW_Y - 0.02, out = drop < l1 ? Math.acos(drop / l1) : 0; // +0,02: bàn tay (to hơn cẳng tay) khỏi lún mặt tựa
        const pz = 0.5 - shZ - l1 * Math.sin(out);
        pelvis.rotation.set(0, -Math.PI / 2, 0);
        pelvis.position.set(0, c.H, pz);
        spine.rotation.set(0.05 + sigh * 0.03 + breath, 0, -tilt);
        L.hip.rotation.set(0.02, 0, 0.06); L.knee.rotation.set(0.02, 0, 0);
        R.hip.rotation.set(-0.2, 0.15, 0.25); R.knee.rotation.set(0.3, 0, 0);
        armL.sh.rotation.set(0, 0, out + tilt); armL.el.rotation.x = -Math.PI / 2;
        smokeR(-0.45, 0.3, -1.1);
        head.rotation.set(-0.12 + up * 0.15 - exhale * 0.35 + sigh * 0.75, (0.75 + s(tt * 0.1) * 0.25) * (1 - up), 0);
      } else if (style === 'foot') {
        // Mặt hướng ra ngoài, hông lùi ≥0,12 để ống chân phải gác lên thanh rào dưới (y 0,35) mà không xuyên thanh giữa (y 0,7), chân trái trụ;
        // cẳng tay trái gác mặt tựa (đổ người nhiều hơn 'front' cho với tới), tay phải buông bên hông cầm thuốc.
        const th = 0.55 + (sc - 1) * 0.3 + sigh * 0.06 - up * 0.25 + breath, [shX, elX] = onRail(th); // rít thì đứng thẳng lên chút
        pelvis.rotation.set(0, 0, 0);
        pelvis.position.set(0, c.H, -Math.max(0.12, chestBack(th)));
        spine.rotation.set(th, -0.12 + s(tt * 0.2) * 0.04, 0);
        R.hip.rotation.set(-1.4, 0, -0.05); R.knee.rotation.set(1.325, 0, 0);
        L.hip.rotation.set(0.05, 0, 0.06); L.knee.rotation.set(0.02, 0, 0);
        armL.sh.rotation.set(shX - sigh * 0.04, 0, -0.1); armL.el.rotation.x = elX;
        smokeR(0.1, -0.15, -0.5); // vai hơi ngả sau, dang nhẹ ra ngoài: bàn tay không chui vào đùi đang gác, lúc rít không quét qua mặt tựa
        head.rotation.set(-0.45 + s(tt * 0.13) * 0.05 + up * 0.3 - exhale * 0.3 + sigh * 0.85, 0.12 + s(tt * 0.09) * 0.3 * (1 - up), 0);
      } else {
        // 'front': người đổ về trước, hai cẳng tay gác ngang mặt tựa (hơi chúc ra ngoài), chân trái gác chéo mũi chạm đất.
        const th = 0.45 + (sc - 1) * 0.6 + sigh * 0.06 + breath, [shX, elX] = onRail(th);
        pelvis.rotation.set(0, 0, 0);
        pelvis.position.set(0, c.H, -chestBack(th));
        spine.rotation.set(th, s(tt * 0.2) * 0.04, 0);
        L.hip.rotation.set(-0.22, 0.2, -0.3); L.knee.rotation.set(0.32, 0, 0);
        R.hip.rotation.set(0.04, 0, -0.04); R.knee.rotation.set(0.02, 0, 0);
        armL.sh.rotation.set(shX - sigh * 0.04, 0, -0.14); armL.el.rotation.x = elX;
        armR.sh.rotation.set(shX + (-1.35 - shX) * up - sigh * 0.04, 0, 0.14 - 0.1 * up);
        armR.el.rotation.x = elX + (-2.45 - elX) * up;
        head.rotation.set(-0.42 + s(tt * 0.13) * 0.05 + up * 0.3 - exhale * 0.3 + sigh * 0.85, s(tt * 0.09) * 0.35 * (1 - up), 0);
      }
      c.sighing = sigh > 0.5;
      break;
    }
    case 'yoga': {
      // Ngồi trên banh yoga: nhún lên xuống, hai tay vươn cao rồi dang ngang, vặn mình qua lại, chân dang rộng.
      const bounce = Math.abs(s(tt * 3.2));
      pelvis.position.y = c.H + bounce * 0.06;
      const phase = (s(tt * 0.45) + 1) / 2; // 0: dang ngang, 1: vươn thẳng lên
      armL.sh.rotation.set(-1.5 - phase * 1.3, 0, 1.2 - phase * 0.9); // z dương ở tay trái = dang ra ngoài
      armR.sh.rotation.set(-1.5 - phase * 1.3, 0, -1.2 + phase * 0.9);
      armL.el.rotation.x = armR.el.rotation.x = -0.15;
      spine.rotation.set(0.04, s(tt * 0.9) * 0.35, 0);
      head.rotation.set(-0.15 - phase * 0.2, s(tt * 0.9) * 0.2, 0);
      c.legL.hip.rotation.set(-Math.PI / 2 + 0.3, 0, 0.35);
      c.legR.hip.rotation.set(-Math.PI / 2 + 0.3, 0, -0.35);
      c.legL.knee.rotation.set(Math.PI / 2 - 0.1, 0, 0);
      c.legR.knee.rotation.set(Math.PI / 2 - 0.1, 0, 0);
      break;
    }
    case 'lie': {
      // Nằm trên gối lười: lưng ngả theo gối (đầu kê cao), chân duỗi về phía trước. Kiểu nằm ở c.lie.
      const pose = c.lie || 'sprawl', { legL: L, legR: R } = c;
      pelvis.position.y = c.H + (c.lieTilt ? 0.07 : 0); // ghế phơi nắng: nâng hông cho lưng/đùi nằm trên mặt ghế (h giữ LIE_H để mã kiểu nằm)
      const tilt = c.lieTilt ?? 0.32; // ghế phơi nắng ngả dốc hơn gối lười (c.lieTilt)
      pelvis.rotation.set(-Math.PI / 2 + tilt, 0, 0);
      spine.rotation.set(s(tt * 1.5) * 0.02, 0, 0); // thở
      if (pose === 'cross') {
        // Gác chân: chân phải co gối dựng lên, chân trái vắt chéo qua gối, bàn chân đung đưa.
        R.hip.rotation.set(-1.2, 0, -0.05); R.knee.rotation.set(1.85, 0, 0);
        L.hip.rotation.set(-0.95, 0, -0.3); L.knee.rotation.set(0.6 + s(tt * 2.4) * 0.14, 0, 0);
      } else if (pose === 'read') {
        // Đọc sách: một chân co, chân kia duỗi; thỉnh thoảng đổi chân co.
        const k = s(tt * 0.25) > 0 ? 1 : 0;
        R.hip.rotation.set(k ? -0.1 : -0.85, 0, -0.06); R.knee.rotation.set(k ? 0.08 : 1.35, 0, 0);
        L.hip.rotation.set(k ? -0.85 : -0.1, 0, 0.06); L.knee.rotation.set(k ? 1.35 : 0.08, 0, 0);
      } else {
        // Nằm ì: chân dạng thoải mái, thỉnh thoảng cựa quậy.
        R.hip.rotation.set(-0.1, 0, -0.2 - s(tt * 0.5) * 0.05); R.knee.rotation.set(0.12, 0, 0);
        L.hip.rotation.set(-0.1, 0, 0.2 + s(tt * 0.5 + 1) * 0.05); L.knee.rotation.set(0.12, 0, 0);
      }
      if (c.lieTilt) { L.hip.rotation.x -= c.lieTilt - 0.17; R.hip.rotation.x -= c.lieTilt - 0.17; } // lưng ngả dốc: nâng chân cho duỗi phẳng trên mặt ghế
      if (pose === 'read') {
        // Hai tay cầm sách giơ trên ngực, đầu cúi nhìn trang sách; cứ vài giây lật trang.
        const flip = tt % 7 < 0.5 ? s((tt % 7) * Math.PI * 4) * 0.2 : 0;
        armL.sh.rotation.set(-1.2, 0, -0.42); armL.el.rotation.x = -1.05;
        armR.sh.rotation.set(-1.2 + flip, 0, 0.42); armR.el.rotation.x = -1.05;
        head.rotation.set(0.32, 0, 0);
      } else {
        // Hai tay gối sau đầu, đầu đảo nhìn quanh.
        // (xoắn vai để khuỷu bẻ ra hai bên, cẳng tay gập vào chụm sau gáy)
        armL.sh.rotation.set(-2.9, -1.3, 1.0); armL.el.rotation.x = -2.2;
        armR.sh.rotation.set(-2.9, 1.3, -1.0); armR.el.rotation.x = -2.2;
        head.rotation.set(-0.05, s(tt * 0.3) * 0.4, 0);
      }
      break;
    }
    case 'pm': {
      // Đứng trước Kanban, chỉ tay vào các thẻ, cầm tablet.
      const point = s(tt * 0.6);
      armR.sh.rotation.set(-1.55 + s(tt * 1.3) * 0.25, 0, 0.2 + point * 0.25);
      armR.el.rotation.x = -0.15;
      armL.sh.rotation.set(-0.5, 0, -0.1);
      armL.el.rotation.x = -1.2;
      spine.rotation.y = point * 0.15;
      head.rotation.set(-0.1, point * 0.3, 0);
      break;
    }
    case 'hop':
    case 'walker': {
      // walker = nhân vật do người dùng tự điều khiển đi lại.
      if (walking) {
        // Pha bước cộng dồn theo thời gian (nhịp 7/giây khi đi, nhanh dần khi chạy) để đổi đi <-> chạy không giật chân.
        const gap = c.strideT != null ? tt - c.strideT : 0, dts = gap > 0 && gap < 0.35 ? gap : 0; // vừa đi lại sau lúc dừng: không nhảy pha
        c.strideT = tt;
        const A = 1 + 0.8 * run, w = (c.stride = (c.stride ?? tt * 7) + dts * 7 * A);
        c.legL.hip.rotation.x = s(w) * 0.45 * A;
        c.legR.hip.rotation.x = -s(w) * 0.45 * A;
        c.legL.knee.rotation.x = Math.max(0, -s(w)) * 0.7 * (1 + 0.85 * run) + 0.25 * run;
        c.legR.knee.rotation.x = Math.max(0, s(w)) * 0.7 * (1 + 0.85 * run) + 0.25 * run;
        armL.sh.rotation.set(-s(w) * 0.4 * A, 0, -0.05 - 0.08 * run);
        armR.sh.rotation.set(s(w) * 0.4 * A, 0, 0.05 + 0.08 * run);
        armL.el.rotation.x = armR.el.rotation.x = -0.25 - 1.05 * run;
        pelvis.position.y = c.H + Math.abs(s(w)) * 0.04 * (1 + run) - 0.03 * run;
        spine.rotation.set(0.17 * run, 0, 0); // bỏ tư thế cúi người khi đang ngồi làm việc; chạy thì đổ người tới
        head.rotation.set(-0.12 * run, 0, 0); // đổ người tới thì ngẩng đầu nhìn phía trước
      } else if (roleKey === 'walker') {
        // Đứng thư thả: tay buông, đầu nhìn quanh.
        for (const l of [c.legL, c.legR]) { l.hip.rotation.x *= 0.85; l.knee.rotation.x *= 0.85; }
        pelvis.position.y = c.H;
        armL.sh.rotation.set(s(tt * 1.1) * 0.05, 0, -0.08);
        armR.sh.rotation.set(-s(tt * 1.1) * 0.05, 0, 0.08);
        armL.el.rotation.x = armR.el.rotation.x = -0.15;
        head.rotation.set(0, s(tt * 0.6) * 0.35, 0);
        spine.rotation.set(0, 0, 0);
      } else {
        // Dừng lại, chống cằm quan sát.
        for (const l of [c.legL, c.legR]) { l.hip.rotation.x *= 0.85; l.knee.rotation.x *= 0.85; }
        pelvis.position.y = c.H;
        armR.sh.rotation.set(-0.9, 0, 0.3);
        armR.el.rotation.x = -2.0;
        armL.sh.rotation.set(-0.7, 0, -0.35);
        armL.el.rotation.x = -1.5;
        head.rotation.set(0.05, s(tt * 0.8) * 0.5, 0);
      }
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Đồ nội thất
// ---------------------------------------------------------------------------
const wood = std('#c8a27a');
const metal = std('#9aa3b2', { metalness: 0.4, roughness: 0.4 });
const darkM = std('#2a2f3d');
const chairM = std('#4b5563');

export function createWorkstation(kind, screenTex, { chairColor, deskPlant } = {}) {
  const g = new THREE.Group();
  const top = boxMesh(1.5, 0.06, 0.75, wood);
  top.position.set(0, 0.85, 0.8);
  g.add(top);
  for (const [x, z] of [[-0.68, 0.48], [0.68, 0.48], [-0.68, 1.12], [0.68, 1.12]]) {
    const l = boxMesh(0.05, 0.82, 0.05, metal);
    l.position.set(x, 0.41, z);
    g.add(l);
  }
  const stand = boxMesh(0.06, 0.25, 0.06, darkM);
  stand.position.set(0, 1.0, 1.06);
  g.add(stand);
  const base = boxMesh(0.25, 0.02, 0.15, darkM);
  base.position.set(0, 0.89, 1.06);
  g.add(base);
  const mon = boxMesh(0.88, 0.56, 0.04, darkM);
  mon.position.set(0, 1.32, 1.08);
  g.add(mon);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.82, 0.5),
    new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }),
  );
  screen.position.set(0, 1.32, 1.058);
  screen.rotation.y = Math.PI;
  g.add(screen);

  const kb = boxMesh(0.48, 0.02, 0.15, std('#e5e7eb'));
  kb.position.set(kind === 'designer' ? 0.25 : 0, 0.89, 0.58);
  g.add(kb);

  if (kind === 'designer') {
    const tab = boxMesh(0.42, 0.02, 0.3, darkM);
    tab.position.set(-0.2, 0.89, 0.62);
    g.add(tab);
  }
  if (kind === 'ba') {
    const note = boxMesh(0.3, 0.015, 0.38, std('#fef9c3'));
    note.position.set(-0.32, 0.885, 0.6);
    note.rotation.y = 0.2;
    g.add(note);
  }
  if (kind === 'pdm') {
    const tab = boxMesh(0.42, 0.02, 0.3, darkM);
    tab.position.set(0.32, 0.89, 0.62);
    g.add(tab);
  }
  if (kind !== 'em' && kind !== 'hop') {
    const mug = createMug(pickOne(['#f97316', '#e2e8f0', '#2a9d8f', '#e76f51', '#8ecae6']));
    mug.position.set(-0.62, 0.88, 0.98); // góc phải phía sau, cạnh màn hình -> không bị đầu che
    g.add(mug);
    g.userData.mug = mug;
  }

  if (deskPlant) {
    const p = createDeskPlant();
    p.position.set(0.62, 0.88, 1.0);
    g.add(p);
  }

  // Ghế
  const chair = chairColor ? std(new THREE.Color(chairColor).lerp(new THREE.Color('#374151'), 0.35)) : chairM;
  const seat = boxMesh(0.55, 0.08, 0.55, chair);
  seat.position.set(0, 0.5, 0);
  g.add(seat);
  const back = boxMesh(0.55, 0.6, 0.07, chair);
  back.position.set(0, 0.85, -0.3);
  g.add(back);
  const pole = boxMesh(0.06, 0.42, 0.06, metal);
  pole.position.set(0, 0.25, 0);
  g.add(pole);
  const foot = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 5), darkM);
  foot.position.set(0, 0.085, 0); // cao hơn mặt thảm/nền (0.06) để không bị chớp (z-fighting)
  g.add(foot);
  return g;
}

export function createBoard(tex, width = 3.3) {
  const g = new THREE.Group();
  const h = width * 0.575;
  for (const x of [-width / 2 + 0.1, width / 2 - 0.1]) {
    const post = boxMesh(0.07, h + 0.5, 0.07, metal);
    post.position.set(x, (h + 0.5) / 2, 0);
    g.add(post);
  }
  const frame = boxMesh(width, h, 0.08, std('#f1f5f9'));
  frame.position.set(0, 0.5 + h / 2, 0);
  g.add(frame);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.15, h - 0.15), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  face.position.set(0, 0.5 + h / 2, 0.045);
  g.add(face);
  return g;
}

export function createPlant(scale = 1) {
  const g = new THREE.Group();
  const pot = mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.45, 14), std('#c2703d'));
  pot.position.y = 0.22;
  g.add(pot);
  const leaf = std('#4d9a5b', { flatShading: true });
  for (const [x, y, z, r] of [[0, 0.75, 0, 0.38], [0.18, 0.95, 0.1, 0.28], [-0.15, 1.0, -0.08, 0.26], [0.02, 1.2, 0.02, 0.22]]) {
    const l = mesh(new THREE.IcosahedronGeometry(r, 0), leaf);
    l.position.set(x, y, z);
    g.add(l);
  }
  g.scale.setScalar(scale);
  return g;
}

// ---------------------------------------------------------------------------
// Trang trí: cây, nội thất lounge, tranh, vách kính
// ---------------------------------------------------------------------------
const fabric = (c) => std(c, { roughness: 0.95 });
const potM = std('#e7e2da', { roughness: 0.5 });
const leafDark = std('#3f7d4e', { flatShading: true });
const leafLight = std('#5fae63', { flatShading: true });

function pot(r = 0.26, h = 0.42, mat = potM) {
  const p = mesh(new THREE.CylinderGeometry(r, r * 0.8, h, 16), mat);
  p.position.y = h / 2;
  return p;
}

// Cây cao dạng ficus: thân + nhiều tán.
export function createTallPlant(scale = 1) {
  const g = new THREE.Group();
  g.add(pot(0.3, 0.5, std('#c2703d')));
  const trunk = mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.3, 8), std('#7a5235'));
  trunk.position.y = 1.05;
  g.add(trunk);
  for (const [x, y, z, r, m] of [[0, 1.75, 0, 0.5, leafDark], [0.28, 1.45, 0.1, 0.36, leafLight], [-0.25, 1.55, -0.12, 0.38, leafLight], [0.05, 2.1, 0.05, 0.32, leafLight]]) {
    const l = mesh(new THREE.IcosahedronGeometry(r, 1), m);
    l.position.set(x, y, z);
    g.add(l);
  }
  g.scale.setScalar(scale);
  return g;
}

// Lưỡi hổ: các lá dài thẳng đứng.
export function createSnakePlant(scale = 1) {
  const g = new THREE.Group();
  g.add(pot(0.22, 0.36, std('#2f3542')));
  const edge = std('#9ccc65');
  for (let i = 0; i < 7; i++) {
    const h = 0.7 + Math.random() * 0.5;
    const leaf = mesh(new THREE.BoxGeometry(0.09, h, 0.025), i % 2 ? leafDark : edge);
    const a = (i / 7) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 0.08, 0.36 + h / 2, Math.sin(a) * 0.08);
    leaf.rotation.set(Math.sin(a) * 0.18, a, Math.cos(a) * 0.18);
    g.add(leaf);
  }
  g.scale.setScalar(scale);
  return g;
}

// Trầu bà lá to (monstera): lá dẹt toả ra.
export function createMonstera(scale = 1) {
  const g = new THREE.Group();
  g.add(pot(0.3, 0.4, std('#d6cfc4')));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.random() * 0.3;
    const stem = new THREE.Group();
    stem.position.y = 0.4;
    stem.rotation.set(0.6 + Math.random() * 0.35, a, 0, 'YXZ');
    const leaf = mesh(new THREE.SphereGeometry(0.26, 10, 6), i % 3 ? leafDark : leafLight);
    leaf.scale.set(1, 0.12, 1.4);
    leaf.position.y = 0.55 + Math.random() * 0.2;
    stem.add(leaf);
    g.add(stem);
  }
  g.scale.setScalar(scale);
  return g;
}

export function createDeskPlant() {
  const g = new THREE.Group();
  g.add(pot(0.07, 0.1, std(pickOne(['#f4a261', '#e9c46a', '#a8dadc', '#f1faee']))));
  const l = mesh(new THREE.IcosahedronGeometry(0.1, 1), leafLight);
  l.position.y = 0.16;
  g.add(l);
  return g;
}
const pickOne = (a) => a[(Math.random() * a.length) | 0];

export function createSofa(color = '#5b6b8c') {
  const g = new THREE.Group();
  const m = fabric(color);
  const base = boxMesh(2.2, 0.4, 0.9, m);
  base.position.y = 0.28;
  g.add(base);
  const back = boxMesh(2.2, 0.62, 0.22, m);
  back.position.set(0, 0.7, -0.34);
  g.add(back);
  for (const s of [-1, 1]) {
    const arm = boxMesh(0.22, 0.56, 0.9, m);
    arm.position.set(1.0 * s, 0.44, 0);
    g.add(arm);
  }
  const cushion = fabric(new THREE.Color(color).offsetHSL(0, 0, 0.08));
  for (const x of [-0.45, 0.45]) {
    const c = boxMesh(0.86, 0.12, 0.64, cushion);
    c.position.set(x, 0.54, 0.08);
    g.add(c);
  }
  const pillow = boxMesh(0.42, 0.36, 0.12, fabric('#f4c95d'));
  pillow.position.set(-0.68, 0.76, -0.16);
  pillow.rotation.z = 0.2;
  g.add(pillow);
  return g;
}

export function createArmchair(color = '#d97757') {
  const g = new THREE.Group();
  const m = fabric(color);
  const base = boxMesh(0.9, 0.4, 0.85, m);
  base.position.y = 0.28;
  g.add(base);
  const back = boxMesh(0.9, 0.6, 0.2, m);
  back.position.set(0, 0.68, -0.33);
  g.add(back);
  for (const s of [-1, 1]) {
    const arm = boxMesh(0.16, 0.5, 0.85, m);
    arm.position.set(0.43 * s, 0.42, 0);
    g.add(arm);
  }
  return g;
}

export function createCoffeeTable() {
  const g = new THREE.Group();
  const top = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 28), std('#b98b5e'));
  top.position.y = 0.42;
  g.add(top);
  const leg = mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.4, 10), std('#3a3f4b'));
  leg.position.y = 0.2;
  g.add(leg);
  const mug = mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 12), std('#f8fafc'));
  mug.position.set(0.18, 0.5, 0.1);
  g.add(mug);
  const book = boxMesh(0.3, 0.05, 0.22, std('#e76f51'));
  book.position.set(-0.15, 0.48, -0.08);
  book.rotation.y = 0.4;
  g.add(book);
  return g;
}

export function createBeanbag(color = '#f4a261') {
  const b = mesh(new THREE.SphereGeometry(0.45, 18, 12), fabric(color));
  b.scale.set(1, 0.62, 1);
  b.position.y = 0.27;
  const g = new THREE.Group();
  g.add(b);
  return g;
}

// Gối lười dài để nằm ì (đầu hướng về -z). Túi hạt xốp méo mó tự nhiên: mặt lồi lõm theo seed, giữa lún chỗ người nằm.
// style: 'bolster' gối ôm tròn kê đầu, 'fold' phần đầu gập dựng lên, 'bump' chỉ một u đệm. throwColor: gối nhỏ ném lên trên,
// blanket: chăn vắt ngang phần chân. Kích thước nằm giữ nguyên để tư thế nằm (animateCharacter 'lie') luôn khớp.
export function createLounger(color = '#e76f51', { seed = 1, style = 'bolster', throwColor, blanket } = {}) {
  const g = new THREE.Group();
  const m = fabric(color);
  const lumpy = (geo, amp, dent) => {
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 3.1 + seed) * Math.cos(v.z * 2.3 + seed * 1.7) + Math.sin((v.x + v.z) * 5.3 + seed * 2.9) * 0.5;
      v.multiplyScalar(1 + n * amp);
      if (dent && v.y > 0.2) v.y *= 1 - dent * Math.exp(-(v.z * v.z) * 2.2); // lún giữa thân
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const body = mesh(lumpy(new THREE.SphereGeometry(1, 24, 16), 0.05, 0.28), m);
  body.scale.set(0.6, 0.26, 1.1);
  body.position.y = 0.2;
  body.rotation.y = Math.sin(seed) * 0.06;
  g.add(body);
  if (style === 'fold') {
    // Phần đầu gập dựng lên như ghế tựa lười.
    const back = mesh(lumpy(new THREE.SphereGeometry(1, 18, 12), 0.06), m);
    // Thấp và lùi về đầu gối hơn để đầu người nằm (z ≈ −0,5…−0,75, y ≈ 0,45…0,9) gối lên chứ không lọt vào trong.
    back.scale.set(0.56, 0.3, 0.2);
    back.position.set(0, 0.3, -1.0);
    back.rotation.x = -0.5;
    g.add(back);
  } else if (style === 'bump') {
    const bump = mesh(lumpy(new THREE.SphereGeometry(1, 16, 12), 0.08), m);
    bump.scale.set(0.5, 0.2, 0.42);
    bump.position.set(0.04, 0.37, -0.7);
    bump.rotation.z = 0.12;
    g.add(bump);
  } else {
    // Gối ôm tròn nằm ngang ở đầu, hơi lệch.
    const bol = mesh(new THREE.CapsuleGeometry(0.17, 0.62, 6, 12), fabric(throwColor || color));
    bol.rotation.set(0, 0.18, Math.PI / 2);
    bol.position.set(0.03, 0.44, -0.74);
    g.add(bol);
  }
  if (throwColor && style !== 'bolster') {
    // Gối nhỏ vuông bị ném chéo lên mép gối.
    const cushion = mesh(lumpy(new THREE.BoxGeometry(0.36, 0.1, 0.36, 4, 2, 4), 0.06), fabric(throwColor));
    cushion.position.set(0.58, 0.36, -0.5); // tựa ở mép, ngoài chỗ người nằm
    cushion.rotation.set(0.4, 0.7, -0.9);
    g.add(cushion);
  }
  if (blanket) {
    // Chăn mỏng vắt ngang phần chân: uốn cong ôm theo thân gối, hai mép rủ xuống.
    const geo = new THREE.BoxGeometry(1.3, 0.025, 0.46, 16, 1, 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), t = Math.min(1, Math.abs(x) / 0.65);
      p.setY(i, p.getY(i) - t * t * 0.3 + Math.sin(x * 9 + seed) * 0.012);
    }
    geo.computeVertexNormals();
    const cloth = mesh(geo, fabric(blanket));
    cloth.position.set(0.06, 0.48, 0.62); // cao hơn chân người nằm (hông 0,42 + đùi) để chăn phủ lên chân, không cắt qua thân
    cloth.rotation.set(0.06, -0.3, 0.05);
    g.add(cloth);
  }
  return g;
}

// Đôn tròn thấp + khay: chồng sách, ly cà phê — đặt giữa cụm gối lười.
export function createPouf(color = '#d4a373') {
  const g = new THREE.Group();
  const pouf = mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.36, 20), fabric(color));
  pouf.position.y = 0.18;
  g.add(pouf);
  const tray = mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 20), wood);
  tray.position.y = 0.375;
  g.add(tray);
  ['#b91c1c', '#1d4ed8', '#f4a261'].forEach((c, i) => {
    const b = boxMesh(0.22 - i * 0.02, 0.04, 0.16, std(c));
    b.position.set(-0.07, 0.41 + i * 0.04, 0.02);
    b.rotation.y = i * 0.35 - 0.2;
    g.add(b);
  });
  const mug = createMug('#fefae0');
  mug.position.set(0.13, 0.39, -0.05);
  g.add(mug);
  return g;
}

// Thảm hình giọt nước / sỏi: thảm tròn kéo giãn, xoay lệch.
export function createBlobRug(rx = 2, rz = 1.5, color = '#ead7c3') {
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.03, 48), std(color, { roughness: 1 }));
  const p = rug.geometry.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.z, v.x), k = 1 + Math.sin(a * 2 + 0.6) * 0.12 + Math.sin(a * 3 + 1.9) * 0.07;
    p.setXYZ(i, v.x * rx * k, v.y, v.z * rz * k);
  }
  rug.geometry.computeVertexNormals();
  rug.position.y = 0.035;
  rug.receiveShadow = true;
  return rug;
}

export function createBookshelf(w = 1.8, h = 2) {
  const g = new THREE.Group();
  const frameM = std('#8d6e52');
  const back = boxMesh(w, h, 0.05, frameM);
  back.position.set(0, h / 2, -0.17);
  g.add(back);
  for (const x of [-w / 2, w / 2]) {
    const side = boxMesh(0.05, h, 0.38, frameM);
    side.position.set(x, h / 2, 0);
    g.add(side);
  }
  const rows = 4;
  for (let r = 0; r <= rows; r++) {
    const y = 0.04 + (r * (h - 0.08)) / rows;
    const shelf = boxMesh(w, 0.04, 0.38, frameM);
    shelf.position.set(0, y, 0);
    g.add(shelf);
    if (r === rows) break;
    let x = -w / 2 + 0.08;
    while (x < w / 2 - 0.2) {
      if (Math.random() < 0.15) { x += 0.2; continue; }
      const bw = 0.06 + Math.random() * 0.06, bh = 0.25 + Math.random() * 0.15;
      const book = boxMesh(bw, bh, 0.26, std(pickOne(['#e76f51', '#2a9d8f', '#e9c46a', '#264653', '#f4a261', '#8ecae6', '#ffb4a2'])));
      book.position.set(x + bw / 2, y + 0.02 + bh / 2, 0.02);
      g.add(book);
      x += bw + 0.01;
    }
  }
  return g;
}

export function createCoffeeBar() {
  const g = new THREE.Group();
  const counter = boxMesh(2.6, 0.95, 0.7, std('#f1ede6'));
  counter.position.y = 0.475;
  g.add(counter);
  const top = boxMesh(2.7, 0.06, 0.78, std('#6b4f3a'));
  top.position.y = 0.98;
  g.add(top);
  const machine = boxMesh(0.45, 0.5, 0.4, std('#c0c6cf', { metalness: 0.6, roughness: 0.3 }));
  machine.position.set(-0.7, 1.26, -0.05);
  g.add(machine);
  const spout = boxMesh(0.25, 0.08, 0.15, std('#2a2f3d'));
  spout.position.set(-0.7, 1.12, 0.18);
  g.add(spout);
  for (let i = 0; i < 4; i++) {
    const cup = mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.09, 10), std(pickOne(['#f8fafc', '#e76f51', '#2a9d8f'])));
    cup.position.set(0.1 + i * 0.16, 1.06, 0.1);
    g.add(cup);
  }
  const jar = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 14), std('#cfe8ff', { transparent: true, opacity: 0.6 }));
  jar.position.set(0.95, 1.16, -0.1);
  g.add(jar);
  for (const x of [-0.6, 0.6]) {
    const stool = new THREE.Group();
    const seat = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), std('#2a9d8f'));
    seat.position.y = 0.72;
    stool.add(seat);
    const pole = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 8), metal);
    pole.position.y = 0.36;
    stool.add(pole);
    stool.position.set(x, 0, 0.75);
    g.add(stool);
  }
  return g;
}

export function createWaterCooler() {
  const g = new THREE.Group();
  const body = boxMesh(0.4, 1.0, 0.4, std('#f1f5f9'));
  body.position.y = 0.5;
  g.add(body);
  const bottle = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.45, 16), std('#7cc6fe', { transparent: true, opacity: 0.55, roughness: 0.1 }));
  bottle.position.y = 1.23;
  g.add(bottle);
  return g;
}

export function createFloorLamp() {
  const g = new THREE.Group();
  const pole = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 8), std('#2a2f3d'));
  pole.position.y = 0.8;
  g.add(pole);
  const base = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 16), std('#2a2f3d'));
  base.position.y = 0.02;
  g.add(base);
  const shade = mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.35, 18, 1, true), std('#ffe8b0', { emissive: '#ffcf70', emissiveIntensity: 0.6, side: THREE.DoubleSide }));
  shade.position.y = 1.7;
  g.add(shade);
  return g;
}

export function createWallArt(w = 1.2, h = 0.9) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = Math.round(256 * h / w);
  const g2 = c.getContext('2d');
  g2.fillStyle = pickOne(['#fef3e2', '#eef6f8', '#f6eef8']);
  g2.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 4; i++) {
    g2.fillStyle = pickOne(['#e76f51', '#2a9d8f', '#e9c46a', '#264653', '#f4a261', '#8ecae6']);
    g2.globalAlpha = 0.85;
    if (Math.random() > 0.5) { g2.beginPath(); g2.arc(Math.random() * c.width, Math.random() * c.height, 20 + Math.random() * 50, 0, 7); g2.fill(); }
    else g2.fillRect(Math.random() * c.width * 0.7, Math.random() * c.height * 0.7, 40 + Math.random() * 90, 20 + Math.random() * 60);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const frame = boxMesh(w + 0.1, h + 0.1, 0.04, std('#2a2f3d'));
  g.add(frame);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  art.position.z = 0.025;
  g.add(art);
  return g;
}

// Vách kính có khung, dài theo trục x của group.
export function createGlassWall(len, h = 2.1) {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(len, h, 0.04),
    std('#cfe6f5', { transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false }),
  );
  glass.position.y = h / 2;
  g.add(glass);
  const frameM = std('#4b5563');
  for (const y of [0.03, h]) {
    const bar = boxMesh(len, 0.06, 0.07, frameM);
    bar.position.y = y;
    g.add(bar);
  }
  for (const x of [-len / 2, len / 2]) {
    const post = boxMesh(0.06, h, 0.07, frameM);
    post.position.set(x, h / 2, 0);
    g.add(post);
  }
  return g;
}

export function createRoundRug(r = 2, color = '#d8c3a5') {
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 48), std(color, { roughness: 1 }));
  rug.position.y = 0.035;
  rug.receiveShadow = true;
  return rug;
}

// Tập hồ sơ trên bàn (mỗi tập = một task), vẽ chung bằng InstancedMesh: cả văn phòng chỉ 2 lệnh vẽ.
// cover: bìa + tai (màu theo trạng thái task qua setColorAt), paper: tờ giấy trắng. Cùng chỉ số instance = cùng một tập.
export function createFolderInstances(count) {
  const body = new THREE.BoxGeometry(0.34, 0.022, 0.25).translate(0, 0.011, 0);
  const tab = new THREE.BoxGeometry(0.1, 0.022, 0.035).translate(-0.09, 0.011, -0.14);
  const cover = new THREE.InstancedMesh(mergeGeometries([body, tab]), std('#ffffff', { roughness: 0.6 }), count);
  const paper = new THREE.InstancedMesh(new THREE.BoxGeometry(0.31, 0.006, 0.23).translate(0.014, 0.025, 0.014), std('#f8fafc'), count);
  cover.castShadow = paper.castShadow = true;
  cover.receiveShadow = paper.receiveShadow = true;
  return { cover, paper };
}

// Bàn tròn nhỏ để hồ sơ cho người làm việc đứng (PM).
export function createSideTable() {
  const g = new THREE.Group();
  const top = mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 24), std('#c8a27a'));
  top.position.y = 0.76;
  g.add(top);
  const leg = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.74, 8), metal);
  leg.position.y = 0.37;
  g.add(leg);
  const foot = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 18), metal);
  foot.position.y = 0.075;
  g.add(foot);
  return g;
}

// Ly cà phê có quai + vùng bấm vô hình lớn hơn (ly thật quá nhỏ để click).
export function createMug(color) {
  const g = new THREE.Group();
  const cupM = std(color);
  // Ly ẩn/hiện khi nhân vật cầm lên uống -> không đổ bóng (shadow map không vẽ lại theo).
  const cup = mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.12, 14), cupM, { cast: false });
  cup.position.y = 0.06;
  g.add(cup);
  const handle = mesh(new THREE.TorusGeometry(0.032, 0.01, 6, 12), cupM, { cast: false });
  handle.position.set(0.06, 0.065, 0);
  g.add(handle);
  const coffee = mesh(new THREE.CircleGeometry(0.048, 14), std('#5b3a1e'), { cast: false });
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.112;
  g.add(coffee);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.07;
  g.add(hit);
  g.userData.hit = hit;
  compactGroups(g, { paint: smallPaint() }); // ly + quai + mặt cà phê -> 1 mesh
  return g;
}

// ---------------------------------------------------------------------------
// Phòng Café & Chill + Game Room
// ---------------------------------------------------------------------------
const glow = (color, intensity = 1.2) => std(color, { emissive: color, emissiveIntensity: intensity, roughness: 0.4 });

// Máy hát đĩa than trên tủ gỗ. userData.disc quay khi phát nhạc, userData.hit để bấm.
// Bảng tin cập nhật 📢: bảng bần khung gỗ 1,6 × 1,1 m trên hai chân (mép dưới cao 0,9 m), 4 tờ giấy ghim lệch
// tờ vàng "MỚI" góc trên phải (userData.fresh, bật khi còn bản chưa xem), vùng bấm hộp vô hình (userData.hit). Mặt quay +z.
export function createNewsBoard() {
  const g = new THREE.Group(), wood = std('#7a5230', { roughness: 0.8 }), cork = std('#c79a63', { roughness: 1 }), paper = std('#f8f5ee', { roughness: 0.9 }), ink = std('#9ca3af');
  const at = (mesh, x, y, z, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.z = rz; g.add(mesh); return mesh; };
  for (const x of [-0.72, 0.72]) at(new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.5, 0.07), wood), x, 0.75, -0.04);
  at(new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.22, 0.05), wood), 0, 1.45, 0);
  at(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 0.02), cork), 0, 1.45, 0.03);
  const pins = ['#ef4444', '#3b82f6', '#22c55e', '#eab308'];
  [[-0.48, 1.62, 0.07], [-0.08, 1.58, -0.05], [0.36, 1.25, 0.04], [-0.42, 1.18, -0.06]].forEach(([x, y, rz], i) => {
    const p = at(new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.42), paper), x, y, 0.045, rz);
    for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(k ? 0.24 : 0.18, 0.018), ink); l.position.set(-0.02, 0.12 - k * 0.07, 0.002); p.add(l); }
    at(new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), std(pins[i])), x, y + 0.19, 0.055);
  });
  const fresh = at(new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), std('#fde047', { emissive: '#facc15', emissiveIntensity: 0.6 })), 0.52, 1.72, 0.05, -0.14); // 0,22 m, lệch 8° (thiết kế: thấy được từ Toàn cảnh)
  const lab = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); x.font = '800 40px Inter, system-ui, sans-serif'; x.fillStyle = '#7c2d12'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('MỚI', 64, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); })();
  lab.position.z = 0.002; fresh.add(lab); fresh.visible = false;
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 0.4), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, 1.4, 0.1); g.add(hit);
  g.userData = { fresh, hit };
  return g;
}

// Khung bảng điện tử (từ Bảng Game 30/10, nay chỉ còn Góc Vinh Danh; Bảng Game giữa phòng gỡ 05/11 theo chủ sản phẩm): cùng khung Bảng vườn (2 cột, chân, mái nhỏ), viền neon
// chỉ bằng emissive (không PointLight). 3 lượt vẽ: thân (cột + chân + mái gộp 1 geometry), viền neon, mặt canvas (src/vinhdanh.js vẽ).
// Mặt quay +z (main.js xoay về camera mặc định). userData: { tex, canvas, face, frameM, hit, legs (x cục bộ 2 chân, để chặn đường), top, PX, w, h, y0 }.
// Góc Vinh Danh (31/10, chỗ bi lắc cũ): cùng khung, mặt 2,0 × 1,3 m đáy 0,7 m, thân xanh đêm, viền neon vàng.
export const FAME_BOARD = { w: 2.0, h: 1.3, y0: 0.7, cw: 768, ch: 500, body: '#1e1b4b', bodyE: '#1e1b4b', frame: '#fcd34d', frameE: '#f59e0b', dark: '#0b0a1f' };
export function createGameBoard(opt) {
  const { w, h, y0, cw, ch } = opt, g = new THREE.Group(), PX = w / 2 + 0.22, yc = y0 + h / 2, top = y0 + h + 0.34; // cột ngoài mép viền neon (viền thấy đủ 4 cạnh)
  const part = (geo, x, y, z, rx = 0) => { geo.rotateX(rx); geo.translate(x, y, z); return geo; };
  const body = mergeGeometries([
    part(new THREE.BoxGeometry(0.13, top, 0.13), -PX, top / 2, -0.06), part(new THREE.BoxGeometry(0.13, top, 0.13), PX, top / 2, -0.06), // 2 cột
    part(new THREE.BoxGeometry(2 * PX, 0.07, 0.07), 0, yc, -0.1), // thanh ngang sau lưng mặt bảng (giữ viền)
    part(new THREE.BoxGeometry(0.32, 0.16, 0.32), -PX, 0.08, -0.06), part(new THREE.BoxGeometry(0.32, 0.16, 0.32), PX, 0.08, -0.06), // chân
    part(new THREE.BoxGeometry(w + 0.6, 0.06, 0.42), 0, top, 0.06, 0.28), part(new THREE.BoxGeometry(w + 0.6, 0.06, 0.3), 0, top + 0.02, -0.2, -0.4), // mái nhỏ
  ].map((x) => x.toNonIndexed()), false);
  g.add(mesh(body, std(opt.body || '#5b21b6', { emissive: opt.bodyE || '#4c1d95', emissiveIntensity: 0.55, roughness: 0.6 }))); // tím đậm, tự sáng nhẹ để không chìm trên sàn tối Game Room (và lúc Halloween tối đèn)
  const frameM = std(opt.frame || '#c084fc', { emissive: opt.frameE || '#a855f7', emissiveIntensity: 1.6, roughness: 0.5 });
  const frame = mesh(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.06), frameM); frame.position.set(0, yc, -0.04); g.add(frame);
  const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: opt.dark || '#1a0b2e' })); // màn tối tới khi src/vinhdanh.js vẽ (đổi color về trắng)
  face.position.set(0, yc, 0.0); g.add(face);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.4), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(0, yc, 0); g.add(hit);
  g.userData = { tex, canvas, face, frameM, hit, legs: [-PX, PX], top, PX, w, h, y0 };
  return g;
}

export function createRecordPlayer() {
  const g = new THREE.Group();
  const cabinet = boxMesh(1.2, 0.7, 0.5, std('#8d6e52'));
  cabinet.position.y = 0.35;
  g.add(cabinet);
  for (const x of [-0.3, 0.3]) {
    const door = boxMesh(0.56, 0.6, 0.02, std('#a3836a'));
    door.position.set(x, 0.35, 0.26);
    g.add(door);
  }
  const base = boxMesh(0.62, 0.1, 0.46, std('#3a2a1f'));
  base.position.y = 0.75;
  g.add(base);
  const disc = new THREE.Group();
  disc.position.set(-0.06, 0.81, 0);
  const vinyl = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.012, 32), std('#111111', { roughness: 0.25 }));
  disc.add(vinyl);
  const label = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.014, 20), std('#e76f51'));
  disc.add(label);
  const groove = mesh(new THREE.TorusGeometry(0.13, 0.004, 4, 32), std('#333333'), { cast: false });
  groove.rotation.x = Math.PI / 2;
  groove.position.y = 0.008;
  disc.add(groove);
  g.add(disc);
  const arm = boxMesh(0.02, 0.02, 0.26, std('#c0c6cf', { metalness: 0.7 }));
  arm.position.set(0.2, 0.84, -0.02);
  arm.rotation.y = 0.35;
  g.add(arm);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 0.7), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.55;
  g.add(hit);
  g.userData = { disc, hit };
  compactGroups(g, { paint: smallPaint() }); // đĩa gộp riêng trong nhóm disc nên vẫn quay được
  return g;
}

export function createSpeaker() {
  const g = new THREE.Group();
  const body = boxMesh(0.42, 1.0, 0.36, std('#2a2f3d'));
  body.position.y = 0.5;
  g.add(body);
  for (const [y, r] of [[0.7, 0.12], [0.35, 0.08]]) {
    const cone = mesh(new THREE.CylinderGeometry(r, r, 0.03, 20), std('#4b5563'));
    cone.rotation.x = Math.PI / 2;
    cone.position.set(0, y, 0.18);
    g.add(cone);
  }
  return g;
}

// Rào bảo trì đặt trước một vật (con của vật, local +z là mặt trước; hiện dùng cho TV Đua xe, máy arcade bắn ong đã gỡ 05/11/2026): hai trụ, hai thanh sọc vàng-đen, biển "ĐANG BẢO TRÌ", băng dán chéo màn máy.
export function createMaintenanceBarrier() {
  const stripe = (w, h) => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 32;
    const x = c.getContext('2d'); x.fillStyle = '#facc15'; x.fillRect(0, 0, 128, 32); x.fillStyle = '#111827';
    for (let i = -2; i < 10; i++) { x.beginPath(); x.moveTo(i * 16, 32); x.lineTo(i * 16 + 8, 32); x.lineTo(i * 16 + 40, 0); x.lineTo(i * 16 + 32, 0); x.closePath(); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(w / 0.5, 1);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
  };
  const g = new THREE.Group();
  const postM = std('#374151');
  for (const x of [-0.55, 0.55]) { const p = boxMesh(0.06, 1.0, 0.06, postM); p.position.set(x, 0.5, 0.9); g.add(p); const f = boxMesh(0.2, 0.04, 0.2, postM); f.position.set(x, 0.02, 0.9); g.add(f); }
  for (const y of [0.9, 0.62]) { const bar = boxMesh(1.1, 0.12, 0.03, stripe(1.1, 0.12)); bar.position.set(0, y, 0.9); g.add(bar); }
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const x = c.getContext('2d'); x.fillStyle = '#facc15'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#111827'; x.fillRect(6, 6, 244, 84); x.fillStyle = '#facc15';
  x.textAlign = 'center'; x.font = '800 38px Inter, system-ui, sans-serif'; x.fillText('🚧 BẢO TRÌ', 128, 46);
  x.font = '600 20px Inter, system-ui, sans-serif'; x.fillText('Sắp có bản mới', 128, 76);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.3), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide }));
  sign.position.set(0, 1.18, 0.9); g.add(sign);
  const tape = boxMesh(1.0, 0.07, 0.01, stripe(1.0, 0.07)); tape.position.set(0, 1.42, 0.4); tape.rotation.z = 0.45; tape.castShadow = false; g.add(tape);
  return g;
}

// Bàn Rắn Công Sở nhiều ghế (M1): bàn tròn đường kính 2,0 m, mặt bàn là màn hình, viền neon xanh, 8 ghế đẩu quanh bàn (mỗi ghế một vòng đèn riêng,
// `userData.rims[i]` đổi màu theo rắn của người ngồi), vòng đèn chỗ đứng sẽ có ở M2. Gốc ở tâm bàn trên sàn; ghế ở bán kính SNAKE_TABLE.seatR.
export const SNAKE_TABLE = { r: 1.0, seatR: 1.45, standR: 2.0, seats: 8, seatH: 0.55, stands: 6, standAngles: [-120, -72, -24, 24, 72, 120] }; // đường kính 2,0 m; ghế ở bán kính 1,45; 6 chỗ đứng ở bán kính 2,0, dồn nửa trước (phía +z, xa vách kính) và hai bên (góc đo từ +z)
export function createSnakeTable(screenTex) {
  const g = new THREE.Group();
  const top = mesh(new THREE.CylinderGeometry(SNAKE_TABLE.r, SNAKE_TABLE.r, 0.07, 48), std('#111827', { roughness: 0.5 }));
  top.position.y = 0.76; g.add(top);
  const rim = mesh(new THREE.TorusGeometry(SNAKE_TABLE.r, 0.032, 8, 64), glow('#22d3ee', 1.5), { cast: false });
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.8; rim.userData.dynamic = true; g.add(rim);
  const col = mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.74, 16), std('#0b1220')); col.position.y = 0.37; g.add(col);
  const foot = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 28), std('#0b1220')); foot.position.y = 0.02; g.add(foot);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.02), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screen.rotation.x = -Math.PI / 2; screen.position.y = 0.8; screen.userData.dynamic = true; g.add(screen);
  const rims = [], seatMat = std('#1f2937', { roughness: 0.7 });
  for (let i = 0; i < SNAKE_TABLE.seats; i++) {
    const a = (i / SNAKE_TABLE.seats) * Math.PI * 2 + Math.PI / 8, x = Math.sin(a) * SNAKE_TABLE.seatR, z = Math.cos(a) * SNAKE_TABLE.seatR;
    const seat = mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.07, 20), seatMat); seat.position.set(x, SNAKE_TABLE.seatH - 0.035, z); g.add(seat);
    const leg = mesh(new THREE.CylinderGeometry(0.035, 0.05, SNAKE_TABLE.seatH - 0.07, 8), std('#334155')); leg.position.set(x, (SNAKE_TABLE.seatH - 0.07) / 2, z); g.add(leg);
    const base = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.025, 16), std('#334155')); base.position.set(x, 0.0125, z); g.add(base);
    const mat = std('#475569', { emissive: '#475569', emissiveIntensity: 0.25, roughness: 0.4 });
    const ring = mesh(new THREE.TorusGeometry(0.235, 0.018, 6, 28), mat, { cast: false }); ring.rotation.x = Math.PI / 2; ring.position.set(x, SNAKE_TABLE.seatH - 0.075, z); ring.userData.dynamic = true; g.add(ring);
    rims.push(mat);
  }
  // 6 chỗ đứng: vòng sáng mờ trên sàn (đổi màu theo người đứng như vòng ghế)
  const stands = [];
  for (const deg of SNAKE_TABLE.standAngles) {
    const a = (deg * Math.PI) / 180, mat = new THREE.MeshBasicMaterial({ color: '#334155', transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.34, 32), mat); ring.rotation.x = -Math.PI / 2; ring.position.set(Math.sin(a) * SNAKE_TABLE.standR, 0.016, Math.cos(a) * SNAKE_TABLE.standR); ring.userData.dynamic = true; g.add(ring);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), mat); dot.rotation.x = -Math.PI / 2; dot.position.copy(ring.position); dot.userData.dynamic = true; g.add(dot);
    stands.push(mat);
  }
  g.userData.rims = rims; g.userData.standRims = stands; g.userData.tableRim = rim.material;
  return g;
}

export function createTV(screenTex) {
  const g = new THREE.Group();
  const stand = boxMesh(1.8, 0.45, 0.45, std('#3a3f4b'));
  stand.position.y = 0.225;
  g.add(stand);
  const frame = boxMesh(1.7, 0.98, 0.06, std('#111111'));
  frame.position.set(0, 1.05, -0.05);
  g.add(frame);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screen.position.set(0, 1.05, -0.015);
  g.add(screen);
  const consoleBox = boxMesh(0.36, 0.08, 0.26, std('#f8fafc'));
  consoleBox.position.set(0.5, 0.49, 0.05);
  g.add(consoleBox);
  for (const x of [-0.5, -0.2]) {
    const pad = boxMesh(0.16, 0.04, 0.1, std(x < -0.3 ? '#ef4444' : '#3b82f6'));
    pad.position.set(x, 0.47, 0.1);
    pad.rotation.y = x;
    g.add(pad);
  }
  return g;
}

// Dải đèn neon (dọc trục x của group).
export function createNeon(len, color) {
  const g = new THREE.Group();
  const tube = boxMesh(len, 0.06, 0.06, glow(color, 2.2));
  tube.castShadow = false;
  g.add(tube);
  return g;
}

// Bàn board game Splendor: bàn gỗ tròn, 3 hàng thẻ, các chồng token màu, 4 ghế quanh bàn.
export function createSplendorTable() {
  const g = new THREE.Group();
  const top = mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.07, 36), std('#5c4636'));
  top.position.y = 0.76;
  g.add(top);
  const felt = mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.02, 36), std('#1d4ed8', { roughness: 1 }));
  felt.position.y = 0.8;
  g.add(felt);
  const leg = mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.74, 12), std('#3a2a1f'));
  leg.position.y = 0.37;
  g.add(leg);
  const foot = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 24), std('#3a2a1f'));
  foot.position.y = 0.02;
  g.add(foot);
  // Thẻ: 3 hàng × 4 thẻ + chồng bài bên trái.
  const tierColor = ['#34d399', '#fbbf24', '#60a5fa'];
  for (let row = 0; row < 3; row++) {
    const z = -0.42 + row * 0.42;
    const deck = boxMesh(0.24, 0.06, 0.34, std(tierColor[row]));
    deck.position.set(-0.78, 0.84, z);
    g.add(deck);
    for (let i = 0; i < 4; i++) {
      const card = boxMesh(0.24, 0.012, 0.34, std('#f8fafc'));
      card.position.set(-0.42 + i * 0.3, 0.82, z);
      g.add(card);
      const art = boxMesh(0.2, 0.014, 0.14, std(['#f1f5f9', '#3b82f6', '#22c55e', '#ef4444', '#1f2330'][(row * 4 + i) % 5]));
      art.position.set(-0.42 + i * 0.3, 0.823, z - 0.08);
      g.add(art);
    }
  }
  // Token: 6 chồng (5 màu + vàng) ở mép phải.
  const gems = ['#f1f5f9', '#3b82f6', '#22c55e', '#ef4444', '#1f2330', '#facc15'];
  gems.forEach((c, i) => {
    const stack = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 16), std(c, { roughness: 0.4, metalness: 0.2 }));
    stack.position.set(0.95, 0.86, -0.55 + i * 0.22);
    g.add(stack);
  });
  // 4 ghế quanh bàn.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const chair = new THREE.Group();
    const seat = boxMesh(0.5, 0.08, 0.5, std('#7c3aed'));
    seat.position.y = 0.45;
    chair.add(seat);
    const back = boxMesh(0.5, 0.5, 0.07, std('#7c3aed'));
    back.position.set(0, 0.74, -0.22);
    chair.add(back);
    const pole = boxMesh(0.06, 0.4, 0.06, metal);
    pole.position.y = 0.22;
    chair.add(pole);
    chair.position.set(Math.sin(a) * 2.1, 0, Math.cos(a) * 2.1);
    chair.rotation.y = a + Math.PI; // quay mặt vào bàn
    g.add(chair);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Gỗ óc chó + vàng dùng chung (khung cửa, cột vàng góc phòng kính). Phòng họp VIP dùng chúng đã gỡ 27/10/2026.
// ---------------------------------------------------------------------------
const walnut = std('#3b2418', { roughness: 0.35, metalness: 0.1 });
const goldM = std('#d4a017', { metalness: 0.8, roughness: 0.3 });

// ---------- Đồ riêng khu HR và Marketing (low-poly, đứng yên nên batchStatic gộp được) ----------
// Tủ hồ sơ thấp 3 ngăn kéo (HR): thân xám nhạt, mỗi ngăn có tay nắm và nhãn trắng.
export function createFilingCabinet(w = 1.4) {
  const g = new THREE.Group();
  const body = boxMesh(w, 1.05, 0.5, std('#cbd5e1', { metalness: 0.3, roughness: 0.5 }));
  body.position.y = 0.525;
  g.add(body);
  const handleM = std('#475569', { metalness: 0.5, roughness: 0.4 }), tagM = std('#f8fafc');
  for (let i = 0; i < 3; i++) {
    const y = 0.2 + i * 0.32;
    for (const x of [-w / 4, w / 4]) {
      const handle = boxMesh(0.2, 0.03, 0.04, handleM);
      handle.position.set(x, y, 0.27);
      g.add(handle);
      const tag = boxMesh(0.14, 0.06, 0.01, tagM);
      tag.position.set(x, y + 0.08, 0.255);
      g.add(tag);
    }
  }
  // Vài tập hồ sơ màu dựng trên nóc tủ.
  ['#f87171', '#60a5fa', '#fbbf24', '#34d399'].forEach((c, i) => {
    const f = boxMesh(0.05, 0.3, 0.24, std(c));
    f.position.set(-w / 2 + 0.2 + i * 0.07, 1.2, 0);
    f.rotation.z = i === 3 ? -0.25 : 0;
    g.add(f);
  });
  return g;
}

// Bình kẹo thuỷ tinh (HR, đặt trên bàn trưởng nhóm): thân trong suốt, nắp hồng, kẹo nhiều màu bên trong.
export function createCandyJar() {
  const g = new THREE.Group();
  const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 12), std('#e0f2fe', { transparent: true, opacity: 0.45, roughness: 0.1 }));
  jar.position.y = 0.08;
  g.add(jar);
  const lid = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 12), std('#fb7185'), { cast: false });
  lid.position.y = 0.175;
  g.add(lid);
  const candyGeo = new THREE.SphereGeometry(0.022, 6, 4);
  ['#f472b6', '#facc15', '#4ade80', '#60a5fa', '#f97316', '#a78bfa', '#f472b6', '#facc15'].forEach((c, i) => {
    const a = i * 2.3, r = 0.04 + (i % 2) * 0.015;
    const candy = mesh(candyGeo, std(c), { cast: false });
    candy.position.set(Math.cos(a) * r, 0.03 + (i >> 1) * 0.03, Math.sin(a) * r);
    g.add(candy);
  });
  return g;
}

// Máy ảnh trên chân ba càng (Marketing): ống kính quay +z.
export function createCameraTripod() {
  const g = new THREE.Group();
  const legM = std('#1f2937', { metalness: 0.4, roughness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const leg = mesh(new THREE.CylinderGeometry(0.015, 0.02, 1.35, 6), legM);
    leg.position.set(Math.cos(a) * 0.22, 0.64, Math.sin(a) * 0.22);
    leg.rotation.set(-Math.sin(a) * 0.33, 0, Math.cos(a) * 0.33); // đỉnh chụm vào giữa, chân xoè ra
    g.add(leg);
  }
  const head = boxMesh(0.08, 0.06, 0.08, legM);
  head.position.y = 1.3;
  g.add(head);
  const body = boxMesh(0.26, 0.17, 0.12, std('#111827', { roughness: 0.4 }));
  body.position.y = 1.42;
  g.add(body);
  const grip = boxMesh(0.07, 0.15, 0.1, std('#374151'));
  grip.position.set(0.11, 1.42, 0.02);
  g.add(grip);
  const lens = mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.16, 12), std('#0f172a', { roughness: 0.3 }));
  lens.rotation.x = Math.PI / 2;
  lens.position.set(-0.02, 1.41, 0.13);
  g.add(lens);
  const glass = mesh(new THREE.CircleGeometry(0.045, 12), std('#38bdf8', { metalness: 0.6, roughness: 0.1 }), { cast: false });
  glass.position.set(-0.02, 1.41, 0.212);
  g.add(glass);
  const flash = boxMesh(0.06, 0.04, 0.06, std('#f8fafc'));
  flash.position.set(-0.07, 1.53, 0);
  g.add(flash);
  return g;
}

// Kệ thấp 2 tầng có vài hộp sản phẩm màu (Marketing).
export function createProductShelf(w = 1.6) {
  const g = new THREE.Group();
  const shelfM = std('#e7e5e4');
  for (const y of [0.04, 0.5, 0.96]) {
    const board = boxMesh(w, 0.04, 0.42, shelfM);
    board.position.y = y;
    g.add(board);
  }
  for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) {
    const side = boxMesh(0.04, 0.98, 0.42, shelfM);
    side.position.set(x, 0.49, 0);
    g.add(side);
  }
  const boxes = [[-0.55, 0.06, '#f59e0b', 0.28, 0.32], [-0.18, 0.06, '#ec4899', 0.24, 0.22], [0.2, 0.06, '#22d3ee', 0.3, 0.26], [0.56, 0.06, '#a78bfa', 0.2, 0.36],
    [-0.45, 0.52, '#34d399', 0.32, 0.24], [-0.05, 0.52, '#f97316', 0.22, 0.34], [0.38, 0.52, '#facc15', 0.34, 0.2], [0.0, 0.98, '#f43f5e', 0.3, 0.18], [0.45, 0.98, '#60a5fa', 0.22, 0.26]];
  for (const [x, y, c, bw, bh] of boxes) {
    const b = boxMesh(bw * (w / 1.6), bh, 0.3, std(c));
    b.position.set(x * (w / 1.6), y + 0.02 + bh / 2, 0);
    g.add(b);
  }
  return g;
}

// Khung cửa gỗ có cánh mở sẵn, dài theo trục x của group (cùng hướng với createGlassWall).
export function createDoorFrame(w = 2.2, h = 2.4) {
  const g = new THREE.Group();
  for (const sd of [-1, 1]) {
    const post = boxMesh(0.14, h, 0.2, walnut);
    post.position.set((w / 2 + 0.07) * sd, h / 2, 0);
    g.add(post);
    const cap = boxMesh(0.16, 0.05, 0.22, goldM);
    cap.position.set((w / 2 + 0.07) * sd, 0.025, 0);
    g.add(cap);
  }
  const lintel = boxMesh(w + 0.42, 0.18, 0.22, walnut);
  lintel.position.y = h + 0.09;
  g.add(lintel);
  const plate = boxMesh(0.9, 0.06, 0.24, goldM);
  plate.position.y = h + 0.09;
  g.add(plate);
  const sill = boxMesh(w, 0.03, 0.26, std('#a8a29e', { roughness: 0.6 }));
  sill.position.y = 0.015;
  g.add(sill);
  // Cánh cửa mở vào trong phòng (+z local), bản lề ở trụ trái.
  const hinge = new THREE.Group();
  hinge.position.set(-w / 2, 0, 0.12);
  hinge.rotation.y = -1.35;
  const leaf = boxMesh(w - 0.1, h - 0.1, 0.06, walnut);
  leaf.position.set((w - 0.1) / 2, (h - 0.1) / 2, 0);
  hinge.add(leaf);
  const panel = boxMesh(w - 0.5, h - 0.5, 0.02, std('#4a2e1c', { roughness: 0.4 }));
  panel.position.set((w - 0.1) / 2, (h - 0.1) / 2, 0.035);
  hinge.add(panel);
  const handle = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8), goldM);
  handle.position.set(w - 0.3, h * 0.45, 0.07);
  hinge.add(handle);
  g.add(hinge);
  return g;
}

// ---------- Tấm gương (tường gương gym) ----------
// Tấm gương: mặt phản chiếu (dùng envMap) có viền vàng. Mặt quay về +z.
// surface (tuỳ chọn): hàm (w, h) -> mặt gương phản chiếu thật (mirror.js); không có thì dùng gương giả phản chiếu envMap.
export function createMirrorPanel(w, h, envMap, surface) {
  const g = new THREE.Group();
  const frame = boxMesh(w + 0.12, h + 0.12, 0.06, std('#d4a017', { metalness: 0.7, roughness: 0.3 }));
  frame.position.set(0, h / 2, 0);
  g.add(frame);
  if (surface) {
    const mirror = surface(w, h);
    mirror.position.set(0, h / 2, MIRROR_FACE); // mặt trước, nhô khỏi khung 2 cm
    g.add(mirror);
    return g;
  }
  const mirror = boxMesh(w, h, 0.03, new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.95, roughness: 0.12, envMap, envMapIntensity: 2.6 }));
  mirror.position.set(0, h / 2, 0.035);
  g.add(mirror);
  return g;
}
export const MIRROR_FACE = 0.052; // z cục bộ của mặt gương phản chiếu thật trong createMirrorPanel

// Cột góc mạ vàng cho phòng kính.
export function createGoldColumn(h = 3.1) {
  const c = boxMesh(0.22, h, 0.22, std('#d4a017', { metalness: 0.75, roughness: 0.3 }));
  c.position.y = h / 2;
  return c;
}

// Banh yoga to (bán kính 0.42, đỉnh ≈0.8 để hông ngồi ở 0.86 không lún), có vân nhẹ và đế chống lăn. Ngồi lên = tập yoga.
export function createYogaBall(color = '#7c3aed') {
  const g = new THREE.Group();
  const ball = mesh(new THREE.SphereGeometry(0.42, 20, 14), std(color, { roughness: 0.45 }));
  ball.position.y = 0.41;
  ball.scale.set(1, 0.96, 1);
  g.add(ball);
  const ring = mesh(new THREE.TorusGeometry(0.42, 0.012, 6, 32), std('#ffffff', { roughness: 0.6 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.41;
  g.add(ring);
  const base = mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 24), std('#1f2937', { roughness: 0.9 }));
  base.rotation.x = Math.PI / 2;
  base.position.y = 0.035;
  g.add(base);
  return g;
}

// Khói thuốc: 4 cụm tròn mờ bay lên từ miệng rồi tan. Gắn vào đầu nhân vật; animatePuffs() chạy mỗi khung.
export function createSmokePuffs() {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 7, 6);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#e5e7eb', transparent: true, opacity: 0.4, depthWrite: false }));
    m.userData.i = i;
    g.add(m);
  }
  g.position.set(0.05, 0.05, 0.2); // trước miệng
  return g;
}
export function animatePuffs(g, t) {
  for (const m of g.children) {
    const ph = ((t * 0.35 + m.userData.i * 0.25) % 1);
    const r = 0.05 + ph * 0.14; // khói to dần rồi tan
    m.scale.setScalar(r);
    m.position.set(Math.sin(ph * 7 + m.userData.i) * 0.08 + ph * 0.15, ph * 0.75, ph * 0.3);
    m.material.opacity = (1 - ph) * 0.45;
  }
}

// ---------- Khu hút thuốc kiểu Singapore: ô DSA vạch vàng, biển DSA, thùng gạt tàn inox, thùng tái chế xanh, thùng rác thường ----------
// Mọi chữ/biểu tượng vẽ chung một canvas 1024² (atlas) -> một material duy nhất, batchStatic gộp được hết.
// Vùng atlas theo pixel [x0, y0, x1, y1].
const SG_ATLAS = { dsa: [0, 0, 1024, 512], recycle: [0, 512, 384, 1024], waste: [384, 512, 640, 1024], litter: [640, 512, 1024, 1024] };
let _sgMat = null;
function sgSignMat() {
  if (_sgMat) return _sgMat;
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const font = (w, px) => `${w} ${px}px Inter, system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // Biển DSA: nền trắng, viền vàng, biểu tượng điếu thuốc trong vòng tròn xanh, chữ đậm.
  g.fillStyle = '#facc15'; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#ffffff'; g.fillRect(28, 28, 968, 456);
  g.fillStyle = '#166534'; g.beginPath(); g.arc(190, 220, 130, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f8fafc'; g.fillRect(95, 238, 150, 34);
  g.fillStyle = '#f59e0b'; g.fillRect(245, 238, 40, 34);
  g.fillStyle = '#ef4444'; g.fillRect(85, 238, 12, 34);
  g.strokeStyle = '#d1fae5'; g.lineWidth = 10; g.lineCap = 'round';
  for (const dx of [0, 34]) { g.beginPath(); g.moveTo(110 + dx, 220); g.bezierCurveTo(90 + dx, 190, 140 + dx, 170, 115 + dx, 135); g.stroke(); }
  g.fillStyle = '#111827';
  g.font = font(800, 84); g.fillText('DESIGNATED', 640, 150);
  g.fillText('SMOKING AREA', 640, 250);
  g.fillStyle = '#4b5563'; g.font = font(600, 34); g.fillText('Smoke only within the yellow box', 640, 330);
  g.fillStyle = '#166534'; g.fillRect(28, 400, 968, 84);
  g.fillStyle = '#ffffff'; g.font = font(700, 38); g.fillText('Please use the ashtray bin · Thank you!', 512, 444);
  // Nhãn thùng tái chế: nền xanh dương, ba mũi tên vòng tròn, "RECYCLE".
  g.fillStyle = '#1d4ed8'; g.fillRect(0, 512, 384, 512);
  g.strokeStyle = g.fillStyle = '#ffffff'; g.lineWidth = 24; g.lineCap = 'butt';
  const cx = 192, cy = 690, r = 92;
  for (let i = 0; i < 3; i++) {
    const a0 = -Math.PI / 2 + i * (Math.PI * 2 / 3) + 0.25, a1 = a0 + 1.45;
    g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke();
    const ex = cx + Math.cos(a1) * r, ey = cy + Math.sin(a1) * r, tx = -Math.sin(a1), ty = Math.cos(a1); // hướng tiếp tuyến
    g.beginPath();
    g.moveTo(ex + tx * 34, ey + ty * 34);
    g.lineTo(ex + Math.cos(a1) * 30, ey + Math.sin(a1) * 30);
    g.lineTo(ex - Math.cos(a1) * 30, ey - Math.sin(a1) * 30);
    g.closePath(); g.fill();
  }
  g.font = font(800, 64); g.fillText('RECYCLE', 192, 860);
  g.font = font(600, 30); g.fillText('Paper · Plastic', 192, 925); g.fillText('Glass · Metal', 192, 965);
  // Nhãn thùng rác thường: nền xám nhạt, biểu tượng thùng rác, "GENERAL WASTE".
  g.fillStyle = '#e5e7eb'; g.fillRect(384, 512, 256, 512);
  g.fillStyle = '#166534';
  g.fillRect(452, 610, 120, 16); g.fillRect(492, 594, 40, 18);
  g.beginPath(); g.moveTo(462, 636); g.lineTo(562, 636); g.lineTo(550, 770); g.lineTo(474, 770); g.closePath(); g.fill();
  g.fillStyle = '#e5e7eb'; for (const x of [490, 512, 534]) g.fillRect(x - 5, 656, 10, 96);
  g.fillStyle = '#14532d'; g.font = font(800, 46); g.fillText('GENERAL', 512, 850); g.fillText('WASTE', 512, 905);
  // Biển cấm xả rác: nền trắng viền đỏ, vòng tròn gạch chéo, "Fine $300".
  g.fillStyle = '#dc2626'; g.fillRect(640, 512, 384, 512);
  g.fillStyle = '#ffffff'; g.fillRect(660, 532, 344, 472);
  g.fillStyle = '#6b7280'; g.beginPath(); g.moveTo(800, 640); g.lineTo(850, 618); g.lineTo(880, 660); g.lineTo(858, 700); g.lineTo(806, 692); g.closePath(); g.fill();
  g.fillStyle = '#9ca3af'; g.fillRect(812, 720, 24, 24); g.fillRect(852, 734, 18, 18);
  g.strokeStyle = '#dc2626'; g.lineWidth = 22;
  g.beginPath(); g.arc(832, 680, 96, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(832 - 68, 680 - 68); g.lineTo(832 + 68, 680 + 68); g.stroke();
  g.fillStyle = '#111827'; g.font = font(800, 50); g.fillText('NO', 832, 834); g.fillText('LITTERING', 832, 886);
  g.fillStyle = '#dc2626'; g.font = font(800, 56); g.fillText('Fine $300', 832, 956);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _sgMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  return _sgMat;
}
// Mặt phẳng dán nhãn (mặt trước +z), UV lấy đúng một vùng trong atlas.
function sgDecal(w, h, key) {
  const geo = new THREE.PlaneGeometry(w, h);
  const [x0, y0, x1, y1] = SG_ATLAS[key];
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * (x1 - x0)) / 1024, 1 - (y0 + (1 - uv.getY(i)) * (y1 - y0)) / 1024);
  return mesh(geo, sgSignMat(), { cast: false });
}
const steelM = std('#c0c6cf', { metalness: 0.6, roughness: 0.3 });

// Ô DSA sơn vạch vàng trên nền (khung chữ nhật rỗng w × d, nét t). Cao 0.025 để khỏi nhấp nháy với mặt sân.
export function createDsaMarking(w, d, t = 0.1) {
  const g = new THREE.Group();
  const paint = std('#facc15', { roughness: 0.9 });
  const strip = (sx, sz, x, z) => { const m = mesh(new THREE.BoxGeometry(sx, 0.02, sz), paint, { cast: false }); m.position.set(x, 0.015, z); g.add(m); };
  for (const s of [-1, 1]) {
    strip(w, t, 0, s * (d / 2 - t / 2));
    strip(t, d - 2 * t, s * (w / 2 - t / 2), 0);
  }
  return g;
}

// Biển đứng "DESIGNATED SMOKING AREA" trên một cột, mặt chữ hướng +z.
export function createDsaSign() {
  const g = new THREE.Group();
  const post = boxMesh(0.06, 1.9, 0.06, std('#374151'));
  post.position.set(0, 0.95, -0.05);
  g.add(post);
  const frame = boxMesh(1.04, 0.54, 0.04, std('#e5e7eb'));
  frame.position.y = 1.6;
  g.add(frame);
  const face = sgDecal(1.0, 0.5, 'dsa');
  face.position.set(0, 1.6, 0.023);
  g.add(face);
  return g;
}

// Biển nhỏ "No littering — Fine $300" trên cột, mặt chữ hướng +z.
export function createNoLitterSign() {
  const g = new THREE.Group();
  const post = boxMesh(0.05, 1.75, 0.05, std('#374151'));
  post.position.set(0, 0.875, -0.04);
  g.add(post);
  const frame = boxMesh(0.42, 0.55, 0.03, std('#e5e7eb'));
  frame.position.y = 1.42;
  g.add(frame);
  const face = sgDecal(0.4, 0.533, 'litter');
  face.position.set(0, 1.42, 0.017);
  g.add(face);
  return g;
}

// Thùng gạt tàn đứng: trụ inox, khay trên cùng đựng cát trắng, vài đầu lọc.
export function createAshBin() {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.8, 16), steelM);
  body.position.y = 0.4;
  g.add(body);
  const band = mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.07, 16), std('#374151'));
  band.position.y = 0.05;
  g.add(band);
  const tray = mesh(new THREE.CylinderGeometry(0.25, 0.22, 0.07, 16), steelM);
  tray.position.y = 0.835;
  g.add(tray);
  const sand = mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.03, 16), std('#ece7df', { roughness: 1 }), { cast: false });
  sand.position.y = 0.87;
  g.add(sand);
  const butt = std('#f8fafc'), filt = std('#e9a23b');
  for (const [x, z, a] of [[0.06, 0.03, 0.4], [-0.08, 0.07, 2.1], [0.01, -0.09, 1.2]]) {
    const b = new THREE.Group();
    const p = boxMesh(0.05, 0.018, 0.018, butt); p.position.x = 0.012; b.add(p);
    const f = boxMesh(0.025, 0.02, 0.02, filt); f.position.x = -0.025; b.add(f);
    b.position.set(x, 0.893, z); b.rotation.y = a;
    g.add(b);
  }
  return g;
}

// Thùng tái chế xanh dương có nắp, 2 lỗ bỏ rác trên nắp, bánh xe sau, nhãn ♻ RECYCLE ở mặt trước (+z).
export function createRecycleBin() {
  const g = new THREE.Group();
  const blue = std('#2563eb', { roughness: 0.55 }), lidM = std('#1e40af', { roughness: 0.55 }), dark = std('#0f172a');
  const body = boxMesh(0.62, 0.9, 0.56, blue);
  body.position.y = 0.51;
  g.add(body);
  const lid = boxMesh(0.68, 0.06, 0.62, lidM);
  lid.position.y = 0.99;
  g.add(lid);
  for (const x of [-0.15, 0.15]) {
    const hole = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.012, 14), dark, { cast: false });
    hole.position.set(x, 1.024, 0.04);
    g.add(hole);
  }
  const handle = boxMesh(0.5, 0.05, 0.05, lidM);
  handle.position.set(0, 0.9, -0.31);
  g.add(handle);
  for (const x of [-0.24, 0.24]) {
    const wheel = mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 12), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.065, -0.2);
    g.add(wheel);
    const foot = boxMesh(0.08, 0.06, 0.08, dark);
    foot.position.set(x, 0.03, 0.2);
    g.add(foot);
  }
  const label = sgDecal(0.42, 0.56, 'recycle');
  label.position.set(0, 0.55, 0.283);
  g.add(label);
  return g;
}

// Thùng rác thường: thân xanh lá đậm, mũ trùm có khe bỏ rác phía trước, nhãn GENERAL WASTE (+z).
export function createWasteBin() {
  const g = new THREE.Group();
  const green = std('#166534', { roughness: 0.6 }), dark = std('#0f172a');
  const body = boxMesh(0.48, 0.78, 0.48, green);
  body.position.y = 0.39;
  g.add(body);
  const hood = boxMesh(0.54, 0.16, 0.54, std('#14532d', { roughness: 0.6 }));
  hood.position.y = 0.86;
  g.add(hood);
  const cap = boxMesh(0.4, 0.05, 0.4, std('#14532d', { roughness: 0.6 }));
  cap.position.y = 0.965;
  g.add(cap);
  const slot = boxMesh(0.3, 0.07, 0.02, dark);
  slot.position.set(0, 0.85, 0.27);
  g.add(slot);
  const label = sgDecal(0.22, 0.44, 'waste');
  label.position.set(0, 0.42, 0.243);
  g.add(label);
  return g;
}

// Máy bán nước tự động (mặt trước +z): thân đỏ, ô kính sáng nhẹ xếp lon/chai nhiều màu, cột nút bấm + màn số, khe lấy nước,
// bảng hiệu sáng trên nóc. Chỉ dùng màu phát sáng (không thêm đèn thật). Vùng bấm do main.js tạo riêng để máy vẫn được gộp lệnh vẽ.
export const CAN_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#f8fafc', '#06b6d4'];
export function createVendingMachine() {
  const g = new THREE.Group();
  const W = 0.95, D = 0.75, H = 1.95, F = D / 2;
  const red = std('#dc2626', { roughness: 0.5 }), dark = std('#111827'), trim = std('#f8fafc', { roughness: 0.4 });
  const body = boxMesh(W, H - 0.08, D, red);
  body.position.y = 0.08 + (H - 0.08) / 2;
  g.add(body);
  const plinth = boxMesh(W - 0.06, 0.08, D - 0.06, dark);
  plinth.position.y = 0.04;
  g.add(plinth);
  // Ô trưng bày: nền sáng xanh nhạt, 4 kệ, mỗi kệ 4 lon / chai.
  const winW = 0.6, winH = 1.02, winX = -0.12, winY = 1.14; // đỉnh khung 1.69, chừa chỗ cho bảng hiệu phía trên
  const back = boxMesh(winW, winH, 0.02, std('#e0f2fe', { emissive: '#bae6fd', emissiveIntensity: 0.55 }));
  back.position.set(winX, winY, F + 0.005);
  g.add(back);
  for (const [w, h, x, y] of [[winW + 0.08, 0.04, winX, winY + winH / 2 + 0.02], [winW + 0.08, 0.04, winX, winY - winH / 2 - 0.02], [0.04, winH, winX - winW / 2 - 0.02, winY], [0.04, winH, winX + winW / 2 + 0.02, winY]]) {
    const fr = boxMesh(w, h, 0.05, trim);
    fr.position.set(x, y, F + 0.02);
    g.add(fr);
  }
  const canGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.15, 10), bottleGeo = new THREE.CylinderGeometry(0.035, 0.042, 0.2, 10);
  const shelfM = std('#cbd5e1', { metalness: 0.4, roughness: 0.4 });
  for (let row = 0; row < 4; row++) {
    const y = winY - winH / 2 + 0.06 + row * 0.24;
    const shelf = boxMesh(winW, 0.015, 0.08, shelfM);
    shelf.position.set(winX, y, F + 0.04);
    g.add(shelf);
    for (let i = 0; i < 4; i++) {
      const bottle = row === 3;
      const c = mesh(bottle ? bottleGeo : canGeo, std(CAN_COLORS[(row * 3 + i * 2) % CAN_COLORS.length], { roughness: 0.35, metalness: bottle ? 0 : 0.3 }), { cast: false });
      c.position.set(winX - winW / 2 + 0.09 + i * 0.14, y + (bottle ? 0.1 : 0.08), F + 0.045);
      g.add(c);
    }
  }
  const glass = boxMesh(winW, winH, 0.01, std('#e0f2fe', { transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1 }));
  glass.position.set(winX, winY, F + 0.09);
  glass.castShadow = false;
  g.add(glass);
  // Cột điều khiển: màn số xanh lá, 6 nút bấm, khe đút tiền.
  const panel = boxMesh(0.2, 0.6, 0.02, dark);
  panel.position.set(0.335, 1.35, F + 0.01);
  g.add(panel);
  const screen = boxMesh(0.14, 0.07, 0.01, std('#22c55e', { emissive: '#22c55e', emissiveIntensity: 0.7 }));
  screen.position.set(0.335, 1.56, F + 0.025);
  g.add(screen);
  const btnM = std('#fbbf24', { emissive: '#f59e0b', emissiveIntensity: 0.35 });
  for (let i = 0; i < 6; i++) {
    const b = boxMesh(0.05, 0.035, 0.02, btnM);
    b.position.set(0.305 + (i % 2) * 0.06, 1.46 - Math.floor(i / 2) * 0.06, F + 0.025);
    g.add(b);
  }
  const coin = boxMesh(0.02, 0.07, 0.02, std('#9ca3af', { metalness: 0.6 }));
  coin.position.set(0.335, 1.16, F + 0.025);
  g.add(coin);
  // Khe lấy nước dưới chân.
  const bay = boxMesh(0.62, 0.2, 0.02, dark);
  bay.position.set(-0.08, 0.36, F + 0.01);
  g.add(bay);
  const flap = boxMesh(0.56, 0.12, 0.02, std('#374151'));
  flap.position.set(-0.08, 0.38, F + 0.025);
  g.add(flap);
  // Bảng hiệu sáng trên nóc.
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x2 = c.getContext('2d');
  x2.fillStyle = '#fff1f2'; x2.fillRect(0, 0, 256, 64);
  x2.fillStyle = '#b91c1c'; x2.font = 'bold 34px system-ui, sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
  x2.fillText('COLD DRINKS', 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sign = mesh(new THREE.PlaneGeometry(W - 0.1, 0.2), new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.5, roughness: 0.6 }), { cast: false });
  sign.position.set(0, H - 0.12, F + 0.003); // y 1.73–1.93, trên khung ô kính
  g.add(sign);
  return g;
}
// Lon nước cầm tay (mua ở máy bán nước), gắn vào cẳng tay giống ly cà phê.
export function createCan(color) {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.15, 12), std(color, { roughness: 0.35, metalness: 0.3 }), { cast: false });
  body.position.y = 0.075;
  g.add(body);
  const lid = mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.012, 12), std('#d1d5db', { metalness: 0.6, roughness: 0.3 }), { cast: false });
  lid.position.y = 0.156;
  g.add(lid);
  g.userData.dynamic = true;
  return g;
}

// ---------- Photobooth: buồng chụp ảnh tự sướng + tường treo ảnh ----------
// Buồng chụp: thân hộp, rèm đỏ bên hông, mặt trước có màn hình, ống kính, đèn flash và biển "PHOTO". Mặt trước là +z.
export function createPhotoBooth() {
  const g = new THREE.Group();
  const body = boxMesh(1.5, 2.3, 1.2, std('#1f2937', { roughness: 0.6 }));
  body.position.y = 1.15;
  g.add(body);
  const trim = boxMesh(1.56, 0.12, 1.26, std('#f472b6', { roughness: 0.4 }));
  trim.position.y = 2.3;
  g.add(trim);
  const curtain = boxMesh(0.06, 1.9, 1.0, std('#b91c1c', { roughness: 0.9 }));
  curtain.position.set(0.78, 1.0, -0.05);
  g.add(curtain);
  const panel = boxMesh(1.1, 1.1, 0.06, std('#111827', { roughness: 0.3 }));
  panel.position.set(0, 1.35, 0.62);
  g.add(panel);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.5), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
  screen.position.set(0, 1.2, 0.66);
  g.add(screen);
  const lens = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 16), std('#0f172a', { roughness: 0.2, metalness: 0.6 }));
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 1.72, 0.66);
  g.add(lens);
  const glass = mesh(new THREE.CircleGeometry(0.06, 16), std('#60a5fa', { roughness: 0.05, metalness: 0.4 }));
  glass.position.set(0, 1.72, 0.705);
  g.add(glass);
  for (const dx of [-0.38, 0.38]) {
    const flash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.04), new THREE.MeshBasicMaterial({ color: '#fef3c7' }));
    flash.position.set(dx, 1.72, 0.66);
    g.add(flash);
  }
  const sign = boxMesh(1.2, 0.3, 0.05, std('#fde68a', { emissive: '#f59e0b', emissiveIntensity: 0.6 }));
  sign.position.set(0, 2.1, 0.63);
  g.add(sign);
  const step = boxMesh(1.4, 0.08, 0.7, std('#374151'));
  step.position.set(0, 0.04, 0.95);
  g.add(step);
  // Vùng bấm vô hình phủ cả buồng.
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.5, 1.6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(0, 1.25, 0.1);
  g.add(hit);
  g.userData.hit = hit;
  g.userData.dynamic = true; // flash/màn hình đổi màu lúc chụp, không gộp
  g.userData.flashes = g.children.filter((c) => c.material && c.material.color && c.material.color.getHex() === 0xfef3c7);
  compactGroups(g, { paint: smallPaint() }); // buồng không được batchStatic gộp (có vùng bấm) -> tự gộp các mảng màu đặc
  return g;
}

// ---------------------------------------------------------------------------
// Đèn studio cho góc Photobooth: đèn flash có softbox trên chân 3 càng, vòng ring light, viền bóng đèn kiểu Hollywood.
// Phần phát sáng dùng MeshBasicMaterial riêng (userData.glow) để main.js nháy sáng; các nhóm có userData.dynamic nên
// batchStatic không gộp (phần thân tự gộp nội bộ bằng compactGroups).
// ---------------------------------------------------------------------------
const FLASH_IDLE = '#fff7e0';
// Quầng sáng lúc nháy: sprite tròn mờ cộng sáng (additive), ẩn khi không nháy. Một texture dùng chung.
let _burstTex = null;
function flashBurst(size) {
  if (!_burstTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,250,230,0.75)'); grd.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    _burstTex = new THREE.CanvasTexture(c);
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: _burstTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  sp.scale.setScalar(size);
  sp.visible = false;
  return sp;
}
function tripod(g, h, legM) {
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const leg = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.75, 6), legM);
    leg.position.set(Math.sin(a) * 0.22, 0.32, Math.cos(a) * 0.22);
    leg.rotation.set(Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55);
    g.add(leg);
  }
  const pole = mesh(new THREE.CylinderGeometry(0.02, 0.02, h - 0.5, 8), legM);
  pole.position.y = 0.5 + (h - 0.5) / 2;
  g.add(pole);
}
// Đèn flash studio: softbox vuông (hình chóp cụt) mặt trước là +z, chĩa hơi chúc xuống.
export function createStudioFlash(color = '#111827') {
  const g = new THREE.Group();
  const legM = std('#27272a', { metalness: 0.5, roughness: 0.4 });
  tripod(g, 1.75, legM);
  const head = new THREE.Group();
  head.position.y = 1.85;
  head.rotation.x = 0.25;
  g.add(head);
  const unit = boxMesh(0.2, 0.2, 0.3, std('#1f2937', { roughness: 0.5 }));
  unit.position.z = -0.2;
  head.add(unit);
  const box = mesh(new THREE.CylinderGeometry(0.42, 0.12, 0.45, 4, 1, true), std(color, { roughness: 0.8, side: THREE.DoubleSide }));
  box.rotation.set(Math.PI / 2, Math.PI / 4, 0);
  box.position.z = 0.17;
  head.add(box);
  const glowM = new THREE.MeshBasicMaterial({ color: FLASH_IDLE, toneMapped: false });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.58), glowM);
  face.position.z = 0.395;
  head.add(face);
  const burst = flashBurst(2.6);
  burst.position.z = 0.5;
  head.add(burst);
  g.userData.glow = glowM;
  g.userData.burst = burst;
  g.userData.dynamic = true;
  compactGroups(g, { paint: smallPaint() });
  return g;
}
// Ring light: vòng sáng trên chân cao, có kẹp điện thoại ở giữa.
export function createRingLight() {
  const g = new THREE.Group();
  const legM = std('#27272a', { metalness: 0.5, roughness: 0.4 });
  tripod(g, 1.45, legM);
  const glowM = new THREE.MeshBasicMaterial({ color: FLASH_IDLE, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 10, 40), glowM);
  ring.position.y = 1.75;
  g.add(ring);
  const phone = boxMesh(0.08, 0.15, 0.015, std('#0f172a', { roughness: 0.3 }));
  phone.position.set(0, 1.75, 0.01);
  g.add(phone);
  const arm = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), legM);
  arm.position.set(0, 1.6, 0);
  g.add(arm);
  g.userData.glow = glowM;
  g.userData.dynamic = true;
  compactGroups(g, { paint: smallPaint() });
  return g;
}
// Viền bóng đèn kiểu phòng trang điểm Hollywood quanh một khung w×h (mặt trước +z). Bóng xen kẽ 2 material để chạy đèn.
export function createBulbFrame(w, h, gap = 0.28) {
  const g = new THREE.Group();
  const mats = [new THREE.MeshBasicMaterial({ color: '#fde68a', toneMapped: false }), new THREE.MeshBasicMaterial({ color: '#fbbf24', toneMapped: false })];
  const geo = new THREE.SphereGeometry(0.045, 10, 8);
  // Đi vòng quanh viền (trái lên, trên sang phải, phải xuống), đặt bóng đều nhau; bóng kề nhau khác màu để "chạy đèn".
  const nx = Math.max(1, Math.round(w / gap)), ny = Math.max(1, Math.round((h - 0.05) / gap));
  const pts = [];
  for (let k = 0; k < ny; k++) pts.push([-w / 2, 0.05 + (k * (h - 0.05)) / ny]);
  for (let k = 0; k < nx; k++) pts.push([-w / 2 + (k * w) / nx, h]);
  for (let k = 0; k <= ny; k++) pts.push([w / 2, h - (k * (h - 0.05)) / ny]);
  // Gộp thành 2 mesh (mỗi màu một mesh) thay vì ~50 bóng riêng lẻ -> 2 lệnh vẽ.
  [0, 1].forEach((k) => {
    const parts = pts.filter((_, i) => i % 2 === k).map(([x, y]) => geo.clone().translate(x, y, 0));
    g.add(new THREE.Mesh(mergeGeometries(parts), mats[k]));
  });
  g.userData.mats = mats;
  g.userData.dynamic = true;
  return g;
}

// Tường treo ảnh: tấm bảng gỗ, khung ảnh xếp lưới. Mỗi khung có mặt ảnh (MeshBasicMaterial, map gán sau). Mặt trước là +z.
export function createPhotoWall(cols = 4, rows = 3) {
  const g = new THREE.Group();
  const W = 4.6, H = 2.5;
  const board = boxMesh(W, H + 0.1, 0.1, std('#8b5e3c', { roughness: 0.85 })); // chạm sàn, không hở chân
  board.position.y = (H + 0.1) / 2;
  g.add(board);
  const title = boxMesh(1.6, 0.26, 0.04, std('#fde68a', { emissive: '#f59e0b', emissiveIntensity: 0.5 }));
  title.position.set(0, H + 0.05, 0.06);
  g.add(title);
  const frames = [];
  const fw = 0.78, fh = 0.78 * 334 / 360, gapX = (W - 0.4 - cols * fw) / (cols - 1), gapY = (H - 0.45 - rows * fh) / (rows - 1); // đúng tỉ lệ ảnh polaroid 360×334
  const frameM = std('#fafaf9', { roughness: 0.6 });
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = -W / 2 + 0.2 + fw / 2 + c * (fw + gapX);
    const y = H + 0.1 - 0.2 - fh / 2 - r * (fh + gapY);
    const frame = boxMesh(fw + 0.06, fh + 0.06, 0.04, frameM);
    frame.position.set(x, y, 0.07);
    g.add(frame);
    const mat = new THREE.MeshBasicMaterial({ color: '#d6d3d1', toneMapped: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), mat);
    plane.position.set(x, y, 0.095);
    plane.userData.dynamic = true;
    g.add(plane);
    frames.push({ plane, mat, id: null, photo: null });
  }
  g.userData.frames = frames; // chỉ mặt ảnh (plane.userData.dynamic) đổi theo thời gian; bảng gỗ + viền khung gộp như đồ tĩnh
  return g;
}

// ---------- Khu Gym & Hồ bơi ----------
const gymMetal = () => std('#374151', { roughness: 0.5, metalness: 0.5 });
// Máy chạy bộ: bệ, băng chạy, cột + bảng điều khiển. Người đứng ở local (0, 0, 0.1), mặt quay +z... quay về bảng (-z).
export function createTreadmill(color = '#1f2937') {
  const g = new THREE.Group();
  const base = boxMesh(0.8, 0.14, 1.9, std(color, { roughness: 0.6 }));
  base.position.y = 0.07;
  g.add(base);
  const belt = boxMesh(0.6, 0.02, 1.5, std('#111827', { roughness: 0.9 }));
  belt.position.set(0, 0.15, 0.1);
  g.add(belt);
  // Vạch băng chạy (nhóm động): trôi về sau theo tốc người chạy (src/gym/index.js movingCardio); không ai chạy thì đứng.
  const stripes = []; for (let i = 0; i < 6; i++) { const st = boxMesh(0.56, 0.006, 0.05, std('#475569', { roughness: 0.8 })); st.position.set(0, 0.163, -0.65 + i * 0.25); st.userData.dynamic = true; g.add(st); stripes.push(st); }
  g.userData.tread = { stripes, z0: -0.65, len: 1.5, gap: 0.25 };
  for (const dx of [-0.36, 0.36]) {
    const rail = boxMesh(0.04, 0.04, 0.9, gymMetal());
    rail.position.set(dx, 1.0, -0.3);
    g.add(rail);
    const post = boxMesh(0.04, 0.95, 0.04, gymMetal());
    post.position.set(dx, 0.55, -0.75);
    g.add(post);
  }
  const consoleBox = boxMesh(0.76, 0.3, 0.1, std('#0f172a', { roughness: 0.4 }));
  consoleBox.position.set(0, 1.25, -0.75);
  consoleBox.rotation.x = -0.35;
  g.add(consoleBox);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.16), new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
  screen.position.set(0, 1.28, -0.69);
  screen.rotation.x = -0.35;
  g.add(screen);
  return g;
}

// Ghế đẩy tạ: băng ghế, giá đỡ, thanh tạ có bánh. Người nằm ngửa trên ghế (seat h 0.5), đầu về -z.
export function createBenchPress() {
  const g = new THREE.Group();
  const pad = boxMesh(0.45, 0.1, 1.9, std('#b91c1c', { roughness: 0.7 }));
  pad.position.set(0, 0.6, -0.1);
  g.add(pad);
  for (const dz of [-0.8, 0.6]) {
    const leg = boxMesh(0.4, 0.55, 0.06, gymMetal());
    leg.position.set(0, 0.275, dz);
    g.add(leg);
  }
  for (const dx of [-0.6, 0.6]) {
    const post = boxMesh(0.06, 1.3, 0.06, gymMetal());
    post.position.set(dx, 0.68, -0.5);
    g.add(post);
  }
  // Thanh tạ + bánh tạ là nhóm riêng (không gộp tĩnh): có người nằm đẩy thì main.js đặt thanh theo hai bàn tay (lên xuống theo nhịp).
  const barG = new THREE.Group();
  barG.userData.dynamic = true;
  barG.position.set(0, BENCH_BAR_Y, -0.5); // chỗ gác trên giá
  // Không đổ bóng (shadow map tĩnh, bóng sẽ nằm lại chỗ giá). Bánh tạ ở |x| ≥ 0,9, ngoài tầm tay lúc hạ tạ (tay tới ~0,8 với người rất cao).
  const bar = mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 8), std('#9ca3af', { metalness: 0.8, roughness: 0.3 }), { cast: false });
  bar.rotation.z = Math.PI / 2;
  barG.add(bar);
  const plateM = std('#111827', { roughness: 0.6 });
  for (const dx of [-1.0, -0.93, 0.93, 1.0]) {
    const plate = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16), plateM, { cast: false });
    plate.rotation.z = Math.PI / 2;
    plate.position.set(dx, 0, 0);
    barG.add(plate);
  }
  compactGroups(barG, { paint: smallPaint() }); // thanh + 4 bánh -> 1 mesh tô màu đỉnh
  g.add(barG);
  g.userData.bar = barG;
  return g;
}
export const BENCH_BAR_Y = 1.35;

// Kệ tạ tay 2 tầng với các cặp tạ màu.
export function createDumbbellRack() {
  const g = new THREE.Group();
  const frame = gymMetal();
  for (const y of [0.35, 0.75]) {
    const shelf = boxMesh(1.6, 0.04, 0.4, frame);
    shelf.position.set(0, y, 0);
    shelf.rotation.x = -0.15;
    g.add(shelf);
  }
  for (const dx of [-0.75, 0.75]) { const post = boxMesh(0.05, 0.85, 0.05, frame); post.position.set(dx, 0.42, -0.15); g.add(post); }
  const colors = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7'];
  colors.forEach((c, i) => {
    for (const y of [0.42, 0.82]) {
      const db = new THREE.Group();
      const handle = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), std('#9ca3af', { metalness: 0.8 }));
      handle.rotation.z = Math.PI / 2;
      db.add(handle);
      for (const dx of [-0.1, 0.1]) { const head = mesh(new THREE.CylinderGeometry(0.05 + i * 0.008, 0.05 + i * 0.008, 0.06, 10), std(c, { roughness: 0.5 })); head.rotation.z = Math.PI / 2; head.position.x = dx; db.add(head); }
      db.position.set(-0.6 + i * 0.3, y, 0.02);
      g.add(db);
    }
  });
  return g;
}

// Thảm yoga cuộn nửa / trải phẳng.
export function createYogaMat(color = '#a78bfa') {
  const g = new THREE.Group();
  const mat = boxMesh(0.65, 0.02, 1.8, std(color, { roughness: 0.95 }));
  mat.position.y = 0.035; // trên sàn cao su (đỉnh 0,022)
  g.add(mat);
  return g;
}

// Hồ bơi: bể lõm (đáy gạch xanh nhạt), thành bể, mặt nước trong mờ ở y = −0,12, thang và dải gạch viền. Kích thước mặt trong w × d.
export function createPool(w = 12, d = 7, lanes = 0) {
  const g = new THREE.Group();
  const DEPTH = 1.3;
  const tile = std('#bae6fd', { roughness: 0.8 });
  const floor = boxMesh(w, 0.1, d, tile);
  floor.position.y = -DEPTH - 0.05;
  floor.receiveShadow = true;
  g.add(floor);
  // 4 thành bể (mặt trong lát gạch).
  for (const [sx, sz, px, pz] of [[0.12, d, -w / 2 - 0.06, 0], [0.12, d, w / 2 + 0.06, 0], [w + 0.24, 0.12, 0, -d / 2 - 0.06], [w + 0.24, 0.12, 0, d / 2 + 0.06]]) {
    const wall = boxMesh(sx, DEPTH, sz, tile);
    wall.position.set(px, -DEPTH / 2, pz);
    g.add(wall);
  }
  // Viền gạch quanh miệng hồ (nổi nhẹ để không z-fight với sàn).
  const rim = std('#e7e5e4', { roughness: 0.9 });
  for (const [sx, sz, px, pz] of [[0.5, d + 1, -w / 2 - 0.25, 0], [0.5, d + 1, w / 2 + 0.25, 0], [w + 1, 0.5, 0, -d / 2 - 0.25], [w + 1, 0.5, 0, d / 2 + 0.25]]) {
    const r = boxMesh(sx, 0.06, sz, rim);
    r.position.set(px, 0.03, pz);
    r.castShadow = false;
    g.add(r);
  }
  // Mặt nước: trong mờ, màu xanh; dải sóng mờ hơn phía trên để có cảm giác lấp lánh.
  const water = new THREE.Mesh(new THREE.PlaneGeometry(w, d, 1, 1), new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.55, roughness: 0.15, metalness: 0.1, depthWrite: false }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.12;
  water.receiveShadow = true;
  water.castShadow = false;
  water.userData.dynamic = true; // không gộp (tô vertex sẽ mất transparent)
  g.add(water);
  g.userData.water = water;
  // Làn bơi dọc chiều dài (x): vạch đen dưới đáy giữa mỗi làn, dây phao nổi (phao đỏ/trắng xen kẽ) ngăn các làn, vạch chữ T ở hai đầu.
  const laneW = lanes ? d / lanes : 0;
  for (let i = 0; i < lanes; i++) {
    const zc = -d / 2 + laneW * (i + 0.5);
    const mark = boxMesh(w - 1.0, 0.012, 0.16, std('#1f2937', { roughness: 0.9 }));
    mark.position.set(0, -DEPTH + 0.012, zc); mark.castShadow = false; g.add(mark);
    for (const sx of [-1, 1]) { const tbar = boxMesh(0.16, 0.012, 1.0, std('#1f2937', { roughness: 0.9 })); tbar.position.set(sx * (w / 2 - 0.5), -DEPTH + 0.012, zc); tbar.castShadow = false; g.add(tbar); }
  }
  for (let i = 1; i < lanes; i++) {
    const z = -d / 2 + laneW * i;
    const rope = new THREE.Group();
    const n = Math.floor(w / 0.5);
    for (let k = 0; k < n; k++) {
      const float = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.46, 8), std(k % 2 ? '#ef4444' : '#f8fafc', { roughness: 0.6 }));
      float.rotation.z = Math.PI / 2;
      float.position.set(-w / 2 + 0.25 + k * 0.5, 0, 0);
      rope.add(float);
    }
    rope.position.set(0, -0.1, z);
    g.add(rope);
  }
  // Thang lên xuống ở 2 góc.
  for (const sx of [-1, 1]) {
    const ladder = new THREE.Group();
    for (const dx of [-0.2, 0.2]) { const rail = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 8), std('#e5e7eb', { metalness: 0.8, roughness: 0.3 })); rail.position.set(dx, -0.5, 0); ladder.add(rail); const top = mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 16, Math.PI), std('#e5e7eb', { metalness: 0.8, roughness: 0.3 })); top.position.set(dx, 0.3, 0.2); top.rotation.y = Math.PI / 2; ladder.add(top); }
    for (let i = 0; i < 4; i++) { const step = boxMesh(0.4, 0.03, 0.08, std('#e5e7eb', { metalness: 0.6 })); step.position.set(0, -0.2 - i * 0.3, 0); ladder.add(step); }
    ladder.position.set(sx * (w / 2 - 0.8), 0, d / 2 - 0.08); // trong lòng bể, sát thành
    g.add(ladder);
  }
  return g;
}

// Ghế nằm phơi nắng cạnh hồ (lưng dựng), seat lie-like nhưng ngồi ngả.
export function createSunLounger(color = '#f97316') {
  const g = new THREE.Group();
  const seat = boxMesh(0.7, 0.08, 1.2, std(color, { roughness: 0.8 }));
  seat.position.set(0, 0.35, 0.3);
  g.add(seat);
  const back = boxMesh(0.7, 0.08, 0.8, std(color, { roughness: 0.8 }));
  back.position.set(0, 0.6, -0.55);
  back.rotation.x = 0.7; // tựa dốc lên về phía đầu (−z)
  g.add(back);
  for (const [dx, dz] of [[-0.3, 0.8], [0.3, 0.8], [-0.3, -0.3], [0.3, -0.3]]) { const leg = boxMesh(0.04, 0.32, 0.04, std('#e7e5e4')); leg.position.set(dx, 0.16, dz); g.add(leg); }
  return g;
}

// Ô che nắng: cột + tán.
export function createUmbrella(color = '#fde68a') {
  const g = new THREE.Group();
  const pole = mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 8), std('#e7e5e4'));
  pole.position.y = 1.2;
  g.add(pole);
  const canopy = mesh(new THREE.ConeGeometry(1.3, 0.5, 8), std(color, { roughness: 0.8 }));
  canopy.position.y = 2.5;
  g.add(canopy);
  const base = mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.08, 12), std('#9ca3af'));
  base.position.y = 0.04;
  g.add(base);
  return g;
}

// Ghế cứu hộ cao.
// Cầu nhảy nghệ thuật (ván nhún) cao h: chân cầu (tháp) + cầu thang phía sau, ván nhô ra phía −x (về hồ) dài BOARD_LEN.
// Hệ toạ độ cục bộ không xoay: tháp x 0..1,2, cầu thang x 1,2..1,2+run, ván từ x 0,6 tới 0,6−BOARD_LEN. Ván là nhóm động
// userData.flex (gốc ở đuôi ván): main.js xoay rotation.z để mũi ván võng xuống khi nhún. userData.info: số liệu cho hoạt ảnh/nav.
export const BOARD_LEN = 3.2, BOARD_RISE = 0.25, BOARD_TREAD = 0.24;
export function createDivingBoard(h = 1) {
  const g = new THREE.Group();
  const concrete = std('#e5e7eb', { roughness: 0.8 }), rail = std('#cbd5e1', { metalness: 0.7, roughness: 0.3 });
  const n = Math.round(h / BOARD_RISE), run = BOARD_TREAD * (n - 1);
  const tower = boxMesh(1.2, h, 1.0, concrete); tower.position.set(0.6, h / 2, 0); g.add(tower);
  const deck = boxMesh(1.24, 0.06, 1.04, std('#0ea5e9', { roughness: 0.7 })); deck.position.set(0.6, h + 0.03, 0); g.add(deck); // mặt sàn chống trượt
  // Bậc thang: khối đặc từ sàn lên, bậc i (1..n−1) cao h − i·rise, sát tháp là bậc cao nhất.
  for (let i = 1; i < n; i++) { const top = h - i * BOARD_RISE; const st = boxMesh(BOARD_TREAD + 0.01, top, 0.8, concrete); st.position.set(1.2 + BOARD_TREAD * (i - 0.5), top / 2, 0); g.add(st); }
  // Tay vịn dọc cầu thang (2 bên) + lan can quanh mặt tháp (bỏ mặt trước nơi ra ván).
  for (const sz of [-0.42, 0.42]) {
    if (n > 1) {
      const len = Math.hypot(run, h - BOARD_RISE), r = mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 8), rail);
      r.rotation.z = Math.atan2(run, h - BOARD_RISE); r.position.set(1.2 + run / 2, BOARD_RISE + (h - BOARD_RISE) / 2 + 0.9, sz); g.add(r);
      const post = boxMesh(0.04, 0.9, 0.04, rail); post.position.set(1.2 + run, BOARD_RISE + 0.45, sz); g.add(post);
    }
    const top = boxMesh(1.2, 0.04, 0.04, rail); top.position.set(0.6, h + 0.95, sz * 1.15); g.add(top);
    for (const px of [0.05, 1.15]) { const p = boxMesh(0.04, 0.95, 0.04, rail); p.position.set(px, h + 0.48, sz * 1.15); g.add(p); }
  }
  // Ván nhún: nhóm động gốc ở đuôi ván (x 0,6), mặt ván xanh có viền trắng ở mũi.
  const flex = new THREE.Group();
  flex.userData.dynamic = true;
  flex.position.set(0.6, h + 0.09, 0);
  // Ván động: không đổ bóng (shadow map tĩnh).
  const plank = mesh(new THREE.BoxGeometry(BOARD_LEN, 0.06, 0.5), std('#1d4ed8', { roughness: 0.6 }), { cast: false }); plank.position.set(-BOARD_LEN / 2, 0, 0); flex.add(plank);
  const nose = mesh(new THREE.BoxGeometry(0.12, 0.065, 0.5), std('#f8fafc', { roughness: 0.6 }), { cast: false }); nose.position.set(-BOARD_LEN + 0.06, 0.002, 0); flex.add(nose);
  compactGroups(flex, { paint: smallPaint() });
  g.add(flex);
  g.userData.flex = flex;
  g.userData.info = { h, n, run, top: h + 0.12 }; // top = mặt ván (chỗ đứng)
  return g;
}

export function createLifeguardChair() {
  const g = new THREE.Group();
  const m = std('#f8fafc', { roughness: 0.8 });
  for (const [dx, dz] of [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]]) { const leg = boxMesh(0.06, 1.6, 0.06, m); leg.position.set(dx, 0.8, dz); g.add(leg); }
  const seat = boxMesh(0.8, 0.08, 0.7, std('#ef4444', { roughness: 0.7 }));
  seat.position.y = 1.6;
  g.add(seat);
  const back = boxMesh(0.8, 0.6, 0.06, std('#ef4444', { roughness: 0.7 }));
  back.position.set(0, 1.9, -0.32);
  g.add(back);
  for (let i = 0; i < 4; i++) { const step = boxMesh(0.5, 0.04, 0.12, m); step.position.set(0, 0.3 + i * 0.4, 0.45 - i * 0.05); g.add(step); }
  return g;
}

// Bục xuất phát: khối nghiêng trên đế, có số làn. Mặt dốc hướng +x (về phía hồ).
export function createStartBlock(n = 1) {
  const g = new THREE.Group();
  const base = boxMesh(0.55, 0.5, 0.6, std('#e5e7eb', { roughness: 0.6 }));
  base.position.y = 0.25;
  g.add(base);
  const top = boxMesh(0.55, 0.08, 0.6, std('#2563eb', { roughness: 0.5 }));
  top.position.set(0, 0.55, 0);
  top.rotation.z = -0.12;
  g.add(top);
  const grip = boxMesh(0.05, 0.03, 0.5, std('#1e3a8a')); // tay nắm ngang mép trước bục (dọc z), không nhô ra hồ
  grip.position.set(0.2, 0.59, 0);
  g.add(grip);
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#1e3a8a'; ctx.font = '700 44px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), 32, 34);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const num = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  num.position.set(-0.28, 0.3, 0);
  num.rotation.y = -Math.PI / 2;
  g.add(num);
  return g;
}

// ---------- Gym: thêm máy tập ----------
// Xe đạp tập: khung, yên, tay lái, bánh đà. Người ngồi yên (seat h 0,95) quay mặt -z.
export function createExerciseBike(color = '#1f2937') {
  const g = new THREE.Group();
  const frame = std(color, { roughness: 0.5, metalness: 0.4 });
  const base1 = boxMesh(0.6, 0.06, 0.1, frame); base1.position.set(0, 0.03, 0.45); g.add(base1);
  const base2 = boxMesh(0.6, 0.06, 0.1, frame); base2.position.set(0, 0.03, -0.45); g.add(base2);
  const spine = boxMesh(0.08, 0.06, 0.9, frame); spine.position.set(0, 0.06, 0); g.add(spine);
  const post = boxMesh(0.07, 0.85, 0.07, frame); post.position.set(0, 0.48, 0.25); g.add(post);
  const saddle = boxMesh(0.28, 0.06, 0.22, std('#111827', { roughness: 0.8 })); saddle.position.set(0, 0.92, 0.25); g.add(saddle);
  const stem = boxMesh(0.07, 1.0, 0.07, frame); stem.position.set(0, 0.55, -0.35); stem.rotation.x = 0.25; g.add(stem);
  const bars = boxMesh(0.5, 0.05, 0.05, frame); bars.position.set(0, 1.05, -0.48); g.add(bars);
  // Bánh đà + tay quay là nhóm động: xoay theo bàn chân người đạp (src/gym/index.js movingCardio); nan để thấy quay.
  const wheelG = new THREE.Group(); wheelG.userData.dynamic = true; wheelG.position.set(0, 0.36, -0.3); g.add(wheelG);
  const wheel = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 20), std('#9ca3af', { metalness: 0.7, roughness: 0.3 })); wheel.rotation.z = Math.PI / 2; wheelG.add(wheel);
  const spokeW = boxMesh(0.1, 0.5, 0.05, std('#374151')); wheelG.add(spokeW);
  const crank = new THREE.Group(); crank.userData.dynamic = true; crank.position.set(0, 0.38, 0.05); g.add(crank);
  for (const sx of [-1, 1]) { const arm = boxMesh(0.03, 0.03, 0.17, std('#374151')); arm.position.set(sx * 0.11, 0, sx * 0.085); crank.add(arm); const pedal = boxMesh(0.08, 0.03, 0.1, std('#111827')); pedal.position.set(sx * 0.15, 0, sx * 0.17); crank.add(pedal); }
  g.userData.bikeParts = { crank, wheel: wheelG };
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.14), new THREE.MeshBasicMaterial({ color: '#22d3ee' })); screen.position.set(0, 1.18, -0.44); screen.rotation.x = -0.4; g.add(screen);
  return g;
}

// Máy chèo: ray dài, ghế trượt, bánh gió, tay kéo. Người ngồi (h 0,5) quay mặt -z (về bánh gió).
export function createRowingMachine() {
  const g = new THREE.Group();
  const frame = gymMetal();
  const rail = boxMesh(0.2, 0.08, 2.0, std('#9ca3af', { metalness: 0.6, roughness: 0.4 })); rail.position.set(0, 0.3, 0.2); g.add(rail);
  for (const dz of [-0.7, 1.1]) { const leg = boxMesh(0.5, 0.06, 0.06, frame); leg.position.set(0, 0.03, dz); g.add(leg); const post = boxMesh(0.06, 0.3, 0.06, frame); post.position.set(0, 0.17, dz); g.add(post); }
  const seat = boxMesh(0.34, 0.06, 0.3, std('#111827', { roughness: 0.8 })); seat.position.set(0, 0.42, 0.2); g.add(seat);
  const fanG = new THREE.Group(); fanG.userData.dynamic = true; fanG.position.set(0, 0.45, -0.95); fanG.rotation.x = Math.PI / 2; g.add(fanG); // bánh đà: quay khi kéo (src/gym/index.js movingParts)
  const fan = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 20), std('#374151', { roughness: 0.5 })); fanG.add(fan);
  const spoke = boxMesh(0.5, 0.23, 0.05, std('#9ca3af', { metalness: 0.6 })); fanG.add(spoke); // nan để thấy quay
  for (const sx of [-1, 1]) { const foot = boxMesh(0.12, 0.3, 0.06, std('#111827')); foot.position.set(sx * 0.17, 0.4, -0.55); foot.rotation.x = -0.5; g.add(foot); }
  const handle = boxMesh(0.4, 0.04, 0.04, std('#111827')); handle.position.set(0, 0.7, -0.35); handle.userData.dynamic = true; g.add(handle); // tay chèo: theo hai bàn tay người chèo
  g.userData.rower = { handle, fan: fanG };
  return g;
}

// Bao cát treo trên giá. Người đứng đấm ở local (0, 0, 0.9) quay mặt -z.
export function createPunchingBag() {
  const g = new THREE.Group();
  const frame = gymMetal();
  const base = mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.08, 16), std('#111827')); base.position.y = 0.04; g.add(base);
  const post = boxMesh(0.08, 2.4, 0.08, frame); post.position.set(0, 1.2, -0.45); g.add(post);
  const arm = boxMesh(0.08, 0.08, 0.6, frame); arm.position.set(0, 2.38, -0.15); g.add(arm);
  const chain = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), std('#9ca3af', { metalness: 0.8 })); chain.position.set(0, 2.2, 0.1); g.add(chain);
  // Bao + đai là nhóm động treo ở đầu xích (không gộp tĩnh): quest boxing v2 lắc / văng bao theo đòn (src/gym/st/box.js tìm userData.dynamic === 'bag').
  const swing = new THREE.Group(); swing.userData.dynamic = 'bag'; swing.position.set(0, 2.05, 0.1); g.add(swing);
  const bag = mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.1, 16), std('#b91c1c', { roughness: 0.7 })); bag.position.set(0, -0.55, 0); swing.add(bag);
  const band = mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.08, 16), std('#1f2937')); band.position.set(0, -0.1, 0); swing.add(band);
  return g;
}

// Giá squat: 2 cột có nấc, thanh tạ gác trên cao.
export function createSquatRack() {
  const g = new THREE.Group();
  const frame = gymMetal();
  for (const dx of [-0.6, 0.6]) {
    const post = boxMesh(0.08, 2.2, 0.08, frame); post.position.set(dx, 1.1, 0); g.add(post);
    const foot = boxMesh(0.08, 0.06, 0.8, frame); foot.position.set(dx, 0.03, 0); g.add(foot);
    for (let i = 0; i < 6; i++) { const peg = boxMesh(0.06, 0.03, 0.12, frame); peg.position.set(dx, 0.6 + i * 0.28, 0.1); g.add(peg); }
    const hook = boxMesh(0.1, 0.06, 0.16, frame); hook.position.set(dx, 1.45, 0.14); g.add(hook);
  }
  const top = boxMesh(1.36, 0.08, 0.08, frame); top.position.set(0, 2.2, 0); g.add(top);
  const bar = mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.0, 8), std('#9ca3af', { metalness: 0.8, roughness: 0.3 })); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.5, 0.16); g.add(bar);
  for (const dx of [-0.85, -0.77, 0.77, 0.85]) { const plate = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16), std('#1d4ed8', { roughness: 0.6 })); plate.rotation.z = Math.PI / 2; plate.position.set(dx, 1.5, 0.16); g.add(plate); }
  return g;
}

// Máy kéo cáp: khung cao, tấm tạ chồng, tay kéo.
export function createCableMachine() {
  const g = new THREE.Group();
  const frame = gymMetal();
  for (const dx of [-0.35, 0.35]) { const post = boxMesh(0.08, 2.3, 0.08, frame); post.position.set(dx, 1.15, -0.2); g.add(post); }
  const top = boxMesh(0.9, 0.08, 0.3, frame); top.position.set(0, 2.3, -0.2); g.add(top);
  const base = boxMesh(0.9, 0.06, 0.8, frame); base.position.set(0, 0.03, 0); g.add(base);
  const stack = boxMesh(0.4, 0.9, 0.2, std('#111827', { roughness: 0.6 })); stack.position.set(0, 0.5, -0.25); g.add(stack);
  for (let i = 0; i < 8; i++) { const line = boxMesh(0.42, 0.01, 0.21, std('#4b5563')); line.position.set(0, 0.12 + i * 0.1, -0.25); g.add(line); }
  const cable = mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.2, 6), std('#e5e7eb', { metalness: 0.8 })); cable.position.set(0, 1.6, 0.05); g.add(cable);
  const bar = boxMesh(0.6, 0.04, 0.04, std('#9ca3af', { metalness: 0.8 })); bar.position.set(0, 1.0, 0.05); g.add(bar);
  const seat = boxMesh(0.4, 0.08, 0.35, std('#b91c1c', { roughness: 0.7 })); seat.position.set(0, 0.45, 0.35); g.add(seat);
  const pad = boxMesh(0.4, 0.06, 0.2, std('#b91c1c', { roughness: 0.7 })); pad.position.set(0, 0.95, 0.2); g.add(pad);
  return g;
}

// Dãy tạ ấm trên khay.
export function createKettlebells() {
  const g = new THREE.Group();
  const tray = boxMesh(1.4, 0.06, 0.4, gymMetal()); tray.position.y = 0.03; g.add(tray);
  ['#111827', '#1d4ed8', '#16a34a', '#eab308', '#dc2626'].forEach((c, i) => {
    const r = 0.1 + i * 0.015;
    const ball = mesh(new THREE.SphereGeometry(r, 12, 10), std(c, { roughness: 0.5 })); ball.position.set(-0.55 + i * 0.28, 0.06 + r, 0); g.add(ball);
    const handle = mesh(new THREE.TorusGeometry(0.07, 0.015, 8, 14, Math.PI), std('#111827')); handle.position.set(-0.55 + i * 0.28, 0.06 + r * 2 - 0.02, 0); g.add(handle);
  });
  return g;
}

// Bóng thuốc xếp trên giá.
export function createMedicineBalls() {
  const g = new THREE.Group();
  const rack = boxMesh(1.0, 0.04, 0.4, gymMetal()); rack.position.y = 0.3; g.add(rack);
  for (const dx of [-0.45, 0.45]) { const leg = boxMesh(0.05, 0.3, 0.3, gymMetal()); leg.position.set(dx, 0.15, 0); g.add(leg); }
  ['#f97316', '#0ea5e9', '#a855f7'].forEach((c, i) => { const b = mesh(new THREE.SphereGeometry(0.14, 12, 10), std(c, { roughness: 0.8 })); b.position.set(-0.33 + i * 0.33, 0.46, 0); g.add(b); });
  return g;
}

// Tủ đồ gym: dãy tủ sắt có cửa, khoá.
export function createLockers(n = 6) {
  const g = new THREE.Group();
  const body = boxMesh(0.5 * n, 1.9, 0.45, std('#64748b', { roughness: 0.5, metalness: 0.3 })); body.position.y = 0.95; g.add(body);
  for (let i = 0; i < n; i++) {
    const door = boxMesh(0.44, 1.8, 0.03, std(i % 2 ? '#94a3b8' : '#7c8aa0', { roughness: 0.5, metalness: 0.3 })); door.position.set(-0.25 * n + 0.25 + i * 0.5, 0.95, 0.24); g.add(door);
    const vent = boxMesh(0.2, 0.08, 0.01, std('#334155')); vent.position.set(-0.25 * n + 0.25 + i * 0.5, 1.6, 0.26); g.add(vent);
    const lock = boxMesh(0.04, 0.06, 0.02, std('#111827')); lock.position.set(-0.25 * n + 0.4 + i * 0.5, 1.0, 0.26); g.add(lock);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Võ đài boxing (game đối kháng): sàn đài nâng cao, 4 cột góc, 3 tầng dây, bậc lên ở góc trước.
// Gốc ở tâm sàn đài (mặt sàn ở y = RING_H). Dây và cột là solid riêng của nav (main chặn cả khối).
// ---------------------------------------------------------------------------
export const RING_H = 0.45;
export function createBoxingRing(size = 7.2) {
  const g = new THREE.Group();
  const h = RING_H, half = size / 2;
  const base = boxMesh(size + 0.6, h, size + 0.6, std('#1e293b', { roughness: 0.9 }));
  base.position.y = h / 2;
  g.add(base);
  // Váy đài đỏ quanh thân.
  const skirt = boxMesh(size + 0.64, h - 0.08, size + 0.64, std('#b91c1c', { roughness: 0.85 }));
  skirt.position.y = h / 2 - 0.02;
  g.add(skirt);
  // Mặt sàn bạt xanh đậm có vòng tròn giữa.
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1d4ed8'; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(256, 256, 120, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '800 150px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🥊', 256, 262);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 6; ctx.strokeRect(40, 40, 432, 432);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = mesh(new THREE.PlaneGeometry(size + 0.6, size + 0.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), { cast: false });
  mat.rotation.x = -Math.PI / 2; mat.position.y = h + 0.005;
  g.add(mat);
  // Cột góc + đệm cột (2 đỏ, 2 xanh) và dây 3 tầng.
  const postM = std('#e5e7eb', { metalness: 0.5, roughness: 0.35 });
  const ropeM = [std('#f8fafc'), std('#dc2626'), std('#f8fafc')];
  const corners = [[-half, -half], [half, -half], [half, half], [-half, half]];
  corners.forEach(([x, z], i) => {
    const post = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 10), postM);
    post.position.set(x, h + 0.75, z); g.add(post);
    const pad = mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.0, 12), std(i % 2 ? '#2563eb' : '#dc2626'));
    pad.position.set(x, h + 0.85, z); g.add(pad);
  });
  for (let k = 0; k < 3; k++) {
    const y = h + 0.5 + k * 0.4;
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = corners[i], [x1, z1] = corners[(i + 1) % 4];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const rope = mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 6), ropeM[k], { cast: false });
      rope.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
      rope.rotation.z = Math.PI / 2;
      rope.rotation.y = Math.atan2(z1 - z0, x1 - x0) * -1;
      rope.userData.dynamic = true; // không gộp tĩnh (batchStatic): võ đài làm dây võng khi người bị văng chạm dây (fight.js ropeFx)
      g.add(rope);
    }
  }
  // Bậc lên đài ở góc trước-trái (phía +z).
  const step1 = boxMesh(0.9, h / 2, 0.5, std('#334155')); step1.position.set(-half + 0.1, h / 4, half + 0.55); g.add(step1);
  const step2 = boxMesh(0.9, h, 0.3, std('#334155')); step2.position.set(-half + 0.1, h / 2, half + 0.18); g.add(step2);
  return g;
}

// Đèn chiếu sân khấu treo trên đài: thanh ngang + 4 đèn rọi xuống (không tạo light thật, chỉ hình).
export function createRingLights(span = 7) {
  const g = new THREE.Group();
  const bar = mesh(new THREE.CylinderGeometry(0.04, 0.04, span, 8), std('#111827', { metalness: 0.6, roughness: 0.4 }), { cast: false });
  bar.rotation.z = Math.PI / 2; bar.position.y = 4.8; g.add(bar);
  for (let i = 0; i < 4; i++) {
    const x = -span / 2 + 0.6 + i * ((span - 1.2) / 3);
    const can = mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.3, 10), std('#1f2937', { metalness: 0.5 }), { cast: false });
    can.position.set(x, 4.6, 0); g.add(can);
    const bulb = mesh(new THREE.CircleGeometry(0.12, 12), new THREE.MeshBasicMaterial({ color: '#fef3c7' }), { cast: false, receive: false });
    bulb.rotation.x = Math.PI / 2; bulb.position.set(x, 4.44, 0); g.add(bulb);
    const cone = mesh(new THREE.ConeGeometry(1.1, 4.0, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }), { cast: false, receive: false });
    cone.position.set(x, 2.45, 0); cone.rotation.x = Math.PI; g.add(cone);
    cone.userData.dynamic = true;
  }
  for (const x of [-span / 2, span / 2]) {
    const pole = mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.8, 6), std('#111827'), { cast: false });
    pole.position.set(x, 2.4, 0); g.add(pole);
  }
  return g;
}

// Tia lửa khi trúng đòn: sprite vẽ bằng canvas, main chỉnh scale/opacity theo thời gian.
export function createHitSpark() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(253,224,71,0.95)'); grad.addColorStop(0.7, 'rgba(249,115,22,0.5)'); grad.addColorStop(1, 'rgba(249,115,22,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 26 : 62; ctx.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  sp.visible = false; sp.renderOrder = 50; sp.userData.dynamic = true;
  return sp;
}

// Ngọn lửa (sprite canvas) cho chưởng, đá lửa, uppercut; main/fight chỉnh scale/opacity.
let _fireTex = null;
function fireTexture() {
  if (_fireTex) return _fireTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 76, 4, 64, 64, 58);
  grad.addColorStop(0, 'rgba(255,255,230,1)'); grad.addColorStop(0.3, 'rgba(253,224,71,0.95)'); grad.addColorStop(0.6, 'rgba(249,115,22,0.7)'); grad.addColorStop(0.85, 'rgba(220,38,38,0.25)'); grad.addColorStop(1, 'rgba(220,38,38,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(64, 2); ctx.bezierCurveTo(100, 40, 120, 70, 100, 100); ctx.bezierCurveTo(85, 125, 43, 125, 28, 100); ctx.bezierCurveTo(8, 70, 28, 40, 64, 2); // hình giọt lửa
  ctx.fill();
  _fireTex = new THREE.CanvasTexture(c); _fireTex.colorSpace = THREE.SRGBColorSpace;
  return _fireTex;
}
export function createFireSprite(scale = 0.6, color = '#ffffff') {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTexture(), color, transparent: true, depthTest: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sp.scale.setScalar(scale); sp.visible = false; sp.renderOrder = 40; sp.userData.dynamic = true;
  return sp;
}
// Vòng sóng xung kích trên sàn (nở ra rồi mờ) khi hạ gục / tuyệt chiêu.
export function createShockRing(color = '#fde68a') {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 30; m.userData.dynamic = true;
  return m;
}

