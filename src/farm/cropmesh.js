// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🌱 Vẽ cây trồng Nông Trại bằng 3 InstancedMesh dùng chung cho cả 192 luống (thay bụi + 3 quả cũ: +1 lệnh vẽ, không tăng theo số loại).
// Hình từng loại ở cropviz.js (thuần). Khối mỗi luống cache theo (loại, trạng thái hình, mức lớn, hoa, trạng thái màu), mỗi lần vẽ chỉ nhân ma trận luống.
import * as THREE from 'three';
import { partsOf, visOf, tintOf, scaleOf, SAG } from './cropviz.js';

export const WEAK = typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4);

export function makeCrops(root, beds, low = WEAK) {
  const geos = [new THREE.IcosahedronGeometry(1, 0), new THREE.CylinderGeometry(0.7, 1, 1, 6).translate(0, 0.5, 0), new THREE.IcosahedronGeometry(1, 1)];
  const CAP = low ? [10, 10, 14] : [18, 16, 40]; // khối / luống tối đa từng lưới (kiểm ở scripts/check-farm-cropviz.mjs)
  const mesh = geos.map((g, i) => {
    const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: i === 2 ? 0.45 : 0.85, flatShading: i !== 1 }), beds * CAP[i]);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.setColorAt(0, new THREE.Color()); root.add(m); return m;
  });
  const cache = new Map(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), M = new THREE.Matrix4(), B = new THREE.Matrix4();
  const n = [0, 0, 0];
  // dry: đất khô (lá / thân nhạt, tintOf 'dry'); bug: có sâu (2 lá đầu lốm đốm + 1–2 con sâu nâu trên tán; kho-am).
  const entry = (id, st, v, dry, bug) => {
    const key = `${id}|${v.vs}|${v.g}|${v.fl ? 1 : 0}|${v.fr || 0}|${st}|${dry ? 1 : 0}${bug ? 1 : 0}`;
    let r = cache.get(key); if (r) return r;
    const ps = partsOf(id, v, low).map((t) => ({ ...t, st: dry ? 'dry' : st }));
    if (bug && v.vs !== 'ripe') {
      let n = 0; for (const t of ps) if (t.r === 'l' && n < 2) { t.st = 'spot'; n++; }
      const hi = ps.reduce((a, t) => (t.p[1] + t.s[1] * 0.5 > a.p[1] + a.s[1] * 0.5 ? t : a), ps[0]), side = ps.filter((t) => t.r === 'l').sort((a, b) => Math.abs(b.p[0]) - Math.abs(a.p[0]))[0] || hi;
      const worm = (t, dy, a) => ({ m: 2, p: [t.p[0], t.p[1] + Math.max(2, t.s[1] * 0.5) + dy, t.p[2]], e: [0, a, 0], s: [5, 2.6, 2.6], r: 'k', c: '#7a4a24', st });
      ps.push(worm(hi, 0, 0.4)); if (!low && side !== hi) ps.push(worm(side, 0.5, 2.2));
    }
    // độ tươi (do-tuoi): héo / dập / hư nghiêng quanh gốc + lùn lại (SAG), trừ trái rụng dưới đất (gd); ma trận có thể xiên nhẹ, lưới dẹt / flatShading không lộ.
    const [tilt, hy] = SAG[v.fr || 0], S = new THREE.Matrix4().makeRotationZ(-tilt).multiply(new THREE.Matrix4().makeScale(1, hy, 1));
    r = ps.map((t) => { const mat = new THREE.Matrix4().compose(p.fromArray(t.p), q.setFromEuler(e.set(t.e[0], t.e[1], t.e[2], 'YXZ')), s.fromArray(t.s)); if (v.fr && !t.gd) mat.premultiply(S); return { m: t.m, mat, col: new THREE.Color(tintOf(t.st, t.r, t.c)) }; });
    r.k = scaleOf(v); r.top = Math.max(...ps.filter((t) => !t.gd).map((t) => t.p[1] + Math.max(...t.s) * 0.6)) * r.k * SAG[v.fr || 0][1]; cache.set(key, r); return r;
  };
  const TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.105); // cây rũ khi đất khô: nghiêng 6° quanh gốc
  return {
    mesh,
    begin() { n[0] = n[1] = n[2] = 0; },
    // một luống: tâm (x, y, z), xoay quanh trục đứng rot, s = stageOf, pop = hệ số bật mầm, dry = đất khô khi đang lớn (cây rũ, lá nhạt). Trả độ cao ngọn (m, để đặt ruồi / lấp lánh).
    add(x, y, z, rot, id, st, pop = 1, dry = false) {
      const v = visOf(st), parts = entry(id, st.st, v, dry, !!st.pest), k = parts.k * pop;
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rot); if (dry) q.multiply(TILT);
      B.compose(p.set(x, y, z), q, s.set(k, k, k));
      for (const t of parts) {
        const m = mesh[t.m], i = n[t.m]; if (i >= m.instanceMatrix.count) continue;
        m.setMatrixAt(i, M.multiplyMatrices(B, t.mat)); m.setColorAt(i, t.col); n[t.m] = i + 1;
      }
      return parts.top * pop;
    },
    end() {
      mesh.forEach((m, i) => {
        m.count = n[i]; m.visible = n[i] > 0;
        for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { if (!a) continue; a.needsUpdate = true; if (a.addUpdateRange) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n[i]) * w); } } // chỉ đẩy phần đang dùng lên GPU
      });
    },
  };
}
