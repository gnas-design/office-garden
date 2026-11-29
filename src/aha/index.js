// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 💡 Aha, trợ lý SangLN: robot bay trong văn phòng, BƯỚC 1 kịch bản, backlog #41, decisions #109.
// Chunk lười (main.js nạp sau 10 s). 0 Convex, 0 Worker.: MỘT Aha cho cả văn phòng, mượn theo lượt 5 phút (turn.js): bấm khi rảnh = mượn
// Aha bay sát người mượn, nhắc task, quét phân cùng. Mạng: chỉ act 'aha' / 'aha:off' trong tin pos sẵn có (≤ 1 tin / 5 s); vị trí Aha mỗi máy tự dựng từ
// vị trí nhân vật người mượn (0 tin thêm). Không relay (rớt / hết hạn mức): mỗi máy tự chạy Aha như bản cũ. Hình: createRobot (src/aha/robot.js), mắt texture 64 × 32.
// - Bay vòng 8 điểm theo A* sẵn có (nav.path, né tường / vật cao như người) ở độ cao 1,3 m, làm mượt Catmull-Rom, 2,4 m/s, dừng 40–90 s mỗi điểm.
// - Chào thưa: mình trong 5 m + đứng yên ≥ 3 s, ≤ 1 lần / 10 phút, ≤ 4 lần / ngày mỗi máy (localStorage), không chào khi đang game / overlay.
// - Hộp chat nổi góc phải dưới: 4 chip, luật từ khoá (brain.js, chunk con nạp lười lần đầu mở hộp / sắp chào), nút Góp ý (bước 1 lưu trên máy, tối đa 20).
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { createRobot, paintMerge } from './robot.js';
import { createTurn, mmss, TURN_MS, SEND_GAP_MS } from './turn.js';
import { injectCss } from '../css/inject.js';
import { setMeBtn } from '../mebtn.js';

// QA local (chỉ localhost): ?ahafast = dừng 1–2 s mỗi điểm, bay ×4; ?ahaturn=<giây> = lượt mượn ngắn để thử hết giờ.
const LOCAL = /^(localhost|127\.)/.test(location.hostname), Q = new URLSearchParams(location.search), FAST = LOCAL && Q.has('ahafast'), TURN = (LOCAL && +Q.get('ahaturn')) * 1000 || TURN_MS;
const FOLLOW_D = 0.9, SWEEP_R = 1.8, SOLO_R = 1.5, FOLLOW_V = 7;
const FLY_Y = 1.3, SPEED = FAST ? 9.6 : 2.4, SCALE = 0.45 / 0.4, DWELL = FAST ? [1, 2] : [40, 90], GREET_R = 5, GREET_STILL = 3, GREET_GAP_MS = 10 * 60_000, GREET_DAY = 4, NEAR = 1.2, BUBBLE_S = 5;
const WEAK = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
const K_GREET = 'aha-greet', K_HIDE = 'aha-hide', K_FB = 'aha-gopy', FB_MAX = 20;
const vnDay = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* chế độ riêng tư */ } } };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const V = (x = 0, z = 0) => new THREE.Vector3(x, 0, z);
const angTo = (a, b, k) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * k; };

const CSS = `.aha-name{font:600 11px system-ui;color:#fff;background:#7c3aed;padding:1px 7px;border-radius:9px;white-space:nowrap;pointer-events:none;box-shadow:0 1px 4px #0005}
.aha-bub{max-width:230px;font:13px/1.35 system-ui;color:#1e293b;background:#fff;border:2px solid #a78bfa;padding:6px 10px;border-radius:12px;pointer-events:none;box-shadow:0 3px 10px #0003}
.aha-box{position:fixed;right:72px;bottom:64px;width:360px;height:480px;max-height:calc(100vh - 90px);z-index:60;display:flex;flex-direction:column;background:#0f172aef;color:#e2e8f0;border:1px solid #7c3aed;border-radius:14px;box-shadow:0 8px 30px #0008;font:13px/1.4 system-ui;overflow:hidden}
.aha-box[hidden]{display:none}.aha-box header{display:flex;align-items:center;gap:6px;padding:8px 10px;background:#4c1d95}.aha-box header b{flex:1;min-width:0;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aha-box button{font:inherit;cursor:pointer;border:0;border-radius:8px;padding:4px 9px;background:#334155;color:#e2e8f0}.aha-box button:hover{background:#475569}
.aha-chips{display:flex;flex-wrap:wrap;gap:5px;padding:8px 10px 4px}.aha-chips button{background:#312e81;border-radius:12px;font-size:12px}
.aha-log{flex:1;overflow-y:auto;padding:6px 10px;display:flex;flex-direction:column;gap:6px}
.aha-m{max-width:88%;padding:6px 10px;border-radius:11px;white-space:pre-line;word-wrap:break-word}.aha-m.me{align-self:flex-end;background:#2563eb;color:#fff}.aha-m.bot{align-self:flex-start;background:#1e293b;border:1px solid #334155}
.aha-acts{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.aha-acts button{font-size:12px;background:#4338ca}.aha-acts .tk{background:#0e7490;text-align:left}
.aha-in{display:flex;gap:6px;padding:6px 10px}.aha-in input{flex:1;min-width:0;font:inherit;padding:6px 9px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#fff}.aha-in button{background:#7c3aed}
.aha-fbb{margin:0 10px 9px;background:#78350f!important}.aha-fb textarea{width:100%;box-sizing:border-box;height:84px;margin:6px 0;font:inherit;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#fff;padding:6px}
.aha-tm{font:600 12px system-ui;color:#fde68a}.aha-st{padding:5px 10px;background:#312e81;font-size:12px;color:#c7d2fe}.aha-fb .on{background:#a16207}.aha-fb small{display:block;color:#94a3b8;font-size:11px}`;

// net: { people() → Map tên → tin pos (null = không relay), act() / setAct(a): me.act, sendPos() }; who(tên) → root nhân vật; poops() → [{ x, z, solo }] (Vườn Pet đã nạp);
// cleanSolo(x, z): bấm thay lệnh dọn cục 1 người sẵn có (garden); btn: nút #meAha.
export function mountAha({ scene, nav, actionHits, me, meName, myTasks, busy, points, go, openTask, zoneName, dirty, net, who, poops, cleanSolo, btn, baseY = () => 0 }) {
  injectCss('aha', CSS);
  // ---------- Hình ----------
  const bot = createRobot({ body: '#f8fafc', dark: '#020617', limb: '#cbd5e1', eye: '#64748b', eyes: false, splitArms: true,
    extra: [[new THREE.TorusGeometry(0.2, 0.012, 6, 28), '#3b82f6', 0, -0.01, 0, Math.PI / 2, 0, 0]] }); // viền xanh nhấn ngang eo
  const root = bot.group; root.scale.setScalar(SCALE); scene.add(root);
  const fc = document.createElement('canvas'); fc.width = 64; fc.height = 32; const fx = fc.getContext('2d');
  const faceTex = new THREE.CanvasTexture(fc); faceTex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: faceTex, transparent: true }));
  face.position.set(0, 0.02, bot.R + 0.006); root.add(face);
  let faceKey = '';
  function drawFace(kind, look = 0) {
    const key = kind + '|' + Math.round(look); if (key === faceKey) return; faceKey = key;
    fx.clearRect(0, 0, 64, 32); fx.strokeStyle = fx.fillStyle = '#67e8f9'; fx.lineWidth = 3; fx.lineCap = 'round';
    for (const cx of [20 + look, 44 + look]) {
      fx.beginPath();
      if (kind === 'blink' || kind === 'sleepy') { fx.moveTo(cx - 6, 17); fx.lineTo(cx + 6, 17); }
      else if (kind === 'happy') { fx.moveTo(cx - 6, 19); fx.lineTo(cx, 12); fx.lineTo(cx + 6, 19); }
      else if (kind === 'listen') fx.arc(cx, 16, 5, 0, Math.PI * 2);
      else if (kind === 'oops') { const s = cx < 32 ? 1 : -1; fx.moveTo(cx - 5 * s, 10); fx.lineTo(cx + 5 * s, 16); fx.lineTo(cx - 5 * s, 22); }
      else { fx.roundRect(cx - 3, 9, 6, 14, 3); fx.fill(); continue; }
      fx.stroke();
    }
    if (kind === 'sleepy') { fx.font = 'bold 9px sans-serif'; fx.fillText('z', 55, 9); }
    faceTex.needsUpdate = true;
  }
  drawFace('idle');
  // Vệt sáng đáy (bỏ ở máy yếu) + bóng tròn mờ trên sàn (decal, không shadow map).
  const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d'), rg = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(0,0,0,.55)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); gx.fillStyle = rg; gx.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.025; scene.add(shadow);
  let thrust = null;
  if (!WEAK) { thrust = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); thrust.rotation.x = Math.PI / 2; thrust.position.y = -bot.R - 0.05; root.add(thrust); }
  // Tia quét (trò ở điểm dừng): nón xanh mờ chiếu xuống sàn 1 s, tạo khi cần.
  let beam = null;
  const BULB_ON = new THREE.Color('#fde047'), BULB_OFF = new THREE.Color('#64748b');
  // Nhãn tên tím + bong bóng chữ (CSS2D, vẽ cùng nhãn người).
  const name = new CSS2DObject(el('div', 'aha-name', 'Aha · trợ lý SangLN')); name.position.y = 0.42; root.add(name);
  const bubEl = el('div', 'aha-bub'), bub = new CSS2DObject(bubEl); bub.position.y = 0.68; bub.visible = false; root.add(bub);
  // Vùng bấm (vô hình, raycaster vẫn trúng): bấm robot là mở chat.
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.userData.action = () => open(); hit.userData.title = '💡 Aha · bấm để hỏi'; scene.add(hit); actionHits.push(hit);

  // ---------- Bay ----------
  const pos = V(), at = V(); let yaw = 0, roll = 0, pitch = 0, bobT = Math.random() * 9, t = 0;
  let wp = Math.floor(Math.random() * points.length), mode = 'dwell', dwellLeft = 2, trick = null, route = null, faceUntil = 0, faceTmp = 'idle', bulbUntil = 0, waveUntil = 0, bubUntil = 0, nextBlink = 3, blinkUntil = 0;
  { const p = points[wp]; pos.set(p.x, 0, p.z); }
  // Đường bay: A* trên lưới nav (né tường, cửa, vật cao) rồi Catmull-Rom qua các nút; ease vào / ra.
  function planTo(x, z, done) {
    const pts = nav.path(pos.clone(), V(x, z));
    if (!pts?.length) { route = null; done?.(false); return false; }
    const arr = [pos.clone()];
    for (const q of pts) { const v = V(q.x, q.z); if (v.distanceTo(arr.at(-1)) > 0.3) arr.push(v); }
    if (arr.length < 2) { route = null; done?.(true); return true; }
    const curve = new THREE.CatmullRomCurve3(arr, false, 'centripetal');
    route = { curve, len: curve.getLength(), s: 0, v: 0, done };
    return true;
  }
  const nextWp = () => { wp = (wp + 1) % points.length; const p = points[wp]; mode = 'fly'; if (!planTo(p.x, p.z, arrived)) { mode = 'dwell'; dwellLeft = 3; } };
  let visited = 0, clips = 0; // clips: số khung (chỉ ?ahafast) tâm robot lọt vào vật cản nav, để QA kiểm không xuyên tường
  function arrived() { visited++; mode = 'dwell'; dwellLeft = DWELL[0] + Math.random() * (DWELL[1] - DWELL[0]); trick = Math.random() < 0.6 ? { at: dwellLeft * (0.3 + Math.random() * 0.4), kind: ['spin', 'beam', 'shake'][Math.floor(Math.random() * 3)], t: -1 } : null; }
  const resume = () => { const p = points[wp]; mode = 'fly'; if (!planTo(p.x, p.z, arrived)) arrived(); };
  function stepRoute(dt, vmax = SPEED) {
    const r = route; if (!r) return true;
    const left = r.len - r.s; r.v = Math.min(vmax, r.v + dt * (vmax > SPEED ? 8 : 2.4), Math.max(0.5, left * 1.6)); r.s += r.v * dt;
    const u = Math.min(1, r.s / r.len), p = r.curve.getPointAt(u), tg = r.curve.getTangentAt(u);
    pos.set(p.x, 0, p.z); if (FAST && nav.hits(p.x, p.z, 0.02)) clips++; yaw = angTo(yaw, Math.atan2(tg.x, tg.z), Math.min(1, dt * 5)); pitch += (Math.min(1, r.v / SPEED) * 0.14 - pitch) * Math.min(1, dt * 4);
    if (u >= 1) { route = null; r.done?.(true); return true; }
    return false;
  }
  const meXZ = () => { const p = me(); return p ? V(p.x, p.z) : null; };
  const nearMe = (m) => { const d = pos.clone().sub(m); d.y = 0; if (d.lengthSq() < 0.01) d.set(0, 0, 1); return m.clone().add(d.setLength(NEAR)); };

  // ---------- Chào thưa ----------
  let lastMe = null, stillSince = 0, lastGreetCheck = 0;
  function greetAllowed() {
    const g = ls.get(K_GREET, {}), today = vnDay();
    if (g.d !== today) return { first: true, ok: true };
    return { first: false, ok: (g.n || 0) < GREET_DAY && Date.now() - (g.at || 0) >= GREET_GAP_MS };
  }
  function noteGreet() { const g = ls.get(K_GREET, {}), today = vnDay(); ls.set(K_GREET, { d: today, n: (g.d === today ? g.n || 0 : 0) + 1, at: Date.now() }); }
  function say(text, s = BUBBLE_S) { bubEl.textContent = text; bub.visible = true; bubUntil = t + s; bulbUntil = t + s; dirty(); }
  // Lớp phủ đang mở (Photobooth, album, bảng TOP, Cập nhật…): con trực tiếp của body, position fixed, phủ > 60 % màn. Chỉ xét khi đã đủ điều kiện khác (hiếm).
  const overlayOpen = () => [...document.body.children].some((e) => { if (e.id === 'stage' || e === box || e.hidden) return false; const cs = getComputedStyle(e); return cs.position === 'fixed' && e.offsetWidth > innerWidth * 0.6 && e.offsetHeight > innerHeight * 0.6 && cs.pointerEvents !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05; });
  let Bm = null, Bp = null; // brain.js (42 luật + 20 câu đùa ≈ 6 KB gzip): chunk con, chỉ nạp khi mở hộp chat hoặc sắp chào
  const brain = () => (Bp ||= import('./brain.js').then((m) => (Bm = m), () => { Bp = null; }));
  function tryGreet() {
    if (hiddenToday || boxOpen || t < quietUntil || (mode !== 'fly' && mode !== 'dwell') || busy() || document.hidden) return;
    const m = meXZ(); if (!m || t - stillSince < GREET_STILL || pos.distanceTo(m) > GREET_R) return;
    const g = greetAllowed(); if (!g.ok || overlayOpen()) return;
    if (!Bm) { brain(); return; } // nạp câu chào, lần kiểm sau (0,5 s) mới chào
    noteGreet(); mode = 'greet';
    const tgt = nearMe(m), line = Bm.greetLine(g.first, { tasks: myTasks() });
    const hello = () => { mode = 'greeting'; faceTmp = 'happy'; faceUntil = t + BUBBLE_S; waveUntil = t + 2.2; say(line); greetEnd = t + BUBBLE_S; };
    if (!planTo(tgt.x, tgt.z, hello)) hello();
  }
  let greetEnd = 0;

  // ---------- Ẩn hôm nay ----------
  let hiddenToday = ls.get(K_HIDE, '') === vnDay();
  function setShown(on) { root.visible = shadow.visible = hit.visible = name.visible = on; if (!on) bub.visible = false; dirty(); }
  setShown(!hiddenToday);

  // ---------- Hộp chat ----------
  let boxOpen = false, quietUntil = 0; // quietUntil: vừa trò chuyện xong thì 10 phút không chào lại
  const box = el('div', 'aha-box'); box.hidden = true;
  const head = el('header'); head.append(el('b', '', '💡 Aha · trợ lý SangLN'));
  const hideB = el('button', '', '🙈 Ẩn hôm nay'), xB = el('button', '', '✕'), tmB = el('span', 'aha-tm'), retB = el('button', '', 'Trả Aha'); hideB.title = 'Ẩn robot Aha tới hết hôm nay (lưu trên máy này)'; xB.title = 'Đóng (Esc), Aha vẫn đi cùng tới hết lượt'; retB.title = 'Trả Aha sớm cho người khác mượn';
  tmB.hidden = retB.hidden = true; head.append(tmB, retB, hideB, xB);
  const chips = el('div', 'aha-chips');
  const log = el('div', 'aha-log');
  const form = el('form', 'aha-in'), input = el('input'); input.maxLength = 200; input.placeholder = 'Hỏi Aha… (vd. "cách ngồi", "vườn pet")'; form.append(input, el('button', '', 'Gửi'));
  const fbB = el('button', 'aha-fbb', '📝 Góp ý / báo lỗi');
  const stEl = el('div', 'aha-st'); stEl.hidden = true;
  box.append(head, stEl, chips, log, form, fbB); document.body.append(box);
  // Gõ trong hộp: không để phím lọt ra văn phòng (WASD đi, Space vào game / dọn phân, Esc đóng panel, / mở chat…).
  box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  box.addEventListener('keyup', (e) => { if (e.target !== box) e.stopPropagation(); });
  const push = (cls, text) => { const m = el('div', 'aha-m ' + cls, text); log.append(m); log.scrollTop = log.scrollHeight; return m; };
  function botSay(r) {
    const m = push('bot', r.t), acts = el('div', 'aha-acts');
    if (r.tasks) for (const tk of myTasks().slice(0, 8)) { const b = el('button', 'tk', `${tk.id} · ${String(tk.title || '').slice(0, 42)}`); b.title = tk.title || tk.id; b.onclick = () => openTask(tk.id); acts.append(b); }
    for (const [label, key] of r.go || []) { const b = el('button', '', '🧭 ' + label); b.title = 'Dẫn tôi đi'; b.onclick = () => { go(key); }; acts.append(b); }
    if (r.fb) { const b = el('button', '', '📝 Ghi thành góp ý'); b.onclick = () => feedback(); acts.append(b); }
    if (acts.childElementCount) m.append(acts);
    bulbUntil = t + 0.7; faceTmp = r.id === 'unknown' ? 'oops' : 'happy'; faceUntil = t + 1.2;
    log.scrollTop = log.scrollHeight;
  }
  function ask(shown, q = shown) { if (!String(q).trim()) return; push('me', shown); brain().then((m) => m && botSay(m.answer(q, { name: meName(), tasks: myTasks() }))); }
  form.onsubmit = (e) => { e.preventDefault(); const q = input.value.trim().slice(0, 200); input.value = ''; if (q) ask(q); };
  fbB.onclick = () => feedback();
  xB.onclick = () => close();
  hideB.onclick = () => { giveBack(); ls.set(K_HIDE, vnDay()); hiddenToday = true; close(); setShown(false); };
  retB.onclick = () => giveBack('Dạ em về chỗ nha 👋');
  function feedback() {
    const card = el('div', 'aha-m bot aha-fb'); card.append(el('b', '', '📝 Góp ý cho app'));
    const types = el('div', 'aha-acts'); let kind = '🐞 Lỗi';
    for (const k of ['🐞 Lỗi', '✨ Cải tiến', '💬 Khác']) { const b = el('button', k === kind ? 'on' : '', k); b.type = 'button'; b.onclick = () => { kind = k; for (const x of types.children) x.classList.toggle('on', x === b); }; types.append(b); }
    const ta = el('textarea'); ta.maxLength = 500; ta.placeholder = 'Anh / chị muốn góp ý gì? (tối đa 500 ký tự)';
    const p = me(), info = { name: meName() || '(chưa đăng nhập)', at: new Date().toLocaleString('vi-VN'), zone: p ? zoneName(p) : '', ua: (navigator.userAgent.match(/(Edg|Chrome|Firefox|Safari)\/[\d.]+/) || [navigator.userAgent.slice(0, 40)])[0] };
    const send = el('button', '', 'Gửi'), cancel = el('button', '', 'Huỷ'); send.type = cancel.type = 'button'; send.style.background = '#7c3aed';
    const row = el('div', 'aha-acts'); row.append(send, cancel);
    card.append(types, ta, el('small', '', `Tự đính kèm: ${info.name} · ${info.at} · ${info.zone || 'văn phòng'} · ${info.ua}`), el('small', '', '(bản thử: góp ý đang lưu trên máy bạn)'), row);
    log.append(card); log.scrollTop = log.scrollHeight; ta.focus();
    cancel.onclick = () => card.remove();
    send.onclick = () => {
      const text = ta.value.trim().slice(0, 500); if (!text) { ta.focus(); return; }
      const all = ls.get(K_FB, []); all.push({ kind, text, ...info, ts: Date.now() }); ls.set(K_FB, all.slice(-FB_MAX)); // bước 1: chỉ lưu máy (bước 2 gửi Worker / D1)
      card.remove(); push('me', `${kind}: ${text}`); botSay({ id: 'fb', t: 'Em ghi lại rồi, em sẽ báo SangLN nha ✅\n(bản thử: góp ý đang lưu trên máy bạn)' });
    };
  }
  function open() {
    if (hiddenToday) { hiddenToday = false; ls.set(K_HIDE, ''); setShown(true); }
    if (!boxOpen) { boxOpen = true; box.hidden = false; if (!log.childElementCount) botSay({ id: 'hi', t: `Bíp bíp! Chào ${meName() || 'anh / chị'} 👋 Em là Aha, trợ lý SangLN. Chọn một gợi ý hoặc gõ câu hỏi nha 💡` }); }
    input.focus();
    brain().then((m) => { if (m && !chips.childElementCount) for (const [label, q] of m.CHIPS) { const b = el('button', '', label); b.onclick = () => ask(label, q); chips.append(b); } });
    if (!holder && borrow()) return; // Aha rảnh: mượn 5 phút
    if (holder) { if (holder !== myName) botSay({ id: 'busy', t: `Aha đang giúp ${holder}, còn ${mmss(turn.left(Date.now()))}. Em vẫn trả lời ở đây được nha 💬` }); return; }
  }
  function close() { if (!boxOpen) return; boxOpen = false; box.hidden = true; input.blur(); quietUntil = t + GREET_GAP_MS / 1000; }

  // ---------- Lượt mượn (turn.js) ----------
  const myName = meName() || '', turn = createTurn(myName || '\u0000', TURN);
  let syncWall = 0, holder = null, mineUntil = 0, sentAt = -1e9, want = null, netOn = false, syncAt = 0, nextNag = 0, nagI = 0, warned = false;
  let side = 1, sideT = 0, planAt = 0, failAt = 0, baseH = 0, flyY = FLY_Y, sweepQ = null, scanAt = 0, cleanAt = 0, broom = null;
  const isMine = () => !!myName && holder === myName;
  // Gửi act qua tin pos sẵn có: ≤ 1 tin / 5 s; act gym (bơi, boxing, minigame) đang chiếm thì chờ gym xong.
  function flush() {
    if (!want || !netOn) return;
    const a = net.act(); if (a && a !== 'aha' && a !== 'aha:off') return;
    if (Date.now() - sentAt < SEND_GAP_MS) return;
    net.setAct(want); net.sendPos(); sentAt = Date.now(); if (want === 'aha:off') net.setAct(null); want = null;
  }
  function borrow() {
    if (!myName) return false;
    netOn = !!net?.people(); holder = turn.take(Date.now()); mineUntil = Date.now() + TURN; warned = false; nextNag = t + 30;
    if (netOn) { want = 'aha'; flush(); }
    onHolder(); ui(); say(`Em đi cùng ${myName} ${Math.ceil(TURN / 6e4)} phút nha 💡`);
    return true;
  }
  function giveBack(msg) {
    if (!turn.claims.has(myName)) return;
    holder = turn.drop(myName, Date.now()); want = netOn ? 'aha:off' : null; if (!netOn && net.act() === 'aha') net.setAct(null); flush();
    if (msg) say(msg); onHolder(); ui();
  }
  function onHolder() {
    trick = null; roll = 0; if (beam) beam.visible = false;
    if (holder) { mode = 'follow'; route = null; } else if (mode === 'follow') { setBroom(false); flyY = FLY_Y; if (baseH > 0.3 || baseY(pos.x, pos.z) > 0.05) { const p = points[wp]; pos.set(p.x, 0, p.z); baseH = 0; route = null; } resume(); } // trả lượt khi đang trên Đảo Đền: về điểm bay vòng ở văn phòng (A* không đi từ đảo)
  }
  function syncTurn() {
    const T = (syncWall = Date.now()), ppl = net?.people() || null, was = holder;
    if (!!ppl !== netOn) { netOn = !!ppl; if (netOn && turn.claims.has(myName)) want = 'aha'; }
    if (turn.claims.has(myName) && T >= mineUntil) giveBack('Hết lượt rồi, em về chỗ nha 👋');
    const before = new Set(turn.claims.keys());
    holder = turn.sync(ppl, T);
    if (turn.claims.has(myName) && holder !== myName) { giveBack(); holder = turn.holder; if (boxOpen) botSay({ id: 'busy', t: `${holder} mượn trước một chút, em qua giúp bạn ấy nha 🙏` }); }
    else if (isMine() && [...turn.claims.keys()].some((n) => !before.has(n))) want ||= 'aha'; // có người giành: nhắc lại 1 tin
    if (isMine() && netOn && !want && net.act() == null) net.setAct('aha'); // gym vừa xoá act: tin pos kế mang lại 'aha' (người vào muộn vẫn biết)
    flush();
    if (was !== holder) onHolder();
    if (isMine() && !warned && T > mineUntil - 30_000) { warned = true; say('Còn 30 giây là em về chỗ nha 👋'); }
    ui();
  }
  setInterval(() => { if (Date.now() - syncWall > 1500) syncTurn(); }, 2000); // tab ẩn / không có khung hình: vẫn hết lượt / gửi aha:off đúng giờ
  let uiKey = '';
  function ui() {
    const mine = isMine(), left = holder ? mmss(mine ? mineUntil - Date.now() : turn.left(Date.now())) : '', k = holder + left;
    if (k === uiKey) return; uiKey = k;
    if (btn) { setMeBtn(btn, '💡', !holder ? 'Hỏi Aha' : `Aha · ${left}`); btn.title = holder && !mine ? `Aha đang giúp ${holder}, còn ${left}` : 'Hỏi Aha, trợ lý SangLN (robot bay trong văn phòng)'; }
    name.element.textContent = holder ? `Aha · đang giúp ${mine ? 'bạn' : holder}` : 'Aha · trợ lý SangLN';
    tmB.hidden = retB.hidden = !mine; tmB.textContent = `⏱ ${left}`;
    stEl.hidden = !holder || mine; stEl.textContent = `Aha đang giúp ${holder}, còn ${left}`;
    dirty();
  }
  function setBroom(on) {
    if (on && !broom) { broom = paintMerge([[new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), '#a16207', 0.06, -0.33, 0.03], [new THREE.ConeGeometry(0.08, 0.14, 8), '#facc15', 0.06, -0.62, 0.03]]); bot.armR.add(broom); }
    if (broom) broom.visible = on;
  }
  const clear = (x, z) => { const n = Math.ceil(Math.hypot(x - pos.x, z - pos.z) / 0.4); for (let i = 1; i <= n; i++) if (nav.hits(pos.x + ((x - pos.x) * i) / n, pos.z + ((z - pos.z) * i) / n, 0.05)) return false; return true; };
  // Bay sát người mượn (vị trí nhân vật đã đồng bộ sẵn): sau-bên vai, đổi bên 5–9 s; xa / khuất tường thì A*; người mượn đứng ≤ 1,8 m cục phân thì tới quét.
  function follow(dt) {
    const r = who(holder); if (!r) return false;
    const hx = r.position.x, hz = r.position.z;
    const hB = baseY(hx, hz), high = hB > 0.05 || baseH > 0.3; // chủ đang ở trên Đảo Đền / cầu / thang (hoặc Aha còn ở trên cao): bay thẳng theo, không A* (lưới nav chặn mép đảo / biển mây)
    baseH += (hB - baseH) * Math.min(1, dt * 4);
    if (t > scanAt) { scanAt = t + 0.5; sweepQ = null; let bd = SWEEP_R; for (const q of high ? [] : poops?.() || []) { const d = Math.hypot(q.x - hx, q.z - hz); if (d < bd) { bd = d; sweepQ = q; } } }
    let tx, tz;
    if (sweepQ) { tx = sweepQ.x + 0.3; tz = sweepQ.z; } else {
      if ((sideT -= dt) <= 0) { side = -side; sideT = 5 + Math.random() * 4; }
      const a = r.rotation.y + side * 2.2; tx = hx + Math.sin(a) * FOLLOW_D; tz = hz + Math.cos(a) * FOLLOW_D;
      if (nav.hits(tx, tz, 0.15)) { tx = hx; tz = hz; }
    }
    flyY += ((sweepQ ? 0.8 : FLY_Y) - flyY) * Math.min(1, dt * 3);
    const dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz);
    let moving = d > 0.15;
    if (high) route = null;
    if (route) { moving = !stepRoute(dt, FOLLOW_V); if (d < 2.5 && clear(tx, tz)) route = null; else if (t > planAt && route && Math.hypot(tx - route.curve.points.at(-1).x, tz - route.curve.points.at(-1).z) > 2) { planAt = t + 1; planTo(tx, tz); } }
    else if (!high && (d > 6 || !clear(tx, tz)) && t > planAt) { planAt = t + 1; if (!planTo(tx, tz)) failAt = t + 1.5; } // A* không ra đường: bay thẳng 1,5 s rồi thử lại
    else if (d > 0.01 && (high || t < failAt || (d <= 6 && clear(tx, tz)))) { const v = Math.min(d * Math.min(1, dt * 3), FOLLOW_V * dt); pos.x += (dx / d) * v; pos.z += (dz / d) * v; }
    const lx = sweepQ ? sweepQ.x : hx, lz = sweepQ ? sweepQ.z : hz;
    if (!route) yaw = angTo(yaw, d > 1 ? Math.atan2(dx, dz) : Math.atan2(lx - pos.x, lz - pos.z), Math.min(1, dt * 4));
    pitch *= 1 - Math.min(1, dt * 3);
    setBroom(!!sweepQ && d < 1);
    // (b) Cục 1 người, mình là người mượn, đứng yên ≥ 1,5 s trong 1,5 m: Aha bấm thay đúng lệnh dọn sẵn có (cú tính cho mình), ≤ 1 lần / 4 s.
    if (sweepQ?.solo && isMine() && cleanSolo && t > cleanAt && d < 0.8 && t - stillSince > 1.5 && Math.hypot(sweepQ.x - hx, sweepQ.z - hz) <= SOLO_R && !busy()) { cleanAt = t + 4; if (cleanSolo(sweepQ.x, sweepQ.z)) say('Để em quét giúp 🧹', 2.5); }
    // Nhắc task khi mình mượn: 60–90 s một lần, chỉ khi có task chưa xong, không chen bong bóng khác, không khi đang game.
    if (isMine() && t > nextNag) {
      nextNag = t + 60 + Math.random() * 30; const ts = myTasks();
      if (ts.length && !bub.visible && !busy() && !document.hidden) { const k = ts[nagI++ % ts.length]; say(`📌 Còn ${ts.length} task chưa xong. Làm tiếp ${k.id} · ${String(k.title || '').slice(0, 40)} nha?`, 6); }
    }
    return moving || !!sweepQ;
  }

  // Tab ẩn: vòng vẽ đã dừng; hiện lại thì mắt -_- 1 s rồi bay tiếp từ chỗ cũ, không tính giờ đứng yên.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { faceTmp = 'sleepy'; faceUntil = t + 1; stillSince = t; } });

  // ---------- Mỗi khung ----------
  function update(dt) {
    t += dt;
    if (t > syncAt) { syncAt = t + 0.5; syncTurn(); }
    if (hiddenToday) return false;
    const m = meXZ();
    if (m) { if (!lastMe || lastMe.distanceTo(m) > 0.05) { stillSince = t; lastMe = m.clone(); } }
    if (t - lastGreetCheck > 0.5) { lastGreetCheck = t; tryGreet(); }
    let moving = false;
    if (mode === 'fly' || mode === 'greet') { if (route) moving = !stepRoute(dt); else if (mode === 'fly') arrived(); else resume(); }
    else if (mode === 'dwell') {
      pitch *= 1 - Math.min(1, dt * 3);
      dwellLeft -= dt;
      if (trick && trick.t < 0 && dwellLeft < trick.at) trick.t = 0;
      if (trick && trick.t >= 0) {
        trick.t += dt;
        if (trick.kind === 'spin') yaw += dt * Math.PI * 2 / 1.4;
        else if (trick.kind === 'shake') roll = Math.sin(trick.t * 30) * 0.18 * (1 - trick.t);
        else if (trick.kind === 'beam') { if (!beam) { beam = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = -0.62 / SCALE; beam.scale.setScalar(1 / SCALE); root.add(beam); } beam.visible = trick.t < 1; }
        if (trick.t > (trick.kind === 'spin' ? 1.4 : 1)) { if (beam) beam.visible = false; roll = 0; trick = null; }
      } else yaw += Math.sin(t * 0.5) * dt * 0.35; // xoay chậm "quét" quanh
      if (dwellLeft <= 0) nextWp();
    } else if (mode === 'greeting') {
      if (m) yaw = angTo(yaw, Math.atan2(m.x - pos.x, m.z - pos.z), Math.min(1, dt * 4));
      if (t > greetEnd) resume();
    } else if (mode === 'follow') moving = follow(dt);
    if (mode !== 'dwell' && trick) { trick = null; roll = 0; if (beam) beam.visible = false; } // bị gọi giữa trò (mở chat / chào): dọn tia quét, thẳng lại
    // Dáng bay: nhấp nhô ±6 cm / 2 s, nghiêng theo hướng bay, tay lắc lư (vẫy khi chào).
    bobT += dt;
    if (mode !== 'follow') baseH += (0 - baseH) * Math.min(1, dt * 4);
    root.position.set(pos.x, baseH + flyY + Math.sin(bobT * Math.PI) * 0.06, pos.z);
    root.rotation.set(pitch, yaw, roll, 'YXZ');
    shadow.position.x = pos.x; shadow.position.y = baseH + 0.025; shadow.position.z = pos.z; hit.position.copy(root.position);
    const sw = Math.sin(bobT * Math.PI) * 0.15;
    if (broom?.visible) { bot.armR.rotation.z = 0.3 + Math.sin(t * 9) * 0.5; bot.armL.rotation.z = -sw; } else if (t < waveUntil) { bot.armR.rotation.z = 2.2 + Math.sin(t * 14) * 0.45; bot.armL.rotation.z = -sw; } else { bot.armL.rotation.z = -sw; bot.armR.rotation.z = sw; }
    if (thrust) thrust.material.opacity = 0.25 + Math.sin(t * 9) * 0.08;
    // Mắt + bóng đèn.
    if (t > nextBlink) { blinkUntil = t + 0.13; nextBlink = t + 3 + Math.random() * 2; }
    const kind = t < faceUntil ? faceTmp : boxOpen && mode === 'follow' ? 'listen' : t < blinkUntil ? 'blink' : 'idle';
    drawFace(kind, mode === 'dwell' && !trick ? Math.sin(t * 0.7) * 5 : 0);
    const on = t < bulbUntil && (bulbUntil - t > 0.7 || Math.sin(t * 20) > 0); bot.glow.material.color.copy(on ? BULB_ON : BULB_OFF);
    if (bub.visible && t > bubUntil) { bub.visible = false; dirty(); }
    return moving || mode !== 'dwell' || bub.visible;
  }
  return { update, open, close, giveBack, get holder() { return holder; }, get mineMs() { return isMine() ? TURN - (mineUntil - Date.now()) : null; }, get isOpen() { return boxOpen; }, get state() { return { mode, wp: points[wp].name, laps: visited, clips, x: +pos.x.toFixed(2), y: +root.position.y.toFixed(2), z: +pos.z.toFixed(2), holder, net: netOn, sweep: !!sweepQ, broom: !!broom?.visible }; } };
}
