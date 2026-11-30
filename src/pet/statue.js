// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🏆 Hàng tượng vàng "Tượng Đài Chiến Thần Dọn Phân" (×7 ngày Chiến thần dọn phân liên tiếp; tên chung) ở Vườn Pet, 36.
// Chunk riêng: garden.js nạp lười khi /garden trả `statues` có phần tử. Chỉ đọc dữ liệu đi kèm /garden: 0 request mới, 0 relay, 0 Convex.
// Tượng dựng theo AVATAR chụp lúc tổng kết ×7 (statues[].avatar, Worker lưu bản sao lúc chốt; người đó đổi đồ sau này tượng vẫn giữ hình cũ).
// Chưa có avatar (Worker chưa điền / Convex lỗi lúc chốt): vẽ nhân vật mặc định, lần đọc sau có avatar thì tự dựng lại.
// Vẽ: mọi thân tượng gộp MỘT lưới vàng phát sáng, mọi bệ / bảng đồng / ruy băng / biển gộp MỘT lưới màu đỉnh, quầng + vòng sáng gộp MỘT lưới additive,
// đốm lấp lánh một InstancedMesh (chỉ quanh tượng mới nhất): 4 lệnh vẽ dù bao nhiêu tượng. Không đèn thật.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCharacter } from '../world.js';
import { ROLES } from '../data.js';
import { AVATAR_OPTIONS } from '../avatar.js';

export const STATUE = {
  firstDx: 3.0, firstDz: 3.0, step: 3.0, northN: 8, // gốc hàng ở góc Vườn Pet giáp ruộng rau Nông Trại (góc tây bắc = góc trên cùng màn hình, xa văn phòng)
  // tâm tượng 1 = (G.x0 + 3,0; G.z0 + 3,0), giữa cây góc, ô cánh bắc đầu và dãy sau; kế tiếp cách 3 m dọc rào bắc về đông (8 tượng, lùi ra trước dãy ô), rồi dọc rào tây (giáp ruộng) về nam
  doorGap: 3, baseR: 1.0, topR: 0.75, lowH: 0.5, highH: 0.6, scale: 1.6, yaw: 0.25, block: 1.1, // bệ bát giác 2 bậc (2,0 m / 1,5 m), cao 1,1 m; tượng phóng 1,6 lần; quay mặt về camera, lệch nhẹ sang đông
  newMs: 7 * 86_400_000, growS: 1.5, sparkN: 8, // ruy băng "MỚI" 7 ngày; mọc 1,5 s; 8 đốm lấp lánh
};
const GOLD = { color: '#f2c24b', metalness: 0.8, roughness: 0.35, emissive: '#ffb800', emissiveIntensity: 0.45 };
const SEEN_KEY = 'pet-statue-seen';

/** Chỉ giữ món avatar đã biết (khoá + giá trị nằm trong AVATAR_OPTIONS); món lạ bỏ, thiếu thì createCharacter lấy mặc định. */
export function cleanStatueAvatar(a) {
  if (!a || typeof a !== 'object') return null;
  const out = {};
  for (const o of AVATAR_OPTIONS) {
    const v = a[o.key]; if (typeof v !== 'string') continue;
    const ok = o.type === 'color' ? o.values.includes(v) : o.values.some(([k]) => k === v);
    if (ok) out[o.key] = v;
  }
  return Object.keys(out).length ? out : null;
}
// TODO(Worker): khi statues[].avatar chưa có, dựng dáng trung tính này (không phụ kiện) thay cho avatar thật.
const DEFAULT_AV = { gender: 'male', hairStyle: 'short', glasses: 'none', hat: 'none', beard: 'none', build: 'normal', height: 'normal', top: 'tshirt' };

/**
 * Chỗ đặt tượng thứ k (0 = tượng đầu ở góc đông bắc). Tất định theo bố cục vườn (mọi máy như nhau), tượng đã xây không dời.
 * free(x, z) = true khi chỗ đó không đè ô pet / chuồng / hồ / bục; vướng thì dịch tối đa 1,2 m ra xa rào, vẫn vướng thì bỏ qua chỗ đó.
 */
export function statueSlots(G, free, max = 24) {
  const S = STATUE, out = [], cx = G.x0 + S.firstDx, cz = G.z0 + S.firstDz;
  const gates = G.farmGates || (G.doorZ != null ? [{ z: G.doorZ, hw: 1.5 }] : []); // lối sang Nông Trại trên rào tây: không chắn
  const tryAt = (x, z, dx, dz) => { for (let k = 0; k <= 5; k++) { const px = x + dx * 0.4 * k, pz = z + dz * 0.4 * k; if (free(px, pz)) return { x: px, z: pz }; } return null; }; // vướng thì dịch ra xa rào tối đa 2 m
  { const p = tryAt(cx, cz, 0.7, 0.7); if (p) out.push(p); }
  for (let i = 1; i < S.northN && out.length < max; i++) { const p = tryAt(cx + S.step * i, cz, 0, 1); if (p) out.push(p); } // dọc rào bắc về đông
  for (let j = 1; out.length < max; j++) { // dọc rào tây (giáp ruộng rau) về nam
    const z = cz + S.step * j; if (z > G.z1 - 2) break;
    if (gates.some((g) => Math.abs(z - g.z) < g.hw + 2)) continue;
    const p = tryAt(cx, z, 1, 0); if (p) out.push(p);
  }
  return out;
}

// Giờ Việt Nam (UTC+7) cho mọi chữ ngày / giờ.
const VN = 7 * 3_600_000;
const dmy = (ms) => { const d = new Date(ms + VN); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`; };

/**
 * ctx: { root, G, nav, actionHits, hitMat, free(x, z), toast, serverNow(), dirty(), weak, focusOn(vec3, zoom), restText(ms) → chữ "21:00 thứ Năm 19/11" }
 * Trả { set(list), update(t), show(on), focus(name), spotOf(name) }.
 * list = statues của /garden: [{ name, at, last?, from?, days, times?, avatar?, until? }] theo thứ tự xây.
 */
export function createStatues(ctx) {
  const { root, G, nav, actionHits, hitMat } = ctx;
  const S = STATUE;
  const slots = statueSlots(G, ctx.free);
  const group = new THREE.Group(); group.name = 'statues'; root.add(group);
  const goldMat = new THREE.MeshStandardMaterial(GOLD);
  const stoneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
  const glowTex = (() => { const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,220,120,1)'); r.addColorStop(0.45, 'rgba(255,190,60,.45)'); r.addColorStop(1, 'rgba(255,180,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffd34d', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const sparkMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: '#fff3b0' }), S.sparkN);
  sparkMesh.count = 0; sparkMesh.frustumCulled = false; group.add(sparkMesh);
  let bodyMesh = null, baseMesh = null, glowMesh = null, list = [], placed = [], grow = null, showLabels = true;
  const bodyCache = new Map(); // khoá avatar → hình thân đã nướng (chân ở y = 0, chưa phóng)
  const blocked = new Set(), hits = [];

  // ---------- Thân tượng: dựng nhân vật bằng createCharacter, tạo dáng, nướng thành hình tĩnh ----------
  function bakeBody(avatar) {
    const key = JSON.stringify(avatar || DEFAULT_AV);
    if (bodyCache.has(key)) return bodyCache.get(key);
    const ch = createCharacter({ name: '', role: 'dev' }, ROLES.dev, { avatar: avatar || DEFAULT_AV });
    // Dáng: chân trước chân sau, tay phải giơ cao xẻng hốt phân, tay trái chống hông, ngẩng nhẹ.
    ch.legL.hip.rotation.x = -0.32; ch.legR.hip.rotation.x = 0.26; ch.legR.knee.rotation.x = 0.12;
    ch.armR.sh.rotation.set(-2.75, 0, -0.12); ch.armR.el.rotation.x = -0.2;
    ch.armL.sh.rotation.set(0, 0, 0.7); ch.armL.el.rotation.z = -1.9;
    if (ch.head) ch.head.rotation.x = -0.12;
    const g0 = new THREE.MeshStandardMaterial(), shovel = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.6, 8), g0); handle.position.y = -0.45; shovel.add(handle); // cán ngắn: tượng không quá cao
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.035), g0); blade.position.set(0, -0.86, 0); shovel.add(blade);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.1), g0); lip.position.set(0, -0.98, 0.05); shovel.add(lip);
    [[0.1, 0.07, -0.95], [0.075, 0.06, -1.03], [0.045, 0.08, -1.1]].forEach(([r, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), g0); c.rotation.x = Math.PI; c.position.set(0, y, 0.07); shovel.add(c); }); // cục 💩 trên đầu xẻng (chĩa lên khi tay giơ)
    ch.armR.el.add(shovel);
    ch.root.updateMatrixWorld(true);
    const pos = [], nor = [], v = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    ch.root.traverseVisible((o) => {
      if (!o.isMesh || o === ch.hit || !o.geometry?.attributes?.position) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.visible === false) return;
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, idx = g.index, cnt = idx ? idx.count : P.count;
      if (o.isSkinnedMesh) o.skeleton.update();
      nm.getNormalMatrix(o.matrixWorld);
      const bone = o.isSkinnedMesh && (o.applyBoneTransform ? (i, t) => o.applyBoneTransform(i, t) : (i, t) => o.boneTransform(i, t));
      for (let k = 0; k < cnt; k++) {
        const i = idx ? idx.getX(k) : k;
        v.fromBufferAttribute(P, i);
        if (bone) {
          w.copy(v); if (N) w.addScaledVector(n.fromBufferAttribute(N, i), 0.01);
          bone(i, v); bone(i, w); v.applyMatrix4(o.matrixWorld); w.applyMatrix4(o.matrixWorld); n.subVectors(w, v).normalize();
        } else { v.applyMatrix4(o.matrixWorld); if (N) n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); else n.set(0, 1, 0); }
        pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z);
      }
    });
    ch.root.traverse((o) => { o.geometry?.dispose?.(); const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => m?.dispose?.()); });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.computeBoundingBox(); geo.translate(0, -geo.boundingBox.min.y, 0); geo.scale(S.scale, S.scale, S.scale);
    bodyCache.set(key, geo);
    return geo;
  }

  // ---------- Bệ đá bát giác 2 bậc + bảng đồng + ruy băng "MỚI" (màu đỉnh) ----------
  const tint = (geo, hex) => { geo = geo.index ? geo.toNonIndexed() : geo; geo.deleteAttribute('uv'); const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const oct = (r, h) => new THREE.CylinderGeometry(r, r, h, 8).rotateY(Math.PI / 8); // một mặt bát giác quay thẳng +z (mặt bảng tên)
  function baseGeos(isNew) {
    const out = [];
    out.push(tint(oct(S.baseR, S.lowH).translate(0, S.lowH / 2, 0), '#d6cfbf'));
    out.push(tint(oct(S.topR, S.highH).translate(0, S.lowH + S.highH / 2, 0), '#e8e2d3'));
    const zf = S.topR * Math.cos(Math.PI / 8) + 0.03, yc = S.lowH + S.highH / 2;
    out.push(tint(new THREE.BoxGeometry(1.36, 0.61, 0.03).translate(0, yc, zf), '#d9a93f')); // viền vàng
    out.push(tint(new THREE.BoxGeometry(1.3, 0.55, 0.04).translate(0, yc, zf + 0.012), '#8a5a24')); // tấm đồng 1,3 × 0,55 m
    if (isNew) out.push(tint(oct(S.topR + 0.025, 0.12).translate(0, S.lowH + S.highH - 0.1, 0), '#dc2626')); // ruy băng đỏ "MỚI"
    return out;
  }
  const place = (geo, x, y, z, yaw) => geo.rotateY(yaw).translate(x, y, z);
  function glowGeos(x, z, yaw) {
    const halo = new THREE.PlaneGeometry(2.8, 4).translate(0, S.lowH + S.highH + 1.6, -0.35); halo.rotateY(yaw); halo.translate(x, 0, z);
    const disk = new THREE.CircleGeometry(1.5, 24).rotateX(-Math.PI / 2).translate(x, 0.03, z);
    return [halo, disk];
  }

  // ---------- Chữ bảng đồng + biển đầu hàng: VẼ LÊN MẶT BẢNG (canvas atlas, "chữ tràn khỏi bảng") ----------
  // Chữ là kết cấu dán đúng mặt bảng 1,3 × 0,55 m (thu nhỏ theo camera như bảng), không còn nhãn HTML cỡ cố định: zoom xa / gần đều nằm gọn trong khung.
  // Mọi bảng + biển chung MỘT canvas (ô 384 × 162 px, 4 cột) và MỘT lưới ⇒ +1 lệnh vẽ cho cả hàng tượng. Chữ thường (fillText), không HTML.
  const PLQ = { w: 1.22, h: 0.49, cw: 384, ch: 162, cols: 4, pad: 14 }, SIGN = { w: 1.5, h: 0.42 };
  const FONT = (wt, px) => `${wt} ${px}px Inter, system-ui, sans-serif`;
  const fit = (g, text, maxW, from, to, wt) => { for (let px = from; px > to; px--) { g.font = FONT(wt, px); if (g.measureText(text).width <= maxW) return px; } g.font = FONT(wt, to); return to; };
  function drawPlaque(g, x0, y0, name, fresh) {
    const { cw, ch, pad } = PLQ, maxW = cw - pad * 2, cx = x0 + cw / 2;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const L1 = '💩 TƯỢNG ĐÀI CHIẾN THẦN DỌN PHÂN';
    let px = fit(g, L1, maxW, 22, 15, 800), top = [L1];
    if (g.measureText(L1).width > maxW) { top = ['💩 TƯỢNG ĐÀI', 'CHIẾN THẦN DỌN PHÂN']; px = Math.min(fit(g, top[0], maxW, 22, 12, 800), fit(g, top[1], maxW, 22, 12, 800)); } // hẹp quá thì xuống dòng
    g.font = FONT(800, px); g.fillStyle = '#fde68a';
    top.forEach((t, k) => g.fillText(t, cx, y0 + pad + px * 0.6 + k * px * 1.1, maxW));
    const nameTop = y0 + pad + px * 1.1 * top.length + 4, nameH = ch - pad - (nameTop - y0);
    let nm = String(name || '').toLocaleUpperCase('vi'); const npx = fit(g, nm, maxW, Math.min(56, Math.floor(nameH * 0.9)), 16, 900);
    while (g.measureText(nm).width > maxW && nm.length > 1) nm = nm.slice(0, -2) + '…'; // tên quá dài: cắt
    g.font = FONT(900, npx); g.fillStyle = '#fff7d6'; g.fillText(nm, cx, nameTop + nameH / 2, maxW);
    if (fresh) { g.font = FONT(800, 16); const w = g.measureText('MỚI').width + 14; g.fillStyle = '#dc2626'; g.fillRect(x0 + cw - pad - w, y0 + 4, w, 22); g.fillStyle = '#fff'; g.fillText('MỚI', x0 + cw - pad - w / 2, y0 + 15); }
  }
  function drawSign(g, x0, y0) {
    const { cw, ch, pad } = PLQ, maxW = cw - pad * 2, t1 = '🏆 TƯỢNG ĐÀI', t2 = 'CHIẾN THẦN DỌN PHÂN';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff7e6';
    const px = Math.min(fit(g, t1, maxW, 40, 14, 800), fit(g, t2, maxW, 40, 14, 800));
    g.font = FONT(800, px); g.fillText(t1, x0 + cw / 2, y0 + ch / 2 - px * 0.6, maxW); g.fillText(t2, x0 + cw / 2, y0 + ch / 2 + px * 0.6, maxW);
  }
  let textMesh = null, textTex = null;
  // Mặt phẳng chữ cho ô k của atlas: UV trỏ đúng ô; đặt ở (x, y, z) quay yaw (mặt nhìn +z cục bộ).
  function textQuad(k, cells, rows, w, h, x, y, z, yaw, dz) {
    const q = new THREE.PlaneGeometry(w, h), uv = q.attributes.uv, col = k % PLQ.cols, row = Math.floor(k / PLQ.cols), W = PLQ.cw * PLQ.cols, H = PLQ.ch * rows;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (col * PLQ.cw + uv.getX(i) * PLQ.cw) / W, 1 - (row * PLQ.ch + (1 - uv.getY(i)) * PLQ.ch) / H);
    q.translate(0, 0, dz); q.rotateY(yaw); q.translate(x, y, z); return q;
  }

  const newest = () => { let b = -1, bt = -Infinity; list.forEach((s, i) => { const t = s.last || s.at || 0; if (t > bt) { bt = t; b = i; } }); return b; };
  const isNew = (s, now) => now - (s.last || s.at || 0) < S.newMs;
  const keyOf = (s) => `${s.name}|${s.last || s.at || 0}`;
  const daysTxt = (s) => `×${Math.max(7, s.days | 0)} ngày · đạt ${dmy(s.last || s.at)}`;

  function clearBuilt() {
    for (const m of [bodyMesh, baseMesh, glowMesh]) if (m) { group.remove(m); m.geometry.dispose(); }
    bodyMesh = baseMesh = glowMesh = null;
    for (const h of hits) { group.remove(h); h.geometry.dispose(); const k = actionHits.indexOf(h); if (k >= 0) actionHits.splice(k, 1); }
    if (textMesh) { group.remove(textMesh); textMesh.geometry.dispose(); textMesh.material.dispose(); textTex?.dispose(); textMesh = textTex = null; }
    hits.length = 0;
  }
  // Dựng lại toàn bộ hàng tượng (khi danh sách đổi hoặc hết hoạt ảnh mọc). skip: chỉ số tượng đang mọc (vẽ riêng).
  function build(skip = -1) {
    clearBuilt();
    const now = ctx.serverNow(), nw = newest(), bodies = [], bases = [], glows = [];
    placed = list.map((s, i) => (i < slots.length ? { ...slots[i], s } : null));
    placed.forEach((p, i) => {
      if (!p) return; // hết chỗ (rất nhiều tượng): bỏ qua, ghi ở spec
      const s = p.s, yaw = S.yaw, fresh = i === nw && isNew(s, now);
      if (!blocked.has(i)) { nav?.blockCircle(p.x, p.z, S.block); blocked.add(i); }
      if (i !== skip) {
        bodies.push(place(bakeBody(cleanStatueAvatar(s.avatar)).clone(), p.x, S.lowH + S.highH, p.z, yaw));
        for (const g of baseGeos(fresh)) bases.push(place(g, p.x, 0, p.z, yaw));
        glows.push(...glowGeos(p.x, p.z, yaw));
      }
      // vùng rê / bấm
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(S.block, S.block, 4, 10), hitMat); hit.position.set(p.x, 2, p.z);
      hit.userData.title = `🏆 ${s.name} · Tượng Đài Chiến Thần Dọn Phân · ${daysTxt(s)}`;
      hit.userData.action = () => {}; // bấm tượng KHÔNG mở thẻ (bỏ thẻ góc phải); vùng này chỉ để rê chuột hiện bong bóng
      group.add(hit); hits.push(hit); actionHits.push(hit);
    });
    const sp = placed[0] ? { x: placed[0].x + 0.3, z: placed[0].z - 1.8 } : null; // biển gỗ đầu hàng: sau lưng tượng đầu (phía rào bắc), giữa cây góc và ô cánh bắc đầu
    if (sp) for (const g of [tint(new THREE.BoxGeometry(0.1, 1.6, 0.1).translate(0, 0.8, 0), '#7c4a1e'), tint(new THREE.BoxGeometry(SIGN.w + 0.1, SIGN.h + 0.1, 0.06).translate(0, 1.55, 0.06), '#a0682e')]) bases.push(place(g, sp.x, 0, sp.z, S.yaw));
    { // chữ trên mặt bảng đồng + biển (một canvas, một lưới)
      const items = placed.map((p, i) => (p && i !== skip ? { p, i } : null)).filter(Boolean), cells = items.length + (sp ? 1 : 0);
      if (cells) {
        const rows = Math.ceil(cells / PLQ.cols), cv = Object.assign(document.createElement('canvas'), { width: PLQ.cw * PLQ.cols, height: PLQ.ch * rows }), g = cv.getContext('2d'), quads = [];
        const zf = S.topR * Math.cos(Math.PI / 8) + 0.03 + 0.045, yc = S.lowH + S.highH / 2; // ngay trước mặt tấm đồng (tấm 0,04 m, lệch 0,012)
        items.forEach(({ p, i }, k) => { drawPlaque(g, (k % PLQ.cols) * PLQ.cw, Math.floor(k / PLQ.cols) * PLQ.ch, p.s.name, i === nw && isNew(p.s, now)); quads.push(textQuad(k, cells, rows, PLQ.w, PLQ.h, p.x, yc, p.z, S.yaw, zf)); });
        if (sp) { const k = items.length; drawSign(g, (k % PLQ.cols) * PLQ.cw, Math.floor(k / PLQ.cols) * PLQ.ch); quads.push(textQuad(k, cells, rows, SIGN.w, SIGN.h, sp.x, 1.55, sp.z, S.yaw, 0.095)); }
        textTex = new THREE.CanvasTexture(cv); textTex.colorSpace = THREE.SRGBColorSpace; textTex.anisotropy = 4;
        textMesh = new THREE.Mesh(mergeGeometries(quads), new THREE.MeshBasicMaterial({ map: textTex, transparent: true, depthWrite: false }));
        textMesh.renderOrder = 2; group.add(textMesh); quads.forEach((q) => q.dispose());
      }
    }
    if (bodies.length) { bodyMesh = new THREE.Mesh(mergeGeometries(bodies), goldMat); bodyMesh.castShadow = true; group.add(bodyMesh); bodies.forEach((g) => g.dispose()); }
    if (bases.length) { baseMesh = new THREE.Mesh(mergeGeometries(bases), stoneMat); baseMesh.receiveShadow = baseMesh.castShadow = true; group.add(baseMesh); bases.forEach((g) => g.dispose()); }
    if (glows.length) { glowMesh = new THREE.Mesh(mergeGeometries(glows), glowMat); glowMesh.renderOrder = 3; group.add(glowMesh); glows.forEach((g) => g.dispose()); }
    ctx.dirty?.();
  }

  // ---------- Tượng mới mọc (một lần mỗi người xem: nhớ localStorage; đọc lỗi thì coi như đã xem, hiện luôn tượng đứng yên) ----------
  function seenSet() { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch { return null; } }
  function markSeen(keys) { try { const s = seenSet() || new Set(); keys.forEach((k) => s.add(k)); localStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-40))); } catch { /* riêng tư */ } }
  function startGrow(i) {
    const p = placed[i]; if (!p) return;
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = S.yaw;
    const base = new THREE.Mesh(mergeGeometries(baseGeos(true)), stoneMat); base.scale.y = 0.001; g.add(base);
    const body = new THREE.Mesh(bakeBody(cleanStatueAvatar(p.s.avatar)), goldMat); body.position.y = S.lowH + S.highH; body.scale.y = 0.001; g.add(body);
    group.add(g); grow = { i, g, base, body, t0: performance.now() };
    const prev = i > 0 ? list[i - 1]?.name : null;
    ctx.toast(`🏆 ${p.s.name} vừa được tạc Tượng Đài Chiến Thần Dọn Phân · ${prev ? `tượng mới cạnh tượng ${prev}` : 'tượng vàng ở góc Vườn Pet'}`);
  }
  function stepGrow(now) {
    const u = (now - grow.t0) / 1000 / S.growS, ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
    grow.base.scale.y = Math.max(0.001, ease((u - 0.25) / 0.3)); // 0–0,25: bụi vàng xoáy; 0,25–0,55: bệ mọc; 0,55–1: tượng mọc từ bệ
    grow.body.scale.y = Math.max(0.001, ease((u - 0.55) / 0.45));
    if (u >= 1) { group.remove(grow.g); grow.base.geometry.dispose(); grow = null; build(); }
    ctx.dirty?.();
  }

  const UP = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  function update(t) {
    if (!placed.length) return;
    const now = performance.now();
    if (grow) stepGrow(now);
    glowMat.opacity = 0.45 + 0.1 * Math.sin((t * 2 * Math.PI) / 3); // thở 0,35 ↔ 0,55, chu kỳ 3 s
    const ti = grow ? grow.i : newest(), p = placed[ti];
    if (p && !ctx.weak) {
      sparkMesh.count = S.sparkN;
      const swirl = grow ? Math.max(0, 1 - (now - grow.t0) / 1000 / S.growS) : 0;
      for (let k = 0; k < S.sparkN; k++) {
        const a = k * 0.785 + t * (0.6 + swirl * 4), r = 0.9 + 0.25 * Math.sin(t * 1.3 + k) + swirl * 0.4, y = swirl ? 0.2 + ((k / S.sparkN + t * 0.8) % 1) * 2.5 : 1.4 + 2.2 * ((k * 0.37) % 1) + 0.15 * Math.sin(t * 2 + k);
        const tw = swirl ? 1 : Math.max(0, Math.sin(t * 3 + k * 1.7)); // nhấp nháy
        pv.set(p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r); sv.setScalar(0.4 + 0.8 * tw); q.setFromAxisAngle(UP, t * 2 + k);
        sparkMesh.setMatrixAt(k, m4.compose(pv, q, sv));
      }
      sparkMesh.instanceMatrix.needsUpdate = true;
    } else sparkMesh.count = 0;
    // không ép vẽ lại mỗi khung (quầng / đốm chỉ cập nhật khi cảnh vẽ vì lý do khác); hoạt ảnh mọc thì stepGrow tự gọi dirty
  }

  function set(next) {
    const clean = (Array.isArray(next) ? next : []).filter((s) => s && typeof s.name === 'string' && s.name).slice(0, slots.length || 24);
    const sig = (a) => a.map((s) => `${keyOf(s)}|${s.days | 0}|${s.times | 0}|${s.until || 0}|${JSON.stringify(s.avatar || null)}`).join(';');
    if (sig(clean) === sig(list)) return;
    list = clean;
    const now = ctx.serverNow(), seen = seenSet(), nw = newest();
    // Chỉ tượng mới nhất còn trong 7 ngày, chưa xem trên máy này, mới mọc; mọi tượng khác đánh dấu đã xem (lần đầu thấy tính năng không mọc cả hàng).
    const toGrow = seen && nw >= 0 && isNew(list[nw], now) && !seen.has(keyOf(list[nw])) && !grow ? nw : -1;
    markSeen(list.map(keyOf));
    build(toGrow);
    if (toGrow >= 0) startGrow(toGrow);
  }
  function show(on) { showLabels = on; } // chữ nằm trên mặt bảng (hình 3D) nên không cần ẩn theo zoom
  const spotOf = (name) => placed.find((p) => p && p.s.name === name) || null;
  function focus(name) { const p = (name && spotOf(name)) || placed.find(Boolean); if (p) ctx.focusOn?.(new THREE.Vector3(p.x, 1.5, p.z), 1.6); }
  return { set, update, show, focus, spotOf, get slots() { return slots; } };
}
