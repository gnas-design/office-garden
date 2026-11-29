// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Phần KỸ THUẬT của Boss Gym khổng lồ ("hình ảnh 1 con boss to to", "thêm 1 cái warning", "nhìn thấy từ lúc zoom out ở office luôn"). Chỉ hiển thị
// không đổi luật / máu / payload, 0 Convex, 0 relay. HÌNH nằm riêng ở bossModel.js (buildBoss, thay được mà không đụng file này).
// Chunk lười riêng, một bản dựng chung (inst), nạp 2 đường: (1) main.js mountFar ~3 s sau khi app yên, CHỈ ngày Boss thức (thứ Ba / thứ Sáu): Boss + bảng tên /
// máu đứng sẵn ở góc Yoga, thấy từ view tổng quan, trạng thái từ lịch + bản gym-boss-last (0 mạng); (2) boss.js mountLook khi dựng Gym: gắn vào bản đã có
// (ngày ngủ: dựng mới lúc tới gần Gym). LOD rẻ: bảng tên / máu là sprite phóng theo camera.zoom (≤ 3 lần) để đọc được khi zoom out; Boss phóng ≤ 1,5 lần khi
// zoom rất xa; dáng chạy trong onBeforeRender (ngoài khung nhìn thì không tốn). Vùng bấm thân Boss: ngoài Gym → đi tới Gym, trong Gym → tới chỗ đánh.
// Dải cảnh báo DOM (.bwarn) khi ở trong Gym và Boss thức: "⚠️ BOSS ĐÃ THỨC! Cả team vào đánh" + máu + người đang đánh / đã góp, nút 🥊 Tới đánh,
// 🔕 không nhắc đợt này, ✕ ẩn tới hết phiên tab; Boss gục thì đổi thành "🏆 ĐÃ HẠ BOSS!" 8 s rồi tự ẩn (một lần / đợt / máy).
import * as THREE from 'three';
import { buildBoss } from './bossModel.js';
import { BOSS_NAME, bossBannerText, bossLookOf, nowMs, lastView } from './bossWarn.js';
import { bossAwake, bossKey, bossNextText, BOSS_MAX } from '../../convex/lib/gymcore.js';

const CSS = `.bwarn{position:fixed;z-index:26;top:74px;left:calc(50vw - 155px);transform:translateX(-50%);display:flex;align-items:center;gap:10px;max-width:calc(100vw - 640px);min-width:300px;box-sizing:border-box;
padding:6px 8px 6px 14px;border-radius:14px;font:800 14px Inter,system-ui,sans-serif;color:#111;box-shadow:0 6px 22px #0006;
background:#facc15;border:4px solid transparent;background-clip:padding-box;outline:4px solid #111;outline-offset:-4px;
background-image:repeating-linear-gradient(-45deg,#111 0 10px,#facc15 10px 20px);background-size:100% 6px;background-repeat:no-repeat;background-position:0 100%}
.bwarn b{font-size:16px;white-space:nowrap}.bwarn span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.bwarn button{border:0;border-radius:9px;font:800 13px Inter,system-ui,sans-serif;cursor:pointer;padding:5px 9px;background:#111;color:#facc15;white-space:nowrap}
.bwarn button.x{background:#0000;color:#111;padding:4px 6px}.bwarn.win{background-color:#bbf7d0;background-image:none;outline-color:#15803d}
.bwarn.blink b{animation:bwb 1s steps(2) infinite}@keyframes bwb{50%{color:#b91c1c}}
@media (prefers-reduced-motion:reduce){.bwarn.blink b{animation:none}}`;

const mesh = (g, m, x = 0, y = 0, z = 0) => { const e = new THREE.Mesh(g, m); e.position.set(x, y, z); return e; };
const ss = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, ssSet = (k) => { try { sessionStorage.setItem(k, '1'); } catch { /* riêng tư */ } };
const ls = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* riêng tư */ } };

let inst = null, far = false;
// Đường (1): main.js, chỉ ngày Boss thức (main tự kiểm thứ trong tuần, ở đây kiểm lại bằng lịch gymcore). goGym = nút 🏋️ Gym (đi tới + camera bay tới Gym).
export function mountFar({ scene, nav, yoga, actionHits, goGym }) {
  if (inst || !yoga || !bossAwake(nowMs())) return inst;
  far = true; inst = build({ parent: scene, bx: yoga.x0 + 2.5, bz: yoga.z1 - 1.6, nav, actionHits, onGo: goGym });
  const sync = () => { if (!far) return clearInterval(iv); const now = nowMs(), v = lastView(now); inst.set(v?.killedAt ? 'dead' : bossAwake(now) ? 'awake' : 'sleep', v?.hp ?? null, v?.max || BOSS_MAX, v, bossAwake(now), bossKey(now)); };
  const iv = setInterval(sync, 300_000); sync(); // đổi ngày / bản lưu mới: 5 phút một lần, 0 mạng
  return inst;
}
// Đường (2): boss.js khi dựng Gym; dùng lại bản (1) nếu có.
export function mountLook({ root, bx, bz, nav, hide = [], boardS, zzS, onGo }) {
  for (const h of hide) h.visible = false; // cột / xà / sừng / mặt cũ của bao: thân Đại ca thay
  boardS.visible = false; // bảng riêng của quỷ thay bảng sprite boss.js
  far = false; inst ||= build({ parent: root, bx, bz, nav });
  inst.attach({ zzS, onGo }); return inst;
}

function build({ parent, bx, bz, nav, actionHits, onGo }) {
  let zzS = null; const builtFar = far; // dựng từ đường (1): Gym gỡ thì Boss vẫn đứng
  const G = new THREE.Group(); G.position.set(bx, 0, bz); parent.add(G);
  const model = buildBoss(G); // hình (bossModel.js), phần dưới là kỹ thuật
  nav?.block(bx - 0.42, bx + 0.66, bz - 1.85, bz - 0.95); nav?.block(bx - 0.42, bx + 0.66, bz + 0.95, bz + 1.85);
  // Vòng cảnh báo vàng đen trên sàn quanh Boss (chỉ khi thức).
  const rc = document.createElement('canvas'); rc.width = rc.height = 256; const rg = rc.getContext('2d');
  for (let i = 0; i < 48; i++) { rg.fillStyle = i % 2 ? '#111' : '#facc15'; rg.beginPath(); rg.moveTo(128, 128); rg.arc(128, 128, 182, (i / 48) * Math.PI * 2, ((i + 1) / 48) * Math.PI * 2); rg.fill(); }
  const rt = new THREE.CanvasTexture(rc); rt.colorSpace = THREE.SRGBColorSpace;
  const ring = mesh(new THREE.RingGeometry(2.05, 2.35, 32), new THREE.MeshBasicMaterial({ map: rt, transparent: true, opacity: 0.9 }), 0, 0.035, 0); ring.rotation.x = -Math.PI / 2; G.add(ring);
  // Bảng tên + máu riêng trên đầu (canvas, vẽ lại chỉ khi đổi); phóng theo camera.zoom khi zoom out để đọc được, quỷ phóng nhẹ khi rất xa.
  const bc = document.createElement('canvas'); bc.width = 640; bc.height = 150; const bg = bc.getContext('2d'), bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Sprite(new THREE.SpriteMaterial({ map: bt, depthTest: false, transparent: true })); board.renderOrder = 6; board.position.set(bx, model.top + 0.45, bz); board.scale.set(4.6, 1.08, 1); parent.add(board);
  // Mỗi lần vẽ bảng (luôn vẽ, depthTest tắt): dáng + mức chi tiết của hình (bossModel.anim / lod), giữ bảng ≥ ~230 px ngang trên màn (tối đa 16 m),
  // Boss phóng ≤ 1,5 lần khi zoom rất xa. Camera trực giao: px / m = zoom × cao khung / (top − bottom).
  board.onBeforeRender = (r, sc, cam) => {
    const z = cam.zoom || 1, ppm = (z * (r.domElement.clientHeight || 800)) / ((cam.top - cam.bottom) || 2), w = Math.min(16, Math.max(4.6, 230 / ppm)), g = Math.min(1.5, Math.max(1, 0.75 / z)), t = performance.now() / 1000;
    board.scale.set(w, w * 0.235, 1); board.position.y = (model.top + 0.45) * g + w * 0.12; G.scale.setScalar(g);
    model.lod(z); model.anim(t); if (zzS) zzS.position.set(bx + 1.1, 6.9 + Math.sin(t * 1.6) * 0.1, bz + 0.6);
  };
  // Vùng bấm thân quỷ (vô hình): ngoài Gym → đi tới Gym; trong Gym → như bấm bao (tới chỗ đánh).
  const hit = mesh(new THREE.BoxGeometry(1.4, 3.8, 3.2), new THREE.MeshBasicMaterial({ visible: false }), 0, 5.2, 0); hit.userData.title = `👑 ${BOSS_NAME}`; hit.userData.action = () => onGo?.(); G.add(hit); actionHits?.push(hit);
  function drawBoard(k, v, now) {
    const g = bg, W = 640, H = 150; g.clearRect(0, 0, W, H);
    g.fillStyle = '#0b0b0ff2'; g.strokeStyle = { awake: '#facc15', angry: '#ef4444', dead: '#4ade80' }[k] || '#64748b'; g.lineWidth = 10; g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, 24); g.fill(); g.stroke();
    g.textBaseline = 'middle'; g.font = '900 40px Inter, system-ui, sans-serif'; g.fillStyle = '#fde68a';
    const fmt = (n) => (n == null ? '…' : Number(n).toLocaleString('vi-VN')), fit = (t, w) => { for (let px = 40; px > 24 && g.measureText(t).width > w; px -= 2) g.font = `900 ${px - 2}px Inter, system-ui, sans-serif`; };
    if (k === 'awake' || k === 'angry') {
      const num = `${fmt(hp)} / ${fmt(max)}`; g.textAlign = 'right'; g.fillText(num, W - 30, 50); const nw = g.measureText(num).width; g.textAlign = 'left';
      const t = `👑 ${BOSS_NAME}`; fit(t, W - 80 - nw); g.fillStyle = '#facc15'; g.fillText(t, 30, 50);
      g.fillStyle = '#334155'; g.beginPath(); g.roundRect(30, 88, W - 60, 34, 17); g.fill();
      g.fillStyle = k === 'angry' ? '#ef4444' : '#f97316'; g.beginPath(); g.roundRect(30, 88, Math.max(34, (W - 60) * ((hp ?? max) / max)), 34, 17); g.fill();
    } else {
      const t = k === 'dead' ? '😵 BOSS ĐÃ GỤC' : `💤 BOSS NGỦ · dậy ${bossNextText(now)}`; fit(t, W - 60); g.fillStyle = '#fff'; g.fillText(t, 30, 52);
      g.font = '700 30px Inter, system-ui, sans-serif'; g.fillStyle = k === 'dead' ? '#bbf7d0' : '#cbd5e1'; g.fillText(k === 'dead' ? `⚡ Cú chốt: ${v?.killer || '?'}` : 'Xuất hiện thứ 3 và thứ 6 · cả ngày', 30, 106);
    }
    bt.needsUpdate = true;
  }

  let look = '', mode = null, hp = null, max = 1, view = null, week = 0, warnEl = null, warnK = '', winUntil = 0, cnt = 0, cntAt = -9, boardK = '';
  function set(st, h, m, v, awakeDay, wk) {
    hp = h; max = m || 1; view = v; week = wk;
    const k = bossLookOf(st, h, m), now = nowMs(), bk = `${k}|${h}|${max}|${v?.killer}|${bossNextText(now)}`;
    if (bk !== boardK) { boardK = bk; drawBoard(k, v, now); }
    if (k !== look) { look = k; model.setLook(k); ring.visible = k === 'awake' || k === 'angry'; }
    const nm = st === 'dead' && awakeDay ? 'win' : st === 'awake' ? 'awake' : null;
    if (nm === 'win' && mode === 'awake') winUntil = performance.now() + 8000; // vừa gục ngay trước mắt: báo thắng 8 s
    if (nm === 'win' && mode == null && !ls(`gym-boss-win:${wk}`)) winUntil = performance.now() + 8000; // lần đầu thấy gục ở máy này
    if (nm === 'win') lsSet(`gym-boss-win:${wk}`, '1');
    mode = nm;
  }

  // Dải cảnh báo DOM: dựng lại chỉ khi chữ đổi.
  function warn(show, fighters) {
    const off = !show || !mode || (mode === 'win' && performance.now() > winUntil) || ss(`gym-boss-x:${week}`) || ls('gym-boss-warn-off') === String(week);
    if (off) { if (warnEl) { warnEl.remove(); warnEl = null; warnK = ''; } return; }
    const [title, sub] = bossBannerText(mode === 'win' ? 'win' : 'awake', { ...(view || {}), hp, max }, fighters), k = `${mode}|${title}|${sub}`;
    if (k === warnK) return; warnK = k;
    if (!document.getElementById('bwarn-css')) { const c = document.createElement('style'); c.id = 'bwarn-css'; c.textContent = CSS; document.head.appendChild(c); }
    warnEl?.remove(); const b = document.createElement('div'); b.className = `bwarn${mode === 'win' ? ' win' : ' blink'}`; b.setAttribute('role', 'status');
    const t = document.createElement('b'), s = document.createElement('span'); t.textContent = title; s.textContent = sub; b.append(t, s); // textContent: tên người không qua innerHTML
    const btn = (label, cls, tip, fn) => { const x = document.createElement('button'); x.textContent = label; if (cls) x.className = cls; x.title = tip; x.setAttribute('aria-label', tip); x.onclick = (e) => { e.stopPropagation(); fn(); }; b.appendChild(x); };
    if (mode === 'awake') { btn('🥊 Tới đánh', '', `Tới bao ${BOSS_NAME}`, () => onGo?.()); btn('🔕', 'x', 'Không nhắc đợt Boss này', () => { lsSet('gym-boss-warn-off', String(week)); warn(false); }); }
    btn('✕', 'x', 'Ẩn cảnh báo', () => { ssSet(`gym-boss-x:${week}`); warn(false); });
    document.body.appendChild(b); warnEl = b;
  }

  // Mỗi khung (boss.js frame, chỉ khi Gym đã nạp). busy = đang trong lượt tập / đánh (ẩn dải), members / isSeat để đếm người đang đứng đấm (≤ 1 lần / giây).
  function tick(dt, t, { inG, busy, members, isSeat }) {
    if (t - cntAt > 1) { cntAt = t; cnt = 0; for (const m of members?.() || []) if (isSeat(m.sitting)) cnt++; warn(inG && !busy, cnt); }
  }
    const attach = (o) => { zzS = o.zzS; onGo = o.onGo; };
  // Gym gỡ (boss.js dispose): tắt dải; quỷ dựng từ đường (1) thì vẫn đứng (ngày Boss), không thì gỡ.
  // model.fx: phản ứng trúng đòn nhảy Audition (bossFx.js gán).
  return { name: BOSS_NAME, model, set, tick, attach, dispose() { warn(false); if (builtFar) return; G.removeFromParent(); board.removeFromParent(); const i = actionHits?.indexOf(hit) ?? -1; if (i >= 0) actionHits.splice(i, 1); inst = null; } };
}
