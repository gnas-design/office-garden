// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Nhãn máy trong cảnh (thiết kế gym, ảnh 12-huong-dan-the-gon.png): máy thuộc giáo án hôm nay có nhãn nổi "② 🥊 Boxing"
// (sprite canvas, chỉ vẽ trong 15 m) + vòng sáng cam dưới sàn; máy đã xong nhãn xanh "✓"; máy ngoài giáo án không nhãn (đứng sát thì hiện tên máy).
// Space là phím tương tác mặc định ở gym: KHÔNG ghi chữ "Space" trên nhãn; máy Space sẽ bắt (trong 1,2 m) có viền vàng sáng + "▸".
// Vòng sàn: 1 InstancedMesh (1 lệnh vẽ, ≤ 24 vòng). Nhãn: tối đa 6 sprite, chỉ vẽ lại canvas khi chữ đổi.
import * as THREE from 'three';

const NEAR = 15;
export function createMarks(scene) {
  const g = new THREE.RingGeometry(0.62, 0.78, 36); g.rotateX(-Math.PI / 2);
  const rings = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }), 24);
  rings.count = 0; rings.renderOrder = 2; rings.frustumCulled = false; rings.userData.dynamic = true; scene.add(rings);
  const _m = new THREE.Matrix4(), _c = new THREE.Color(), pool = [];
  function sprite() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 80;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    s.renderOrder = 3; s.scale.set(3.2, 0.5, 1); s.visible = false; s.userData.dynamic = true; scene.add(s);
    const o = { s, c, g: c.getContext('2d'), tex, key: '' }; pool.push(o); return o;
  }
  // Vẽ nhãn: viền cam (chưa xong) / xanh (xong) / tím (máy ngoài giáo án); máy đang gần (Space bắt) viền vàng dày + "▸" trước tên.
  function paint(o, { text, done, free, space }) {
    const key = `${text}|${done}|${free}|${space}`; if (o.key === key) return; o.key = key;
    const { g: x, c } = o, s = space ? `▸ ${text}` : text; x.clearRect(0, 0, c.width, c.height);
    x.font = '800 30px Inter, system-ui, sans-serif';
    const w = Math.min(500, x.measureText(s).width + 36), x0 = (c.width - w) / 2;
    x.fillStyle = space ? 'rgba(30,27,75,.95)' : 'rgba(15,23,42,.9)'; x.strokeStyle = space ? '#fde047' : done ? '#22c55e' : free ? '#a78bfa' : '#f97316'; x.lineWidth = space ? 8 : 5;
    x.beginPath(); x.roundRect ? x.roundRect(x0, 8, w, 62, 14) : x.rect(x0, 8, w, 62); x.fill(); x.stroke();
    x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText(s, c.width / 2, 40);
    o.tex.needsUpdate = true;
  }
  return {
    // list: [{ x, z, y, text, done, free, space }] nhãn cần hiện; ringsAt: [{ x, z, done }]; me: vị trí nhân vật mình.
    update(list, ringsAt, me) {
      let i = 0;
      for (const l of list) {
        if (me && Math.hypot(l.x - me.x, l.z - me.z) > NEAR) continue;
        const o = pool[i] || sprite(); i++;
        paint(o, l); o.s.position.set(l.x, l.y, l.z); o.s.visible = true;
      }
      for (; i < pool.length; i++) pool[i].s.visible = false;
      rings.count = Math.min(24, ringsAt.length);
      ringsAt.slice(0, 24).forEach((r, k) => { _m.makeTranslation(r.x, 0.03, r.z); rings.setMatrixAt(k, _m); rings.setColorAt(k, _c.set(r.done ? '#22c55e' : '#f97316')); });
      rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    },
    hide() { for (const o of pool) o.s.visible = false; rings.count = 0; },
  };
}
