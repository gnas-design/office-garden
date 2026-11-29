// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Đồ ở sảnh trước cửa gym: Bảng giáo án (bảng đen cao 2 m sát kính, mặt canvas vẽ giáo án ngày) và góc PT Bảo (thảm, bình nước, khăn).
// Khối tĩnh để index.js gộp (batchStatic); mặt bảng là canvas.
import * as THREE from 'three';
import { std, boxMesh } from '../world.js';
import { TYPE } from './quests.js';
import { MACHINE } from './hud.js';

const canvasPlane = (w, h, cw, ch) => {
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  m.userData.dynamic = true; return { m, c, g: c.getContext('2d'), tex };
};
const hitBox = (w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false })); b.position.set(x, y, z); return b; };

export function createPlanBoard(x, z) {
  const g = new THREE.Group(), wood = std('#78350f', { roughness: 0.8 }), metal = std('#4b5563', { metalness: 0.6, roughness: 0.4 });
  for (const dx of [-0.85, 0.85]) { const p = boxMesh(0.08, 2.0, 0.08, metal); p.position.set(x + dx, 1.0, z); g.add(p); }
  const fr = boxMesh(1.78, 1.28, 0.06, wood); fr.position.set(x, 1.32, z); g.add(fr);
  const face = canvasPlane(1.64, 1.14, 512, 356); face.m.position.set(x, 1.32, z + 0.035); g.add(face.m);
  const hit = hitBox(1.9, 2.1, 0.6, x, 1.05, z + 0.2);
  let painted = '';
  function paint({ plan, prog, blink = 0 }) {
    const key = JSON.stringify([plan, prog.done, prog.tries, prog.pct, blink]); if (key === painted) return; painted = key;
    const { g: q, c } = face, W = c.width, H = c.height;
    q.fillStyle = '#14281d'; q.fillRect(0, 0, W, H);
    let y0 = 14;
    if (plan.legDay) {
      for (let i = -2; i < 30; i++) { q.fillStyle = i % 2 ? '#ea580c' : '#c2410c'; q.beginPath(); q.moveTo(i * 24, 0); q.lineTo(i * 24 + 24, 0); q.lineTo(i * 24 + 24 - 44, 44); q.lineTo(i * 24 - 44, 44); q.fill(); }
      q.fillStyle = '#fff7ed'; q.font = '900 26px Inter, system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('🦵 HÔM NAY LÀ LEG DAY', W / 2, 23);
      if (blink) { q.strokeStyle = '#fb923c'; q.lineWidth = 8; q.strokeRect(4, 4, W - 8, H - 8); }
      y0 = 54;
    }
    q.textAlign = 'left'; q.textBaseline = 'middle'; q.fillStyle = '#f8fafc'; q.font = '800 26px Inter, system-ui, sans-serif'; q.fillText('📋 GIÁO ÁN HÔM NAY', 22, y0 + 16);
    for (let i = 0; i < 5; i++) { q.fillStyle = i < Math.round(prog.pct / 20) ? '#f59e0b' : '#334155'; q.fillRect(330 + i * 34, y0 + 6, 30, 20); }
    q.fillStyle = '#fb923c'; q.fillRect(330 + 3 * 34 - 3, y0 + 1, 3, 30);
    plan.rows.forEach((qq, i) => {
      const y = y0 + 58 + i * (plan.legDay ? 48 : 54), done = prog.done[qq.type];
      q.font = '30px Inter, system-ui, sans-serif'; q.fillStyle = '#fff'; q.fillText(TYPE[qq.type].icon, 22, y);
      q.font = '700 22px Inter, system-ui, sans-serif'; q.fillStyle = done ? '#86efac' : '#e2e8f0'; q.fillText(`${MACHINE[qq.seat[0]]} · ${qq.name}`.slice(0, 30), 66, y);
      q.textAlign = 'right'; q.fillStyle = done ? '#86efac' : '#94a3b8'; q.fillText(done ? '✓' : '', W - 22, y); q.textAlign = 'left';
    });
    face.tex.needsUpdate = true;
  }
  return { group: g, hit, paint };
}

// Trạm sạc robot HLV: bệ tròn xám + vòng sáng cam (robot bay ra đón khi mình vào gym, bay về khi mình rời gym).
// Góc PT ở sảnh (thay trạm sạc robot, 13.5): thảm cao su + bình nước + khăn gấp. PT Bảo đứng gồng trên thảm khi rảnh (coach.js).
export function createDock(x, z) {
  const g = new THREE.Group();
  const mat = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 1.0), std('#1f2937', { roughness: 0.95 })); mat.position.set(x, 0.015, z); g.add(mat);
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 12), std('#38bdf8', { roughness: 0.25, metalness: 0.1 })); bottle.position.set(x + 0.52, 0.16, z - 0.36); g.add(bottle);
  const towel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.22), std('#f8fafc', { roughness: 0.95 })); towel.position.set(x - 0.48, 0.06, z - 0.36); g.add(towel);
  return { group: g, block: [x - 0.65, x + 0.65, z - 0.5, z + 0.5], top: { x, z, face: 0 } };
}
