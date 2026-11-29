// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Bàn chơi 3D trên đảo am (brief dev): mặt bàn vẽ bàn cờ bằng khối mảnh / mặt phẳng gộp màu vào `parts` của cảnh đền
// (+0 draw call), quân trang trí đứng yên; 2 chỗ chơi (trái / phải màn hình) + 1 chỗ xem; nhãn nổi CSS2D; Space (≤ 2,2 m) ngồi vào chỗ chơi trống
// gần nhất rồi mở màn chơi (play.js, chunk lười). Nằm trong chunk cảnh đền (nhỏ); luật / máy / vẽ màn chơi ở chunk riêng.
// ĐIỂM VÀO ĐỘC LẬP: mountBoard(opts) nhận vị trí / đảo / id trò; decorAm (src/den/index.js) gọi tại chỗ góc trà Lo.tea (spots.js amLayout).
// Khung bàn + 3 chỗ ngồi trùng teaSeats(T, ...DIMS[trò]) của spots.js (check-co kiểm).
export const GAME = { hh: 'vua', vv: 'caro' }; // bàn chính ở góc trà Lo.tea; Am Bình An (ba): góc Thầy xem; Am Công Việc (cv): bảng "Lô tô – sắp mở"
export const GAME2 = { hh: 'tuong' }; // bàn thứ hai cùng đảo (spots.js ben2): "move game cờ tướng qua chung với đảo cờ vua" (luật / Elo / relay `co:tuong` giữ nguyên)
export const KINDS = ['vua', 'tuong', 'caro'], ISLAND = { vua: 'hh', tuong: 'hh', caro: 'vv' }; // trò → đảo am
export const LABEL = { vua: '♟ Cờ vua', tuong: '🀄 Cờ tướng', caro: '❌ Caro 5' };
export const SUB = { vua: 'bàn gỗ cạnh giá sách · nhìn từ trên xuống, quân của bạn ở dưới', tuong: 'bàn cờ đá cạnh Am Học Hành · nhìn từ trên xuống', caro: 'bàn gỗ cạnh cây đào · 25 × 25, ai đủ 5 ô liền trước là thắng · chặn 2 đầu' };
export const DIMS = { vua: [0.95, 0.95], tuong: [0.95, 0.95], caro: [0.95, 0.95] }; // rộng / sâu mặt bàn (u / v), khớp teaSeats
export const NEAR = 3; // m: tới gần bàn chừng này thì Space vào chơi (2,2 m khó trúng; bảng lịch cách góc trà ≥ 4,5 m, Space bàn cờ được xét trước)
export const SEE = 15; // m: nhãn bàn hiện khi cách bàn chừng này (kể cả đứng trên đảo chính nhìn sang, UX)
// 3 chỗ ngồi [x, z, chỗ xem?] quanh bàn xoay rot: 2 chỗ chơi đối diện (u = 0, v = ±) + 1 chỗ xem sau bàn (u −); trùng teaSeats của spots.js
export function seatSpots(x, z, rot, kind) { const [tw, td] = DIMS[kind], c = Math.cos(rot), s = Math.sin(rot); return [[0, -td / 2 - 0.42], [0, td / 2 + 0.42], [-tw / 2 - 0.5, 0]].map(([u, v]) => [x + c * u - s * v, z + s * u + c * v, !!u]); }

// Dựng hình bàn: gọi put(geometry, màu, x, y, z, ry) / lit(…) của cảnh (gộp vào lưới chung). Trả L(u, v) → [x, z] (khung bàn) và danh sách chỗ ngồi.
export function buildTable(THREE, { put, lit }, x, y, z, rot, color, kind) {
  const c = Math.cos(rot), s = Math.sin(rot), L = (u, v) => [x + c * u - s * v, z + s * u + c * v];
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n), flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const [tw, td] = DIMS[kind], ty = y + 0.37, stone = kind === 'tuong';
  const top = (u, v, w, d, hex, h = 0.004) => { const [px, pz] = L(u, v); put(flat(w, d), hex, px, ty + h, pz, -rot); }; // mặt phẳng mỏng trên mặt bàn (2 tam giác)
  const piece = (u, v, hex, h = 0.05, r = 0.032, n = 5) => { const [px, pz] = L(u, v); put(cyl(r * 0.85, r, h, n), hex, px, ty + h / 2, pz); };
  put(flat(2.4, 1.9), '#d9c48f', x, y + 0.012, z, -rot); // chiếu cói
  put(box(tw, 0.08, td), stone ? '#9ca3af' : '#5b3a1e', x, y + 0.33, z, -rot);
  for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [px, pz] = L(u * (tw / 2 - 0.08), v * (td / 2 - 0.08)); put(box(0.08, 0.29, 0.08), stone ? '#78716c' : '#3f2a16', px, y + 0.145, pz, -rot); }
  if (kind === 'vua') { // 8 × 8: nền ô tối + 32 ô sáng, 2 hàng quân mỗi bên
    top(0, 0, 0.84, 0.84, '#7c4a21', 0.002); top(0, 0, 0.8, 0.8, '#a9744a', 0.003);
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) if ((f + r) % 2) top(-0.35 + f * 0.1, -0.35 + r * 0.1, 0.1, 0.1, '#f6e3c1', 0.005);
    for (let f = 0; f < 8; f++) for (const [r, hex] of [[0, '#fafaf9'], [1, '#fafaf9'], [6, '#1c1917'], [7, '#1c1917']]) piece(-0.35 + f * 0.1, -0.35 + r * 0.1, hex, r % 7 ? 0.045 : 0.075, 0.03, 4);
  }
  if (kind === 'tuong') { // 9 × 10 đường kẻ, sông giữa, 13 quân tròn
    top(0, 0, 0.86, 0.9, '#e9c48a', 0.003);
    for (let i = 0; i < 9; i++) top(-0.36 + i * 0.09, 0, 0.008, 0.81, '#5b3a1e', 0.005);
    for (let j = 0; j < 10; j++) top(0, -0.405 + j * 0.09, 0.72, 0.008, '#5b3a1e', 0.005);
    top(0, 0, 0.716, 0.082, '#e9c48a', 0.006); // sông
    for (const [i, j, hex] of [[0, 0, '#b91c1c'], [2, 0, '#b91c1c'], [4, 0, '#b91c1c'], [6, 0, '#b91c1c'], [8, 0, '#b91c1c'], [4, 2, '#b91c1c'], [1, 2, '#b91c1c'], [0, 9, '#1c1917'], [4, 9, '#1c1917'], [8, 9, '#1c1917'], [2, 7, '#1c1917'], [6, 7, '#1c1917'], [3, 6, '#1c1917']]) {
      const [px, pz] = L(-0.36 + i * 0.09, -0.405 + j * 0.09); put(cyl(0.038, 0.038, 0.025, 7), '#f3d9a6', px, ty + 0.0125, pz); put(flat(0.03, 0.03), hex, px, ty + 0.026, pz, -rot + 0.785); }
  }
  if (kind === 'caro') { // giấy ô li hồng + vài quân X / O
    top(0, 0, 0.86, 0.86, '#fffaf3', 0.003);
    for (let i = 0; i <= 10; i++) { top(-0.4 + i * 0.08, 0, 0.006, 0.8, '#f9a8d4', 0.005); top(0, -0.4 + i * 0.08, 0.8, 0.006, '#f9a8d4', 0.005); }
    for (const [i, j, xx] of [[4, 5, 1], [5, 4, 1], [6, 3, 1], [5, 5, 0], [4, 4, 0], [6, 5, 0]]) { const [px, pz] = L(-0.36 + i * 0.08, -0.36 + j * 0.08); if (xx) for (const a of [0.785, -0.785]) put(flat(0.06, 0.012), '#dc2626', px, ty + 0.007, pz, -rot + a); else put(new THREE.RingGeometry(0.014, 0.024, 8).rotateX(-Math.PI / 2), '#2563eb', px, ty + 0.007, pz); }
  }
  { const [px, pz] = L(0.95, -0.55); put(cyl(0.2, 0.2, 0.04, 8), '#a16207', px, y + 0.2, pz); put(cyl(0.05, 0.05, 0.18, 5), '#3f2a16', px, y + 0.09, pz); // khay trà nhỏ: ấm tử sa + 3 chén
    put(new THREE.SphereGeometry(0.08, 6, 4), '#7c2d12', px, y + 0.29, pz); for (let k = 0; k < 3; k++) put(cyl(0.025, 0.02, 0.035, 5), '#f5f5f4', px + Math.cos(k * 2.1) * 0.14, y + 0.24, pz + Math.sin(k * 2.1) * 0.14); }
  const seats = [];
  for (const [px, pz, watch] of seatSpots(x, z, rot, kind)) { // 2 chỗ chơi đối diện + 1 chỗ xem (sau bàn)
    if (stone) put(cyl(0.22, 0.26, 0.38, 7), '#a8a29e', px, y + 0.19, pz); else put(cyl(0.3, 0.32, 0.12, 7), color, px, y + 0.06, pz);
    seats.push({ x: px, z: pz, y, rot: Math.atan2(x - px, z - pz), h: stone ? 0.4 : 0.18, name: watch ? 'chỗ xem cờ' : 'chỗ chơi cờ', co: kind, watch });
  }
  { const [ux, uz] = L(-tw / 2 - 0.5, 0.75); lit(new THREE.SphereGeometry(0.16, 6, 4), '#fde68a', ux, y + 0.18, uz); } // đèn giấy đặt đất
  return { L, seats };
}

// o: { THREE, put, lit, root, seats, seatHits, nav, actionHits, CSS2DObject, x, y, z, rot, am: { c, t }, game, onIsland(p), pos(), sit(seat | null), seatTaken(seat),
//      name(), lockWalk(on), busy(), walkTo(x, z, rot, open), injectCss, seatWho(seat) (tên người khác đang ngồi chỗ đó, từ cờ ngồi: 0 tin), session(), relay(),
// lobby (caro: mở Sảnh Caro nhiều bàn thay vì ngồi ghế, -s) }
const boards = []; // mọi bàn đã dựng: hai bàn cùng đảo (Am Học Hành) thì Space / gợi ý chỉ thuộc bàn gần nhất
export function mountBoard(o) {
  const { THREE, x, y, z, game } = o, rot = o.rot ?? -3 * Math.PI / 4;
  const { seats } = buildTable(THREE, o, x, y, z, rot, o.am.c, game);
  const hitM = new THREE.MeshBasicMaterial({ visible: false });
  for (const seat of seats) { o.seats.push(seat); const hit = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.7), hitM); hit.position.set(seat.x, y + 0.25, seat.z); hit.userData.seat = seat; o.root.add(hit); o.seatHits.push(hit); }
  o.nav?.blockCircle(x, z, 0.62);
  const tagEl = document.createElement('div'); tagEl.className = 'den-tag co-tbl'; tagEl.style.setProperty('--c', o.am.c);
  const tag = new o.CSS2DObject(tagEl); tag.position.set(x, y + 1.15, z); tag.visible = false; o.root.add(tag);
  let open = null, opening = false;
  const dist = () => { const p = o.pos(); return p ? Math.hypot(p.x - x, p.z - z) : 99; };
  const near = () => { const p = o.pos(), d = dist(); return !!p && d <= NEAR && Math.abs(p.y - y) < 1.2 && boards.every((b) => b.dist === dist || b.dist() >= d); };
  const play = seats.filter((s) => !s.watch), watchSeat = seats.find((s) => s.watch), who = (s) => o.seatWho?.(s) || null;
  const playFull = () => play.every((s) => o.seatTaken(s)), full = () => playFull() && o.seatTaken(watchSeat);
  let top1 = null; // 👑 top 1 bảng người của trò này (play.js báo sau lần đọc co:top đầu tiên), hiện trên nhãn bàn trống
  async function enter() {
    if (open || opening || o.busy()) return;
    if (o.lobby) return o.lobby(); // caro: Space / bấm bàn mở Sảnh Caro (lớp phủ, không ngồi ghế)
    const free = play.filter((s) => !o.seatTaken(s)), p = o.pos();
    const watch = !free.length; // hai chỗ chơi có người: vào ghế xem (chỉ xem)
    if (watch && o.seatTaken(watchSeat)) return;
    free.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const mine = watch ? watchSeat : free[0], other = play.find((s) => s !== mine);
    opening = true;
    try {
      o.sit(mine);
      const { openPlay } = await import('./play.js');
      open = await openPlay({ game, am: o.am, sub: SUB[game], name: o.name(), lockWalk: o.lockWalk, onClose: () => { open = null; o.sit(null); },
        session: o.session?.() || null, relay: o.relay?.() || null, watch, oppAt: () => (watch ? null : who(other)), watcherAt: () => (watch ? null : who(watchSeat)), players: () => play.map(who), onTop: (t) => { top1 = t; shownTxt = ''; } });
    } catch (e) { console.warn('[co]', e); o.sit(null); } finally { opening = false; }
  }
  const go = () => { if (o.busy()) return; if (near() || o.lobby) enter(); else { const s = play.find((q) => !o.seatTaken(q)) || (o.seatTaken(watchSeat) ? null : watchSeat); if (s) o.walkTo(s.x, s.z, s.rot, enter); } };
  const hit = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 1.2), hitM); hit.position.set(x, y + 0.4, z); hit.userData.action = go; hit.userData.title = `${LABEL[game]}: chơi với máy hoặc với người`; o.root.add(hit); o.actionHits.push(hit);
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key !== ' ' || open || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (near() && !o.busy()) { e.preventDefault(); enter(); }
  });
  let shownTxt = '', waitN = 0, waitAt = 0;
  boards.push({ dist });
  return {
    game, seats, enter, near, get open() { return open; },
    go, full,
    hint: () => (!open && near() ? (o.lobby ? `Space: mở Sảnh Caro ❌⭕${waitN ? ` · ${waitN} bàn chờ người` : ''}` : full() ? `${LABEL[game]}: bàn đang có người chơi` : playFull() ? `Space: xem ván ${play.map(who).filter(Boolean).join(' ⚔ ')} 👀` : `Space: chơi ${LABEL[game].replace(/^\S+ /, '')} ♟`) : null),
    update() { // nhãn: hiện khi cách bàn ≤ SEE m (đứng đảo chính vẫn thấy) hoặc đang trên đảo này; giữ chữ cũ nếu không đổi (không ghi DOM mỗi khung)
      const p = o.pos(), on = !!p && (o.onIsland(p) || dist() <= SEE);
      if (tag.visible !== on) tag.visible = on;
      if (!on) return;
      const ps = play.map(who).filter(Boolean), g0 = LABEL[game].split(' ')[0];
      if (o.lobby) { const t = Date.now(); if (t - waitAt > 1000) { waitAt = t; waitN = 0; for (const [, q] of o.relay?.()?.people || []) if (q?.act === 'caro:wait') waitN++; } } // số bàn chờ: đọc relay.people ≤ 1 lần / s, 0 tin
      const txt = o.lobby ? `${LABEL[game]} · Sảnh Caro${waitN ? ` · ${waitN} bàn chờ người` : ''} · Space${top1 ? ` · 👑 ${top1.name} ${top1.elo}` : ''}` : open ? `${g0} ${o.name() || 'Bạn'} đang chơi` : playFull() ? `⚔ ${ps.join(' · ')}${o.seatTaken(watchSeat) ? '' : ' · 👀 Space để xem'}` : ps.length ? `${LABEL[game]} · ${ps[0]} đang chờ đối thủ · Space` : `${LABEL[game]} · Space${top1 ? ` · 👑 ${top1.name} ${top1.elo}` : ''}`;
      if (txt !== shownTxt) { shownTxt = txt; tagEl.textContent = txt; }
    },
  };
}
