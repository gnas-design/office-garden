// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Gộp mesh để giảm draw call (mỗi mesh = 1 lệnh vẽ, x2 vì còn lượt vẽ bóng đổ).
// - batchStatic(scene): đồ đạc đứng yên trong cả cảnh -> màu đặc tô vào đỉnh, gộp theo kiểu material (toạ độ thế giới).
// - compactGroups(root): trong một nhóm có khớp chuyển động (nhân vật), gộp các mesh con cùng material
//   ngay trong từng khớp -> khớp vẫn xoay được như cũ, hoạt ảnh không đổi.
// Bỏ qua: nhánh có userData đánh dấu động/bấm được, mesh đang ẩn, vùng bấm vô hình, mesh có userData riêng.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DYNAMIC_KEYS = ['dynamic', 'hit', 'apply', 'disc', 'ball', 'men', 'paddles'];
const isDynamic = (o) => DYNAMIC_KEYS.some((k) => k in o.userData);
const mergeable = (o) =>
  o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.visible && !o.children.length &&
  !Object.keys(o.userData).length && !Array.isArray(o.material) && o.material.visible && o.material.colorWrite !== false &&
  !o.geometry.morphAttributes.position && o.renderOrder === 0;
const geoKey = (g) => `${Object.keys(g.attributes).sort().join(',')}|${g.index ? 'i' : 'n'}`;
const hex = (c) => (c ? c.getHexString() : '-');
// Hai material giống hệt nhau (khác object) vẫn gộp chung được; có texture thì phải đúng texture đó.
function matKey(m) {
  return [m.type, hex(m.color), hex(m.emissive), m.emissiveIntensity, m.roughness, m.metalness, m.opacity, m.transparent,
    m.side, m.toneMapped, m.alphaTest, m.blending, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.depthWrite, m.depthTest, m.flatShading, m.vertexColors, m.wireframe,
    m.map?.uuid, m.envMap?.uuid, m.aoMap?.uuid, m.lightMap?.uuid, m.bumpMap?.uuid, m.metalnessMap?.uuid, m.emissiveMap?.uuid, m.alphaMap?.uuid, m.normalMap?.uuid, m.roughnessMap?.uuid].join('|');
}

function build(list, material, matrixOf) {
  const geos = list.map((m) => m.geometry.clone().applyMatrix4(matrixOf(m)));
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  if (!merged) return null;
  merged.computeBoundingSphere();
  const out = new THREE.Mesh(merged, material);
  out.castShadow = list[0].castShadow;
  out.receiveShadow = list[0].receiveShadow;
  return out;
}

// Material tô được vào đỉnh: màu đặc, không texture, không trong suốt. Màu chuyển xuống từng đỉnh (vertex color),
// nên mọi mesh cùng "kiểu bề mặt" (độ nhám, kim loại, phát sáng, mặt hiển thị…) dùng chung được một material.
const MAP_KEYS = ['map', 'envMap', 'aoMap', 'lightMap', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'displacementMap'];
const isPaintable = (m) =>
  (m.isMeshStandardMaterial || m.isMeshBasicMaterial) && !m.transparent && m.opacity === 1 && !m.vertexColors &&
  !m.wireframe && m.alphaTest === 0 && MAP_KEYS.every((k) => !m[k]);
// Những gì của material KHÔNG chuyển xuống đỉnh được. Màu luôn xuống đỉnh; với MeshStandardMaterial thì độ nhám,
// kim loại và phát sáng cũng xuống đỉnh (thuộc tính `surface`, xem surfaceMaterial) -> cả văn phòng chỉ còn vài material.
const surfaceKey = (m) => [m.type, m.side, m.toneMapped, m.flatShading, m.fog,
  m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.depthWrite, m.depthTest, m.blending].join('|');

// MeshStandardMaterial đọc độ nhám / kim loại / phát sáng theo từng đỉnh thay vì đồng nhất:
// surface = (roughness, metalness), surfaceEmissive = emissive * emissiveIntensity.
// Sửa tại chỗ material được truyền vào (nhân vật giữ nó trong ch.mats để làm mờ) và trả lại chính nó.
export function surfaceMaterial(mat) {
  mat.color.set('#ffffff');
  mat.vertexColors = true;
  if (!mat.isMeshStandardMaterial) return mat;
  mat.roughness = 1; mat.metalness = 1; mat.emissive.set('#000000'); mat.emissiveIntensity = 1;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 surface;\nattribute vec3 surfaceEmissive;\nvarying vec2 vSurface;\nvarying vec3 vSurfaceEmissive;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = surface;\nvSurfaceEmissive = surfaceEmissive;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurface;\nvarying vec3 vSurfaceEmissive;')
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = vSurfaceEmissive;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;');
  };
  mat.customProgramCacheKey = () => 'surface-per-vertex';
  return mat;
}

// Hình học chuẩn hoá để gộp được với mọi hình khác: chỉ position + normal + color, luôn có index, toạ độ thế giới.
// Mesh lật (định thức âm) thì đảo thứ tự đỉnh mỗi tam giác để mặt trước vẫn quay ra ngoài.
function paintedGeometry(o) {
  const src = o.geometry;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', src.attributes.position.clone());
  if (src.attributes.normal) g.setAttribute('normal', src.attributes.normal.clone());
  else g.computeVertexNormals();
  const n = g.attributes.position.count;
  const idx = src.index ? Array.from(src.index.array) : [...Array(n).keys()];
  if (o.matrixWorld.determinant() < 0) for (let i = 0; i + 2 < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  g.setIndex(idx);
  g.applyMatrix4(o.matrixWorld);
  const { r, g: gr, b } = o.material.color, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = r; col[i * 3 + 1] = gr; col[i * 3 + 2] = b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (o.material.isMeshStandardMaterial) addSurface(g, o.material);
  return g;
}

// Thuộc tính đỉnh cho surfaceMaterial: màu, (độ nhám, kim loại), phát sáng của material gốc.
function addSurface(g, m) {
  const n = g.attributes.position.count, col = new Float32Array(n * 3), sf = new Float32Array(n * 2), em = new Float32Array(n * 3);
  const e = m.emissive.clone().multiplyScalar(m.emissiveIntensity);
  for (let i = 0; i < n; i++) {
    col[i * 3] = m.color.r; col[i * 3 + 1] = m.color.g; col[i * 3 + 2] = m.color.b;
    sf[i * 2] = m.roughness; sf[i * 2 + 1] = m.metalness;
    em[i * 3] = e.r; em[i * 3 + 1] = e.g; em[i * 3 + 2] = e.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('surface', new THREE.BufferAttribute(sf, 2));
  g.setAttribute('surfaceEmissive', new THREE.BufferAttribute(em, 3));
}

// Đồ tô màu gộp theo (kiểu bề mặt, cờ bóng) -> vài mesh cho cả văn phòng. Không chia ô lưới để cắt theo khung nhìn:
// cả văn phòng chỉ ~130k tam giác, vẽ hết vẫn rẻ hơn nhiều so với thêm lệnh vẽ.
// Bàn game (userData apply/ball/paddles/men) vẫn gộp phần đứng yên; chỉ bỏ những vật nó di chuyển.
export function batchStatic(root) { const it = batchSteps(root); let r; while (!(r = it.next()).done); return r.value; }
// Như batchStatic nhưng nhường trình duyệt giữa các nhóm (màn tải lúc vào app, src/boot.js): pause(phần đã xong 0..1) là hàm async.
export async function batchStaticAsync(root, pause) { const it = batchSteps(root); let r; while (!(r = it.next()).done) await pause(r.value); return r.value; }
function* batchSteps(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const painted = new Map(); // surfaceKey -> material dùng chung
  const moving = new Set();
  root.traverse((o) => {
    const { ball, paddles, men } = o.userData;
    for (const m of [ball, ...(paddles || []), ...(men ? Object.values(men).flat() : [])]) if (m) moving.add(m);
  });
  const skip = (o) => moving.has(o) || 'dynamic' in o.userData || 'hit' in o.userData || 'disc' in o.userData;
  const visit = (o) => {
    if (o !== root && (skip(o) || !o.visible)) return;
    for (const c of o.children) visit(c);
    if (!mergeable(o)) return;
    let key;
    if (isPaintable(o.material)) {
      key = `paint#${surfaceKey(o.material)}#${o.castShadow}${o.receiveShadow}`;
    } else {
      // Mesh bị lật (scale âm) đổi chiều mặt tam giác -> để nguyên cho an toàn.
      if (o.matrixWorld.determinant() < 0) return;
      key = `${matKey(o.material)}#${geoKey(o.geometry)}#${o.castShadow}${o.receiveShadow}`;
    }
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  };
  visit(root);
  let before = 0, after = 0;
  // Đồ trong suốt (vách kính…) giữ riêng từng mesh: gộp lại thì three.js không sắp đúng thứ tự vẽ theo vị trí nữa.
  for (const [key, list] of buckets) if (list[0].material.transparent) buckets.delete(key);
  let bi = 0;
  for (const [key, list] of buckets) {
    yield bi++ / buckets.size;
    before += list.length;
    let out;
    if (key.startsWith('paint#')) {
      const sk = key.split('#')[1];
      if (!painted.has(sk)) painted.set(sk, surfaceMaterial(list[0].material.clone()));
      const geos = list.map((m) => paintedGeometry(m));
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (merged) {
        merged.computeBoundingSphere();
        out = new THREE.Mesh(merged, painted.get(sk));
        out.castShadow = list[0].castShadow;
        out.receiveShadow = list[0].receiveShadow;
      }
    } else {
      if (list.length < 2) { after++; continue; }
      out = build(list, list[0].material, (m) => m.matrixWorld);
    }
    if (!out) { after += list.length; continue; }
    out.matrixAutoUpdate = false; // đứng yên -> khỏi tính lại ma trận mỗi khung hình
    out.updateMatrix();
    root.add(out);
    for (const m of list) m.removeFromParent();
    after++;
  }
  return { before, after, painted: painted.size };
}

// Gộp mọi mesh màu đặc của một nhân vật (mọi khớp) thành MỘT SkinnedMesh dùng paint (vertex color):
// mỗi đỉnh gắn cứng (trọng số 1) vào khớp gần nhất chứa nó, các khớp (Group) đóng vai xương nên hoạt ảnh xoay khớp giữ nguyên.
// Mesh không tô được (trong suốt, có texture), nhánh động/đang ẩn (ly cầm tay, điếu thuốc, sách) để nguyên.
// Trả về { mesh, ranges }: ranges = Map(mesh gốc -> [đỉnh đầu, số đỉnh]) trong mesh gộp (để tô lại màu / ẩn từng phần, vd đổi đồ tập); không gộp được gì thì null.
export function skinJoints(root, joints, paint) {
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  const jointOf = new Map(joints.map((j, i) => [j, i]));
  const parts = [];
  const visit = (o, ji) => {
    if (o !== root && (isDynamic(o) || !o.visible)) return;
    if (jointOf.has(o)) ji = jointOf.get(o);
    for (const c of o.children) visit(c, ji);
    if (ji >= 0 && mergeable(o) && isPaintable(o.material) && o.material.isMeshStandardMaterial && o.matrixWorld.determinant() > 0) parts.push([o, ji]);
  };
  visit(root, -1);
  if (!parts.length) return null;
  const m4 = new THREE.Matrix4();
  const geos = parts.map(([o, ji]) => {
    const src = o.geometry;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', src.attributes.position.clone());
    g.setAttribute('normal', src.attributes.normal.clone());
    const n = g.attributes.position.count;
    g.setIndex(src.index ? src.index.clone() : [...Array(n).keys()]);
    g.applyMatrix4(m4.multiplyMatrices(rootInv, o.matrixWorld));
    addSurface(g, o.material);
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = ji; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    return g;
  });
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  if (!merged) return null;
  const skinned = new THREE.SkinnedMesh(merged, paint);
  skinned.castShadow = parts.some(([o]) => o.castShadow);
  skinned.receiveShadow = parts.some(([o]) => o.receiveShadow);
  // Khung bao cố định đủ rộng cho mọi tư thế (đứng, nằm duỗi chân, giơ tay) -> khỏi tính lại theo xương mỗi khung.
  skinned.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2);
  root.add(skinned);
  root.updateMatrixWorld(true);
  skinned.bind(new THREE.Skeleton(joints), skinned.matrixWorld);
  const ranges = new Map();
  let start = 0;
  for (const [o] of parts) { const n = o.geometry.attributes.position.count; ranges.set(o, [start, n]); start += n; o.removeFromParent(); }
  return { mesh: skinned, ranges };
}


// paint: (tuỳ chọn) material tạo bằng surfaceMaterial (màu, độ nhám, kim loại, phát sáng theo đỉnh). Mọi mesh màu đặc (không texture, không trong suốt) trong cùng một khớp
// được tô màu vào đỉnh rồi gộp thành 1 mesh dùng paint -> mỗi khớp chỉ còn 1 lệnh vẽ dù có nhiều màu.
export function compactGroups(root, { paint } = {}) {
  root.updateMatrix();
  const paintable = (m) => paint && m.isMeshStandardMaterial && isPaintable(m);
  const visit = (o) => {
    for (const c of [...o.children]) if (!isDynamic(c)) visit(c);
    const buckets = new Map();
    for (const c of o.children) {
      if (!mergeable(c)) continue;
      c.updateMatrix();
      if (c.matrix.determinant() < 0) continue;
      // Giữ đúng object material (main.js làm mờ nhân vật qua ch.mats), nên khoá theo chính material đó.
      const key = paintable(c.material) ? `paint#${geoKey(c.geometry)}` : `${c.material.uuid}#${geoKey(c.geometry)}#${c.castShadow}${c.receiveShadow}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(c);
    }
    for (const [key, list] of buckets) {
      const painted = key.startsWith('paint#');
      if (list.length < 2 && !(painted && list.length)) continue;
      if (painted) {
        list.forEach((m) => {
          m.geometry = m.geometry.clone();
          addSurface(m.geometry, m.material);
        });
      }
      const out = build(list, painted ? paint : list[0].material, (m) => m.matrix);
      if (!out) continue;
      if (painted) out.castShadow = list.some((m) => m.castShadow);
      o.add(out);
      for (const m of list) m.removeFromParent();
    }
  };
  visit(root);
}
