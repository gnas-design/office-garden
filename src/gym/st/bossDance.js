// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// Trạm 💃 Boss chung NHẢY AUDITION (thiết kế gym: "đổi cách đánh boss thành nhảy audition giống bơi đi, lấy nguyên bộ của bơi apply cho đánh boss").
// Chunk lười, nạp khi đứng vào chỗ đánh Đại ca Deadline (boss.js SHARED_Q). Thay trạm boxing v5 cho lượt Boss chung; 3 bao thường vẫn boxing.
// Dùng nguyên bộ của bơi: bộ máy engines/seq.js (bọc engines/danceBoss.js: đứng tại chỗ, không thua giữa chừng, đếm cú), kho phím swimKeys, thanh phím + đèn quét
// (seqPill.js), chữ chấm lớn (rhythmHud), FINISH 2 phím. Nhạc (13/11 chiều, gym 29.7): 10 bài Kevin MacLeod file sounds/boss (bossMusic.js), bốc ngẫu nhiên không trùng bài vừa nghe, đồng hồ chấm theo nhạc thật.
// Nhân vật mình nhảy 6 điệu karaoke (src/karaoke/dance.js) theo BPM bài; Space HOÀN HẢO: động tác kết chỉ thẳng Boss + sóng nhạc hồng / xanh ngọc bay vào Boss;
// MISS: vấp chân loạng choạng 0,6 s; FINISH HOÀN HẢO: "SIÊU VŨ ĐIỆU" (chớp trắng, rung 4 px, 32 hạt). Boss phản ứng ở boss.js qua sự kiện cục bộ 'gym-boss-fx'.
// Mạng: 0 tin mới. Tin pos sẵn có mang act 'boss:dance' (1 tin lúc vào lượt), 'boss:fin' (1 tin lúc FINISH), hết lượt xoá act (1 tin). Convex: boss.js gửi gym:bossHit một lần như cũ.
import { sfx, kit, music } from '../../sfx.js';
import { make as danceMake, danceSlot, bossCredit } from '../engines/danceBoss.js';
import { PERF, GOOD } from '../engines/seq.js';
import { nextBossTrack, preloadBoss, startBossMusic, stopBossMusic, bossClock } from '../bossMusic.js';
import { mountPill } from '../seqPill.js';
import { danceFrame, DANCES } from '../../karaoke/dance.js';

export const slug = 'boss';
export const make = danceMake;
// Camera chéo sau vai, khung cao ~9,5 m (Đại ca 7,4 m): thấy nhân vật nhảy + thân Đại ca nơi sóng nhạc / chip "−5" bay tới; HUD dưới chân như bơi.
export const cam = { az: Math.PI - 0.55, el: 0.2, h: 9.5, dy: 0.9, up: 0.04, clip: 2.2 };
sfx.add({
  gymFinish: () => { [1047, 1319, 1568].forEach((f, i) => kit.note(f, { at: i * 0.08, dur: 0.25, type: 'triangle', vol: 0.35 })); kit.hiss({ dur: 0.7, vol: 0.25, type: 'lowpass', f: 900, to: 300 }); }, // như st/swim.js (trạm bơi có thể chưa nạp)
  // PERFECT dữ dội (thiết kế gym 29.8, chủ sản phẩm nghe thử và duyệt 13/11): 4 lớp thump / crack / stab 2 nốt / lấp lánh
  // combo ×1 → ×4 cao dần +0 / +2 / +4 / +5 nửa cung; từ ×5 (danceP5) cùng lõi ở +5 + boom, dàn đồng 5 nốt, đuôi vang, chuỗi chuông, nhạc nền nhỏ 0,35 s.
  danceP: (a = {}) => danceCore(SEMI[Math.min(4, Math.max(1, a.combo | 0)) - 1]),
  danceP5: (a = {}) => {
    const b = danceCore(5);
    kit.note(48, { dur: 0.7, vol: 0.8, to: 30 }); // boom trống định âm
    for (const s of [0, 4, 7, 12, 16]) for (const d of [0.996, 1, 1.004]) kit.note(b * Math.pow(2, s / 12) * d, { dur: 1.0, type: 'sawtooth', vol: 0.045, attack: 0.02 }); // dàn đồng
    kit.hiss({ dur: 1.3, vol: 0.12, type: 'lowpass', f: 1500, to: 200 }); // đuôi vang
    const bells = [4, 5, 6, 8].concat((a.combo | 0) >= 10 ? [10, 12] : []); // mốc ×10, ×15…: thêm 2 nốt cao
    bells.forEach((m, i) => kit.note(b * m, { at: 0.18 + i * 0.06, dur: 0.3, type: 'triangle', vol: 0.08 }));
    music.duck?.(0.7, 0.35);
  },
  danceGood: () => kit.note(880, { dur: 0.06, type: 'triangle', vol: 0.13 }), // TỐT: tiếng hit cũ, nhỏ hơn
  gymDanceSuper: () => { kit.note(60, { dur: 0.5, vol: 0.6, to: 30 }); [523, 659, 784, 1047].forEach((f, i) => kit.note(f, { at: 0.15 + i * 0.08, dur: 0.3, type: 'triangle', vol: 0.3 })); },
});
preloadBoss(); // chunk nạp lúc đứng vào chỗ Boss: tải sẵn bài của lượt đầu (~1 MB; tắt 🎵 thì không tải)
const CSS = `.rh .bdc{margin-top:4px;font:500 10px/1.3 Inter,system-ui,sans-serif;color:#94a3b8;text-align:center;opacity:.85;pointer-events:none}.rh .bdh{display:flex;justify-content:center;margin:0 0 6px}.rh .bdh .bsh{width:100%;border-radius:14px 14px 6px 6px;padding:6px 12px 4px}.rh .bdh .bsb{height:20px}.rh .pill.hot{border-color:#fde047;box-shadow:0 0 22px #fde047aa,0 4px 0 #0008}
.rh .ko.bdk{font-size:clamp(46px,7vw,100px)}
.rh .hd .bds{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;pointer-events:none}
.rh .bds .bdn{font:900 28px/1.05 Inter,system-ui,sans-serif;color:#f87171;-webkit-text-stroke:1.5px #7f1d1d;animation:bdn 3s ease-out forwards}.rh .bds .bdn.p{font-size:36px;color:#fde047}
@keyframes bdn{0%{transform:translateY(14px) scale(.6);opacity:0}8%{transform:scale(1.15);opacity:1}15%{transform:none}75%{opacity:1}100%{transform:translateY(-18px);opacity:0}}`;
const css = () => { if (!document.getElementById('bd-css')) { const s = document.createElement('style'); s.id = 'bd-css'; s.textContent = CSS; document.head.appendChild(s); } };
const SEMI = [0, 2, 4, 5];
function danceCore(semi) { // trả cao độ gốc (A4 dịch semi nửa cung)
  const b = 440 * Math.pow(2, semi / 12);
  kit.note(80, { dur: 0.28, vol: 0.9, to: 38 }); kit.hiss({ dur: 0.09, vol: 0.35, type: 'highpass', f: 2500 });
  for (const m of [2, 3]) { kit.note(b * m, { dur: 0.22, type: 'sawtooth', vol: 0.12 }); kit.note(b * m, { dur: 0.22, type: 'triangle', vol: 0.18 }); }
  kit.note(b * 6, { at: 0.06, dur: 0.12, type: 'triangle', vol: 0.1 });
  return b;
}
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const mix = (a, b, k) => a + (b - a) * k;
const WAVE_DUR = 0.42;

export function session(A) {
  const { THREE, scene } = A;
  let e = null, track = null, pill = null, host = null, actSent = false, t0 = performance.now(), off = Math.floor(Math.random() * 6);
  let fx = null; // động tác của nhân vật mình: { k: 'strike' | 'stumble' | 'super', at (giây), dur }
  const waves = [], tex = {};
  const me = () => A.me();
  const nowS = () => performance.now() / 1000;
  const c = {
    quick: true, ox: 0, under: true, ownMusic: true, noOnb: true, // quick: đếm ngược rồi chơi; under: HUD dưới thân như bơi; ownMusic: lõi không bật nhạc trạm boxing; noOnb: không onboarding boxing
    opts(o) {
      track ||= nextBossTrack();
      o.track = track;
      o.music = () => startBossMusic(track); // bắt đầu ngay lúc vào lượt: đếm ngược 3‑2‑1 đã có nhạc
      o.clock = () => bossClock(track);
      o.say = () => {}; o.judge = (k) => { if (k !== 'finp') A.stage()?.judge(k); }; // FINISH hoàn hảo: chữ SIÊU VŨ ĐIỆU thay chữ chấm
      o.hit = (k, n, combo) => onHit(k, n, combo);
      const sfx0 = o.sfx; o.sfx = (n, a) => { if (n !== 'hit') sfx0?.(n, a); }; // tiếng trúng phát ở onHit theo HOÀN HẢO / TỐT / combo (29.8)
    },
    bind(eng) { e = eng; fx = null; },
    draw(st) {
      if (!pill) { css(); pill = mountPill(st); host = document.createElement('div'); host.className = 'bdh'; pill.pill.parentElement.prepend(host); if (track) { const cr = document.createElement('div'); cr.className = 'bdc'; cr.textContent = '♪ ' + bossCredit(track); pill.pill.after(cr); } } // boss.js gắn cụm máu chung vào .bdh; .bdc: dòng ghi công CC BY dưới hàng phím (bắt buộc)
      if (!e) return;
      const v = view();
      st.title('💃 Nhảy đánh Boss'); st.info(`♪ ${track?.name || ''} · ${v.bpm} BPM · nhịp ${Math.min(v.done + (v.cell?.kind === 'swim' ? 1 : 0), v.n)} / ${v.n}`);
      st.score(e.dmg, 'CÚ'); st.combo(e.combo);
      pill.draw(st, v); pill.pill.classList.toggle('hot', e.combo >= 5);
    },
    // Mỗi khung (đang ở route): act 'boss:dance' một lần, sóng nhạc bay.
    frame(dt) {
      if (!actSent) { const m = me(); if (m) { actSent = true; m.act = 'boss:dance'; A.sendPos(); } }
      stepWaves(dt);
    },
    // Sau pose gốc (index.js pose, chỉ nhân vật mình): nhảy theo nhạc + động tác kết / vấp / siêu vũ điệu.
    after(m) {
      const ch = m.ch, B = 60 / (track?.bpm || 124), clk = bossClock(track), beats = (clk != null ? clk : (performance.now() - t0) / 1000) / B;
      const { d, u } = danceSlot(beats, off, DANCES.length); // kẹp phách âm lúc nhạc vừa bắt đầu
      danceFrame(ch, d, u, Math.abs(Math.sin(beats * Math.PI)));
      if (!fx) return;
      const a = nowS() - fx.at; if (a > fx.dur) { fx = null; return; }
      const k = Math.sin(Math.min(1, a / fx.dur) * Math.PI), tt = nowS();
      if (fx.k === 'strike') { // động tác kết: tay phải chỉ thẳng Boss, tay trái dang, chồm tới
        ch.armR.sh.rotation.x = mix(ch.armR.sh.rotation.x, -1.6, k); ch.armR.sh.rotation.z = mix(ch.armR.sh.rotation.z, -0.05, k); ch.armR.el.rotation.x = mix(ch.armR.el.rotation.x, 0, k);
        ch.armL.sh.rotation.x = mix(ch.armL.sh.rotation.x, -0.3, k); ch.armL.sh.rotation.z = mix(ch.armL.sh.rotation.z, 1.35, k); ch.armL.el.rotation.x = mix(ch.armL.el.rotation.x, -0.1, k);
        ch.spine.rotation.x = mix(ch.spine.rotation.x, 0.12, k); ch.pelvis.rotation.y = mix(ch.pelvis.rotation.y, 0, k); ch.spine.rotation.y = mix(ch.spine.rotation.y, 0, k);
        ch.legR.hip.rotation.x = mix(ch.legR.hip.rotation.x, 0.35, k); ch.legL.hip.rotation.x = mix(ch.legL.hip.rotation.x, -0.35, k); ch.legL.knee.rotation.x = mix(ch.legL.knee.rotation.x, 0.4, k);
      } else if (fx.k === 'super') { // siêu vũ điệu: hai tay chữ V lên trời, ngửa nhẹ
        for (const [arm, s] of [[ch.armL, 1], [ch.armR, -1]]) { arm.sh.rotation.x = mix(arm.sh.rotation.x, -2.75, k); arm.sh.rotation.z = mix(arm.sh.rotation.z, 0.5 * s, k); arm.el.rotation.x = mix(arm.el.rotation.x, 0, k); }
        ch.spine.rotation.x = mix(ch.spine.rotation.x, -0.2, k); ch.head.rotation.x = mix(ch.head.rotation.x, -0.3, k); ch.pelvis.rotation.y = mix(ch.pelvis.rotation.y, 0, k);
      } else { // vấp chân, loạng choạng
        ch.spine.rotation.x += 0.32 * k; ch.spine.rotation.z += Math.sin(tt * 17) * 0.24 * k; ch.head.rotation.z += Math.sin(tt * 13 + 1) * 0.3 * k;
        ch.legL.hip.rotation.x -= 0.55 * k; ch.legR.knee.rotation.x += 0.55 * k; ch.pelvis.position.y -= 0.07 * k;
        ch.armL.sh.rotation.z += 0.9 * k; ch.armR.sh.rotation.z -= 0.9 * k; ch.armL.sh.rotation.x -= 0.6 * k; ch.armR.sh.rotation.x -= 0.4 * k;
      }
    },
    end() {
      stopBossMusic(track);
      for (const w of waves) { scene.remove(w.s); w.s.material.dispose(); } waves.length = 0;
      for (const k in tex) tex[k].dispose();
      const m = me(); if (actSent && m && typeof m.act === 'string' && m.act.startsWith('boss:')) { m.act = null; A.sendPos(); } // hết lượt: xoá act (1 tin)
    },
  };
  function view() {
    const cl = e.cell;
    return { cell: cl, t: e.t, beat: 60 / e.bpm(), perf: PERF, good: GOOD, rev: false, fade: false, combo: e.combo, bpm: e.bpm(), done: e.done, n: e.q?.n || 16 };
  }
  const fire = (detail) => dispatchEvent(new CustomEvent('gym-boss-fx', { detail })); // boss.js: Boss lắc / nháy / cười khẩy / đổ mồ hôi / ngửa ra sau + chip "−5"
  // Số máu Boss mất mỗi cú chốt: "−8" HOÀN HẢO / "−5" TỐT xếp chồng trên đầu nhân vật: cú mới hiện ở dưới, đẩy các cú trước lên cao dần
  // mỗi số tan sau 3 s (giữ ≤ 6 số); tổng cộng dồn ở HUD "lượt này: N máu" (boss.js). Thanh máu chung giữ nguyên tới khi máy chủ chốt lúc hết lượt.
  let stack = null;
  function pop(n, big) {
    const hd = A.stage()?.el.querySelector('.hd'); if (!hd || !(n > 0)) return;
    if (!stack || stack.parentElement !== hd) { stack = document.createElement('div'); stack.className = 'bds'; hd.appendChild(stack); }
    const d = document.createElement('div'); d.className = `bdn${big ? ' p' : ''}`; d.textContent = `−${n}`; stack.appendChild(d);
    while (stack.children.length > 6) stack.firstChild.remove();
    setTimeout(() => d.remove(), 3000);
  }
  function onHit(k, n, combo) {
    const m = me();
    if (k === 'perfect') A.sfx(combo >= 5 ? 'danceP5' : 'danceP', { combo }); else if (k === 'good') A.sfx('danceGood'); else if (k === 'finp') A.sfx('danceP5', { combo: 10 });
    pop(n, k === 'perfect' || k === 'finp');
    if (k === 'miss') { fx = { k: 'stumble', at: nowS(), dur: 0.6 }; fire({ kind: 'miss' }); return; }
    if (k === 'finp' || k === 'fing') {
      if (m) { m.act = 'boss:fin'; A.sendPos(); }
      if (k === 'finp') { // SIÊU VŨ ĐIỆU
        fx = { k: 'super', at: nowS(), dur: 1.4 };
        const st = A.stage(); st?.flash(); A.shake(4, 350); A.sfx('gymDanceSuper');
        if (st) { const d = document.createElement('div'); d.className = 'ko bdk'; d.innerHTML = 'SIÊU VŨ ĐIỆU<small>PERFECT!</small>'; st.el.appendChild(d); setTimeout(() => d.remove(), 1500); }
        waveBurst(m, 6, 0.6); const to = bossAt(m); if (to) window.__gymParticles?.burst(to, 32, 'spark', 0.8);
      } else { fx = { k: 'strike', at: nowS(), dur: 0.6 }; waveBurst(m, 3, 0.45); }
      fire({ kind: k, n }); return;
    }
    fx = { k: 'strike', at: nowS(), dur: k === 'perfect' ? 0.55 : 0.4 };
    waveBurst(m, k === 'perfect' ? 3 : 1, k === 'perfect' ? 0.48 : 0.34);
    fire({ kind: k, n, combo });
  }
  // Tâm Đại ca: chỗ đứng cách thân 1,05 m theo hướng mặt (boss.js seat rot), ngang ngực Boss khổng lồ.
  function bossAt(m) { const s = m?.sitting; if (!s) return null; return new THREE.Vector3(s.x + Math.sin(s.rot || 0) * 1.05, 4.2, s.z + Math.cos(s.rot || 0) * 1.05); }
  function waveTex(col) {
    if (tex[col]) return tex[col];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    g.strokeStyle = col; g.lineWidth = 5; for (const r of [14, 22, 29]) { g.globalAlpha = 1 - r / 40; g.beginPath(); g.arc(32, 32, r, 0, 7); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = '#fff'; g.font = '900 30px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', 32, 34);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; tex[col] = t; return t;
  }
  function waveBurst(m, n, size) {
    const to = bossAt(m); if (!to) return;
    const p = m.ch.root.position, from = new THREE.Vector3(p.x, 1.35, p.z);
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: waveTex(i % 2 ? '#2dd4bf' : '#f472b6'), transparent: true, depthTest: false })); s.renderOrder = 7;
      s.scale.setScalar(size); s.position.copy(from); scene.add(s);
      waves.push({ s, from, to: to.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.6)), at: -i * 0.06, size, arc: 0.6 + Math.random() * 0.6 });
    }
  }
  function stepWaves(dt) {
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i]; w.at += dt; const u = w.at / WAVE_DUR;
      if (u < 0) { w.s.visible = false; continue; }
      if (u >= 1) { scene.remove(w.s); w.s.material.dispose(); waves.splice(i, 1); continue; }
      const k = sm(u); w.s.visible = true; w.s.position.lerpVectors(w.from, w.to, k); w.s.position.y += Math.sin(u * Math.PI) * w.arc;
      w.s.scale.setScalar(w.size * (1 + u * 0.8)); w.s.material.opacity = 1 - Math.max(0, u - 0.7) / 0.3;
    }
  }
  return c;
}
