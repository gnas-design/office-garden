// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ⛩ Cổng góc Vườn Pet + lời mời Đảo Đền (thiết kế + 13.4, mockup 05). Nạp sẵn trong main.js nên có ngay khi
// chunk đền chưa nạp: cổng đỏ trơn (không chữ) ở khe rào nam vườn, dây 3 đèn lồng kéo vào vườn, biển gỗ "⛩ Đền An Lành →",
// chấm ⛩ nhấp nháy trên cổng khi hôm nay mình chưa gieo (đọc localStorage, không gọi server), thẻ mời hiện một lần (den-moi).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { injectCss } from '../css/inject.js';
import { INVITE_KEY } from './book.js';
import { showNhac } from './lich/nhac.js'; // 🔔 nhắc ngày đẹp đã đặt ở bảng lịch: hiện 1 lần đúng hôm đó

const CSS = `.den-moi{position:fixed;right:76px;bottom:96px;z-index:60;display:flex;gap:14px;align-items:center;max-width:min(480px,calc(100vw - 32px));background:#fffaf0;border:3px solid #c2410c;border-radius:16px;padding:12px 14px;box-shadow:0 10px 30px #0004;font:600 14px/1.4 Inter,system-ui,sans-serif;color:#431407}
.den-moi b{display:block;color:#9a3412;font-size:16px;margin-bottom:2px}.den-moi .i{font-size:30px}.den-moi .bt{display:flex;flex-direction:column;gap:6px;flex:none}
.den-moi button{font:800 13px Inter,system-ui,sans-serif;border-radius:10px;padding:7px 12px;cursor:pointer;border:2px solid #c2410c;background:#fff;color:#9a3412}.den-moi button.go{background:#ea580c;color:#fff}`;

export function mountDenGate({ scene, geo, G, me, go, busy, drawn }) {
  const { gate } = geo, root = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.7 }), dark = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.8 });
  const glow = new THREE.MeshStandardMaterial({ color: '#fecaca', emissive: '#ef4444', emissiveIntensity: 0.9 }), wood = new THREE.MeshStandardMaterial({ color: '#8a6a4a', roughness: 0.9 });
  const bins = new Map(); // gộp theo vật liệu: cả cổng + dây + biển ≈ 6 lệnh vẽ
  const mk = (geom, mat, x, y, z) => { const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(m); return m; };
  const H = 3.6, W = gate.hw + 0.25;
  for (const s of [-1, 1]) mk(new THREE.CylinderGeometry(0.17, 0.2, H, 8), red, gate.x + s * W, H / 2, gate.z);
  mk(new THREE.BoxGeometry(W * 2 + 1.3, 0.3, 0.5), dark, gate.x, H + 0.1, gate.z); mk(new THREE.BoxGeometry(W * 2 + 0.3, 0.2, 0.34), red, gate.x, H - 0.55, gate.z);
  // Dây đèn lồng: đỉnh cột đông của cổng → cột biển (trong vườn, sát rào đông) → cột cuối; 3 quả treo giữa
  const P = [[gate.x + W, H - 0.3, gate.z], [G.x1 - 0.55, 2.3, G.z1 - 2.6], [G.x1 - 0.6, 2.2, G.z1 - 5.6]].map((p) => new THREE.Vector3(...p));
  const rope = new THREE.MeshStandardMaterial({ color: '#3f2a1a' }), lantG = new THREE.SphereGeometry(0.2, 10, 8).scale(1, 1.25, 1);
  for (let i = 0; i < 2; i++) {
    const a = P[i], b = P[i + 1], n = 8;
    for (let k = 0; k < n; k++) { const u0 = k / n, u1 = (k + 1) / n, p0 = a.clone().lerp(b, u0), p1 = a.clone().lerp(b, u1); p0.y -= Math.sin(u0 * Math.PI) * 0.35; p1.y -= Math.sin(u1 * Math.PI) * 0.35;
      const seg = mk(new THREE.CylinderGeometry(0.015, 0.015, p0.distanceTo(p1), 4), rope, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2); seg.lookAt(p1); seg.rotateX(Math.PI / 2); }
  }
  for (const [i, u] of [[0, 0.5], [1, 0.33], [1, 0.72]]) { const p = P[i].clone().lerp(P[i + 1], u); p.y -= Math.sin(u * Math.PI) * 0.35 + 0.35; mk(lantG.clone(), glow, p.x, p.y, p.z); }
  for (const p of P.slice(1)) mk(new THREE.CylinderGeometry(0.06, 0.07, p.y, 6), wood, p.x, p.y / 2, p.z);
  // Biển gỗ trên cột giữa, mặt quay về camera mặc định (đông nam)
  { const c = document.createElement('canvas'); c.width = 256; c.height = 72; const g = c.getContext('2d');
    g.fillStyle = '#f5e6c8'; g.fillRect(0, 0, 256, 72); g.strokeStyle = '#7c2d12'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 66);
    g.fillStyle = '#7c2d12'; g.font = '800 26px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⛩ Thiên Cảnh Đài →', 128, 38);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = mk(new THREE.PlaneGeometry(1.5, 0.42), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }), P[1].x - 0.05, 1.45, P[1].z); sign.rotation.y = Math.PI / 4; }
  // Chấm ⛩ nhấp nháy trên cổng (chưa gieo hôm nay)
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff7ed'; g.strokeStyle = '#ea580c'; g.lineWidth = 6; g.beginPath(); g.arc(32, 32, 27, 0, 7); g.fill(); g.stroke();
    g.font = '30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#9a3412'; g.fillText('⛩', 32, 35);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); s.scale.set(0.8, 0.8, 1); s.position.set(gate.x, H + 0.9, gate.z); s.renderOrder = 5; root.add(s); return s; })();
  for (const [mat, list] of bins) { const geos = list.map((m) => { m.updateMatrix(); const g = m.geometry.clone().applyMatrix4(m.matrix); return g.index ? g.toNonIndexed() : g; });
    const mesh = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], mat); mesh.castShadow = mat !== glow && mat !== rope; root.add(mesh); }
  scene.add(root);
  setTimeout(() => { try { showNhac(); } catch (e) { console.warn('[den] nhac', e); } }, 1500);

  // Thẻ mời một lần: lần đầu mình vào Vườn Pet (sau ngày phát hành)
  let card = null, checkAt = 0, seen = (() => { try { return !!localStorage.getItem(INVITE_KEY); } catch { return true; } })();
  const close = (go2) => { card?.remove(); card = null; try { localStorage.setItem(INVITE_KEY, '1'); } catch { /* bỏ qua */ } if (go2) go(gate.x, G.z1 - 1.0, 0); };
  function invite() {
    seen = true; try { if (localStorage.getItem(INVITE_KEY)) return; } catch { /* bỏ */ } // thẻ "Có khu mới" (khuMoiGuide.js) đã mời thì khỏi mời lần hai
    injectCss('den-gate', CSS);
    card = document.createElement('div'); card.className = 'den-moi';
    card.innerHTML = '<div class="i">⛩</div><div><b>☁️ Mới! Cạnh vườn có Thiên Cảnh Đài.</b>Ra cổng đỏ góc vườn, leo cầu thang đá bay lên mây gieo quẻ 🍀</div><div class="bt"><button class="go">Dẫn tôi tới</button><button class="later">Để sau</button></div>';
    card.querySelector('.go').onclick = () => close(true); card.querySelector('.later').onclick = () => close(false);
    document.body.appendChild(card);
  }
  return {
    update(t) {
      if (t > checkAt) { checkAt = t + 1; dot.userData.on = !drawn();
        const p = me()?.ch.root.position; if (!seen && p && !busy() && !document.hidden && p.x > G.x0 && p.x < G.x1 && p.z > G.z0 && p.z < G.z1) invite(); }
      dot.visible = !!dot.userData.on; if (dot.visible) dot.material.opacity = 0.55 + 0.45 * Math.sin(t * 4);
    },
  };
}
