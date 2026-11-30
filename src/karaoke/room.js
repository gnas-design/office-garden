// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎤 Phòng Karaoke VIP: trang trí 3D + mic + hiệu ứng + 💃 Nhảy (chunk lười, main.js nạp qua boot.soon). Thiết kế
//. Toạ độ ở src/karaoke/geo.js (gói chính: chặn đường, ghế, độ cao).
// Ngân sách (vận hành): ≤ 7 000 tam giác, ≤ 12 lệnh vẽ, không đèn động thật. Đồ tĩnh gộp bằng batchStatic (1–2 lệnh vẽ); chữ (màn LED, Bảng vàng, biển cổng) chung
// MỘT canvas, vẽ lại khi dữ liệu đổi (≤ 1 lần / 5 phút); sàn LED 1 InstancedMesh; 4 nón đèn rọi 1 InstancedMesh; 6 tia laser 1 mesh; khói 1 Points.
// Hiệu ứng chỉ chạy khi có người trong phòng VÀ camera thấy phòng; máy yếu (≤ 4 nhân / ≤ 4 GB) tắt laser + khói; relay ≥ 95 % thì laser / sàn LED đứng yên.
// Relay (K10): chỉ me.act = 'sing' | 'dance' trên tin pos sẵn có, mỗi người ≤ 1 lần đổi / 2 s; không tên bài, không điểm. Điệu nhảy tự tính từ đồng hồ (dance.js).
// 🎤 Người đứng mic hát: nhún / lắc theo 4 phong cách cố định theo tên (sing.js), suy từ cờ 'sing' sẵn có ở máy người xem, 0 tin thêm.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { batchStatic } from '../batch.js';
import { std, boxMesh, createSofa } from '../world.js';
import { injectCss } from '../css/inject.js';
import { BEAT, MOMENT_BEATS, BOW_S, styleOf, newPose, singPose } from './sing.js';

const CSS = `
.kd-chip{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:60;display:flex;gap:10px;align-items:center;padding:8px 14px;border-radius:999px;background:#1d1030ee;border:1px solid #e879f9;color:#fdf4ff;font:600 14px system-ui,sans-serif;box-shadow:0 6px 24px #0008}
.kd-chip b{color:#f0abfc}.kd-chip button{background:none;border:0;color:#fdf4ff;font:inherit;cursor:pointer}
.kd-pan{position:fixed;bottom:76px;left:50%;transform:translateX(-50%);z-index:60;width:min(460px,92vw);padding:12px 14px;border-radius:14px;background:#1a1128f2;border:1px solid #c084fc;color:#ede9fe;font:13px system-ui,sans-serif}
.kd-pan .t{font-weight:700;margin-bottom:8px}.kd-pan .c{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.kd-pan .c span{padding:3px 9px;border-radius:999px;background:#2a1d40;border:1px solid #3f2d5c}
.kd-pan .c span.on{background:#7e22ce;border-color:#e879f9;color:#fff}.kd-pan .n{color:#c4b5fd}.kd-pan .h{color:#a78bfa;font-size:12px;margin-top:4px}
.kd-toast{position:fixed;bottom:86px;left:50%;transform:translateX(-50%);z-index:61;display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:12px;background:#1f1633f2;border:1px solid #a78bfa;color:#ede9fe;font:14px system-ui,sans-serif}
.kd-toast button{padding:5px 10px;border-radius:8px;border:0;background:#a855f7;color:#fff;font-weight:700;cursor:pointer}
#meDance.on{background:#a21caf;color:#fff}`;

const DM_KEY = 'office-garden-dance-music', MIC_IDLE = 180, MIC_ASK = 30, NOTE_EVERY = 0.75, BOARD_MS = 5 * 60_000, ACT_GAP = 2000;
const weak = () => (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;

export function mountKaraRoom(P) {
  injectCss('kara-room', CSS);
  const G = P.geo, { scene, camera } = P, me = P.me, R = G.room, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  const F = G.floor, fcx = (F.x0 + F.x1) / 2, fcz = (F.z0 + F.z1) / 2;
  const root = new THREE.Group(); root.name = 'karaoke';
  const put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; o.traverse((c) => { if (c.isMesh) { c.castShadow = false; c.receiveShadow = false; } }); root.add(o); return o; };
  const box = (w, h, d, m, x, y, z, ry) => put(boxMesh(w, h, d, m), x, y, z, ry);
  const glowM = (c, e = 1.6) => std(c, { emissive: c, emissiveIntensity: e, roughness: 0.5 });
  const M = { wall: std('#1a1027', { roughness: 0.9 }), gold: std('#d4a017', { metalness: 0.6, roughness: 0.35, emissive: '#a16207', emissiveIntensity: 0.45 }), goldG: glowM('#fcd34d', 1.4),
    stage: std('#3b1d5c', { roughness: 0.6 }), pink: glowM('#e879f9', 1.8), base: std('#120a1e', { roughness: 0.95 }), pod: std('#2e1065', { roughness: 0.7 }), red: std('#b91c1c', { roughness: 0.95 }),
    dark: std('#18181b', { roughness: 0.6 }), wood: std('#3f1d0b', { roughness: 0.7 }), cyan: glowM('#22d3ee', 1.8), crystal: glowM('#f5f3ff', 1.2), metal: std('#9ca3af', { metalness: 0.7, roughness: 0.3 }) };

  // ---------- Vách ngăn + cổng vòm vàng + thảm đỏ, cột dây nhung (sảnh Game Room) ----------
  const W = R.x0, A = G.arch, am = (A.z0 + A.z1) / 2, WH = 2.6;
  for (const [z0, z1] of [[R.z0, A.z0], [A.z1, R.z1]]) { const l = z1 - z0, z = (z0 + z1) / 2; box(0.2, WH, l, M.wall, W, WH / 2, z); box(0.26, 0.08, l, M.goldG, W, WH, z); box(0.24, 0.06, l, M.gold, W, 0.05, z); }
  for (const z of [A.z0, A.z1]) box(0.3, 2.9, 0.3, M.gold, W, 1.45, z);
  { const arc = new THREE.Mesh(new THREE.TorusGeometry((A.z1 - A.z0) / 2, 0.09, 6, 16, Math.PI), M.goldG); put(arc, W, 2.9, am, Math.PI / 2); }
  box(2.8 + 1.2, 0.015, A.z1 - A.z0 - 0.3, M.red, W - 1.4 + 0.6, 0.02, am); // thảm đỏ từ sảnh vào tới mép trong cổng
  { const post = new THREE.CylinderGeometry(0.045, 0.06, 0.9, 8), knob = new THREE.SphereGeometry(0.07, 8, 6);
    for (const z of [A.z0 + 0.15, A.z1 - 0.15]) { const xs = [W - 2.6, W - 1.45, W - 0.3]; for (const x of xs) { put(new THREE.Mesh(post, M.gold), x, 0.45, z); put(new THREE.Mesh(knob, M.goldG), x, 0.93, z); }
      for (let i = 0; i < 2; i++) box(xs[i + 1] - xs[i], 0.05, 0.05, M.red, (xs[i] + xs[i + 1]) / 2, 0.72, z); } }
  // ô ốp vàng + viền vàng chạy quanh tường (mặt trong vách ngăn, mép trên vách kính phía bắc / đông)
  for (let z = R.z0 + 1.6; z < R.z1 - 1; z += 3.2) if (z < A.z0 - 0.8 || z > A.z1 + 0.8) box(0.03, 1.5, 1.6, M.gold, W + 0.12, 1.25, z);
  box(R.x1 - R.x0, 0.06, 0.06, M.goldG, cx, 2.18, R.z0 + 0.06); box(0.06, 0.06, R.z1 - R.z0, M.goldG, R.x1 - 0.06, 2.18, cz);

  // ---------- Sân khấu + catwalk (cao 0,45) + viền hồng phát sáng, 4 mic ----------
  const S = G.stage, C = G.cat, H = G.H;
  box(S.x1 - S.x0, H, S.z1 - S.z0, M.stage, (S.x0 + S.x1) / 2, H / 2, (S.z0 + S.z1) / 2);
  box(C.x1 - C.x0, H, C.z1 - C.z0, M.stage, (C.x0 + C.x1) / 2, H / 2, (C.z0 + C.z1) / 2);
  box(C.x0 - S.x0, 0.05, 0.06, M.pink, (S.x0 + C.x0) / 2, H, S.z1); box(S.x1 - C.x1, 0.05, 0.06, M.pink, (C.x1 + S.x1) / 2, H, S.z1);
  for (const x of [C.x0, C.x1]) box(0.06, 0.05, C.z1 - C.z0, M.pink, x, H, (C.z0 + C.z1) / 2);
  box(C.x1 - C.x0, 0.05, 0.06, M.pink, (C.x0 + C.x1) / 2, H, C.z1);
  { const bse = new THREE.CylinderGeometry(0.16, 0.18, 0.03, 12), pole = new THREE.CylinderGeometry(0.014, 0.014, 1.32, 6), head = new THREE.SphereGeometry(0.05, 8, 6);
    for (const m of G.mics) { put(new THREE.Mesh(bse, M.dark), m.x, H + 0.015, m.z + 0.42); put(new THREE.Mesh(pole, M.metal), m.x, H + 0.68, m.z + 0.42); put(new THREE.Mesh(head, M.dark), m.x, H + 1.37, m.z + 0.4); } }
  // ---------- Hàng sau: khung màn LED, 2 cột LED xanh, 2 dàn loa ----------
  const B = G.back, ledY = 2.05, ledZ = B.z0 + 0.3;
  box(9.6, 2.6, 0.18, M.dark, cx, ledY, B.z0 + 0.18);
  for (const x of [S.x0 - 0.45, S.x1 + 0.45]) box(0.45, 3.3, 0.45, M.cyan, x, 1.65, B.z0 + 0.4);
  for (const x of [S.x0 - 1.25, S.x1 + 1.25]) { box(0.9, 1.7, 0.6, M.dark, x, 0.85, B.z0 + 0.4); for (const y of [0.45, 1.2]) put(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12), M.metal), x, y, B.z0 + 0.72).rotation.x = Math.PI / 2; }
  // ---------- Sàn nhảy (nền tối; ô LED là InstancedMesh riêng) ----------
  box(F.x1 - F.x0 + 0.1, 0.02, F.z1 - F.z0 + 0.1, M.base, fcx, 0.012, fcz);
  // ---------- 2 khoang VIP nâng 0,3 + lan can vàng + sofa nhung tím chữ L ----------
  G.vip.forEach((p, i) => {
    const w = p.x1 - p.x0, d = p.z1 - p.z0, x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2, ix = i ? p.x0 : p.x1;
    box(w, G.VH, d, M.pod, x, G.VH / 2, z); box(w, 0.04, 0.05, M.goldG, x, G.VH, p.z1); box(0.05, 0.04, d, M.goldG, ix, G.VH, z);
    box(0.05, 0.05, d - 1.3, M.goldG, ix, G.VH + 0.85, p.z0 + (d - 1.3) / 2); box(w, 0.05, 0.05, M.goldG, x, G.VH + 0.85, p.z1);
    for (const [px, pz] of [[ix, p.z0], [ix, p.z1 - 1.3], [p.x0, p.z1], [p.x1, p.z1]]) box(0.06, 0.85, 0.06, M.gold, px, G.VH + 0.42, pz);
  });
  G.sofas.forEach(([x, z, r], i) => put(createSofa(i < 9 ? '#be185d' : '#6d28d9'), x, G.y(x, z), z, r)); // 9 sofa lounge hồng đậm, 4 sofa VIP tím
  { const gl = new THREE.CylinderGeometry(0.035, 0.02, 0.12, 6);
    for (const [x, z] of G.tables) { box(0.9, 0.36, 0.6, M.pod, x, 0.18, z); box(0.92, 0.03, 0.62, M.gold, x, 0.37, z); for (const dx of [-0.18, 0.2]) put(new THREE.Mesh(gl, M.goldG), x + dx, 0.45, z); } }
  // ---------- Quầy bar góc đông nam + tháp ly sâm panh ----------
  { const b = G.bar, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, gl = new THREE.CylinderGeometry(0.055, 0.025, 0.1, 8);
    box(b.x1 - b.x0, 1.05, b.z1 - b.z0, M.wood, x, 0.525, z); box(b.x1 - b.x0 + 0.06, 0.05, b.z1 - b.z0 + 0.06, M.goldG, x, 1.07, z);
    let y = 1.15; for (const n of [4, 3, 2, 1]) { for (let k = 0; k < n; k++) for (let j = 0; j < (n > 2 ? 2 : 1); j++) put(new THREE.Mesh(gl, M.goldG), x - (n - 1) * 0.06 + k * 0.12, y, z - (n > 2 ? 0.06 : 0) + j * 0.12); y += 0.11; } }
  // ---------- Đèn chùm pha lê giữa trần trên sàn nhảy ----------
  const CH = { x: fcx, y: 3.05, z: fcz };
  { put(new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 5, 24), M.goldG), CH.x, CH.y, CH.z).rotation.x = Math.PI / 2;
    box(0.03, 0.8, 0.03, M.gold, CH.x, CH.y + 0.4, CH.z);
    const oc = new THREE.OctahedronGeometry(0.09); for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; put(new THREE.Mesh(oc, M.crystal), CH.x + Math.cos(a) * 0.75, CH.y - 0.16, CH.z + Math.sin(a) * 0.75); }
    put(new THREE.Mesh(new THREE.OctahedronGeometry(0.22), M.crystal), CH.x, CH.y - 0.25, CH.z); }

  // ---------- Chữ: MỘT canvas 1024 × 512 cho màn LED (1024 × 256), Bảng vàng (512 × 256), biển cổng (512 × 128) ----------
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const g2 = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const panel = (w, h, u0, v0, u1, v1, x, y, z, ry) => { const p = new THREE.PlaneGeometry(w, h), uv = p.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) ? u1 : u0, uv.getY(k) ? v1 : v0); p.rotateY(ry); p.translate(x, y, z); return p; };
  const LEDW = 9.2, LEDH = 2.3;
  const geos = [panel(LEDW, LEDH, 0, 0.5, 1, 1, cx, ledY, ledZ, 0), panel(3.0, 1.5, 0, 0, 0.5, 0.5, W + 0.14, 1.6, F.z0 + 1.6, Math.PI / 2), panel(2.4, 0.6, 0.5, 0.25, 1, 0.5, W + 0.16, 3.75, am, Math.PI / 2)];
  const textMesh = new THREE.Mesh(mergeGeos(geos), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  textMesh.userData.dynamic = true; root.add(textMesh);
  let board = { top: null, hot: null };
  function drawText() {
    const g = g2, f = (s, px, w = 700) => { g.font = `${w} ${px}px system-ui, "Segoe UI Emoji", sans-serif`; }, cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
    // màn LED chính
    let grd = g.createLinearGradient(0, 0, 1024, 0); grd.addColorStop(0, '#1e1b4b'); grd.addColorStop(0.5, '#581c87'); grd.addColorStop(1, '#831843');
    g.fillStyle = grd; g.fillRect(0, 0, 1024, 256); g.strokeStyle = '#facc15'; g.lineWidth = 6; g.strokeRect(3, 3, 1018, 250);
    g.textAlign = 'center'; g.fillStyle = '#fde047'; f('', 46, 800); g.fillText('👑 KARAOKE VIP · TOP TUẦN', 512, 62);
    const top = (board.top || []).slice(0, 3), MED = ['🥇', '🥈', '🥉'];
    f('', 40, 700); g.fillStyle = '#ffffff';
    if (top.length) top.forEach((r, i) => { g.textAlign = 'center'; g.fillText(`${MED[i]} ${cut(String(r.name), 12)} ${r.pts}`, 175 + i * 337, 140); });
    else g.fillText(board.top ? 'Chưa ai hát tuần này · bấm mic để mở hàng 🎤' : 'Bấm một cây mic trên sân khấu để hát 🎤', 512, 140);
    f('', 26, 500); g.fillStyle = '#f5d0fe'; g.fillText('Điểm tuần = tổng 5 bài cao nhất · chốt thứ Năm 21:00 · bấm xem 🏆', 512, 215);
    // Bảng vàng (kỷ lục bài hot)
    grd = g.createLinearGradient(0, 256, 0, 512); grd.addColorStop(0, '#422006'); grd.addColorStop(1, '#1c1917');
    g.fillStyle = grd; g.fillRect(0, 256, 512, 256); g.strokeStyle = '#fbbf24'; g.lineWidth = 8; g.strokeRect(4, 260, 504, 248);
    g.fillStyle = '#fde68a'; f('', 38, 800); g.fillText('🏆 BẢNG VÀNG', 256, 310);
    const hot = (board.hot || []).filter((s) => s.rec).slice(0, 4); f('', 22, 600); g.textAlign = 'left';
    if (hot.length) hot.forEach((s, i) => { g.fillStyle = '#fef3c7'; g.fillText(cut(s.title, 24), 24, 352 + i * 38); g.textAlign = 'right'; g.fillStyle = '#fcd34d'; g.fillText(`${cut(String(s.rec.name), 9)} ${s.rec.score}`, 490, 352 + i * 38); g.textAlign = 'left'; });
    else { g.textAlign = 'center'; g.fillStyle = '#fef3c7'; g.fillText('Kỷ lục các bài hot hiện ở đây', 256, 390); }
    // biển cổng
    g.fillStyle = '#1c1028'; g.fillRect(512, 256, 512, 128); g.strokeStyle = '#facc15'; g.lineWidth = 6; g.strokeRect(515, 259, 506, 122);
    g.textAlign = 'center'; g.fillStyle = '#fde047'; f('', 58, 800); g.fillText('🎤 KARAOKE VIP', 768, 340);
    tex.needsUpdate = true; P.dirty();
  }
  drawText();

  // ---------- Hiệu ứng: sàn LED (InstancedMesh), nón đèn rọi, laser, khói ----------
  const add = (o) => { o.castShadow = o.receiveShadow = false; o.userData.dynamic = true; root.add(o); return o; };
  const NT = G.cols * G.rows, tiles = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(G.cell - 0.06, G.cell - 0.06).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false }), NT));
  const PAL = ['#7c3aed', '#db2777', '#0891b2', '#ca8a04'].map((c) => new THREE.Color(c)), col = new THREE.Color(), mtx = new THREE.Matrix4(), ox = fcx - ((G.cols - 1) * G.cell) / 2, oz = fcz - ((G.rows - 1) * G.cell) / 2;
  const cellXZ = (k) => [ox + (k % G.cols) * G.cell, oz + Math.floor(k / G.cols) * G.cell];
  for (let k = 0; k < NT; k++) { const [x, z] = cellXZ(k); tiles.setMatrixAt(k, mtx.makeTranslation(x, 0.03, z)); }
  function paintTiles(step, lit) { for (let k = 0; k < NT; k++) { const r = Math.floor(k / G.cols), c = k % G.cols; col.copy(PAL[(r + c + step) & 3]).multiplyScalar(lit.has(k) ? 1.15 : 0.32); tiles.setColorAt(k, col); } tiles.instanceColor.needsUpdate = true; }
  paintTiles(0, new Set());
  const additive = (o = {}) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, ...o });
  const coneH = 3.3, cones = add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.62, coneH, 14, 1, true), additive({ color: '#fde68a', opacity: 0.16, side: THREE.DoubleSide }), G.mics.length));
  const coneOn = G.mics.map(() => false);
  const setCone = (i, on) => { const m = G.mics[i]; coneOn[i] = on; cones.setMatrixAt(i, on ? mtx.makeTranslation(m.x, H + coneH / 2, m.z + 0.1) : mtx.makeScale(0, 0, 0)); cones.instanceMatrix.needsUpdate = true; };
  G.mics.forEach((_, i) => setCone(i, false));
  const laser = new THREE.Group(); laser.position.set(CH.x, CH.y - 0.1, CH.z); add(laser);
  { const parts = [], LC = ['#22d3ee', '#f472b6', '#a3e635', '#facc15', '#c084fc', '#38bdf8'];
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, L = 5.2, b = new THREE.BoxGeometry(0.025, 0.025, L).translate(0, 0, L / 2); b.rotateX(0.62); b.rotateY(a);
      const c = new THREE.Color(LC[k]), n = b.attributes.position.count, cc = new Float32Array(n * 3); for (let q = 0; q < n; q++) c.toArray(cc, q * 3); b.setAttribute('color', new THREE.BufferAttribute(cc, 3)); parts.push(b); }
    laser.add(new THREE.Mesh(mergeGeos(parts), additive({ vertexColors: true, opacity: 0.55 }))); }
  const smokeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const SN = 10, sPos = new Float32Array(SN * 3), smoke = add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sPos, 3)), new THREE.PointsMaterial({ map: smokeTex, size: 2.4, color: '#e9d5ff', transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true })));
  const sSeed = Array.from({ length: SN }, (_, k) => ({ x: S.x0 + 0.6 + ((k * 0.37) % 1) * (S.x1 - S.x0 - 1.2), z: S.z0 + 0.8 + ((k * 0.61) % 1) * 2.2, p: k * 0.7 }));
  laser.visible = smoke.visible = false;

  // Gộp đồ tĩnh (batch.js bỏ qua mesh có userData: chữ, sàn LED, nón, laser, khói giữ riêng).
  batchStatic(root); scene.add(root);

  // ---------- Vùng bấm: 4 mic, màn LED / Bảng vàng (mở 🏆 mục Karaoke) ----------
  const hitM = new THREE.MeshBasicMaterial({ visible: false }), hits = [];
  const hit = (w, h, d, x, y, z, title, action) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitM); o.position.set(x, y, z); o.userData.title = title; o.userData.action = action; scene.add(o); P.actionHits.push(o); hits.push(o); return o; };
  G.mics.forEach((m) => hit(0.8, 1.9, 0.9, m.x, H + 0.95, m.z + 0.2, () => `🎤 ${m.name}${micUser(m.i) ? ' · có người' : ' · bấm để hát'}`, () => onMic(m)));
  hit(LEDW, LEDH, 0.2, cx, ledY, ledZ + 0.05, '👑 Karaoke VIP · bấm xem 🏆 Xếp hạng', () => P.openRank('karaoke'));
  hit(0.2, 1.5, 3.0, W + 0.2, 1.6, F.z0 + 1.6, '🏆 Bảng vàng · bấm xem 🏆 Xếp hạng', () => P.openRank('karaoke'));

  // ---------- Trạng thái ----------
  const $ = (id) => document.getElementById(id), btnD = $('meDance'), btnS = $('meSing'), btnK = $('meKara');
  const frustum = new THREE.Frustum(), roomBox = new THREE.Box3(new THREE.Vector3(R.x0, 0, R.z0), new THREE.Vector3(R.x1, 4, R.z1)), vp = new THREE.Matrix4();
  const inRoom = (m) => { const p = m.ch.root.position; return G.inRoom(p.x, p.z); };
  const actOf = (m) => (m === me() ? m.act : m.remoteAct);
  let seen = false, active = false, eco = weak(), next = 0, step = 0, stepAt = 0, D = null, dLoad = null, UI = null, uiLoad = null, uiOpen = false, music = null;
  let dancing = null, micIdle = 0, micAsk = null, boardAt = -Infinity, actAt = 0, actTimer = 0;
  const notes = [], noteAt = new WeakMap(), wasDance = new WeakSet();
  // Người đang hát ở mic / đang cúi chào: m → { style, f (khung cuối được đặt dáng), yaw (xoay ra khán giả), t, next / m0 (khoảnh khắc), on, bow }.
  const sung = new Map(), SP = newPose(), MOM_S = MOMENT_BEATS * BEAT; let fr = 0;
  const stale = (st, m) => { if (st.f !== fr) dropSing(m); };
  const loadDance = () => (dLoad ||= import('./dance.js').then((m) => { D = m; return m; }).catch((e) => { dLoad = null; console.warn('[karaoke] dance', e); }));
  // 🎵 nhạc nhảy (danceMusic.js): nạp khi bấm 💃; khoá máy office-garden-dance-music ('off' = tắt), mặc định bật.
  let DM = null, dmLoad = null, dmLofi = null, dmWas = false, dmYield = false, dmOn = (() => { try { return localStorage.getItem(DM_KEY) !== 'off'; } catch { return true; } })();
  const loadDM = () => (dmLoad ||= import('./danceMusic.js').then((m) => { DM = m; chipKey = ''; syncMusic(); }).catch((e) => { dmLoad = null; console.warn('[karaoke] dance music', e); }));
  // Chỉ phát khi đang nhảy, không mở màn hát / không cầm mic (loa lọt mic làm sai điểm), 🎵 riêng + 🎵 chung bật. tab ẩn thì tắt. Phát thì giữ máy hát (lofi) tới khi tắt;
  // keep: trả id máy hát đang giữ thay vì bật lại (màn hát giữ tiếp). Máy hát / nhạc khác chen vào giữa chừng: nhường tới lần nhảy sau.
  function syncMusic(keep) {
    const want = !!(DM && dancing && !uiOpen && dmOn && DM.music.enabled && !document.hidden && me()?.act !== 'sing') && !dmYield, on = !!DM?.playing();
    if (want && dmWas && !on) { dmYield = true; dmWas = false; dmLofi = null; return null; }
    if (want) { if (!on) { if (dmLofi == null) dmLofi = P.music.pause() || ''; DM.start(); } dmWas = DM.playing(); return null; }
    dmWas = false; if (on) DM.stop();
    if (dancing && document.hidden && !uiOpen) return null; // tab ẩn giữa lúc nhảy: tắt nhạc nhảy nhưng vẫn giữ máy hát (không bật lại lofi ở tab ẩn)
    const id = dmLofi; dmLofi = null;
    if (keep) return id;
    if (id) P.music.resume(id);
    return null;
  }
  document.addEventListener('visibilitychange', () => { if (DM) syncMusic(); }); // tab ẩn: tắt nhạc nhảy, hiện lại: vào lại ở đầu ô kế
  const loadUI = () => (uiLoad ||= import('./ui.js').then((m) => { UI = m; return m; }).catch((e) => { uiLoad = null; throw e; }));

  // act relay: chỉ 'sing' / 'dance' / null; mỗi lần đổi đi kèm tin pos sẵn có, ≤ 1 tin / 2 s (đổi dồn dập thì gửi trạng thái cuối).
  function setAct(a) {
    const m = me(); if (!m) return;
    if (m.act && m.act !== 'sing' && m.act !== 'dance') return; // đang có act khác (đi theo, Aha, cờ…): không đè
    if ((m.act || null) === a) return;
    m.act = a; flush();
  }
  function flush() { clearTimeout(actTimer); const w = actAt + ACT_GAP - Date.now(); if (w > 0) { actTimer = setTimeout(flush, w); return; } actAt = Date.now(); P.sendPos(); }

  const micUser = (i) => { const m0 = G.mics[i]; return P.members().find((m) => !m.sitting && m.ch?.root && Math.hypot(m.ch.root.position.x - m0.x, m.ch.root.position.z - m0.z) < 0.45) || null; };
  function onMic(m) {
    const mm = me(); if (!mm) return;
    const u = micUser(m.i);
    if (u && u !== mm) { P.bubble('Mic có người rồi · ngồi sofa lounge / VIP rồi bấm 🎤 Hát nhé'); return; }
    if (P.busy() && !uiOpen) { P.bubble('Đang bận, xong việc đang làm đã'); return; }
    if (u === mm) { openUI(m.name); return; }
    stopDance(); if (mm.sitting) P.standUp(mm);
    mm.autoTarget = { x: m.x, z: m.z, rot: 0, tag: 'kara', open: () => openUI(m.name) };
    P.focusOn(new THREE.Vector3((S.x0 + S.x1) / 2, 0, S.z1 + 1), Math.max(camera.zoom, 1.6), true);
  }
  async function openUI(where) {
    if (uiOpen || !me()) return;
    uiOpen = true; const kept = stopDance(true); // nhạc nhảy tắt TRƯỚC khi mở mic; máy hát nó đang giữ chuyển cho màn hát giữ tiếp
    let ui; try { ui = await loadUI(); } catch (e) { uiOpen = false; if (kept) P.music.resume(kept); P.bubble('Không mở được karaoke, thử lại nhé'); return; }
    music = P.music.pause() || kept || null; P.lockWalk(true);
    ui.openKaraoke({ where, session: P.session, me: me().def?.name, onSing: (on) => setAct(on ? 'sing' : null), openRank: P.openRank, onSaved: () => { boardAt = -Infinity; },
      onClose: () => { uiOpen = false; P.lockWalk(false); setAct(null); P.music.resume(music); music = null; micIdle = 0; } });
  }
  if (btnS) btnS.onclick = () => openUI('Sofa');
  if (btnK) btnK.onclick = () => { const mm = me(); if (!mm || P.busy()) return; stopDance(); if (mm.sitting) P.standUp(mm); mm.autoTarget = { x: W + 1.2, z: am, rot: Math.PI / 2, tag: 'kara' }; P.focusOn(new THREE.Vector3(cx, 0, cz), Math.max(camera.zoom, 1.2), true); };

  // ---------- 💃 Nhảy ----------
  let chip = null, pan = null;
  function cellFree(k) { const [x, z] = cellXZ(k); return !P.members().some((m) => m !== me() && Math.hypot(m.ch.root.position.x - x, m.ch.root.position.z - z) < 0.45); }
  function startWalkDance() {
    const mm = me(); if (!mm || uiOpen) return;
    if (P.busy()) { P.bubble('Đang bận, xong việc đang làm đã'); return; }
    loadDance(); loadDM();
    const p = mm.ch.root.position; let best = -1, bd = Infinity;
    for (let k = 0; k < NT; k++) { if (!cellFree(k)) continue; const [x, z] = cellXZ(k), d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; best = k; } }
    if (best < 0) { P.bubble('Sàn nhảy kín chỗ rồi'); return; }
    const [x, z] = cellXZ(best);
    if (mm.sitting) P.standUp(mm);
    mm.autoTarget = { x, z, rot: 0, tag: 'kara-dance', open: () => { dancing = { x, z }; setAct('dance'); showChip(); } };
  }
  function stopDance(keep) { if (!dancing) return null; dancing = null; dmYield = false; const id = syncMusic(keep); setAct(null); chip?.remove(); pan?.remove(); chip = pan = null; btnD?.classList.remove('on'); return id; }
  if (btnD) btnD.onclick = () => (dancing ? stopDance() : startWalkDance());
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && dancing) stopDance(); });
  function showChip() {
    btnD?.classList.add('on');
    chip = document.createElement('div'); chip.className = 'kd-chip'; chip.innerHTML = '<span class="a"></span><button class="m"></button><button class="x" title="Dừng nhảy">✕ Dừng (Esc)</button>'; chip.querySelector('.x').onclick = () => stopDance();
    chip.querySelector('.m').onclick = () => {
      const on = dmOn && (!DM || DM.music.enabled); dmOn = !on; dmYield = false;
      try { localStorage.setItem(DM_KEY, dmOn ? 'on' : 'off'); } catch { /* chế độ riêng tư */ }
      if (dmOn && DM && !DM.music.enabled) DM.music.toggle(); // bật 🎵 nhảy khi 🎵 chung đang tắt: bật lại 🎵 chung (như 🎄 Nhạc Noel)
      chipKey = ''; syncMusic(); paintChip();
    };
    document.body.appendChild(chip);
    pan = document.createElement('div'); pan.className = 'kd-pan'; pan.innerHTML = '<div class="t">🔀 Nhảy ngẫu nhiên · 6 điệu luân phiên</div><div class="c"></div><div class="n"></div><div class="h">Bấm W A S D / bấm chỗ khác để đi là tự dừng</div>'; document.body.appendChild(pan);
    paintChip(); syncMusic();
  }
  let chipKey = '';
  function paintChip() {
    if (!chip || !D) return;
    const s = D.slotAt(Date.now()), d = D.DANCES[s.d], n = D.DANCES[s.next], mates = P.members().filter((m) => m !== me() && actOf(m) === 'dance' && inRoom(m)).length;
    const mOn = dmOn && (!DM || DM.music.enabled), key = `${s.slot}|${mates}|${mOn}|${!!DM}`; if (key === chipKey) return; chipKey = key;
    chip.querySelector('.a').textContent = `💃 Đang nhảy ${d.icon} ${d.name}${DM ? ` · 🎵 ${DM.SONGS[s.d].name}` : ''}${mates ? ` · cùng ${mates} người` : ''}`;
    const mb = chip.querySelector('.m'); mb.textContent = mOn ? '🎵' : '🔇'; mb.title = mOn ? 'Tắt nhạc nhảy (nhớ trên máy này)' : 'Bật nhạc nhảy';
    const c = pan.querySelector('.c'); c.replaceChildren(...D.DANCES.map((x, i) => { const e = document.createElement('span'); e.textContent = `${x.icon} ${x.short}`; if (i === s.d) e.className = 'on'; return e; }));
    pan.querySelector('.n').textContent = `Tiếp theo: ${n.icon} ${n.name} (ngẫu nhiên, không lặp điệu vừa nhảy)`;
  }

  // ---------- Đứng mic lâu mà không hát: mời xuống (không bao giờ mời khi đang hát) ----------
  function askLeave(mic) {
    micAsk = document.createElement('div'); micAsk.className = 'kd-toast';
    micAsk.innerHTML = '<span>Bạn đứng mic lâu rồi, nhường mic cho người khác nhé</span><button>Ở lại</button>';
    const until = setTimeout(() => { micAsk?.remove(); micAsk = null; const mm = me(); if (mm && !uiOpen) mm.autoTarget = { x: mic.x, z: F.z0 - 0.3, rot: 0, tag: 'kara' }; micIdle = 0; }, MIC_ASK * 1000);
    micAsk.querySelector('button').onclick = () => { clearTimeout(until); micAsk.remove(); micAsk = null; micIdle = 0; };
    document.body.appendChild(micAsk);
  }

  // ---------- Nốt nhạc trên đầu người đang hát (người ngoài chỉ thấy nốt, không tên bài / điểm) ----------
  const NOTE_C = ['#f472b6', '#facc15', '#22d3ee', '#a78bfa'], NOTE_S = ['♪', '♫', '♬', '♩'];
  function spawnNote(m, t) {
    if (notes.length > 24) return;
    const w = document.createElement('div'), sp = document.createElement('span'); sp.className = 'note'; sp.style.setProperty('--c', NOTE_C[(Math.random() * 4) | 0]); sp.textContent = NOTE_S[(Math.random() * 4) | 0]; w.appendChild(sp);
    const o = new CSS2DObject(w); o.position.set((Math.random() - 0.5) * 0.6, 2.0, (Math.random() - 0.5) * 0.3); m.ch.root.add(o); notes.push({ o, m, until: t + 3 }); P.dirty();
  }

  function check(t) {
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(vp);
    seen = frustum.intersectsBox(roomBox);
    const ms = P.members(), mm = me();
    active = ms.some((m) => m.ch?.root && inRoom(m));
    for (let i = 0; i < G.mics.length; i++) { const on = active && !!micUser(i); if (on !== coneOn[i]) setCone(i, on); }
    const fx = seen && active; laser.visible = smoke.visible = fx && !eco;
    if (active && ms.some((m) => actOf(m) === 'dance' && inRoom(m))) loadDance();
    // nốt nhạc cho người đang hát (trong tầm camera)
    for (const m of ms) if (actOf(m) === 'sing' && m.ch?.root && frustum.containsPoint(m.ch.root.position) && (noteAt.get(m) || 0) <= t) { noteAt.set(m, t + NOTE_EVERY * (0.7 + Math.random() * 0.6)); spawnNote(m, t); }
    // bảng chữ: đọc lại ≤ 1 lần / 5 phút khi đang thấy phòng
    if (seen && Date.now() - boardAt > BOARD_MS) { boardAt = Date.now(); loadBoards(); }
    if (!mm) return;
    const here = inRoom(mm);
    if (btnD) { btnD.hidden = !(here && !uiOpen && !mm.sitting) && !dancing; }
    if (btnS) btnS.hidden = !(mm.sitting?.kara && !uiOpen);
    if (uiOpen && !here && !mm.sitting?.kara) UI?.closeKaraoke?.();
    if (dancing) {
      const p = mm.ch.root.position;
      if (P.keys.size || mm.sitting || uiOpen || (mm.autoTarget && mm.autoTarget.tag !== 'kara-dance') || Math.hypot(p.x - dancing.x, p.z - dancing.z) > 0.6) stopDance(); else paintChip();
    }
    if (DM) syncMusic();
    // đứng ở mic mà không mở màn karaoke quá 3 phút → mời xuống sau 30 s
    const atMic = !mm.sitting && G.mics.find((m) => Math.hypot(mm.ch.root.position.x - m.x, mm.ch.root.position.z - m.z) < 0.45);
    if (atMic && !uiOpen && !micAsk) { micIdle += 0.25; if (micIdle > MIC_IDLE) askLeave(atMic); } else if (!atMic) { micIdle = 0; if (micAsk) { micAsk.remove(); micAsk = null; } }
  }
  async function loadBoards() {
    const s = P.session; if (!s?.client && !s?.local) return;
    try {
      const st = (await import('../pet/store.js')).sharedStore(s); if (!st?.on) return;
      const [w, h] = await Promise.all([st.call('GET', '/karaoke/top?range=week').catch(() => null), st.call('GET', '/karaoke/hot').catch(() => null)]);
      const top = w?.top?.slice(0, 3) || null, hot = h?.items?.slice(0, 4) || null;
      if (JSON.stringify([top, hot]) === JSON.stringify([board.top, board.hot])) return; // chỉ vẽ lại khi dữ liệu đổi
      board = { top, hot }; drawText();
    } catch { /* Worker cũ / mất mạng: giữ chữ cũ */ }
  }

  return {
    tick(t, dt) {
      if (t >= next) { next = t + 0.25; check(t); }
      for (let i = notes.length - 1; i >= 0; i--) if (t > notes[i].until) { const n = notes[i]; n.m.ch.root.remove(n.o); n.o.element.remove(); notes.splice(i, 1); }
      if (sung.size) sung.forEach(stale); fr++; // pose() chạy trước tick mỗi khung: ai khung này không được đặt dáng hát (đang đi, ra khỏi phòng, ngồi, nhảy) thì trả hông / háng
      if (!(seen && active)) return;
      const frozen = P.relayHigh();
      if (!frozen && t - stepAt > 0.5) { // sàn LED đổi màu chậm, sáng rực dưới chân người đang nhảy
        stepAt = t; step++;
        const lit = new Set(); for (const m of P.members()) if (actOf(m) === 'dance' && inRoom(m)) { const p = m.ch.root.position, c = Math.round((p.x - ox) / G.cell), r = Math.round((p.z - oz) / G.cell); if (c >= 0 && c < G.cols && r >= 0 && r < G.rows) lit.add(r * G.cols + c); }
        paintTiles(step, lit);
      }
      if (laser.visible && !frozen) laser.rotation.y += dt * 0.35;
      if (smoke.visible) { for (let k = 0; k < SN; k++) { const s = sSeed[k], u = ((t * 0.12 + s.p) % 1); sPos[k * 3] = s.x + Math.sin(t * 0.3 + s.p) * 0.3; sPos[k * 3 + 1] = H + 0.3 + u * 1.6; sPos[k * 3 + 2] = s.z; } smoke.geometry.attributes.position.needsUpdate = true; smoke.material.opacity = 0.12; }
    },
    // Tư thế trong phòng (gọi sau animateCharacter, chỉ khi không đang đi): 💃 nhảy (dance.js), 🎤 cầm mic, ngồi sofa vẫy tay theo nhịp chậm.
    pose(m, t) {
      const c = m.ch, p = c.root.position;
      if (!G.inRoom(p.x, p.z)) { if (wasDance.has(m)) reset(m); return; }
      const a = actOf(m);
      if (a === 'dance' && !m.sitting) { sung.delete(m); if (D) { D.dancePose(c, Date.now()); wasDance.add(m); } return; }
      if (wasDance.has(m)) reset(m);
      const st = sung.get(m);
      if ((a === 'sing' || st) && !m.sitting && singer(m, t, a === 'sing', st)) return; // đứng hát: nhún / lắc theo phong cách, khoảnh khắc, cúi chào khi hết bài
      if (a === 'sing') { c.armR.sh.rotation.set(-1.25, 0, 0.42); c.armR.el.rotation.x = -1.95; return; } // ngồi sofa hát: tay phải cầm mic sát miệng
      if (m.sitting?.kara && active) { const w = Math.sin(t * 2.2 + c.phase); c.armR.sh.rotation.set(-2.6 + w * 0.25, 0, -0.25 + w * 0.2); c.armR.el.rotation.x = -0.25; } // vẫy tay (que sáng) theo nhịp chậm, chỉ hiệu ứng ở máy người xem
    },
    get singing() { return uiOpen; },
  };
  function reset(m) { wasDance.delete(m); const c = m.ch; c.pelvis.rotation.set(0, 0, 0); c.pelvis.position.x = 0; c.legL.hip.rotation.z = c.legR.hip.rotation.z = 0; }
  function dropSing(m) { sung.delete(m); const c = m.ch; if (!c) return; c.pelvis.rotation.set(0, 0, 0); c.pelvis.position.x = 0; c.legL.hip.rotation.z = c.legR.hip.rotation.z = 0; }
  // Đứng hát. on = đang có act 'sing'. Trả false khi không còn gì để diễn (để pose làm tiếp nhánh khác).
  // Hết bài (cờ vừa tắt) mà vẫn đứng ở mic: cúi chào BOW_S; đi bộ (pose không được gọi ⇒ tick trả hông) hoặc rời mic thì huỷ.
  function singer(m, t, on, st) {
    const c = m.ch, p = c.root.position;
    let atMic = false; for (const q of G.mics) if (Math.hypot(p.x - q.x, p.z - q.z) < 0.45) { atMic = true; break; }
    if (!st) { if (!on) return false; st = { style: styleOf(m.def?.name), f: fr, yaw: 0, t, next: t + 3 + Math.random() * 4, m0: -Infinity, on: true, bow: -1 }; sung.set(m, st); }
    const dt = Math.min(0.1, Math.max(0, t - st.t)); st.t = t;
    if (on) { st.on = true; st.bow = -1; } else if (st.on) { st.on = false; if (!atMic) { dropSing(m); return false; } st.bow = t; }
    else if (!atMic || t - st.bow > BOW_S) { dropSing(m); return false; }
    st.f = fr;
    if (on && t >= st.next) { st.m0 = t; st.next = t + MOM_S + 7 + Math.random() * 3; } // khoảnh khắc mỗi 7–10 s, ngẫu nhiên tại máy
    let d = atMic ? Math.atan2(fcx - p.x, fcz - p.z) - c.root.rotation.y : 0; d = Math.atan2(Math.sin(d), Math.cos(d)); // ở mic: quay mặt ra sàn nhảy / sofa
    st.yaw += (d - st.yaw) * Math.min(1, dt / 0.1); // ≈ 0,3 s
    if (!seen) return true; // không thấy phòng: khỏi tính dáng
    const mu = (t - st.m0) / MOM_S;
    singPose(SP, st.style, (t + c.phase) / BEAT, mu <= 1 ? mu : -1, st.bow >= 0 ? (t - st.bow) / BOW_S : -1);
    c.armL.sh.rotation.set(SP.Ls0, 0, SP.Ls1); c.armL.el.rotation.x = SP.Le; c.armR.sh.rotation.set(SP.Rs0, 0, SP.Rs1); c.armR.el.rotation.x = SP.Re;
    c.legL.hip.rotation.set(SP.Lh0, 0, SP.Lh1); c.legL.knee.rotation.x = SP.Lk; c.legR.hip.rotation.set(SP.Rh0, 0, SP.Rh1); c.legR.knee.rotation.x = SP.Rk;
    c.spine.rotation.set(SP.sp0, SP.sp1, SP.sp2); c.head.rotation.set(SP.hd0, SP.hd1, SP.hd2);
    c.pelvis.position.x = SP.px; c.pelvis.position.y = c.H + SP.py; c.pelvis.rotation.set(0, SP.ry + st.yaw, 0);
    return true;
  }
}

function mergeGeos(list) {
  // Gộp vài BufferGeometry cùng thuộc tính (không kéo thêm BufferGeometryUtils vào chunk này).
  const attrs = Object.keys(list[0].attributes), out = new THREE.BufferGeometry();
  const ni = list.map((g) => g.toNonIndexed());
  for (const a of attrs) { const sz = ni[0].attributes[a].itemSize, arr = new Float32Array(ni.reduce((s, g) => s + g.attributes[a].count * sz, 0)); let o = 0; for (const g of ni) { arr.set(g.attributes[a].array, o); o += g.attributes[a].array.length; } out.setAttribute(a, new THREE.BufferAttribute(arr, sz)); }
  out.computeBoundingSphere(); return out;
}
