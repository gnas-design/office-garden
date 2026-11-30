// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Boss chung ("Boss tuần") ở góc dưới khu Yoga (thiết kế gym, đã duyệt mockup 69–71 ngày 02/11; 06/11: thứ Ba + thứ Sáu cả ngày, máu 9000). Chunk lười: lõi gym (index.js) import lúc dựng gym.
// Cảnh: khung thép 2 cột + bao Boss to ~1,6 bao thường (đỏ sẫm, sừng vàng, mặt cau có / ngủ / gục), bảng máu nổi trên khung, bảng "Góp sức nhiều nhất" cạnh bao,
// 2 chỗ đứng đấm (seat pose 'box', cờ boss) hai bên bao. Ngoài thứ Ba / thứ Sáu (giờ VN) Boss ngủ 💤 (hoặc nằm gục nếu đợt đó đã bị hạ), bấm không vào được.
// Đánh: ngồi chỗ đứng → hộp ▶ "Nhảy đánh Boss" → trạm NHẢY AUDITION bộ của bơi (st/bossDance.js + engines/danceBoss.js bọc engines/seq.js
// HOÀN HẢO 8 cú, TỐT 5, MISS 0, FINISH 16 / 8, combo ≥ 5 +1), bao nhiêu lượt cũng được. (Trước 13/11: boxing v5; 3 bao thường vẫn boxing.)
// Hết lượt (kể cả Esc giữa chừng) gửi MỘT lần gym:bossHit { n, runId } (lỗi mạng thì gửi lại cùng runId: máy chủ không trừ lần hai).
// Đọc: gym:bossGet khi đang ở trong gym: ngày Boss (T3 / T6) một lần lúc vào rồi cache 5 phút, không subscribe; ngày khác một lần / lần tải trang (biết đợt trước gục chưa);
// Boss gục thì giữ tới khi đợt sau xuất hiện, thôi đọc.
// Chip "−23 · Lan" khi lần đọc sau thấy người khác góp thêm; Boss gục: bao đứt móc rơi + thông báo "Cú chốt: …" (1 lần / đợt / máy); danh hiệu 👑 ⚡ 🥊 trên đầu
// do máy chủ tính (bossView.list[].t). Tên người chỉ vẽ bằng textContent / canvas, không innerHTML. Relay: 0 tin mới (Boss lắc theo act box:* / boss:fin có sẵn trong tin pos;
// người khác đang nhảy (act boss:dance) thì nhảy theo đồng hồ chung như flash mob karaoke: remotePose). Phản ứng trúng đòn của lượt mình: sự kiện cục bộ 'gym-boss-fx'.
// Local (npm start, không Convex): máy chủ giả bằng chính luật convex/lib/gymcore.js, lưu localStorage (các tab ?as=A / ?as=B thấy nhau qua sự kiện storage).
import * as THREE from 'three';
import { getSession } from '../api.js';
import * as S from './state.js';
import { BOSS_DANCE_Q, bossHitN } from './bossDanceQ.js';
import { bossAwake, bossApply, bossView, bossKey, bossKoOf, bossMaxFor, bossNextText, bossSchedText, isBossV2, BOSS_V2_NOTE, dow, vnDay, BOSS_MAX, BOSS_TITLES } from '../../convex/lib/gymcore.js';

const DAY = 86400e3, VN = 7 * 3600e3, TTL = 300_000, DOW = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];
const fmt = (n) => (n == null ? '…' : Number(n).toLocaleString('vi-VN')); // 9.000
const CSS = `.bsh{width:min(560px,86vw);background:#1e293bf2;border:2px solid #475569;border-radius:16px;padding:10px 14px 8px;font:800 14px Inter,system-ui,sans-serif;color:#e2e8f0;box-sizing:border-box}
.bsh .bsr{display:flex;align-items:center;gap:10px}.bsh .bsb{flex:1;height:16px;border-radius:9px;background:#334155;border:2px solid #fecaca;position:relative;overflow:hidden}
.bsh .bsb i{position:absolute;top:0;bottom:0;left:0;background:linear-gradient(90deg,#dc2626,#f97316);transition:width .4s}.bsh .bsb u{position:absolute;top:0;bottom:0;background:#fde047}
.bsh .bsn{min-width:84px;text-align:right;font-size:17px}.bsh .bsl{margin-top:6px;text-align:center;font-size:14px}.bsh .bsl b{color:#fde047}
.bchip{position:fixed;z-index:30;pointer-events:none;font:900 26px Inter,system-ui,sans-serif;color:#ef4444;text-shadow:0 2px 0 #fff,0 0 8px #fff;transform:translate(-50%,0);animation:bchip 1.8s ease-out forwards;white-space:nowrap}
@keyframes bchip{to{translate:0 -70px;opacity:0}}
.btoast{position:fixed;z-index:40;left:50%;top:76px;transform:translateX(-50%);background:#1e1b2e;color:#fff;border:2px solid #f472b6;border-radius:14px;padding:10px 18px;font:800 16px Inter,system-ui,sans-serif;box-shadow:0 8px 30px #0006;animation:btoast 5s forwards}
@keyframes btoast{0%{opacity:0;translate:0 -10px}8%,85%{opacity:1;translate:0 0}100%{opacity:0}}
.bboard{position:fixed;z-index:40;right:4vw;top:16vh;width:min(500px,90vw);background:#1a2234;color:#fff;border:3px solid #f472b6;border-radius:18px;padding:14px 18px;font:700 15px Inter,system-ui,sans-serif;box-shadow:0 12px 40px #0008}
.bboard h3{margin:0 0 10px;font-size:19px;color:#fbcfe8;display:flex;justify-content:space-between}.bboard h3 button{background:none;border:0;color:#cbd5e1;font-size:18px;cursor:pointer}
.bboard .row{display:grid;grid-template-columns:110px 1fr auto;gap:10px;align-items:center;padding:4px 6px;border-radius:8px}.bboard .row.me{background:#334155}
.bboard .row s{display:block;height:12px;border-radius:7px;background:#334155;overflow:hidden;text-decoration:none}.bboard .row s i{display:block;height:100%;background:linear-gradient(90deg,#f472b6,#fb923c)}
.bboard .row em{font-style:normal;color:#fde68a;white-space:nowrap}.bboard .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bboard .more{color:#94a3b8;font-size:13px;margin:6px 0}
.bboard .lg span{display:inline-block;border-radius:9px;padding:2px 9px;margin:4px 6px 0 0;font-size:13px;color:#111}
.tagboss{font:800 11px Inter,system-ui,sans-serif;color:#fff;background:#9d174d;border:1px solid #f9a8d4;border-radius:9px;padding:1px 7px;margin:0 auto 2px;width:max-content}`;
const css = () => { if (document.getElementById('boss-css')) return; const c = document.createElement('style'); c.id = 'boss-css'; c.textContent = CSS; document.head.appendChild(c); };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
function canvasTex(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, g: c.getContext('2d'), t }; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

// Lượt Boss chung: nhảy Audition bộ của bơi, không lượt / không điểm giáo án (free), đếm cú (shared).
export const SHARED_Q = BOSS_DANCE_Q;

export function mountBoss({ scene, nav, seats, seatHits, actionHits, rooms, ctx, hud, run, start, offer, toScr }) {
  css();
  const Y = rooms.yoga; if (!Y) return null;
  const bx = Y.x0 + 2.5, bz = Y.z1 - 1.6, me = () => ctx.me();
  // ---- Cảnh ----
  const root = new THREE.Group(); scene.add(root);
  const metal = std('#334155', { metalness: 0.6, roughness: 0.4 }), old = []; // old: khung / sừng / mặt bao, bossLook.js ẩn khi thân Đại ca khổng lồ đã dựng
  // Hai cột trước / sau bao (theo trục z): hai chỗ đứng đấm hai bên (trục x) thoáng, camera trạm boxing (sau vai) không bị cột che.
  for (const dz of [-1.4, 1.4]) { const p = box(0.13, 3.1, 0.13, metal); p.position.set(bx, 1.55, bz + dz); root.add(p); const f = box(1.1, 0.07, 0.14, metal); f.position.set(bx, 0.035, bz + dz); root.add(f); old.push(p, f); nav.block(bx - 0.55, bx + 0.55, bz + dz - 0.12, bz + dz + 0.12); }
  const beam = box(0.14, 0.14, 2.94, metal); beam.position.set(bx, 3.1, bz); root.add(beam); old.push(beam);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 6), std('#9ca3af', { metalness: 0.8 })); chain.position.set(bx, 2.92, bz); root.add(chain);
  const swing = new THREE.Group(); swing.userData.dynamic = 'bag'; swing.position.set(bx, 2.78, bz); root.add(swing); // st/box.js lắc / văng bao gần chỗ đứng nhất (≤ 2,5 m)
  const red = std('#7f1d1d', { roughness: 0.7 }), dark = std('#3f0a0a');
  const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 1.9, 20), red); bag.position.y = -0.95; swing.add(bag);
  for (const y of [-0.25, -1.65]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.405, 0.405, 0.12, 20), dark); b.position.y = y; swing.add(b); }
  const gold = std('#facc15', { metalness: 0.3, emissive: '#7c5800', emissiveIntensity: 0.3 });
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 10), gold); h.position.set(0.24 * s, -0.02, 0); h.rotation.z = -0.55 * s; swing.add(h); old.push(h); }
  const face = canvasTex(256, 200), faceM = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.48), new THREE.MeshBasicMaterial({ map: face.t, transparent: true }));
  faceM.position.set(0.29, -0.75, 0.29); faceM.rotation.y = Math.PI / 4; swing.add(faceM); old.push(faceM); // mặt quay về hướng camera văn phòng (nhìn chéo từ +x +z)
  const board = canvasTex(640, 132), boardS = new THREE.Sprite(new THREE.SpriteMaterial({ map: board.t, depthTest: false, transparent: true }));
  boardS.scale.set(3.0, 0.62, 1); boardS.position.set(bx, 3.75, bz); boardS.renderOrder = 5; root.add(boardS);
  const top = canvasTex(420, 300), topS = new THREE.Sprite(new THREE.SpriteMaterial({ map: top.t, transparent: true }));
  topS.scale.set(1.75, 1.25, 1); topS.position.set(bx + 2.75, 1.7, bz + 0.2); root.add(topS);
  const zz = canvasTex(128, 96), zzS = new THREE.Sprite(new THREE.SpriteMaterial({ map: zz.t, transparent: true }));
  zz.g.font = '900 64px Inter, system-ui, sans-serif'; zz.g.fillStyle = '#2563eb'; zz.g.fillText('z', 10, 86); zz.g.font = '900 48px Inter, system-ui, sans-serif'; zz.g.fillText('z', 52, 56); zz.g.font = '900 34px Inter, system-ui, sans-serif'; zz.g.fillText('z', 90, 30); zz.t.needsUpdate = true;
  zzS.scale.set(0.6, 0.45, 1); root.add(zzS);
  nav.block(bx - 0.5, bx + 0.5, bz - 0.5, bz + 0.5);
  // Hình Đại ca khổng lồ + dải cảnh báo trong Gym: chunk lười riêng bossLook.js, chỉ hiển thị.
  let look = null; import('./bossLook.js').then((L) => { look = L.mountLook({ root, bx, bz, nav, hide: old, boardS, zzS, onGo: () => onBag() }); faceK = boardK = ''; paint(); }, (e) => console.warn('[gym] bossLook', e));
  // Chỗ đứng đấm hai bên bao (mặt hướng vào bao) + vùng bấm; bấm thân bao: đang thức thì tới chỗ trống, gục thì mở bảng đóng góp.
  const mine = [];
  for (const [dx, rot] of [[-1.05, Math.PI / 2], [1.05, -Math.PI / 2]]) {
    const seat = { x: bx + dx, z: bz, rot, h: 0.98, name: 'bao Boss', pose: 'box', boss: 1 }; seats.push(seat); mine.push(seat);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(seat.x, 0.55, seat.z); hit.userData.seat = seat; scene.add(hit); seatHits.push(hit);
  }
  const bagHit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.9), new THREE.MeshBasicMaterial({ visible: false }));
  bagHit.position.set(bx, 2.0, bz); bagHit.userData.title = '😈 Boss tuần'; bagHit.userData.action = () => onBag(); scene.add(bagHit); actionHits.push(bagHit);
  const isSeat = (s) => !!s && mine.some((x) => Math.abs(x.x - s.x) < 0.1 && Math.abs(x.z - s.z) < 0.1);

  // ---- Giờ (theo ngày giáo án: ?gymday ở localhost giả ngày, giữ giờ thật) ----
  let dCache = 0, dAt = -1e9; // ngày giáo án đọc lại tối đa mỗi giây (todayPlan bốc giáo án)
  const nowMs = () => { const t = Date.now(); if (t - dAt > 1000) { dAt = t; dCache = S.todayPlan().dayNo; } return dCache * DAY - VN + ((t + VN) % DAY); };
  // ---- Dữ liệu ----
  let data = null, gotAt = 0, inflight = null, chips = [], chipAt = 0, koAnim = 0, fallen = false, boardEl = null;
  const s = () => getSession();
  const LK = 'gym-boss-local';
  const local = () => !!s()?.local;
  const localRow = () => { try { return JSON.parse(localStorage.getItem(LK)) || null; } catch { return null; } };
  const localWho = () => ({ email: `local:${s()?.me?.name}`, name: s()?.me?.name || 'Tôi' });
  async function get() {
    const ss = s(); if (!ss?.client) return null;
    if (ss.local) return bossView(localRow(), localWho().email, nowMs());
    return ss.client.query('gym:bossGet', { token: ss.token });
  }
  async function hit(n, runId) {
    const ss = s(); if (!ss?.client) return null;
    if (!ss.local) return ss.client.mutation('gym:bossHit', { token: ss.token, n, runId });
    const now = nowMs(), w = localWho(), r = bossApply(localRow(), w, { n, runId, now });
    if (r.row) try { localStorage.setItem(LK, JSON.stringify(r.row)); } catch { /* riêng tư */ }
    return { ok: r.ok, reason: r.reason ?? null, dup: !!r.dup, got: r.got, killed: !!r.killed, ...bossView(r.row || localRow(), w.email, now) };
  }
  function fetchNow() {
    if (inflight) return inflight;
    gotAt = Date.now();
    inflight = get().then((v) => { if (v) apply(v, false); }, (e) => console.warn('[gym] bossGet', e?.data ?? e?.message ?? e)).finally(() => { inflight = null; });
    return inflight;
  }
  const onStore = (e) => { if (e.key === LK && local()) fetchNow(); };
  addEventListener('storage', onStore);
  // Dữ liệu mới: chip cho phần người khác góp thêm, phát hiện Boss gục, vẽ lại bảng.
  function apply(v, own) {
    if (v.off) { data = { off: true }; paint(); return; }
    const prev = data && !data.off && data.week === v.week ? data : null;
    if (prev && !own) { const old = new Map(prev.list.map((d) => [d.name, d.n])); for (const d of v.list) { const dn = d.n - (old.get(d.name) || 0); if (dn > 0 && d.name !== s()?.me?.name) chips.push(`−${dn} · ${d.name}`); } }
    const wasDead = !!prev?.killedAt; data = v;
    try { localStorage.setItem('gym-boss-last', JSON.stringify({ week: v.week, hp: v.hp, max: v.max, killedAt: v.killedAt, killer: v.killer, at: Date.now() })); } catch { /* riêng tư */ } // bossWarn.js lastView / bossLook.js (hình Boss ngoài Gym) dùng, 0 Convex
    if (v.killedAt && !wasDead) ko(!!prev || own);
    paint(); if (boardEl) openBoard();
  }
  function ko(anim) {
    if (anim) koAnim = 0.001; else fallen = true;
    const k = `gym-boss-ko:${data.week}`; let seen = false; try { seen = localStorage.getItem(k) === '1'; localStorage.setItem(k, '1'); } catch { /* riêng tư */ }
    if (!seen || anim) toast(`😈 Boss tuần đã gục! Cú chốt: ${data.killer || '?'}`);
  }
  function toast(text) { const t = el('div', 'btoast', text); document.body.appendChild(t); setTimeout(() => t.remove(), 5200); }
  const state = () => { const now = nowMs(); if (data?.off) return 'off'; if (data?.killedAt && data.week === bossKey(now)) return 'dead'; return bossAwake(now) ? 'awake' : 'sleep'; };
  const hpOf = () => (data && !data.off && data.week === bossKey(nowMs()) ? data.hp : null), maxOf = () => data?.max || bossMaxFor(nowMs());

  // ---- Vẽ mặt / bảng (chỉ khi đổi) ----
  let faceK = '', boardK = '', topK = '';
  function paint() {
    const st = state(), now = nowMs(), d = dow(vnDay(now));
    if (faceK !== st) { faceK = st; drawFace(st); }
    const hp = hpOf(), max = maxOf();
    const bk = JSON.stringify([st, hp, max, data?.killer, d]); // d đổi theo ngày: chữ "dậy thứ …" / "lần tới"
    if (bk !== boardK) { boardK = bk; drawBoard(st, hp, max, d); }
    const tk = JSON.stringify([st, data?.list?.slice(0, 4)]);
    if (tk !== topK) { topK = tk; drawTop(st); }
    look?.set(st, hp, max, data, bossAwake(now), bossKey(now));
    zzS.visible = st === 'sleep'; topS.visible = st !== 'sleep' && st !== 'off' && !!data?.list?.length;
  }
  function drawFace(st) {
    const { g, c, t } = face; g.clearRect(0, 0, c.width, c.height); g.lineCap = 'round'; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 14;
    const line = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    if (st === 'sleep' || st === 'off') { for (const x of [70, 186]) { g.beginPath(); g.arc(x, 90, 26, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); } line(108, 160, 148, 160); }
    else if (st === 'dead') { for (const x of [72, 184]) { line(x - 22, 64, x + 22, 108); line(x + 22, 64, x - 22, 108); } g.beginPath(); g.arc(128, 175, 26, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); }
    else { line(40, 48, 100, 72); line(216, 48, 156, 72); for (const x of [74, 182]) { g.beginPath(); g.arc(x, 100, 17, 0, 7); g.fill(); } g.beginPath(); g.arc(128, 200, 52, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke(); }
    t.needsUpdate = true;
  }
  function drawBoard(st, hp, max, d) {
    const { g, c, t } = board; g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = '#1e1b2e'; g.strokeStyle = st === 'awake' ? '#f472b6' : st === 'dead' ? '#facc15' : '#64748b'; g.lineWidth = 8; rr(g, 6, 6, c.width - 12, c.height - 12, 22); g.fill(); g.stroke();
    g.font = '800 34px Inter, system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#fbcfe8';
    const now2 = nowMs(), v2 = isBossV2(now2), next = bossNextText(now2);
    const head = st === 'sleep' ? `💤 BOSS NGỦ · dậy ${next}` : st === 'dead' ? '😵 BOSS ĐÃ GỤC' : st === 'off' ? '💤 Boss nghỉ tuần này' : (look ? `😈 BOSS ${look.name}` : `😈 BOSS TUẦN · ${DOW[d]}`);
    // Máu 9.000 dài hơn 300: đo số máu trước, chữ đầu thu nhỏ dần (34 → ≥ 22 px) cho khỏi đè nhau.
    let room = c.width - 56;
    if (st === 'awake') { const num = `${fmt(hp)} / ${fmt(max)}`; g.textAlign = 'right'; g.fillStyle = '#fde047'; g.fillText(num, c.width - 28, 44); g.textAlign = 'left'; room -= g.measureText(num).width + 18; g.fillStyle = '#fbcfe8'; }
    for (let px = 34; px > 22 && g.measureText(head).width > room; px -= 2) g.font = `800 ${px - 2}px Inter, system-ui, sans-serif`;
    g.fillText(head, 28, st === 'off' ? 66 : 44);
    if (st === 'sleep') { g.font = '700 26px Inter, system-ui, sans-serif'; g.fillStyle = '#cbd5e1'; g.fillText(v2 ? 'Xuất hiện thứ 3 và thứ 6 · cả ngày' : `${BOSS_V2_NOTE.replace('Boss xuất hiện ', '')}`, 28, 94); }
    if (st === 'awake') {
      g.fillStyle = '#334155'; rr(g, 28, 80, c.width - 56, 26, 13); g.fill();
      g.fillStyle = '#ef4444'; rr(g, 28, 80, Math.max(0, (c.width - 56) * ((hp ?? max) / max)), 26, 13); g.fill();
    } else if (st === 'dead') { g.font = '700 28px Inter, system-ui, sans-serif'; g.fillStyle = '#fde68a'; g.fillText(bossAwake(now2) ? `⚡ Cú chốt: ${data?.killer || '?'} · bấm bao xem bảng` : `⚡ ${data?.killer || '?'} · quay lại ${next}`, 28, 94); }
    t.needsUpdate = true;
  }
  function drawTop(st) {
    const { g, c, t } = top; g.clearRect(0, 0, c.width, c.height); const list = data?.list || [];
    g.fillStyle = '#1e293bee'; g.strokeStyle = '#64748b'; g.lineWidth = 5; rr(g, 4, 4, c.width - 8, c.height - 8, 20); g.fill(); g.stroke();
    g.textBaseline = 'middle'; g.font = '800 30px Inter, system-ui, sans-serif'; g.fillStyle = '#f9a8d4'; g.fillText(st === 'dead' ? 'Bảng đóng góp' : 'Góp sức nhiều nhất', 24, 40);
    g.font = '700 28px Inter, system-ui, sans-serif';
    list.slice(0, 4).forEach((x, i) => {
      const y = 96 + i * 52; g.fillStyle = '#f8fafc'; let nm = `${i === 0 ? '👑 ' : ''}${x.name}`; while (g.measureText(nm).width > 290 && nm.length > 3) nm = nm.slice(0, -2) + '…';
      g.fillText(nm, 24, y); g.textAlign = 'right'; g.fillStyle = '#fde047'; g.fillText(String(x.n), c.width - 24, y); g.textAlign = 'left';
    });
    t.needsUpdate = true;
  }

  // ---- Bảng đóng góp: DOM, tên bằng textContent ----
  function openBoard() {
    closeBoard(); const list = data?.list || [], total = list.reduce((a, x) => a + x.n, 0) || 1, dead = state() === 'dead', myName = s()?.me?.name;
    const b = el('div', 'bboard'); b.setAttribute('role', 'dialog');
    const h = el('h3', null, dead ? '😈 Boss tuần đã gục · bảng đóng góp' : `😈 Boss tuần · máu ${fmt(hpOf() ?? maxOf())} / ${fmt(maxOf())}`), x = el('button', null, '✕'); x.onclick = closeBoard; h.appendChild(x); b.appendChild(h);
    const MED = ['👑', '🥈', '🥉'];
    for (const [i, d] of list.slice(0, 5).entries()) {
      const r = el('div', `row${d.name === myName ? ' me' : ''}`), bar = el('s'), fill = el('i');
      fill.style.width = `${Math.round((d.n / list[0].n) * 100)}%`; bar.appendChild(fill);
      r.append(el('span', 'nm', `${(d.t || []).filter((k) => k !== 'ko').map((k) => BOSS_TITLES[k].icon).join('') || MED[i] || ''} ${d.name}`.trim()), bar, el('em', null, `${d.n} cú · ${Math.round((d.n / total) * 100)} %`)); b.appendChild(r);
    }
    if (!list.length) b.appendChild(el('div', 'more', 'Chưa ai đánh. Ngồi cạnh bao để đánh nhé!'));
    if (list.length > 5) b.appendChild(el('div', 'more', `… và ${list.length - 5} người nữa · tổng ${list.length} người góp sức`));
    const lg = el('div', 'lg');
    for (const [k, c, why] of [['crown', '#fde68a', 'góp nhiều nhất'], ['last', '#bae6fd', 'cú cuối cùng'], ['ko', '#fbcfe8', `góp ≥ ${bossKoOf(bossKey(nowMs()))} cú · giữ tới lần Boss sau`]]) { lg.append(el('span', null, `${BOSS_TITLES[k].icon} ${BOSS_TITLES[k].label}`), document.createTextNode(`${why} `)); lg.lastElementChild.style.background = c; }
    b.appendChild(lg); b.appendChild(el('div', 'more', isBossV2(nowMs()) ? `${bossSchedText(nowMs())} · mỗi lần một Boss mới ${fmt(BOSS_MAX)} máu` : `${BOSS_V2_NOTE} (${fmt(BOSS_MAX)} máu)`)); document.body.appendChild(b); boardEl = b;
    setTimeout(() => addEventListener('pointerdown', onOut, true), 0); addEventListener('keydown', onEsc, true);
  }
  function closeBoard() { boardEl?.remove(); boardEl = null; removeEventListener('pointerdown', onOut, true); removeEventListener('keydown', onEsc, true); }
  const onOut = (e) => { if (boardEl && !boardEl.contains(e.target)) closeBoard(); };
  const onEsc = (e) => { if (e.key === 'Escape' && boardEl) { e.stopPropagation(); closeBoard(); } };

  // ---- Tương tác ----
  const sleepText = () => { const n = nowMs(); return `Boss đang ngủ 💤 · ${bossSchedText(n)} · lần tới: ${bossNextText(n)}${isBossV2(n) ? '' : ` · ${BOSS_V2_NOTE}`}`; };
  function onBag() {
    const st = state();
    if (st === 'sleep' || st === 'off') return ctx.bubble?.(sleepText());
    if (st === 'dead') return openBoard();
    const m = me(); if (!m || ctx.busy()) return;
    if (isSeat(m.sitting)) return sit();
    const p = m.ch.root.position, free = mine.filter((x) => !ctx.seatTaken(x)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (!free) return ctx.bubble?.('Hai chỗ đánh Boss đang có người, chờ chút nhé');
    ctx.goSit(free, true);
  }
  // Bấm chỗ đứng (main.js goSit → index.js beforeSit): true = giữ lại, không bước vào.
  function beforeSit() {
    const st = state();
    if (st === 'sleep' || st === 'off') { ctx.bubble?.(sleepText()); return true; }
    if (st === 'dead') { openBoard(); return true; }
    return false;
  }
  // Vừa đứng vào chỗ đấm (index.js frame): hộp ▶ Đánh Boss. Đọc lại nếu cache cũ.
  function sit() {
    const st = state(); if (st !== 'awake') { if (st === 'dead') openBoard(); else ctx.bubble?.(sleepText()); return; }
    if (Date.now() - gotAt > TTL) fetchNow();
    loadFx(); // phản ứng Boss khi nhảy: nạp trước lúc hộp ▶ hiện
    const hp = hpOf();
    offer({ ...SHARED_Q, note: `Máu chung ${fmt(hp)} / ${fmt(maxOf())} · cả team cùng đánh, bao nhiêu lượt cũng được · nhảy như bơi: HOÀN HẢO 8 cú, TỐT 5, FINISH 16` }, () => start(SHARED_Q), null);
  }
  // Hết lượt (index.js finish, kể cả Esc): gửi một lần, lỗi mạng gửi lại cùng runId. Trả chữ cho hộp kết quả.
  function done(eng) {
    const n = bossHitN(eng?.dmg); if (n < 1) return 'Chưa trúng cú nào, đánh lại nhé!';
    const runId = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    let tries = 0;
    const send = () => hit(n, runId).then((r) => {
      if (!r) return;
      if (r.off) return toast('Boss nghỉ tuần này');
      if (!r.ok && r.reason === 'wait' && tries++ < 3) return setTimeout(send, (r.waitMs || 2000) + 400);
      gotAt = Date.now(); apply(r, true);
      if (r.ok && r.got > 0 && !r.dup) chips.push(`−${r.got} · ${s()?.me?.name || 'bạn'}`);
      if (!r.ok) toast(r.reason === 'dead' ? 'Boss đã gục trước khi cú của bạn tới 😵' : r.reason === 'asleep' ? 'Boss đã đi ngủ, cú này không tính' : 'Chưa gửi được cú, thử lượt sau nhé');
      else if (r.killed && !r.dup) { toast('⚡ CÚ CHỐT! Bạn hạ Boss tuần!'); }
    }, (e) => { console.warn('[gym] bossHit', e?.data ?? e?.message ?? e); if (tries++ < 2) setTimeout(send, 3000 * tries); else toast('Mạng chập chờn: chưa gửi được cú cho Boss'); });
    send();
    return `Góp ${n} cú cho Boss chung · đang gửi…`;
  }

  // ---- Nhảy Audition: chunk lười bossFx.js (Boss trúng đòn / cười khẩy / ngửa ra sau, người khác nhảy theo act boss:*) ----
  let fx = null, fxP = null;
  const loadFx = () => (fxP ||= import('./bossFx.js').then((x) => { fx = x.mountFx({ look: () => look, toScr, bx, bz, wob }); }, () => { fxP = null; }));
  const onFx = (ev) => { if (fx) fx.onFx(ev.detail || {}); else loadFx(); };
  addEventListener('gym-boss-fx', onFx);
  // index.js pose (người khác ở chỗ đứng Boss): true = đã diễn nhảy, bỏ dáng boxing.
  const remotePose = (m) => { const a = m.remoteAct; if (!a?.startsWith('boss:') || !isSeat(m.sitting)) return false; if (!fx) { loadFx(); return false; } return fx.remote(m, a); };

  // ---- Mỗi khung (index.js frame) ----
  const wob = { a: 0, v: 0 }, seenAct = new WeakMap();
  let tagAt = 0, paintAt = -1, hudEl = null, hudK = '';
  function frame(dt, t, inG) {
    const st = state(), r = run(), mineRun = r?.q.shared;
    if (inG && (st === 'awake' ? Date.now() - gotAt > TTL : st === 'sleep' && !gotAt)) fetchNow(); // ngày Boss: vào gym đọc một lần, ở lâu đọc lại mỗi 5 phút (không subscribe); ngày ngủ: một lần / lần tải trang (đợt trước gục chưa); gục / ngoài gym: không đọc
    if (t - paintAt > 0.5) { paintAt = t; paint(); }
    if (look) look.tick(dt, t, { inG, busy: !!r, members: ctx.members, isSeat }); else zzS.position.set(bx + 0.55, 2.85 + Math.sin(t * 1.6) * 0.08, bz + 0.3);
    // Bao: gục (rơi đứt móc / nằm sàn) · thức (lắc theo act box:* của người khác đứng ở chỗ Boss).
    if (!mineRun) {
      if (koAnim) { koAnim = Math.min(1, koAnim + dt * 1.6); const k = koAnim * koAnim; swing.position.y = 2.78 - 2.38 * k; swing.rotation.set(0, 0, 1.5 * k); if (koAnim >= 1) { koAnim = 0; fallen = true; } }
      else if (fallen && st === 'dead') { swing.position.y = 0.4; swing.rotation.set(0, 0, 1.5); }
      else {
        if (fallen) { fallen = false; swing.position.y = 2.78; }
        for (const m of ctx.members?.() || []) {
          if (m === me() || !isSeat(m.sitting)) continue;
          const a = m.remoteAct || ''; if (a !== seenAct.get(m) && (a.startsWith('box:') || a === 'boss:fin')) wob.v += m.sitting.x < bx ? 1.4 : -1.4; seenAct.set(m, a);
        }
        wob.v += (-18 * wob.a - 2.2 * wob.v) * dt; wob.a += wob.v * dt; swing.rotation.set(0, 0, -wob.a * 0.12);
      }
    }
    // Chip "−23 · Lan" bay lên trên bao (mỗi chip cách 0,9 s; ngoài gym bỏ).
    if (chips.length && t - chipAt > 0.9) {
      chipAt = t; const c = chips.shift();
      if (inG) { const [x, y] = toScr(bx, mineRun ? 2.5 : 3.3, bz); const d = el('div', 'bchip', c); d.style.left = `${x}px`; d.style.top = `${y}px`; document.body.appendChild(d); setTimeout(() => d.remove(), 1900); }
    }
    if (mineRun) hudTick(r); else if (hudEl) { hudEl.remove(); hudEl = null; hudK = ''; }
    if (t - tagAt > 1) { tagAt = t; tags(st); }
  }
  // Cụm HUD một cột: máu chung + khúc vàng cú lượt này (chưa gửi) + dòng lượt / tuần / hạng, đặt trên 10 chấm vòng của st/box.js.
  function hudTick(r) {
    const host = r.st?.el?.querySelector('.bdh'); if (!host) return; // khối trên thanh phím của st/bossDance.js (boxing v5 không còn dùng cho Boss chung)
    if (!hudEl || hudEl.parentElement !== host) { hudEl?.remove(); hudEl = el('div', 'bsh'); hudEl.innerHTML = '<div class="bsr"><span>😈</span><div class="bsb"><i></i><u></u></div><span class="bsn"></span></div><div class="bsl"><b></b> <span></span></div>'; host.prepend(hudEl); hudK = ''; }
    const hp = hpOf() ?? maxOf(), max = maxOf(), n = bossHitN(r.eng?.dmg), my = data?.my || { n: 0, rank: 0 }, k = `${hp}|${max}|${n}|${my.n}|${my.rank}`;
    if (k === hudK) return; hudK = k;
    hudEl.querySelector('.bsb i').style.width = `${(hp / max) * 100}%`; // thanh máu chung giữ nguyên trong lượt, cập nhật khi máy chủ chốt lúc hết lượt
    hudEl.querySelector('.bsn').textContent = `${fmt(hp)} / ${fmt(max)}`;
    hudEl.querySelector('.bsl b').textContent = `💃 lượt này: ${n} máu`; // nhảy: "nhịp 7 / 16" ở dòng tên bài (st/bossDance.js), thay 10 chấm vòng boxing
    hudEl.querySelector('.bsl span').textContent = `· ${isBossV2(nowMs()) ? 'đợt' : 'tuần'} này của bạn: ${my.n}${my.rank ? ` · hạng ${my.rank}` : ''}`;
  }
  // Nhãn danh hiệu Boss trên đầu (chỉ khi Boss đã gục, tới khi đợt sau xuất hiện): theo tên trong bảng máy chủ trả.
  function tags(st) {
    const by = new Map(st === 'dead' ? (data?.list || []).filter((d) => d.t?.length).map((d) => [d.name, d.t]) : []);
    for (const m of ctx.members?.() || []) {
      const w = m?.tagEl?.parentElement; if (!w) continue;
      const t = by.get(m.def?.name ?? m.name), cur = w.querySelector('.tagboss');
      if (!t) { cur?.remove(); continue; }
      const text = `${t.map((k) => BOSS_TITLES[k].icon).join('')} ${BOSS_TITLES[t[0]].label}`;
      const e = cur || el('div', 'tagboss'); if (e.textContent !== text) e.textContent = text; if (!cur) w.insertBefore(e, m.tagEl);
    }
  }
  paint();
  return { isSeat, beforeSit, sit, done, frame, openBoard, remotePose, get data() { return data; }, dispose() { removeEventListener('storage', onStore); removeEventListener('gym-boss-fx', onFx); closeBoard(); look?.dispose(); hudEl?.remove(); root.removeFromParent(); } };
}
