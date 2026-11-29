// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎐 Bảng Nguyện Vọng ở Chính Đài (mockup).
// Giàn gỗ 4,2 m mái cong + biển chữ, 9 đèn lồng nhỏ dọc xà, 4 dây cong treo tối đa 48 thẻ giấy (5 màu pastel, dây đỏ), thẻ lung lay nhẹ.
// Lệnh vẽ: gỗ / dây / đèn gộp vào parts / glows của cảnh đền (+0), biển chữ canvas (+1), thẻ là MỘT InstancedMesh (+1). Chữ trên thẻ KHÔNG vẽ ở 3D (chỉ trong bảng mở ra).
// Dữ liệu: GET /wishes (Worker pet) chỉ khi mình tới gần (≤ 30 m) lần đầu, sau đó ≤ 1 lần / 3 phút khi còn ở gần; panel (wish/ui.js, chunk lười) gọi setWishes khi tải / vừa treo.
import { wishSpot } from '../spots.js';

export const WISH_LABEL = '🎐 Bảng Nguyện Vọng';
export const NEAR = 2.2;
export const PAPER = ['#fbf0d2', '#d8ecd6', '#f6d9e1', '#d7e5f6', '#e6dcf4']; // kem, xanh lá nhạt, hồng nhạt, xanh dương nhạt, tím nhạt (Worker kiểm c 0–4): màu thẻ trong bảng đọc
const PAPER3D = ['#fde3a0', '#b8e0b0', '#f5b8c8', '#b3cff2', '#d3bff0']; // cùng 5 màu nhưng đậm hơn một chút cho thẻ 3D nổi trên nền cỏ
const ROWS = 4, COLS = 12, W = 4.2, H = 3.3, ROW_Y = [2.55, 2.0, 1.45, 0.9], SAG = 0.12, CARD_W = 0.26, CARD_H = 0.36;
export const SLOTS = ROWS * COLS;

// o: { THREE, put, lit, roofG, root, M, nav, actionHits, CSS2DObject, pos(), idle(), walkTo(x, z, rot, cb), open(), load() → Promise<list> }
export function mountWish(o) {
  const { THREE, put, lit, M } = o, y = M.y, S = wishSpot(M), { x, z, ry, nx, nz } = S, wx = Math.cos(ry), wz = -Math.sin(ry);
  const at = (u, d = 0) => [x + wx * u + nx * d, z + wz * u + nz * d];
  const plane = (w, h) => new THREE.PlaneGeometry(w, h).rotateY(ry);
  // Gỗ: 2 cột, xà ngang, mái cong (2 tấm nghiêng), bệ đá
  put(new THREE.BoxGeometry(W + 0.6, 0.1, 1.0), '#a8a29e', x, y + 0.05, z, ry);
  for (const k of [-W / 2, W / 2]) { const [px, pz] = at(k); put(new THREE.CylinderGeometry(0.09, 0.11, H, 5, 1, true), '#7a4a26', px, y + H / 2, pz); }
  put(new THREE.BoxGeometry(W + 0.3, 0.14, 0.16), '#6b3f1f', x, y + H - 0.25, z, ry);
  put(o.roofG(W + 1.0, 0.9, 0.4).rotateY(ry), '#8a4b22', x, y + H + 0.05, z);
  // Dây: mỗi hàng 6 đoạn phẳng mảnh (2 tam giác / đoạn) võng giữa
  const ropeY = (r, u) => ROW_Y[r] - SAG * (1 - (2 * u / W) ** 2);
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < 6; i++) {
    const u0 = -W / 2 + (W * i) / 6, u1 = u0 + W / 6, y0 = ropeY(r, u0), y1 = ropeY(r, u1), len = Math.hypot(u1 - u0, y1 - y0);
    const g = new THREE.PlaneGeometry(len, 0.025).rotateZ(Math.atan2(y1 - y0, u1 - u0)).rotateY(ry); const [px, pz] = at((u0 + u1) / 2, 0.02);
    put(g, '#7c2d12', px, y + (y0 + y1) / 2, pz);
  }
  // 9 đèn lồng nhỏ dọc xà (bát diện phát sáng)
  for (let i = 0; i < 9; i++) { const [px, pz] = at(-W / 2 + 0.25 + (i * (W - 0.5)) / 8, 0.05); lit(new THREE.OctahedronGeometry(0.09).scale(1, 1.3, 1), '#fdba74', px, y + H - 0.45, pz); }
  // Biển chữ trên đỉnh mái (canvas 512 × 96, +1 lệnh vẽ; đặt dưới mái thì bị mái che khi nhìn từ trên cao) + 2 thanh gỗ đỡ
  { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const g = cv.getContext('2d');
    if (g.fillRect) { g.fillStyle = '#fff7e8'; g.fillRect(0, 0, 512, 96); g.strokeStyle = '#7a4a26'; g.lineWidth = 8; g.strokeRect(4, 4, 504, 88);
      g.fillStyle = '#5b3416'; g.textAlign = 'center'; g.textBaseline = 'middle'; let fs = 50; do { g.font = `800 ${fs}px Inter, system-ui, sans-serif`; fs -= 2; } while (fs > 24 && (g.measureText?.(WISH_LABEL).width || 0) > 470); g.fillText(WISH_LABEL, 256, 52); } // co chữ cho vừa biển
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(plane(1.9, 0.36), new THREE.MeshBasicMaterial({ map: tex })), [px, pz] = at(0, 0.1); sign.position.set(px, y + H + 0.55, pz); o.root.add(sign);
    for (const k of [-0.7, 0.7]) { const [bx, bz] = at(k); put(new THREE.BoxGeometry(0.06, 0.5, 0.06), '#6b3f1f', bx, y + H + 0.3, bz); } }
  // Thẻ: một InstancedMesh (thẻ 2 tam giác + sợi dây 2 tam giác), màu từng bản = màu giấy; gốc toạ độ ở điểm buộc trên dây để lắc quanh đó.
  const cg = (() => { const card = new THREE.PlaneGeometry(CARD_W, CARD_H).translate(0, -0.06 - CARD_H / 2, 0), str = new THREE.PlaneGeometry(0.012, 0.07).translate(0, -0.03, 0);
    const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
    const pos = [...paint(card, '#ffffff').toNonIndexed().attributes.position.array, ...paint(str, '#c0392b').toNonIndexed().attributes.position.array];
    const col = [...card.toNonIndexed().attributes.color.array, ...str.toNonIndexed().attributes.color.array];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; })();
  const cards = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), SLOTS);
  cards.count = 0; cards.frustumCulled = false; o.root.add(cards);
  const slot = []; // [x, y, z, pha] của 48 chỗ, xếp hàng trên trước; hơi lệch để không thẳng tắp
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const u = -W / 2 + 0.2 + (c * (W - 0.4)) / (COLS - 1) + (((r * 7 + c * 3) % 5) - 2) * 0.012, [px, pz] = at(u, 0.03); slot.push([px, y + ropeY(r, u), pz, r * 1.7 + c * 0.9]); }
  const col = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  let lastTop, freshT = 9; // thẻ mới nhất vừa đổi (vừa treo): lắc mạnh 1,6 s
  function setWishes(list) { // list mới nhất trước: thẻ mới nhất ở hàng trên bên trái
    const n = Math.min(SLOTS, list?.length || 0); cards.count = n;
    for (let i = 0; i < n; i++) cards.setColorAt(i, col.set(PAPER3D[list[i].c] || PAPER3D[0]));
    if (cards.instanceColor) cards.instanceColor.needsUpdate = true;
    const top = n ? list[0].k : null; if (lastTop !== undefined && top && top !== lastTop) freshT = 0; lastTop = top;
    sway(0, true);
  }
  function sway(t, force) {
    for (let i = 0; i < cards.count; i++) { const s = slot[i], f = i === 0 && freshT < 1.6 ? (1.6 - freshT) * 0.35 : 0;
      e.set(Math.sin(t * 1.3 + s[3]) * 0.06, ry + Math.sin(t * 0.7 + s[3] * 1.3) * 0.12, Math.sin(t * 1.1 + s[3]) * 0.08 + Math.sin(freshT * 9) * f);
      cards.setMatrixAt(i, m.compose(v.set(s[0], s[1], s[2]), q.setFromEuler(e), one)); }
    if (cards.count || force) cards.instanceMatrix.needsUpdate = true;
  }
  for (const u of [-W / 2, 0, W / 2]) { const [bx, bz] = at(u); o.nav.blockCircle(bx, bz, 0.45); }
  const near = () => { const p = o.pos(); return !!p && Math.hypot(p.x - x, p.z - z) <= NEAR && Math.abs(p.y - y) < 1.2; };
  const [fx, fz] = S.front, face0 = Math.atan2(x - fx, z - fz);
  const go = () => { if (!o.idle()) return; if (near()) o.open(); else o.walkTo(fx, fz, face0, () => o.open()); };
  const hit = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, H + 0.4, 0.8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, y + H / 2, z); hit.rotation.y = ry;
  hit.userData.action = go; hit.userData.title = `${WISH_LABEL}: đọc và treo lời chúc`; o.root.add(hit); o.actionHits.push(hit);
  const tagEl = document.createElement('div'); tagEl.className = 'den-tag'; tagEl.style.setProperty('--c', '#b45309'); tagEl.textContent = WISH_LABEL;
  const tag = new o.CSS2DObject(tagEl); tag.position.set(x, y + H + 0.9, z); o.root.add(tag);
  addEventListener('keydown', (ev) => {
    if (ev.defaultPrevented || ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey || (ev.key !== ' ' && ev.key.toLowerCase() !== 'e') || ev.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (near() && o.idle()) { ev.preventDefault(); o.open(); }
  });
  let was = false, loadedAt = -1e9, loading = false;
  const RELOAD_MS = 3 * 60_000;
  return {
    x, z, near, go, setWishes, open: () => o.open(),
    hint: () => (near() ? 'Space / E: đọc và treo lời chúc 🎐' : null),
    update() { // 4 lần / giây (index.js): nhãn + tải thẻ khi mình ở gần
      const v2 = near(); if (v2 !== was) { was = v2; tagEl.textContent = v2 ? `${WISH_LABEL} · Space` : WISH_LABEL; }
      const p = o.pos(); if (!p || loading || Date.now() - loadedAt < RELOAD_MS || Math.hypot(p.x - x, p.z - z) > 30 || Math.abs(p.y - y) > 3) return;
      loading = true; loadedAt = Date.now(); o.load().then((l) => { if (l) setWishes(l); }).catch(() => {}).finally(() => { loading = false; });
    },
    anim(t, dt) { if (freshT < 1.6) freshT += dt; if (cards.count) sway(t); },
  };
}
