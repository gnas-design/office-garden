// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ✨ Aura pet thường; hàm aura: chunk lười, chỉ vẽ ở client.
// 5 bậc: ① Mầm (nhận miễn phí) · ② Lấp lánh · ③ Rực · ④ Huyền ảo · ⑤ Huyền thoại; mỗi bậc = món 'au:…' (Worker AU_ITEMS) đeo ở look.wear.aura, màu look.wear.auraC (0–5, thiếu = theo kiểu pet).
// MẶC ĐỊNH TẮT. Pet chưa đeo món aura (look.wear.aura trống / id lạ) = bậc 0 = không vẽ gì, ở máy mình lẫn máy người khác.
// Vẽ CHUNG cho cả vườn theo mẫu lamps.js: 4 InstancedMesh (đế, vòng, gợn, cột) + 1 THREE.Points (hạt + sao vàng) = tối đa 5 lệnh vẽ, 0 đèn; máy yếu 3 (đế, vòng, hạt ≤ 40).
// Độ mờ từng instance qua thuộc tính aOp (onBeforeCompile); vị trí hạt tính CPU mỗi khung từ (t, pha pet), mảng cấp sẵn, không cấp phát mới. 0 Convex, 0 relay.
import * as THREE from 'three';
import { AU_ITEMS, AU_COLORS } from '../../pet-worker/src/shop.js';
import { STYLES } from '../pet-cat.js'; // giống → kiểu 3 (ngau / cute / goofy) cho màu mặc định

// 6 màu chủ chọn (đậm hơn một bậc, không chói); s = màu hạt (≈ "200"). 0–2 trùng màu mặc định theo kiểu pet (KIND3 trong pet-cat.js).
export const AURA_COLORS = [
  { c: '#2f6fe8', s: '#9cc2ff', name: 'Lam ngọc' }, { c: '#e8508f', s: '#ffc2dc', name: 'Hồng đào' }, { c: '#f08a24', s: '#ffd79a', name: 'Hổ phách' },
  { c: '#16a37f', s: '#9be8cf', name: 'Ngọc bích' }, { c: '#8b5cf6', s: '#d2c4ff', name: 'Tím mộng' }, { c: '#dc2f45', s: '#ffb3bd', name: 'Đỏ son' },
];
export const KIND_COLOR = { ngau: 0, cute: 1, goofy: 2 };
export const GOLD = '#f5b841';
export const SPARK_MAX = 160, SPARK_WEAK = 40; // trần hạt cả vườn (thường / máy yếu)
export const AURA_TIERS = [null,
  { k: 1, id: 'au:mam', n: '①', name: 'Mầm', base: 0.42, fx: ['Đế sáng mờ dưới chân', 'Viền vòng màu'], desc: 'Một quầng nhẹ dưới chân, đủ để biết bé là của ai.' },
  { k: 2, id: 'au:lap', n: '②', name: 'Lấp lánh', base: 0.55, sp: 5, fx: ['+ 5 hạt lấp lánh bay lên chậm'], desc: 'Lấp lánh bay lên mỗi khi bé đứng yên.' },
  { k: 3, id: 'au:ruc', n: '③', name: 'Rực', base: 0.62, sp: 9, ripple: true, breath: true, fx: ['+ Đế "thở" nhịp 2,4 s', '+ Gợn sóng lan mỗi 2,8 s', '9 hạt'], desc: 'Vòng sáng thở cùng bé, gợn ra như mặt hồ.' },
  { k: 4, id: 'au:huyen', n: '④', name: 'Huyền ảo', base: 0.66, sp: 12, ripple: true, breath: true, column: true, fx: ['+ Cột sáng màu như khói', '12 hạt xoáy nhanh'], desc: 'Cột sáng màu như khói, hạt lấp lánh xoáy quanh bé. Đứng đâu cũng thành tâm điểm.' },
  { k: 5, id: 'au:than', n: '⑤', name: 'Huyền thoại', base: 0.7, sp: 14, ripple: true, breath: true, column: true, gold: true, fx: ['+ Viền vàng kim 2 vòng', '14 hạt ánh vàng', '3 ngôi sao vàng quay quanh đầu'], desc: 'Vàng kim, ba ngôi sao quay quanh đầu. Đứng đâu cả vườn cũng nhìn.' },
];
const WHITE = new THREE.Color('#ffffff');
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
/** Bậc đang đeo (1–5) theo look.wear; chưa đeo / id lạ = 0 (không aura). */
export const tierOf = (wear) => (own(AU_ITEMS, wear?.aura) ? AU_ITEMS[wear.aura].tier : 0);
/** Chỉ số màu: auraC hợp lệ khi đang đeo món aura, không thì màu theo kiểu pet (ngau / cute / goofy). */
export const colorOf = (wear, kind) => { const c = wear?.auraC; return own(AU_ITEMS, wear?.aura) && Number.isInteger(c) && c >= 0 && c < AU_COLORS ? c : KIND_COLOR[kind] ?? 0; };

// ---- Texture (dùng chung mọi bản, không huỷ: vài KB) ----
let TEX = null;
function tex() {
  if (TEX) return TEX;
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const rad = (g, s, r0, stops) => { const gr = g.createRadialGradient(s / 2, s / 2, r0, s / 2, s / 2, s / 2); for (const [o, a] of stops) gr.addColorStop(o, `rgba(255,255,255,${a})`); g.fillStyle = gr; g.fillRect(0, 0, s, s); };
  TEX = {
    disc: cv(128, 128, (g) => rad(g, 128, 0, [[0, 0.9], [0.45, 0.55], [0.8, 0.15], [1, 0]])),
    ring: cv(128, 128, (g) => rad(g, 128, 40, [[0, 0], [0.55, 1], [1, 0]])),
    col: cv(8, 128, (g) => { const gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(0.5, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 128); }),
    star: cv(64, 64, (g) => { rad(g, 64, 0, [[0, 1], [0.25, 0.7], [1, 0]]); g.fillStyle = '#fff'; g.beginPath(); for (const [x, y] of [[32, 2], [36, 28], [62, 32], [36, 36], [32, 62], [28, 36], [2, 32], [28, 28]]) g.lineTo(x, y); g.closePath(); g.fill(); }),
  };
  return TEX;
}
// Vật liệu có độ mờ theo instance (aOp), trộn thường (giữ đúng màu trên cỏ); màu theo instanceColor
function opMat(map, side = THREE.FrontSide) {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, side });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aOp;\nvarying float vOp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvOp = aOp;');
    sh.fragmentShader = 'varying float vOp;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse, opacity * vOp );');
  };
  m.customProgramCacheKey = () => 'aura-op';
  return m;
}

/** opts: { root (Object3D), cap = số pet tối đa, weak = máy yếu } → { group, drawCalls(), update(t, list, px), burst(), dispose() }.
 * list: [{ x, y?, z, tier 1–5, ci 0–5, seed, size?, focus? (màn Đồng hành: ẩn cột, hạt ½), lite? (xa / zoom nhỏ: chỉ đế) }]; px = cỡ hạt chuẩn (pixel thiết bị). */
export function createAura({ root, cap = 20, weak = false }) {
  const T = tex(), group = new THREE.Group(); group.name = 'aura'; root.add(group);
  const plane = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const meshes = [];
  const mk = (geo, map, n, order, side) => {
    const m = new THREE.InstancedMesh(geo, opMat(map, side), n), op = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    geo.setAttribute('aOp', op); m.frustumCulled = false; m.renderOrder = order; m.count = 0; m.userData.op = op;
    for (let i = 0; i < n; i++) m.setColorAt(i, WHITE); // có instanceColor ngay từ đầu (shader biên dịch kèm màu)
    group.add(m); meshes.push(m); return m;
  };
  const disc = mk(plane(), T.disc, cap, 1), ring = mk(plane(), T.ring, cap * 2, 2);
  const ripple = weak ? null : mk(plane(), T.ring, cap, 3);
  const column = weak ? null : mk(new THREE.CylinderGeometry(0.42, 0.5, 1.5, 20, 1, true).translate(0, 0.75, 0), T.col, cap, 4, THREE.DoubleSide);
  const MAXP = weak ? SPARK_WEAK : SPARK_MAX;
  const pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pSz = new Float32Array(MAXP);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3)); pGeo.setAttribute('psize', new THREE.BufferAttribute(pSz, 1));
  const pMat = new THREE.PointsMaterial({ map: T.star, size: 16, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }); // chỉ hạt cộng sáng
  pMat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute float psize;\n' + sh.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * psize;'); };
  pMat.customProgramCacheKey = () => 'aura-pts';
  const points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; points.renderOrder = 5; pGeo.setDrawRange(0, 0); group.add(points);
  const C = AURA_COLORS.map((x) => ({ c: new THREE.Color(x.c), s: new THREE.Color(x.s) })), G = new THREE.Color(GOLD), GS = new THREE.Color('#ffe9a8');
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
  const put = (m, i, x, y, z, s, c, op) => { M.compose(V.set(x, y, z), Q, S.set(s, s, s)); m.setMatrixAt(i, M); m.setColorAt(i, c); m.userData.op.array[i] = op; };
  let np = 0, burstAt = -1, burstReq = false;
  const spark = (x, y, z, c, k, sz) => { if (np >= MAXP) return; pPos[np * 3] = x; pPos[np * 3 + 1] = y; pPos[np * 3 + 2] = z; pCol[np * 3] = c.r * k; pCol[np * 3 + 1] = c.g * k; pCol[np * 3 + 2] = c.b * k; pSz[np] = sz; np++; };

  function update(t, list, px = 16) {
    let nd = 0, nr = 0, ng = 0, nc = 0; np = 0;
    if (burstReq) { burstReq = false; burstAt = t; }
    // ngân sách hạt chia đều cho các pet có hạt (sao vàng tính trước)
    let want = 0, gold = 0; for (const e of list) { const tr = AURA_TIERS[e.tier]; if (!e.lite && tr?.sp) want++; if (!e.lite && !weak && tr?.gold) gold++; }
    const per = weak ? 2 : want ? Math.floor((MAXP - gold * 3) / want) : 0;
    for (let j = 0; j < list.length && nd < cap; j++) {
      const e = list[j], tr = AURA_TIERS[e.tier]; if (!tr) continue; const P = C[e.ci] || C[0], s = e.size || 1, x = e.x, y = Math.max(0, e.y || 0), z = e.z, sd = e.seed || 0;
      const br = !weak && tr.breath ? 0.88 + 0.12 * Math.sin(t * 2.6 + sd) : 1;
      put(disc, nd++, x, y + 0.012, z, 1.5 * s, P.c, tr.base * br);
      if (e.lite) continue; // xa / zoom nhỏ: chỉ đế
      put(ring, nr++, x, y + 0.014, z, 1.25 * s, tr.gold ? G : P.c, 0.55 * br);
      if (tr.gold) put(ring, nr++, x, y + 0.013, z, 1.7 * s, P.c, 0.4);
      if (ripple && tr.ripple) { const u = ((t + sd * 0.7) % 2.8) / 2.8; put(ripple, ng++, x, y + 0.016, z, (0.9 + 1.4 * u) * s, P.s, 0.7 * (1 - u)); }
      if (column && tr.column && !e.focus) put(column, nc++, x, y, z, s, P.c, 0.32 * br);
      if (tr.sp) {
        const n = Math.min(weak ? 2 : e.focus ? Math.ceil(tr.sp / 2) : tr.sp, per), fast = tr.k >= 4, big = fast ? 1.25 : 1;
        for (let i = 0; i < n; i++) {
          const ph = (i / n + sd * 0.13) % 1, life = (t * 0.35 + ph) % 1, a = i * 2.39996 + t * (fast ? 0.9 : 0.3), r = (0.32 + 0.18 * ((i * 7) % 5) / 4) * s;
          const fade = Math.min(1, life * 6, (1 - life) * 3); // hiện dần / tắt dần (cộng sáng: màu tối = mờ)
          spark(x + Math.cos(a) * r, y + (0.12 + life * 1.1) * s, z + Math.sin(a) * r, i % 3 ? P.s : tr.gold ? GS : WHITE, fade, big);
        }
      }
      if (tr.gold && !weak) for (let i = 0; i < 3; i++) { const a = t * 1.2 + (i / 3) * Math.PI * 2; spark(x + Math.cos(a) * 0.45 * s, y + 0.85 * s, z + Math.sin(a) * 0.45 * s, G, 1, 1.75); }
      if (burstAt >= 0 && j === 0) { // pháo sáng 2 s quanh pet đầu danh sách (đeo bậc lần đầu, chỉ máy mình)
        const u = (t - burstAt) / 2; if (u > 1) burstAt = -1;
        else for (let i = 0; i < 24; i++) { const a = i * 2.39996, r = (0.2 + u * 1.1) * s, h = (0.3 + Math.sin(i * 1.7) * 0.25 + u * 0.5) * s; spark(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, i % 2 ? P.c : P.s, 1 - u, 1.3); }
      }
    }
    for (const [m, n] of [[disc, nd], [ring, nr], [ripple, ng], [column, nc]]) {
      if (!m) continue; m.count = n; m.visible = n > 0;
      if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.userData.op.needsUpdate = true; }
    }
    pMat.size = px; pGeo.setDrawRange(0, np); points.visible = np > 0;
    if (np) for (const k of ['position', 'color', 'psize']) pGeo.attributes[k].needsUpdate = true;
  }
  return {
    group, update,
    burst() { burstReq = true; },
    drawCalls: () => meshes.filter((m) => m.visible && m.count).length + (points.visible ? 1 : 0),
    dispose() { group.removeFromParent(); for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); m.dispose?.(); } pGeo.dispose(); pMat.dispose(); },
  };
}

let KB = null;
export const kindOfBreed = (b) => (KB ||= Object.fromEntries(Object.values(STYLES).map((s) => [s.breed, s.kind])))[b];

/** Nối vào Vườn Pet (garden.js gọi, giữ chunk vườn nhẹ): ctx { root, cap, weak, camera, pets (Map id → { d, pos, i }), inside(x, z), on() (camera ở vườn), focus() → id pet màn Đồng hành | falsy, kindOf?(breed) → ngau / cute / goofy (mặc định theo STYLES) }.
 * Trả { step(t) mỗi khung, chip(pd) → HTML chip "✨ ④ Huyền ảo" màu aura (bậc 1: ''), aura }. */
export function mountGarden({ root, cap, weak, camera, pets, inside, on, focus, kindOf = (b) => kindOfBreed(b) }) {
  const aura = createAura({ root, cap, weak }), L = [];
  return {
    aura,
    step(t) {
      const vis = on(); aura.group.visible = vis; if (!vis) return;
      const f = focus(), lite = camera.zoom < 0.42; let k = 0;
      for (const p of pets.values()) {
        if (!p.pos || (f && p.d?.id !== f) || !inside(p.pos.x, p.pos.z)) continue; // pet đang dắt ra ngoài vườn: không aura; màn Đồng hành: chỉ pet đang chơi
        const w = p.d?.look?.wear, tier = tierOf(w); if (!tier || p.d?.plot > 20) continue; // chưa nhận / chưa đeo aura: không vẽ; 🦇 Píp vẽ "Đêm tím" theo bậc ở bip-model.js
        const e = (L[k++] ||= {});
        e.x = p.pos.x; e.y = p.pos.y; e.z = p.pos.z; e.seed = p.i + 1; e.tier = tier; e.ci = colorOf(w, kindOf(p.d?.breed)); e.focus = !!f; e.lite = lite;
      }
      L.length = k;
      aura.update(t, L, Math.max(3, Math.min(24, 0.12 * innerHeight * camera.zoom / ((camera.top - camera.bottom) || 1)))); // hạt ≈ 0,12 m theo zoom (camera trực giao, pixelRatio 1)
    },
    chip(pd) {
      const k = tierOf(pd?.look?.wear); if (k < 2) return '';
      return ` <b style="display:inline-block;border-radius:999px;padding:0 7px;color:#fff;font-size:11px;background:${pd.plot > 20 ? '#7c4dff' : AURA_COLORS[colorOf(pd.look.wear, kindOf(pd.breed))].c}">✨ ${AURA_TIERS[k].n} ${AURA_TIERS[k].name}</b>`;
    },
  };
}
