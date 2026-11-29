// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎱 Bàn Lô tô · Am Công Việc ("đảo trống tạo thêm game loto", vận hành duyệt): đúng góc trà Lo.tea
// (chỗ bàn cờ tướng cũ, cờ tướng đã sang Am Học Hành). Bàn trà gỗ + chiếu cói như bàn cờ, thêm lồng cầu quay tay, 2 vé trên bàn, 4 đôn đá; gộp vào lưới
// cảnh (put / lit) ⇒ +0 lệnh vẽ, ≈ 450 tam giác (máy yếu bỏ cầu trong lồng, vòng lồng thứ hai, đèn, đôn: ≈ 170). Space / bấm bàn (≤ 2,5 m) mở màn chơi
// (play.js, chunk lười). Chỉ chơi với nhau qua relay `lt` (không chơi với máy): relay chưa có 'lt' thì nhãn "chưa mở".
export const LOTO_LABEL = '🎱 Lô tô';
export const LOTO_SOON = 'chơi với nhau';
const NEAR = 2.5, SEE = 15, REOPEN_MS = 5000; // REOPEN_MS: đóng bảng xong chờ ≥ 5 s mới vào lại // m: Space / gợi ý khi đứng gần; nhãn hiện khi cách bàn chừng này hoặc đang trên đảo

// o: { THREE, put, lit, root, nav, actionHits, CSS2DObject, x, y, z, rot, am: { c, t }, weak, pos(), onIsland(p), busy(), walkTo(x, z, rot, open),
//      relay() (relay đang nối hoặc null), session() (phiên Convex cho Elo lô tô, co:lotoResult / co:top), name(), lockWalk(on) }
export function mountLotoTable(o) {
  const { THREE, put, lit, x, y, z } = o, rot = o.rot ?? -3 * Math.PI / 4, c = Math.cos(rot), s = Math.sin(rot), L = (u, v) => [x + c * u - s * v, z + s * u + c * v];
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n), flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const ty = y + 0.37;
  put(flat(2.4, 1.9), '#d9c48f', x, y + 0.012, z, -rot); // chiếu cói
  put(box(1.0, 0.08, 0.8), '#5b3a1e', x, y + 0.33, z, -rot); // mặt bàn trà gỗ
  for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [px, pz] = L(u * 0.42, v * 0.32); put(box(0.08, 0.29, 0.08), '#3f2a16', px, y + 0.145, pz, -rot); }
  for (const [u, v, hex] of [[-0.22, -0.18, o.am.c], [0.12, 0.2, '#1d4ed8']]) { const [px, pz] = L(u, v); put(flat(0.34, 0.16), '#fffaf0', px, ty + 0.004, pz, -rot + 0.1); put(flat(0.34, 0.035), hex, px, ty + 0.006, pz, -rot + 0.1); } // 2 vé lô tô trên bàn (giấy + dải màu)
  { const [px, pz] = L(0.28, -0.22), cy = ty + 0.24; // lồng cầu quay tay: chân đỡ, trục, 2 vòng lồng, cầu số bên trong
    put(box(0.3, 0.03, 0.2), '#7c2d12', px, ty + 0.015, pz, -rot); for (const k of [-0.12, 0.12]) { const [qx, qz] = L(0.28 + k, -0.22); put(box(0.025, 0.24, 0.025), '#a16207', qx, ty + 0.12, qz, -rot); }
    put(cyl(0.012, 0.012, 0.3, 4).rotateZ(Math.PI / 2), '#facc15', px, cy, pz, -rot);
    put(new THREE.TorusGeometry(0.15, 0.012, 3, 8), '#facc15', px, cy, pz, -rot);
    if (!o.weak) { put(new THREE.TorusGeometry(0.15, 0.012, 3, 8).rotateY(Math.PI / 2), '#facc15', px, cy, pz, -rot); for (const [dx, dz, hex] of [[0.04, 0.02, '#dc2626'], [-0.05, -0.02, '#16a34a'], [0, 0.05, '#2563eb']]) put(new THREE.SphereGeometry(0.035, 5, 4), hex, px + dx, cy - 0.08, pz + dz); } }
  if (!o.weak) for (const [u, v] of [[0, -0.88], [0, 0.88], [-0.95, 0], [0.95, 0.15]]) { const [px, pz] = L(u, v); put(cyl(0.2, 0.24, 0.36, 7), '#a8a29e', px, y + 0.18, pz); } // 4 đôn đá (máy yếu bỏ: giữ tổng máy yếu ≤ mức cũ + 200, vận hành)
  if (!o.weak) { const [ux, uz] = L(-0.95, 0.85); lit(new THREE.SphereGeometry(0.16, 6, 4), '#fde68a', ux, y + 0.18, uz); } // đèn giấy đặt đất
  o.nav?.blockCircle(x, z, 0.62);
  const tagEl = document.createElement('div'); tagEl.className = 'den-tag co-tbl'; tagEl.style.setProperty('--c', o.am.c);
  const tag = new o.CSS2DObject(tagEl); tag.position.set(x, y + 1.15, z); tag.visible = false; o.root.add(tag);
  const ready = () => !!o.relay?.()?.has?.('lt');
  const dist = () => { const p = o.pos(); return p ? Math.hypot(p.x - x, p.z - z) : 99; };
  const near = () => { const p = o.pos(); return !!p && dist() <= NEAR && Math.abs(p.y - y) < 1.2; };
  let open = null, opening = false, shown = '', closedAt = 0;
  const wait = () => Math.max(0, Math.ceil((closedAt + REOPEN_MS - Date.now()) / 1000));
  async function enter() {
    if (open || opening || o.busy() || wait()) return;
    opening = true;
    try { const { openLoto } = await import('./play.js'); open = openLoto({ relay: o.relay?.() || null, session: o.session?.() || null, name: o.name(), am: o.am, lockWalk: o.lockWalk, onClose: () => { open = null; closedAt = Date.now(); } }); }
    catch (e) { console.warn('[loto]', e); } finally { opening = false; }
  }
  const [sx, sz] = L(0, -0.88);
  const go = () => { if (o.busy()) return; if (near()) enter(); else o.walkTo(sx, sz, Math.atan2(x - sx, z - sz), enter); };
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 1.2), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, y + 0.4, z); hit.userData.action = go; hit.userData.title = `${LOTO_LABEL}: chơi với nhau (≥ 2 người)`; o.root.add(hit); o.actionHits?.push(hit);
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key !== ' ' || open || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (near() && !o.busy()) { e.preventDefault(); enter(); }
  });
  return {
    near, go, enter, get open() { return open; },
    hint: () => (!open && near() ? (wait() ? `🎱 Chờ ${wait()} giây rồi dzô lại sòng Lô tô` : ready() ? 'Space: dzô sòng Lô tô 🎱 (chơi với nhau)' : '🎱 Lô tô chưa mở (relay chưa hỗ trợ / hết hạn mức hôm nay)') : null),
    update() {
      const p = o.pos(), on = !!p && (o.onIsland(p) || dist() <= SEE); if (tag.visible !== on) tag.visible = on; if (!on) return;
      const txt = open ? `${LOTO_LABEL} · ${o.name() || 'Bạn'} đang chơi` : ready() ? `${LOTO_LABEL} · chơi với nhau · Space` : `${LOTO_LABEL} · chưa mở`;
      if (txt !== shown) { shown = txt; tagEl.textContent = txt; }
    },
  };
}
