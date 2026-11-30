// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 💧 Nông Trại: nhìn là biết luống KHÔ hay ẨM (. Tối đa +2 lệnh vẽ cho cả làng
//   1) decal mặt luống (một InstancedMesh, atlas 2 ô: vết nứt khi khô · bóng ướt khi ẩm; máy yếu không có lưới này);
//   2) icon trên đầu luống (một InstancedMesh billboard, atlas 2 ô: 💧 cần tưới · 🐛 có sâu; 💧 nhảy bằng shader theo uT, mờ 50 % khi "sắp khô").
// Độ tươi sau chín (do-tuoi) dùng chung hai lưới này, không thêm lệnh vẽ: decal thêm ô rãnh cuốc (đất chai / nghỉ) + viền cam (dập, nhấp nháy chậm)
// icon thêm ô ⛏ (luống hư), ruồi bay vòng, làn mùi bốc lên, lấp lánh (tươi) — mọi chuyển động tính trong shader theo uT. Máy yếu: không ruồi / mùi / lấp lánh.
// Chỉ đổi hình, không đổi luật. Không đèn, không bóng; lưới trống thì ẩn (0 lệnh vẽ).
import * as THREE from 'three';

const atlas = (paint, n = 2) => {
  const c = document.createElement('canvas'); c.width = 128 * n; c.height = 128;
  const g = c.getContext('2d'); if (g) paint(g);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
};

export function makeDryMarks(root, beds, { low = false, still = false } = {}) {
  // ---- 1) decal: ô trái = vết nứt nâu trên đất cát, ô phải = 1 vệt sáng + 2 chấm nước (bóng ướt) ----
  let decal = null;
  if (!low) {
    const tex = atlas((g) => {
      g.strokeStyle = 'rgba(122,84,44,.85)'; g.lineCap = 'round'; g.lineJoin = 'round';
      const crack = (pts, w) => { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
      crack([[14, 40], [34, 46], [44, 38], [62, 50], [74, 44]], 3); crack([[44, 38], [48, 24]], 2); crack([[62, 50], [60, 64]], 2);
      crack([[60, 86], [78, 92], [92, 84], [112, 96]], 3); crack([[92, 84], [96, 70]], 2); crack([[20, 98], [34, 104], [40, 116]], 2.5);
      crack([[86, 18], [100, 26], [116, 22]], 2.5);
      g.strokeStyle = 'rgba(190,225,255,.55)'; g.lineWidth = 6; g.beginPath(); g.moveTo(128 + 22, 52); g.quadraticCurveTo(128 + 50, 36, 128 + 82, 44); g.stroke();
      g.fillStyle = 'rgba(190,225,255,.7)'; for (const [x, y, r] of [[128 + 64, 92, 4], [128 + 98, 70, 3.5]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      for (let j = 0; j < 4; j++) { const y = 22 + j * 28; g.fillStyle = 'rgba(52,30,14,.8)'; g.fillRect(256 + 8, y, 112, 9); g.fillStyle = 'rgba(214,160,104,.55)'; g.fillRect(256 + 8, y + 9, 112, 4); } // ô 2: 4 rãnh cuốc (đất chai / nghỉ)
      g.strokeStyle = 'rgba(240,128,40,.95)'; g.lineWidth = 9; g.strokeRect(384 + 7, 7, 114, 114); // ô 3: viền cam luống dập
    }, 4);
    const geo = new THREE.PlaneGeometry(1.16, 1.16).rotateX(-Math.PI / 2);
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(beds * 2), 1));
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvMapUv.x = (vMapUv.x + aCell) * 0.25;');
    };
    decal = new THREE.InstancedMesh(geo, mat, beds * 2); decal.count = 0; decal.frustumCulled = false; decal.instanceMatrix.setUsage(THREE.DynamicDrawUsage); decal.renderOrder = 1; root.add(decal);
  }

  // ---- 2) icon: ô 0 💧, ô 1 🐛 trong vòng tròn đỏ (mockup 46c), ô 2 ⛏ trong vòng nâu (luống hư), ô 3 ruồi, ô 4 làn mùi xanh rêu, ô 5 lấp lánh ----
  const tex = atlas((g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '104px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
    g.fillText('💧', 64, 70);
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(192, 64, 52, 0, 7); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = '#d93a2b'; g.lineWidth = 9; g.beginPath(); g.arc(192, 64, 50, 0, 7); g.stroke();
    g.font = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.fillText('🐛', 192, 68);
    g.fillStyle = '#fff6e6'; g.beginPath(); g.arc(320, 64, 52, 0, 7); g.fill(); g.strokeStyle = '#8a5a2b'; g.lineWidth = 9; g.beginPath(); g.arc(320, 64, 50, 0, 7); g.stroke();
    g.fillText('⛏', 320, 68);
    g.fillStyle = 'rgba(225,235,245,.85)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(448 + s * 22, 46, 26, 15, s * 0.5, 0, 7); g.fill(); } // ruồi: 2 cánh xám + thân đen
    g.fillStyle = '#1e1a16'; g.beginPath(); g.ellipse(448, 66, 20, 26, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(110,130,40,.95)'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(576, 120); g.bezierCurveTo(540, 92, 612, 62, 576, 36); g.quadraticCurveTo(560, 20, 584, 6); g.stroke(); // làn mùi
    g.fillStyle = '#fff8c8'; g.beginPath(); for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2, r = j % 2 ? 12 : 56; g.lineTo(704 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill(); // lấp lánh 4 cánh
  }, 6);
  const geo = new THREE.PlaneGeometry(1, 1), cap = beds * 6;
  const aI = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); aI.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aI', aI);
  const aK = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); aK.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aK', aK);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, uT: { value: 0 }, uS: { value: 0.5 }, uUp: { value: 0.4 }, uMo: { value: still ? 0 : 1 } },
    // aI = (ô, alpha, biên độ nhảy, lệch ngang theo cỡ icon); aK = (cỡ so với icon, kiểu: 0 icon trên đầu luống · 1 ruồi · 2 làn mùi · 3 lấp lánh, pha, lệch dọc).
    // Billboard: cộng góc tấm trong hệ camera. Ruồi / mùi / lấp lánh neo ở điểm thế giới (ngọn cây), không cộng uUp.
    vertexShader: `attribute vec4 aI; attribute vec4 aK; uniform float uT, uS, uUp, uMo; varying vec2 vUv; varying float vA;
void main() {
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float faint = step(aI.y, 0.9), ph = instanceMatrix[3].x * 2.3 + instanceMatrix[3].z * 1.7 + aK.z, a = aI.y;
  float sz = uS * aK.x * mix(1.0, 0.78, faint * step(aK.y, 0.5)), tt = uT * uMo;
  c.x += aI.w * uS; c.y += aK.w * uS;
  if (aK.y < 0.5) c.y += uUp + sz * 0.5 + aI.z * sz * 0.28 * abs(sin(uT * mix(3.93, 1.96, faint) + ph));
  else if (aK.y < 1.5) { c.x += cos(tt * 2.6 + ph) * 0.5 * uS; c.y += sin(tt * 4.3 + ph * 1.3) * 0.22 * uS; }
  else if (aK.y < 2.5) { float r = uMo > 0.5 ? fract(tt * 0.32 + ph * 0.159) : 0.5; c.y += r * 0.9 * uS; c.x += sin(r * 6.28 + ph) * 0.1 * uS; a *= sin(r * 3.1416); }
  else a *= uMo > 0.5 ? 0.2 + 0.8 * max(0.0, sin(tt * 3.1 + ph)) : 1.0;
  c.xy += position.xy * sz;
  gl_Position = projectionMatrix * c;
  vUv = vec2((uv.x + aI.x) / 6.0, uv.y); vA = a;
}`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vA;
void main() { vec4 t = texture2D(map, vUv); float a = t.a * vA; if (a < 0.04) discard; gl_FragColor = vec4(t.rgb, a); }`,
    transparent: true, depthTest: false, depthWrite: false,
  });
  const icons = new THREE.InstancedMesh(geo, mat, cap); icons.count = 0; icons.frustumCulled = false; icons.renderOrder = 5; icons.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(icons);

  const m4 = new THREE.Matrix4(); let nd = 0, ni = 0;
  const put = (x, y, z, cell, a, bob, dx, size = 1, mode = 0, ph = 0, dy = 0) => { if (ni >= cap) return; m4.makeTranslation(x, y, z); icons.setMatrixAt(ni, m4); aI.setXYZW(ni, cell, a, still ? 0 : bob, dx); aK.setXYZW(ni++, size, mode, ph, dy); };
  return {
    meshes: [decal, icons].filter(Boolean),
    begin() { nd = 0; ni = 0; },
    // kind: 0 vết nứt (khô, cây đang lớn), 1 bóng ướt (ẩm), 2 rãnh cuốc (đất chai / nghỉ), 3 viền cam (dập). Một luống tối đa 2 decal.
    soil(x, z, kind) { if (!decal || nd >= beds * 2) return; m4.makeTranslation(x, 0.126, z); decal.setMatrixAt(nd, m4); decal.geometry.attributes.aCell.array[nd++] = kind; },
    // drop: 0 không, 1 khô (💧 nhảy), 2 sắp khô (💧 mờ 50 %, nhịp chậm); bug: có sâu. Khô + sâu: 2 icon lệch trái / phải.
    icon(x, y, z, drop, bug) {
      const two = drop && bug;
      if (drop) put(x, y, z, 0, drop === 2 ? 0.5 : 1, 1, two ? -0.52 : 0);
      if (bug) put(x, y, z, 1, 1, 0, two ? 0.52 : 0);
    },
    // ⛏ luống hư (thay chỗ 💧, nhảy nhẹ)
    pick(x, y, z) { put(x, y, z, 2, 1, 0.6, 0); },
    // quanh ngọn cây (y = độ cao ngọn): n ruồi bay vòng · n làn mùi bốc lên · n lấp lánh nhấp nháy. Máy yếu: bỏ (thiết kế do-tuoi).
    fx(x, y, z, flies, smell, sparks) {
      if (low) return;
      for (let j = 0; j < flies; j++) put(x, y, z, 3, 1, 0, (j - (flies - 1) / 2) * 0.4, 0.42, 1, j * 2.1, 0.15 + (j % 2) * 0.2);
      for (let j = 0; j < smell; j++) put(x, y, z, 4, 1, 0, j ? 0.36 : -0.36, 0.75, 2, j * 3.1, -0.05);
      for (let j = 0; j < sparks; j++) put(x, y, z, 5, 1, 0, j ? 0.42 : -0.38, 0.55, 3, j * 2.6, j ? -0.05 : 0.22);
    },
    end() {
      if (decal) { decal.count = nd; decal.visible = nd > 0; decal.instanceMatrix.needsUpdate = true; decal.geometry.attributes.aCell.needsUpdate = true; }
      icons.count = ni; icons.visible = ni > 0; icons.instanceMatrix.needsUpdate = true; aI.needsUpdate = true; aK.needsUpdate = true;
    },
    // mỗi khung: cỡ icon cố định theo điểm ảnh (≈ 40 px, điện thoại ≥ 28 px), nằm ngay trên nhãn giờ luống (neo y 0,55 như nhãn). Trả true khi cần vẽ lại (💧 đang nhảy).
    tick(t, camera, viewH) {
      if (!icons.visible) return false;
      const ppu = (viewH * camera.zoom) / Math.max(1e-6, camera.top - camera.bottom), u = mat.uniforms;
      u.uS.value = Math.min(1.2, 40 / ppu); u.uUp.value = 14 / ppu; u.uT.value = t / 1000;
      return !still;
    },
  };
}
