// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// ⛄ Ném Tuyết Văn Phòng. Chunk lười
// snow-gate.js chỉ import() khi bấm ⛄ hoặc thấy người khác đang quàng khăn (act 'snow').
// Mạng: cờ bật đi kèm tin pos sẵn có (act 'snow', 0 tin riêng); bật / tắt = watch 'sn:vp'; mỗi lần ném = 1 tin {t:'sn', k:'th', d:{to:h8(tên), h}};
// đập băng xong sớm = 1 tin {k:'brk'}. Trúng / trật do máy người ném quay số lúc thả tay; mọi máy tự đếm trúng (hitTally, cùng luật relay) nên băng hiện khớp nhau.
import * as THREE from 'three';
import { SN, hitTally } from './snow-rules.js';
import { h8 } from '../follow.js';
import { sfx, kit } from '../sfx.js';

const { note, hiss } = kit;
sfx.add({ // Web Audio tổng hợp; v = âm lượng theo khoảng cách
  snGrab: (v = 1) => hiss({ dur: 0.12, vol: 0.25 * v, type: 'lowpass', f: 900, to: 400 }), // "sột"
  snThrow: (v = 1) => hiss({ dur: 0.22, vol: 0.18 * v, type: 'bandpass', f: 600, to: 2400, q: 2 }), // "vút"
  snHit: (v = 1) => { hiss({ dur: 0.09, vol: 0.35 * v, type: 'lowpass', f: 700, attack: 0.002 }); note(140, { dur: 0.08, vol: 0.25 * v, to: 80 }); }, // "bụp"
  snFreeze: (v = 1) => { note(1568, { dur: 0.5, type: 'triangle', vol: 0.3 * v }); note(2093, { at: 0.02, dur: 0.6, type: 'sine', vol: 0.2 * v }); hiss({ at: 0.12, dur: 0.18, vol: 0.3 * v, type: 'highpass', f: 2500, attack: 0.002 }); }, // "keng" + "rắc"
  snKnock: () => { note(320, { dur: 0.05, type: 'square', vol: 0.12, to: 200 }); hiss({ dur: 0.03, vol: 0.15, type: 'highpass', f: 3000, attack: 0.001 }); }, // "cộc"
  snMelt: (v = 1) => { for (let i = 0; i < 4; i++) hiss({ at: i * 0.07, dur: 0.03, vol: 0.22 * v, type: 'highpass', f: 3500, attack: 0.001 }); }, // "tách tách"
  snLotus: () => [1319, 1760].forEach((f, i) => note(f, { at: i * 0.08, dur: 0.25, type: 'triangle', vol: 0.3 })), // "ting"
});

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const G = { ball: new THREE.SphereGeometry(0.09, 10, 8), splat: new THREE.SphereGeometry(0.05, 6, 4), mark: new THREE.SphereGeometry(0.07, 8, 6), dot: new THREE.CircleGeometry(0.07, 12),
  scarf: new THREE.TorusGeometry(0.15, 0.05, 6, 16), tail: new THREE.BoxGeometry(0.09, 0.28, 0.04), ice: new THREE.BoxGeometry(0.85, 2.05, 0.85), ring: new THREE.RingGeometry(0.45, 0.58, 28),
  pile: new THREE.SphereGeometry(0.55, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2) };
const M = { snow: mat('#f8fafc', { roughness: 0.9 }), scarf: mat('#dc2626'), warm: mat('#f97316', { emissive: '#f97316', emissiveIntensity: 0.6 }),
  ice: new THREE.MeshStandardMaterial({ color: '#93c5fd', transparent: true, opacity: 0.5, roughness: 0.1, metalness: 0.1, depthWrite: false }),
  dotOn: new THREE.MeshBasicMaterial({ color: '#ffffff' }), dotOff: new THREE.MeshBasicMaterial({ color: '#64748b', transparent: true, opacity: 0.6 }),
  ring: new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }) };
const dyn = (o) => { o.userData.dynamic = true; o.castShadow = false; return o; };

/** o: { scene, layout, rooms, nav, members(), me(), isOnline(m), relay(), inGame(), sendPos(), dirty() (vẽ lại một khung), kick() (giữ nhịp khung cao),
 *  toast(text), spend(force) → bool (đếm tin sn của mình, snow-gate.js), gap() → ms giữa hai lần ném } */
export function mountSnow(o) {
  const tally = hitTally(), st = new Map(); // tên -> { frozenUntil, frozenAt, warmUntil, ... } trạng thái hiện của từng người (máy này)
  const balls = [], splats = [];
  let on = false, held = 0, grabbing = false, grabT = 0, target = null, manual = null, lastThrow = 0, active = 0, taps = 0, brkSent = false;
  const myName = () => o.me()?.def.name || '';
  const meOn = () => on && !!o.me();
  const now = () => Date.now();
  const stOf = (name) => { let s = st.get(name); if (!s) st.set(name, (s = { frozenUntil: 0, frozenAt: 0, warmUntil: 0, base: 0 })); return s; };
  const snowing = (m) => m && (m === o.me() ? on : m.remoteAct === 'snow' && o.isOnline(m));
  const byName = (n) => o.members().find((m) => m.def.name === n) || null;
  const byHash = (h) => o.members().find((m) => h8(m.def.name) === h) || null;
  const dist = (m) => { const a = o.me()?.ch.root.position, b = m.ch.root.position; return a ? Math.hypot(a.x - b.x, a.z - b.z) : Infinity; };
  const vol = (m) => { const d = m ? dist(m) : 0; return d > SN.SOUND_M ? 0 : 1 - (d / SN.SOUND_M) * 0.6; };
  const play = (name, m) => { const v = vol(m); if (v > 0 && !document.hidden) sfx.play(name, v); };

  // ---- Đống tuyết (chỉ hiện khi mình đang bật ⛄; không chặn A*: chỉ là hình) ----
  const piles = new THREE.Group(); piles.visible = false; o.scene.add(piles);
  const spots = pileSpots(o.layout, o.rooms, o.nav);
  const eTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = 'rgba(15,23,42,.85)'; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 36px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('E', 32, 34); return new THREE.CanvasTexture(c); })();
  for (const p of spots) {
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
    const a = new THREE.Mesh(G.pile, M.snow); a.scale.set(1, 0.6, 1); g.add(a);
    const b = new THREE.Mesh(G.pile, M.snow); b.scale.set(0.5, 0.45, 0.5); b.position.set(0.35, 0, 0.25); g.add(b);
    const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: eTex, depthTest: false })); e.scale.setScalar(0.45); e.position.y = 1.1; e.visible = false; g.add(e);
    g.userData.e = e; piles.add(dyn(g));
  }
  const nearPile = () => { const p = o.me()?.ch.root.position; return p && spots.findIndex((s) => Math.hypot(s.x - p.x, s.z - p.z) <= SN.PILE_R + 0.55); };

  // ---- Vòng đỏ dưới chân người đang ngắm ----
  const ring = dyn(new THREE.Mesh(G.ring, M.ring)); ring.rotation.x = -Math.PI / 2; ring.visible = false; o.scene.add(ring);

  // ---- HUD ----
  const hud = document.createElement('div'); hud.className = 'sn-hud'; hud.hidden = true;
  hud.style.cssText = 'position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:30;background:rgba(15,23,42,.88);color:#fff;padding:8px 14px;border-radius:12px;font:600 13px Inter,system-ui,sans-serif;pointer-events:none;white-space:nowrap;box-shadow:0 6px 20px rgba(0,0,0,.3)';
  document.body.appendChild(hud);
  let hudK = '';
  const paintHud = () => {
    const me = o.me(), s = me && st.get(myName()), t = now();
    let k;
    if (!on) k = '';
    else if (s && t < s.frozenUntil) k = `🧊 Bị đóng băng! Bấm Space liên tục để đập băng · còn ${((s.frozenUntil - t) / 1000).toFixed(1)} s`;
    else {
      const balls_ = '●'.repeat(held) + '○'.repeat(SN.HELD - held), warm = s && t < s.warmUntil ? ' · 🧣 Áo ấm' : '';
      const aim = target ? `🎯 ${target.def.name} (${Math.round(dist(target))} m)` : 'Chưa có ai bật ⛄ trong 12 m';
      const pile = nearPile() >= 0 && held < SN.HELD ? ' · giữ E nắm tuyết' : '';
      k = `⛄ ${balls_}${warm} · ${aim}${pile} · F ném · Tab đổi người`;
    }
    if (k === hudK) return; hudK = k; hud.textContent = k; hud.hidden = !k;
  };

  // ---- Đồ trên người (khăn, vết tuyết, 3 chấm, khối băng) ----
  const gear = new Map(); // tên -> { ch, scarf, marks[], dots[], ice }
  function gearOf(m) {
    let g = gear.get(m.def.name);
    if (g && g.ch !== m.ch) { for (const x of g.all) x.removeFromParent(); g = null; } // nhân vật vừa dựng lại (đổi đồ): gắn lại
    if (g) return g;
    const ch = m.ch, sc = ch.scale || 1, neck = (ch.H || 0.98) + 0.78 * sc;
    const scarf = new THREE.Group(); scarf.position.y = neck;
    const tor = new THREE.Mesh(G.scarf, M.scarf); tor.rotation.x = Math.PI / 2; tor.scale.setScalar(sc); scarf.add(tor);
    const tail = new THREE.Mesh(G.tail, M.scarf); tail.position.set(0.1 * sc, -0.14 * sc, 0.13 * sc); tail.rotation.z = 0.25; scarf.add(tail);
    const marks = [V(-0.12, 1.42, 0.2), V(0.13, 1.25, 0.21)].map((p) => { const x = new THREE.Mesh(G.mark, M.snow); x.position.copy(p).multiplyScalar(1).setY(p.y * sc); x.visible = false; return x; });
    const dots = [-0.18, 0, 0.18].map((dx) => { const x = new THREE.Mesh(G.dot, M.dotOff); x.rotation.x = -Math.PI / 2; x.position.set(dx, 0.04, 0.42); x.visible = false; return x; });
    const ice = new THREE.Mesh(G.ice, M.ice); ice.position.y = 1.0 * sc; ice.scale.setScalar(sc); ice.visible = false;
    const all = [scarf, ...marks, ...dots, ice].map(dyn);
    for (const x of all) ch.root.add(x);
    gear.set(m.def.name, (g = { ch, scarf, tail, tor, marks, dots, ice, all, k: '' }));
    return g;
  }
  function paintGear(m, t) {
    const name = m.def.name, s = st.get(name), show = snowing(m);
    if (!show && !gear.has(name)) return;
    const g = gearOf(m), n = show ? tally.count(name, t) : 0, frozen = show && s && t < s.frozenUntil, warm = show && s && !frozen && t < s.warmUntil;
    const k = `${+show}${n}${+frozen}${+warm}`;
    if (k === g.k) return; g.k = k;
    g.scarf.visible = show; g.tor.material = g.tail.material = warm ? M.warm : M.scarf;
    g.marks.forEach((x, i) => { x.visible = show && !frozen && n > i; });
    g.dots.forEach((x, i) => { x.visible = show && n > 0 && !frozen; x.material = n > i ? M.dotOn : M.dotOff; });
    g.ice.visible = !!frozen;
    o.dirty();
  }

  // ---- Bay / trúng ----
  const pool = [];
  const ballMesh = () => { const b = pool.pop() || dyn(new THREE.Mesh(G.ball, M.snow)); o.scene.add(b); return b; };
  function fly(from, to, h, by) {
    const a = from.ch.root.position, b = to.ch.root.position;
    balls.push({ mesh: ballMesh(), a: V(a.x, 1.35, a.z), b: V(b.x, 1.2, b.z), to, h, by, t0: performance.now() });
    o.kick(); o.dirty(); // khung kế vẽ ngay, nhịp cao trong lúc bay
  }
  function splat(p) {
    for (let i = 0; i < 6; i++) { const m = pool.pop() || dyn(new THREE.Mesh(G.ball, M.snow)); m.scale.setScalar(0.45); m.position.copy(p); o.scene.add(m); splats.push({ m, v: V((Math.random() - 0.5) * 2.4, 1 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4), t0: performance.now() }); }
  }
  // Cục bay tới nơi: trật thì rơi xuống đất; người bị không bật ⛄ / đang áo ấm / đang băng thì bay xuyên (không tính).
  function land(bl) {
    const t = now(), to = bl.to, name = to.def.name;
    splat(V(to.ch.root.position.x, bl.h ? 1.2 : 0.1, to.ch.root.position.z));
    if (!bl.h || !snowing(to)) return play('snHit', to);
    const r = tally.hit(name, t);
    if (r === 'skip') return;
    if (to === o.me()) active = t;
    if (r !== 'freeze') return play('snHit', to);
    const s = stOf(name); s.frozenAt = t; s.base = t + SN.FREEZE_MS; s.frozenUntil = s.base; s.warmUntil = t + SN.IMMUNE_MS;
    play('snFreeze', to);
    if (to === o.me()) { taps = 0; brkSent = false; o.toast('🧊 Bạn bị đóng băng! Bấm Space liên tục để đập băng'); }
    else if (bl.by === myName()) o.toast(`🧊 Bạn đóng băng ${name}!`);
  }

  // ---- Ngắm ----
  function candidates() {
    const me = o.me(); if (!me) return [];
    return o.members().filter((m) => m !== me && snowing(m) && dist(m) <= SN.RANGE).sort((a, b) => dist(a) - dist(b));
  }
  function aim() {
    const list = candidates();
    if (manual && list.includes(manual)) { target = manual; return; }
    manual = null;
    const me = o.me(); if (!me || !list.length) { target = null; return; }
    const ry = me.ch.root.rotation.y, fx = Math.sin(ry), fz = Math.cos(ry), p = me.ch.root.position;
    target = list.find((m) => { const q = m.ch.root.position, d = Math.hypot(q.x - p.x, q.z - p.z) || 1; return ((q.x - p.x) * fx + (q.z - p.z) * fz) / d > 0.3; }) || list[0];
  }
  // tốc độ đi của từng người (m/s, trung bình trượt từ vị trí mỗi khung) để quay số trúng
  const spd = new Map();
  function trackSpeed(dt) {
    if (dt <= 0) return;
    for (const m of o.members()) { if (!snowing(m)) continue; const p = m.ch.root.position, r = spd.get(m) || { x: p.x, z: p.z, v: 0 }; const v = Math.hypot(p.x - r.x, p.z - r.z) / dt; r.v = r.v * 0.8 + v * 0.2; r.x = p.x; r.z = p.z; spd.set(m, r); }
  }

  function throwBall() {
    const t = now(), me = o.me(), s = st.get(myName());
    if (!meOn() || (s && t < s.frozenUntil)) return;
    if (!held) { o.toast('Hết tuyết · tới ❄️ đống tuyết giữ E để nắm'); return; }
    if (!target) return;
    if (t - lastThrow < o.gap()) return;
    const run = (spd.get(target)?.v || 0) > SN.RUN_SPEED, h = Math.random() < (run ? SN.HIT_RUN : SN.HIT_STILL) ? 1 : 0;
    if (!o.spend()) return;
    if (!o.relay()?.send({ t: 'sn', k: 'th', d: { to: h8(target.def.name), h } })) return; // relay rớt / quá trần tin / giây: không ném
    held--; lastThrow = t; active = t;
    me.ch.root.rotation.y = Math.atan2(target.ch.root.position.x - me.ch.root.position.x, target.ch.root.position.z - me.ch.root.position.z);
    fly(me, target, h, myName()); play('snThrow', me); o.dirty();
  }

  // ---- Phím (chỉ khi đang bật ⛄; bắt trước các phím game khác) ----
  const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '') || e.target?.isContentEditable;
  function onKey(e) {
    if (!on || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const s = st.get(myName()), t = now(), frozen = s && t < s.frozenUntil;
    if (e.code === 'Space' && frozen) { // đập băng: 5 lần bớt 1 s, tối thiểu 3 s
      e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
      taps++; sfx.play('snKnock');
      if (taps % SN.BREAK_PER === 0) s.frozenUntil = Math.max(s.frozenAt + SN.FREEZE_MIN_MS, s.frozenUntil - 1000);
      return;
    }
    if (e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); grabbing = true; return; }
    if (e.code === 'KeyF') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) throwBall(); return; }
    if (e.code === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); const list = candidates(); if (list.length) { const i = list.indexOf(target); manual = target = list[(i + 1) % list.length]; } return; }
    if (frozen && /^(Key[WASD]|Arrow)/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  const onKeyUp = (e) => { if (e.code === 'KeyE') grabbing = false; };
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKeyUp, true);
  addEventListener('blur', onKeyUp.bind(null, { code: 'KeyE' }));

  // ---- Bật / tắt ----
  function setOn(v, why) {
    const me = o.me(), relay = o.relay();
    if (v === on || !me) return false;
    if (v) {
      if (!me.free || me.sitting) { o.toast('Đứng dậy rời bàn rồi bật ⛄ nhé'); return false; }
      if (o.inGame()) { o.toast('Đang chơi game khác · thoát rồi bật ⛄ nhé'); return false; }
      if (!o.spend()) return false;
      if (!relay?.send({ t: 'watch', table: SN.CH, on: true })) { o.toast('Mạng chưa sẵn sàng, thử lại sau nhé'); return false; }
      on = true; active = now(); held = 0; me.act = 'snow'; o.sendPos();
      o.toast('⛄ Đã bật ném tuyết · tới đống tuyết giữ E để nắm, F để ném');
    } else {
      on = false; grabbing = false; held = 0; target = manual = null;
      if (o.spend(true)) relay?.send({ t: 'watch', table: SN.CH, on: false });
      if (me.act === 'snow') { me.act = null; o.sendPos(); }
      const s = st.get(myName()); if (s) { s.frozenUntil = 0; s.warmUntil = 0; }
      tally.drop(myName());
      const msg = { seat: '⛄ Đã tắt ném tuyết (ngồi vào bàn)', game: '⛄ Đã tắt ném tuyết (mở game khác)', idle: '⛄ Tắt ném tuyết sau 3 phút không ném', gio: '⛄ Hết giờ ném tuyết rồi', day: '⛄ Hôm nay ném đủ rồi · mai chơi tiếp nhé', chan: '⛄ Hôm nay ném đủ rồi · mai chơi tiếp nhé', budget: '⛄ Tạm nghỉ ném tuyết để tiết kiệm mạng' }[why];
      if (msg) o.toast(msg);
    }
    piles.visible = on; ring.visible = false; o.dirty(); paintHud(); o.changed?.();
    return true;
  }

  let aimAt = 0;
  return {
    get on() { return on; },
    toggle() { return setOn(!on, 'user'); },
    off(why) { if (on) setOn(false, why); },
    rewatch() { if (on && o.spend()) o.relay()?.send({ t: 'watch', table: SN.CH, on: true }); }, // relay nối lại: relay đã quên watch
    frozen() { const s = st.get(myName()); return on && !!s && now() < s.frozenUntil; },
    // bấm (không kéo) vào một người đang bật ⛄: ngắm người đó (true = đã xử lý, main không mở thẻ thông tin)
    pick(m) { if (!on || !m || m === o.me() || !snowing(m)) return false; manual = target = m; paintHud(); return true; },
    onNet(msg) {
      const from = byName(msg.from);
      if (msg.k === 'th' && from) { const to = byHash(msg.d?.to); if (to) { fly(from, to, msg.d.h === 1 ? 1 : 0, msg.from); play('snThrow', from); } }
      else if (msg.k === 'brk' && from) { const s = st.get(msg.from); if (s && now() < s.frozenUntil) s.frozenUntil = now(); } // vòng update thả băng + tiếng tan
    },
    update(dt) {
      const t = now(), me = o.me();
      trackSpeed(dt);
      if (on && me) {
        // tự tắt: ngồi vào bàn / ghế, mở game khác, act bị việc khác thay, 3 phút không ném & không bị ném
        if (!me.free || me.sitting) setOn(false, 'seat');
        else if (o.inGame() || me.act !== 'snow') setOn(false, 'game');
        else if (t - active > SN.IDLE_MS) setOn(false, 'idle');
      }
      if (on) {
        const s = st.get(myName());
        if (s && s.frozenAt && t >= s.frozenUntil && s.frozenUntil) { // vừa tan băng
          if (s.frozenUntil < s.base && !brkSent) { brkSent = true; if (o.spend()) o.relay()?.send({ t: 'sn', k: 'brk', d: {} }); } // đập xong sớm: báo máy khác thả băng cùng lúc
          s.frozenAt = 0; play('snMelt', me); o.toast('🧣 Tan băng! Áo ấm: không ai ném trúng được một lúc');
        }
        const pi = nearPile();
        piles.children.forEach((g, i) => { g.userData.e.visible = i === pi && held < SN.HELD; });
        if (grabbing && pi >= 0 && held < SN.HELD && !(s && t < s.frozenUntil)) { grabT += dt * 1000; if (grabT >= SN.GRAB_MS) { grabT = 0; held++; play('snGrab', me); } } else grabT = 0;
        if (t - aimAt > 250) { aimAt = t; aim(); }
        ring.visible = !!target;
        if (target) ring.position.set(target.ch.root.position.x, 0.03, target.ch.root.position.z);
      }
      // người khác tan băng theo đồng hồ (hoặc nhận brk)
      for (const [name, s] of st) if (name !== myName() && s.frozenAt && t >= s.frozenUntil) { s.frozenAt = 0; play('snMelt', byName(name)); }
      for (const m of o.members()) paintGear(m, t);
      // cục bay: parabol 0,6 s, đỉnh cao hơn 1 m
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i], u = Math.min(1, (performance.now() - b.t0) / SN.FLY_MS);
        if (b.h || u < 0.85) b.b.set(b.to.ch.root.position.x, b.h ? 1.2 : 0.1, b.to.ch.root.position.z); // bám theo người bị ném; trật thì rơi cạnh chân
        b.mesh.position.lerpVectors(b.a, b.b, u); b.mesh.position.y += 4 * 1.0 * u * (1 - u);
        if (u >= 1) { b.mesh.removeFromParent(); pool.push(b.mesh); balls.splice(i, 1); land(b); }
      }
      for (let i = splats.length - 1; i >= 0; i--) {
        const s = splats[i], a = (performance.now() - s.t0) / 1000;
        if (a > 0.45) { s.m.removeFromParent(); s.m.scale.setScalar(1); pool.push(s.m); splats.splice(i, 1); continue; }
        s.m.position.addScaledVector(s.v, dt); s.v.y -= 9 * dt;
      }
      if (balls.length || splats.length) o.kick(); // cục đang bay: giữ nhịp khung cao cho mượt
      paintHud();
    },
    dispose() {
      setOn(false); removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKeyUp, true);
      for (const g of gear.values()) for (const x of g.all) x.removeFromParent();
      piles.removeFromParent(); ring.removeFromParent(); hud.remove();
    },
    _qa: { st, tally, get held() { return held; }, set held(v) { held = v; }, get target() { return target?.def.name || null; }, spots },
  };
}

// 6–8 đống tuyết ở chỗ rộng (sảnh, 2 hành lang làm việc, Café, Game Room, cửa Vườn Pet, Gym), dời ra chỗ trống gần nhất nếu vướng đồ (nav.hits).
function pileSpots(layout, rooms, nav) {
  const F = layout.floor, c0 = layout.corridors?.[0] ?? F.z0 + 4, c1 = layout.corridors?.[1] ?? c0 + 6, gw = layout.gymWalk, Gy = layout.gym, gd = layout.garden;
  const raw = [{ x: (F.x0 + layout.walkRight) / 2, z: c0 }, { x: F.x0 + 3, z: c0 }, { x: layout.walkRight - 1.5, z: c1 },
    rooms?.cafe?.center && { x: rooms.cafe.center.x, z: rooms.cafe.center.z + 1.5 }, rooms?.game?.center && { x: rooms.game.center.x - 1.5, z: rooms.game.center.z },
    gd && { x: gd.x1 + 1.8, z: gd.doorZ + 1.5 }, gw && Gy && { x: (gw.x0 + gw.x1) / 2, z: Gy.z0 + 2.5 }].filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z));
  const free = (x, z) => !nav?.hits?.(x, z, 0.75);
  return raw.map((p) => {
    if (free(p.x, p.z)) return p;
    for (let r = 0.5; r <= 4; r += 0.5) for (let a = 0; a < 12; a++) { const x = p.x + Math.cos(a * Math.PI / 6) * r, z = p.z + Math.sin(a * Math.PI / 6) * r; if (free(x, z)) return { x, z }; }
    return null;
  }).filter(Boolean);
}
