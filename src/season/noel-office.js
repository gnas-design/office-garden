// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 🎄 Noel văn phòng (concept,–15).
// Chunk mùa: main.js chỉ import() file này khi ngày VN trong mùa XM_SEASON (cùng cổng nhạc Noel / chủ đề CSS); ở đây kiểm lại bằng xmSeason().
// 10 món: ❄️ tuyết (văn phòng 350 hạt quanh camera + Vườn Pet 600 + Nông Trại 300 hạt cỡ thật theo zoom, rơi trong shader; mỗi 20 phút 40 s tuyết dày ×1,6), 🎄 cây thông 2,4 m
// góc lounge + 🎁 6 hộp quà (bấm: nắp bật + lời chúc, 1 lần / ngày, không cộng 🪷), 💡 4 dây đèn, 🌿 3 vòng nguyệt quế, ⛄ 8 người tuyết mini,
// 🧦 6 tất dưới kệ Café, 🛷 xe tuần lộc bay ngang mỗi 3–7 phút, 🍃 2 chùm tầm gửi (2 người ≤ 1 m: tim + toast), 🏔️ tuyết đọng nóc tủ / buồng.
// Thêm: buồng Photobooth "nhà gừng" HO-HO-PHOTO, Vườn Pet (đất phủ tuyết 60 % ô, đèn đường → kẹo gậy, cây thông 2 m),
// Nông Trại (tuyết đọng ngoài ruộng, dây đèn rào cổng, cây thông 4,2 m cạnh biển "Đất mở thêm sau"), bảng chào mừng
// (1 lần / ngày / tài khoản), nút 🎄 Noel trên mebar (mở bảng Trang trí / Tuyết rơi / Xem lại lời chào; localStorage `noel-snow-off`).
// 0 relay / D1 / Convex / Worker; lịch xe tuần lộc + đợt tuyết dày tính từ Date.now() theo seed (mọi máy gần cùng lúc). Không âm thanh.
// Máy yếu (≤ 4 lõi / ≤ 4 GB / ?xmlite): chỉ đồ tĩnh, không tuyết / xe / nhấp nháy. prefers-reduced-motion: như máy yếu.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { xmSeason, xmFake, xmNow, xmPhase } from './xm-time.js';
import { setMeBtn } from '../mebtn.js';
import { mountSnowmen } from './xm-snowmen.js';

export const XM_DECO_OFF = 'xm-deco-off';
const SNOW_OFF = 'noel-snow-off', WELCOME_KEY = 'xm-welcome:', GIFT_KEY = 'xm-qua:';
const WEAK = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || /[?&]xmlite\b/.test(location.search);
const STILL = WEAK || !!matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// Bảng màu concept
const C = { red: '#c8102e', pine: '#1f6f43', pineD: '#14532d', gold: '#f6c453', goldL: '#fde68a', night: '#0f2a44', night2: '#1d4e7a', snow: '#f8fafc', ice: '#bfe6ff', candy: '#e11d48', ginger: '#a0632b', cream: '#fff1d6', wood: '#6b3f1d' };
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* chế độ riêng tư */ } };
const hash = (n) => { let x = (n | 0) ^ 0x9e3779b9; x = Math.imul(x ^ (x >>> 16), 0x85ebca6b); x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
const vnDay = () => new Date(xmNow() + 7 * 3600e3).toISOString().slice(0, 10);
const plain = (g) => { const p = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(p.attributes)) if (k !== 'position' && k !== 'normal') p.deleteAttribute(k); return p; };
const tint = (g, c) => { const p = plain(g), col = new THREE.Color(c), n = p.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); p.setAttribute('color', new THREE.BufferAttribute(a, 3)); return p; };
const WISHES = ['Chúc bạn Giáng sinh ấm áp 🎄', 'Deadline nhẹ như tuyết rơi ❄️', 'Năm mới bug ít, lương nhiều 💰', 'Merry Christmas! Nghỉ lễ vui nhé 🎅', 'Chúc team mình luôn cười như người tuyết ⛄', 'Ông già Noel đã ghi tên bạn vào sổ ngoan 📜', 'Cà phê nóng, task xanh, tâm an 🍵', 'Quà của hôm nay: một ngày suôn sẻ 🎁'];

const CSS = `
.mebar #meXmNoel.open{background:${C.red};border-color:rgba(246,196,83,.9);color:#fff;box-shadow:0 2px 10px rgba(200,16,46,.45)}
.mebar #meXmNoel.off:not(.open){opacity:.6}
.xm-pop{position:fixed;z-index:60;width:270px;padding:12px 14px;border-radius:12px;background:${C.night};border:1px solid rgba(246,196,83,.5);box-shadow:0 12px 30px rgba(0,0,0,.5);color:#e2e8f0;font-size:13px;display:grid;gap:8px}
.xm-pop label{display:flex;gap:8px;align-items:center;font-weight:700;cursor:pointer}
.xm-pop input{accent-color:${C.red};width:16px;height:16px}
.xm-pop small{color:#9fb6cc;line-height:1.4;margin:-4px 0 2px 24px}
.xm-pop button{justify-self:start;padding:4px 10px;border-radius:8px;border:1px solid rgba(246,196,83,.5);background:transparent;color:${C.goldL};font-size:12px;cursor:pointer}
.xm-toast{position:fixed;left:50%;top:132px;transform:translateX(-50%);z-index:70;padding:9px 16px;border-radius:12px;background:${C.night};border:1px solid rgba(246,196,83,.6);color:#fff;font-size:14px;font-weight:600;box-shadow:0 10px 26px rgba(0,0,0,.45);animation:xm-in .25s ease-out;pointer-events:none}
.xm-shopbar{position:fixed;left:50%;bottom:78px;transform:translateX(-50%);z-index:6;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 32px);padding:8px 8px 8px 16px;border-radius:12px;background:#0f2a44;border:1px solid rgba(246,196,83,.6);color:#fff;font-size:14px;font-weight:600;box-shadow:0 10px 26px rgba(0,0,0,.4);animation:xm-in .3s ease-out}
.xm-shopbar button{flex:none;width:26px;height:26px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.06);color:#e2e8f0;cursor:pointer}
.xm-heart{position:fixed;z-index:4;font-size:22px;pointer-events:none;animation:xm-heart 1.8s ease-out forwards;transform:translate(-50%,-50%)}
@keyframes xm-heart{0%{opacity:0;transform:translate(-50%,-50%) scale(.6)}15%{opacity:1;transform:translate(-50%,-70%) scale(1.1)}100%{opacity:0;transform:translate(-50%,-260%) scale(1)}}
.xm-ov{position:fixed;inset:0;z-index:9000;background:linear-gradient(180deg,rgba(15,42,68,.9),rgba(29,78,122,.88));overflow:hidden;animation:xm-in .35s ease-out;font-family:inherit}
.xm-ov.out{animation:xm-out .25s ease-in forwards}
.xm-flake{position:absolute;top:-12px;border-radius:50%;background:#f8fafc;pointer-events:none;animation:xm-fall linear infinite;will-change:transform}
.xm-card{position:absolute;left:50%;top:50%;width:min(800px,calc(100vw - 32px));min-height:440px;transform:translate(-50%,-50%);border-radius:24px;box-sizing:border-box;padding:78px 40px 104px;background:linear-gradient(180deg,${C.night},${C.night2});border:4px solid ${C.gold};box-shadow:0 0 0 6px rgba(246,196,83,.18),0 30px 70px rgba(0,0,0,.55);color:#e2e8f0}
.xm-wreath{position:absolute;left:50%;top:-46px;width:104px;height:104px;transform:translateX(-50%)}
.xm-baub{position:absolute;top:0;width:2px;background:rgba(246,196,83,.8);transform-origin:top center;animation:xm-swing 3.2s ease-in-out infinite}
.xm-baub i{position:absolute;left:50%;bottom:-24px;width:26px;height:26px;margin-left:-13px;border-radius:50%;box-shadow:inset -4px -5px 0 rgba(0,0,0,.18)}
.xm-baub i::before{content:'';position:absolute;left:9px;top:-5px;width:8px;height:6px;border-radius:2px;background:${C.gold}}
.xm-x{position:absolute;top:18px;right:18px;width:32px;height:32px;border-radius:8px;color:#e2e8f0;font-size:15px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.25);cursor:pointer}
.xm-hint{position:absolute;top:26px;right:60px;font-size:12px;color:rgba(226,232,240,.75)}
.xm-t{position:relative;text-align:center;white-space:nowrap;font-size:clamp(24px,3.6vw,38px);font-weight:900;line-height:1.2;letter-spacing:-.5px;color:${C.gold};-webkit-text-stroke:2px ${C.red};paint-order:stroke fill;text-shadow:0 0 18px rgba(246,196,83,.45)}
.xm-t .cap{position:relative;display:inline-block}
.xm-t .cap::before{content:'';position:absolute;left:12%;right:18%;top:-4px;height:8px;border-radius:10px 10px 3px 3px;background:#fff;box-shadow:0 1px 0 rgba(0,0,0,.12)}
.xm-sub{list-style:none;margin:26px auto 0;padding:0;display:grid;gap:10px;width:min(440px,100%)}
.xm-sub li{display:flex;gap:12px;align-items:center;padding:8px 16px;border-radius:12px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);font-size:17px;font-weight:700;color:#fff}
.xm-foot{position:absolute;left:38px;bottom:32px;display:flex;gap:10px;font-size:24px}
.xm-go{position:absolute;right:36px;bottom:26px;display:flex;align-items:center;gap:16px}
.xm-ring{position:relative;width:36px;height:36px}.xm-ring svg{position:absolute;inset:0}
.xm-ring circle+circle{animation:xm-count 12s linear forwards}
.xm-ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:12px;color:${C.goldL};font-variant-numeric:tabular-nums}
.xm-btn{height:42px;padding:0 20px;border:2px solid ${C.red};border-radius:12px;background:${C.gold};color:#1f1300;font-weight:900;font-size:16px;cursor:pointer;box-shadow:0 6px 18px rgba(246,196,83,.35)}
.xm-sleigh{position:absolute;top:-70px;left:-160px;font-size:38px;white-space:nowrap;animation:xm-sleigh 7s linear infinite}
@keyframes xm-in{from{opacity:0}}@keyframes xm-out{to{opacity:0}}
@keyframes xm-fall{to{transform:translate3d(26px,calc(100vh + 30px),0)}}
@keyframes xm-swing{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}
@keyframes xm-count{from{stroke-dashoffset:0}to{stroke-dashoffset:100.5}}
@keyframes xm-sleigh{to{transform:translateX(1150px)}}
@media (prefers-reduced-motion:reduce){.xm-ov *,.xm-ov{animation:none!important}.xm-flake,.xm-sleigh{display:none}}
`;
const WREATH_SVG = `<svg class="xm-wreath" viewBox="0 0 100 100"><circle cx="50" cy="50" r="34" fill="none" stroke="${C.pineD}" stroke-width="20"/><circle cx="50" cy="50" r="34" fill="none" stroke="${C.pine}" stroke-width="13" stroke-dasharray="7 5"/>
${[0, 45, 100, 150, 200, 250, 300].map((a, i) => `<circle cx="${50 + 34 * Math.cos(a / 57.3)}" cy="${50 + 34 * Math.sin(a / 57.3)}" r="4.5" fill="${i % 2 ? C.gold : C.red}"/>`).join('')}
<path d="M30 22 Q50 8 70 22" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M50 84 L38 74 L38 94 Z M50 84 L62 74 L62 94 Z" fill="${C.red}"/><path d="M50 84 L44 100 M50 84 L56 100" stroke="${C.red}" stroke-width="5"/><circle cx="50" cy="84" r="5" fill="#9f0c22"/></svg>`;
const capWords = (s) => s.split(' ').map((w, i) => (i % 2 === 0 && w.length > 2 ? `<span class="cap">${w}</span>` : w)).join(' ');
const WELCOME_HTML = (n, eve) => `${Array.from({ length: n }, (_, i) => { const s = 3 + Math.round(hash(i + 50) * 5); return `<span class="xm-flake" style="left:${(hash(i + 3) * 100).toFixed(1)}%;width:${s}px;height:${s}px;opacity:${(0.55 + hash(i + 9) * 0.35).toFixed(2)};animation-duration:${(8 + hash(i + 90) * 8).toFixed(1)}s;animation-delay:-${(hash(i + 130) * 16).toFixed(1)}s"></span>`; }).join('')}
<div class="xm-card" role="dialog" aria-modal="true" aria-label="Chào mừng mùa Noel">
${eve ? '<div class="xm-sleigh">🛷🦌🦌</div>' : ''}${WREATH_SVG}
${[[9, 50, C.red], [18, 30, C.pine], [82, 46, C.gold]].map(([l, h, c], i) => `<span class="xm-baub" style="left:${l}%;height:${h}px;animation-delay:-${i}s"><i style="background:${c}"></i></span>`).join('')}
<button class="xm-x" type="button" aria-label="Đóng">✕</button><div class="xm-hint">Tắt trang trí ở nút 🎄 Noel phía dưới</div>
<div class="xm-t">${eve ? capWords('🎅 Đêm Giáng sinh vui vẻ!') : `${capWords('Merry Christmas')} · ${capWords('Giáng sinh an lành')} 🎄`}</div>
<ul class="xm-sub"><li><span>🎄</span><span>Văn phòng có tuyết tới 31/12</span></li><li><span>🛍️</span><span>Cửa hàng Noel đã mở</span></li><li><span>📸</span><span>Photobooth có 8 khung Noel</span></li></ul>
<div class="xm-foot"><span>⛄</span><span>🎁</span><span>🔔</span></div>
<div class="xm-go"><div class="xm-ring"><svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="16" stroke="rgba(246,196,83,.25)" stroke-width="2"/><circle cx="18" cy="18" r="16" stroke="${C.gold}" stroke-width="2" stroke-linecap="round" stroke-dasharray="100.5" transform="rotate(-90 18 18)"/></svg><b>12</b></div><button class="xm-btn" type="button">Vào văn phòng →</button></div>
</div>`;

// ---------- Bảng chào mừng (mockup 13): 12 s tự đóng, Esc / Enter / ✕ / nút / bấm nền đóng; 24–25/12 đổi tiêu đề + xe tuần lộc ----------
function showWelcome() {
  const md = vnDay().slice(5), eve = md === '12-24' || md === '12-25';
  const ov = document.createElement('div');
  ov.className = 'xm-ov'; ov.innerHTML = WELCOME_HTML(WEAK ? 20 : 60, eve);
  document.body.appendChild(ov);
  let left = 12, done = false;
  const num = ov.querySelector('.xm-ring b');
  const tick = setInterval(() => { left -= 1; num.textContent = String(Math.max(left, 0)); if (left <= 0) close(); }, 1000);
  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' || e.key === 'Enter') close();
    e.preventDefault(); e.stopImmediatePropagation();
  };
  function close() {
    if (done) return; done = true;
    clearInterval(tick); removeEventListener('keydown', onKey, true);
    ov.classList.add('out'); setTimeout(() => ov.remove(), 260);
  }
  addEventListener('keydown', onKey, true);
  ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('.xm-x, .xm-btn')) close(); });
  ov.querySelector('.xm-btn').focus({ preventScroll: true });
  return close;
}
function toast(text, ms = 3200) { const e = document.createElement('div'); e.className = 'xm-toast'; e.textContent = text; document.body.appendChild(e); setTimeout(() => e.remove(), ms); }

// ---------- Tuyết: Points, vị trí tính trong vertex shader theo uTime; rơi 0,5–1,1 m/s, lắc ±0,25 m chu kỳ 3–5 s, gió nghiêng 5° về đông ----------
// follow: hộp w × d quanh camera (văn phòng), cắt theo `clip` (chỉ hiện trong văn phòng); không follow: phủ cố định `box` (Vườn Pet).
// Mỗi lớp có thêm 60 % hạt chỉ hiện trong đợt tuyết dày (aBurst = 1, alpha × uBurst).
// out (ngoài trời: Vườn Pet, Nông Trại; "tuyết nhìn giả"): hạt theo cỡ thật 6–14 cm (to / nhỏ theo zoom như cảnh, 1,2–7 px), nhạt hơn
// xuống dưới 0,9 m thì nhỏ + mờ dần như tan (không phủ lên cục phân / đồ sát đất).
function makeSnow({ n, box, H = 4, follow = false, clip = null, out = false }) {
  const N = Math.round(n * 1.6), pos = new Float32Array(N * 3), a = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { pos.set([hash(i * 5 + 1) * box.w, hash(i * 5 + 2) * H, hash(i * 5 + 3) * box.d], i * 3); a.set([hash(i * 5 + 4), hash(i * 7 + 11), hash(i * 3 + 17), i < n ? 0 : 1], i * 4); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aR', new THREE.BufferAttribute(a, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); // vị trí do shader quyết định
  const uni = { uTime: { value: 0 }, uO: { value: new THREE.Vector2(box.x0, box.z0) }, uWD: { value: new THREE.Vector3(box.w, box.d, H) }, uBurst: { value: 0 }, uDpr: { value: 1 }, uVH: { value: 900 },
    uClip: { value: clip ? new THREE.Vector4(clip.x0, clip.x1, clip.z0, clip.z1) : new THREE.Vector4(-1e9, 1e9, -1e9, 1e9) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, defines: out ? { OUT: 1 } : {},
    vertexShader: `attribute vec4 aR; uniform float uTime, uBurst, uDpr, uVH; uniform vec2 uO; uniform vec3 uWD; uniform vec4 uClip; varying float vA;
      void main(){ float sp = 0.5 + 0.6 * aR.y, fall = uTime * sp, per = 3.0 + 2.0 * aR.z;
        vec3 p = position; p.y = uWD.z - mod(uWD.z - position.y + fall, uWD.z);
        p.x += fall * 0.0875 + sin(uTime * 6.2832 / per + aR.x * 40.0) * 0.25; p.z += cos(uTime * 4.0 / per + aR.z * 23.0) * 0.12;
        p.x = uO.x + mod(p.x - uO.x, uWD.x); p.z = uO.y + mod(p.z - uO.y, uWD.y);
        float inside = step(uClip.x, p.x) * step(p.x, uClip.y) * step(uClip.z, p.z) * step(p.z, uClip.w);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        vA = inside * (0.55 + 0.35 * aR.z) * mix(1.0, uBurst, aR.w);
      #ifdef OUT
        float g = smoothstep(0.0, 0.9, p.y), px = (0.06 + 0.08 * aR.x) * (0.5 + 0.5 * g) * projectionMatrix[1][1] * uVH * 0.5 / (projectionMatrix[3][3] > 0.5 ? 1.0 : max(0.1, -(modelViewMatrix * vec4(p, 1.0)).z));
        gl_PointSize = clamp(px, 1.2 * uDpr, 7.0 * uDpr); vA *= 0.8 * g * clamp(px / (2.5 * uDpr), 0.4, 1.0);
      #else
        gl_PointSize = (3.0 + 4.0 * aR.x) * uDpr; vA *= smoothstep(0.0, 0.3, p.y);
      #endif
      }`,
    fragmentShader: `varying float vA; void main(){ if (vA < 0.01) discard; float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
      gl_FragColor = vec4(mix(vec3(0.973, 0.98, 0.988), vec3(0.62, 0.72, 0.84), smoothstep(0.2, 0.48, d)), vA * smoothstep(0.5, 0.25, d)); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.renderOrder = 5; pts.frustumCulled = false;
  const half = new THREE.Vector2(box.w / 2, box.d / 2);
  return {
    obj: pts, N, n,
    update(t, burst, dpr, target, vh) { uni.uVH.value = vh; uni.uTime.value = t; uni.uBurst.value = burst; uni.uDpr.value = dpr; if (follow && target) uni.uO.value.set(target.x - half.x, target.z - half.y); },
    thin(k) { geo.setDrawRange(0, k >= 1 ? Infinity : Math.round(n * k)); },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
// Đợt tuyết dày: mỗi 20 phút (QA ?xmburst: mỗi 60 s) có 40 s mật độ ×1,6, vào / ra mềm 4 s; giờ đặt theo seed của cửa sổ.
const burstAt = (now) => {
  const W = /[?&]xmburst\b/.test(location.search) ? 60_000 : 1_200_000, D = 40_000, w = Math.floor(now / W), st = w * W + hash(w + 777) * (W - D), u = (now - st) / 1000;
  return now < st || now > st + D ? 0 : Math.min(1, u / 4, (D / 1000 - u) / 4);
};

// ---------- Hình dựng sẵn (màu theo đỉnh, gộp được) ----------
function treeParts(h, x, z, rot) { // 3 tầng nón + thân + chậu đỏ có tuyết đọng mép tầng
  const parts = [tint(new THREE.CylinderGeometry(0.06 * h, 0.08 * h, 0.2 * h, 8).translate(0, 0.1 * h, 0), C.wood), tint(new THREE.CylinderGeometry(0.17 * h, 0.2 * h, 0.12 * h, 10).translate(0, 0.06 * h, 0), C.red)];
  [[0.36, 0.34, 0.16], [0.28, 0.3, 0.4], [0.19, 0.28, 0.62]].forEach(([r, hh, y], i) => {
    parts.push(tint(new THREE.ConeGeometry(r * h, hh * h, 12).translate(0, (y + hh / 2) * h, 0), i % 2 ? C.pineD : C.pine));
    parts.push(tint(new THREE.TorusGeometry(r * h * 0.86, 0.018 * h, 4, 14).rotateX(Math.PI / 2).translate(0, (y + 0.02) * h, 0), C.snow)); // tuyết đọng mép tầng
  });
  for (const p of parts) p.rotateY(rot).translate(x, 0, z);
  return parts;
}
function starGeo(r) {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  return new THREE.ExtrudeGeometry(s, { depth: r * 0.3, bevelEnabled: false }).translate(0, 0, -r * 0.15);
}
function wreathParts(x, y, z, ry) { // Ø 0,6 m, nơ đỏ, 6 quả châu nhỏ; mặt quay theo ry
  const out = [tint(new THREE.TorusGeometry(0.24, 0.07, 8, 20), C.pine), tint(new THREE.TorusGeometry(0.24, 0.035, 6, 20).translate(0, 0, 0.04), C.pineD)];
  for (const k of [1, -1]) out.push(tint(new THREE.ConeGeometry(0.07, 0.15, 4).rotateZ(-k * Math.PI / 2).translate(k * 0.075, -0.24, 0.06), C.red));
  out.push(tint(new THREE.SphereGeometry(0.035, 6, 4).translate(0, -0.24, 0.07), C.red));
  for (let i = 0; i < 6; i++) { const a = 0.4 + i * 0.95; out.push(tint(new THREE.SphereGeometry(0.035, 6, 4).translate(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.07), i % 2 ? C.gold : C.red)); }
  for (const p of out) p.rotateY(ry).translate(x, y, z);
  return out;
}
function mistletoeParts(x, y, z) { // chùm lá xanh + quả trắng + nơ đỏ, treo dây
  const out = [tint(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4).translate(0, 0.15, 0), C.gold)];
  for (let i = 0; i < 6; i++) { const a = i * 1.05; out.push(tint(new THREE.SphereGeometry(0.06, 6, 4).scale(1.6, 0.5, 0.8).rotateY(a).rotateZ(0.5).translate(Math.cos(a) * 0.07, -0.02, Math.sin(a) * 0.07), i % 2 ? C.pine : '#3f9a5c')); }
  for (let i = 0; i < 5; i++) out.push(tint(new THREE.SphereGeometry(0.022, 6, 4).translate(Math.cos(i * 1.3) * 0.04, -0.06, Math.sin(i * 1.3) * 0.04), C.snow));
  out.push(tint(new THREE.BoxGeometry(0.12, 0.05, 0.03).translate(0, 0.03, 0), C.red));
  for (const p of out) p.translate(x, y, z);
  return out;
}

function mountFx({ scene, camera, renderer, cafe, rooms, layout, nav, actionHits, members, me, busy, snowOn }) {
  const root = new THREE.Group(); root.name = 'noel-office'; scene.add(root);
  const disposables = [], blocks = [], attached = [], updaters = [], hits = [];
  const keep = (...xs) => { disposables.push(...xs); return xs[0]; };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  const blockAt = (x, z, r) => { if (nav) blocks.push(nav.block(x - r, x + r, z - r, z + r)); };
  const free = (cands, r) => cands.find(([x, z]) => !nav || !nav.hits(x, z, r));
  const f = layout.floor, wallX = cafe ? cafe.X0 - 0.35 : f.x1, G = layout.garden, dz = G?.doorZ;
  const vmat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  const stat = []; // mọi đồ tĩnh màu đặc → 1 mesh

  // Ánh sáng ngả lạnh nhẹ ("chưa lạnh lẽo": nhân 0,97 / 1,0 / 1,05 thay cho ấm 1,04 / 1 / 0,96 của concept), không tối đi; trả lại khi gỡ
  const lights = []; scene.traverse((o) => { if (o.isHemisphereLight || o.isDirectionalLight) { lights.push([o, o.color.clone()]); o.color.multiply(new THREE.Color(0.97, 1, 1.05)); } });

  // ---- Bóng đèn dùng chung (dây đèn, đèn trên cây): 1 InstancedMesh, mỗi bóng có màu gốc + kiểu nháy ----
  const bulbs = []; // { pos, color, mode: 'blink'|'chase', ph }
  const balls = []; // châu trên cây { pos, r, color }
  const stars = []; // { pos, r }
  const cords = []; // điểm cặp cho LineSegments
  const string = (a, b, n, sag, k0) => { // dây võng từ a tới b, n bóng
    const at = (u) => new THREE.Vector3().lerpVectors(a, b, u).setY(THREE.MathUtils.lerp(a.y, b.y, u) - sag * 4 * u * (1 - u));
    for (let j = 0; j < 24; j++) cords.push(at(j / 24), at((j + 1) / 24));
    const P = [C.red, C.pine, C.gold, '#ffffff'];
    for (let j = 0; j < n; j++) bulbs.push({ pos: at((j + 0.5) / n).add(new THREE.Vector3(0, -0.06, 0)), color: P[(j + k0) % 4], mode: 'blink', ph: j * 0.9 + k0 });
  };
  const tree = (x, z, h, seed, nBall, nLight, withGifts) => {
    const rot = hash(seed) * 6.28; stat.push(...treeParts(h, x, z, rot));
    const cone = (u, a, k) => { const y = 0.2 + u * 0.66, r = (0.33 - u * 0.31) * k; return new THREE.Vector3(x + Math.cos(a) * r * h, y * h, z + Math.sin(a) * r * h); };
    const BC = [C.red, C.gold, C.snow, '#2563eb', C.red, C.gold];
    for (let i = 0; i < nBall; i++) balls.push({ pos: cone(hash(seed * 31 + i) * 0.85, i * 2.4, 0.98), r: 0.032 * h, color: BC[i % BC.length] });
    for (let i = 0; i < nLight; i++) { const u = (i / nLight) * 0.92; bulbs.push({ pos: cone(u, u * 6.28 * 3.4, 1.02), color: [C.gold, C.red, '#ffffff', C.pine][i % 4], mode: 'chase', ph: i / nLight, sz: 0.7 * Math.max(1, h / 2.4) }); }
    stars.push({ pos: new THREE.Vector3(x, 0.98 * h, z), r: 0.09 * h });
    blockAt(x, z, 0.34 * h + (withGifts ? 0.25 : 0.05));
  };

  const bigTree = (bx, bz, seed) => { tree(bx, bz, 4.2, seed, 40, 56, false);
    for (let i = 0; i < 5; i++) { const a = 0.5 + i * 1.25, w = 0.35 + hash(80 + i) * 0.2, hh = w * 0.8, gx = bx + Math.cos(a) * 1.75, gz = bz + Math.sin(a) * 1.75;
      const box = (bw, bh, bd, c) => stat.push(tint(new THREE.BoxGeometry(bw, bh, bd).rotateY(-a).translate(gx, hh / 2, gz), c));
      box(w, hh, w, [C.red, C.gold, C.pine][i % 3]); box(w * 1.02, hh * 1.01, w * 0.16, C.snow); box(w * 0.16, hh * 1.01, w * 1.02, C.snow); }
    blockAt(bx, bz, 2.0); };
  // ---- 🎄 Cây thông lớn 2,4 m: góc lounge cạnh sofa Café, chỗ trống trước kính + 🎁 6 hộp quà ----
  let gifts = null;
  if (cafe) {
    const { X0, X1, Z0, MID, cafeZ, sx } = cafe;
    const sp = free([[sx + 3.4, cafeZ + 0.8], [sx + 3.4, cafeZ + 2.2], [sx + 2.7, cafeZ - 1.7], [sx - 2.6, cafeZ - 1.9], [sx + 2.7, cafeZ + 0.6], [X1 - 0.9, MID - 0.9], [X0 + 0.9, MID - 0.9]], 1.0);
    if (sp) {
      const [tx, tz] = sp; tree(tx, tz, 2.4, 3, 24, 30, true);
      // 6 hộp 0,25–0,45 m: thân gộp tĩnh, nắp instanced (bấm: nắp bật)
      const G6 = [], lidM = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(1, 1, 1)), keep(new THREE.MeshStandardMaterial({ roughness: 0.6 })), 6);
      const PAPER = [C.red, C.pine, C.gold, C.red, C.gold, C.pine];
      for (let i = 0; i < 6; i++) {
        const a = 0.3 + i * 1.05 + hash(40 + i) * 0.3, r = 0.95 + hash(50 + i) * 0.15, w = 0.25 + hash(60 + i) * 0.2, hh = w * (0.7 + hash(70 + i) * 0.3);
        const gx = tx + Math.cos(a) * r, gz = tz + Math.sin(a) * r, body = hh * 0.82;
        const box = (bw, bh, bd, c, y) => stat.push(tint(new THREE.BoxGeometry(bw, bh, bd).rotateY(-a).translate(gx, y, gz), c));
        box(w, body, w, PAPER[i], body / 2); box(w * 1.02, body * 1.01, w * 0.16, C.snow, body / 2); box(w * 0.16, body * 1.01, w * 1.02, C.snow, body / 2);
        G6.push({ x: gx, z: gz, a, w, body, lid: hh - body, open: 0 });
        lidM.setColorAt(i, col.set(PAPER[i]).multiplyScalar(1.1));
      }
      const setLid = (i) => { const g = G6[i], k = g.open, lift = Math.sin(Math.min(1, k) * Math.PI / 2) * 0.25; q.setFromEuler(new THREE.Euler(k > 0 ? -0.6 * Math.min(1, k) : 0, -g.a, 0, 'YXZ')); lidM.setMatrixAt(i, m.compose(p.set(g.x, g.body + g.lid / 2 + lift, g.z), q, s.set(g.w * 1.06, g.lid, g.w * 1.06))); };
      G6.forEach((_, i) => setLid(i)); lidM.castShadow = false; root.add(lidM);
      // vùng bấm vô hình phủ đống quà
      const hit = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.35, 1.35, 0.7, 12)), keep(new THREE.MeshBasicMaterial({ visible: false })));
      hit.position.set(tx, 0.35, tz); root.add(hit); hits.push(hit);
      hit.userData.title = '🎁 Quà Noel · bấm mở (mỗi ngày 1 lần)';
      let anim = -1, animT = 0;
      hit.userData.action = () => {
        const key = GIFT_KEY + vnDay();
        if (lsGet(key)) { toast('🎁 Hôm nay bạn mở quà rồi, mai quay lại nhé!'); return; }
        lsSet(key, '1'); anim = Math.floor(Math.random() * 6); animT = 0;
        toast(`🎉 ${WISHES[Math.floor(Math.random() * WISHES.length)]}`, 4500);
      };
      updaters.push((dt) => { if (anim < 0) return; animT += dt; const g = G6[anim]; g.open = animT < 0.4 ? animT / 0.4 : animT < 2.4 ? 1 : Math.max(0, 1 - (animT - 2.4) / 0.6); setLid(anim); lidM.instanceMatrix.needsUpdate = true; if (animT > 3) { g.open = 0; setLid(anim); anim = -1; } });
      gifts = G6;
    }
  }

  // ---- 🎄 Cây thông Noel lớn 4,2 m ("thiếu cây thông Noel to to"): khoảng sàn trống lớn nhất văn phòng = góc trước bên phải Café & Chill
  // thấy rõ từ toàn cảnh; xa cửa Café / cửa Game Room nên không chắn lối, không chạm bàn (khu làm việc kín bàn: không đặt ở đó); 40 châu, 56 đèn xoắn, sao 0,38 m, 5 hộp quà trang trí (không bấm được)
  if (cafe) { const { X1, MID } = cafe;
    const big = free([[X1 - 2.6, MID - 3.0], [X1 - 2.6, MID - 4.5], [X1 - 4.2, MID - 3.0]], 1.9);
    if (big) bigTree(...big, 21); }

  // ---- 🏔️ Tuyết đọng chân tường ("lạnh lẽo hơn"): ụ tuyết thấp dọc chân tường sau + tường tây văn phòng và tường sau Café, sát tường không chặn lối ----
  { const drift = (x0, z0, x1, z1, seed) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 0.6));
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, r = 0.38 + hash(seed + i) * 0.3; stat.push(tint(new THREE.SphereGeometry(1, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(r * 1.3, r * 0.5, r * 0.75).rotateY(Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2).translate(x0 + (x1 - x0) * u, 0.01, z0 + (z1 - z0) * u), i % 3 ? C.snow : '#e6f2fb')); } };
    const wr = layout.walkRight ?? f.x1;
    drift(f.x0 + 0.3, f.z0 + 0.22, wr - 0.3, f.z0 + 0.22, 500); // chân tường sau
    drift(f.x0 + 0.22, f.z0 + 0.3, f.x0 + 0.22, (dz ?? f.z1) - 2.2, 600); if (dz != null) drift(f.x0 + 0.22, dz + 2.2, f.x0 + 0.22, f.z1 - 0.3, 650); // tường tây, chừa cửa hông
    if (cafe) drift(cafe.X0 + 5.2, cafe.Z0 + 0.22, cafe.X1 - 2.4, cafe.Z0 + 0.22, 700); } // tường sau Café, chừa quầy / kệ

  // ---- 💡 4 dây đèn (12–16 bóng): quầy Café, cửa Café (cửa chính), cửa hông ra Vườn Pet, mép trần trên dãy bàn ----
  if (cafe) {
    const { X0, Z0, cafeZ } = cafe;
    string(new THREE.Vector3(X0 + 0.3, 2.85, Z0 + 0.1), new THREE.Vector3(X0 + 4.8, 2.85, Z0 + 0.1), 14, 0.22, 0);
    string(new THREE.Vector3(wallX + 0.08, 2.45, cafeZ - 1.15), new THREE.Vector3(wallX + 0.08, 2.45, cafeZ + 1.15), 12, 0.28, 1);
  }
  if (dz != null) string(new THREE.Vector3(f.x0 + 0.1, 2.75, dz - 2.1), new THREE.Vector3(f.x0 + 0.1, 2.75, dz + 2.1), 16, 0.32, 2);
  { const wr = layout.walkRight ?? f.x1, cx = (f.x0 + wr) / 2; string(new THREE.Vector3(cx - 7, 3.05, f.z0 + 0.08), new THREE.Vector3(cx + 7, 3.05, f.z0 + 0.08), 16, 0.35, 3); }

  // ---- 🌿 3 vòng nguyệt quế: cửa Café, cửa hông, tường ảnh Photobooth ----
  if (cafe) stat.push(...wreathParts(wallX + 0.1, 2.05, cafe.cafeZ, Math.PI / 2));
  if (dz != null) stat.push(...wreathParts(f.x0 + 0.1, 2.15, dz, Math.PI / 2));
  if (rooms?.photoWall) { rooms.photoWall.updateMatrixWorld(true); const w = rooms.photoWall.localToWorld(new THREE.Vector3(0, 0, 0.15)); stat.push(...wreathParts(w.x, 2.75, w.z, rooms.photoWall.rotation.y)); }

  // ---- 🧦 6 tất Noel dưới kệ / quầy Café (tường sau) ----
  if (cafe) for (let i = 0; i < 6; i++) {
    const x = cafe.X0 + 0.55 + i * 0.7, z = cafe.Z0 + 0.12, y = 2.2;
    stat.push(tint(new THREE.BoxGeometry(0.14, 0.24, 0.05).translate(x, y - 0.12, z), C.red), tint(new THREE.BoxGeometry(0.19, 0.1, 0.05).translate(x + 0.035, y - 0.27, z), C.red), tint(new THREE.BoxGeometry(0.18, 0.07, 0.07).translate(x, y, z + 0.005), C.snow));
  }

  // ---- 🍃 2 chùm tầm gửi: khung cửa Café + cửa buồng Photobooth ----
  const mist = [];
  if (cafe) { stat.push(...mistletoeParts(wallX + 0.25, 2.25, cafe.cafeZ)); mist.push(new THREE.Vector3(wallX + 0.25, 0, cafe.cafeZ)); }

  // ---- 🏔️ Tuyết đọng: nóc kệ sách Café, nóc tủ nước ----
  if (cafe) { stat.push(tint(new THREE.BoxGeometry(1.86, 0.06, 0.42).translate(cafe.X1 - 1.3, 2.03, cafe.Z0 + 0.25), C.snow)); stat.push(tint(new THREE.BoxGeometry(0.42, 0.05, 0.42).translate(cafe.X0 + 4.1, 1.2, cafe.Z0 + 0.35), C.snow)); }

  // ---- ⛄ 8 người tuyết mini 0,2 m: mỗi dãy bàn 1 (bàn đầu mỗi khu), quầy Café, nóc kệ sách; lắc đầu khi có người < 1,5 m ----
  const sm = [];
  { const seen = new Set();
    for (const mb of members()) { const d = mb.desk, zk = mb.seat?.zone?.key; if (!d?.isObject3D || !zk || seen.has(zk) || sm.length >= 6) continue; seen.add(zk); d.updateMatrixWorld(true); sm.push(d.localToWorld(new THREE.Vector3(-0.62, 0.88, 0.95)).setY(0.88)); } // góc sau bên phải mặt bàn, cạnh màn hình (không bị người ngồi che)
    if (cafe) sm.push(new THREE.Vector3(cafe.X0 + 1.2, 1.01, cafe.Z0 + 0.62), new THREE.Vector3(cafe.X1 - 0.75, 2.06, cafe.Z0 + 0.25)); }
  let smBody = null, smHead = null;
  if (sm.length) {
    const bodyG = keep(mergeGeometries([tint(new THREE.SphereGeometry(0.06, 10, 8).translate(0, 0.055, 0), C.snow), tint(new THREE.SphereGeometry(0.045, 10, 8).translate(0, 0.135, 0), C.snow), tint(new THREE.TorusGeometry(0.03, 0.012, 5, 10).rotateX(Math.PI / 2).translate(0, 0.165, 0), C.red)]));
    const headG = keep(mergeGeometries([tint(new THREE.SphereGeometry(0.035, 10, 8).translate(0, 0.035, 0), C.snow), tint(new THREE.ConeGeometry(0.008, 0.04, 6).rotateX(Math.PI / 2).translate(0, 0.035, 0.05), '#f97316'),
      tint(new THREE.SphereGeometry(0.006, 4, 3).translate(-0.013, 0.045, 0.031), '#111827'), tint(new THREE.SphereGeometry(0.006, 4, 3).translate(0.013, 0.045, 0.031), '#111827'), tint(new THREE.ConeGeometry(0.032, 0.06, 8).translate(0, 0.09, 0), C.red), tint(new THREE.SphereGeometry(0.01, 5, 4).translate(0, 0.122, 0), C.snow)]));
    smBody = new THREE.InstancedMesh(bodyG, vmat, sm.length); smHead = new THREE.InstancedMesh(headG, vmat, sm.length);
    const toCam = Math.PI / 4; // mặt quay về camera iso mặc định (+x +z)
    const placeHead = (i, roll) => { q.setFromEuler(new THREE.Euler(0, toCam, roll)); smHead.setMatrixAt(i, m.compose(p.copy(sm[i]).setY(sm[i].y + 0.165), q, s.set(1, 1, 1))); };
    sm.forEach((v, i) => { q.setFromAxisAngle(p.set(0, 1, 0), toCam); smBody.setMatrixAt(i, m.compose(v, q, s.set(1, 1, 1))); placeHead(i, 0); });
    for (const o of [smBody, smHead]) { o.castShadow = false; root.add(o); }
    if (!STILL) { let acc = 0; const near = new Array(sm.length).fill(false);
      updaters.push((dt, now) => {
        if ((acc += dt) >= 0.25) { acc = 0; const ps = members().map((mb) => mb.ch?.root?.position).filter(Boolean); sm.forEach((v, i) => { near[i] = ps.some((pp) => Math.hypot(pp.x - v.x, pp.z - v.z) < 1.5); }); }
        if (!near.some(Boolean)) return;
        sm.forEach((_, i) => placeHead(i, near[i] ? Math.sin(now / 160 + i) * 0.25 : 0)); smHead.instanceMatrix.needsUpdate = true;
      }); }
  }

  // ---- Buồng Photobooth "nhà gừng" HO-HO-PHOTO (concept): chỉ thêm lớp, không đổi hình học ----
  if (rooms?.booth) {
    const B = rooms.booth, deco = new THREE.Group(); deco.name = 'xm-booth'; B.add(deco); attached.push([B, deco]);
    const canvasTex = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const ginger = canvasTex(256, 384, (g, w, h) => { // mặt bánh gừng + kem zig-zag + viền kẹo gậy hai mép
      g.fillStyle = C.ginger; g.fillRect(0, 0, w, h); g.strokeStyle = C.cream; g.lineWidth = 7; g.lineJoin = 'round';
      for (const y of [70, 300]) { g.beginPath(); for (let x = 0; x <= w; x += 22) g.lineTo(x, y + ((x / 22) % 2 ? 12 : -12)); g.stroke(); }
      g.fillStyle = C.cream; for (let x = 18; x < w; x += 36) { g.beginPath(); g.arc(x, 22, 6, 0, 7); g.fill(); }
      for (const x0 of [0, w - 18]) for (let y = 0; y < h; y += 24) { g.fillStyle = (y / 24) % 2 ? '#fff' : C.candy; g.fillRect(x0, y, 18, 24); }
    });
    const gm = keep(new THREE.MeshStandardMaterial({ map: ginger, roughness: 0.8 }));
    const face = (w, h, x, y, z, ry) => { const o = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), gm); o.position.set(x, y, z); o.rotation.y = ry; deco.add(o); };
    face(1.5, 2.24, 0, 1.12, 0.602, 0); face(1.2, 2.24, -0.752, 1.12, 0, -Math.PI / 2); face(1.5, 2.24, 0, 1.12, -0.602, Math.PI);
    const candy = canvasTex(256, 16, (g, w, h) => { for (let x = -h; x < w; x += 16) { g.fillStyle = (x / 16) % 2 ? '#fff' : C.candy; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 8, 0); g.lineTo(x + 16, 0); g.lineTo(x + 8, h); g.fill(); } });
    candy.wrapS = THREE.RepeatWrapping; candy.repeat.set(4, 1);
    const trim = new THREE.Mesh(keep(new THREE.BoxGeometry(1.6, 0.14, 1.3)), keep(new THREE.MeshStandardMaterial({ map: candy, roughness: 0.5 }))); trim.position.y = 2.3; deco.add(trim);
    const parts = [tint(new THREE.BoxGeometry(1.66, 0.16, 1.36).translate(0, 2.44, 0), C.snow)]; // mái tuyết dày
    for (let i = 0; i < 8; i++) parts.push(tint(new THREE.SphereGeometry(0.08 + hash(i + 70) * 0.05, 8, 6).translate(-0.74 + i * 0.21, 2.4, 0.66), C.snow));
    for (let i = 0; i < 9; i++) parts.push(tint(new THREE.ConeGeometry(0.025, 0.08 + hash(i + 90) * 0.09, 5).rotateX(Math.PI).translate(-0.72 + i * 0.18, 2.18, 0.67), C.ice)); // băng rủ
    for (const k of [-1, 1]) parts.push(...treeParts(0.8, k * 1.05, 0.8, 0));
    parts.push(...mistletoeParts(0, 2.0, 0.78));
    const body = new THREE.Mesh(keep(mergeGeometries(parts)), vmat); body.castShadow = false; deco.add(body);
    for (const k of [-1, 1]) stars.push({ pos: B.localToWorld(new THREE.Vector3(k * 1.05, 0.8, 0.8)), r: 0.06 });
    B.updateMatrixWorld(true); mist.push(B.localToWorld(new THREE.Vector3(0, 0, 1.1)).setY(0));
    for (const k of [-1, 1]) { const w = B.localToWorld(new THREE.Vector3(k * 1.05, 0, 0.8)); blockAt(w.x, w.z, 0.25); }
    const signT = canvasTex(512, 128, (g, w, h) => { g.fillStyle = C.wood; g.fillRect(0, 0, w, h); g.strokeStyle = C.red; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
      g.font = '900 60px system-ui,-apple-system,"Segoe UI",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = C.red; g.strokeText('🎅 HO-HO-PHOTO', w / 2, h / 2 + 4); g.fillStyle = '#fff'; g.fillText('🎅 HO-HO-PHOTO', w / 2, h / 2 + 4); });
    const sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.4, 0.35)), keep(new THREE.MeshBasicMaterial({ map: signT, toneMapped: false }))); sign.position.set(0, 2.1, 0.67); deco.add(sign);
  }
  // Ring light đổi đỏ ↔ xanh thông chậm 4 s (vòng phủ lên vòng sẵn có)
  if (rooms?.ringLight) {
    const ringM = keep(new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false })), ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.305, 0.04, 10, 40)), ringM);
    ring.position.y = 1.75; rooms.ringLight.add(ring); attached.push([rooms.ringLight, ring]);
    const a = new THREE.Color(C.red), b = new THREE.Color(C.pine);
    if (!STILL) updaters.push((dt, now) => { ringM.color.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(now / 4000 * Math.PI * 2)); });
  }

  // ---- Tuyết đọng mặt đất ngoài trời: ô lưới `cell`, tỉ lệ `k` ô có một mảng tuyết méo lệch / xoay theo seed. "nhìn giả" (đĩa tròn trắng đặc như bông)
  // mép mảng răng cưa mềm (8 cụm tròn nhỏ quanh tâm trên canvas), 0,92, nhỏ hơn (0,7–1,15) → lốm đốm tuyết đọng, thấy cỏ giữa các mảng. ----
  let soft = null; const pmat = () => { if (soft) return soft; const sc = document.createElement('canvas'); sc.width = sc.height = 64; const sg = sc.getContext('2d');
    for (let i = 0; i < 9; i++) { const a = i * 0.785, r = i ? 8 + hash(i + 40) * 7 : 19, d = i ? 8 + hash(i + 50) * 6 : 0, x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d, gr = sg.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.6, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64); }
    return (soft = keep(new THREE.MeshStandardMaterial({ color: '#e8f1f8', alphaMap: keep(new THREE.CanvasTexture(sc)), roughness: 1, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))); };
  const patchesIn = (x0, x1, z0, z1, cell, k, skip, par = root) => { const P = [];
    for (let x = x0 + cell / 2; x < x1; x += cell) for (let z = z0 + cell / 2; z < z1; z += cell) {
      const h = Math.round(x * 7 + z * 13); if (hash(h + 999) > k) continue;
      const px = x + (hash(h + 1) - 0.5) * 0.8, pz = z + (hash(h + 2) - 0.5) * 0.8; if (skip(px, pz)) continue;
      P.push([px, pz, 0.7 + hash(h + 3) * 0.45, 0.7 + hash(h + 4) * 0.5, hash(h + 5) * 3.14]); }
    const pm = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), pmat(), P.length);
    P.forEach(([x, z, r, e, a], i) => pm.setMatrixAt(i, m.compose(p.set(x, 0.035, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), s.set(r, 1, r * e))));
    pm.receiveShadow = true; par.add(pm); };

  // ---- Vườn Pet (concept): đất phủ tuyết 60 % ô, đèn đường → kẹo gậy 1,8 m, cây thông 2 m giữa vườn ----
  let lamps = null, onLamps = null;
  if (G) {
    patchesIn(G.x0, G.x1, G.z0, G.z1, 1.6, 0.6, (px, pz) => G.ponds?.some((pd) => G.inPond(pd, px, pz, 1.0)) || G.nearStream?.(px, pz, 0.8));
    const gc = free([[(G.x0 + G.x1) / 2 + 3, (G.z0 + G.z1) / 2 - 6], [(G.x0 + G.x1) / 2 - 4, (G.z0 + G.z1) / 2 - 6], [(G.x0 + G.x1) / 2, G.z0 + 4], [G.x0 + 6, G.doorZ - 4]], 0.9);
    if (gc) tree(gc[0], gc[1], 2.0, 11, 16, 24, false);
    // Kẹo gậy phát sáng thay đèn đường (lamps.js phát 'garden-lamps'; ẩn đèn gốc, trả lại khi gỡ)
    let canes = null;
    onLamps = () => {
      const L = window.gardenLamps; if (lamps || !L) return; lamps = L; L.show(false);
      const N = L.spots.length, stripe = (n) => { const out = []; for (let i = 0; i < n; i++) out.push(tint(new THREE.CylinderGeometry(0.06, 0.06, 1.6 / n, 8).translate(0, 0.8 / n + i * 1.6 / n, 0), i % 2 ? '#ffffff' : C.candy)); return out; };
      const hook = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI, a2 = ((i + 1) / 6) * Math.PI; hook.push(tint(new THREE.TorusGeometry(0.18, 0.06, 6, 3, a2 - a).rotateZ(a).translate(-0.18, 1.6, 0), i % 2 ? '#ffffff' : C.candy)); }
      canes = new THREE.InstancedMesh(keep(mergeGeometries([...stripe(8), ...hook])), vmat, N);
      const glow = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.11, 10, 8)), keep(new THREE.MeshBasicMaterial({ color: '#ffd1dc', toneMapped: false })), N);
      L.spots.forEach(([x, z], i) => { q.setFromAxisAngle(p.set(0, 1, 0), hash(i + 300) * 6.28); canes.setMatrixAt(i, m.compose(p.set(x, 0, z), q, s.set(1, 1, 1))); glow.setMatrixAt(i, m.compose(p.set(x - 0.36 * Math.cos(hash(i + 300) * 6.28), 1.55, z + 0.36 * Math.sin(hash(i + 300) * 6.28)), q.identity(), s.set(1, 1, 1))); });
      for (const o of [canes, glow]) { o.castShadow = false; root.add(o); }
    };
    addEventListener('garden-lamps', onLamps); onLamps();
  }

  // ---- Dựng các lớp instanced dùng chung (gom mảng hiện có vào nhóm `grp` rồi làm rỗng mảng: văn phòng + vườn vào root, Nông Trại vào nhóm riêng) ----
  const layer = (grp) => { const stat2 = stat.splice(0), balls2 = balls.splice(0), bulbs2 = bulbs.splice(0), stars2 = stars.splice(0), cords2 = cords.splice(0);
  const statMesh = new THREE.Mesh(keep(mergeGeometries(stat2)), vmat); statMesh.castShadow = false; statMesh.receiveShadow = true; grp.add(statMesh);
  const ballM = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(1, 10, 8)), keep(new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.35 })), Math.max(1, balls2.length));
  balls2.forEach((b, i) => { ballM.setMatrixAt(i, m.compose(b.pos, q.identity(), s.setScalar(b.r))); ballM.setColorAt(i, col.set(b.color)); }); ballM.count = balls2.length; grp.add(ballM);
  const bulbM = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.05, 8, 6).scale(1, 1.3, 1)), keep(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })), Math.max(1, bulbs2.length));
  const base = bulbs2.map((b) => new THREE.Color(b.color));
  bulbs2.forEach((b, i) => { bulbM.setMatrixAt(i, m.compose(b.pos, q.identity(), s.setScalar(b.sz ?? 1))); bulbM.setColorAt(i, base[i]); }); bulbM.count = bulbs2.length; bulbM.frustumCulled = false; grp.add(bulbM);
  grp.add(new THREE.LineSegments(keep(new THREE.BufferGeometry().setFromPoints(cords2)), keep(new THREE.LineBasicMaterial({ color: C.pineD }))));
  const starM = new THREE.InstancedMesh(keep(starGeo(1)), keep(new THREE.MeshStandardMaterial({ color: C.gold, emissive: C.gold, emissiveIntensity: 1.4, roughness: 0.4 })), Math.max(1, stars2.length));
  stars2.forEach((st, i) => { starM.setMatrixAt(i, m.compose(st.pos, q.setFromAxisAngle(p.set(0, 1, 0), Math.PI / 4), s.setScalar(st.r))); starM.setColorAt(i, col.set('#ffffff')); }); starM.count = stars2.length; grp.add(starM);
  for (const o of [ballM, bulbM, starM]) o.castShadow = false;
  if (!STILL) { let acc = 0;
    updaters.push((dt, now) => {
      if ((acc += dt) < 0.1 || !grp.visible) return; acc = 0; const t = now / 1000;
      bulbs2.forEach((b, i) => { const k = b.mode === 'blink' ? 0.5 + 0.5 * Math.sin((t / 1.5 + b.ph * 0.37) * Math.PI * 2) : (((t / 4 - b.ph) % 1) + 1) % 1 < 0.12 ? 1.3 : 0.55; bulbM.setColorAt(i, col.copy(base[i]).multiplyScalar(0.35 + 0.75 * k)); });
      bulbM.instanceColor.needsUpdate = true;
      stars2.forEach((_, i) => starM.setColorAt(i, col.setScalar(0.8 + 0.2 * Math.sin(t * 2 + i)))); starM.instanceColor.needsUpdate = true; // sao thở sáng
    }); }
  };
  layer(root);

  // ---- 🌾 Nông Trại ("không khí Noel"): tuyết đọng lốm đốm ngoài ruộng / quảng trường, dây đèn trên rào mặt cổng 12 ruộng, tuyết rơi nhẹ
  // 🎄 cây thông 4,2 m (như cây lớn văn phòng) trên bãi cỏ trống cạnh biển "Đất mở thêm sau". Không đụng ruộng / luống / nút, 0 dữ liệu. ----
  // Nông Trại là chunk lười (src/farm/, chỉ nạp khi tới gần / có Vườn Pet): nhóm riêng `fg` ẩn tới khi cảnh có nhóm 'farm' (kiểm 1 lần / s), không thì đồ treo giữa trời.
  const F = G && layout.farm, fg = new THREE.Group(); fg.visible = false; root.add(fg);
  if (F) { const X = F.cx, Z = F.cz, H = 3.5, plots = []; // khớp src/farm/index.js COLX / ROWZ / HALF / PLOT_NUDGE (ruộng 9, 12 dịch 2,3 m về bắc)
    for (const sz of [-1, 1]) for (const rz of [9.4, 18.2]) for (const cx of [-28.5, -17.5, -6.5]) plots.push([X + cx, Z + sz * rz - (sz > 0 && cx > -7 ? 2.3 : 0), sz]);
    patchesIn(X - 46, X - 1, G.z0 - 2, G.z1, 2.2, 0.5, (x, z) => (x > X - 24.3 && x < X - 10.7 && z > Z - 6.3 && z < Z + 6.3) || plots.some(([cx, cz]) => Math.abs(x - cx) < H + 1 && Math.abs(z - cz) < H + 1), fg);
    plots.forEach(([cx, cz, sz], i) => { const gz = cz - sz * H; for (const d of [-1, 1]) string(new THREE.Vector3(cx + d * H, 0.78, gz), new THREE.Vector3(cx + d * 0.8, 1.08, gz), 5, 0.1, i + d); });
    bigTree(X - 37.5, Z + 7.5, 33); // bãi cỏ trống dưới biển, trái lối cây đa (ngoài khối đi lại: tây X − 34 đã chặn), cách biển 5,3 m, ụ rơm 4,8 m, rào ruộng 7 ≥ 3 m
    layer(fg); let fr = null, acc = 1;
    updaters.push((dt) => { if ((acc += dt) < 1) return; acc = 0; fg.visible = !!(fr ||= scene.getObjectByName('farm'))?.parent; if (!fr?.parent) fr = null; });
  }


  // ---- ⛄ 9 người tuyết ngoài trời ~1,4 m (mockup noel/16–17): sân quanh khu hút thuốc 1–3, Vườn Pet 4–6, Nông Trại 7–9 (ẩn tới khi chunk Nông Trại nạp).
  // Chỗ đặt ngoài lối đi / bàn / ruộng (kiểm bằng ảnh thật 14/11); mặt quay về camera iso (+x +z). Một lưới gộp, +1 lệnh vẽ (src/season/xm-snowmen.js). ----
  let snowmen = null;
  { const S = layout.smoke, SW = layout.smokeWalk, spots = {}, Y = Math.PI / 4;
    if (S && SW) { const sc = (S.x0 + S.x1) / 2;
      // trên nền sân bê tông (ngoài sân là khoảng tối, không có đất): 1 ngay trong lối vào, bên trái; 2 góc trước lan can; 3 giữa nửa trước sân
      spots[1] = { x: S.x0 + 1.4, z: SW.z1 + 0.75, yaw: Y, zone: 'office' }; // cạnh cửa vào sân (lối từ cửa Café), bên trái
      spots[2] = { x: S.x1 - 0.95, z: S.z1 - 0.95, yaw: Y, zone: 'office' }; // góc trước lan can khu hút thuốc
      spots[3] = { x: sc + 0.8, z: S.z1 - 1.85, yaw: Y, zone: 'office' }; } // giữa nửa trước sân (chỗ đống tuyết Ném Tuyết)
    if (G) { spots[4] = { x: G.x1 - 5.2, z: G.doorZ - 2.5, yaw: Y, zone: 'garden' }; // cổng vườn: sau biển Vườn Pet, bắc lối vào, ngoài bục nhận nuôi (sát tường thì bị tường văn phòng che)
      spots[5] = { x: G.x0 + 23.6, z: G.z1 - 3.4, yaw: Y, zone: 'garden' }; // bãi cỏ cạnh ao thác, đông ao
      spots[6] = { x: G.x0 + 21.8, z: G.doorZ - 2.7, yaw: Y, zone: 'garden' }; } // mép bắc lối cát cổng → cầu (giữa vườn), ngoài bục nhận nuôi / cây thông Noel / cây to
    if (F) { const X = F.cx, Z = F.cz;
      spots[7] = { x: X - 2.6, z: Z - 4.2, yaw: Y, zone: 'farm' }; // cổng làng (đầu lối chính từ Vườn Pet), bắc lối, chéo biển lối vào (không bị biển che), đầu lối trước cổng ruộng 3; nam lối là cọc tên + cổng ruộng 9
      spots[8] = { x: X - 14.8, z: Z - 3.4, yaw: Y, zone: 'farm' }; // góc đông bắc quảng trường giếng, giữa làng, không đè luống
      spots[9] = { x: X - 18.5, z: Z - 3.9, yaw: Y, zone: 'farm' }; } // cạnh sạp Chợ phiên, phía đông
    snowmen = mountSnowmen({ parent: root, camera, renderer, spots, actionHits, blockAt, farmShown: () => fg.visible, me, STILL, WEAK });
    updaters.push((dt, now) => snowmen.update(dt, now)); }

  // ---- 🛷 Xe tuần lộc bay ngang trên trần (cao 3,4 m), 6 s, mỗi 3–7 phút theo seed cửa sổ 4,5 phút; vệt lấp lánh ----
  if (!STILL) {
    const W = /[?&]xmsleigh\b/.test(location.search) ? 20_000 : 270_000, DUR = 6_000;
    const sp = [tint(new THREE.BoxGeometry(0.9, 0.3, 0.5).translate(0, 0.15, 0), C.red), tint(new THREE.BoxGeometry(0.3, 0.35, 0.5).translate(-0.35, 0.4, 0), C.red), tint(new THREE.BoxGeometry(1.1, 0.04, 0.06).translate(0.05, -0.05, 0.2), C.gold), tint(new THREE.BoxGeometry(1.1, 0.04, 0.06).translate(0.05, -0.05, -0.2), C.gold),
      tint(new THREE.BoxGeometry(0.3, 0.25, 0.3).translate(0.05, 0.42, 0), '#7c2d12')]; // bao quà
    for (const dx of [1.0, 1.7]) { sp.push(tint(new THREE.BoxGeometry(0.5, 0.22, 0.2).translate(dx, 0.25, 0), '#92400e'), tint(new THREE.BoxGeometry(0.18, 0.18, 0.16).translate(dx + 0.3, 0.45, 0), '#92400e'), tint(new THREE.BoxGeometry(0.04, 0.2, 0.2).translate(dx + 0.28, 0.6, 0), '#d6b38a'));
      for (const lx of [-0.18, 0.18]) for (const lz of [-0.07, 0.07]) sp.push(tint(new THREE.BoxGeometry(0.04, 0.22, 0.04).translate(dx + lx, 0.05, lz), '#78350f')); }
    sp.push(tint(new THREE.SphereGeometry(0.04, 6, 4).translate(2.12, 0.45, 0), '#ef4444'));
    const sleigh = new THREE.Mesh(keep(mergeGeometries(sp).scale(1.7, 1.7, 1.7)), vmat); sleigh.visible = false; // phóng 1,7× cho thấy rõ từ toàn cảnh sleigh.castShadow = false; root.add(sleigh);
    const TR = 14, trail = new THREE.InstancedMesh(keep(new THREE.OctahedronGeometry(0.06)), keep(new THREE.MeshBasicMaterial({ color: C.goldL, toneMapped: false })), TR); trail.visible = false; trail.frustumCulled = false; root.add(trail);
    const x0 = f.x0 - 3, x1 = (layout.gameExt?.x1 ?? f.x1) + 3;
    updaters.push((dt, now) => {
      const wnow = Date.now(), w = Math.floor(wnow / W), st = w * W + hash(w + 4242) * (W - DUR) * 0.66, u = (wnow - st) / DUR;
      const on = u >= 0 && u <= 1; sleigh.visible = trail.visible = on; if (!on) return;
      const dir = hash(w + 7) < 0.5 ? 1 : -1, z = f.z0 + (0.2 + 0.6 * hash(w + 9)) * (f.z1 - f.z0), at = (uu) => (dir > 0 ? x0 + (x1 - x0) * uu : x1 - (x1 - x0) * uu);
      sleigh.position.set(at(u), 3.4 + Math.sin(u * 12) * 0.15, z + Math.sin(u * 5) * 0.8); sleigh.rotation.set(0, dir > 0 ? 0 : Math.PI, Math.sin(u * 12) * 0.05);
      for (let i = 0; i < TR; i++) { const uu = u - (i + 1) * 0.012; trail.setMatrixAt(i, m.compose(p.set(at(uu) - dir * 0.3, 3.45 + Math.sin(uu * 12) * 0.15 + Math.sin(i * 2.3 + now / 120) * 0.08, z + Math.sin(uu * 5) * 0.8), q.identity(), s.setScalar(Math.max(0, 1 - i / TR) * (0.7 + 0.3 * Math.sin(now / 90 + i))))); }
      trail.instanceMatrix.needsUpdate = true;
    });
  }

  // ---- 🍃 Tầm gửi: mình + một người khác cùng đứng ≤ 1 m dưới chùm → 2 tim trên đầu cả hai + toast (chỉ máy mình, 0 tin mới; mỗi cặp 60 s / lần) ----
  if (mist.length) { let acc = 0; const last = new Map(), v = new THREE.Vector3();
    const heart = (pos) => { v.copy(pos).setY(pos.y + 2.1).project(camera); const r = renderer.domElement.getBoundingClientRect(); if (v.z > 1) return;
      for (let k = 0; k < 2; k++) { const e = document.createElement('div'); e.className = 'xm-heart'; e.textContent = k ? '💞' : '❤️'; e.style.left = `${r.left + (v.x + 1) / 2 * r.width + (k ? 14 : -10)}px`; e.style.top = `${r.top + (1 - v.y) / 2 * r.height}px`; e.style.animationDelay = `${k * 0.25}s`; document.body.appendChild(e); setTimeout(() => e.remove(), 2300); } };
    updaters.push((dt) => {
      if ((acc += dt) < 0.5) return; acc = 0; const mine = me()?.ch?.root?.position; if (!mine) return;
      const spot = mist.find((mp) => Math.hypot(mine.x - mp.x, mine.z - mp.z) <= 1.0); if (!spot) return;
      for (const mb of members()) { if (mb === me() || !mb.ch?.root?.visible) continue; const pp = mb.ch.root.position; if (Math.hypot(pp.x - spot.x, pp.z - spot.z) > 1.0) continue;
        const name = mb.def?.name || 'bạn'; if (Date.now() - (last.get(name) || 0) < 60_000) continue; last.set(name, Date.now());
        heart(mine); heart(pp); toast(`💞 Dưới tầm gửi với ${name}`); break; }
    }); }

  // ---- ❄️ Tuyết rơi ----
  let snowLayers = [], snowLevel = 1, toastDone = false;
  const area = { x0: f.x0, x1: layout.gameExt?.x1 ?? f.x1, z0: f.z0, z1: f.z1 };
  const buildSnow = () => {
    if (snowLayers.length) return;
    snowLayers = [makeSnow({ n: 350, box: { x0: area.x0, z0: area.z0, w: 32, d: 22 }, follow: true, clip: area })];
    if (G) snowLayers.push(makeSnow({ n: 600, box: { x0: G.x0, z0: G.z0, w: G.x1 - G.x0, d: G.z1 - G.z0 }, out: true }));
    if (F) snowLayers.push(Object.assign(makeSnow({ n: 300, box: { x0: F.v.x0, z0: F.v.z0, w: F.v.x1 - F.v.x0, d: F.v.z1 - F.v.z0 }, out: true }), { farm: true }));
    for (const l of snowLayers) { l.thin(snowLevel); root.add(l.obj); }
  };
  const dropSnow = () => { for (const l of snowLayers) { root.remove(l.obj); l.dispose(); } snowLayers = []; };
  // Máy chậm: rAF riêng đo khung hình khi tuyết đang hiện; 5–40 fps trong 5 s liền → còn 1/3; vẫn chậm 5 s nữa → tắt hẳn + toast 1 lần (< 5 fps = rAF bị hãm, bỏ qua).
  let rafId = 0, fr = 0, sec = performance.now(), slow = 0;
  const watch = (now) => { rafId = requestAnimationFrame(watch); fr++; if (now - sec < 1000) return;
    const fps = fr * 1000 / (now - sec); fr = 0; sec = now;
    if (!snowLayers.length || document.hidden || !document.hasFocus()) { slow = 0; return; }
    if (fps < 5) return; // rAF bị trình duyệt hãm (khung bị che / nền), không phải máy chậm: bỏ mẫu này
    slow = fps < 40 ? slow + 1 : 0;
    if (slow >= 5) { slow = 0; if (snowLevel === 1) { snowLevel = 1 / 3; for (const l of snowLayers) l.thin(snowLevel); } else { dropSnow(); snowLevel = 0; if (!toastDone) { toastDone = true; toast('❄️ Đã tắt tuyết cho máy nhẹ hơn'); } } } };
  const target = new THREE.Vector3(), dir = new THREE.Vector3();
  updaters.push((dt, now) => {
    const want = snowOn() && snowLevel > 0;
    if (want && !snowLayers.length) buildSnow(); else if (!want && snowLayers.length) dropSnow();
    if (!snowLayers.length) return;
    const hide = busy(); for (const l of snowLayers) l.obj.visible = !hide && (!l.farm || fg.visible); if (hide) return;
    camera.getWorldDirection(dir); const k = -camera.position.y / dir.y; target.copy(camera.position).addScaledVector(dir, k); // điểm camera nhìn trên sàn
    const b = burstAt(Date.now()), dpr = renderer.getPixelRatio();
    for (const l of snowLayers) l.update(now / 1000, b, dpr, target, renderer.domElement.height);
  });
  if (!WEAK) rafId = requestAnimationFrame(watch);
  // QA local (?xmnow): đo thời gian vẽ một khung (ms, ép GPU xong bằng readPixels) để so bật / tắt trang trí khi khung trình duyệt bị ẩn (rAF bị hãm).
  if (xmFake()) window.__xmBench = (n = 40) => { const gl = renderer.getContext(), px = new Uint8Array(4); renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now(); for (let i = 0; i < n; i++) { renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t0) / n).toFixed(2); };

  for (const h of hits) actionHits?.push(h);
  return {
    gifts,
    update(dt, now) { for (const u of updaters) u(dt, now); },
    dispose() {
      cancelAnimationFrame(rafId); dropSnow();
      snowmen?.dispose();
      if (onLamps) removeEventListener('garden-lamps', onLamps); lamps?.show(true);
      for (const h of hits) { const i = actionHits?.indexOf(h) ?? -1; if (i >= 0) actionHits.splice(i, 1); }
      for (const [o, c0] of lights) o.color.copy(c0);
      scene.remove(root); for (const [B, d] of attached) B.remove(d); if (nav) for (const b of blocks) nav.unblock(b); for (const d of disposables) d.dispose?.();
    },
  };
}

/** Gắn Noel văn phòng. Trả { update(dt), dispose() } hoặc null ngoài mùa. */
export function mountNoelOffice({ scene, camera, renderer, cafe, rooms, layout, nav, actionHits, members = () => [], me = () => null, user, inGame = () => false, busy = inGame, setTheme = () => {} }) {
  if (!xmSeason()) return null;
  if (!document.getElementById('xm-office-css')) { const st = document.createElement('style'); st.id = 'xm-office-css'; st.textContent = CSS; document.head.appendChild(st); }
  // ❄️ Dải thông báo mở cửa hàng đồ Noel: một lần mỗi trình duyệt (localStorage `xm-shop-bar`, chặn thì vẫn hiện, chỉ không nhớ), chỉ pha 'open'
  // (xmPhase: 14/11–31/12 giờ VN; QA ?xmnow luôn hiện). Không phụ thuộc công tắc trang trí. Đóng bằng ×.
  let shopBar = null;
  if (xmPhase() === 'open' && (xmFake() || lsGet('xm-shop-bar') !== '1')) {
    lsSet('xm-shop-bar', '1');
    shopBar = document.createElement('div'); shopBar.className = 'xm-shopbar'; shopBar.setAttribute('role', 'status');
    shopBar.innerHTML = '<span>❄️ Cửa hàng đồ Noel đã mở — bước qua Cánh cửa thần kỳ vào Phòng thay đồ để mua</span><button type="button" aria-label="Đóng">✕</button>';
    shopBar.querySelector('button').onclick = () => { shopBar?.remove(); shopBar = null; };
    document.body.appendChild(shopBar);
  }
  const isOff = () => lsGet(XM_DECO_OFF) === '1';
  const snowOn = () => !WEAK && !STILL && lsGet(SNOW_OFF) !== '1';
  let fx = null;
  const build = () => { fx ||= mountFx({ scene, camera, renderer, cafe, rooms, layout, nav, actionHits, members, me, busy, snowOn }); };
  if (!isOff()) build();

  // Nút 🎄 Noel trên mebar (thay công tắc ❄️ Tuyết rơi, bỏ chip thanh trên; CHỈ MỘT chỗ): bấm mở bảng 2 công tắc + xem lại lời chào, neo phía trên nút
  const chip = Object.assign(document.createElement('button'), { id: 'meXmNoel', type: 'button' });
  const paint = () => { const off = isOff(); chip.classList.toggle('off', off); setMeBtn(chip, '🎄', off ? 'Noel · tắt' : 'Noel'); chip.title = 'Trang trí Noel tới 31/12 · bấm để chỉnh trang trí / tuyết'; };
  paint();
  const bar = document.getElementById('mebar');
  if (bar) { const ref = bar.querySelector('#meXmMusic')?.nextSibling || bar.querySelector('.me-keys') || bar.querySelector('#meLogout'); bar.insertBefore(chip, ref || null); }
  else { chip.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:3'; document.body.appendChild(chip); }

  let pop = null;
  const closePop = () => { pop?.remove(); pop = null; chip.classList.remove('open'); removeEventListener('pointerdown', outside, true); removeEventListener('keydown', esc, true); };
  const outside = (e) => { if (pop && !pop.contains(e.target) && !chip.contains(e.target)) closePop(); };
  const esc = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); closePop(); } };
  const setDeco = (v) => { lsSet(XM_DECO_OFF, v ? null : '1'); setTheme(v); if (v) build(); else if (fx) { fx.dispose(); fx = null; } paint(); };
  chip.onclick = () => {
    if (pop) { closePop(); return; }
    pop = document.createElement('div'); pop.className = 'xm-pop';
    pop.innerHTML = `<label><input type="checkbox" data-k="deco" ${isOff() ? '' : 'checked'}> 🎄 Trang trí Noel</label><small>Cây thông, dây đèn, quà, buồng nhà gừng, màu giao diện. Tắt cả mùa.</small>
<label><input type="checkbox" data-k="snow" ${lsGet(SNOW_OFF) === '1' ? '' : 'checked'} ${WEAK || STILL ? 'disabled' : ''}> ❄️ Tuyết rơi</label><small>${WEAK || STILL ? 'Máy này tắt tuyết sẵn cho nhẹ.' : 'Chỉ tuyết. Máy chậm tự giảm rồi tắt.'}</small>
<button type="button">Xem lại lời chào</button>`;
    // Nút ở đáy màn: bảng neo phía TRÊN nút (bottom = khoảng từ đáy cửa sổ tới mép trên nút + 8), canh giữa nút rồi kẹp trong màn
    const r = chip.getBoundingClientRect(); pop.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - 135, innerWidth - 278))}px`; pop.style.bottom = `${Math.max(8, innerHeight - r.top + 8)}px`; pop.style.maxHeight = `${Math.max(120, r.top - 16)}px`; pop.style.overflowY = 'auto';
    chip.classList.add('open');
    pop.querySelector('[data-k=deco]').onchange = (e) => setDeco(e.target.checked);
    pop.querySelector('[data-k=snow]').onchange = (e) => { lsSet(SNOW_OFF, e.target.checked ? null : '1'); }; // snowOn() đọc lsGet(SNOW_OFF) mỗi khung
    pop.querySelector('button').onclick = () => { closePop(); showWelcome(); };
    document.body.appendChild(pop);
    addEventListener('pointerdown', outside, true); addEventListener('keydown', esc, true);
  };

  // Bảng chào mừng: lần đầu vào văn phòng MỖI NGÀY mỗi tài khoản / trình duyệt (QA local ?xmnow: luôn hiện), chờ lúc không chơi game
  const wk = WELCOME_KEY + (user || 'khach');
  if (xmFake() || lsGet(wk) !== vnDay()) {
    const tryShow = () => { if (inGame()) { setTimeout(tryShow, 5000); return; } lsSet(wk, vnDay()); showWelcome(); };
    setTimeout(tryShow, 600);
  }

  return {
    update(dt) { fx?.update(dt, performance.now()); },
    dispose() { closePop(); shopBar?.remove(); chip.remove(); fx?.dispose(); fx = null; },
  };
}
