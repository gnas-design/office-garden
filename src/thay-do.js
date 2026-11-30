// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// 👗 Phòng thay đồ #/thay-do = Tuỳ chỉnh nhân vật + 🎄 Cửa hàng Noel (chỉ trong mùa, src/season/xmas-shop.js) + 🎒 Kho đồ (đồ Halloween / trang phục Noel đã mua) trên MỘT trang ("bước qua cửa là thay đồ").
// Chunk lười: door.js nạp khi mở trang (từ cánh cửa hoặc F5 ở #/thay-do; nút 👤 Nhân vật đã gỡ); thay màn Tuỳ chỉnh cũ (src/customizer.js đã bỏ). Kho đồ (chunk season/hw-kho.js) chỉ nạp khi máy có cờ hw-owned.
// Thẻ 1100 × 620, 3 cột: trái 380 = nội dung tab, giữa 360 = MỘT khung xem trước dùng chung, phải 300 = ngữ cảnh. < 1100 px xếp dọc (xem trước lên trên).
// Mọi chỉnh là NHÁP; rời trang (← / Esc / Back) thì lưu MỘT lần people:saveAvatar nếu khác lúc vào (chờ ≤ 1,5 s, "Đang lưu…"); mũ Halloween chưa sở hữu không bao giờ được lưu.
import * as THREE from 'three';
import { AVATAR_OPTIONS, defaultAvatar, resolveAvatar, genderDefaults } from './avatar.js';
import { createCharacter, animateCharacter } from './world.js';
import { xmPhase } from './season/xm-time.js';

const SAVE_WAIT_MS = 1500;
const KEYS = AVATAR_OPTIONS.map((o) => o.key);
const NORMAL_HATS = AVATAR_OPTIONS.find((o) => o.key === 'hat').values.map((v) => v[0]);
const GROUPS = [['Dáng', ['gender', 'build', 'height', 'skin']], ['Mặt & tóc', ['hairStyle', 'hairColor', 'eyes', 'mouth', 'glasses', 'beard']], ['Trang phục', ['hat', 'top', 'topColor', 'pants', 'shoes']]];
const same = (a, b) => KEYS.every((k) => a[k] === b[k]) && (a.outfit || 'none') === (b.outfit || 'none') && (a.petHat || 'none') === (b.petHat || 'none'); // outfit: trang phục mùa (🎄 Noel 'xm-<id>'); petHat: nón 🦇 Píp ('hw:<id>'); chưa có = 'none'
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const CSS = `body.route-on #stage{visibility:hidden}
.dr-page{position:fixed;inset:0;z-index:99999;overflow:hidden auto;background:linear-gradient(180deg,#1e1b4b 0%,#0f0a24 100%);font-family:Inter,system-ui,sans-serif;color:#fdf2f8;display:flex;flex-direction:column;align-items:center;padding:62px 16px 16px;box-sizing:border-box}
.dr-page *{box-sizing:border-box}.dr-page button{font-family:inherit;cursor:pointer;color:inherit}
.dr-mirror,.dr-rack,.dr-lamp{position:fixed;pointer-events:none}
.dr-mirror{left:5%;bottom:9%;width:130px;height:min(52vh,420px);border-radius:65px;border:5px solid #c4b5fd;background:linear-gradient(135deg,rgba(226,232,240,.32),rgba(148,163,184,.12) 48%,rgba(226,232,240,.26));box-shadow:0 0 24px rgba(196,181,253,.18)}
.dr-rack{right:5%;top:24%;width:190px;height:70px;border-top:5px solid #c4b5fd;border-radius:3px}.dr-rack i{position:absolute;top:0;width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-top:30px solid rgba(196,181,253,.85)}
.dr-lamp{top:9%;width:30px;height:30px;border-radius:50%;background:#fde68a;box-shadow:0 0 46px 20px rgba(253,230,138,.32)}
.td-bar{position:fixed;left:16px;top:14px;right:16px;display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;z-index:3}
.td-bar>button,.td-tabs button{height:34px;padding:0 14px;border-radius:999px;border:1px solid rgba(244,114,182,.5);background:rgba(15,10,26,.85);font:800 13px Inter,system-ui,sans-serif;white-space:nowrap}
.td-home{justify-self:start}.td-home:disabled{opacity:.75;cursor:progress}
.td-tabs{display:flex;gap:8px}.td-tabs button{height:38px;padding:0 20px;font-size:14px}.td-tabs button.on{background:#f472b6;color:#1a0b2e;border-color:#f472b6}
.td-card{position:relative;z-index:1;margin:auto 0;width:1100px;max-width:100%;height:620px;display:grid;grid-template-columns:380px 360px 300px;gap:12px;padding:16px;border-radius:18px;background:rgba(15,10,26,.84);border:1px solid rgba(244,114,182,.4);box-shadow:0 0 50px rgba(244,114,182,.14),0 30px 70px rgba(0,0,0,.6);font:500 13px/1.4 Inter,system-ui,sans-serif}
.td-left,.td-right{min-height:0;display:flex;flex-direction:column}
.td-left{overflow-y:auto;padding-right:6px;scrollbar-width:thin;scrollbar-color:#f472b6 transparent}
.td-pv{position:relative;border-radius:14px;overflow:hidden;background:radial-gradient(280px 260px at 50% 42%,rgba(168,85,247,.26),rgba(15,10,26,0) 70%),rgba(255,255,255,.025);border:1px solid rgba(168,85,247,.45)}
.td-pv canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab}
.td-name{position:absolute;left:14px;bottom:40px;display:grid;pointer-events:none}.td-name span{font-size:11px;color:#c4b5fd}
.td-turn{position:absolute;right:10px;top:10px;display:flex;gap:4px}
.td-turn button{width:30px;height:30px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(11,16,32,.6);font-size:14px}.td-turn button:hover{background:rgba(255,255,255,.12)}
.td-hint{position:absolute;bottom:12px;left:50%;transform:translateX(-50%);font-size:11px;color:#a79bc0;pointer-events:none;white-space:nowrap}
.td-chip{position:absolute;left:12px;top:12px;font-size:11px;font-weight:800;color:#fdba74;padding:3px 9px;border-radius:999px;border:1px solid rgba(249,115,22,.5);background:rgba(249,115,22,.14);pointer-events:none}
.td-sec{margin:2px 0 4px;font-size:12px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#f9a8d4;border-bottom:1px solid rgba(244,114,182,.25);padding-bottom:4px}
.td-sec~.td-sec{margin-top:14px}
.td-grp{margin:8px 0 0}.td-lb{font-size:11px;font-weight:700;color:#a79bc0;margin-bottom:5px}
.td-vals{display:flex;flex-wrap:wrap;gap:6px}
.td-opt{padding:5px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);font-size:12px;position:relative}
.td-opt.on{background:rgba(244,114,182,.22);border-color:#f472b6}
.td-opt.hw i{font-style:normal;font-size:10px;margin-left:3px}
.td-sw{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.15);background:var(--c)}
.td-sw.role{background:conic-gradient(var(--c) 0 75%,#f8fafc 75% 100%)}.td-sw.on{border-color:#fff;box-shadow:0 0 0 2px #f472b6}
.td-right h2{margin:2px 0 6px;font-size:18px;font-weight:900;color:#ffe9d6}
.td-acts{display:flex;flex-direction:column;gap:8px}
.td-acts button{height:42px;border-radius:12px;border:1px solid rgba(244,114,182,.4);background:rgba(255,255,255,.04);font-size:14px;font-weight:800;text-align:left;padding:0 14px}
.td-acts button:hover:not(:disabled){background:rgba(244,114,182,.14)}.td-acts button:disabled{opacity:.4;cursor:default}
.td-note{margin-top:auto;font-size:12px;color:#a79bc0;line-height:1.45}.td-note b{color:#fbcfe8}
.td-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:4;padding:8px 16px;border-radius:10px;font-size:12.5px;font-weight:700;text-align:center;background:rgba(20,10,36,.95);border:1px solid rgba(34,197,94,.5);color:#bbf7d0;box-shadow:0 8px 20px rgba(0,0,0,.5)}
.td-toast.err{border-color:rgba(248,113,113,.6);color:#fecaca}
@media (max-width:1099px){.dr-page{padding-top:60px}.td-bar{grid-template-columns:auto 1fr auto}.td-tabs{justify-content:center}.td-card{width:560px;height:auto;margin:0;grid-template-columns:1fr}.td-pv{order:-1;height:360px}.td-left{overflow:visible;padding-right:0}.td-right{min-height:200px}}`;

function disposeTree(root) { const g = new Set(), m = new Set(); root.traverse((o) => { if (o.geometry) g.add(o.geometry); if (o.material) for (const x of [].concat(o.material)) m.add(x); }); g.forEach((x) => x.dispose()); m.forEach((x) => x.dispose()); }

// ---- MỘT khung xem trước 3D cho cả hai tab (code xem trước của customizer cũ): xoay chậm, ⟲ ● ⟳, kéo để xoay. Canvas + renderer riêng của trang. ----
function makePreview(wrap, def, role) {
  const canvas = wrap.querySelector('canvas'), chipEl = wrap.querySelector('.td-chip');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5a8a, 1.3));
  const key = new THREE.DirectionalLight(0xfff4e0, 2); key.position.set(2, 4, 3); scene.add(key);
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.95, 0.08, 40), new THREE.MeshStandardMaterial({ color: role.color, roughness: 0.6 })); stage.position.y = -0.04; scene.add(stage);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const FRAME = { head: [0, 1.7, 5, 1.45] }; // toàn thân (tab Nhân vật): tự canh theo cỡ nhân vật (fit) · gần hơn thấy rõ mũ (tab Kho đồ)
  let cur = null, spin = 0.25, auto = true, drag = null, jump = -1, alive = true, ghost = null; // ghost: 💞 bóng mờ bạn đôi đứng cạnh (cửa hàng Noel, mặc thử bộ có bản đôi)
  const clearGhost = () => { if (!ghost) return; scene.remove(ghost.root); disposeTree(ghost.root); ghost = null; if (cur?.root) cur.root.position.x = 0; };
  const clear = () => { clearGhost(); if (!cur) return; scene.remove(cur.root); if (cur.dispose) cur.dispose(); else disposeTree(cur.root); cur = null; };
  function fit() { // khung dọc cao (cột 360 × 588) hay ngang (xếp dọc): lùi camera cho vừa cả người + mũ, không cắt đầu / chân
    if (!cur?.ch) return;
    if (cur.frame !== 'full') { const [x, y, z, ly] = FRAME.head; camera.position.set(x, y, z); camera.lookAt(0, ly, 0); return; }
    cur.root.updateMatrixWorld(true); const hgt = Math.max(2, new THREE.Box3().setFromObject(cur.root).max.y + 0.15), t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(hgt / 2 / t, 1.1 / (t * camera.aspect)) * 1.12; camera.position.set(0, hgt * 0.62, dist); camera.lookAt(0, hgt * 0.47, 0);
  }
  const resize = () => { const r = wrap.getBoundingClientRect(); if (!r.width || !r.height) return; renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); fit(); };
  const ro = new ResizeObserver(resize); ro.observe(wrap);
  canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; auto = false; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag != null) { spin += (e.clientX - drag) * 0.01; drag = e.clientX; } });
  canvas.addEventListener('pointerup', () => { drag = null; });
  wrap.querySelector('.td-turn').addEventListener('click', (e) => { const t = e.target.closest('[data-turn]')?.dataset.turn; if (t == null) return; auto = false; spin = t === '0' ? 0 : spin + Number(t) * (Math.PI / 4); });
  const clock = new THREE.Clock();
  (function loop() {
    if (!alive) return;
    const dt = Math.min(0.1, clock.getDelta());
    if (auto && drag == null) spin += dt * 0.5;
    if (cur) {
      cur.root.rotation.y = spin;
      if (cur.ch) animateCharacter(cur.ch, 'walker', clock.elapsedTime, false);
      cur.tick?.(clock.elapsedTime, dt); // ✨ aura pet (tab Aura): hạt / gợn / pet nhàn rỗi
      if (jump >= 0) { jump += dt; cur.root.position.y = Math.max(0, Math.sin(jump * 9) * 0.25); if (jump > Math.PI / 9) { jump = -1; cur.root.position.y = 0; } }
    }
    if (ghost) { ghost.root.rotation.y = spin; animateCharacter(ghost.ch, 'walker', clock.elapsedTime + 0.5, false); }
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  })();
  return {
    char(avatar, frame = 'full') { // nhân vật mình với avatar cho trước (nháp, hoặc nháp + mũ đang thử)
      clear(); const ch = createCharacter(def, role, { seated: false, avatar }); ch.root.rotation.y = spin; scene.add(ch.root); cur = { root: ch.root, ch };
      cur.frame = frame; fit();
    },
    obj(root, cam, look, dispose, tick) { clear(); scene.add(root); cur = { root, dispose, tick }; camera.position.set(...cam); camera.lookAt(...look); }, // pet (tab Kho đồ › Pet, tab ✨ Aura: tick mỗi khung)
    jump() { jump = 0; },
    /** 💞 Bóng mờ người đứng cạnh (ch = createCharacter đã mặc đồ, vật liệu đã trong suốt) hoặc null để bỏ. Gọi sau char(); char() mới tự bỏ bóng. */
    ghost(ch) { clearGhost(); if (!ch || !cur?.ch) return; ghost = { root: ch.root, ch }; cur.root.position.x = -0.42; ch.root.position.x = 0.48; scene.add(ch.root); },
    front() { spin = 0.5; }, /* về mặt trước, góc 3/4 (đổi tab) */
    chip(t) { chipEl.hidden = !t; chipEl.textContent = t || ''; },
    dispose() { alive = false; ro.disconnect(); clear(); renderer.dispose(); },
  };
}

/** Mở trang. opts: { tab: 'char'|'shop'|'aura', def, role, getAvatar(), save(avatar) → Promise, apply(avatar), shop: (api) → Promise<controller>|null (🎒 Kho đồ),
 *   xmas: (api) → Promise<controller|null> (🎄 Cửa hàng Noel; null = ngoài mùa, tab ẩn), aura: (api) → Promise<controller> (✨ Aura pet, quanh năm, src/pet/aura-shop.js), onLeave() }.
 * Trả { close() → Promise<boolean> (lưu xong / không cần lưu = true; lưu lỗi lần đầu = false, ở lại), remove() }. */
export function openRoom({ tab = 'char', def, role, getAvatar, save, apply, shop: makeShop = null, xmas: makeXmas = null, aura: makeAura = null, onLeave }) {
  if (!document.getElementById('css-thay-do')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'css-thay-do', textContent: CSS }));
  const page = document.createElement('div');
  page.className = 'dr-page';
  page.innerHTML = `<div class="dr-mirror"></div><div class="dr-rack"><i style="left:22px"></i><i style="left:86px"></i><i style="left:150px"></i></div><div class="dr-lamp" style="left:26%"></div><div class="dr-lamp" style="right:26%"></div>` + `
<div class="td-bar"><button class="td-home" title="Về văn phòng (Esc)">← Về văn phòng · Esc</button><div class="td-tabs"><button data-t="char">👤 Nhân vật</button><button data-t="xmas" hidden>🎄 Cửa hàng Noel</button><button data-t="shop" hidden>🎒 Kho đồ</button><button data-t="aura" hidden>✨ Aura pet</button></div></div>
<div class="td-card"><section class="td-left"></section>
<section class="td-pv"><canvas></canvas><div class="td-chip" hidden></div><div class="td-name"><b>${esc(def.name)}</b><span>${esc(role.label)}</span></div>
<div class="td-turn"><button data-turn="-1" title="Xoay trái">⟲</button><button data-turn="0" title="Nhìn thẳng">●</button><button data-turn="1" title="Xoay phải">⟳</button></div><div class="td-hint">Kéo để xoay nhân vật</div></section>
<section class="td-right"></section></div>`;
  document.body.appendChild(page);
  const $ = (s) => page.querySelector(s), left = $('.td-left'), right = $('.td-right'), home = $('.td-home');
  const pv = makePreview($('.td-pv'), def, role);

  const initial = resolveAvatar(def, getAvatar()); // bản đã lưu lúc vào (Hoàn tác về đây; so để biết có cần lưu)
  let draft = { ...initial }, cur = null, shop = null, xmas = null, auraTab = null, alive = true, closing = null, failedOnce = false, toastTimer = 0;

  function toast(text, err = false, ms = 3200) {
    page.querySelector('.td-toast')?.remove();
    const t = Object.assign(document.createElement('div'), { className: `td-toast${err ? ' err' : ''}`, textContent: text }); page.appendChild(t);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), ms);
  }
  const owns = (id) => !!shop?.owns(id) || !!xmas?.owns(id);
  const tabCtl = (t) => (t === 'shop' ? shop : t === 'xmas' ? xmas : t === 'aura' ? auraTab : null);
  const hwItems = () => shop?.items || [];

  // ---- Tab 👤 Nhân vật ----
  function renderChar() {
    const byKey = Object.fromEntries(AVATAR_OPTIONS.map((o) => [o.key, o]));
    left.innerHTML = GROUPS.map(([title, keys]) => `<div class="td-sec">${title}</div>${keys.map((k) => { const o = byKey[k]; if (!o) return '';
      const vals = o.values.map((val) => {
        if (o.type === 'color') { const c = val === 'role' ? role.color : val; return `<button class="td-sw ${draft[k] === val ? 'on' : ''} ${val === 'role' ? 'role' : ''}" data-k="${k}" data-v="${val}" title="${val === 'role' ? 'Theo màu role' : val}" style="--c:${c}"></button>`; }
        return `<button class="td-opt ${draft[k] === val[0] ? 'on' : ''}" data-k="${k}" data-v="${val[0]}">${val[1]}</button>`;
      }).join('') + (k === 'hat' ? hwItems().filter((it) => owns(it.id)).map((it) => // mũ Halloween đã mua (kho): chọn như mũ thường (huy hiệu 🎃); món chưa có không hiện (cửa hàng gỡ 02/11/2026)
        `<button class="td-opt hw ${draft.hat === it.id ? 'on' : ''}" data-k="hat" data-v="${esc(it.id)}">${it.icon} ${esc(it.name)}<i>🎃</i></button>`).join('') : '');
      return `<div class="td-grp"><div class="td-lb">${o.label}</div><div class="td-vals">${vals}</div></div>`; }).join('')}`).join('');
    const xm = String(draft.outfit || '').startsWith('xm-');
    right.innerHTML = `<h2>Nhân vật của bạn</h2><div class="td-acts"><button data-act="random">🎲 Ngẫu nhiên</button><button data-act="reset">Mặc định</button><button data-act="undo"${same(draft, initial) ? ' disabled' : ''}>↩ Hoàn tác</button>${xm ? '<button data-act="unoutfit">🎄 Cởi trang phục Noel</button>' : ''}</div>
${xm ? '<div class="td-note" style="margin-top:10px"><b>Đang mặc trang phục Noel.</b> Áo, quần, màu chọn ở đây hiện lại khi cởi.</div>' : ''}
<div class="td-note">${same(draft, initial) ? '' : '<b>Có thay đổi.</b> '}Tự lưu khi bạn rời phòng.</div>`;
  }
  function setDraft(next) { draft = next; if (cur === 'char') { const st = left.scrollTop; renderChar(); left.scrollTop = st; pv.char(draft); } }
  left.addEventListener('click', (e) => {
    if (cur !== 'char') return;
    const b = e.target.closest('[data-k]'); if (!b) return;
    let n = { ...draft, [b.dataset.k]: b.dataset.v };
    if (b.dataset.k === 'gender') n = { ...n, ...genderDefaults(b.dataset.v) }; // đổi giới tính: áp bộ mặc định (tóc, râu, dáng) cho giới đó
    setDraft(n);
  });
  right.addEventListener('click', (e) => {
    if (cur !== 'char') return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'reset') setDraft({ ...draft, ...defaultAvatar(def) });
    if (act === 'undo') setDraft({ ...initial });
    if (act === 'unoutfit') setDraft({ ...draft, outfit: 'none' });
    if (act === 'random') { const n = { ...draft }; for (const o of AVATAR_OPTIONS) { const v = o.values[(Math.random() * o.values.length) | 0]; n[o.key] = o.type === 'color' ? v : v[0]; } setDraft(n); }
  });

  // ---- Chuyển tab ----
  function show(t, itemId) {
    if (t !== 'char' && !tabCtl(t)) return;
    if (t === cur && !itemId) return;
    if (cur !== t) tabCtl(cur)?.unmount();
    cur = t;
    page.querySelectorAll('.td-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    left.scrollTop = 0; pv.chip(null); pv.front();
    if (t !== 'char') tabCtl(t).mount(left, right, itemId);
    else { renderChar(); pv.char(draft); }
  }
  $('.td-tabs').addEventListener('click', (e) => { const t = e.target.closest('[data-t]')?.dataset.t; if (t) show(t); });
  home.addEventListener('click', () => onLeave?.());

  // 🎒 Kho đồ (chỉ khi có): nạp kho ngay để tab Nhân vật biết mũ nào đã có; mũ đội / tháo trong kho đổi thẳng NHÁP (không tự lưu).
  if (makeShop) {
    $('[data-t="shop"]').hidden = false;
    makeShop({ pv, toast, getDraft: () => draft, setHat: (hat) => { draft = { ...draft, hat }; }, setOutfit: (outfit) => { draft = { ...draft, outfit }; }, setPetHat: (petHat) => { draft = { ...draft, petHat }; },
      onChange: () => { if (!alive) return; if (cur === 'char') { const st = left.scrollTop; renderChar(); left.scrollTop = st; } } })
      .then((s) => { if (!alive) { s?.dispose(); return; } shop = s; if (!s) { $('[data-t="shop"]').hidden = true; if (cur === 'shop') show('char'); return; } if (cur === 'shop') { cur = null; show('shop'); } else if (cur === 'char') renderChar(); })
      .catch((e) => { console.warn('[thay-do] kho đồ', e?.message || e); $('[data-t="shop"]').hidden = true; if (cur === 'shop') show('char'); });
  }
  // 🎄 Cửa hàng Noel (chỉ trong mùa): chunk tự kiểm mùa (Worker me.xmShop); null thì tab ẩn. Mặc / Cởi đổi NHÁP avatar.outfit.
  if (makeXmas && xmPhase() !== 'closed') { // đồng hồ máy lọc trước (ngoài mùa không nạp chunk, không gọi Worker); trước 14/11 = teaser khoá
    makeXmas({ pv, toast, def, role, getDraft: () => draft, setOutfit: (outfit) => { draft = { ...draft, outfit }; },
      onChange: () => { if (alive && cur === 'char') { const st = left.scrollTop; renderChar(); left.scrollTop = st; } } })
      .then((x) => { if (!alive) { x?.dispose(); return; } xmas = x; const b = $('[data-t="xmas"]'); b.hidden = !x; if (x?.locked) b.textContent = `🎄 Cửa hàng Noel · 🔒 ${x.openDay}`; })
      .catch((e) => console.warn('[thay-do] cửa hàng Noel', e?.message || e));
  }
  // ✨ Aura pet (quanh năm): chunk src/pet/aura-shop.js; mua / đeo gọi thẳng Worker /shop (không đụng nháp avatar).
  if (makeAura) {
    $('[data-t="aura"]').hidden = false;
    makeAura({ pv, toast })
      .then((a) => { if (!alive) { a?.dispose(); return; } auraTab = a; if (cur === 'aura') { cur = null; show('aura'); } })
      .catch((e) => { console.warn('[thay-do] aura', e?.message || e); $('[data-t="aura"]').hidden = true; if (cur === 'aura') show('char'); });
  }
  if ((tab === 'shop' && makeShop) || (tab === 'aura' && makeAura)) { cur = tab; page.querySelector(`[data-t="${tab}"]`).classList.add('on'); left.innerHTML = `<div class="td-note">${tab === 'aura' ? 'Đang mở cửa hàng Aura…' : 'Đang mở kho đồ…'}</div>`; pv.char(draft, 'head'); } // chờ chunk
  else show('char');

  // Phím: trang giữ hết phím (nhân vật văn phòng không đi theo); Esc = về; Space = nút chính của kho đồ.
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onLeave?.(); }
    else if (e.key === ' ' && !e.repeat && tabCtl(cur)) { e.preventDefault(); tabCtl(cur).key(); }
    e.stopPropagation();
  };
  const onKeyUp = (e) => { if (e.key === ' ') e.preventDefault(); }; // nút đang focus không tự "click" khi nhả Space
  // Đóng tab / F5 khi nháp còn khác: gửi một lần, không chờ (bản cũ vẫn còn nếu không kịp).
  const pending = () => { const a = clean(); return same(a, initial) ? null : a; };
  const onHide = () => { const a = pending(); if (a) save(a).catch(() => {}); };
  addEventListener('keydown', onKey, true); addEventListener('keyup', onKeyUp, true); addEventListener('pagehide', onHide);

  // Mũ Halloween chưa sở hữu không được lưu: trả về mũ lúc vào (đã lưu, hợp lệ).
  function clean() {
    const a = { ...draft };
    if (!NORMAL_HATS.includes(a.hat) && !owns(a.hat)) a.hat = initial.hat;
    if (a.outfit && a.outfit !== 'none' && !owns(a.outfit)) a.outfit = initial.outfit; // trang phục chưa sở hữu không bao giờ được lưu
    if (!a.outfit || (a.outfit === 'none' && !initial.outfit)) delete a.outfit; // chưa từng mặc: không thêm khoá
    if (a.petHat && a.petHat !== 'none' && !owns(a.petHat)) a.petHat = initial.petHat; // nón Píp chưa sở hữu không bao giờ được lưu (Convex lọc thêm id lạ)
    if (!a.petHat || (a.petHat === 'none' && !initial.petHat)) delete a.petHat; // Píp chưa từng đội: không thêm khoá
    return a;
  }

  function close() {
    if (closing) return closing;
    if (!alive) return Promise.resolve(true);
    closing = (async () => {
      const a = pending();
      if (a && !failedOnce) {
        home.disabled = true; home.textContent = 'Đang lưu…';
        let err = null;
        await Promise.race([save(a).catch((e) => { err = e; }), new Promise((r) => setTimeout(r, SAVE_WAIT_MS))]);
        home.disabled = false; home.textContent = '← Về văn phòng · Esc';
        if (err) { failedOnce = true; console.warn('[thay-do] lưu nhân vật lỗi', err?.data ?? err?.message ?? err); toast('Chưa lưu được, thử lại nhé · bấm Về lần nữa để rời mà không lưu', true, 10000); setTimeout(() => { failedOnce = false; }, 10000); return false; }
      }
      alive = false;
      removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKeyUp, true); removeEventListener('pagehide', onHide);
      clearTimeout(toastTimer);
      if (a && !failedOnce) apply(a); // nhân vật văn phòng dựng lại ngay theo bản vừa lưu (không F5)
      shop?.dispose(); xmas?.dispose(); auraTab?.dispose(); pv.dispose();
      return true;
    })().finally(() => { closing = null; });
    return closing;
  }
  return { close, remove: () => page.remove(), el: page };
}
