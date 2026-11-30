// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// PT Bảo Sáu Múi đi theo từng người trong gym (thiết kế 13.5, thay robot HLV). Dựng bằng createCharacter (da rám, xbroad, nấc 4 Đô con có
// 6 múi, cởi trần quần đùi đen giày trắng) + 3 đồ thêm (băng đô đỏ chữ PT, khăn trắng vắt vai, còi dây vàng). ĐI BỘ / CHẠY theo sau vai phải
// ~1,2 m theo vết chân chủ (không bay, ít xuyên máy), ở máy thì đứng cạnh máy (ghế tạ: đứng sau đầu ghế làm spotter), rời gym hoặc đứng không
// ngoài máy 3 phút thì đi về góc PT ở sảnh (props.js createDock). Người khác cũng thấy PT, suy từ vị trí nhân vật sẵn có: 0 relay, 0 Convex.
// Tối đa 6 PT trong 20 m quanh camera (máy yếu 2). CHỈ PT của mình có bong bóng chữ + bấm được; chữ không bao giờ gửi qua mạng.
// Nói: lines.js (4 chế độ, không lặp 8 câu, ≤ 1 câu / 8–15 s, sự kiện quan trọng nói ngay nhưng cách ≥ 3 s). Lần đầu: hỏi đồng ý chế độ
// cà khịa, rồi hướng dẫn 3 bước (Bỏ qua được; window CustomEvent 'gym-tutorial', xem cuối file). Hoạt ảnh nhân vật mình: anim.js (fx).
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { createCharacter, animateCharacter } from '../world.js';
import { PT_POSE, createGymFx } from './anim.js';
import * as S from './state.js';
import { line, lineIdx, commit, loadLines, setName, setDay, getMode, setMode, modeAsked, MODES, SYS, pick } from './lines.js';
import { themeOf, dowOf } from './theme.js';
import { spotOf, deckOf, inWater, settle, walk } from './ptPath.js';

const WEAK = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
const MAX = WEAK ? 2 : 6, NEAR = 20, IDLE_HOME = 180, IDLE_TALK = 30;
// Chỗ PT đứng cạnh từng loại máy (SPOT), giữ cách chủ ≥ 1 m, tránh mặt nước hồ: ptPath.js (hàm thuần, scripts/check-gym-pt.mjs).
const OFF_KEY = 'gym-robot-off', TUT_KEY = 'gym-pt-tut', SEEN_KEY = 'gym-pt-seen';
const PT_AVATAR = { gender: 'male', skin: '#c98b5a', hairStyle: 'short', hairColor: '#111111', eyes: 'dot', mouth: 'smile', build: 'xbroad', height: 'tall',
  top: 'tshirt', topColor: '#c98b5a', pants: '#111827', shoes: '#f8fafc', gym: 'm4000' }; // áo màu da = cởi trần; gym m4 = nấc 4 Đô con (6 múi)
const ls = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { /* riêng tư */ } return null; };

let css = false;
function addCss() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `.pt-ask{position:fixed;left:50%;bottom:150px;transform:translateX(-50%);z-index:60;background:#fff7ed;color:#7c2d12;border-radius:14px;box-shadow:0 6px 24px #0007;padding:12px 14px 10px;max-width:380px;font:600 14px system-ui,sans-serif}
.pt-ask b{display:block;font-size:12px;color:#c2410c;margin-bottom:4px}.pt-ask .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
.pt-ask button{border:0;border-radius:9px;padding:7px 11px;font:700 13px system-ui,sans-serif;cursor:pointer;background:#fed7aa;color:#7c2d12}.pt-ask button.pri{background:#ea580c;color:#fff}
.pt-ask .x{position:absolute;right:6px;top:4px;background:none;padding:2px 6px;font-size:15px;color:#9a3412}.pt-ask small{display:block;margin-top:6px;font:500 11px system-ui;color:#9a3412}`;
  document.head.appendChild(s);
}

// Dựng 1 PT: nhân vật chuẩn + băng đô / khăn / còi (userData.dynamic như găng) + nhãn tên.
function buildPT() {
  const ch = createCharacter({ id: 'npc-pt', name: 'PT Bảo', role: 'npc', office: '' }, { color: '#dc2626', label: 'PT', short: 'PT' }, { avatar: PT_AVATAR });
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
  const add = (parent, mesh, x, y, z, rx = 0, ry = 0, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.userData.dynamic = true; parent.add(mesh); return mesh; };
  // Băng đô đỏ quanh trán (sọ tâm y 0,2, R 0,24 so với gốc đầu) + mảnh chữ "PT" trước trán.
  add(ch.head, new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.03, 6, 24), std('#dc2626')), 0, 0.27, 0, Math.PI / 2 - 0.12, 0, 0);
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 32; const x = cv.getContext('2d');
  x.fillStyle = '#dc2626'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#fff'; x.font = '900 24px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PT', 32, 18);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  add(ch.head, new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.065), new THREE.MeshBasicMaterial({ map: tex })), 0, 0.3, 0.268, -0.12);
  const b = 1.38 * 1.08; // build xbroad × ngực nấc 4
  add(ch.spine, new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 0.03), std('#f8fafc', { roughness: 0.9 })), 0.2 * b, 0.62, 0.19 * b, 0.25, 0, -0.18); // khăn vắt vai trái (trước ngực)
  add(ch.spine, new THREE.Mesh(new THREE.TorusGeometry(0.17 * b, 0.008, 4, 20, Math.PI), std('#eab308', { metalness: 0.5 })), 0, 0.74, 0.02, Math.PI / 2 + 0.55, 0, Math.PI); // dây còi vàng
  add(ch.spine, new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 10), std('#e5e7eb', { metalness: 0.7, roughness: 0.3 })), 0, 0.55, 0.24 * b, 0, 0, Math.PI / 2); // còi
  if (ch.gear?.abs) ch.gear.abs.visible = true; // 6 múi lộ (cởi trần)
  const tagEl = document.createElement('div'); tagEl.className = 'nametag'; tagEl.style.setProperty('--c', '#dc2626'); tagEl.innerHTML = '<b>💪 PT Bảo</b>'; tagEl.dataset.ini = '💪';
  const wrap = document.createElement('div'); wrap.appendChild(tagEl); const tag = new CSS2DObject(wrap); tag.position.set(0, ch.headTop + 0.2, 0); ch.root.add(tag);
  ch.root.traverse((o) => { o.castShadow = false; });
  return { ch, tag };
}

// inQuest / sink (HUD v4): đang quest thì lời PT không hiện bong bóng mà vào dòng PT ≤ 30 ký tự trong cụm HUD; hộp hỏi / hướng dẫn
//   (.pt-ask) ẩn bằng CSS lúc body.gym-route và không bắt phím (hiện lại sau quest).
export function createCoaches({ scene, dock, inGym, clampXZ, water = null, legDay, me, members, camera, nextSeat, inQuest = () => false, sink = () => {} }) {
  addCss(); loadLines();
  const fx = createGymFx({ scene, weak: WEAK });
  const pool = [];
  const make = () => {
    const { ch, tag } = buildPT();
    const r = { ch, tag, owner: null, pos: new THREE.Vector3(dock.x, 0, dock.z), rotY: dock.face ?? 0, animT: Math.random() * 5, runK: 0, home: true, vis: false, trail: [], last: new THREE.Vector3(), pose: 'ptFlex', poseW: 0, poseT: 0 };
    ch.root.visible = false; scene.add(ch.root); pool.push(r); return r;
  };
  // PT của mình: trạng thái + bong bóng chữ (CSS2D, chỉ máy mình).
  const mine = { out: false, idle: 0, talkedIdle: false, target: null, targetUntil: 0, quietUntil: 0, off: false, lastPos: new THREE.Vector3(), pt: null, pose: null, poseUntil: 0 };
  const bub = document.createElement('div'); bub.className = 'gq-bub'; bub.hidden = true; const bubO = new CSS2DObject(bub);
  let bubUntil = 0;
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.9, 0.6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 1; hit.visible = false;
  const _o = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3();
  const local = (p, rot, x, z) => _o.set(p.x + Math.cos(rot) * x + Math.sin(rot) * z, 0, p.z - Math.sin(rot) * x + Math.cos(rot) * z);
  let tNow = 0;

  // Đích của PT theo chủ: ngồi máy → cạnh máy (ghế tạ: sau đầu ghế); bơi / trên mặt hồ → bờ trên ngang theo chủ; đi / đứng → theo vết, dừng sau vai phải.
  function targetOf(r, m) {
    if (r === mine.pt && mine.target && tNow < mine.targetUntil) return { p: _t.copy(mine.target), face: null };
    const p = m.ch.root.position;
    // Chủ trên mặt hồ (bơi / lặn / đang bay từ bục, cầu xuống): PT đứng bờ trên ngang theo chủ, nhìn theo (không đi trên mặt nước).
    if (water && (m.swimming || (!m.sitting && inWater(p, water, 0.2)))) return { p: _t.copy(deckOf(p, water)).setY(0), face: null };
    if (m.sitting) {
      const s = m.sitting;
      spotOf(s, _t); _t.y = 0;
      return s.pose === 'lift' ? { p: _t, face: s.rot, spot: true } : { p: _t, face: null };
    }
    // Vết chân: chủ đi được thì PT đi lại đúng chỗ đó (ít xuyên máy hơn đi thẳng).
    if (p.distanceToSquared(r.last) > 0.0625) { r.trail.push(r.last.copy(p).clone()); if (r.trail.length > 40) r.trail.shift(); }
    while (r.trail.length && r.trail[0].distanceToSquared(r.pos.clone().setY(0)) < 0.09) r.trail.shift();
    const dOwner = Math.hypot(p.x - r.pos.x, p.z - r.pos.z);
    if (r.trail.length > 2 && dOwner > 1.5) return { p: _t.copy(r.trail[0]).setY(0), face: null };
    r.trail.length = 0;
    return { p: _t.copy(local(p, m.ch.root.rotation.y, -0.6, -1.0)), face: null };
  }
  // Tư thế đứng yên của PT (máy khác cũng tự suy): mình theo sự kiện; còn lại theo chỗ đứng.
  function poseOf(r, tg) {
    if (r === mine.pt && mine.pose && tNow < mine.poseUntil) return mine.pose;
    if (!r.owner) return 'ptFlex';
    if (tg?.spot) return 'ptSpot';
    if (r.owner.sitting) return Math.floor((tNow + r.animT) / 4) % 3 === 2 ? 'ptClap' : 'ptHips';
    return 'ptHips';
  }
  const setPose = (p, sec) => { mine.pose = p; mine.poseUntil = tNow + sec; };

  function frame(t, dt) {
    tNow = t;
    const m0 = me(), list = members();
    if (m0) {
      const p = m0.ch.root.position, inside = inGym(p);
      const moved = p.distanceToSquared(mine.lastPos) > 1e-4; mine.lastPos.copy(p);
      mine.idle = moved || m0.sitting || m0.swimming ? 0 : mine.idle + dt;
      if (mine.idle === 0) mine.talkedIdle = false;
      if (inside && mine.out && !mine.talkedIdle && mine.idle > IDLE_TALK) { mine.talkedIdle = true; say(line('idle'), {}); setPose('ptHips', 3); }
      const want = inside && !mine.off && mine.idle < IDLE_HOME;
      if (want !== mine.out) { mine.out = want; if (!want && inside && !mine.off) say(pick(SYS.home), { force: true }); if (want) onOut(); }
    }
    const cam = camera.position, n2 = NEAR * NEAR;
    const owners = list.filter((m) => m !== m0 && inGym(m.ch.root.position) && m.ch.root.position.distanceToSquared(cam) < n2).sort((a, b) => a.ch.root.position.distanceToSquared(cam) - b.ch.root.position.distanceToSquared(cam));
    if (m0 && mine.out) owners.unshift(m0);
    owners.length = Math.min(owners.length, MAX);
    for (const r of pool) if (r.owner && !owners.includes(r.owner)) { r.owner = null; r.home = true; r.trail.length = 0; }
    for (const m of owners) if (!pool.some((r) => r.owner === m)) {
      const r = pool.find((x) => !x.owner && !x.vis) || pool.find((x) => !x.owner) || (pool.length < MAX ? make() : null);
      if (r) { r.owner = m; r.home = false; r.trail.length = 0; r.last.copy(m.ch.root.position); if (!r.vis) { r.pos.set(dock.x, 0, dock.z); } }
    }
    const mr = (m0 && pool.find((r) => r.owner === m0)) || null;
    if (mr !== mine.pt) { if (mine.pt) { mine.pt.ch.root.remove(bubO, hit); bub.hidden = true; } mine.pt = mr; hit.visible = !!mr; if (mr) { bubO.position.set(0, mr.ch.headTop + 0.55, 0); mr.ch.root.add(bubO, hit); } }
    let homeTaken = false;
    for (const r of pool) {
      if (!r.owner && r.home && !r.vis) continue;
      const tg = r.owner ? targetOf(r, r.owner) : { p: _t.set(dock.x, 0, dock.z), face: dock.face ?? 0 };
      const owner = r.owner?.ch.root.position;
      if (r.owner) { clampXZ(tg.p); settle(tg.p, owner, r.pos, water); } // đích cách chủ ≥ 1 m, ngoài mặt nước
      _d.copy(tg.p).sub(r.pos); _d.y = 0;
      const dist = _d.length();
      if (r.owner && dist > 14) { r.pos.copy(tg.p); _d.set(0, 0, 0); } // chủ dịch chuyển xa (lướt tới cửa / dịch chuyển): PT tới luôn
      const far = dist > 3, vmax = far ? 5.2 : 2.0, v = Math.min(vmax, dist * 3);
      const walking = dist > 0.12;
      if (walking) { const px = r.pos.x, pz = r.pos.z, w = walk(r.pos, tg.p, owner, water, v, dt); _d.set(w.wx - px, 0, w.wz - pz); } // đi bộ vòng quanh thân chủ / góc hồ, không dịch thẳng chồng lên
      // Về góc PT: tới nơi mà góc đã có PT khác đứng thì biến mất.
      if (!r.owner && dist < 0.15) { if (homeTaken || r !== pool.find((x) => !x.owner && x.vis)) { r.vis = false; r.ch.root.visible = false; continue; } homeTaken = true; }
      r.vis = true; r.ch.root.visible = true;
      const face = walking ? Math.atan2(_d.x, _d.z) : tg.face != null ? tg.face : owner ? Math.atan2(owner.x - r.pos.x, owner.z - r.pos.z) : r.rotY;
      let df = face - r.rotY; df = Math.atan2(Math.sin(df), Math.cos(df)); r.rotY += df * Math.min(1, dt * 8);
      r.runK += ((walking && v > 2.6 ? 1 : 0) - r.runK) * Math.min(1, dt * 6);
      r.animT += dt * (walking ? 1 + r.runK * 0.6 : 1);
      r.ch.root.position.set(r.pos.x, 0, r.pos.z); r.ch.root.rotation.y = r.rotY;
      animateCharacter(r.ch, 'walker', r.animT, walking, false, r.runK);
      const pose = walking ? null : poseOf(r, tg);
      if (pose !== r.pose) { r.pose = pose; r.poseW = 0; }
      if (pose) { r.poseW = Math.min(1, r.poseW + dt * 4); PT_POSE[pose](r.ch, r.poseW, t + r.animT); }
    }
    if (bubUntil && performance.now() > bubUntil) { bub.hidden = true; bubUntil = 0; }
  }

  // ---- Nói (chỉ PT của mình, chữ chỉ ở máy này) ----
  let lastAny = -1e9, lastForce = -1e9, gap = 10_000;
  function say(text, { force = false, sec = 4 } = {}) {
    if (!mine.pt || !text || mine.off || performance.now() < mine.quietUntil) return false;
    const now = performance.now();
    if (force ? now - lastForce < 3000 : now - lastAny < gap) return false;
    lastAny = now; if (force) lastForce = now; gap = 8000 + Math.random() * 7000;
    commit(text);
    if (inQuest()) { sink(text); return true; }
    bub.textContent = text; bub.hidden = false; bubUntil = now + sec * 1000; return true;
  }
  const later = (fn, ms) => setTimeout(() => { if (mine.out) fn(); }, ms);

  // ---- Ra khỏi góc (vào gym): tên, ngày / thứ / tâm trạng, quay lại sau nghỉ, hỏi đồng ý lần đầu, hướng dẫn lần đầu, ngày chủ đề ----
  let askedToday = '';
  function onOut() {
    const m0 = me(), plan = S.todayPlan(), day = plan.dayNo;
    setName(m0?.def?.name);
    setDay({ dow: dowOf(day), legDay: plan.legDay, hour: new Date().getHours(), track: S.tier(m0?.avatar).track });
    const seen = ls(SEEN_KEY); if (seen !== day) { setDay({ comeback: Number.isFinite(seen) ? day - seen : 0 }); ls(SEEN_KEY, day); } else setDay({ comeback: 0 });
    if (!modeAsked()) later(() => askMode(), 1800);
    else if (!ls(TUT_KEY)) later(() => tutorial(), 1800);
    if (askedToday !== plan.day) { askedToday = plan.day; const th = themeOf(day); if (getMode() !== 'quiet') later(() => say(`Hôm nay ${th.icon} ${th.label}${th.types.length ? ': trạm chủ đề ×2 sao tuần!' : ': trạm nào cũng được, quẩy thôi!'}${th.boss ? ' Boss bao cát máu ×1,5 🥊' : ''}`, { force: true, sec: 5 }), 6500); }
  }

  // ---- Hộp hỏi (đồng ý cà khịa / hướng dẫn): DOM cố định ở dưới giữa màn ----
  let panel = null, panelKey = null;
  function closePanel() { panel?.remove(); panel = null; if (panelKey) { removeEventListener('keydown', panelKey, true); panelKey = null; } }
  function showPanel(title, text, buttons, { onClose, space } = {}) {
    closePanel();
    panel = document.createElement('div'); panel.className = 'pt-ask';
    panel.innerHTML = `<button class="x" aria-label="Đóng">×</button><b>${title}</b><div class="tx"></div><div class="row"></div>`;
    panel.querySelector('.tx').textContent = text;
    const row = panel.querySelector('.row');
    buttons.forEach(([label, fn], i) => { const b = document.createElement('button'); b.textContent = label; if (i === 0) b.className = 'pri'; b.onclick = (e) => { e.stopPropagation(); closePanel(); fn(); }; row.appendChild(b); });
    panel.querySelector('.x').onclick = (e) => { e.stopPropagation(); closePanel(); onClose?.(); };
    panelKey = (e) => {
      if (e.target.closest?.('input, textarea, select') || document.body.classList.contains('gym-route')) return; // đang quest: hộp ẩn, phím thuộc mini game
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closePanel(); onClose?.(); }
      else if (space && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); e.stopImmediatePropagation(); closePanel(); space(); }
    };
    addEventListener('keydown', panelKey, true);
    document.body.appendChild(panel);
  }
  function askMode() {
    const q = lineIdx('consent_q', 0) || 'Anh PT cà khịa kiểu bạn bè nha {ten}, chịu không?';
    const ans = (i) => { const k = ['strong', 'light', 'cheer'][i]; setMode(k); const a = lineIdx('consent', i) || ['Ok chơi tới bến!', 'Hiểu rồi, anh nói nhẹ thôi.', 'Rõ, anh chỉ vỗ tay thôi!'][i]; say(a, { force: true, sec: 4 }); setPose(i === 2 ? 'ptClap' : 'ptThumb', 2); if (!ls(TUT_KEY)) later(() => tutorial(), 4500); };
    setPose('ptHips', 8);
    showPanel('💪 PT Bảo', q, [['Chịu luôn 😎', () => ans(0)], ['Nhẹ thôi', () => ans(1)], ['Chỉ cổ vũ', () => ans(2)]], { onClose: () => { setMode('light'); if (!ls(TUT_KEY)) later(() => tutorial(), 1500); } });
  }

  // Hướng dẫn 3 bước (13.2): 1 chỉ thẻ giáo án · 2 dẫn tới một trạm "đi lại gần máy là tập được" (Space là phím tương tác mặc định, không ghi chữ) · 3 đứng cạnh máy "Làm theo nút sáng nha!".
  const TUT = [
    ['Thẻ giáo án', 'Đây là giáo án hôm nay: 5 trạm. Xong 3 trạm là giữ lửa 🔥, đủ 5 là ⚡ đầy!', 'ptPoint'],
    ['Lại gần máy', 'Máy sáng vòng cam là trạm hôm nay. Ghé máy sáng lên, đi lại gần máy là tập được nha!', 'ptPoint'],
    ['Làm theo nút sáng', 'Vào máy rồi thì làm theo nút sáng, đúng nhịp là có sao ⭐. Anh đứng cạnh cổ vũ!', 'ptThumb'],
  ];
  const tutEv = (detail) => { try { dispatchEvent(new CustomEvent('gym-tutorial', { detail: { src: 'pt', ...detail } })); } catch { /* không có DOM */ } };
  function tutorial(step = 1) {
    if (!mine.pt) return;
    const done = (skipped) => { ls(TUT_KEY, 1); closePanel(); mine.targetUntil = 0; tutEv({ step: 0, done: true, skipped: !!skipped }); };
    if (step > TUT.length) { done(false); say('Vậy thôi đó, tập nào! 💪', { force: true }); return; }
    const [title, text, pose] = TUT[step - 1];
    tutEv({ step });
    setPose(pose, 30);
    if (step === 2) { const s = nextSeat?.(); if (s) { mine.target = local(s, s.rot ?? 0, 0.95, 0.35).clone(); mine.targetUntil = tNow + 25; } }
    showPanel(`💪 PT Bảo · ${step}/3 · ${title}`, text, [[step < 3 ? 'Tiếp ›' : 'Bắt đầu tập!', () => tutorial(step + 1)], ['Bỏ qua', () => done(true)]], { onClose: () => done(true), space: () => tutorial(step + 1) });
    panel?.insertAdjacentHTML('beforeend', '<small>Enter: tiếp · Esc: bỏ qua</small>');
  }
  // dev 1 (hoặc nơi khác) gọi lại hướng dẫn: dispatchEvent(new CustomEvent('gym-tutorial', { detail: { cmd: 'start' } })).
  const onTut = (e) => { if (e.detail?.cmd === 'start') { ls(TUT_KEY, 0); tutorial(1); } };
  addEventListener('gym-tutorial', onTut);

  // ---- Kết quả lượt / checkin (state.js onChange): biểu cảm + câu theo sự kiện ----
  let fails = 0;
  const offState = S.onChange((e) => {
    if (e.kind === 'progress' && e.type !== 'circuit') {
      if (!e.ok) { fails++; fx.play('slump'); setPose('ptShake', 2.5); if (fails >= 2) later(() => say(line('lazy'), {}), 6500); }
      else { fails = 0; const stars = S.progress().done[e.type] || 0; fx.play(stars >= 3 ? 'cheer' : 'yes'); setPose(stars >= 3 ? 'ptPat' : 'ptThumb', 3); if (stars >= 3 && mine.pt) { const m0 = me(); if (m0?.sitting) { mine.target = local(m0.sitting, m0.sitting.rot, 0.55, 0.25).clone(); mine.targetUntil = tNow + 3; } } }
    } else if (e.kind === 'checkin' && e.frozen?.length) later(() => say(line('freeze'), { force: true }), 4000);
  });

  // ---- Menu bấm PT (index.js thêm 2 mục mẹo / dẫn đường phía trước) ----
  function menuItems(openCard) {
    const mode = getMode();
    return [
      ['🔇 Im 10 phút', () => { say(pick(SYS.quiet), { force: true, sec: 2 }); setTimeout(() => api.quiet(10 * 60_000), 1500); }],
      ['🙈 Tắt PT hôm nay', () => { say(pick(SYS.off), { force: true, sec: 2 }); ls(OFF_KEY, S.todayPlan().day); setTimeout(() => api.setOff(true), 1200); }],
      ['📖 Xem lại hướng dẫn', () => { ls(TUT_KEY, 0); tutorial(1); }],
      ...(openCard ? [['📋 Thẻ gym', openCard]] : []),
      ...MODES.map(([k, label]) => [`${k === mode ? '✓' : '  '} ${label}`, () => { setMode(k); say(k === 'quiet' ? 'Ok, anh nói ít thôi.' : k === 'cheer' ? 'Rõ, từ giờ chỉ cổ vũ!' : k === 'strong' ? 'Chơi tới bến nha! 😎' : 'Ok, khịa nhẹ thôi.', { force: true, sec: 2 }); }]),
    ];
  }

  fx.onSuper = () => { setPose('ptClap', 1.1); setTimeout(() => setPose('ptFlex', 1.5), 1100); setTimeout(() => say(line('finish'), { force: true }), 900); }; // SIÊU CÚ ĐẤM: PT vỗ tay rồi gồng (13.6b)
  const api = {
    frame(t, dt) { frame(t, dt); },
    say, hit, fx, menuItems,
    get out() { return mine.out; },
    // Dẫn đường / đứng trước máy: PT đi (chạy nếu xa) tới đích tạm rồi chỉ tay.
    goTo(x, z, sec = 8, seat = null) { mine.target = seat ? new THREE.Vector3().copy(spotOf(seat)).setY(0) : new THREE.Vector3(x, 0, z); mine.targetUntil = tNow + sec; setPose('ptPoint', sec); },
    front(seat, sec = 5) { setPose('ptPoint', Math.min(sec, 3)); },
    release() { mine.targetUntil = 0; },
    blink() { const m0 = me(); if (m0?.sitting?.pose === 'box') fx.punch(m0); },
    happy() { if (!fx.clip) fx.play('yes'); setPose('ptClap', 1.2); say(line('perfect'), {}); api.onPerfect?.(); }, // Perfect: index.js gọi; onPerfect = extras.perfect (combo lên hạng)
    worry() { setPose('ptShake', 1.6); },
    quiet(ms) { bub.hidden = true; mine.quietUntil = performance.now() + ms; },
    setOff(on) { mine.off = on; if (on) bub.hidden = true; },
    get off() { return mine.off; },
    count: () => pool.filter((r) => r.vis).length,
    get pts() { return pool; }, // chỉ để QA soi (window.__gymDbg.coach.pts ở localhost)
    tutorial: () => tutorial(1),
    dispose() { for (const r of pool) scene.remove(r.ch.root); bub.remove(); closePanel(); removeEventListener('gym-tutorial', onTut); offState?.(); fx.dispose(); },
  };
  return api;
}
// Hợp đồng sự kiện (window CustomEvent) với phần của dev 1:
//   'gym-tutorial' { src: 'pt', step: 1 | 2 | 3 }      PT phát khi đang ở bước n (bước 1 tô sáng thẻ giáo án, bước 2 tô sáng nhãn máy).
//   'gym-tutorial' { src: 'pt', step: 0, done, skipped } hướng dẫn xong / bị bỏ qua (cờ máy 'gym-pt-tut').
//   'gym-tutorial' { cmd: 'start' }                     nơi khác gọi PT chạy lại hướng dẫn.
//   'gym-move' { move }                                 anim.js diễn đòn (jab / cross / hook / upper / dodge / block / stagger / squatJump / lockKnee / drop / cheer).
